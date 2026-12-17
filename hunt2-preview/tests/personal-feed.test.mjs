import test from "node:test";
import assert from "node:assert/strict";
import { newSinceLastVisit, lastVisitText, newsForYou, cityTerms } from "../personal-feed.mjs";

test("only positions first seen after the last visit are new", () => {
  const rows = [{ job: { id: "a", published_at: "2026-12-11T00:00:00Z", first_seen_at: "2026-12-11T10:00:00Z" } },
    { job: { id: "b", published_at: "2026-12-08T00:00:00Z", first_seen_at: "2026-12-09T10:00:00Z" } },
    { job: { id: "c", first_seen_at: "2026-12-11T10:00:00Z" } }]; // no date on the page: not «Nuova»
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

test("a city alone is not news for the person, and each story appears once", () => {
  const items = [
    { title: "Emily in Paris Season 6 Is Set to Bring Its Boldest Fashion Yet" },
    { title: "Paris Museum Details 2027 Exhibition Around Diana's Revenge Dress" },
    { title: "Pierre-Louis Mascia Opens First Paris Store at Palais-Royal", url: "a" },
    { title: "Pierre-Louis Mascia Opens First Paris Store at Palais-Royal", url: "b" },
  ];
  assert.deepEqual(newsForYou(items, { cities: ["Parigi"] }).map((x) => x.url), ["a"]);
});

test("brand news need the brand in the title or a business story; avoided sectors are dropped", () => {
  const items = [
    { title: "Super-stylist Law Roach on fame and burnout", summary: "He dressed stars in Prada." },
    { title: "Prada opens a new store in Milan", summary: "" },
    { title: "Beauty Briefing: Yuka introduces customer reviews", summary: "Prada Beauty is rated" },
    { title: "Paris Museum Details 2027 Exhibition", summary: "The show opens in March" },
  ];
  const mine = newsForYou(items, { cities: ["Parigi"], brands: ["Prada"], avoid: (x) => /beauty/i.test(x.title) }).map((x) => x.title);
  assert.deepEqual(mine, ["Prada opens a new store in Milan"]);
});
