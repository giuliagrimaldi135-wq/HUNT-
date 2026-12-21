// Evidence-first explanation: a dated source supports a fact, not a vacancy,
// a completed opening, an urgent hiring decision or a promise of employment.
const FOCUS = /(store|pop_up|showroom|expansion|investment|launch|wholesale|new_market)/;
const FOCUS_TYPES = new Set(["retail_expansion","retail_expansion_announcement","first_permanent_store","first_milan_store","international_pop_up","wholesale_showroom","category_expansion","collection_and_brand_space","shop_in_shop","hiring","investment","showroom_opening","new_market"]);
const INVALID = /verification|profile|closure|shutdown|layoff/;
const fold = (v) => String(v || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

export function isCommercialSignal(type = "") {
  const t = String(type).toLowerCase();
  return (FOCUS_TYPES.has(t)||FOCUS.test(t)) && !INVALID.test(t);
}
const isPublicLink = value => {
  try { return ["http:","https:"].includes(new URL(String(value)).protocol); }
  catch { return false; }
};

export function latestMoment(lead = {}, now = lead.signalAsOf ?? Date.now()) {
  const list = (lead.evidence || []).filter(x => x && isPublicLink(x.url) && x.description &&
    isCommercialSignal(x.type) && Number.isFinite(Date.parse(x.date || "")) && Date.parse(x.date) <= now);
  return list.sort((a,b) => Date.parse(b.date) - Date.parse(a.date))[0] || null;
}

// Explain possible activities, rather than asserting the brand needs new hires.
const MEANING = {
  store: "Un progetto di negozio diretto può coinvolgere assortimenti, stock, esperienza cliente e analisi delle vendite, anche prima dell'apertura.",
  popup: "Un pop-up può essere un modo per misurare la risposta del pubblico: assortimenti, vendite e riscontri dei clienti sono attività pertinenti.",
  market: "Un progetto di ingresso in un nuovo paese può riguardare selezione prodotti, conoscenza dei clienti locali, rivenditori e distribuzione.",
  showroom: "Un progetto showroom o wholesale può coinvolgere campagne vendita, ordini dei buyer, relazioni con i rivenditori e monitoraggio delle consegne.",
  category: "Una nuova linea di prodotto può coinvolgere scelte di assortimento, pricing, pianificazione delle quantità e sviluppo prodotto.",
  investment: "Un investimento può precedere progetti di crescita o riorganizzazione. La notizia da sola non indica quali attività o posizioni saranno aperte.",
  hiring: "Una notizia relativa al personale è un motivo per consultare le pagine carriere ufficiali; non prova che una posizione sia attiva o adatta al tuo profilo.",
};
function meaningKey(type = "") {
  const t = String(type);
  if (/hiring/.test(t)) return "hiring";
  if (/pop_up/.test(t)) return "popup";
  if (/new_market/.test(t)) return "market";
  if (/showroom|wholesale/.test(t)) return "showroom";
  if (/category|collection|launch/.test(t)) return "category";
  if (/investment/.test(t)) return "investment";
  if (/store|retail|shop_in_shop/.test(t)) return "store";
  return null;
}
export function whatItMeans(lead = {}) {
  const m = latestMoment(lead);
  return MEANING[meaningKey(m?.type)] || "Il segnale merita di essere approfondito nelle fonti, senza dedurre attività o assunzioni specifiche.";
}

const areaKey = (v) => fold(v).trim()
  .replace(/\bmilano\b/g,"milan").replace(/\broma\b/g,"rome").replace(/\bparigi\b/g,"paris")
  .replace(/\blondra\b/g,"london").replace(/\bfirenze\b/g,"florence")
  .replace(/[^a-z0-9]+/g," ").trim();
const cityMatches = (a,b) => {
  const x = areaKey(a), y = areaKey(b);
  return x.length > 2 && y.length > 2 && ((" "+x+" ").includes(" "+y+" ") || (" "+y+" ").includes(" "+x+" "));
};
export function whyForYou(lead = {}, { cities = [], relocation = [], roles = [], cvHighlight = "" } = {}) {
  const parts = [];
  const place = (lead.cities || []).find(c => cities.some(x => cityMatches(c,x)));
  const move = !place && (lead.cities || []).find(c => relocation.some(x => cityMatches(c,x)));
  if (place) parts.push("È a " + place + ", una delle città dove vuoi lavorare.");
  else if (move) parts.push("È a " + move + ", una città dove hai detto che ti trasferiresti.");
  const areas = String(lead.area || "").split("/").map(x => x.trim()).filter(x=>x&&!/^da valutare/i.test(x));
  const shared = areas.filter(a => roles.some(r => fold(r).split(/[ &]+/).some(w => w.length > 4 && fold(a).includes(w))));
  if (shared.length) parts.push("Il segnale può toccare le tue aree: " + shared.slice(0,2).join(" e ").toLowerCase() + ".");
  else if (areas.length) parts.push("Le aree da approfondire sono " + areas.slice(0,2).join(" e ").toLowerCase() + ".");
  if (cvHighlight) parts.push("Nel tuo CV confermato c'è già un collegamento: " + cvHighlight + ".");
  parts.push("Una candidatura spontanea permette di presentarti con un riferimento concreto al brand, anche quando non è stata verificata una posizione adatta.");
  return parts.join(" ");
}

export function timingLever(lead = {}, now = lead.signalAsOf ?? Date.now()) {
  const m = latestMoment(lead,now);
  if (!m) return "Non è disponibile un segnale commerciale con data verificabile: controlla le fonti prima di decidere se scrivere.";
  const days = Math.floor((now-Date.parse(m.date))/86400000);
  const when = days <= 1 ? "La notizia è recentissima. " : "Sono passati " + days + " giorni dalla data della notizia. ";
  return when + "Puoi usarla per formulare un messaggio pertinente e verificare la pagina carriere. Non sappiamo se il brand stia assumendo, né se ci sia una scadenza per candidarsi.";
}
