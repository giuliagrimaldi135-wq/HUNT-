"""Automatic discovery of official job boards (authorised by the user on 14/12/2026:
«vai con i siti ufficiali dei brand»).

For each brand in brand-seeds.json (name + official website), a few times a day:
1. read the brand's own website (home page and its careers page), only where
   robots.txt allows it, never bypassing anti-bot pages;
2. collect the links that the brand itself publishes to a job platform the
   radar already reads (Greenhouse, Lever, Ashby, SmartRecruiters, Workable,
   Teamtailor);
3. keep a board only if its official public listing answers with at least one
   job; then add it to boards.json, noting where the link was found.

The proof that a board belongs to the brand is that the brand's own website
links to it: boards are never guessed from names.
Run: python hunt2-preview/radar/discover.py [--limit N]
"""
import datetime as dt
import json
import re
import sys
import urllib.parse
import urllib.robotparser
from pathlib import Path

import refresh

ROOT = Path(__file__).resolve().parent
SEEDS = ROOT / "brand-seeds.json"
BOARDS = ROOT / "boards.json"
STATE = ROOT / "discovery-state.json"
RETRY_DAYS = 21
CAREER_WORDS = re.compile(r"career|carriere|carri[eè]re|jobs?\b|lavora|work[-_ ]?with[-_ ]?us|join[-_ ]?us|recrut|karriere|empleo|trabaja|lavoro|talent", re.I)
DEFAULT_PATHS = ["/careers", "/jobs", "/en/careers", "/it/careers", "/work-with-us", "/lavora-con-noi", "/it/lavora-con-noi", "/company/careers", "/pages/careers"]
ATS_LINK = re.compile(
    r"https?://(?:(jobs\.(?:eu\.)?lever\.co)/([A-Za-z0-9_-]{2,90})"
    r"|((?:job-)?boards\.greenhouse\.io)/([A-Za-z0-9_-]{2,90})"
    r"|(jobs\.ashbyhq\.com)/([A-Za-z0-9_.-]{2,90})"
    r"|((?:jobs|careers)\.smartrecruiters\.com)/([A-Za-z0-9_-]{2,90})"
    r"|(apply\.workable\.com)/([A-Za-z0-9_-]{2,90})"
    r"|([a-z0-9-]{2,60})\.teamtailor\.com)", re.I)
SKIP_SLUGS = {"embed", "api", "v1", "jobs", "j", "o", "careers", "en", "it", "fr", "de", "share", "widget", "oneclick-ui", "search"}


def board_from_link(url):
    """Official job-board link → board entry in the radar format, or None."""
    m = ATS_LINK.search(url)
    if not m:
        return None
    g = m.groups()
    pairs = [("ats_lever", g[0], g[1]), ("ats_greenhouse", g[2], g[3]), ("ats_ashby", g[4], g[5]),
             ("ats_smartrecruiters", g[6], g[7]), ("ats_workable", g[8], g[9])]
    for family, host, slug in pairs:
        if host and slug and slug.lower() not in SKIP_SLUGS:
            return {"family": family, "board": slug}
    if g[10] and g[10].lower() not in {"www", "app", "career", "support", "api"}:
        sub = g[10].lower()
        return {"family": refresh.FEED_FAMILY, "feed_url": f"https://{sub}.teamtailor.com/jobs.rss", "link_hosts": [f"{sub}.teamtailor.com"]}
    return None


def links_in(html, base):
    out = []
    for href in re.findall(r"""href\s*=\s*["']([^"'#]+)""", html, re.I):
        try:
            out.append(urllib.parse.urljoin(base, href.strip()))
        except ValueError:
            continue
    # Platform links also appear inside scripts and iframes.
    out += re.findall(r"https?://[^\s\"'<>\\)]+", html.replace("\\/", "/"))
    return out


def same_site(url, website):
    a = urllib.parse.urlparse(url).hostname or ""
    b = urllib.parse.urlparse(website).hostname or ""
    root = ".".join(b.split(".")[-2:])
    return a == b or a.endswith("." + root)


class Robots:
    def __init__(self):
        self.cache = {}
        self.pages_read = 0  # Pages of the current brand that answered with content.

    def allowed(self, url):
        p = urllib.parse.urlparse(url)
        origin = f"{p.scheme}://{p.netloc}"
        if origin not in self.cache:
            rp = urllib.robotparser.RobotFileParser()
            try:
                rp.parse(refresh.fetch(origin + "/robots.txt", "text/plain").decode("utf-8", "replace").splitlines())
            except Exception:
                rp.parse([])  # No readable robots.txt: the standard says everything is allowed.
            self.cache[origin] = rp
        return self.cache[origin].can_fetch(refresh.USER_AGENT, url)


def read_page(url, robots):
    if not url.startswith("https://") or not robots.allowed(url):
        return ""
    try:
        html = refresh.fetch(url, "text/html,application/xhtml+xml", 3_000_000).decode("utf-8", "replace")
    except Exception:
        return ""
    if html.strip():
        robots.pages_read += 1
    return html


def find_boards(seed, robots, read=read_page):
    """Boards linked from the brand's own website (home page + careers pages)."""
    website = seed["website"].rstrip("/")
    home = read(website + "/", robots)
    pages = []
    for link in links_in(home, website + "/"):
        if same_site(link, website) and CAREER_WORDS.search(urllib.parse.urlparse(link).path + " " + (urllib.parse.urlparse(link).hostname or "")):
            pages.append(link.split("#")[0])
    pages += [website + p for p in DEFAULT_PATHS]
    found, seen = {}, set()
    for html, where in [(home, website + "/")] + [(None, p) for p in dict.fromkeys(pages)][:8]:
        if html is None:
            if where in seen:
                continue
            seen.add(where)
            html = read(where, robots)
        for link in links_in(html, where):
            b = board_from_link(link)
            if b:
                key = refresh.source_key({**b, "brand": seed["brand"]})
                found.setdefault(key, {**b, "brand": seed["brand"], "found_on": where})
    return list(found.values())


def has_jobs(board):
    try:
        if board["family"] == refresh.FEED_FAMILY:
            entries = refresh.parse_feed(board, refresh.fetch(board["feed_url"], refresh.FEED_ACCEPT))
            return len(entries)
        return refresh.raw_count(refresh.get_json(refresh.pages(board)[0]))
    except Exception:
        return 0


def norm(s):
    return re.sub(r"[^a-z0-9]", "", str(s).lower())


def discover(limit=40, today=None, find=find_boards, count=has_jobs):
    today = today or dt.date.today()
    seeds = json.loads(SEEDS.read_text(encoding="utf-8"))["brands"]
    data = json.loads(BOARDS.read_text(encoding="utf-8"))
    state = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}
    known_brands = {norm(b.get("brand")) for b in data["boards"]}
    known_keys = {refresh.source_key(b) for b in data["boards"]}
    due = [s for s in seeds if norm(s["brand"]) not in known_brands
           and (s["brand"] not in state or dt.date.fromisoformat(state[s["brand"]]["checked"]) <= today - dt.timedelta(days=RETRY_DAYS))]
    robots = Robots()
    added = []
    for seed in due[:limit]:
        robots.pages_read = 0
        boards = find(seed, robots)
        # A site that answered nothing (blocked, anti-bot, error) is not a site without links.
        result = "no_board_link" if robots.pages_read or boards else "site_unreadable"
        for board in boards:
            key = refresh.source_key(board)
            if key in known_keys:
                result = "already_known"
                continue
            n = count(board)
            if n <= 0:
                result = "board_without_jobs"
                continue
            entry = {k: v for k, v in board.items() if k != "found_on"}
            entry["note"] = f"Trovata automaticamente il {today.isoformat()}: link pubblicato dal sito ufficiale {board['found_on']} ({n} annunci al controllo)."
            data["boards"].append(entry)
            known_keys.add(key)
            added.append(entry)
            result = "added"
        state[seed["brand"]] = {"checked": today.isoformat(), "result": result}
    BOARDS.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    return added


if __name__ == "__main__":
    lim = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else 40
    new = discover(lim)
    print(f"Nuove bacheche ufficiali: {len(new)}")
    today = dt.date.today().isoformat()
    st = json.loads(STATE.read_text(encoding="utf-8"))
    for name, v in sorted(st.items()):
        if v["checked"] == today:
            print(f"   {name}: {v['result']}")
    for b in new:
        print(" -", b["brand"], b["family"], b.get("board") or b.get("feed_url"))
