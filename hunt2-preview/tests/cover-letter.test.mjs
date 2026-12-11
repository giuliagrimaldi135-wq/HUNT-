import test from "node:test";
import assert from "node:assert/strict";
import { prepareCoverLetter, vacancyHighlights } from "../cover-letter.mjs";

const description = "As Merchandising Intern you will support the team on assortment planning and product mix, prepare weekly sales analysis and sell-through reports, monitor stock levels and allocation across the store network, and collaborate with buying on collection reviews. Requirements: degree in fashion management, fluent English.";
const job = { canonical_title: "Merchandising Intern", description, companies: { name: "Example Maison" } };
const cv = { parsed_profile: { profile_confirmed_by_user: true,
  experience: [{ company: "Showroom Example", role: "Sales intern", evidence: ["Entered sales campaign orders using product codes", "Stock allocation and inventory management"] }],
  projects: [{ name: "Gucci academic project", evidence: ["Merchandising mix and assortment", "Capsule collection planning and product costing"] }],
  education: [{ program: "Fashion Management", school: "Example School" }] } };

test("letter uses only duties written in the vacancy and confirmed CV evidence", () => {
  const r = prepareCoverLetter({ job, cv, name: "Giulia Prova" });
  assert.ok(r.text, r.reason);
  assert.match(r.text, /Example Maison/);
  assert.match(r.text, /Merchandising Intern/);
  assert.match(r.text, /Gucci|Showroom Example/);
  assert.match(r.text, /Giulia Prova$/);
  assert.match(r.subject, /^Candidatura — Merchandising Intern — Giulia Prova$/);
  assert.doesNotMatch(r.text, /\b(30%|leadership|C1|raddoppiat|portata)\b/i);
  assert.ok(r.evidence.length > 0);
});

test("no letter without confirmed CV, real vacancy text or linked evidence", () => {
  assert.ok(prepareCoverLetter({ job, cv: null, name: "A B" }).reason);
  assert.ok(prepareCoverLetter({ job, cv: { parsed_profile: { ...cv.parsed_profile, profile_confirmed_by_user: false } }, name: "A B" }).needsVerification);
  assert.match(prepareCoverLetter({ job: { ...job, description: "Short." }, cv, name: "A B" }).reason, /troppo breve/);
  const unrelated = { parsed_profile: { profile_confirmed_by_user: true, experience: [{ company: "Bar", evidence: ["Served coffee to customers"] }], projects: [] } };
  assert.match(prepareCoverLetter({ job, cv: unrelated, name: "A B" }).reason, /non ci sono esperienze/);
});

test("vacancy activities are recognised in English and Italian", () => {
  assert.ok(vacancyHighlights("Analisi delle vendite e gestione delle giacenze").length >= 2);
  assert.deepEqual(vacancyHighlights("We are a great company"), []);
});
