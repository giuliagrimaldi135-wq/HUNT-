// HUNT learns from each member (user request, 15/12/2026: «tu e l'app
// imparate dall'utente che avete davanti»). Pure functions, no network.
// Signals: offers saved or applied to (positive) and offers ignored, with the
// reason the member picked (negative). The result only changes the ORDER of
// offers with the same match: nothing is hidden because of what HUNT learned.

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// Kinds of work recognised in job titles (Italian and English).
export const WORK_WORDS = [
  ["merchandising", /merchandis/], ["buying", /\bbuy(er|ing)\b|acquist/], ["planning", /planner|planning|pianific/], ["allocation", /allocat|allocaz/],
  ["stock", /\bstock\b|inventor|magazzin/], ["visual", /visual/], ["ecommerce", /e ?commerce|digital|online/], ["crm", /\bcrm\b|clienteling/],
  ["retail", /retail|store|negozi/], ["wholesale", /wholesale|showroom/], ["product", /product|prodott/], ["sourcing", /sourcing|production|produzion/],
  ["supply", /supply|logistic/], ["marketing", /marketing|brand manager|communication|comunicaz/], ["pr", /\bpr\b|press|events?|eventi/], ["design", /design|stilist/],
  ["data", /data|analyst|analis/], ["sales", /\bsales\b|vendit/],
];

export const REASONS = [["role", "Il ruolo"], ["brand", "Il brand"], ["city", "La città"], ["level", "Il livello"], ["other", "Altro"]];

function features(job = {}) {
  const title = norm(job.canonical_title || job.title);
  return {
    area: norm(job.role_family),
    brand: norm(job.company || job.companies?.name),
    city: norm(String(job.city || "").split(",")[0]),
    level: norm(job.seniority),
    // "Visual merchandiser" is visual work, not merchandising.
    words: WORK_WORDS.filter(([, re]) => re.test(title)).map(([k]) => k).filter((k, _, all) => !(k === "merchandising" && all.includes("visual"))),
  };
}

// rows: [{feedback_type, details:{reason}, jobs:{canonical_title, role_family, city, seniority, companies:{name}}}]
export function learnFromFeedback(rows = []) {
  const w = { area: {}, brand: {}, city: {}, level: {}, words: {} };
  const add = (kind, key, v) => { if (key) w[kind][key] = (w[kind][key] || 0) + v; };
  let signals = 0;
  for (const r of rows || []) {
    const job = r.jobs || r.job;
    if (!job) continue;
    const f = features(job);
    const reason = r.details?.reason || "";
    if (r.feedback_type === "apply" || r.feedback_type === "save" || r.feedback_type === "more_like_this") {
      const v = r.feedback_type === "apply" ? 1.5 : 1;
      add("area", f.area, v); add("brand", f.brand, v); add("city", f.city, 0.5); f.words.forEach((k) => add("words", k, v));
      signals++;
    } else if (r.feedback_type === "hide" || r.feedback_type === "not_interested") {
      if (reason === "role") { add("area", f.area, -1.5); f.words.forEach((k) => add("words", k, -1.5)); }
      else if (reason === "brand") add("brand", f.brand, -3);
      else if (reason === "city") add("city", f.city, -2);
      else if (reason === "level") add("level", f.level, -2);
      else { add("area", f.area, -0.3); add("brand", f.brand, -0.3); f.words.forEach((k) => add("words", k, -0.3)); }
      signals++;
    }
  }
  return { weights: w, signals };
}

// Order bonus for one offer, between -3 and +3 (0 with no signals).
export function learnedBoost(job = {}, model = null) {
  if (!model || !model.signals) return 0;
  const w = model.weights, f = features(job);
  let s = (w.area[f.area] || 0) + (w.brand[f.brand] || 0) + (w.city[f.city] || 0) + (w.level[f.level] || 0);
  const words = f.words.map((k) => w.words[k] || 0);
  if (words.length) s += words.reduce((a, b) => a + b, 0) / words.length;
  return Math.max(-3, Math.min(3, Math.round(s * 2) / 2));
}

const LEVEL_IT = { internship: "stage", trainee: "trainee", entry_level: "entry level", assistant: "assistant", junior: "junior", associate: "associate", manager: "manager" };
const WORD_IT = { merchandising: "merchandising", buying: "buying", planning: "planning", allocation: "allocazioni", stock: "stock", visual: "visual merchandising", ecommerce: "e-commerce e digital",
  crm: "CRM", retail: "retail", wholesale: "wholesale e showroom", product: "prodotto", sourcing: "produzione e sourcing", supply: "supply chain", marketing: "marketing", pr: "PR ed eventi", design: "design", data: "analisi dei dati", sales: "vendite" };

// What HUNT learned, in plain Italian, for the Profile page.
export function learnedSummary(model = null, rows = []) {
  if (!model || !model.signals) return { likes: [], dislikes: [], signals: 0 };
  const label = {};
  for (const r of rows || []) { const j = r.jobs || r.job; if (!j) continue; label["brand:" + norm(j.company || j.companies?.name)] = j.company || j.companies?.name;
    label["city:" + norm(String(j.city || "").split(",")[0])] = String(j.city || "").split(",")[0]; label["area:" + norm(j.role_family)] = j.role_family; }
  const items = [];
  for (const [kind, map] of Object.entries(model.weights)) for (const [k, v] of Object.entries(map)) {
    const name = kind === "words" ? WORD_IT[k] : kind === "level" ? LEVEL_IT[k] || k : label[kind + ":" + k];
    if (name && Math.abs(v) >= 1) items.push({ name, v });
  }
  const uniq = (a) => [...new Map(a.map((x) => [x.name.toLowerCase(), x])).values()];
  return {
    likes: uniq(items.filter((x) => x.v > 0).sort((a, b) => b.v - a.v)).slice(0, 5).map((x) => x.name),
    dislikes: uniq(items.filter((x) => x.v < 0).sort((a, b) => a.v - b.v)).slice(0, 5).map((x) => x.name),
    signals: model.signals,
  };
}
