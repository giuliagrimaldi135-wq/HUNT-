// Cover letter for the dossier, written in the browser from the chosen CV and
// the vacancy text: only confirmed CV experiences, projects, studies, tools and
// languages that match what the vacancy asks; nothing is invented. When that
// evidence is missing, it says why instead of writing.
import { englishLetter, isEnglish, BANNED_EN } from "./letter-en.mjs?v=20261215-1";
import { topicsIn, bestRecords, recordClauses, bulletClause, activitiesSentence, studySentence, experienceSentence, projectSentence, skillsSentence, areaOf, joinIt, capital } from "./cv-story.mjs?v=20261215-1";

// Same rules as vacancyHighlights() in hunt-application-dossier/index.ts.
const RULES = [
  [/assortment|assortimento|assortimenti|product mix|range planning|selezione prodotto|selezione dei prodotti/i, "assortment and product selection", "selezione di prodotto e assortimento"],
  [/sell[\s-]?in|sell[\s-]?out|sell[\s-]?through|sales analysis|sales reporting|analisi vendite|analisi delle vendite|best[\s-]?seller|slow[\s-]?mover|performance|kpi|report(?:ing)?/i, "commercial performance and sell-through analysis", "analisi vendite e performance"],
  [/stock|inventory|inventario|giacenz|allocation|allocazione|copertura prodotto/i, "inventory management and allocation", "gestione stock e allocazione"],
  [/buying|buyer|open[\s-]?to[\s-]?buy|budget.*acquist|fornitor|supplier|vendor/i, "buying and budget decisions", "buying e gestione dei budget"],
  [/showroom|wholesale|order (management|entry|process)|gestione ordini|inserimento ordini|campagna vendite/i, "wholesale and order management", "gestione ordini e processi wholesale"],
  [/ecommerce|e-commerce|online|digital merchandising|e[\s-]?shop/i, "digital merchandise performance", "assortimento e performance online"],
  [/store operations|store network|boutique|outlet|rete (dei )?negozi|rete (di )?boutique|aperture stagionali|procedure retail|retail operations/i, "store network coordination", "coordinamento operativo della rete retail"],
  [/forecast|demand planning|planning|financial plan|pianificazion|previsioni|stock planning/i, "planning and forecasting", "pianificazione e forecasting"],
  [/competitor|benchmark|concorren|ricerca (di )?mercato|market research|pricing research|ricerca (su|dei?) concorrenti/i, "competitive and product research", "analisi competitor e prodotto"],
  [/collection plan|collection database|line lists?|sample files?|sample management|sviluppo collezion|collezion/i, "collection and line-list management", "pianificazione collezione e strumenti prodotto"],
  [/product cod|codici prodotto|product data|dati prodotto|attributi prodotto/i, "product-data accuracy", "qualità e gestione dei dati prodotto"],
];
export function vacancyHighlights(text = "") {
  const out = [];
  for (const [re, en, it] of RULES) if (re.test(String(text))) out.push([en, it]);
  return out.slice(0, 3);
}

const confirmed = (cv) => Boolean(cv?.parsed_profile?.profile_confirmed_by_user || cv?.parsed_profile?.profile_verified_from_user_history);
const list = (v) => (Array.isArray(v) ? v : []);

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const BUSINESS_NEWS = /(open|apre|apertura|inaugur|flagship|store|negoz|boutique|launch|lancia|collection|collezion|growth|cresc|ricavi|revenue|results|risultat|expan|espansion|acquis|investe|partnership|collabora|nomina|appoint|ceo|director)/i;

// The company's most recent business news (last 75 days), if any.
export function pickCompanyNews(news = [], now = Date.now()) {
  return (news || [])
    .filter((n) => n && n.title && n.date && now - Date.parse(n.date) <= 75 * 86400000 && now >= Date.parse(n.date) - 86400000 && BUSINESS_NEWS.test(n.title + " " + (n.summary || "")))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0] || null;
}

// Rules taken from the prompt the user chose (15/12/2026), applied without AI:
// nothing invented; opening with a real detail of the posting or of the company;
// up to 3 activities of the posting in its own words, linked to the CV; the CV's
// own numbers when written in Italian; a confident close; under 300 words;
// no long dashes and no stock phrases; header with name, email, phone and city
// taken from the CV (a missing detail is left out, never a placeholder).
export const BANNED = /vi scrivo per|esprimere il mio interesse|appassionat[oaie]|team player|orientat[oaie] ai risultati|comprovat[oaie] esperienza|perfett[oaie] per (questo|il) ruolo|sarebbe un onore|mettermi in gioco|opportunità unica|fin da subito operativ|[—–]/i;

const CITIES = ["Milano", "Roma", "Torino", "Firenze", "Bologna", "Napoli", "Venezia", "Verona", "Padova", "Bergamo", "Brescia", "Genova", "Bari", "Palermo", "Treviso", "Vicenza", "Como", "Monza", "Lugano", "Parigi", "Paris", "Londra", "London", "Milan", "Rome", "Florence"];
const CITY_IT = { Milan: "Milano", Rome: "Roma", Florence: "Firenze", Paris: "Parigi", London: "Londra" };

// Email, phone and city written at the top of the CV (first 15 lines).
export function cvContacts(raw = "", accountEmail = "") {
  const top = String(raw || "").split(/\r?\n/).slice(0, 15).join("\n");
  const email = (top.match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [])[0] || String(accountEmail || "").trim();
  const phone = ((top.match(/(?:\+\d{1,3}[\s.]?)?(?:\d[\s.]?){8,12}\d/) || [])[0] || "").replace(/\s+/g, " ").trim();
  const city = CITIES.find((c) => new RegExp("\\b" + c + "\\b", "i").test(top)) || "";
  const province = city ? (top.match(new RegExp("\\b" + city + "\\s*\\(([A-Z]{2})\\)", "i")) || [])[1] : "";
  return { email, phone: phone.replace(/[\s.]/g, "").length >= 9 ? phone : "", city: (CITY_IT[city] || city) + (province ? " (" + province.toUpperCase() + ")" : "") };
}

const MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export const italianDate = (now = Date.now()) => { const d = new Date(now); return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear(); };

// Results with numbers, written in Italian in the CV, quoted as they are.
function cvNumbers(p) {
  const lines = [...list(p.experience), ...list(p.projects)].flatMap((x) => [...list(x.evidence), ...list(x.bullets)]).map(clean);
  const it = /\b(ho|abbiamo|gestit|analisi|vendit|negoz|clienti|aument|ridott|riduzione|crescit|ordini|fatturato|del|della|dei|delle|per|con)\b/i;
  return [...new Set(lines.filter((l) => /\d/.test(l) && /(\d\s?%|€|\d{2,}|\b\d+\s?(negozi|clienti|ordini|referenze|sku|prodotti|persone|brand|mercati))/i.test(l) && it.test(l)))].slice(0, 2);
}

// The posting's own word around a match ("assortiment" → "assortimento").
function wordAt(text, re) {
  const m = re.exec(String(text));
  if (!m) return "";
  const t = String(text);
  let a = m.index, b = m.index + m[0].length;
  while (a > 0 && /[\p{L}\-]/u.test(t[a - 1])) a--;
  while (b < t.length && /[\p{L}\-]/u.test(t[b])) b++;
  return t.slice(a, b).toLowerCase();
}

const words = (t) => String(t).split(/\s+/).filter(Boolean).length;
const lower1 = (t) => t.charAt(0).toLowerCase() + t.slice(1);

// Returns {text, subject, evidence, news, header, file} or {reason} (an honest Italian sentence).
// The text is a solid base built only from the confirmed CV and the vacancy:
// the person can then edit it. No AI.
export function prepareCoverLetter({ job = {}, cv = null, name = "", news = [], now = Date.now(), availability = "", email = "" } = {}) {
  const company = String(job.companies?.name || job.company || "").trim();
  const role = String(job.canonical_title || "").trim();
  const person = String(name || "").trim();
  if (!cv) return { reason: "Carica un CV dal Profilo: la lettera nasce dalle tue esperienze reali." };
  if (!confirmed(cv)) return { reason: "Conferma prima esperienze e progetti di questo CV nel Profilo: HUNT non scrive competenze non verificate.", needsVerification: true };
  if (!person) return { reason: "Aggiungi nome e cognome nel Profilo per firmare la lettera." };
  const description = String(job.description || "");
  if (description.trim().length < 250) return { reason: "L’annuncio disponibile è troppo breve: senza le attività del ruolo la lettera sarebbe generica. Leggi l’annuncio originale." };
  const wanted = topicsIn(description);
  if (!wanted.length || !vacancyHighlights(description).length) return { reason: "Nell’annuncio non ho trovato attività abbastanza precise da collegare al tuo CV: una lettera ora sarebbe generica." };
  const p = cv.parsed_profile || {};
  const { experience, project } = bestRecords(p, wanted);
  if (!experience && !project) return { reason: "Nel CV scelto non ci sono esperienze o progetti collegati alle attività di questo annuncio. Prova un altro CV o aggiungi le esperienze pertinenti nel Profilo." };

  const contactsAll = cvContacts(p.raw_text, email);
  const lastName = person.split(/\s+/).slice(-1)[0] || person;
  const fileName = ("Lettera di presentazione " + company + " " + lastName).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() + ".docx";
  // The letter is written in the language of the posting.
  if (isEnglish(description)) {
    const storyEn = pickCompanyNews(news, now);
    const availabilityEn = /subito/i.test(availability) ? "I can start right away." : (availability.match(/da ([a-zà-ù]+ \d{4})/i) ? "I'm available from " + englishMonth(availability.match(/da ([a-zà-ù]+ \d{4})/i)[1]) + "." : "");
    const en = englishLetter({ job, p, person, company, role, wanted, story: storyEn, contacts: contactsAll, availabilityEn, now });
    const build = (paras) => [en.header.name + (en.header.contact ? "\n" + en.header.contact : ""), en.header.date, en.header.recipient, en.greeting, ...paras, en.closing].join("\n\n");
    let paras = en.paragraphs, textEn = build(paras);
    while (words(textEn) > 300 && paras.length > 2) { paras = paras.filter((_, i) => i !== 1); textEn = build(paras); }
    textEn = textEn.replace(/\s*[—–]\s*/g, ", ");
    const evidenceEn = [...list(p.experience), ...list(p.projects)].flatMap((r) => (list(r.evidence).length ? r.evidence : list(r.bullets)).slice(0, 3).map((value) => ({ origin: clean(r.company || r.name || r.role), value })));
    return { text: textEn, subject: en.subject, evidence: evidenceEn, news: storyEn, header: en.header, file: fileName.replace(/^Lettera di presentazione/, "Cover letter"), lang: "en" };
  }

  const cvText = [experience, project].filter(Boolean).flatMap((x) => list(x.r.evidence).length ? x.r.evidence : list(x.r.bullets)).join(" ");
  const coveredTopics = wanted.filter((t) => t.re.test(cvText));
  const covered = coveredTopics.map((t) => t.it).slice(0, 2);
  // The posting's own words for up to 3 activities, covered ones first.
  const terms = [...new Set([...coveredTopics, ...wanted].map((t) => wordAt(description, t.re)).filter(Boolean))].slice(0, 3);
  const city = String(job.city || "").split(",")[0].trim();
  const story = pickCompanyNews(news, now);
  const moment = story ? (/(apre|apertura|inaugur|flagship|negoz|boutique|opens|opening)/i.test(story.title) ? company + " sta aprendo nuovi spazi"
    : /(cresc|growth|record|aumento|rialzo)/i.test(story.title + " " + (story.summary || "")) ? company + " sta vivendo una fase di crescita"
    : /(collection|collezion|launch|lancia)/i.test(story.title) ? company + " sta lanciando nuove collezioni"
    : /(acquis|investe|partnership|collabora)/i.test(story.title) ? company + " sta avviando nuovi progetti" : "") : "";

  // 1. Hook: a real detail of the company (recent news) or of the posting.
  const where = city ? " a " + city : "";
  const hook = (moment ? capital(moment) + " e ho visto che cercate una persona per il ruolo di " + role + where + "."
    : "Ho letto il vostro annuncio per il ruolo di " + role + where + ".")
    + (terms.length ? " Parlate di " + joinIt(terms) + "." : "");

  // Same layout as the English letter the user chose: why this role and the
  // studies; the studies and projects; the work experience with dates; close.
  const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
  const meseAnno = (v) => { const t = clean(v); let m = t.match(/^(\d{4})-(\d{1,2})$/); if (m) return MESI[Number(m[2]) - 1] + " " + m[1]; m = t.match(/^(\d{1,2})[\/.-](\d{4})$/); if (m) return MESI[Number(m[1]) - 1] + " " + m[2]; return /^\d{4}$/.test(t) ? t : ""; };
  const edu = list(p.education).find((x) => x && (x.program || x.degree || x.school));
  const eduEnd = clean(edu?.end).toLowerCase();
  const eduEndMs = /^\d{1,2}\/\d{4}$/.test(eduEnd) ? Date.parse(eduEnd.split("/")[1] + "-" + eduEnd.split("/")[0].padStart(2, "0") + "-28") : /^\d{4}$/.test(eduEnd) ? Date.parse(eduEnd + "-12-31") : NaN;
  const studyEnd = /in corso|present|current/.test(eduEnd) ? ", che sto ancora frequentando" : meseAnno(eduEnd) ? (eduEndMs > now ? ", che concluderò a " : ", che ho concluso a ") + meseAnno(eduEnd) : "";
  const study = studySentence(p);
  const p1 = [hook, covered.length ? "Mi candido perché al centro di questo ruolo ci sono " + joinIt(covered) + ": è il lavoro su cui si è concentrato il mio percorso." : "", study ? study + studyEnd + "." : ""].filter(Boolean).join(" ");

  const label = project ? clean(project.r.name).replace(/\s*academic project$/i, "").replace(/\s*project$/i, "").replace(/^progetto\s+/i, "") : "";
  const projectText = project ? projectSentence(project, false).replace(/^Nei miei progetti universitari/, label ? "In un progetto universitario su " + label : "In un progetto universitario") + "." : "";
  const coreTopic = project ? wanted.find((t) => (list(project.r.evidence).length ? project.r.evidence : list(project.r.bullets)).some((b) => t.re.test(b))) : null;
  const p2 = [coreTopic && projectText ? capital(coreTopic.it) + " è stato il centro dei miei studi." : "", projectText].filter(Boolean).join(" ");

  const numbers = cvNumbers(p);
  const asSentence = (x) => { const t = lower1(x).replace(/[.;]+$/, ""); return /^(gestit|analizzat|supportat|coordinat|creat|sviluppat|aumentat|ridott|realizzat|seguit|preparat|curat|organizzat|lanciat|portat|ottenut)/i.test(t) ? "ho " + t : t; };
  const results = numbers.length ? "In numeri: " + numbers.map(asSentence).join("; ") + "." : "";
  let p3 = "";
  if (experience) {
    const from = meseAnno(experience.r.start), to = experience.r.end === "present" ? "" : meseAnno(experience.r.end);
    let sent = experienceSentence(experience);
    if (from) sent = (to ? "Da " + from + " a " + to : "Da " + from) + ", " + sent.charAt(0).toLowerCase() + sent.slice(1).replace(/ ho /, ", ho ");
    const others = list(p.experience).filter((r) => r !== experience.r);
    // The job before: its own Italian bullets, whatever the topic.
    const prev = others.map((r) => ({ r, clauses: (list(r.evidence).length ? r.evidence : list(r.bullets)).map(bulletClause).filter((c) => c && /[àèéìòù]|zione|ment|ito\b|ato\b|\b(di|del|della|e|per|con)\b/i.test(c.text)).slice(0, 2) })).find((x) => x.clauses.length);
    p3 = [sent + ".", results, prev ? "In precedenza, " + experienceSentence(prev).replace(/^Come /, "come ").replace(/^Presso /, "presso ").replace(/ ho /, ", ho ") + "." : ""].filter(Boolean).join(" ");
  }

  const skills = skillsSentence(p, description);
  const area = areaOf(role);
  const p4 = [skills.text ? capital(skills.text) + ", come richiesto nell’annuncio." : "", availability,
    "Grazie per il vostro tempo. Possiamo parlarne in un colloquio quando vi è più comodo: mi piacerebbe capire come posso contribuire al team " + (area ? area + " " : "") + "di " + company + "."].filter(Boolean).join(" ");

  const contacts = cvContacts(p.raw_text, email);
  const header = { name: person, contact: [contacts.email, contacts.phone, contacts.city].filter(Boolean).join(" | "), date: italianDate(now), recipient: "Team di selezione\n" + company };
  const build = (paras) => [header.name + (header.contact ? "\n" + header.contact : ""), header.date, header.recipient, "Gentile team di selezione,", ...paras.filter(Boolean), "Cordiali saluti,\n" + person].join("\n\n");
  let paras = [p1, p2, p3, p4];
  let text = build(paras);
  // Under 300 words: shorten the projects paragraph first, then drop it.
  if (words(text) > 300) { paras = [p1, projectText, p3, p4]; text = build(paras); }
  if (words(text) > 300) { paras = [p1, "", p3, p4]; text = build(paras); }
  text = text.replace(/\s*[—–]\s*/g, ", ");

  const quote = (x) => (list(x.r.evidence).length ? x.r.evidence : list(x.r.bullets)).slice(0, 3);
  const evidence = [
    ...(experience ? quote(experience).map((value) => ({ origin: clean(experience.r.company || experience.r.role), value })) : []),
    ...(project ? quote(project).map((value) => ({ origin: clean(project.r.name).replace(/\s+academic project$/i, ""), value })) : []),
    ...numbers.map((value) => ({ origin: "Risultato scritto nel CV", value })),
    ...(story ? [{ origin: "Notizia su " + company, value: story.title + (story.source ? " · " + story.source : "") }] : []),
  ];
  const last = person.split(/\s+/).slice(-1)[0] || person;
  return { text, subject: "Candidatura " + role + ", " + person, evidence, news: story, header,
    file: ("Lettera di presentazione " + company + " " + last).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() + ".docx" };
}

const MONTHS_IT_EN = { gennaio: "January", febbraio: "February", marzo: "March", aprile: "April", maggio: "May", giugno: "June", luglio: "July", agosto: "August", settembre: "September", ottobre: "October", novembre: "November", dicembre: "December" };
const englishMonth = (t) => t.replace(/^([a-zà-ù]+)/i, (m) => MONTHS_IT_EN[m.toLowerCase()] || m);
export { BANNED_EN };
