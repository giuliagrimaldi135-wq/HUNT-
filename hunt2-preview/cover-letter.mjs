// Cover letter for the dossier, written in the browser from the chosen CV and
// the vacancy text. It reuses the tested evidence-only engine of
// hunt-application-dossier: only confirmed CV experiences or projects that
// match duties actually written in the vacancy; no skills, results or traits
// are invented. When that evidence is missing, it says why instead of writing.
import { letterEvidence } from "../v2/supabase/functions/hunt-application-dossier/letter-editorial.js";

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

// "su" + article: sull’, sulla, sul, sui, sugli, sulle.
const su = (x) => String(x).replace(/^l[’']/, "sull’").replace(/^la /, "sulla ").replace(/^il /, "sul ").replace(/^i /, "sui ").replace(/^gli /, "sugli ").replace(/^le /, "sulle ");
const joinIt = (a) => (a.length > 1 ? a.slice(0, -1).join(", ") + " e " + a[a.length - 1] : a[0] || "");
const BUSINESS_NEWS = /(open|apre|apertura|inaugur|flagship|store|negoz|boutique|launch|lancia|collection|collezion|growth|cresc|ricavi|revenue|results|risultat|expan|espansion|acquis|investe|partnership|collabora|nomina|appoint|ceo|director)/i;

// The company's most recent business news (last 75 days), if any.
export function pickCompanyNews(news = [], now = Date.now()) {
  return (news || [])
    .filter((n) => n && n.title && n.date && now - Date.parse(n.date) <= 75 * 86400000 && now >= Date.parse(n.date) - 86400000 && BUSINESS_NEWS.test(n.title + " " + (n.summary || "")))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0] || null;
}

// Returns {text, subject, evidence, news} or {reason} (an honest Italian sentence).
export function prepareCoverLetter({ job = {}, cv = null, name = "", news = [], now = Date.now() } = {}) {
  const company = String(job.companies?.name || job.company || "").trim();
  const role = String(job.canonical_title || "").trim();
  const person = String(name || "").trim();
  if (!cv) return { reason: "Carica un CV dal Profilo: la lettera nasce dalle tue esperienze reali." };
  if (!confirmed(cv)) return { reason: "Conferma prima esperienze e progetti di questo CV nel Profilo: HUNT non scrive competenze non verificate.", needsVerification: true };
  if (!person) return { reason: "Aggiungi nome e cognome nel Profilo per firmare la lettera." };
  const description = String(job.description || "");
  if (description.trim().length < 250) return { reason: "L’annuncio disponibile è troppo breve: senza le attività del ruolo la lettera sarebbe generica. Leggi l’annuncio originale." };
  const highlights = vacancyHighlights(description);
  if (!highlights.length) return { reason: "Nell’annuncio non ho trovato attività abbastanza precise da collegare al tuo CV: una lettera ora sarebbe generica." };
  const p = cv.parsed_profile || {};
  const asEvidence = (e) => ({ ...e, evidence: list(e.evidence).length ? e.evidence : list(e.bullets) });
  const ev = letterEvidence({ experiences: list(p.experience).map(asEvidence), projects: list(p.projects).map(asEvidence), highlights });
  if (!ev.experience && !ev.project) return { reason: "Nel CV scelto non ci sono esperienze o progetti collegati alle attività di questo annuncio. Prova un altro CV o aggiungi le esperienze pertinenti nel Profilo." };

  // Natural Italian noun phrases for the vacancy's activities.
  const NICE = {
    "selezione di prodotto e assortimento": "l’assortimento",
    "analisi vendite e performance": "l’analisi delle vendite",
    "gestione stock e allocazione": "la gestione dello stock",
    "buying e gestione dei budget": "il buying",
    "gestione ordini e processi wholesale": "gli ordini wholesale",
    "assortimento e performance online": "le vendite online",
    "coordinamento operativo della rete retail": "il coordinamento dei negozi",
    "pianificazione e forecasting": "la pianificazione",
    "analisi competitor e prodotto": "l’analisi della concorrenza",
    "pianificazione collezione e strumenti prodotto": "le collezioni",
    "qualità e gestione dei dati prodotto": "i dati prodotto",
  };
  const duties = highlights.map((h) => NICE[h[1]] || h[1]);
  const city = String(job.city || "").split(",")[0].trim();
  const story = pickCompanyNews(news, now);
  const storyDate = story ? new Date(story.date).toLocaleDateString("it-IT", { day: "numeric", month: "long" }) : "";

  // 1. Why this role, at this company, now — said naturally, no titles or sources.
  const kind = story ? (/(apre|apertura|inaugur|flagship|store|negoz|boutique|opens)/i.test(story.title) ? "le nuove aperture" : /(cresc|growth|ricavi|revenue|results|risultat|sales)/i.test(story.title) ? "la crescita" : /(collection|collezion|launch|lancia)/i.test(story.title) ? "le nuove collezioni" : /(acquis|investe|partnership|collabora)/i.test(story.title) ? "i nuovi progetti" : "") : "";
  const opening = "vi scrivo per candidarmi al ruolo di " + role + (city ? " a " + city : "") + ".";
  const hook = kind
    ? " Seguo con interesse " + kind + " di " + company + " e credo che in un momento come questo " + joinIt(duties.slice(0, 2)) + " contino ancora di più: sono proprio le attività che l’annuncio mette al centro, e il lavoro in cui voglio crescere."
    : " Mi ha colpito che l’annuncio metta al centro " + joinIt(duties.slice(0, 2)) + ": è il lavoro in cui voglio crescere e in cui penso di poter dare un contributo concreto.";

  // 2. What I bring: confirmed CV evidence matched to the vacancy.
  const proof = [];
  if (ev.experience && ev.experience.activities.length) {
    proof.push("Durante la mia esperienza presso " + ev.experience.name + " ho seguito " + joinIt(ev.experience.activities) + ", e conosco quindi da vicino come queste attività funzionano nel lavoro di ogni giorno.");
  }
  if (ev.project && ev.project.activities.length) {
    proof.push("Nei miei progetti universitari ho " + (proof.length ? "inoltre " : "") + "approfondito " + joinIt(ev.project.activities) + ", ragionando su scelte di prodotto concrete.");
  }
  const edu = list(p.education).find((x) => x && (x.program || x.degree || x.school));
  const course = String(edu?.program || edu?.degree || "").trim(), school = String(edu?.school || "").trim();
  const study = course ? (/^(laurea|master|diploma|bachelor)\b/i.test(course) ? "Ho conseguito " + (/^(master|diploma|bachelor)/i.test(course) ? "il " : "la ") + course.charAt(0).toLowerCase() + course.slice(1) : "Ho studiato " + course) + (school ? " presso " + school : "") + ", che mi ha dato le basi per leggere il prodotto anche dal punto di vista commerciale." : "";

  // 3. The value for the team, and what the team loses by waiting.
  const value = "Al team di " + company + " posso portare una familiarità concreta con " + joinIt(ev.shared.slice(0, 3)) + ", insieme a tanta voglia di imparare dal vostro modo di lavorare. " + su(duties[0]).charAt(0).toUpperCase() + su(duties[0]).slice(1) + " potrei dare un aiuto concreto fin dai primi giorni, senza dover partire da zero.";
  const close = "Mi farebbe piacere raccontarvi di persona come ho lavorato su questi temi. Vi allego il mio CV e resto a disposizione per un colloquio.";

  const text = ["Gentile team di " + company + ",", opening.charAt(0).toUpperCase() + opening.slice(1) + hook, [proof.join(" "), study].filter(Boolean).join(" "), value, close, "Cordiali saluti,\n" + person].filter(Boolean).join("\n\n");
  const evidence = [
    ...(ev.experience ? ev.experience.evidence.slice(0, 3).map((value) => ({ origin: ev.experience.name, value })) : []),
    ...(ev.project ? ev.project.evidence.slice(0, 3).map((value) => ({ origin: ev.project.name, value })) : []),
    ...(story ? [{ origin: "Notizia su " + company, value: story.title + (story.source ? " · " + story.source : "") }] : []),
  ];
  return { text, subject: "Candidatura " + role + " — " + person, evidence, news: story };
}
