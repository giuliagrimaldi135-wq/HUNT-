// HUNT radar -> Supabase jobs (authorised by the user on 11/12/2026).
// The public radar (hunt2-preview/radar/jobs.json, official sources only) is
// mapped onto the same `jobs` rows the other scanners write, so every radar
// offer goes through the same matching, dossier and application flow.
// Pure functions only: no network, no database. Never invents a date, a city
// or a description: missing values stay null.

export const RUNNER = "hunt-radar-import-v1";
export const MAX_RADAR_AGE_HOURS = 24;     // An older file is not trusted to close jobs.
export const MAX_NEW_PER_RUN = 1500;       // Bounded work per run; the rest comes next run.

const FAMILIES = new Set([
  "Merchandising", "Buying", "Planning & Allocation", "Product Management & Development",
  "Retail & Retail Operations", "E-commerce & Digital", "Visual Merchandising",
  "Wholesale & Commercial", "CRM & Clienteling", "Marketing & Brand",
  "PR, Communications & Events", "Data & Analytics", "Supply Chain & Logistics",
  "Production & Sourcing", "HR & Talent", "Finance & Legal", "Design & Creative",
  "Technology", "Facilities & Store Development",
]);

// Radar levels -> the seniority values the matcher already understands.
const SENIORITY = {
  internship: "internship", trainee: "trainee", assistant: "assistant", junior: "junior",
  manager: "manager", senior_manager: "senior_manager", head_director: "head_director",
};

export function slugify(name) {
  return String(name || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

export function normalizedTitle(title) {
  return String(title || "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function safeUrl(raw) {
  try {
    const u = new URL(String(raw));
    if (u.protocol !== "https:" || u.username || u.password || u.href.length > 600) return null;
    return u.href;
  } catch { return null; }
}

function iso(value) {
  const ms = Date.parse(String(value || ""));
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

// Checks the downloaded radar file before anything is written.
export function validateRadar(payload, nowMs = Date.now()) {
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.jobs)) return { ok: false, reason: "not_a_radar_file" };
  const generated = Date.parse(payload.generated_at || "");
  if (!Number.isFinite(generated)) return { ok: false, reason: "no_generated_at" };
  if (generated > nowMs + 3600000) return { ok: false, reason: "generated_in_the_future" };
  if (!(payload.sources_successful >= 1)) return { ok: false, reason: "no_successful_source" };
  return { ok: true, fresh: nowMs - generated <= MAX_RADAR_AGE_HOURS * 3600000, generatedAt: new Date(generated).toISOString() };
}

// How sure HUNT is that the vacancy is open, from how the radar saw it.
export function trust(job) {
  if (job.origin === "web_search_unverified")
    return { state: "active_likely", vacancy_confidence: 60, confidence_label: "DA VERIFICARE SUL SITO" };
  if (job.origin === "official_page_found_by_search")
    return { state: "active_likely", vacancy_confidence: 75, confidence_label: "PAGINA UFFICIALE ONLINE" };
  return { state: "active_verified", vacancy_confidence: 90, confidence_label: "VERIFIED ACTIVE" };
}

// One radar job -> the columns of a `jobs` row (company_id is added by the caller).
export function jobRow(job, generatedAt) {
  const url = safeUrl(job?.url);
  const title = String(job?.title || "").replace(/\s+/g, " ").trim();
  if (!url || title.length < 4 || title.length > 200) return null;
  const level = SENIORITY[job.level] || "entry_level";
  const verified = iso(job.last_verified_at) || generatedAt;
  return {
    canonical_title: title,
    normalized_title: normalizedTitle(title),
    role_family: FAMILIES.has(job.role) ? job.role : null,
    seniority: level,
    employment_type: level === "internship" ? "internship" : "full_time",
    city: String(job.city || "").trim().slice(0, 120) || null,
    country_code: /^[A-Z]{2}$/.test(String(job.country || "")) ? job.country : null,
    primary_apply_url: url,
    published_at: iso(job.published_at),
    first_seen_at: iso(job.first_seen_at) || verified,
    last_seen_at: verified,
    last_verified_at: verified,
    ...trust(job),
    metadata: {
      discovered_by: RUNNER,
      public_ats: String(job.ats || ""),
      radar_source_key: String(job.source_key || ""),
      radar_origin: String(job.origin || ""),
      radar_brand: String(job.brand || ""),
      provider_date: job.published_at ? "posted" : "unknown",
      // The stored seniority stays "entry_level" when the title gives no level
      // (what the matcher expects); the app shows "Livello da verificare".
      level_source: SENIORITY[job.level] ? "title" : "unknown",
      source_verified_at: verified,
    },
  };
}

// Brand name -> existing company (by slug, then by name), or a company to create.
export function resolveCompany(brand, companiesBySlug, companiesByName) {
  const name = String(brand || "").trim();
  if (!name) return null;
  const slug = slugify(name);
  const found = companiesBySlug.get(slug) || companiesByName.get(name.toLowerCase());
  if (found) return { id: found.id };
  return { create: { name: name.slice(0, 120), slug, discovery_source: "hunt-radar", monitored: false,
    metadata: { created_by: RUNNER } } };
}

// Radar jobs already imported that are no longer in a FRESH radar file: closed.
export function jobsToClose(importedRows, radarUrls) {
  return importedRows.filter(r => r?.primary_apply_url && !radarUrls.has(r.primary_apply_url)).map(r => r.id);
}

// Official vacancy texts the public radar read (descriptions.json): only
// https URLs with a text of 250-12000 characters, at most `max` entries.
export function descriptionsPayload(data, max = 2000) {
  const out = {};
  if (!data || typeof data !== "object" || Array.isArray(data)) return out;
  for (const [url, text] of Object.entries(data)) {
    if (Object.keys(out).length >= max) break;
    if (!/^https:\/\//.test(url) || typeof text !== "string") continue;
    if (text.length < 250 || text.length > 12000) continue;
    out[url] = text;
  }
  return out;
}

// A read that fails with a temporary gateway problem (Cloudflare HTML page instead
// of JSON, 5xx, timeout, reset) is repeated at most twice, after 1 s and 3 s.
// Reads change nothing, so repeating them is safe; one failure among ~200 lookups
// no longer aborts the whole import (2026-12-23 02:52 UTC: "jobs_lookup_failed:
// <!DOCTYPE html>", next import 6 hours later).
export function transientReadError(error) {
  if (!error) return false;
  const text = String(error.message || error.details || error.hint || error.code || error);
  if (/^\s*<(!doctype|html)/i.test(text)) return true;
  if (/\b(5\d\d|timeout|timed out|ECONNRESET|fetch failed|network|connection (reset|closed)|upstream)\b/i.test(text)) return true;
  const status = Number(error.status || error.statusCode || 0);
  return status >= 500 && status < 600;
}

export async function readWithRetry(read, { delays = [1000, 3000], sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let result = await read();
  for (const ms of delays) {
    if (!result?.error || !transientReadError(result.error)) break;
    await sleep(ms);
    result = await read();
  }
  return result;
}
