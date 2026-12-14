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

// Returns {text, subject, evidence, news} or {reason} (an honest Italian sentence).
// The text is a solid base built only from the confirmed CV and the vacancy:
// the person can then edit it. No AI, no sources or parentheses in the text.
export function prepareCoverLetter({ job = {}, cv = null, name = "", news = [], now = Date.now(), availability = "" } = {}) {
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

  // Topics of the vacancy that the CV really covers (for the "why this role" line).
  const cvText = [experience, project].filter(Boolean).flatMap((x) => list(x.r.evidence).length ? x.r.evidence : list(x.r.bullets)).join(" ");
  const covered = wanted.filter((t) => t.re.test(cvText)).map((t) => t.it).slice(0, 2);
  const city = String(job.city || "").split(",")[0].trim();
  const story = pickCompanyNews(news, now);
  const moment = story ? (/(apre|apertura|inaugur|flagship|negoz|boutique|opens|opening)/i.test(story.title) ? company + " sta aprendo nuovi spazi"
    : /(cresc|growth|record|aumento|rialzo)/i.test(story.title + " " + (story.summary || "")) ? company + " sta vivendo una fase di crescita"
    : /(collection|collezion|launch|lancia)/i.test(story.title) ? company + " sta lanciando nuove collezioni"
    : /(acquis|investe|partnership|collabora)/i.test(story.title) ? company + " sta avviando nuovi progetti" : "") : "";

  // 1. The role and why it fits, in plain words.
  const opening = "vi scrivo per candidarmi alla posizione di " + role + (city ? " a " + city : "") + ".";
  const why = covered.length
    ? " È un ruolo molto vicino al percorso che ho fatto finora, soprattutto per " + joinIt(covered) + (moment ? ", e lo trovo ancora più interessante ora che " + moment + "." : ".")
    : moment ? " Lo trovo particolarmente interessante ora che " + moment + "." : "";

  // 2. Proof: study, the most relevant job and university projects, in the CV's own words.
  const proof = [studySentence(p), experienceSentence(experience), projectSentence(project, Boolean(experience))].filter(Boolean).map((x) => x + ".").join(" ");

  // 3. Requirements of the vacancy that the CV states, then where the person wants to grow.
  const skills = skillsSentence(p, description);
  const area = areaOf(role);
  const next = "Lavorare nel team " + (area ? area + " " : "") + "di " + company + " sarebbe per me il passo naturale dopo queste esperienze.";
  const fit = [skills.text ? capital(skills.text) + ", come richiesto nell’annuncio." : "", next].filter(Boolean).join(" ");
  // The start date the person gave at sign-up, when known ("Posso iniziare da subito.").
  const close = (availability ? availability + " " : "") + "Vi ringrazio per l’attenzione e sarei felice di raccontarvi meglio il mio percorso in un colloquio. In allegato trovate il mio CV.";

  const text = ["Gentile team di " + company + ",", opening + why, proof, fit, close, "Cordiali saluti,\n" + person].filter(Boolean).join("\n\n");
  const quote = (x) => (list(x.r.evidence).length ? x.r.evidence : list(x.r.bullets)).slice(0, 3);
  const evidence = [
    ...(experience ? quote(experience).map((value) => ({ origin: clean(experience.r.company || experience.r.role), value })) : []),
    ...(project ? quote(project).map((value) => ({ origin: clean(project.r.name).replace(/\s+academic project$/i, ""), value })) : []),
    ...(story ? [{ origin: "Notizia su " + company, value: story.title + (story.source ? " · " + story.source : "") }] : []),
  ];
  return { text, subject: "Candidatura " + role + " — " + person, evidence, news: story };
}
