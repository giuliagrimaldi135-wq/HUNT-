"""Official contact emails for «Brand da contattare» (user, 16/12/2026: «devi
trovare le email»). For every brand with an official website (brand-seeds.json
and the brands of data/outreach_signals_public.json) this reads the site's own
contact and careers pages, robots.txt respected, and keeps an email ONLY when it
is written on the brand's own website and belongs to the brand's own domain.
Each email is stored with the page where it was found, so anyone can check it.
Nothing is guessed: no pattern like jobs@brand.com is ever made up.

    python contacts.py [--limit 80]
Output: data/outreach_contacts.json
"""
import argparse
import datetime as dt
import html as htmllib
import json
import re
import urllib.parse
from pathlib import Path

import discover
import refresh

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent.parent / "data" / "outreach_contacts.json"
SIGNALS = ROOT.parent.parent / "data" / "outreach_signals_public.json"
SOURCES = ROOT.parent.parent / "data" / "outreach_brand_sources.json"
RECHECK_DAYS = 30

PATHS = ["/", "/contact", "/contacts", "/contact-us", "/contatti", "/pages/contact", "/pages/contact-us",
         "/pages/contatti", "/careers", "/jobs", "/lavora-con-noi", "/work-with-us", "/join-us",
         "/it/contatti", "/en/contact", "/it/lavora-con-noi", "/en/careers", "/pages/careers", "/pages/work-with-us"]
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
HR_WORDS = re.compile(r"^(hr|jobs?|careers?|career|recruit\w*|recruiting|talent\w*|lavora\w*|lavoro|cv|curricul\w*|"
                      r"personale|risorseumane|risorse\.umane|humanresources|people|join\w*|work\w*|candidature|"
                      r"stage|internship|selezione|emploi|rh)$", re.I)
GENERAL_WORDS = re.compile(r"^(info|hello|ciao|contact|contacts|contatti|office|mail|studio|team|bonjour|hola|general)$", re.I)
NOT_FOR_US = re.compile(r"privacy|dpo|gdpr|legal|noreply|no-reply|donotreply|unsubscribe|order|ordini|return|resi|"
                        r"customer|care|service|assistenza|shop|store|support|billing|invoice|fattur|amministrazione|"
                        r"press|stampa|pr$|media|wholesale|sales|vendite|showroom|example|sentry|wix|shopify", re.I)


def norm(name):
    return re.sub(r"[^a-z0-9]+", "", str(name or "").lower())


def registered_root(host):
    parts = (host or "").lower().split(".")
    if len(parts) >= 3 and parts[-2] in ("co", "com") and len(parts[-1]) == 2:
        return ".".join(parts[-3:])
    return ".".join(parts[-2:])


def emails_in(page, website):
    """Emails of the brand's own domain written on one page, as (email, kind)."""
    text = htmllib.unescape(urllib.parse.unquote(page or ""))
    root = registered_root(urllib.parse.urlparse(website).hostname or "")
    found = []
    for raw in EMAIL.findall(text):
        email = raw.strip(".").lower()
        local, _, domain = email.partition("@")
        if registered_root(domain) != root or re.search(r"\.(png|jpe?g|gif|webp|svg)$", email):
            continue
        if HR_WORDS.match(local):
            kind = "hr"
        elif NOT_FOR_US.search(local):
            continue
        elif GENERAL_WORDS.match(local):
            kind = "general"
        else:
            continue  # A person's address or an unknown role: not offered.
        if (email, kind) not in found:
            found.append((email, kind))
    return found


def best_contact(website, robots, read=discover.read_page, paths=PATHS):
    """First HR email of the site, else a general one, with the page that shows it."""
    base = website.rstrip("/")
    general = None
    for path in paths:
        url = base + path if path != "/" else base + "/"
        page = read(url, robots)
        if not page:
            continue
        for email, kind in emails_in(page, website):
            if kind == "hr":
                return {"email": email, "kind": "hr", "source_url": url}
            general = general or {"email": email, "kind": "general", "source_url": url}
    return general


def brands_to_check():
    seeds = json.loads((ROOT / "brand-seeds.json").read_text(encoding="utf-8"))["brands"]
    out = {norm(s["brand"]): {"brand": s["brand"], "website": s["website"]} for s in seeds if s.get("website")}
    def origin(url):
        p = urllib.parse.urlparse(url or "")
        return f"https://{p.netloc}" if p.scheme == "https" and p.netloc else ""
    # Hand-checked brands to contact: their official site or careers page.
    try:
        for item in json.loads(SIGNALS.read_text(encoding="utf-8")):
            site = origin(item.get("website") or item.get("company_url") or item.get("careers_url"))
            if site and norm(item.get("brand")) not in out:
                out[norm(item["brand"])] = {"brand": item["brand"], "website": site}
        for key, rec in json.loads(SOURCES.read_text(encoding="utf-8")).items():
            site = origin(rec.get("company_url"))
            name = rec.get("brand") or key
            if site and norm(name) not in out:
                out[norm(name)] = {"brand": name, "website": site}
    except (OSError, ValueError, AttributeError):
        pass
    return out


def run(limit=80, today=None, find=best_contact):
    today = today or dt.date.today()
    data = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {"brands": {}}
    known = data.setdefault("brands", {})
    due = []
    for key, b in sorted(brands_to_check().items()):
        prev = known.get(key)
        if prev and (today - dt.date.fromisoformat(prev["checked"])).days < RECHECK_DAYS:
            continue
        due.append((key, b))
    found = 0
    for key, b in due[:limit]:
        robots = discover.Robots()
        contact = find(b["website"], robots)
        known[key] = {"brand": b["brand"], "website": b["website"], "checked": today.isoformat(),
                      **(contact or {"email": "", "kind": "", "source_url": ""})}
        found += bool(contact)
        print(f"{b['brand']}: {contact['email'] + ' (' + contact['kind'] + ')' if contact else 'nessuna email sul sito ufficiale'}")
    data["description"] = ("Email scritte sui siti ufficiali dei brand (pagine contatti e carriere, robots.txt rispettato), "
                           "solo del dominio del brand, con la pagina dove compaiono. kind=hr: indirizzo per candidature; "
                           "kind=general: indirizzo generale, non HR. Nessun indirizzo è dedotto o inventato.")
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Controllati {len(due[:limit])} brand, email trovate: {found}")
    return found


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=80)
    run(ap.parse_args().limit)
