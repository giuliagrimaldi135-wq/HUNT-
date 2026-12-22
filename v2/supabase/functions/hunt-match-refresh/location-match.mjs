// Location test of the matcher (moved out of index.ts unchanged on 23/12/2026),
// plus ONE explicit area from the shared rule of PR #296 (hunt2-preview/locality.mjs):
// a saved preference "Lugano e Ticino" matches the Ticino municipalities as whole
// words. A preference "Lugano" alone keeps the previous behaviour and never
// includes Stabio, Mendrisio or the other municipalities (issue #292).
import { TICINO_AREA, normalizePlace, placeInText } from "../../../../hunt2-preview/locality.mjs";

const EXPLICIT_AREAS = Object.freeze({ "lugano e ticino": TICINO_AREA });

function legacyNormalize(v) {
  const n = String(v).toLowerCase().trim();
  return n.replace(/milano\b/g, "milan").replace(/parigi\b/g, "paris")
    .replace(/londra\b/g, "london").replace(/roma\b/g, "rome")
    .replace(/ginevra\b/g, "geneva").replace(/zurigo\b/g, "zurich")
    .replace(/bruxelles\b/g, "brussels").replace(/monaco di baviera/g, "munich");
}

export function locationHit(city, arr) {
  if (!city) return false;
  const c = legacyNormalize(city);
  return (arr || []).some((x) => {
    const area = EXPLICIT_AREAS[normalizePlace(x)];
    if (area) return placeInText(city, area);
    const a = legacyNormalize(String(x));
    return a.length > 2 && (c.includes(a) || a.includes(c));
  });
}
