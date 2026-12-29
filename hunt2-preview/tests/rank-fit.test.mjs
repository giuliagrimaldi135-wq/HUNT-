import test from "node:test";
import assert from "node:assert/strict";
import { relevanceBoost, cvTextOf } from "../rank-fit.mjs";

test("a merchandising assistant comes before a process owner for a merchandising graduate", () => {
  const me = { roles: ["Merchandising", "Buying"], seniority: "internship",
    cvText: cvTextOf({ projects: [{ name: "Retail project", evidence: ["Assortment, pricing and OTB for a pop-up", "Sell-through analysis"] }], experience: [{ role: "Showroom intern", evidence: ["Order entry during the sales campaign"] }] }) };
  const merch = { canonical_title: "Woman Accessories Collection Merchandising Assistant", role_family: "Merchandising", description: "Support the collection merchandising team on assortment, pricing and sell-through analysis." };
  const owner = { canonical_title: "Store Operations Business Process Owner", role_family: "Retail & Retail Operations", description: "Own store processes and KPIs." };
  assert.ok(relevanceBoost(merch, me) >= 5);
  assert.ok(relevanceBoost(merch, me) > relevanceBoost(owner, me));
  assert.equal(relevanceBoost(owner, { roles: [], seniority: "manager" }), 0);
});

test("new offers come first among equally good ones", async () => {
  const { freshnessBoost } = await import("../rank-fit.mjs");
  const now = Date.parse("2026-12-16T12:00:00Z");
  assert.equal(freshnessBoost({ published_at: "2026-12-15T00:00:00Z" }, now), 2);
  assert.equal(freshnessBoost({ published_at: "2026-12-11T00:00:00Z" }, now), 1);
  // No date on the official page: never «new», even if HUNT saw it today.
  assert.equal(freshnessBoost({ first_seen_at: "2026-12-16T00:00:00Z" }, now), 0);
  assert.equal(freshnessBoost({ published_at: "2026-12-06T00:00:00Z" }, now), 0);
  assert.equal(freshnessBoost({ published_at: "2026-11-20T00:00:00Z" }, now), -1);
  assert.equal(freshnessBoost({}, now), 0);
});

test("future publication dates cannot receive a newly posted boost", async () => {
  const {freshnessBoost}=await import("../rank-fit.mjs");
  const now=Date.parse("2026-12-29T01:00:00Z");
  assert.equal(freshnessBoost({published_at:"2026-12-29T01:00:01Z"},now),0);
  assert.equal(freshnessBoost({published_at:"2027-01-10T09:00:00Z"},now),0);
  assert.equal(freshnessBoost({published_at:"2026-12-29T01:00:00Z"},now),2);
  assert.equal(freshnessBoost({published_at:"invalid"},now),0);
  assert.equal(freshnessBoost({published_at:"2026-12-28T12:00:00Z"},NaN),0);
});
