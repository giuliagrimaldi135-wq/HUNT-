// Shared "CV → Italian sentences" helpers for the cover letter and the email to
// brands. Deterministic (no AI): every sentence is built only from what the
// confirmed CV says — the person's own bullet points when written in Italian,
// a fixed Italian phrase when the CV is in English — so two different CVs give
// two different texts. Gender-neutral wording (only "avere" past tenses).

import {dateStatus,monthYearLabel} from "./letter-dates.mjs?v=20261222-1";

const list = (v) => (Array.isArray(v) ? v : []);
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
export const joinIt = (a) => (a.length > 1 ? a.slice(0, -1).join(", ") + " e " + a[a.length - 1] : a[0] || "");
export const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

// Professional topics: how to recognise them (IT/EN) and how to say them in Italian.
export const TOPICS = [
  { id: "assortment", re: /assortment|assortiment|product mix|mix di prodotto|merchandising mix|range planning|selezione (?:di |dei )?prodott/i, it: "l’assortimento" },
  { id: "sales", re: /sell[\s-]?in|sell[\s-]?out|sell[\s-]?through|sales (?:analysis|report|data|performance)|analisi (?:delle |dei dati di )?vendit|report(?:istica)? (?:di |delle )?vendit|best[\s-]?seller|slow[\s-]?mover|\bkpi\b/i, it: "l’analisi delle vendite" },
  { id: "stock", re: /\bstock\b|inventory|inventar|giacenz|riassortiment|replenishment/i, it: "la gestione dello stock" },
  { id: "allocation", re: /allocation|allocazion/i, it: "le allocazioni" },
  { id: "buying", re: /buying|buyer|open[\s-]?to[\s-]?buy|\botb\b|acquist/i, it: "la pianificazione degli acquisti" },
  { id: "planning", re: /forecast|demand planning|\bplanning\b|pianificazion|previsioni/i, it: "la pianificazione" },
  { id: "orders", re: /order (?:entry|processing|management)|entered orders|inseriment[oa] (?:degli )?ordini|gestione (?:degli )?ordini|raccolta ordini|taking orders/i, it: "la gestione degli ordini" },
  { id: "wholesale", re: /wholesale|showroom|sales campaign|campagna vendit/i, it: "la campagna vendite in showroom" },
  { id: "ecommerce", re: /e-?commerce|e[\s-]?shop|online|digital merchandis/i, it: "le vendite online" },
  { id: "collection", re: /capsule|collection (?:planning|development|plan)|line[\s-]?(?:list|sheet)|sviluppo collezion|pianificazione (?:della )?collezion/i, it: "la pianificazione delle collezioni" },
  { id: "costing", re: /costing|cost analysis|analisi dei costi|costi di prodotto/i, it: "l’analisi dei costi di prodotto" },
  { id: "research", re: /competitor|market (?:analysis|research)|benchmark|analisi (?:dei )?competitor|ricerca di mercato|concorren/i, it: "l’analisi della concorrenza" },
  { id: "product_data", re: /product cod|codici prodotto|product data|dati prodotto|anagrafic/i, it: "i dati prodotto" },
  { id: "stores", re: /store operations|rete (?:dei |di )?negozi|retail operations|visual merchandising|boutique/i, it: "il coordinamento dei negozi" },
];
export const topicsIn = (text) => TOPICS.filter((t) => t.re.test(String(text || "")));

// Is this bullet written in Italian (so we can quote the person's own words)?
function italian(text) {
  const t = " " + String(text).toLowerCase() + " ";
  const it = (t.match(/ (e|di|del|della|dei|delle|degli|per|con|il|la|le|gli|lo|nel|nella|sul|sulla|al|alla|alle|ai|un|una) |zione |zioni |mento |menti |ità /g) || []).length;
  const en = (t.match(/ (and|the|of|for|with|to|on|in|across|using|by) |ing |ed /g) || []).length;
  return it > en || (it === en && /[àèéìòù]|zione|mento|analisi|gestione/.test(t));
}

// Italian article for a noun phrase ("analisi sell-out" → "l’analisi sell-out").
export function withArticle(phrase) {
  const p = clean(phrase);
  const w = (p.split(/[\s,]/)[0] || "").toLowerCase();
  if (!w) return p;
  if (/^(il|lo|la|i|gli|le|l[’'])\b/.test(w)) return p;
  const plural = /[i]$/.test(w) && !/si$/.test(w) ? "m" : /(?:che|ghe|ite|ate|ute|ane|ine|ette|elle)$/.test(w) ? "f" : "";
  const vowel = /^[aeiouàèéìòù]/.test(w), lo = /^(s[^aeiou]|z|gn|ps|x|y)/.test(w);
  if (plural === "m") return (vowel || lo ? "gli " : "i ") + p;
  if (plural === "f") return "le " + p;
  if (vowel) return "l’" + p;
  const fem = /(a|zione|sione|ione|tà|tù|si|ice)$/.test(w);
  return (fem ? "la " : lo ? "lo " : "il ") + p;
}

// One bullet → a piece of sentence that follows "ho …": "seguito l’analisi …" or
// "gestito l’inventario …" (bullets that already start with a past participle).
export function bulletClause(bullet) {
  let b = clean(bullet).replace(/[.;:!]+$/, "").replace(/^[-•·–]\s*/, "");
  if (b.length < 6 || b.length > 95) return null;
  const first = b.split(" ")[0];
  if (/^(ho|abbiamo)$/i.test(first)) b = b.slice(first.length + 1);
  const lower = /^[A-ZÀ-Ý][a-zà-ÿ]/.test(b) ? b.charAt(0).toLowerCase() + b.slice(1) : b;
  if (/^[a-zà-ÿ]+(ato|ito|uto|olto|eso|otto|atto|ritto)$/i.test(lower.split(" ")[0])) return { verb: true, text: lower };
  return { verb: false, text: withArticle(lower) };
}

// Join clauses: nouns share one "ho seguito", participles keep their own "ho".
export function activitiesSentence(clauses) {
  const nouns = clauses.filter((c) => !c.verb).map((c) => c.text);
  const verbs = clauses.filter((c) => c.verb).map((c) => "ho " + c.text);
  const parts = [...(nouns.length ? ["ho seguito " + joinIt(nouns)] : []), ...verbs];
  return parts.length > 1 ? parts.slice(0, -1).join(", ") + " e " + parts[parts.length - 1] : parts[0] || "";
}

const bulletsOf = (r) => list(r?.evidence).length ? list(r.evidence) : list(r?.bullets);

// What a CV record (experience or project) says about the wanted topics.
// Returns the clauses to write, in the person's own words where possible.
export function recordClauses(record, wanted = [], max = 2) {
  const bullets = bulletsOf(record).map(clean).filter(Boolean);
  const wantedRe = wanted.length ? wanted : TOPICS;
  const relevant = bullets.filter((b) => wantedRe.some((t) => t.re.test(b)));
  const out = [], seen = new Set();
  for (const b of relevant) {
    if (out.length >= max) break;
    const topics = wantedRe.filter((t) => t.re.test(b));
    const c = italian(b) ? bulletClause(b) : null;
    if (c) { out.push(c); topics.forEach((t) => seen.add(t.id)); continue; }
    // English bullet: every topic it names, in Italian ("la gestione dello stock e le allocazioni").
    // Specific topics first; "planning" is dropped when a more precise one is there.
    const GENERIC = ["planning", "sales"];
    let fresh = topics.filter((t) => !seen.has(t.id));
    if (fresh.some((t) => !GENERIC.includes(t.id))) fresh = fresh.filter((t) => t.id !== "planning");
    fresh = fresh.sort((a, b) => GENERIC.includes(a.id) - GENERIC.includes(b.id));
    for (const t of fresh) { if (out.length >= max) break; seen.add(t.id); out.push({ verb: false, text: t.it }); }
  }
  return { clauses: out, matched: relevant.length };
}

// The most relevant experience and project for the wanted topics.
export function bestRecords(profile, wanted = []) {
  const p = profile || {};
  const rank = (records) => list(records)
    .map((r, i) => ({ r, i, ...recordClauses(r, wanted) }))
    .filter((x) => x.clauses.length)
    .sort((a, b) => b.matched - a.matched || a.i - b.i)[0] || null;
  return { experience: rank(p.experience), project: rank(p.projects) };
}

// "Come Merchandising Intern presso Brand ho seguito …"
export function experienceSentence(exp) {
  if (!exp) return "";
  const company = clean(exp.r.company), role = clean(exp.r.role);
  const who = role && company ? "Come " + role + " presso " + company : company ? "Presso " + company : role ? "Come " + role : "Nella mia esperienza";
  return who + " " + activitiesSentence(exp.clauses);
}

// "Nei miei progetti universitari ho lavorato su …" (first person, no project titles).
export function projectSentence(project, also = false) {
  if (!project) return "";
  const nouns = project.clauses.filter((c) => !c.verb).map((c) => c.text);
  const verbs = project.clauses.filter((c) => c.verb).map((c) => "ho " + c.text);
  const su = (x) => x.replace(/^l[’']/, "sull’").replace(/^la /, "sulla ").replace(/^il /, "sul ").replace(/^lo /, "sullo ").replace(/^i /, "sui ").replace(/^gli /, "sugli ").replace(/^le /, "sulle ");
  const parts = [...(nouns.length ? ["ho lavorato " + (also ? "anche " : "") + joinIt(nouns.map(su))] : []), ...verbs];
  return "Nei miei progetti universitari " + (parts.length > 1 ? parts.slice(0, -1).join(", ") + " e " + parts[parts.length - 1] : parts[0]);
}

// "Ho conseguito la laurea in … presso …"
export function studySentence(profile, now=Date.now()) {
  const edu = list(profile?.education).find((x) => x && (x.program || x.degree || x.school));
  if (!edu) return "";
  const course = clean(edu.program || edu.degree), school = clean(edu.school);
  const where = /^(università|universita|politecnico|istituto|accademia|scuola|liceo|ied\\b|domus)/i.test(school) ? withArticle(school) : school;
  const place = school ? " presso " + where : "";
  const status=dateStatus(edu.end,now), label=monthYearLabel(edu.end);
  const titled=/^(laurea|master|diploma|bachelor|corso|msc|ba)\b/i.test(course);
  const titleArt=/^laurea\b/i.test(course)?"la ":"il ";
  const subject=course?(titled?titleArt+course.charAt(0).toLowerCase()+course.slice(1):"il percorso in "+course):"il mio percorso di studi";
  const neutralSubject=course?subject:"la formazione";
  if(status==="ongoing")return "Sto frequentando "+subject+place;
  if(status==="past")return "Ho seguito "+subject+place+", che ho concluso "+(cvPeriodIsYear(edu.end)?"nel ":"a ")+label;
  if(status==="future"||status==="current_period")return "Il mio percorso di studi comprende "+neutralSubject+place+", con termine "+(status==="future"?"previsto ":"indicato ")+(cvPeriodIsYear(edu.end)?"nel ":"a ")+label;
  // A named qualification or institution alone does not establish that it was awarded.
  return "Il mio percorso di studi comprende "+neutralSubject+place;
}
const cvPeriodIsYear=value=>/^\\d{4}$/.test(clean(value));

// Tools and languages written in the CV, optionally only those the vacancy asks for.
const TOOL_RE = [["Excel", /excel/i], ["PowerPoint", /power\s?point/i], ["SAP", /\bsap\b/i], ["Power BI", /power\s?bi/i], ["Tableau", /tableau/i], ["Google Sheets", /google sheets/i], ["Photoshop", /photoshop/i], ["Illustrator", /illustrator/i]];
const LEVEL_IT = (s) => (/avanzat|advanced|expert|ottim/i.test(s) ? "avanzato" : /intermedi|intermediate|buon/i.test(s) ? "intermedio" : "");
const LANGS = [["inglese", /ingles|english/i], ["francese", /frances|french/i], ["spagnolo", /spagnol|spanish/i], ["tedesco", /tedesc|german/i], ["cinese", /cines|chinese|mandarin/i]];
export function skillsSentence(profile, vacancy = "") {
  const p = profile || {}, v = String(vacancy || "");
  const asText = (x) => clean(typeof x === "string" ? x : [x?.name, x?.language, x?.level].filter(Boolean).join(" "));
  const tools = list(p.tools).map(asText);
  const langs = list(p.languages).map(asText);
  const toolBits = [], langBits = [];
  for (const [name, re] of TOOL_RE) {
    const t = tools.find((x) => re.test(x));
    if (!t || (v && !re.test(v))) continue;
    const lvl = LEVEL_IT(t);
    toolBits.push(name + (lvl ? " a livello " + lvl : ""));
  }
  for (const [name, re] of LANGS) {
    const l = langs.find((x) => re.test(x));
    if (!l || /madrelingua|native|mother/i.test(l) || (v && !re.test(v))) continue;
    const cefr = (l.match(/\b[ABC][12]\b/i) || [""])[0].toUpperCase();
    const lvl = cefr ? "a livello " + cefr : /fluent|fluente|ottim|advanced|avanzat/i.test(l) ? "fluente" : /buon|good|intermedi/i.test(l) ? "bene" : "";
    langBits.push(name + (lvl ? " " + lvl : ""));
  }
  const parts = [];
  if (toolBits.length) parts.push("uso " + joinIt(toolBits.slice(0, 2)));
  if (langBits.length) parts.push("parlo " + joinIt(langBits.slice(0, 2)));
  return { text: parts.join(" e "), count: toolBits.length + langBits.length };
}

// The professional area of a job title or brand lead, said in Italian.
export function areaOf(text = "") {
  const t = String(text);
  return /buying|buyer/i.test(t) ? "buying" : /planning|allocation|planner/i.test(t) ? "planning" : /merchandis/i.test(t) ? "merchandising" :
    /e-?commerce|digital|online/i.test(t) ? "e-commerce" : /wholesale|showroom|sales/i.test(t) ? "commerciale" : /supply|logistic|sourcing|production|produzione/i.test(t) ? "supply chain" :
    /retail|store/i.test(t) ? "retail" : "";
}
