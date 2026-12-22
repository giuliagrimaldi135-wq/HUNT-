// Shared user-facing locality aliases. This is intentionally conservative:
// choosing "Lugano" does NOT silently include other municipalities.
// "Lugano e Ticino" is a separate, explicit area option, pending matcher/UI rollout.
export const TICINO_AREA = Object.freeze(["lugano", "stabio", "mendrisio", "bioggio", "coldrerio", "manno", "cadempino"]);
const ALIASES = Object.freeze({
  milano: ["milano", "milan"], roma: ["roma", "rome"], parigi: ["parigi", "paris"],
  londra: ["londra", "london"], firenze: ["firenze", "florence"],
  venezia: ["venezia", "venice"], napoli: ["napoli", "naples"],
  torino: ["torino", "turin"], ginevra: ["ginevra", "geneva", "genève"],
  zurigo: ["zurigo", "zurich", "zürich"], lugano: ["lugano"],
  "lugano e ticino": TICINO_AREA, "new york": ["new york", "nyc"],
  madrid: ["madrid"], amsterdam: ["amsterdam"], berlino: ["berlino", "berlin"],
  monaco: ["monaco"]
});
export const normalizePlace = (value) => String(value ?? "").toLowerCase().normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export function localityTerms(cities = []) {
  const values = new Set();
  for (const city of cities || []) {
    const key = normalizePlace(city);
    if (key.length < 3) continue;
    for (const alias of ALIASES[key] || [key]) values.add(normalizePlace(alias));
  }
  return [...values];
}
export function placeInText(text, terms = []) {
  const value = " " + normalizePlace(text) + " ";
  return terms.some((term) => {
    const key = normalizePlace(term);
    return key.length >= 3 && value.includes(" " + key + " ");
  });
}
