// Keep the original text-city matcher for existing profiles.
// Only the explicit "Lugano e Ticino" opt-in broadens the geographic scope.
// Imports the same locality dictionary as the public feed and push notifications.
import {localityTerms,placeInText,normalizePlace} from "../../../../hunt2-preview/locality.mjs";

export function locationHit(city, selected = []) {
  if (!city) return false;
  const normalize = (v) => {
    const n = String(v).toLowerCase().trim();
    return n.replace(/milano\b/g, "milan").replace(/parigi\b/g, "paris")
      .replace(/londra\b/g, "london").replace(/roma\b/g, "rome")
      .replace(/ginevra\b/g, "geneva").replace(/zurigo\b/g, "zurich")
      .replace(/bruxelles\b/g, "brussels").replace(/monaco di baviera/g, "munich");
  };
  const c = normalize(city);
  return (selected || []).some((choice) => {
    const a = normalize(choice);
    // Exact opt-in prevents a historical Lugano preference widening silently.
    if (normalizePlace(choice) === "lugano e ticino") {
      return placeInText(city, localityTerms([choice]));
    }
    return a.length > 2 && (c.includes(a) || a.includes(c));
  });
}
