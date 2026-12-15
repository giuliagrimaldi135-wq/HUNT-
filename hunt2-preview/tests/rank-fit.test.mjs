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
