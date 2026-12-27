# -*- coding: utf-8 -*-
"""The Markdown of the content files as HTML. One formatter for the page and the print edition of every subject.

Marks it knows: ## to ###### headings, a line that is only **bold** (a small heading), - * and numbered lists
(nested by indentation), | tables |, > quotes, ``` text boxes, $$ formulas $$, **bold**, *italic*, `code`,
<br>, <sub> and <sup>. Everything else is text: a "<" stays a "<".

A box of quotes holds definitions nearly always, and looks the same in every subject: see "quotes" below.
"""

import html
import re

from topic_content import CITE_OFF, CITE_ON

_UNITS = r"weeks?|days?|hours?|mins?|months?|years?|mg|mL|mmol|mEq|mmHg|cm|mm|kg|gm"
_SPACING = (
    (re.compile(r"(?<![\w<>\-=(])([<>=\u2264\u2265])(\d)"), r"\1 \2"),
    (re.compile(r"(\d)(%s)\b" % _UNITS), r"\1 \2"),
)
_CHEMISTRY = (
    (re.compile(r"\bHbA1c\b", re.I), "HbA<sub>1c</sub>"),
    (re.compile(r"\b(Fi|Pa|PaC|Sp|C)?O_?2\b"), r"\1O<sub>2</sub>"),
    (re.compile(r"\bH_?2O\b"), "H<sub>2</sub>O"),
    (re.compile(r"\bNa\^\+"), "Na\u207a"), (re.compile(r"\bK\^\+"), "K\u207a"), (re.compile(r"\bCa\^2\+"), "Ca\u00b2\u207a"),
)

_TYPED = ((" <-> ", " \u2194 "), (" -> ", " \u2192 "), (">=", "\u2265"), ("<=", "\u2264"), ("+/-", "\u00b1"))
_POWER = re.compile(r"(?<=[\w)])\^(-?\d+(?:\.\d+)?)(?![\w^])")
_PAGES = re.compile(r"(?:\b[A-Z][A-Z\d]{2,4},?\u00a0)?\bp\d+-\d+")
_RAISED = str.maketrans("0123456789-.", "\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079\u207b\u00b7")


def signs(text):
    """Typed arrows, signs and powers (10^8) as real ones."""
    for typed, sign in _TYPED:
        text = text.replace(typed, sign)
    return _POWER.sub(lambda m: m.group(1).translate(_RAISED), text)


def clean(text):
    """Small corrections of the plain text: signs, and a space between a number and its unit."""
    text = signs(html.unescape(str(text)))
    for rx, to in _SPACING:
        text = rx.sub(to, text)
    return text


def _escape(text):
    text = html.escape(html.unescape(text), quote=False)
    return re.sub(r"&lt;(/?(?:sub|sup)|br ?/?)&gt;", r"<\1>", text)


def reference(text):
    """A book reference in its short form, TPR p49: "TPR Reference" is its name in the list of books only. A page is never torn from its book at the end of a line."""
    text = re.sub(r"\b([A-Z][A-Z\d]{2,4}) Reference\b", r"\1", text)
    text = re.sub(r"\b([A-Z][A-Z\d]{2,4}), (?=p\d)", r"\1 ", text)
    text = re.sub(r"\b([A-Z][A-Z\d]{2,4},?) (?=[A-Z][A-Z\d]{2,4}\b)", "\\1\u00a0", text)
    return re.sub(r"(?<!\d,) (?=p\d)", "\u00a0", text)


def _cite(m):
    """A marked reference as HTML. Pages from one to another stay on one line: a browser may end a line after their hyphen."""
    return '<span class="cite">%s</span>' % _PAGES.sub(r"<nobr>\g<0></nobr>", reference(m.group(1)))


def inline(text):
    """Marks inside one line. Code first, so marks such as `***` inside it stay as written."""
    codes = []
    out = re.sub(r"`([^`]+)`", lambda m: "\ue000%d\ue001" % (codes.append(m.group(1)) or len(codes) - 1), clean(text))
    out = _escape(out)
    for rx, to in _CHEMISTRY:
        out = rx.sub(to, out)
    out = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", out).replace("**", "")
    whole = lambda s: s.count("<strong>") == s.count("</strong>") and s.find("</strong>") >= s.find("<strong>")
    out = re.sub(r"(?<![*\w])\*([^*\s](?:[^*]*[^*\s])?)\*(?![*\w])", lambda m: "<em>%s</em>" % m.group(1) if whole(m.group(1)) else m.group(1), out)
    out = re.sub("%s([^%s]*)%s" % (CITE_ON, CITE_OFF, CITE_OFF), _cite, out)
    out = re.sub(r"\b[A-Z][A-Z\d]{2,4} Reference,? p\d", lambda m: reference(m.group()), out)  # in a sentence or a title: "same wording in TP2 p27"
    return re.sub("\ue000(\\d+)\ue001", lambda m: "<code>%s</code>" % html.escape(html.unescape(codes[int(m.group(1))]), quote=False), out)


def text_box(code):
    """A box drawn with lines: bold marks become HTML, and the cell keeps its width so the lines still meet."""
    def cell(part, last):
        marks = part.count("**")
        part = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", part).replace("**", "")
        return part + ("" if last or not marks else " " * (2 * marks - (part[-1:] != " ")))
    rows = [line.split("\u2502") for line in html.escape(html.unescape(code), quote=False).split("\n")]
    return "\n".join("\u2502".join(cell(c, i == len(r) - 1) for i, c in enumerate(r)) for r in rows)


def _cells(row):
    return [c.strip().replace("\\|", "|") for c in re.split(r"(?<!\\)\|", row.strip().strip("|"))]


def table(headers, rows):
    """A table. Its frame scrolls sideways on a narrow screen."""
    line = lambda cells, tag: "<tr>" + "".join("<%s>%s</%s>" % (tag, inline(c), tag) for c in cells) + "</tr>"
    head = "<thead>%s</thead>" % line(headers, "th") if any(str(h).strip() for h in headers) else ""
    return '<div class="table"><table>%s<tbody>%s</tbody></table></div>' % (head, "".join(line(r, "td") for r in rows))


# ---------------------------------------------------------------- quotes

# One box, one look, however the content file writes it:
#   > **Denture:** "An artificial substitute ..." (TPR p55)       the name in the quote
#   **Denture** (TPR p55)                                         the name above it: goes into the box, and boxes that follow each other this way are one
#   > "An artificial substitute ..."
# The name has a line of its own. The book page stands at the end, once. A second wording under the same name follows without the name.
# A box with one name, right below a title or heading that says this name, shows it no second time.

_REF = re.compile("\\s*%s([^%s]*)%s" % (CITE_ON, CITE_OFF, CITE_OFF))
_BOOK = re.compile(r"\b[A-Z][A-Z\d]{2,4}\b")
_NAME = re.compile(r"\*\*([^*]+?):?\*\*:?((?:%s)?)" % _REF.pattern.replace("(", "(?:"))  # a line that holds nothing else
_REMARK = re.compile(r"\*?\(((?:[A-Z][A-Z\d]{2,4}(?: Reference)?,? )*p\d+(?:-\d+)?(?:, p\d+)?)[;,.] ([^()]+)\)\*?")  # (TOM p385, spelling as printed)
_PLACE = re.compile(r"([A-Z][A-Z\d]{2,4})(?: Reference)?(,? p\d[\d-]*)?")  # a name that is only the book: TOM Reference, TOM p385
_SOURCES = re.compile(r"\s*\(((?:[A-Z][A-Z\d]{2,4}(?: Reference)?(?:, (?=[A-Z])|(?=\))))+)\)$")  # behind a name: (TPR, GPT8)
_NAMED = re.compile(r"\*\*([^*]+?)\s*:\s*\*\*\s*(\S.*)")
_NAMED_AFTER = re.compile(r"\*\*([^*]+\*\*(?:\s*\([^()]*\)|%s)?)\s*:\s+(\S.*)" % _REF.pattern.replace("(", "(?:"))  # **Nanotechnology** (US government): "..."
# A heading right above the box that only says once more what the title of the section says: "Definitions (TOM Reference)" under "Definitions"
_AGAIN = re.compile(r"(?:\W|\b(?:formal|verbatim|exact|quoted?|word|for|as|given|printed|the|in|text|lines|key|statements?|definitions?|descriptions?|terminology|terms?|[A-Z][A-Z\d]{2,4} Reference)\b)+", re.I)
_DEFINES = re.compile(r"\bdefin|\bterm(?:s|inology)?\b|\bkey statements?\b|\bverbatim\b", re.I)
_BY = re.compile("(?<=[\"\u201d]) ([-\u2013] [^\\s<]+)")  # "..." - GPT: the dash stays with the word after it. A hard space would not hold them: a line may end between a hyphen and any space


def _named(line):
    """[name, text] of a quote that begins with a name in bold and a colon; the name is empty when there is none."""
    m = _NAMED.fullmatch(line) or _NAMED_AFTER.fullmatch(line)
    return [m.group(1).replace("**", ""), m.group(2)] if m else ["", line]


def _books(text):
    """The books that the references of a text name."""
    return set(_BOOK.findall(" ".join(_REF.findall(text))))


def _says(text, ref):
    """True when the text names every book of this reference. GPT8, the glossary, may stand in its words."""
    return all(b in _books(text) or b.startswith("GPT") and re.search(r"\b%s\b" % b, text) for b in _BOOK.findall(ref))


def _refer(texts, ref, heading=False):
    """The reference that stood beside the name or in the heading, given to the texts below it: its book to a text that has only a page (p71), and every part of it whose
    book the text does not name. That of a heading only to a text that names no book: the others come from where they say."""
    books, out = _BOOK.findall(ref), []
    for text in texts:
        if len(books) == 1:
            text = re.sub("%s(?=p\\d)" % CITE_ON, "%s%s " % (CITE_ON, books[0]), text)
        said, named = " ".join(_REF.findall(text)), _books(text)
        more = [part for part in re.split(r";\s*", ref) if part and part not in said and not (named if heading else named & set(_BOOK.findall(part)))]
        if more:
            text = re.sub("%s\\s*%s" % (CITE_OFF, CITE_ON), "; ", text + " " + CITE_ON + "; ".join(more) + CITE_OFF)
        out.append(text)
    return out


def _entries(lines, out=()):
    """The paragraphs of a box as [[name, texts]], after those it has already. What follows under the same name belongs to it."""
    out = list(out)
    for line in lines:
        name, text = _named(line)
        text = _refer([text], "; ".join(_REF.findall(name)))[0]
        name = _REF.sub("", name).strip()
        m = _PLACE.fullmatch(name)
        if m and m.group(2):
            name, text = "", _refer([text], name)[0]
        elif m and m.group(1) in _books(text):
            name = ""  # only the book, and the reference says that
        m = _SOURCES.search(name)
        if m and _says(text, m.group(1)):
            name = name[:m.start()]
        if name:
            text = re.sub(r"^[a-z](?=[a-z]*[\s,-])", lambda m: m.group().upper(), text)
        if name and out and fold(out[-1][0]) == fold(name):
            out[-1][1].append(text)
        else:
            out.append([name, [text]])
    return out


def fold(name):
    return re.sub(r"\W+", "", name).lower()


def _said(name, above):
    """True when what stands above a box says its whole name: "Carbuncle" below "B. Carbuncle (a cluster of boils)"."""
    main = lambda s: fold(re.sub(r"^\W*(?:[A-Z]|\d+)\.\s|\([^()]*\)", "", s))
    return bool(name) and main(name) == main(above) and set(re.findall(r"\w+", name.lower())) <= set(re.findall(r"\w+", above.lower()))


def quotes(entries):
    """A box: each name with what is said of it in paragraphs of its own. The page draws a line above each but the first and those with the class "more"."""
    rows = []
    for name, texts in entries:
        for n, text in enumerate(texts):
            rows.append("<p%s>%s%s</p>" % (' class="more"' if n else "", '<strong class="name">%s</strong> ' % inline(name) if name and not n else "", _BY.sub(r' <span class="by">\1</span>', inline(text))))
    return "<blockquote>%s</blockquote>" % "".join(rows)


def block(text, title=""):
    """A whole section as HTML. `title` is what stands above it; a first heading that only says it once more is left out, its book page stays."""
    kept = []

    def keep(made):
        kept.append(made)
        return "\n\ue002%d\ue003\n" % (len(kept) - 1)

    text = re.sub(r"```(?:[a-zA-Z0-9_\-]+\n)?\n?([\s\S]*?)```", lambda m: keep("<pre>%s</pre>" % text_box(m.group(1).strip("\n").rstrip())), text)
    text = re.sub(r"\$\$([\s\S]*?)\$\$", lambda m: keep('<p class="formula">%s</p>' % inline(m.group(1).strip())), text)
    out, lists, rows, quote = [], [], [], []
    above = [0, "", ""]  # a name or a heading that may belong to the box below it: its place in `out`, the name, the reference
    again = None  # the first heading, if it only repeats the title, and what stays of it

    def close_lists(depth=0):
        while len(lists) > depth:
            out.append("</li></%s>" % lists.pop()[1])

    def close_table():
        if rows:
            ruled = len(rows) > 1 and re.fullmatch(r"[\s|:\-]+", rows[1])
            out.append(table(_cells(rows[0]), [_cells(r) for r in rows[2:]]) if ruled else table([], [_cells(r) for r in rows]))
            rows.clear()

    def close_quote():
        lines = [_REMARK.sub(r"%s\1%s (\2)" % (CITE_ON, CITE_OFF), q) for q in quote if q]
        quote.clear()
        if not lines:
            return
        place, name, ref = above
        above[:] = 0, "", ""
        if place and place == len(out):
            first = next((n for n, q in enumerate(lines) if _named(q)[0]), len(lines))  # the quotes before the next name
            if name and first:
                out.pop()
                lines[:first] = ["**%s:** %s" % (name, q) for q in _refer(lines[:first], ref)]
                if out and isinstance(out[-1], list):  # name, quote, name, quote: one box
                    out[-1] = _entries(lines, out[-1])
                    return
            elif not name and _says(" ".join(_refer(lines, ref, True)), ref):
                out.pop()
                lines = _refer(lines, ref, True)
        out.append(_entries(lines))

    for raw in text.split("\n"):
        line = raw.strip()
        if line.startswith("|") and line.endswith("|") and len(line) > 1:
            close_lists()
            close_quote()
            rows.append(line)
            continue
        close_table()
        if line.startswith(">"):
            close_lists()
            quote.append(line.lstrip("> ").strip())
            continue
        if not line:
            continue
        close_quote()
        m = re.match(r"\ue002(\d+)\ue003$", line)
        if m:
            close_lists()
            out.append(kept[int(m.group(1))])
            continue
        m = re.match(r"(#{1,6})\s+(.+?)\s*#*$", line)
        if m:
            close_lists()
            level = 3 if len(m.group(1)) < 4 else 4
            out.append("<h%d>%s</h%d>" % (level, inline(re.sub(r":$", "", m.group(2))), level))
            if len(out) == 1:
                words, page = _REF.sub("", m.group(2)), "; ".join(_REF.findall(m.group(2)))
                if _DEFINES.search(title) and _AGAIN.fullmatch(words):
                    above[:] = 1, "", page
                if fold(words) == fold(title):
                    again = out[0], "<p>%s</p>" % inline(CITE_ON + page + CITE_OFF) if page else ""
            continue
        m = re.match(r"(?:([-*+\u2022])|(\d{1,3})[.)])\s+(.*)$", line)
        if m:
            indent = len(raw.expandtabs(4)) - len(raw.expandtabs(4).lstrip())
            tag = "ul" if m.group(1) else "ol"
            while lists and lists[-1][0] > indent + 1:
                out.append("</li></%s>" % lists.pop()[1])
            if lists and lists[-1][0] >= indent - 1 and lists[-1][1] == tag:
                out.append("</li>")
            else:
                if lists and lists[-1][0] >= indent - 1:
                    out.append("</li></%s>" % lists.pop()[1])
                start = ' start="%s"' % m.group(2) if tag == "ol" and m.group(2) != "1" else ""
                out.append("<%s%s>" % (tag, start))
                lists.append((indent, tag))
            out.append("<li>" + inline(m.group(3)))
            continue
        if lists and raw[:1] in " \t" and len(raw) - len(raw.lstrip()) > lists[-1][0]:
            out.append("<br>" + inline(line))  # a second line of the same point
            continue
        close_lists()
        m = re.match(r"\*\*([^*]+?)(:?)\*\*(:?)$", line)
        if m and len(line) < 110:
            out.append("<h4>%s</h4>" % inline(m.group(1)))
        elif not re.fullmatch(r"[-*_]{3,}", line):
            out.append("<p>%s</p>" % inline(line))
        m = _NAME.fullmatch(line)
        if m:
            above[:] = len(out), m.group(1), "; ".join(_REF.findall(m.group(2)))
    close_table()
    close_quote()
    close_lists()
    if again and out[0] == again[0]:
        out[0] = again[1]
    for n, box in enumerate(out):
        if isinstance(box, list) and len(box) == 1:
            before = title if not any(out[:n]) else out[n - 1]
            if isinstance(before, str) and (before is title or re.match("<h[34]>", before)) and _said(box[0][0], plain(before)):
                box[0][0] = ""
    return "".join(quotes(x) if isinstance(x, list) else x for x in out)


def plain(made):
    """The text of finished HTML, without book references: for counting words and for search."""
    return html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r'<span class="cite">.*?</span>', "", made)))
