// "Perché scrivere a questo brand adesso", built only from dated public facts
// (the brand's latest commercial signal), the person's chosen cities and areas,
// and confirmed CV evidence. No invented facts, contacts or hiring claims.

const FOCUS = /(store|pop_up|showroom|expansion|investment|launch|wholesale|new_market|category|collection)/;
const fold = (v) => String(v || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

export function latestMoment(lead = {}) {
  const list = (lead.evidence || []).filter((x) => x && x.url && x.description && FOCUS.test(String(x.type || "")) && !/verification|profile/.test(String(x.type || "")));
  return list.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))[0] || null;
}

// What the event means for the brand's needs (general industry knowledge,
// phrased as what usually happens, never as a confirmed vacancy).
const MEANING = {
  store: ["Aprire un negozio diretto cambia il lavoro di un brand: servono assortimenti pensati per quel punto vendita, gestione dello stock, rapporto con i clienti e analisi delle vendite.", "retail, merchandising e pianificazione"],
  popup: ["Un pop-up è un test: il brand misura come risponde un mercato o un pubblico nuovo. Servono persone che seguano assortimento, vendite e riscontri dei clienti, e che trasformino i dati in decisioni.", "retail, vendite e analisi"],
  market: ["Entrare in un nuovo paese richiede chi conosca clienti, negozi e abitudini locali: selezione dei prodotti, rapporti con i rivenditori, organizzazione delle prime vendite.", "mercato locale, wholesale e retail"],
  showroom: ["Uno showroom o un canale wholesale significa campagne vendita, ordini dei buyer, rapporti con i negozi multimarca e controllo delle consegne.", "wholesale, ordini e buying"],
  category: ["Una nuova linea di prodotto richiede scelte di assortimento, prezzi, pianificazione delle quantità e lavoro con lo sviluppo prodotto.", "prodotto e merchandising"],
  investment: ["Un nuovo investimento di solito serve a crescere: più negozi, più mercati, più collezioni, e quindi un team da strutturare.", "crescita e organizzazione"],
};
function meaningKey(type = "") {
  const t = String(type);
  if (/pop_up/.test(t)) return "popup";
  if (/new_market/.test(t)) return "market";
  if (/showroom|wholesale/.test(t)) return "showroom";
  if (/category|collection|launch/.test(t)) return "category";
  if (/investment/.test(t)) return "investment";
  return "store";
}
export function whatItMeans(lead = {}) {
  const m = latestMoment(lead);
  return MEANING[meaningKey(m?.type)] [0];
}

export function whyForYou(lead = {}, { cities = [], relocation = [], roles = [], cvHighlight = "" } = {}) {
  const parts = [];
  const place = (lead.cities || []).find((c) => [...cities].some((x) => fold(x) && fold(c).includes(fold(x).slice(0, 4))));
  const move = !place && (lead.cities || []).find((c) => [...relocation].some((x) => fold(x) && fold(c).includes(fold(x).slice(0, 4))));
  if (place) parts.push("È a " + place + ", una delle città dove vuoi lavorare.");
  else if (move) parts.push("È a " + move + ", una città dove hai detto che ti trasferiresti.");
  const areas = String(lead.area || "").split("/").map((x) => x.trim()).filter(Boolean);
  const shared = areas.filter((a) => roles.some((r) => fold(r).split(/[ &]+/).some((w) => w.length > 4 && fold(a).includes(w))));
  if (shared.length) parts.push("Le attività che questo momento richiede toccano le tue aree: " + shared.slice(0, 2).join(" e ").toLowerCase() + ".");
  else if (areas.length) parts.push("Le aree più vicine a questo momento sono " + areas.slice(0, 2).join(" e ").toLowerCase() + ".");
  if (cvHighlight) parts.push("Nel tuo CV confermato c'è già un collegamento: " + cvHighlight + ".");
  parts.push("I brand indipendenti hanno team piccoli: una persona motivata, che conosce già la loro storia, si nota molto di più che in un grande gruppo.");
  return parts.join(" ");
}

// The cost of waiting (loss aversion), tied to the kind of moment.
export function timingLever(lead = {}, now = Date.now()) {
  const m = latestMoment(lead);
  const days = m?.date ? Math.max(0, Math.round((now - Date.parse(m.date)) / 86400000)) : null;
  const when = days === null ? "" : days <= 1 ? "È successo in questi giorni: " : "Sono passati " + days + " giorni: ";
  const key = meaningKey(m?.type);
  const tail = key === "popup" || key === "market"
    ? "è adesso che il brand decide se e come restare. Dopo, le persone giuste saranno già state trovate, spesso senza un annuncio pubblico."
    : "nelle settimane dopo un cambiamento così i piccoli brand cercano persone soprattutto tramite contatti diretti, prima di pubblicare un annuncio. Scrivere ora significa arrivare prima degli altri; aspettare significa competere con molte più candidature, o non trovare più posto.";
  return when + tail;
}
