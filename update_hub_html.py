#!/usr/bin/env python3
"""
BDS Clinical Vault: hub page generator.

Reads portal-core/design-tokens.json (names, colours, icons, descriptions, marking schemes) and
topics.snapshot.json (every topic of every portal), and writes:
  index.html      the page
  hub-topics.js   the topic list, loaded after the page has drawn

Every subject card, progress segment and search group is made by the same code from the tokens, so a
new subject needs no edit here. Run sync_portal_core.py --full to refresh the snapshot first.
"""

import hashlib
import html
import json
import os
import re

HUB_DIR = os.path.dirname(os.path.abspath(__file__))
INDEX_PATH = os.path.join(HUB_DIR, "index.html")
SNAPSHOT_PATH = os.path.join(HUB_DIR, "topics.snapshot.json")
TOKENS_PATH = os.path.join(HUB_DIR, "portal-core", "design-tokens.json")

# 1. Load Registry Snapshot & Design Tokens
with open(SNAPSHOT_PATH, "r", encoding="utf-8") as f:
    snapshot = json.load(f)
with open(TOKENS_PATH, "r", encoding="utf-8") as f:
    tokens_data = json.load(f)

portals = snapshot["portals"]
portal_tokens = tokens_data.get("portals", {})

SUBJECTS = [(k, t, portals.get(k, [])) for k, t in portal_tokens.items() if k != "vault"]
YEARS = {3: "III", 4: "IV"}
by_year = {y: [s for s in SUBJECTS if s[1].get("year") == y] for y in YEARS}
year_topics = {y: sum(len(t) for _, _, t in by_year[y]) for y in YEARS}
total_topics = sum(year_topics.values())
VAULT = portal_tokens["vault"]
REPO_URL = "https://github.com/Krrish41/bds-vault"
print(f"Topics: {total_topics} (Year III: {year_topics[3]}, Year IV: {year_topics[4]})")


def esc(text):
    return html.escape(str(text), quote=True)


def icon(token, gid):
    return token["icon"].replace("{gid}", gid)


# Helper for display titles
def get_short_title(title):
    cleaned = re.sub(r'^(Chapter\s*\d+[:.]*|\d+[\.:\s]+)', '', title, flags=re.IGNORECASE).strip()
    if ':' in cleaned:
        cleaned = cleaned.split(':')[0].strip()
    if ' & ' in cleaned and len(cleaned) > 24:
        parts = cleaned.split(' & ')
        cleaned = parts[0].strip()
    if len(cleaned) > 28:
        cleaned = cleaned[:26].strip() + '…'
    return cleaned

def ink_vars(tok):
    """Per-subject colours; the page CSS picks the dark or light ink from the theme."""
    return (f"--c: {tok['accentPrimary']}; --ink-d: {tok['accentInkDark']}; --ink-l: {tok['accentInkLight']}; "
            f"--grad: {tok['progressGradient']}; --btn: {tok['accentBtnBg']}; --btn-h: {tok['accentBtnHover']};")


PDF_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg>'


def card_html(key, tok, topics):
    url = tok["liveUrl"]
    bubbles = "".join(
        f'<a href="{esc(p["url"])}" target="_blank" rel="noopener" class="preview-bubble" title="{esc(p["title"])}" data-testid="hub-topic-bubble">{esc(get_short_title(p["title"]))}</a>'
        for p in topics[:4])
    return f"""
            <article class="portal-card" id="{key}" data-testid="hub-card-{key}" style="{ink_vars(tok)}">
                <div class="card-header-row">
                    <span class="card-paper-tag">{esc(tok["paper"])}</span>
                    <div class="card-essay-count"><span class="essay-count-num">{len(topics)}</span> <span class="essay-count-label">topics</span></div>
                </div>
                <div class="card-identity-row">
                    <div class="card-logo-box" aria-hidden="true">{icon(tok, "card_" + key)}</div>
                    <div class="card-title-stack">
                        <h2 class="card-portal-title editorial-heading">{esc(tok["shortName"])}</h2>
                        <span class="card-specialty-sub">{esc(tok["specialty"])}</span>
                    </div>
                </div>
                <p class="card-desc">{esc(tok["description"])}</p>
                <div class="card-topic-preview-box">
                    <div class="preview-bubbles-grid">{bubbles}</div>
                    <button type="button" class="btn-view-all-topics" data-testid="hub-view-all" onclick="openTopicPanel('{key}', this)" aria-haspopup="dialog" aria-expanded="false" aria-controls="topicPanel">View all {len(topics)} topics</button>
                </div>
                <div class="card-progress-row">
                    <div class="card-track"><div class="card-fill" id="cardFill_{key}"></div></div>
                    <span id="cardText_{key}">0 of {len(topics)} done</span>
                </div>
                <div class="card-actions-dock">
                    <a href="{url}" target="_blank" rel="noopener" class="btn-launch" data-testid="launch-portal">Open {esc(tok["shortName"])}</a>
                    <a href="{url}{tok["pdfName"]}" target="_blank" rel="noopener" class="btn-pdf" data-testid="portal-pdf" title="Master Notes PDF">{PDF_ICON} PDF</a>
                </div>
            </article>"""


def strip_html(year):
    """Progress strip of one year: only that year's subjects, each as wide as its share of the topics."""
    segs = rows = ""
    for key, tok, topics in by_year[year]:
        segs += (f'<a href="{tok["liveUrl"]}" target="_blank" rel="noopener" class="progress-strip-segment" data-portal="{key}" '
                 f'data-testid="progress-strip-segment-{key}" style="flex: {len(topics)} 1 0; {ink_vars(tok)}" '
                 f'aria-label="{esc(tok["shortName"])}, {len(topics)} topics. Open portal."><div class="segment-fill" id="stripFill_{key}"></div></a>')
        rows += (f'<div class="breakdown-row" style="{ink_vars(tok)}"><span class="breakdown-dot"></span>'
                 f'<span>{esc(tok["shortName"])}: <strong id="breakdownVal_{key}">0 / {len(topics)}</strong></span></div>')
    hidden = "" if year == 3 else " hidden"
    return f"""
        <section class="progress-strip-container" id="year{year}Strip" data-year="{year}" data-testid="progress-strip-{year}" aria-label="Year {YEARS[year]} progress"{hidden}>
            <div class="progress-strip-inner">
                <button type="button" class="progress-strip-left" aria-expanded="false" onclick="toggleBreakdown(this)" title="Show progress by subject">
                    <span>Year {YEARS[year]} progress</span>
                    <span class="progress-strip-right" id="yearStats{year}">0 of {year_topics[year]} done, 0%</span>
                </button>
                <div class="progress-strip-track" role="navigation" aria-label="Year {YEARS[year]} subjects">{segs}</div>
            </div>
            <div class="progress-breakdown-popover">{rows}</div>
        </section>"""


# Study tools that every portal has: shown once above the cards. Pressing one lists the year's subjects.
TOOLS = [
    ("audio", "voice", "Voice Walk", "Listen while you walk"),
    ("simulator", "exam", "Exam Simulator", "Mark your own answer"),
    ("spotters", "spotters", "Spotters", "Name what you see"),
    ("flashcards", "flash", "Flashcards", "Quick recall before a viva"),
    ("notes", "notes", "Master Notes", "The whole subject in one PDF"),
]
tools_html = "".join(
    f'<button type="button" class="tool-tile" data-tool="{key}" data-testid="tool-{key}" aria-expanded="false" aria-controls="toolPicker" onclick="pickTool(this)">'
    f'<span class="tool-icon" aria-hidden="true">{tokens_data["toolIcons"][art].replace("{gid}", "tool_" + key)}</span>'
    f'<span class="tool-text"><strong>{name}</strong><span>{line}</span></span></button>'
    for key, art, name, line in TOOLS)

cards_html = {y: "".join(card_html(*s) for s in by_year[y]) for y in YEARS}

# Topic list for the search box and the topic panels: loaded after the page, one short row per topic.
topic_rows = {}
for _k, _tok, _topics in SUBJECTS:
    _cats = list(dict.fromkeys(t.get("category") or _tok["name"] for t in _topics))
    topic_rows[_k] = {"c": _cats, "t": [[t["title"], t["id"], _cats.index(t.get("category") or _tok["name"])] for t in _topics]}
    assert all(t["url"] == _tok["liveUrl"] + "#/topic/" + t["id"] for t in _topics), _k
topics_js = "window.HUB_TOPICS=" + json.dumps(topic_rows, ensure_ascii=False, separators=(",", ":")) + ";\n"
with open(os.path.join(HUB_DIR, "hub-topics.js"), "w", encoding="utf-8", newline="\n") as f:
    f.write(topics_js)
topics_version = hashlib.sha256(topics_js.encode("utf-8")).hexdigest()[:10]

subjects_json = json.dumps({k: {
    "name": t["shortName"], "full": t["name"], "paper": t["paper"], "year": t["year"], "url": t["liveUrl"],
    "color": t["accentPrimary"], "btn": t["accentBtnBg"], "total": len(tp), "scheme": t["markingScheme"],
} for k, t, tp in SUBJECTS}, ensure_ascii=False)
scheme_tabs_html = "".join(
    f'<button type="button" class="rubric-tab-btn" id="rubricTabBtn-{k}" onclick="switchRubric(\'{k}\')">{esc(t["shortName"].replace(" Pro", ""))}</button>'
    for k, t, _ in SUBJECTS)
hub_version = tokens_data["version"]
# favicon.svg is the vault icon itself, so the tab, the header and the footer always match
favicon_version = hashlib.sha256(VAULT["icon"].encode("utf-8")).hexdigest()[:8]

html_content = f"""<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <meta name="description" content="Free exam notes for Year III and Year IV BDS: nine subjects with 15-mark answers, viva questions, flashcards, labelled diagrams and audio.">
    <meta name="color-scheme" content="light dark">
    <meta name="theme-color" content="#121514" id="metaThemeColor">
    <title>BDS Clinical Vault: Year III and IV exam notes</title>
    
    <!-- PWA & Device Support -->
    <link rel="manifest" href="manifest.json?v={favicon_version}">
    <link rel="icon" type="image/svg+xml" href="favicon.svg?v={favicon_version}">
    <link rel="apple-touch-icon" href="apple-touch-icon.png?v={favicon_version}">
    
    <!-- Typography -->
    <link rel="preload" href="portal-core/jakarta.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="portal-core/newsreader-600.woff2" as="font" type="font/woff2" crossorigin>

    <script>
        (function() {{
            var saved = localStorage.getItem('bds_vault_theme') || localStorage.getItem('bds.theme') || localStorage.getItem('bds_hub_theme') || 'dark';
            document.documentElement.setAttribute('data-theme', saved);
            if (saved === 'light') {{
                document.documentElement.classList.add('light');
                document.documentElement.classList.remove('dark');
            }} else {{
                document.documentElement.classList.add('dark');
                document.documentElement.classList.remove('light');
            }}
            document.documentElement.style.backgroundColor = saved === 'light' ? '#f5f7f6' : '#121514';
            document.documentElement.style.colorScheme = saved;
            var metaTheme = document.getElementById('metaThemeColor');
            if (metaTheme) metaTheme.setAttribute('content', saved === 'light' ? '#f5f7f6' : '#121514');
        }})();
    </script>

    <style>
@font-face {{ font-family: 'Newsreader'; font-style: normal; font-weight: 400 800; font-display: swap; src: url(portal-core/newsreader-600.woff2) format('woff2'); unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }}
@font-face {{ font-family: 'Plus Jakarta Sans'; font-style: normal; font-weight: 200 800; font-display: swap; src: url(portal-core/jakarta.woff2) format('woff2'); unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }}
@font-face {{ font-family: 'Plus Jakarta Sans'; font-style: normal; font-weight: 200 800; font-display: swap; src: url(portal-core/jakarta-ext.woff2) format('woff2'); unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF; }}

        /* =============================================================
           1. ECOSYSTEM DESIGN TOKENS (CALIBRATED ACCENT HUES & NEUTRALS)
           ============================================================= */
        :root {{
            --bg-base: #121514;
            --bg-surface: #1a1e1d;
            --bg-surface-elevated: #242a28;
            --bg-card: #1a1e1d;
            --bg-card-hover: #202624;
            
            --border-color: rgba(255, 255, 255, 0.11);
            --border-strong: rgba(255, 255, 255, 0.22);
            --border-subtle: rgba(255, 255, 255, 0.06);

            --text-primary: #f3f5f4;
            --text-secondary: #cdd4d1;
            --text-muted: #a8b2ae;

            --accent-emerald: #10b981;
            --accent-amber: #f59e0b;
            --accent-rose: #f43f5e;

            --vault-ink: #5eead4;
            --vault-btn: #0f766e;
            --amber-ink: #fbbf24;
            --green-ink: #4ade80;
            --tint: rgba(255, 255, 255, 0.045);
            --tint-strong: rgba(255, 255, 255, 0.09);

            --shadow-sm: 0 1px 3px rgba(0, 0, 0, 0.35);
            --shadow-md: 0 4px 14px rgba(0, 0, 0, 0.35);
            --shadow-lg: 0 12px 32px rgba(0, 0, 0, 0.5);

            --radius-sm: 8px;
            --radius-md: 12px;
            --radius-lg: 16px;
            --radius-pill: 9999px;
        }}

        [data-theme="light"] {{
            --bg-base: #f5f7f6;
            --bg-surface: #ffffff;
            --bg-surface-elevated: #ebefed;
            --bg-card: #ffffff;
            --bg-card-hover: #f5f7f6;
            
            --border-color: #dce1df;
            --border-strong: #bfc8c4;
            --border-subtle: #ebefed;

            --text-primary: #171c1a;
            --text-secondary: #3f4946;
            --text-muted: #58635f;

            --vault-ink: #115e59;
            --amber-ink: #92400e;
            --green-ink: #047857;
            --tint: rgba(15, 23, 42, 0.04);
            --tint-strong: rgba(15, 23, 42, 0.08);

            --shadow-sm: 0 1px 3px rgba(0, 0, 0, 0.06);
            --shadow-md: 0 6px 18px -4px rgba(0, 0, 0, 0.08);
            --shadow-lg: 0 14px 34px -6px rgba(0, 0, 0, 0.12);
        }}

        /* Reset & Base Setup */
        html {{
            scroll-padding-top: 76px;
            scroll-behavior: smooth;
            background-color: var(--bg-base);
            color-scheme: dark;
            overflow-x: hidden;
            max-width: 100vw;
            width: 100%;
        }}
        [data-theme="light"], body.light {{
            color-scheme: light;
        }}
        * {{
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            -webkit-tap-highlight-color: transparent;
            scrollbar-width: thin;
            scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
        }}
        ::-webkit-scrollbar {{
            width: 8px;
            height: 8px;
        }}
        ::-webkit-scrollbar-track {{
            background: transparent;
        }}
        ::-webkit-scrollbar-thumb {{
            background: var(--tint-strong);
            border-radius: 8px;
            border: 2px solid transparent;
            background-clip: content-box;
        }}
        ::-webkit-scrollbar-thumb:hover {{
            background: var(--tint-strong);
            background-clip: content-box;
        }}
        ::-webkit-scrollbar-button {{
            display: none;
        }}
        body {{
            font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
            background-color: var(--bg-base);
            color: var(--text-primary);
            line-height: 1.6;
            font-size: 15px;
            min-height: 100dvh;
            display: flex;
            flex-direction: column;
            overflow-x: hidden;
            max-width: 100vw;
            width: 100%;
            -webkit-font-smoothing: antialiased;
        }}

        /* Utility Typography */
        .editorial-heading {{
            font-family: 'Newsreader', Georgia, serif;
            font-weight: 600;
        }}
        .cinzel-brand {{
            font-family: 'Newsreader', Georgia, serif;
            font-weight: 600;
            letter-spacing: 0;
        }}
        .mono-num {{
            font-family: inherit; font-variant-numeric: tabular-nums;
            font-variant-numeric: tabular-nums;
        }}
        .sr-only {{
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            margin: -1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border-width: 0;
        }}

        /* =============================================================
           2. SOLID FULL-BLEED STICKY HEADER (64px, NEVER OVERFLOWS)
           ============================================================= */
        .header-solid {{
            position: sticky;
            top: 0;
            z-index: 1000;
            height: 64px;
            width: 100%;
            background-color: var(--bg-base);
            border-bottom: 1px solid var(--border-color);
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 0 20px;
            box-sizing: border-box;
            min-width: 0;
        }}

        .brand-link {{
            display: flex;
            align-items: center;
            gap: 10px;
            text-decoration: none;
            color: inherit;
            flex-shrink: 0;
            min-width: 0;
        }}
        .brand-logo-tile {{
            width: 38px;
            height: 38px;
            border-radius: var(--radius-sm);
            display: flex;
            align-items: center;
            justify-content: center;
            border: 1px solid var(--border-color);
            background: var(--tint);
            flex-shrink: 0;
        }}
        .brand-logo-tile img {{
            width: 24px;
            height: 24px;
            display: block;
        }}
        .brand-wordmark-group {{
            display: flex;
            flex-direction: column;
            line-height: 1.15;
            min-width: 0;
            overflow: hidden;
        }}
        .brand-wordmark {{
            font-size: 0.95rem;
            font-weight: 800;
            letter-spacing: 0.04em;
            color: var(--text-primary);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }}
        .brand-sub {{
            font-size: 0.78rem;
            color: var(--text-muted);
            font-weight: 600;
            white-space: nowrap;
        }}

        /* Center Search with Inline Dropdown */
        .header-search-wrap {{
            flex: 1;
            max-width: 440px;
            margin: 0 16px;
            position: relative;
            min-width: 0;
        }}
        .hub-search-box {{
            width: 100%;
            height: 38px;
            padding: 0 12px;
            background: var(--bg-surface);
            border: 1px solid var(--border-color);
            border-radius: var(--radius-pill);
            display: flex;
            align-items: center;
            gap: 8px;
            color: var(--text-muted);
            transition: all 0.2s ease;
        }}
        .hub-search-box:focus-within {{
            border-color: var(--accent-primary, #6366f1);
            box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15);
        }}
        .hub-search-input {{
            flex: 1;
            background: transparent;
            border: none;
            outline: none;
            font-family: inherit;
            font-size: 0.84rem;
            color: var(--text-primary);
            min-width: 0;
        }}
        .hub-search-input::placeholder {{
            color: var(--text-muted);
        }}
        .hub-search-clear {{
            background: transparent;
            border: none;
            color: var(--text-muted);
            cursor: pointer;
            padding: 2px 6px;
            font-size: 0.8rem;
            border-radius: 50%;
        }}
        .hub-search-clear:hover {{
            color: var(--text-primary);
        }}
        .search-back-btn {{
            display: none;
            align-items: center;
            justify-content: center;
            width: 38px;
            height: 38px;
            border-radius: var(--radius-sm);
            background: transparent;
            border: none;
            color: var(--text-secondary);
            cursor: pointer;
            flex-shrink: 0;
        }}
        .search-back-btn:hover {{
            color: var(--text-primary);
            background: var(--tint-strong);
        }}

        .hub-search-results {{
            position: absolute;
            top: calc(100% + 6px);
            left: 0;
            right: 0;
            max-height: 440px;
            overflow-y: auto;
            background: var(--bg-surface-elevated, #1a1e1d);
            border: 1px solid var(--border-strong, rgba(255, 255, 255, 0.18));
            border-radius: var(--radius-md, 12px);
            padding: 8px;
            box-shadow: var(--shadow-lg);
            z-index: 1050;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }}

        /* Mobile Trigger Buttons (<768px) */
        .mobile-actions-wrap {{
            display: none;
        }}
        .mobile-search-btn,
        .mobile-overflow-btn {{
            display: none;
            align-items: center;
            justify-content: center;
            width: 44px;
            height: 44px;
            border-radius: var(--radius-sm);
            background: var(--tint);
            border: 1px solid var(--border-color);
            color: var(--text-secondary);
            cursor: pointer;
            position: relative;
            flex-shrink: 0;
            transition: all 0.15s ease;
        }}
        .mobile-search-btn:hover,
        .mobile-overflow-btn:hover {{
            background: var(--tint-strong);
            color: var(--text-primary);
        }}
        .overflow-timer-dot {{
            position: absolute;
            top: 9px;
            right: 9px;
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: var(--text-muted);
            opacity: 0;
            transition: all 0.2s ease;
        }}
        .mobile-overflow-btn.running .overflow-timer-dot {{
            opacity: 1;
            background: var(--accent-emerald, #10b981);
            box-shadow: none;
        }}

        /* Mobile Overflow Scrim & Menu */
        .hub-overflow-scrim {{
            display: none;
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.55);
            z-index: 1040;
        }}
        .hub-overflow-scrim.open {{
            display: block;
        }}

        .hub-overflow-menu {{
            display: none;
            background: var(--bg-surface-elevated, #242a28);
            border: 1px solid var(--border-strong);
            box-shadow: var(--shadow-lg);
            z-index: 1050;
            box-sizing: border-box;
            flex-direction: column;
            gap: 12px;
        }}
        .hub-overflow-menu.open {{
            display: flex;
        }}

        .overflow-header-row {{
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding-bottom: 8px;
            border-bottom: 1px solid var(--border-color);
        }}
        .overflow-menu-title {{
            font-size: 0.80rem;
            font-weight: 700;
            color: var(--text-muted);
        }}
        .overflow-close-btn {{
            background: transparent;
            border: none;
            color: var(--text-muted);
            cursor: pointer;
            font-size: 1.1rem;
            padding: 4px;
        }}

        .overflow-timer-card {{
            background: var(--tint);
            border: 1px solid var(--border-color);
            border-radius: var(--radius-sm);
            padding: 12px;
            display: flex;
            flex-direction: column;
            gap: 8px;
        }}
        .overflow-timer-header {{
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 0.78rem;
            font-weight: 700;
            color: var(--text-muted);
        }}
        .overflow-timer-digits {{
            font-family: inherit; font-variant-numeric: tabular-nums;
            font-size: 1.8rem;
            font-weight: 800;
            color: var(--text-primary);
            text-align: center;
        }}
        .overflow-timer-actions {{
            display: flex;
            gap: 6px;
        }}
        .overflow-timer-btn {{
            flex: 1;
            min-height: 38px;
            border-radius: var(--radius-sm);
            font-size: 0.8rem;
            font-weight: 700;
            cursor: pointer;
            border: 1px solid var(--border-color);
            background: var(--bg-surface-2, rgba(255, 255, 255, 0.04));
            color: var(--text-secondary);
            transition: all 0.15s ease;
        }}
        .overflow-timer-btn.primary {{
            background: var(--accent-emerald, #10b981);
            color: #121514;
            border-color: var(--vault-ink);
            flex: 1.4;
        }}
        .overflow-timer-btn.active {{
            border-color: var(--vault-ink);
            color: var(--vault-ink);
        }}

        .overflow-action-row {{
            width: 100%;
            min-height: 46px;
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 0 14px;
            border-radius: var(--radius-sm);
            background: var(--tint);
            border: 1px solid var(--border-color);
            color: var(--text-primary);
            font-size: 0.88rem;
            font-weight: 600;
            cursor: pointer;
            text-align: left;
            transition: all 0.15s ease;
            box-sizing: border-box;
        }}
        .overflow-action-row:hover {{
            background: var(--tint);
        }}
        .hub-search-group {{
            margin-bottom: 6px;
        }}
        .hub-search-group-title {{
            font-size: 0.78rem;
            font-weight: 700;
            color: var(--text-muted);
            padding: 6px 10px 4px 10px;
        }}
        .hub-search-item {{
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 12px;
            border-radius: var(--radius-sm, 8px);
            text-decoration: none;
            color: var(--text-secondary);
            font-size: 0.84rem;
            transition: all 0.15s ease;
            gap: 10px;
        }}
        .hub-search-item:hover, .hub-search-item.selected {{
            background: var(--tint);
            color: var(--text-primary);
        }}
        .hub-search-item-title {{
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }}
        .hub-search-item-tag {{
            font-size: 0.78rem;
            font-family: inherit; font-variant-numeric: tabular-nums;
            padding: 2px 6px;
            border-radius: 4px;
            background: var(--tint);
            color: var(--text-muted);
            white-space: nowrap;
            flex-shrink: 0;
        }}

        /* Collapsible Category Accordions for Topic Panel */
        .panel-category-group {{
            margin-bottom: 8px;
        }}
        .panel-category-header {{
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 12px;
            background: var(--tint);
            border: 1px solid var(--border-color);
            border-radius: var(--radius-sm);
            color: var(--text-secondary);
            font-size: 0.78rem;
            font-weight: 700;
            cursor: pointer;
            transition: all 0.15s ease;
        }}
        .panel-category-header:hover {{
            background: var(--tint);
            color: var(--text-primary);
        }}
        .panel-category-chevron {{
            transition: transform 0.2s ease;
            font-size: 0.78rem;
            color: var(--text-muted);
        }}
        .panel-category-group.collapsed .panel-category-chevron {{
            transform: rotate(-90deg);
        }}
        .panel-category-group.collapsed .panel-category-items {{
            display: none;
        }}
        .panel-category-items {{
            display: flex;
            flex-direction: column;
            gap: 2px;
            margin-top: 4px;
        }}

        /* Right Nav Tools */
        .header-right-tools {{
            display: flex;
            align-items: center;
            gap: 10px;
            flex-shrink: 0;
        }}
        .nav-btn {{
            height: 36px;
            padding: 0 12px;
            border-radius: var(--radius-sm);
            background: var(--bg-surface);
            border: 1px solid var(--border-color);
            color: var(--text-secondary);
            font-size: 0.82rem;
            font-weight: 600;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            cursor: pointer;
            transition: all 0.2s ease;
            text-decoration: none;
            box-sizing: border-box;
        }}
        .nav-btn:hover {{
            background: var(--bg-surface-elevated);
            color: var(--text-primary);
            border-color: var(--border-strong);
        }}

        /* Focus Timer Station Pill & Popover */
        .focus-timer-container {{
            position: relative;
        }}
        .timer-nav-pill {{
            padding: 0 10px;
            font-family: inherit; font-variant-numeric: tabular-nums;
            font-size: 0.82rem;
            gap: 6px;
        }}
        .timer-nav-pill.running {{
            border-color: var(--accent-emerald);
            color: var(--accent-emerald);
        }}
        .timer-chip-dot {{
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: var(--text-muted);
            transition: all 0.2s ease;
        }}
        .timer-nav-pill.running .timer-chip-dot {{
            background: var(--accent-emerald);
            box-shadow: none;
        }}
        .timer-popover-card {{
            display: none;
            position: absolute;
            top: calc(100% + 8px);
            right: 0;
            width: 240px;
            background: var(--bg-surface-elevated);
            border: 1px solid var(--border-strong);
            border-radius: var(--radius-md);
            padding: 16px;
            box-shadow: var(--shadow-lg);
            z-index: 1050;
        }}
        .timer-popover-card.open {{
            display: block;
        }}
        .timer-popover-header {{
            font-size: 0.78rem;
            font-weight: 700;
            color: var(--text-muted);
            margin-bottom: 4px;
        }}
        .timer-popover-digits {{
            font-family: inherit; font-variant-numeric: tabular-nums;
            font-size: 2rem;
            font-weight: 800;
            line-height: 1.1;
            margin-bottom: 12px;
            color: var(--text-primary);
        }}
        .timer-popover-controls {{
            display: flex;
            gap: 6px;
        }}
        .timer-ctrl-btn {{
            padding: 6px 10px;
            border-radius: 6px;
            font-size: 0.78rem;
            font-weight: 700;
            cursor: pointer;
            border: 1px solid var(--border-color);
            background: var(--tint);
            color: var(--text-secondary);
            transition: all 0.15s ease;
        }}
        .timer-ctrl-btn:hover {{
            background: var(--tint-strong);
            color: var(--text-primary);
        }}
        .timer-ctrl-btn.active {{
            background: rgba(99, 102, 241, 0.15);
            border-color: #6366f1;
            color: var(--vault-ink);
        }}
        .timer-ctrl-btn.primary {{
            background: var(--text-primary);
            color: var(--bg-base);
            border: none;
            flex: 1;
        }}

        /* =============================================================
           3. MAIN CONTAINER & HERO BANNER
           ============================================================= */
        .main-content {{
            max-width: 1400px;
            width: 100%;
            margin: 0 auto;
            padding: 24px 24px 40px 24px;
            flex: 1;
        }}

        .hero-banner {{
            margin-bottom: 18px;
        }}
        .hero-trust-bar {{
            display: inline-flex;
            align-items: center;
            gap: 8px;
            font-size: 0.78rem;
            color: var(--text-muted);
            margin-bottom: 8px;
            flex-wrap: wrap;
        }}
        .hero-title {{
            font-size: 2.1rem;
            font-weight: 600;
            color: var(--text-primary);
            letter-spacing: -0.01em;
            line-height: 1.18;
            margin-bottom: 6px;
        }}
        .hero-sub {{
            font-size: 0.95rem;
            color: var(--text-secondary);
            max-width: 820px;
            line-height: 1.5;
        }}

        /* =============================================================
           4. SLIM PROGRESS STRIP (<=56px, DIRECTLY UNDER HERO)
           ============================================================= */
        .progress-strip-container {{
            position: relative;
            background: var(--bg-surface);
            border: 1px solid var(--border-color);
            border-radius: var(--radius-md);
            padding: 10px 18px;
            margin-bottom: 24px;
            box-shadow: var(--shadow-sm);
        }}
        .progress-strip-inner {{
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            height: 32px;
        }}
        .progress-strip-left {{
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 0.82rem;
            font-weight: 700;
            color: var(--text-primary);
            white-space: nowrap;
        }}
        .progress-pulse-dot {{
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: var(--accent-emerald);
            box-shadow: none;
        }}
        .progress-strip-track {{
            flex: 1;
            height: 14px;
            background: var(--tint);
            border: 1px solid var(--border-color);
            border-radius: var(--radius-pill);
            display: flex;
            align-items: stretch;
            overflow: visible;
            position: relative;
            padding: 2px;
            gap: 3px;
            cursor: pointer;
        }}
        .progress-strip-segment {{
            height: 100%;
            min-height: 8px;
            background: var(--tint);
            position: relative;
            overflow: hidden;
            display: block;
            cursor: pointer;
            text-decoration: none;
            outline: none;
            border-radius: 3px;
            transition: filter 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
        }}
        .progress-strip-segment::before {{
            content: '';
            position: absolute;
            top: -10px;
            bottom: -10px;
            left: 0;
            right: 0;
            z-index: 2;
        }}
        .segment-fill {{
            height: 100%;
            transition: width 0.5s ease;
            border-radius: var(--radius-pill);
            pointer-events: none;
        }}

        .progress-strip-segment:hover,
        .progress-strip-segment:focus-visible {{
            filter: brightness(1.35);
            z-index: 5;
        }}
        .progress-strip-segment:focus-visible {{
            outline: 2px solid var(--accent-emerald);
            outline-offset: 2px;
        }}

        .progress-strip-right {{
            font-family: inherit; font-variant-numeric: tabular-nums;
            font-size: 0.82rem;
            font-weight: 600;
            color: var(--text-secondary);
            white-space: nowrap;
        }}

        /* Progress Segment Floating Hover Tooltip */
        .progress-segment-tooltip {{
            position: absolute;
            top: calc(100% + 8px);
            left: 50%;
            transform: translateX(-50%) translateY(4px);
            background: var(--bg-surface-elevated);
            border: 1px solid var(--border-strong);
            border-radius: 8px;
            padding: 10px 14px;
            box-shadow: 0 12px 28px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.05);
            z-index: 1050;
            min-width: 250px;
            max-width: 320px;
            opacity: 0;
            pointer-events: none;
            cursor: pointer;
            transition: opacity 0.18s cubic-bezier(0.16, 1, 0.3, 1), transform 0.18s cubic-bezier(0.16, 1, 0.3, 1);
        }}
        .progress-segment-tooltip.visible {{
            opacity: 1;
            pointer-events: auto;
            transform: translateX(-50%) translateY(0);
        }}
        .segment-tooltip-arrow {{
            position: absolute;
            top: -5px;
            left: 50%;
            width: 10px;
            height: 10px;
            background: var(--bg-surface-elevated);
            border-left: 1px solid var(--border-strong);
            border-top: 1px solid var(--border-strong);
            transform: translateX(-50%) rotate(45deg);
            pointer-events: none;
            transition: left 0.15s ease;
        }}
        .segment-tooltip-top {{
            display: flex;
            align-items: center;
            gap: 8px;
            margin-bottom: 6px;
        }}
        .segment-tooltip-dot {{
            width: 8px;
            height: 8px;
            border-radius: 50%;
            flex-shrink: 0;
            background: var(--accent-emerald);
            box-shadow: none;
        }}
        .segment-tooltip-title {{
            font-size: 0.85rem;
            font-weight: 700;
            color: var(--text-primary);
            white-space: nowrap;
            flex: 1;
        }}
        .segment-tooltip-badge {{
            font-family: inherit; font-variant-numeric: tabular-nums;
            font-size: 0.78rem;
            font-weight: 600;
            color: var(--text-muted);
            background: var(--tint);
            padding: 2px 6px;
            border-radius: 4px;
            border: 1px solid var(--border-color);
        }}
        .segment-tooltip-bottom {{
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            font-size: 0.78rem;
        }}
        .segment-tooltip-stats {{
            font-family: inherit; font-variant-numeric: tabular-nums;
            font-weight: 600;
            color: var(--text-secondary);
        }}
        .segment-tooltip-cta {{
            display: inline-flex;
            align-items: center;
            gap: 4px;
            font-weight: 600;
            font-size: 0.78rem;
            color: var(--accent-emerald);
            white-space: nowrap;
        }}
        .segment-tooltip-cta svg {{
            transition: transform 0.15s ease;
        }}
        .progress-segment-tooltip:hover .segment-tooltip-cta svg {{
            transform: translateX(3px);
        }}

        /* Progress Breakdown Popover Tooltip for Overall Progress */
        .progress-breakdown-popover {{
            display: none;
            position: absolute;
            top: calc(100% + 6px);
            left: 20px;
            background: var(--bg-surface-elevated);
            border: 1px solid var(--border-strong);
            border-radius: var(--radius-sm);
            padding: 10px 14px;
            box-shadow: var(--shadow-md);
            z-index: 1020;
            gap: 12px;
            white-space: nowrap;
        }}
        .progress-breakdown-popover.open {{
            display: flex;
        }}
        .breakdown-row {{
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 0.78rem;
            font-family: inherit; font-variant-numeric: tabular-nums;
        }}
        .breakdown-dot {{
            width: 7px;
            height: 7px;
            border-radius: 50%;
        }}

        /* =============================================================
           5. FIXED-HEIGHT PORTAL CARDS (IDENTICAL ANATOMY, BALANCED GRID)
           ============================================================= */
        .portal-cards-grid {{
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 20px;
            align-items: stretch;
            margin-bottom: 24px;
        }}

        .portal-card {{
            background: var(--bg-card);
            border: 1px solid var(--border-color);
            border-radius: var(--radius-lg);
            padding: 22px;
            display: flex;
            flex-direction: column;
            position: relative;
            overflow: hidden;
            box-shadow: var(--shadow-sm);
            transition: border-color 0.2s ease, transform 0.2s ease;
        }}
        .portal-card:hover {{
            border-color: var(--border-strong);
        }}

        /* Subtle Corner Watermarks */

        /* 1. Header Row */
        .card-header-row {{
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 12px;
            z-index: 1;
        }}
        .card-paper-tag {{
            font-size: 0.78rem;
            font-weight: 700;
            padding: 3px 9px;
            border-radius: var(--radius-pill);
            white-space: nowrap;
        }}
        .card-essay-count {{
            display: flex;
            align-items: baseline;
            gap: 4px;
            font-family: inherit; font-variant-numeric: tabular-nums;
        }}
        .essay-count-num {{
            font-size: 1.35rem;
            font-weight: 800;
            color: var(--text-primary);
            line-height: 1;
        }}
        .essay-count-label {{
            font-size: 0.78rem;
            font-weight: 600;
            color: var(--text-muted);
        }}

        /* 2. Identity Row */
        .card-identity-row {{
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 10px;
            z-index: 1;
        }}
        .card-logo-box {{
            width: 44px;
            height: 44px;
            border-radius: 10px;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            overflow: hidden;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
        }}
        .card-logo-box svg {{
            width: 44px;
            height: 44px;
            display: block;
        }}
        .card-title-stack {{
            display: flex;
            flex-direction: column;
            line-height: 1.2;
        }}
        .card-portal-title {{
            font-size: 1.38rem;
            font-weight: 700;
            color: var(--text-primary);
        }}
        .card-specialty-sub {{
            font-size: 0.78rem;
            color: var(--text-muted);
            font-weight: 600;
        }}

        /* 3. Description Clamped to 3 Lines */
        .card-desc {{
            font-size: 0.88rem;
            color: var(--text-secondary);
            line-height: 1.45;
            margin-bottom: 12px;
            display: -webkit-box;
            -webkit-line-clamp: 3;
            -webkit-box-orient: vertical;
            overflow: hidden;
            min-height: 4.45em;
            max-height: 4.45em;
            z-index: 1;
        }}

        /* 4. Single Common Feature Chips Row (Same 5 chips everywhere) */
        .card-features-row {{
            display: flex;
            align-items: center;
            gap: 5px;
            margin-bottom: 14px;
            flex-wrap: wrap;
            z-index: 1;
        }}

        /* 5. Fixed-Height Topic Preview Area (2x2 Grid + View All Button) */
        .card-topic-preview-box {{
            margin-bottom: 14px;
            display: flex;
            flex-direction: column;
            gap: 8px;
            z-index: 1;
        }}
        .preview-bubbles-grid {{
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 6px;
        }}
        .preview-bubble {{
            display: block;
            padding: 6px 9px;
            border-radius: 6px;
            font-size: 0.78rem;
            font-weight: 600;
            text-decoration: none;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            border: 1px solid var(--border-color);
            background: var(--tint);
            color: var(--text-secondary);
            transition: all 0.15s ease;
        }}
        .preview-bubble:hover {{
            background: var(--tint);
            color: var(--text-primary);
            border-color: var(--border-strong);
        }}

        .btn-view-all-topics {{
            width: 100%;
            height: 32px;
            border-radius: 6px;
            font-size: 0.78rem;
            font-weight: 700;
            background: var(--tint);
            border: 1px solid var(--border-color);
            color: var(--text-secondary);
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            transition: all 0.15s ease;
        }}
        .btn-view-all-topics:hover {{
            background: var(--tint-strong);
            color: var(--text-primary);
            border-color: var(--border-strong);
        }}

        /* 6. Card Progress Row */
        .card-progress-row {{
            display: flex;
            align-items: center;
            gap: 8px;
            margin-bottom: 14px;
            font-size: 0.78rem;
            font-family: inherit; font-variant-numeric: tabular-nums;
            color: var(--text-muted);
            z-index: 1;
        }}
        .card-track {{
            flex: 1;
            height: 5px;
            background: var(--tint);
            border-radius: var(--radius-pill);
            overflow: hidden;
        }}
        .card-fill {{
            height: 100%;
            border-radius: var(--radius-pill);
            transition: width 0.4s ease;
        }}

        /* 7. Action Dock (Pinned Flush via margin-top: auto) */
        .card-actions-dock {{
            margin-top: auto;
            display: flex;
            gap: 8px;
            padding-top: 12px;
            border-top: 1px solid var(--border-subtle);
            z-index: 1;
        }}
        .btn-launch {{
            flex: 1;
            height: 44px;
            padding: 0 16px;
            border-radius: var(--radius-sm);
            color: #ffffff;
            font-size: 0.88rem;
            font-weight: 700;
            text-decoration: none;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            border: none;
            cursor: pointer;
            transition: transform 0.15s ease, filter 0.15s ease;
        }}
        .btn-launch:hover {{
            filter: brightness(1.08);
        }}

        .btn-pdf {{
            height: 44px;
            padding: 0 14px;
            border-radius: var(--radius-sm);
            background: var(--tint);
            border: 1px solid var(--border-color);
            color: var(--text-secondary);
            font-size: 0.82rem;
            font-weight: 600;
            text-decoration: none;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            transition: all 0.15s ease;
        }}
        .btn-pdf:hover {{
            background: var(--tint-strong);
            color: var(--text-primary);
            border-color: var(--border-strong);
        }}

        /* Distinct Portal Accents */

        /* =============================================================
           6. TOPIC PANEL OVERLAY (DESKTOP POPOVER & MOBILE BOTTOM SHEET)
           ============================================================= */
        .topic-panel-scrim {{
            display: none;
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.65);
            z-index: 1090;
        }}
        .topic-panel-scrim.open {{
            display: block;
        }}

        .topic-panel {{
            display: none;
            background: var(--bg-surface-elevated);
            border: 1px solid var(--border-strong);
            box-shadow: var(--shadow-lg);
            flex-direction: column;
            z-index: 1100;
            overflow: hidden;
            box-sizing: border-box;
        }}
        .topic-panel.open {{
            display: flex;
        }}

        /* Desktop Popover Style (>=768px) */
        @media (min-width: 768px) {{
            .topic-panel {{
                position: fixed;
                border-radius: var(--radius-md);
                width: min(420px, calc(100vw - 32px));
                max-height: min(70vh, 520px);
                overscroll-behavior: contain;
                animation: popoverFadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
            }}
            .bottom-sheet-handle {{
                display: none;
            }}
        }}

        @keyframes popoverFadeIn {{
            from {{ opacity: 0; transform: scale(0.97); }}
            to {{ opacity: 1; transform: scale(1); }}
        }}

        /* Mobile Bottom Sheet Style (<768px) */
        @media (max-width: 767px) {{
            .topic-panel {{
                position: fixed;
                bottom: 0;
                left: 0;
                right: 0;
                width: 100%;
                max-height: 85dvh;
                border-radius: 20px 20px 0 0;
                border-bottom: none;
                animation: sheetSlideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);
                padding-bottom: env(safe-area-inset-bottom, 16px);
            }}
            .bottom-sheet-handle {{
                width: 36px;
                height: 4px;
                border-radius: 999px;
                background: var(--border-strong);
                margin: 10px auto 4px auto;
                cursor: grab;
                flex-shrink: 0;
            }}
        }}

        @keyframes sheetSlideUp {{
            from {{ transform: translateY(100%); }}
            to {{ transform: translateY(0); }}
        }}

        /* Panel Internal Anatomy */
        .panel-header {{
            padding: 14px 18px 10px 18px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 1px solid var(--border-subtle);
            flex-shrink: 0;
        }}
        .panel-header-info {{
            display: flex;
            align-items: center;
            gap: 10px;
        }}
        .panel-paper-badge {{
            font-size: 0.78rem;
            font-weight: 700;
            padding: 2px 7px;
            border-radius: var(--radius-pill);
        }}
        .panel-title {{
            font-size: 1.05rem;
            font-weight: 700;
            color: var(--text-primary);
        }}
        .panel-count {{
            font-size: 0.78rem;
            font-family: inherit; font-variant-numeric: tabular-nums;
            color: var(--text-muted);
        }}
        .panel-close-btn {{
            width: 32px;
            height: 32px;
            border-radius: 50%;
            background: var(--tint);
            border: 1px solid var(--border-color);
            color: var(--text-secondary);
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 1.1rem;
            transition: all 0.15s ease;
        }}
        .panel-close-btn:hover {{
            background: var(--tint-strong);
            color: var(--text-primary);
        }}

        /* Filter Box */
        .panel-filter-row {{
            padding: 10px 18px;
            border-bottom: 1px solid var(--border-subtle);
            position: relative;
            flex-shrink: 0;
        }}
        .panel-filter-input {{
            width: 100%;
            height: 36px;
            padding: 0 32px 0 12px;
            background: var(--bg-surface);
            border: 1px solid var(--border-color);
            border-radius: var(--radius-sm);
            color: var(--text-primary);
            font-size: 0.84rem;
            font-family: inherit;
            outline: none;
            box-sizing: border-box;
        }}
        .panel-filter-input:focus {{
            border-color: var(--border-strong);
        }}
        .filter-clear-btn {{
            position: absolute;
            right: 26px;
            top: 50%;
            transform: translateY(-50%);
            background: transparent;
            border: none;
            color: var(--text-muted);
            cursor: pointer;
            font-size: 0.9rem;
            padding: 4px;
        }}

        /* Topics Scroll List */
        .panel-topics-list {{
            flex: 1;
            overflow-y: auto;
            padding: 8px 12px;
            display: flex;
            flex-direction: column;
            gap: 4px;
            overscroll-behavior: contain;
        }}
        .panel-topic-row {{
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 10px 12px;
            border-radius: var(--radius-sm);
            text-decoration: none;
            color: var(--text-secondary);
            font-size: 0.84rem;
            min-height: 44px;
            box-sizing: border-box;
            transition: all 0.15s ease;
            border: 1px solid transparent;
        }}
        .panel-topic-row:hover {{
            background: var(--tint);
            color: var(--text-primary);
            border-color: var(--border-subtle);
        }}
        .panel-topic-num {{
            font-family: inherit; font-variant-numeric: tabular-nums;
            font-size: 0.78rem;
            color: var(--text-muted);
            width: 22px;
            flex-shrink: 0;
        }}
        .panel-topic-title {{
            flex: 1;
            line-height: 1.35;
        }}
        .panel-topic-tick {{
            font-size: 0.85rem;
            color: var(--text-muted);
            opacity: 0.4;
            flex-shrink: 0;
        }}
        .panel-topic-tick.completed {{
            color: var(--accent-emerald);
            opacity: 1;
            font-weight: 700;
        }}

        .panel-empty-state {{
            padding: 28px 16px;
            text-align: center;
            color: var(--text-muted);
            font-size: 0.85rem;
        }}
        .panel-empty-state button {{
            margin-top: 10px;
            padding: 6px 12px;
            border-radius: 6px;
            background: var(--tint);
            border: 1px solid var(--border-color);
            color: var(--text-secondary);
            cursor: pointer;
        }}

        .panel-footer-bar {{
            padding: 10px 18px;
            border-top: 1px solid var(--border-subtle);
            display: flex;
            justify-content: flex-end;
            flex-shrink: 0;
        }}
        .panel-launch-link {{
            font-size: 0.82rem;
            font-weight: 700;
            color: var(--text-primary);
            text-decoration: none;
        }}
        .panel-launch-link:hover {{
            text-decoration: underline;
        }}

        /* =============================================================
           7. QUICK REFERENCE MODAL (LAB NORMS, CUTOFFS, 15-MARK RUBRICS)
           ============================================================= */
        .lab-modal-overlay {{
            display: none;
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.7);
            z-index: 2000;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }}
        .lab-modal-overlay.open {{
            display: flex;
        }}
        .lab-modal-card {{
            background: var(--bg-surface-elevated);
            border: 1px solid var(--border-strong);
            border-radius: var(--radius-md);
            max-width: 860px;
            width: 100%;
            max-height: 85vh;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            box-shadow: var(--shadow-lg);
        }}
        .lab-modal-header {{
            padding: 16px 20px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 1px solid var(--border-color);
        }}
        .lab-modal-tabs {{
            display: flex;
            border-bottom: 1px solid var(--border-color);
            background: rgba(0, 0, 0, 0.15);
            overflow-x: auto;
        }}
        .lab-tab-btn {{
            padding: 11px 18px;
            background: transparent;
            border: none;
            border-bottom: 2px solid transparent;
            color: var(--text-muted);
            font-size: 0.84rem;
            font-weight: 600;
            cursor: pointer;
            white-space: nowrap;
        }}
        .lab-tab-btn.active {{
            color: var(--text-primary);
            border-bottom-color: var(--accent-emerald);
            background: var(--tint);
        }}
        .lab-modal-body {{
            padding: 20px;
            overflow-y: auto;
            flex: 1;
        }}
        .data-table {{
            width: 100%;
            border-collapse: collapse;
            font-size: 0.84rem;
        }}
        .data-table th, .data-table td {{
            padding: 10px 14px;
            text-align: left;
            border-bottom: 1px solid var(--border-color);
            vertical-align: top;
        }}
        .data-table th {{
            font-weight: 700;
            color: var(--text-primary);
            background: var(--tint);
            position: sticky;
            top: 0;
        }}

        /* 15-Mark Rubric Grid Inside Modal */
        .rubric-modal-wrap {{
            display: flex;
            flex-direction: column;
            gap: 14px;
        }}
        .rubric-segmented-bar {{
            display: inline-flex;
            background: var(--tint);
            border: 1px solid var(--border-color);
            border-radius: var(--radius-sm);
            padding: 3px;
            gap: 4px;
            align-self: flex-start;
        }}
        .rubric-tab-btn {{
            padding: 6px 14px;
            border-radius: 6px;
            background: transparent;
            border: none;
            color: var(--text-muted);
            font-size: 0.80rem;
            font-weight: 700;
            cursor: pointer;
        }}
        .rubric-tab-btn.active {{
            background: var(--text-primary);
            color: var(--bg-base);
        }}
        .rubric-steps-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
            gap: 10px;
            margin-top: 10px;
        }}
        .rubric-step-box {{
            background: var(--tint);
            border: 1px solid var(--border-color);
            border-radius: var(--radius-sm);
            padding: 12px;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }}
        .rubric-step-num {{
            font-family: inherit; font-variant-numeric: tabular-nums;
            font-size: 0.78rem;
            font-weight: 700;
            color: var(--accent-emerald);
        }}
        .rubric-step-name {{
            font-size: 0.84rem;
            font-weight: 700;
            color: var(--text-primary);
        }}
        .rubric-step-marks {{
            font-size: 0.78rem;
            color: var(--text-muted);
        }}

        /* =============================================================
           8. CMDK COMMAND PALETTE OVERLAY


        /* =============================================================
           9. STRUCTURED PROFESSIONAL FOOTER & QUICK REFERENCES
           ============================================================= */
        .hub-footer {{
            border-top: 1px solid var(--border-color);
            background: var(--bg-surface);
            padding: 32px 20px 24px 20px;
            margin-top: auto;
            width: 100%;
            max-width: 100vw;
            box-sizing: border-box;
        }}
        .footer-inner {{
            max-width: 1400px;
            margin: 0 auto;
            display: flex;
            flex-direction: column;
            gap: 22px;
            width: 100%;
            box-sizing: border-box;
        }}

        /* Top Brand & Purpose Row */
        .footer-brand-block {{
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 14px;
            padding-bottom: 18px;
            border-bottom: 1px solid var(--border-color);
        }}
        .footer-brand-header {{
            display: flex;
            align-items: center;
            gap: 12px;
            min-width: 0;
        }}
        .footer-brand-logo {{
            width: 36px;
            height: 36px;
            border-radius: var(--radius-sm);
            border: 1px solid var(--border-color);
            background: var(--tint);
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            color: var(--text-primary);
        }}
        .footer-brand-logo svg {{
            width: 20px;
            height: 20px;
        }}
        .footer-brand-text {{
            display: flex;
            flex-direction: column;
            gap: 2px;
            min-width: 0;
        }}
        .footer-brand-title {{
            font-size: 0.96rem;
            font-weight: 800;
            letter-spacing: 0.04em;
            color: var(--text-primary);
        }}
        .footer-brand-tagline {{
            font-size: 0.78rem;
            color: var(--text-muted);
            line-height: 1.35;
        }}
        .footer-badges-row {{
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }}
        .footer-badge {{
            font-size: 0.78rem;
            font-weight: 600;
            padding: 3px 8px;
            border-radius: 4px;
            background: var(--tint);
            border: 1px solid var(--border-color);
            color: var(--text-secondary);
            display: inline-flex;
            align-items: center;
            gap: 5px;
        }}
        .footer-badge.verified-badge {{
            background: rgba(16, 185, 129, 0.10);
            border-color: rgba(16, 185, 129, 0.28);
            color: var(--green-ink);
        }}

        /* 2-Column Navigation Grid */
        .footer-grid {{
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 32px;
            width: 100%;
            box-sizing: border-box;
        }}
        .footer-col {{
            display: flex;
            flex-direction: column;
            gap: 12px;
            min-width: 0;
        }}
        .footer-col-heading {{
            font-size: 0.78rem;
            font-weight: 700;
            color: var(--text-muted);
            margin: 0;
        }}
        .footer-links-list {{
            list-style: none;
            padding: 0;
            margin: 0;
            display: flex;
            flex-direction: column;
            gap: 8px;
        }}
        .footer-link-btn {{
            display: inline-flex;
            align-items: center;
            gap: 8px;
            background: none;
            border: none;
            padding: 4px 0;
            font-size: 0.82rem;
            color: var(--text-secondary);
            text-decoration: none;
            cursor: pointer;
            text-align: left;
            transition: color 0.15s ease, transform 0.15s ease;
            max-width: 100%;
        }}
        .footer-link-btn:hover {{
            color: var(--text-primary);
            transform: translateX(2px);
        }}
        .footer-link-btn svg {{
            color: var(--text-muted);
            flex-shrink: 0;
            transition: color 0.15s ease;
        }}
        .footer-link-btn:hover svg {{
            color: var(--accent-emerald);
        }}

        /* Actions Group */
        .footer-actions-group {{
            display: flex;
            flex-direction: column;
            gap: 8px;
            width: 100%;
        }}
        .footer-action-pill {{
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 8px 12px;
            border-radius: var(--radius-sm);
            font-size: 0.80rem;
            font-weight: 600;
            text-decoration: none;
            cursor: pointer;
            border: 1px solid var(--border-color);
            background: var(--tint);
            color: var(--text-secondary);
            transition: all 0.15s ease;
            width: 100%;
            box-sizing: border-box;
            text-align: left;
        }}
        .footer-action-pill:hover {{
            background: var(--tint-strong);
            border-color: var(--border-strong);
            color: var(--text-primary);
        }}
        .footer-action-pill.star-pill:hover {{
            border-color: rgba(251, 191, 36, 0.4);
            color: var(--amber-ink);
            box-shadow: none;
        }}
        .footer-action-pill.star-pill svg {{
            color: var(--amber-ink);
            flex-shrink: 0;
        }}
        .footer-action-pill.feedback-pill:hover {{
            border-color: rgba(99, 102, 241, 0.4);
            color: var(--vault-ink);
            box-shadow: none;
        }}
        .footer-action-pill.feedback-pill svg {{
            color: var(--vault-ink);
            flex-shrink: 0;
        }}
        .footer-contact-row {{
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            padding: 6px 4px;
            font-size: 0.78rem;
            color: var(--text-muted);
            text-decoration: none;
            flex-wrap: wrap;
        }}
        .footer-contact-row:hover {{
            color: var(--text-primary);
        }}
        .footer-contact-email {{
            color: var(--vault-ink);
            font-weight: 600;
        }}

        /* Bottom Copyright / Accreditation */
        .footer-bottom-bar {{
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 8px;
            padding-top: 16px;
            border-top: 1px solid var(--border-color);
            font-size: 0.78rem;
            color: var(--text-muted);
            width: 100%;
            box-sizing: border-box;
        }}
        .footer-copy {{
            line-height: 1.4;
        }}
        .footer-accreditation {{
            color: var(--text-secondary);
            font-weight: 500;
        }}

        /* =============================================================
           10. RESPONSIVE BREAKPOINTS & ADAPTIVE LAYOUTS
           ============================================================= */
        /* Desktop Large (>=1024px) */
        @media (min-width: 1024px) {{
            .mobile-search-btn,
            .mobile-overflow-btn,
            .search-back-btn {{
                display: none !important;
            }}
            .header-search-wrap {{
                display: flex;
                flex: 1 1 auto;
                max-width: 380px;
                min-width: 0;
            }}
            .header-right-tools {{
                display: flex;
            }}
        }}

        /* Tablet Portrait (768px - 1023px) */
        @media (max-width: 1023px) and (min-width: 768px) {{
            .brand-sub {{
                display: none;
            }}
            .mobile-search-btn,
            .mobile-overflow-btn,
            .search-back-btn {{
                display: none !important;
            }}
            .header-search-wrap {{
                display: flex;
                flex: 1 1 auto;
                max-width: 240px;
                min-width: 0;
                margin: 0 10px;
            }}
            .header-right-tools {{
                display: flex;
                gap: 6px;
            }}
            [data-testid="quick-reference"] span,
            [data-testid="star-vault"] span,
            [data-testid="feedback-btn"] span {{
                display: none;
            }}
            .timer-nav-pill #navTimerStateText {{
                display: none;
            }}
            .portal-cards-grid {{
                grid-template-columns: 1fr;
                gap: 16px;
            }}
        }}

        /* Mobile (<768px) */
        @media (max-width: 767px) {{
            .header-solid {{
                padding: 0 14px;
                padding-left: max(14px, env(safe-area-inset-left));
                padding-right: max(14px, env(safe-area-inset-right));
            }}
            .brand-link {{
                min-width: 0;
                flex-shrink: 1;
            }}
            .brand-wordmark-group {{
                min-width: 0;
            }}
            .brand-wordmark {{
                font-size: 0.95rem;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                max-width: 160px;
            }}
            .brand-sub {{
                display: none;
            }}
            .header-search-wrap {{
                display: none;
            }}
            .header-right-tools {{
                display: none;
            }}
            .mobile-actions-wrap {{
                display: flex;
                align-items: center;
                gap: 8px;
                flex-shrink: 0;
                margin-left: auto;
            }}
            .mobile-search-btn,
            .mobile-overflow-btn {{
                display: inline-flex;
            }}

            /* Search Expanded Mode on Mobile */
            .header-solid.search-expanded .brand-link,
            .header-solid.search-expanded .mobile-actions-wrap,
            .header-solid.search-expanded .mobile-search-btn,
            .header-solid.search-expanded .mobile-overflow-btn {{
                display: none !important;
            }}
            .header-solid.search-expanded .header-search-wrap {{
                display: flex !important;
                flex: 1 1 100% !important;
                max-width: 100% !important;
                margin: 0 !important;
                min-width: 0 !important;
            }}
            .header-solid.search-expanded .search-back-btn {{
                display: inline-flex !important;
            }}
            .header-solid.search-expanded .hub-search-results {{
                position: fixed;
                top: 64px;
                left: 0;
                right: 0;
                width: 100%;
                max-height: calc(100dvh - 64px);
                border-radius: 0;
                border-top: none;
            }}

            .main-content {{
                padding: 16px 14px 32px 14px;
            }}
            .hero-title {{
                font-size: 1.55rem;
                line-height: 1.25;
            }}
            .hero-sub {{
                font-size: 0.88rem;
                line-height: 1.45;
            }}
            .portal-cards-grid {{
                grid-template-columns: 1fr;
                gap: 16px;
            }}
            .portal-card {{
                padding: 18px 16px;
            }}

            /* Compact 2-row progress strip */
            .progress-strip-container {{
                padding: 12px 14px;
            }}
            .progress-strip-inner {{
                flex-direction: column;
                height: auto;
                align-items: stretch;
                gap: 8px;
            }}
            .progress-strip-left {{
                display: flex;
                align-items: center;
                justify-content: space-between;
                flex-wrap: wrap;
                gap: 4px;
                width: 100%;
                min-width: 0;
            }}
            .progress-strip-track {{
                width: 100%;
                height: 14px;
            }}
            .progress-strip-right {{
                font-size: 0.78rem;
                white-space: normal;
                word-break: break-word;
            }}

            /* Card Actions Dock: 48px stacked primary buttons */
            .card-actions-dock {{
                flex-direction: column;
                gap: 8px;
            }}
            .btn-launch, .btn-pdf {{
                width: 100%;
                height: 48px;
                min-height: 48px;
                font-size: 0.92rem;
                border-radius: var(--radius-sm);
            }}

            /* Topic preview bubbles on phones: exactly 2 bubbles */
            .preview-bubbles-grid {{
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 6px;
                width: 100%;
            }}
            .preview-bubbles-grid .preview-bubble:nth-child(n+3) {{
                display: none;
            }}
            .preview-bubble {{
                min-width: 0;
                max-width: 100%;
                box-sizing: border-box;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }}

            /* Minimum 12px text across mobile cards */
            .card-paper-tag, .card-specialty-sub, .feature-chip, .preview-bubble, .essay-count-label {{
                font-size: 0.78rem; /* 12px */
            }}

            /* Mobile Footer Adjustments */
            .hub-footer {{
                padding: 24px 14px 20px 14px;
            }}
            .footer-brand-block {{
                flex-direction: column;
                align-items: flex-start;
                gap: 12px;
            }}
            .footer-grid {{
                grid-template-columns: minmax(0, 1fr);
                gap: 20px;
            }}
            .footer-bottom-bar {{
                flex-direction: column;
                align-items: flex-start;
                gap: 6px;
            }}
            .footer-link-btn {{
                padding: 6px 0;
                font-size: 0.84rem;
            }}
        }}

        /* Anchored Popover for 480px - 767px */
        @media (min-width: 480px) and (max-width: 767px) {{
            .hub-overflow-menu {{
                position: absolute;
                top: calc(100% + 8px);
                right: 14px;
                width: 320px;
                border-radius: var(--radius-md);
                padding: 16px;
                transform-origin: top right;
                animation: popoverFadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
            }}
        }}

        /* Bottom Sheet for <480px */
        @media (max-width: 479px) {{
            .brand-wordmark {{
                max-width: 135px;
                font-size: 0.90rem;
            }}
            .hub-overflow-menu {{
                position: fixed;
                bottom: 0;
                left: 0;
                right: 0;
                width: 100%;
                max-height: 85dvh;
                border-radius: 20px 20px 0 0;
                border-bottom: none;
                padding: 16px 18px env(safe-area-inset-bottom, 20px) 18px;
                animation: sheetSlideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);
                overflow-y: auto;
            }}
        }}

        /* Very Small Phones (<=359px down to 280px) */
        @media (max-width: 359px) {{
            .header-solid {{
                padding: 0 10px;
            }}
            .brand-wordmark {{
                max-width: 100px;
                font-size: 0.82rem;
            }}
            .brand-logo-tile {{
                width: 32px;
                height: 32px;
            }}
            .mobile-actions-wrap {{
                gap: 6px;
            }}
            .mobile-search-btn, .mobile-overflow-btn {{
                width: 38px;
                height: 38px;
            }}
            .progress-strip-left {{
                flex-direction: column;
                align-items: flex-start;
                gap: 2px;
            }}
            .preview-bubbles-grid {{
                grid-template-columns: minmax(0, 1fr);
            }}
        }}

        /* Star button and feedback link styling */
        .star-nav-btn:hover {{
            border-color: rgba(245, 158, 11, 0.45);
            color: var(--amber-ink);
        }}
        .footer-link.star-link:hover {{
            color: var(--amber-ink);
        }}

        /* Feedback & Bug Report Modal (Hub Embedded) */
        .bds-feedback-modal-overlay {{
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.78);
            z-index: 2500;
            display: none;
            align-items: center;
            justify-content: center;
            padding: 16px;
            box-sizing: border-box;
            animation: bdsFeedbackFadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }}
        .bds-feedback-modal-overlay.open {{
            display: flex;
        }}
        @keyframes bdsFeedbackFadeIn {{
            from {{ opacity: 0; transform: scale(0.98); }}
            to {{ opacity: 1; transform: scale(1); }}
        }}
        .bds-feedback-modal-card {{
            background: var(--bg-surface-elevated, #242a28);
            border: 1px solid var(--border-strong, rgba(255, 255, 255, 0.18));
            border-radius: var(--radius-lg, 16px);
            max-width: 620px;
            width: 100%;
            max-height: 90vh;
            max-height: 90dvh;
            display: flex;
            flex-direction: column;
            box-shadow: 0 24px 60px rgba(0, 0, 0, 0.85);
            color: var(--text-primary, #f8fafc);
            overflow: hidden;
            box-sizing: border-box;
        }}
        .bds-feedback-header {{
            padding: 18px 20px 14px 20px;
            border-bottom: 1px solid var(--border-color, rgba(255, 255, 255, 0.08));
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 12px;
            flex-shrink: 0;
        }}
        .bds-feedback-title-wrap {{
            display: flex;
            flex-direction: column;
            gap: 4px;
        }}
        .bds-feedback-title {{
            font-size: 1.12rem;
            font-weight: 700;
            color: var(--text-primary);
            display: flex;
            align-items: center;
            gap: 8px;
        }}
        .bds-feedback-sub {{
            font-size: 0.80rem;
            color: var(--text-muted);
            line-height: 1.45;
        }}
        .bds-feedback-close {{
            background: var(--tint);
            border: 1px solid var(--border-color);
            border-radius: 50%;
            width: 32px;
            height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: var(--text-secondary);
            cursor: pointer;
            transition: all 0.15s ease;
            flex-shrink: 0;
        }}
        .bds-feedback-close:hover {{
            background: var(--tint-strong);
            color: var(--text-primary);
        }}
        .bds-feedback-body {{
            padding: 18px 20px;
            overflow-y: auto;
            flex: 1;
            display: flex;
            flex-direction: column;
            gap: 16px;
            box-sizing: border-box;
        }}
        .bds-contact-card {{
            background: var(--tint);
            border: 1px solid var(--border-color);
            border-radius: var(--radius-md);
            padding: 14px 16px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 12px;
        }}
        .bds-contact-meta {{
            display: flex;
            align-items: center;
            gap: 12px;
        }}
        .bds-contact-icon {{
            width: 38px;
            height: 38px;
            border-radius: 8px;
            background: rgba(99, 102, 241, 0.14);
            border: 1px solid rgba(99, 102, 241, 0.30);
            color: var(--vault-ink);
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }}
        .bds-contact-details {{
            display: flex;
            flex-direction: column;
            gap: 2px;
        }}
        .bds-contact-label {{
            font-size: 0.78rem;
            font-weight: 700;
            color: var(--text-muted);
        }}
        .bds-contact-email {{
            font-family: inherit; font-variant-numeric: tabular-nums;
            font-size: 0.90rem;
            font-weight: 700;
            color: var(--text-primary);
            text-decoration: none;
        }}
        .bds-contact-actions {{
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }}
        .bds-btn-pill {{
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 7px 13px;
            border-radius: var(--radius-sm);
            font-size: 0.78rem;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.15s ease;
            border: 1px solid var(--border-color);
            background: var(--tint);
            color: var(--text-secondary);
            text-decoration: none;
            white-space: nowrap;
        }}
        .bds-btn-pill:hover {{
            background: var(--tint-strong);
            color: var(--text-primary);
            border-color: var(--border-strong);
        }}
        .bds-btn-pill.primary {{
            background: #4f46e5;
            border-color: #6366f1;
            color: #ffffff !important;
            font-weight: 700;
        }}
        .bds-btn-pill.primary:hover {{
            background: #4338ca;
            box-shadow: none;
        }}
        .year-tabs-wrap {{
            display: flex;
            justify-content: center;
            margin: 0 auto 18px;
        }}
        .year-tabs {{
            display: inline-flex;
            gap: 4px;
            padding: 4px;
            background: var(--tint);
            border: 1px solid var(--border-color);
            border-radius: 9999px;
        }}
        .year-tab {{
            border: 0;
            background: transparent;
            color: var(--text-muted);
            font: inherit;
            font-size: 0.85rem;
            font-weight: 600;
            padding: 8px 18px;
            border-radius: 9999px;
            cursor: pointer;
            transition: background 0.18s ease, color 0.18s ease;
        }}
        .year-tab:hover {{
            color: var(--text-primary);
        }}
        .year-tab:focus-visible {{
            outline: 2px solid #38bdf8;
            outline-offset: 2px;
        }}
        .year-tab[aria-selected="true"] {{
            background: rgba(56, 189, 248, 0.16);
            color: #f8fafc;
            box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.45);
        }}
        .portal-cards-grid.hidden-panel {{
            display: none !important;
        }}
        .bds-template-section {{
            display: flex;
            flex-direction: column;
            gap: 8px;
        }}
        .bds-template-header {{
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            flex-wrap: wrap;
        }}
        .bds-template-label {{
            font-size: 0.78rem;
            font-weight: 700;
            color: var(--text-muted);
        }}
        .bds-template-box {{
            background: var(--bg-base);
            border: 1px solid var(--border-color);
            border-radius: var(--radius-md);
            padding: 12px 14px;
            font-family: inherit; font-variant-numeric: tabular-nums;
            font-size: 0.78rem;
            line-height: 1.55;
            color: var(--text-secondary);
            max-height: 220px;
            overflow-y: auto;
            white-space: pre-wrap;
            word-break: break-word;
            user-select: all;
        }}
        .bds-feedback-footer {{
            padding: 12px 20px;
            border-top: 1px solid var(--border-color);
            background: var(--tint);
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 10px;
            flex-shrink: 0;
        }}
        .bds-github-star-hint {{
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 0.78rem;
            color: var(--text-muted);
        }}
        .bds-github-star-hint a {{
            color: var(--amber-ink);
            text-decoration: none;
            font-weight: 600;
        }}
        .bds-github-star-hint a:hover {{
            text-decoration: underline;
        }}

        /* Respect Reduced Motion */
        @media (prefers-reduced-motion: reduce) {{
            *, ::before, ::after {{
                animation-duration: 0.01ms !important;
                animation-iteration-count: 1 !important;
                transition-duration: 0.01ms !important;
            }}
        }}

        /* =============================================================
           SHARED LAYER: subject colours, study tools, phone rules
           Each card, segment and row carries --c, --ink-d, --ink-l, --grad, --btn, --btn-h.
           ============================================================= */
        button, input, select, textarea {{ font-family: inherit; }}
        [hidden] {{ display: none !important; }}
        :focus-visible {{ outline: 2px solid var(--vault-ink); outline-offset: 2px; }}
        .portal-card, .breakdown-row {{ --ink: var(--ink-d); }}
        [data-theme="light"] .progress-segment-tooltip {{ background: #ffffff; box-shadow: 0 8px 20px rgba(15, 23, 42, 0.14); }}
        [data-theme="light"] .portal-card, [data-theme="light"] .breakdown-row {{ --ink: var(--ink-l); }}
        .brand-logo-tile {{ border: 0; background: none; overflow: hidden; }}
        .brand-logo-tile svg, .footer-brand-logo svg {{ width: 100%; height: 100%; display: block; }}
        .footer-brand-logo {{ border: 0; background: none; padding: 0; overflow: hidden; }}

        .portal-card {{ min-width: 0; }}
        .portal-card:hover, .portal-card:focus-within {{ border-color: var(--c); box-shadow: 0 0 0 1px var(--c), var(--shadow-md); }}
        .card-paper-tag {{ background: color-mix(in srgb, var(--c) 13%, transparent); color: var(--ink); border: 1px solid color-mix(in srgb, var(--c) 40%, transparent); }}
        .card-logo-box {{ width: 48px; height: 48px; border-radius: 11px; }}
        .card-logo-box svg {{ width: 48px; height: 48px; }}
        .card-title-stack {{ min-width: 0; }}
        .card-specialty-sub {{ text-transform: none; letter-spacing: 0; font-size: 0.82rem; }}
        .card-desc {{ display: block; min-height: 0; max-height: none; overflow: visible; }}
        .preview-bubbles-grid {{ grid-template-columns: repeat(2, minmax(0, 1fr)); }}
        .preview-bubble {{ min-width: 0; }}
        .preview-bubble:hover, .btn-view-all-topics:hover {{ border-color: var(--c); color: var(--ink); }}
        .btn-view-all-topics {{ height: 36px; }}
        .card-topic-preview-box {{ margin-top: auto; }}
        .card-actions-dock {{ margin-top: 0; }}
        .card-fill, .segment-fill {{ width: 0; background: var(--grad); }}
        .btn-launch {{ background: var(--btn); }}
        .btn-launch:hover {{ background: var(--btn-h); filter: none; }}
        .breakdown-dot {{ background: var(--c); flex-shrink: 0; }}

        .year-tab {{ color: var(--text-secondary); min-height: 40px; padding: 8px 22px; }}
        .year-tab[aria-selected="true"] {{ background: var(--vault-btn); color: #ffffff; box-shadow: none; }}

        .progress-strip-container {{ padding: 8px 18px; margin-bottom: 20px; }}
        .progress-strip-inner {{ height: auto; min-height: 36px; }}
        .progress-strip-left {{ background: none; border: 0; cursor: pointer; min-height: 36px; padding: 0; text-align: left; }}
        .progress-strip-right {{ margin-left: 8px; }}
        .progress-strip-segment {{ min-width: 14px; background: color-mix(in srgb, var(--c) 22%, transparent); border-radius: 9999px; }}
        .progress-strip-segment:hover, .progress-strip-segment:focus-visible {{ filter: none; box-shadow: 0 0 0 2px var(--c); }}
        .progress-segment-tooltip {{ min-width: 180px; width: max-content; white-space: nowrap; pointer-events: none !important; }}
        .progress-breakdown-popover {{ flex-wrap: wrap; white-space: normal; max-width: calc(100% - 40px); }}

        .tools-band {{ position: relative; margin-bottom: 32px; }}
        .tools-heading {{ font-size: 1.15rem; font-weight: 700; margin: 0; color: var(--text-primary); }}
        .tools-sub {{ font-size: 0.9rem; color: var(--text-secondary); margin: 0 0 12px; }}
        .tools-row {{ display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }}
        .tool-tile {{ display: flex; align-items: center; gap: 11px; padding: 11px 12px; min-width: 0; text-align: left; cursor: pointer; border-radius: 12px;
            background: var(--bg-surface); border: 1px solid var(--border-color); color: var(--text-primary); transition: transform 0.15s ease, border-color 0.15s ease; }}
        .tool-tile:hover, .tool-tile[aria-expanded="true"] {{ border-color: var(--vault-ink); transform: translateY(-2px); }}
        .tool-icon {{ flex: 0 0 42px; width: 42px; height: 42px; }}
        .tool-icon svg {{ display: block; width: 100%; height: 100%; }}
        .tool-text {{ display: grid; min-width: 0; line-height: 1.3; }}
        .tool-text strong {{ font-size: 0.9rem; font-weight: 700; }}
        .tool-text span {{ font-size: 0.78rem; color: var(--text-secondary); }}
        .tool-picker {{ display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }}
        .tool-picker-label {{ font-size: 0.84rem; font-weight: 700; margin-right: 4px; }}
        .tool-choice {{ display: inline-flex; align-items: center; gap: 7px; min-height: 38px; padding: 0 14px; border-radius: 9999px; font-size: 0.84rem; font-weight: 600;
            color: var(--text-primary); background: var(--bg-surface); border: 1px solid var(--border-strong); text-decoration: none; }}
        .tool-choice:hover {{ border-color: var(--vault-ink); }}

        .hub-search-item-tag {{ max-width: 42%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }}
        .hub-search-more {{ width: 100%; min-height: 36px; background: none; border: 0; cursor: pointer; text-align: left; padding: 4px 10px; font-size: 0.8rem; font-weight: 700; color: var(--vault-ink); }}
        .rubric-segmented-bar {{ flex-wrap: wrap; }}
        .rubric-tab-btn {{ min-height: 36px; }}
        .rubric-tab-btn.active, .lab-tab-btn.active {{ background: var(--vault-btn); color: #ffffff; border-color: transparent; }}
        .rubric-desc {{ font-size: 0.88rem; color: var(--text-secondary); line-height: 1.5; }}
        .rubric-step-num {{ color: var(--vault-ink); }}
        .rubric-step-look {{ font-size: 0.8rem; line-height: 1.45; color: var(--text-secondary); }}
        .timer-ctrl-btn.primary, .overflow-timer-btn.primary, .bds-btn-pill.primary {{ background: var(--vault-btn); border-color: var(--vault-btn); color: #ffffff !important; }}
        .bds-btn-pill.primary:hover {{ background: #115e59; box-shadow: none; }}
        .lab-modal-body {{ overflow-x: auto; }}

        .lab-tab-btn {{ color: var(--text-secondary); flex-shrink: 0; min-height: 44px; }}
        .lab-modal-tabs {{ flex-shrink: 0; overflow-x: auto; overflow-y: hidden; }}
        .overflow-close-btn {{ min-width: 40px; min-height: 40px; font-size: 1.4rem; }}
        .panel-launch-link {{ display: inline-flex; align-items: center; min-height: 36px; color: var(--vault-ink); }}
        .panel-paper-badge {{ white-space: nowrap; }}
        .panel-header-info {{ flex-wrap: wrap; min-width: 0; }}
        /* Design rules in force (tools/guides/07_design_rules.md): flat colour, one accent per subject,
           no glow or blur, sentence case, two typefaces, one left edge for header, page and footer. */
        .header-solid, .footer-inner, .main-content {{ padding-left: 24px; padding-right: 24px; }}
        .hero-banner {{ margin: 0 0 24px; padding: 0; }}
        .hero-title {{ font-size: 2.3rem; line-height: 1.12; letter-spacing: -0.01em; }}
        .hero-sub {{ font-size: 1.05rem; line-height: 1.5; max-width: 62ch; }}
        .nav-btn {{ background: none; border-color: transparent; font-weight: 600; box-shadow: none; }}
        .nav-btn:hover {{ background: var(--tint-strong); border-color: transparent; }}
        .year-tabs-wrap {{ justify-content: flex-start; margin: 0 0 18px; border-bottom: 1px solid var(--border-color); }}
        .year-tabs {{ background: none; border: 0; padding: 0; gap: 22px; border-radius: 0; box-shadow: none; }}
        .year-tab, .year-tab[aria-selected="true"] {{ background: none; border-radius: 0; padding: 8px 2px; font-size: 1.02rem; font-weight: 600; color: var(--text-secondary); border-bottom: 3px solid transparent; margin-bottom: -1px; }}
        .year-tab:hover {{ color: var(--text-primary); background: none; }}
        .year-tab[aria-selected="true"] {{ color: var(--text-primary); border-bottom-color: var(--vault-ink); }}
        .progress-strip-container {{ background: none; border: 0; box-shadow: none; padding: 0; margin-bottom: 30px; }}
        .progress-strip-container .progress-breakdown-popover {{ left: 0; }}
        .progress-strip-segment:hover, .progress-strip-segment:focus-visible {{ transform: none; }}
        .segment-tooltip-dot, .breakdown-dot {{ box-shadow: none; }}
        .segment-tooltip-stats, .progress-strip-right, .card-essay-count, .card-progress-row {{ font-family: inherit; font-variant-numeric: tabular-nums; }}
        .tool-tile {{ transition: background-color 0.12s ease, border-color 0.12s ease; padding: 9px 12px 9px 9px; }}
        .tool-tile:hover {{ background: var(--bg-surface-elevated); border-color: var(--border-strong); transform: none; }}
        .tool-tile[aria-expanded="true"] {{ border-color: var(--vault-ink); transform: none; }}
        .portal-card, .portal-card:hover {{ transform: none; box-shadow: none; }}
        .portal-card:hover, .portal-card:focus-within {{ border-color: var(--c); box-shadow: 0 0 0 1px var(--c); }}
        .card-header-row {{ margin-bottom: 10px; }}
        .card-paper-tag {{ background: none; border: 0; padding: 0; border-radius: 0; font-size: 0.84rem; font-weight: 600; letter-spacing: 0; color: var(--ink); }}
        .card-essay-count, .essay-count-num, .essay-count-label {{ font-size: 0.84rem; font-weight: 500; font-family: inherit; color: var(--text-secondary); letter-spacing: 0; }}
        .card-logo-box, .card-logo-box svg {{ width: 56px; height: 56px; box-shadow: none; }}
        .card-logo-box {{ border: 0; background: none; border-radius: 0; }}
        .card-portal-title {{ font-size: 1.45rem; }}
        .card-topic-preview-box {{ background: none; border: 0; padding: 0; }}
        .preview-bubbles-grid {{ gap: 0 16px; border-top: 1px solid var(--border-color); }}
        .preview-bubble {{ background: none; border: 0; border-bottom: 1px solid var(--border-color); border-radius: 0; padding: 7px 0; font-size: 0.84rem; text-align: left; color: var(--text-secondary); }}
        .preview-bubble:hover {{ background: none; color: var(--ink); text-decoration: none; }}
        .btn-view-all-topics, .btn-view-all-topics:hover {{ background: none; border: 0; padding: 0; justify-content: flex-start; text-align: left; color: var(--ink); font-size: 0.86rem; font-weight: 600; }}
        .btn-view-all-topics:hover {{ text-decoration: underline; text-underline-offset: 3px; }}
        .btn-launch {{ box-shadow: none; }}
        .hub-footer {{ margin-top: 32px; padding-left: 0; padding-right: 0; }}
        .footer-brand-block {{ border: 0; padding-bottom: 0; }}
        .footer-inner {{ display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 2fr); gap: 28px 48px; align-items: start; }}
        .footer-bottom-bar {{ grid-column: 1 / -1; }}
        .footer-col-heading {{ font-size: 0.95rem; font-weight: 700; color: var(--text-primary); letter-spacing: 0; }}
        .footer-action-pill {{ background: none; border: 0; padding: 4px 0; min-height: 32px; justify-content: flex-start; }}
        .footer-action-pill:hover {{ background: none; text-decoration: underline; text-underline-offset: 3px; }}
        .footer-contact-row {{ justify-content: flex-start; gap: 8px; padding: 4px 0; background: none; border: 0; }}
        .footer-contact-email {{ font-family: inherit; font-weight: 500; }}
        @media (max-width: 767px) {{
            .header-solid, .footer-inner, .main-content {{ padding-left: 16px; padding-right: 16px; }}
            .hero-title {{ font-size: 1.75rem; }}
            .hero-sub {{ font-size: 0.98rem; }}
            .footer-inner {{ grid-template-columns: minmax(0, 1fr); gap: 24px; }}
            .footer-action-pill {{ min-height: 44px; }}
        }}
        @media (max-width: 1180px) {{ .tools-row {{ grid-template-columns: repeat(3, minmax(0, 1fr)); }} }}
        @media (max-width: 767px) {{
            .brand-wordmark {{ max-width: none; white-space: normal; font-size: 0.88rem; line-height: 1.15; }}
            .progress-strip-left {{ justify-content: flex-start; flex-wrap: nowrap; }}
            .progress-strip-right {{ margin-left: auto; white-space: nowrap; }}
            .tools-row {{ grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }}
            .tool-tile {{ padding: 9px 10px; gap: 9px; }}
            .tool-tile:last-child {{ grid-column: 1 / -1; }}
            .tool-icon {{ flex-basis: 34px; width: 34px; height: 34px; }}
            .tool-text span {{ font-size: 0.78rem; }}
            .year-tabs {{ display: grid; grid-template-columns: 1fr 1fr; width: 100%; }}
            .year-tab {{ min-height: 44px; }}
            .progress-strip-inner {{ gap: 6px; }}
            .progress-strip-track {{ flex: none; }}
            .preview-bubble, .btn-view-all-topics {{ min-height: 40px; line-height: 26px; }}
            .timer-ctrl-btn, .overflow-timer-btn, .bds-btn-pill, .lab-tab-btn, .rubric-tab-btn, .footer-link-btn, .footer-contact-row {{ min-height: 40px; }}
            .bds-contact-email {{ display: inline-flex; align-items: center; min-height: 34px; }}
        }}
    </style>
</head>
<body>

    <!-- 1. SOLID FULL-BLEED STICKY HEADER -->
    <header class="header-solid" data-testid="hub-header" id="hubHeader">
        <a href="#" class="brand-link" onclick="window.scrollTo({{top:0, behavior:'smooth'}})" aria-label="BDS Clinical Vault Home">
            <div class="brand-logo-tile">
                {icon(VAULT, "logoHeader")}
            </div>
            <div class="brand-wordmark-group">
                <span class="brand-wordmark cinzel-brand">BDS Clinical Vault</span>
                <span class="brand-sub">Year III &amp; IV exam notes</span>
            </div>
        </a>

        <!-- Ordinary Search with Inline Dropdown -->
        <div class="header-search-wrap" id="hubSearchContainer">
            <button type="button" class="search-back-btn" id="hubSearchBackBtn" onclick="closeMobileSearch()" aria-label="Back to navigation">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
            </button>
            <div class="hub-search-box">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                <input type="search" id="hubSearchInput" class="hub-search-input" data-testid="search" placeholder="Search every topic ( / )" autocomplete="off" oninput="onHubSearchInput(this.value)" onfocus="onHubSearchFocus()">
                <button type="button" class="hub-search-clear" id="hubSearchClear" style="display:none;" onclick="clearHubSearch()" aria-label="Clear search"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
            </div>
            <div class="hub-search-results" id="hubSearchResults" style="display:none;"></div>
        </div>

        <!-- Desktop Right Nav Tools -->
        <div class="header-right-tools">
            <!-- Focus Study Timer -->
            <div class="focus-timer-container">
                <button class="nav-btn timer-nav-pill" id="navTimerPill" data-testid="focus-timer" onclick="toggleTimerPopover(event)" title="Toggle Focus Study Timer" aria-haspopup="dialog" aria-expanded="false">
                    <span class="timer-chip-dot"></span>
                    <span id="navTimerDisplay" class="mono-num">25:00</span>
                    <span id="navTimerStateText">Focus</span>
                </button>
                <div class="timer-popover-card" id="timerPopover" onclick="event.stopPropagation()">
                    <div class="timer-popover-header" id="timerModeLabel">High-Yield Focus Block</div>
                    <div class="timer-popover-digits" id="timerMainDigits">25:00</div>
                    <div class="timer-popover-controls">
                        <button class="timer-ctrl-btn primary" id="timerStartBtn" onclick="toggleTimer()">Start Focus</button>
                        <button class="timer-ctrl-btn" id="btnPreset25" onclick="resetTimer(25)">25m</button>
                        <button class="timer-ctrl-btn" id="btnPreset50" onclick="resetTimer(50)">50m</button>
                    </div>
                </div>
            </div>

            <!-- Quick Reference Modal Trigger -->
            <button class="nav-btn" data-testid="quick-reference" onclick="toggleLabModal('norm')" title="Quick Reference &amp; Clinical Safety Margins">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/><path d="M6 6h10M6 10h10"/></svg>
                <span>Quick Reference</span>
            </button>

            <!-- Star BDS Vault -->
            <a href="https://github.com/Krrish41/bds-vault" target="_blank" rel="noopener" class="nav-btn star-nav-btn" data-testid="star-vault" title="Star BDS Clinical Vault on GitHub">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                <span>Star</span>
            </a>

            <!-- Feedback / Bug Report -->
            <button type="button" class="nav-btn" data-testid="feedback-btn" onclick="openFeedbackModal()" title="Report Bug or Send Feedback">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                <span>Feedback</span>
            </button>

            <!-- Theme Toggle -->
            <button class="nav-btn" data-testid="theme-toggle" id="themeBtn" onclick="toggleTheme()" aria-label="Toggle Dark and Light Mode" title="Toggle Theme">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
            </button>
        </div>

        <!-- Mobile Action Buttons (<768px) -->
        <div class="mobile-actions-wrap" id="hubMobileActionsWrap">
            <button type="button" class="mobile-search-btn" id="hubSearchIconBtn" onclick="openMobileSearch()" aria-label="Open search">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            </button>
            <button type="button" class="mobile-overflow-btn" id="hubOverflowBtn" onclick="toggleHubOverflow(event)" aria-label="Open menu" aria-haspopup="dialog" aria-expanded="false">
                <span class="overflow-timer-dot" id="overflowTimerDot"></span>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
            </button>
        </div>

        <!-- Mobile Overflow Scrim & Menu -->
        <div class="hub-overflow-scrim" id="hubOverflowScrim" onclick="closeHubOverflow()"></div>
        <div class="hub-overflow-menu" id="hubOverflowMenu" role="dialog" aria-modal="true" aria-labelledby="overflowMenuTitle">
            <div class="overflow-header-row">
                <span class="overflow-menu-title" id="overflowMenuTitle">Menu</span>
                <button type="button" class="overflow-close-btn" id="hubOverflowCloseBtn" onclick="closeHubOverflow()" aria-label="Close menu">&times;</button>
            </div>
            
            <!-- Focus Study Timer Card -->
            <div class="overflow-timer-card">
                <div class="overflow-timer-header">
                    <span>Study Focus Block</span>
                    <span id="overflowTimerState" style="color:var(--text-muted);">25m Preset</span>
                </div>
                <div class="overflow-timer-digits mono-num" id="overflowTimerDigits">25:00</div>
                <div class="overflow-timer-actions">
                    <button type="button" class="overflow-timer-btn primary" id="overflowTimerStartBtn" onclick="toggleTimer()">Start Focus</button>
                    <button type="button" class="overflow-timer-btn" id="overflowPreset25" onclick="resetTimer(25)">25m</button>
                    <button type="button" class="overflow-timer-btn" id="overflowPreset50" onclick="resetTimer(50)">50m</button>
                </div>
            </div>

            <!-- Quick Reference Action -->
            <button type="button" class="overflow-action-row" onclick="closeHubOverflow(); toggleLabModal('norm')">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/><path d="M6 6h10M6 10h10"/></svg>
                <span>Quick Reference &amp; Lab Norms</span>
            </button>

            <!-- Star on GitHub Action -->
            <a href="https://github.com/Krrish41/bds-vault" class="overflow-action-row" target="_blank" rel="noopener">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                <span>Star BDS Vault on GitHub</span>
            </a>

            <!-- Report Bug / Feedback Action -->
            <button type="button" class="overflow-action-row" onclick="closeHubOverflow(); openFeedbackModal()">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                <span>Report Bug / Feedback</span>
            </button>

            <!-- Theme Toggle Action -->
            <button type="button" class="overflow-action-row" id="overflowThemeBtn" onclick="toggleTheme()">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
                <span id="overflowThemeLabel">Toggle Theme</span>
            </button>
        </div>
    </header>

    <!-- 2. MAIN HUB CONTENT -->
    <main class="main-content" id="appRoot">
        <!-- Hero Banner -->
        <section class="hero-banner">
            <h1 class="hero-title editorial-heading">BDS exam notes, Year III and Year IV</h1>
            <p class="hero-sub">Nine subjects and {total_topics:,} topics: 15-mark answers, viva questions, labelled diagrams, flashcards and audio. Free, with the book and page beside the facts.</p>
        </section>

        <div class="year-tabs-wrap">
            <div class="year-tabs" role="tablist" aria-label="Year" data-testid="year-tabs">
                <button type="button" class="year-tab" role="tab" id="tabYear3" data-year="3" data-testid="year-tab-3" aria-selected="true" aria-controls="year3Grid" tabindex="0">Year III ({len(by_year[3])})</button>
                <button type="button" class="year-tab" role="tab" id="tabYear4" data-year="4" data-testid="year-tab-4" aria-selected="false" aria-controls="year4Grid" tabindex="-1">Year IV ({len(by_year[4])})</button>
            </div>
        </div>
{strip_html(3)}{strip_html(4)}

        <section class="tools-band" aria-label="Study tools in every subject" data-testid="tools-band">
            <h2 class="tools-heading">Study tools</h2>
            <p class="tools-sub">Every subject has all five. Pick a tool, then a subject.</p>
            <div class="tools-row">{tools_html}</div>
            <div class="tool-picker" id="toolPicker" hidden></div>
        </section>

        <div class="progress-segment-tooltip" id="progressSegmentTooltip" role="tooltip" aria-hidden="true">
            <div class="segment-tooltip-top"><span class="segment-tooltip-dot" id="segTooltipDot"></span><span class="segment-tooltip-title" id="segTooltipTitle"></span></div>
            <span class="segment-tooltip-stats" id="segTooltipStats"></span>
        </div>

        <div class="portal-cards-grid" id="year3Grid" role="tabpanel" aria-labelledby="tabYear3" data-testid="year-panel-3">{cards_html[3]}
        </div>
        <div class="portal-cards-grid hidden-panel" id="year4Grid" role="tabpanel" aria-labelledby="tabYear4" data-testid="year-panel-4">{cards_html[4]}
        </div>
    </main>

    <!-- 5. TOPIC PANEL OVERLAY (DESKTOP POPOVER & MOBILE BOTTOM SHEET) -->
    <div class="topic-panel-scrim" id="topicPanelScrim" data-testid="topic-panel-scrim" onclick="closeTopicPanel()"></div>
    
    <div class="topic-panel" id="topicPanel" data-testid="topic-panel" role="dialog" aria-modal="true" aria-labelledby="topicPanelTitle">
        <div class="bottom-sheet-handle"></div>
        <div class="panel-header">
            <div class="panel-header-info">
                <span class="panel-paper-badge" id="topicPanelBadge"></span>
                <span class="panel-title" id="topicPanelTitle"></span>
                <span class="panel-count" id="topicPanelCount"></span>
            </div>
            <button class="panel-close-btn" data-testid="topic-panel-close" onclick="closeTopicPanel()" aria-label="Close topics panel">&times;</button>
        </div>

        <div class="panel-filter-row">
            <input type="text" id="topicPanelFilter" data-testid="topic-panel-filter" class="panel-filter-input" placeholder="Filter topics…" oninput="onFilterTopicPanel(this.value)" autocomplete="off">
            <button class="filter-clear-btn" id="topicFilterClear" onclick="clearTopicPanelFilter()" style="display:none;" aria-label="Clear filter">&times;</button>
            <div id="topicPanelLiveRegion" class="sr-only" aria-live="polite"></div>
        </div>

        <div class="panel-topics-list" id="topicPanelList" data-testid="topic-panel-list">
            <!-- Populated Dynamically by JS -->
        </div>

        <div class="panel-empty-state" id="topicPanelEmpty" style="display:none;">
            <span>No topics match your filter.</span><br>
            <button onclick="clearTopicPanelFilter()">Clear Filter</button>
        </div>

        <div class="panel-footer-bar">
            <a href="#" id="topicPanelLaunchLink" target="_blank" class="panel-launch-link">Open portal</a>
        </div>
    </div>

    <!-- 6. QUICK REFERENCE MODAL (NORMS, CUTOFFS & 15-MARK RUBRICS) -->
    <div class="lab-modal-overlay" id="labModal" onclick="handleModalBackdropClick(event)">
        <div class="lab-modal-card" onclick="event.stopPropagation()">
            <div class="lab-modal-header">
                <div>
                    <h3 style="font-size:1.15rem; font-weight:700;">Quick Reference</h3>
                    <div style="font-size:0.75rem; color:var(--text-muted);">Marking schemes, chairside cutoffs and normal values</div>
                </div>
                <button class="nav-btn" onclick="toggleLabModal()" style="padding:6px 12px;">Close</button>
            </div>
            <div class="lab-modal-tabs">
                <button class="lab-tab-btn active" id="labTabBtn-rubric" onclick="switchLabTab('rubric')">Marking Schemes</button>
                <button class="lab-tab-btn" id="labTabBtn-cutoffs" onclick="switchLabTab('cutoffs')">Chairside Cutoffs</button>
                <button class="lab-tab-btn" id="labTabBtn-norm" onclick="switchLabTab('norm')">Normal Values</button>
            </div>
            <div class="lab-modal-body">
                <!-- Tab 1: Re-homed 15-Mark University Rubrics -->
                <div id="labTabContent-rubric">
                    <div class="rubric-modal-wrap">
                        <div class="rubric-segmented-bar">{scheme_tabs_html}</div>
                        <p id="rubricDescText" class="rubric-desc">How a 15-mark answer is split. The Exam Simulator in each subject uses the same scheme.</p>
                        <div class="rubric-steps-grid" id="rubricGridContainer">
                            <!-- Populated Dynamically by switchRubric() -->
                        </div>
                    </div>
                </div>

                <!-- Tab 2: Chairside Cutoffs -->
                <div id="labTabContent-cutoffs" style="display: none;">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>Clinical Parameter</th>
                                <th>Safe Chairside Cutoff</th>
                                <th>Action If Beyond Cutoff</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr><td><strong>Platelet Count</strong></td><td>&gt; 50,000 /mm³ (routine)<br>&gt; 80,000 /mm³ (major)</td><td>Postpone surgery; hematology consult; consider platelet transfusion</td></tr>
                            <tr><td><strong>PT / INR</strong></td><td>&le; 2.5 – 3.0</td><td>Consult physician for anticoagulant tapering; local hemostatic agents</td></tr>
                            <tr><td><strong>Fasting Blood Glucose</strong></td><td>&lt; 126 mg/dL (target &lt; 180 postprandial)</td><td>Risk of surgical wound infection; treat acute odontogenic infection first</td></tr>
                            <tr><td><strong>Glycated Hb (HbA1c)</strong></td><td>&lt; 7.0% (moderately safe &lt; 8.0%)</td><td>Avoid elective major flaps if &gt; 8.5%; antimicrobial prophylaxis considered</td></tr>
                            <tr><td><strong>Absolute Neutrophil Count (ANC)</strong></td><td>&gt; 1,000 /mm³</td><td>Antibiotic prophylaxis if 500–1,000; defer elective procedures if &lt; 500</td></tr>
                            <tr><td><strong>Blood Pressure</strong></td><td>&lt; 160 / 100 mmHg</td><td>Stage 2 (&ge; 160/100): defer elective surgery; avoid high-dose adrenaline</td></tr>
                            <tr><td><strong>Bleeding Time</strong></td><td>&lt; 10 minutes</td><td>Investigate for antiplatelet therapy (aspirin/clopidogrel) or vWD</td></tr>
                        </tbody>
                    </table>
                </div>

                <!-- Tab 3: Normal Lab Norms -->
                <div id="labTabContent-norm" style="display: none;">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>Investigation</th>
                                <th>Reference Normal Range</th>
                                <th>Chairside Dental Implications</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr><td><strong>Hemoglobin (Hb)</strong></td><td>M: 13.5–17.5 g/dL<br>F: 12.0–15.5 g/dL</td><td>Elective surgery postponed if Hb &lt; 10 g/dL</td></tr>
                            <tr><td><strong>Platelet Count</strong></td><td>150,000 – 450,000 /mm³</td><td>Safe for routine extraction: &gt; 50,000 /mm³<br>Major maxillofacial: &gt; 80,000–100,000 /mm³</td></tr>
                            <tr><td><strong>Prothrombin Time / INR</strong></td><td>PT: 11–13.5 sec<br>INR: 0.8 – 1.1</td><td>Minor dental surgery safe: INR &le; 2.5 – 3.0 (with local hemostatics)</td></tr>
                            <tr><td><strong>Bleeding Time (Ivy)</strong></td><td>2 – 7 minutes</td><td>Abnormal: &gt; 10 mins (suspect platelet dysfunction/vWD)</td></tr>
                            <tr><td><strong>Clotting Time (Lee-White)</strong></td><td>5 – 11 minutes</td><td>Abnormal: &gt; 15 mins (suspect coagulation factor deficiency)</td></tr>
                            <tr><td><strong>Fasting Blood Glucose</strong></td><td>70 – 99 mg/dL</td><td>Impaired: 100–125 mg/dL<br>Diabetes: &ge; 126 mg/dL</td></tr>
                            <tr><td><strong>HbA1c (Glycated Hb)</strong></td><td>Normal: &lt; 5.7%</td><td>Well controlled: &lt; 7.0%<br>Poor control (&gt; 8.5%): higher infection &amp; delayed healing risk</td></tr>
                            <tr><td><strong>Absolute Neutrophil Count (ANC)</strong></td><td>1,500 – 8,000 /mm³</td><td>Safe chairside: &gt; 1,000 /mm³<br>Severe neutropenia (&lt; 500 /mm³): postpone elective care</td></tr>
                            <tr><td><strong>Serum Creatinine</strong></td><td>0.6 – 1.2 mg/dL</td><td>Elevated (&gt; 1.5 mg/dL): caution with NSAIDs, dose-reduce antibiotics</td></tr>
                            <tr><td><strong>Blood Pressure (JNC-7)</strong></td><td>Normal: &lt; 120 / 80 mmHg</td><td>Stage 1: 140–159 / 90–99 mmHg<br>Stage 2: &ge; 160 / &ge; 100 mmHg (limit epinephrine)</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    </div>

    <!-- 8. STRUCTURED PROFESSIONAL FOOTER & QUICK REFERENCES -->
    <footer class="hub-footer" data-testid="hub-footer">
        <div class="footer-inner">
            <!-- Brand Row -->
            <div class="footer-brand-block">
                <div class="footer-brand-header">
                    <div class="footer-brand-logo" aria-hidden="true">
                        {icon(VAULT, "logoFooter")}
                    </div>
                    <div class="footer-brand-text">
                        <span class="footer-brand-title cinzel-brand">BDS Clinical Vault</span>
                        <span class="footer-brand-tagline">Free exam notes for Year III and Year IV BDS</span>
                    </div>
                </div>
            </div>

            <!-- 2-Column Navigation & Action Grid -->
            <div class="footer-grid">
                <!-- Col 1: University Clinical Reference -->
                <div class="footer-col">
                    <h3 class="footer-col-heading">Reference</h3>
                    <ul class="footer-links-list">
                        <li>
                            <button type="button" class="footer-link-btn" onclick="toggleLabModal('rubric')">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/><path d="M6 6h10M6 10h10"/></svg>
                                <span>Marking Schemes</span>
                            </button>
                        </li>
                        <li>
                            <button type="button" class="footer-link-btn" onclick="toggleLabModal('cutoffs')">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/></svg>
                                <span>Chairside Cutoffs</span>
                            </button>
                        </li>
                        <li>
                            <button type="button" class="footer-link-btn" onclick="toggleLabModal('norm')">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
                                <span>Normal Laboratory Values</span>
                            </button>
                        </li>
                    </ul>
                </div>

                <!-- Col 2: Community & Direct Feedback -->
                <div class="footer-col">
                    <h3 class="footer-col-heading">Contact</h3>
                    <div class="footer-actions-group">
                        <a href="https://github.com/Krrish41/bds-vault" target="_blank" rel="noopener" class="footer-action-pill star-pill">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                            <span>Star on GitHub</span>
                        </a>
                        <button type="button" class="footer-action-pill feedback-pill" onclick="openFeedbackModal()">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                            <span>Report a mistake or send feedback</span>
                        </button>
                        <a href="mailto:krrish4173@gmail.com?subject=[BDS%20Vault%20Bug%20Report]" class="footer-contact-row" title="Direct Email Bug Report">
                            <span class="footer-contact-label">Email:</span>
                            <span class="footer-contact-email mono-num">krrish4173@gmail.com</span>
                        </a>
                    </div>
                </div>
            </div>

            <!-- Bottom Copyright & Academic Ethics -->
            <div class="footer-bottom-bar">
                <span class="footer-copy">&copy; 2026 BDS Clinical Vault &middot; Free and non-commercial &middot; Study notes, not clinical advice &middot; Version {hub_version}</span>
                <span class="footer-accreditation">Made by a BDS student for BDS students</span>
            </div>
        </div>
    </footer>

    <!-- 9. SCRIPT ENGINE -->
    <script>
        // --- 1. Subjects (topic titles arrive in hub-topics.js) ---
        const SUBJECTS = {subjects_json};
        const HTML_ESCAPES = {{ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }};
        const escHtml = s => String(s).replace(/[&<>"]/g, c => HTML_ESCAPES[c]);
        let allTopics = null;

        function topicsOf(key) {{
            const data = (window.HUB_TOPICS || {{}})[key];
            if (!data) return [];
            const s = SUBJECTS[key];
            return data.t.map(([title, id, cat]) => ({{ id, title, category: data.c[cat], url: `${{s.url}}#/topic/${{id}}`, key }}));
        }}

        /* Runs fn once the topic list is there (at once if it already is). */
        function withTopics(fn) {{
            if (window.HUB_TOPICS) {{ fn(); return; }}
            const tag = document.getElementById('hubTopicsScript');
            if (tag) tag.addEventListener('load', fn, {{ once: true }});
        }}

        // --- 2. Progress, read from what each portal saved in this browser ---
        function doneMap(key) {{
            const legacy = key === 'pathology' ? 'oral_pathology_completed_topics' : `${{key}}_completed_topics`;
            try {{ return JSON.parse(localStorage.getItem(`bds.${{key}}.progress`) || localStorage.getItem(legacy) || '{{}}') || {{}}; }}
            catch (e) {{ return {{}}; }}
        }}

        function calculateOverallProgress() {{
            const years = {{}};
            Object.entries(SUBJECTS).forEach(([key, s]) => {{
                s.done = Math.min(s.total, Object.values(doneMap(key)).filter(Boolean).length);
                s.pct = s.total ? Math.round(s.done / s.total * 100) : 0;
                const width = s.total ? s.done / s.total * 100 : 0;
                ['stripFill_', 'cardFill_'].forEach(id => {{ const el = document.getElementById(id + key); if (el) el.style.width = `${{width}}%`; }});
                const row = document.getElementById(`breakdownVal_${{key}}`);
                if (row) row.textContent = `${{s.done}} / ${{s.total}}`;
                const txt = document.getElementById(`cardText_${{key}}`);
                if (txt) txt.textContent = `${{s.done}} of ${{s.total}} done`;
                const y = years[s.year] = years[s.year] || {{ done: 0, total: 0 }};
                y.done += s.done;
                y.total += s.total;
            }});
            Object.entries(years).forEach(([year, y]) => {{
                const el = document.getElementById(`yearStats${{year}}`);
                if (el) el.textContent = `${{y.done}} of ${{y.total}} done, ${{Math.round(y.done / y.total * 100)}}%`;
            }});
        }}

        calculateOverallProgress();
        window.addEventListener('focus', calculateOverallProgress);

        // --- 2b. Progress Strip Segment Tooltip Positioning & Interactions ---
        function showSegmentTooltip(seg) {{
            const s = SUBJECTS[seg.dataset.portal];
            const tip = document.getElementById('progressSegmentTooltip');
            const strip = seg.closest('.progress-strip-container');
            if (!s || !tip || !strip) return;
            document.getElementById('segTooltipDot').style.background = s.color;
            document.getElementById('segTooltipTitle').textContent = s.name;
            document.getElementById('segTooltipStats').textContent = `${{s.done}} of ${{s.total}} done (${{s.pct}}%)`;
            strip.appendChild(tip);
            tip.classList.add('visible');
            tip.setAttribute('aria-hidden', 'false');
            const box = strip.getBoundingClientRect(), r = seg.getBoundingClientRect(), half = tip.offsetWidth / 2;
            tip.style.left = `${{Math.max(half + 8, Math.min(r.left + r.width / 2 - box.left, box.width - half - 8))}}px`;
        }}

        function hideSegmentTooltip() {{
            const tip = document.getElementById('progressSegmentTooltip');
            tip.classList.remove('visible');
            tip.setAttribute('aria-hidden', 'true');
        }}

        document.querySelectorAll('.progress-strip-segment').forEach(seg => {{
            seg.addEventListener('mouseenter', () => showSegmentTooltip(seg));
            seg.addEventListener('mouseleave', hideSegmentTooltip);
            seg.addEventListener('focus', () => showSegmentTooltip(seg));
            seg.addEventListener('blur', hideSegmentTooltip);
        }});

        function closeBreakdowns(except) {{
            document.querySelectorAll('.progress-strip-left').forEach(btn => {{
                if (btn === except) return;
                btn.setAttribute('aria-expanded', 'false');
                btn.closest('.progress-strip-container').querySelector('.progress-breakdown-popover').classList.remove('open');
            }});
        }}

        function toggleBreakdown(btn) {{
            const open = btn.closest('.progress-strip-container').querySelector('.progress-breakdown-popover').classList.toggle('open');
            btn.setAttribute('aria-expanded', String(open));
        }}
        document.addEventListener('click', e => closeBreakdowns(e.target.closest('.progress-strip-left')));

        // --- 2c. Study tools: press one, then choose the subject to open it in ---
        let activeYear = '3';
        function pickTool(btn) {{
            const picker = document.getElementById('toolPicker');
            const wasOpen = btn.getAttribute('aria-expanded') === 'true';
            document.querySelectorAll('.tool-tile').forEach(b => b.setAttribute('aria-expanded', 'false'));
            picker.hidden = wasOpen;
            if (wasOpen) return;
            btn.setAttribute('aria-expanded', 'true');
            const name = btn.querySelector('strong').textContent;
            picker.innerHTML = `<span class="tool-picker-label">Open ${{escHtml(name)}} in</span>` + Object.values(SUBJECTS)
                .filter(s => String(s.year) === activeYear)
                .map(s => `<a class="tool-choice" href="${{s.url}}#/${{btn.dataset.tool}}" target="_blank" rel="noopener"><span class="breakdown-dot" style="background:${{s.color}}"></span>${{escHtml(s.name.replace(' Pro', ''))}}</a>`).join('');
        }}

        // --- 3. Topic Panel Logic (Popover on Desktop, Bottom Sheet on Mobile) ---
        let currentPanelPortal = null;

        function openTopicPanel(portalKey, triggerBtn) {{
            if (!window.HUB_TOPICS) {{ withTopics(() => openTopicPanel(portalKey, triggerBtn)); return; }}
            if (currentPanelPortal === portalKey && isTopicPanelOpen()) {{
                closeTopicPanel();
                return;
            }}
            currentPanelPortal = portalKey;
            const s = SUBJECTS[portalKey];
            if (!s) return;
            const data = {{ name: s.name, badge: s.paper, tagColor: s.btn, url: s.url, topics: topicsOf(portalKey) }};

            // Update Header & Badge
            const badgeEl = document.getElementById('topicPanelBadge');
            const titleEl = document.getElementById('topicPanelTitle');
            const countEl = document.getElementById('topicPanelCount');
            const launchEl = document.getElementById('topicPanelLaunchLink');
            const filterInput = document.getElementById('topicPanelFilter');

            if (badgeEl) {{
                badgeEl.textContent = data.badge;
                badgeEl.style.backgroundColor = data.tagColor;
                badgeEl.style.color = '#ffffff';
            }}
            if (titleEl) titleEl.textContent = data.name;
            if (countEl) countEl.textContent = `${{data.topics.length}} topics`;
            if (launchEl) {{
                launchEl.href = data.url;
                launchEl.textContent = `Open ${{data.name}}`;
            }}
            if (filterInput) {{
                filterInput.placeholder = `Filter ${{data.name}} topics…`;
                filterInput.value = '';
            }}

            // Render topics
            renderTopicPanelItems(data.topics, portalKey);

            // Open overlay
            const scrim = document.getElementById('topicPanelScrim');
            const panel = document.getElementById('topicPanel');
            if (scrim) scrim.classList.add('open');
            if (panel) panel.classList.add('open');

            // ARIA states
            document.querySelectorAll('.btn-view-all-topics').forEach(b => b.setAttribute('aria-expanded', 'false'));
            if (triggerBtn) triggerBtn.setAttribute('aria-expanded', 'true');

            // Check viewport
            if (window.innerWidth < 768) {{
                document.body.style.overflow = 'hidden';
                try {{ history.pushState({{ topicPanelOpen: true }}, ''); }} catch(e) {{}}
            }} else {{
                positionPopover(panel, triggerBtn);
                if (filterInput) setTimeout(() => filterInput.focus(), 50);
            }}
        }}

        function renderTopicPanelItems(topicList, portalKey) {{
            const listEl = document.getElementById('topicPanelList');
            if (!listEl) return;

            const completedObj = doneMap(portalKey);

            // Group by category
            const categories = {{}};
            topicList.forEach((t, idx) => {{
                const cat = t.category || 'Curriculum Topics';
                if (!categories[cat]) categories[cat] = [];
                categories[cat].push({{ ...t, globalIdx: idx }});
            }});

            const catKeys = Object.keys(categories);
            if (catKeys.length <= 1) {{
                listEl.innerHTML = topicList.map((t, idx) => {{
                    const isDone = !!completedObj[t.id];
                    const numStr = String(idx + 1).padStart(2, '0');
                    const tickSvg = isDone
                        ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
                        : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/></svg>';
                    return `
                        <a href="${{t.url}}" target="_blank" class="panel-topic-row" data-title="${{escHtml(t.title.toLowerCase())}}" onclick="closeTopicPanel(false)">
                            <span class="panel-topic-num">${{numStr}}</span>
                            <span class="panel-topic-title">${{escHtml(t.title)}}</span>
                            <span class="panel-topic-tick ${{isDone ? 'completed' : ''}}" title="${{isDone ? 'Completed' : 'Not completed'}}">${{tickSvg}}</span>
                        </a>
                    `;
                }}).join('');
            }} else {{
                listEl.innerHTML = catKeys.map(cat => {{
                    const items = categories[cat];
                    const catDoneCount = items.filter(t => !!completedObj[t.id]).length;
                    return `
                        <div class="panel-category-group">
                            <button type="button" class="panel-category-header" onclick="this.parentElement.classList.toggle('collapsed')">
                                <span>${{escHtml(cat)}} (${{catDoneCount}}/${{items.length}})</span>
                                <span class="panel-category-chevron"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg></span>
                            </button>
                            <div class="panel-category-items">
                                ${{items.map(t => {{
                                    const isDone = !!completedObj[t.id];
                                    const numStr = String(t.globalIdx + 1).padStart(2, '0');
                                    const catTickSvg = isDone
                                        ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
                                        : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/></svg>';
                                    return `
                                        <a href="${{t.url}}" target="_blank" class="panel-topic-row" data-title="${{escHtml(t.title.toLowerCase())}}" onclick="closeTopicPanel(false)">
                                            <span class="panel-topic-num">${{numStr}}</span>
                                            <span class="panel-topic-title">${{escHtml(t.title)}}</span>
                                            <span class="panel-topic-tick ${{isDone ? 'completed' : ''}}" title="${{isDone ? 'Completed' : 'Not completed'}}">${{catTickSvg}}</span>
                                        </a>
                                    `;
                                }}).join('')}}
                            </div>
                        </div>
                    `;
                }}).join('');
            }}

            const liveReg = document.getElementById('topicPanelLiveRegion');
            if (liveReg) liveReg.textContent = `${{topicList.length}} topics shown`;

            const emptyEl = document.getElementById('topicPanelEmpty');
            if (emptyEl) emptyEl.style.display = 'none';
        }}

        function positionPopover(panel, triggerBtn) {{
            if (!triggerBtn || window.innerWidth < 768) return;
            const rect = triggerBtn.getBoundingClientRect();
            const panelWidth = Math.min(420, window.innerWidth - 32);
            const panelHeight = Math.min(520, window.innerHeight * 0.7);

            let left = rect.left + (rect.width / 2) - (panelWidth / 2);
            if (left + panelWidth > window.innerWidth - 16) {{
                left = window.innerWidth - 16 - panelWidth;
            }}
            if (left < 16) left = 16;

            const spaceBelow = window.innerHeight - rect.bottom;
            const spaceAbove = rect.top;
            let top;

            if (spaceBelow >= panelHeight || spaceBelow >= spaceAbove) {{
                top = rect.bottom + 8;
                if (top + panelHeight > window.innerHeight - 16) {{
                    top = Math.max(16, window.innerHeight - 16 - panelHeight);
                }}
            }} else {{
                top = rect.top - panelHeight - 8;
                if (top < 16) top = 16;
            }}

            panel.style.top = `${{top}}px`;
            panel.style.left = `${{left}}px`;
            panel.style.width = `${{panelWidth}}px`;
            panel.style.maxHeight = `${{panelHeight}}px`;
        }}

        function isTopicPanelOpen() {{
            const p = document.getElementById('topicPanel');
            return p && p.classList.contains('open');
        }}

        function closeTopicPanel(shouldPopHistory = true) {{
            const scrim = document.getElementById('topicPanelScrim');
            const panel = document.getElementById('topicPanel');
            if (scrim) scrim.classList.remove('open');
            if (panel) panel.classList.remove('open');
            document.body.style.overflow = '';

            const trigger = document.querySelector(`#${{currentPanelPortal}} .btn-view-all-topics`);
            if (trigger) {{
                trigger.setAttribute('aria-expanded', 'false');
                trigger.focus();
            }}

            if (shouldPopHistory && history.state && history.state.topicPanelOpen) {{
                try {{ history.back(); }} catch(e) {{}}
            }}
            currentPanelPortal = null;
        }}

        function onFilterTopicPanel(val) {{
            const q = val.toLowerCase().trim();
            const words = q.split(/\\s+/).filter(Boolean);
            const list = document.getElementById('topicPanelList');
            const empty = document.getElementById('topicPanelEmpty');
            const clearBtn = document.getElementById('topicFilterClear');
            const liveReg = document.getElementById('topicPanelLiveRegion');
            if (!list) return;

            if (clearBtn) clearBtn.style.display = q ? 'block' : 'none';

            const items = list.querySelectorAll('.panel-topic-row');
            let visibleCount = 0;
            items.forEach(item => {{
                const title = item.getAttribute('data-title') || '';
                const group = item.closest('.panel-category-group');
                const text = title + ' ' + (group ? group.querySelector('.panel-category-header').textContent.toLowerCase() : '');
                const match = words.every(w => text.includes(w));
                item.style.display = match ? 'flex' : 'none';
                if (match) visibleCount++;
            }});

            // Adjust category groups
            list.querySelectorAll('.panel-category-group').forEach(grp => {{
                const grpItems = grp.querySelectorAll('.panel-topic-row');
                const hasVisible = Array.from(grpItems).some(i => i.style.display !== 'none');
                grp.style.display = hasVisible ? 'block' : 'none';
                if (q && hasVisible) {{
                    grp.classList.remove('collapsed');
                }}
            }});

            if (empty) empty.style.display = visibleCount === 0 ? 'block' : 'none';
            if (liveReg) liveReg.textContent = `${{visibleCount}} topics shown`;
        }}

        function clearTopicPanelFilter() {{
            const input = document.getElementById('topicPanelFilter');
            if (input) {{
                input.value = '';
                input.focus();
            }}
            onFilterTopicPanel('');
        }}

        // Popover repositioning on scroll/resize
        window.addEventListener('resize', () => {{
            if (isTopicPanelOpen() && window.innerWidth >= 768) {{
                const trigger = document.querySelector(`#${{currentPanelPortal}} .btn-view-all-topics`);
                const panel = document.getElementById('topicPanel');
                if (trigger && panel) positionPopover(panel, trigger);
            }}
        }});
        window.addEventListener('scroll', () => {{
            if (isTopicPanelOpen() && window.innerWidth >= 768) {{
                const trigger = document.querySelector(`#${{currentPanelPortal}} .btn-view-all-topics`);
                const panel = document.getElementById('topicPanel');
                if (trigger && panel) positionPopover(panel, trigger);
            }}
        }}, {{ passive: true }});

        // Mobile back button closes bottom sheet
        window.addEventListener('popstate', (e) => {{
            if (isTopicPanelOpen()) {{
                closeTopicPanel(false);
            }}
        }});

        // --- 4. Deep Work Pomodoro Study Timer (Synchronized via BdsTimer) ---
        function toggleTimer() {{
            if (window.BdsTimer) {{
                window.BdsTimer.toggle();
            }}
        }}

        function resetTimer(minutes) {{
            if (window.BdsTimer) {{
                window.BdsTimer.reset(minutes);
            }}
        }}

        function toggleTimerPopover(event) {{
            event.stopPropagation();
            const popover = document.getElementById('timerPopover');
            const btn = document.getElementById('navTimerPill');
            if (!popover) return;
            const isOpen = popover.classList.contains('open');
            if (isOpen) {{
                popover.classList.remove('open');
                if (btn) btn.setAttribute('aria-expanded', 'false');
            }} else {{
                popover.classList.add('open');
                if (btn) btn.setAttribute('aria-expanded', 'true');
            }}
        }}

        function closeTimerPopover() {{
            const popover = document.getElementById('timerPopover');
            const btn = document.getElementById('navTimerPill');
            if (popover) popover.classList.remove('open');
            if (btn) btn.setAttribute('aria-expanded', 'false');
        }}

        document.addEventListener('click', (e) => {{
            if (!e.target.closest('.focus-timer-container')) {{
                closeTimerPopover();
            }}
        }});

        // --- 5. Theme Switching Logic ---
        function toggleTheme() {{
            const current = document.documentElement.getAttribute('data-theme') || 'dark';
            const next = current === 'dark' ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', next);
            if (next === 'light') {{
                document.documentElement.classList.add('light');
                document.documentElement.classList.remove('dark');
                if (document.body) {{
                    document.body.classList.add('light');
                    document.body.classList.remove('dark');
                }}
            }} else {{
                document.documentElement.classList.add('dark');
                document.documentElement.classList.remove('light');
                if (document.body) {{
                    document.body.classList.add('dark');
                    document.body.classList.remove('light');
                }}
            }}
            document.documentElement.style.backgroundColor = next === 'light' ? '#f5f7f6' : '#121514';
            document.documentElement.style.colorScheme = next;
            const metaTheme = document.getElementById('metaThemeColor') || document.querySelector('meta[name="theme-color"]');
            if (metaTheme) metaTheme.setAttribute('content', next === 'light' ? '#f5f7f6' : '#121514');

            try {{
                localStorage.setItem('bds_vault_theme', next);
                localStorage.setItem('bds.theme', next);
            }} catch(e) {{}}

            updateThemeIcon(next);
        }}

        function updateThemeIcon(theme) {{
            const btn = document.getElementById('themeBtn');
            const overBtn = document.getElementById('overflowThemeBtn');
            const overLabel = document.getElementById('overflowThemeLabel');
            if (btn) {{
                if (theme === 'light') {{
                    btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
                }} else {{
                    btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
                }}
            }}
            if (overLabel) {{
                overLabel.textContent = theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode';
            }}
        }}

        const savedTheme = localStorage.getItem('bds_vault_theme') || localStorage.getItem('bds.theme') || 'dark';
        document.documentElement.setAttribute('data-theme', savedTheme);
        if (savedTheme === 'light') {{
            document.documentElement.classList.add('light');
            document.documentElement.classList.remove('dark');
        }} else {{
            document.documentElement.classList.add('dark');
            document.documentElement.classList.remove('light');
        }}
        document.documentElement.style.colorScheme = savedTheme;
        updateThemeIcon(savedTheme);

        // --- 5b. Mobile Header Search & Overflow Handlers ---
        function openMobileSearch() {{
            const header = document.getElementById('hubHeader');
            const input = document.getElementById('hubSearchInput');
            if (header) header.classList.add('search-expanded');
            if (input) {{
                setTimeout(() => {{
                    input.focus();
                    onHubSearchFocus();
                }}, 50);
            }}
        }}

        function closeMobileSearch() {{
            const header = document.getElementById('hubHeader');
            if (header) header.classList.remove('search-expanded');
            clearHubSearch();
        }}

        function toggleHubOverflow(event) {{
            if (event) event.stopPropagation();
            const scrim = document.getElementById('hubOverflowScrim');
            const menu = document.getElementById('hubOverflowMenu');
            const btn = document.getElementById('hubOverflowBtn');
            const isOpen = menu && menu.classList.contains('open');
            if (isOpen) {{
                closeHubOverflow();
            }} else {{
                if (scrim) scrim.classList.add('open');
                if (menu) menu.classList.add('open');
                if (btn) btn.setAttribute('aria-expanded', 'true');
                if (window.innerWidth < 480) {{
                    document.body.style.overflow = 'hidden';
                }}
                syncOverflowTimerDisplay();
            }}
        }}

        function closeHubOverflow() {{
            const scrim = document.getElementById('hubOverflowScrim');
            const menu = document.getElementById('hubOverflowMenu');
            const btn = document.getElementById('hubOverflowBtn');
            if (scrim) scrim.classList.remove('open');
            if (menu) menu.classList.remove('open');
            if (btn) btn.setAttribute('aria-expanded', 'false');
            document.body.style.overflow = '';
        }}

        function syncOverflowTimerDisplay() {{
            if (!window.BdsTimer) return;
            const state = window.BdsTimer.getState ? window.BdsTimer.getState() : null;
            if (!state) return;
            const digitsEl = document.getElementById('overflowTimerDigits');
            const stateEl = document.getElementById('overflowTimerState');
            const startBtn = document.getElementById('overflowTimerStartBtn');
            const overBtn = document.getElementById('hubOverflowBtn');

            const rem = typeof state.remainingSeconds === 'number' ? state.remainingSeconds : (typeof state.remaining === 'number' ? state.remaining : 25 * 60);
            const total = (state.durationMinutes ? state.durationMinutes * 60 : (state.total || 25 * 60));
            const isRunning = state.status === 'running' || !!state.isRunning;

            const m = Math.floor(rem / 60);
            const s = rem % 60;
            const str = `${{String(m).padStart(2, '0')}}:${{String(s).padStart(2, '0')}}`;
            if (digitsEl) digitsEl.textContent = str;
            if (stateEl) stateEl.textContent = isRunning ? 'Running' : (rem === total ? `${{Math.round(total / 60)}}m Preset` : 'Paused');
            if (startBtn) {{
                startBtn.textContent = isRunning ? 'Pause Focus' : 'Start Focus';
                if (isRunning) {{
                    startBtn.style.background = '#b45309';
                }} else {{
                    startBtn.style.background = 'var(--vault-btn)';
                }}
            }}
            if (overBtn) {{
                if (isRunning) overBtn.classList.add('running');
                else overBtn.classList.remove('running');
            }}
        }}

        window.addEventListener('bds:timer-tick', syncOverflowTimerDisplay);
        window.addEventListener('bds:timer-state', syncOverflowTimerDisplay);

        // --- 6. Quick Reference Modal Tabs & Rubrics ---
        function switchRubric(key) {{
            const s = SUBJECTS[key];
            if (!s) return;
            document.querySelectorAll('.rubric-tab-btn').forEach(b => b.classList.toggle('active', b.id === `rubricTabBtn-${{key}}`));
            document.getElementById('rubricGridContainer').innerHTML = s.scheme.map((p, i) => `
                <div class="rubric-step-box">
                    <span class="rubric-step-num">${{i + 1}}. ${{escHtml(p.marks)}}</span>
                    <span class="rubric-step-name">${{escHtml(p.part)}}</span>
                    <span class="rubric-step-look">${{escHtml(p.look)}}</span>
                </div>`).join('');
        }}

        function toggleLabModal(defaultTab = 'rubric') {{
            const modal = document.getElementById('labModal');
            if (!modal) return;
            const isOpen = modal.classList.contains('open');
            if (isOpen) {{
                modal.classList.remove('open');
                document.body.style.overflow = '';
            }} else {{
                modal.classList.add('open');
                document.body.style.overflow = 'hidden';
                switchLabTab(defaultTab);
            }}
        }}

        function switchLabTab(tab) {{
            document.querySelectorAll('.lab-tab-btn').forEach(b => b.classList.remove('active'));
            const activeBtn = document.getElementById(`labTabBtn-${{tab}}`);
            if (activeBtn) activeBtn.classList.add('active');

            const normView = document.getElementById('labTabContent-norm');
            const cutoffsView = document.getElementById('labTabContent-cutoffs');
            const rubricView = document.getElementById('labTabContent-rubric');

            if (normView) normView.style.display = tab === 'norm' ? 'block' : 'none';
            if (cutoffsView) cutoffsView.style.display = tab === 'cutoffs' ? 'block' : 'none';
            if (rubricView) rubricView.style.display = tab === 'rubric' ? 'block' : 'none';

            if (tab === 'rubric') {{
                switchRubric(Object.keys(SUBJECTS).find(k => String(SUBJECTS[k].year) === activeYear));
            }}
        }}

        function handleModalBackdropClick(e) {{
            if (e.target.id === 'labModal') {{
                toggleLabModal();
            }}
        }}

        // --- 7. Inline Header Search Logic ---
        function focusHubSearch() {{
            const input = document.getElementById('hubSearchInput');
            if (input) {{
                input.focus();
                onHubSearchFocus();
            }}
        }}

        function onHubSearchFocus() {{
            onHubSearchInput(document.getElementById('hubSearchInput').value);
        }}

        const TOOL_NAMES = {{ audio: 'Voice Walk', simulator: 'Exam Simulator', spotters: 'Spotters', flashcards: 'Flashcards', notes: 'Master Notes PDF' }};

        function onHubSearchInput(query) {{
            if (!window.HUB_TOPICS) {{ withTopics(() => onHubSearchInput(query)); return; }}
            if (!allTopics) {{
                allTopics = Object.keys(SUBJECTS).flatMap(key => topicsOf(key).map(t => ({{ ...t, find: `${{t.title}} ${{t.category}} ${{SUBJECTS[key].full}}`.toLowerCase() }})));
                Object.entries(TOOL_NAMES).forEach(([tool, name]) => Object.entries(SUBJECTS).forEach(([key, s]) =>
                    allTopics.push({{ title: `${{s.name}}: ${{name}}`, category: 'Study tools', url: `${{s.url}}#/${{tool}}`, key: 'tools', find: `${{name}} ${{s.full}}`.toLowerCase() }})));
            }}
            const words = query.toLowerCase().trim().split(/\\s+/).filter(Boolean);
            const clearBtn = document.getElementById('hubSearchClear');
            if (clearBtn) clearBtn.style.display = words.length ? 'inline-block' : 'none';
            renderHubSearchResults(words.length ? allTopics.filter(t => words.every(w => t.find.includes(w)))
                : Object.keys(SUBJECTS).filter(k => String(SUBJECTS[k].year) === activeYear).flatMap(k => topicsOf(k).slice(0, 2)));
        }}

        function clearHubSearch() {{
            const input = document.getElementById('hubSearchInput');
            const resultsBox = document.getElementById('hubSearchResults');
            const clearBtn = document.getElementById('hubSearchClear');
            if (input) {{
                input.value = '';
                input.focus();
            }}
            if (clearBtn) clearBtn.style.display = 'none';
            if (resultsBox) resultsBox.style.display = 'none';
        }}

        function renderHubSearchResults(list) {{
            const box = document.getElementById('hubSearchResults');
            if (!box) return;

            if (list.length === 0) {{
                box.innerHTML = '<div style="padding:14px; text-align:center; color:var(--text-muted); font-size:0.84rem;">No topic matches. Try one main word, such as a disease or a name.</div>';
                box.style.display = 'flex';
                return;
            }}

            const groups = {{}};
            list.forEach(t => (groups[t.key] = groups[t.key] || []).push(t));
            let html = '';
            Object.entries(groups).forEach(([key, items]) => {{
                const s = SUBJECTS[key];
                html += `<div class="hub-search-group"><div class="hub-search-group-title">${{s ? escHtml(s.name) + ' (' + items.length + ')' : 'Study tools'}}</div>` +
                    items.slice(0, 6).map(t => `<a href="${{t.url}}" target="_blank" rel="noopener" class="hub-search-item" onclick="document.getElementById('hubSearchResults').style.display='none'">
                        <span class="hub-search-item-title">${{escHtml(t.title)}}</span><span class="hub-search-item-tag">${{escHtml(t.category)}}</span></a>`).join('') +
                    (s && items.length > 6 ? `<button type="button" class="hub-search-more" onclick="showAllMatches('${{key}}')">See all ${{items.length}} in ${{escHtml(s.name)}}</button>` : '') + '</div>';
            }});

            box.innerHTML = html;
            box.style.display = 'flex';
        }}

        /* Opens the subject's topic panel already filtered by the search words. */
        function showAllMatches(key) {{
            const words = document.getElementById('hubSearchInput').value.trim();
            document.getElementById('hubSearchResults').style.display = 'none';
            closeMobileSearch();
            window.applyHubYear(SUBJECTS[key].year);
            openTopicPanel(key, document.querySelector(`#${{key}} .btn-view-all-topics`));
            const input = document.getElementById('topicPanelFilter');
            input.value = words;
            onFilterTopicPanel(words);
        }}

        // Close search results when clicking outside
        document.addEventListener('click', (e) => {{
            if (!e.target.closest('#hubSearchContainer')) {{
                const box = document.getElementById('hubSearchResults');
                if (box) box.style.display = 'none';
            }}
        }});

        // Global Keyboard Shortcut Handler (/ to search, Esc to close)
        window.addEventListener('keydown', (e) => {{
            if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {{
                e.preventDefault();
                focusHubSearch();
            }} else if (e.key === 'Escape') {{
                if (isTopicPanelOpen()) closeTopicPanel();
                const labModal = document.getElementById('labModal');
                if (labModal && labModal.classList.contains('open')) toggleLabModal();
                if (document.activeElement && document.activeElement.id === 'hubSearchInput') {{ clearHubSearch(); document.activeElement.blur(); }}
                closeBreakdowns();
                closeHubOverflow();
                closeTimerPopover();
            }}
        }});
        // --- Year III / Year IV Segmented Tabs ---
        (function initYearTabs() {{
            const tab3 = document.getElementById('tabYear3');
            const tab4 = document.getElementById('tabYear4');
            const p3 = document.getElementById('year3Grid');
            const p4 = document.getElementById('year4Grid');
            if (!tab3 || !tab4 || !p3 || !p4) return;
            const applyYear = (yr, writeHash) => {{
                const is4 = String(yr) === '4';
                activeYear = is4 ? '4' : '3';
                document.querySelectorAll('.progress-strip-container').forEach(s => {{ s.hidden = s.dataset.year !== activeYear; }});
                document.querySelectorAll('.tool-tile').forEach(b => b.setAttribute('aria-expanded', 'false'));
                document.getElementById('toolPicker').hidden = true;
                tab3.setAttribute('aria-selected', String(!is4));
                tab4.setAttribute('aria-selected', String(is4));
                tab3.tabIndex = is4 ? -1 : 0;
                tab4.tabIndex = is4 ? 0 : -1;
                p3.classList.toggle('hidden-panel', is4);
                p4.classList.toggle('hidden-panel', !is4);
                try {{ localStorage.setItem('bds.hub.year', is4 ? '4' : '3'); }} catch(e) {{}}
                if (writeHash) {{
                    try {{ history.replaceState(null, '', is4 ? '#/year/4' : '#/year/3'); }} catch(e) {{}}
                }}
            }};
            window.applyHubYear = yr => applyYear(yr, true);
            const resolveYear = () => {{
                const h = (location.hash || '').trim();
                if (h === '#/year/4') return '4';
                if (h === '#/year/3') return '3';
                try {{
                    const saved = localStorage.getItem('bds.hub.year');
                    if (saved === '4' || saved === '3') return saved;
                }} catch(e) {{}}
                return '3';
            }};
            [tab3, tab4].forEach((btn, idx, arr) => {{
                btn.addEventListener('click', () => applyYear(btn.dataset.year, true));
                btn.addEventListener('keydown', (e) => {{
                    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {{
                        e.preventDefault();
                        const next = arr[(idx + 1) % arr.length];
                        next.focus();
                        applyYear(next.dataset.year, true);
                    }}
                }});
            }});
            window.addEventListener('hashchange', () => applyYear(resolveYear(), false));
            applyYear(resolveYear(), false);
        }})();
    </script>
    <script src="hub-topics.js?v={topics_version}" id="hubTopicsScript" defer></script>
    <script src="portal-core/core-engine.js?v={hub_version}" defer></script>
</body>
</html>
"""

with open(os.path.join(HUB_DIR, "favicon.svg"), "w", encoding="utf-8", newline="\n") as f:
    f.write(icon(VAULT, "vault") + "\n")
with open(INDEX_PATH, "w", encoding="utf-8", newline="\n") as f:
    f.write(html_content)

print(f"Hub written: {INDEX_PATH}")
