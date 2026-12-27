/**
 * BDS Clinical Vault: the frame around every page.
 * The portals use all of it. The hub uses parts 1, 2, 3 and 4 only.
 *
 *   1. Small helpers and storage     5. Topics: files, done marks, search
 *   2. Dialogs and short messages    6. Side panel and top bar
 *   3. Feedback                      7. Voice Walk player controls
 *   4. Focus timer                   8. A list to choose from
 *                                    9. Keyboard and start
 */
(function (window) {
  'use strict';

  /* ============================== 1. Small helpers and storage ============================== */

  const byId = id => document.getElementById(id);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const line = (path, size, width) => `<svg width="${size || 18}" height="${size || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width || 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const REPO = 'https://github.com/Krrish41/bds-vault';
  const HUB = 'https://krrish41.github.io/bds-vault/';
  const EMAIL = 'krrish4173@gmail.com';

  /* What the reader saved lives in this browser. Reading or writing it can fail (private window, full disk), and must never stop the page: then what was chosen or written
     holds as long as the page is open, and set() says false. */
  const unsaved = new Map();
  const store = {
    get(key) { if (unsaved.has(key)) return unsaved.get(key); try { return localStorage.getItem(key); } catch (e) { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); unsaved.delete(key); return true; } catch (e) { unsaved.set(key, String(value)); return false; } },
    json(key, other) { try { return JSON.parse(store.get(key)) || other; } catch (e) { return other; } }
  };
  const canKeep = 'serviceWorker' in navigator && window.isSecureContext && window.location.protocol !== 'file:' && 'caches' in window;   // files, for reading without a connection
  /* The step in the history of the browser that the page stands on, or a new one. Safari allows a page a hundred changes in half a minute and throws at
     the next: then this one is not kept, and that is all. */
  function keepStep(state, address, added) { try { history[added ? 'pushState' : 'replaceState'](state, '', address); } catch (e) { /* too many at once */ } }
  /* A link that is pressed together with one of these keys opens in another tab or window, or is saved, and this page stays as it is. */
  const apart = e => e.ctrlKey || e.metaKey || e.shiftKey || e.altKey;

  const ICON = {
    close: '<path d="M18 6 6 18M6 6l12 12"/>', menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', panel: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
    left: '<path d="m15 18-6-6 6-6"/>', down: '<path d="m6 9 6 6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    phones: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>',
    clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9.5 2h5"/>', moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    note: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>'
  };
  const icon = (name, size, width) => line(ICON[name], size, width);
  const DOTS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';

  /* ------------------------------ words of a search ------------------------------ */

  /* One form for every spelling, for the notes and for what is typed: anaesthesia and anesthesia, tumour and tumor, sterilise and sterilize,
     fibre and fiber, x-ray and xray, with or without accents. Only used to compare, never shown. */
  const fold = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u2010-\u2012\u2019'-]/g, '').replace(/[ao]e/g, 'e').replace(/our/g, 'or')
    .replace(/([iy])z/g, '$1s').replace(/\b(cent|fib|calib)(?:re|er)/g, '$1r').replace(/sulph/g, 'sulf').replace(/gray/g, 'grey').replace(/mould/g, 'mold');
  /* Without its ending, so that impaction finds impacted, biopsies finds biopsy and cysts finds cyst. Short words keep theirs. */
  const stem = word => { const m = /^(.{4,}t)(?:i|io|ions?)$/.exec(word) || /^(.{2,}ss|.{4,}is)e[sd]?$/.exec(word) || /^(.{5,})(?:ed|ing|ies|y)$/.exec(word) || /^(.{3,}[^siu])s$/.exec(word); return m && !/ie$/.test(m[1]) ? m[1] : word; };
  /* The words typed, in that form. The last one may be half a word: "tumou" is on its way to tumour. */
  const wordsOf = query => fold(query).replace(/ou$/, 'o').replace(/\b(cent|fib|calib)e$/, '$1').split(/[\s,;:()/]+/).filter(Boolean).map(stem);
  const holds = (folded, words) => words.every(w => folded.includes(w));

  /* The same words in the text as it is written there, whatever the spelling. */
  const LETTER = { a: '[aàáâä]', c: '[cç]', e: '(?:[ao]?e|[éèêë])', i: '[iíï]', n: '[nñ]', o: '[oóôöø]', u: '[uúûü]' };
  const letters = word => [...word].map((c, k, all) => c === 'o' && all[k + 1] === 'r' ? '[oö]u?' : c === 's' && /[iy]/.test(all[k - 1] || '') ? '[sz]' : LETTER[c] || c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join("['\u2019\u2010-\u2012-]?");
  const spelled = word => { const m = /^(cent|fib|calib)r(.*)$/.exec(word), w = m ? `${letters(m[1])}(?:re|er|r)${letters(m[2])}` : letters(word); return word.length < 4 ? w : `${w}(?:(?:ions?|ed|ing|ies|es|y|s)(?![a-z]))?`; };

  /* The nearest word that exists, for a slip of the finger. "known" is a set of words. Up to two letters may differ, one in short words. */
  function far(a, b, most) {
    if (Math.abs(a.length - b.length) > most) return most + 1;
    let before = [], last = Array.from({ length: b.length + 1 }, (_, k) => k);
    for (let i = 1; i <= a.length; i++) {
      const now = [i];
      for (let k = 1; k <= b.length; k++) {
        now[k] = Math.min(last[k] + 1, now[k - 1] + 1, last[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
        if (i > 1 && k > 1 && a[i - 1] === b[k - 2] && a[i - 2] === b[k - 1]) now[k] = Math.min(now[k], before[k - 2] + 1);
      }
      if (Math.min(...now) > most) return most + 1;
      before = last;
      last = now;
    }
    return last[b.length];
  }
  function nearest(query, known) {
    let changed = false;
    const list = [...known].map(w => [w, fold(w)]), out = query.toLowerCase().split(/\s+/).filter(Boolean).map(typed => {
      const word = fold(typed), most = word.length < 4 ? 0 : word.length < 6 ? 1 : 2;
      if (!most || list.some(([, f]) => f.includes(word))) return typed;
      let best = null, by = most + 0.9;
      list.forEach(([w, f]) => {
        const whole = far(word, f, most), start = f.length > word.length ? far(word, f.slice(0, word.length), most) + 0.5 : 99, d = Math.min(whole, start) + (f[0] === word[0] ? 0 : 0.4);
        if (d < by) { by = d; best = w; }
      });
      if (best) changed = true;
      return best || typed;
    });
    return changed ? out.join(' ') : '';
  }
  /* "mark" finds the link again. The question mark belongs to it: what is asked can be a whole title, and has as many lines as it needs. */
  const didYouMean = (word, mark) => `Did you mean <button type="button" class="link" ${mark}>${esc(word)}?</button>`;
  const wordsIn = texts => new Set(texts.flatMap(t => t.toLowerCase().match(/[\p{L}]{4,}/gu) || []));

  /* The field to type in, the same on every page. */
  const findField = (id, hint, value) => `<div class="find-field">${icon('search', 18)}<input type="search"${id ? ` id="${id}"` : ''} placeholder="${esc(hint)}" aria-label="${esc(hint)}" value="${esc(value || '')}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><button type="button" aria-label="Clear the search"${value ? '' : ' hidden'}>${icon('close', 16)}</button></div>`;

  /* ============================== 2. Dialogs and short messages ============================== */

  /* The last but one line: in a very low window the title would leave no room for the text, so the whole dialog moves. */
  const STYLE = `
    html:has(dialog.bds-dialog[open]) { overflow: hidden; }
    .bds-dialog { --wide: 560px; inset: var(--safe-t) var(--safe-r) var(--safe-b) var(--safe-l); width: min(var(--wide), 100vw - 24px - var(--safe-l) - var(--safe-r)); max-width: none; max-height: calc(100dvh - 24px - var(--safe-t) - var(--safe-b)); margin: auto; padding: 0; overflow: hidden; color: var(--text-primary); background: var(--bg-surface-elevated); border: 1px solid var(--border-strong); border-radius: 14px; }
    html[data-theme="light"] .bds-dialog, html[data-theme="light"] .bds-toast { background: #fff; }
    .bds-dialog[open] { display: flex; flex-direction: column; animation: bdsIn 0.16s ease-out; }
    .bds-dialog::backdrop { background: rgba(0, 0, 0, 0.6); }
    @keyframes bdsIn { from { opacity: 0; transform: translateY(8px); } }
    .bds-dialog-top { position: relative; z-index: 1; flex: none; background: inherit; border-bottom: 1px solid transparent; transition: box-shadow 0.16s ease, border-color 0.16s ease; }
    .bds-dialog.scrolled .bds-dialog-top { border-color: var(--border-strong); box-shadow: 0 8px 18px rgba(0, 0, 0, 0.34); }
    html[data-theme="light"] .bds-dialog.scrolled .bds-dialog-top { box-shadow: 0 6px 14px rgba(15, 23, 42, 0.1); }
    .bds-dialog-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 10px 8px 20px; }
    .bds-dialog-pick:not(:empty) { padding: 0 20px 14px; }
    .bds-dialog-head h2 { margin: 0; font-size: min(1.1rem, 7vw); font-weight: 700; line-height: 1.3; }
    .bds-dialog-head button { display: flex; align-items: center; justify-content: center; flex: none; width: 44px; height: 44px; padding: 0; color: var(--text-secondary); background: none; border: 0; border-radius: 8px; cursor: pointer; }
    .bds-dialog-head button:hover { color: var(--text-primary); }
    .bds-dialog-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; padding: 4px 20px 20px; font-size: 0.95rem; line-height: 1.55; color: var(--text-secondary); }
    .bds-dialog-body p { margin: 0 0 14px; }
    .bds-dialog-body a { color: var(--accent-primary, var(--text-primary)); }
    .bds-dialog-body pre { margin: 0 0 14px; padding: 12px 14px; white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; font-size: 0.86rem; background: var(--bg-base); border: 1px solid var(--border-color); border-radius: 8px; }
    .bds-dialog-buttons { display: flex; flex-wrap: wrap; gap: 8px; }
    .bds-btn { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 0 16px; font: inherit; font-size: 0.9rem; font-weight: 600; color: var(--text-primary); text-decoration: none; background: var(--bg-surface); border: 1px solid var(--border-strong); border-radius: 8px; cursor: pointer; }
    .bds-btn:hover { border-color: var(--text-muted); }
    .bds-dialog-body a.bds-btn { color: var(--text-primary); }
    .bds-btn.primary, .bds-dialog-body a.bds-btn.primary { color: #fff; background: var(--accent-btn-bg, #0f766e); border-color: var(--accent-btn-bg, #0f766e); }
    .bds-btn.primary:hover { background: var(--accent-btn-hover, #115e59); }
    .bds-walk { font-size: 2.2rem; font-weight: 700; line-height: 1.2; color: var(--text-primary); font-variant-numeric: tabular-nums; }
    #bdsToasts { position: fixed; top: calc(6px + var(--safe-t)); bottom: max(20px + var(--safe-b), var(--dock, 0px) + 10px); left: 50%; z-index: 300; display: flex; flex-direction: column; gap: 8px; width: max-content; max-width: min(420px, calc(100vw - 32px)); transform: translateX(-50%); pointer-events: none; }
    dialog #bdsToasts { bottom: calc(20px + var(--safe-b)); }
    .bds-toast:first-child { margin-top: auto; }   /* down at the player; without room it stops at the top edge */
    .bds-toast { flex: none; padding: 12px 16px; font-size: 0.92rem; line-height: 1.4; color: var(--text-primary); background: var(--bg-surface-elevated); border: 1px solid var(--border-strong); border-radius: 10px; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35); animation: bdsIn 0.16s ease-out; }
    @media (max-height: 399px) { .bds-toast:not(:last-child) { display: none; } .bds-toast:last-child { margin-top: auto; } }
    @media (max-height: 259px) { .bds-dialog[open] { display: block; overflow-y: auto; } .bds-dialog-body { overflow: visible; } }
    @media (prefers-reduced-motion: reduce) { .bds-dialog[open], .bds-toast { animation: none; } .bds-dialog-top { transition: none; } }`;

  function addStyle() {
    if (byId('bdsStyle')) return;
    const el = document.createElement('style');
    el.id = 'bdsStyle';
    el.textContent = STYLE;
    document.head.prepend(el);
  }

  /* A dialog is made once and filled each time. The browser keeps the focus inside it, closes it on Escape and gives the focus back.
     The title, and what is in "top" (a list to choose from), stay in place while the rest scrolls under them. */
  function dialog(id, title, html, top) {
    addStyle();
    let box = byId(id);
    if (!box) {
      box = document.createElement('dialog');
      box.id = id;
      box.className = 'bds-dialog';
      box.setAttribute('aria-labelledby', id + 'Title');
      box.innerHTML = `<div class="bds-dialog-top"><div class="bds-dialog-head"><h2 id="${id}Title"></h2><button type="button" aria-label="Close">${icon('close', 20)}</button></div><div class="bds-dialog-pick"></div></div><div class="bds-dialog-body"></div>`;
      const body = box.lastElementChild;
      body.addEventListener('scroll', () => box.classList.toggle('scrolled', body.scrollTop > 1), { passive: true });
      box.querySelector('button').onclick = () => box.close();
      let from = null;   // where the finger or the mouse went down: words that are selected up to a place beside the dialog do not close it
      box.addEventListener('pointerdown', e => { from = e.target; });
      box.addEventListener('click', e => { if (e.target === box && from === box) box.close(); });
    }
    box.querySelector('h2').textContent = title;
    box.querySelector('.bds-dialog-pick').innerHTML = top || '';
    const body = box.querySelector('.bds-dialog-body');   // not the last part: a message may stand behind it
    body.innerHTML = html;
    if (!box.open) {
      const menu = document.activeElement && document.activeElement.closest('.pop');
      if (menu) document.querySelector(`[data-pop="${menu.id}"]`).focus();   // chosen in a menu, which is gone when the dialog gives the focus back
      document.body.append(box);   // the last one in the page is the one on top
      box.showModal();
      seatToasts();
    }
    box.scrollTop = body.scrollTop = 0;
    return box;
  }

  /* A message stands above the player (--dock in the style). An open dialog covers the whole page, so then it stands in the dialog, also when that
     opens or closes a moment later. */
  function seatToasts() {
    const box = byId('bdsToasts'), host = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
    if (box && box.parentNode !== host) host.append(box);
  }
  document.addEventListener('close', seatToasts, true);

  function showToast(message, seconds) {
    addStyle();
    let box = byId('bdsToasts');
    if (!box) {
      box = document.createElement('div');
      box.id = 'bdsToasts';
      box.setAttribute('role', 'status');
      document.body.append(box);
    }
    seatToasts();
    while (box.children.length > 1) box.firstChild.remove();
    const toast = document.createElement('div');
    toast.className = 'bds-toast';
    toast.textContent = message;
    box.append(toast);
    setTimeout(() => toast.remove(), (seconds || 4) * 1000);
  }

  function ask(title, message, yes, fn) {
    const box = dialog('bdsAsk', title, `<p>${esc(message)}</p><div class="bds-dialog-buttons"><button type="button" class="bds-btn primary">${esc(yes)}</button><button type="button" class="bds-btn">Cancel</button></div>`);
    const [ok, no] = box.querySelectorAll('.bds-btn');
    ok.onclick = () => { box.close(); fn(); };
    no.onclick = () => box.close();
    no.focus();
  }

  /* ------------------------------ where a menu may stand ------------------------------ */

  /* Every menu and every list asks here, so none can stand outside the screen: tools/tests/check_edges.py opens them all, at every size.
     This is the part of the window that is free: below the top bar, also while the bar is away (in a dialog: below the edge), clear of the notch
     and the home bar of a phone. An empty box that nobody sees (.clear-room) fills what is clear of them. */
  const clear = document.createElement('i');
  clear.className = 'clear-room';
  document.body.append(clear);
  function room(button) {
    const at = clear.getBoundingClientRect(), bar = !button.closest('dialog') && document.querySelector('.portal-topbar');
    return { top: bar ? bar.offsetHeight + 4 : at.top + 10, right: at.right - 10, bottom: at.bottom - 10, left: at.left + 10 };
  }

  /* A menu under a button ends where the button ends (.pop). A button far on the left has no room for that: then the menu begins where the page
     begins. And when a part of it would be below the window, behind the player or, after the phone was turned, above the window, the page moves.
     It is never taller than what is free. On a phone on its side the player leaves too little room, so there the menu lies over it. */
  let wide = 0, high = 0, low = false;   // the free part of the window when the menu was placed; under 300 px or not
  function hang(menu) {
    menu.style.right = menu.style.maxHeight = '';
    high = clear.offsetHeight;
    const box = menu.closest('.content-area, .portal-topbar'), start = box.getBoundingClientRect().left + parseFloat(getComputedStyle(box).paddingLeft), at = menu.getBoundingClientRect();
    if (at.left < start) menu.style.right = at.left - start + 'px';
    if (box.matches('.portal-topbar')) return document.documentElement.classList.remove('bar-away');   // pressed while the bar was leaving
    const player = window.innerHeight > 479 && document.querySelector('.player:not(.hidden)'), free = room(menu), end = player ? player.getBoundingClientRect().top - 10 : free.bottom, tall = Math.min(at.height, end - free.top);
    if (tall < at.height) menu.style.maxHeight = tall + 'px';
    const off = Math.min(Math.max(0, at.top + tall - end), at.top - free.top);   // its beginning is seen in any case
    if (off) window.scrollBy({ top: off, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  /* The lists of the player open upwards from their button, up to the top bar. Where that is too little, in a low window, they stand at its foot, over the player. */
  function reach(list, button) {
    const free = room(button), above = button.getBoundingClientRect().top - 10 - free.top, over = above < 140;
    list.style.bottom = over ? list.closest('.player-pick').getBoundingClientRect().bottom - free.bottom + 'px' : '';
    list.style.maxHeight = Math.min(440, over ? free.bottom - free.top : above) + 'px';
  }
  /* The phone was turned while a menu was open. The event "resize" is not enough: a phone may report its new size first and the new place of the
     notch a moment later. The empty box changes with both. When only its height changes, the address bar of a phone comes or goes, because the
     reader moves the page: then a menu stays where it is, or the page would jump back to it. A window that loses a quarter of its height is shared
     with another app. */
  new ResizeObserver(() => {
    const menu = document.querySelector('.pop:not([hidden])'), list = document.querySelector('.player-menu:not([hidden])'), turned = wide !== clear.offsetWidth || clear.offsetHeight < high * 0.75;
    wide = clear.offsetWidth;
    if (low !== (low = window.innerHeight < 300) && document.querySelector('.player:not(.hidden)')) CoreEngine.fitPlayer();   // first the player, because a menu ends above it
    if (menu && turned) hang(menu);
    if (CoreEngine._titleWatch && CoreEngine._barHigh !== byId('portalTopBar').offsetHeight) CoreEngine.watchTitle();   // the notch is at another side
    if (list) reach(list, list.closest('.player-pick').querySelector('[aria-haspopup]'));
  }).observe(clear);

  /* The Back button of an Android phone closes what stands over the page, a menu, a list or the side panel, and not the page. A dialog does that by itself. */
  let closer = null;
  function guard() {
    const open = choosing && choosing.box.isConnected || document.querySelector('.pop:not([hidden]), .player-menu:not([hidden]), html.drawer');
    if (!open && closer) closer = void closer.destroy();
    if (!open || closer || !window.CloseWatcher) return;
    closer = new CloseWatcher();
    closer.onclose = () => {
      closer = null;
      if (choosing) closeChoice(true);
      else if (document.querySelector('.player-menu:not([hidden])')) CoreEngine.togglePlayerMenu(null, true);
      else if (document.querySelector('.pop:not([hidden])')) CoreEngine.pop(null, 'key');
      else CoreEngine.drawer(false);
    };
  }

  const copy = (text, done) => (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
    .then(() => showToast(done)).catch(() => showToast('This browser did not allow copying. Select the text and copy it.'));

  /* A site on the home screen of an iPhone shows a download on a screen from which no way leads back (bugs.webkit.org, 231892 and 236943). There the file goes through the
     list for sharing, which has "Save to Files". */
  function saveFile(name, text, type) {
    const file = new File([text], name, { type: type || 'text/plain;charset=utf-8' });
    if (navigator.standalone && navigator.canShare && navigator.canShare({ files: [file] })) return void navigator.share({ files: [file] }).catch(() => {});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);   // an iPhone asks first and reads the file only after the answer (bugs.webkit.org, 211234)
  }

  /* ============================== 3. Feedback ============================== */

  function openFeedback() {
    const ua = navigator.userAgent, pick = (list, other) => (list.find(([rx]) => rx.test(ua)) || [0, other])[1];
    const system = pick([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X/, navigator.maxTouchPoints > 1 ? 'iPad' : 'Mac'], [/Linux/, 'Linux']], 'Unknown device');
    const browser = pick([[/Edg(A|iOS)?\//, 'Edge'], [/Firefox\/|FxiOS/, 'Firefox'], [/SamsungBrowser/, 'Samsung Internet'], [/Chrome\/|CriOS/, 'Chrome'], [/Safari\//, 'Safari']], 'unknown browser');
    const topic = CoreEngine.topics[CoreEngine.current];
    const where = CoreEngine.config ? CoreEngine.config.name : 'BDS Clinical Vault';
    const text = `Page: ${where}${topic ? ', topic ' + (CoreEngine.current + 1) + ', ' + topic.title : ''}
Link: ${window.location.href}
Device: ${system}, ${browser}, ${window.innerWidth} x ${window.innerHeight}, ${document.documentElement.dataset.theme || 'dark'} mode

What is wrong:


What it should be (with the book and page, if it is a correction):

`;
    const box = dialog('bdsFeedback', 'Report a mistake', `
      <p>Found something wrong, or something that does not work? Write to <a href="mailto:${EMAIL}">${EMAIL}</a>. These details help to find it:</p>
      <pre id="bdsFeedbackText"></pre>
      <div class="bds-dialog-buttons"><a class="bds-btn primary" target="_blank" rel="noopener" href="mailto:${EMAIL}?subject=${encodeURIComponent('BDS Clinical Vault: ' + where)}&body=${encodeURIComponent(text)}">Write the email</a>
      <button type="button" class="bds-btn" data-copy="text">Copy the details</button><button type="button" class="bds-btn" data-copy="email">Copy the address</button></div>`);
    byId('bdsFeedbackText').textContent = text.trim();
    box.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => b.dataset.copy === 'email' ? copy(EMAIL, 'Address copied') : copy(text, 'Details copied'); });
  }

  /* ============================== 4. Focus timer ============================== */

  /* One timer for the hub and all portals, kept in the browser. It ticks only while a session is running. */
  const BdsTimer = {
    KEY: 'bds.focus.timer',

    getState() {
      const s = store.json(this.KEY, null), whole = s && /^(idle|paused|running)$/.test(s.status) && s.remainingSeconds >= 0 && (s.status !== 'running' || s.targetEndTime > 0);
      return whole ? s : { status: 'idle', durationMinutes: 25, remainingSeconds: 25 * 60, targetEndTime: null };
    },
    save(s) {
      s.lastUpdated = Date.now();
      store.set(this.KEY, JSON.stringify(s));
      this.render();
    },
    init() {
      if (this.ready) return;
      this.ready = true;
      this.render();
      window.addEventListener('storage', e => { if (e.key === this.KEY) this.render(); });
    },
    left(s) { return s.status === 'running' ? Math.max(0, Math.round((s.targetEndTime - Date.now()) / 1000)) : s.remainingSeconds; },
    toggle() {
      const s = this.getState();
      if (s.status === 'running') Object.assign(s, { status: 'paused', remainingSeconds: this.left(s), targetEndTime: null });
      else {
        if (!(s.remainingSeconds > 0)) s.remainingSeconds = (s.durationMinutes || 25) * 60;
        Object.assign(s, { status: 'running', targetEndTime: Date.now() + s.remainingSeconds * 1000 });
      }
      this.save(s);
    },
    reset(minutes) {
      const m = minutes || 25;
      this.save({ status: 'idle', durationMinutes: m, remainingSeconds: m * 60, targetEndTime: null });
    },
    formatTime(sec) { return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`; },

    render() {
      const s = this.getState(), running = s.status === 'running', left = this.left(s);
      if (running && !this.clock) { this.clock = setInterval(() => this.render(), 500); this.openSound(); }
      if (!running && this.clock) this.clock = clearInterval(this.clock);
      if (running && left <= 0) {
        const late = Date.now() - s.targetEndTime;
        this.save({ ...s, status: 'idle', remainingSeconds: (s.durationMinutes || 25) * 60, targetEndTime: null });
        if (late < 3600000) this.finished();   // not when the page is opened again the next day
        return;
      }
      const put = (names, text) => names.forEach(n => { const el = byId(n); if (el && el.textContent !== text) el.textContent = text; });
      put(['timerText'], running || s.status === 'paused' ? this.formatTime(left) : 'Timer');
      put(['timerBig', 'navTimerDisplay', 'timerMainDigits', 'overflowTimerDigits'], this.formatTime(left));
      put(['timerStart', 'timerStartBtn', 'overflowTimerStartBtn'], running ? 'Pause' : s.status === 'paused' ? 'Go on' : 'Start');
      put(['navTimerStateText'], running ? 'Running' : s.status === 'paused' ? 'Paused' : 'Focus');
      put(['overflowTimerState'], running ? 'Running' : s.status === 'paused' ? 'Paused' : `${s.durationMinutes || 25} minutes`);
      ['timerBtn', 'navTimerPill', 'overflowTimerDot'].forEach(n => { const el = byId(n); if (el) ['on', 'running', 'active'].forEach(c => el.classList.toggle(c, running)); });
      [25, 50].forEach(m => ['timer' + m, 'btnPreset' + m, 'overflowPreset' + m].forEach(n => { const el = byId(n); if (el) ['on', 'active'].forEach(c => el.classList.toggle(c, s.durationMinutes === m)); }));
    },

    /* An iPhone lets a page make a sound only with what was opened while something was being pressed, and says nothing when it refuses. So the first press while a clock runs
       opens it, on every page the reader goes to, and it waits. */
    async wake() { this.audio = this.audio || new (window.AudioContext || window.webkitAudioContext)(); await this.audio.resume(); },
    openSound() {
      const open = () => this.wake().then(() => this.rings || this.audio.suspend()).catch(() => {}), now = navigator.userActivation;
      if (!now || now.isActive) open();   // an iPhone before iOS 16.4 does not say whether something is being pressed: it is tried, and again at the next press
      if (!now || !now.isActive) document.addEventListener('click', open, { once: true, capture: true });
    },
    chime() {
      const asked = Date.now();
      this.rings = true;
      setTimeout(() => { this.rings = false; if (this.audio) this.audio.suspend(); }, 2500);
      this.wake().then(() => {
        if (Date.now() - asked > 1000) return;   // it was allowed much later, by another press
        const audio = this.audio;
        [523.25, 659.25, 783.99, 1046.5].forEach((note, i) => {
          const from = audio.currentTime + i * 0.15, sound = audio.createOscillator(), level = audio.createGain();
          sound.frequency.value = note;
          level.gain.setValueAtTime(0, from);
          level.gain.linearRampToValueAtTime(0.2, from + 0.05);
          level.gain.exponentialRampToValueAtTime(0.001, from + 0.8);
          sound.connect(level).connect(audio.destination);
          sound.start(from);
          sound.stop(from + 0.85);
        });
      }).catch(() => {});
    },

    finished() {
      this.chime();
      const box = dialog('bdsReward', 'Session done', `
        <p>Walk for 3 minutes without music or phone, and drink some water even if you do not feel like it.</p>
        <p class="bds-walk" hidden>03:00</p>
        <div class="bds-dialog-buttons"><button type="button" class="bds-btn primary">Start the 3-minute walk</button><button type="button" class="bds-btn">Close</button></div>`);
      const [walk, close] = box.querySelectorAll('.bds-btn'), clock = box.querySelector('.bds-walk');
      let timer = 0;
      close.onclick = () => box.close();
      box.addEventListener('close', () => clearInterval(timer), { once: true });
      walk.onclick = () => {
        const end = Date.now() + 180000;
        this.openSound();
        walk.hidden = true;
        clock.hidden = false;
        timer = setInterval(() => {
          const left = Math.max(0, Math.round((end - Date.now()) / 1000));
          clock.textContent = left ? this.formatTime(left) : 'Welcome back';
          if (!left) { clearInterval(timer); this.chime(); }
        }, 500);
      };
    }
  };

  /* ============================== 5. Topics: files, done marks, search ============================== */

  const CoreEngine = {
    config: null, topics: [], current: -1,
    store, canKeep, keepStep, apart, esc, icon, dialog, ask, copy, choice, saveFile, showToast, seatToasts, fold, holds, nearest, wordsIn, didYouMean, findField,

    /* The page starts with titles only. A topic's text comes with the file it lives in, when it is first needed,
       and the code for drawings (diagrams.js) with the first topic. */
    addTopics(part) {
      Object.keys(part).forEach(i => Object.assign(this.topics[i], part[i], { ready: true }));
    },

    loadFile(src) {
      const open = this._files || (this._files = {});
      return open[src] || (open[src] = new Promise((done, failed) => {
        const el = document.createElement('script');
        el.src = src;
        el.onload = done;
        el.onerror = () => { delete open[src]; el.remove(); failed(new Error('not loaded')); };
        document.head.append(el);
      }));
    },

    /* Whether these topics can be shown now, and a promise that resolves when they can. */
    has(indexes) { return typeof BdsDiagram !== 'undefined' && indexes.every(i => this.topics[i].ready); },
    need(indexes) {
      const from = this.config.store, files = [...new Set(indexes.filter(i => !this.topics[i].ready).map(i => from.files[Math.floor(i / from.size)]))];
      if (!this.has([])) files.unshift(from.drawing);
      const next = () => files.length ? this.loadFile(files.shift()).then(next) : null;
      /* That something did not come is told when nothing is on its way any more. Who tried again before that met the files of the first try, and failed with them. */
      return Promise.allSettled([next(), next(), next(), next()]).then(all => { if (all.some(x => x.reason)) throw new Error('not loaded'); });
    },

    /* Which topics are done. Older names of the same list are still read and written. */
    done() {
      const raw = store.get(`bds.${this.config.portalKey}.progress`) || store.get(`${this.config.storeKey}_completed_topics`) || '{}';
      if (raw !== this._doneRaw) {
        let map = {};
        try { map = JSON.parse(raw) || {}; } catch (e) {}
        if (Array.isArray(map)) map = Object.fromEntries(map.map(id => [id, true]));
        this._doneRaw = raw;
        this._done = map;
      }
      return this._done;
    },
    isDone(i) { return !!this.done()[this.topics[i].id]; },
    doneCount(list) { const map = this.done(); return (list || this.topics.map((_, i) => i)).filter(i => map[this.topics[i].id]).length; },

    toggleDone(i) {
      const id = this.topics[i].id, map = { ...this.done() };
      if (map[id]) delete map[id]; else map[id] = true;
      const saved = JSON.stringify(map);
      const kept = store.set(`bds.${this.config.portalKey}.progress`, saved);
      store.set(`${this.config.storeKey}_completed_topics`, saved);
      this.showProgress();
      this.config.onDone(i, !!map[id] && kept);
      if (!kept) showToast('This browser does not allow saving. The mark is gone when the page is closed.');
    },

    /* The flashcards seen in a subject, {topic: {card: [step, day it is due]}}, for the portals and the hub. What has another shape, from a file that somebody changed by hand,
       is left out: it would stop the page. */
    cardsOf(key) { return Object.fromEntries(Object.entries(store.json(`bds.${key}.cards`, {})).map(([topic, list]) => [topic, Object.fromEntries(Object.entries(list || {}).filter(([, c]) => Array.isArray(c) && c.every(Number.isFinite)))])); },
    today() { const now = new Date(); return Math.floor((now - now.getTimezoneOffset() * 60000) / 864e5); },
    dueIn(key) { const now = this.today(); return Object.values(this.cardsOf(key)).reduce((n, list) => n + Object.values(list).filter(c => c[1] <= now).length, 0); },

    hasNote(i) { return !!(store.get(`${this.config.storeKey}_notes_${this.topics[i].id}`) || '').trim(); },

    /* The topic to go on with: the last one opened, or the next one that is not done. */
    nextTopic() {
      const last = this.topics.findIndex(t => t.id === store.get(`bds.${this.config.portalKey}.lastTopic`)), n = this.topics.length;
      for (let k = 0; k < n; k++) { const i = (Math.max(last, 0) + k) % n; if (!this.isDone(i)) return { index: i, started: last >= 0 }; }
      return { index: 0, started: true, all: true };
    },

    link(i, tab) { return `#/topic/${this.topics[i].slug}${tab ? '?tab=' + tab : ''}`; },
    slug(text) { return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); },

    /* The contents: [{name, cats: [{key, name, items}]}]. "Oral Medicine: Basics" and its neighbours stand together under "Oral Medicine". */
    parts() {
      if (this._parts) return this._parts;
      const cats = new Map();
      this.topics.forEach((t, i) => { if (!cats.has(t.category)) cats.set(t.category, []); cats.get(t.category).push(i); });
      const before = key => key.includes(': ') ? key.slice(0, key.indexOf(': ')) : '';
      const shared = {};
      cats.forEach((_, key) => { shared[before(key)] = (shared[before(key)] || 0) + 1; });
      const parts = [];
      cats.forEach((items, key) => {
        const name = before(key) && shared[before(key)] > 1 ? before(key) : '';
        let part = parts.find(p => p.name === name && (name || p === parts[parts.length - 1]));
        if (!part) parts.push(part = { name, cats: [] });
        part.cats.push({ key, slug: this.slug(key), name: name ? key.slice(name.length + 2) : key, items });
      });
      return (this._parts = parts);
    },

    /* One line of a topic list, in the side panel and on the dashboard. */
    rowHtml(i, words, found) {
      const t = this.topics[i], done = this.isDone(i);
      return `<div class="row${i === this.current ? ' on' : ''}" data-testid="topic-row" data-i="${i}"><button type="button" class="tick" data-testid="topic-checkbox" role="checkbox" aria-checked="${done}" aria-label="Done: ${esc(t.title)}"></button><a href="${this.link(i)}"${i === this.current ? ' aria-current="page"' : ''}><span class="num">${i + 1}</span><span class="name">${this.markWords(t.title, words)}${found ? `<small>${found}</small>` : ''}</span>${this.hasNote(i) ? this.noteMark() : ''}<span class="min">${t.readMinutes} min</span></a></div>`;
    },
    noteMark() { return `<span class="has-note" role="img" aria-label="Has your notes">${icon('note', 13)}</span>`; },

    words: wordsOf,
    pattern(words) { return new RegExp('(' + words.map(spelled).join('|') + ')', 'gi'); },
    phrase(words) { return new RegExp(words.map(spelled).join('\\W+'), 'i'); },   // where they stand together
    markWords(text, words) {
      if (!words || !words.length) return esc(text);
      return text.split(this.pattern(words)).map((part, k) => k % 2 ? `<mark>${esc(part)}</mark>` : esc(part)).join('');
    },

    /* On a slow or metered connection the whole subject is loaded only when the reader says so. */
    thrifty() { const c = navigator.connection; return !!c && (c.saveData || /2g|3g/.test(c.effectiveType || '')); },
    /* What a page needs to open: itself, its scripts and styles, both typefaces, and whatever else is named. */
    pageFiles: (...more) => [...new Set(['./', ...[...document.querySelectorAll('script[src], link[rel=stylesheet]')].map(x => x.src || x.href), 'portal-core/jakarta.woff2', 'portal-core/newsreader-600.woff2', ...more].map(u => new URL(u, document.baseURI).href))],
    /* sw.js, and after every start a look at what it has kept under this name, for reading without a connection. The first visit loads the page before sw.js is in charge, so
       what the page needs (own) is kept here. Later the copy changes only as a whole: the newest start page waits as "?next" until every file that was kept is here in the
       version it names. On a weak or paid line that may take until another day, and so long the old page opens with its old files. Says true when the copy has changed. */
    async keepPage(name, own) {
      if (!canKeep) return false;
      if (document.readyState !== 'complete') await new Promise(go => window.addEventListener('load', go, { once: true }));
      if (navigator.standalone && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});   // as an app on the Home Screen an iPhone may keep it for good
      try {
        await navigator.serviceWorker.register('sw.js');
        const c = await caches.open(name), have = new Set((await c.keys()).map(r => r.url)), start = new URL('./', document.baseURI).href, plain = u => u.split('?')[0];
        const add = files => Promise.all(files.filter(u => !have.has(u)).map(u => c.add(u).then(() => have.add(u))));
        await add(own());
        const next = await c.match(start + '?next');
        if (!next) return false;
        const text = await next.clone().text(), named = rx => [...text.matchAll(rx)].map(m => new URL(m[1], start).href), all = named(/"([^"\s]+\?v=\w+)"/g);
        const names = new Set([...have].map(plain)), code = named(/(?:src|href)="([^"\s]+\.(?:js|css)\?v=\w+)"/g), rest = all.filter(u => names.has(plain(u)) && !have.has(u) && !code.includes(u));
        if (rest.length && this.thrifty()) return false;
        await add([...code, ...rest]);
        await c.put(start, next);
        await c.delete(start + '?next');
        const old = [...have].filter(u => u.includes('?v=') && !all.includes(u));
        await Promise.all(old.map(u => c.delete(u)));
        return old.length > 0;
      } catch (e) { return false; }   // no connection, or no room: the copy stays as it was
    },
    sizeOf(bytes) { return bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`; },

    /* The words of a topic without marks, for the search. */
    textOf(t) {
      if (t._text === undefined && t.ready) {
        const parts = [];
        const walk = v => { if (typeof v === 'string') parts.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
        ['lead', 'ask', 'sections', 'tables', 'simple', 'points', 'types', 'draw', 'quick', 'viva', 'cards', 'questions'].forEach(k => walk(t[k]));
        t._text = this.plain(parts.join(' '));
        t._low = fold(t._text);
      }
      return t._text || '';
    },
    plain(html) { return html.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' '); },
    headOf(t) { return t._head || (t._head = fold(t.title + ' ' + t.category + ' ' + (t.tags || []).join(' '))); },
    /* The line of text around the words, with the words marked. */
    around(text, words) {
      const m = this.phrase(words).exec(text) || this.pattern(words).exec(text), at = m ? m.index : 0;
      const from = at < 40 ? 0 : text.indexOf(' ', at - 40) + 1;
      return (from ? '… ' : '') + this.markWords(from + 110 < text.length ? text.slice(from, from + 110).replace(/\s\S*$/, '') : text.slice(from), words) + (from + 110 < text.length ? ' …' : '');
    },
    /* "Did you mean": the same query with words that are in the titles. */
    meant(query) { return nearest(query, this._known || (this._known = wordsIn(this.topics.map(t => t.title + ' ' + t.category)))); },

    /* [{i, inside}]: all topics that hold every word: first those with the words in the title, then those with the words in the name of their group, then those that have them
       in the text ("inside"). Only the first of them are shown, so a topic that is named like the search has to be among these. */
    search(words) {
      const title = [], group = [], inside = [];
      this.topics.forEach((t, i) => {
        const head = this.headOf(t);
        if (holds(head, words)) return (holds(t._title || (t._title = fold(t.title)), words) ? title : group).push({ i });
        if (this.textOf(t) && words.every(w => t._low.includes(w) || head.includes(w))) inside.push({ i, inside: true });
      });
      return title.concat(group, inside);
    },

    /* ============================== 6. Side panel and top bar ============================== */

    init(config) {
      this.config = config;
      this.topics = config.topics;
      this._open = store.json(`bds.${config.portalKey}.collapsedGroups`, {});
      this.drawPanel();
      this.drawTopBar();
      this.setPanel(store.get(`bds.${config.portalKey}.railCollapsed`) === 'true');
      this.watchScroll();
      this.showProgress();
      BdsTimer.init();
      /* The styles need to know how much of the window the player covers. */
      const dock = byId('masterAudioDock');
      let high = 0;
      new ResizeObserver(() => { if (high !== dock.offsetHeight) document.documentElement.style.setProperty('--dock', (high = dock.offsetHeight) + 'px'); }).observe(dock);
    },

    drawPanel() {
      const cfg = this.config, box = byId('sidebar');
      box.setAttribute('aria-label', 'Topics and search');
      box.innerHTML = `
        <div class="panel-brand" data-testid="sidebar-brand"><a href="#/"><span aria-hidden="true">${cfg.logo}</span><span><strong>${esc(cfg.name)}</strong></span></a>
          <button type="button" class="bar-btn panel-close" data-testid="drawer-close" aria-label="Close the side panel">${icon('close', 20)}</button></div>
        <nav class="panel-links" aria-label="Start pages"><a class="panel-link" data-testid="back-to-vault" href="${cfg.hubUrl || HUB}">${icon('left')}BDS Clinical Vault</a>
          <a class="panel-link" id="panelHome" data-testid="nav-dashboard" href="#/">Dashboard</a></nav>
        <div class="panel-search" data-testid="sidebar-search">${icon('search', 16)}<input type="search" id="search" data-testid="search" placeholder="${esc(cfg.searchPlaceholder)}" aria-label="Search topics and notes" autocomplete="off" enterkeyhint="search">
          <button type="button" id="searchClear" aria-label="Clear the search" hidden>${icon('close', 16)}</button><p id="searchCount" role="status" hidden></p></div>
        <div class="panel-progress"><p><span>Topics done</span><span data-testid="progress" id="panelCount"></span></p><div class="bar"><i id="panelBar"></i></div></div>
        <nav class="panel-topics" id="panelTopics" data-testid="sidebar-topics" aria-label="Topics"><div class="panel-topics-head"><span>Topics</span><button type="button" id="openAll">Open all</button></div><div id="topicList"></div></nav>`;

      const scrim = document.createElement('div');
      scrim.className = 'drawer-scrim';
      scrim.id = 'drawerScrim';
      scrim.dataset.testid = 'drawer-scrim';
      scrim.onclick = () => this.drawer(false);
      document.body.append(scrim);
      window.matchMedia('(max-width: 1023px)').addEventListener('change', () => this.drawer(false));   // a tablet was turned: from here on the panel stands beside the page
      box.querySelector('.panel-close').onclick = () => this.drawer(false);

      const field = byId('search');
      field.oninput = () => { clearTimeout(this._typing); this._typing = setTimeout(() => this.runSearch(), 120); };
      field.onfocus = () => { if (this._searching) { box.classList.add('searching'); this.fieldUp(); } };
      byId('searchClear').onclick = () => { field.value = ''; field.focus(); this.runSearch(); };
      byId('openAll').onclick = () => {
        const all = [...document.querySelectorAll('#topicList .cat')], open = !all.every(d => d.open);
        all.forEach(d => { d.open = open; });
        this.keepOpen(all, open);
      };
      byId('panelTopics').addEventListener('click', e => { if (e.target.closest('a') && !apart(e)) this.drawer(false); });
      this.listTopics();
    },

    /* A group opens when the reader opened it before, when it holds the open topic, or when the subject is short. */
    isOpen(cat) {
      const saved = this._open[cat.key];
      if (saved !== undefined) return !saved;
      return this.topics.length <= 40 || cat.items.includes(this.current >= 0 ? this.current : this.nextTopic().index);
    },

    groupHtml(cat, open) {
      return `<details class="cat" data-testid="category-group" data-cat="${esc(cat.key)}"${open ? ' open' : ''}><summary data-testid="category-toggle"><span>${esc(cat.name)}</span><small>${this.doneCount(cat.items)}/${cat.items.length}</small></summary><div>${open ? cat.items.map(i => this.rowHtml(i)).join('') : ''}</div></details>`;
    },

    /* The rows of a group are made when it is opened: a subject can have a thousand. */
    fillOnOpen(box) {
      box.addEventListener('toggle', e => {
        const group = e.target.closest('.cat');
        if (!group) return;
        const rows = group.lastElementChild;
        if (group.open && !rows.firstChild) rows.innerHTML = this.catOf(group.dataset.cat).items.map(i => this.rowHtml(i)).join('');
        if (box.id === 'topicList' && !this._searching) this.nameOpenAll();
      }, true);
    },
    /* What the reader opened or closed is remembered, not the group that opens by itself around the open topic: with those the list would grow every day. */
    keepOpen(groups, open) {
      groups.forEach(d => { this._open[d.dataset.cat] = !open; });
      store.set(`bds.${this.config.portalKey}.collapsedGroups`, JSON.stringify(this._open));
    },
    catOf(key) { return this.parts().flatMap(p => p.cats).find(c => c.key === key); },
    nameOpenAll() { byId('openAll').textContent = [...document.querySelectorAll('#topicList .cat')].every(d => d.open) ? 'Close all' : 'Open all'; },

    listTopics() {
      const list = byId('topicList');
      if (!this._listReady) {
        this._listReady = true;
        this.fillOnOpen(list);
        list.addEventListener('click', e => { const head = e.target.closest('.cat > summary'); if (head) this.keepOpen([head.parentElement], !head.parentElement.open); });
      }
      list.innerHTML = this.parts().map(p => (p.name ? `<p class="part-name">${esc(p.name)}</p>` : '') + p.cats.map(c => this.groupHtml(c, this.isOpen(c))).join('')).join('');
      this.nameOpenAll();
    },

    runSearch() {
      const query = byId('search').value.trim(), words = this.words(query), count = byId('searchCount'), had = this._searching, late = this._asked === query;   // late: the same words again, now that the notes are here
      clearTimeout(this._deep);   // a search that is given up does not load the notes
      this._searching = query.length > 1;
      this._asked = this._searching ? query : '';
      if (!this._searching || document.activeElement === byId('search')) byId('sidebar').classList.toggle('searching', this._searching);   // not when the notes have been read after a topic was chosen
      byId('searchClear').hidden = !query;
      count.hidden = !this._searching;
      byId('openAll').hidden = this._searching;
      if (!this._searching) { if (had) this.listTopics(); this.showCurrentRow(); this.fieldUp(); return; }
      const more = query.length > 2 && this.topics.some(t => !t.ready), offer = more && !this._readAll && this.thrifty(), deep = more && !offer;
      const hits = this.search(words), shown = hits.slice(0, 150);
      const list = inside => {   // in the order of the book, each with the line that holds the words, when its title does not
        const some = new Set(shown.filter(h => !!h.inside === inside).map(h => h.i));
        return this.parts().flatMap(p => p.cats).map(c => ({ c, items: c.items.filter(i => some.has(i)) })).filter(x => x.items.length)
          .map(({ c, items }) => `<p class="part-name in-group">${esc(c.key)}</p>${items.map(i => this.rowHtml(i, words, inside && this.around(this.textOf(this.topics[i]), words))).join('')}`).join('');
      }, named = list(false), inside = list(true);
      const other = hits.length ? '' : this.meant(query);
      const draw = () => {   // the offer stands in the line with the number, as on the big pages: the topics begin right below it
        count.innerHTML = (hits.length === 1 ? '1 topic' : `${hits.length} topics`) + (deep ? ', reading the notes…' : '') + (offer ? `. <button type="button" class="link" data-read>Search the notes too (${this.sizeOf(this.config.store.bytes)})</button>` : '');
        byId('topicList').innerHTML = named + (named && inside && '<p class="in-notes">Inside the notes</p>') + inside + (hits.length > shown.length ? '<p class="in-notes">Only the first 150 are shown. Add a word to narrow it down.</p>' : '') ||
          `<p class="part-name">Nothing found. ${other ? didYouMean(other, 'data-meant') : 'Try one word, or a shorter one.'}</p>`;
      };
      if (late) this.inPlace(draw); else { draw(); byId('panelTopics').scrollTop = 0; this.fieldUp(); this.fitNames(); }
      const ask = byId('topicList').querySelector('[data-meant]'), read = count.querySelector('[data-read]');
      if (read) read.onclick = () => { this._readAll = true; byId('search').focus(); this.runSearch(); };
      if (ask) ask.onclick = () => { byId('search').value = other; byId('search').focus(); this.runSearch(); };
      if (deep) this._deep = setTimeout(() => this.need(this.topics.map((_, i) => i)).then(() => { if (byId('search').value.trim() === query) this.runSearch(); })
        .catch(() => { if (byId('search').value.trim() === query) this.inPlace(() => { count.textContent = `${hits.length === 1 ? '1 title' : `${hits.length} titles`}. The notes could not be searched without a connection.`; }); }), 350);
    },
    /* The notes came later, and the reader may be in the list already: the topic they see first stays where it is, and the focus stays in its row. For somebody who still types, the field stays in sight. */
    inPlace(change) {
      const box = byId('topicList'), list = byId('panelTopics'), on = document.activeElement, mine = box.contains(on) && on.closest('.row'), row = r => box.querySelector(`.row[data-i="${r.dataset.i}"]`);
      const field = byId('search'), hidden = () => field.getBoundingClientRect().top < byId('sidebar').getBoundingClientRect().top, typing = on === field && !hidden();
      const edge = Math.max(0, list.getBoundingClientRect().top), first = [...box.querySelectorAll('.row')].find(r => r.getBoundingClientRect().bottom > edge + 1), was = first && first.getBoundingClientRect().top;
      box.classList.add('landing');   // rows that are not on the screen have a guessed height, and with this class their real one
      change();
      const now = first && row(first), same = mine && row(mine);
      if (now) [list, byId('sidebar')].forEach(s => { s.scrollTop += now.getBoundingClientRect().top - was; });   // in a low window the whole panel moves
      if (same) same.querySelector(on.matches('.tick') ? '.tick' : 'a').focus({ preventScroll: true });
      if (typing && hidden()) { this.fieldUp(); this.fitNames(); }
      requestAnimationFrame(() => requestAnimationFrame(() => box.classList.remove('landing')));
    },
    /* With the keyboard open on a small phone there may be no room for the name of a group and a topic: then the topics come without the names. Asked when the list is drawn and not when the keyboard goes, so the list does not jump. */
    fitNames() {
      const panel = byId('sidebar'), first = byId('topicList').querySelector('.row'), v = window.visualViewport;
      panel.classList.remove('tight');
      panel.classList.toggle('tight', !!first && first.getBoundingClientRect().top + 24 > (v.scale > 1.01 ? window.innerHeight : v.offsetTop + v.height));
    },
    /* In a low window the whole panel moves. While somebody types, the field stands at its upper edge, and what is found right below it. */
    fieldUp() {
      const panel = byId('sidebar'), field = byId('search');
      if (document.activeElement === field) panel.scrollTop += field.getBoundingClientRect().top - panel.getBoundingClientRect().top - (parseFloat(getComputedStyle(panel).scrollPaddingTop) || 0);
    },
    /* The words being searched for, so that the topic page can show where they are. */
    searchWords() { return this._searching ? this.words(byId('search').value) : []; },

    /* Words in a soft fill where there is room, icons alone on a phone. What is used once in a while is in the last menu. */
    drawTopBar() {
      const cfg = this.config, out = 'target="_blank" rel="noopener"';
      byId('portalTopBar').innerHTML = `
        <div class="bar-left">
          <button type="button" class="bar-btn drawer-open" id="drawerOpen" data-testid="sidebar-toggle" aria-label="Topics and search" aria-expanded="false" aria-controls="sidebar">${icon('menu', 20)}</button>
          <button type="button" class="bar-btn panel-hide" id="panelToggle" data-testid="rail-toggle" title="Show or hide the side panel" aria-label="Side panel" aria-controls="sidebar">${icon('panel')}</button>
          <a class="bar-btn bar-up" id="barUp"></a>
          <span class="bar-title" id="barTitle" aria-hidden="true"></span>
        </div>
        <div class="bar-right">
          <a class="bar-btn" id="topicPrev" data-testid="topic-prev" title="Previous topic  [" aria-label="Previous topic">${icon('left', 18, 2.2)}</a>
          <a class="bar-btn" id="topicNext" data-testid="topic-next" title="Next topic  ]" aria-label="Next topic">${icon('right', 18, 2.2)}</a>
          <button type="button" class="bar-btn bar-word main" id="voiceBtn" data-testid="audio-walkthrough" onclick="voiceWalk()" title="Listen to this topic" aria-label="Voice Walk">${icon('phones', 19)}<span>Voice Walk</span></button>
          <div class="pop-wrap"><button type="button" class="bar-btn bar-word" id="timerBtn" data-testid="focus-timer" data-pop="timerPop" aria-expanded="false" title="Focus timer" aria-label="Focus timer">${icon('clock', 19)}<span id="timerText"></span></button>
            <div class="pop timer-pop" id="timerPop" hidden><p>Focus timer</p><strong id="timerBig"></strong><div><button type="button" class="btn primary" id="timerStart" onclick="BdsTimer.toggle()"></button><button type="button" class="btn" id="timer25" onclick="BdsTimer.reset(25)">25</button><button type="button" class="btn" id="timer50" onclick="BdsTimer.reset(50)">50</button></div></div></div>
          <a class="bar-btn bar-word wide" href="${cfg.pdfUrl}" ${out} data-testid="open-pdf" title="All notes as a PDF"><span>PDF</span></a>
          <button type="button" class="bar-btn wide theme-btn" data-testid="theme-toggle" onclick="CoreEngine.toggleTheme()" title="Light or dark" aria-label="Light or dark">${line(ICON.moon, 18).replace('<svg', '<svg class="moon"')}${line(ICON.sun, 18).replace('<svg', '<svg class="sun"')}</button>
          <div class="pop-wrap"><button type="button" class="bar-btn" data-testid="topbar-overflow" data-pop="morePop" aria-expanded="false" title="More" aria-label="More">${DOTS}</button>
            <div class="pop" id="morePop" hidden><a class="on-phone" href="${cfg.pdfUrl}" ${out}>All notes as a PDF</a><button type="button" class="on-phone" onclick="CoreEngine.toggleTheme()">Light or dark</button><button type="button" data-testid="books" onclick="CoreEngine.openBooks()">Books behind these notes</button><button type="button" data-testid="feedback" onclick="openFeedbackModal()">Report a mistake</button><a href="${REPO}" ${out} data-testid="star-vault">Star on GitHub</a></div></div>
        </div>`;
      byId('drawerOpen').onclick = () => this.drawer(true);
      byId('panelToggle').onclick = () => { this.setPanel(!document.body.classList.contains('no-panel')); store.set(`bds.${cfg.portalKey}.railCollapsed`, String(document.body.classList.contains('no-panel'))); };
    },

    /* The frame follows the page: name in the bar and the browser tab, open row in the side panel. A topic number, or -1 with the name of the page. */
    showPage(i, title) {
      const cfg = this.config, topic = this.topics[i], home = !topic && !title;
      this.current = topic ? i : -1;
      if (topic) { store.set(`bds.${cfg.portalKey}.lastTopic`, topic.id); store.set('bds.last', JSON.stringify({ key: cfg.portalKey, slug: topic.slug, title: topic.title })); }
      const name = topic ? topic.title : title || '';
      document.title = (name ? name + ' | ' : '') + (name ? cfg.name : `${cfg.name} | BDS Clinical Vault`);
      byId('barTitle').textContent = name || cfg.name;
      document.body.classList.toggle('is-dashboard', home);
      byId('panelHome').classList.toggle('on', home);
      const up = byId('barUp');
      up.href = home ? cfg.hubUrl || HUB : '#/';
      up.dataset.testid = home ? 'topbar-hub' : 'topbar-dashboard';
      up.title = home ? 'BDS Clinical Vault' : cfg.name + ' dashboard';
      up.setAttribute('aria-label', up.title);
      up.innerHTML = (home ? `${cfg.dashboard.hubIcon}<span class="hub-name">BDS Clinical Vault</span>` : cfg.dashboard.barIcon).replace('<svg', '<svg aria-hidden="true"');
      [['topicPrev', i - 1], ['topicNext', i + 1]].forEach(([id, to]) => { const a = byId(id); a.hidden = !topic; if (this.topics[to]) a.href = this.link(to); else a.hidden = true; });
      this.showCurrentRow();
      this.showProgress();
      this.watchTitle(null);
    },

    showCurrentRow() {
      document.querySelectorAll('#topicList .row.on').forEach(r => { r.classList.remove('on'); r.querySelector('a').removeAttribute('aria-current'); });
      if (this.current < 0) return;
      const find = () => document.querySelector(`#topicList .row[data-i="${this.current}"]`);
      if (!find() && !this._searching) {
        const group = [...document.querySelectorAll('#topicList .cat')].find(d => this.catOf(d.dataset.cat).items.includes(this.current));
        if (group) { group.lastElementChild.innerHTML = this.catOf(group.dataset.cat).items.map(i => this.rowHtml(i)).join(''); group.open = true; }
      }
      const row = find();
      if (!row) return;
      row.classList.add('on');
      row.querySelector('a').setAttribute('aria-current', 'page');
      const list = byId('panelTopics'), box = getComputedStyle(list).overflowY === 'visible' ? byId('sidebar') : list, at = row.getBoundingClientRect(), view = box.getBoundingClientRect();   // in a low window the whole panel moves
      if (at.top < view.top + 40 || at.bottom > view.bottom) box.scrollTop += at.top - view.top - view.height / 3;
    },

    /* How far a bar is filled. What has begun can be seen: one topic of 971 would be a third of a pixel. */
    fillBar(bar, done, total) { bar.style.width = done ? `max(6px, ${done / total * 100}%)` : '0'; },
    /* Every place that shows how far the reader is. */
    showProgress() {
      const map = this.done(), done = this.doneCount(), total = this.topics.length;
      byId('panelCount').textContent = `${done} of ${total}`;
      this.fillBar(byId('panelBar'), done, total);
      document.querySelectorAll('.row').forEach(row => {
        const i = +row.dataset.i, mark = row.querySelector('.has-note'), has = this.hasNote(i);
        row.querySelector('.tick').setAttribute('aria-checked', String(!!map[this.topics[i].id]));
        if (has && !mark) row.querySelector('.name').insertAdjacentHTML('afterend', this.noteMark());
        if (!has && mark) mark.remove();
      });
      document.querySelectorAll('.cat[data-cat]').forEach(d => { const cat = this.catOf(d.dataset.cat); d.querySelector('summary small').textContent = `${this.doneCount(cat.items)}/${cat.items.length}`; });
    },

    /* The name of the page is in the top bar only while its heading is out of sight. land() in portal-app.js calls this when the page is drawn; showPage() comes before that, and
       the heading it could find belongs to the page that is being left. */
    watchTitle(head = document.querySelector('#mainContent h1')) {
      if (this._titleWatch) this._titleWatch.disconnect();
      document.documentElement.classList.remove('titled');
      if (!head) return;
      const bar = this._barHigh = byId('portalTopBar').offsetHeight;
      this._titleWatch = new IntersectionObserver(all => { const e = all.pop(); document.documentElement.classList.toggle('titled', !e.isIntersecting && e.boundingClientRect.top < bar); }, { rootMargin: `-${bar}px 0px 0px 0px` });   // the last one: on a busy device several come at once
      this._titleWatch.observe(head);
    },

    /* On a phone the top bar leaves while reading down and comes back when the page is moved up. */
    watchScroll() {
      let last = 0;
      const root = document.documentElement, phone = window.matchMedia('(max-width: 767px)');
      window.addEventListener('scroll', () => {
        const y = Math.max(0, window.scrollY), menu = document.querySelector('.pop:not([hidden])');
        /* A menu that the reader has left behind closes. Otherwise the page would go back to it when the phone is turned, and the bar would never leave. */
        if (menu && menu.getBoundingClientRect().bottom < byId('portalTopBar').offsetHeight) this.pop();
        if (!phone.matches || y < 80) root.classList.remove('bar-away');
        else if (y > last + 8 && !menu) root.classList.add('bar-away');
        else if (y < last - 8) root.classList.remove('bar-away');
        if (Math.abs(y - last) > 8) last = y;
      }, { passive: true });
    },

    setPanel(hidden) {
      document.body.classList.toggle('no-panel', hidden);
      byId('panelToggle').setAttribute('aria-expanded', String(!hidden));
    },

    drawer(open) {
      const box = byId('sidebar'), was = box.classList.contains('open');
      if (!was) box.classList.remove('searching');   // the search is over: its links are back, but not while the panel still slides away
      if (open === was) return;
      box.classList.toggle('open', open);
      byId('drawerScrim').classList.toggle('open', open);
      document.documentElement.classList.toggle('drawer', open);
      byId('mainView').inert = open;
      byId('drawerOpen').setAttribute('aria-expanded', String(open));
      if (open) { this.showCurrentRow(); box.querySelector('.panel-close').focus({ preventScroll: true }); } else byId('drawerOpen').focus({ preventScroll: true });
      guard();
    },

    /* Another page is opened: what stood over the old one goes with it. */
    clearAway() {
      closeChoice();
      this.pop();
      if (byId('sidebar')) { this.drawer(false); this.togglePlayerMenu(null); }
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
    },

    openSearch() {
      this.pop();
      this.togglePlayerMenu(null);
      if (window.matchMedia('(max-width: 1023px)').matches) this.drawer(true); else this.setPanel(false);
      byId('search').focus();
      byId('search').select();
    },

    /* Small menus under a button: <button data-pop="id">. One is open at a time; a tap outside or Escape closes it. */
    pop(id, button) {
      document.querySelectorAll('.pop').forEach(p => {
        const open = p.id === id && p.hidden, b = document.querySelector(`[data-pop="${p.id}"]`);
        if (!p.hidden && !open && button === 'key' && b) b.focus();
        p.hidden = !open;
        if (b) b.setAttribute('aria-expanded', String(open));
        if (open) hang(p);
      });
      guard();
    },

    toggleTheme() {
      const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light', key = this.config.portalKey;
      this.setTheme(theme);
      ['bds.theme', `bds.${key}.theme`, `${key}_theme`].forEach(k => store.set(k, theme));
      this.config.onThemeChange(theme);
    },
    setTheme(theme) {
      const root = document.documentElement;
      root.dataset.theme = theme;
      root.style.colorScheme = theme;
      root.classList.toggle('light', theme === 'light');
      root.classList.toggle('dark', theme !== 'light');
      byId('metaThemeColor').content = theme === 'light' ? '#ffffff' : '#1a1e1d';
    },

    booksHtml() {
      return '<ul class="books">' + this.config.sources.map(s => `<li><strong>${esc(s.title)}</strong>${s.code ? ` <b>${esc(s.code)}</b>` : ''}${s.authors ? `<span>${esc(s.authors)}</span>` : ''}${s.pages ? `<small>${esc(s.pages)}</small>` : ''}</li>`).join('') + '</ul>';
    },
    /* Older notes name no book beside a fact, so nothing is promised there. */
    citesBooks() { return !!this.config.store.cites; },
    booksHint() { return this.citesBooks() ? 'In the notes a book is named by the letters after its title here. The number beside them is the page, so you can open it and check.' : 'The standard books and notes for this paper.'; },
    openBooks() { this.pop(); dialog('bdsBooks', 'Books behind these notes', `<p>${this.booksHint()}</p>${this.booksHtml()}`); },

    /* ============================== 7. Voice Walk player controls ============================== */

    playerAt(percent) {
      const at = Math.max(0, Math.min(100, percent || 0));
      byId('audioProgressScrubber').value = at;
      byId('masterAudioDock').style.setProperty('--at', at + '%');
    },

    /* The lists in the player: speed, voice and what to listen to. They always open upwards, from their own button. */
    playerChoices(kind, choices, value) {
      document.querySelector(`.player-pick[data-pick="${kind}"] [role="listbox"]`).innerHTML = choices.map(([v, label]) => `<button type="button" role="option" data-value="${v}">${label}</button>`).join('');
      this.playerChoose(kind, value);
    },

    playerChoose(kind, value) {
      const box = document.querySelector(`.player-pick[data-pick="${kind}"]`);
      box.querySelectorAll('[role="option"]').forEach(o => {
        const on = o.dataset.value === value;
        o.setAttribute('aria-selected', String(on));
        if (on) {
          box.querySelector('.player-pill span').textContent = o.textContent;
          box.querySelector('.player-pill').setAttribute('aria-label', (kind === 'speed' ? 'Speed: ' : 'Voice: ') + o.textContent);
        }
      });
    },

    togglePlayerMenu(kind, focusBack) {
      let opened = null;
      document.querySelectorAll('.player-pick').forEach(box => {
        const menu = box.querySelector('.player-menu'), pill = box.querySelector('[aria-haspopup]');
        const open = box.dataset.pick === kind && menu.hidden;
        if (!menu.hidden && !open && focusBack) pill.focus();
        menu.hidden = !open;
        pill.setAttribute('aria-expanded', String(open));
        if (open) { opened = menu; reach(menu, pill); }
      });
      if (opened) (opened.querySelector('[aria-selected="true"]') || opened.querySelector('[role="option"]')).focus({ preventScroll: true });
      guard();
      if (this._playerMenuReady) return;
      this._playerMenuReady = true;
      document.addEventListener('click', e => {
        const option = e.target.closest('.player-menu [role="option"]');
        if (option) {
          const which = option.closest('.player-pick').dataset.pick, value = option.dataset.value;
          if (which !== 'part') this.playerChoose(which, value);
          this.togglePlayerMenu(null, true);
          ({ speed: v => window.setAudioPlaybackRate(Number(v)), voice: window.onVoiceSelected, part: window.onVoicePart })[which](value);
        } else if (!e.target.closest('.player-pick')) this.togglePlayerMenu(null);
      });
      document.addEventListener('keydown', e => {
        const menu = document.querySelector('.player-menu:not([hidden])');
        if (!menu) return;
        const all = [...menu.querySelectorAll('[role="option"], [role="switch"]')], at = all.indexOf(document.activeElement);
        if (e.key === 'Escape') this.togglePlayerMenu(null, true);
        else if (e.key === 'Tab') return void this.togglePlayerMenu(null);
        else if (e.key === 'ArrowDown') all[(at + 1) % all.length].focus();
        else if (e.key === 'ArrowUp') all[(at - 1 + all.length) % all.length].focus();
        else return;
        e.preventDefault();
        e.stopPropagation();
      }, true);
    },

    /* As the reader left it. In a very low window, a laptop with the page enlarged to 300% or a phone shared by two apps, it is small, because the large one
       leaves nothing of the text. */
    fitPlayer() { this.togglePlayerSize(window.innerHeight < 300 || store.get('bds.player.small') === '1'); },
    togglePlayerSize(small) {
      const player = byId('masterAudioDock'), btn = player.querySelector('.player-size');
      this.togglePlayerMenu(null);
      const now = typeof small === 'boolean' ? small : !player.classList.contains('small');
      player.classList.toggle('small', now);
      btn.title = now ? 'Show all player controls' : 'Make the player smaller';
      btn.setAttribute('aria-label', btn.title);
      btn.setAttribute('aria-expanded', String(!now));
      if (typeof small !== 'boolean') store.set('bds.player.small', now ? '1' : '0');
    }
  };

  /* ============================== 8. A list to choose from ============================== */

  /* Used instead of the browser's own list, which cannot be styled and covers half the page.
     groups: [{name, options: [[value, label]]}]. The chosen value is in dataset.value of the box with this id, and a new choice sends "change".
     A list of more than ten names has a field to search it. */
  function choice(id, label, groups, value) {
    const all = groups.flatMap(g => g.options), now = all.find(o => o[0] === value) || all[0];
    const option = ([v, name]) => `<button type="button" role="option" tabindex="-1" data-value="${esc(v)}" aria-selected="${v === now[0]}">${esc(name)}</button>`;
    const rows = groups.map(g => g.name ? `<div role="group" aria-label="${esc(g.name)}"><p aria-hidden="true">${esc(g.name)}</p>${g.options.map(option).join('')}</div>` : g.options.map(option).join('')).join('');
    return `<div class="choice" id="${id}" data-value="${esc(now[0])}" data-label="${esc(label)}"><button type="button" aria-haspopup="listbox" aria-expanded="false" aria-label="${esc(label)}: ${esc(now[1])}"><span>${esc(now[1])}</span>${icon('down', 16)}</button><div class="choice-list" hidden>${all.length > 10 ? findField('', 'Search this list') : ''}<div role="listbox" aria-label="${esc(label)}">${rows}</div><p class="choice-none" hidden>Nothing found.</p></div></div>`;
  }
  const optionsIn = list => [...list.querySelectorAll('[role="option"]')].filter(o => !o.hidden);
  function searchChoice(list, query) {
    const words = wordsOf(query);
    list.querySelectorAll('[role="option"]').forEach(o => { const group = o.closest('[role="group"]'); o.hidden = !holds(fold(o.textContent + ' ' + (group ? group.getAttribute('aria-label') : '')), words); });
    list.querySelectorAll('[role="group"]').forEach(g => { g.hidden = !optionsIn(g).length; });
    list.querySelector('.choice-none').hidden = !!optionsIn(list).length;
    list.querySelector('.find-field button').hidden = !query;
    list.scrollTop = 0;
  }

  let choosing = null, typed = '', typedAt = 0;
  function closeChoice(focusBack) {
    if (!choosing) return;
    const { button, list } = choosing;
    choosing = null;
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focusBack) button.focus({ preventScroll: true });
    guard();
  }
  /* The list hangs on the window, so no card or dialog cuts it off. It opens upwards when there is more room above, and lies over its button when
     neither side shows two names and a part of the third, as on a phone on its side. While somebody types, the page may be moved, and the button with
     it out of the window: then the list stands at that edge. */
  function placeChoice() {
    const { button, list } = choosing, at = button.getBoundingClientRect(), free = room(button), gap = 6, moved = list.scrollTop;
    const inside = y => Math.max(free.top - gap, Math.min(y, free.bottom + gap)), from = inside(at.top), to = inside(at.bottom);
    const wide = Math.max(at.width, Math.min(300, free.right - free.left));
    Object.assign(list.style, { maxHeight: 'none', width: wide + 'px' });   // first its width: the names wrap in it
    const wish = Math.min(list.offsetHeight, 480), below = free.bottom - to - gap, above = from - gap - free.top, up = below < wish && above > below;
    let height = Math.min(wish, up ? above : below);
    const end = share => o => o.offsetTop + o.offsetHeight * share, names = optionsIn(list).map(end(0.6)), over = height < wish && names.filter(y => y <= height).length < 3;
    if (over) height = Math.min(wish, free.bottom - free.top);
    /* A list that goes on ends within a name, just below its letters, or below a heading: it can be read, and shows that there is more. */
    if (list.scrollHeight > height + 4) height = Math.max(...[...names, ...[...list.querySelectorAll('p')].map(end(0.9))].filter(y => y <= height + 2), Math.min(height, 100));
    Object.assign(list.style, { maxHeight: height + 'px', left: Math.max(free.left, Math.min(at.left, free.right - wide)) + 'px', top: over ? Math.max(free.top, Math.min(to + gap, free.bottom - height)) + 'px' : up ? 'auto' : to + gap + 'px', bottom: up && !over ? window.innerHeight - from + gap + 'px' : 'auto' });
    list.scrollTop = moved;
    choosing.top = at.top;
    return height;
  }
  function openChoice(box) {
    closeChoice();
    const button = box.firstElementChild, list = box.lastElementChild, field = list.querySelector('input');
    button.scrollIntoView({ block: 'nearest', behavior: 'instant' });   // opened with a key, it may stand outside the window
    list.hidden = false;
    if (field && field.value) { field.value = ''; searchChoice(list, ''); }
    button.setAttribute('aria-expanded', 'true');
    choosing = { box, button, list, wide: clear.offsetWidth, tall: clear.offsetHeight };
    const height = placeChoice(), on = list.querySelector('[aria-selected="true"]'), head = field ? list.firstElementChild.offsetHeight : 0;
    list.scrollTop = on.offsetTop + on.offsetHeight / 2 - (height + head) / 2;   // in the middle of what the search field leaves
    on.focus({ preventScroll: true });
    guard();
  }
  function choose(option) {
    const { box, button, list } = choosing;
    list.querySelectorAll('[role="option"]').forEach(o => o.setAttribute('aria-selected', String(o === option)));
    button.firstElementChild.textContent = option.textContent;
    button.setAttribute('aria-label', `${box.dataset.label}: ${option.textContent}`);
    const news = box.dataset.value !== option.dataset.value;
    box.dataset.value = option.dataset.value;
    closeChoice(true);
    if (news) box.dispatchEvent(new Event('change', { bubbles: true }));
  }
  document.addEventListener('click', e => {
    const box = e.target.closest('.choice'), option = e.target.closest('.choice-list [role="option"]');
    if (option) choose(option);
    else if (e.target.closest('.choice-list .find-field button')) { const field = choosing.list.querySelector('input'); field.value = ''; searchChoice(choosing.list, ''); field.focus(); }
    else if (box && e.target.closest('button')) { if (choosing && choosing.box === box) closeChoice(true); else openChoice(box); }
    else if (!e.target.closest('.choice-list')) closeChoice();
  });
  const typingIn = () => choosing && document.activeElement === choosing.list.querySelector('input');
  document.addEventListener('input', e => { if (typingIn() && choosing.list.contains(e.target)) searchChoice(choosing.list, e.target.value); });
  document.addEventListener('change', e => { if (e.target.closest('.choice-list')) e.stopPropagation(); }, true);  // the field is not the choice
  /* The keyboard of a phone covers the lower half of the window, or makes the window lower: while somebody types, the list stands at the top. When
     the keyboard goes, the list finds its place again. When the phone is turned, it closes. */
  function keepChoice() {
    if (!choosing) return;
    const v = window.visualViewport, top = clear.getBoundingClientRect().top + 10;
    choosing.tall = Math.max(choosing.tall, clear.offsetHeight);
    if (choosing.wide !== clear.offsetWidth) closeChoice();
    else if (typingIn() && v.height < choosing.tall * 0.8) Object.assign(choosing.list.style, { top: v.offsetTop + top + 'px', bottom: 'auto', maxHeight: v.height - top - 10 + 'px' });
    else placeChoice();
  }
  window.addEventListener('resize', keepChoice);
  window.visualViewport.addEventListener('resize', keepChoice);
  window.visualViewport.addEventListener('scroll', () => { if (typingIn()) keepChoice(); });
  /* The keyboard covers the end of the side panel, too. The list there gets as much more room at its end, so that the last topic can be brought above it. */
  window.visualViewport.addEventListener('resize', () => {
    const v = window.visualViewport, under = v.scale > 1.01 ? 0 : Math.max(0, Math.round(clear.getBoundingClientRect().bottom - v.offsetTop - v.height));
    document.documentElement.style.setProperty('--keys', under + 'px');
  });
  const moved = e => { if (choosing && !typingIn() && !choosing.list.contains(e.target) && Math.abs(choosing.button.getBoundingClientRect().top - choosing.top) > 4) closeChoice(); };
  window.addEventListener('scroll', moved, { capture: true, passive: true });
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (choosing && !choosing.box.isConnected) choosing = null;
    if (!choosing) {
      const button = e.target.closest && e.target.closest('.choice > button');
      if (!button || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      openChoice(button.parentElement);
    } else {
      const all = optionsIn(choosing.list), at = all.indexOf(document.activeElement), field = choosing.list.querySelector('input');
      if (typingIn()) {
        if (e.key === 'ArrowDown' && all.length) all[0].focus();
        else if (e.key === 'Enter') { if (all.length) choose(all[0]); }
        else if (e.key === 'Escape' || e.key === 'Tab') { closeChoice(true); if (e.key === 'Tab') return; }
        else return;
        e.preventDefault();
        return e.stopPropagation();
      }
      const now = Date.now(), typing = typed && now - typedAt < 700, go = n => all[Math.max(0, Math.min(all.length - 1, n))].focus();
      if (e.key === 'Escape') closeChoice(true);
      else if (e.key === 'Tab') return closeChoice(true);
      else if (e.key === 'Enter' || (e.key === ' ' && !typing)) return;
      else if (e.key === 'ArrowDown') go(at + 1);
      else if (e.key === 'ArrowUp') { if (!at && field) field.focus(); else go(at - 1); }
      else if (e.key === 'PageDown') go(at + 7);
      else if (e.key === 'PageUp') go(at - 7);
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(all.length - 1);
      else if (e.key.length === 1 && field && e.key !== ' ') return field.focus();  // the letter lands in the field
      else if (e.key.length === 1) {
        /* Letters jump to the name that begins with them; the same letter again goes to the next one. */
        const key = e.key.toLowerCase();
        typed = !typing || typed === key ? key : typed + key;
        typedAt = now;
        const from = typed.length === 1 ? at + 1 : at, next = [...all.slice(from), ...all.slice(0, from)].find(o => o.textContent.toLowerCase().startsWith(typed));
        if (next) next.focus();
      } else return;
    }
    e.preventDefault();
    e.stopPropagation();
  }, true);

  /* ============================== 9. Keyboard and start ============================== */

  document.addEventListener('click', e => {
    const opener = e.target.closest('[data-pop]');
    if (opener) return CoreEngine.pop(opener.dataset.pop);
    const inPop = e.target.closest('.pop');
    if (!inPop || inPop.id === 'morePop') CoreEngine.pop();
    const tick = e.target.closest('.tick');
    if (tick) CoreEngine.toggleDone(+tick.closest('.row').dataset.i);
  });

  /* "Skip to the notes". The address stays, because it says which page is open. */
  document.addEventListener('click', e => { const skip = e.target.closest('.skip-link'); if (skip) { e.preventDefault(); byId(skip.hash.slice(1)).focus(); } });

  /* Paper is white: a page printed from dark mode is printed in its light version, words and drawings. */
  let printing = false;
  const dress = theme => { CoreEngine.setTheme(theme); if (CoreEngine.config) CoreEngine.config.onThemeChange(theme); };
  const offPaper = () => document.querySelectorAll('.only-paper').forEach(p => p.remove());
  window.addEventListener('beforeprint', () => {
    if (document.documentElement.dataset.theme !== 'light') { printing = true; dress('light'); }
    document.querySelectorAll('pre').forEach(p => p.style.setProperty('--chars', Math.max(...p.textContent.split('\n').map(line => line.length))));   // a chart made of letters gets letters that fit on the paper
    /* A field to type in shows on paper only what has room in it, so there its words stand as text. */
    offPaper();
    document.querySelectorAll('main textarea').forEach(f => { const p = document.createElement('p'); p.className = 'prose note-text only-paper'; p.textContent = f.value; f.after(p); });
  });
  window.addEventListener('afterprint', () => { offPaper(); if (printing) { printing = false; dress('dark'); } });

  window.addEventListener('keydown', e => {
    if (!CoreEngine.config || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      const field = byId('search');
      if (document.activeElement === field && field.value) { e.preventDefault(); field.value = ''; CoreEngine.runSearch(); return; }   // only that: the panel stays
      CoreEngine.pop(null, 'key');
      CoreEngine.drawer(false);
      return;
    }
    /* These keys move the page by what the window shows. The bars and the player cover a part of that, and the lines behind them would be skipped. */
    document.documentElement.classList.toggle('paging', /^(PageDown|PageUp| )$/.test(e.key));
    if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
    if (e.key === '/') { e.preventDefault(); CoreEngine.openSearch(); }
    if (e.key === '[' || e.key === ']') { const a = byId(e.key === '[' ? 'topicPrev' : 'topicNext'); if (!a.hidden) a.click(); }
  });

  window.addEventListener('keyup', () => document.documentElement.classList.remove('paging'));
  /* Enter in a search puts the keyboard of a phone away, so that what was found can be seen. */
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.type === 'search' && !e.target.closest('.choice-list')) e.target.blur(); });

  /* A style that a weak line has lost is asked for once more. It has no rules, or none that may be read. */
  const isLost = link => { try { return !link.sheet.cssRules.length; } catch (e) { return true; } };
  window.addEventListener('load', () => document.querySelectorAll('link[rel=stylesheet]').forEach(l => { if (isLost(l)) l.replaceWith(l.cloneNode()); }));

  Object.assign(window, { CoreEngine, BdsTimer, showToast, openFeedbackModal: openFeedback });
  addStyle();
  document.addEventListener('DOMContentLoaded', () => BdsTimer.init());
})(window);
