"""Read-only report: where do the brands without a radar source publish their jobs?

For each brand of brand-seeds.json whose last discovery result was
"no_board_link" or "site_unreadable", print what its official website shows:
the career pages it links to, the external job hosts those pages point to,
and for each of them whether robots.txt allows reading, which sitemaps it
declares and whether a sample page declares a schema.org JobPosting.
Nothing is written to boards.json: a person decides what to add.
Run: python hunt2-preview/radar/diagnose.py > report.txt
"""
import json
import re
import urllib.parse

import discover
import refresh

SOCIAL = re.compile(r"facebook|instagram|twitter|x\.com|tiktok|youtube|pinterest|linkedin|google|apple\.com|whatsapp|spotify|weibo|wechat|klarna|paypal|cookiebot|onetrust|doubleclick|cloudflare|gstatic|jsdelivr|shopify|cdn", re.I)


def status_of(url, robots):
    if not robots.allowed(url):
        return "vietato da robots.txt"
    try:
        body = refresh._fetch_once(url, "text/html,application/xhtml+xml,application/xml", 8_000_000)
        return f"ok ({len(body)} byte)", body.decode("utf-8", "replace")
    except refresh.AntiBotChallenge as exc:
        return f"anti-bot ({exc})"
    except Exception as exc:  # noqa: BLE001 - report only
        return f"errore: {str(exc)[:90]}"


def check(url, robots):
    res = status_of(url, robots)
    return (res, "") if isinstance(res, str) else res


def host_report(origin, robots, out):
    host = urllib.parse.urlparse(origin).hostname
    allowed = robots.allowed(origin + "/")
    maps = robots.sitemaps(origin) if allowed else []
    out.append(f"    host {host}: robots {'ok' if allowed else 'VIETATO/irraggiungibile'}; sitemap dichiarate: {maps[:3] or 'nessuna'}")
    if not allowed:
        return
    used, pages = discover.sitemap_pages(origin, robots)
    out.append(f"      sitemap lette: {used[:3]} -> {len(pages)} pagine")
    segs = {}
    for p in pages:
        segs.setdefault(urllib.parse.urlparse(p).path.strip("/").split("/")[0], []).append(p)
    top = sorted(segs.items(), key=lambda kv: -len(kv[1]))[:4]
    for seg, urls in top:
        out.append(f"      /{seg}/: {len(urls)} pagine, es. {urls[0]}")
    for seg, urls in top[:2]:
        res, html = check(urls[0], robots)
        posting = refresh.job_posting_from_html(html) if html else None
        out.append(f"      prova {urls[0]}: {res}; JobPosting: {'SI' if posting else 'no'}")


def brand_report(seed, robots):
    out = [f"== {seed['brand']} ({seed['website']})"]
    website = seed["website"].rstrip("/")
    res, home = check(website + "/", robots)
    out.append(f"  home: {res}")
    links = discover.links_in(home, website + "/") if home else []
    career = []
    for link in links:
        p = urllib.parse.urlparse(link)
        if discover.same_site(link, website) and discover.CAREER_WORDS.search(p.path + " " + (p.hostname or "")):
            career.append(link.split("#")[0])
    career = list(dict.fromkeys(career))[:5]
    out.append(f"  pagine carriere collegate: {career or 'nessuna'}")
    external = {}
    for page in career:
        res, html = check(page, robots)
        posting = refresh.job_posting_from_html(html) if html else None
        out.append(f"   - {page}: {res}{'; JobPosting nella pagina' if posting else ''}")
        for link in discover.links_in(html, page) if html else []:
            h = urllib.parse.urlparse(link).hostname or ""
            if h and not discover.same_site(link, website) and not SOCIAL.search(h):
                external.setdefault(h, link)
    for link in links:
        h = urllib.parse.urlparse(link).hostname or ""
        if h and discover.CAREER_HOST.search(h) and not discover.same_site(link, website):
            external.setdefault(h, link)
    out.append(f"  host esterni dalle pagine carriere: {sorted(external)[:12] or 'nessuno'}")
    origins = {f"https://{h}": l for h, l in external.items() if discover.CAREER_HOST.search(h) or discover.CAREER_WORDS.search(l)}
    root = discover.registered_root(urllib.parse.urlparse(website).hostname)
    for sub in discover.CAREER_SUBDOMAINS:
        origins.setdefault(f"https://{sub}.{root}", "")
    for origin in list(origins)[:8]:
        host_report(origin, robots, out)
    return "\n".join(out)


def probe(url, robots):
    """Read-only look at one career page or site (e.g. a Workday site):
    robots.txt, declared sitemaps, a sample of their pages, JobPosting on one page,
    and the job-platform links the page shows."""
    p = urllib.parse.urlparse(url)
    origin = f"{p.scheme}://{p.netloc}"
    out = [f"== PROBE {url}"]
    out.append(f"  robots ok per la pagina: {robots.allowed(url)}; sitemap dichiarate: {robots.sitemaps(origin)[:6]}")
    res, html = check(url, robots)
    out.append(f"  pagina: {res}")
    links = discover.links_in(html, url) if html else []
    hosts = sorted({urllib.parse.urlparse(l).hostname or "" for l in links if discover.CAREER_HOST.search(urllib.parse.urlparse(l).hostname or "")})
    out.append(f"  host di piattaforme carriere nella pagina: {hosts[:10]}")
    candidates = list(robots.sitemaps(origin)) + [url.rstrip("/") + "/siteMap.xml", origin + "/sitemap.xml"]
    for sm in list(dict.fromkeys(candidates))[:5]:
        res, text = check(sm, robots)
        locs = []
        try:
            kind, locs = refresh.sitemap_locs(text.encode("utf-8")) if text else ("", [])
        except Exception as exc:  # noqa: BLE001
            res += f" (non è una sitemap: {str(exc)[:40]})"
        out.append(f"  sitemap {sm}: {res}; {len(locs)} indirizzi; es. {[l for l, _ in locs[:3]]}")
        job = next((l for l, _ in locs if "/job/" in l or "/jobs/" in l), locs[0][0] if locs else "")
        if job:
            r2, h2 = check(job, robots)
            posting = refresh.job_posting_from_html(h2) if h2 else None
            out.append(f"    prova {job}: {r2}; JobPosting: {'SI ' + str((posting or {}).get('title', ''))[:60] if posting else 'no'}")
    return "\n".join(out)


if __name__ == "__main__":
    import sys
    if "--probe" in sys.argv:
        robots = discover.Robots()
        for u in sys.argv[sys.argv.index("--probe") + 1:]:
            print(probe(u, robots), flush=True)
        raise SystemExit(0)
    seeds = {s["brand"]: s for s in json.loads(discover.SEEDS.read_text(encoding="utf-8"))["brands"]}
    state = json.loads(discover.STATE.read_text(encoding="utf-8")) if discover.STATE.exists() else {}
    todo = [seeds[b] for b, v in sorted(state.items()) if v.get("result") in ("no_board_link", "site_unreadable") and b in seeds]
    robots = discover.Robots()
    for seed in todo:
        robots.links = []
        print(brand_report(seed, robots), flush=True)
