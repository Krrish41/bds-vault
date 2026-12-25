# -*- coding: utf-8 -*-
"""The Markdown of the content files as HTML. One formatter for the page and the print edition of every subject.

Marks it knows: ## to ###### headings, a line that is only **bold** (a small heading), - * and numbered lists
(nested by indentation), | tables |, > quotes, ``` text boxes, $$ formulas $$, **bold**, *italic*, `code`,
<br>, <sub> and <sup>. Everything else is text: a "<" stays a "<".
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
    out = re.sub("%s([^%s]*)%s" % (CITE_ON, CITE_OFF, CITE_OFF), r'<span class="cite">\1</span>', out)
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


def block(text):
    """A whole section as HTML."""
    kept = []

    def keep(made):
        kept.append(made)
        return "\n\ue002%d\ue003\n" % (len(kept) - 1)

    text = re.sub(r"```(?:[a-zA-Z0-9_\-]+\n)?\n?([\s\S]*?)```", lambda m: keep("<pre>%s</pre>" % text_box(m.group(1).strip("\n").rstrip())), text)
    text = re.sub(r"\$\$([\s\S]*?)\$\$", lambda m: keep('<p class="formula">%s</p>' % inline(m.group(1).strip())), text)
    out, lists, rows, quote = [], [], [], []

    def close_lists(depth=0):
        while len(lists) > depth:
            out.append("</li></%s>" % lists.pop()[1])

    def close_table():
        if rows:
            ruled = len(rows) > 1 and re.fullmatch(r"[\s|:\-]+", rows[1])
            out.append(table(_cells(rows[0]), [_cells(r) for r in rows[2:]]) if ruled else table([], [_cells(r) for r in rows]))
            rows.clear()

    def close_quote():
        if quote:
            out.append("<blockquote>%s</blockquote>" % "".join("<p>%s</p>" % inline(q) for q in quote if q))
            quote.clear()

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
    close_table()
    close_quote()
    close_lists()
    return "".join(out)


def plain(made):
    """The text of finished HTML, without book references: for counting words and for search."""
    return html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r'<span class="cite">.*?</span>', "", made)))
