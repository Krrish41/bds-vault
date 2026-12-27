/**
 * Diagrams, on the page and in the PDF.
 *   1. BdsDiagram.suit(svg)                        the version for the theme: light(svg) or dark(svg)
 *   2. BdsDiagram.hide(drawing, tell, only)        covers the labels; a tap uncovers one
 *   3. BdsDiagram.open(title, make, canHide, link, labels, others) the full screen view with zoom
 * print_notes.py loads this file too, for part 1.
 * In content/*.py, on a shape: data-keep="" keeps its colour in both versions (a drawn bone with words on it, a black stain);
 * data-tint="" gives a dark shape a pale tint of its own colour in the light version, where the rules would leave it dark;
 * data-paper="" says that a shape or a line is the paper itself, laid over a part that is gone (a lost tooth, a split), although it lies on a thing.
 */

/* ------------------------------ 1. Light and dark version ------------------------------ */

/* Light version of a diagram that was drawn on a dark panel. Used by the page in light mode and by the printed notes.

   Every drawing gets one; none is left out. The paper changes: the background, the panels, and every shape that is drawn in the
   colour of the paper (a tooth in outline, the paper laid over a part that is gone). Things keep their colours, because a colour
   can carry meaning. A dark shape ON a thing (a hole in bone) is a lesion in a drawing about films (html data-films, or its words
   say so) and stays dark; in other drawings it is a tooth or a gap and turns white. Where that guess is wrong, data-keep="" on the
   shape in content/*.py keeps its colour. Text and lines are darkened only where they would be hard to read on the new paper. */
const BdsDiagram = {};

(function () {
  'use strict';
  const FILM = /radioluc|radiopa|lucen|opaque|opacit|densit|(hyper|hypo|iso)dense|radiograph:|exposed film|on the film/i;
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
      return [INK, WHITE].find(x => contrast(x, under) >= 4.6) || (lum(under) > 0.18 ? [0, 0, 0] : WHITE);
    }
    for (let x = Math.max(l, 0.5); x < 1; x += 0.04) { const t = toRgb(h, s, x); if (contrast(t, under) >= need) return t; }
    return WHITE;
  }

  /* What lies where in a drawing: shapes cover each other in drawing order. */
  function surface(svg, ground) {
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
      try { return s.line ? s.el.isPointInStroke(q) : s.el.isPointInFill(q); } catch (e) { return !s.line; }
    };
    /* the colour at a point; whether a thing (a shape that keeps its colour) lies there on top; and the paper below everything see-through */
    const at = (x, y) => { let c = ground, thing = false, paper = ground; painted.forEach(s => { if (x >= s.r[0] && x <= s.r[2] && y >= s.r[1] && y <= s.r[3] && inside(s, x, y)) { c = mix(s.c, s.a, c); if (s.a > 0.5) thing = !!s.thing; if (s.a > 0.5 && !thing) paper = c; } }); return { c, thing, paper }; };
    const behind = (x, y) => at(x, y).c;
    /* points along a line, in the measure of the whole drawing */
    const along = el => {
      const m = root.multiply(el.getScreenCTM()), long = el.getTotalLength();
      return [0.06, 0.2, 0.35, 0.5, 0.65, 0.8, 0.94].map(k => { const p = el.getPointAtLength(long * k); return [m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f]; });
    };
    /* what lies behind a word: seen at 21 points, the first in the middle */
    const under = r => [0.5, 0.25, 0.75].flatMap(q => [0.5, 0.02, 0.18, 0.34, 0.66, 0.82, 0.98].map(k => behind(r[0] + (r[2] - r[0]) * k, r[1] + (r[3] - r[1]) * q)));
    return { painted, area, at, behind, along, under };
  }

  /* A word in the colour `now` on everything in `under`. If a part of it stands on something else, it gets a tone that goes with all of it, or else a rim in
     the colour of `main`, which it stands on most. */
  function setWord(el, st, now, under, main, change) {
    const hard = c => under.filter(u => contrast(c, u) < 4.5).length;
    const own = rgb(st.stroke), rim = own && own.a > 0.5 && parseFloat(st.strokeWidth) > 1, seen = +st.opacity * +st.fillOpacity;
    let tone = null;
    if (!rim && hard(now) > 1) {
      const [h, s, l] = hsl(now);
      for (let x = 0.06; x < 1; x += 0.03) { const t = toRgb(h, s, x); if (!hard(t) && (!tone || Math.abs(x - l) < Math.abs(hsl(tone)[2] - l))) tone = t; }
    }
    change.push([el, 'fill', css(tone || now)]);
    if (seen < 1 && contrast(mix(tone || now, seen, main), main) < 4.5) change.push([el, 'opacity', '1'], [el, 'fill-opacity', '1']);
    if (rim) change.push([el, 'stroke', css(main)]);
    else if (!tone && hard(now) > 1 && el.tagName === 'text') change.push([el, 'stroke', css(main)], [el, 'stroke-width', Math.max(2.6, parseFloat(st.fontSize) * 0.3) + 'px'], [el, 'paint-order', 'stroke'], [el, 'stroke-linejoin', 'round']);
  }

  function lightDiagram(svg) {
    if (!svg || svg.dataset.light) return false;
    const box = svg.viewBox.baseVal, W = box && box.width || 800, H = box && box.height || 400;
    const first = svg.querySelector('rect'), own = rgb(getComputedStyle(svg).backgroundColor);
    const base = own && own.a > 0.5 ? own : first && rgb(getComputedStyle(first).fill);
    if (!base || hsl(base.c)[2] > 0.3) return false;
    const words = [...svg.querySelectorAll('text')].filter(t => t.textContent.trim()), said = words.map(t => t.textContent).join(' ');
    const film = document.documentElement.hasAttribute('data-films') || FILM.test(said);
    /* "Dark slot: mortise": a drawing that names something dark keeps the dark shapes that lie on things */
    const holes = film || /\b(dark|black)\b/i.test(said);
    const bones = {}, papers = [base.c], isPaper = c => papers.some(p => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) + Math.abs(p[2] - c[2]) < 14);
    /* an outlined shape in nearly the same navy is a line drawing on the paper, not a dark object */
    const nearPaper = c => c[2] > c[0] && papers.some(p => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) + Math.abs(p[2] - c[2]) < 64);
    /* in a drawing about films, boxes of one size in several bright colours are samples: a dark one among them is a sample too */
    const sizes = {};
    svg.querySelectorAll('rect').forEach(r => { const f = rgb(getComputedStyle(r).fill), k = r.getAttribute('width') + 'x' + r.getAttribute('height'); if (f && f.a > 0.5 && +getComputedStyle(r).fillOpacity > 0.5 && hsl(f.c)[2] > 0.3) (sizes[k] = sizes[k] || new Set()).add(css(f.c)); });

    const { painted, area, at: look, behind, along, under } = surface(svg, WHITE), change = [];
    /* where a shape stands: how much of its edge is on things (bone, a tooth), the colour of the paper around the rest, and all the colours it crosses */
    const place = el => {
      let p = [];
      try { p = along(el).map(q => look(q[0], q[1])); } catch (e) { /* no length */ }
      const free = p.filter(q => !q.thing);
      return { thing: p.length ? 1 - free.length / p.length : 0, paper: free.length ? free[free.length >> 1].paper : WHITE, over: free.length ? free[free.length >> 1].c : WHITE, on: p.map(q => q.c) };
    };
    /* a ring with a number or a letter in it */
    const middle = t => { try { const r = area(t); return [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; } catch (e) { return [-1, -1]; } };
    const marks = words.filter(t => /^\S{1,3}$/.test(t.textContent.trim())).map(middle), wordIn = r => words.some(t => { const m = middle(t); return m[0] > r[0] && m[0] < r[2] && m[1] > r[1] && m[1] < r[3]; });
    const marker = r => r[2] - r[0] < 46 && r[3] - r[1] < 46 && marks.some(m => m[0] > r[0] && m[0] < r[2] && m[1] > r[1] && m[1] < r[3]);
    svg.querySelectorAll('rect, circle, ellipse, path, polygon, polyline, line, text, tspan').forEach(el => {
      if (el.closest('defs, marker, clipPath, mask, pattern')) return;
      const st = getComputedStyle(el), fill = rgb(st.fill), stroke = rgb(st.stroke), name = el.tagName;
      const op = +st.opacity, fa = fill && !(name === 'path' && !el.closest('[fill]')) ? fill.a * +st.fillOpacity * op : 0;  // a path without any fill is a line
      let r;
      try { r = area(el); } catch (e) { return; }
      const mx = (r[0] + r[2]) / 2, my = (r[1] + r[3]) / 2;
      if (name === 'text' || name === 'tspan') {
        if (fill && (name === 'tspan' ? el.hasAttribute('fill') || el.style.fill : true)) { const all = under(r); setWord(el, st, readable(fill.c, all[0], 5.5, true), all, all[0], change); }
        return;
      }
      const [, sat, light] = fill ? hsl(fill.c) : [0, 0, 1];
      const w = r[2] - r[0], h = r[3] - r[1];
      const sw = stroke ? parseFloat(st.strokeWidth) : 0, edged = sw > 0 && stroke.a * +st.strokeOpacity > 0.3 && contrast(stroke.c, base.c) > 2.6, faint = c => contrast(c, base.c) < 1.9;
      /* blacker than the paper: meant black (air on a CT, a pigment); outside radiology a black box is a panel */
      const kept = el.hasAttribute('data-keep'), keep = kept || (holes || name !== 'rect') && lum(fill ? fill.c : WHITE) < lum(base.c) * 0.6 && !marker(r);
      const sample = film && name === 'rect' && !(edged && fill && isPaper(fill.c)) && (sizes[el.getAttribute('width') + 'x' + el.getAttribute('height')] || { size: 0 }).size > 1;
      const asked = el.hasAttribute('data-tint'), panel = !asked && !keep && !sample && name === 'rect' && fa > 0.5 && light < 0.3 && sat > 0.12 && w > W * 0.095 && h > 16;
      /* a dark veil that could hardly be seen on the dark paper is a tint of it. So is an outlined shape in dark slate, violet, blue or green (a tooth, a cast, a plate): it gets
         its own pale tint. Dark red and brown are things (blood, a mouth, caries), unless it is a box with words. In a drawing about films dark slate is bone and stays. */
      const cold = fill && hsl(fill.c)[0] > 0.3 && hsl(fill.c)[0] < 0.86, solid = asked || fa >= 0.95 && edged && light < 0.45 && sat > (film ? 0.3 : 0.12) && (cold || !film && wordIn(r));
      const tint = asked || !keep && !panel && !sample && fa > 0.05 && (solid || fa < 0.95 && light < 0.3) && contrast(mix(fill.c, fa, base.c), base.c) < (solid && !film ? 2.7 : 1.5);
      let turned = panel && WHITE, spot;
      if (panel) {
        const whole = w > W * 0.97 && h > H * 0.9;
        /* a box that has neither an edge nor words is seen by its colour alone (bone in a sketch) */
        const bare = !edged && contrast(fill.c, base.c) > 1.35 && !wordIn(r);
        const paper = whole ? WHITE : toRgb(hsl(fill.c)[0], Math.min(sat, sat > 0.6 ? 0.55 : 0.45), bare ? 0.89 : sat > 0.6 ? 0.925 : 0.965);
        change.push([el, 'fill', css(paper)]);
        painted.push({ r, c: paper, a: 1 });
        papers.push(fill.c);
        if (bare) bones[css(fill.c)] = paper;  // a narrow piece of the same bone gets the same colour
        turned = paper;
      } else if (!asked && !keep && !sample && fa > 0.5 && light < 0.3 && (isPaper(fill.c) || nearPaper(fill.c) && (edged || sat > 0.12 && contrast(fill.c, base.c) < 1.5)) && ((spot = place(el)).thing < 0.6 || !holes && (edged || name === 'path' || name === 'polygon') || el.hasAttribute('data-paper') || marker(r))) {
        /* a line drawing on the paper, or the paper's colour laid over a part that is gone. In a drawing about films the same colour on bone is a lesion and stays dark. */
        turned = edged ? WHITE : bones[css(fill.c)] || isPaper(fill.c) && spot.paper || toRgb(hsl(fill.c)[0], Math.min(sat, 0.35), 0.9);
        change.push([el, 'fill', css(turned)]);
        painted.push({ r, el, c: turned, a: 1 });
      } else if (tint && (asked || (spot = spot || place(el)).thing < 0.6 || solid && !film)) {
        turned = sat < 0.1 ? [226, 232, 240] : toRgb(hsl(fill.c)[0], Math.min(sat, 0.6), 0.91);
        change.push([el, 'fill', css(turned)]);
        painted.push({ r, el, c: turned, a: Math.min(1, fa) });
      } else if (fa > 0.02 && name !== 'line' && name !== 'polyline') {
        painted.push({ r, el, c: fill.c, a: Math.min(1, fa), thing: true });
        /* white and pale shapes would vanish on white paper */
        if (!(stroke && stroke.a * +st.strokeOpacity > 0.3 && parseFloat(st.strokeWidth) > 0)) {
          const paper = behind(r[0] - 1.5, my), top = mix(fill.c, Math.min(1, fa), paper);
          if (light > 0.86 && fa > 0.5) change.push([el, 'stroke', '#94a3b8'], [el, 'stroke-width', '1']);
          else if (contrast(top, paper) < 1.4 && contrast(fill.c, base.c) * fa > 1.2) change.push([el, 'stroke', css(readable(fill.c, paper, 2.2))], [el, 'stroke-width', '1'], [el, 'stroke-opacity', '1']);
        }
      }
      const twin = el.previousElementSibling, inside = sw >= 5 && !kept && nearPaper(stroke.c) && twin && twin.getAttribute('d') && twin.getAttribute('d') === el.getAttribute('d') && (!holes || (spot = spot || place(el)).thing < 0.6);
      if (inside) {
        /* an arm or a tube drawn as two lines, a thick one and a thinner one in the colour of the paper on it */
        change.push([el, 'stroke', '#fff']);
      } else if (sw > 0) {
        const open = fa < 0.02 || name === 'line' || name === 'polyline', at = open && (spot = spot || place(el));
        const beside = look(r[0] - 1, my), around = !open ? beside.c : at.thing < 0.6 ? at.over : at.on[at.on.length >> 1];
        /* a pale line on something see-through, which was dark before and is pale now */
        const lost = open && lum(stroke.c) > 0.6 && at.on.filter(q => contrast(stroke.c, q) < 1.35).length * 2 > at.on.length;
        /* what was faint on dark stays faint on white; a line on a thing that has not changed stays as it is */
        const soft = faint(stroke.c) && (turned || open) && (panel || (spot = spot || place(el)).thing < 0.4);
        const now = el.hasAttribute('data-paper') ? WHITE : kept && open ? stroke.c : !turned && !lost && (open ? at.thing >= 0.6 : beside.thing) ? stroke.c : soft ? (isPaper(stroke.c) ? turned || spot.paper : [203, 213, 225]) : readable(stroke.c, around, panel ? 1.8 : 2.6), sa = stroke.a * +st.strokeOpacity * op;
        if (now !== stroke.c) change.push([el, 'stroke', css(now)]);
        /* a see-through line that could be seen on dark must be seen on white */
        if (sa < 0.95 && contrast(mix(stroke.c, sa, base.c), base.c) > 1.7 && contrast(mix(now, sa, around), around) < 1.6) change.push([el, 'stroke-opacity', String(Math.min(1, sa + 0.4))]);
      }
    });
    change.forEach(([el, prop, value]) => el.style.setProperty(prop, value));
    svg.style.background = '#fff';
    svg.dataset.light = '1';
    return true;
  }
  BdsDiagram.light = lightDiagram;

  /* Dark version of a drawing that was made on white paper: the same, the other way round. The paper and the boxes behind words turn dark, each in
     its own tint. Things keep their colour (a tooth is white, gum is pink, bone is cream). Words and lines turn light where they stand on dark. */
  const NIGHT = [15, 23, 42], PALE = [226, 232, 240], GREY = [160, 174, 194];
  /* the tints used for boxes and paper; cream, skin, gum, enamel yellow and the warm grey of bone are things and are not among them */
  const isTint = c => c[1] >= 235 || c[1] >= 226 && c[2] >= 226 && c[2] >= c[0];
  /* a rectangle with only such a name in it is the thing itself, not a box with words */
  const THING = /^(alveolar |basal |cortical |cancellous |compact |exposed |attached |free )*(bone|tooth|teeth|root|crown|enamel|dentine?|cementum|pulp|gingiva|gum|mucosa|muscle|skin|tongue|sinus|nerve|artery|vein|graft|implant|abutment|flap|last molar|(1st|2nd|3rd) (pm|molar|premolar)|pm ?\d|m\d)\b.{0,14}$/i;
  const least = (c, under) => Math.min(...under.map(u => contrast(c, u)));

  function darkDiagram(svg) {
    if (!svg || svg.dataset.dark) return false;
    const box = svg.viewBox.baseVal, W = box && box.width || 800, H = box && box.height || 400;
    const first = svg.querySelector('rect'), own = rgb(getComputedStyle(svg).backgroundColor);
    const base = own && own.a > 0.5 ? own : first && rgb(getComputedStyle(first).fill);
    if (!base || hsl(base.c)[2] < 0.8) return false;
    const { painted, area, behind, along, under: ground } = surface(svg, NIGHT), change = [];
    const shapes = [...svg.querySelectorAll('rect, circle, ellipse, path, polygon, polyline, line, text, tspan')].filter(el => !el.closest('defs, marker, clipPath, mask, pattern'));
    const words = shapes.filter(el => el.tagName === 'text' && el.textContent.trim()).map(el => ({ r: area(el), say: el.textContent.trim() }));
    const wordsIn = r => words.filter(w => { const x = (w.r[0] + w.r[2]) / 2, y = (w.r[1] + w.r[3]) / 2; return x > r[0] && x < r[2] && y > r[1] && y < r[3]; }).map(w => w.say);
    /* the dark tint of a box: a stronger one for a stronger tint, slate for white and grey */
    const night = (c, more) => { const [h, s, l] = hsl(c); return s < 0.02 || l > 0.985 ? toRgb(0.603, 0.32, 0.172 + more) : toRgb(h, Math.min(s, 0.42), 0.175 + Math.max(0, 0.92 - l) * 0.8 + more); };
    const onPaper = c => Math.abs(c[0] - base.c[0]) + Math.abs(c[1] - base.c[1]) + Math.abs(c[2] - base.c[2]) < 6;

    /* a colour for words or a line that can be seen on everything it crosses; null if there is none */
    const both = (c, under, need) => {
      const [h, s] = hsl(c);
      let best = null, by = need;
      for (let l = 0.3; l < 0.8; l += 0.04) { const t = toRgb(h, s, l), k = least(t, under); if (k > by) { by = k; best = t; } }
      return best;
    };
    const lineOn = (c, under) => {
      /* a faint line on white paper stays a faint line */
      if (contrast(c, base.c) < 1.9 && under.every(u => lum(u) < 0.06)) return [71, 85, 105];
      if (least(c, under) >= 3) return c;
      const dark = under.filter(u => lum(u) < 0.18);
      return dark.length === under.length ? readable(c, under[0], 3.4) : dark.length ? both(c, under, 1.9) || GREY : c;
    };

    shapes.forEach(el => {
      const st = getComputedStyle(el), fill = rgb(st.fill), stroke = rgb(st.stroke), name = el.tagName, op = +st.opacity;
      const fa = fill && name !== 'line' ? fill.a * +st.fillOpacity * op : 0, sw = stroke && stroke.a * +st.strokeOpacity > 0.05 ? parseFloat(st.strokeWidth) : 0;
      let r;
      try { r = area(el); } catch (e) { return; }
      if (name === 'text' || name === 'tspan') {
        if (!fill || name === 'tspan' && !(el.hasAttribute('fill') || el.style.fill)) return;
        const under = ground(r);
        const dark = under.filter(u => lum(u) < 0.18), onDark = dark.length * 2 >= under.length, [, sat, light] = hsl(fill.c);
        const main = onDark ? dark[dark.length >> 1] : under.find(u => lum(u) >= 0.18);
        const now = onDark && sat < 0.5 && light < 0.62 ? (light > 0.38 ? GREY : PALE) : readable(fill.c, main, 5.5);
        setWord(el, st, now, under, main, change);
        return;
      }
      const w = r[2] - r[0], h = r[3] - r[1], mx = (r[0] + r[2]) / 2, my = (r[1] + r[3]) / 2;
      const whole = name === 'rect' && fa > 0.5 && w > W * 0.96 && h > H * 0.9;
      const said = name === 'rect' && fa > 0.02 && !whole ? wordsIn(r) : [], light = fa > 0.02 ? hsl(fill.c)[2] : 0;
      /* data-keep in content/*.py: a drawn tooth or bone with several words on it */
      const thing = el.hasAttribute('data-keep') || said.length === 1 && (THING.test(said[0]) || said[0].length === 1 && lum(fill.c) > 0.97) && !el.getAttribute('rx');
      const edge = sw > 0 && fill && contrast(stroke.c, fill.c) > 1.9;
      const panel = whole || !thing && fa > 0.5 && (name === 'rect' ? said.length && light > 0.76 || isTint(fill.c) && w > W * 0.3 && !edge : onPaper(fill.c) && !edge);
      const veil = !panel && name === 'rect' && fa > 0.02 && fa <= 0.5 && light > 0.76 && (said.length || w > W * 0.2);
      let inner = null;
      if (panel) {
        inner = whole || name !== 'rect' ? NIGHT : night(fill.c, 0);
        change.push([el, 'fill', css(inner)]);
        painted.push({ r, el: name === 'rect' ? null : el, c: inner, a: 1 });
      } else if (veil) {
        change.push([el, 'fill', css(inner = night(fill.c, 0.12))]);
        painted.push({ r, c: inner, a: fa });
      } else if (fa > 0.02 && name !== 'polyline') {
        const under = behind(mx, my), small = w < 22 && h < 22;
        inner = fill.c;
        if (fa > 0.5 && contrast(fill.c, under) < 2.4 && lum(under) < 0.18) {
          /* arrowheads and dots turn light with their lines; a larger dark thing keeps its colour and gets an outline */
          if (small) change.push([el, 'fill', css(inner = readable(fill.c, under, 3.4))]);
          else if (!sw) change.push([el, 'stroke', css(GREY)], [el, 'stroke-width', '1.2']);
        }
        painted.push({ r, el, c: inner, a: Math.min(1, fa) });
      }
      if (sw > 0) {
        const shut = fa > 0.5 && name !== 'polyline', wide = c => { if (sw > 5 && !shut) painted.push({ r: [r[0] - sw, r[1] - sw, r[2] + sw, r[3] + sw], el, c, a: Math.min(1, stroke.a * +st.strokeOpacity * op), line: true }); };
        /* the edge of something light is seen by its colour; everything else must be seen by its line */
        if (shut && !panel && lum(inner) > 0.18) return;
        let under;
        if (panel) under = [inner];
        else if (shut) under = [behind(r[0] - 2, my), inner];
        else { try { under = along(el).map(p => behind(p[0], p[1])); } catch (e) { under = [behind(mx, my)]; } }
        const now = panel && !whole && contrast(stroke.c, base.c) >= 1.9 ? readable(stroke.c, inner, 2.6) : lineOn(stroke.c, under);
        if (now !== stroke.c) change.push([el, 'stroke', css(now)]);
        wide(now);
      }
    });
    svg.querySelectorAll('marker *').forEach(el => {
      const st = getComputedStyle(el), fill = rgb(st.fill), stroke = rgb(st.stroke);
      if (fill && fill.a) change.push([el, 'fill', css(readable(fill.c, NIGHT, 3.6))]);
      if (stroke && stroke.a) change.push([el, 'stroke', css(readable(stroke.c, NIGHT, 3.6))]);
    });
    change.forEach(([el, prop, value]) => el.style.setProperty(prop, value));
    svg.style.background = css(NIGHT);
    svg.dataset.dark = '1';
    return true;
  }
  BdsDiagram.dark = darkDiagram;

  /* A drawing that is shown as it was made: only words that are hard to read are corrected. */
  function asMade(svg) {
    if (!svg || svg.dataset.light || svg.dataset.dark || svg.dataset.made) return;
    svg.dataset.made = '1';
    const first = svg.querySelector('rect'), own = rgb(getComputedStyle(svg).backgroundColor), base = own && own.a > 0.5 ? own : first && rgb(getComputedStyle(first).fill);
    const { painted, area, under } = surface(svg, base ? base.c : NIGHT), change = [];
    svg.querySelectorAll('rect, circle, ellipse, path, polygon, polyline, line, text, tspan').forEach(el => {
      if (el.closest('defs, marker, clipPath, mask, pattern')) return;
      const st = getComputedStyle(el), fill = rgb(st.fill), stroke = rgb(st.stroke), op = +st.opacity, name = el.tagName, fa = fill && name !== 'line' ? fill.a * +st.fillOpacity * op : 0;
      let r;
      try { r = area(el); } catch (e) { return; }
      if (name === 'text' || name === 'tspan') {
        if (!fill || name === 'tspan' && !(el.hasAttribute('fill') || el.style.fill)) return;
        const all = under(r), seen = op * +st.fillOpacity, weak = u => contrast(mix(fill.c, seen, u), u) < 4.5;
        if (stroke && stroke.a > 0.5 && parseFloat(st.strokeWidth) > 1 || all.filter(weak).length < 2) return;
        /* the ground it stands on most */
        const main = all.slice().sort((a, b) => lum(a) - lum(b))[10];
        setWord(el, st, contrast(fill.c, main) < 4.5 ? readable(fill.c, main, 5) : fill.c, all, main, change);
        return;
      }
      if (fa > 0.02) painted.push({ r, el, c: fill.c, a: Math.min(1, fa) });
      const sw = stroke ? parseFloat(st.strokeWidth) : 0, sa = stroke ? stroke.a * +st.strokeOpacity * op : 0;
      if (sw > 5 && sa > 0.05) painted.push({ r: [r[0] - sw, r[1] - sw, r[2] + sw, r[3] + sw], el, c: stroke.c, a: Math.min(1, sa), line: true });
    });
    change.forEach(([el, prop, value]) => el.style.setProperty(prop, value));
  }
  /* The version for the theme that is on. */
  BdsDiagram.suit = svg => { const turned = document.documentElement.dataset.theme === 'light' ? lightDiagram(svg) : darkDiagram(svg); if (!turned) asMade(svg); return turned; };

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
      return { n, el: t, text: t.textContent.trim(), x: Math.min(...xs), y: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) };
    }).filter(t => t.r - t.x > 1);
    const join = (g, t) => Object.assign(g, { x: Math.min(g.x, t.x), y: Math.min(g.y, t.y), r: Math.max(g.r, t.r), b: Math.max(g.b, t.b), text: g.text + ' ' + t.text, words: g.words.concat(t.n), els: g.els.concat(t.el) });
    const alone = t => ({ x: t.x, y: t.y, r: t.r, b: t.b, size: t.b - t.y, text: t.text, words: [t.n], els: [t.el] });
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
    const covers = [], open = (cover, g) => {
      cover.remove();
      covers.splice(covers.indexOf(cover), 1);
      g.els.forEach(e => e.removeAttribute('aria-hidden'));
      tell(covers.length, g.text);
    };
    const ready = (cover, g) => {
      cover.classList.add('cover');
      cover.setAttribute('role', 'button');
      cover.setAttribute('tabindex', '0');
      cover.setAttribute('aria-label', 'Hidden label ' + (covers.length + 1));
      g.els.forEach(e => e.setAttribute('aria-hidden', 'true'));   // covered for a screen reader too
      cover.addEventListener('click', e => { e.stopPropagation(); open(cover, g); });
      cover.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const next = covers[covers.indexOf(cover) + 1] || covers[0]; open(cover, g); if (next && next !== cover) next.focus(); } });
      covers.push(cover);
    };
    labelsOf(drawing, only).forEach(g => {
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      Object.entries({ x: g.x - 4, y: g.y - 1, width: g.r - g.x + 8, height: g.b - g.y + 2, rx: 4 }).forEach(([k, v]) => r.setAttribute(k, v));
      if (drawing.dataset.light) r.classList.add('on-white');
      r.dataset.words = g.words.join(' ');
      drawing.append(r);
      ready(r, g);
    });
    tell(covers.length, '');
    return covers.length;
  };
  /* The labels that are still covered, each as the numbers of its words. */
  BdsDiagram.covered = drawing => [...drawing.querySelectorAll('.cover')].map(c => c.dataset.words.split(' ').map(Number));

  /* ------------------------------ 3. Full screen view with zoom ------------------------------ */

  /* Zooming changes the width of the drawing, so lines and words stay sharp, and moving about is the browser's own scrolling. */
  /* labels: { left: the labels hidden on the page (see covered), or null; closed(left): the same when the view closes }. What is hidden stays hidden. */
  /* others: { can(step), go(step, show(drawing)), closed() }: the drawings before and after this one, for the buttons Previous and Next. */
  BdsDiagram.open = function (title, make, canHide, link, labels, others) {
    const box = document.createElement('dialog'), touch = window.matchMedia('(pointer: coarse)').matches;
    box.className = 'zoom';
    box.id = 'zoomView';
    box.setAttribute('aria-label', title);
    box.innerHTML = `<header><strong></strong><button type="button" class="btn" data-do="close">Close</button></header>
      <div class="zoom-view" tabindex="0" aria-label="The drawing. Arrow keys move it, plus and minus zoom."><div class="zoom-paper"></div></div>
      <footer><span class="zoom-size" role="group" aria-label="Zoom"><button type="button" class="btn" data-do="out" aria-label="Smaller">−</button><button type="button" class="btn" data-do="fit">Fit</button><button type="button" class="btn" data-do="in" aria-label="Larger">+</button></span>
        ${others ? '<span class="zoom-size" role="group" aria-label="Other drawings"><button type="button" class="btn" data-do="before">Previous</button><button type="button" class="btn" data-do="after">Next</button></span>' : ''}${canHide || others ? '<button type="button" class="btn" data-do="hide" aria-pressed="false">Hide labels</button>' : ''}${link ? '<button type="button" class="btn" data-do="topic">Open the topic</button>' : ''}
        <span class="small" role="status">${touch ? 'Drag to move. Pinch or double tap to zoom.' : 'Drag to move. Ctrl and the wheel zoom.'}</span></footer>`;
    box.querySelector('strong').textContent = title;
    document.body.append(box);
    box.showModal();
    CoreEngine.seatToasts();
    const view = box.querySelector('.zoom-view'), paper = box.querySelector('.zoom-paper'), say = box.querySelector('[role=status]'), button = n => box.querySelector(`[data-do=${n}]`);
    let natural = 800, ratio = 0.6, width = 0, fitted = 0, gone = false;

    const draw = (hidden, only) => {
      paper.replaceChildren(make());
      const d = paper.firstElementChild;
      if (d.tagName.toLowerCase() === 'svg') {
        const v = d.viewBox.baseVal;
        if (v && v.width) { natural = v.width; ratio = v.height / v.width; }
        BdsDiagram.suit(d);
      } else {
        const img = d.querySelector('img');
        img.loading = 'eager';
        const size = () => { if (img.naturalWidth) { const first = ratio === 0.6; natural = img.naturalWidth; ratio = img.naturalHeight / img.naturalWidth; if (first) begin(); } };
        if (img.complete) size(); else img.onload = size;
      }
      if (hidden) BdsDiagram.hide(d, (left, text) => { say.textContent = (text ? text + '. ' : '') + (left ? `${left} hidden.` : 'All labels shown.'); }, only);
    };

    /* The whole view, also where the scroll bars of a laptop stand while the drawing is larger: they go when it fits. */
    const whole = () => { const r = view.getBoundingClientRect(); return Math.min(Math.floor(r.width), Math.floor(r.height) / ratio); };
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
    if (others) {
      const ends = () => { button('before').setAttribute('aria-disabled', String(!others.can(-1))); button('after').setAttribute('aria-disabled', String(!others.can(1))); };
      const turn = step => others.go(step, next => {
        if (gone) return;
        ({ title, make, canHide, link } = next);
        box.setAttribute('aria-label', title);
        box.querySelector('strong').textContent = title;
        const on = canHide && button('hide').getAttribute('aria-pressed') === 'true';
        button('hide').hidden = !canHide;
        press(on);
        say.textContent = '';
        natural = 800;
        ratio = 0.6;
        draw(on);
        begin();
        ends();
      });
      button('hide').hidden = !canHide;
      button('before').onclick = () => turn(-1);
      button('after').onclick = () => turn(1);
      box.addEventListener('keydown', e => { if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && isWhole()) { e.preventDefault(); turn(e.key === 'ArrowRight' ? 1 : -1); } });
      ends();
    }
    if (canHide || others) button('hide').onclick = () => {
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
    const watch = new ResizeObserver(turned);   // not the event "resize": the notch may report its new place a moment later
    watch.observe(view, { box: 'border-box' });   // its frame, because the scroll bars of a laptop come and go inside it

    /* The page has other colours now: the drawing follows, and keeps its size and the labels that are covered. */
    box.draw = () => { const on = canHide && button('hide').getAttribute('aria-pressed') === 'true'; draw(on, on ? BdsDiagram.covered(paper) : undefined); };

    /* The Back button of a phone closes the view, not the page. */
    CoreEngine.keepStep({ ...history.state, zoom: true }, undefined, true);
    const clear = () => { if (gone) return false; gone = true; if (labels) labels.closed(button('hide').getAttribute('aria-pressed') === 'true' ? BdsDiagram.covered(paper) : null); window.removeEventListener('popstate', back); watch.disconnect(); if (box.open) box.close(); box.remove(); if (others) others.closed(); return true; };
    const back = () => clear();
    window.addEventListener('popstate', back);
    const close = then => {
      if (!clear()) return;
      if (!(history.state && history.state.zoom)) return void (then && then());   // another page has been opened meanwhile: there is nothing to go back to
      if (then) window.addEventListener('popstate', () => setTimeout(then), { once: true });
      history.back();
    };
    box.addEventListener('close', () => close());
    if (link) button('topic').onclick = () => close(() => { window.location.hash = link; });
  };
})();
