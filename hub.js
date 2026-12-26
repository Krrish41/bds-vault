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
      bar.firstElementChild.style.width = `${done / s.total * 100}%`;
    });
    const of = keys.filter(k => SUBJECTS[k].year === year), total = of.reduce((n, k) => n + SUBJECTS[k].total, 0), done = of.reduce((n, k) => n + doneIn(k), 0);
    el('yearDone').textContent = (done ? `${done} of ` : '') + `${total.toLocaleString('en')} topics${done ? ' done' : ''}`;
    goOn();
  }

  /* The last topic that was opened in any portal */
  function goOn() {
    const last = store.json('bds.last', null), box = el('goOn'), s = last && SUBJECTS[last.key];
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
    if (keep) { store.set('bds.hub.year', String(y)); history.replaceState(null, '', '#/year/' + y); }
    showProgress();
  }

  /* #/year/4 opens a year, #omfs a subject: the portals link back here with their own name. */
  function readAddress() {
    const hash = window.location.hash.replace(/^#\/?/, ''), asked = hash.match(/^year\/([34])$/);
    if (SUBJECTS[hash]) { showYear(SUBJECTS[hash].year); store.set('bds.hub.year', String(year)); el(hash).scrollIntoView({ block: 'center' }); return; }
    showYear(asked ? +asked[1] : +store.get('bds.hub.year') || (keys.find(k => doneIn(k)) ? SUBJECTS[keys.find(k => doneIn(k))].year : 4));
  }

  /* ------------------------------ search ------------------------------ */

  const field = el('search');
  let topics = null, all = '', known = null;

  function withTopics(then) {
    if (topics) return then();
    const file = document.createElement('script');
    file.src = document.body.dataset.topics;
    file.onload = () => {
      topics = keys.flatMap(key => (window.HUB_TOPICS[key] || { t: [] }).t.map(([title, slug, cat]) => ({ key, title, slug, group: window.HUB_TOPICS[key].c[cat] })));
      topics.forEach(t => { t.text = E.fold(`${t.title} ${t.group} ${SUBJECTS[t.key].name}`); t.low = E.fold(t.title); });
      then();
    };
    file.onerror = () => { el('foundCount').textContent = 'The topic list did not load. Check the connection and try again.'; };
    document.head.append(file);
  }

  function search() {
    const words = E.words(field.value), on = field.value.trim().length > 1;
    el('searchClear').hidden = !field.value;
    el('home').hidden = on;
    el('found').hidden = !on;
    if (!on) return;
    withTopics(() => {
      const hits = topics.filter(t => E.holds(t.text, words)), title = t => E.holds(t.low, words);
      hits.sort((a, b) => title(b) - title(a));
      el('foundCount').textContent = hits.length ? `${hits.length === 1 ? '1 topic' : hits.length + ' topics'} found` : 'Nothing found. Try one word, or a shorter one.';
      const other = hits.length ? '' : E.nearest(field.value, known || (known = E.wordsIn(topics.map(t => t.title + ' ' + t.group))));
      if (other) {
        el('foundCount').innerHTML = `Nothing found. Did you mean <span class="whole"><button type="button" class="link" id="meant">${esc(other)}</button>?</span>`;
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

  function dueIn(key) {
    const now = new Date(), today = Math.floor((now - now.getTimezoneOffset() * 60000) / 864e5);
    return Object.values(store.json(`bds.${key}.cards`, {})).reduce((n, of) => n + Object.values(of).filter(c => c[1] <= today).length, 0);
  }

  function chooseSubject(button) {
    const page = button.dataset.page;
    const list = y => `<p>Year ${y === 3 ? 'III' : 'IV'}</p>` + keys.filter(k => SUBJECTS[k].year === y).map(k => {
      const due = page === 'flashcards' ? dueIn(k) : 0;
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
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (MINE.test(k)) work[k] = localStorage.getItem(k); }
    if (!Object.keys(work).length) return E.showToast('There is nothing to save yet.');
    E.saveFile(`bds-vault-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ bdsVault: 1, work }), 'application/json');
    E.showToast('Saved: your progress, notes, flashcards and exam attempts from every subject.');
  }
  function bringBack(file) {
    file.text().then(text => {
      const work = JSON.parse(text).work, names = Object.keys(work).filter(k => MINE.test(k) && typeof work[k] === 'string');
      if (!names.length) throw 0;
      E.ask('Bring your work back', 'What is in the file replaces the same things on this device. Everything else stays.', 'Bring it back', () => {
        const kept = names.every(k => store.set(k, work[k]));
        E.showToast(kept ? 'Your work is back.' : 'This browser did not have room for everything.');
        showProgress();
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
    if (e.key === '/' && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); field.focus(); }
    if (e.key === 'Escape') { E.pop(null, 'key'); if (document.activeElement === field && field.value) { field.value = ''; search(); } }
  });
  window.addEventListener('hashchange', () => { E.clearAway(); readAddress(); });
  window.addEventListener('pageshow', e => { if (e.persisted) { E.setTheme(store.get('bds.theme') || 'dark'); showProgress(); } });
  E.setTheme(document.documentElement.dataset.theme);
  readAddress();
  if (field.value) search();
  if ('serviceWorker' in navigator && window.location.protocol === 'https:') window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
