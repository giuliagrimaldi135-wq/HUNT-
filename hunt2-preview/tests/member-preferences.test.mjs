import test from "node:test";
import assert from "node:assert/strict";
import { parseBrands, brandMatches, allowedByPreferences, preferredBoost, rankBoost, isLargeHouse, avoidedByTraits, AVOID_RULES, availabilitySentence, startMonths, STUDY_OPTIONS } from "../member-preferences.mjs";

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

test("«Cosa vuoi evitare»: every answer hides something", () => {
  const titles = {
    store_sales: "Sales Associate - Milano", social_content: "Social Media Intern", pure_commercial: "Business Development Intern",
    backoffice_admin: "Back Office Assistant", operations_logistics: "Warehouse Associate", constant_customer_contact: "Customer Service Stage",
    technical_it: "Software Engineer Intern",
  };
  for (const [trait, title] of Object.entries(titles)) {
    assert.ok(avoidedByTraits({ canonical_title: title }, [trait]), trait);
    assert.ok(!allowedByPreferences({ canonical_title: title }, "X", { avoid_role_traits: [trait] }), trait);
  }
  // Every option of the question has a rule ("none" excluded).
  assert.deepEqual(Object.keys(AVOID_RULES).sort(), Object.keys(titles).sort());
  assert.ok(!avoidedByTraits({ canonical_title: "Merchandising Intern" }, Object.keys(titles)));
  assert.ok(avoidedByTraits({ canonical_title: "Digital Intern", role_family: "Technology" }, ["technical_it"]));
  assert.ok(allowedByPreferences({ canonical_title: "Social Media Intern" }, "X", { avoid_role_traits: ["none"] }));
});

test("«Tipo di azienda» changes the order", () => {
  assert.ok(isLargeHouse("Prada Group") && isLargeHouse("Tod's Group") && isLargeHouse("LVMH Perfumes & Cosmetics"));
  assert.ok(!isLargeHouse("Khaite") && !isLargeHouse("Mulberry"));
  assert.equal(rankBoost("Khaite", { company_preference: "independent" }), 1);
  assert.equal(rankBoost("Prada Group", { company_preference: "independent" }), 0);
  assert.equal(rankBoost("Prada Group", { company_preference: "large" }), 1);
  assert.equal(rankBoost("Khaite", { company_preference: "both" }), 0);
  // A brand the person loves still comes before the kind of company.
  assert.ok(rankBoost("Prada Group", { company_preference: "independent", preferred_brands: ["Prada"] }) > rankBoost("Khaite", { company_preference: "independent" }));
});
