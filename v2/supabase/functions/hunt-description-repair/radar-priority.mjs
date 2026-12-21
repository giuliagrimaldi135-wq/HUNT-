// Descriptions for vacancies imported from the public radar.
// Only vacancies that a user could actually receive (role family and city
// compatible with their onboarding choices) are worth reading: the matcher
// rejects the others anyway. Texts always come from the employer's own
// posting (official ATS API or the official page), never invented.

export const RADAR_RUNNER = "hunt-radar-import-v1";
export const RADAR_BATCH = 60;
const RETRY_UNAVAILABLE_MS = 7 * 24 * 3600000;
// Temporary failures (site busy, timeout) are retried after a day; a bot check
// after two weeks (never passed by HUNT); everything else after a week.
const TEMPORARY = /^(?:http_5\d\d|http_429|timeout|network)$/;
export function retryAfterMs(reason) {
  // No reason: recorded before 21/12/2026, when failures were not explained;
  // one retry after a day tells what really happens.
  if (!reason || TEMPORARY.test(String(reason))) return 24 * 3600000;
  if (reason === "anti_bot") return 14 * 24 * 3600000;
  return RETRY_UNAVAILABLE_MS;
}

// Same neighbourhood rules as hunt-match-refresh (smart radar scope).
const ADJACENT = {
  "Merchandising": ["Buying", "Planning & Allocation", "E-commerce & Digital", "Visual Merchandising", "Retail & Retail Operations", "Product Management & Development"],
  "Buying": ["Merchandising", "Planning & Allocation", "E-commerce & Digital", "Wholesale & Commercial"],
  "Planning & Allocation": ["Merchandising", "Buying", "E-commerce & Digital", "Retail & Retail Operations", "Supply Chain & Logistics"],
  "Retail & Retail Operations": ["Merchandising", "Planning & Allocation", "CRM & Clienteling", "Visual Merchandising"],
  "E-commerce & Digital": ["Merchandising", "Buying", "Planning & Allocation", "Data & Analytics", "Marketing & Brand"],
  "Product Management & Development": ["Merchandising", "Production & Sourcing", "Design & Creative"],
  "Production & Sourcing": ["Product Management & Development", "Supply Chain & Logistics"],
  "Supply Chain & Logistics": ["Production & Sourcing", "Planning & Allocation"],
  "Wholesale & Commercial": ["Buying", "Merchandising", "Retail & Retail Operations"],
};

export function normalizePlace(v) {
  return String(v || "").toLowerCase().trim()
    .replace(/milano\b/g, "milan").replace(/parigi\b/g, "paris")
    .replace(/londra\b/g, "london").replace(/roma\b/g, "rome")
    .replace(/ginevra\b/g, "geneva").replace(/zurigo\b/g, "zurich")
    .replace(/bruxelles\b/g, "brussels").replace(/monaco di baviera/g, "munich");
}
export function locationHit(city, places) {
  if (!city) return false;
  const c = normalizePlace(city);
  return (places || []).some((x) => {
    const a = normalizePlace(x);
    return a.length > 2 && (c.includes(a) || a.includes(c));
  });
}

// Role families each user could receive, keyed by how close they are.
export function familiesFor(pref) {
  const primary = pref?.primary_role_families || [];
  const scope = String(pref?.preferences?.radar_scope || "smart");
  const out = new Map(primary.map((f) => [f, 0]));
  if (scope !== "focused") {
    for (const f of Object.keys(ADJACENT)) {
      if (!out.has(f) && primary.some((p) => (ADJACENT[p] || []).includes(f))) out.set(f, 1);
    }
  }
  return out;
}

function userRank(job, pref) {
  const families = familiesFor(pref);
  if (!families.has(job.role_family)) return null;
  const preferred = pref?.preferred_locations || [];
  const relocation = pref?.relocation_locations || [];
  const anyPlace = preferred.length + relocation.length > 0;
  let place = 0;
  if (anyPlace && job.remote_mode !== "remote") {
    if (locationHit(job.city, preferred)) place = 0;
    else if (locationHit(job.city, relocation)) place = 1;
    else return null;
  }
  return families.get(job.role_family) * 2 + place;
}

// Radar vacancies without a description, compatible with at least one user,
// closest matches first. Recently failed pages wait a week before a retry.
export function radarCandidates(jobs, prefs, now = Date.now(), limit = RADAR_BATCH) {
  const ranked = [];
  for (const job of jobs || []) {
    if (String(job.description || "").trim().length >= 250) continue;
    const tried = Date.parse(job.metadata?.description_repair?.attempted_at || "");
    if (Number.isFinite(tried) && now - tried < retryAfterMs(job.metadata?.description_repair?.reason)) continue;
    let best = null;
    for (const pref of prefs || []) {
      const r = userRank(job, pref);
      if (r !== null && (best === null || r < best)) best = r;
    }
    if (best !== null) ranked.push([best, job]);
  }
  ranked.sort((a, b) => a[0] - b[0] || String(b[1].first_seen_at || "").localeCompare(String(a[1].first_seen_at || "")));
  return ranked.slice(0, limit).map((x) => x[1]);
}

// Official public APIs of the ATS that publish the vacancy.
export function apiDetailUrl(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const p = u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const safe = (v) => /^[A-Za-z0-9._-]{1,120}$/.test(v || "");
  if (u.hostname === "jobs.smartrecruiters.com" && p.length >= 2 && safe(p[0]) && /^\d{6,}$/.test(p[1].split("-")[0])) {
    return { kind: "smartrecruiters", url: `https://api.smartrecruiters.com/v1/companies/${p[0]}/postings/${p[1].split("-")[0]}` };
  }
  if ((u.hostname === "jobs.lever.co" || u.hostname === "jobs.eu.lever.co") && p.length >= 2 && safe(p[0]) && safe(p[1])) {
    const api = u.hostname === "jobs.eu.lever.co" ? "api.eu.lever.co" : "api.lever.co";
    return { kind: "lever", url: `https://${api}/v0/postings/${p[0]}/${p[1]}` };
  }
  if ((u.hostname === "job-boards.greenhouse.io" || u.hostname === "boards.greenhouse.io" || u.hostname === "job-boards.eu.greenhouse.io")
      && p.length >= 3 && p[1] === "jobs" && safe(p[0]) && /^\d+$/.test(p[2])) {
    return { kind: "greenhouse", url: `https://boards-api.greenhouse.io/v1/boards/${p[0]}/jobs/${p[2]}` };
  }
  return null;
}

function unescapeHtml(v) {
  return String(v || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

// Returns the vacancy's own text (duties, requirements, details) as HTML.
// Company boilerplate ("about us") is left out: it is not about the role.
export function descriptionHtmlFromApi(kind, data) {
  if (!data || typeof data !== "object") return "";
  if (kind === "smartrecruiters") {
    if (data.active === false) return "";
    const s = data.jobAd?.sections || {};
    return [s.jobDescription, s.qualifications, s.additionalInformation]
      .map((x) => (x && typeof x.text === "string" ? `<h3>${x.title || ""}</h3>${x.text}` : "")).join("\n");
  }
  if (kind === "lever") {
    const lists = Array.isArray(data.lists) ? data.lists.map((l) => `<h3>${l.text || ""}</h3><ul>${l.content || ""}</ul>`).join("\n") : "";
    return [data.description || "", lists, data.additional || ""].join("\n");
  }
  if (kind === "greenhouse") return unescapeHtml(data.content);
  return "";
}

// Server-side city filter for the candidate read (egress): a PostgREST `or`
// with one ilike per place chosen by any user, plus remote vacancies. null
// when some user has no place (every city is then a candidate). The exact
// rule is still radarCandidates(); this only drops rows it would reject.
export function cityFilter(prefs) {
  const places = new Set();
  for (const p of prefs || []) {
    const mine = [...(p?.preferred_locations || []), ...(p?.relocation_locations || [])]
      .map((x) => normalizePlace(x).replace(/[^a-z0-9 \-]/g, "").trim()).filter((x) => x.length > 2);
    if (!mine.length) return null;
    mine.forEach((x) => places.add(x));
  }
  if (!places.size) return null;
  return [...places].sort().map((x) => `city.ilike.*${x}*`).concat("remote_mode.eq.remote").join(",");
}
// Columns the radar repair needs: no full metadata (egress), only the retry date.
export const RADAR_REPAIR_COLUMNS =
  "id,canonical_title,requisition_id,primary_apply_url,role_family,city,remote_mode,first_seen_at,attempted_at:metadata->description_repair->>attempted_at,reason:metadata->description_repair->>reason";
// Shape the light row like the full one radarCandidates() reads.
export function withAttempt(row) {
  const { attempted_at, reason, ...rest } = row || {};
  return { ...rest, metadata: attempted_at ? { description_repair: { attempted_at, ...(reason ? { reason } : {}) } } : {} };
}
