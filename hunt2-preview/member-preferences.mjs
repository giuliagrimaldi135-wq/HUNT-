// Personal answers given at sign-up (and editable in Profilo) and how HUNT uses
// them. Pure functions: tested in tests/member-preferences.test.mjs.
//
// Saved in career_preferences:
//   employment_types: ["internship","fixed_term","permanent","apprenticeship"]
//   preferred_brands / excluded_brands: free text the person typed
//   preferences.study_status: "studying" | "recent_graduate" | "graduate"
//   preferences.available_from: "now" | "YYYY-MM" (first day of that month)
//   preferences.languages: [{name, level}]

import {requiredLanguages as coreLanguageRequirements,documentedLanguages} from "../v2/supabase/functions/hunt-match-refresh/required-languages.mjs?v=20261221-4";

export const CONTRACT_OPTIONS = [
  ["internship", "Stage (curricolare o extracurricolare)"],
  ["apprenticeship", "Apprendistato"],
  ["fixed_term", "Contratto a tempo determinato"],
  ["permanent", "Contratto a tempo indeterminato"],
];
// «Ci sono settori in cui non vuoi lavorare?» — what the CV cannot say.
export const SECTOR_OPTIONS = [
  ["fast_fashion", "Fast fashion e grandi catene"],
  ["beauty", "Beauty, profumi e cosmetica"],
  ["jewelry_watches", "Gioielli e orologi"],
  ["sportswear", "Sportswear e outdoor"],
  ["eyewear", "Occhiali e ottica"],
  ["multibrand_online", "E-commerce multimarca e marketplace"],
];
// «Ci sono lavori che sai già di non voler fare?»
export const ROLE_AVOID_OPTIONS = [
  ["store_sales", "Vendita in negozio"],
  ["social_content", "Social media e content"],
  ["pure_commercial", "Vendita a clienti e agenti (commerciale)"],
  ["backoffice_admin", "Amministrazione e back office"],
  ["operations_logistics", "Magazzino e logistica"],
  ["constant_customer_contact", "Assistenza clienti e call center"],
  ["technical_it", "Informatica e sviluppo software"],
  ["finance_accounting", "Contabilità, finanza e controllo di gestione"],
  ["hr", "Risorse umane e selezione del personale"],
  ["events_pr", "Eventi, PR e ufficio stampa"],
  ["visual_merchandising", "Visual merchandising e allestimento vetrine"],
  ["design_creative", "Design, grafica e stile"],
  ["production_quality", "Produzione, laboratorio e controllo qualità"],
  ["travel", "Lavori con molte trasferte"],
  ["shifts_weekend", "Lavori su turni o nel weekend"],
];
// Company names (and job titles) of each sector.
export const SECTOR_RULES = {
  fast_fashion: /\b(h ?m|h and m|zara|inditex|primark|ovs|mango|uniqlo|bershka|stradivarius|pull ?bear|calzedonia|intimissimi|tezenis|benetton|terranova|piazza italia|shein|cos|arket|weekday|reserved|kiabi)\b/,
  beauty: /\b(l ?oreal|sephora|puig|estee lauder|coty|sisley|tatcha|glossier|perfumes|parfums|beaute|beauty|shiseido|kiko|douglas|rituals|fragrance|fragrances|profum\w*|cosmetic\w*|skincare|make ?up)\b/,
  jewelry_watches: /\b(rolex|audemars piguet|pandora|pomellato|damiani|vhernier|cartier|bulgari|bvlgari|tiffany|mejuri|swatch|omega|chopard|van cleef|boucheron|qeelin|dodo|jewel\w*|jewellery|jewelry|gioiell\w*|watch|watches|orolog\w*|horolog\w*)\b/,
  sportswear: /\b(on running|on ag|nike|adidas|puma|malbon|goldbergh|lululemon|new balance|colmar|hoka|asics|the north face|patagonia|sportswear|athletic)\b/,
  eyewear: /\b(essilorluxottica|luxottica|kering eyewear|safilo|marcolin|eyewear|occhial\w*|optical|ottica)\b/,
  multibrand_online: /\b(zalando|farfetch|mytheresa|yoox|ynap|net a porter|vestiaire|stockx|veepee|luisaviaroma|rent the runway|wolf badger|ssense|matchesfashion)\b/,
};

export function avoidedSector(job = {}, company = "", sectors = []) {
  const text = norm(String(company || "") + " " + String(job.company || job.brand || "") + " " + String(job.canonical_title || job.title || ""));
  return (sectors || []).some((k) => SECTOR_RULES[k] && SECTOR_RULES[k].test(text));
}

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
const isApprenticeship = (job = {}) => /\b(apprendist\w*|apprentice\w*|apprenticeship|alternance|ausbildung)\b/i.test(String(job.canonical_title || job.title || ""));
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
  finance_accounting: /\b(accounting|accountant|accounts (payable|receivable)|contabil\w*|finance|financial|controller|controlling|controllo di gestione|tax|fiscal\w*|payroll|audit\w*|treasury|tesoreria)\b/i,
  hr: /\b(hr|human resources|risorse umane|recruit\w*|talent acquisition|selezione del personale|people (partner|operations)|payroll)\b/i,
  events_pr: /\b(events?|eventi|public relations|pr (assistant|intern|coordinator|specialist|manager)|press office|ufficio stampa|celebrity|vip relations)\b/i,
  visual_merchandising: /\b(visual merchandis\w*|vetrin\w*|window (display|dresser)|allestiment\w*|store design)\b/i,
  design_creative: /\b(designer|fashion design|graphic|grafic\w*|stilist\w*|illustrat\w*|art director|creative (assistant|intern|director))\b/i,
  production_quality: /\b(quality (control|assurance)|controllo qualit\w*|production (operator|worker)|operai\w*|sart[oaie]\b|modellist\w*|cutting|taglio|cucit\w*|laboratorio|prototip\w*)\b/i,
};
// Some answers are written in the body of the posting, not in the title.
export const AVOID_DESCRIPTION_RULES = {
  travel: /\b(frequent travel|extensive travel|travel(?:l)?ing (?:up to|required|frequently)|\d{2}\s?% travel|trasferte frequenti|frequenti trasferte|disponibilit\w* (?:a|alle) trasferte)\b/i,
  shifts_weekend: /\b(weekends?|fine settimana|shift work|rotating shifts|turni|lavoro su turni|festivi|sabato e domenica)\b/i,
};

export function avoidedByTraits(job = {}, traits = []) {
  const text = String(job.canonical_title || job.title || "");
  const body = String(job.description || "").slice(0, 8000);
  return (traits || []).some((t) => (AVOID_RULES[t] && AVOID_RULES[t].test(text)) || (AVOID_DESCRIPTION_RULES[t] && AVOID_DESCRIPTION_RULES[t].test(text + " " + body)))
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

// Why an offer is hidden by the person's answers, or "" when it is shown.
// Only answers to questions that exist today can hide something (15/12/2026:
// a contract value left from a removed question hid every non-internship job).
export function hiddenReason(job = {}, company = "", prefs = {}) {
  if (brandMatches(company, prefs.excluded_brands)) return "brand da evitare";
  if (avoidedByTraits(job, prefs.avoid_role_traits)) return "lavoro da evitare";
  if (avoidedSector(job, company, prefs.preferences?.avoid_sectors)) return "settore da evitare";
  const status = prefs.preferences?.study_status;
  // A curricular internship needs an active university enrolment.
  if (status && status !== "studying" && isCurricular(job)) return "stage curricolare senza iscrizione";
  return "";
}

// Hide what the person said they do not want. Unknown answers never hide anything.
export const allowedByPreferences = (job = {}, company = "", prefs = {}) => !hiddenReason(job, company, prefs);

// Level «Cerco uno stage»: internships first, nothing hidden.
export const internshipFirst = (job = {}, seniority = "") => (seniority === "internship" && isInternship(job) ? 1 : 0);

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

// Same mandatory-language rules as the staged matcher for the four supported
// foreign languages. For the other choices, avoid optional/negated requirements
// and language alternatives instead of treating a title as a qualification.
const CORE_DISPLAY = {english:"Inglese", french:"Francese", spanish:"Spagnolo", german:"Tedesco"};
const CORE_NAMES = new Set(Object.values(CORE_DISPLAY));
const OPTIONAL_OR_NEGATED = /\b(?:preferred|preferable|desirable|nice to have|plus|advantage|not required|not mandatory|not necessary|no knowledge|facoltativ\w*|gradit\w*|preferenzial\w*|non (?:è )?(?:richiest\w*|obbligatori\w*|necessari\w*)|atout|souhaitable|optional\w*|nicht erforderlich|deseable|valorable|or|oppure|oder|ou)\b|\//i;
export function requiredLanguages(job = {}) {
  const text = String(job.description || "");
  const core = new Set(coreLanguageRequirements(text).map(key=>CORE_DISPLAY[key]).filter(Boolean));
  const clauses = text.split(/[.!?;\n\r•]+/);
  return Object.keys(LANG_WORDS).filter(l=>CORE_NAMES.has(l)?core.has(l):clauses.some(clause=>asked(l,clause)&&!OPTIONAL_OR_NEGATED.test(clause)));
}

export function missingLanguages(job = {}, prefs = {}) {
  const declared = prefs.preferences?.languages;
  if (!Array.isArray(declared)) return []; // Question never answered: nothing is assumed.
  const ok = new Set(declared.filter((l) => l && ["intermediate","fluent","native"].includes(l.level)).map((l) => l.name));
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

// Languages written in the CV, as {name, level}: «Quali lingue parli» is
// answered by the CV. No CV or no language section: undefined (nothing assumed).
export function cvLanguages(list) {
  if (!Array.isArray(list) || !list.length) return undefined;
  const out = [];
  for (const raw of list) {
    const t = typeof raw === "string" ? raw : [raw?.name, raw?.language, raw?.level].filter(Boolean).join(" ");
    const core = documentedLanguages([raw]).map(key=>CORE_DISPLAY[key]).filter(Boolean);
    const negative = /\b(?:no|without|senza|nessun\w*|non parlo|non conosco|not spoken|cannot speak|do not speak|no hablo)\b/i.test(t);
    const other = !negative && Object.keys(LANG_WORDS).find(l=>!CORE_NAMES.has(l)&&new RegExp("\\b(?:"+LANG_WORDS[l]+")\\b","i").test(t));
    // A combined entry may mention multiple languages with ambiguous levels.
    // Recognize each language without assigning one language's level to another.
    if(core.length>1){
      for(const name of core)if(!out.some(x=>x.name===name))out.push({name,level:"unknown"});
      continue;
    }
    const name = core[0] || other;
    if (!name || out.some((x) => x.name === name)) continue;
    const level = /madrelingua|native|mother/i.test(t) ? "native" : /\b(a1|a2)\b|base|basic|elementar|scolastic/i.test(t) ? "base"
      : /\b(c1|c2)\b|fluent|fluente|ottim|advanced|avanzat|proficien/i.test(t) ? "fluent"
      : /\b(b1|b2)\b|intermedi\w*|buon[ao]|good command/i.test(t) ? "intermediate" : "unknown";
    out.push({ name, level });
  }
  return out.length ? out : undefined;
}

// «Sei ancora iscritta/o?» answered by the CV: the end of each study written
// in the CV ("09/2023 - 07/2026", "2024 – in corso", "expected 2027").
// "studying" if one is still running, "not_studying" if all ended, else undefined.
export function cvStudyStatus(education, now = Date.now()) {
  if (!Array.isArray(education) || !education.length) return undefined;
  const today = new Date(now);
  const ym = today.getFullYear() * 100 + today.getMonth() + 1;
  let known = 0, running = false;
  for (const e of education) {
    const end = String(e?.end || "").trim().toLowerCase();
    if (!end) continue;
    known++;
    if (/in corso|present|presente|oggi|current|ongoing|attual/.test(end)) { running = true; continue; }
    const m = end.match(/(?:(\d{1,2})[\/.-])?(\d{4})/);
    if (!m) { known--; continue; }
    const when = Number(m[2]) * 100 + (m[1] ? Number(m[1]) : 12);
    if (when >= ym) running = true;
  }
  if (running) return "studying";
  return known ? "not_studying" : undefined;
}
