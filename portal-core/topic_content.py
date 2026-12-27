# -*- coding: utf-8 -*-
"""Sorts one topic of the content files into the parts the page and the print edition show.

The content files were written over time and name the same things differently ("High-Yield
Viva Pearls", "Rapid-Fire One-Liners", "Must-Draw Diagram: ..."). Nothing is rewritten
here and nothing is left out: each part of a topic goes to one place, once.

    answer      the sections of the written answer, without the parts below
    questions   likely exam questions: long (15 marks), short (5), brief (2), and a note on where they come from
    quick       one-line viva points
    draw        what to draw in the exam

Book references such as (TPR p49; TP2 p253) are marked with CITE_ON and CITE_OFF, so the
page can show them small, hide them on request, and the Voice Walk can skip them.
"""

import re

CITE_ON, CITE_OFF = "\ue010", "\ue011"

# --------------------------------------------------------------------- book references

# Words a reference may hold beside the book code and the page
_REF_WORDS = (r"references?|notes?|tables?|figs?|figures?|box(?:es)?|charts?|graphs?|plates?|appendix|mcqs?|ch(?:apter)?s?|q(?:uestion)?s?|"
              r"exam|questionnaires?|self-assessment|assessment|glossary|footnotes?|captions?|legends?|index|summary|headings?|margin|"
              r"printed|as|and|to|also|see|both|same|in|on|of|the|pages?|pp?|top|bottom|left|right|column|row|part|section|review|list|text|image|"
              r"ed|edition|vol|continued|contd|repeated|onwards?|cf|e\.g|i\.e|with|from|for|at|after|before|under|by|only|compiled|arranged|read|images?|magnified|"
              r"AAPD|IADT|WHO|guidelines?|fluoride therapy|restorative|science transfer|flowcharts?|GPT ?\d?|OMS|points|remember|conclusion|unnumbered")
_PAGE = r"\bpp?\.? ?\d+[a-z]?(?: ?[-\u2013] ?p?\d+[a-z]?)?"
_TO = re.compile(r"(?<=\d) ?[-\u2013] ?p?(?=\d)")  # p21-p22 and p21–p22 are shown as p21-22, the usual form


class Citations:
    """Finds book references. `codes` are the subject's source codes, e.g. ["TPR Reference", "TP2 Reference"]."""

    def __init__(self, codes):
        names = sorted({c.split(" ")[0] for c in codes if c}, key=len, reverse=True)
        self.code = "|".join(map(re.escape, names)) or r"(?!)"
        self.clear = re.compile(r"\b(?:%s)\b|%s|\b\d+(?:\.\d+)*[a-z]?\b|\b(?:%s)\b|\b[A-Za-z]\b" % (self.code, _PAGE, _REF_WORDS), re.I)
        self.page = re.compile(_PAGE)
        self.book = re.compile(r"\b(?:%s)\b" % self.code)

    def is_ref(self, inner):
        """True when the bracket holds only a book, a page, a table number: no words that say something."""
        plain = re.sub(r"[*`_\ue010\ue011]", "", inner)
        if not (self.page.search(plain) or re.fullmatch(r"\s*(?:%s)(?: Reference| Notes)?\s*" % self.code, plain)):
            return False
        return not re.search(r"[^\W\d_]", self.clear.sub(" ", plain))

    def mark(self, text):
        """Every reference of the text as CITE_ON reference CITE_OFF, without its brackets and stars."""
        if "p" not in text and not self.book.search(text):
            return text

        def swap(m):
            inner = m.group("in")
            if not self.is_ref(inner):
                return m.group(0)
            return CITE_ON + _TO.sub("-", re.sub(r"\s+", " ", re.sub(r"[*`\ue010\ue011]", "", inner))).strip(" ;,.") + CITE_OFF
        # `[TPR p49]`   *(TPR p49)*   (*TPR p49*)   [TPR p49]   (p49)
        for shape in (r"`\[(?P<in>[^\]`\n]{1,160})\]`", r"\*\((?P<in>[^()*\n]{1,160})\)\*", r"\((?P<in>\*[^()*\n]{1,160}\*)\)",
                      r"`\((?P<in>[^()`\n]{1,160})\)`", r"(?<!\])\[(?P<in>[^\[\]\n]{1,160})\](?!\()", r"\((?P<in>[^()\n]{1,160})\)"):
            text = re.sub(shape, swap, text)
        # a reference in a bracket of its own words: "(extra: not in the book)" stays text
        text = re.sub("%s\\s*[;,]?\\s*%s" % (CITE_OFF, CITE_ON), "; ", text)
        return re.sub(r"\*%s([^%s]*)%s\*" % (CITE_ON, CITE_OFF, CITE_OFF), CITE_ON + r"\1" + CITE_OFF, text)


def unmark(text):
    """The text without its marked references, for counting words and comparing."""
    return re.sub("\\s*%s[^%s]*%s" % (CITE_ON, CITE_OFF, CITE_OFF), "", text)


# --------------------------------------------------------------------------- sections

# "View the interactive vector diagram in the **Diagrams & Spotters** tab."
_POINTER = re.compile(r"[ \t]*\bView (?:the|this|an?) [^\n.]{0,80}?\bin the \**(?:Diagrams|Clinical|Microscopic|Histopathology)[^\n.]{0,40}?tab\.?", re.I)
_NUMBER = re.compile(r"^\s*(?:\d+[.):]\s*)+")
_LIKELY = re.compile(r"\blikely\b.*\bquestions?\b|\bexam questions?\b", re.I)
_VIVA = re.compile(r"\bviva\b|rapid[- ]?(?:review|fire)|one-?liners?", re.I)
_DRAW = re.compile(r"must-?\s?draw|^diagrams?\b|\bdraw in exam\b|^what to draw$", re.I)
_VIVA_NAME = re.compile(r"\b(?:high-?yield|quick|examiner|q&a|viva|voce|pearls?|points?|rapid|review|fire|one-?liners?|drill|must-?\s?draw|diagrams?|revision|recall|sheet|and|for)\b|[&:()/-]", re.I)
_KIND = (("long", re.compile(r"\blong\b|^\W*essays?\b|\bessays? ?\(?1[05]|15 ?-?marks?", re.I)), ("short", re.compile(r"\bshort\b|5 ?-?marks?", re.I)),
         ("brief", re.compile(r"\bbrief\b|\bvery short\b|\b2(?:-3)? ?-?marks?", re.I)))
_NOTE = re.compile(r"past (?:university |question )*papers?|\bpredicted\b|question bank|\brepeated\b|\breview questions?\b|papers? (?:are|were) staged|printed (?:in|at)", re.I)
_PLAIN_NOTE = re.compile(r"^[\s*_.:;,()\-\u2013\u2014]*(?:note:?)?[\s*_]*(?:predicted|likely questions|no past (?:university |question )*papers?(?: (?:are|were))?(?: available)?(?: for this topic)?"
                         r"|all (?:the )?(?:wordings|questions)(?: below)? are (?:labelled )?(?:\[?predicted\]?)|except where stated|available|staged(?: locally)?|and|[\s*_.:;,()\[\]\-\u2013\u2014])*$", re.I)

# A remark beside the questions: how to answer them, what the chapter itself asks, where the rest of the answer stands
_REMARK = re.compile(r"^(?![-*] |\d+[.)] )(?:.*\b(?:essays?|questionnaire|self-assessment|topics?|sections? \d)\b|\W*(?:source|see also)\b)", re.I)


def _kind(label):
    return next((k for k, rx in _KIND if rx.search(label)), None)


def _bare(text):
    return re.sub(r"\s+", " ", re.sub(r"[*_\[\]\u2014]|--| - ", " ", text))


def _split_items(text, several):
    """"(a) Bar clasp; (b) Ring clasp" or "Bar clasp; Ring clasp" as a list."""
    marks = list(re.finditer(r"(?:(?<=\s)|^)\((?:[a-z]|\d{1,2})\)\s+", text))
    if len(marks) > 1 or marks and marks[0].start() == 0:
        head = text[:marks[0].start()].strip()
        out = [text[m.end():(marks[i + 1].start() if i + 1 < len(marks) else len(text))] for i, m in enumerate(marks)]
        return ([head] if head else []) + out
    return re.split(r";\s+(?![^(\[]*[)\]])", text) if several and "; " in text else [text]


def _clean_item(q):
    q = re.sub(r"^\s*\**\[?\(?(?:predicted)\)?\]?:?\**:?\s*", "", q.strip(), flags=re.I)
    q = re.sub(r"\s*[*_]*[(\[]predicted[)\]][*_]*(?=[.,;]?\s*$)", "", q, flags=re.I)
    q = re.sub(r"\((?i:predicted); ", "(", q)
    return re.sub(r"\s*;\s*$", "", q).strip()


def _once(questions):
    """Each question once: many of the textbook's own stand among the predicted ones too."""
    first = {}
    for q in questions:
        first.setdefault(re.sub(r"[^\w()]+", " ", q).lower().strip(), q)
    return list(first.values())


def read_questions(content):
    """(questions, what is left of the section). See the module text for the shape."""
    found, note, rest = {"long": [], "short": [], "brief": []}, [], []
    kind, inside = None, True  # inside: still among the questions
    guessed, printed = False, set()  # kinds that hold at least one question printed in a book
    for raw in content.split("\n"):
        line = raw.strip()
        head = re.match(r"^#{2,6}\s*(.+?)\s*$", line) or re.match(r"^\*\*([^*]{3,90}?):?\*\*:?$", line)
        if head:
            label = head.group(1)
            k = _kind(label)
            if _LIKELY.search(label) or _NOTE.search(label) and not k:
                kind, inside = None, True
                guessed = guessed or bool(_PLAIN_NOTE.match(_bare(label)))
                m = re.search(r"\((.+)\)", label)
                if m and not _PLAIN_NOTE.match(_bare(m.group(1))):
                    note.append(m.group(1).strip() + ".")
                continue
            if k and re.search(r"essay|note|answer|question|mark", label, re.I):
                kind, inside = k, True
                continue
            kind, inside = None, False
            rest.append(raw)
            continue
        m = re.match(r"^(?:[-*]\s+)?\*\*([^*\n]{4,70}?):?\*\*:?\s*(.+)$", line)
        if m and _kind(m.group(1)) and re.search(r"essay|note|answer|question", m.group(1), re.I):
            kind, inside = _kind(m.group(1)), True
            several = bool(re.search(r"s\b|each", m.group(1).split("(")[0] + (" each" if "each" in m.group(1) else "")))
            found[kind] += _split_items(m.group(2), several and kind != "long")
            printed |= set() if guessed else {kind}
            continue
        if inside and kind:
            m = re.match(r"^(?:\d+[.)]|[-*]|\([a-z0-9]{1,2}\))\s+(.+)$", line)
            if m:
                found[kind].append(m.group(1))
                printed |= set() if guessed else {kind}
                continue
        if inside and line and (_NOTE.search(line) or _REMARK.match(line)) and not line.startswith((">", "|")):
            kind = _kind(line) if line.endswith(":") else None  # "Question bank (TPR p3174), short notes answered here:" and then the list
            guessed = guessed or bool(_PLAIN_NOTE.match(_bare(line))) or line.startswith("**Predicted**")
            if not _PLAIN_NOTE.match(_bare(line)):
                note.append(re.sub(r"^\*(?!\*)(.*)(?<!\*)\*$", r"\1", re.sub(r":$", ".", line)))
            continue
        if line:
            inside = False
        rest.append(raw)
    out = {k: _once(q for q in map(_clean_item, v) if q) for k, v in found.items()}
    text = " ".join(note)
    text = re.sub(r"\bstaged(?: locally)?\b", "available", text)
    text = re.sub(r"\s*\(Predicted\)", "", text)
    text = re.sub(r"The Textbook's Own Questions,? ?((?:[A-Z\d]+ )?p[\d\-, p]+?)?, Marked TB; Others Predicted\.?",
                  lambda m: "Questions marked TB are the textbook's own%s; the others are predicted." % (" (%s)" % m.group(1) if m.group(1) else ""), text)
    if text:
        names = [n for k, n in (("long", "long answers"), ("short", "short notes"), ("brief", "brief answers")) if out[k] and k not in printed]
        if names and "redicted" not in text:
            text += " All of these questions are predicted." if len(names) == sum(map(bool, out.values())) else " The %s are predicted." % " and the ".join(names)
        out["note"] = text
    return (out if any(out[k] for k in found) else None), "\n".join(rest).strip()


_DEFINITION = re.compile(r"\bdefinitions?\b", re.I)


def _rest_title(title, rest):
    """The name of what follows the questions in the same section. "" if its own first heading is the name: "Definitions" is only what holds one."""
    t = _NUMBER.sub("", title)
    t = re.sub(r"\((?:printed|predicted|repeated)(?: and (?:printed|predicted|repeated))?\)", "", t, flags=re.I)
    t = re.sub(r"^.*?\bquestions?\b\s*(?:[,&:]|and\b|with\b|plus\b)?\s*", "", t, flags=re.I).strip(" ,&:-")
    head = re.match(r"^#{2,6}\s*(.+?)\s*$", rest.split("\n")[0].strip())
    if head and not _DEFINITION.search(head.group(1)) and (not t or _DEFINITION.search(t) and not re.search(r"(?m)^\s*>", rest) and not _DEFINITION.search(rest)):
        return ""
    return t[0].upper() + t[1:] if t else "Definitions"


def _same(a, b):
    """How much of the shorter text's words are in the other one (0 to 1)."""
    x, y = (set(re.findall(r"[a-z]{4,}|\d+", unmark(t).lower())) for t in (a, b))
    if not x or not y:
        return 0
    return len(x & y) / min(len(x), len(y))


def sort_sections(sections, must_draw=""):
    """{"answer": [{title, content}], "questions": {...} or None, "quick": markdown, "draw": markdown}"""
    answer, questions, quick, draw = [], None, [], []
    for sec in sections:
        title = _NUMBER.sub("", sec["title"]).strip()
        body = _POINTER.sub("", sec["content"]).strip()
        if _LIKELY.search(title):
            found, rest = read_questions(body)
            if found and questions is None:
                questions, body = found, rest
                title = _rest_title(title, rest) if rest else ""
                if not rest:
                    continue
                if not title:  # the rest starts with its own heading: that heading names the section
                    first, _, body = rest.partition("\n")
                    title, page = re.match(r"^#+\s*(.+?)\s*(\*\([^()]*\)\*)?\s*$", first.strip()).groups()
                    body = (page + "\n\n" if page else "") + body.strip()
        elif _VIVA.search(title) or _DRAW.search(title):
            keep = []
            for part in re.split(r"\n\s*\n", body):
                m = re.match(r"^\s*(?:[-*]\s+)?\*\*(?:Must-?\s?draw(?: diagrams?)?|Draw in exam)[^*]*?:?\*\*:?\s*", part, re.I)
                if m:
                    draw.append(part[m.end():].strip())
                else:
                    # a list whose last line is the drawing
                    lines = part.split("\n")
                    here = [l for l in lines if re.match(r"^\s*(?:[-*]\s+)?\*\*Must-?\s?draw[^*]*?:?\*\*", l, re.I)]
                    for l in here:
                        draw.append(re.sub(r"^\s*(?:[-*]\s+)?\*\*Must-?\s?draw[^*]*?:?\*\*:?\s*", "", l, flags=re.I).strip())
                    part = "\n".join(l for l in lines if l not in here).strip("\n")
                    if part.strip():
                        keep.append(part)
            body = "\n\n".join(keep).strip()
            if not body:
                continue
            if _DRAW.search(title) and not _VIVA.search(title):
                body = re.sub(r"^\s*Draw in (?:the )?exam:\s*", "", body, flags=re.I)
                m = re.search(r":\s*(.+)$", title)
                draw.append(("**%s.** " % m.group(1).strip() if m else "") + body[0].upper() + body[1:])
            else:
                name = re.sub(r"\s+", " ", _VIVA_NAME.sub(" ", title)).strip(" ,.")
                quick.append(("### %s\n" % re.sub(r"^[^:]*:\s*|\s*\(viva sheet\)$", "", title, flags=re.I).strip() if len(name) > 3 else "") + body)
            continue
        # a "Must-draw" line inside an ordinary section
        lines = body.split("\n")
        here = [l for l in lines if re.match(r"^\s*(?:[-*]\s+)?\*\*Must-?\s?draw[^*]*?:?\*\*", l, re.I)]
        if here:
            draw += [re.sub(r"^\s*(?:[-*]\s+)?\*\*Must-?\s?draw[^*]*?:?\*\*:?\s*", "", l, flags=re.I).strip() for l in here]
            body = "\n".join(l for l in lines if l not in here).strip()
        if body:
            answer.append({"title": title, "content": body})
    line = _POINTER.sub("", must_draw or "").strip()
    if line and not any(_same(line, d) > 0.75 for d in draw):
        draw.insert(0, line)
    draw = [d for d in draw if d]
    return {"answer": answer, "questions": questions, "quick": "\n".join(quick), "draw": "\n\n".join(draw)}
