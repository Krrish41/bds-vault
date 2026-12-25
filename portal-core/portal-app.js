/**
 * BDS Clinical Vault: everything inside a portal's frame. One file for all portals.
 *
 * What differs between subjects comes from the PORTAL and CHAPTERS objects that portal_build.py writes into index.html,
 * never from code here. The text of a topic arrives as finished HTML; the shape is described in tools/guides/04.
 *
 *   1. Values and small helpers    6. Tab: diagrams          11. Dashboard
 *   2. Addresses and pages         7. Tab: viva              12. Whole-subject pages
 *   3. Topic page and its tabs     8. Tab: flashcards        13. Voice Walk
 *   4. Tab: answer                 9. Tab: exam              14. Offline copy
 *   5. Tabs: simple, types        10. Tab: notes             15. Start
 */

/* ============================== 1. Values and small helpers ============================== */

const E = CoreEngine, { store, esc, icon } = E;
const topics = CHAPTERS;
topics.forEach(t => { t.slug = t.slug || E.slug(t.title); });   // only addresses that differ from the title are sent
const NOTE = PORTAL.storeKey + '_notes_';
const mine = name => `bds.${PORTAL.key}.${name}`;

/* The tabs of a topic. The names in the address (?tab=...) never change; the words on screen may. */
const TABS = [['master', 'Answer'], ['layman', 'Simple'], ['types', 'Types'], ['diagrams', 'Diagrams'], ['viva', 'Viva'], ['quiz', 'Flashcards'], ['exam', 'Exam'], ['notes', 'Notes']];
const TEST_IDS = { diagrams: 'schematics', quiz: 'flashcards', exam: 'exam-simulator' };

const el = id => document.getElementById(id);
const page = () => el('mainContent');
const many = (n, one, more) => `${n} ${n === 1 ? one : more || one + 's'}`;
const bare = html => { const box = document.createElement('div'); box.innerHTML = html; return box.textContent.trim(); };
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5);
const shuffled = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

/* A short name for a question, so that what the reader knew or missed is found again after an update. */
function nameOf(html) {
  let n = 5381;
  for (const c of bare(html).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')) n = ((n * 33) ^ c.codePointAt(0)) >>> 0;
  return n.toString(36);
}

let here = 0;      // counts pages opened, so that a slow answer never draws over a newer page
let topicAt = -1;  // number of the open topic
let tabAt = 'master';

/* ============================== 2. Addresses and pages ============================== */

const PAGES = {
  '': () => dashboard(),
  contents: slug => dashboard(slug),
  topic: (slug, params) => {
    const i = topics.findIndex((t, n) => t.slug === slug || t.id.toLowerCase() === slug || slug === `chap${n + 1}` || slug === String(n + 1));
    if (i < 0) notFound(slug); else topicPage(i, params.get('tab'));
  },
  simulator: () => examPage(), spotters: () => spottersPage(), flashcards: () => cardsPage(), diagrams: () => diagramsPage(), 'my-notes': () => notesPage(),
  cheatsheet: () => { history.replaceState(null, '', E.link(PORTAL.sheet)); topicPage(PORTAL.sheet); },
  audio: () => { history.replaceState(null, '', '#/'); dashboard(); voiceWalk(); },
  notes: () => { dashboard(); window.location.href = PORTAL.pdfUrl; }
};

function openAddress(first) {
  const [path, query] = window.location.hash.replace(/^#\/?/, '').split('?');
  const [name, slug] = path.split('/');
  here++;
  topicAt = -1;
  leavePage();
  document.documentElement.classList.remove('bar-away');
  let word = slug || '';
  try { word = decodeURIComponent(word); } catch (e) { /* a broken address is looked up as it is */ }
  (PAGES[name] || PAGES[''])(word.trim().toLowerCase(), new URLSearchParams(query || ''));
  if (first !== true) page().focus({ preventScroll: true });
}

/* Going back returns to the place on the page; anything else opens at the top. */
function land() {
  const y = (history.state && history.state.y) || 0;
  window.scrollTo(0, y);
}

const running = new Set();   // things that must stop when the page changes
function leavePage() { running.forEach(stop => stop()); running.clear(); }

const loading = '<div class="wait" role="status"><i></i><i></i><i></i><span class="hide">Loading</span></div>';

/* Calls draw() when the topics are here, unless the reader has moved on. */
function when(indexes, box, draw) {
  const at = here;
  if (indexes.every(i => topics[i].ready)) return draw();
  box.innerHTML = loading;
  E.need(indexes).then(() => { if (at === here) draw(); }).catch(() => {
    if (at !== here) return;
    box.innerHTML = '<div class="sheet"><p>This part did not load. Check the connection and try again.</p><p><button type="button" class="btn primary">Try again</button></p></div>';
    box.querySelector('button').onclick = () => when(indexes, box, draw);
  });
}

function notFound(slug) {
  const words = slug.split('-').filter(w => w.length > 3);
  const near = words.length ? topics.map((t, i) => [words.filter(w => t.slug.includes(w)).length, i]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 5) : [];
  E.showPage(-1, 'Topic not found');
  page().innerHTML = `<div class="page" data-testid="topic-not-found" role="alert"><header class="page-head"><h1>Topic not found</h1><p>There is no topic at this address. It may have been renamed.</p></header>
    ${near.length ? `<section class="sheet"><h2>Perhaps one of these</h2><div class="rows">${near.map(x => E.rowHtml(x[1])).join('')}</div></section>` : ''}<p><a class="btn primary" href="#/">All topics</a></p></div>`;
  land();
}

/* ============================== 3. Topic page and its tabs ============================== */

const hasTables = t => !!t.tables || t.sections.some(s => s.html.includes('<table'));
const hasTab = (t, name) => name === 'layman' ? !!(t.simple || t.points) : name === 'types' ? !!t.types || hasTables(t) : name === 'diagrams' ? !!(t.svg || t.pictures || t.draw)
  : name === 'viva' ? !!(t.viva || t.quick) : name === 'quiz' ? deckOf(topics.indexOf(t)).length > 0 : TABS.some(([n]) => n === name);
const tabWord = (t, name, word) => name === 'types' && !t.types ? 'Tables' : word;

function topicPage(i, wanted) {
  const t = topics[i], total = topics.length;
  topicAt = i;
  tabAt = 'master';
  places = {};
  E.showPage(i);
  page().innerHTML = `<div class="page topic">
    <header class="topic-head"><a class="topic-cat" href="#/contents/${E.slug(t.category)}">${icon('left', 16)}${esc(t.category)}</a><h1>${esc(t.title)}</h1>
      <div class="topic-line"><p><span>Topic ${i + 1} of ${total}</span><span>${t.readMinutes} min</span>${booksOf(t)}</p><div class="topic-tools">${doneButton()}${readingMenu()}</div></div></header>
    <div class="tabs" id="tabs"></div><div id="tabPage" role="tabpanel" tabindex="-1"></div></div>`;
  readingButtons();
  when([i], el('tabPage'), () => {
    const words = E.searchWords();
    if (!wanted && words.length) wanted = tabWith(t, words);
    if (hasTab(t, wanted)) tabAt = wanted;
    drawTabs(t);
    drawTab();
    land();
    if (words.length) showWords(words);
    if (topics[i + 1] && !topics[i + 1].ready) (window.requestIdleCallback || setTimeout)(() => E.need([i + 1]).catch(() => {}));
  });
}

/* The books this topic quotes. Notes that quote none still lead to the books of the subject. */
const booksOf = t => PORTAL.sources.length ? `<span><button type="button" class="link" data-testid="source-legend" onclick="CoreEngine.openBooks()" title="The names of these books">${t.books.map(n => esc(PORTAL.sources[n].code.split(' ')[0])).join(', ') || 'Books'}</button></span>` : '';
const doneButton = () => { const done = E.isDone(topicAt); return `<button type="button" class="btn done-btn${done ? ' on' : ''}" aria-pressed="${done}" onclick="CoreEngine.toggleDone(topicAt)">${done ? 'Done' : 'Mark as done'}</button>`; };

function drawTabs(t) {
  const bar = el('tabs');
  bar.innerHTML = `<div class="tabs-row side" role="tablist" aria-label="Parts of this topic">${TABS.filter(([n]) => hasTab(t, n)).map(([name, word]) =>
    `<button type="button" role="tab" data-tab="${name}"${TEST_IDS[name] ? ` data-testid="${TEST_IDS[name]}"` : ''} aria-controls="tabPage">${tabWord(t, name, word)}</button>`).join('')}</div>
    <button type="button" class="to-top" aria-label="Back to the top" title="Back to the top" tabindex="-1"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button>`;
  const row = bar.firstElementChild;
  row.onclick = e => { const b = e.target.closest('[role=tab]'); if (b) openTab(b.dataset.tab); };
  row.onkeydown = e => {
    const all = [...row.children].filter(b => b.dataset.tab), at = all.findIndex(b => b.dataset.tab === tabAt);
    const to = { ArrowRight: (at + 1) % all.length, ArrowLeft: (at - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    openTab(all[to].dataset.tab);
    all[to].focus({ preventScroll: true });
  };
  bar.querySelector('.to-top').onclick = () => { window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); };
  sideHint(row, true);
  const watch = new IntersectionObserver(([e]) => bar.classList.toggle('stuck', !e.isIntersecting && e.boundingClientRect.top < 200), { threshold: 0 });
  watch.observe(document.querySelector('.topic-head'));
  running.add(() => watch.disconnect());
}
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* The tab stays where the reader left it when they come back to it within the same topic. */
let places = {};
function openTab(name) {
  if (name === tabAt || topicAt < 0) return;
  const bar = el('tabs'), stuck = bar.classList.contains('stuck');
  places[tabAt] = window.scrollY;
  tabAt = name;
  history.replaceState(history.state, '', E.link(topicAt, name === 'master' ? '' : name));
  drawTab();
  if (stuck) {
    const start = el('tabPage').getBoundingClientRect().top + window.scrollY - bar.offsetHeight - 16 - (document.documentElement.classList.contains('bar-away') ? 0 : el('portalTopBar').offsetHeight);
    window.scrollTo(0, Math.max(start, places[name] || 0));
  }
}

function drawTab() {
  const t = topics[topicAt], box = el('tabPage'), row = el('tabs').firstElementChild;
  leaveTab();
  row.querySelectorAll('[role=tab]').forEach(b => { const on = b.dataset.tab === tabAt; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on) row.scrollLeft = b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2; });
  box.setAttribute('aria-label', row.querySelector('[aria-selected=true]').textContent);
  box.innerHTML = '';
  TAB[tabAt](t, box);
  if (!['exam', 'notes'].includes(tabAt)) box.insertAdjacentHTML('beforeend', topicEnd());
  tidyTables(box);
}
let leaveTab = () => {};
const onLeaveTab = fn => { leaveTab(); const stop = () => { running.delete(stop); leaveTab = () => {}; fn(); }; leaveTab = stop; running.add(stop); };

function topicEnd() {
  const to = (i, word) => topics[i] ? `<a class="next-${word === 'Next' ? 'on' : 'back'}" href="${E.link(i, tabAt === 'master' ? '' : tabAt)}"><small>${word}</small>${esc(topics[i].title)}</a>` : '<span></span>';
  return `<nav class="topic-end" aria-label="Other topics">${to(topicAt - 1, 'Previous')}${tabAt === 'master' ? doneButton() : ''}${to(topicAt + 1, 'Next')}</nav>`;
}

/* What scrolls sideways fades at the side that has more. With arrows, for a row of buttons, the fade also holds an arrow to tap. */
function sideHint(box, arrows) {
  const mark = () => {
    box.classList.toggle('more-left', box.scrollLeft > 4);
    box.classList.toggle('more-right', box.scrollLeft + box.clientWidth < box.scrollWidth - 4);
  };
  if (arrows) ['left', 'right'].forEach(side => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'side-arrow ' + side;
    b.tabIndex = -1;
    b.setAttribute('aria-hidden', 'true');
    b.innerHTML = icon(side, 18);
    b.onclick = () => box.scrollBy({ left: (side === 'left' ? -0.7 : 0.7) * box.clientWidth, behavior: calm() ? 'auto' : 'smooth' });
    box.after(b);
  });
  box.addEventListener('scroll', mark, { passive: true });
  const watch = new ResizeObserver(mark);
  watch.observe(box);
  running.add(() => watch.disconnect());
  mark();
}
function tidyTables(box) { box.querySelectorAll('.table').forEach(b => { b.tabIndex = 0; sideHint(b); if (!b.classList.contains('more-right')) b.removeAttribute('tabindex'); }); }

/* Reading options, remembered on the device */
const SIZES = [['0.92', 'Small'], ['1', 'Normal'], ['1.13', 'Large'], ['1.27', 'Largest']];
const readingMenu = () => `<div class="pop-wrap"><button type="button" class="btn" data-pop="readPop" aria-expanded="false" aria-label="Reading options" title="Reading options">Aa</button>
  <div class="pop read-pop" id="readPop" hidden><p>Text size</p><div class="sizes" role="group" aria-label="Text size">${SIZES.map(([v, word], n) => `<button type="button" data-size="${v}" aria-label="${word}" style="font-size:${0.85 + n * 0.15}rem">A</button>`).join('')}</div>
  ${E.citesBooks() ? '<button type="button" role="switch" id="pagesSwitch">Show book pages<i></i></button>' : ''}<button type="button" onclick="CoreEngine.pop(); window.print()">Print this page</button></div></div>`;
function readingButtons() {
  const root = document.documentElement, mark = () => {
    const size = store.get('bds.read.size') || '1';
    document.querySelectorAll('.sizes button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.size === size)));
    const sw = el('pagesSwitch');
    if (sw) sw.setAttribute('aria-checked', String(!root.classList.contains('no-cites')));
  };
  document.querySelectorAll('.sizes button').forEach(b => { b.onclick = () => { store.set('bds.read.size', b.dataset.size); root.style.setProperty('--read', b.dataset.size); mark(); }; });
  if (el('pagesSwitch')) el('pagesSwitch').onclick = () => { store.set('bds.read.pages', root.classList.toggle('no-cites') ? '0' : '1'); mark(); };
  mark();
}

/* After a search: the tab that holds the words, and the words marked in it. */
function tabWith(t, words) {
  const parts = { master: [t.lead, t.sections, t.tables], viva: [t.viva, t.quick], layman: [t.simple, t.points], types: [t.types], diagrams: [t.draw], quiz: [t.cards] };
  const count = name => { const text = JSON.stringify(parts[name]).replace(/<[^>]+>/g, ' ').toLowerCase(); return words.filter(w => text.includes(w)).length; };
  return Object.keys(parts).map(n => [count(n), n]).reduce((best, x) => x[0] > best[0] ? x : best)[1];
}
function showWords(words) {
  if (!window.Highlight || !CSS.highlights) return;
  const found = [], rx = E.pattern(words), walk = document.createTreeWalker(el('tabPage'), NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) for (const m of walk.currentNode.data.matchAll(rx)) {
    const r = new Range();
    r.setStart(walk.currentNode, m.index);
    r.setEnd(walk.currentNode, m.index + m[0].length);
    found.push(r);
  }
  if (!found.length) return;
  CSS.highlights.set('found', new Highlight(...found));
  running.add(() => CSS.highlights.delete('found'));
  const fold = found[0].startContainer.parentElement.closest('details');
  if (fold) fold.open = true;
  const top = found[0].getBoundingClientRect().top;
  if (top > window.innerHeight * 0.8) window.scrollBy(0, top - window.innerHeight * 0.4);
}

const TAB = {};

/* ============================== 4. Tab: answer ============================== */

const MARKS = [['long', '15 marks'], ['short', '5 marks'], ['brief', '2 marks']];
const askedCount = q => MARKS.reduce((n, [k]) => n + (q[k] || []).length, 0);
const questionsHtml = q => MARKS.filter(([k]) => q[k]).map(([k, word]) => `<h3>${word}</h3><ol>${q[k].map(x => `<li>${x}</li>`).join('')}</ol>`).join('') +
  `<p class="small">${q.note || 'These are predicted from the chapter. No past papers were at hand for this topic.'}</p>`;

const answerHtml = t => t.sections.concat(t.tables || []).map((s, n) => `<section id="part${n}"><h2>${s.title}</h2><div class="prose">${s.html}</div></section>`).join('');

TAB.master = (t, box) => {
  const parts = t.sections.concat(t.tables || []);
  box.innerHTML = `<article class="sheet answer">
    ${t.ask ? `<p class="lead"><b>Question:</b> ${t.ask}</p>` : ''}${t.lead ? `<p class="lead"><b>Key point:</b> ${t.lead}</p>` : ''}
    ${parts.length > 3 ? `<details class="fold"><summary>Sections in this answer (${parts.length})</summary><ol class="jump">${parts.map((s, n) => `<li><button type="button" data-part="${n}">${s.title}</button></li>`).join('')}</ol></details>` : ''}
    ${answerHtml(t)}
    ${t.questions && askedCount(t.questions) ? `<details class="fold"><summary>Likely exam questions (${askedCount(t.questions)})</summary><div class="prose">${questionsHtml(t.questions)}</div></details>` : ''}
  </article>`;
  box.querySelectorAll('[data-part]').forEach(b => { b.onclick = () => { const to = el('part' + b.dataset.part); to.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); to.querySelector('h2').tabIndex = -1; to.querySelector('h2').focus({ preventScroll: true }); }; });
};

/* ============================== 5. Tabs: simple, types ============================== */

TAB.layman = (t, box) => {
  box.innerHTML = (t.simple ? `<section class="sheet"><h2>${t.simple.title || 'In simple words'}</h2><div class="prose">${t.simple.html}</div></section>` : '') +
    (t.points ? `<section class="sheet"><h2>Remember this</h2><ul class="points">${t.points.map(p => `<li>${p}</li>`).join('')}</ul></section>` : '');
};

/* Every table of the topic with the heading it stands under. */
function tablesOf(t) {
  const out = [];
  t.sections.forEach(s => {
    if (!s.html.includes('<table')) return;
    const box = document.createElement('div');
    box.innerHTML = s.html;
    let last = '';
    box.querySelectorAll('h3, h4, .table').forEach(x => {
      if (!x.matches('.table')) { last = x.innerHTML; return; }
      const title = last || s.title;
      out.push({ title: out.length && out[out.length - 1].under === title ? '' : title, under: title, html: x.outerHTML });
    });
  });
  return out.concat(t.tables || []);
}

TAB.types = (t, box) => {
  const tables = tablesOf(t);
  box.innerHTML = (t.types ? `<section class="sheet types"><h2>${t.types.title}</h2>${t.types.types.map(x => `<article class="type"><header><h3>${x.name}</h3>${x.badge ? `<p>${x.badge}</p>` : ''}${x.fact ? `<p>${x.fact}</p>` : ''}</header><div class="prose">${x.html}</div></article>`).join('')}</section>` : '') +
    (tables.length ? `<section class="sheet answer">${t.types ? '<h2 class="group-name">Tables in this topic</h2>' : ''}${tables.map(x => `<div class="one-table">${x.title ? `<h3>${x.title}</h3>` : ''}<div class="prose">${x.html}</div></div>`).join('')}</section>` : '');
};

/* ============================== 6. Tab: diagrams ============================== */

/* A drawing's own names (id="arrow") must differ from those of another drawing on the same page. */
let drawn = 0;
/* A topic has one drawing of its own (svg), or a list of drawings and pictures. */
const drawingsOf = t => t.pictures || (t.svg ? [{ title: t.title, svg: t.svg, map: t.map }] : []);
function drawingHtml(t, n) {
  const p = drawingsOf(t)[n];
  if (p.src) {
    return `<div class="picture"><img src="${p.src}" alt="${esc(p.title)}" loading="lazy" decoding="async"></div>`;
  }
  const mark = `d${++drawn}-`;
  return p.svg.replace(/\bid="([^"]+)"/g, `id="${mark}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${mark}$1)`).replace(/href="#([^"]+)"/g, `href="#${mark}$1"`);
}
const isLight = () => document.documentElement.dataset.theme === 'light';

/* One drawing with its buttons. */
function figure(t, n, title) {
  const box = document.createElement('figure'), it = drawingsOf(t)[n], canHide = !it.src;
  box.className = 'drawing';
  box.innerHTML = `${title ? `<h2>${title}</h2>` : ''}<div class="paper"></div><figcaption><button type="button" class="btn" data-do="zoom">Zoom</button>${canHide ? '<button type="button" class="btn" data-do="hide" aria-pressed="false">Hide labels</button>' : ''}<span class="small" role="status"></span></figcaption>`;
  const paper = box.querySelector('.paper'), hide = box.querySelector('[data-do=hide]'), say = box.querySelector('[role=status]');
  const hidden = () => hide && hide.getAttribute('aria-pressed') === 'true';
  const draw = only => {
    paper.innerHTML = drawingHtml(t, n);
    if (isLight() && canHide) BdsDiagram.light(paper.firstElementChild);
    if (hidden()) BdsDiagram.hide(paper.firstElementChild, left => { say.textContent = left ? `${many(left, 'label')} hidden. Say it, then tap it.` : 'All labels shown.'; }, only);
  };
  const setHidden = (on, only) => {
    hide.setAttribute('aria-pressed', String(on));
    hide.classList.toggle('on', on);
    hide.textContent = on ? 'Show all labels' : 'Hide labels';
    say.textContent = '';
    draw(only);
  };
  if (hide) hide.onclick = () => setHidden(!hidden());
  const zoom = () => BdsDiagram.open(it.title, () => { const d = document.createElement('div'); d.innerHTML = drawingHtml(t, n); return d.firstElementChild; }, canHide, '',
    hide && { left: hidden() ? BdsDiagram.covered(paper) : null, closed: left => { if (left || hidden()) setHidden(!!left, left); } });
  box.querySelector('[data-do=zoom]').onclick = zoom;
  paper.onclick = e => { if (!e.target.closest('.cover')) zoom(); };
  box.draw = () => draw();
  box.hideLabels = () => hide && !hidden() && hide.click();
  return box;
}

TAB.diagrams = (t, box) => {
  if (t.pictures) t.pictures.forEach((p, n) => box.append(figure(t, n, p.src ? esc(p.title) : '')));
  else if (t.svg) box.append(figure(t, 0, t.map ? 'The answer on one page' : ''));
  box.querySelectorAll('.drawing').forEach(f => f.draw());
  if (t.draw) box.insertAdjacentHTML('beforeend', `<section class="sheet"><h2>What to draw in the exam</h2><div class="prose">${t.draw}</div></section>`);
};

/* ============================== 7. Tab: viva ============================== */

const missedOf = id => (store.json(mine('missed'), {})[id] || []);
function setMissed(id, name, on) {
  const all = store.json(mine('missed'), {}), list = new Set(all[id] || []);
  if (on) list.add(name); else list.delete(name);
  if (list.size) all[id] = [...list]; else delete all[id];
  store.set(mine('missed'), JSON.stringify(all));
}

TAB.viva = (t, box) => {
  const list = t.viva || [];
  let only = false;
  if (list.length) box.innerHTML = `<div class="tools"><button type="button" class="btn" data-do="all">Open all</button><button type="button" class="btn" data-do="missed" aria-pressed="false"></button></div>
    <div class="qa-list">${list.map((v, n) => `<details class="qa" data-name="${nameOf(v.q)}"><summary><span class="num">${n + 1}</span><span>${v.q}</span></summary><div class="qa-answer"><div class="prose">${v.a || 'The answer is in the notes of this topic.'}</div>
      <div class="qa-tools"><button type="button" class="btn quiet" data-do="miss"></button><button type="button" class="btn quiet" data-do="speak">Read aloud</button></div></div></details>`).join('')}</div>`;
  if (t.quick) box.insertAdjacentHTML('beforeend', `<section class="sheet"><h2>Quick points</h2><div class="prose">${t.quick}</div></section>`);
  if (!list.length) return;
  const items = [...box.querySelectorAll('.qa')], all = box.querySelector('[data-do=all]'), filter = box.querySelector('[data-do=missed]');
  const shown = () => items.filter(q => !q.hidden);
  const mark = () => {
    const missed = new Set(missedOf(t.id)), count = items.filter(q => missed.has(q.dataset.name)).length;
    if (!count) only = false;
    items.forEach(q => { const on = missed.has(q.dataset.name), b = q.querySelector('[data-do=miss]'); q.classList.toggle('missed', on); b.textContent = on ? 'I know it now' : 'I missed this'; q.hidden = only && !on; });
    filter.hidden = !count;
    filter.textContent = only ? 'All questions' : `Missed (${count})`;
    filter.setAttribute('aria-pressed', String(only));
    filter.classList.toggle('on', only);
    all.textContent = shown().every(q => q.open) ? 'Close all' : 'Open all';
  };
  all.onclick = () => { const open = !shown().every(q => q.open); shown().forEach(q => { q.open = open; }); };
  filter.onclick = () => { only = !only; mark(); };
  box.querySelector('.qa-list').addEventListener('toggle', mark, true);
  box.querySelector('.qa-list').onclick = e => {
    const b = e.target.closest('[data-do]'), q = b && b.closest('.qa');
    if (!q) return;
    if (b.dataset.do === 'miss') { setMissed(t.id, q.dataset.name, !q.classList.contains('missed')); mark(); } else sayQuestion(b, list[items.indexOf(q)]);
  };
  onLeaveTab(stopSaying);
  mark();
};

/* The question, two quiet seconds to answer it, then the answer. */
let saying = null;
function stopSaying() {
  if (!saying) return;
  clearTimeout(saying.wait);
  saying.button.textContent = 'Read aloud';
  saying = null;
  window.speechSynthesis.cancel();
}
function sayQuestion(button, v) {
  if (!('speechSynthesis' in window)) return showToast('This browser cannot read aloud.');
  const again = saying && saying.button === button;
  stopSaying();
  if (again) return;
  if (isAudioPlaying) togglePlayPauseAudio();
  const me = saying = { button };
  button.textContent = 'Stop';
  const say = (html, next) => { const u = newUtterance(speakable(html)); u.onend = u.onerror = () => { if (saying === me) next(); }; window.speechSynthesis.speak(u); };
  say(v.q, () => { me.wait = setTimeout(() => say(v.a, stopSaying), 2000); });
}

/* ============================== 8. Tab: flashcards ============================== */

/* A card that was known comes back after 1, 3, 7 and then 21 days; one that was not known comes back at once. Saved as {topic: {card: [step, day]}}. */
const DAYS = [0, 1, 3, 7, 21];
const cardsSaved = () => store.json(mine('cards'), {});
function saveCard(card, knew) {
  const all = cardsSaved(), of = all[card.of] || (all[card.of] = {}), step = knew ? Math.min(4, ((of[card.name] || [0])[0]) + 1) : 0;
  of[card.name] = [step, today() + DAYS[step]];
  store.set(mine('cards'), JSON.stringify(all));
  return DAYS[step];
}

/* The cards of a topic. A short deck is filled with its viva questions. */
function deckOf(i) {
  const t = topics[i];
  if (!t || !t.ready) return [];
  if (!t._deck) {
    const cards = (t.cards || []).map(c => ({ ...c }));
    if (cards.length < 5) cards.push(...(t.viva || []).filter(v => v.a));
    const seen = new Set();
    t._deck = cards.map(c => ({ q: c.q, a: c.a, of: t.id, name: nameOf(c.q), topic: i })).filter(c => !seen.has(c.name) && seen.add(c.name));
  }
  return t._deck;
}

/* Due cards first, then new ones, then those that can still wait. */
function sorted(cards) {
  const saved = cardsSaved(), now = today();
  const when = c => { const s = (saved[c.of] || {})[c.name]; return !s ? 1 : s[1] <= now ? 0 : 2; };
  return cards.map((c, n) => [when(c), n, c]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
}

function showDeck(box, cards, again) {
  let list = [...cards], at = 0, turned = false, knew = 0, missed = [];
  const draw = () => {
    if (at >= list.length) return end();
    const c = list[at];
    turned = false;
    box.innerHTML = `<div class="deck"><p class="deck-line"><span>Card ${at + 1} of ${list.length}</span>${c.topic >= 0 && c.topic !== topicAt ? `<a href="${E.link(c.topic)}">${esc(topics[c.topic].title)}</a>` : ''}</p>
      <button type="button" class="card" aria-live="polite"><span class="card-in"><span class="face front">${c.q}</span><span class="face back">${c.a}</span></span></button>
      <div class="deck-buttons"><button type="button" class="btn primary" data-do="turn">Show the answer</button><button type="button" class="btn" data-do="no" hidden>Again</button><button type="button" class="btn primary" data-do="yes" hidden>I knew it</button></div>
      <p class="small deck-hint">Space turns the card. Then the left arrow is "Again" and the right arrow is "I knew it". On a phone, swipe.</p></div>`;
    const card = box.querySelector('.card');
    box.querySelector('.back').inert = true;
    card.onclick = turn;
    box.querySelector('[data-do=turn]').onclick = turn;
    box.querySelector('[data-do=no]').onclick = () => next(false);
    box.querySelector('[data-do=yes]').onclick = () => next(true);
    let from = null;
    card.onpointerdown = e => { from = [e.clientX, e.clientY]; };
    card.onpointerup = card.onpointercancel = e => {
      if (!from || !turned) return;
      const dx = e.clientX - from[0], dy = e.clientY - from[1];
      from = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { e.preventDefault(); next(dx > 0); }
    };
  };
  const turn = () => {
    turned = !turned;
    box.querySelector('.card').classList.toggle('turned', turned);
    box.querySelector('.back').inert = !turned;
    box.querySelector('.front').inert = turned;
    box.querySelector('[data-do=turn]').hidden = turned;
    box.querySelectorAll('[data-do=no], [data-do=yes]').forEach(b => { b.hidden = !turned; });
    if (turned) box.querySelector('[data-do=yes]').focus({ preventScroll: true });
  };
  const next = ok => {
    saveCard(list[at], ok);
    if (ok) knew++; else missed.push(list[at]);
    at++;
    draw();
    const first = box.querySelector('.card, .btn');
    if (first) first.focus({ preventScroll: true });
  };
  const end = () => {
    box.innerHTML = `<div class="sheet deck-end"><h2>${missed.length ? `You knew ${knew} of ${list.length}` : 'You knew every card'}</h2><p>Known cards come back after 1, 3, 7 and 21 days.</p><p class="tools">${missed.length ? `<button type="button" class="btn primary" data-do="missed">Repeat the ${missed.length === 1 ? 'one' : missed.length} you missed</button>` : ''}<button type="button" class="btn" data-do="all">${again ? 'Choose another set' : 'Go through all again'}</button></p></div>`;
    const redo = box.querySelector('[data-do=missed]');
    if (redo) redo.onclick = () => { list = missed; at = knew = 0; missed = []; draw(); };
    box.querySelector('[data-do=all]').onclick = again || (() => { list = [...cards]; at = knew = 0; missed = []; draw(); });
  };
  const keys = e => {
    if (!box.isConnected || !box.querySelector('.card') || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
    if (e.key === ' ' && !e.target.closest('button, a')) { e.preventDefault(); turn(); }
    if (turned && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('[role=tab]')) { e.preventDefault(); next(e.key === 'ArrowRight'); }
  };
  document.addEventListener('keydown', keys);
  onLeaveTab(() => document.removeEventListener('keydown', keys));
  draw();
}

TAB.quiz = (t, box) => { const inner = document.createElement('div'); box.append(inner); showDeck(inner, sorted(deckOf(topicAt))); };

/* ============================== 9. Tab: exam ============================== */

const SCHEME = PORTAL.scheme, FULL = 15, MINUTES = 25;
const gradeOf = (got, of) => { const p = got / of; return p >= 0.75 ? 'Distinction' : p >= 0.6 ? 'First class' : p >= 0.5 ? 'Pass' : 'Revise again'; };
const attempts = () => store.json(mine('evaluations'), {});
const clockText = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const dayText = iso => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/* Marks per part of one attempt. They are stored on a scale of 10, as the first version of the site did. */
const partMarks = a => SCHEME.map((p, n) => { const v = (a.scores || {})['criteria_' + (n + 1)]; return v === undefined ? null : Math.round(v * p.marks / 10 * 2) / 2; });
function weakest(list) {
  const sums = SCHEME.map((p, n) => { const got = list.map(a => partMarks(a)[n]).filter(v => v !== null); return got.length ? got.reduce((x, y) => x + y, 0) / got.length / p.marks : 2; });
  const low = Math.min(...sums);
  return low < 0.95 ? SCHEME[sums.indexOf(low)] : null;
}

function questionsFor(t) {
  const q = (t.questions && t.questions.long) || (t.ask ? [t.ask] : []);
  return q.length ? q : [`Write a 15-mark answer on: ${esc(t.title)}.`];
}

/* An exam in three steps: the question, the clock, the marking. The clock is kept in the browser, so it goes on when the page is closed. */
function showExam(box, i, startWith, after) {
  const t = topics[i], KEY = mine('exam');
  let work = store.json(KEY, null), tick = 0, marks = SCHEME.map(() => null);
  if (work && work.id !== t.id) work = null;
  const questions = questionsFor(t);
  let at = Math.max(0, questions.indexOf(startWith || (work && work.question)));
  const save = () => work ? store.set(KEY, JSON.stringify(work)) : store.set(KEY, 'null');
  const left = () => work.end ? Math.max(0, Math.round((work.end - Date.now()) / 1000)) : work.left;
  const stop = () => { clearInterval(tick); tick = 0; };
  onLeaveTab(stop);

  const first = () => {
    stop();
    box.innerHTML = `<section class="sheet"><h2>Write one answer in ${MINUTES} minutes</h2><p class="ask">${questions[at]}</p>
      <ul class="scheme">${SCHEME.map(p => `<li><span><b>${esc(p.part)}</b><small>${esc(p.look)}</small></span><span>${many(p.marks, 'mark')}<small>${many(Math.round(p.marks / FULL * MINUTES), 'min', 'min')}</small></span></li>`).join('')}</ul>
      <p class="tools"><button type="button" class="btn primary" data-do="start">Start the clock</button>${questions.length > 1 ? '<button type="button" class="btn" data-do="other">Another question</button>' : ''}<button type="button" class="btn quiet" data-do="mark">Mark an answer I have written</button></p></section>${past()}`;
    on('start', () => { work = { id: t.id, question: questions[at], end: Date.now() + MINUTES * 60000, left: MINUTES * 60, step: 'write' }; save(); write(); });
    on('other', () => { at = (at + 1) % questions.length; first(); });
    on('mark', () => { work = { id: t.id, question: questions[at], step: 'mark' }; marking(); });
    pastButtons();
  };

  const write = () => {
    box.innerHTML = `<section class="sheet exam-write"><p class="exam-clock" role="timer" aria-label="Time left"></p><p class="ask">${work.question}</p><p>Write on paper, as in the exam. ${SCHEME.map(p => `${esc(p.part)}, ${many(Math.round(p.marks / FULL * MINUTES), 'minute')}`).join('; ')}.</p>
      <p class="tools"><button type="button" class="btn primary" data-do="end">I have finished</button><button type="button" class="btn" data-do="pause"></button><button type="button" class="btn quiet" data-do="cancel">Stop without marking</button></p></section>`;
    const show = () => {
      const s = left();
      box.querySelector('.exam-clock').textContent = clockText(s);
      box.querySelector('[data-do=pause]').textContent = work.end ? 'Pause' : 'Go on';
      if (!s && work.end) { BdsTimer.chime(); finish(); }
    };
    const finish = () => { work = { ...work, step: 'mark', minutes: Math.round((MINUTES * 60 - left()) / 60), left: left(), end: 0 }; save(); marking(); };
    on('end', finish);
    on('pause', () => { work = work.end ? { ...work, left: left(), end: 0 } : { ...work, end: Date.now() + work.left * 1000 }; save(); show(); });
    on('cancel', () => { work = null; save(); first(); });
    stop();
    tick = setInterval(show, 500);
    show();
  };

  const marking = () => {
    stop();
    box.innerHTML = `<section class="sheet"><h2>Mark your answer</h2><p class="ask">${work.question}</p>${work.minutes ? `<p class="small">You wrote for ${many(work.minutes, 'minute')}.</p>` : ''}
      <details class="fold"><summary>Compare with the answer in these notes</summary><div class="answer"></div></details>
      ${SCHEME.map((p, n) => `<fieldset class="mark"><legend><b>${esc(p.part)}</b>, out of ${p.marks}</legend><p class="small">${esc(p.look)}</p><div class="mark-row">${Array.from({ length: p.marks * 2 + 1 }, (_, k) => k / 2).map(v => `<label><input type="radio" name="part${n}" value="${v}"${marks[n] === v ? ' checked' : ''}><span>${v}</span></label>`).join('')}</div></fieldset>`).join('')}
      <p class="exam-total" role="status"></p><p class="tools"><button type="button" class="btn primary" data-do="save" disabled>Save this attempt</button><button type="button" class="btn quiet" data-do="cancel">Leave without saving</button></p></section>`;
    const fold = box.querySelector('.fold');
    fold.addEventListener('toggle', () => { const a = fold.querySelector('.answer'); if (!a.firstChild) { a.innerHTML = answerHtml(t).replace(/ id="part\d+"/g, ''); tidyTables(a); } }, { once: true });
    const total = () => {
      const open = marks.filter(m => m === null).length, sum = marks.reduce((x, y) => x + y, 0), low = SCHEME.map((p, n) => marks[n] / p.marks), worst = low.indexOf(Math.min(...low));
      box.querySelector('.exam-total').innerHTML = open ? `${many(open, 'part')} left to mark` : `<b>${sum} of ${FULL}</b> ${gradeOf(sum, FULL)}${low[worst] < 0.95 ? `. Work on: ${esc(SCHEME[worst].part.toLowerCase())}, ${marks[worst]} of ${SCHEME[worst].marks}.` : '.'}`;
      box.querySelector('[data-do=save]').disabled = open > 0;
      return sum;
    };
    box.onchange = e => { const m = /^part(\d+)$/.exec(e.target.name); if (m) { marks[+m[1]] = +e.target.value; total(); } };
    on('save', () => {
      const all = attempts(), sum = total(), now = new Date();
      const one = { id: String(Date.now()), timestamp: now.toISOString(), dateStr: now.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }), total: sum, outOf: FULL, gradeLabel: gradeOf(sum, FULL),
        scores: Object.fromEntries(marks.map((m, n) => ['criteria_' + (n + 1), Math.round(m / SCHEME[n].marks * 1000) / 100])), question: bare(work.question), minutes: work.minutes || 0 };
      all[t.id] = [one, ...(all[t.id] || [])].slice(0, 10);
      if (!store.set(mine('evaluations'), JSON.stringify(all))) return showToast('This browser does not allow saving, so the attempt was not kept.');
      work = null;
      save();
      marks = SCHEME.map(() => null);
      showToast(`Saved: ${sum} of ${FULL}, ${gradeOf(sum, FULL)}`);
      (after || first)();
    });
    on('cancel', () => { work = null; save(); marks = SCHEME.map(() => null); (after || first)(); });
    total();
  };

  const past = () => {
    const list = attempts()[t.id] || [];
    return list.length ? `<section class="sheet"><h2>Your attempts on this topic</h2>${attemptsHtml(list.map(a => [i, a]), true)}</section>` : '';
  };
  const pastButtons = () => box.querySelectorAll('[data-delete]').forEach(b => { b.onclick = () => E.ask('Delete this attempt?', 'It cannot be brought back.', 'Delete', () => {
    const all = attempts();
    all[t.id] = (all[t.id] || []).filter(a => a.id !== b.dataset.delete);
    if (!all[t.id].length) delete all[t.id];
    store.set(mine('evaluations'), JSON.stringify(all));
    first();
  }); });
  const on = (name, fn) => { const b = box.querySelector(`[data-do=${name}]`); if (b) b.onclick = fn; };

  if (work && work.step === 'write') { if (work.end && work.end < Date.now()) { work = { ...work, step: 'mark', minutes: MINUTES, end: 0 }; save(); marking(); } else write(); } else if (work && work.step === 'mark') marking(); else first();
}

/* Past attempts: [[topic number, attempt]] */
function attemptsHtml(list, one) {
  return `<ul class="attempts">${list.map(([i, a]) => `<li><details><summary><span><b>${a.total} of ${a.outOf || FULL}</b> ${gradeOf(a.total, a.outOf || FULL)}</span><small>${one ? '' : esc(topics[i].title) + ', '}${dayText(a.timestamp)}${a.minutes ? `, ${a.minutes} min` : ''}</small></summary>
    ${a.question ? `<p>${esc(a.question)}</p>` : ''}<ul>${partMarks(a).map((m, n) => m === null ? '' : `<li>${esc(SCHEME[n].part)}: ${m} of ${SCHEME[n].marks}</li>`).join('')}</ul><p class="tools">${one ? `<button type="button" class="btn quiet" data-delete="${esc(a.id)}">Delete</button>` : `<a class="btn quiet" href="${E.link(i, 'exam')}">Open this topic</a>`}</p></details></li>`).join('')}</ul>`;
}

TAB.exam = (t, box) => { const inner = document.createElement('div'); inner.className = 'stack'; box.append(inner); showExam(inner, topicAt); };

/* ============================== 10. Tab: notes ============================== */

TAB.notes = (t, box) => {
  box.innerHTML = `<section class="sheet notes"><h2>Your notes</h2><textarea id="notes" aria-label="Your notes on this topic" placeholder="Type here. Every change is saved at once."></textarea>
    <p class="notes-line"><span id="notesState" role="status"></span><span id="notesCount"></span></p>
    <p class="tools"><button type="button" class="btn" data-do="copy">Copy</button><button type="button" class="btn" data-do="save">Save as a file</button>${topics.some((_, i) => i !== topicAt && E.hasNote(i)) ? '<a class="btn quiet" href="#/my-notes">All your notes</a>' : ''}</p>
    <p class="small">Your notes stay in this browser on this device. Clearing the browser's data removes them, so save a file now and then.</p></section>`;
  const field = el('notes'), i = topicAt;
  field.value = store.get(NOTE + t.id) || '';
  const grow = () => { field.style.height = 'auto'; field.style.height = Math.max(320, field.scrollHeight + 4) + 'px'; };
  const count = () => { const n = (field.value.match(/\S+/g) || []).length; el('notesCount').textContent = many(n, 'word'); box.querySelectorAll('[data-do]').forEach(b => { b.disabled = !n; }); };
  field.oninput = () => {
    const ok = store.set(NOTE + t.id, field.value);
    el('notesState').textContent = ok ? 'Saved at ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Not saved: this browser does not allow it. Copy your text before you leave.';
    count();
    grow();
    E.showProgress();
  };
  box.querySelector('[data-do=copy]').onclick = () => E.copy(field.value, 'Notes copied');
  box.querySelector('[data-do=save]').onclick = () => E.saveFile(`${topics[i].slug.slice(0, 60)}-notes.txt`, `${t.title}\n\n${field.value}\n`);
  count();
  grow();
};

/* ============================== 11. Dashboard ============================== */

let listOf = 'all';   // all, open, done, noted

function dashboard(slug) {
  const d = PORTAL.dashboard, next = E.nextTopic(), t = topics[next.index], due = dueCards();
  E.showPage(-1);
  const tools = [['voice', 'voice-walk', 'Voice Walk', 'audio'], ['exam', 'exam-simulator', 'Exam', 'simulator'], ['spotters', 'spotters', 'Spotters', 'spotters'],
    ['flash', 'flashcards', 'Flashcards', 'flashcards'], ['diagrams', 'schematics', 'Diagrams', 'diagrams'], ['cheat', 'cheat-sheet', 'Cheat sheet', 'cheatsheet']];
  page().innerHTML = `<div class="page dash">
    <header class="dash-head"><span class="dash-icon" aria-hidden="true">${d.icon}</span><div><h1>${esc(d.name)}</h1><p>${esc(d.about)}</p></div></header>
    <section class="dash-now" aria-label="Your progress"><p id="dashCount" data-testid="progress"></p><div class="bar"><i id="dashBar"></i></div>
      <a class="dash-next" href="${E.link(next.index)}"><small>${next.all ? 'Read again' : next.started ? 'Continue' : 'Start here'}</small><strong>${esc(t.title)}</strong><span>${t.readMinutes} min</span></a></section>
    <nav class="dash-tools" data-testid="modules" aria-label="Study tools">${tools.map(([k, id, name, page]) => `<a data-testid="${id}" href="#/${page}"><span aria-hidden="true">${d.tools[k] || ''}</span>${name}${k === 'flash' && due ? `<small>${due} due</small>` : ''}</a>`).join('')}</nav>
    <section class="contents" aria-label="Topics"><div class="contents-head"><h2>Topics</h2><div class="tools" id="listOf" role="group" aria-label="Which topics to show"></div></div><div id="contents"></div></section>
    <section class="dash-books" data-testid="books-card"><h2>Books behind these notes</h2><p>${E.booksHint()}</p>${E.booksHtml()}</section>
    <section class="dash-offline" id="offline" hidden><h2>Read without internet</h2><p></p><p class="tools"><button type="button" class="btn"></button></p></section></div>`;
  E.fillOnOpen(el('contents'));
  dashNumbers();
  drawContents(slug);
  offlineCard();
  if (slug) {
    const group = document.querySelector(`#contents [data-slug="${CSS.escape(slug)}"]`);
    if (group && !(history.state && history.state.y)) return group.scrollIntoView({ block: 'start' });
  }
  land();
}

function dashNumbers() {
  const done = E.doneCount(), total = topics.length, noted = topics.filter((_, i) => E.hasNote(i)).length;
  el('dashCount').innerHTML = `<b>${done} of ${total}</b> topics done`;
  el('dashBar').style.width = `${done / total * 100}%`;
  el('listOf').innerHTML = [['all', 'All', total], ['open', 'To do', total - done], ['done', 'Done', done], ['noted', 'Notes', noted]].map(([k, word, n]) =>
    `<button type="button" class="word${listOf === k ? ' on' : ''}" aria-pressed="${listOf === k}" data-list="${k}"${n || k === 'all' ? '' : ' disabled'}>${word} <small>${n}</small></button>`).join('') +
    (listOf === 'noted' ? '<a class="btn quiet" href="#/my-notes">Read them on one page</a>' : '');
  el('listOf').onclick = e => { const b = e.target.closest('[data-list]'); if (b) { listOf = b.dataset.list; dashNumbers(); drawContents(); } };
}

/* The contents page of a book: groups that open and close. Only open groups are built. */
function drawContents(slug) {
  const wanted = { all: () => true, open: i => !E.isDone(i), done: i => E.isDone(i), noted: i => E.hasNote(i) }[listOf], next = E.nextTopic().index;
  el('contents').innerHTML = E.parts().map(p => {
    const cats = p.cats.map(c => {
      const items = c.items.filter(wanted);
      if (!items.length) return '';
      const open = slug ? c.slug === slug : listOf !== 'all' || topics.length <= 40 || c.items.includes(next);
      const html = listOf === 'all' ? E.groupHtml(c, open) : E.groupHtml({ ...c, items }, open);
      return html.replace('<details ', `<details data-slug="${c.slug}" `);
    }).join('');
    return cats && (p.name ? `<h3 class="part-name">${esc(p.name)}</h3>` : '') + `<div class="cats">${cats}</div>`;
  }).join('');
}

/* ============================== 12. Whole-subject pages ============================== */

const head = (title, words) => `<header class="page-head"><h1>${title}</h1>${words ? `<p>${words}</p>` : ''}</header>`;
/* The groups that have something for this page: a group that leads to nothing is not offered. */
const groupChoice = (id, now, use, all) => `<div class="pick"><span>Topics from</span>${E.choice(id, 'Topics from', (all ? [{ options: [['', all]] }] : []).concat(E.parts().map(p => ({ name: p.name, options: p.cats.filter(c => c.items.some(use)).map(c => [c.slug, c.name]) })).filter(p => p.options.length)), now)}</div>`;
const itemsOf = slug => slug ? E.parts().flatMap(p => p.cats).find(c => c.slug === slug).items : topics.map((_, i) => i);
const slugNow = () => E.slug(topics[E.nextTopic().index].category);

const dueCards = () => { const now = today(); return Object.values(cardsSaved()).reduce((n, of) => n + Object.values(of).filter(c => c[1] <= now).length, 0); };

/* Flashcards for the whole subject: the ones due today, or a new set. */
function cardsPage() {
  E.showPage(-1, 'Flashcards');
  const due = dueCards(), saved = cardsSaved(), seen = Object.values(saved).reduce((n, of) => n + Object.keys(of).length, 0);
  page().innerHTML = `<div class="page">${head('Flashcards', seen ? `${many(seen, 'card')} seen so far, ${due} due today.` : 'Known cards come back after 1, 3, 7 and 21 days, so you repeat them just before you would forget.')}<div class="stack" id="deckBox">
    ${due ? '<section class="sheet"><h2>Due today</h2><p>Repeat these first.</p><p class="tools"><button type="button" class="btn primary" id="dueGo"></button></p></section>' : ''}
    <section class="sheet"><h2>A new set</h2><p>Twenty cards from one group of topics.</p><div class="tools">${groupChoice('cardsFrom', slugNow(), () => true)}<button type="button" class="btn${due ? '' : ' primary'}" id="cardsGo">Start</button></div></section></div></div>`;
  const box = el('deckBox');
  el('cardsGo').onclick = () => {
    const items = itemsOf(el('cardsFrom').dataset.value);
    when(items, box, () => { const cards = sorted(shuffled(items.flatMap(deckOf))).slice(0, 20); if (cards.length) return showDeck(box, cards, cardsPage); cardsPage(); showToast('There are no flashcards in this group yet. Choose another one.'); });
  };
  if (due) {
    el('dueGo').textContent = `Start (${due})`;
    el('dueGo').onclick = () => {
      const now = today(), late = topics.map((t, i) => i).filter(i => Object.values(saved[topics[i].id] || {}).some(c => c[1] <= now));
      const spots = Object.values(saved['~spotters'] || {}).some(c => c[1] <= now);
      when(late, box, () => (spots ? loadSpotters() : Promise.resolve([])).then(more => {
        const cards = late.flatMap(deckOf).concat(more).filter(c => ((saved[c.of] || {})[c.name] || [0, now + 1])[1] <= now);
        if (cards.length) showDeck(box, shuffled(cards), cardsPage); else { box.innerHTML = '<section class="sheet"><p>The cards that were due are no longer in the notes.</p></section>'; }
      }));
    };
  }
  land();
}

/* Clue cards for spotters */
let spotCards = null;
function loadSpotters() {
  if (spotCards || !PORTAL.spotters.file) return Promise.resolve(spotCards || []);
  return new Promise((done, failed) => {
    const s = document.createElement('script');
    s.src = PORTAL.spotters.file;
    s.onload = () => { spotCards = window.BDS_SPOTTERS.map(x => ({ q: x.clue, a: `<b>${x.answer}</b>${x.note ? `<span>${x.note}</span>` : ''}`, of: '~spotters', name: nameOf(x.clue), topic: -1 })); done(spotCards); };
    s.onerror = () => { s.remove(); failed(); };
    document.head.append(s);
  });
}

function spottersPage() {
  E.showPage(-1, 'Spotters');
  const count = PORTAL.spotters.count || 0;
  page().innerHTML = `<div class="page">${head('Spotters', 'Say what it is before you look.')}<div class="stack" id="deckBox">
    ${count ? `<section class="sheet"><h2>From a clue</h2><p>${count} descriptions of what lies on the table. Twenty at a time.</p><p class="tools"><button type="button" class="btn primary" id="spotGo">Start</button></p></section>` : ''}
    <section class="sheet"><h2>From a diagram</h2><p>A drawing with its labels hidden. Name each part, then tap it.</p><div class="tools">${groupChoice('spotFrom', slugNow(), i => !topics[i].unlabelled)}<button type="button" class="btn${count ? '' : ' primary'}" id="drawGo">Start</button></div></section></div></div>`;
  const box = el('deckBox'), at = here;
  if (count) el('spotGo').onclick = () => { box.innerHTML = loading; loadSpotters().then(cards => { if (at === here) showDeck(box, sorted(shuffled(cards)).slice(0, 20), spottersPage); }).catch(() => { spottersPage(); showToast('The cards did not load. Check the connection.'); }); };
  el('drawGo').onclick = () => {
    const items = itemsOf(el('spotFrom').dataset.value);
    when(items, box, () => {
      const all = shuffled(items.flatMap(i => { const t = topics[i]; return drawingsOf(t).map((p, n) => p.svg && !p.map ? [i, n] : null).filter(Boolean); }));
      let n = 0;
      const show = () => {
        if (!all.length) { box.innerHTML = '<section class="sheet"><p>These topics have no drawing with labels. Choose another group.</p><p class="tools"><button type="button" class="btn" onclick="spottersPage()">Back</button></p></section>'; return; }
        const [i, k] = all[n % all.length], fig = figure(topics[i], k, '');
        box.innerHTML = `<p class="deck-line"><span>${n % all.length + 1} of ${all.length}</span><a href="${E.link(i, 'diagrams')}">${esc(topics[i].title)}</a></p>`;
        box.append(fig);
        box.insertAdjacentHTML('beforeend', '<p class="tools"><button type="button" class="btn primary" data-do="next">Next drawing</button><button type="button" class="btn quiet" onclick="spottersPage()">Choose another group</button></p>');
        fig.draw();
        fig.hideLabels();
        box.querySelector('[data-do=next]').onclick = () => { n++; show(); window.scrollTo(0, 0); };
      };
      show();
    });
  };
  land();
}

/* An exam question from anywhere in the subject, and how the attempts so far went. */
function examPage() {
  E.showPage(-1, 'Exam');
  const list = topics.flatMap((t, i) => (attempts()[t.id] || []).map(a => [i, a])).sort((a, b) => b[1].timestamp.localeCompare(a[1].timestamp));
  const work = store.json(mine('exam'), null), open = work && topics.findIndex(t => t.id === work.id);
  const mean = list.length ? Math.round(list.reduce((n, x) => n + x[1].total / (x[1].outOf || FULL), 0) / list.length * FULL * 2) / 2 : 0, weak = list.length > 1 && weakest(list.map(x => x[1]));
  page().innerHTML = `<div class="page">${head('Exam', 'One 15-mark question, 25 minutes, then you mark it with the same scheme an examiner uses.')}<div class="stack" id="examBox">
    ${open >= 0 && work ? `<section class="sheet"><h2>An answer is waiting</h2><p>${esc(topics[open].title)}</p><p class="tools"><a class="btn primary" href="${E.link(open, 'exam')}">Go on</a></p></section>` : ''}
    <section class="sheet"><h2>Draw a question</h2><div class="tools">${groupChoice('examFrom', '', i => i !== PORTAL.sheet, 'All topics')}<button type="button" class="btn primary" id="examGo">Draw a question</button></div></section>
    ${list.length ? `<section class="sheet"><h2>Your attempts</h2><p>${many(list.length, 'attempt')}, ${mean} of ${FULL} on average, ${gradeOf(mean, FULL).toLowerCase()}.${weak ? ` Weakest part so far: ${esc(weak.part.toLowerCase())}.` : ''}</p>${attemptsHtml(list.slice(0, 30))}</section>` : ''}</div></div>`;
  const box = el('examBox');
  el('examGo').onclick = () => {
    const items = itemsOf(el('examFrom').dataset.value).filter(i => i !== PORTAL.sheet), i = items[Math.floor(Math.random() * items.length)];
    when([i], box, () => { const q = questionsFor(topics[i]); showExam(box, i, q[Math.floor(Math.random() * q.length)], examPage); box.insertAdjacentHTML('afterbegin', `<p class="deck-line"><span>${esc(topics[i].category)}</span><button type="button" class="link" onclick="examPage()">Draw another</button></p>`); });
  };
  land();
}

/* All drawings, small, by group. A group is loaded when it is opened. */
function diagramsPage() {
  E.showPage(-1, 'Diagrams');
  const now = slugNow();
  page().innerHTML = `<div class="page">${head('Diagrams', 'Tap a drawing to see it large.')}<div id="gallery">${E.parts().map(p => (p.name ? `<h2 class="part-name">${esc(p.name)}</h2>` : '') + `<div class="cats">${p.cats.map(c => `<details class="cat plain" data-slug="${c.slug}"><summary><span>${esc(c.name)}</span><small>${c.items.length}</small></summary><div></div></details>`).join('')}</div>`).join('')}</div></div>`;
  const seen = new IntersectionObserver(list => list.forEach(e => {
    if (!e.isIntersecting) return;
    seen.unobserve(e.target);
    const [i, n] = e.target.dataset.at.split('.').map(Number), paper = e.target.querySelector('.paper');
    paper.innerHTML = drawingHtml(topics[i], n);
    if (!drawingsOf(topics[i])[n].svg) return;
    if (isLight()) BdsDiagram.light(paper.firstElementChild);
    paper.style.background = BdsDiagram.ground(paper.firstElementChild);
  }), { rootMargin: '400px 0px' });
  running.add(() => seen.disconnect());
  el('gallery').addEventListener('toggle', e => {
    const group = e.target, box = group.lastElementChild;
    if (!group.matches('.cat') || !group.open || box.firstChild) return;
    const items = itemsOf(group.dataset.slug);
    when(items, box, () => {
      box.innerHTML = `<div class="thumbs">${items.flatMap(i => drawingsOf(topics[i]).map((p, n) => `<button type="button" class="thumb" data-at="${i}.${n}"><span class="paper"></span><span>${esc(p.title)}</span></button>`)).join('')}</div>`;
      box.querySelectorAll('.thumb').forEach(b => {
        seen.observe(b);
        const [i, n] = b.dataset.at.split('.').map(Number), t = topics[i];
        b.onclick = () => BdsDiagram.open(drawingsOf(t)[n].title, () => { const d = document.createElement('div'); d.innerHTML = drawingHtml(t, n); return d.firstElementChild; }, !drawingsOf(t)[n].src, E.link(i));
      });
    });
  }, true);
  const first = document.querySelector(`#gallery [data-slug="${now}"]`);
  if (first) first.open = true;
  land();
}

function notesPage() {
  E.showPage(-1, 'Your notes');
  const list = topics.map((t, i) => i).filter(i => E.hasNote(i)), text = i => store.get(NOTE + topics[i].id);
  page().innerHTML = `<div class="page">${head('Your notes', list.length ? `${many(list.length, 'topic')} with notes. They are kept only in this browser on this device.` : 'Nothing yet. Open a topic and choose Notes to write your first one.')}
    ${list.length ? `<div class="tools"><label class="pick grow"><span class="hide">Search your notes</span><input type="search" id="noteSearch" placeholder="Search your notes"></label><button type="button" class="btn" id="noteFile">Save all as a file</button></div>` : '<p><a class="btn primary" href="#/">All topics</a></p>'}
    <div class="stack" id="noteList">${list.map(i => `<section class="sheet" data-i="${i}"><h2><a href="${E.link(i, 'notes')}">${esc(topics[i].title)}</a></h2><p class="note-text">${esc(text(i))}</p></section>`).join('')}</div></div>`;
  if (list.length) {
    el('noteSearch').oninput = e => { const words = E.words(e.target.value); document.querySelectorAll('#noteList > section').forEach(s => { const all = s.textContent.toLowerCase(); s.hidden = !words.every(w => all.includes(w)); }); };
    el('noteFile').onclick = () => E.saveFile(`${PORTAL.key}-notes.txt`, `${PORTAL.name}: your notes\n\n` + list.map(i => `${i + 1}. ${topics[i].title}\n\n${text(i).trim()}\n`).join('\n\n'));
  }
  land();
}

/* ============================== 13. Voice Walk ============================== */

let voices = [], voice = null, voiceTopic = -1, voicePart = 'master', isAudioPlaying = false;
let rate = 1, voiceAt = [], sentences = [], sentenceAt = 0, utteranceNow = null, voiceTotal = 0, voiceSpent = 0, voiceTick = 0;

function findVoices() {
  if (!('speechSynthesis' in window)) return;
  const update = () => {
    const all = window.speechSynthesis.getVoices();
    if (!all || !all.length) return;
    const pick = lang => {
      const near = all.filter(v => v.lang && v.lang.toLowerCase().replace('_', '-').startsWith(lang));
      return near.find(v => /natural|neural|online|google|samantha|karen|daniel|rishi|veena/i.test(v.name)) || near[0] || null;
    };
    voices = [['auto', 'Auto', null], ['us', 'US', pick('en-us')], ['gb', 'UK', pick('en-gb')], ['in', 'India', pick('en-in')], ['au', 'Australia', pick('en-au')]].filter(v => v[0] === 'auto' || v[2]);
    const chosen = voices.find(v => v[0] === store.get('bds_curated_voice_key')) || voices[0];
    voice = chosen[2];
    E.playerChoices('voice', voices.map(v => [v[0], v[1]]), chosen[0]);
  };
  update();
  if (window.speechSynthesis.onvoiceschanged !== undefined) window.speechSynthesis.onvoiceschanged = update;
}

function onVoiceSelected(key) {
  store.set('bds_curated_voice_key', key);
  voice = (voices.find(v => v[0] === key) || [])[2] || null;
  if (isAudioPlaying) { window.speechSynthesis.cancel(); speakSentence(); }
}

/* Words to say. What is only for the eye stays silent: book pages, text drawings. */
const SAY = PORTAL.speech.map(([short, full]) => [new RegExp('\\b' + short.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g'), full]);
function speakable(html) {
  const box = document.createElement('div');
  box.innerHTML = html;
  box.querySelectorAll('.cite, pre, svg').forEach(x => x.remove());
  box.querySelectorAll('tr').forEach(r => r.replaceWith([...r.children].map(c => c.textContent.trim()).filter(Boolean).join(', ') + '.\n'));
  box.querySelectorAll('p, li, h3, h4, blockquote, br, span').forEach(x => x.after('\n'));
  let s = box.textContent;
  SAY.forEach(([rx, full]) => { s = s.replace(rx, full); });
  return s.replace(/[ \t]+([.,;:])/g, '$1').replace(/\(\s*\)/g, '').replace(/[ \t]{2,}/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}

/* What can be listened to in a topic, in blocks: the sections of the answer, or the questions of the viva. */
const VOICE_PARTS = [['master', 'The answer'], ['layman', 'In simple words'], ['viva', 'Viva questions']];
function voiceBlocks(i, part) {
  const t = topics[i], block = (name, html) => ({ name: bare(name), text: speakable(html) });
  const all = part === 'viva' ? (t.viva || []).filter(v => v.a).map((v, n) => block(v.q, `<p>Question ${n + 1}. ${v.q}</p><p>Answer: ${v.a}</p>`))
    : part === 'layman' ? [t.simple && block(t.simple.title || 'In simple words', t.simple.html), t.points && block('Remember this', t.points.map(p => `<p>${p}</p>`).join(''))]
    : [block(t.lead ? 'Key point' : 'Start', `<p>${esc(t.title)}.</p>${t.lead ? `<p>Key point: ${t.lead}</p>` : ''}`), ...t.sections.map(s => block(s.title, `<h3>${s.title}.</h3>${s.html}`))];
  return all.filter(b => b && b.text);
}
const secondsOf = blocks => Math.max(10, blocks.reduce((n, b) => n + b.text.split(/\s+/).length, 0) / 145 * 60);
const voiceTopicNow = () => topicAt >= 0 ? topicAt : voiceTopic >= 0 ? voiceTopic : E.nextTopic().index;

/* The headphones: starts the open topic at once, with the part whose tab is open. Pressed again, it pauses. */
function voiceWalk() {
  const closed = el('masterAudioDock').classList.contains('hidden');
  if (isAudioPlaying || !closed && (topicAt < 0 || topicAt === voiceTopic)) return togglePlayPauseAudio();
  const i = voiceTopicNow();
  E.need([i]).then(() => playPart(i, voiceBlocks(i, tabAt).length && topicAt >= 0 && tabAt !== 'master' && ['layman', 'viva'].includes(tabAt) ? tabAt : 'master')).catch(() => showToast('The topic did not load. Check the connection.'));
}

/* The list above the player: what to listen to, and where to go on in it. */
function voiceList() {
  const now = voiceAt.filter(b => b.at <= sentenceAt).length - 1, next = store.get('bds.voice.next') === '1';
  const row = (value, name, on, end) => `<button type="button" role="option" data-value="${value}" aria-selected="${on}"><span>${esc(name)}</span>${end ? `<small>${end}</small>` : ''}</button>`;
  const parts = VOICE_PARTS.map(([part, name]) => [part, name, voiceBlocks(voiceTopic, part)]).filter(x => x[2].length);
  document.querySelector('.player-part .player-menu').innerHTML = `<p>Listen to</p><div role="listbox" aria-label="Listen to">${parts.map(([part, name, blocks]) => row(part, name, part === voicePart, `${Math.max(1, Math.round(secondsOf(blocks) / rate / 60))} min`)).join('')}</div>
    ${voiceAt.length > 1 ? `<p>Go to</p><div role="listbox" aria-label="Go to">${voiceAt.map((b, n) => row(b.at, b.name, n === now)).join('')}</div>` : ''}
    <div class="player-then"><button type="button" role="switch" aria-checked="${next}" onclick="store.set('bds.voice.next', this.getAttribute('aria-checked') === 'true' ? '0' : '1'); this.setAttribute('aria-checked', String(store.get('bds.voice.next') === '1'))">Then play the next topic<i></i></button></div>`;
  E.togglePlayerMenu('part');
}
function onVoicePart(value) {
  if (!/^\d+$/.test(value)) return playPart(voiceTopic, value);
  onAudioScrub((+value + 0.01) / sentences.length * 100);
  if (!isAudioPlaying) togglePlayPauseAudio();
}

function playPart(i, part) {
  if (!('speechSynthesis' in window)) return showToast('This browser cannot read aloud. Try Chrome, Edge or Safari.');
  if (!topics[i].ready) return void E.need([i]).then(() => playPart(i, part)).catch(() => showToast('The topic did not load. Check the connection.'));
  stopSaying();
  if (!voiceBlocks(i, part).length) part = 'master';
  voiceTopic = i;
  voicePart = part;
  el('masterAudioDock').classList.remove('hidden');
  el('audioDockTrackTitle').textContent = VOICE_PARTS.find(p => p[0] === part)[1];
  el('audioDockChapterTitle').textContent = `${i + 1}. ${topics[i].title}`;
  window.speechSynthesis.cancel();
  clearInterval(voiceTick);
  voiceAt = voiceBlocks(i, part);
  sentences = [];
  voiceAt.forEach(b => {
    b.at = sentences.length;
    sentences.push(...(b.text.match(/[^.!?\n]+[.!?\n]+(?:\s+|$)|[^.!?\n]+$/g) || [b.text]).map(s => s.trim()).filter(s => /[\p{L}\p{N}]/u.test(s)));
  });
  sentenceAt = 0;
  voiceSpent = 0;
  voiceTotal = secondsOf(voiceAt) / rate;
  isAudioPlaying = true;
  voiceClock();
  voiceButtons();
  speakSentence();
  voiceTick = setInterval(() => { if (isAudioPlaying) { voiceSpent = Math.min(voiceTotal, voiceSpent + 0.5); voiceClock(); } }, 500);
}

function voiceClock() {
  const text = sec => clockText(Math.floor(sec));
  el('audioCurrentTime').textContent = text(voiceSpent);
  el('audioDuration').textContent = text(voiceTotal);
  E.playerAt(voiceTotal ? voiceSpent / voiceTotal * 100 : 0);
}

function newUtterance(words) {
  const u = new SpeechSynthesisUtterance(words);
  u.rate = rate;
  if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en';
  return u;
}

function speakSentence() {
  if (!isAudioPlaying) return;
  if (sentenceAt >= sentences.length) {
    isAudioPlaying = false;
    clearInterval(voiceTick);
    voiceSpent = voiceTotal;
    voiceClock();
    sentenceAt = 0;
    voiceButtons();
    if (store.get('bds.voice.next') === '1') changeTrack(1);
    return;
  }
  // cancel() also ends the old sentence: only the current one may move on
  const u = utteranceNow = newUtterance(sentences[sentenceAt]);
  u.onend = () => { if (isAudioPlaying && u === utteranceNow) { sentenceAt++; speakSentence(); } };
  // a browser that waits for a tap before it speaks: show the play button instead of running through the text in silence
  u.onerror = e => { if (e.error === 'not-allowed' && u === utteranceNow) { isAudioPlaying = false; voiceButtons(); } else u.onend(); };
  window.speechSynthesis.speak(u);
}

function togglePlayPauseAudio() {
  if (!sentences.length || el('masterAudioDock').classList.contains('hidden')) return voiceWalk();
  if (!isAudioPlaying && sentenceAt === 0 && voiceSpent) return playPart(voiceTopic, voicePart);
  isAudioPlaying = !isAudioPlaying;
  // cancel() stops at once; playing again starts from the same sentence
  if (!isAudioPlaying) window.speechSynthesis.cancel();
  voiceButtons();
  speakSentence();
}

function setAudioPlaybackRate(value) {
  voiceSpent *= rate / value;
  voiceTotal *= rate / value;
  rate = value;
  E.playerChoose('speed', String(value));
  voiceClock();
  if (isAudioPlaying) { window.speechSynthesis.cancel(); speakSentence(); }
}

function onAudioScrub(value) {
  if (!sentences.length) return;
  const part = parseFloat(value) / 100;
  sentenceAt = Math.min(sentences.length - 1, Math.floor(part * sentences.length));
  voiceSpent = part * voiceTotal;
  voiceClock();
  if (isAudioPlaying) { window.speechSynthesis.cancel(); speakSentence(); }
}

function changeTrack(step) {
  const next = voiceTopic + step;
  if (!topics[next]) return;
  if (topicAt === voiceTopic) window.location.hash = E.link(next, tabAt === 'master' ? '' : tabAt);
  playPart(next, voicePart);
}
const prevAudioTrack = () => changeTrack(-1), nextAudioTrack = () => changeTrack(1);

function closeAudioDock() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  clearInterval(voiceTick);
  isAudioPlaying = false;
  sentences = [];
  el('masterAudioDock').classList.add('hidden');
  voiceButtons();
}

function voiceButtons() {
  const b = el('audioDockPlayPauseBtn'), shape = isAudioPlaying ? '<rect x="6" y="4" width="4" height="16" rx="1.5"/><rect x="14" y="4" width="4" height="16" rx="1.5"/>' : '<polygon points="6 4 20 12 6 20 6 4"/>';
  b.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${shape}</svg>`;
  b.setAttribute('aria-label', isAudioPlaying ? 'Pause' : 'Play');
  el('masterAudioDock').classList.toggle('is-playing', isAudioPlaying);
  el('voiceBtn').classList.toggle('on', isAudioPlaying);
}

/* ============================== 14. Offline copy ============================== */

const KEEP = 'bds.' + PORTAL.key;
const canKeep = 'serviceWorker' in navigator && window.isSecureContext && window.location.protocol !== 'file:' && 'caches' in window;
const pageFiles = () => [...document.querySelectorAll('script[src], link[rel=stylesheet]')].map(x => x.src || x.href).filter(u => u.includes('portal-core/'));
const allFiles = () => [...new Set([window.location.pathname, ...pageFiles(), ...['jakarta', 'jakarta-ext', 'newsreader-600'].map(f => `portal-core/${f}.woff2`), ...PORTAL.store.files, ...(PORTAL.spotters.file ? [PORTAL.spotters.file] : []), ...PORTAL.store.pictures].map(u => new URL(u, document.baseURI).href))];

/* Old copies of files that have a newer version are thrown away. */
function sweepCache() {
  caches.open(KEEP).then(async c => {
    const now = new Set(allFiles()), names = new Set([...now].map(u => u.split('?')[0]));
    (await c.keys()).forEach(r => { if (r.url.includes('?v=') && names.has(r.url.split('?')[0]) && !now.has(r.url)) c.delete(r); });
  }).catch(() => {});
}

function offlineCard() {
  const card = el('offline');
  if (!canKeep) return;
  const [text, button] = [card.querySelector('p'), card.querySelector('button')], size = `about ${Math.max(1, Math.round(PORTAL.store.bytes / 1e6))} MB`;
  caches.open(KEEP).then(c => c.keys()).then(keys => {
    const have = new Set(keys.map(r => r.url)), missing = () => allFiles().filter(u => !have.has(u));
    const show = () => {
      const left = missing().length;
      text.textContent = left ? `Topics you have opened can be read again without a connection. To have all of them, save the subject on this device (${size}).` : 'The whole subject is saved on this device and opens without a connection.';
      button.textContent = 'Save the subject';
      button.hidden = !left;
      card.hidden = false;
    };
    button.onclick = async () => {
      const list = missing(), total = list.length, c = await caches.open(KEEP);
      button.disabled = true;
      let done = 0;
      const next = async () => { while (list.length) { const u = list.shift(); const a = await fetch(u); if (!a.ok) throw 0; await c.put(u, a); have.add(u); button.textContent = `Saving, ${Math.round(++done / total * 100)}%`; } };
      try { await Promise.all([next(), next(), next(), next()]); showToast('Saved. The subject now opens without a connection.'); } catch (e) { showToast('Not everything could be saved. Check the connection and the free space, then try again.'); }
      button.disabled = false;
      show();
    };
    show();
  }).catch(() => {});
}

/* ============================== 15. Start ============================== */

function onDone(i, done) {
  document.querySelectorAll('.done-btn').forEach(b => { b.outerHTML = doneButton(); });
  if (el('dashCount')) dashNumbers();
  if (i === topicAt && done) showToast('Marked as done');
}

function onThemeChange() {
  document.querySelectorAll('.drawing').forEach(f => f.draw());
  document.querySelectorAll('.thumb .paper svg').forEach(s => { const b = s.closest('.thumb'), [i, n] = b.dataset.at.split('.').map(Number); s.parentElement.innerHTML = drawingHtml(topics[i], n); if (isLight()) BdsDiagram.light(b.querySelector('svg')); });
}

E.init({ portalKey: PORTAL.key, storeKey: PORTAL.storeKey, name: PORTAL.name, logo: PORTAL.logo, hubUrl: PORTAL.hubUrl, pdfUrl: PORTAL.pdfUrl, sources: PORTAL.sources,
  dashboard: PORTAL.dashboard, searchPlaceholder: PORTAL.searchPlaceholder, store: PORTAL.store, topics, onDone, onThemeChange });
E.setTheme(document.documentElement.dataset.theme);
findVoices();

history.scrollRestoration = 'manual';
let keepPlace = 0;
const keepNow = () => { clearTimeout(keepPlace); history.replaceState({ ...history.state, y: Math.round(window.scrollY) }, ''); };
window.addEventListener('scroll', () => { clearTimeout(keepPlace); keepPlace = setTimeout(keepNow, 120); }, { passive: true });
document.addEventListener('click', e => { if (e.target.closest('a[href]')) keepNow(); }, true);  // a tap right after scrolling
window.addEventListener('hashchange', openAddress);
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#/"]'); if (a && a.getAttribute('href') === (window.location.hash || '#/')) { window.scrollTo(0, 0); E.drawer(false); } });
window.addEventListener('beforeunload', () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); });
openAddress(true);

if (canKeep) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(sweepCache).catch(() => {}));
