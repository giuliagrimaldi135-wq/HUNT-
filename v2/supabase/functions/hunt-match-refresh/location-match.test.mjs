// The matcher's location test: identical to the previous inline version for every
// preference except the explicit area "Lugano e Ticino" (issue #292, PR #296).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { locationHit } from "./location-match.mjs";

// Verbatim copy of the function that was inline in index.ts before 23/12/2026.
function previousLocationHit(city, arr) {
  if (!city) return false;
  const normalize = (v) => {
    const n = v.toLowerCase().trim();
    return n.replace(/milano\b/g, "milan").replace(/parigi\b/g, "paris")
      .replace(/londra\b/g, "london").replace(/roma\b/g, "rome")
      .replace(/ginevra\b/g, "geneva").replace(/zurigo\b/g, "zurich")
      .replace(/bruxelles\b/g, "brussels").replace(/monaco di baviera/g, "munich");
  };
  const c = normalize(city);
  return (arr || []).some((x) => { const a = normalize(String(x)); return a.length > 2 && (c.includes(a) || a.includes(c)); });
}

// 400 most frequent city values of the public radar (22/12/2026) plus edge cases.
const CITIES = [...JSON.parse(readFileSync(new URL("./location-match.cities.json", import.meta.url), "utf8")),
  "Stabio", "Stabio, Ticino, Switzerland", "Mendrisio", "Lugano", "Lugano, TI", "Romano di Lombardia", "", null];
const PREFS = ["Milano", "Roma", "Firenze", "Napoli", "Parigi", "Londra", "New York", "Lugano", "Ginevra", "Zurigo",
  "Bruxelles", "Monaco di Baviera", "Torino", "Venezia", "Madrid", "Paris", "London", "Ticino", "TI", "", "Lugano e Ticino e altro"];

test("every preference other than the explicit area behaves exactly as before", () => {
  let pairs = 0;
  for (const city of CITIES) {
    for (const pref of PREFS) {
      assert.equal(locationHit(city, [pref]), previousLocationHit(city, [pref]), `${city} / ${pref}`);
      pairs++;
    }
    assert.equal(locationHit(city, PREFS), previousLocationHit(city, PREFS));
  }
  assert.ok(pairs > 8000);
});

test("Lugano alone never includes the other Ticino municipalities", () => {
  for (const city of ["Stabio", "Stabio, Ticino, Switzerland", "Mendrisio", "Bioggio, Ticino, Switzerland", "Coldrerio", "Manno", "Cadempino"]) {
    assert.equal(locationHit(city, ["Lugano"]), false, city);
  }
  assert.equal(locationHit("Lugano", ["Lugano"]), true);
});

test("the explicit area Lugano e Ticino covers its municipalities as whole words", () => {
  for (const pref of ["Lugano e Ticino", "lugano e ticino", " Lugano E Ticino "]) {
    for (const city of ["Lugano", "Stabio", "Stabio, Ticino, Switzerland", "Mendrisio", "Bioggio, Ticino, Switzerland", "Coldrerio", "Manno", "Cadempino"]) {
      assert.equal(locationHit(city, [pref]), true, `${city} / ${pref}`);
    }
    for (const city of ["Zürich", "Genève", "Milano", "Mannheim", "Stabiona", "Bellinzona", "Locarno", ""]) {
      assert.equal(locationHit(city, [pref]), false, `${city} / ${pref}`);
    }
  }
});

test("the area adds to other choices without changing them", () => {
  assert.equal(locationHit("Milano", ["Milano", "Lugano e Ticino"]), true);
  assert.equal(locationHit("Stabio", ["Milano", "Lugano e Ticino"]), true);
  assert.equal(locationHit("Torino", ["Milano", "Lugano e Ticino"]), false);
});
