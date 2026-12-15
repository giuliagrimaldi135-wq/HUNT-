// «Brand da contattare» found automatically in the Fashion News (authorised by
// the user on 14/12/2026). From a headline like «Brave Kid inaugura a Milano il
// primo flagship store» it keeps: the brand, the real city named in the
// headline, the kind of commercial move, the date and the article link.
// Only independent or emerging brands: big groups and their houses are skipped.
// Nothing is invented: no city in the headline means no lead.

const CITIES = [
  ["Milano", ["milano", "milan"]], ["Roma", ["roma", "rome"]], ["Lugano", ["lugano"]], ["Firenze", ["firenze", "florence"]],
  ["Venezia", ["venezia", "venice"]], ["Torino", ["torino", "turin"]], ["Napoli", ["napoli", "naples"]], ["Bologna", ["bologna"]],
  ["Parigi", ["parigi", "paris"]], ["Londra", ["londra", "london"]], ["Madrid", ["madrid"]], ["Barcellona", ["barcellona", "barcelona"]],
  ["Amsterdam", ["amsterdam"]], ["Berlino", ["berlino", "berlin"]], ["Monaco", ["monaco di baviera", "munich"]], ["Zurigo", ["zurigo", "zurich"]],
  ["Ginevra", ["ginevra", "geneva"]], ["Copenaghen", ["copenaghen", "copenhagen"]], ["Stoccolma", ["stoccolma", "stockholm"]],
  ["New York", ["new york"]], ["Los Angeles", ["los angeles"]], ["Dubai", ["dubai"]], ["Tokyo", ["tokyo"]], ["Seoul", ["seoul"]],
  ["Shanghai", ["shanghai"]], ["Hong Kong", ["hong kong"]], ["Singapore", ["singapore"]],
];
// Big groups and their houses: not "brand da contattare" (they have HR portals).
const BIG = /^(superdry(?: & co)?|ferrari(?: style)?|vhernier|dune(?: london)?|tfg(?: london)?|palace(?: skateboards)?|wed2b|positive retail|lvmh|kering|richemont|otb|prada|gucci|louis vuitton|dior|chanel|herm[eè]s|fendi|celine|loewe|givenchy|bulgari|tiffany|saint laurent|balenciaga|bottega veneta|valentino|armani|giorgio armani|dolce\s*&?\s*gabbana|versace|burberry|moncler|max mara|ferragamo|zegna|miu miu|cartier|rolex|zara|inditex|h&m|cos|arket|uniqlo|nike|adidas|puma|primark|mango|benetton|calzedonia|intimissimi|ovs|sephora|l[’']or[eé]al|est[eé]e lauder|apple|amazon|walmart|target|ikea|diesel|tod[’']s|golden goose|stone island|marni|jil sander|pandora|swatch|omega|loro piana|tag heuer|hublot|zenith|sephora|rimowa|berluti|kenzo|marc jacobs|moynat|new balance|fila|superdry|ferrari|zalando|the frankie shop|reformation|ganni|acne studios|cos|weekday|massimo dutti|bershka|stradivarius|pull&bear|oysho|lululemon|on running|hoka|skims|kylie|the rows?|jacquemus|ralph lauren|tommy hilfiger|calvin klein|hugo boss|boss|levi[’']?s|lacoste|coach|michael kors|kate spade|asos|zalando|shein|temu|ebay|depop|vinted|farfetch|ynap|yoox|mytheresa|luisaviaroma|rinascente|harrods|selfridges|galeries lafayette|printemps)$/i;
const NOT_A_BRAND_WORD = /\b(award|awards|real estate|group|gruppo|holding|house|maison|mall|outlet|centre|center|museum|museo|fair|fiera|week|council|fund|show|hotel|airport|aeroporto|university|school)\b/i;
const NOT_BRAND = /^(il|la|lo|le|i|gli|un|una|the|a|new|nuovo|nuova|milano|roma|londra|parigi|london|paris|milan|rome|italia|italy|fashion|moda|retail|lusso|luxury|brand|marchio|store|negozio|pop[- ]?up|exclusive|esclusiva|in pictures|watch|video|week|report)$/i;

export const isBigBrand = (brand = "") => BIG.test(String(brand).trim().replace(/\s+(group|gruppo)$/i, ""));

export function cityOf(text = "") {
  const t = " " + String(text).toLowerCase().replace(/[^a-zà-ÿ ]+/g, " ") + " ";
  const out = [];
  for (const [name, words] of CITIES) if (words.some((w) => t.includes(" " + w + " "))) out.push(name);
  return out;
}

export function moveOf(text = "") {
  const t = String(text).toLowerCase();
  if (/\b(pop[- ]?up|temporary store|temporary)\b/.test(t)) return "pop_up";
  if (/(primo|prima) (negozio|flagship|store|boutique|monomarca|punto vendita)|first (store|flagship|standalone|permanent|boutique|shop)|debutt\w* nel retail|retail debut/.test(t)) return "first_permanent_store";
  if (/showroom|wholesale/.test(t)) return "showroom";
  if (/(sbarca|arriva|approda|debutta) (a|in|nel|negli)|enters|lands in|expands to|expands into|debut in|debuts in|uk debut|us debut|italian debut/.test(t)) return "new_market";
  if (/(raccoglie|round|funding|investimento|investment|finanziamento|raises)\b/.test(t)) return "investment";
  if (/\b(apre|inaugura|opens|opening|nuovo negozio|new store|flagship|boutique)\b/.test(t)) return "new_store";
  if (/\b(lancia|launches|debutta con|nuova linea|new line|new category)\b/.test(t)) return "category";
  return "";
}

// The brand is the subject before the verb of the headline.
export function brandOf(title = "") {
  let t = String(title).replace(/^(exclusive|esclusiva|in pictures|news)\s*[:\-–]\s*/i, "").trim();
  t = t.replace(/^(il|la|lo|l[’'])\s*(brand|marchio|label|maison|designer|etichetta)\s+(\w+\s+)?(?=[A-ZÀ-Ý0-9])/i, "").replace(/^(the\s+)?(\w+\s+)?(brand|label|designer|retailer)\s+/i, (m) => (/^the\s/i.test(m) || /brand|label|designer|retailer/i.test(m) ? "" : m));
  const m = t.match(/^(.{2,48}?)\s+(?:ha\s+aperto|apre|aprirà|inaugura|debutta|sbarca|arriva|approda|lancia|raccoglie|porta|sceglie|opens|launches|debuts|makes|unveils|expands|enters|lands|brings|raises|signals|takes|heads|returns|plans)\b/i);
  if (!m) return "";
  // «Sustainable fashion label Omnes» → «Omnes»; «Kylie Jenner’s Khy» is skipped.
  const b = m[1].replace(/^(?:[A-Z][a-z]+\s+){0,3}(?:fashion\s+|luxury\s+|design\s+)?(?:label|brand|designer|retailer|marchio)\s+/, "").replace(/[,:;]+$/, "").trim();
  if (/[’']s\b/.test(b) || NOT_A_BRAND_WORD.test(b)) return "";
  const words = b.split(/\s+/);
  if (words.length > 4 || NOT_BRAND.test(b) || !/^[A-ZÀ-Ý0-9&]/.test(b)) return "";
  if (/\b(il|la|gli|le|di|del|della|per|con|che|nel|nella|and|of|for|with|to|in)\b/i.test(words.slice(-1)[0])) return "";
  return b;
}

const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const WHY = {
  first_permanent_store: (b, c) => b + " ha aperto il suo primo negozio a " + c + ": passare al negozio diretto richiede persone che seguano assortimento, stock e vendite.",
  pop_up: (b, c) => b + " ha aperto un pop-up a " + c + ": è un test sul mercato, e servono persone che seguano vendite, assortimento e risposta dei clienti.",
  new_market: (b, c) => b + " è arrivato a " + c + ": entrare in un nuovo mercato richiede chi conosca clienti, negozi e vendite locali.",
  showroom: (b, c) => b + " ha un nuovo showroom a " + c + ": campagne vendita, ordini dei buyer e rapporti con i negozi multimarca.",
  investment: (b, c) => b + " ha ricevuto un nuovo investimento (notizia da " + c + "): una fase di crescita in cui il team di solito si allarga.",
  new_store: (b, c) => b + " ha aperto un nuovo negozio a " + c + ": più punti vendita significano più lavoro su assortimento, stock e vendite.",
  category: (b, c) => b + " ha lanciato una nuova linea (notizia da " + c + "): nuove scelte di assortimento, prezzi e quantità.",
};
const AREA = { showroom: "Wholesale / Merchandising", category: "Prodotto / Merchandising", investment: "Merchandising / Retail / E-commerce" };

// One news item → one lead in the same shape as data/outreach_fresh_signals.json.
export function leadFromNews(item = {}, now = Date.now()) {
  const title = String(item.title || "").trim(), url = String(item.url || "");
  const date = String(item.published_at || "").slice(0, 10);
  if (!title || !/^https:\/\//.test(url) || !date) return null;
  if (now - Date.parse(date) > 45 * 86400000 || Date.parse(date) - now > 86400000) return null;
  const type = moveOf(title), brand = brandOf(title), cities = cityOf(title);
  if (!type || !brand || !cities.length || isBigBrand(brand)) return null;
  return {
    key: "auto-" + slug(brand), brand, area: AREA[type] || "Retail / Merchandising / Buying", priority: type === "first_permanent_store" || type === "new_market" ? "alta" : "media",
    cities, why_now: WHY[type](brand, cities[0]), source_url: url, contact: "", contact_kind: "Canale ufficiale da individuare (sito del brand o LinkedIn); nessuna email HR verificata",
    contact_source_url: "", signals: [{ date, type, description: title.slice(0, 200), url }], updated_at: new Date(now).toISOString(),
  };
}

// Many articles → one lead per brand, newest move first, all sources kept.
export function leadsFromNews(items = [], now = Date.now()) {
  const byKey = new Map();
  for (const it of items) {
    const l = leadFromNews(it, now);
    if (!l) continue;
    const prev = byKey.get(l.key);
    if (!prev) { byKey.set(l.key, l); continue; }
    if (!prev.signals.some((s) => s.url === l.signals[0].url)) prev.signals.push(l.signals[0]);
    for (const c of l.cities) if (!prev.cities.includes(c)) prev.cities.push(c);
    prev.signals.sort((a, b) => b.date.localeCompare(a.date));
  }
  return [...byKey.values()];
}
