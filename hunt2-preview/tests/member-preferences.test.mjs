import test from "node:test";
import assert from "node:assert/strict";
import { parseBrands, brandMatches, allowedByPreferences, preferredBoost, availabilitySentence, startMonths, STUDY_OPTIONS } from "../member-preferences.mjs";

test("brands typed by the person", () => {
  assert.deepEqual(parseBrands("Prada, Loro Piana;prada\nJacquemus"), ["Prada", "Loro Piana", "Jacquemus"]);
  assert.ok(brandMatches("Prada Group", ["prada"]));
  assert.ok(!brandMatches("Pradaxx", ["Prada"]));
  assert.equal(preferredBoost("Loro Piana", { preferred_brands: ["Loro Piana"] }), 1);
});

test("hide only what the person excluded", () => {
  const intern = { canonical_title: "Merchandising Intern", seniority: "internship" };
  const curricular = { canonical_title: "Stage curricolare Buying", seniority: "internship" };
  assert.ok(allowedByPreferences(intern, "Gucci", {}));
  assert.ok(!allowedByPreferences(intern, "Gucci", { excluded_brands: ["Gucci"] }));
  assert.ok(!allowedByPreferences(curricular, "X", { preferences: { study_status: "graduate" } }));
  assert.ok(allowedByPreferences(curricular, "X", { preferences: { study_status: "studying" } }));
  assert.ok(!allowedByPreferences(intern, "X", { employment_types: ["permanent"] }));
  // Old saved values ("full_time") are not a choice: nothing is hidden.
  assert.ok(allowedByPreferences(intern, "X", { employment_types: ["full_time"] }));
});

test("start date in the letter", () => {
  const now = Date.parse("2026-12-14T10:00:00Z");
  assert.equal(availabilitySentence({ preferences: { available_from: "now" } }, now), "Posso iniziare da subito.");
  assert.equal(availabilitySentence({ preferences: { available_from: "2027-02" } }, now), "Sono disponibile a iniziare da febbraio 2027.");
  assert.equal(availabilitySentence({ preferences: { available_from: "2026-10" } }, now), "Posso iniziare da subito.");
  assert.equal(availabilitySentence({}, now), "");
  assert.equal(startMonths(now)[0][0], "2027-01");
  assert.doesNotMatch(JSON.stringify(STUDY_OPTIONS), /laureata|laureato/);
});
