# -*- coding: utf-8 -*-
"""Builds every BDS Clinical Vault portal.

Edited only in bds-vault/portal-core and copied to each portal, like the other portal-core files. A portal's own build_master_suite.py holds only that subject's facts and calls
Portal.build(), which writes index.html, data/, topics.json, sw.js, the Markdown edition and the PDF.

    topic_content.py   sorts a topic into answer, questions, viva points, drawing; marks book references
    markup.py          Markdown to HTML
    print_notes.py     the Markdown edition and the pages of the PDF
    core-shell.css, core-engine.js    the frame: side panel, top bar, search, player, timer
    portal-app.css, portal-app.js     the pages inside it
    *.min.css, *.min.js               what browsers load: the same files without their comments, written by lean(). Never edit them
"""

import glob
import hashlib
import html
import importlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import textwrap
import zlib
from urllib.parse import quote

import print_notes
from markup import block, inline, plain, signs, table
from topic_content import CITE_OFF, CITE_ON, Citations, sort_sections, unmark

VAULT_REPO = "https://github.com/Krrish41/bds-vault"
CORE_DIR = os.path.dirname(os.path.abspath(__file__))
CHUNK_SIZE = 12

# Fields the dashboard, side panel and router need before a topic is opened.
LIGHT_FIELDS = ("id", "slug", "title", "category", "readMinutes", "tags")

SOURCES = ("core-shell.css", "portal-app.css", "core-engine.js", "diagrams.js", "portal-app.js")

_FILLED = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">%s</svg>'
_LINE = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round">%s</svg>'
ICONS = {
    "play": _FILLED % '<polygon points="6 4 20 12 6 20 6 4"/>',
    "prev_track": _LINE % (16, 16, "2.3", '<polygon points="19 20 9 12 19 4 19 20" fill="currentColor"/><line x1="5" y1="19" x2="5" y2="5"/>'),
    "next_track": _LINE % (16, 16, "2.3", '<polygon points="5 4 15 12 5 20 5 4" fill="currentColor"/><line x1="19" y1="5" x2="19" y2="19"/>'),
    "close": _LINE % (20, 20, "2", '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>'),
}


# index.html. @@NAME@@ is filled in by Portal.page().
PAGE = """<!DOCTYPE html>
<html lang="en"@@HTML_DATA@@>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>@@NAME@@ | BDS Clinical Vault</title>
    <meta name="description" content="@@ABOUT@@">
    <link rel="canonical" href="@@URL@@">
    <meta property="og:title" content="@@NAME@@ | BDS Clinical Vault">
    <meta property="og:description" content="@@ABOUT@@">
    <meta property="og:image" content="@@URL@@icon-512.png">
    <meta property="og:url" content="@@URL@@">
    <link rel="icon" type="image/svg+xml" href="favicon.svg?v=@@ICON_V@@">
    <link rel="alternate icon" href="favicon.ico?v=@@ICON_V@@">
    <link rel="apple-touch-icon" href="apple-touch-icon.png?v=@@ICON_V@@">
    <link rel="manifest" href="manifest.json?v=@@ICON_V@@">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black">
    <meta name="apple-mobile-web-app-title" content="@@NAME@@">
    <meta name="color-scheme" content="light dark">
    <meta name="theme-color" content="#121514" id="metaThemeColor">
    <script>
    // The saved theme and reading options, before anything is drawn
    (function () {
        var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
        var light = (get('bds.theme') || get('bds.@@KEY@@.theme') || get('@@STORE@@_theme')) === 'light';
        var root = document.documentElement, theme = light ? 'light' : 'dark';
        root.setAttribute('data-theme', theme);
        root.classList.add(theme);
        root.style.colorScheme = theme;
        root.style.setProperty('--read', get('bds.read.size') || '1');
        if (get('bds.read.pages') === '0') root.classList.add('no-cites');
    })();
    </script>
    <script defer src="portal-core/core-engine.min.js?v=@@CORE_V@@"></script>
    <script defer src="portal-core/portal-app.min.js?v=@@CORE_V@@"></script>
    <link rel="stylesheet" href="portal-core/core-shell.min.css?v=@@CORE_V@@">
    <link rel="stylesheet" href="portal-core/portal-app.min.css?v=@@CORE_V@@">
    @@ACCENT@@
</head>
<body class="dark is-dashboard">
    <a class="skip-link" href="#mainContent">Skip to the notes</a>
    <aside class="portal-sidebar" id="sidebar" data-testid="sidebar"></aside>
    <div class="main-column" id="mainView">
        <header class="portal-topbar" id="portalTopBar" data-testid="topbar"></header>
        <main class="content-area" id="mainContent" tabindex="-1">
            <noscript><p>These notes need JavaScript. You can also <a href="@@PDF@@">download them as a PDF</a>.</p></noscript>
        </main>
        @@PLAYER@@
    </div>
    <script>
    // What stands here until the page is drawn, and when it cannot be drawn: a file of code did not come, or the browser is too old for it. That is why this part is written in the old way.
    (function (box) {
        box.innerHTML = '<div class="page"><div class="wait first" role="status"><i></i><i></i><i></i><span class="hide">Loading</span></div></div>';
        window.addEventListener('load', function () {
            if (!box.querySelector('h1')) box.innerHTML = '<div class="page" role="alert"><header class="page-head"><h1>This page did not load</h1><p>Check the connection and try again. If that does not help, your browser may be too old for this page. You can also <a href="@@PDF@@">download the notes as a PDF</a>.</p></header><p><button type="button" class="btn primary" onclick="location.reload()">Try again</button></p></div>';
        });
    })(document.getElementById('mainContent'));
    </script>
    <script>
    const CHAPTERS = @@CHAPTERS@@;
    const PORTAL = @@PORTAL@@;
    </script>
</body>
</html>
"""

# sw.js. Keeps opened topics readable without a connection. The page is always asked from the network first,
# so nobody is left on an old version; files with ?v= in their address never change and are kept. The newest start page
# waits as "?next" beside the one that is kept, until its files are here, too: keepPage() in core-engine.js. What is kept is a help and never a
# hindrance: when the browser cannot read its own store, the line brings the file.
SERVICE_WORKER = """// Written by portal-core/portal_build.py. Do not edit here.
const KEEP = 'bds.@@KEY@@';
const OLD = /^(?:surgery|medicine-pro|pathology-pro|omr_pro|omfs_pro|ortho_pro|pedo_pro|perio_pro|prosthodontics_pro)/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(names => Promise.all(names.filter(n => OLD.test(n)).map(n => caches.delete(n)))).then(() => self.clients.claim())
));

const save = (request, answer) => {
  if (answer && answer.ok) { const copy = answer.clone(); caches.open(KEEP).then(c => c.put(request, copy)).catch(() => {}); }
  return answer;
};

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), home = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || !url.href.startsWith(home.href) || /\\.(pdf|md)$/.test(url.pathname)) return;
  if (e.request.mode === 'navigate' && /^(index\\.html)?$/.test(url.pathname.slice(home.pathname.length))) {   // not a picture that is opened in a tab of its own
    const fresh = fetch(e.request).then(a => save(new Request(home.href + '?next'), a));   // takes its place when its files are here, too: keepPage() in core-engine.js
    const late = new Promise((_, no) => setTimeout(no, 5000)), kept = () => caches.match(home.href).catch(() => {});
    e.respondWith(Promise.race([fresh, late]).then(a => a.ok ? a : kept().then(k => k || a), () => kept().then(k => k || fresh)));
    return;
  }
  if (url.search.startsWith('?v=') || /\\.(woff2|png|jpe?g|webp|svg)$/.test(url.pathname)) {
    e.respondWith(caches.match(e.request).catch(() => {}).then(kept => kept || fetch(e.request).then(a => save(e.request, a))));
  }
});
"""

def lean(folder, names, write=True):
    """The scripts and styles as browsers load them, core-engine.min.js beside core-engine.js: without the comments, which are a fifth of what travels. All else stays, and every line
    keeps its number, so an error in the one is found in the other. Returns the names that were old. portals.py compares the two word by word before anything is copied."""
    old = []
    for name in names:
        with open(os.path.join(folder, name), encoding="utf-8") as f:
            text = f.read()
        text = re.sub(r"^[ \t]*/\*(?:(?!\*/).)*\*/[ \t]*$", lambda m: "\n" * m.group().count("\n"), text, flags=re.M | re.S)   # a comment on lines of its own
        text = re.sub(r"(?:^|[ \t]{2,})(?://|/\*(?=(?:(?!\*/).)*\*/[ \t]*$)) .*$|[ \t]+$", "", text, flags=re.M)   # one at the end of a line, after two blanks or more
        path = os.path.join(folder, name.replace(".", ".min."))
        there = ""
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:   # its words, not its line ends: git gives a fresh copy on Windows others
                there = f.read()
        if there != text:
            old.append(os.path.basename(path))
            if write:
                with open(path, "w", encoding="utf-8", newline="\n") as f:
                    f.write(text)
    return old


def load_tokens():
    with open(os.path.join(CORE_DIR, "design-tokens.json"), "r", encoding="utf-8") as f:
        return json.load(f)


def icon_svg(token, gid="portalIcon", size=None):
    """The subject icon, exactly as the hub shows it."""
    svg = token["icon"].replace("{gid}", gid)
    if "xmlns=" not in svg.split(">", 1)[0]:
        svg = svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ', 1)
    if size:
        svg = svg.replace("<svg ", '<svg width="%d" height="%d" ' % (size, size), 1)
    return svg


def load_topics(files):
    """The topics of the named content files, in order. Each file holds one list called CHAPTERS."""
    return [topic for name in files for topic in importlib.import_module("content." + name).CHAPTERS]


def title_of(title):
    """The title without its chapter number."""
    return re.sub(r"^(Chapter\s*\d+[:.]*|\d+[\.:\s]+)", "", title, flags=re.IGNORECASE).strip()


def slug_of(title):
    """The topic's name in its address. Links and saved places use it, so this rule never changes. A topic that gets a new title keeps its old one in "address"."""
    return re.sub(r"[^a-zA-Z0-9]+", "-", title_of(title)).strip("-").lower()


def _script_json(value):
    """JSON that is safe inside a <script> element."""
    return json.dumps(value, ensure_ascii=False).replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def fold(text):
    """Letters and digits only, to see whether two texts say the same."""
    return re.sub(r"\W+", "", html.unescape(TAG.sub("", unmark(str(text))))).lower()


def in_words(text):
    """Short facts are written "a | b | c" in the content; on the page they are a list in a sentence."""
    parts = [p.strip() for p in text.split(" | ")]
    return ("; " if any(re.search(r"[,:;]", p) for p in parts) else ", ").join(parts)


def viva_of(ch, cards):
    """[(question, answer)]. A question is written "What ...? (Answer: ...)"; two subjects keep the answer on the flashcard with the same question."""
    by_question = {fold(c["q"]): c["a"] for c in cards}
    out = []
    for item in ch.get("viva_questions") or []:
        m = re.match(r"^([\s\S]*?)\s*\(Answer:\s*([\s\S]*?)\)?\s*\.?\s*$", item.strip(), re.I)
        m = m or re.match(r"^([^?]{8,}\?)\s+(\S[\s\S]*)$", item.strip())
        q, a = (m.group(1).strip(), m.group(2).strip()) if m else (item.strip(), "")
        a = a or by_question.get(fold(q), "")
        out.append((q, a[:1].upper() + a[1:]))
    return out


def svg_signs(svg):
    """Typed arrows and powers in the labels of a drawing as real signs."""
    return re.sub(r">([^<>]+)<", lambda m: ">%s<" % signs(m.group(1).replace(" -&gt; ", " -> ").replace("&gt;=", ">=").replace("&lt;=", "<=")), svg)


def _rgb(hex_colour):
    h = hex_colour.lstrip("#")
    return ", ".join(str(int(h[i:i + 2], 16)) for i in (0, 2, 4))


TAG = re.compile(r"</?[a-zA-Z][^<>]*>|<!--.*?-->")  # a real tag; "<120/80, ... >180" is text and stays
TOGETHER = re.compile(r"(?<=[<>=~\u2264\u2265]) (?=\d)|(?<=\b\d\.) (?=[A-Z])|(?<=\d) (?=(?:mg|g|mL|mcg|mm|cm|mmHg|kg|units|years|months|weeks|days|hours|minutes|min)\b)")  # a sign, a number and its unit stay on one line
LETTERS = dict(zip(map(chr, range(32, 127)), (17, 28, 40, 79, 65, 97, 73, 25, 30, 30, 48, 61, 27, 50, 29, 43, 73, 37, 60, 61, 63, 62, 60, 54, 63, 60, 29, 31, 61, 61, 61, 50, 93, 65, 69, 78, 74, 61, 58, 82, 74, 26, 38, 65, 53, 84, 74, 88, 64, 88, 64, 65, 51, 70, 65, 98, 60, 62, 58, 32, 43, 32, 61, 60, 35, 57, 67, 60, 67, 62, 39, 66, 57, 23, 23, 55, 23, 91, 57, 66, 67, 67, 34, 51, 39, 57, 52, 80, 49, 54, 45, 32, 30, 32, 61)))  # widths of Plus Jakarta Sans in hundredths of its size


def fit(text, room, size, bold=1):
    """The text in lines that are no wider than the room, measured with the letters of the font."""
    lines, now = [""], 0
    for word in TOGETHER.sub("\u00a0", text).split(" "):
        width = sum(LETTERS.get(c, 28 if c == "\u00a0" else 62) for c in word) * size * bold / 100
        if lines[-1] and now + 0.28 * size + width > room:
            lines.append("")
            now = 0
        now += width + (0.28 * size if lines[-1] else 0)
        lines[-1] += (" " if lines[-1] else "") + word
    return lines


class Portal:
    """One portal's identity, read from design-tokens.json."""

    def __init__(self, key, base_dir):
        self.key = key
        self.base_dir = base_dir
        self.tokens = load_tokens()
        self.t = self.tokens["portals"][key]
        self.cites = Citations([s["code"] for s in self.t.get("sources", [])])

    # ---------------------------------------------------------------- icon

    def icon(self, gid="portalIcon", size=None):
        return icon_svg(self.t, gid, size)

    def icon_version(self):
        """Changes whenever the drawing changes, so no browser keeps an old tab or home-screen icon."""
        return hashlib.sha256(self.t["icon"].encode("utf-8")).hexdigest()[:8]

    def favicon_data_url(self):
        return "data:image/svg+xml," + quote(self.icon("fav"), safe="")

    # ------------------------------------------------------------- colours

    def accent_style(self):
        """Text-safe accent colours for both themes. Placed after the page's own CSS."""
        t = self.t
        shared = "--accent-light: rgba(%s, 0.12); --accent-strong: %s; --accent-btn-bg: %s; --accent-btn-hover: %s;" % (_rgb(t["accentPrimary"]), t["accentPrimary"], t["accentBtnBg"], t["accentBtnHover"])
        neutral = {"bg-base": ("bg-base",), "bg-surface": ("bg-surface",), "bg-elevated": ("bg-surface-elevated",),
                   "bg-surface-2": ("bg-surface-2",), "border-color": ("border-color",), "border-strong": ("border-strong",),
                   "text-primary": ("text-primary",), "text-secondary": ("text-secondary",), "text-muted": ("text-muted",)}

        def surfaces(values):
            return " ".join("--%s: %s;" % (name, values[k]) for k, names in neutral.items() for name in names)

        dark = "--accent-primary: {0}; {1}".format(t["accentInkDark"], shared) + " " + surfaces(self.tokens["neutrals"])
        light = "--accent-primary: {0}; {1}".format(t["accentInkLight"], shared) + " " + surfaces(self.tokens["neutralsLight"])
        return ('<style id="portalAccent">html, html[data-theme="dark"], html[data-theme="dark"] body {{ {0} }} '
                'html[data-theme="light"], html[data-theme="light"] body {{ {1} }}</style>').format(dark, light)

    def dashboard(self):
        """What the shared dashboard header shows: name, description, icon and the study-tool icons."""
        tools = {k: v.replace("{gid}", "tool_" + k) for k, v in self.tokens["toolIcons"].items()}
        return {"name": self.t["name"], "about": self.t["description"], "icon": self.icon("heroIcon"), "barIcon": self.icon("barIcon"),
                           "hubIcon": icon_svg(self.tokens["portals"]["vault"], "hubIcon"), "tools": tools}

    # ----------------------------------------------------------- PDF cover

    def print_cover(self, topic_count):
        """First page of the PDF: icon, name, what is inside, the books with their short names, where the notes live."""
        t, esc = self.t, html.escape
        books = "".join("<li><strong>%s</strong>%s%s%s</li>" % (
            esc(s["title"]), " (%s)" % esc(s["code"]) if s["code"] else "", ", " + esc(s["authors"]) if s["authors"] else "",
            "<br><small>%s</small>" % esc(s["pages"]) if s["pages"] else "") for s in t.get("sources", []))
        link = lambda url: '<a href="%s">%s</a>' % (url, url.split("//")[1].rstrip("/"))
        return f"""<section class="cover">{self.icon("coverIcon")}
<h1>{esc(t["name"])}</h1><p class="year">{esc(t["paper"])}, {topic_count} topics</p><p>{esc(t["description"])}</p>
<h2>Books behind these notes</h2><ul>{books}</ul>
<p>Read on a phone or laptop: {link(t["liveUrl"])}<br>All subjects and their PDFs, BDS Clinical Vault: {link(self.tokens["portals"]["vault"]["liveUrl"])}<br>The notes are free. If they help you, leave a star: {link(VAULT_REPO)}</p></section>"""

    def topic_map_svg(self, title, points):
        """One-page answer map for a topic that has no hand-drawn diagram: its own key points, one box each.
        Every box has a heading, the words before the first colon of its point ("Meningitis: an acute ..."). A point without one stops the build."""
        accent = self.t["accentInkDark"]
        points = [re.sub(r"[*`]+", "", TAG.sub("", str(p))).strip() for p in points if str(p).strip()][:8]
        if not points:
            return ""
        gap, pad, line = 16, 14, 17
        rows = []
        for i, p in enumerate(points):
            head, sep, rest = p.partition(":")
            if len(head) > 64 and head.endswith(")"):  # a long name with an explanation in brackets: the brackets go into the text
                head, _, more = head.partition(" (")
                rest = "(" + more + rest
            if not sep or not rest.strip() or len(head) > 80:
                sys.exit(f"STOPPED: key point {i + 1} of '{title}' has no heading for its box in the drawing. Write it as 'Heading: text' (heading up to 80 letters): {p[:90]}")
            rest = re.sub(r"^\s*([a-z])(?=[a-z]*[\s,-])", lambda m: m[1].upper(), rest).strip()
            if all(f" {n}. " in " " + rest for n in (1, 2)):  # a numbered list: every number on its own line
                rest = re.sub(r"[,;]?\s+(?:and |or )?(?=[1-9]\. )", "\n", rest)
            alone = i % 2 == 0 and i == len(points) - 1  # the last box of an odd number is as wide as the drawing
            wide = 760 if alone else 372
            box = (i + 1, fit(head, wide - 54, 13.5, 1.05), [l for part in rest.split("\n") for l in fit(part, wide - 54, 12)], wide)
            rows.append([box]) if i % 2 == 0 else rows[-1].append(box)
        rows = [(pair, max(len(h) + len(b) for _, h, b, _ in pair) * line + pad * 2 + 6) for pair in rows]
        letters = 62
        while letters > 24 and len(textwrap.wrap(title, letters - 1)) == len(textwrap.wrap(title, 62)):
            letters -= 1  # two lines of about the same length, no single word left over
        head_lines = textwrap.wrap(title, letters)
        y = 30 + len(head_lines) * 24
        height = y + sum(h + gap for _, h in rows) + 8
        esc = html.escape
        out = ['<svg viewBox="0 0 800 %d" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="%s" style="width:100%%; height:auto; font-family:\'Plus Jakarta Sans\',sans-serif; background:#0f172a; border-radius:12px;">' % (height, esc("Answer map: " + title, quote=True)),
               '<rect width="800" height="%d" fill="#0b1120" rx="12"/>' % height]
        for i, l in enumerate(head_lines):
            out.append('<text x="400" y="%d" fill="%s" font-size="18" font-weight="700" text-anchor="middle">%s</text>' % (32 + i * 24, accent, esc(l)))
        for pair, h in rows:
            for c, (n, hd, body, w) in enumerate(pair):
                x = 20 + c * (372 + gap)
                out.append('<rect x="%d" y="%d" width="%d" height="%d" rx="10" fill="#111c33" stroke="%s" stroke-opacity="0.55"/>' % (x, y, w, h, accent))
                out.append('<circle cx="%d" cy="%d" r="11" fill="%s"/><text x="%d" y="%d" fill="#0b1120" font-size="12" font-weight="800" text-anchor="middle">%d</text>' % (x + 20, y + 21, accent, x + 20, y + 25, n))
                ty = y + pad + 12
                for l in hd:
                    out.append('<text x="%d" y="%d" fill="%s" font-size="13.5" font-weight="700">%s</text>' % (x + 40, ty, accent, esc(l)))
                    ty += line
                for l in body:
                    out.append('<text x="%d" y="%d" fill="#e2e8f0" font-size="12">%s</text>' % (x + 40, ty, esc(l)))
                    ty += line
            y += h + gap
        out.append("</svg>")
        return "".join(out)

    def player_html(self):
        """The Voice Walk player. It is the last part of the notes column, so it never covers the notes."""
        chevron = '<svg viewBox="0 0 24 24" width="{0}" height="{0}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
        def pick(kind, label, value, choices):
            options = "".join(f'<button type="button" role="option" data-value="{v}" aria-selected="{str(v == value).lower()}">{t}</button>' for v, t in choices)
            return (f'<div class="player-pick player-{kind}" data-pick="{kind}"><button type="button" class="player-pill" aria-haspopup="listbox" aria-expanded="false" '
                    f'onclick="CoreEngine.togglePlayerMenu(\'{kind}\')" aria-label="{label}: {dict(choices)[value]}"><span>{dict(choices)[value]}</span>{chevron.format(14)}</button>'
                    f'<div class="player-menu" hidden><p>{label}</p><div role="listbox" aria-label="{label}">{options}</div></div></div>')
        speed = pick("speed", "Speed", "1", [("1", "1x"), ("1.25", "1.25x"), ("1.5", "1.5x"), ("2", "2x")])
        voice = pick("voice", "Voice", "auto", [("auto", "Auto")])
        return f"""<section id="masterAudioDock" class="player hidden" aria-label="Voice Walk player">
            <div class="player-inner">
                <div class="player-pick player-part" data-pick="part">
                    <button type="button" class="player-title" onclick="voiceList()" aria-haspopup="listbox" aria-expanded="false" title="Choose what to listen to">
                        <span class="player-section"><strong id="audioDockTrackTitle">The answer</strong>{chevron.format(16)}</span>
                        <span class="player-topic" id="audioDockChapterTitle"></span>
                    </button>
                    <div class="player-menu" hidden></div>
                </div>
                <div class="player-buttons">
                    <button class="player-btn player-skip" onclick="prevAudioTrack()" title="Previous topic" aria-label="Previous topic">{ICONS["prev_track"]}</button>
                    <button class="player-btn player-play" onclick="togglePlayPauseAudio()" id="audioDockPlayPauseBtn" aria-label="Play">{ICONS["play"]}</button>
                    <button class="player-btn player-skip" onclick="nextAudioTrack()" title="Next topic" aria-label="Next topic">{ICONS["next_track"]}</button>
                </div>
                <div class="player-progress">
                    <span id="audioCurrentTime">0:00</span>
                    <input type="range" id="audioProgressScrubber" min="0" max="100" step="0.1" value="0" oninput="onAudioScrub(this.value)" aria-label="Position in the narration">
                    <span id="audioDuration">0:00</span>
                </div>
                <div class="player-options">
                    {speed}
                    {voice}
                    <div class="player-window">
                        <button class="player-btn player-size" onclick="CoreEngine.togglePlayerSize()" title="Make the player smaller" aria-label="Make the player smaller">{chevron.format(20)}</button>
                        <button class="player-btn" onclick="closeAudioDock()" title="Stop and close" aria-label="Stop and close">{ICONS["close"]}</button>
                    </div>
                </div>
            </div>
        </section>"""

    def markdown_header(self):
        """Links and book key for the Markdown edition."""
        lines = ["All subjects and their PDFs: [BDS Clinical Vault](%s)\n" % self.tokens["portals"]["vault"]["liveUrl"],
                 "**[Star BDS Clinical Vault on GitHub](%s)** if these notes help you.\n" % VAULT_REPO,
                 "**Books behind these notes**\n"]
        for s in self.t.get("sources", []):
            code = " (%s)" % s["code"] if s["code"] else ""
            by = ", %s" % s["authors"] if s["authors"] else ""
            pages = ". %s" % s["pages"] if s["pages"] else ""
            lines.append("- **%s**%s%s%s" % (s["title"], code, by, pages))
        return "\n".join(lines) + "\n"

    # -------------------------------------------------------- split loading

    def split_chapters(self, chapters):
        """Write the full topics to data/topics-NN.js in small files and return (light topics, list of files).

        The page starts with only titles and categories; CoreEngine loads the
        file a topic lives in when that topic is opened.
        """
        data_dir = os.path.join(self.base_dir, "data")
        os.makedirs(data_dir, exist_ok=True)
        light = [{k: ch[k] for k in LIGHT_FIELDS if k in ch} for ch in chapters]
        for ch in light:  # tags that only repeat the topic's own fields are rebuilt by the search
            if set(ch.get("tags") or []) <= {ch.get("category"), ch.get("slug"), ch.get("id"), self.key}:
                ch.pop("tags", None)
            if ch["slug"] == re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", ch["title"].lower())):  # CoreEngine.slug() gives the same
                del ch["slug"]
        for short, ch in zip(light, chapters):
            if not any(p.get("svg") and not p.get("map") for p in ch.get("pictures") or [ch]):
                short["unlabelled"] = 1  # no drawing with labels to hide, so Spotters does not offer it
        files, written, size = [], set(), 0
        for n, start in enumerate(range(0, len(chapters), CHUNK_SIZE)):
            part = {start + i: {k: v for k, v in ch.items() if k not in LIGHT_FIELDS}
                    for i, ch in enumerate(chapters[start:start + CHUNK_SIZE])}
            body = "CoreEngine.addTopics(%s);\n" % json.dumps(part, ensure_ascii=False).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
            name = "topics-%02d.js" % (n + 1)
            with open(os.path.join(data_dir, name), "w", encoding="utf-8", newline="\n") as f:
                f.write(body)
            written.add(name)
            size += len(zlib.compress(body.encode("utf-8")))
            files.append("data/%s?v=%s" % (name, hashlib.sha256(body.encode("utf-8")).hexdigest()[:10]))
        for old in glob.glob(os.path.join(data_dir, "topics-*.js")):
            if os.path.basename(old) not in written:
                os.remove(old)
        pictures = sorted({p["src"] for ch in chapters for p in ch.get("pictures") or [] if p.get("src")})
        size += sum(os.path.getsize(os.path.join(self.base_dir, p)) for p in pictures)
        return light, {"size": CHUNK_SIZE, "files": files, "pictures": pictures, "bytes": size, "cites": self.cites_pages(chapters)}

    def cites_pages(self, chapters):
        """True if the notes name books and pages beside their facts; then the page explains the letters and offers to hide them."""
        codes = "|".join(re.escape(s["code"].split(" ")[0]) for s in self.t.get("sources", []) if s["code"])
        return bool(codes) and any(re.search(r"\b(%s)\b" % codes, json.dumps(ch, ensure_ascii=False).replace("\\n", " ")) for ch in chapters)

    def core_version(self):
        """Short hash of the shared files, so browsers never mix old and new ones. A new comment changes nothing for them."""
        h = hashlib.sha256()
        for name in SOURCES:
            with open(os.path.join(CORE_DIR, name.replace(".", ".min.")), encoding="utf-8") as f:   # not its bytes: they are others on Windows after a fresh copy from GitHub
                h.update(f.read().encode("utf-8"))
        return h.hexdigest()[:10]

    # --------------------------------------------------------------- build

    def sort(self, ch):
        """One topic of the content files, sorted: every text once, still as Markdown, book references marked."""
        f = self.facts
        title, key = title_of(ch["title"]), ch["id"]
        mark = self.cites.mark
        cards = [(c["q"], c["a"]) for c in ch.get("flashcards") or f["flashcards"].get(key) or []]
        viva = viva_of(ch, [{"q": q, "a": a} for q, a in cards])
        if not viva:
            viva = cards
        # a deck that only repeats the viva questions is not stored twice
        asked = {fold(q) for q, _ in viva}
        if sum(fold(q) in asked for q, _ in cards) >= 0.8 * len(cards):
            cards = []
        parts = sort_sections(ch["sections"], ch.get("must_draw") or "")
        # the pearl and key points are left out where a viva question already says the same
        said = fold(" ".join(q + " " + a for q, a in viva))
        new = lambda text: bool(text) and fold(text)[:60] not in said
        pearl = ch.get("clinical_pearl") or ""
        points = [p for p in ch.get("key_points") or [] if new(p) and fold(p) != fold(pearl)]
        simple = ch.get("analogy") or f["analogies"].get(key) or {}
        if fold(simple.get("analogy") or "") == fold(pearl):
            simple = {}
        types = f["presets"].get(key)
        questions = parts["questions"]
        out = {
            "id": key, "slug": ch.get("address") or slug_of(ch["title"]), "title": ch["title"], "category": ch["category"], "tags": ch.get("tags") or [],
            "lead": mark(pearl) if new(pearl) else "",
            "ask": ch.get("essay_prompt") or "",
            "sections": [{"title": s["title"], "content": mark(s["content"])} for s in parts["answer"]],
            "tables": [{"title": t["title"], "headers": [str(h) for h in t["headers"]], "rows": [[mark(str(c)) for c in r] for r in t["rows"]]}
                       for t in ch.get("comparisons") or []],
            "questions": {k: ([mark(q) for q in v] if isinstance(v, list) else mark(v)) for k, v in questions.items() if v} if questions else None,
            "simple": {"title": "" if re.match(r"clinical intuition|surgical intuition|pathological intuition", simple.get("title") or "", re.I) else simple.get("title") or "",
                       "text": mark(simple["analogy"])} if simple.get("analogy") else None,
            "points": [mark(p) for p in points],
            "types": {"title": types["title"], "types": [{"name": t["name"], "badge": t.get("badge") or "", "fact": mark(t.get("hemodynamics") or ""), "text": mark(t["summary"])}
                                                         for t in types["types"]]} if types else None,
            "draw": mark(parts["draw"]), "quick": mark(parts["quick"]),
            "viva": [(mark(q), mark(a)) for q, a in viva], "cards": [(mark(q), mark(a)) for q, a in cards],
        }
        if ch.get("pictures"):
            out["pictures"] = ch["pictures"]
        elif f["diagram"]:
            drawn = f["diagram"](key, title) or ""
            drawings = [re.sub(r"\s*\n\s*", " ", x) for x in re.findall(r"<svg[\s\S]*?</svg>", drawn)]
            if len(drawings) > 1:
                out["pictures"] = [{"title": f"{title}, drawing {n}", "svg": x} for n, x in enumerate(drawings, 1)]
            else:
                out["svg"] = drawings[0] if drawings else self.topic_map_svg(title, ch.get("key_points") or [])
                out["map"] = not drawings
        words = " ".join([unmark(s["content"]) for s in out["sections"]] + [str(c) for t in out["tables"] for r in t["rows"] for c in r])
        out["readMinutes"] = max(2, round(len(words.split()) / 180))
        return out

    @staticmethod
    def finish(t):
        """The sorted topic as the page reads it: HTML, and only the parts it has."""
        pair = lambda x: {"q": inline(x[0]), "a": inline(x[1])}
        out = {k: t[k] for k in LIGHT_FIELDS if t.get(k)}
        made = {
            "lead": inline(t["lead"]), "ask": inline(t["ask"]),
            "sections": [{"title": inline(s["title"]), "html": block(s["content"], s["title"])} for s in t["sections"]],
            "tables": [{"title": inline(x["title"]), "html": table(x["headers"], x["rows"])} for x in t["tables"]],
            "questions": {k: ([inline(q) for q in v] if isinstance(v, list) else inline(v)) for k, v in (t["questions"] or {}).items()},
            "simple": t["simple"] and {"title": inline(t["simple"]["title"]), "html": block(t["simple"]["text"])},
            "points": [inline(p) for p in t["points"]],
            "types": t["types"] and {"title": inline(t["types"]["title"]),
                                     "types": [{"name": inline(x["name"]), "badge": inline(in_words(x["badge"])), "fact": inline(in_words(x["fact"])), "html": block(x["text"])} for x in t["types"]["types"]]},
            "draw": block(t["draw"]), "quick": block(t["quick"]), "viva": [pair(v) for v in t["viva"]], "cards": [pair(c) for c in t["cards"]],
            "pictures": [{**p, "svg": svg_signs(p["svg"])} if p.get("svg") else p for p in t.get("pictures") or []], "svg": svg_signs(t.get("svg") or ""), "map": t.get("map"),
        }
        out.update({k: v for k, v in made.items() if v})
        return out

    def place_clues(self, topics, spots, sheet):
        """Gives each spotter clue "at": the numbers of the topics it belongs to. They quote the same page of the same book; the one that
        shares most words with the answer comes first. A clue without a page gets none and is found by its words only."""
        codes = [s["code"].split(" ")[0] for s in self.t.get("sources", []) if s["code"]]
        if not codes:
            return
        quote = re.compile("%s(.*?)%s" % (CITE_ON, CITE_OFF), re.S)
        piece = re.compile(r"\b(%s)\b|\bp\.?\s?(\d+)(?:\s*[-\u2013]\s*p?(\d+))?" % "|".join(map(re.escape, codes)))

        def pages(text):
            out = set()
            for q in quote.findall(text):
                code = codes[0]
                for m in piece.finditer(q):
                    if m.group(1):
                        code = m.group(1)
                    else:
                        a, b = int(m.group(2)), int(m.group(3) or m.group(2))
                        out.update((code, n) for n in range(a, b + 1 if a <= b < a + 12 else a + 1))
            return out

        def words(text):
            return set(re.findall(r"[a-z]{5,}", unmark(text).lower()))
        texts = [json.dumps(t, ensure_ascii=False) for t in topics]
        known = [(set() if i == sheet else pages(x)) for i, x in enumerate(texts)]
        said, titles = [words(x) for x in texts], [words(t["title"]) for t in topics]
        for s in spots:
            full = " ".join(self.cites.mark(s[k]) for k in ("answer", "note", "clue") if s.get(k))
            here, own = pages(full), words(s["answer"])
            rank = sorted(((len(here & p), 3 * len(own & titles[i]) + len(own & said[i]), -i) for i, p in enumerate(known) if here & p), reverse=True)
            if rank:
                s["at"] = [-r[2] for r in rank if r[0] == rank[0][0] and r[1] >= rank[0][1] - 1][:3]

    def scheme(self, rubric):
        """The marking scheme with its marks as numbers. They must add up to 15."""
        out = [{"part": re.sub(r"^\d+\.\s*", "", r["section"]), "marks": float(re.match(r"[\d.]+", r["weight"]).group()), "look": r["criteria"]} for r in rubric]
        total = sum(r["marks"] for r in out)
        if total != 15:
            sys.exit(f"The marking scheme adds up to {total:g} marks, not 15.")
        return out

    def write(self, name, content):
        path = os.path.join(self.base_dir, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(content)

    def page(self, topics, spotters):
        """index.html."""
        f, t = self.facts, self.t
        light, store = self.split_chapters(topics)
        store["drawing"] = "portal-core/diagrams.min.js?v=" + self.core_version()  # comes with the first topic; the start page does without it
        extra = {}
        if spotters:
            body = "window.BDS_SPOTTERS = %s;\n" % _script_json([{k: v if k == "at" else inline(self.cites.mark(v)) for k, v in s.items() if v} for s in spotters])
            self.write("data/spotters.js", body)
            extra = {"file": "data/spotters.js?v=" + hashlib.sha256(body.encode("utf-8")).hexdigest()[:10], "count": len(spotters)}
        portal = {
            "key": self.key, "storeKey": f["store_key"], "name": t["name"], "logo": self.icon("sideIcon"),
            "hubUrl": self.tokens["portals"]["vault"]["liveUrl"] + "#" + self.key, "pdfUrl": t["pdfName"], "searchPlaceholder": "Search topics and notes",
            "speech": f["speech"], "scheme": self.scheme(f["rubric"]), "spotters": extra, "sheet": f["sheet"],
            "sources": t.get("sources", []), "store": store, "dashboard": self.dashboard(),
        }
        fill = {
            "HTML_DATA": " data-films" if t.get("films") else "", "ICON_V": self.icon_version(), "CORE_V": self.core_version(), "NAME": html.escape(t["name"]),
            "ABOUT": html.escape(t["description"], quote=True), "URL": t["liveUrl"], "KEY": self.key, "STORE": f["store_key"], "ACCENT": self.accent_style(),
            "PLAYER": self.player_html(), "PDF": t["pdfName"], "CHAPTERS": _script_json(light), "PORTAL": _script_json(portal),
        }
        return re.sub(r"@@([A-Z_]+)@@", lambda m: fill[m.group(1)], PAGE)

    def registry(self, topics):
        """topics.json: the list the hub's search and topic counts read."""
        rows = []
        for n, ch in enumerate(topics, 1):
            sheet = "cheat sheet" in ch["title"].lower()
            rows.append({
                "id": ch["slug"], "title": ch["title"], "category": ch["category"], "readMinutes": ch["readMinutes"], "readingTime": f"{ch['readMinutes']} min read",
                "portal": self.key, "portalName": self.t["name"], "paper": self.t["paper"], "chapter": n, "type": "cheat-sheet" if sheet else "essay",
                "url": f"{self.t['liveUrl']}#/topic/{ch['slug']}", "order": n, "tags": ch.get("tags") or [],
            })
        return rows

    def topics(self, chapters, *, analogies=None, flashcards=None, presets=None, diagram=None):
        """The sorted topics. Also used for the PDF of a single chapter."""
        self.facts = {**getattr(self, "facts", {}), "analogies": analogies or {}, "flashcards": flashcards or {}, "presets": presets or {}, "diagram": diagram}
        ids = {ch["id"] for ch in chapters}
        lost = [f"{name}: {k}" for name in ("analogies", "flashcards", "presets") for k in self.facts[name] if k not in ids]
        if lost:
            sys.exit("Written for a topic that does not exist (wrong id?), so nobody would see it: " + ", ".join(lost[:12]))
        out = [self.sort(ch) for ch in chapters]
        twice = [s for s in {t["slug"] for t in out} if sum(t["slug"] == s for t in out) > 1]
        if twice:
            sys.exit("Two topics have the same address: " + ", ".join(twice))
        for t in out:
            if re.search(r"\\[a-zA-Z]{2,}|\$[^$\n]*[\\^_][^$\n]*\$", json.dumps(t["sections"], ensure_ascii=False).replace("\\n", " ").replace('\\"', "").replace("\\\\|", "")):
                sys.exit("Formula marks (LaTeX) in the text of: " + t["title"])
        return out

    def build(self, chapters, subject, rubric, *, store_key=None,
              analogies=None, flashcards=None, presets=None, diagram=None, speech=(), spotters=(), footer=None):
        """Write everything this portal publishes.

        chapters    the topics in order: id, title, category, sections [{title, content}], and optionally clinical_pearl, key_points (each "Heading: text"), comparisons,
                    must_draw, viva_questions, flashcards, analogy, pictures [{title, svg or src}], tags, essay_prompt
        subject     the subject's name in the footer of the PDF
        rubric      the marking scheme of a 15-mark answer
        analogies, flashcards, presets  extra content by topic id; diagram(id, title) returns an SVG
        speech      [short form, words to read aloud instead]
        spotters    [{title, clue, diagnosis, viva_pearl}] for the Spotters page
        store_key   first part of the reader's saved notes and progress; never change it for a published portal
        """
        t = self.t
        lean(CORE_DIR, SOURCES)
        sheet = next((i for i, ch in enumerate(chapters) if "cheat_sheet" in ch["id"]), len(chapters) - 1)
        self.facts = {"rubric": rubric, "store_key": store_key or self.key, "speech": list(speech), "sheet": sheet}
        sorted_topics = self.topics(chapters, analogies=analogies, flashcards=flashcards, presets=presets, diagram=diagram)
        spots = [{"title": s["title"], "clue": s["clue"], "answer": s["diagnosis"], "note": s.get("viva_pearl")} for s in spotters]
        self.place_clues(sorted_topics, spots, sheet)
        topics = [self.finish(x) for x in sorted_topics]
        base = t["pdfName"][:-4]
        self.write(base + ".md", print_notes.markdown(self, sorted_topics))
        self.write("index.html", self.page(topics, spots))
        self.write("topics.json", json.dumps(self.registry(topics), indent=1, ensure_ascii=False) + "\n")
        self.write("sw.js", SERVICE_WORKER.replace("@@KEY@@", self.key))
        size = lambda n: os.path.getsize(os.path.join(self.base_dir, n)) / 1024
        print(f"{len(topics)} topics, page {size('index.html'):.0f} KB, {len(spots)} spotters.")
        if os.environ.get("VAULT_SKIP_PDF"):
            print("PDF skipped (VAULT_SKIP_PDF is set).")
            return
        work = tempfile.mkdtemp(prefix="vault_pdf_")
        try:
            page, raw = os.path.join(work, "notes.html"), os.path.join(work, "raw.pdf")
            with open(page, "w", encoding="utf-8") as f:
                f.write(print_notes.print_html(self, topics))
            compile_pdf(page, raw)
            pages = print_notes.finish_pdf(raw, os.path.join(work, "final.pdf"), topics, footer or f"BDS Clinical Vault: {subject}")
            shutil.move(os.path.join(work, "final.pdf"), os.path.join(self.base_dir, t["pdfName"]))
            print(f"{t['pdfName']}: {pages} pages, {size(t['pdfName']) / 1024:.1f} MB")
        finally:
            shutil.rmtree(work, ignore_errors=True)


BROWSERS = (
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
)


def compile_pdf(html_path, pdf_path, timeout=600):
    """Print html_path to pdf_path with Edge or Chrome. A failure stops the build and leaves the old PDF as it was."""
    browser = next((b for b in BROWSERS if os.path.exists(b)), None)
    if not browser:
        sys.exit("PDF FAILED: neither Edge nor Chrome was found.")
    work = tempfile.mkdtemp(prefix="vault_print_")
    problem = ""
    try:
        for attempt in (1, 2):
            out = os.path.join(work, f"notes{attempt}.pdf")
            cmd = [browser, "--headless", "--disable-gpu", "--no-first-run", f"--user-data-dir={os.path.join(work, f'profile{attempt}')}", "--allow-file-access-from-files",
                   "--run-all-compositor-stages-before-draw", "--no-pdf-header-footer", "--disable-pdf-tagging", "--generate-pdf-document-outline=false",
                   f"--print-to-pdf={out}", "file:///" + quote(os.path.abspath(html_path).replace(os.sep, "/"), safe="/:")]
            try:
                problem = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=timeout).stderr.decode("utf-8", "ignore").strip()[-600:]
            except subprocess.TimeoutExpired:
                problem = f"no result after {timeout} seconds"
            if os.path.exists(out):
                with open(out, "rb") as f:
                    f.seek(max(0, os.path.getsize(out) - 1024))
                    complete = b"%%EOF" in f.read()
                if complete:
                    shutil.move(out, pdf_path)
                    return
        sys.exit(f"PDF FAILED, the old file was kept. {problem}")
    finally:
        shutil.rmtree(work, ignore_errors=True)
