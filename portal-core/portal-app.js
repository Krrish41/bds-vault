/**
 * BDS Clinical Vault: everything inside a portal's frame. One file for all portals.
 *
 * What differs between subjects comes from the PORTAL and CHAPTERS objects that portal_build.py writes into index.html,
 * never from code here. The text of a topic arrives as finished HTML; Portal.build() in portal_build.py names its parts.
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
/* What was pressed is gone when the next step of an exam or the next drawing is drawn. The keyboard goes on at the button of the same name, or at the beginning of the new step. */
function nextStep(box, draw) {
  const b = document.activeElement, inside = b !== box && box.contains(b);
  draw();
  const now = document.activeElement;
  if (!inside || now !== box && box.contains(now)) return;
  const same = b.dataset.do && box.querySelector(`[data-do="${b.dataset.do}"]`);
  if (!same) box.tabIndex = -1;
  (same || box).focus({ preventScroll: true });
}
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
    if (i === PORTAL.sheet) askedOn('sheet', params);
    if (i < 0) notFound(slug); else topicPage(i, params.get('tab'));
  },
  simulator: (_, params) => examPage(params), spotters: (_, params) => spottersPage(params), flashcards: (_, params) => cardsPage(params), diagrams: (_, params) => diagramsPage(params), 'my-notes': () => notesPage(),
  cheatsheet: (_, params) => { const q = params.toString(); E.keepStep(null, E.link(PORTAL.sheet) + (q ? '?' + q : '')); askedOn('sheet', params); topicPage(PORTAL.sheet); },
  audio: () => { E.keepStep(null, '#/'); dashboard(); voiceWalk(); },
  notes: () => { E.keepStep(null, '#/'); dashboard(); window.location.href = PORTAL.pdfUrl; }   // Back leads to the dashboard, not to the PDF again
};

function openAddress(first) {
  const [path, query] = window.location.hash.replace(/^#\/?/, '').split('?');
  const [name, slug] = path.split('/');
  const steps = history.state ? !!history.state.inside + !!history.state.zoom : 0;
  if (steps) {   // a set of cards or a large drawing that was open is over; its place in the history goes too, and the page under it opens where it stood
    window.addEventListener('popstate', () => openAddress(first), { once: true });
    history.go(-steps);
    if (first !== true) return;
  }
  if (first !== true) E.clearAway();   // at the start only the end of a session can be open, and that has to be seen
  here++;
  topicAt = -1;
  leavePage();
  stay();
  to = {};
  document.documentElement.classList.remove('bar-away');
  let word = slug || '';
  try { word = decodeURIComponent(word); } catch (e) { /* a broken address is looked up as it is */ }
  PAGES[Object.keys(PAGES).includes(name) ? name : ''](word.trim().toLowerCase(), new URLSearchParams(query || ''));
  shown = pathNow();
  if (first !== true && !page().contains(document.activeElement)) page().focus({ preventScroll: true });
}

/* Going back, or a refresh, returns to the place on the page: the row, drawing or section that stood there stands there again, whatever has changed above it, and what was open is open.
   Anything else opens at the top. A step in the history of the browser holds what standing() gives:
     y      how far the page was scrolled
     place  [which row, drawing or section, how far it stood from the top of the window, the number of the link in it that was opened with a key]
     open   [[group, how many drawings or hits it showed]]; "" is the list of hits or the whole gallery, "#3" the fourth fold of the page
   A page is not always there at once: a topic loads, the last card and the letters come later. "to" is where it has to stand until it does, or until the reader does something. */
let to = null, late = 0;   // {}: the page still loads
let put = 0, moved = 0;   // where arrive() has put the page; something else has moved it
let shown = '';   // whose page is drawn: for some milliseconds after Back or a tap the address is new already and the page is still the old one
const pathNow = () => window.location.hash.split('?')[0];
const NAMED = ['i', 'at', 'n', 'slug', 'name'], PLACES = 'section[id], ' + NAMED.map(k => `[data-${k}]`).join();
const folds = () => [...page().querySelectorAll('details:not([data-slug])')];
function standing(near) {
  const from = [near, ...document.elementsFromPoint(window.innerWidth / 2, window.innerHeight / 2)].find(x => x && page().contains(x) && x.closest(PLACES));
  const b = from && from.closest(PLACES), key = b && NAMED.find(k => b.dataset[k] !== undefined);
  return { y: Math.round(window.scrollY),
    place: b && [b.id ? '#' + CSS.escape(b.id) : `${b.tagName}[data-${key}="${CSS.escape(b.dataset[key])}"]`, Math.round(b.getBoundingClientRect().top), from === near && near.matches(':focus-visible') ? linksIn(b).indexOf(near) : undefined],
    open: [...page().querySelectorAll('[data-slug][open], #gallery, .hits')].map(x => [x.dataset.slug || '', x.querySelectorAll('.thumb, .hit').length]).concat(folds().flatMap((d, n) => d.open ? [['#' + n]] : [])) };
}
const linksIn = b => [b, ...b.querySelectorAll('a[href], button')];
const openThen = () => to && history.state && history.state.open && new Map(history.state.open);
const unfold = open => open && folds().forEach((d, n) => { if (open.has('#' + n)) d.open = true; });

/* The page of an address is drawn. first: what it shows when nobody has been here before. */
function land(first) {
  const then = history.state || {};
  E.watchTitle();
  unfold(openThen());
  if ('y' in then) return goTo(then);
  stay();
  if (first) first.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
}
function goTo(then) {
  stay();
  to = then;
  late = setTimeout(giveUp, 10000);
  arrive();
  if (!to) return;
  grown.observe(page());
  document.fonts.ready.then(() => { if (to === then) arrive(); });
}
/* The page has become shorter and the place is gone. But not while something is still on its way: on a weak line a long gallery fills for a minute. */
function giveUp() { if (page().querySelector('.wait')) late = setTimeout(giveUp, 10000); else { arrive(); stay(); } }
/* Rows out of sight have a guessed height (content-visibility); with this class they get their real one. */
function arrive() {
  if (moved) return;
  document.documentElement.classList.add('landing');
  const { y, place } = to, b = place && [...page().querySelectorAll(place[0])].find(x => x.getClientRects().length), off = () => b && y ? b.getBoundingClientRect().top - place[1] : window.scrollY - y;
  const end = document.documentElement.scrollHeight - window.innerHeight, go = top => window.scrollTo(0, Math.max(0, Math.min(top, end)));   // never beyond the end: an iPhone believes in such a place for a moment (bugs.webkit.org, 179735)
  go(y);
  if (b && y) go(window.scrollY + off());
  put = window.scrollY;
  if (place && !b || Math.abs(off()) > 2 || page().querySelector('.wait') || document.fonts.status === 'loading') return;   // not all of it is here
  stay();
  const link = b && linksIn(b)[place[2]];
  if (link) link.focus({ preventScroll: true });
}
function stay() {
  to = null;
  clearTimeout(late);
  clearTimeout(moved);
  moved = 0;
  grown.disconnect();
  requestAnimationFrame(() => requestAnimationFrame(() => { if (!to) document.documentElement.classList.remove('landing'); }));
}
const grown = new ResizeObserver(() => { if (to) arrive(); });
['wheel', 'pointerdown', 'keydown'].forEach(n => window.addEventListener(n, () => { if (to && 'y' in to) stay(); }, { capture: true, passive: true }));
/* The status bar of an iPhone, a screen reader and in some browsers the scroll bar send nothing but the scroll itself. It counts when the page stays away: with much to do, an iPhone tells the old place
   for a moment after arrive() (bugs.webkit.org, 236312). Its own bars come and go by less than 120 px. */
const away = () => to && 'y' in to && Math.abs(window.scrollY - put) > 120;
window.addEventListener('scroll', () => {
  if (moved || !away()) return;
  moved = setTimeout(() => { moved = 0; if (away()) { stay(); keepNow(); } else if (to) arrive(); }, 300);
}, { passive: true });

const running = new Set();   // things that must stop when the page changes
function leavePage() { running.forEach(stop => stop()); running.clear(); }

const loading = '<div class="wait" role="status"><i></i><i></i><i></i><span class="hide">Loading</span></div>';

/* Calls draw() when the topics are here, unless the reader has moved on. also(): a promise of something else that has to come first. */
function when(indexes, box, draw, also) {
  const at = here;
  if (E.has(indexes) && !also) return draw();
  box.innerHTML = loading;
  Promise.all([E.need(indexes), also && also()]).then(() => { if (at === here) draw(); }).catch(() => {
    if (at !== here) return;
    box.innerHTML = '<div class="sheet" role="alert"><p>This part did not load. Check the connection and try again.</p><p><button type="button" class="btn primary">Try again</button></p></div>';
    box.querySelector('button').onclick = () => when(indexes, box, draw, also);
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

let toWord = false;   // the topic was chosen in the list of what a search found: it opens at the word
function topicPage(i, wanted) {
  const t = topics[i], total = topics.length, search = toWord && !wanted;
  toWord = false;
  topicAt = i;
  tabAt = 'master';
  places = {};
  E.showPage(i);
  page().innerHTML = `<div class="page topic">
    <header class="topic-head"><a class="topic-cat" href="#/contents/${E.slug(t.category)}">${icon('left', 16)}${esc(t.category)}</a><h1>${esc(t.title)}</h1>
      <div class="topic-line"><p><span>Topic ${i + 1} of ${total}</span><span>${t.readMinutes} min</span>${BOOKS}</p><div class="topic-tools">${doneButton()}${readingMenu()}</div></div></header>
    <div class="tabs" id="tabs"></div><div id="tabPage" tabindex="-1"></div></div>`;
  readingButtons();
  when([i], el('tabPage'), () => {
    const words = E.searchWords();
    if (search) wanted = tabWith(t, words);
    if (hasTab(t, wanted)) tabAt = wanted;
    if (search) E.keepStep(history.state, E.link(i, tabAt === 'master' ? '' : tabAt));   // Back and a refresh find the tab that was opened
    drawTabs(t);
    drawTab();
    land();
    if (words.length) showWords(words, search);
    if (topics[i + 1] && !topics[i + 1].ready) (window.requestIdleCallback || setTimeout)(() => E.need([i + 1]).catch(() => {}));
  });
}

/* The same word in every subject; it opens the list of books, each with its full name first and its short name after it. */
const BOOKS = PORTAL.sources.length ? '<span><button type="button" class="link" data-testid="source-legend" onclick="CoreEngine.openBooks()">Books</button></span>' : '';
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
  const watch = new IntersectionObserver(all => { const e = all.pop(); bar.classList.toggle('stuck', !e.isIntersecting && e.boundingClientRect.top < 200); });
  watch.observe(document.querySelector('.topic-head'));
  running.add(() => watch.disconnect());
}
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* The tab stays where the reader left it when they come back to it within the same topic. */
let places = {};
function openTab(name) {
  if (name === tabAt || topicAt < 0) return;
  const bar = el('tabs'), begin = () => el('tabPage').getBoundingClientRect().top + window.scrollY - bar.offsetHeight - 16 - parseFloat(getComputedStyle(bar).top);
  const down = window.scrollY > begin() - 2;   // the title of the topic is out of sight
  places[tabAt] = standing();
  tabAt = name;
  E.keepStep(history.state, E.link(topicAt, name === 'master' ? '' : name));
  drawTab();
  const then = places[name];
  if (then) unfold(new Map(then.open));
  if (down) { if (then && then.y > begin()) goTo(then); else window.scrollTo(0, begin()); }
  keepNow();
}

function drawTab() {
  const t = topics[topicAt], box = el('tabPage'), row = el('tabs').firstElementChild;
  leaveTab();
  row.querySelectorAll('[role=tab]').forEach(b => { const on = b.dataset.tab === tabAt; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on) row.scrollLeft = b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2; });
  box.setAttribute('role', 'tabpanel');   // not before there are tabs: a topic that did not load has none
  box.setAttribute('aria-label', row.querySelector('[aria-selected=true]').textContent);
  box.innerHTML = '';
  TAB[tabAt](t, box);
  if (!['exam', 'notes'].includes(tabAt)) box.insertAdjacentHTML('beforeend', topicEnd());
  tidyTables(box);
  levels(box);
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
/* For whoever hears the page, headings go down one level at a time, also where the notes leave one out. What they look like stays. */
function levels(box) {
  let above = [];   // [its own level, the level that is told]
  box.querySelectorAll('h2, h3, h4').forEach(h => {
    const own = +h.tagName[1];
    above = above.filter(a => a[0] < own);
    const told = above.length ? above[above.length - 1][1] + 1 : 2;
    if (told !== own) h.setAttribute('aria-level', told);
    above.push([own, told]);
  });
}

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
  document.querySelectorAll('.sizes button').forEach(b => { b.onclick = () => { store.set('bds.read.size', b.dataset.size); root.style.setProperty('--read', b.dataset.size); mark(); growNotes(); }; });
  if (el('pagesSwitch')) el('pagesSwitch').onclick = () => { store.set('bds.read.pages', root.classList.toggle('no-cites') ? '0' : '1'); mark(); };
  mark();
}

/* After a search: the tab that holds the words, the words marked in it as long as the search is on, and the page moved to the first of them. */
function tabWith(t, words) {
  const parts = { master: [t.lead, t.sections, t.tables], viva: [t.viva, t.quick], layman: [t.simple, t.points], types: [t.types], diagrams: [t.draw], quiz: [t.cards] };
  const count = name => { const text = E.fold(JSON.stringify(parts[name] || '').replace(/<[^>]+>/g, ' ')); return words.filter(w => text.includes(w)).length; };
  return Object.keys(parts).map(n => [count(n), n]).reduce((best, x) => x[0] > best[0] ? x : best)[1];
}
function showWords(words, go) {
  const marks = window.Highlight && CSS.highlights;   // not in Firefox before version 140, nor on an iPhone before iOS 17.2
  if (!marks && !go) return;
  const found = [], rx = E.pattern(words), walk = document.createTreeWalker(el('tabPage'), NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) for (const m of walk.currentNode.data.matchAll(rx)) {
    const r = new Range();
    r.setStart(walk.currentNode, m.index);
    r.setEnd(walk.currentNode, m.index + m[0].length);
    found.push(r);
  }
  if (!found.length) return;
  if (marks) { marks.set('found', new Highlight(...found)); running.add(() => marks.delete('found')); }
  if (!go) return;
  /* To the place where the words stand together, as in the line that the list shows; without one, to the first of them. Never into the list of sections at the top. */
  const places = found.filter(r => !r.startContainer.parentElement.closest('.jump')), at = places.find(r => r.startContainer.data.slice(r.startOffset).search(E.phrase(words)) === 0) || places[0] || found[0];
  const near = at.startContainer.parentElement, fold = near.closest('details'), table = near.closest('.table'), box = () => at.getBoundingClientRect();
  if (fold) fold.open = true;
  if (table) table.scrollLeft += Math.max(0, box().right - table.getBoundingClientRect().right + 60);   // clear of the shade at its side
  if (box().top > window.innerHeight * 0.8) window.scrollBy(0, box().top - window.innerHeight * 0.4);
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
    ${parts.length > 3 && topicAt !== PORTAL.sheet ? `<details class="fold"><summary>Sections in this answer (${parts.length})</summary><ol class="jump">${parts.map((s, n) => `<li><button type="button" data-part="${n}">${s.title}</button></li>`).join('')}</ol></details>` : ''}
    ${answerHtml(t)}
    ${t.questions && askedCount(t.questions) ? `<details class="fold"><summary>Likely exam questions (${askedCount(t.questions)})</summary><div class="prose">${questionsHtml(t.questions)}</div></details>` : ''}
  </article>`;
  box.querySelectorAll('[data-part]').forEach(b => { b.onclick = () => { const to = el('part' + b.dataset.part); to.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); to.querySelector('h2').tabIndex = -1; to.querySelector('h2').focus({ preventScroll: true }); }; });
  if (topicAt === PORTAL.sheet) sheetSearch(box, t);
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
    (tables.length ? `<section class="sheet answer"><h2 class="${t.types ? 'group-name' : 'hide'}">Tables in this topic</h2>${tables.map(x => `<div class="one-table">${x.title ? `<h3>${x.title}</h3>` : ''}<div class="prose">${x.html}</div></div>`).join('')}</section>` : '');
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

/* One drawing with its buttons. */
function figure(t, n, title) {
  const box = document.createElement('figure'), it = drawingsOf(t)[n], canHide = !it.src;
  box.className = 'drawing';
  box.setAttribute('aria-label', it.title);
  box.innerHTML = `${title ? `<h2>${title}</h2>` : ''}<div class="paper"></div><figcaption><button type="button" class="btn" data-do="zoom">Zoom</button>${canHide ? '<button type="button" class="btn" data-do="hide" aria-pressed="false">Hide labels</button>' : ''}<span class="small" role="status"></span></figcaption>`;
  const paper = box.querySelector('.paper'), hide = box.querySelector('[data-do=hide]'), say = box.querySelector('[role=status]');
  const hidden = () => hide && hide.getAttribute('aria-pressed') === 'true';
  const draw = only => {
    paper.innerHTML = drawingHtml(t, n);
    if (canHide) BdsDiagram.suit(paper.firstElementChild);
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
    hide && { left: hidden() ? BdsDiagram.covered(paper) : null, closed: left => { if (box.isConnected && (left || hidden())) setHidden(!!left, left); } });
  box.querySelector('[data-do=zoom]').onclick = zoom;
  paper.onclick = e => { if (!e.target.closest('.cover')) zoom(); };
  box.draw = () => draw(hidden() ? BdsDiagram.covered(paper) : undefined);   // in other colours: a label that was uncovered stays so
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

const missedOf = id => [].concat(store.json(mine('missed'), {})[id] || []);
function setMissed(id, name, on) {
  const all = store.json(mine('missed'), {}), list = new Set(missedOf(id));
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
  const say = (list, then) => {
    if (saying !== me) return;
    clearTimeout(me.wait);
    if (!list.length) return then();
    const u = me.now = newUtterance(list[0]);
    u.onend = () => say(list.slice(1), then);
    u.onerror = e => { if (saying !== me) return; stopSaying(); if (!CUT_OFF.test(e.error)) showToast(NO_VOICE); };
    window.speechSynthesis.speak(u);
    me.wait = setTimeout(() => { if (nobodySpeaks()) { stopSaying(); showToast(NO_VOICE); } }, 2500);
  };
  say(breaths(speakable(v.q)), () => { me.wait = setTimeout(() => say(breaths(speakable(v.a || '')), stopSaying), 2000); });
}

/* ============================== 8. Tab: flashcards ============================== */

/* A card that was known comes back after 1, 3, 7 and then 21 days; one that was not known comes back at once. Saved as {topic: {card: [step, day]}}. */
const DAYS = [0, 1, 3, 7, 21];
const cardsSaved = () => E.cardsOf(PORTAL.key);
function saveCard(card, knew) {
  const all = cardsSaved(), of = all[card.of] || (all[card.of] = {}), step = knew ? Math.min(4, ((of[card.name] || [0])[0]) + 1) : 0;
  of[card.name] = [step, E.today() + DAYS[step]];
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
  const saved = cardsSaved(), now = E.today();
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
    card.onpointercancel = () => { from = null; };   // the finger moves the page: that is no swipe
    card.onpointerup = e => {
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
    const c = list[at];
    if (turned && c.at && c.at.length && !box.querySelector('.deck-line a')) box.querySelector('.deck-line').insertAdjacentHTML('beforeend', `<a href="${E.link(c.at[0])}">${esc(topics[c.at[0]].title)}</a>`);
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
const minutesFor = p => Math.ceil(p.marks * MINUTES / FULL - 0.5);   // a half goes down: all parts together must fit into the time on the clock
const inText = name => name.replace(/\p{Lu}(?=\p{Ll})/gu, c => c.toLowerCase());   // the name of a part in the middle of a sentence; "WHO" stays as it is
const gradeOf = (got, of) => { const p = got / of; return p >= 0.75 ? 'Distinction' : p >= 0.6 ? 'First class' : p >= 0.5 ? 'Pass' : 'Revise again'; };
/* They may come from an older version of the site, or from a file: what has no marks is left out, and a number is a number. */
const attempts = () => Object.fromEntries(Object.entries(store.json(mine('evaluations'), {})).map(([id, list]) => [id, [].concat(list).filter(a => a && a.total >= 0)
  .map(a => ({ ...a, id: String(a.id), total: +a.total, outOf: +a.outOf || FULL, minutes: +a.minutes || 0, timestamp: String(a.timestamp || '') }))]));
const clockText = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const dayText = iso => isNaN(new Date(iso)) ? '' : new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/* Marks per part of one attempt. They are stored on a scale of 10, as the first version of the site did. */
const partMarks = a => SCHEME.map((p, n) => { const v = parseFloat((a.scores || {})['criteria_' + (n + 1)]); return isNaN(v) ? null : Math.round(v * p.marks / 10 * 2) / 2; });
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
  let work = store.json(KEY, null), tick = 0;
  if (work && work.id !== t.id) work = null;
  const none = () => SCHEME.map(() => null);
  let marks = work && work.marks && work.marks.length === SCHEME.length ? work.marks : none();
  const questions = questionsFor(t);
  if (work && !questions.includes(work.question)) work.question = esc(E.plain(String(work.question || '')).trim()) || questions[0];   // the notes have changed since, or it came from a file
  let at = Math.max(0, questions.indexOf(startWith || (work && work.question)));
  const save = () => work ? store.set(KEY, JSON.stringify(work)) : store.set(KEY, 'null');
  const left = () => work.end ? Math.max(0, Math.round((work.end - Date.now()) / 1000)) : work.left;
  const stop = () => { clearInterval(tick); tick = 0; };
  onLeaveTab(stop);
  /* One answer at a time: the one that waits on another topic is not given up without a word. */
  const free = go => {
    const other = store.json(KEY, null), of = other && other.id !== t.id && topics.find(x => x.id === other.id);
    if (of) E.ask('An answer is waiting', `Your answer on "${of.title}" is not marked yet. A new one takes its place.`, 'Start a new one', go); else go();
  };

  const first = () => nextStep(box, () => {
    stop();
    box.innerHTML = `<section class="sheet"><h2>Write one answer in ${MINUTES} minutes</h2><p class="ask">${questions[at]}</p>
      <ul class="scheme">${SCHEME.map(p => `<li><span><b>${esc(p.part)}</b><small>${esc(p.look)}</small></span><span>${many(p.marks, 'mark')}<small>${many(minutesFor(p), 'min', 'min')}</small></span></li>`).join('')}</ul>
      <p class="tools"><button type="button" class="btn primary" data-do="start">Start the clock</button>${questions.length > 1 ? '<button type="button" class="btn" data-do="other">Another question</button>' : ''}<button type="button" class="btn quiet" data-do="mark">Mark an answer I have written</button></p></section>${past()}`;
    on('start', () => free(() => { work = { id: t.id, question: questions[at], end: Date.now() + MINUTES * 60000, left: MINUTES * 60, step: 'write' }; save(); write(); }));
    on('other', () => { at = (at + 1) % questions.length; first(); });
    on('mark', () => free(() => { work = { id: t.id, question: questions[at], step: 'mark' }; marking(); }));
    pastButtons();
  });

  const write = () => nextStep(box, () => {
    box.innerHTML = `<section class="sheet exam-write"><p class="exam-clock" role="timer" aria-label="Time left"></p><p class="ask">${work.question}</p><p>Write on paper, as in the exam. ${SCHEME.map(p => `${esc(p.part)}, ${many(minutesFor(p), 'minute')}`).join('; ')}.</p>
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
    BdsTimer.openSound();
    tick = setInterval(show, 500);
    show();
  });

  const marking = () => nextStep(box, () => {
    stop();
    box.innerHTML = `<section class="sheet"><h2>Mark your answer</h2><p class="ask">${work.question}</p>${work.minutes ? `<p class="small">You wrote for ${many(work.minutes, 'minute')}.</p>` : ''}
      <details class="fold"><summary>Compare with the answer in these notes</summary><div class="answer"></div></details>
      ${SCHEME.map((p, n) => `<fieldset class="mark"><legend><b>${esc(p.part)}</b>, out of ${p.marks}</legend><p class="small">${esc(p.look)}</p><div class="mark-row">${Array.from({ length: p.marks * 2 + 1 }, (_, k) => k / 2).map(v => `<label><input type="radio" name="part${n}" value="${v}"${marks[n] === v ? ' checked' : ''}><span>${v}</span></label>`).join('')}</div></fieldset>`).join('')}
      <p class="exam-total" role="status"></p><p class="tools"><button type="button" class="btn primary" data-do="save" disabled>Save this attempt</button><button type="button" class="btn quiet" data-do="cancel">Leave without saving</button></p></section>`;
    const fold = box.querySelector('.fold');
    fold.addEventListener('toggle', () => { const a = fold.querySelector('.answer'); if (!a.firstChild) { a.innerHTML = answerHtml(t).replace(/ id="part\d+"/g, ''); tidyTables(a); levels(a); } }, { once: true });
    const total = () => {
      const open = marks.filter(m => m === null).length, sum = marks.reduce((x, y) => x + y, 0), low = SCHEME.map((p, n) => marks[n] / p.marks), worst = low.indexOf(Math.min(...low));
      box.querySelector('.exam-total').innerHTML = open ? `${many(open, 'part')} left to mark` : `<b>${sum} of ${FULL}</b> ${gradeOf(sum, FULL)}${low[worst] < 0.95 ? `. Work on: ${esc(inText(SCHEME[worst].part))}, ${marks[worst]} of ${SCHEME[worst].marks}.` : '.'}`;
      box.querySelector('[data-do=save]').disabled = open > 0;
      return sum;
    };
    box.onchange = e => { const m = /^part(\d+)$/.exec(e.target.name); if (m) { marks[+m[1]] = +e.target.value; work = { ...work, marks }; save(); total(); } };   // kept, so that a look at another tab costs nothing
    on('save', () => {
      const all = attempts(), sum = total(), now = new Date();
      const one = { id: String(Date.now()), timestamp: now.toISOString(), dateStr: now.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }), total: sum, outOf: FULL, gradeLabel: gradeOf(sum, FULL),
        scores: Object.fromEntries(marks.map((m, n) => ['criteria_' + (n + 1), Math.round(m / SCHEME[n].marks * 1000) / 100])), question: bare(work.question), minutes: work.minutes || 0 };
      all[t.id] = [one, ...(all[t.id] || [])].slice(0, 10);
      const kept = store.set(mine('evaluations'), JSON.stringify(all));
      work = null;
      save();
      marks = none();
      showToast(kept ? `Saved: ${sum} of ${FULL}, ${gradeOf(sum, FULL)}` : 'This browser does not allow saving. The attempt is gone when the page is closed.');
      (after || first)();
    });
    on('cancel', () => { work = null; save(); marks = none(); (after || first)(); });
    total();
  });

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
  return `<ul class="attempts">${list.map(([i, a]) => `<li><details><summary><span><b>${a.total} of ${a.outOf || FULL}</b> ${gradeOf(a.total, a.outOf || FULL)}</span><small>${[one ? '' : esc(topics[i].title), dayText(a.timestamp), a.minutes ? `${a.minutes} min` : ''].filter(Boolean).join(', ')}</small></summary>
    ${a.question ? `<p>${esc(a.question)}</p>` : ''}<ul>${partMarks(a).map((m, n) => m === null ? '' : `<li>${esc(SCHEME[n].part)}: ${m} of ${SCHEME[n].marks}</li>`).join('')}</ul><p class="tools">${one ? `<button type="button" class="btn quiet" data-delete="${esc(a.id)}">Delete</button>` : `<a class="btn quiet" href="${E.link(i, 'exam')}">Open this topic</a>`}</p></details></li>`).join('')}</ul>`;
}

TAB.exam = (t, box) => { const inner = document.createElement('div'); inner.className = 'stack'; box.append(inner); showExam(inner, topicAt); };

/* ============================== 10. Tab: notes ============================== */

/* Safari, and with it every browser of an iPhone, deletes what a site has saved after seven days of use without a visit: webkit.org/tracking-prevention. */
const KEPT = `in this browser on this device. ${/^Apple/.test(navigator.vendor) && !navigator.standalone ? 'It deletes them when this site is not opened for seven days' : "Clearing the browser's data removes them"}, so save a file now and then.`;

/* The field is as high as its words need, also after the phone was turned or the letters got another size. Its sheet keeps its height while the field
   is measured: otherwise the page is short for a moment, and jumps while somebody types in a long note. */
function growNotes() {
  const field = el('notes'), sheet = field && field.parentElement;
  if (!field) return;
  sheet.style.minHeight = sheet.offsetHeight + 'px';
  field.style.height = 'auto';
  field.style.height = Math.max(320, field.scrollHeight + 4) + 'px';
  sheet.style.minHeight = '';
}

TAB.notes = (t, box) => {
  box.innerHTML = `<section class="sheet notes"><h2>Your notes</h2><textarea id="notes" aria-label="Your notes on this topic" placeholder="Type here. Every change is saved at once."></textarea>
    <p class="notes-line"><span id="notesState" role="status"></span><span id="notesCount"></span></p>
    <p class="tools"><button type="button" class="btn" data-do="copy">Copy</button><button type="button" class="btn" data-do="save">Save as a file</button>${topics.some((_, i) => i !== topicAt && E.hasNote(i)) ? '<a class="btn quiet" href="#/my-notes">All your notes</a>' : ''}</p>
    <p class="small">Your notes stay ${KEPT}</p></section>`;
  const field = el('notes'), i = topicAt;
  field.value = store.get(NOTE + t.id) || '';
  const count = () => { const n = (field.value.match(/\S+/g) || []).length; el('notesCount').textContent = many(n, 'word'); box.querySelectorAll('[data-do]').forEach(b => { b.disabled = !n; }); };
  field.oninput = () => {
    const ok = store.set(NOTE + t.id, field.value);
    el('notesState').textContent = ok ? 'Saved at ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Not saved: this browser does not allow it. Copy your text before you close the page.';
    count();
    growNotes();
    E.showProgress();
  };
  box.querySelector('[data-do=copy]').onclick = () => E.copy(field.value, 'Notes copied');
  box.querySelector('[data-do=save]').onclick = () => E.saveFile(`${topics[i].slug.slice(0, 60)}-notes.txt`, `${t.title}\n\n${field.value}\n`);
  count();
  growNotes();   // at once: the place where the reader left the tab may be far down
  let wide = field.offsetWidth;
  const watch = new ResizeObserver(() => { if (wide !== field.offsetWidth) { wide = field.offsetWidth; growNotes(); } });
  watch.observe(field);
  onLeaveTab(() => watch.disconnect());
};

/* ============================== 11. Dashboard ============================== */

let listOf = 'all';
const LISTS = { all: () => true, open: i => !E.isDone(i), done: i => E.isDone(i), noted: i => E.hasNote(i) };

function dashboard(slug) {
  const d = PORTAL.dashboard, next = E.nextTopic(), t = topics[next.index], due = dueCards();
  E.showPage(-1);
  if (!itemsOf(slug).some(LISTS[listOf])) listOf = 'all';   // the last topic has left the list that was chosen, or it has none of the group that was asked for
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
  drawContents(slug, openThen());
  offlineCard();
  if (slug) {
    const group = document.querySelector(`#contents [data-slug="${CSS.escape(slug)}"]`);
    if (group) return land(group);
  }
  land();
}

function dashNumbers() {
  const done = E.doneCount(), total = topics.length, noted = topics.filter((_, i) => E.hasNote(i)).length;
  el('dashCount').innerHTML = `<b>${done} of ${total}</b> topics done`;
  E.fillBar(el('dashBar'), done, total);
  el('listOf').innerHTML = [['all', 'All', total], ['open', 'To do', total - done], ['done', 'Done', done], ['noted', 'Notes', noted]].map(([k, word, n]) =>
    `<button type="button" class="word${listOf === k ? ' on' : ''}" aria-pressed="${listOf === k}" data-list="${k}"${n || k === 'all' ? '' : ' disabled'}>${word} <small>${n}</small></button>`).join('') +
    (listOf === 'noted' ? '<a class="btn quiet" href="#/my-notes">Read them on one page</a>' : '');
  el('listOf').onclick = e => { const b = e.target.closest('[data-list]'); if (b) { listOf = b.dataset.list; dashNumbers(); drawContents(); el('listOf').querySelector('.on').focus({ preventScroll: true }); } };
}

/* The contents page of a book: groups that open and close. Only open groups are built. */
function drawContents(slug, kept) {
  const wanted = LISTS[listOf], next = E.nextTopic().index;
  el('contents').innerHTML = E.parts().map(p => {
    const cats = p.cats.map(c => {
      const items = c.items.filter(wanted);
      if (!items.length) return '';
      const open = kept ? kept.has(c.slug) : slug ? c.slug === slug : listOf !== 'all' || topics.length <= 40 || c.items.includes(next);
      const html = listOf === 'all' ? E.groupHtml(c, open) : E.groupHtml({ ...c, items }, open);
      return html.replace('<details ', `<details data-slug="${c.slug}" `);
    }).join('');
    return cats && (p.name ? `<h3 class="part-name">${esc(p.name)}</h3>` : '') + `<div class="cats">${cats}</div>`;
  }).join('');
}

/* ============================== 12. Whole-subject pages ============================== */

const head = (title, words) => `<header class="page-head"><h1>${title}</h1>${words ? `<p>${words}</p>` : ''}</header>`;
/* What was searched for and chosen on each page. It also stands in the address, so that Refresh, Back and a sent link bring the same page. */
const asked = {};
const askedOn = (name, params) => { if (params) asked[name] = Object.fromEntries(params); return asked[name] || (asked[name] = {}); };

/* The groups that have something for this page: a group that leads to nothing is not offered. */
const allCats = () => E.parts().flatMap(p => p.cats);
const groupsFor = use => [{ options: [['all', 'All topics']] }].concat(E.parts().map(p => {
  const of = p.cats.filter(c => c.items.some(use)).map(c => [c.slug, c.name]);
  return { name: p.name, options: p.name && of.length > 1 ? [['part:' + E.slug(p.name), 'All of ' + p.name], ...of] : of };
}).filter(p => p.options.length));
const itemsOf = from => {
  const part = E.parts().find(p => p.name && 'part:' + E.slug(p.name) === from), cat = allCats().find(c => c.slug === from);
  return part ? part.cats.flatMap(c => c.items) : cat ? cat.items : topics.map((_, i) => i);
};
const slugNow = () => E.slug(topics[E.nextTopic().index].category);

/* The search of a page: a field, the list of groups, the filter words, and one line that says what fits.
   name    key in "asked"            hint    words in the field              noun    what is counted, "topic" if left out
   use     which topics can be used  start   group at first, until something is typed or chosen
   groups  other names for the list than the groups of topics; false for no list
   only    [[key, word, test(hit)]]  words behind the field that narrow the results
   inside  topic number -> [text]: what is searched besides the title, once it is here; "what" is its name
   fit     (words, from) -> hits, when the hits are not topics; known: words that exist there
   draw    (hits, words, chosen): shows them. chosen: something was typed or picked
   A hit is {i: topic number, whole: the title holds the words, found: the text that does}. */
function finder(box, o) {
  const s = asked[o.name], at = here, only = o.only || [], noun = o.noun || 'topic', use = o.use || (() => true);
  const fit = o.fit || topicsThatFit;
  const from = () => s.from || (s.q || s.only || !o.start || !itemsOf(o.start).some(use) ? 'all' : o.start), chosen = () => !!(s.q || s.only || s.from);
  if (!only.some(x => x[0] === s.only)) delete s.only;
  /* data-none: words that fit nothing yet in the whole subject; a phone does not show them */
  box.classList.add('finder');
  box.innerHTML = `<div class="finder-top">${E.findField('findWords', o.hint, s.q)}${o.groups === false ? '' : '<div class="finder-from"></div>'}</div>
    ${only.length ? `<div class="finder-only" role="group" aria-label="Which ones">${[['', 'All']].concat(only).map(([k, w]) => `<button type="button" class="word" data-only="${k}"${k && !fit([], 'all').some(only.find(x => x[0] === k)[2]) ? ' data-none' : ''}>${w} <small></small></button>`).join('')}</div>` : ''}
    <p class="finder-line" role="status"></p>`;
  const field = box.querySelector('input'), list = box.querySelector('.finder-from'), line = box.querySelector('.finder-line');
  let hits = [], typing = 0, reading = 0, failed = false;

  /* how many fit stands on the filter words; the line below them is only seen when it has more to say */
  function topicsThatFit(words, group) {
    const named = [], inGroup = [], inside = [];
    itemsOf(group).filter(use).forEach(i => {
      const t = topics[i], head = words.length ? E.headOf(t) : '';
      if (!words.length || E.holds(t._title || (t._title = E.fold(t.title)), words)) return named.push({ i, whole: true });
      if (E.holds(head, words)) return inGroup.push({ i, whole: true });
      const found = o.inside && t.ready && o.inside(i).find(x => E.holds(head + ' ' + lowOf(x), words));
      if (found) inside.push({ i, found });
    });
    return named.concat(inGroup, inside);
  }
  const mustRead = () => o.inside && s.q && s.q.trim().length > 2 && topics.some((t, i) => use(i) && !t.ready);

  const keep = () => {
    const [path] = window.location.hash.split('?'), query = new URLSearchParams(Object.entries(s).filter(([k, v]) => v && k !== 'tab')).toString();
    E.keepStep(history.state, path + (query ? '?' + query : ''));
  };
  const show = late => {
    const words = E.words(s.q || ''), all = fit(words, from()), test = (only.find(x => x[0] === s.only) || [])[2];
    hits = test ? all.filter(test) : all;
    if (list && list.dataset.now !== from()) {
      list.dataset.now = from();
      list.innerHTML = E.choice('findFrom', o.groups ? 'Section' : 'Topics from', o.groups || groupsFor(use), from());
    }
    box.querySelectorAll('[data-only]').forEach(b => {
      const on = b.dataset.only === (s.only || ''), word = only.find(x => x[0] === b.dataset.only), n = word ? all.filter(word[2]).length : all.length;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      b.disabled = !n && !on && !!word;
      b.querySelector('small').textContent = n.toLocaleString('en');
    });
    const wait = mustRead(), slow = wait && (E.thrifty() || failed);
    line.classList.toggle('unseen', !late && !!hits.length && !wait && !(o.says && chosen()));
    if (hits.length) line.textContent = (chosen() ? `${many(hits.length, noun)} ${hits.length === 1 ? 'fits' : 'fit'}` : many(hits.length, noun)) + (slow ? '.' : wait ? `, reading the ${o.what}…` : '');
    else if (wait && !slow) line.textContent = `Reading the ${o.what}…`;
    else {
      const other = !s.q ? '' : o.known ? E.nearest(s.q, o.known) : E.meant(s.q), wider = from() !== 'all' || s.only ? fit(words, 'all').length : 0;
      line.innerHTML = `Nothing fits. ${other ? E.didYouMean(other, 'data-do="meant"') : ''} ${wider ? `<button type="button" class="link" data-do="wider">Look everywhere (${wider})</button>` : ''}`;
      on('meant', () => { s.q = field.value = other; changed(); field.focus(); });
      on('wider', () => { s.from = 'all'; delete s.only; changed(); });
    }
    if (slow) {
      line.insertAdjacentHTML('beforeend', ` ${failed ? 'The rest did not load.' : ''} <button type="button" class="link" data-do="read">${failed ? 'Try again' : `Search the ${o.what} too (${E.sizeOf(PORTAL.store.bytes)})`}</button>`);
      on('read', () => read());
    }
    if (o.says && hits.length) line.textContent = o.says(hits, chosen());
    o.draw(hits, words, chosen());
    clearTimeout(reading);   // a search that is given up loads nothing
    if (wait && !slow) reading = setTimeout(() => { if (box.isConnected) read(); }, 350);
  };
  const on = (name, fn) => { const b = line.querySelector(`[data-do=${name}]`); if (b) b.onclick = () => { if (b.matches(':focus-visible')) field.focus(); fn(); }; };   // pressed with a key: the link goes away, and the focus goes into the field
  const read = () => {
    failed = false;
    line.textContent = `Reading the ${o.what}…`;
    E.need(topics.map((_, i) => i)).catch(() => { failed = true; }).then(arrived);
  };
  /* The rest is here, and the reader may be in the list already. They stay where they are, as when they come back to the page: as many rows, the same one in the same place, and the focus in it. */
  const arrived = () => {
    if (at !== here || !box.isConnected) return;
    const over = document.querySelector('dialog[open]'), on = document.activeElement;
    if (over) return void over.addEventListener('close', arrived, { once: true });   // a drawing that is open belongs to the list as it is
    keepNow(on.matches('.hit, .thumb') ? on : undefined);
    to = {};
    show(true);
    if (history.state && 'y' in history.state) goTo(history.state); else stay();
  };
  const changed = () => { box.querySelector('.find-field button').hidden = !field.value; keep(); show(); };
  field.oninput = () => { clearTimeout(typing); typing = setTimeout(() => { if (!box.isConnected) return; s.q = field.value.trim(); failed = false; changed(); }, 140); };   // the reader may have left the page meanwhile
  box.querySelector('.find-field button').onclick = () => { field.value = s.q = ''; changed(); field.focus(); };
  box.addEventListener('change', e => { if (e.target.id === 'findFrom') { s.from = e.target.dataset.value; list.dataset.now = s.from; changed(); } });
  box.addEventListener('click', e => { const b = e.target.closest('[data-only]'); if (b) { s.only = b.dataset.only; if (!s.only) delete s.only; changed(); } });
  /* The arrow keys go from the field into the results and back. */
  const home = box.parentElement;
  home.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target === field && e.key === 'Escape' && field.value) { e.stopPropagation(); return box.querySelector('.find-field button').click(); }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' || e.target !== field && !e.target.matches('.hit')) return;
    const all = [field, ...home.querySelectorAll('.hit')], to = all[all.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1)];
    if (to) { e.preventDefault(); to.focus(); }
  });
  show();
  return { hits: () => hits, words: () => E.words(s.q || '') };
}
const FOLDED = new Map();
const lowOf = text => { let low = FOLDED.get(text); if (low === undefined) FOLDED.set(text, low = E.fold(text)); return low; };

/* The topics that fit, each a button. state(hit): a few words under the title. */
function hitList(box, hits, words, state, open) {
  const then = openThen(), few = hits.length <= 14 ? hits : hits.slice(0, Math.max(12, then && then.get('') || 0));
  const row = (h, n) => `<button type="button" class="hit" data-i="${h.i}" data-n="${n}"><span>${E.markWords(topics[h.i].title, words)}</span><small>${[E.markWords(topics[h.i].category, words), state(h)].filter(Boolean).join(', ')}</small>${h.found ? `<small>${E.around(h.found, words)}</small>` : ''}</button>`;
  box.innerHTML = few.map(row).join('') + (few.length < hits.length ? `<button type="button" class="btn quiet" data-do="all">Show all ${hits.length}</button>` : '');
  box.onclick = e => {
    const b = e.target.closest('.hit');
    if (b) open(hits[+b.dataset.n]);
    else if (e.target.closest('[data-do=all]')) { box.innerHTML = hits.map(row).join(''); box.children[few.length].focus({ preventScroll: true }); }
  };
}

/* Something opened inside a page, such as a set of cards or an exam: the Back button returns to the page, with the search as it was. */
function goInside(page) {
  keepNow(document.activeElement);
  stay();
  if (!(history.state && history.state.inside)) E.keepStep({ inside: true }, undefined, true);
  const address = window.location.hash;   // a link in it leads to another page
  const back = () => { if (window.location.hash !== address || history.state && history.state.inside) return; leavePage(); here++; to = {}; page(); if (!el('mainContent').contains(document.activeElement)) el('mainContent').focus({ preventScroll: true }); };
  window.addEventListener('popstate', back);
  running.add(() => window.removeEventListener('popstate', back));
  window.scrollTo(0, 0);
  el('mainContent').focus({ preventScroll: true });
}
const goBack = () => history.back();

/* A card whose question was changed since is another card: the old one would stay due for ever. */
function forgetDue(there, now) {
  const all = cardsSaved(), known = new Set(there.map(c => `${c.of} ${c.name}`));
  Object.entries(all).forEach(([of, list]) => Object.keys(list).forEach(name => { if (list[name][1] <= now && !known.has(`${of} ${name}`)) delete list[name]; }));
  store.set(mine('cards'), JSON.stringify(all));
}
const dueCards = () => E.dueIn(PORTAL.key);
const HOW_MANY = [['10', '10 cards'], ['20', '20 cards'], ['40', '40 cards'], ['all', 'All of them']];
const howMany = s => `<div class="how-many">${E.choice('howMany', 'How many cards', [{ options: HOW_MANY }], HOW_MANY.some(x => x[0] === s.n) ? s.n : '20')}</div>`;
const cut = (cards, s) => { const n = el('howMany').dataset.value; if (n === '20') delete s.n; else s.n = n; return n === 'all' ? Infinity : +n; };

/* Flashcards for the whole subject: the ones due today, or a set from what is searched for. */
function cardsPage(params) {
  const s = askedOn('flashcards', params), due = dueCards(), saved = cardsSaved(), seen = Object.values(saved).reduce((n, of) => n + Object.keys(of).length, 0);
  E.showPage(-1, 'Flashcards');
  page().innerHTML = `<div class="page">${head('Flashcards', seen ? `${many(seen, 'card')} seen so far, ${due} due today.` : 'Known cards come back after 1, 3, 7 and 21 days, so you repeat them just before you would forget.')}<div class="stack" id="deckBox">
    ${due ? '<section class="sheet"><h2>Due today</h2><p>Repeat these first.</p><p class="tools"><button type="button" class="btn primary" id="dueGo"></button></p></section>' : ''}
    <section class="sheet"><h2>A new set</h2><div></div><div class="tools"><button type="button" class="btn${due ? '' : ' primary'}" id="cardsGo">Start</button>${howMany(s)}</div><div class="hits"></div></section></div></div>`;
  const box = el('deckBox'), sheet = box.lastElementChild, list = sheet.querySelector('.hits'), of = i => saved[topics[i].id] || {};
  const keep = c => { const k = (saved[c.of] || {})[c.name]; return s.only === 'new' ? !k : s.only === 'missed' ? !!k && !k[0] : true; };
  const missed = i => Object.values(of(i)).filter(c => !c[0]).length, text = c => c.text || (c.text = E.plain(`${c.q} ${c.a}`));
  const cardsIn = (h, words) => deckOf(h.i).filter(c => keep(c) && (h.whole || E.holds(E.headOf(topics[h.i]) + ' ' + lowOf(text(c)), words)));

  /* A set of twenty does not need the whole subject: topics are added until there is enough to choose from. */
  const start = hits => {
    const words = find.words(), most = cut(0, s), wait = hits.length > 40 ? shuffled(hits) : [...hits], cards = [];
    goInside(cardsPage);
    const more = () => {
      if (wait.length && cards.length < most * 3) {
        const part = wait.splice(0, most === Infinity || hits.length <= 40 ? wait.length : 10);
        return when(part.map(h => h.i), box, () => { cards.push(...part.flatMap(h => cardsIn(h, words))); more(); });
      }
      if (cards.length) return showDeck(box, sorted(shuffled(cards)).slice(0, most), goBack);
      goBack();
      showToast('There are no such cards here. Choose something else.');
    };
    more();
  };
  const find = finder(sheet.children[1], {
    name: 'flashcards', hint: 'Find cards', what: 'cards', start: slugNow(), use: i => i !== PORTAL.sheet || !topics[i].ready || deckOf(i).length > 0,
    only: [['new', 'New', h => !topics[h.i].ready || deckOf(h.i).some(c => !of(h.i)[c.name])], ['missed', 'Missed', h => missed(h.i) > 0], ['done', 'Topics done', h => E.isDone(h.i)]],
    inside: i => deckOf(i).map(text),
    draw: (hits, words, chosen) => {
      el('cardsGo').disabled = !hits.length;
      const state = h => { const n = topics[h.i].ready ? cardsIn(h, words).length : 0, m = missed(h.i); return [n && many(n, 'card'), m && `${m} missed`].filter(Boolean).join(', '); };
      if (chosen) hitList(list, hits, words, state, h => start([h])); else list.innerHTML = '';
    }
  });
  el('cardsGo').onclick = () => start(find.hits());
  if (due) {
    el('dueGo').textContent = `Start (${due})`;
    el('dueGo').onclick = () => {
      const now = E.today(), late = topics.map((t, i) => i).filter(i => Object.values(of(i)).some(c => c[1] <= now));
      const spots = Object.values(saved['~spotters'] || {}).some(c => c[1] <= now);
      goInside(cardsPage);
      when(late, box, () => {
        const there = late.flatMap(deckOf).concat(spots && spotCards || []), cards = there.filter(c => ((saved[c.of] || {})[c.name] || [0, now + 1])[1] <= now);
        forgetDue(there, now);
        if (cards.length) return showDeck(box, shuffled(cards), goBack);
        goBack();
        showToast('The cards that were due are no longer in the notes.');
      }, spots && loadSpotters);
    };
  }
  land();
}

/* Clue cards for spotters. "at": the topics that quote the same page, found by the build. */
let spotCards = null;
function loadSpotters() {
  if (spotCards || !PORTAL.spotters.file) return Promise.resolve(spotCards || []);
  return new Promise((done, failed) => {
    const s = document.createElement('script');
    s.src = PORTAL.spotters.file;
    s.onload = () => { spotCards = window.BDS_SPOTTERS.map(x => ({ q: x.clue, a: `<b>${x.answer}</b>${x.note ? `<span>${x.note}</span>` : ''}`, of: '~spotters', name: nameOf(x.clue), topic: -1, at: x.at || [], text: E.plain(`${x.clue} ${x.answer} ${x.note || ''}`) })); done(spotCards); };
    s.onerror = () => { s.remove(); failed(); };
    document.head.append(s);
  });
}

/* Two kinds: clues to read, and drawings with their labels hidden. */
const wordsInDrawings = i => { const t = topics[i]; return t._drawn || (t._drawn = drawingsOf(t).map(p => E.plain(`${p.title || ''} ${((p.svg || '').match(/<text[\s\S]*?<\/text>/g) || []).join(' ')}`))); };
const hasLabels = i => !topics[i].unlabelled;
function spottersPage(params) {
  const s = askedOn('spotters', params), count = PORTAL.spotters.count || 0, clues = count > 0 && s.kind !== 'drawings', drawings = topics.filter((_, i) => hasLabels(i)).length;
  E.showPage(-1, 'Spotters');
  const kind = (key, word, n) => `<button type="button" aria-pressed="${clues === (key === 'clues')}" data-kind="${key}">${word} <small>${n}</small></button>`;
  page().innerHTML = `<div class="page">${head('Spotters', 'Say what it is before you look.')}<div class="stack" id="deckBox">
    ${count && drawings ? `<div class="kinds" role="group" aria-label="Kind of spotter">${kind('clues', 'Clues', count)}${kind('drawings', 'Drawings', drawings)}</div>` : ''}
    <section class="sheet"><h2>${clues ? 'From a clue' : 'From a drawing'}</h2><p>${clues ? 'A description of what lies on the table.' : 'The labels are hidden. Name each part, then tap it.'}</p><div></div><div class="tools"><button type="button" class="btn primary" id="${clues ? 'spotGo' : 'drawGo'}">Start</button>${clues ? howMany(s) : ''}</div><div class="hits"></div></section></div></div>`;
  const box = el('deckBox'), sheet = box.lastElementChild, bar = sheet.children[2];
  box.querySelectorAll('[data-kind]').forEach(b => { b.onclick = () => { if (b.getAttribute('aria-pressed') === 'true') return; asked.spotters = { ...(s.q && { q: s.q }), ...(b.dataset.kind === 'drawings' && { kind: 'drawings' }) }; E.keepStep(history.state, '#/spotters?' + new URLSearchParams(asked.spotters)); here++; leavePage(); spottersPage(); document.querySelector(`[data-kind=${b.dataset.kind}]`).focus(); }; });
  if (clues) clueSearch(box, bar, s); else drawingSearch(box, bar, s, sheet.querySelector('.hits'));
  land();
}

/* Clues: only their number is shown. A list would give the answers away. */
function clueSearch(box, bar, s) {
  const at = here, saved = cardsSaved()['~spotters'] || {};
  el('spotGo').disabled = true;
  bar.innerHTML = '<p class="finder-line" role="status">Reading the clues…</p>';
  loadSpotters().then(cards => {
    if (at !== here) return;
    const placed = new Set(cards.flatMap(c => c.at));
    const find = finder(bar, {
      name: 'spotters', hint: 'Find a spotter', noun: 'clue', use: i => placed.has(i), groups: placed.size ? undefined : false, known: E.wordsIn(cards.map(c => c.text)),
      only: [['new', 'New', c => !saved[c.name]], ['missed', 'Missed', c => saved[c.name] && !saved[c.name][0]]].concat(placed.size ? [['done', 'Topics done', c => c.at.some(i => E.isDone(i))]] : []),
      fit: (words, from) => { const of = from === 'all' ? null : new Set(itemsOf(from)); return cards.filter(c => (!of || c.at.some(i => of.has(i))) && E.holds(lowOf(c.text), words)); },
      draw: hits => { el('spotGo').disabled = !hits.length; }
    });
    el('spotGo').onclick = () => { const set = sorted(shuffled(find.hits())).slice(0, cut(0, s)); goInside(spottersPage); showDeck(box, set, goBack); };
  }).catch(() => {
    if (at !== here) return;
    bar.innerHTML = '<p class="finder-line" role="alert">The clues did not load. Check the connection. <button type="button" class="link">Try again</button></p>';
    bar.querySelector('button').onclick = () => clueSearch(box, bar, s);
  });
}

/* Drawings: one after the other in any order, or those of one topic. Only the next topic is loaded, not all of them. */
function drawingSearch(box, bar, s, list) {
  const start = (hits, words) => {
    const order = shuffled(hits);
    let n = -1, left = [];
    goInside(spottersPage);
    const next = () => {
      if (!left.length) {
        const h = order[++n % order.length], i = h.i;
        return when([i], box, () => {
          const own = drawingsOf(topics[i]).map((p, k) => p.svg && !p.map ? k : -1).filter(k => k >= 0), fits = h.whole ? own : own.filter(k => E.holds(E.headOf(topics[i]) + ' ' + lowOf(wordsInDrawings(i)[k]), words));
          left = (fits.length ? fits : own).map(k => [i, k]);
          if (!left.length) { order.splice(n % order.length, 1); n--; if (order.length) return next(); goBack(); return showToast('There is no drawing with labels here.'); }
          next();
        });
      }
      const [i, k] = left.shift(), fig = figure(topics[i], k, ''), last = order.length === 1 && !left.length;
      box.innerHTML = `<p class="deck-line"><span>${order.length > 1 ? `Topic ${n % order.length + 1} of ${order.length}` : 'One topic'}</span><a href="${E.link(i, 'diagrams')}">${esc(topics[i].title)}</a></p>`;
      box.append(fig);
      box.insertAdjacentHTML('beforeend', `<p class="tools">${last ? '' : '<button type="button" class="btn primary" data-do="next">Next drawing</button>'}<button type="button" class="btn quiet" data-do="back">Choose others</button></p>`);
      fig.draw();
      fig.hideLabels();
      if (!last) box.querySelector('[data-do=next]').onclick = () => nextStep(box, () => { next(); window.scrollTo(0, 0); });
      box.querySelector('[data-do=back]').onclick = goBack;
      const after = order[(n + 1) % order.length].i;
      if (!topics[after].ready) E.need([after]).catch(() => {});
    };
    next();
  };
  const find = finder(bar, {
    name: 'spotters', hint: 'Find a drawing', what: 'drawings', start: slugNow(), use: hasLabels, inside: wordsInDrawings,
    only: [['done', 'Topics done', h => E.isDone(h.i)], ['open', 'To do', h => !E.isDone(h.i)]],
    draw: (hits, words, chosen) => { el('drawGo').disabled = !hits.length; if (chosen) hitList(list, hits, words, () => '', h => start([h], words)); else list.innerHTML = ''; }
  });
  el('drawGo').onclick = () => start(find.hits(), find.words());
}

/* An exam question from anywhere in the subject, or on a topic of the reader's choice, and how the attempts so far went. */
function examPage(params) {
  askedOn('simulator', params);
  E.showPage(-1, 'Exam');
  const tried = attempts(), list = topics.flatMap((t, i) => (tried[t.id] || []).map(a => [i, a])).sort((a, b) => b[1].timestamp.localeCompare(a[1].timestamp));
  const work = store.json(mine('exam'), null), open = work && topics.findIndex(t => t.id === work.id);
  const mean = list.length ? Math.round(list.reduce((n, x) => n + x[1].total / (x[1].outOf || FULL), 0) / list.length * FULL * 2) / 2 : 0, weak = list.length > 1 && weakest(list.map(x => x[1]));
  page().innerHTML = `<div class="page">${head('Exam', 'One 15-mark question, 25 minutes, then you mark it with the same scheme an examiner uses.')}<div class="stack" id="examBox">
    ${open >= 0 && work ? `<section class="sheet"><h2>An answer is waiting</h2><p>${esc(topics[open].title)}</p><p class="tools"><a class="btn primary" href="${E.link(open, 'exam')}">Go on</a></p></section>` : ''}
    <section class="sheet" id="examFind"><h2>Draw a question</h2><div></div><p class="tools"><button type="button" class="btn primary" id="examGo"></button></p><div class="hits"></div></section>
    ${list.length ? `<section class="sheet"><h2>Your attempts</h2><p>${many(list.length, 'attempt')}, ${mean} of ${FULL} on average, ${inText(gradeOf(mean, FULL))}.${weak ? ` Weakest part so far: ${esc(inText(weak.part))}.` : ''}</p>${attemptsHtml(list.slice(0, 30))}</section>` : ''}</div></div>`;
  const box = el('examBox'), sheet = el('examFind'), last = i => (tried[topics[i].id] || [])[0], share = a => a.total / (a.outOf || FULL), any = of => of[Math.floor(Math.random() * of.length)];
  const run = (h, hits) => {
    goInside(examPage);
    when([h.i], box, () => {
      const all = questionsFor(topics[h.i]);
      showExam(box, h.i, all.find(q => h.found && E.plain(q) === h.found) || any(all), goBack);
      box.insertAdjacentHTML('afterbegin', `<p class="deck-line"><span>${esc(topics[h.i].category)}</span>${hits.length > 1 ? '<button type="button" class="link" data-do="again">Draw another</button>' : ''}</p>`);
      const again = box.querySelector('.deck-line button');
      if (again) again.onclick = () => nextStep(box, () => { leaveTab(); run(any(hits.filter(x => x.i !== h.i)), hits); });   // its clock stops at once, not when the next topic is here
    });
  };
  const find = finder(sheet.children[1], {
    name: 'simulator', hint: 'Find an exam topic', what: 'questions', use: i => i !== PORTAL.sheet, inside: i => topics[i]._asks || (topics[i]._asks = questionsFor(topics[i]).map(E.plain)),
    only: [['new', 'Not tried', h => !last(h.i)], ['low', 'Low marks', h => last(h.i) && share(last(h.i)) < 0.6], ['done', 'Topics done', h => E.isDone(h.i)]],
    draw: (hits, words, chosen) => {
      el('examGo').disabled = !hits.length;
      el('examGo').textContent = chosen && hits.length > 1 ? 'Draw one of these' : 'Draw a question';
      const state = h => { const a = last(h.i); return a ? `last time ${a.total} of ${a.outOf || FULL}` : ''; };
      if (chosen) hitList(sheet.querySelector('.hits'), hits, words, state, h => run(h, hits)); else sheet.querySelector('.hits').innerHTML = '';
    }
  });
  el('examGo').onclick = () => run(any(find.hits()), find.hits());
  land();
}

/* All drawings, small. By group, or those that fit the search; 24 topics at a time, and only those are loaded. */
function diagramsPage(params) {
  askedOn('diagrams', params);
  E.showPage(-1, 'Diagrams');
  page().innerHTML = `<div class="page">${head('Diagrams', 'Tap a drawing to see it large.')}<div></div><div id="gallery"></div></div>`;
  const box = el('gallery');
  const seen = new IntersectionObserver(list => list.forEach(e => {
    if (!e.isIntersecting) return;
    seen.unobserve(e.target);
    const [i, n] = e.target.dataset.at.split('.').map(Number), paper = e.target.querySelector('.paper');
    paper.innerHTML = drawingHtml(topics[i], n);
    if (!drawingsOf(topics[i])[n].svg) return;
    BdsDiagram.suit(paper.firstElementChild);
    paper.style.background = BdsDiagram.ground(paper.firstElementChild);
  }), { rootMargin: '400px 0px' });
  running.add(() => seen.disconnect());

  const grid = (into, hits, words, count) => {
    into.innerHTML = '<div class="thumbs"></div><div class="tools"></div>';
    const [thumbs, foot] = into.children;
    let next = 0;
    const more = then => {
      const part = hits.slice(next, next + 24);
      next += part.length;
      when(part.map(h => h.i), foot, () => {
        const from = thumbs.children.length;
        thumbs.insertAdjacentHTML('beforeend', part.flatMap(h => drawingsOf(topics[h.i]).map((p, n) => h.whole || E.holds(E.headOf(topics[h.i]) + ' ' + lowOf(wordsInDrawings(h.i)[n]), words) ? `<button type="button" class="thumb" data-at="${h.i}.${n}" aria-label="${esc(p.title)}"><span class="paper"></span><span>${E.markWords(p.title, words)}</span></button>` : '')).join(''));
        [...thumbs.children].slice(from).forEach(b => { seen.observe(b); b.onclick = () => large(b); });
        foot.innerHTML = next < hits.length ? `<button type="button" class="btn">Show more, ${hits.length - next} left</button>` : '';
        if (foot.firstChild) foot.firstChild.onclick = () => more(at => { const b = thumbs.children[at] || thumbs.lastElementChild; if (b) b.focus({ preventScroll: true }); });   // the first new one
        if (then) then(from);
      });
    };
    /* The large view leafs through the same drawings. */
    const spec = b => { const [i, n] = b.dataset.at.split('.').map(Number), t = topics[i], p = drawingsOf(t)[n]; return { title: p.title, make: () => { const d = document.createElement('div'); d.innerHTML = drawingHtml(t, n); return d.firstElementChild; }, canHide: !p.src, link: E.link(i) }; };
    const large = b => {
      let at = [...thumbs.children].indexOf(b);
      const first = spec(b), can = step => at + step >= 0 && (at + step < thumbs.children.length || next < hits.length);
      BdsDiagram.open(first.title, first.make, first.canHide, first.link, null, {
        can,
        go: (step, show) => { if (!can(step) || foot.querySelector('.wait')) return; const to = () => { if (!thumbs.children[at + step]) return; at += step; show(spec(thumbs.children[at])); }; if (thumbs.children[at + step]) to(); else more(to); },
        closed: () => {   // the page goes to the drawing that was seen last, and Back returns to that one
          const now = thumbs.children[at], keep = () => keepNow(now);
          if (now && now !== b) { now.scrollIntoView({ block: 'center' }); now.focus({ preventScroll: true }); }
          if (history.state && history.state.zoom) window.addEventListener('popstate', keep, { once: true }); else keep();
        }
      });
    };
    const again = () => { if (thumbs.children.length < count && next < hits.length) more(again); };   // as many as there were when the reader left
    more(again);
  };
  const byGroup = () => {
    box.innerHTML = E.parts().map(p => (p.name ? `<h2 class="part-name">${esc(p.name)}</h2>` : '') + `<div class="cats">${p.cats.map(c => `<details class="cat plain" data-slug="${c.slug}"><summary><span>${esc(c.name)}</span><small>${c.items.length}</small></summary><div></div></details>`).join('')}</div>`).join('');
    const open = openThen() || new Map([[slugNow(), 0]]);
    box.querySelectorAll('.cat').forEach(group => { if (open.has(group.dataset.slug)) { group.open = true; fill(group, open.get(group.dataset.slug)); } });
  };
  const fill = (group, count) => { const inner = group.lastElementChild; if (group.open && !inner.firstChild) grid(inner, itemsOf(group.dataset.slug).map(i => ({ i, whole: true })), [], count); };
  box.addEventListener('toggle', e => { if (e.target.matches('.cat')) fill(e.target); }, true);
  finder(box.previousElementSibling, {
    name: 'diagrams', hint: 'Find a diagram', what: 'drawings', inside: wordsInDrawings,
    only: [['done', 'Topics done', h => E.isDone(h.i)], ['open', 'To do', h => !E.isDone(h.i)]],
    draw: (hits, words, chosen) => { const then = openThen(); if (chosen) grid(box, hits, words, then && then.get('')); else byGroup(); }
  });
  land();
}

/* The cheat sheet: only the rows and lines that hold the words, or one section. */
function sheetSearch(box, t) {
  const article = box.querySelector('.answer'), parts = [...article.querySelectorAll('section[id^=part]')], bar = document.createElement('div');
  if (!parts.length) return;
  const units = parts.flatMap((section, n) => {
    const title = E.fold(section.querySelector('h2').textContent);
    let under = '';
    return [...section.querySelectorAll('h3, h4, tbody tr, li, p, pre')].filter(x => !x.parentElement.closest('td, th') && !(x.matches('p') && x.closest('li'))).map(x => {
      if (x.matches('h3, h4')) { under = E.fold(x.textContent); return null; }
      return { el: x, n, low: E.fold(x.textContent), over: `${title} ${under}` };
    }).filter(Boolean);
  });
  article.before(bar);
  finder(bar, {
    name: 'sheet', hint: 'Find in the cheat sheet', noun: 'line', known: E.wordsIn(units.map(u => u.el.textContent)),
    groups: [{ options: [['all', 'Whole sheet']].concat(parts.map((p, n) => [String(n + 1), p.querySelector('h2').textContent])) }],
    fit: (words, from) => units.filter(u => (from === 'all' || String(u.n + 1) === from) && (E.holds(u.low, words) || E.holds(u.over, words))),
    says: (hits, chosen) => !chosen ? many(parts.length, 'section') : `${many(hits.length, 'line')} ${hits.length === 1 ? 'fits' : 'fit'}, in ${many(new Set(hits.map(u => u.n)).size, 'section')}`,
    draw: (hits, words, chosen) => {
      const on = new Set(hits);
      units.forEach(u => { u.el.hidden = !on.has(u); });
      article.querySelectorAll('section[id^=part] .table, section[id^=part] ul, section[id^=part] ol').forEach(x => { x.hidden = !!x.querySelector('tbody tr, li') && !x.querySelector('tbody tr:not([hidden]), li:not([hidden])'); });
      parts.forEach((p, n) => {
        p.hidden = !hits.some(u => u.n === n);
        p.classList.toggle('first', chosen && !p.hidden && !parts.slice(0, n).some(x => !x.hidden));
        let heading = null;
        const inner = [...p.querySelectorAll('h3, h4, tbody tr, li, p, pre')];
        inner.filter(x => x.matches('h3, h4')).forEach(h => { h.hidden = chosen; });
        inner.forEach(x => { if (x.matches('h3, h4')) heading = x; else if (heading && !x.hidden) heading.hidden = false; });
      });
      article.querySelectorAll(':scope > .lead, :scope > .fold').forEach(x => { x.hidden = chosen; });
      if (window.CSS && CSS.highlights) CSS.highlights.delete('found');
      if (words.length) showWords(words);   // the page stays: somebody is typing in the field above
    }
  });
}

function notesPage() {
  E.showPage(-1, 'Your notes');
  const list = topics.map((t, i) => i).filter(i => E.hasNote(i)), text = i => store.get(NOTE + topics[i].id) || '';
  page().innerHTML = `<div class="page">${head('Your notes', list.length ? `${many(list.length, 'topic')} with notes. They stay ${KEPT}` : 'Nothing yet. Open a topic and choose Notes to write your first one.')}
    ${list.length ? `<div class="tools">${E.findField('noteSearch', 'Search your notes')}<button type="button" class="btn" id="noteFile">Save all as a file</button></div>` : '<p><a class="btn primary" href="#/">All topics</a></p>'}
    <p id="noNotes" role="status" hidden>No note has these words.</p><div class="stack" id="noteList">${list.map(i => `<section class="sheet" data-i="${i}"><h2><a href="${E.link(i, 'notes')}">${esc(topics[i].title)}</a></h2><p class="note-text">${esc(text(i))}</p></section>`).join('')}</div></div>`;
  if (list.length) {
    const field = el('noteSearch'), clear = field.nextElementSibling;
    field.oninput = () => { const words = E.words(field.value); clear.hidden = !field.value; let n = 0; document.querySelectorAll('#noteList > section').forEach(s => { s.hidden = !E.holds(E.fold(s.textContent), words); n += !s.hidden; }); el('noNotes').hidden = n > 0; E.keepStep({ ...history.state, find: field.value }); };
    clear.onclick = () => { field.value = ''; field.oninput(); field.focus(); };
    el('noteFile').onclick = () => E.saveFile(`${PORTAL.key}-notes.txt`, `${PORTAL.name}: your notes\n\n` + list.map(i => `${i + 1}. ${topics[i].title}\n\n${text(i).trim()}\n`).join('\n\n'));
    field.value = (history.state && history.state.find) || '';
    if (field.value) field.oninput();
  }
  land();
}

/* ============================== 13. Voice Walk ============================== */

let voices = [], voice = null, voiceTopic = -1, voicePart = 'master', isAudioPlaying = false;
let voiceAsk = 0, voiceFails = 0;   // counts what was asked for, so that a slow topic does not start after "close"; sentences in a row that could not be said
let voiceSeen = 0, voiceQuiet = 0, voiceLate = 0;   // when voiceWatch() last looked; how often it has heard nobody; when the sentence has to be over
const NO_VOICE = 'The voice does not answer. Try again, choose another voice in the player, or check the connection.';
const CUT_OFF = /^(interrupted|canceled)$/;   // a telephone call: not a fault of the voice
const nobodySpeaks = () => window.speechSynthesis.speaking === false && window.speechSynthesis.pending === false;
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
  voiceFails = 0;
  if (isAudioPlaying) { window.speechSynthesis.cancel(); speakSentence(); }
}

/* Words to say. What is only for the eye stays silent: book pages, text drawings. */
const SAY = PORTAL.speech.map(([short, full]) => [new RegExp('\\b' + short.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g'), full]);
function speakable(html) {
  const box = document.createElement('div');
  box.innerHTML = html;
  box.querySelectorAll('.cite, pre, svg').forEach(x => x.remove());
  box.querySelectorAll('p, ul, ol, li, div, h3, h4, blockquote, .name, br').forEach(x => { x.before('\n'); x.after('\n'); });
  box.querySelectorAll('tr').forEach(r => r.replaceWith('\n' + [...r.children].map(c => c.textContent.trim().replace(/([.,;:]?)\s*\n\s*/g, (_, end) => (end || ',') + ' ')).filter(Boolean).join(', ') + '.\n'));
  let s = box.textContent;
  SAY.forEach(([rx, full]) => { s = s.replace(rx, full); });
  return s.replace(/[ \t]+([.,;:])/g, '$1').replace(/\(\s*\)/g, '').replace(/[ \t]{2,}/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}

/* What is said in one breath: a sentence, or a part of a long one, because voices from the internet fall silent after fifteen seconds. A line ends one, too: headings and
   the points of a list have no full stop. A full stop inside a number (0.5 mm) or after a short form (G. V. Black, e.g.) does not. */
const SENTENCE = /.+?(?:[.!?]+["'\u201d\u2019)\]]*(?=\s+[^a-z\d\s]|\s*$)|$)/g, PART = /.{1,180}$|.{60,179}[,;:.](?=\s)|.{1,180}(?=\s)|.{180}/g;
const SHORT = /(?:^|[\s(.])(?:[A-Za-z]|Dr|Mr|St|vs|cf|viz|al|Fig|No|Vol|approx)\.$/;
function breaths(text) {
  return text.split('\n').flatMap(line => {
    const all = [];
    (line.match(SENTENCE) || []).forEach(s => { if (all.length && SHORT.test(all[all.length - 1])) all[all.length - 1] += s; else all.push(s); });
    return all.flatMap(s => s.trim().match(PART) || []);
  }).map(s => s.trim()).filter(s => /[\p{L}\p{N}]/u.test(s));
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

/* An iPhone lets a page speak only while a button is being pressed, until it has done so once, and says nothing when it refuses. A topic that has to be loaded first would
   come too late, so an empty word is said in time. */
function wakeVoice() { if (/^Apple/.test(navigator.vendor) && 'speechSynthesis' in window && !isAudioPlaying && !saying) window.speechSynthesis.speak(new SpeechSynthesisUtterance('')); }

/* The headphones: starts the open topic at once, with the part whose tab is open. Pressed again, it pauses. */
const voiceLoads = ask => { if (ask === voiceAsk) showToast('The topic did not load. Check the connection.'); };   // not when the player was closed meanwhile
function voiceWalk() {
  const closed = el('masterAudioDock').classList.contains('hidden');
  if (isAudioPlaying || !closed && (topicAt < 0 || topicAt === voiceTopic)) return togglePlayPauseAudio();
  const i = voiceTopicNow(), ask = ++voiceAsk;
  wakeVoice();
  E.need([i]).then(() => ask === voiceAsk && playPart(i, voiceBlocks(i, tabAt).length && topicAt >= 0 && tabAt !== 'master' && ['layman', 'viva'].includes(tabAt) ? tabAt : 'master')).catch(() => voiceLoads(ask));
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
  const ask = ++voiceAsk;
  if (!topics[i].ready) {
    wakeVoice();
    return void E.need([i]).then(() => { if (ask === voiceAsk) playPart(i, part); }).catch(() => voiceLoads(ask));
  }
  stopSaying();
  if (!voiceBlocks(i, part).length) part = 'master';
  voiceTopic = i;
  voicePart = part;
  const dock = el('masterAudioDock');
  if (dock.classList.contains('hidden')) E.fitPlayer();
  dock.classList.remove('hidden');
  el('audioDockTrackTitle').textContent = VOICE_PARTS.find(p => p[0] === part)[1];
  el('audioDockChapterTitle').textContent = `${i + 1}. ${topics[i].title}`;
  dock.querySelectorAll('.player-skip').forEach((b, k) => b.setAttribute('aria-disabled', String(!topics[k ? i + 1 : i - 1])));
  window.speechSynthesis.cancel();
  clearInterval(voiceTick);
  voiceAt = voiceBlocks(i, part);
  sentences = [];
  voiceAt.forEach(b => {
    b.at = sentences.length;
    sentences.push(...breaths(b.text));
  });
  sentenceAt = 0;
  voiceSpent = 0;
  voiceTotal = secondsOf(voiceAt) / rate;
  isAudioPlaying = true;
  voiceClock();
  voiceButtons();
  speakSentence();
  voiceSeen = Date.now();
  voiceTick = setInterval(voiceWatch, 500);
}

/* The clock, and whether the voice is still there. A phone that was in a pocket, a voice that stops in the middle and a browser that wants a tap first send no word of it:
   then the sentence is said again. The time is read from the clock of the device, because a browser looks less often after a page in the background. */
function voiceWatch() {
  const now = Date.now(), since = Math.min(60, (now - voiceSeen) / 1000), engine = window.speechSynthesis;
  voiceSeen = now;
  if (!isAudioPlaying) return;
  voiceQuiet = nobodySpeaks() ? voiceQuiet + 1 : 0;
  if (voiceQuiet > 3 || now > voiceLate) { utteranceNow = null; engine.cancel(); return voiceTrouble('silent'); }
  voiceSpent = Math.min(voiceTotal, voiceSpent + since);
  voiceClock();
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
  voiceQuiet = 0;
  voiceLate = Date.now() + 10000 + u.text.length * 250 / rate;
  u.onend = () => { if (isAudioPlaying && u === utteranceNow) { voiceFails = 0; sentenceAt++; speakSentence(); } };
  u.onerror = e => { if (isAudioPlaying && u === utteranceNow) voiceTrouble(e.error); };
  window.speechSynthesis.speak(u);
}

/* The sentence was not said. What was cut off is said again, what this voice cannot say is left out. When three fail in a row, or the browser waits for a tap, the play button
   comes back, instead of running through the whole text in silence. */
function voiceTrouble(why) {
  const cut = CUT_OFF.test(why), again = cut || why === 'silent', tap = why === 'not-allowed';
  if (!tap && ++voiceFails < 3) { if (!again) sentenceAt++; return speakSentence(); }
  if (!tap && !again) sentenceAt = Math.max(0, sentenceAt - 2);
  voiceFails = 0;
  isAudioPlaying = false;
  voiceButtons();
  if (!tap && !cut) showToast(NO_VOICE);
}

function togglePlayPauseAudio() {
  if (!sentences.length || el('masterAudioDock').classList.contains('hidden')) return voiceWalk();
  if (!isAudioPlaying && sentenceAt === 0 && voiceSpent) return playPart(voiceTopic, voicePart);
  isAudioPlaying = !isAudioPlaying;
  // cancel() stops at once; playing again starts from the same sentence
  if (isAudioPlaying) stopSaying(); else window.speechSynthesis.cancel();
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
  /* The page goes along, unless the reader is busy on it: writing something, or looking at what lies over it. */
  const busy = document.querySelector('dialog[open], html.drawer, main :is(input, textarea):focus, #search:focus');
  if (topicAt === voiceTopic && !busy) window.location.hash = E.link(next, tabAt === 'master' ? '' : tabAt);
  playPart(next, voicePart);
}
const prevAudioTrack = () => changeTrack(-1), nextAudioTrack = () => changeTrack(1);

function closeAudioDock() {
  voiceAsk++;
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
/* What the page needs to show the topics opened so far, and everything the subject has. */
const ownFiles = () => E.pageFiles(PORTAL.store.drawing);
const allFiles = () => E.pageFiles(PORTAL.store.drawing, 'portal-core/jakarta-ext.woff2', ...PORTAL.store.files, ...(PORTAL.spotters.file ? [PORTAL.spotters.file] : []), ...PORTAL.store.pictures);

function offlineCard() {
  const card = el('offline');
  if (!E.canKeep) return;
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
  document.querySelectorAll('.done-btn').forEach(b => { const on = E.isDone(topicAt); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Done' : 'Mark as done'; });   // the button itself stays, and the focus with it
  if (el('dashCount')) dashNumbers();
  if (i === topicAt && done) showToast('Marked as done');
}

function onThemeChange() {
  document.querySelectorAll('.drawing, .zoom').forEach(f => f.draw());
  document.querySelectorAll('.thumb .paper svg').forEach(s => { const b = s.closest('.thumb'), [i, n] = b.dataset.at.split('.').map(Number); const paper = s.parentElement; paper.innerHTML = drawingHtml(topics[i], n); BdsDiagram.suit(paper.firstElementChild); paper.style.background = BdsDiagram.ground(paper.firstElementChild); });
}

E.init({ portalKey: PORTAL.key, storeKey: PORTAL.storeKey, name: PORTAL.name, logo: PORTAL.logo, hubUrl: PORTAL.hubUrl, pdfUrl: PORTAL.pdfUrl, sources: PORTAL.sources,
  dashboard: PORTAL.dashboard, searchPlaceholder: PORTAL.searchPlaceholder, store: PORTAL.store, topics, onDone, onThemeChange });
E.setTheme(document.documentElement.dataset.theme);
findVoices();

history.scrollRestoration = 'manual';
let keepPlace = 0;
const keepNow = near => { clearTimeout(keepPlace); if (!to && shown === pathNow()) E.keepStep({ ...history.state, ...standing(near) }); };
const keepSoon = () => { clearTimeout(keepPlace); keepPlace = setTimeout(keepNow, 120); };
window.addEventListener('scroll', keepSoon, { passive: true });
document.addEventListener('toggle', keepSoon, true);
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]');
  if (a) keepNow(a);   // a tap right after scrolling
  if (a) toWord = !!a.closest('#topicList') && E.searchWords().length > 0 && !E.apart(e);
  if (a && a.hash === '#/audio') wakeVoice();
}, true);
window.addEventListener('hashchange', openAddress);
/* The Back button may bring this page back just as it was left, and another window may change what is saved: colours, marks and notes follow. */
const sameTheme = () => { const theme = store.get('bds.theme'); if (theme && theme !== document.documentElement.dataset.theme) { E.setTheme(theme); onThemeChange(); } };
function follow(key) {   // the name of what has changed; null: it may be anything
  const about = (name, all) => key === null || (all ? key.startsWith(name) : key === name), field = el('notes');
  if (about('bds.theme')) sameTheme();
  if (about(mine('progress')) || about(NOTE, true)) { E.showProgress(); onDone(-1); }
  if (field && field.value !== (store.get(NOTE + topics[topicAt].id) || '') && !(document.hasFocus() && document.activeElement === field)) drawTab();   // not while somebody types in it
  if (el('noteList') && about(NOTE, true)) notesPage();
}
window.addEventListener('pageshow', e => { if (e.persisted) follow(null); });
window.addEventListener('storage', e => follow(e.key));
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#/"]');
  if (!a || E.apart(e) || a.getAttribute('href') !== (window.location.hash || '#/')) return;
  if (!toWord) { window.scrollTo(0, 0); return E.drawer(false); }
  e.preventDefault();   // the topic that was found is open already: it opens again, at the word
  E.keepStep(null);
  openAddress();
});
/* Another page: the voice stops, and when Back brings this one, the player waits at the same sentence. Not "beforeunload": an iPhone does not send it. */
window.addEventListener('pagehide', () => { stopSaying(); if (isAudioPlaying) togglePlayPauseAudio(); });
openAddress(true);

E.keepPage(KEEP, ownFiles).then(changed => { if (changed && el('offline')) offlineCard(); });
