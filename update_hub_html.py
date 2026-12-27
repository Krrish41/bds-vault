#!/usr/bin/env python3
"""
BDS Clinical Vault: builds the hub page.

Reads   portal-core/design-tokens.json   names, colours, icons, descriptions, marking schemes
        topics.snapshot.json             every topic of every portal: their topics.json files in one
Writes  index.html, hub-topics.js (the list the search reads), sw.js, favicon.svg
        hub.min.css, hub.min.js          hub.css and hub.js without their comments: what browsers load

hub.css and hub.js are written by hand. The bar, the menus, the dialogs and the timer are the portals' own
(portal-core/core-shell.css and core-engine.js). A new subject needs an entry in design-tokens.json and nothing here.
"""

import hashlib
import html
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "portal-core"))
import portal_build  # noqa: E402

YEARS = {3: "III", 4: "IV"}
WORDS = "no one two three four five six seven eight nine ten eleven twelve".split()
TOOLS = [("voice", "audio", "Voice Walk"), ("exam", "simulator", "Exam"), ("spotters", "spotters", "Spotters"),
         ("flash", "flashcards", "Flashcards"), ("diagrams", "diagrams", "Diagrams"), ("cheat", "cheatsheet", "Cheat sheet")]

# Test, normal value, limit for treatment in the chair, what to do beyond it
LAB = [
    ("Haemoglobin", "Men 13.5 to 17.5 g/dL, women 12.0 to 15.5 g/dL", "10 g/dL or more", "Postpone elective surgery."),
    ("Platelet count", "150,000 to 450,000 /mm³", "Above 50,000 /mm³ for a routine extraction, above 80,000 to 100,000 /mm³ for major surgery",
     "Postpone surgery, ask the haematologist, consider a platelet transfusion."),
    ("Prothrombin time and INR", "PT 11 to 13.5 seconds, INR 0.8 to 1.1", "INR up to 2.5 to 3.0, with local haemostatic agents", "Ask the physician about the anticoagulant. Use local haemostatic agents."),
    ("Bleeding time (Ivy)", "2 to 7 minutes", "Less than 10 minutes", "Look for antiplatelet drugs (aspirin, clopidogrel), a platelet disorder or von Willebrand disease."),
    ("Clotting time (Lee-White)", "5 to 11 minutes", "Abnormal above 15 minutes", "Suspect a missing coagulation factor."),
    ("Fasting blood glucose", "70 to 99 mg/dL. Impaired 100 to 125, diabetes 126 or more", "Below 126 mg/dL, and below 180 mg/dL after a meal", "The surgical wound may become infected. Treat an acute odontogenic infection first."),
    ("HbA1c", "Below 5.7%", "Below 7.0% is well controlled, below 8.0% is moderately safe", "Above 8.5%, avoid elective major flaps: infection and slow healing are more likely. Consider an antimicrobial beforehand."),
    ("Absolute neutrophil count", "1,500 to 8,000 /mm³", "Above 1,000 /mm³", "From 500 to 1,000, give antibiotic prophylaxis. Below 500, postpone elective treatment."),
    ("Serum creatinine", "0.6 to 1.2 mg/dL", "Up to 1.5 mg/dL", "Take care with NSAIDs and reduce the dose of antibiotics."),
    ("Blood pressure (JNC 7)", "Below 120/80 mmHg. Stage 1 is 140 to 159 over 90 to 99", "Below 160/100 mmHg", "Stage 2, 160/100 or more: postpone elective surgery and limit adrenaline."),
]

PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>BDS Clinical Vault: exam notes for Year III and Year IV</title>
    <meta name="description" content="@@ABOUT@@">
    <link rel="canonical" href="@@URL@@">
    <meta property="og:title" content="BDS Clinical Vault">
    <meta property="og:description" content="@@ABOUT@@">
    <meta property="og:image" content="@@URL@@icon-512.png">
    <meta property="og:url" content="@@URL@@">
    <link rel="icon" type="image/svg+xml" href="favicon.svg?v=@@ICON_V@@">
    <link rel="alternate icon" href="favicon.ico?v=@@ICON_V@@">
    <link rel="apple-touch-icon" href="apple-touch-icon.png?v=@@ICON_V@@">
    <link rel="manifest" href="manifest.json?v=@@ICON_V@@">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black">
    <meta name="apple-mobile-web-app-title" content="BDS Clinical Vault">
    <meta name="color-scheme" content="light dark">
    <meta name="theme-color" content="#121514" id="metaThemeColor">
    <script>
    // The saved theme, before anything is drawn
    (function () {
        var light = false;
        try { light = (localStorage.getItem('bds.theme') || localStorage.getItem('bds_vault_theme')) === 'light'; } catch (e) {}
        var root = document.documentElement, theme = light ? 'light' : 'dark';
        root.setAttribute('data-theme', theme);
        root.classList.add(theme);
        root.style.colorScheme = theme;
    })();
    </script>
    <script defer src="portal-core/core-engine.min.js?v=@@V@@"></script>
    <script defer src="hub.min.js?v=@@V@@"></script>
    <link rel="stylesheet" href="portal-core/core-shell.min.css?v=@@V@@">
    <link rel="stylesheet" href="hub.min.css?v=@@V@@">
    @@ACCENT@@
</head>
<body class="hub" data-topics="hub-topics.js?v=@@TOPICS_V@@">
    <a class="skip-link" href="#main">Skip to the subjects</a>
    <header class="portal-topbar" data-testid="hub-header">
        <a class="bar-btn bar-up" href="./" data-testid="hub-home">@@ICON@@<span class="hub-name">BDS Clinical Vault</span></a>
        <div class="bar-right">
            <div class="pop-wrap"><button type="button" class="bar-btn bar-word" id="timerBtn" data-testid="focus-timer" data-pop="timerPop" aria-expanded="false" title="Focus timer" aria-label="Focus timer">@@CLOCK@@<span id="timerText">Timer</span></button>
                <div class="pop timer-pop" id="timerPop" hidden><p>Focus timer</p><strong id="timerBig">25:00</strong><div><button type="button" class="btn primary" id="timerStart" onclick="BdsTimer.toggle()">Start</button><button type="button" class="btn" id="timer25" onclick="BdsTimer.reset(25)">25</button><button type="button" class="btn" id="timer50" onclick="BdsTimer.reset(50)">50</button></div></div></div>
            <button type="button" class="bar-btn theme-btn" data-testid="theme-toggle" data-do="theme" title="Light or dark" aria-label="Light or dark">@@MOON@@@@SUN@@</button>
            <div class="pop-wrap"><button type="button" class="bar-btn" data-testid="topbar-overflow" data-pop="morePop" aria-expanded="false" title="More" aria-label="More">@@DOTS@@</button>
                <div class="pop" id="morePop" hidden><button type="button" data-do="save" data-testid="save-work">Save my progress to a file</button><button type="button" data-do="load" data-testid="load-work">Bring my progress back</button><button type="button" data-do="report" data-testid="feedback">Report a mistake</button><a href="@@REPO@@" target="_blank" rel="noopener" data-testid="star-vault">Star on GitHub</a></div></div>
        </div>
        <input type="file" id="workFile" accept="application/json,.json" hidden>
    </header>
    <main id="main" tabindex="-1">
        <section class="intro"><h1>BDS exam notes for Year III and Year IV</h1><p>@@COUNT@@ topics in @@SUBJECT_COUNT@@ subjects: 15-mark answers, viva questions, flashcards, labelled diagrams and audio.</p></section>
        <div class="find" role="search">@@SEARCH@@<input type="search" id="search" data-testid="search" placeholder="Search every topic" aria-label="Search every topic" autocomplete="off" enterkeyhint="search"><button type="button" id="searchClear" aria-label="Clear the search" hidden>@@CLOSE@@</button></div>
        <div class="found" id="found" hidden><p id="foundCount" role="status"></p><div class="found" id="foundList"></div></div>
        <div id="home">
            <a class="go-on" id="goOn" data-testid="go-on" hidden></a>
            <section class="subjects" aria-label="Subjects">
                <div class="years"><div role="tablist" aria-label="Year" data-testid="year-tabs">@@YEAR_TABS@@</div><span id="yearDone" data-testid="progress"></span></div>
                @@GRIDS@@
            </section>
            <section class="tools" aria-label="Study tools" data-testid="tools-band"><h2>Study tools</h2><div class="tools-row">@@TOOLS@@</div></section>
            <section class="quick"><h2>Quick reference</h2><div class="lines"><button type="button" data-do="lab" data-testid="lab-values"><span>Lab values and the limits for treatment</span></button><button type="button" data-do="marks" data-testid="marking-schemes"><span>How the 15 marks of an answer are given</span></button></div></section>
        </div>
    </main>
    <script>
    // A file of code did not come, or the browser is too old for it: the page says why its search and its buttons do nothing. That is why this part is written in the old way.
    window.addEventListener('load', function () {
        if (document.querySelector('[role=tab][aria-selected]')) return;
        document.querySelector('.find').hidden = true;
        document.querySelector('.intro').insertAdjacentHTML('beforeend', '<div role="alert"><p>The search and the study tools did not load. Check the connection and try again. The subjects can be opened all the same.</p><p><button type="button" class="btn primary" onclick="location.reload()">Try again</button></p></div>');
    });
    </script>
    <template id="labText"><table class="lab"><thead><tr><th>Test</th><th>Normal</th><th>Safe for treatment</th><th>Beyond that</th></tr></thead><tbody>@@LAB@@</tbody></table></template>
    <script>window.HUB_SUBJECTS = @@SUBJECTS@@;</script>
    <script type="speculationrules">{"prefetch": [{"where": {"selector_matches": ".subject h2 a, .go-on"}, "eagerness": "moderate"}]}</script>
</body>
</html>
"""


def read(*path):
    with open(os.path.join(HERE, *path), encoding="utf-8") as f:
        return f.read()


def write(name, text):
    with open(os.path.join(HERE, name), "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def esc(text):
    return html.escape(str(text), quote=True)


def line_icon(name, size=18):
    """The same line icons the portals' bar draws, taken from core-engine.js."""
    shape = re.search(r"\b%s: '([^']+)'" % name, read("portal-core", "core-engine.js")).group(1)
    return ('<svg%s width="%d" height="%d" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>'
            % (' class="%s"' % name if name in ("moon", "sun") else "", size, size, shape))


def quiet(svg):
    """An icon beside its name: a screen reader passes it by."""
    return svg.replace("<svg ", '<svg aria-hidden="true" ', 1)


def card(key, token, total):
    return (f'<article class="subject" id="{key}" data-testid="hub-card-{key}" style="--ink-d: {token["accentInkDark"]}; --ink-l: {token["accentInkLight"]}">{quiet(portal_build.icon_svg(token, "card_" + key))}'
            f'<h2><a href="{token["liveUrl"]}" data-testid="launch-portal">{esc(token["name"])}</a></h2><p>{esc(token["description"])}</p>'
            f'<footer><span class="how-far">{total} topics</span><div class="bar" hidden><i></i></div><a href="{token["liveUrl"]}{token["pdfName"]}" target="_blank" rel="noopener" data-testid="portal-pdf" aria-label="{esc(token["name"])}: all notes as a PDF">PDF</a></footer></article>')


def main():
    portal_build.lean(portal_build.CORE_DIR, portal_build.SOURCES)
    portal_build.lean(HERE, ("hub.css", "hub.js"))
    tokens = json.loads(read("portal-core", "design-tokens.json"))
    topics = json.loads(read("topics.snapshot.json"))["portals"]
    vault = portal_build.Portal("vault", HERE)
    subjects = [(k, t) for k, t in tokens["portals"].items() if k != "vault"]
    total = sum(len(topics[k]) for k, _ in subjects)

    # One short row for each topic: title, address, number of its group
    rows = {}
    for key, token in subjects:
        groups = list(dict.fromkeys(t["category"] for t in topics[key]))
        rows[key] = {"c": groups, "t": [[t["title"], t["id"], groups.index(t["category"])] for t in topics[key]]}
        assert all(t["url"] == token["liveUrl"] + "#/topic/" + t["id"] for t in topics[key]), key
    list_js = "window.HUB_TOPICS=" + json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + ";\n"
    write("hub-topics.js", list_js)

    facts = {k: {"name": t["name"], "year": t["year"], "url": t["liveUrl"], "total": len(topics[k]), "store": t.get("storeKey", k), "scheme": t["markingScheme"]} for k, t in subjects}
    grids = "".join(f'<div class="grid" id="grid{y}" role="tabpanel" aria-labelledby="year{y}" data-testid="year-panel-{y}">' + "".join(card(k, t, len(topics[k])) for k, t in subjects if t["year"] == y) + "</div>" for y in YEARS)
    lab = "".join(f'<tr><td>{esc(a)}</td><td data-of="Normal">{esc(b)}</td><td data-of="Safe">{esc(c)}</td><td data-of="Beyond">{esc(d)}</td></tr>' for a, b, c, d in LAB)
    ours = "".join(read(*p) for p in (("hub.min.css",), ("hub.min.js",), ("portal-core", "core-shell.min.css"), ("portal-core", "core-engine.min.js")))
    fill = {
        "ABOUT": f"Free exam notes for BDS Year III and Year IV: {total:,} topics in {WORDS[len(subjects)]} subjects, with 15-mark answers, viva questions, flashcards, labelled diagrams and audio.",
        "URL": tokens["portals"]["vault"]["liveUrl"], "REPO": portal_build.VAULT_REPO, "ACCENT": vault.accent_style(), "ICON": quiet(vault.icon("barIcon")), "ICON_V": vault.icon_version(),
        "V": hashlib.sha256(ours.encode("utf-8")).hexdigest()[:10], "TOPICS_V": hashlib.sha256(list_js.encode("utf-8")).hexdigest()[:10],
        "COUNT": f"{total:,}", "SUBJECT_COUNT": WORDS[len(subjects)], "CLOCK": line_icon("clock", 19), "MOON": line_icon("moon"), "SUN": line_icon("sun"), "SEARCH": line_icon("search", 20), "CLOSE": line_icon("close"),
        "DOTS": re.search(r"const DOTS = '([^']+)'", read("portal-core", "core-engine.js")).group(1),
        "YEAR_TABS": "".join(f'<button type="button" class="word" role="tab" id="year{y}" data-testid="year-tab-{y}" aria-controls="grid{y}">Year {roman}</button>' for y, roman in YEARS.items()),
        "GRIDS": grids, "LAB": lab, "SUBJECTS": json.dumps(facts, ensure_ascii=False).replace("</", "<\\/"),
        "TOOLS": "".join(f'<button type="button" data-do="tool" data-page="{page}" data-testid="tool-{page}"><span aria-hidden="true">{tokens["toolIcons"][art].replace("{gid}", "tool_" + art)}</span>{name}</button>' for art, page, name in TOOLS),
    }
    write("index.html", re.sub(r"@@([A-Z_]+)@@", lambda m: fill[m.group(1)], PAGE))
    write("sw.js", portal_build.SERVICE_WORKER.replace("@@KEY@@", "hub"))
    write("favicon.svg", vault.icon("vault") + "\n")
    print(f"Hub: {total} topics in {len(subjects)} subjects, page {os.path.getsize(os.path.join(HERE, 'index.html')) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
