import test from "node:test";
import assert from "node:assert/strict";
import { latestMoment, whatItMeans, whyForYou, timingLever } from "../outreach-why.mjs";

const lead = { brand: "Label", area: "Retail / Merchandising", cities: ["Milano"], evidence: [
  { date: "2026-11-01", type: "collection_and_brand_space", description: "Collezione", url: "https://a" },
  { date: "2026-12-09", type: "first_permanent_store", description: "Primo negozio", url: "https://b" },
  { date: "2026-12-10", type: "company_profile_verification", description: "Profilo", url: "https://c" },
] };

test("the newest commercial fact leads; profile checks are not news", () => {
  assert.equal(latestMoment(lead).url, "https://b");
  assert.match(whatItMeans(lead), /negozio diretto/);
});

test("why it matters for the person: their city, their areas, their CV", () => {
  const t = whyForYou(lead, { cities: ["Milano"], roles: ["Merchandising"], cvHighlight: "assortimenti (Stage)" });
  assert.match(t, /È a Milano, una delle città dove vuoi lavorare/);
  assert.match(t, /merchandising/);
  assert.match(t, /assortimenti \(Stage\)/);
  assert.match(whyForYou(lead, { relocation: ["Milano"] }), /ti trasferiresti/);
});

test("cost of waiting is explained with the real age of the news", () => {
  assert.match(timingLever(lead, Date.parse("2026-12-11")), /^Sono passati 2 giorni: .*aspettare significa competere/);
});
