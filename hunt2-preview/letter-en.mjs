// English cover letter, modelled on the letter the user showed as "perfect"
// (15/12/2026): role in the company → why this role → studies with end date;
// a paragraph on studies and projects; a paragraph on work experience with
// dates and concrete tasks; languages, thanks, "how I can support the … team".
// Only what the confirmed CV and the posting say. No AI.

const list = (v) => (Array.isArray(v) ? v : []);
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
export const joinEn = (a) => (a.length > 2 ? a.slice(0, -1).join(", ") + " and " + a[a.length - 1] : a.join(" and "));
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

export const BANNED_EN = /I am writing to express|I would love the opportunity|passionate about|results[- ]driven|proven track record|thought leader|synergy|team player|wears many hats|excited to bring|perfect fit|hit the ground running|\b(Furthermore|Moreover|In conclusion)\b|[—–]/i;

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const englishDate = (now = Date.now()) => { const d = new Date(now); return d.getDate() + " " + MONTHS_EN[d.getMonth()] + " " + d.getFullYear(); };

// "2025-11", "11/2025", "2025" → "November 2025" / "2025"; "present" → "".
export function monthYear(v) {
  const t = clean(v);
  let m = t.match(/^(\d{4})-(\d{1,2})$/) || null;
  if (m) return MONTHS_EN[Number(m[2]) - 1] + " " + m[1];
  m = t.match(/^(\d{1,2})[\/.-](\d{4})$/);
  if (m) return MONTHS_EN[Number(m[1]) - 1] + " " + m[2];
  return /^\d{4}$/.test(t) ? t : "";
}

// Is this text in English? (to pick the letter's language and to quote bullets)
export function isEnglish(text) {
  const t = " " + String(text).toLowerCase() + " ";
  const en = (t.match(/ (and|the|of|for|with|to|on|in|you|will|our|your|we|across|using|by) /g) || []).length;
  const it = (t.match(/ (e|di|del|della|dei|delle|per|con|il|la|le|gli|nel|nella|sarà|si occuperà|un|una) /g) || []).length;
  return en > it;
}

const PAST = { support: "supported", manage: "managed", enter: "entered", prepare: "prepared", analyse: "analysed", analyze: "analyzed", create: "created", develop: "developed",
  monitor: "monitored", coordinate: "coordinated", define: "defined", assist: "assisted", organise: "organised", organize: "organized", handle: "handled", keep: "kept",
  update: "updated", maintain: "maintained", conduct: "conducted", research: "researched", design: "designed", plan: "planned", build: "built", lead: "led", present: "presented",
  track: "tracked", process: "processed", run: "ran", write: "wrote", take: "took", set: "set", meet: "met", sell: "sold", make: "made", turn: "turned", review: "reviewed", collaborate: "collaborated", work: "worked", help: "helped", follow: "followed", serve: "served" };
const IRREGULAR_ING = { keeping: "kept", making: "made", leading: "led", running: "ran", building: "built", writing: "wrote", taking: "took", setting: "set", meeting: "met", selling: "sold", using: "used" };

// One English CV bullet → a clause that follows "I …": "entered client orders",
// "worked on merchandising mix and assortment". Italian bullets → null.
export function enClause(bullet) {
  let b = clean(bullet).replace(/[.;:!]+$/, "").replace(/^[-•·–]\s*/, "");
  if (b.length < 6 || b.length > 140 || !isEnglish(" " + b + " the ")) return null;
  const words = b.split(" ");
  const w = words[0].toLowerCase(), rest = words.slice(1).join(" ");
  const keepCase = (x) => (/^[A-Z]{2,}/.test(x) ? x : x.charAt(0).toLowerCase() + x.slice(1));
  if (/^i$/i.test(w)) return clean(rest);
  if (/ed$/.test(w) || Object.values(PAST).includes(w)) return w + (rest ? " " + rest : "");
  if (PAST[w]) return PAST[w] + (rest ? " " + rest : "");
  if (IRREGULAR_ING[w]) return IRREGULAR_ING[w] + (rest ? " " + rest : "");
  if (/ing$/.test(w) && w.length > 5) { const stem = w.slice(0, -3); return (/(e|ed)$/.test(stem) ? stem + "d" : stem + "ed").replace(/eed$/, "ed") + (rest ? " " + rest : ""); }
  return "worked on " + keepCase(b);
}

// "I entered client orders, kept the sample collection in order and worked on …"
export function enSentence(clauses) {
  const c = clauses.filter(Boolean);
  return c.length ? "I " + joinEn(c) + "." : "";
}

export const TOPIC_EN = { assortment: "assortment planning", sales: "sales analysis", stock: "stock management", allocation: "allocation", buying: "buying", planning: "planning",
  orders: "order management", wholesale: "the sales campaign", ecommerce: "e-commerce", collection: "collection planning", costing: "product costing", research: "market and competitor research",
  product_data: "product data", stores: "store operations" };
const SIDE_EN = { wholesale: "showroom", orders: "order management", stock: "stock", allocation: "allocation", sales: "sales analysis", ecommerce: "e-commerce", stores: "retail", buying: "buying", planning: "planning",
  assortment: "assortment", collection: "collection", costing: "costing", research: "research", product_data: "product data" };

// The first duty the posting gives the role ("you will support the team on …").
export function roleDuty(description) {
  const s = String(description || "").replace(/\s+/g, " ");
  const m = s.match(/\byou(?:'ll| will)\s+([^.;:]{15,600})/i) || s.match(/\bthe (?:role|position|candidate|successful candidate) will\s+([^.;:]{15,600})/i)
    || s.match(/\b(?:responsible for|in charge of)\s+([^.;:]{15,600})/i);
  if (!m) return "";
  // Whole clauses only, about two of them: never a sentence cut in the middle.
  const parts = clean(m[1]).split(/,\s+(?:and\s+)?/);
  const kept = [parts[0]];
  for (const part of parts.slice(1)) { if ((kept.join(", ") + ", " + part).length > 150) break; kept.push(part.replace(/^and\s+/i, "")); }
  return joinEn(kept).replace(/\byour\b/gi, "the").replace(/\byou\b/gi, "they").replace(/,?\s*(and|as well as)\s*$/i, "");
}

function bulletsOf(r) { return (list(r?.evidence).length ? list(r.evidence) : list(r?.bullets)).map(clean).filter(Boolean); }

// Bullets of a record, the ones on the wanted topics first, as English clauses.
function recordClausesEn(r, wanted, max = 3) {
  const bullets = bulletsOf(r);
  const ranked = [...bullets.filter((b) => wanted.some((t) => t.re.test(b))), ...bullets.filter((b) => !wanted.some((t) => t.re.test(b)))];
  const clauses = ranked.map(enClause).filter(Boolean).slice(0, max);
  // Actions first ("entered …, kept …"), "worked on …" last: it reads better.
  return [...clauses.filter((c) => !/^worked on /.test(c)), ...clauses.filter((c) => /^worked on /.test(c))];
}

const hasTopic = (r, wanted) => bulletsOf(r).some((b) => wanted.some((t) => t.re.test(b)));

export function studiesEn(edu, now = Date.now()) {
  if (!edu) return "";
  const program = clean(edu.program || edu.degree), school = clean(edu.school);
  if (!program && !school) return "";
  const end = clean(edu.end).toLowerCase();
  const running = /in corso|present|current|ongoing/.test(end);
  const endText = monthYear(end.replace(/^(\d{1,2})\/(\d{4})$/, "$2-$1"));
  const endMs = /^\d{1,2}\/\d{4}$/.test(end) ? Date.parse(end.split("/")[1] + "-" + end.split("/")[0].padStart(2, "0") + "-28") : /^\d{4}$/.test(end) ? Date.parse(end + "-12-31") : NaN;
  const when = running ? ", where I'm currently studying" : endText ? (endMs > now ? ", which I'll finish in " + endText : ", which I finished in " + endText) : "";
  return "my " + (program ? programEn(program) : "studies") + (school ? " at " + cleanPlace(school) : "") + when;
}

// Tools and languages written in the CV (no levels are invented).
function toolsEn(p) {
  const tools = list(p.tools).map((x) => clean(typeof x === "string" ? x : x?.name)).filter(Boolean);
  if (!tools.length) return "";
  const names = tools.map((t) => t.replace(/\s*\(.*?\)\s*/g, " ").replace(/\b(avanzato|advanced|intermedio|intermediate|base|basic|ottimo|buono)\b/gi, "").trim()).filter(Boolean).slice(0, 3);
  const advanced = tools.every((t) => /avanzat|advanced|expert|ottim/i.test(t));
  return "I work in " + joinEn(names) + (advanced ? " at an advanced level" : "") + ".";
}
const LANG_EN = { inglese: "English", english: "English", francese: "French", french: "French", spagnolo: "Spanish", spanish: "Spanish", tedesco: "German", german: "German", cinese: "Chinese", chinese: "Chinese", italiano: "Italian", italian: "Italian" };
function languagesEn(p) {
  const out = [];
  let native = "";
  for (const raw of list(p.languages)) {
    const t = clean(typeof raw === "string" ? raw : [raw?.name, raw?.language, raw?.level].filter(Boolean).join(" ")).toLowerCase();
    const key = Object.keys(LANG_EN).find((k) => t.includes(k));
    if (!key) continue;
    const name = LANG_EN[key];
    if (/madrelingua|native|mother/.test(t)) { native = native || name; continue; }
    const level = /\bc2\b|\bc1\b|fluent|fluente|advanced|avanzat|ottim/.test(t) ? "advanced" : /\bb2\b|\bb1\b|intermedi|good|buon/.test(t) ? "good" : "";
    if (!out.some((x) => x.name === name)) out.push({ name, level });
  }
  const others = out.filter((x) => x.name !== native).map((x) => (x.level ? x.level + " " : "") + x.name);
  if (native && others.length) return "I'm a native " + native + " speaker with " + joinEn(others) + ".";
  if (native) return "I'm a native " + native + " speaker.";
  return others.length ? "I speak " + joinEn(others) + "." : "";
}

import { cleanPlace } from "./letter-it.mjs?v=20261215-2";

// Italian words of a CV that would sound wrong in an English letter.
const ROLE_EN = [[/\bstagist[ae]\b/gi, "Intern"], [/\btirocinante\b/gi, "Intern"], [/\bassistente\b/gi, "Assistant"], [/\bsegretari[ao]\b/gi, "Secretary"],
  [/\bcommess[ao]\b/gi, "Sales Assistant"], [/\bcamerier[ae]\b/gi, "Waiter"], [/\bcampagna vendite\b/gi, "Sales Campaign"], [/\baddett[ao] alle vendite\b/gi, "Sales Assistant"],
  [/\bresponsabile\b/gi, "Manager"], [/\bmagazziniere\b/gi, "Warehouse Assistant"]];
export const roleEn = (r = "") => ROLE_EN.reduce((t, [re, w]) => t.replace(re, w), clean(r)).replace(/^Stage\s+/i, "").replace(/\bIntern\s+(.+)$/i, "$1 Intern");
const PROGRAM_EN = [[/^diploma triennale in\b/i, "three-year Diploma in"], [/^laurea triennale in\b/i, "Bachelor's degree in"], [/^laurea magistrale in\b/i, "Master's degree in"],
  [/^laurea in\b/i, "degree in"], [/^master in\b/i, "Master in"], [/^diploma in\b/i, "Diploma in"]];
export const programEn = (p = "") => PROGRAM_EN.reduce((t, [re, w]) => t.replace(re, w), clean(p));
// "SAINT LAURENT Stage Assistant Retail Merchandising" → "Stage Assistant Retail Merchandising".
export const roleWithoutBrand = (role = "", company = "") => {
  const r = clean(role), c = clean(company);
  return c && r.toLowerCase().startsWith(c.toLowerCase() + " ") ? r.slice(c.length + 1) : r;
};

const projectLabel = (name) => clean(name).replace(/\s*academic project$/i, "").replace(/\s*project$/i, "").replace(/^progetto\s+/i, "");

// The company's recent news, said as a fact; nothing when it cannot be said plainly.
function storyLine(story, company) {
  const t = String(story?.title || "") + " " + String(story?.summary || "");
  if (/(apre|apertura|inaugur|flagship|opens|opening|new store|boutique)/i.test(t)) return company + " is opening new stores, and the timing feels right to join.";
  if (/(collection|collezion|launch|lancia)/i.test(t)) return company + " is launching new collections, and the timing feels right to join.";
  if (/(cresc|growth|record|revenue|ricavi)/i.test(t)) return company + " is growing, and the timing feels right to join.";
  return "";
}

export function englishLetter({ job, p, person, company, role, wanted, story, contacts, availabilityEn = "", now = Date.now() }) {
  const city = String(job.city || "").split(",")[0].trim();
  const description = String(job.description || "");
  const terms = [...new Set(wanted.map((t) => { const m = t.re.exec(description); if (!m) return ""; let a = m.index, b = a + m[0].length; while (a > 0 && /[\p{L}\-]/u.test(description[a - 1])) a--; while (b < description.length && /[\p{L}\-]/u.test(description[b])) b++; return description.slice(a, b).toLowerCase(); }).filter(Boolean))].slice(0, 3);
  const duty = roleDuty(description);

  // 1. The role in the company, why this role, the studies.
  const edu = list(p.education).find((x) => x && (x.program || x.degree || x.school));
  const p1 = [
    duty ? "At " + company + ", the " + role + " will " + duty + "." : "At " + company + ", you're looking for a " + role + (city ? " in " + city : "") + ".",
    story ? storyLine(story, company) : "",
    terms.length ? "I'm applying because this role puts " + joinEn(terms) + " at its center." : "",
    edu ? "That's the work I trained for in " + studiesEn(edu, now) + "." : "",
  ].filter(Boolean).join(" ");

  // 2. Studies and projects.
  const projects = list(p.projects).filter((r) => hasTopic(r, wanted)).slice(0, 2);
  const core = wanted.find((t) => projects.some((r) => bulletsOf(r).some((b) => t.re.test(b))));
  const p2 = projects.length ? [
    core ? cap(TOPIC_EN[core.id] || core.id) + " was the core of my studies." : "",
    ...projects.map((r, i) => { const c = recordClausesEn(r, wanted); const label = projectLabel(r.name);
      return c.length ? (label ? (i ? "For a project on " : "In a project on ") + label + ", " : (i ? "In another project, " : "In a university project, ")) + enSentence(c).replace(/^I /, "I ") : ""; }),
    toolsEn(p),
  ].filter(Boolean).join(" ") : toolsEn(p);

  // 3. Work experience: the most relevant first, with dates, then the one before.
  const jobs = list(p.experience).map((r, i) => ({ r, i, rel: bulletsOf(r).filter((b) => wanted.some((t) => t.re.test(b))).length })).sort((a, b) => b.rel - a.rel || a.i - b.i);
  const main = jobs[0]?.rel ? jobs[0].r : null;
  const before = jobs.find((x) => x.r !== main)?.r || null;
  let p3 = "";
  if (main) {
    const count = (t) => bulletsOf(main).filter((b) => t.re.test(b)).length;
    const side = [...wanted].sort((a, b) => count(b) - count(a))[0];
    const from = monthYear(main.start), to = main.end === "present" ? "" : monthYear(main.end);
    const mainRole = roleEn(main.role);
    const what = mainRole ? "as " + (/^[aeiou]/i.test(mainRole) ? "an " : "a ") + mainRole + " at " + cleanPlace(main.company) : "at " + cleanPlace(main.company);
    p3 = [side ? "The " + (SIDE_EN[side.id] || side.id) + " side of the role is familiar ground." : "",
      (from && to ? "From " + from + " to " + to + ", I worked " : from ? "Since " + from + ", I've worked " : "I worked ") + what + ".",
      enSentence(recordClausesEn(main, wanted)),
      before && recordClausesEn(before, []).length ? "Before that, " + (roleEn(before.role) ? "as " + (/^[aeiou]/i.test(roleEn(before.role)) ? "an " : "a ") + roleEn(before.role) + " at " + cleanPlace(before.company) : "at " + cleanPlace(before.company)) + ", " + enSentence(recordClausesEn(before, [], 2)) : "",
    ].filter(Boolean).join(" ");
  }

  // 4. Languages, start date, thanks, next step.
  const team = [company, SIDE_EN[(wanted[0] || {}).id] ? "" : ""].join("").trim();
  const p4 = [languagesEn(p), availabilityEn, "Thank you for your time. I look forward to discussing how I can support the " + team + " team."].filter(Boolean).join(" ");

  const header = { name: person, contact: [contacts.email, contacts.phone, contacts.city].filter(Boolean).join(" | "), date: englishDate(now), recipient: "Hiring Team\n" + company };
  return { header, paragraphs: [p1, p2, p3, p4].filter(Boolean), greeting: "Dear Hiring Team,", closing: "Sincerely,\n" + person, subject: "Application for " + role + ", " + person };
}
