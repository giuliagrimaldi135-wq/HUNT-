// Daily check (used by the automatic HUNT runs): which matched offers does a
// member NOT see in the app, and why. Input: JSON from Supabase with the
// member's saved answers and matched jobs. Output: counts by reason and every
// hidden offer of a big house, so a filter that hides too much is caught by
// HUNT, not by the member (request of the user, 15/12/2026).
//   node hunt2-preview/e2e/feed-audit.mjs audit.json
// audit.json: {"prefs": {...career_preferences + avoid_role_traits}, "jobs": [{"title","company"}]}
import { readFileSync } from "node:fs";
import { hiddenReason } from "../member-preferences.mjs";

const BIG = /prada|valentino|dolce|gucci|saint laurent|bottega|balenciaga|moncler|armani|zegna|max ?mara|otb|tod'?s|burberry|loro piana|fendi|dior|louis vuitton|celine|loewe|chanel|herm[eè]s|miu miu|versace|ferragamo/i;

export function audit({ prefs = {}, jobs = [] } = {}) {
  const byReason = {}, bigHidden = [];
  for (const j of jobs) {
    const reason = hiddenReason({ canonical_title: j.title, description: j.description || "" }, j.company, prefs);
    if (!reason) continue;
    byReason[reason] = (byReason[reason] || 0) + 1;
    if (BIG.test(j.company)) bigHidden.push(j.company + " · " + j.title + " → " + reason);
  }
  const hidden = Object.values(byReason).reduce((a, b) => a + b, 0);
  return { total: jobs.length, shown: jobs.length - hidden, hidden, byReason, bigHidden };
}

if (process.argv[2]) {
  const r = audit(JSON.parse(readFileSync(process.argv[2], "utf8")));
  console.log(JSON.stringify(r, null, 1));
  // Alarm: more than half of the matches hidden is almost always a bug.
  if (r.total >= 10 && r.hidden / r.total > 0.5) { console.error("ATTENZIONE: nascoste più della metà delle offerte abbinate"); process.exitCode = 2; }
}
