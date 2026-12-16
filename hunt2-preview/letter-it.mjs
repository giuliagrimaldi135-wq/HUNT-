// Italian CV bullets → sentences for the cover letter (15/12/2026).
// CVs often write the result first ("Ordini registrati e gestiti durante la
// campagna vendite, attraverso …") or a noun ("Progettazione di un pop-up …,
// traducendo …"): both become "ho registrato e gestito gli ordini …" /
// "ho progettato un pop-up …, traducendo …". Only the CV's own words are used;
// a bullet that cannot be turned safely is left out.

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
export const joinIt = (a) => (a.length > 1 ? a.slice(0, -1).join(", ") + " e " + a[a.length - 1] : a[0] || "");

const NOUN_VERB = { progettazione: "progettato", sviluppo: "sviluppato", analisi: "analizzato", gestione: "gestito", organizzazione: "organizzato",
  definizione: "definito", creazione: "creato", realizzazione: "realizzato", supporto: "supportato", coordinamento: "coordinato", preparazione: "preparato",
  ricerca: "svolto una ricerca su", studio: "studiato", elaborazione: "elaborato", redazione: "redatto", pianificazione: "pianificato", monitoraggio: "monitorato",
  inserimento: "inserito", controllo: "controllato", allestimento: "allestito", presentazione: "presentato", ideazione: "ideato", costruzione: "costruito" };
const PREP_ART = { "di un": "un", "di una": "una", "di uno": "uno", "di un'": "un'", della: "la", del: "il", dei: "i", delle: "le", degli: "gli", dello: "lo", "dell'": "l'", "dell’": "l’", di: "" };
const IRREGULAR = { rese: "reso", resi: "reso", resa: "reso", messe: "messo", messi: "messo", messa: "messo", mantenute: "mantenuto", mantenuti: "mantenuto", mantenuta: "mantenuto",
  tenute: "tenuto", tenuti: "tenuto", tenuta: "tenuto", scritte: "scritto", scritti: "scritto", prese: "preso", presi: "preso", seguite: "seguito", seguiti: "seguito" };
const isParticiple = (w) => Boolean(IRREGULAR[w.toLowerCase()]) || /^[a-zà-ù]{4,}(ati|ate|ata|ato|iti|ite|ita|ito|uti|ute|uta|uto)$/i.test(w);
const toMasc = (w) => IRREGULAR[w.toLowerCase()] || w.toLowerCase().replace(/(at|it|ut)[aei]$/, "$1o");

// Italian article for a noun phrase ("ordini" → "gli ordini").
function withArticle(p) {
  const w = (p.split(/[\s,]/)[0] || "").toLowerCase();
  if (!w || /^(il|lo|la|i|gli|le|l[’']|un|una|uno)$/.test(w)) return p;
  const vowel = /^[aeiouàèéìòù]/.test(w), lo = /^(s[^aeiou]|z|gn|ps|x|y)/.test(w);
  if (/i$/.test(w) && !/(si|attività)$/.test(w)) return (vowel || lo ? "gli " : "i ") + p;
  if (/e$/.test(w) && !/(ione|ore|ale|ile|ente|ante)$/.test(w)) return "le " + p;
  if (/à$/.test(w) && /attività|qualità|novità/.test(w)) return "le " + p; // usually plural in CVs ("attività quotidiane")
  if (vowel) return "l’" + p;
  return (/(a|ione|tà|si)$/.test(w) ? "la " : lo ? "lo " : "il ") + p;
}

// Keep the main statement: cut at "attraverso …" (the how) and at a final
// purpose ("per individuare …", "per valutarne …"); keep a gerund clause.
function trimTail(t) {
  let s = clean(t).replace(/[.;:!]+$/, "");
  s = s.split(/\.\s+/)[0];
  s = s.replace(/,?\s+attraverso\s.*$/i, "");
  s = s.replace(/\s+per\s+[a-zà-ù]+(?:are|ere|ire|arne|erne|irne|arla|erla|irla|arlo|erlo|irlo)\b.*$/i, "");
  return s.replace(/[,\s]+$/, "");
}

// One bullet → "ho …" clause, or null.
export function itClause(bullet) {
  let b = clean(bullet).replace(/^[-•·–]\s*/, "");
  if (b.length < 12) return null;
  const words = b.split(" ");
  const first = words[0].toLowerCase();
  // "Ho gestito …" / "Gestito …"
  if (first === "ho") return trimTail(b.charAt(0).toLowerCase() + b.slice(1));
  if (isParticiple(first)) return "ho " + trimTail(toMasc(first) + " " + words.slice(1).join(" "));
  // "Progettazione di un pop-up …"
  const nom = b.match(/^([A-Za-zÀ-ÿ]+)\s+(di un'|di una|di uno|di un|dell[’']|della|dello|delle|degli|dei|del|di)\s*(.+)$/i);
  if (nom && NOUN_VERB[nom[1].toLowerCase()]) {
    const art = PREP_ART[nom[2].toLowerCase()] ?? "";
    // "Gestione dello stock e delle allocazioni" → "ho gestito lo stock e le allocazioni".
    const object = trimTail((art ? art + (/’|'$/.test(art) ? "" : " ") : "") + nom[3]).replace(/^([^,]*)/, (m) => m.replace(/ e (della|delle|dello|degli|dei|del|dell['’])\s?/g, (x, a) => " e " + PREP_ART[a.toLowerCase()] + (/['’]$/.test(a) ? "" : " ")));
    return "ho " + NOUN_VERB[nom[1].toLowerCase()] + " " + object;
  }
  // "Ordini registrati e gestiti durante …": noun phrase (1-5 words), then participles.
  for (let i = 1; i <= Math.min(5, words.length - 1); i++) {
    if (!isParticiple(words[i])) continue;
    const noun = words.slice(0, i).join(" ").replace(/^./, (c) => c.toLowerCase());
    const parts = [toMasc(words[i])];
    let j = i + 1;
    if (words[j] === "e" && words[j + 1] && isParticiple(words[j + 1])) { parts.push(toMasc(words[j + 1])); j += 2; }
    // "organizzato e pronto per …": an adjective joined by "e" is dropped.
    if (words[j] === "e" && words[j + 1] && /^[a-zà-ù]+[oaie]$/i.test(words[j + 1]) && /^(per|durante|con|in|nel|nella|nei|negli|nelle|sul|sulla|a|al|alla)$/i.test(words[j + 2] || "")) j += 2;
    // "mantenute ordinate e aggiornate": predicative adjectives stay after the object.
    let predicate = [];
    while (words[j] && (isParticiple(words[j]) || (words[j] === "e" && words[j + 1] && isParticiple(words[j + 1])))) { predicate.push(words[j]); j++; }
    const rest = words.slice(j).join(" ");
    return "ho " + joinIt(parts) + " " + trimTail(withArticle(noun) + (predicate.length ? " " + predicate.join(" ") : "") + (rest ? " " + rest : ""));
  }
  return null;
}

// "Principali aree di studio: Merchandising - Buying - …" written in a project.
export function studyAreas(projects = []) {
  for (const p of projects || []) for (const e of [...(p?.evidence || []), ...(p?.bullets || [])]) {
    const m = String(e).match(/(?:principali )?aree di studio:\s*(.+)$/i);
    if (m) return m[1].split(/\s+[-–·|]\s+|,\s*/).map(clean).filter(Boolean);
  }
  return [];
}

// "Marina Rinaldi Max Mara Fashion Group Milano" → "Marina Rinaldi Max Mara Fashion Group";
// "Istituto Marangoni Milano Milano, Italia" → "Istituto Marangoni Milano".
const PLACE = /(?:,?\s+(?:Italia|Italy|Milano|Milan|Roma|Rome|Firenze|Torino|Bologna|Napoli|Venezia|Civitavecchia|Parigi|Paris|Londra|London|Lugano|Isola d['’]Elba))+$/i;
export function cleanPlace(name = "") {
  let s = clean(name).replace(/,\s*(Italia|Italy)$/i, "");
  const w = s.split(" ");
  while (w.length > 2 && w[w.length - 1].toLowerCase() === w[w.length - 2].toLowerCase()) w.pop();
  s = w.join(" ");
  const stripped = s.replace(PLACE, "");
  // Keep the city when it is part of the school's name ("Istituto Marangoni Milano").
  return /^(istituto|università|universita|accademia|politecnico|ied|domus|scuola)\b/i.test(s) ? s : stripped || s;
}

// Job titles written in capitals in the posting → normal case.
export function titleCase(t = "") {
  const s = clean(t);
  if (s !== s.toUpperCase() || !/[A-Z]/.test(s)) return s;
  return s.toLowerCase().replace(/(^|[\s/-])([a-zà-ù])/g, (m, a, c) => a + c.toUpperCase()).replace(/\b(Di|Del|Della|E|A|In|Per)\b/g, (x) => x.toLowerCase());
}

// Italian name of a city written in another language in the posting ("Paris" → "Parigi").
const CITY_IT = { paris: "Parigi", london: "Londra", milan: "Milano", rome: "Roma", florence: "Firenze", venice: "Venezia", naples: "Napoli", turin: "Torino", geneva: "Ginevra", "genève": "Ginevra", zurich: "Zurigo", "zürich": "Zurigo", munich: "Monaco di Baviera", "münchen": "Monaco di Baviera", berlin: "Berlino", lisbon: "Lisbona", lisboa: "Lisbona", brussels: "Bruxelles", vienna: "Vienna", wien: "Vienna", copenhagen: "Copenaghen", "københavn": "Copenaghen", stockholm: "Stoccolma", athens: "Atene", barcelona: "Barcellona", seville: "Siviglia", "new york": "New York", "hong kong": "Hong Kong", tokyo: "Tokyo", "the hague": "L'Aia", antwerp: "Anversa", marseille: "Marsiglia", lyon: "Lione", padua: "Padova", genoa: "Genova", mantua: "Mantova" };
export function cityIt(city = "") {
  const c = clean(city);
  return CITY_IT[c.toLowerCase()] || c;
}
