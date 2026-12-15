// Cover letter for the dossier, written in the browser from the chosen CV and
// the vacancy text: only confirmed CV experiences, projects, studies, tools and
// languages that match what the vacancy asks; nothing is invented. When that
// evidence is missing, it says why instead of writing.
import { topicsIn, bestRecords, studySentence, experienceSentence, projectSentence, skillsSentence, areaOf, joinIt, capital } from "./cv-story.mjs";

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
  return { email, phone: phone.replace(/[\s.]/g, "").length >= 9 ? phone : "", city: CITY_IT[city] || city };
}

const MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export const italianDate = (now = Date.now()) => { const d = new Date(now); return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear(); };

// Results with numbers, written in Italian in the CV, quoted as they are.
function cvNumbers(p) {
  const lines = [...list(p.experience), ...list(p.projects)].flatMap((x) => [...list(x.evidence), ...list(x.bullets)]).map(clean);
  const it = /\b(ho|abbiamo|gestit|analisi|vendit|negoz|clienti|aument|ridott|riduzione|crescit|ordini|fatturato|del|della|dei|delle|per|con)\b/i;
  return [...new Set(lines.filter((l) => /\d/.test(l) && /(\d\s?%|€|\d{2,}|\b\d+\s?(negozi|clienti|ordini|referenze|sku|prodotti|persone|brand|mercati))/i.test(l) && it.test(l)))].slice(0, 2);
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

  const cvText = [experience, project].filter(Boolean).flatMap((x) => list(x.r.evidence).length ? x.r.evidence : list(x.r.bullets)).join(" ");
  const coveredTopics = wanted.filter((t) => t.re.test(cvText));
  const covered = coveredTopics.map((t) => t.it).slice(0, 2);
  // The posting's own words for up to 3 activities, covered ones first.
  const terms = [...new Set([...coveredTopics, ...wanted].map((t) => clean((description.match(t.re) || [""])[0]).toLowerCase()).filter(Boolean))].slice(0, 3);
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
    + (terms.length ? " Parlate di " + joinIt(terms) + (covered.length ? ": sono attività su cui ho già lavorato, soprattutto " + joinIt(covered) + "." : ".") : "");

  // 2. Proof from the CV, then its own numbers.
  const numbers = cvNumbers(p);
  let proofParts = [studySentence(p), experienceSentence(experience), projectSentence(project, Boolean(experience))].filter(Boolean).map((x) => x + ".");
  const asSentence = (x) => { const t = lower1(x).replace(/[.;]+$/, ""); return /^(gestit|analizzat|supportat|coordinat|creat|sviluppat|aumentat|ridott|realizzat|seguit|preparat|curat|organizzat|lanciat|portat|ottenut)/i.test(t) ? "ho " + t : t; };
  const results = numbers.length ? "In numeri: " + numbers.map(asSentence).join("; ") + "." : "";

  // 3. What the posting asks that the CV states, and the next step.
  const skills = skillsSentence(p, description);
  const area = areaOf(role);
  const next = "Nel team " + (area ? area + " " : "") + "di " + company + " posso mettere subito queste esperienze al lavoro e crescere su attività come " + joinIt(terms.length ? terms.slice(0, 2) : covered) + ".";
  const fit = [skills.text ? capital(skills.text) + ", come richiesto nell’annuncio." : "", next].filter(Boolean).join(" ");

  // 4. Confident close, no begging.
  const close = (availability ? availability + " " : "") + "Possiamo parlarne in un colloquio quando vi è più comodo. In allegato trovate il mio CV.";

  const contacts = cvContacts(p.raw_text, email);
  const header = { name: person, contact: [contacts.email, contacts.phone, contacts.city].filter(Boolean).join(" · "), date: (contacts.city ? contacts.city + ", " : "") + italianDate(now), recipient: "Alla cortese attenzione del team di " + company };
  const build = (proof) => [header.name + (header.contact ? "\n" + header.contact : ""), header.date + "\n" + header.recipient, "Gentile team di " + company + ",", hook, [proof.join(" "), results].filter(Boolean).join(" "), fit, close, "Cordiali saluti,\n" + person].filter(Boolean).join("\n\n");
  let text = build(proofParts);
  // Under 300 words: drop the university project first, then the study line.
  while (words(text) > 300 && proofParts.length > 1) { proofParts = proofParts.slice(0, -1); text = build(proofParts); }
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
