# -*- coding: utf-8 -*-
"""Shared build helpers for every BDS Clinical Vault portal.

Edited only in bds-vault/portal-core and copied to each portal by the sync
script, like the other portal-core files. Everything that must look the same
on every portal (icon, accent colours, book list, PDF cover) comes from here
and from design-tokens.json, so it cannot drift from site to site.
"""

import re
import textwrap
import glob
import hashlib
import html
import json
import os
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import quote

VAULT_REPO = "https://github.com/Krrish41/bds-vault"
CORE_DIR = os.path.dirname(os.path.abspath(__file__))
CHUNK_SIZE = 12

# Fields the dashboard, sidebar and router need before a topic is opened.
LIGHT_FIELDS = ("id", "slug", "title", "category", "badge", "readMinutes",
                "readingTime", "reading_time", "tags", "source")

STAR_PATH = ("12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 "
             "5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2")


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


def _rgb(hex_colour):
    h = hex_colour.lstrip("#")
    return ", ".join(str(int(h[i:i + 2], 16)) for i in (0, 2, 4))


class Portal:
    """One portal's identity, read from design-tokens.json."""

    def __init__(self, key, base_dir):
        self.key = key
        self.base_dir = base_dir
        self.tokens = load_tokens()
        self.t = self.tokens["portals"][key]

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
        rgb = _rgb(t["accentPrimary"])
        shared = ("--accent-light: rgba({0}, 0.12); --accent-glow: rgba({0}, 0.18); "
                  "--border-accent: rgba({0}, 0.32); --accent-rgb: {0}; "
                  "--accent-strong: {1}; --progress-gradient: {2}; --accent-btn-bg: {3}; "
                  "--accent-btn-hover: {4}; --accent-btn-border: {5};").format(
                      rgb, t["accentPrimary"], t["progressGradient"], t["accentBtnBg"], t["accentBtnHover"], t["accentBtnBorder"])
        neutral = {"bg-base": ("bg-base",), "bg-surface": ("bg-surface", "bg-card", "bg-glass"), "bg-elevated": ("bg-card-hover", "bg-surface-elevated"),
                   "bg-surface-2": ("bg-surface-2",), "border-color": ("border-color",), "border-strong": ("border-strong",),
                   "text-primary": ("text-primary",), "text-secondary": ("text-secondary",), "text-muted": ("text-muted",)}

        def surfaces(values):
            return " ".join("--%s: %s;" % (name, values[k]) for k, names in neutral.items() for name in names)

        dark = "--accent-primary: {0}; --accent-text: {0}; --border-active: {0}; {1}".format(t["accentInkDark"], shared) + " " + surfaces(self.tokens["neutrals"])
        light = "--accent-primary: {0}; --accent-text: {0}; --border-active: {0}; {1}".format(t["accentInkLight"], shared) + " " + surfaces(self.tokens["neutralsLight"])
        return ('<style id="portalAccent">html, html[data-theme="dark"], html[data-theme="dark"] body {{ {0} }} '
                'html[data-theme="light"], html[data-theme="light"] body {{ {1} }}</style>').format(dark, light)

    def dashboard_json(self):
        """What the shared dashboard header shows: name, description, icon and the study-tool icons."""
        tools = {k: v.replace("{gid}", "tool_" + k) for k, v in self.tokens["toolIcons"].items()}
        return json.dumps({"name": self.t["name"], "about": self.t["description"], "icon": self.icon("heroIcon"), "barIcon": self.icon("barIcon"),
                           "hubIcon": icon_svg(self.tokens["portals"]["vault"], "hubIcon"), "tools": tools}, ensure_ascii=False)

    # --------------------------------------------------------------- books

    def sources_json(self):
        return json.dumps(self.t.get("sources", []), ensure_ascii=False)

    # ----------------------------------------------------------- PDF cover

    def print_cover(self, topic_count):
        """Cover page of the Master Notes PDF: icon, books with their codes, star link."""
        t = self.t
        accent = t["accentInkLight"]
        rows = []
        for s in t.get("sources", []):
            code = ("<strong>%s</strong> " % html.escape(s["code"])) if s["code"] else ""
            by = (" <span style='color:#475569'>(%s)</span>" % html.escape(s["authors"])) if s["authors"] else ""
            pages = ("<br><span style='color:#475569; font-size:8.5pt'>%s</span>" % html.escape(s["pages"])) if s["pages"] else ""
            rows.append("<li style='margin-bottom:6px'>%s%s%s%s</li>" % (code, html.escape(s["title"]), by, pages))
        return """
<div style="page-break-after: always; break-after: page; padding: 40px 10px 0; font-family: 'Plus Jakarta Sans', 'Segoe UI', sans-serif; color: #0f172a; text-align: left;">
  <div style="width: 84px; height: 84px; margin-bottom: 26px;">{icon}</div>
  <div style="font-size: 9pt; font-weight: 700; color: {accent};">BDS Clinical Vault &middot; {paper}</div>
  <div style="font-family: 'Newsreader', Georgia, serif; font-size: 32pt; font-weight: 700; line-height: 1.15; margin: 8px 0 6px;">{name}</div>
  <div style="font-size: 13pt; font-weight: 600; color: #334155; margin-bottom: 26px;">Master Notes: {count} topics for the 15-mark university examination</div>
  <div style="font-size: 10.5pt; line-height: 1.6; color: #1e293b; max-width: 620px; margin-bottom: 24px;">{desc}</div>
  <div style="font-size: 10pt; font-weight: 700; margin-bottom: 8px;">Books behind these notes</div>
  <ul style="font-size: 10pt; line-height: 1.5; padding-left: 18px; margin: 0 0 28px; max-width: 640px;">{rows}</ul>
  {star}
  <div style="font-size: 9.5pt; color: #475569; margin-top: 16px;">Live site: <a href="{live}" style="color: {accent};">{live}</a></div>
</div>
""".format(icon=self.icon("coverIcon"), accent=accent, paper=html.escape(t["paper"]), name=html.escape(t["name"]),
           count=topic_count, desc=html.escape(t["description"]), rows="".join(rows), star=self.star_box(), live=t["liveUrl"])

    def star_box(self):
        """Link to the GitHub repository, used on the first and last page of the PDF."""
        return """<div style="border: 1.5px solid {accent}; border-radius: 10px; padding: 12px 16px; max-width: 640px; page-break-inside: avoid; break-inside: avoid;">
    <a href="{repo}" style="color: {accent}; font-weight: 700; font-size: 11pt; text-decoration: none;"><svg width="15" height="15" viewBox="0 0 24 24" fill="{accent}" stroke="{accent}" stroke-width="2" stroke-linejoin="round" style="vertical-align: -2px; margin-right: 6px;"><polygon points="{star}"/></svg>Star BDS Clinical Vault on GitHub</a>
    <div style="font-size: 9pt; color: #334155; margin-top: 4px;">These notes are free. If they help you, a star helps other students find them: <a href="{repo}" style="color: {accent};">{repo}</a></div>
  </div>""".format(accent=self.t["accentInkLight"], repo=VAULT_REPO, star=STAR_PATH)

    def print_closing(self):
        return """
<div style="page-break-before: always; break-before: page; padding-top: 60px; font-family: 'Plus Jakarta Sans', 'Segoe UI', sans-serif; color: #0f172a;">
  <div style="font-family: 'Newsreader', Georgia, serif; font-size: 20pt; font-weight: 700; margin-bottom: 14px;">End of {name} Master Notes</div>
  {star}
</div>
""".format(name=html.escape(self.t["name"]), star=self.star_box())

    def topic_map_svg(self, title, points):
        """One-page answer map for a topic that has no hand-drawn diagram: its own key points, one box each."""
        accent = self.t["accentInkDark"]
        points = [re.sub(r"[*`]+", "", re.sub(r"<[^>]+>", "", str(p))).strip() for p in points if str(p).strip()][:8]
        cols, width, gap, pad, line = 2, 372, 16, 14, 17
        rows, boxes = [], []
        for i, p in enumerate(points):
            head, sep, rest = p.partition(":")
            if not sep or len(head) > 46:
                head, rest = "", p
            boxes.append((i + 1, textwrap.wrap(head, 40), textwrap.wrap(rest.strip(), 49)))
        for i in range(0, len(boxes), cols):
            pair = boxes[i:i + cols]
            rows.append((pair, max(len(h) + len(b) for _, h, b in pair) * line + pad * 2 + 6))
        head_lines = textwrap.wrap(title, 62)
        y = 30 + len(head_lines) * 24
        height = y + sum(h + gap for _, h in rows) + 8
        esc = html.escape
        out = ['<svg viewBox="0 0 800 %d" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="%s" style="width:100%%; height:auto; font-family:\'Plus Jakarta Sans\',sans-serif; background:#0f172a; border-radius:12px;">' % (height, esc("Answer map: " + title, quote=True)),
               '<rect width="800" height="%d" fill="#0b1120" rx="12"/>' % height]
        for i, l in enumerate(head_lines):
            out.append('<text x="400" y="%d" fill="%s" font-size="18" font-weight="700" text-anchor="middle">%s</text>' % (32 + i * 24, accent, esc(l)))
        for pair, h in rows:
            for c, (n, hd, body) in enumerate(pair):
                w = width if len(pair) == 2 else width * 2 + gap
                x = 20 + c * (width + gap)
                if len(pair) == 1:
                    body = textwrap.wrap(" ".join(body), 104)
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

    @staticmethod
    def inline(text):
        """Bold and italic marks of the content files as HTML, for the printed notes. Code first, so marks inside it stay as written."""
        codes = []
        out = re.sub(r"`[^`]+`", lambda m: f"\ue000{codes.append(m.group(0)) or len(codes) - 1}\ue001", str(text))
        out = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", out)
        out = re.sub(r"(?<![*\w])\*([^*\s][^*]*?)\*(?![*\w])", r"<em>\1</em>", out)
        return re.sub("\ue000(\\d+)\ue001", lambda m: f"<code>{codes[int(m.group(1))][1:-1]}</code>", out)

    @staticmethod
    def box_text(code):
        """A text box drawn with lines: bold marks become HTML, and the cell keeps its width so the lines still meet."""
        def cell(part, last):
            marks = part.count("**")
            part = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", part).replace("**", "")
            return part + ("" if last or not marks else " " * (2 * marks - (part[-1:] != " ")))
        rows = [line.split("\u2502") for line in code.split("\n")]
        return "\n".join("\u2502".join(cell(c, i == len(r) - 1) for i, c in enumerate(r)) for r in rows)

    def print_section(self, text, parse, clean):
        """One section of the printed notes. `parse` is the portal's own formatter; this corrects what it gets wrong:
        spacing inside text boxes, boxes wider than the page, #### headings, and leftover text marks."""
        boxes = [m.strip("\n").rstrip() for m in re.findall(r"```(?:[a-zA-Z0-9_\-]+)?\n?([\s\S]*?)```", text)]
        out = parse(text)
        found = re.findall(r"<pre[^>]*><code>[\s\S]*?</code></pre>", out)
        assert len(found) == len(boxes), f"{len(boxes)} boxes in the text, {len(found)} printed"
        for i, old in enumerate(found):
            out = out.replace(old, f"\ue002{i}\ue003", 1)
        out = re.sub(r'<p class="content-para">#{4,6} (.*?)</p>', r'<h4 class="sub-heading">\1</h4>', out)
        out = re.sub(r"`([^`<\n]+)`", r"<code>\1</code>", out)
        out = re.sub(r"\*\*([^*<\n]+?)\*\*", r"<strong>\1</strong>", out)
        out = re.sub(r"\*\*(:?</h\d>)", r"\1", out)
        for i, old in enumerate(found):
            lines = [clean(l) if "$" in l or "\\" in l else l for l in boxes[i].split("\n")]
            size = min(8, round(8 * 94 / max(map(len, lines)), 1))
            body = self.box_text("\n".join(lines).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))
            start = re.match(r"<pre[^>]*>", old).group(0).replace("overflow-x: auto", "overflow: visible").replace("font-size: 8pt", f"font-size: {size:g}pt")
            out = out.replace(f"\ue002{i}\ue003", f'{start}<code style="padding: 0; background: none; font-size: inherit;">{body}</code></pre>')
        return out

    @staticmethod
    def summary(text, limit=220):
        """The first lines of a section for its card: no tables, headings or flow charts, and no mark cut in half."""
        text = re.sub(r"```.*?(```|\Z)", " ", text, flags=re.S)
        lines = [l.strip() for l in text.split("\n") if l.strip() and not l.strip().startswith(("|", "#"))]
        out = " ".join(lines)
        if len(out) > limit:
            out = out[:limit].rsplit(" ", 1)[0]
            while " " in out and (out.count("`") % 2 or re.sub(r"`[^`]*`", "", out).count("**") % 2):
                out = out.rsplit(" ", 1)[0]
            out = re.sub(r"[\s(*:;,]+$", "", out) + "..."
        return out if len(out) > 3 else "Shown as a table or flow chart in the full answer."

    def player_html(self, icons):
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
                <button class="player-title" onclick="openAudioSectionModal()" title="Choose what to listen to">
                    <span class="player-section"><strong id="audioDockTrackTitle">15-Mark Answer</strong>{chevron.format(16)}</span>
                    <span class="player-topic" id="audioDockChapterTitle"></span>
                </button>
                <div class="player-buttons">
                    <button class="player-btn player-skip" onclick="prevAudioTrack()" title="Previous topic" aria-label="Previous topic">{icons["prev_track"]}</button>
                    <button class="player-btn player-play" onclick="togglePlayPauseAudio()" id="audioDockPlayPauseBtn" aria-label="Play">{icons["play"]}</button>
                    <button class="player-btn player-skip" onclick="nextAudioTrack()" title="Next topic" aria-label="Next topic">{icons["next_track"]}</button>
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
                        <button class="player-btn" onclick="closeAudioDock()" title="Stop and close" aria-label="Stop and close">{icons["close"]}</button>
                    </div>
                </div>
            </div>
        </section>"""

    def markdown_header(self):
        """Book key and star link for the Markdown edition."""
        lines = ["**[Star BDS Clinical Vault on GitHub](%s)** if these notes help you.\n" % VAULT_REPO,
                 "**Books behind these notes**\n"]
        for s in self.t.get("sources", []):
            code = "**%s** = " % s["code"] if s["code"] else ""
            by = " (%s)" % s["authors"] if s["authors"] else ""
            pages = ". %s" % s["pages"] if s["pages"] else ""
            lines.append("- %s%s%s%s" % (code, s["title"], by, pages))
        return "\n".join(lines) + "\n"

    # -------------------------------------------------------- split loading

    def split_chapters(self, chapters):
        """Write the full topics to data/topics-NN.js in small files and return (light_json, files_json).

        The page starts with only titles and categories; CoreEngine loads the
        file a topic lives in when that topic is opened.
        """
        data_dir = os.path.join(self.base_dir, "data")
        os.makedirs(data_dir, exist_ok=True)
        light = [{k: ch[k] for k in LIGHT_FIELDS if k in ch} for ch in chapters]
        for ch in light:  # tags that only repeat the topic's own fields are rebuilt by the search
            if set(ch.get("tags") or []) <= {ch.get("category"), ch.get("slug"), ch.get("id"), self.key}:
                ch.pop("tags", None)
        files, written = [], set()
        for n, start in enumerate(range(0, len(chapters), CHUNK_SIZE)):
            part = {start + i: {k: v for k, v in ch.items() if k not in LIGHT_FIELDS}
                    for i, ch in enumerate(chapters[start:start + CHUNK_SIZE])}
            body = "CoreEngine.addTopics(%s);\n" % json.dumps(part, ensure_ascii=False).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
            name = "topics-%02d.js" % (n + 1)
            with open(os.path.join(data_dir, name), "w", encoding="utf-8", newline="\n") as f:
                f.write(body)
            written.add(name)
            files.append("data/%s?v=%s" % (name, hashlib.sha256(body.encode("utf-8")).hexdigest()[:10]))
        for old in glob.glob(os.path.join(data_dir, "topics-*.js")):
            if os.path.basename(old) not in written:
                os.remove(old)
        return (json.dumps(light, ensure_ascii=False).replace("</", "<\\/"),
                json.dumps({"size": CHUNK_SIZE, "files": files}))

    def core_version(self):
        """Short hash of the shared files, so browsers never mix old and new ones."""
        h = hashlib.sha256()
        for name in ("core-shell.css", "core-engine.js"):
            with open(os.path.join(CORE_DIR, name), "rb") as f:
                h.update(f.read())
        return h.hexdigest()[:10]


BROWSERS = (
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
)


def compile_pdf(html_path, pdf_path, timeout=300):
    """Print html_path to pdf_path. The old PDF is replaced only by a complete new one; a failure stops the build."""
    if os.environ.get("VAULT_SKIP_PDF"):
        print("PDF skipped (VAULT_SKIP_PDF is set).")
        return
    browser = next((b for b in BROWSERS if os.path.exists(b)), None)
    if not browser:
        sys.exit("PDF FAILED: neither Edge nor Chrome was found.")
    work = tempfile.mkdtemp(prefix="vault_pdf_")
    try:
        problem = ""
        for attempt in (1, 2):
            out = os.path.join(work, f"notes{attempt}.pdf")
            cmd = [
                browser, "--headless", "--disable-gpu", "--no-first-run",
                f"--user-data-dir={os.path.join(work, f'profile{attempt}')}",
                "--run-all-compositor-stages-before-draw", "--no-pdf-header-footer",
                f"--print-to-pdf={out}",
                "file:///" + quote(os.path.abspath(html_path).replace(os.sep, "/"), safe="/:"),
            ]
            try:
                res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=timeout)
                problem = res.stderr.decode("utf-8", "ignore").strip()[-600:]
            except subprocess.TimeoutExpired:
                problem = f"no result after {timeout} seconds"
            if os.path.exists(out):
                with open(out, "rb") as f:
                    f.seek(max(0, os.path.getsize(out) - 1024))
                    complete = b"%%EOF" in f.read()
                if complete:
                    shutil.move(out, pdf_path)
                    print(f"PDF written: {os.path.basename(pdf_path)} ({os.path.getsize(pdf_path) / 1048576:.2f} MB)")
                    return
        sys.exit(f"PDF FAILED, the old file was kept: {os.path.basename(pdf_path)}. {problem}")
    finally:
        shutil.rmtree(work, ignore_errors=True)
