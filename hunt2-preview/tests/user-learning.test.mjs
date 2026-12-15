import test from "node:test";
import assert from "node:assert/strict";
import { learnFromFeedback, learnedBoost, learnedSummary } from "../user-learning.mjs";

const job = (title, area, company, city = "Milano", seniority = "entry_level") => ({ canonical_title: title, role_family: area, city, seniority, companies: { name: company } });

test("saved and applied offers push similar ones up; ignored ones with a reason push them down", () => {
  const rows = [
    { feedback_type: "apply", jobs: job("Junior Buyer", "Buying", "Prada Group") },
    { feedback_type: "save", jobs: job("Buying Assistant", "Buying", "Valentino") },
    { feedback_type: "hide", details: { reason: "role" }, jobs: job("Visual Merchandiser", "Visual Merchandising", "Moncler Group") },
    { feedback_type: "hide", details: { reason: "city" }, jobs: job("Merchandising Intern", "Merchandising", "Burberry", "London") },
    { feedback_type: "hide", details: { reason: "brand" }, jobs: job("Planner", "Planning & Allocation", "Example Brand") },
  ];
  const m = learnFromFeedback(rows);
  assert.equal(m.signals, 5);
  assert.ok(learnedBoost({ canonical_title: "Buyer", role_family: "Buying", city: "Roma", company: "Tod's" }, m) > 0);
  assert.ok(learnedBoost({ canonical_title: "Visual Merchandiser", role_family: "Visual Merchandising", city: "Roma", company: "Tod's" }, m) < 0);
  assert.ok(learnedBoost({ canonical_title: "Stock Specialist", role_family: "Retail & Retail Operations", city: "London", company: "Tod's" }, m) < 0);
  assert.equal(learnedBoost({ canonical_title: "Planner", role_family: "Other", city: "Roma", company: "Example Brand" }, m), -3);
  // No signals: nothing changes.
  assert.equal(learnedBoost({ canonical_title: "Buyer" }, learnFromFeedback([])), 0);
  const s = learnedSummary(m, rows);
  const low = (a) => a.map((x) => x.toLowerCase());
  assert.ok(low(s.likes).includes("buying"));
  assert.ok(s.dislikes.includes("Example Brand") && s.dislikes.includes("London"));
  assert.ok(!low(s.dislikes).includes("merchandising"), "a visual merchandiser is not merchandising");
});
