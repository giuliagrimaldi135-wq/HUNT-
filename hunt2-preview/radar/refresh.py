#!/usr/bin/env python3
"""Update HUNT's PUBLIC read-only emergency radar directly from official ATS.
No Supabase, auth tokens, CVs, applications, user profiles or paid services.
GitHub Actions periodically runs this script and publishes jobs.json.
"""
from __future__ import annotations
import datetime as dt
import email.utils
import hashlib
import html
import http.client
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent
DAY = dt.timedelta(days=1)
UTC = dt.timezone.utc
now = lambda: dt.datetime.now(UTC)
UTC_ISO = lambda d: d.astimezone(UTC).isoformat().replace("+00:00", "Z")
USER_AGENT = "HUNT-Public-Radar/1.0 (independent read-only career links; GitHub Actions)"
MAX_RESPONSE_BYTES = 7_000_000
MAX_PAGES = 10
MAX_JOBS = 10000  # ~5 MB of jobs.json. 6000 (10/12) was reached on 18/12/2026: every new job pushed an
# open one out, and hunt-radar-import then closed it in the database. Raised on 19/12/2026.


def parse_date(value):
    """Accept explicit ATS date, but never guess a published date."""
    if value is None or value == "":
        return None
    try:
        if isinstance(value, (float, int)) and not isinstance(value, bool):
            num = float(value)
            if num > 1e11:
                num /= 1000
            if num < 1262304000:
                return None
            when = dt.datetime.fromtimestamp(num, UTC)
        else:
            txt = str(value).strip()
            if not re.match(r"^\d{4}-\d\d-\d\d(?:[T ])?", txt):
                return None
            when = dt.datetime.fromisoformat(txt.replace("Z", "+00:00"))
            when = when.replace(tzinfo=when.tzinfo or UTC).astimezone(UTC)
        if dt.datetime(2010, 1, 1, tzinfo=UTC) <= when <= now() + DAY:
            return UTC_ISO(when)
    except (ValueError, OverflowError, OSError):
        pass
    return None


def public_url(value):
    try:
        url = urllib.parse.urlsplit(str(value or ""))
        if (url.scheme.lower() != "https" or not url.hostname or
                url.username or url.password or len(str(value)) > 1200):
            return None
        if not re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,}", url.hostname, re.I):
            return None
        safe_q = urllib.parse.parse_qsl(url.query, keep_blank_values=True)
        safe_q = [(k, v) for k, v in safe_q if not k.lower().startswith("utm_")
                  and k.lower() not in ("fbclid", "gclid")]
        return urllib.parse.urlunsplit((url.scheme, url.netloc,
                    url.path.rstrip("/") or "/", urllib.parse.urlencode(safe_q), ""))
    except (ValueError, TypeError):
        return None


def clean(txt, limit=200):
    raw = re.sub(r"<[^>]{0,600}>", " ", str(txt or ""))
    return html.unescape(re.sub(r"\s+", " ", raw)).strip()[:limit]


ROLE_SPECS = [
    # Most specific first. Families = FAMILIES in personal-radar-policy.mjs.
    (r"\b(?:accountant|accounting|accounts payable|controller)\b", "Finance & Legal"),
    (r"visual merchandis|\bvm\b|\bvmd?\b|vitrin|window design|merchandising visivo|marchandiseu\S* visuel|vizualist\w*", "Visual Merchandising"),
    (r"\b(?:hr|hrbp|recruit\w*|human resources|talent acquisition|people partner|risorse umane|"
     r"ressources humaines|personalabteilung|payroll|learning and development|l&d|p&c|"
     r"people (?:&|and) culture|(?<!machine )learning(?! retail)|culture & education|relazioni sindacali|diritto del lavoro|rh|recrutement|(?<!store )training manager|compensation|benefits|"
     r"organi[sz]ational development|employee relations|er specialist|talent intern|sirh|total rewards|"
     r"charg\S* de formation|donn[ée]es sociales|human resource|(?<!retail )training intern|r[ée]mun[ée]rations?|avantages sociaux)\b",
     "HR & Talent"),
    (r"\b(?:buying|buyer|purchasing|acquisti|acheteu\w*|achats|einkauf\w*|compras?)\b", "Buying"),
    (r"\b(?:(?<!store )planning|planner|allocation|allocator|forecast\w*|replenishment analyst|pianificazione|planificat\w*)\b",
     "Planning & Allocation"),
    (r"e-?commerce|e-?business|online store|digital merchandis|site merchandis|marketplace|omnichannel|"
     r"digital trading|digital asset|digital business|\bamazon\b",
     "E-commerce & Digital"),
    (r"merchandis", "Merchandising"),
    (r"\b(?:wholesale|commercial operations|key account|account manager|showroom|sales manager area|"
     r"sales representative|sales distributors?|account executive|business development representative|"
     r"(?:international )?business development manager|commercial area|assistant\S* commercial\S*|"
     r"area manager wholesale|multibrands?)\b", "Wholesale & Commercial"),
    (r"\b(?:supply chain|logisti\w*|warehouse|transport\w*|distribution|magazzin\w*|entrepôt|lager|"
     r"\w*lagerist\w*|picking|putaway|forklift|\d\w* shift|supply (?:&|and) demand|customs|import|siop|wh admin|approvisionnement|fulfil+ment|pr[ée]parateur de commandes|cariste|"
     r"demand management|trasport\w*|flussi|douane|magazijn\w*|inventory|stock administrator|last mile|zollabwicklung|dc (?:inbound|outbound)\w*|inbound specialist)\b",
     "Supply Chain & Logistics"),
    (r"\b(?:sourcing|production|produzione|manufactur\w*|quality|qualità|qualité|factory|atelier|"
     r"pattern ?maker|modellist\w*|prototip\w*|sample room|craftsman|artisan\w*|watchmaker|"
     r"horlog\w*|goldsmith|orafo|tecnic[oa] di prodotto|product engineer|procurement|lab(?:oratory)?|"
     r"ateliers?|raw materials?|materials? development|trim|product assurance|product traceability|stone sett\w*|jewell?er|piercer|"
     r"tailor|embroider\w*|cadran|constructeur|pattern development|orlatura|taglio|laboratorio|"
     r"(?:garment|product) technologist|knitwear machine|machine programmer|graveur|diamant\w*|trimmings|"
     r"packaging (?:&|and) labelling|^mtm specialist|fabric|micro-?m[ée]canicien|programmeur\S* ?r[ée]gleur|r[ée]gleur|dessinateur|movement development|"
     r"conditionnement|laboratoire|m[ée]canicien mod[èe]le|bureau technique|industriali[sz]\w*|"
     r"montaggio|sarta|joaillier|scarnitura|polishing operator|preparation operator|costing|"
     r"times ?& ?methods|bottega dei mestieri|sample operations|qc|coupeu\w*|polisseu\w*|m[ée]canicien\S*|ironing operator|stiro|sertisseu\S*|authentication associate)\b",
     "Production & Sourcing"),
    (r"\b(?:product development|product developer|product manager|collection development|"
     r"collection coordinat\w*|sviluppo prodotto|chef\S* de produit|product lifecycle|"
     r"product (?:management|assistant)|category specialist|d[ée]veloppement (?:produit|cuir|trims)|m?w?rtw development|leather goods development)\b",
     "Product Management & Development"),
    (r"\b(?:crm|clienteling|client development|client relation\w*|customer care|customer service|"
     r"customer experience|"
     r"client service|clientele|loyalty|client (?:engagement|value|activation)|relation visiteurs|private client|customer contact)\b", "CRM & Clienteling"),
    (r"\b(?:ehs|hse|environment,? health,? (?:&|and) safety|health,? (?:&|and)? ?safety\w*|"
     r"safety officer|physical security|corporate security|asset protection|loss prevention|technique de s[ûu]ret[ée]|[ée]lectrom[ée]canicien\S*|s[ée]curit[ée] (?:&|et) s[ûu]ret[ée]|allestimenti|workplace|sst|services g[ée]n[ée]raux)\b",
     "Facilities & Store Development"),  # Before PR: "EHS Communication" is safety work.
    (r"\b(?:pr|communications?|comunicazione|public relations|events?|eventi|vip|"
     r"press|influencer|social media|content|community (?:project )?manager|press\w*|influence)\b", "PR, Communications & Events"),
    (r"\b(?:finance|financial|fp&a|accountant|accounting|account payable|controller|controlling|"
     r"audit\w*|tax|treasury|legal|lawyer|counsel|compliance|contabil\w*|amministrazione|juridique|"
     r"comptab\w*|juriste|analyste financier|contr[ôo]le interne|control interno|internal control|droit (?:social|des affaires)|accounts receivable|privacy officer|consolidation|cash manager|fiscalit\w*|pension|referendariat|tre?a?sury|cash banking|m&a|book to report|licensing|credit specialist|claims|contr[ôo]leur financier|purchase-to-pay)\b",
     "Finance & Legal"),
    (r"^(?!.*(?:cyber|data)).*\b(?:risk|grc|governance)\b", "Finance & Legal"),
    (r"\b(?:marketing|brand management|brand manager|campaign|trade marketing|sem|seo|m[ée]dia|"
     r"brand performance|brand experience|brand partnerships|campagne publicitaire|branding|promo)\b", "Marketing & Brand"),
    (r"\b(?:data|analyst|analytics|business intelligence|business analysis|bi|insight\w*|reporting)\b", "Data & Analytics"),
    (r"\b(?:(?:solution|domain|security|enterprise|software|cloud|data|it|technical) architect\w*|"
     r"software|developer|engineer\w*|devops|cyber|security engineer\w*|it|ict|sap|cloud|"
     r"ux|ui|infrastructure|sistemi informativi|informatica|tech lead|technology|platform|"
     r"automation|idam|ai|sre|full ?stack|d[ée]veloppeu\w*|qa|product owner|enterprise applications|ia|"
     r"m[ée]diamaticien|erp|system expert|signal processing)\b", "Technology"),
    (r"\b(?:design|designer|creative|graphic|textile|disegnat\w*|créat\w*|art direct\w*|studio|graphiste|video editor|copywriter|retouch\w*)\b",
     "Design & Creative"),
    # R&D after Technology, Data and Design: "IT Research & Innovation Architect" stays Technology.
    (r"\b(?:ricerca e sviluppo|recherche (?:&|et) innovation|research (?:&|and) innovation|[ée]valuation sensorielle)\b",
     "Product Management & Development"),
    (r"\b(?:facility|facilities|maintenance|store development|store planning|construction|"
     r"architect\w*|real estate|manutenzione|ehs|arbeitssicherheit|health (?:&|and) safety)\b",
     "Facilities & Store Development"),
    (r"retail operations|retail excellence|retail performance|store operations|\bretail\b|boutique|"
     r"\bstore\b|\bshop\b|negozio|client advisor|client experience|sales (?:associate|assistant|advisor|"
     r"consultant|supervisor|ambassador|specialist)|floor (?:leader|supervisor|manager)|stock ?room|"
     r"stock ?keeper|cashier|cassier\w*|conseill\S* de vente|vend(?:eur|euse)|vendedor\w*|verk[äa]uf\w*|"
     r"addett\S* (?:alle )?vendit\w*|commess\S*|consulente (?:alle )?vendit\w*|prodava\w*|"
     r"\bstock (?:associate|assistant|supervisor|coordinator|specialist)|\boutlet\b|aushilfe|d[ée]monstrat\w*|"
     r"stockiste|\bselling\b|department manager|"
     r"obchodní poradce|dependient\w*|asesor\w* de ventas|beauty advisor|personal shopper|"
     r"brand ambassador|stylist|styling|team manager|team lead\w*|assistant (?:general )?manager|"
     r"\w*supervis\w*|sales (?:manager|assocaite|support)|stock manager|concession manager|"
     r"associé\S* aux ventes|doradca klienta|asesor\w* de moda|verkoopmedewerker|lucrător comercial|"
     r"asistent v prodaji|セールス|watch advisor|brand specialist|product specialist|cash office|"
     r"\brunner\b|responsable adjoint|responsable de département|seasonal replenishment|"
     r"returns associate|operations? associate|seasonal associate|concession leader|promotor de corner|"
     r"piso de venta|subgerente|temp sales|^sales\b|h[ôo]te\.?s*s*e? de caisse|verka[üu]f\w*|mini-jobber|elad[óo]|stockist|"
     r"responsable de plancher|(?:prada|miu miu|store|boutique) general manager|client & operations advisor|boh specialist|key ?holder|beauty sales|"
     r"client services advisor|responsable de d[ée]partement|part ?-? ?timer|de loja|welcome host|client consultant|"
     r"boutique technical advisor|^technical advisor$|part ?-?time sales|client ambassador|style advisor|esth[ée]ticien\S*|beauty consultant|"
     r"consejer\S* de belleza|美容顾问|prodajni savetnik|pardav\S*|doradc\S*(?:\s*/?-?czyni)? sprzeda\w*|consultor\S* de vendas|"
     r"directeur\S* (?:de )?magasin|directrice (?:de )?magasin|responsable (?:de )?magasin|chef de rayon|abteilungsleiter\S*|teamleiter\S* fl[äa]che|"
     r"デパートメントマネージャー|skin care sales|\bsales lead\b|formateur commercial|sales trainer|\btrainer\b|conseill\S* (?:de )?beaut[ée]", "Retail & Retail Operations"),
]


def role_family(title):
    t = re.sub(r"_+", " ", str(title or "").lower())  # "Product Assistant_Maternity Cover"
    for pattern, fam in ROLE_SPECS:
        if re.search(pattern, t):
            return fam
    return ""


def seniority(title):
    t = str(title or "").lower()
    if re.search(r"\b(intern|internship|stage|stagiaire|tirocinio|tirocinante|praktikum|praktikant\w*|"
                 r"pr[áa]cticas|becari[oa]|beca|stagista|thesis|working student|werkstudent\w*)\b", t):
        return "internship"
    if re.search(r"\b(trainee|apprentice\w*|apprendist\w*|alternan\w*|apprenti\w*|graduate program\w*|"
                 r"graduate scheme|ausbildung)\b", t):
        return "trainee"
    if re.search(r"\b(head of|director|directrice|directeur|chief|vice president|vp)\b", t):
        return "head_director"
    if re.search(r"\b(senior|principal|sr)\b", t):
        return "senior_manager"
    if re.search(r"\b(manager|lead|responsabile|leader|\w*leiter\w*)\b", t):
        return "manager"
    if re.search(r"\b(assistant|assistente|assistant\(e\)|assistante|assistent\w*)\b", t):
        return "assistant"
    if re.search(r"\b(junior|jr\.?|fresh graduate|entry level)\b", t):
        return "junior"
    return "unspecified"  # Never claim entry-level on title alone.


class AntiBotChallenge(RuntimeError):
    """The site answered with a bot challenge. HUNT never tries to solve or
    bypass it: the source is reported as failed and left alone."""


def challenge_reason(status, headers):
    headers = {str(k).lower(): str(v).lower() for k, v in (headers or {}).items()}
    if headers.get("x-amzn-waf-action"):
        return "AWS WAF challenge"
    if headers.get("cf-mitigated"):
        return "Cloudflare challenge"
    if status == 202:
        return "HTTP 202 without content (likely bot challenge)"
    return None


MAX_LISTING_BYTES = 45_000_000  # Upper bound a board may opt into for one big official listing.


RETRY_DELAY_SECONDS = 5
# A source that times out or drops the connection gets one more try at the end
# of the run, after this pause (Moncler timed out on every run from 17/12/2026).
LATE_RETRY_SECONDS = 60
HEALTH_FILE = "source-health.json"
# Alert when a source that had at least this many listed jobs has been failing
# for a day, or when one with at least EMPTY_ALERT_JOBS jobs lists none.
DOWN_ALERT_JOBS, DOWN_ALERT_HOURS, EMPTY_ALERT_JOBS = 10, 24, 20


def fetch(url, accept, max_bytes=None):
    """One retry after a short pause for network blips (DNS, reset, timeout).
    HTTP answers (404, 403, bot challenges) are never retried."""
    try:
        return _fetch_once(url, accept, max_bytes)
    except AntiBotChallenge:
        raise
    except urllib.error.HTTPError:
        raise
    except (urllib.error.URLError, TimeoutError, ConnectionError):
        time.sleep(RETRY_DELAY_SECONDS)
        return _fetch_once(url, accept, max_bytes)


def _fetch_once(url, accept, max_bytes=None):
    limit = min(int(max_bytes or MAX_RESPONSE_BYTES), MAX_LISTING_BYTES)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": accept})
    try:
        with urllib.request.urlopen(req, timeout=19) as resp:
            reason = challenge_reason(resp.status, dict(resp.headers.items()))
            if reason:
                raise AntiBotChallenge(reason)
            if resp.status != 200:
                raise RuntimeError(f"HTTP {resp.status}")
            content = resp.read(limit + 1)
    except urllib.error.HTTPError as exc:
        reason = challenge_reason(exc.code, dict(exc.headers.items()) if exc.headers else {})
        if reason:
            raise AntiBotChallenge(reason) from None
        raise
    except (http.client.HTTPException, ConnectionError) as exc:
        # The site cut the answer short (IncompleteRead, reset...): a network
        # problem for this page only, retried once and then skipped, never fatal.
        raise urllib.error.URLError(f"{type(exc).__name__}: connection cut short") from None
    if len(content) > limit:
        raise RuntimeError("Source response exceeds download limit")
    return content


def get_json(url):
    return json.loads(fetch(url, "application/json"))


FEED_FAMILY = "feed_public"
FEED_ACCEPT = "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8"


def feed_url(board):
    """A public feed must be an exact official HTTPS URL on one of the hosts
    declared for that brand. No query keys taken from a site's code."""
    url = public_url(board.get("feed_url"))
    hosts = {h.lower() for h in board.get("link_hosts") or []}
    if not url or urllib.parse.urlsplit(url).hostname.lower() not in hosts:
        raise ValueError("Feed URL must be HTTPS on a declared official host")
    return url


def parse_feed_xml(content):
    """Parse RSS 2.0 / Atom / sitemap XML without DTDs or entities (XML bomb protection)."""
    if isinstance(content, str):
        content = content.encode("utf-8")
    if re.search(rb"<!(?:DOCTYPE|ENTITY)", content, re.I):
        raise ValueError("Feed with DTD/entities refused")
    try:
        return ET.fromstring(content)
    except ET.ParseError as exc:
        raise ValueError("Feed is not valid XML") from exc


def _local(tag):
    return str(tag).rsplit("}", 1)[-1].lower()


def _child_text(node, *names):
    for child in node:
        if _local(child.tag) in names and (child.text or "").strip():
            return child.text.strip()
    return ""


def rss_date(value):
    """RSS pubDate (RFC 822) or ISO date -> ISO UTC; anything else stays unknown."""
    if not value:
        return None
    iso = parse_date(value)
    if iso:
        return iso
    try:
        when = email.utils.parsedate_to_datetime(str(value).strip())
    except (TypeError, ValueError, IndexError):
        return None
    if when is None:
        return None
    if when.tzinfo is None:
        when = when.replace(tzinfo=UTC)
    return parse_date(UTC_ISO(when))


def _nested_place(item):
    """Teamtailor-style feeds nest the place: <tt:locations><tt:location>
    <tt:city>…</tt:city><tt:country>…</tt:country>. Returns (city, country)."""
    for node in item.iter():
        if _local(node.tag) == "location" and len(node):
            city = _child_text(node, "city")
            if city:
                return city, _child_text(node, "country")
    return "", ""


def feed_entries(root):
    """Yield (title, link, published, location, country) from an RSS or Atom document."""
    kind = _local(root.tag)
    if kind == "rss":
        channel = next((c for c in root if _local(c.tag) == "channel"), None)
        items = [i for i in (channel if channel is not None else []) if _local(i.tag) == "item"]
        for item in items:
            link = _child_text(item, "link")
            if not link:
                guid = next((c for c in item if _local(c.tag) == "guid"), None)
                if guid is not None and (guid.get("isPermaLink", "true").lower() != "false"):
                    link = (guid.text or "").strip()
            place = _child_text(item, "location", "joblocation", "city")
            country = ""
            if not place:
                place, country = _nested_place(item)
            yield (_child_text(item, "title"), link,
                   rss_date(_child_text(item, "pubdate")), place, country)
    elif kind == "feed":
        for entry in (e for e in root if _local(e.tag) == "entry"):
            link = ""
            for child in entry:
                if _local(child.tag) == "link" and child.get("rel", "alternate") == "alternate":
                    link = child.get("href", "")
                    break
            # Atom <updated> is a modification time, NOT a publication date.
            yield (_child_text(entry, "title"), link,
                   parse_date(_child_text(entry, "published")),
                   _child_text(entry, "location", "joblocation", "city"), "")
    else:
        raise ValueError("Unexpected feed format (not RSS or Atom)")


def parse_feed(board, content):
    hosts = {h.lower() for h in board.get("link_hosts") or []}
    output, seen = [], set()
    for title, link, published, location, country in feed_entries(parse_feed_xml(content)):
        title = clean(title, 165)
        url = public_url(link)
        if not title or len(title) < 6 or not url or url in seen:
            continue
        if urllib.parse.urlsplit(url).hostname.lower() not in hosts:
            continue  # Only links to the brand's own official careers site.
        seen.add(url)
        output.append({"title": title, "city": clean(location, 115), "url": url,
                       "published_at": published, "country": country_code(country)})
    return output


# ---------------------------------------------------------------------------
# Official sitemap + JSON-LD JobPosting pages (e.g. PVH careers on Phenom).
# The sitemap is the list declared in the site's robots.txt; each job page is
# opened once and kept only if it contains a schema.org JobPosting. No search
# endpoints, no keys taken from the site's code, no bot-challenge bypass.
# ---------------------------------------------------------------------------
SITEMAP_FAMILY = "sitemap_jsonld"
STATE_FILE = "sitemap-state.json"
# Vacancy text from the official page, only for boards with
# "publish_descriptions": true (sites that refuse the Supabase servers, e.g.
# careers.otb.net answers 403 there, careers.richemont.com often serves no text
# there). hunt-radar-import copies it into the
# database for offers that still have no text. Text only, no dates: the file
# changes only when a job or its text changes.
DESCRIPTIONS_FILE = "descriptions.json"
DESCRIPTION_MIN, DESCRIPTION_MAX = 250, 12000
COLLECTED_DESCRIPTIONS = {}
MAX_SITEMAPS = 20
DEFAULT_PAGES_PER_RUN = 120
PAGE_DELAY_SECONDS = 1.0
RECHECK_OK_AFTER = DAY * 2
RECHECK_TOO_OLD_AFTER = DAY * 7  # datePosted can be refreshed when re-posted.
FORGET_GONE_AFTER = DAY * 30
MAX_CONSECUTIVE_PAGE_ERRORS = 5

COUNTRY_CODES = {
    "united states of america": "US", "united states": "US", "usa": "US",
    "canada": "CA", "mexico": "MX", "brazil": "BR",
    "united kingdom": "GB", "ireland": "IE", "netherlands": "NL", "belgium": "BE",
    "luxembourg": "LU", "france": "FR", "germany": "DE", "austria": "AT",
    "switzerland": "CH", "italy": "IT", "spain": "ES", "portugal": "PT",
    "denmark": "DK", "sweden": "SE", "norway": "NO", "finland": "FI",
    "poland": "PL", "czech republic": "CZ", "czechia": "CZ", "slovakia": "SK",
    "hungary": "HU", "romania": "RO", "croatia": "HR", "slovenia": "SI",
    "greece": "GR", "türkiye": "TR", "turkey": "TR", "united arab emirates": "AE",
    "china": "CN", "hong kong sar": "HK", "hong kong": "HK", "macau sar": "MO",
    "taiwan": "TW", "japan": "JP", "south korea": "KR", "korea, republic of": "KR",
    "singapore": "SG", "malaysia": "MY", "india": "IN", "australia": "AU",
    "new zealand": "NZ",
}


def country_code(value):
    txt = clean(value, 60)
    if re.fullmatch(r"[A-Za-z]{2}", txt):
        return txt.upper()
    return COUNTRY_CODES.get(txt.lower(), "")


def encode_url(value):
    """Sitemaps may contain raw accented characters: percent-encode them."""
    try:
        parts = urllib.parse.urlsplit(str(value or "").strip())
        path = urllib.parse.quote(parts.path, safe="/%-._~!$&'()*+,;=:@")
        query = urllib.parse.quote(parts.query, safe="=&%-._~+")
        return urllib.parse.urlunsplit((parts.scheme, parts.netloc, path, query, ""))
    except (ValueError, TypeError):
        return ""


def _on_hosts(url, board):
    hosts = {h.lower() for h in board.get("link_hosts") or []}
    return bool(url) and (urllib.parse.urlsplit(url).hostname or "").lower() in hosts


def sitemap_locs(content):
    """Return ('index'|'urlset', [loc, ...]) from a sitemap document."""
    root = parse_feed_xml(content)
    kind = _local(root.tag)
    if kind not in ("sitemapindex", "urlset"):
        raise ValueError("Unexpected sitemap format")
    locs = []
    for node in root:
        loc = lastmod = ""
        for child in node:
            if _local(child.tag) == "loc" and (child.text or "").strip():
                loc = child.text.strip()
            elif _local(child.tag) == "lastmod":
                lastmod = (child.text or "").strip()
        if loc:
            locs.append((loc, lastmod))
    return ("index" if kind == "sitemapindex" else "urlset"), locs


_HREF = re.compile(r'href\s*=\s*["\']([^"\'#]+)["\']', re.I)


def html_listing_locs(content, board, page_url):
    """An official HTML list of open positions (e.g. career.mytheresa.com
    /en/open-positions), used only when its sitemap is closed by robots.txt.
    Returns (job_links, next_pages): absolute links on the declared hosts;
    next pages must match the board's 'next_page_regex'."""
    if isinstance(content, bytes):
        content = content.decode("utf-8", "replace")
    nxt = re.compile(board["next_page_regex"]) if board.get("next_page_regex") else None
    jobs, pages = [], []
    for raw in _HREF.findall(content or ""):
        url = urllib.parse.urljoin(page_url, html.unescape(raw.strip()))
        if nxt and nxt.search(url):
            pages.append(url)
        else:
            jobs.append(url)
    return jobs, pages


def rss_listing_locs(content, board):
    """An official RSS job listing used only as a list of job pages (e.g. the
    SuccessFactors 'sitemap.xml' of EssilorLuxottica, with Google Jobs
    <g:location>). Optional 'location_regex' keeps only matching locations."""
    root = parse_feed_xml(content)
    if _local(root.tag) != "rss":
        raise ValueError("Listing is not RSS")
    keep = re.compile(board["location_regex"]) if board.get("location_regex") else None
    channel = next((c for c in root if _local(c.tag) == "channel"), None)
    out = []
    for item in (channel if channel is not None else []):
        if _local(item.tag) != "item":
            continue
        link = _child_text(item, "link")
        where = _child_text(item, "location")
        if link and (keep is None or keep.search(where)):
            out.append((link, ""))
    return "urlset", out


def sitemap_job_urls(board, listed_out=None):
    """Official job URLs listed in the brand's declared sitemaps. `listed_out`
    (a set) receives EVERY job URL the sitemap lists, also the ones not opened
    (stale lastmod, language duplicates): what is not there has been removed."""
    pattern = re.compile(board["job_url_regex"])
    # Optional: the same posting listed once per language (".../jobs/123?lang=it-it"
    # and "?lang=en-gb") is kept once, by the posting number the regex group captures.
    dedupe = re.compile(board["dedupe_regex"]) if board.get("dedupe_regex") else None
    seen_keys = set()
    queue = []
    for raw in board.get("sitemap_urls") or []:
        url = public_url(raw)
        if not _on_hosts(url, board):
            raise ValueError("Sitemap URL must be HTTPS on a declared official host")
        queue.append(url)
    seen_maps, jobs, listed = set(), [], 0
    while queue and len(seen_maps) < MAX_SITEMAPS:
        url = queue.pop(0)
        if url in seen_maps:
            continue
        seen_maps.add(url)
        if board.get("listing_format") == "html":
            content = fetch(url, "text/html", board.get("max_listing_bytes"))
            links, more = html_listing_locs(content, board, url)
            for page in more:
                if _on_hosts(page, board) and page not in seen_maps:
                    queue.append(page)
            kind, locs = "urlset", [(link, "") for link in links]
        elif board.get("listing_format") == "rss":
            content = fetch(url, "application/xml, text/xml;q=0.9", board.get("max_listing_bytes"))
            kind, locs = rss_listing_locs(content, board)
        else:
            content = fetch(url, "application/xml, text/xml;q=0.9", board.get("max_listing_bytes"))
            kind, locs = sitemap_locs(content)
        for loc, lastmod in locs:
            loc = public_url(encode_url(loc))
            if kind != "index" and loc and pattern.search(loc) and _on_hosts(loc, board):
                listed += 1
                if listed_out is not None:
                    listed_out.add(loc)
            # Opt-in per board: a page not modified for more than 20 days cannot
            # hold a posting published in the last 20 days, so it is not opened.
            if (kind != "index" and board.get("skip_stale_lastmod") and parse_date(lastmod)
                    and _older_than(lastmod, DAY * 20, now())):
                continue
            if not _on_hosts(loc, board):
                continue
            if kind == "index":
                queue.append(loc)
            elif pattern.search(loc) and loc not in jobs:
                key = dedupe.search(loc).group(1) if dedupe and dedupe.search(loc) else loc
                if key in seen_keys:
                    continue
                seen_keys.add(key)
                jobs.append(loc)
    if not seen_maps:
        raise ValueError("No sitemap configured")
    if not listed:
        # A careers site that moves (e.g. Prada -> jobs.1913group.com) leaves an
        # empty or foreign sitemap: report it instead of silently listing nothing.
        raise RuntimeError("Official sitemap lists no job page on the declared hosts")
    return jobs


def _jsonld_nodes(data):
    if isinstance(data, list):
        for item in data:
            yield from _jsonld_nodes(item)
    elif isinstance(data, dict):
        yield data
        if isinstance(data.get("@graph"), list):
            yield from _jsonld_nodes(data["@graph"])


def java_date(value):
    """SAP SuccessFactors microdata dates look like 'Mon Nov 16 02:00:00 UTC 2026'."""
    try:
        when = dt.datetime.strptime(str(value).strip(), "%a %b %d %H:%M:%S UTC %Y")
    except (TypeError, ValueError):
        return parse_date(value)
    return parse_date(UTC_ISO(when.replace(tzinfo=UTC)))


def microdata_job_posting(text):
    """schema.org JobPosting written as HTML microdata (SAP SuccessFactors
    career sites). Returns the same shape as JSON-LD, or None."""
    if not re.search(r'itemtype=["\']https?://schema\.org/JobPosting["\']', text, re.I):
        return None
    meta = {}
    for name, value in re.findall(r'<meta\s+itemprop="(\w+)"\s+content="([^"]*)"', text):
        meta.setdefault(name, html.unescape(value).strip())
    title = ""
    match = re.search(r'itemprop="title"[^>]*>([^<]{1,300})<', text)
    if match:
        title = re.sub(r"\s+", " ", html.unescape(match.group(1))).strip()
    if not title:
        # Some SuccessFactors sites (e.g. Tod's) declare the posting in microdata
        # but give its title only in the standard page title "<title> Job Details | <site>".
        match = re.search(r"<title>\s*([^<]{3,300}?)\s+Job Details\s*\|[^<]*</title>", text, re.I)
        if match:
            title = re.sub(r"\s+", " ", html.unescape(match.group(1))).strip()
    # Two shapes: separate addressLocality/Region/Country, or one
    # streetAddress such as "Milano, IT".
    locality = meta.get("addressLocality", "")
    region = meta.get("addressRegion", "")
    country = meta.get("addressCountry", "")
    if not locality and not country:
        place = meta.get("streetAddress", "")
        locality = place
        parts = [x.strip() for x in place.rsplit(",", 1)]
        if len(parts) == 2 and re.fullmatch(r"[A-Za-z]{2}", parts[1]):
            locality, country = parts
    posting = {"@type": "JobPosting", "title": title,
               "datePosted": java_date(meta.get("datePosted")),
               "hiringOrganization": {"name": meta.get("hiringOrganization", "")},
               "jobLocation": {"address": {"addressLocality": locality, "addressRegion": region,
                                           "addressCountry": country}}}
    if meta.get("validThrough"):
        posting["validThrough"] = java_date(meta["validThrough"])
    return posting if title else None


def _inner_element(text, start):
    """Inner HTML of the element opening at `start`, balanced on its tag name."""
    opening = re.match(r"<([a-zA-Z0-9]+)\b[^>]*>", text[start:])
    if not opening:
        return ""
    tag = opening.group(1).lower()
    depth, pos = 1, start + opening.end()
    for m in re.finditer(r"<(/?)" + tag + r"\b[^>]*>", text[pos:], re.I):
        if m.group(0).endswith("/>"):
            continue
        depth += -1 if m.group(1) else 1
        if depth == 0:
            return text[pos:pos + m.start()]
    return ""


def description_text(fragment):
    """Readable text of an HTML fragment: paragraphs and list items kept apart."""
    t = re.sub(r"<(script|style)\b[^>]*>.*?</\1>", " ", str(fragment or ""), flags=re.S | re.I)
    t = re.sub(r"</?(?:p|li|ul|ol|br|div|h[1-6]|section|article)\b[^>]*>", ". ", t, flags=re.I)
    t = html.unescape(re.sub(r"<[^>]+>", " ", t))
    t = re.sub(r"\s+", " ", t)
    t = re.sub(r"(?:\.\s*){2,}", ". ", t).strip(" .")
    return t[:DESCRIPTION_MAX]


def page_description(text, posting=None):
    """The vacancy's own text: JSON-LD description, else the schema.org
    microdata element itemprop="description" (SAP SuccessFactors). None when
    shorter than DESCRIPTION_MIN characters."""
    if isinstance(text, (bytes, bytearray)):
        text = text.decode("utf-8", "replace")
    candidates = []
    if isinstance(posting, dict) and isinstance(posting.get("description"), str):
        candidates.append(posting["description"])
    at = re.search(r'<[a-zA-Z0-9]+\b[^>]*itemprop=["\']description["\'][^>]*>', text or "")
    if at:
        candidates.append(_inner_element(text, at.start()))
    for raw in candidates:
        value = description_text(raw)
        if len(value) >= DESCRIPTION_MIN and len(value.split()) >= 45:
            return value
    return None


# Places where the users' searches are (boards.json "description_priority_places",
# 29/12/2026): for jobs there the official text is published for every board,
# not only for boards with publish_descriptions. Names only, no personal data.
DESCRIPTION_PLACES = ()


def wants_description(board, entry):
    """True when the official text of this job goes into descriptions.json."""
    if board.get("publish_descriptions"):
        return True
    city = str((entry or {}).get("city") or "").lower()
    return bool(city) and any(re.search(r"(?<![a-z])" + re.escape(p) + r"(?![a-z])", city)
                              for p in DESCRIPTION_PLACES)


def vetted_description(raw):
    """Official text kept only when it reads like a vacancy (as page_description)."""
    value = description_text(raw)
    if len(value) >= DESCRIPTION_MIN and len(value.split()) >= 45:
        return value
    return None


def ats_item_description(family, item):
    """Vacancy text the public ATS list already returns (no extra request):
    Greenhouse content=true, Lever mode=json, Workable details=true, Ashby."""
    if not isinstance(item, dict):
        return None
    if family == "ats_greenhouse":
        parts = [html.unescape(str(item.get("content") or ""))]
    elif family == "ats_lever":
        parts = [str(item.get("descriptionPlain") or item.get("description") or "")]
        for block in item.get("lists") or []:
            if isinstance(block, dict):
                parts.append("<h3>" + str(block.get("text") or "") + "</h3>" + str(block.get("content") or ""))
        parts.append(str(item.get("additionalPlain") or item.get("additional") or ""))
    elif family == "ats_workable":
        parts = [str(item.get(k) or "") for k in ("description", "requirements", "benefits")]
    elif family == "ats_ashby":
        parts = [str(item.get("descriptionHtml") or item.get("descriptionPlain") or "")]
    else:
        return None
    return vetted_description("<p>" + "</p><p>".join(p for p in parts if p.strip()) + "</p>")


def load_descriptions():
    try:
        data = json.loads((HERE / DESCRIPTIONS_FILE).read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def save_descriptions(existing, collected, listed_urls):
    """Keeps only jobs still listed; a newly read text replaces the old one."""
    before = {u: t for u, t in existing.items() if isinstance(t, str)}
    out = {u: t for u, t in before.items() if u in listed_urls}
    out.update({u: t for u, t in collected.items() if u in listed_urls})
    if out == before:
        return len(out)  # Nothing changed: the file is not rewritten.
    (HERE / DESCRIPTIONS_FILE).write_text(
        json.dumps({u: out[u] for u in sorted(out)}, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    return len(out)


def job_posting_from_html(text):
    """Extract the schema.org JobPosting declared by the page itself
    (JSON-LD first, then HTML microdata)."""
    if isinstance(text, (bytes, bytearray)):
        text = text.decode("utf-8", "replace")
    for match in re.finditer(r'<script[^>]*type=["\']application/ld(?:\+|&#x2B;|&#43;|&plus;)json["\'][^>]*>(.*?)</script>',
                             text, re.S | re.I):
        try:
            data = json.loads(match.group(1).strip())
        except (json.JSONDecodeError, ValueError):
            continue
        for node in _jsonld_nodes(data):
            kind = node.get("@type")
            kinds = kind if isinstance(kind, list) else [kind]
            if "JobPosting" in kinds:
                return node
    return microdata_job_posting(text)


def visible_fields_posting(text, board):
    """For official job pages without JSON-LD (e.g. jobs.zalando.com): the title
    shown in <h1> (or og:title) and the place written next to the visible label
    board['location_label'] ("Location: Germany - Berlin"). No date is read:
    the job is shown as "rilevata"."""
    if isinstance(text, (bytes, bytearray)):
        text = text.decode("utf-8", "replace")
    cells = board.get("field_cells")
    if cells:
        return cell_fields_posting(text, board, cells)
    label = board.get("location_label")
    if not label:
        return None
    h1 = re.search(r"<h1[^>]*>(.*?)</h1>", text or "", re.S | re.I)
    title = clean(html.unescape(re.sub(r"<[^>]+>", " ", h1.group(1)))) if h1 else og_title(text)
    place = re.search(r"<dt[^>]*>\s*" + re.escape(label) + r"\s*</dt>\s*<dd[^>]*>(.*?)</dd>", text or "", re.S | re.I)
    if not title or not place:
        return None  # Not a job page any more.
    where = clean(html.unescape(re.sub(r"<[^>]+>", " ", place.group(1))), 120)
    country, _, city = where.partition(" - ")
    if not city:
        country, city = "", where
    return {"title": title, "jobLocation": {"address": {"addressLocality": city.strip(),
                                                          "addressCountry": country.strip()}}}


def cell_fields_posting(text, board, cells):
    """Official job pages that show their fields in a table, each cell named by a
    visible 'data-title' (Altamira career sites, e.g. careers.zegnagroup.com:
    Title, Locations "Italy/Lombardia/Milano", Brand). No date is read."""
    def cell(name):
        if not name:
            return ""
        m = re.search(r'data-title="' + re.escape(name) + r'"[^>]*>(.*?)</td>', text or "", re.S | re.I)
        return clean(html.unescape(re.sub(r"<[^>]+>", " ", m.group(1))), 160) if m else ""
    title, where = cell(cells.get("title")), cell(cells.get("location"))
    if not title or not where:
        return None  # Not a job page any more.
    parts = [p.strip() for p in where.split(board.get("location_separator", "/")) if p.strip()]
    country, city = (parts[0], parts[-1]) if len(parts) > 1 else ("", parts[0] if parts else "")
    posting = {"title": title, "jobLocation": {"address": {"addressLocality": city, "addressCountry": country}}}
    org = cell(cells.get("brand"))
    if org:
        posting["hiringOrganization"] = {"name": org}
    return posting


PLACEHOLDERS = {"unavailable", "n/a", "na", "null", "none", "undefined", "-",
                "not", "not applicable", "not available"}


def real_value(value, limit):
    """Some career sites fill empty fields with words like 'UNAVAILABLE'."""
    txt = clean(value, limit)
    return "" if txt.lower() in PLACEHOLDERS else txt


def workday_locality(value):
    """Workday sites write the place as a path, "EMEA > CHE > Stabio > Stabio -
    VF Campus VF1" (area, ISO country code, city, site): keep the city. In the
    United States and Canada the third part is the state, so the city is the
    site name before " - " ("Paramus 259 - TBL" -> "Paramus, New Jersey")."""
    parts = [p.strip() for p in html.unescape(value or "").split(">") if p.strip()]
    if len(parts) < 3 or not re.fullmatch(r"[A-Z]{3}", parts[1]):
        return value
    if parts[1] in ("USA", "CAN") and len(parts) >= 4:
        site = re.sub(r"\s+[A-Z]?\d+[A-Z]?$", "", parts[3].split(" - ")[0]).strip()
        return f"{site}, {parts[2]}" if site else parts[2]
    return parts[2]


def posting_entry(board, url, posting):
    title = clean(html.unescape(str(posting.get("title") or "")), 165)
    location = posting.get("jobLocation")
    if isinstance(location, list):
        location = location[0] if location else {}
    address = (location or {}).get("address") if isinstance(location, dict) else {}
    address = address if isinstance(address, dict) else {}
    # Internal numeric codes (e.g. Tod's region "34" or locality "62") are not a place.
    region, locality = (real_value(address.get(k), n) for k, n in (("addressRegion", 40), ("addressLocality", 80)))
    region = "" if region and re.fullmatch(r"\d+", region) else region
    locality = "" if locality and re.fullmatch(r"\d+", locality) else locality
    locality = workday_locality(locality)
    city = ", ".join(v for v in (locality, region) if v)
    country = address.get("addressCountry")
    if isinstance(country, dict):
        country = country.get("name") or country.get("identifier")
    org = posting.get("hiringOrganization")
    org_name = clean(org.get("name") if isinstance(org, dict) else org, 80)
    brand = board["brand"]
    # Brand from the official page: employer name, title, then the job URL
    # itself (Workday paths name the store, e.g. ".../Southpark---Coach/...").
    url_words = re.sub(r"[-_/]+", " ", urllib.parse.unquote(urllib.parse.urlsplit(url).path)).lower()
    # When the employer is the group itself ("Prada Group"), its name says
    # nothing about the brand: only the title and the URL can.
    # Group names (e.g. "HUGO BOSS AG") are removed before looking for a brand,
    # so the group's own name never decides between its brands.
    groups = [g.lower() for g in board.get("group_names") or []] + [board["brand"].lower()]
    org_text, title_text = org_name.lower(), title.lower()
    for group in groups:
        org_text = org_text.replace(group, " ")
        title_text = title_text.replace(group, " ")
    for known in board.get("brands_from_hiring_org") or []:
        needle = known.lower()
        if (needle in org_text or needle in title_text
                or f" {needle} " in f" {url_words} "):
            brand = known
            break
    valid = parse_date(posting.get("validThrough"))
    if valid and valid < UTC_ISO(now()):
        return None  # The page itself says the posting has expired.
    if not title or len(title) < 6:
        return None
    # Some sites stamp every page with today's date (Mytheresa): for those boards
    # the date is not a real publication date, so the job shows "rilevata" instead.
    published = None if board.get("ignore_date_posted") else parse_date(posting.get("datePosted"))
    return {"title": title, "city": city, "url": url,
            "published_at": published,
            "country": country_code(country), "brand": brand}


def _older_than(stamp, delta, current):
    when = parse_date(stamp)
    return not when or dt.datetime.fromisoformat(when.replace("Z", "+00:00")) < current - delta


def _page_priority(url):
    """Office and entry-level roles first (HUNT's focus), store floor after.
    Only an order of visit: every listed page is opened sooner or later."""
    slug = urllib.parse.unquote(url.rstrip("/").rsplit("/", 1)[-1]).replace("-", " ")
    family = role_family(slug)
    if seniority(slug) in ("internship", "trainee", "junior"):
        return 0
    if family and family != "Retail & Retail Operations":
        return 1
    return 2


def pick_pages(urls, state, current, limit, newest_last=False):
    """Which job pages to open this run: never-seen first, then the oldest
    verified ones. Skip pages known to be gone or published >20 days ago."""
    fresh, recheck = [], []
    for url in urls:
        info = state.get(url)
        if not info:
            fresh.append(url)
            continue
        status = info.get("status")
        if status == "gone" and not _older_than(info.get("checked_at"), FORGET_GONE_AFTER, current):
            continue
        if status == "too_old" and not _older_than(info.get("checked_at"), RECHECK_TOO_OLD_AFTER, current):
            continue
        if status in ("ok", "no_posting") and not _older_than(info.get("checked_at"), RECHECK_OK_AFTER, current):
            continue
        recheck.append(url)
    if newest_last:
        # Sitemaps that append new postings at the end (Kering): newest first,
        # so fresh offers are read before years-old pages still listed.
        fresh.reverse()
    else:
        fresh.sort(key=_page_priority)
    recheck.sort(key=lambda u: state[u].get("checked_at") or "")
    return (fresh + recheck)[:max(0, int(limit))]


def scan_sitemap_board(board, state, current, listed_out=None):
    """Returns (entries, gone_urls, opened). Updates `state` in place.
    `listed_out` (a set) receives every job URL the official sitemap lists."""
    listed = set() if listed_out is None else listed_out
    urls = sitemap_job_urls(board, listed)
    entries, gone, opened, errors_in_row = [], [], 0, 0
    for url in list(state):
        if url not in listed:
            del state[url]  # Removed from the official sitemap: the job is closed.
            gone.append(url)
    for url in pick_pages(urls, state, current, board.get("max_pages_per_run", DEFAULT_PAGES_PER_RUN),
                          newest_last=bool(board.get("newest_last"))):
        if opened:
            time.sleep(PAGE_DELAY_SECONDS)
        opened += 1
        stamp = UTC_ISO(current)
        try:
            page = fetch(url, "text/html")
            posting = job_posting_from_html(page) or visible_fields_posting(page, board)
            errors_in_row = 0
        except urllib.error.HTTPError as exc:
            if exc.code in (404, 410):
                state[url] = {"status": "gone", "checked_at": stamp}
                gone.append(url)
                errors_in_row = 0
                continue
            errors_in_row += 1
        except (urllib.error.URLError, TimeoutError, RuntimeError) as exc:
            if isinstance(exc, AntiBotChallenge):
                raise
            errors_in_row += 1
        else:
            entry = posting_entry(board, url, posting) if posting else None
            if not entry:
                state[url] = {"status": "no_posting", "checked_at": stamp}
                gone.append(url)
                continue
            published = entry.get("published_at")
            if published and _older_than(published, DAY * 20, current):
                state[url] = {"status": "too_old", "checked_at": stamp, "date_posted": published}
                continue
            state[url] = {"status": "ok", "checked_at": stamp}
            entries.append(entry)
            if wants_description(board, entry):
                text = page_description(page, posting)
                if text:
                    COLLECTED_DESCRIPTIONS[entry["url"]] = text
            continue
        if errors_in_row >= MAX_CONSECUTIVE_PAGE_ERRORS:
            break  # Site in trouble: stop politely, retry next run.
    return entries, gone, opened


CURATED_FAMILY = "curated_official_pages"
CURATED_FILE = "curated.json"
_OG_TITLE = re.compile(r'<meta[^>]+property=["\']og:title["\'][^>]*content=["\']([^"\']+)["\']', re.I)


SEARCH_FAMILY = "curated_web_search"
SEARCH_SEEN_DAYS = 7


def search_listing_entries(board, items=None, current=None):
    """Jobs on an official page that automatic readers cannot open (lvmh.com
    answers 404 to every bot): found and re-found with an assisted web search,
    written in curated.json with 'last_seen' (the day the search last showed the
    job). No page is fetched. A job stays only while last_seen is at most
    SEARCH_SEEN_DAYS old; it is labelled 'verify on the site'. Returns
    (entries, keep_urls, seen_at_by_url)."""
    current = current or now()
    pattern = re.compile(board["job_url_regex"])
    items = load_curated() if items is None else items
    entries, keep, seen_at = [], set(), {}
    for item in items:
        if item.get("source") != board["brand"]:
            continue
        url = public_url(item.get("url"))
        seen = parse_date(item.get("last_seen"))
        title = clean(item.get("title") or "", 165)
        if not url or not pattern.search(url) or not seen or len(title) < 6:
            continue
        if _older_than(seen, DAY * SEARCH_SEEN_DAYS, current):
            continue  # Not found again by the search for a week: dropped.
        keep.add(url)
        seen_at[url] = seen
        entries.append({"title": title, "city": clean(item.get("city") or "", 80), "url": url,
                        "published_at": parse_date(item.get("published_at")),
                        "country": country_code(item.get("country")),
                        "brand": clean(item.get("brand") or board["brand"], 80)})
    print(f"{board['brand']}: {len(entries)} jobs found by web search kept (seen in the last {SEARCH_SEEN_DAYS} days)")
    return entries, keep, seen_at


def og_title(text):
    """Job title the official page itself declares (server-rendered og:title)."""
    if isinstance(text, bytes):
        text = text.decode("utf-8", "replace")
    match = _OG_TITLE.search(text or "")
    return clean(html.unescape(match.group(1)), 165) if match else ""


def load_curated():
    try:
        data = json.loads((HERE / CURATED_FILE).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    return [j for j in data.get("jobs", []) if isinstance(j, dict)]


def scan_curated_board(board, items=None):
    """Official job pages found with an assisted web search (curated.json).
    Each page is opened on every run: the job is listed only while the brand's
    own page still shows it. Returns (entries, keep_urls).
    The publication date is never guessed: only a date written in curated.json
    because it was visible on the official page is used."""
    pattern = re.compile(board["job_url_regex"])
    generic = {t.lower() for t in board.get("generic_titles") or []}
    items = load_curated() if items is None else items
    entries, keep, opened = [], set(), 0
    for item in items:
        if item.get("brand") != board["brand"]:
            continue
        url = public_url(item.get("url"))
        if not url or not pattern.search(url):
            continue  # Only the brand's own pages, never aggregators.
        if opened:
            time.sleep(PAGE_DELAY_SECONDS)
        opened += 1
        try:
            title = og_title(fetch(url, "text/html"))
        except urllib.error.HTTPError as exc:
            if exc.code not in (404, 410):
                keep.add(url)  # Unclear answer: keep the job, retry next run.
            continue
        except (urllib.error.URLError, TimeoutError, RuntimeError) as exc:
            if isinstance(exc, AntiBotChallenge):
                raise
            keep.add(url)
            continue
        for suffix in board.get("title_suffixes") or []:
            if title.endswith(suffix):
                title = title[: -len(suffix)].strip()
        if not title or len(title) < 6 or title.lower() in generic:
            continue  # The page no longer shows a job: closed.
        keep.add(url)
        entries.append({"title": title, "city": clean(item.get("city") or "", 80), "url": url,
                        "published_at": parse_date(item.get("published_at")),
                        "country": country_code(item.get("country")), "brand": board["brand"]})
    print(f"{board['brand']}: {opened} official pages found by web search checked")
    return entries, keep


def load_state():
    try:
        data = json.loads((HERE / STATE_FILE).read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def save_state(state):
    out = json.dumps({k: state[k] for k in sorted(state)}, ensure_ascii=False,
                     separators=(",", ":")) + "\n"
    path = HERE / STATE_FILE
    temp = path.with_suffix(".json.tmp")
    temp.write_text(out, encoding="utf-8")
    temp.replace(path)


def pages(board):
    family = board["family"]
    if family == FEED_FAMILY:
        return [feed_url(board)]
    if family in (SITEMAP_FAMILY, CURATED_FAMILY, SEARCH_FAMILY):
        return []  # Handled by scan_sitemap_board / scan_curated_board (job pages).
    ident = board["board"]
    if not re.fullmatch(r"[a-zA-Z0-9_-]{2,90}", ident):
        raise ValueError("Invalid board identifier")
    if family == "ats_greenhouse":
        return [f"https://boards-api.greenhouse.io/v1/boards/{ident}/jobs?content=true"]
    if family == "ats_ashby":
        return [f"https://api.ashbyhq.com/posting-api/job-board/{ident}"]
    if family == "ats_workable":
        return [f"https://www.workable.com/api/accounts/{ident}?details=true"]
    if family == "ats_lever":
        return [f"https://api.lever.co/v0/postings/{ident}?mode=json&limit=100&skip={i*100}"
                for i in range(MAX_PAGES)]
    if family == "ats_smartrecruiters":
        return [f"https://api.smartrecruiters.com/v1/companies/{ident}/postings?limit=100&offset={i*100}"
                for i in range(MAX_PAGES)]
    raise ValueError("Not an approved public ATS family")


def smartrecruiters_public_url(board, item):
    """The postings list API has no public link; the official public posting
    page is jobs.smartrecruiters.com/<company identifier>/<numeric posting id>."""
    ident = str((item.get("company") or {}).get("identifier") or board["board"])
    posting = str(item.get("id") or "")
    if not re.fullmatch(r"[A-Za-z0-9_-]{2,90}", ident) or not re.fullmatch(r"\d{8,20}", posting):
        return None
    return f"https://jobs.smartrecruiters.com/{ident}/{posting}"


def apply_group_sites(jobs, rules):
    """Group career sites list the jobs of several brands (30/12/2026:
    career.luxexperience.com carried Mytheresa and Net-a-Porter jobs, all
    labelled Yoox Net-a-Porter). For each rule in boards.json "group_sites":
    the brand comes from the job link only when the link names it, and a job
    whose requisition number is already listed by the brand's own site is
    dropped as a duplicate. Other jobs are returned unchanged."""
    out = list(jobs)
    for rule in rules or []:
        host = str(rule.get("host") or "").lower()
        req = re.compile(rule["requisition"])
        def number(url):
            m = req.search(url or "")
            return m.group(1) if m else None
        own_hosts = {str(h).lower() for h in rule.get("own_sites") or []}
        own = {number(j.get("url")) for j in out
               if re.sub(r"^https?://([^/]+).*", r"\1", str(j.get("url") or "")).lower() in own_hosts}
        own.discard(None)
        kept = []
        for job in out:
            url = str(job.get("url") or "")
            if re.sub(r"^https?://([^/]+).*", r"\1", url).lower() != host:
                kept.append(job)
                continue
            if number(url) in own:
                continue  # same requisition on the brand's own site
            for pattern, brand in rule.get("url_brands") or []:
                if re.search(pattern, url, re.I):
                    job = dict(job, brand=brand)
                    break
            kept.append(job)
        out = kept
    return out


def title_brand(board, title):
    """A group's board can carry another brand's jobs: Guess Europe also posts
    for rag & bone ("Rag&Bone - CDI 35H Conseiller(e) de vente", Paris).
    "title_brands" in boards.json names the brand only when the title says it;
    otherwise the board's own brand stays (never guessed, see Alighieri 18/12)."""
    for rule in board.get("title_brands") or []:
        if re.search(rule["match"], title or "", re.I):
            return rule["brand"]
    return None


def parse_jobs(board, payload):
    family = board["family"]
    if family == "ats_greenhouse":
        entries = payload.get("jobs") if isinstance(payload, dict) else None
    elif family == "ats_ashby":
        entries = payload.get("jobs") if isinstance(payload, dict) else None
    elif family == "ats_workable":
        entries = payload.get("jobs") if isinstance(payload, dict) else None
    elif family == "ats_smartrecruiters":
        entries = payload.get("content") if isinstance(payload, dict) else None
    elif family == "ats_lever":
        entries = payload
    else:
        raise ValueError("Unknown ATS family")
    if not isinstance(entries, list):
        raise ValueError("Unexpected official ATS response format")
    output = []
    for item in entries:
        if not isinstance(item, dict):
            continue
        entry_country = ""
        try:
            if family == "ats_greenhouse":
                title = item.get("title")
                location = (item.get("location") or {}).get("name")
                url = item.get("absolute_url")
                posted = item.get("first_published") or None
            elif family == "ats_ashby":
                if item.get("isListed") is False:
                    continue
                title = item.get("title")
                location = item.get("location")
                url = item.get("jobUrl") or item.get("applyUrl")
                posted = item.get("publishedAt") or None
            elif family == "ats_workable":
                title = item.get("title")
                location = ", ".join(str(v) for v in
                                     (item.get("city"), item.get("state"), item.get("country")) if v)
                url = item.get("url") or item.get("application_url") or item.get("shortlink")
                posted = item.get("published_on")
            elif family == "ats_smartrecruiters":
                title = item.get("name")
                loc = item.get("location") or {}
                location = ", ".join(str(v) for v in (loc.get("city"),loc.get("region")) if v)
                url = item.get("postingUrl") or item.get("applyUrl") or smartrecruiters_public_url(board, item)
                posted = item.get("releasedDate")
                country = str(loc.get("country") or "").upper()
                if re.fullmatch(r"[A-Z]{2}", country):
                    entry_country = country
            else:
                title = item.get("text")
                location = (item.get("categories") or {}).get("location")
                url = item.get("hostedUrl") or item.get("applyUrl")
                posted = None  # Lever createdAt is NOT necessarily publication.
            title = clean(title, 165)
            url = public_url(url)
            if not title or len(title) < 6 or not url:
                continue
            if not location:
                location = "Remote" if item.get("isRemote") else ""
            row = {"title":title,"city":clean(location,115),
                   "url":url,"published_at":parse_date(posted),
                   "country":entry_country}
            brand = title_brand(board, title)
            if brand:
                row["brand"] = brand
            if wants_description(board, row):
                text = ats_item_description(family, item)
                if text:
                    COLLECTED_DESCRIPTIONS[url] = text
            output.append(row)
        except (TypeError, KeyError, AttributeError):
            continue
    return output


def public_job(entry,board,existing,current):
    first = existing.get("first_seen_at") if existing else UTC_ISO(current)
    date = entry.get("published_at") or (existing.get("published_at") if existing else None)
    stamp = parse_date(date or first)
    if not stamp or dt.datetime.fromisoformat(stamp.replace("Z","+00:00")) < current - DAY * 20:
        return None
    title = entry["title"]
    url = entry["url"]
    return {
        "id":existing.get("id") if existing else hashlib.sha256(url.encode()).hexdigest()[:20],
        "brand":entry.get("brand") or (existing.get("brand") if existing else None) or board["brand"],
        "title":title,
        "role":role_family(title) or (existing.get("role") if existing else ""),
        "level":seniority(title) if seniority(title)!="unspecified" else
            (existing.get("level") if existing else "unspecified"),
        "city":entry["city"] or (existing.get("city") if existing else ""),
        "country":entry.get("country") or (existing.get("country") if existing else ""),
        "published_at":date,
        "first_seen_at":first,
        "last_verified_at":UTC_ISO(current),
        "url":url,
        "ats":board["family"],
        "source_key":source_key(board),
        "origin":{FEED_FAMILY:"official_feed",SITEMAP_FAMILY:"official_jobposting",
                  CURATED_FAMILY:"official_page_found_by_search",
                  SEARCH_FAMILY:"web_search_unverified"}.get(
            board["family"],"official_ats")
    }


def source_key(board):
    """Stable identifier of the official listing a job comes from."""
    return f'{board["family"]}:{board.get("board") or board.get("feed_url") or board["brand"]}'


def raw_count(data):
    """Number of postings in one raw ATS page, before any filtering."""
    if isinstance(data, list):
        return len(data)
    if isinstance(data, dict):
        for key in ("content", "jobs", "results"):
            if isinstance(data.get(key), list):
                return len(data[key])
    return 0


def drop_closed(by_url, key, seen):
    """A job that disappeared from a COMPLETE official listing has been closed:
    remove it now instead of waiting for it to age out (up to 7 days)."""
    closed = [url for url, job in by_url.items()
              if isinstance(job, dict) and job.get("source_key") == key and url not in seen]
    for url in closed:
        by_url.pop(url, None)
    return len(closed)


def network_failure(exc):
    """Timeouts, resets and DNS errors: worth one more try later in the run.
    HTTP answers (404, 403...) and malformed data are not."""
    if isinstance(exc, urllib.error.HTTPError):
        return False
    if isinstance(exc, (TimeoutError, ConnectionError)):
        return True
    return isinstance(exc, urllib.error.URLError)


def load_health():
    try:
        data = json.loads((HERE / HEALTH_FILE).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"sources": {}, "alerts": []}
    sources = data.get("sources") if isinstance(data, dict) else None
    return {"sources": sources if isinstance(sources, dict) else {}, "alerts": []}


def update_health(health, outcome, jobs, current):
    """Per source: last successful run, since when it fails, jobs listed at the
    last success. Alerts: a source with at least DOWN_ALERT_JOBS jobs failing
    for DOWN_ALERT_HOURS, or one with at least EMPTY_ALERT_JOBS jobs that
    answers but lists none. Public data only: no personal information."""
    counts = {}
    for job in jobs:
        key = job.get("source_key")
        if key:
            counts[key] = counts.get(key, 0) + 1
    sources, alerts, stamp = dict(health.get("sources") or {}), [], UTC_ISO(current)
    for key, result in outcome.items():
        before = sources.get(key) if isinstance(sources.get(key), dict) else {}
        item = {"brand": result["brand"], "last_ok_at": before.get("last_ok_at"),
                "failing_since": before.get("failing_since"), "error": None,
                "jobs": before.get("jobs", 0)}
        if result["ok"]:
            now_jobs = counts.get(key, 0)
            if now_jobs == 0 and (before.get("jobs") or 0) >= EMPTY_ALERT_JOBS:
                alerts.append({"source": key, "kind": "empty", "text":
                               f"{result['brand']}: risponde ma non elenca più offerte "
                               f"(erano {before.get('jobs')})"})
            item.update(last_ok_at=stamp, failing_since=None, jobs=now_jobs)
        else:
            item.update(failing_since=before.get("failing_since") or stamp, error=result.get("error"))
            since = parse_date(item["failing_since"])
            hours = (current - dt.datetime.fromisoformat(since.replace("Z", "+00:00"))).total_seconds() / 3600 if since else 0
            if hours >= DOWN_ALERT_HOURS and (item["jobs"] or 0) >= DOWN_ALERT_JOBS:
                alerts.append({"source": key, "kind": "down", "text":
                               f"{result['brand']}: non risponde da {int(hours)} ore "
                               f"({item['error']}); all'ultimo giro riuscito aveva {item['jobs']} offerte"})
        sources[key] = item
    return {"generated_at": stamp, "sources": dict(sorted(sources.items())), "alerts": alerts}


def save_health(health):
    (HERE / HEALTH_FILE).write_text(json.dumps(health, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def refresh():
    file = HERE / "jobs.json"
    configs = json.loads((HERE / "boards.json").read_text(encoding="utf-8"))
    global DESCRIPTION_PLACES
    DESCRIPTION_PLACES = tuple(str(p).lower() for p in configs.get("description_priority_places") or ())
    old = json.loads(file.read_text(encoding="utf-8"))
    current = now()
    by_url = {public_url(j.get("url")):j for j in old.get("jobs",[])
              if public_url(j.get("url")) and isinstance(j,dict)}
    checked = successful = discovered = refreshed = 0
    errors = []
    sitemap_state = load_state()
    state_used = False
    # A source switched off (e.g. found to be an aggregator, 20/12/2026) takes
    # its jobs with it at once instead of leaving them online for 7 more days.
    disabled = {source_key(b) for b in configs["boards"] if b.get("enabled") is False}
    for url in [u for u, j in by_url.items() if isinstance(j, dict) and j.get("source_key") in disabled]:
        by_url.pop(url, None)
    outcome = {}
    queue = [(board, 1) for board in configs["boards"]]
    waited = False
    while queue:
        board, attempt = queue.pop(0)
        if board.get("enabled") is False:
            continue  # Documented in boards.json (e.g. bot challenge); never forced.
        if attempt == 1:
            checked += 1
        elif not waited:
            time.sleep(LATE_RETRY_SECONDS)
            waited = True
        all_entries = []
        succeeded = False
        try:
            if board["family"] == SITEMAP_FAMILY:
                state_used = True
                board_state = sitemap_state.setdefault(board["brand"], {})
                listed = set()
                all_entries, gone, opened = scan_sitemap_board(board, board_state, current, listed)
                for url in gone:
                    by_url.pop(url, None)  # Official page closed: remove at once.
                # A job no longer in the official sitemap is closed, even if its
                # page still answers ("this position has been filled", Prada 16/12).
                removed = drop_closed(by_url, source_key(board), listed)
                print(f"{board['brand']}: {opened} official job pages opened, {len(gone) + removed} closed")
            seen_at = {}
            if board["family"] == SEARCH_FAMILY:
                all_entries, keep, seen_at = search_listing_entries(board, current=current)
                closed = drop_closed(by_url, source_key(board), keep)
                if closed:
                    print(f"{board['brand']}: {closed} jobs no longer found by web search, removed")
            if board["family"] == CURATED_FAMILY:
                all_entries, keep = scan_curated_board(board)
                closed = drop_closed(by_url, source_key(board), keep)
                if closed:
                    print(f"{board['brand']}: {closed} pages no longer online, removed")
            # The listing is complete only when the last page fetched was not full:
            # never infer "closed" from a listing that might have been cut short.
            complete = False
            for num,url in enumerate(pages(board)):
                if board["family"] == FEED_FAMILY:
                    entries = parse_feed(board, fetch(url, FEED_ACCEPT))
                    raw = len(entries)
                    complete = raw < 90  # Feeds may cap at 100 items (Teamtailor default).
                else:
                    data = get_json(url)
                    entries = parse_jobs(board,data)
                    raw = raw_count(data)
                    complete = board["family"] not in ("ats_lever","ats_smartrecruiters") or raw < 100
                all_entries.extend(entries)
                succeeded = True
                # Don't fetch later pages if a page is not full.
                if board["family"] not in ("ats_lever","ats_smartrecruiters") or raw<100:
                    break
            if board["family"] in (SITEMAP_FAMILY, CURATED_FAMILY, SEARCH_FAMILY):
                succeeded = True
            if not succeeded:
                continue
            successful += 1
            outcome[source_key(board)] = {"brand": board["brand"], "ok": True}
            if complete and board["family"] not in (SITEMAP_FAMILY, CURATED_FAMILY, SEARCH_FAMILY):
                closed = drop_closed(by_url, source_key(board), {e["url"] for e in all_entries})
                if closed:
                    print(f"{board['brand']}: {closed} listings closed at the source, removed")
            for entry in all_entries:
                prior = by_url.get(entry["url"])
                updated = public_job(entry,board,prior,current)
                if not updated:
                    if prior:
                        by_url.pop(entry["url"], None)  # Its real date is now known and too old.
                    continue
                if entry["url"] in seen_at:
                    # Never "checked" by the radar: only seen by the web search.
                    updated["last_verified_at"] = seen_at[entry["url"]]
                if prior:
                    refreshed += 1
                else:
                    discovered += 1
                by_url[entry["url"]] = updated
            print(f"{board['brand']}: {len(all_entries)} official listings checked")
        except AntiBotChallenge as exc:
            errors.append(f"{board['brand']}: AntiBotChallenge ({exc})")
            outcome[source_key(board)] = {"brand": board["brand"], "ok": False, "error": "AntiBotChallenge"}
            print("SOURCE BLOCKED, NOT RETRIED: "+errors[-1],file=sys.stderr)
        except (ValueError,TypeError,urllib.error.URLError,TimeoutError,
                json.JSONDecodeError,RuntimeError) as exc:
            reason = getattr(exc, "reason", None) or getattr(exc, "code", None)
            if attempt == 1 and network_failure(exc):
                queue.append((board, 2))
                print(f"SOURCE TIMEOUT, RETRIED AT THE END OF THE RUN: {board['brand']}: "
                      f"{str(reason or exc)[:120]}", file=sys.stderr)
                continue
            errors.append(f"{board['brand']}: {type(exc).__name__}")
            outcome[source_key(board)] = {"brand": board["brand"], "ok": False,
                                          "error": f"{type(exc).__name__}: {str(reason or exc)[:120]}"}
            if reason:
                print(f"SOURCE ERROR DETAIL: {board['brand']}: {str(reason)[:120]}", file=sys.stderr)
            print("SOURCE ERROR: "+errors[-1],file=sys.stderr)
    if not successful:
        raise RuntimeError("No public ATS succeeded; preserve previous snapshot unchanged")
    jobs = []
    for job in by_url.values():
        if not isinstance(job,dict):
            continue
        stamp = parse_date(job.get("published_at") or job.get("first_seen_at"))
        verified = parse_date(job.get("last_verified_at"))
        if not stamp or not verified or not public_url(job.get("url")):
            continue
        if dt.datetime.fromisoformat(stamp.replace("Z","+00:00")) < current-DAY*20:
            continue
        if dt.datetime.fromisoformat(verified.replace("Z","+00:00")) < current-DAY*7:
            continue
        # Classification rules improve over time: apply the current ones to every
        # listed job, keeping the previous value when the new rules know nothing.
        title = job.get("title") or ""
        job["role"] = role_family(title) or job.get("role") or ""
        level = seniority(title)
        if level != "unspecified":
            job["level"] = level
        jobs.append(job)
    jobs = apply_group_sites(jobs, configs.get("group_sites"))
    jobs.sort(key=lambda j:j.get("published_at") or j.get("first_seen_at") or "",reverse=True)
    if len(jobs) > MAX_JOBS * 0.9:
        print(f"RADAR LIMIT: {len(jobs)} jobs before the cut, limit {MAX_JOBS}", file=sys.stderr)
    jobs = jobs[:MAX_JOBS]
    # Written before jobs.json so that jobs.json stays the last file of the run.
    health = update_health(load_health(), outcome, jobs, current)
    save_health(health)
    for alert in health["alerts"]:
        print("SOURCE ALERT: " + alert["text"], file=sys.stderr)
    result = {
        "format":1,"generated_at":UTC_ISO(current),"last_ats_scan_at":UTC_ISO(current),
        "source":"public_ats_plus_expiring_snapshot",
        "coverage_note":"Controllo GitHub di un elenco limitato di board ATS ufficiali; non copertura mondiale.",
        "sources_checked":checked,"sources_successful":successful,
        "sources_failed":errors,"jobs":jobs
    }
    out = json.dumps(result,ensure_ascii=False,separators=(",",":"))+"\n"
    temp = file.with_suffix(".json.tmp")
    temp.write_text(out,encoding="utf-8")
    temp.replace(file)
    if state_used:
        save_state(sitemap_state)
    published = {j["url"] for j in jobs if j.get("url")}
    texts = save_descriptions(load_descriptions(), COLLECTED_DESCRIPTIONS, published)
    print(f"Descriptions from official pages: {len(COLLECTED_DESCRIPTIONS)} read this run, {texts} published")
    print(f"Public radar: {len(jobs)} listed | {successful}/{checked} boards | "
          f"{discovered} new | {refreshed} reverified, no Supabase API calls.")


if __name__ == "__main__":
    refresh()
