// Personal answers given at sign-up (and editable in Profilo) and how HUNT uses
// them. Pure functions: tested in tests/member-preferences.test.mjs.
//
// Saved in career_preferences:
//   employment_types: ["internship","fixed_term","permanent","apprenticeship"]
//   preferred_brands / excluded_brands: free text the person typed
//   preferences.study_status: "studying" | "recent_graduate" | "graduate"
//   preferences.available_from: "now" | "YYYY-MM" (first day of that month)
//   preferences.languages: [{name, level}]

export const CONTRACT_OPTIONS = [
  ["internship", "Stage (curricolare o extracurricolare)"],
  ["apprenticeship", "Apprendistato"],
  ["fixed_term", "Contratto a tempo determinato"],
  ["permanent", "Contratto a tempo indeterminato"],
];
export const STUDY_OPTIONS = [
  ["studying", "Sto ancora studiando", "Posso fare anche uno stage curricolare con l’università."],
  ["recent_graduate", "Ho finito gli studi da meno di 12 mesi", "Posso fare stage extracurricolari e primi contratti."],
  ["graduate", "Ho finito gli studi da più di un anno", "Cerco soprattutto contratti, anche junior."],
];
export const LANGUAGE_OPTIONS = ["Inglese", "Francese", "Spagnolo", "Tedesco", "Cinese", "Arabo", "Russo", "Portoghese", "Giapponese"];
export const LEVEL_OPTIONS = [["base", "Base"], ["intermediate", "Intermedio (B1-B2)"], ["fluent", "Fluente (C1)"], ["native", "Madrelingua"]];

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// "Gucci, Prada; Jacquemus" → ["Gucci","Prada","Jacquemus"]
export function parseBrands(text = "") {
  const seen = new Set(), out = [];
  for (const raw of String(text).split(/[,;\n]+/)) {
    const b = raw.trim().replace(/\s+/g, " ").slice(0, 60);
    if (b.length < 2 || seen.has(norm(b))) continue;
    seen.add(norm(b)); out.push(b);
  }
  return out.slice(0, 20);
}

// A brand the person typed matches a company name ("Prada" ↔ "Prada Group").
export function brandMatches(company = "", brands = []) {
  const c = " " + norm(company) + " ";
  return (brands || []).some((b) => { const n = norm(b); return n.length >= 2 && c.includes(" " + n + " "); });
}

const isInternship = (job = {}) => job.seniority === "internship" || /\b(intern|internship|stage|stagiaire|tirocin|praktik)/i.test(String(job.canonical_title || job.title || ""));
const isCurricular = (job = {}) => /curricular|curricolare|curriculare/i.test(String(job.canonical_title || job.title || "") + " " + String(job.description || "").slice(0, 4000));

// «Cosa vuoi evitare»: each answer hides the job titles that are mostly that work.
export const AVOID_RULES = {
  store_sales: /\b(sales assistant|sales associate|sales advisor|sales consultant|sales specialist|client advisor|style advisor|beauty advisor|store manager|addett[oa] (alle )?vendit|commess[oa])\b/i,
  social_content: /\b(social media|content (creator|editor|manager|specialist|producer)|community manager|influencer|copywriter|tiktok|instagram)\b/i,
  pure_commercial: /\b(sales representative|business development|account executive|area sales manager|field sales|agente di commercio)\b/i,
  backoffice_admin: /\b(back[ -]?office|administrative assistant|data entry|invoice (entry|processing)|segreteria|impiegat[oa] amministrativ)/i,
  operations_logistics: /\b(warehouse|magazzin|logistics (associate|operator|assistant)|stock (associate|controller)|inventory (associate|specialist)|picking|shipping|spedizion|operai[oa]|carrellista)/i,
  constant_customer_contact: /\b(customer (service|care|support)|client advisor|sales advisor|call center|receptionist)\b/i,
  technical_it: /\b(software|developer|engineer|devops|sviluppator|programmat|it (support|specialist|manager)|sap consultant|data engineer)\b/i,
};

export function avoidedByTraits(job = {}, traits = []) {
  const text = String(job.canonical_title || job.title || "");
  return (traits || []).some((t) => AVOID_RULES[t] && AVOID_RULES[t].test(text))
    || ((traits || []).includes("technical_it") && job.role_family === "Technology");
}

// «Che tipo di realtà ti incuriosisce di più?»: maison, big groups and big retailers.
const LARGE_HOUSES = /\b(lvmh|kering|richemont|otb|prada|1913 group|capri|tapestry|pvh|essilorluxottica|luxottica|puig|l ?oreal|estee lauder|coty|h ?m group|h ?m|inditex|zara|moncler|tod s|max ?mara|hermes|chanel|armani|dolce ?gabbana|valentino|versace|burberry|ferragamo|zegna|ralph lauren|hugo boss|gucci|louis vuitton|dior|fendi|celine|loewe|givenchy|bulgari|bvlgari|tiffany|saint laurent|balenciaga|bottega veneta|cartier|rolex|audemars piguet|miu miu|loro piana|sephora|zalando|farfetch|yoox|ynap|mytheresa|primark|uniqlo|nike|adidas|calzedonia|benetton|ovs|swatch|tommy hilfiger|calvin klein|michael kors|coach|smcp|missoni|etro|moschino|aeffe|furla|golden goose|brunello cucinelli|ermenegildo zegna|pandora|rinascente|la rinascente|luisaviaroma)\b/;

export const isLargeHouse = (company = "") => LARGE_HOUSES.test(norm(company));

// Order among equally good matches: brands the person loves first, then the
// kind of company they prefer («both» / «no_preference» change nothing).
export function rankBoost(company = "", prefs = {}) {
  let score = brandMatches(company, prefs.preferred_brands) ? 2 : 0;
  const kind = prefs.company_preference;
  if (company && (kind === "large" || kind === "independent") && isLargeHouse(company) === (kind === "large")) score += 1;
  return score;
}

// Hide what the person said they do not want. Unknown answers never hide anything.
export function allowedByPreferences(job = {}, company = "", prefs = {}) {
  if (brandMatches(company, prefs.excluded_brands)) return false;
  if (avoidedByTraits(job, prefs.avoid_role_traits)) return false;
  const status = prefs.preferences?.study_status;
  // A curricular internship needs an active university enrolment.
  if (status && status !== "studying" && isCurricular(job)) return false;
  const types = Array.isArray(prefs.employment_types) ? prefs.employment_types : [];
  const known = types.filter((t) => CONTRACT_OPTIONS.some(([k]) => k === t));
  if (known.length && !known.includes("internship") && isInternship(job)) return false;
  return true;
}

// Brands the person loves come first (same match level).
export const preferredBoost = (company = "", prefs = {}) => (brandMatches(company, prefs.preferred_brands) ? 1 : 0);

// Sentence for the letter and the email: "Posso iniziare da subito." /
// "Sono disponibile da gennaio 2027." Past months read as "da subito".
export function availabilitySentence(prefs = {}, now = Date.now()) {
  const v = String(prefs.preferences?.available_from || "");
  if (v === "now") return "Posso iniziare da subito.";
  const m = v.match(/^(\d{4})-(\d{2})$/);
  if (!m) return "";
  const when = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  const today = new Date(now);
  if (when <= new Date(today.getFullYear(), today.getMonth(), 1)) return "Posso iniziare da subito.";
  return "Sono disponibile a iniziare da " + when.toLocaleDateString("it-IT", { month: "long", year: "numeric" }) + ".";
}

// The next 12 months for the «Quando puoi iniziare?» menu.
export function startMonths(now = Date.now()) {
  const d = new Date(now), out = [];
  for (let i = 1; i <= 12; i++) {
    const m = new Date(d.getFullYear(), d.getMonth() + i, 1);
    out.push([m.getFullYear() + "-" + String(m.getMonth() + 1).padStart(2, "0"), m.toLocaleDateString("it-IT", { month: "long", year: "numeric" })]);
  }
  return out;
}

// «Quali lingue parli, oltre all'italiano?»
// 1) An offer that asks for a language the person did not declare (or declared
//    only at a basic level) goes after the others; nothing is hidden.
// 2) Declared languages fill the CV's language list for letters and emails
//    when the CV does not mention them (basic level excluded).
const LANG_WORDS = {
  Inglese: "english|inglese|anglais", Francese: "french|francese|fran[cç]ais", Spagnolo: "spanish|spagnolo|espa[nñ]ol",
  Tedesco: "german|tedesco|deutsch", Cinese: "chinese|mandarin|cinese", Arabo: "arabic|arabo", Russo: "russian|russo",
  Portoghese: "portuguese|portoghese", Giapponese: "japanese|giapponese",
};
const NEED_BEFORE = "(?:fluent|fluency in|fluently|proficien\\w*|excellent|strong|good|very good|advanced|native|business|working|perfect|ottim[ao]|buon[ao]|fluente|perfett[ao]|madrelingua|conoscenza|padronanza)";
const NEED_AFTER = "(?:speaker|speaking|is (?:a )?must|required|mandatory|fluent|native|madrelingua|fluente|obbligatori[ao]|richiest[ao]|c1|c2|b2)";
const asked = (lang, text) => {
  const w = LANG_WORDS[lang];
  return new RegExp("\\b" + NEED_BEFORE + "(?:\\s+\\w+){0,4}?\\s+(?:" + w + ")\\b", "i").test(text)
    || new RegExp("\\b(?:" + w + ")(?:\\s+(?:language|lingua|is|level|livello))?\\s+" + NEED_AFTER + "\\b", "i").test(text);
};

export function requiredLanguages(job = {}) {
  const text = String(job.canonical_title || job.title || "") + " " + String(job.description || "").slice(0, 6000);
  return Object.keys(LANG_WORDS).filter((l) => asked(l, text));
}

export function missingLanguages(job = {}, prefs = {}) {
  const declared = prefs.preferences?.languages;
  if (!Array.isArray(declared)) return []; // Question never answered: nothing is assumed.
  const ok = new Set(declared.filter((l) => l && l.level && l.level !== "base").map((l) => l.name));
  return requiredLanguages(job).filter((l) => !ok.has(l));
}

// Full order among equally good matches: loved brands, kind of company,
// then offers whose languages the person speaks.
export const orderScore = (job = {}, company = "", prefs = {}) =>
  rankBoost(company, prefs) - (missingLanguages(job, prefs).length ? 3 : 0);

const LEVEL_TEXT = { intermediate: "intermedio", fluent: "fluente (C1)", native: "madrelingua" };
export function withDeclaredLanguages(profile = {}, prefs = {}) {
  const declared = (prefs.preferences?.languages || []).filter((l) => l && LEVEL_TEXT[l.level]);
  if (!declared.length) return profile;
  const current = Array.isArray(profile?.languages) ? profile.languages : [];
  const text = JSON.stringify(current).toLowerCase();
  const extra = declared.filter((l) => !new RegExp(LANG_WORDS[l.name] || l.name, "i").test(text))
    .map((l) => l.name.toLowerCase() + " " + LEVEL_TEXT[l.level]);
  return extra.length ? { ...(profile || {}), languages: [...current, ...extra] } : profile;
}
