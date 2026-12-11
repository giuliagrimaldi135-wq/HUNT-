import test from "node:test";
import assert from "node:assert/strict";
import { newSinceLastVisit, lastVisitText, newsForYou, cityTerms } from "../personal-feed.mjs";

test("only positions first seen after the last visit are new", () => {
  const rows = [{ job: { id: "a", first_seen_at: "2026-12-11T10:00:00Z" } }, { job: { id: "b", first_seen_at: "2026-12-09T10:00:00Z" } }];
  assert.deepEqual([...newSinceLastVisit(rows, "2026-12-10T00:00:00Z")], ["a"]);
  assert.equal(newSinceLastVisit(rows, null).size, 0);
});

test("last visit is said in plain words", () => {
  const now = Date.parse("2026-12-11T15:00:00");
  assert.match(lastVisitText("2026-12-11T09:05:00", now), /^oggi alle 09:05$/);
  assert.match(lastVisitText("2026-12-10T18:20:00", now), /^ieri alle 18:20$/);
  assert.match(lastVisitText("2026-12-01T18:20:00", now), /^il 1 dicembre$/);
});

test("news about the person's cities (Italian or English) and brands", () => {
  assert.deepEqual(cityTerms(["Milano", "roma"]), ["milano", "milan", "roma", "rome"]);
  const items = [
    { title: "Brave Kid Opens First Flagship in Milan" },
    { title: "ViBi Venezia apre a Roma" },
    { title: "Omnes opens London store" },
    { title: "Romance of knitwear" },
    { title: "Prada results", summary: "Il gruppo Prada cresce" },
  ];
  const mine = newsForYou(items, { cities: ["Milano", "Roma"], brands: ["Prada"] }).map((x) => x.title);
  assert.deepEqual(mine, ["Brave Kid Opens First Flagship in Milan", "ViBi Venezia apre a Roma", "Prada results"]);
  assert.deepEqual(newsForYou(items, {}), []);
});
