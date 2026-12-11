// Cover letter for the dossier, written in the browser from the chosen CV and
// the vacancy text. It reuses the tested evidence-only engine of
// hunt-application-dossier: only confirmed CV experiences or projects that
// match duties actually written in the vacancy; no skills, results or traits
// are invented. When that evidence is missing, it says why instead of writing.
import { generateEditorialLetter } from "../v2/supabase/functions/hunt-application-dossier/letter-editorial.js";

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

// Returns {text, subject, evidence} or {reason} (an honest Italian sentence).
export function prepareCoverLetter({ job = {}, cv = null, name = "" } = {}) {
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
  const result = generateEditorialLetter({
    language: "it", name: person, role, company, verified: true,
    // Older CV records list activities as "bullets"; the engine reads "evidence".
    experiences: list(p.experience).map((e) => ({ ...e, evidence: list(e.evidence).length ? e.evidence : list(e.bullets) })),
    projects: list(p.projects).map((e) => ({ ...e, evidence: list(e.evidence).length ? e.evidence : list(e.bullets) })),
    education: list(p.education), highlights,
  });
  if (!result?.text) return { reason: "Nel CV scelto non ci sono esperienze o progetti collegati alle attività di questo annuncio. Prova un altro CV o aggiungi le esperienze pertinenti nel Profilo." };
  return { text: result.text, subject: "Candidatura — " + role + " — " + person, evidence: result.evidence || [] };
}
