# -*- coding: utf-8 -*-
"""The Markdown edition and the page the Master Notes PDF is printed from. Called by Portal.build() in portal_build.py.

Both take the same topics as the website, so all three always hold the same text. finish_pdf() adds what the
browser cannot: page numbers in the contents, bookmarks and a file a third of the size.
"""

import base64
import html
import os
import re
from urllib.parse import quote

from topic_content import CITE_OFF, CITE_ON

CORE_DIR = os.path.dirname(os.path.abspath(__file__))


def _refs(text):
    """Marked book references as they are usually written: (TPR p49)."""
    return re.sub("%s([^%s]*)%s" % (CITE_ON, CITE_OFF, CITE_OFF), r"(\1)", text)


def question_lists(q):
    """[(name, questions)] of a topic's likely exam questions."""
    return [(name, q[k]) for k, name in (("long", "Long answers, 15 marks"), ("short", "Short notes, 5 marks"), ("brief", "Brief answers, 2 marks")) if q.get(k)]


# ---------------------------------------------------------------- Markdown


def topic_markdown(t, level=2):
    """One sorted topic as Markdown lines. `level` is the heading level of its title; the PDF of a single chapter uses another one."""
    big, small = "#" * level, "#" * (level + 1)
    out = [f"{big} {t['title']}", "", f"*{t['category']}*"]
    if t["ask"]:
        out += ["", f"**Exam question:** {t['ask']}"]
    if t["lead"]:
        out += ["", f"> **Key point:** {t['lead']}"]
    if t["questions"]:
        out += ["", f"{small} Likely questions", ""]
        if t["questions"].get("note"):
            out += [t["questions"]["note"], ""]
        for name, qs in question_lists(t["questions"]):
            out += [f"**{name}**", ""] + [f"{n}. {q}" for n, q in enumerate(qs, 1)] + [""]
    for s in t["sections"]:
        out += ["", f"{small} {s['title']}", "", s["content"].strip()]
    for c in t["tables"]:
        out += ["", f"{small} {c['title']}", "", "| " + " | ".join(c["headers"]) + " |", "|" + " --- |" * len(c["headers"])]
        out += ["| " + " | ".join(c.replace("|", "\\|") if "\\|" not in c else c for c in row) + " |" for row in c["rows"]]
    if t["simple"]:
        out += ["", f"{small} In simple words", "", t["simple"]["text"]]
    if t["points"]:
        out += ["", f"{small} Remember", ""] + [f"- {k}" for k in t["points"]]
    if t["draw"]:
        out += ["", f"{small} Draw this", "", t["draw"]]
    if t["viva"]:
        out += ["", f"{small} Viva questions", ""] + [f"- **{q}**" + (f" {a}" if a else "") for q, a in t["viva"]]
    if t["quick"]:
        out += ["", f"{small} Quick viva points", "", t["quick"]]
    return [_refs(line) for line in out]


def markdown(portal, topics):
    out = [f"# {portal.t['name']}: Master Notes", "", portal.markdown_header(), "## Contents", ""]
    out += [f"{i}. [{t['title']}](#{t['id']})" for i, t in enumerate(topics, 1)]
    for t in topics:
        out += ["", "---", "", f"<a id='{t['id']}'></a>"] + topic_markdown(t)
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out)) + "\n"


# ---------------------------------------------------------- the printed page

CSS = """
@page { size: A4; margin: 17mm 16mm 19mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; width: 178mm; font: 9.6pt/1.55 Jakarta, 'Plus Jakarta Sans', 'Segoe UI', sans-serif; color: #1e2523; background: #fff; }
h1, h2, h3, h4, h5, h6 { font-family: Newsreader, Georgia, serif; font-weight: 600; color: #171c1a; line-height: 1.2; break-after: avoid; }
p { margin: 1.6mm 0; orphans: 3; widows: 3; }
p:has(+ ul), p:has(+ ol), p:has(+ table), p:has(+ .table), p:has(+ blockquote) { break-after: avoid; }
a { color: inherit; }
strong { font-weight: 700; color: #171c1a; }

.cover { padding: 12mm 0 0; font-size: 10.5pt; }
.cover > svg { display: block; width: 24mm; height: 24mm; }
.cover h1 { margin: 9mm 0 1mm; font-size: 32pt; }
.cover .year { margin: 0 0 6mm; font-size: 12pt; color: #58635f; }
.cover p { max-width: 150mm; }
.cover h2 { margin: 10mm 0 2mm; font-size: 14pt; }
.cover ul { margin-bottom: 10mm; }
.cover li { margin-bottom: 1.6mm; }
.cover small { font-size: 8.6pt; color: #58635f; }
.cover a { color: INK; }

.contents { break-before: page; }
.contents h2 { font-size: 22pt; margin: 0 0 5mm; }
.contents h3 { font: 700 9.6pt/1.3 Jakarta, 'Segoe UI', sans-serif; color: INK; margin: 5mm 0 1mm; }
.contents a { display: grid; grid-template-columns: 9mm 1fr 14mm; font-size: 9pt; line-height: 1.35; padding: .7mm 0; text-decoration: none; break-inside: avoid; }
.contents a span:first-child { color: #58635f; }

.topic { break-before: page; }
.topic > header { border-bottom: 1.2pt solid INK; padding-bottom: 2.6mm; margin-bottom: 4mm; }
.topic > header p { margin: 0 0 1mm; font-size: 8.6pt; font-weight: 600; color: INK; }
.topic > header h1 { font-size: 20pt; margin: 0; }
h2.part { font-size: 13.5pt; margin: 7mm 0 2mm; padding-top: 3mm; border-top: .6pt solid #cfd6d3; }
.topic h3, .topic h4, .topic h5, .topic h6 { font-size: 10.8pt; margin: 4mm 0 1.4mm; }
.lead { font-size: 10pt; margin: 0 0 4mm; }
.lead b { color: INK; }

ul, ol { margin: 1.4mm 0 2.4mm; padding-left: 5.4mm; }
li > ul, li > ol { break-before: avoid; }
li { margin-bottom: .9mm; }
table { width: 100%; border-collapse: collapse; margin: 3mm 0 4mm; font-size: 8.7pt; line-height: 1.42; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th, td { text-align: left; vertical-align: top; padding: 1.5mm 2.2mm; border-bottom: .6pt solid #d8dedb; }
th { font-weight: 700; color: #171c1a; border-bottom: 1pt solid #7d8985; background: #f1f4f2; }
table.keep, .keep { break-inside: avoid; }
table.tight th, table.tight td { padding: 1.2mm 1.3mm; hyphens: auto; overflow-wrap: anywhere; }
code { font: inherit; }
pre { font: 7.6pt/1.4 Consolas, 'Courier New', monospace; white-space: pre; background: #f5f7f6; border: .6pt solid #d8dedb;
      border-radius: 2mm; padding: 3mm 4mm; margin: 3mm 0; break-inside: avoid; }
.formula { font-family: Newsreader, Georgia, serif; font-size: 11pt; margin: 3mm 0; }
.cite { font-size: 7.4pt; color: #6a7571; }
.asked { font-size: 9pt; }
.asked .kind { font-weight: 700; margin: 2mm 0 .6mm; break-after: avoid; }
.asked ol { margin-top: 0; }
blockquote { background: #f3f6f4; border-radius: 1.6mm; padding: 0 3.4mm; margin: 2mm 0; }
blockquote p { margin: 0; padding: 2.4mm 0; break-inside: avoid; }
blockquote p + p { border-top: .6pt solid #cfd6d3; }
blockquote p + .more { padding-top: 0; border-top: 0; }
.name { display: block; }
.by { white-space: nowrap; }
img, svg, table { max-width: 100%; }
.table { margin: 0; }

figure { margin: 4mm auto; max-width: 165mm; break-inside: avoid; text-align: center; }
figure svg { width: 100% !important; height: auto; max-height: 205mm; margin: 0 !important; border: 0 !important; border-radius: 0 !important; }
figure .frame { border: .6pt solid #cfd6d3; border-radius: 2mm; overflow: hidden; line-height: 0; }
figure img { max-width: 100%; max-height: 150mm; }
figcaption { font-size: 8.4pt; color: #58635f; margin-top: 1.4mm; line-height: 1.4; }

.viva { list-style: none; padding: 0; columns: 2; column-gap: 8mm; font-size: 8.9pt; line-height: 1.45; }
.viva li { margin: 0 0 1.9mm; break-inside: avoid; }
.viva strong { display: block; }
.quick { font-size: 9pt; }
"""


def _font(name, family, weight):
    with open(os.path.join(CORE_DIR, name), "rb") as f:
        data = base64.b64encode(f.read()).decode()
    return f"@font-face {{ font-family: {family}; font-weight: {weight}; src: url(data:font/woff2;base64,{data}) format('woff2'); }}\n"


def print_html(portal, topics):
    """The pages of the PDF. The topics are the finished ones of the website, already HTML."""
    plain = lambda s: html.escape(html.unescape(str(s)))
    films = " data-films" if portal.t.get("films") else ""
    out = [f'<!DOCTYPE html><html lang="en"{films}><head><meta charset="UTF-8"><title>{plain(portal.t["name"])}: Master Notes</title><style>',
           _font("jakarta.woff2", "Jakarta", "200 800"), _font("newsreader-600.woff2", "Newsreader", "600"),
           CSS.replace("INK", portal.t["accentInkLight"]), "</style></head><body>", portal.print_cover(len(topics)),
           '<nav class="contents"><h2>Contents</h2>']
    last = None
    for i, t in enumerate(topics, 1):
        if t["category"] != last:
            last = t["category"]
            out.append(f"<h3>{plain(last)}</h3>")
        out.append(f'<a href="#{t["id"]}"><span>{i}</span><span>{plain(t["title"])}</span><span></span></a>')
    out.append("</nav>")

    for i, t in enumerate(topics, 1):
        out.append(f'<article class="topic" id="{t["id"]}"><header><p>{i}. {plain(t["category"])}</p><h1>{plain(t["title"])}</h1></header>')
        if t.get("ask"):
            out.append(f'<p class="lead"><b>Exam question.</b> {t["ask"]}</p>')
        if t.get("lead"):
            out.append(f'<p class="lead"><b>Key point.</b> {t["lead"]}</p>')
        if t.get("questions"):
            q = t["questions"]
            out.append('<section class="asked"><h2 class="part">Likely questions</h2>' + (f"<p>{q['note']}</p>" if q.get("note") else ""))
            out += [f"<p class='kind'>{name}</p><ol>" + "".join(f"<li>{x}</li>" for x in qs) + "</ol>" for name, qs in question_lists(q)]
            out.append("</section>")
        out += [f'<h2 class="part">{s["title"]}</h2>{s["html"]}' for s in t.get("sections", [])]
        out += [f'<h2 class="part">{c["title"]}</h2>{c["html"]}' for c in t.get("tables", [])]
        if t.get("simple"):
            out.append(f'<div class="keep"><h2 class="part">In simple words</h2>{t["simple"]["html"]}</div>')
        if t.get("points"):
            out.append('<h2 class="part">Remember</h2><ul>' + "".join(f"<li>{k}</li>" for k in t["points"]) + "</ul>")
        drawings = [(f'<div class="frame">{t["svg"]}</div>', "")] if t.get("svg") and not t.get("map") else []
        for d in t.get("pictures") or []:
            if d.get("svg"):
                drawings.append((f'<div class="frame">{d["svg"]}</div>', ""))
                continue
            path = "file:///" + quote(os.path.join(portal.base_dir, d["src"]).replace(os.sep, "/"), safe="/:")
            drawings.append((f'<div class="frame"><img src="{path}" alt=""></div>', d["title"]))
        if drawings or t.get("draw"):
            out.append('<h2 class="part">Draw this</h2>' + t.get("draw", ""))
            out += [f"<figure>{d}{f'<figcaption>{plain(c)}</figcaption>' if c else ''}</figure>" for d, c in drawings]
        if t.get("viva"):
            out.append('<h2 class="part">Viva questions</h2><ul class="viva">' + "".join(f"<li><strong>{v['q']}</strong>{v['a']}</li>" for v in t["viva"]) + "</ul>")
        if t.get("quick"):
            out.append('<h2 class="part">Quick viva points</h2><div class="quick">' + t["quick"] + "</div>")
        out.append("</article>")

    # Paper is white: every drawing in its light version, with the website's own code.
    with open(os.path.join(CORE_DIR, "diagrams.js"), encoding="utf-8") as f:
        light = f.read()
    out.append("<script>" + light + """
document.documentElement.dataset.theme = 'light';
document.querySelectorAll('figure svg').forEach(s => BdsDiagram.suit(s));
document.querySelectorAll('table').forEach(t => {
  const room = t.closest('.table').clientWidth;
  for (let size = 8.4; t.offsetWidth > room + 1 && size >= 5.6; size -= .4) { t.style.fontSize = size + 'pt'; t.classList.add('tight'); }
  if (t.offsetHeight < 380) t.classList.add('keep');
});
// one thing wider than the paper makes the browser print the whole book smaller
document.querySelectorAll('pre').forEach(p => { for (let size = 7.4; p.scrollWidth > p.clientWidth && size >= 5; size -= .2) p.style.fontSize = size + 'pt'; });
</script></body></html>""")
    return "\n".join(out)


# ---------------------------------------------------------- after printing


def finish_pdf(raw, final, topics, footer):
    """Page numbers in the contents, bookmarks, a footer on every page, unused data removed."""
    import pymupdf

    doc = pymupdf.open(raw)
    names = doc.resolve_names()
    target = lambda l: l["page"] + 1 if l["kind"] == pymupdf.LINK_GOTO else names.get(l.get("nameddest") or l.get("name"), {}).get("page", -1) + 1
    marks, at, first, last = [], 0, None, None
    for number in range(1, doc.page_count):
        page = doc[number]
        rows = []
        for l in sorted((l for l in page.get_links() if l["kind"] in (pymupdf.LINK_GOTO, pymupdf.LINK_NAMED)), key=lambda l: l["from"].y0):
            if rows and abs(rows[-1]["from"].y0 - l["from"].y0) < 2:
                rows[-1]["from"] |= l["from"]
            else:
                rows.append(l)
        for l in rows[:len(topics) - at]:
            to, box, t = target(l), l["from"], topics[at]
            first = first or number + 1
            label = str(to)
            page.insert_text((page.rect.width - 46 - pymupdf.get_text_length(label, "helv", 8.5), box.y0 + 9.6), label,
                             fontname="helv", fontsize=8.5, color=(.35, .39, .37))
            if t["category"] != last:
                last = t["category"]
                marks.append([1, html.unescape(last), to])
            marks.append([2, html.unescape(t["title"]), to])
            at += 1
        if at == len(topics):
            break
    if at != len(topics) or any(m[2] < 1 for m in marks):
        raise RuntimeError(f"contents page: {at} of {len(topics)} topics found")
    doc.set_toc([[1, "Contents", first]] + marks, collapse=1)
    grey = (.35, .39, .37)
    for number in range(1, doc.page_count):
        page = doc[number]
        w, h = page.rect.width, page.rect.height
        page.insert_text((46, h - 26), footer, fontname="helv", fontsize=7.6, color=grey)
        label = str(number + 1)
        page.insert_text((w - 46 - pymupdf.get_text_length(label, "helv", 7.6), h - 26), label, fontname="helv", fontsize=7.6, color=grey)
    if any(page.get_images() for page in doc):  # slow, and takes 4 MB of memory a page: only for books with photographs
        ramps = {page.xref: doc.xref_get_key(page.xref, "Resources/Pattern") for page in doc}
        doc.rewrite_images(dpi_threshold=260, dpi_target=220, quality=82)
        for xref, (kind, value) in ramps.items():  # the line above loses colour ramps; put them back
            if kind != "null" and doc.xref_get_key(xref, "Resources/Pattern")[0] == "null":
                doc.xref_set_key(xref, "Resources/Pattern", value)
    # no dates and no random number in the file: the same notes give the same bytes, so git never keeps a second copy of them
    doc.set_metadata({**doc.metadata, "creator": "BDS Clinical Vault", "producer": None, "creationDate": None, "modDate": None})
    doc.xref_set_key(-1, "ID", "null")
    doc.save(final, garbage=4, deflate=True, deflate_fonts=True, use_objstms=1, no_new_id=True)
    pages = doc.page_count
    doc.close()
    return pages
