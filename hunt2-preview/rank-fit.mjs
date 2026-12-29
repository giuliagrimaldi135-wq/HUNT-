// How well an offer fits THIS member (user, 15/12/2026: «Woman Accessories
// Collection Merchandising Assistant» was around place 100 for a merchandising
// graduate, behind roles that fit less). Pure function; it changes the order
// only. Points: the area the member chose is in the title (+2), the offer's
// area is one of theirs (+1), a first-job title for a first-job member (+1),
// activities of the posting that the member's CV also shows (+1 or +2).
import { areaKeys } from "./preview-preference-policy.mjs";
import { topicsIn } from "./cv-story.mjs?v=20261215-1";

const EARLY = ["internship", "trainee", "entry_level", "assistant", "junior"];
const FIRST_JOB = /\b(intern|internship|stage|stagista|tirocin\w*|assistant|assistente|junior|trainee|graduate|entry)\b/i;

export function cvTextOf(profile = {}) {
  const parts = [];
  for (const r of [...(profile.experience || []), ...(profile.projects || [])]) parts.push(r?.role, r?.name, ...(r?.evidence || []), ...(r?.bullets || []));
  for (const e of profile.education || []) parts.push(e?.program, e?.degree);
  return parts.filter(Boolean).join(" ");
}

export function relevanceBoost(job = {}, { roles = [], seniority = "", cvText = "" } = {}) {
  const title = String(job.canonical_title || job.title || "");
  let s = 0;
  if ((roles || []).some((r) => areaKeys[r]?.test(title))) s += 2;
  if (job.role_family && (roles || []).includes(job.role_family)) s += 1;
  if (EARLY.includes(seniority) && FIRST_JOB.test(title)) s += 1;
  if (cvText) {
    const cv = new Set(topicsIn(cvText).map((t) => t.id));
    const shared = topicsIn(title + " " + String(job.description || "").slice(0, 2500)).filter((t) => cv.has(t.id)).length;
    s += shared >= 3 ? 2 : shared >= 1 ? 1 : 0;
  }
  return s;
}

// New offers first among equally good ones (user, 16/12/2026: «sono troppo
// vecchie le offerte… non vedo niente di nuovo»). Only the posting's own date
// counts: a page without a date (Zegna, Mytheresa) seen for the first time may
// be months old, so it is never called «new». Up to 3 days +2, up to 7 +1,
// over 14 −1.
export function freshnessBoost(job = {}, now = Date.now()) {
  const t = Date.parse(job.published_at || "");
  if (!Number.isFinite(t)) return 0;
  // A future timestamp is not evidence of a newly published vacancy.
  // Keep the opportunity neutral in freshness ranking until its date arrives.
  if (!Number.isFinite(now) || t > now) return 0;
  const days = (now - t) / 86400000;
  return days <= 3 ? 2 : days <= 7 ? 1 : days > 14 ? -1 : 0;
}
