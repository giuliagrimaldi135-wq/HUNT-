import { localityTerms } from "./locality.mjs";
// Small, pure helpers that make the feeds personal: what is new since the last
// visit, and which fashion news concern the person's cities and brands.

// Positions first seen after the previous visit (null visit = first visit).
export function newSinceLastVisit(rows = [], lastVisitIso = null) {
  const last = Date.parse(lastVisitIso || "");
  if (!Number.isFinite(last)) return new Set();
  // A page without its own date (Zegna, Mytheresa) seen for the first time may
  // be months old: it is not called «Nuova» (17/12/2026).
  return new Set(rows.filter((r) => r?.job?.published_at && Date.parse(r.job.first_seen_at || "") > last).map((r) => String(r.job.id)));
}

export function lastVisitText(lastVisitIso, now = Date.now()) {
  const d = new Date(lastVisitIso || "");
  if (Number.isNaN(d.getTime())) return "";
  const day = 86400000, start = new Date(now); start.setHours(0, 0, 0, 0);
  const time = d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  if (d >= start) return "oggi alle " + time;
  if (d >= new Date(start - day)) return "ieri alle " + time;
  return "il " + d.toLocaleDateString("it-IT", { day: "numeric", month: "long" });
}

// Match only exact city names/known aliases; the broad Ticino area is opt-in.
const fold = (v) => " " + String(v || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim() + " ";
export const cityTerms = localityTerms;

// A city name alone is not enough: "Emily in Paris" or a museum show are not
// about working there. A city counts when the news is about a business moving
// in it (a store, an opening, an office, hiring...).
const BUSINESS = /\b(store|stores|boutique|flagship|opening|opens|opened|open|pop up|popup|launch|launches|expansion|expands|retail|showroom|headquarters|hq|office|offices|hiring|hires|jobs|appoint|appoints|appointed|acquires|acquisition|investment|market|debut|negozio|negozi|apre|apertura|inaugura|sede|assume|assunzioni|nomina|espansione|ouvre|ouverture|boutiques)\b/;

// News that mention one of the person's cities or brands (whole words only),
// each story once even when several outlets carry the same title.
// A city counts when the TITLE says a business is moving there; a brand counts
// in the title, or in the summary of a business story. `avoid` drops stories
// about a sector the person chose to avoid.
export function newsForYou(items = [], { cities = [], brands = [], avoid = () => false } = {}) {
  const places = cityTerms(cities);
  const names = [...new Set((brands || []).map((b) => fold(b).trim()).filter((b) => b.length >= 3))];
  if (!places.length && !names.length) return [];
  const seen = new Set();
  return (items || []).filter((item) => {
    const title = fold(item.title || "");
    const text = fold((item.title || "") + " " + (item.summary || ""));
    const business = BUSINESS.test(title);
    const hit = names.some((b) => title.includes(" " + b + " ") || (business && text.includes(" " + b + " ")))
      || (business && places.some((p) => text.includes(" " + p + " ")));
    if (!hit || seen.has(title) || avoid(item)) return false;
    seen.add(title);
    return true;
  });
}
