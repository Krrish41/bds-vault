/* BDS Clinical Vault: what moves on the hub page. The timer, the dialogs and the saved values are core-engine.js, shared with the portals.
   Everything a reader saves is in this browser, under the same names the portals use: progress, last topic, flashcards. */
(function () {
  'use strict';
  const E = window.CoreEngine, { store, esc } = E, SUBJECTS = window.HUB_SUBJECTS, keys = Object.keys(SUBJECTS);
  const el = id => document.getElementById(id);
  const iconOf = key => document.querySelector(`#${key} > svg`).outerHTML.replaceAll(`card_${key}`, `copy_${key}_${iconOf.n = (iconOf.n || 0) + 1}`);

  /* ------------------------------ progress ------------------------------ */

  function doneIn(key) {
    let map = store.json(`bds.${key}.progress`, null) || store.json(`${SUBJECTS[key].store}_completed_topics`, {});
    return Math.min(SUBJECTS[key].total, Array.isArray(map) ? map.length : Object.values(map).filter(Boolean).length);
  }

  function showProgress() {
    keys.forEach(key => {
      const s = SUBJECTS[key], done = doneIn(key), foot = document.querySelector(`#${key} .how-far`);
      foot.innerHTML = done ? `${done} of ${s.total} done` : `${s.total} topics`;
      const bar = document.querySelector(`#${key} .bar`);
      bar.hidden = !done;
      E.fillBar(bar.firstElementChild, done, s.total);
    });
    const of = keys.filter(k => SUBJECTS[k].year === year), total = of.reduce((n, k) => n + SUBJECTS[k].total, 0), done = of.reduce((n, k) => n + doneIn(k), 0);
    el('yearDone').textContent = (done ? `${done} of ` : '') + `${total.toLocaleString('en')} topics${done ? ' done' : ''}`;
    goOn();
  }

  /* The last topic that was opened in any portal */
  function goOn() {
    const last = store.json('bds.last', null), box = el('goOn'), s = last && keys.includes(last.key) && SUBJECTS[last.key];
    box.hidden = !s;
    if (!s) return;
    box.href = `${s.url}#/topic/${last.slug}`;
    box.innerHTML = `${iconOf(last.key)}<span><small>Continue with ${esc(s.name)}</small><strong>${esc(last.title)}</strong></span>`;
  }

  /* ------------------------------ years ------------------------------ */

  let year = 3;
  function showYear(y, keep) {
    year = y;
    [3, 4].forEach(n => {
      const tab = el('year' + n), on = n === y;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      el('grid' + n).hidden = !on;
    });
    if (keep) { store.set('bds.hub.year', String(y)); E.keepStep(null, '#/year/' + y); }
    showProgress();
  }

  /* #/year/4 opens a year, #omfs a subject: the portals link back here with their own name. */
  function readAddress() {
    const hash = window.location.hash.replace(/^#\/?/, ''), asked = hash.match(/^year\/([34])$/);
    if (keys.includes(hash)) { showYear(SUBJECTS[hash].year); store.set('bds.hub.year', String(year)); el(hash).scrollIntoView({ block: 'center' }); return; }
    const kept = [3, 4].find(y => String(y) === store.get('bds.hub.year')), read = keys.find(k => doneIn(k));
    showYear(asked ? +asked[1] : kept || (read ? SUBJECTS[read].year : 4));
  }

  /* ------------------------------ search ------------------------------ */

  const field = el('search');
  let topics = null, all = '', known = null;

  function withTopics(then) {
    if (topics) return then();
    E.loadFile(document.body.dataset.topics).then(() => {
      if (!topics) {
        topics = keys.flatMap(key => (window.HUB_TOPICS[key] || { t: [] }).t.map(([title, slug, cat]) => ({ key, title, slug, group: window.HUB_TOPICS[key].c[cat] })));
        topics.forEach(t => { t.text = E.fold(`${t.title} ${t.group} ${SUBJECTS[t.key].name}`); t.low = E.fold(t.title); });
      }
      then();
    }, () => { el('foundCount').textContent = 'The topic list did not load. Check the connection and try again.'; });
  }

  function search() {
    const words = E.words(field.value), on = field.value.trim().length > 1;
    E.keepStep({ ...history.state, find: field.value, all });   // a phone may throw the page away meanwhile: Back from a topic still finds the search
    el('searchClear').hidden = !field.value;
    el('home').hidden = on;
    el('found').hidden = !on;
    if (!on) return;
    if (!topics) el('foundCount').textContent = 'Reading the list of topics…';
    withTopics(() => {
      const hits = topics.filter(t => E.holds(t.text, words)), title = t => E.holds(t.low, words);
      hits.sort((a, b) => title(b) - title(a));
      el('foundCount').textContent = hits.length ? `${hits.length === 1 ? '1 topic' : hits.length + ' topics'} found` : 'Nothing found. Try one word, or a shorter one.';
      const other = hits.length ? '' : E.nearest(field.value, known || (known = E.wordsIn(topics.map(t => t.title + ' ' + t.group))));
      if (other) {
        el('foundCount').innerHTML = 'Nothing found. ' + E.didYouMean(other, 'id="meant"');
        el('meant').onclick = () => { field.value = other; search(); field.focus(); };
      }
      el('foundList').innerHTML = keys.map(key => {
        const of = hits.filter(t => t.key === key), few = all === key || of.length < 8 ? of : of.slice(0, 6);
        if (!of.length) return '';
        return `<section><h2>${iconOf(key)}${esc(SUBJECTS[key].name)} <small>${of.length}</small></h2><div class="lines">${few.map(t => `<a href="${SUBJECTS[key].url}#/topic/${t.slug}"><span>${E.markWords(t.title, words)}</span><small>${esc(t.group)}</small></a>`).join('')}${few.length < of.length ? `<button type="button" class="rest" data-all="${key}">Show all ${of.length}</button>` : ''}</div></section>`;
      }).join('');
    });
  }

  /* ------------------------------ study tools ------------------------------ */

  function chooseSubject(button) {
    const page = button.dataset.page;
    const list = y => `<p>Year ${y === 3 ? 'III' : 'IV'}</p>` + keys.filter(k => SUBJECTS[k].year === y).map(k => {
      const due = page === 'flashcards' ? E.dueIn(k) : 0;
      return `<a href="${SUBJECTS[k].url}#/${page}" data-subject="${k}">${iconOf(k)}${esc(SUBJECTS[k].name)}${due ? `<small>${due} due</small>` : ''}</a>`;
    }).join('');
    E.dialog('hubTool', button.textContent.trim(), `<div class="choose">${list(year)}${list(year === 3 ? 4 : 3)}</div>`);
  }

  /* ------------------------------ quick reference ------------------------------ */

  const openLab = () => E.dialog('hubLab', 'Lab values', el('labText').innerHTML);
  function openMarks() {
    const first = keys.find(k => SUBJECTS[k].year === year);
    const box = E.dialog('hubMarks', 'How 15 marks are given', '<ul class="scheme"></ul>', E.choice('marksOf', 'Subject', [3, 4].map(y => ({ name: `Year ${y === 3 ? 'III' : 'IV'}`, options: keys.filter(k => SUBJECTS[k].year === y).map(k => [k, SUBJECTS[k].name]) })), first));
    const pick = el('marksOf'), show = () => { box.querySelector('ul').innerHTML = SUBJECTS[pick.dataset.value].scheme.map(p => `<li><span><strong>${esc(p.part)}</strong>${esc(p.look)}</span><b>${esc(p.marks).toLowerCase()}</b></li>`).join(''); };
    pick.addEventListener('change', show);
    show();
  }

  /* ------------------------------ copy of the reader's work ------------------------------ */

  const MINE = /^(bds\.(?!focus|hub)|\w+_(completed_topics|notes_))/;
  function saveWork() {
    const work = {};
    try { Object.keys(localStorage).filter(k => MINE.test(k)).forEach(k => { work[k] = store.get(k); }); } catch (e) { /* this browser keeps nothing */ }
    if (!Object.keys(work).length) return E.showToast('There is nothing to save yet.');
    /* The day of the reader: toISOString() alone tells the one of Greenwich, and that is yesterday in India until half past five. */
    E.saveFile(`bds-vault-${new Date(E.today() * 864e5).toISOString().slice(0, 10)}.json`, JSON.stringify({ bdsVault: 1, work }), 'application/json');
    E.showToast('Saved: your progress, notes, flashcards and exam attempts from every subject.');
  }
  function bringBack(file) {
    file.text().then(text => {
      const work = JSON.parse(text).work, names = Object.keys(work).filter(k => MINE.test(k) && typeof work[k] === 'string');
      if (!names.length) throw 0;
      E.ask('Bring your work back', 'What is in the file replaces the same things on this device. Everything else stays.', 'Bring it back', () => {
        const kept = names.map(k => store.set(k, work[k])).every(Boolean);   // each is tried: what is short may still have room
        E.showToast(kept ? 'Your work is back.' : 'This browser did not have room for everything.');
        catchUp();
      });
    }).catch(() => E.showToast('This is not a file saved from here.'));
  }

  /* ------------------------------ start ------------------------------ */

  function toggleTheme() {
    const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    E.setTheme(theme);
    ['bds.theme', 'bds_vault_theme'].concat(keys.map(k => `bds.${k}.theme`)).forEach(k => store.set(k, theme));
  }

  const actions = { theme: toggleTheme, tool: chooseSubject, lab: openLab, marks: openMarks, save: saveWork, load: () => el('workFile').click(), report: () => window.openFeedbackModal() };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-do]'), more = e.target.closest('[data-all]');
    if (b) actions[b.dataset.do](b);
    if (more) { all = more.dataset.all; search(); }
  });
  [3, 4].forEach(y => {
    el('year' + y).onclick = () => showYear(y, true);
    el('year' + y).onkeydown = e => { if (/^Arrow(Left|Right)$/.test(e.key)) { showYear(7 - y, true); el('year' + year).focus(); } };
  });
  let typing;
  field.oninput = () => { clearTimeout(typing); all = ''; typing = setTimeout(search, 100); };
  field.onfocus = () => withTopics(() => {});
  el('searchClear').onclick = () => { field.value = ''; search(); field.focus(); };
  el('workFile').onchange = e => { if (e.target.files[0]) bringBack(e.target.files[0]); e.target.value = ''; };
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/' && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); E.pop(); field.focus(); field.select(); }
    if (e.key === 'Escape') { E.pop(null, 'key'); if (document.activeElement === field && field.value) { field.value = ''; search(); } }
  });
  window.addEventListener('hashchange', () => { E.clearAway(); readAddress(); });
  const catchUp = () => { E.setTheme(store.get('bds.theme') || 'dark'); showProgress(); };   // the Back button, or another window that has changed something
  window.addEventListener('pageshow', e => { if (e.persisted) { E.clearAway(); catchUp(); } });   // the list of subjects that was left open is over
  window.addEventListener('storage', catchUp);
  E.setTheme(document.documentElement.dataset.theme);
  readAddress();
  if (history.state && history.state.find) { field.value = history.state.find; all = history.state.all || ''; }
  if (field.value) search();
  E.keepPage('bds.hub', () => E.pageFiles());   // the list of topics is kept as soon as somebody has searched
})();
