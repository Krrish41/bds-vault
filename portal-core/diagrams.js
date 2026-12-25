/**
 * Diagrams, on the page and in the PDF.
 *   1. BdsDiagram.light(svg)                       a drawing made for a dark page, on white paper
 *   2. BdsDiagram.hide(drawing, tell, only)        covers the labels; a tap uncovers one
 *   3. BdsDiagram.open(title, make, canHide, link, labels) the full screen view with zoom
 * print_notes.py loads this file too, for part 1.
 */

/* ------------------------------ 1. Light version ------------------------------ */

/* Light version of a diagram that was drawn on a dark panel. Used by the page in light mode and by the printed notes.

   Only the paper changes: the background and the panels behind the drawing. Shapes keep their colours, because in
   these drawings a colour can carry meaning (black is radiolucent). A drawing that talks about films or density is
   left exactly as it is, and so is any drawing of a radiology subject (html data-films) that has a hole in the
   colour of the paper: there it can stand for a lesion. Text and lines are darkened only where they would be hard to read on the new paper. */
const BdsDiagram = {};

(function () {
  'use strict';
  const FILM = /radioluc|radiopa|lucen|opaque|opacit|densit|exposed film|on the film/i;
  const FILM_SUBJECT = /radio|x-?ray|film|densit|lucen|opaque|opacit|shadow|expos|sialogra|tomogra|\bCT\b|CBCT|\bMRI\b|\bOPG\b|contrast|penumbra|cephal/i;
  const INK = [15, 23, 42], WHITE = [255, 255, 255];

  function rgb(value) {
    const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/.exec(value || '');
    return m ? { c: [+m[1], +m[2], +m[3]], a: m[4] === undefined ? 1 : +m[4] } : null;
  }
  function hsl(c) {
    const [r, g, b] = c.map(x => x / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, d = hi - lo;
    if (!d) return [0, 0, l];
    const s = d / (l > 0.5 ? 2 - hi - lo : hi + lo);
    const h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, s, l];
  }
  function toRgb(h, s, l) {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(x => Math.round(x * 255));
  }
  const lum = c => { const v = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mix = (top, a, under) => top.map((v, i) => v * a + under[i] * (1 - a));
  const css = c => 'rgb(' + c.map(Math.round).join(',') + ')';

  /* Steps from the original colour towards black until it is readable, so a blue label stays blue. */
  function readable(c, under, need, words) {
    const [, sat, light] = hsl(c);
    if (words && lum(under) > 0.4 && (light > 0.88 || sat < 0.45 && light > 0.55)) return light > 0.75 ? [30, 41, 59] : [71, 85, 105];
    if (contrast(c, under) >= need) return c;
    const [h, s, l] = hsl(c);
    if (lum(under) > 0.18) {
      for (let x = Math.min(l, 0.6); x > 0.08; x -= 0.04) { const t = toRgb(h, s, x); if (contrast(t, under) >= need) return t; }
      return INK;
    }
    for (let x = Math.max(l, 0.5); x < 1; x += 0.04) { const t = toRgb(h, s, x); if (contrast(t, under) >= need) return t; }
    return WHITE;
  }

  function lightDiagram(svg) {
    if (!svg || svg.dataset.light) return false;
    const box = svg.viewBox.baseVal, W = box && box.width || 800, H = box && box.height || 400;
    const first = svg.querySelector('rect'), own = rgb(getComputedStyle(svg).backgroundColor);
    const base = own && own.a > 0.5 ? own : first && rgb(getComputedStyle(first).fill);
    if (!base || hsl(base.c)[2] > 0.3 ) return false;
    const films = document.documentElement.hasAttribute('data-films');
    /* boxes of words cannot show a film; drawings, and rows of grey boxes, can */
    const drawn = svg.querySelector('path, polygon, ellipse, image') || [...svg.querySelectorAll('rect')].filter(r => { const f = rgb(getComputedStyle(r).fill); return f && f.a > 0.5 && hsl(f.c)[1] < 0.08; }).length > 2;
    if (drawn && (films ? FILM_SUBJECT : FILM).test(svg.textContent)) return false;
    const papers = [base.c], isPaper = c => papers.some(p => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) + Math.abs(p[2] - c[2]) < 14);
    /* an outlined shape in nearly the same navy is a line drawing on the paper, not a dark object */
    const nearPaper = c => c[2] > c[0] && papers.some(p => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) + Math.abs(p[2] - c[2]) < 64);
    /* boxes of one size in several bright colours are colour samples: a dark one among them is a sample too */
    const sizes = {};
    svg.querySelectorAll('rect').forEach(r => { const f = rgb(getComputedStyle(r).fill), k = r.getAttribute('width') + 'x' + r.getAttribute('height'); if (f && f.a > 0.5 && +getComputedStyle(r).fillOpacity > 0.5 && hsl(f.c)[2] > 0.3) (sizes[k] = sizes[k] || new Set()).add(css(f.c)); });
    let hole = false;

    const root = svg.getScreenCTM().inverse(), painted = [];
    const area = el => {
      const b = el.getBBox(), m = root.multiply(el.getScreenCTM());
      const p = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
      const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    };
    const inside = (s, x, y) => {
      if (!s.el || !s.el.isPointInFill) return true;
      const m = root.multiply(s.el.getScreenCTM()).inverse(), q = svg.createSVGPoint();
      q.x = m.a * x + m.c * y + m.e; q.y = m.b * x + m.d * y + m.f;
      try { return s.el.isPointInFill(q); } catch (e) { return true; }
    };
    /* the colour behind a point: shapes cover each other in drawing order */
    const behind = (x, y) => { let c = WHITE; painted.forEach(s => { if (x >= s.r[0] && x <= s.r[2] && y >= s.r[1] && y <= s.r[3] && inside(s, x, y)) c = mix(s.c, s.a, c); }); return c; };
    const change = [];
    svg.querySelectorAll('rect, circle, ellipse, path, polygon, polyline, line, text, tspan').forEach(el => {
      if (el.closest('defs, marker, clipPath, mask, pattern')) return;
      const st = getComputedStyle(el), fill = rgb(st.fill), stroke = rgb(st.stroke), name = el.tagName;
      const op = +st.opacity, fa = fill ? fill.a * +st.fillOpacity * op : 0;
      let r;
      try { r = area(el); } catch (e) { return; }
      const mx = (r[0] + r[2]) / 2, my = (r[1] + r[3]) / 2;
      if (name === 'text' || name === 'tspan') {
        if (fill && (name === 'tspan' ? el.hasAttribute('fill') || el.style.fill : true)) {
          const now = readable(fill.c, behind(mx, my), 5.5, true);
          if (now !== fill.c) change.push([el, 'fill', css(now)]);
          else if (name === 'text') change.push([el, 'fill', css(fill.c)]);
        }
        /* a rim in the colour of the paper, which keeps lines out of the words */
        if (stroke && stroke.a > 0.5 && parseFloat(st.strokeWidth) > 1) change.push([el, 'stroke', css(behind(mx, my))]);
        return;
      }
      const [, sat, light] = fill ? hsl(fill.c) : [0, 0, 1];
      const w = r[2] - r[0], h = r[3] - r[1];
      const panel = name === 'rect' && fa > 0.5 && light < 0.3 && sat > 0.12 && w > W * 0.1 && h > 16 && (sizes[el.getAttribute('width') + 'x' + el.getAttribute('height')] || { size: 0 }).size < 2;
      if (panel) {
        const whole = w > W * 0.97 && h > H * 0.9;
        const paper = whole ? WHITE : toRgb(hsl(fill.c)[0], Math.min(sat, 0.45), 0.965);
        change.push([el, 'fill', css(paper)]);
        painted.push({ r, c: paper, a: 1 });
        papers.push(fill.c);
      } else if (fa > 0.5 && light < 0.3 && name !== 'rect' && (isPaper(fill.c) || stroke && stroke.a > 0.3 && hsl(stroke.c)[2] > 0.45 && nearPaper(fill.c))) {
        hole = true;
        change.push([el, 'fill', '#fff']);
        painted.push({ r, el, c: WHITE, a: 1 });
      } else if (fa > 0.02 && name !== 'line' && name !== 'polyline') {
        painted.push({ r, el, c: fill.c, a: Math.min(1, fa) });
        /* white shapes would vanish on white paper */
        if (light > 0.86 && fa > 0.5 && !(stroke && stroke.a * +st.strokeOpacity > 0.3 && parseFloat(st.strokeWidth) > 0)) change.push([el, 'stroke', '#94a3b8'], [el, 'stroke-width', '1']);
      }
      if (stroke && parseFloat(st.strokeWidth) > 0) {
        const around = behind(name === 'line' ? mx : r[0] - 1, name === 'line' ? my : my);
        const now = readable(stroke.c, around, panel ? 1.5 : 2.6);
        if (now !== stroke.c) change.push([el, 'stroke', css(now)]);
      }
    });
    if (films && hole) return false;
    change.forEach(([el, prop, value]) => el.style.setProperty(prop, value));
    svg.style.background = '#fff';
    svg.dataset.light = '1';
    return true;
  }
  BdsDiagram.light = lightDiagram;

  /* The colour a drawing stands on, for the tile around it. */
  BdsDiagram.ground = function (svg) {
    const own = rgb(getComputedStyle(svg).backgroundColor), first = svg.querySelector('rect'), view = svg.viewBox.baseVal;
    const c = own && own.a > 0.5 ? own : first && first.getBBox().width > view.width * 0.9 && rgb(getComputedStyle(first).fill);
    return c && c.a > 0.5 ? css(c.c) : '';
  };
})();

/* ------------------------------ 2. Hidden labels ------------------------------ */

(function () {
  'use strict';

  /* The labels of a drawing: lines that belong together are one label. The title, numbers and single letters stay visible.
     same: labels that were found before, as lists of the numbers of their words. Letters differ a little in width from size to size, so a second look could group them otherwise. */
  function labelsOf(svg, same) {
    const top = svg.getScreenCTM();
    if (!top) return [];
    const root = top.inverse(), view = svg.viewBox.baseVal, W = view.width || 800, H = view.height || 400;
    const words = [...svg.querySelectorAll('text')].filter(t => t.textContent.trim() && !t.closest('defs, marker, clipPath, mask, pattern')).map((t, n) => {
      const b = t.getBBox(), m = root.multiply(t.getScreenCTM());
      const p = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
      const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
      return { n, text: t.textContent.trim(), x: Math.min(...xs), y: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) };
    }).filter(t => t.r - t.x > 1);
    const join = (g, t) => Object.assign(g, { x: Math.min(g.x, t.x), y: Math.min(g.y, t.y), r: Math.max(g.r, t.r), b: Math.max(g.b, t.b), text: g.text + ' ' + t.text, words: g.words.concat(t.n) });
    const alone = t => ({ x: t.x, y: t.y, r: t.r, b: t.b, size: t.b - t.y, text: t.text, words: [t.n] });
    if (same) return same.map(of => words.filter(t => of.includes(t.n)).reduce((g, t) => g ? join(g, t) : alone(t), null)).filter(Boolean);
    const high = t => t.b - t.y;
    const head = words.filter(t => t.y < H * 0.2 && t.r - t.x > W * 0.2).sort((a, b) => high(b) - high(a) || a.y - b.y)[0];
    const isHead = t => head && Math.abs(high(t) - high(head)) < 1 && t.y < H * 0.25 && Math.abs(t.y - head.y) < high(head) * 2.2 && Math.abs((t.x + t.r) - (head.x + head.r)) < 8;
    const groups = [];
    words.filter(t => !isHead(t) && !/^\(?(\d{1,2}|[A-Za-z])[.):]?$/.test(t.text)).sort((a, b) => a.y - b.y).forEach(t => {
      const near = groups.find(g => {
        const gap = t.y - g.b, size = Math.min(high(t), g.size);
        const lined = Math.abs(t.x - g.x) < 5 || Math.abs((t.x + t.r) - (g.x + g.r)) < 10 || Math.abs(t.r - g.r) < 5;
        return lined && gap > -size * 0.6 && gap < size * 0.55;
      });
      if (near) join(near, t); else groups.push(alone(t));
    });
    return groups;
  }

  /* Covers every label, or only the labels in "only" (see covered). A tap, Enter or Space uncovers one. tell(how many are left, the label just shown) */
  BdsDiagram.hide = function (drawing, tell, only) {
    const covers = [], open = (cover, text) => {
      cover.remove();
      covers.splice(covers.indexOf(cover), 1);
      tell(covers.length, text);
    };
    const ready = (cover, text) => {
      cover.classList.add('cover');
      cover.setAttribute('role', 'button');
      cover.setAttribute('tabindex', '0');
      cover.setAttribute('aria-label', 'Hidden label ' + (covers.length + 1));
      cover.addEventListener('click', e => { e.stopPropagation(); open(cover, text); });
      cover.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const next = covers[covers.indexOf(cover) + 1] || covers[0]; open(cover, text); if (next && next !== cover) next.focus(); } });
      covers.push(cover);
    };
    labelsOf(drawing, only).forEach(g => {
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      Object.entries({ x: g.x - 4, y: g.y - 1, width: g.r - g.x + 8, height: g.b - g.y + 2, rx: 4 }).forEach(([k, v]) => r.setAttribute(k, v));
      if (drawing.dataset.light) r.classList.add('on-white');
      r.dataset.words = g.words.join(' ');
      drawing.append(r);
      ready(r, g.text);
    });
    tell(covers.length, '');
    return covers.length;
  };
  /* The labels that are still covered, each as the numbers of its words. */
  BdsDiagram.covered = drawing => [...drawing.querySelectorAll('.cover')].map(c => c.dataset.words.split(' ').map(Number));

  /* ------------------------------ 3. Full screen view with zoom ------------------------------ */

  /* Zooming changes the width of the drawing, so lines and words stay sharp, and moving about is the browser's own scrolling. */
  /* labels: { left: the labels hidden on the page (see covered), or null; closed(left): the same when the view closes }. What is hidden stays hidden. */
  BdsDiagram.open = function (title, make, canHide, link, labels) {
    const box = document.createElement('dialog'), touch = window.matchMedia('(pointer: coarse)').matches;
    box.className = 'zoom';
    box.id = 'zoomView';
    box.setAttribute('aria-label', title);
    box.innerHTML = `<header><strong></strong><button type="button" class="btn" data-do="close">Close</button></header>
      <div class="zoom-view" tabindex="0" aria-label="The drawing. Arrow keys move it, plus and minus zoom."><div class="zoom-paper"></div></div>
      <footer><span class="zoom-size" role="group" aria-label="Zoom"><button type="button" class="btn" data-do="out" aria-label="Smaller">−</button><button type="button" class="btn" data-do="fit">Fit</button><button type="button" class="btn" data-do="in" aria-label="Larger">+</button></span>
        ${canHide ? '<button type="button" class="btn" data-do="hide" aria-pressed="false">Hide labels</button>' : ''}${link ? '<button type="button" class="btn" data-do="topic">Open the topic</button>' : ''}
        <span class="small" role="status">${touch ? 'Drag to move. Pinch or double tap to zoom.' : 'Drag to move. Ctrl and the wheel zoom.'}</span></footer>`;
    box.querySelector('strong').textContent = title;
    document.body.append(box);
    box.showModal();
    const view = box.querySelector('.zoom-view'), paper = box.querySelector('.zoom-paper'), say = box.querySelector('[role=status]'), button = n => box.querySelector(`[data-do=${n}]`);
    let natural = 800, ratio = 0.6, width = 0, fitted = 0;

    const draw = (hidden, only) => {
      paper.replaceChildren(make());
      const d = paper.firstElementChild;
      if (d.tagName.toLowerCase() === 'svg') {
        const v = d.viewBox.baseVal;
        if (v && v.width) { natural = v.width; ratio = v.height / v.width; }
        if (document.documentElement.dataset.theme === 'light') BdsDiagram.light(d);
      } else {
        const img = d.querySelector('img');
        img.loading = 'eager';
        const size = () => { if (img.naturalWidth) { const first = ratio === 0.6; natural = img.naturalWidth; ratio = img.naturalHeight / img.naturalWidth; if (first) begin(); } };
        if (img.complete) size(); else img.onload = size;
      }
      if (hidden) BdsDiagram.hide(d, (left, text) => { say.textContent = (text ? text + '. ' : '') + (left ? `${left} hidden.` : 'All labels shown.'); }, only);
    };

    const whole = () => Math.min(view.clientWidth, view.clientHeight / ratio);
    const least = () => whole() * 0.5, most = () => Math.max(natural, whole()) * 6;
    /* A button with nothing left to do turns grey. It keeps the focus, so the keys go on working. */
    const mark = () => Object.entries({ out: width <= least() + 1, fit: Math.abs(width - whole()) < 1, in: width >= most() - 1 }).forEach(([n, off]) => button(n).setAttribute('aria-disabled', String(off)));
    const isWhole = () => Math.abs(width - fitted) < 2;  // it was whole when the view last had its size
    /* Keeps the point (x, y) of the view over the same place of the drawing. */
    const zoom = (to, x, y, fx, fy) => {
      const old = paper.getBoundingClientRect(), at = view.getBoundingClientRect();
      if (x === undefined) { x = view.clientWidth / 2; y = view.clientHeight / 2; }
      if (fx === undefined) { fx = (at.left + x - old.left) / old.width; fy = (at.top + y - old.top) / old.height; }
      width = Math.max(least(), Math.min(most(), to));
      paper.style.width = width + 'px';
      const now = paper.getBoundingClientRect();
      view.scrollLeft += now.left + fx * now.width - at.left - x;
      view.scrollTop += now.top + fy * now.height - at.top - y;
      mark();
    };
    /* It opens whole, on a phone too: a drawing that starts cut off looks broken. */
    const begin = () => { fitted = whole(); zoom(fitted); view.scrollTo(0, 0); }, fit = begin;

    const press = on => {
      button('hide').setAttribute('aria-pressed', String(on));
      button('hide').classList.toggle('on', on);
      button('hide').textContent = on ? 'Show all labels' : 'Hide labels';
    };
    const kept = canHide && labels && labels.left;
    if (kept) press(true);
    draw(!!kept, kept);
    begin();
    view.focus();
    button('in').onclick = () => zoom(width * 1.4);
    button('out').onclick = () => zoom(width / 1.4);
    button('fit').onclick = fit;
    button('close').onclick = () => close();
    if (canHide) button('hide').onclick = () => {
      const on = button('hide').getAttribute('aria-pressed') !== 'true';
      press(on);
      say.textContent = '';
      draw(on);
    };
    box.addEventListener('keydown', e => {
      if (e.key === '+' || e.key === '=') zoom(width * 1.25);
      else if (e.key === '-') zoom(width / 1.25);
      else if (e.key === '0') fit();
      else return;
      e.preventDefault();
    });
    view.addEventListener('wheel', e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const at = view.getBoundingClientRect();
      zoom(width * Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.0025), e.clientX - at.left, e.clientY - at.top);
    }, { passive: false });

    /* Two fingers: the points of the drawing under them stay under them. */
    let pinch = null;
    const middle = t => { const at = view.getBoundingClientRect(); return [(t[0].clientX + t[1].clientX) / 2 - at.left, (t[0].clientY + t[1].clientY) / 2 - at.top, Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)]; };
    view.addEventListener('touchstart', e => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      const [x, y, far] = middle(e.touches), p = paper.getBoundingClientRect(), at = view.getBoundingClientRect();
      pinch = { far, width, fx: (at.left + x - p.left) / p.width, fy: (at.top + y - p.top) / p.height };
    }, { passive: false });
    view.addEventListener('touchmove', e => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const [x, y, far] = middle(e.touches);
      zoom(pinch.width * far / pinch.far, x, y, pinch.fx, pinch.fy);
    }, { passive: false });
    view.addEventListener('touchend', e => { if (e.touches.length < 2) pinch = null; });

    /* Mouse: hold and move. Any pointer: two quick taps zoom in at that place, or back. */
    let hold = null, tap = null;
    view.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) hold = { x: e.clientX, y: e.clientY, left: view.scrollLeft, top: view.scrollTop }; });
    view.addEventListener('pointermove', e => {
      if (!hold) return;
      const dx = e.clientX - hold.x, dy = e.clientY - hold.y;
      if (!hold.moved && Math.hypot(dx, dy) < 5) return;
      if (!hold.moved) { hold.moved = true; view.setPointerCapture(e.pointerId); view.classList.add('moving'); }
      view.scrollLeft = hold.left - dx;
      view.scrollTop = hold.top - dy;
    });
    const drop = () => { hold = null; view.classList.remove('moving'); };
    view.addEventListener('pointercancel', drop);
    view.addEventListener('pointerup', e => {
      const moved = hold && hold.moved;
      drop();
      if (moved || e.target.closest('.cover') || pinch) { tap = null; return; }
      if (tap && e.timeStamp - tap.t < 320 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 30) {
        const at = view.getBoundingClientRect();
        zoom(width > whole() * 1.3 ? whole() : Math.max(whole() * 2.2, Math.min(natural, whole() * 3)), e.clientX - at.left, e.clientY - at.top);
        tap = null;
      } else tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    });
    const turned = () => { if (isWhole() || width < whole()) begin(); else mark(); };
    window.addEventListener('resize', turned);

    /* The Back button of a phone closes the view, not the page. */
    history.pushState({ ...history.state, zoom: true }, '');
    let gone = false;
    const clear = () => { if (gone) return false; gone = true; if (labels) labels.closed(button('hide').getAttribute('aria-pressed') === 'true' ? BdsDiagram.covered(paper) : null); window.removeEventListener('popstate', back); window.removeEventListener('resize', turned); if (box.open) box.close(); box.remove(); return true; };
    const back = () => clear();
    window.addEventListener('popstate', back);
    const close = then => {
      if (!clear()) return;
      if (then) window.addEventListener('popstate', () => setTimeout(then), { once: true });
      history.back();
    };
    box.addEventListener('close', () => close());
    if (link) button('topic').onclick = () => close(() => { window.location.hash = link; });
  };
})();
