// Small, pure helpers that make the feeds personal: what is new since the last
// visit, and which fashion news concern the person's cities and brands.

// Positions first seen after the previous visit (null visit = first visit).
export function newSinceLastVisit(rows = [], lastVisitIso = null) {
  const last = Date.parse(lastVisitIso || "");
  if (!Number.isFinite(last)) return new Set();
  return new Set(rows.filter((r) => Date.parse(r?.job?.first_seen_at || "") > last).map((r) => String(r.job.id)));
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

// Italian and English names of the same city.
const CITY_ALIASES = {
  milano: ["milano", "milan"], roma: ["roma", "rome"], parigi: ["parigi", "paris"], londra: ["londra", "london"],
  firenze: ["firenze", "florence"], venezia: ["venezia", "venice"], napoli: ["napoli", "naples"], torino: ["torino", "turin"],
  ginevra: ["ginevra", "geneva", "genève"], zurigo: ["zurigo", "zurich", "zürich"], lugano: ["lugano"],
  "new york": ["new york", "nyc"], monaco: ["monaco"], madrid: ["madrid"], amsterdam: ["amsterdam"], berlino: ["berlino", "berlin"],
};
const fold = (v) => " " + String(v || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim() + " ";

export function cityTerms(cities = []) {
  const out = new Set();
  for (const c of cities || []) {
    const key = fold(c).trim();
    if (key.length < 3) continue;
    for (const t of CITY_ALIASES[key] || [key]) out.add(fold(t).trim());
  }
  return [...out];
}

// News that mention one of the person's cities or brands (whole words only).
export function newsForYou(items = [], { cities = [], brands = [] } = {}) {
  const places = cityTerms(cities);
  const names = [...new Set((brands || []).map((b) => fold(b).trim()).filter((b) => b.length >= 3))];
  if (!places.length && !names.length) return [];
  return (items || []).filter((item) => {
    const text = fold((item.title || "") + " " + (item.summary || ""));
    return places.some((p) => text.includes(" " + p + " ")) || names.some((b) => text.includes(" " + b + " "));
  });
}
