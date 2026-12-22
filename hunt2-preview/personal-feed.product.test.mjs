// Product-level regression tests; intentionally no network or Supabase access.
// Run: node --test hunt2-preview/personal-feed.product.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { cityTerms, newsForYou, newSinceLastVisit } from "./personal-feed.mjs";

test("city aliases contain both Italian and English spellings", () => {
  assert.deepEqual(new Set(cityTerms(["Milano", "Roma"])), new Set(["milano", "milan", "roma", "rome"]));
});

test("personal news: a city mention must be linked to a business event", () => {
  const news = [
    { title: "A new flagship store opens in Milan" },
    { title: "A film set in Milan wins an award" },
  ];
  assert.deepEqual(newsForYou(news, { cities: ["Milano"] }).map((n) => n.title), [news[0].title]);
});

test("personal news: duplicate headlines are not repeated", () => {
  const news = [
    { title: "New boutique opens in Milan", id: 1 },
    { title: "New boutique opens in Milan", id: 2 },
  ];
  assert.equal(newsForYou(news, { cities: ["Milano"] }).length, 1);
});

test("personal news: match complete brand names rather than substrings", () => {
  const news = [
    { title: "Gucci opens new showroom", id: 1 },
    { title: "Guccissimo opens new showroom", id: 2 },
  ];
  assert.deepEqual(newsForYou(news, { brands: ["Gucci"] }).map((n) => n.id), [1]);
});

test("undated pages are not falsely labelled 'new since last visit'", () => {
  const rows = [
    { job: { id: 1, first_seen_at: "2026-12-22T21:00:00Z", published_at: null } },
    { job: { id: 2, first_seen_at: "2026-12-22T21:00:00Z", published_at: "2026-12-22" } },
  ];
  assert.deepEqual(newSinceLastVisit(rows, "2026-12-22T20:00:00Z"), new Set(["2"]));
});

test.todo("Lugano area: include explicitly configured nearby Ticino municipalities consistently across feed, matcher and push notifications");

test("Lugano alone never widens the search silently", () => {
  assert.deepEqual(cityTerms(["Lugano"]), ["lugano"]);
  assert.deepEqual(newsForYou([{title:"New boutique opens in Stabio"}], {cities:["Lugano"]}), []);
});

test("explicit Lugano e Ticino area includes local business news and excludes Zurich", () => {
  const news = [
    {title:"New showroom opens in Stabio"},
    {title:"New boutique opens in Mendrisio"},
    {title:"New store opens in Zurich"},
  ];
  assert.deepEqual(newsForYou(news, { cities:["Lugano e Ticino"] }).map((n)=>n.title), news.slice(0,2).map((n)=>n.title));
});

test("expanded area respects each exact municipality name", () => {
  const expected = ["lugano", "stabio", "mendrisio", "bioggio", "coldrerio", "manno", "cadempino"];
  assert.deepEqual(cityTerms(["Lugano e Ticino"]), expected);
});
