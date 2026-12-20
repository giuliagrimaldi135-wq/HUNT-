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
import time
import urllib.error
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
# Career sites that are not one of the platforms above (SAP SuccessFactors,
# Workday, inRecruiting, Teamtailor career domains, the brand's own jobs site...):
# they are read through their official sitemap + the JobPosting each page declares.
CAREER_HOST = re.compile(r"successfactors|sapsf|myworkdayjobs|inrecruiting|altamira|teamtailor|recruitee|personio|phenompeople|avature|taleo|oraclecloud|icims|jobvite|softgarden|zohorecruit|(?:^|\.)(?:jobs?|careers?|carriere|karriere|lavoraconnoi|talent)[.-]", re.I)
CAREER_SUBDOMAINS = ["jobs", "careers", "career", "carriere", "lavoraconnoi"]
JOB_SEGMENT = re.compile(r"job|offert|posizion|vacanc|position|annunc|opportunit|career|carrier|stellen|empleo|emploi|requisition|lavor", re.I)
MAX_ORIGINS = 8
MAX_SITEMAPS = 6
MAX_SAMPLE_PAGES = 6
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
    # A malformed link on a brand's page (e.g. "https://[x]+") must not stop the run.
    def parses(u):
        try:
            urllib.parse.urlparse(u).hostname
            return True
        except ValueError:
            return False
    return [u for u in out if parses(u)]


# Second-level public suffixes: the brand's domain is one label more
# ("alighieri.co.uk", not "co.uk"). Without this, any "jobs.co.uk" looked like
# the brand's own career site (false Alighieri source, disabled 20/12/2026).
SECOND_LEVEL = re.compile(r"\.(co|com|org|net|ac|gov|ne|or)\.[a-z]{2}$")


def registered_root(host):
    parts = (host or "").lower().split(".")
    n = 3 if SECOND_LEVEL.search("." + ".".join(parts[-3:])) and len(parts) >= 3 else 2
    return ".".join(parts[-n:])


def same_site(url, website):
    a = (urllib.parse.urlparse(url).hostname or "").lower()
    b = (urllib.parse.urlparse(website).hostname or "").lower()
    root = registered_root(b)
    return a == b or a == root or a.endswith("." + root)


class Robots:
    def __init__(self):
        self.cache = {}
        self.pages_read = 0  # Pages of the current brand that answered with content.
        self.links = []  # Links seen on the current brand's pages.

    def sitemaps(self, origin):
        self.allowed(origin + "/")
        return self.cache[origin].site_maps() or []

    def allowed(self, url):
        p = urllib.parse.urlparse(url)
        origin = f"{p.scheme}://{p.netloc}"
        if origin not in self.cache:
            rp = urllib.robotparser.RobotFileParser()
            try:
                rp.parse(refresh._fetch_once(origin + "/robots.txt", "text/plain").decode("utf-8", "replace").splitlines())
            except (urllib.error.HTTPError, refresh.AntiBotChallenge, RuntimeError):
                rp.parse([])  # No readable robots.txt: the standard says everything is allowed.
            except Exception:
                rp.disallow_all = True  # Site not reachable (no such host, timeout): nothing to read.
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
        page_links = links_in(html, where)
        if hasattr(robots, "links"):
            robots.links += page_links
        for link in page_links:
            b = board_from_link(link)
            if b:
                key = refresh.source_key({**b, "brand": seed["brand"]})
                found.setdefault(key, {**b, "brand": seed["brand"], "found_on": where})
    return list(found.values())


def career_origins(seed, links):
    """Official career sites of the brand: hosts it links to from its own pages,
    plus the usual career subdomains of its own domain (same owner by definition)."""
    out = {}
    website = seed["website"]
    for link in links:
        p = urllib.parse.urlparse(link)
        host = (p.hostname or "").lower()
        if p.scheme != "https" or not host:
            continue
        own = same_site(link, website)
        if CAREER_HOST.search(host) or (own and host != (urllib.parse.urlparse(website).hostname or "") and CAREER_WORDS.search(host)):
            out.setdefault(f"https://{host}", link)
    root = registered_root(urllib.parse.urlparse(website).hostname)
    for sub in CAREER_SUBDOMAINS:
        out.setdefault(f"https://{sub}.{root}", f"https://{sub}.{root}")
    return out


def read_text(url, robots, accept="text/html,application/xhtml+xml"):
    if not robots.allowed(url):
        return ""
    try:
        return refresh.fetch(url, accept, 8_000_000).decode("utf-8", "replace")
    except Exception:
        return ""


def sitemap_pages(origin, robots, read=read_text):
    """Pages listed in the sitemaps the site declares (robots.txt or /sitemap.xml)."""
    host = urllib.parse.urlparse(origin).hostname
    maps = [m for m in robots.sitemaps(origin) if urllib.parse.urlparse(m).hostname == host] or [origin + "/sitemap.xml"]
    queue, seen, pages = list(maps), set(), []
    while queue and len(seen) < MAX_SITEMAPS:
        url = queue.pop(0)
        if url in seen:
            continue
        seen.add(url)
        text = read(url, robots, "application/xml, text/xml;q=0.9")
        try:
            kind, locs = refresh.sitemap_locs(text.encode("utf-8"))
        except Exception:
            continue
        for loc, _ in locs:
            loc = loc.strip()
            if urllib.parse.urlparse(loc).hostname != host:
                continue
            (queue if kind == "index" else pages).append(loc)
    used = [m for m in maps if m in seen]
    return used, pages


def probe_career_site(seed, origin, robots, read=read_text):
    """A board in the radar's sitemap format if the site's own sitemap lists
    pages that declare a schema.org JobPosting; otherwise None."""
    if not robots.allowed(origin + "/"):
        return None
    maps, pages = sitemap_pages(origin, robots, read)
    groups = {}
    for url in pages:
        seg = urllib.parse.urlparse(url).path.strip("/").split("/")[0]
        if seg:
            groups.setdefault(seg, []).append(url)
    ordered = sorted(groups, key=lambda g: (not JOB_SEGMENT.search(g), -len(groups[g])))[:3]
    opened = 0
    for seg in ordered:
        sample = sorted(groups[seg], key=lambda u: not re.search(r"\d{3,}", u))[:2]
        for url in sample:
            if opened >= MAX_SAMPLE_PAGES:
                return None
            if opened:
                time.sleep(1)
            opened += 1
            html = read(url, robots)
            posting = refresh.job_posting_from_html(html) if html else None
            if posting and not (same_site(origin, seed["website"]) or employer_is_brand(posting, seed["brand"])):
                return None  # A job site of someone else (an aggregator): never the brand's board.
            if posting:
                host = urllib.parse.urlparse(origin).hostname
                return {"family": refresh.SITEMAP_FAMILY, "brand": seed["brand"], "sitemap_urls": maps,
                        "link_hosts": [host], "job_url_regex": "^https://" + re.escape(host) + "/" + re.escape(seg) + "/",
                        "brands_from_hiring_org": [], "max_pages_per_run": 30, "_listed": len(groups[seg])}
    return None


def employer_is_brand(posting, brand):
    """The page's own JobPosting names the brand as employer (hiringOrganization)."""
    org = posting.get("hiringOrganization") if isinstance(posting, dict) else None
    name = org.get("name") if isinstance(org, dict) else org
    a, b = norm(name or ""), norm(brand)
    return bool(a and b and (b in a or a in b))


def find_career_sites(seed, robots, links, read=read_text):
    for origin, found_on in list(career_origins(seed, links).items())[:MAX_ORIGINS]:
        board = probe_career_site(seed, origin, robots, read)
        if board:
            board["found_on"] = found_on
            return [board]
    return []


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


def group_coverage(boards):
    """Brands already read through their group's official site (OTB → Diesel...)."""
    out = {}
    for b in boards:
        for name in b.get("brands_from_hiring_org") or []:
            out.setdefault(norm(name), b.get("brand"))
    return out


def discover(limit=40, today=None, find=find_boards, count=has_jobs, sites=find_career_sites):
    today = today or dt.date.today()
    seeds = json.loads(SEEDS.read_text(encoding="utf-8"))["brands"]
    data = json.loads(BOARDS.read_text(encoding="utf-8"))
    state = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}
    known_brands = {norm(b.get("brand")) for b in data["boards"]}
    known_keys = {refresh.source_key(b) for b in data["boards"]}
    due = [s for s in seeds if norm(s["brand"]) not in known_brands
           and (s["brand"] not in state or dt.date.fromisoformat(state[s["brand"]]["checked"]) <= today - dt.timedelta(days=RETRY_DAYS))]
    covered = group_coverage(data["boards"])
    known_hosts = {h.lower() for b in data["boards"] for h in b.get("link_hosts") or []}
    robots = Robots()
    added = []
    for seed in due[:limit]:
        if norm(seed["brand"]) in covered:
            state[seed["brand"]] = {"checked": today.isoformat(), "result": "covered_by_group", "group": covered[norm(seed["brand"])]}
            continue
        robots.pages_read = 0
        robots.links = []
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
        if result != "added":
            for board in sites(seed, robots, list(robots.links)):
                if refresh.source_key(board) in known_keys or set(board["link_hosts"]) & known_hosts:
                    result = "already_known"
                    continue
                listed = board.pop("_listed", 0)
                entry = {k: v for k, v in board.items() if k != "found_on"}
                entry["note"] = (f"Trovato automaticamente il {today.isoformat()}: sito carriere ufficiale ({board['found_on']}) "
                                 f"con sitemap pubblica; {listed} pagine nella sezione degli annunci, confermati dal JobPosting schema.org della pagina.")
                data["boards"].append(entry)
                known_keys.add(refresh.source_key(entry))
                added.append(entry)
                result = "added_career_site"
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
            print(f"   {name}: {v['result']}" + (f" ({v['group']})" if v.get("group") else ""))
    for b in new:
        print(" -", b["brand"], b["family"], b.get("board") or b.get("feed_url") or b.get("sitemap_urls"))
