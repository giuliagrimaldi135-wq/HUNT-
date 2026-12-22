// Product-level notification regression tests. No network, credentials or database.
// Run: node --test v2/supabase/functions/hunt-push-notify/notify-plan.product.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { planNotifications, cityWords } from "./notify-plan.mjs";

const now = Date.parse("2026-12-22T11:00:00Z");
const match = (id, priority = 90) => ({ job_id: id, title: "Merchandising Intern", brand: "Gucci", match_score: 85, priority_score: priority });
const applied = (id, followup = "2026-12-21T11:00:00Z") => ({ id, brand: "Gucci", role: "Merchandising Intern", metadata: { step: "applied", next_action_kind: "follow_up" }, next_action_at: followup });

test("notification categories respect explicit user opt-out", () => {
  const result = planNotifications({ now, matches: [match(1)], apps: [applied(1)], prefs: { applications: false, jobs: false, news: false, brands: false } });
  assert.deepEqual(result, []);
});

test("notifications prioritize applications before new jobs", () => {
  const result = planNotifications({ now, apps: [applied(1)], matches: [match(1)], prefs: { news: false, brands: false } });
  assert.deepEqual(result.map((x) => x.kind), ["applications", "jobs"]);
  assert.match(result[0].title, /sollecito/i);
});

test("at most three notifications are returned per scheduled run", () => {
  const apps = [1, 2, 3, 4, 5].map((id) => applied(id));
  const result = planNotifications({ now, apps, matches: [match(6)], max: 3, prefs: { news: false, brands: false } });
  assert.equal(result.length, 3);
  assert.ok(result.every((item) => item.kind === "applications"));
});

test("previously sent keys suppress follow-up and job digest duplicates", () => {
  const first = planNotifications({ now, apps: [applied(1)], matches: [match(2)], prefs: { news: false, brands: false } });
  const sent = new Set(first.flatMap((item) => [item.key, ...(item.extraKeys || [])]));
  assert.deepEqual(planNotifications({ now, apps: [applied(1)], matches: [match(2)], sent, prefs: { news: false, brands: false } }), []);
});

test("muted sectors are excluded from job notifications", () => {
  const matches = [
    { ...match(1), title: "Beauty Advisor" },
    { ...match(2), title: "Merchandising Intern" },
  ];
  const result = planNotifications({ now, matches, avoidSectors: ["beauty"], prefs: { applications: false, news: false, brands: false } });
  assert.equal(result.length, 1);
  assert.match(result[0].body, /Merchandising Intern/);
});

test("Italian and English city aliases are used for notifications", () => {
  assert.deepEqual(new Set(cityWords(["Milano", "Roma"])), new Set(["milano", "milan", "roma", "rome"]));
});
