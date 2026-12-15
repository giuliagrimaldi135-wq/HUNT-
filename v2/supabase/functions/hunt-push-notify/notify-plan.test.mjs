import test from "node:test";
import assert from "node:assert/strict";
import { planNotifications, romeDay, cityWords } from "./notify-plan.mjs";

const now = Date.parse("2026-12-12T08:31:00Z");
const app = (over) => ({ id: "a1", brand: "Prada Group", role: "Merchandising Intern", status: "applied", applied_at: "2026-11-28T09:00:00Z", next_action_at: null, metadata: {}, ...over });

test("interview tomorrow, thank-you and follow-up reminders", () => {
  const tomorrow = planNotifications({ apps: [app({ metadata: { step: "first_interview", step_at: "2026-12-13T09:00:00Z" } })], now });
  assert.match(tomorrow[0].title, /^Primo colloquio domani alle 10:00$/);
  const thanks = planNotifications({ apps: [app({ metadata: { step: "first_interview", step_at: "2026-12-11T09:00:00Z" } })], now });
  assert.equal(thanks[0].title, "Manda il ringraziamento");
  const follow = planNotifications({ apps: [app({ next_action_at: "2026-12-10T09:00:00Z", metadata: { next_action_kind: "follow_up" } })], now });
  assert.equal(follow[0].title, "È il momento del sollecito");
  assert.equal(follow[0].view, "applications");
});

test("never twice, and only what the person chose", () => {
  const apps = [app({ next_action_at: "2026-12-10T09:00:00Z", metadata: { next_action_kind: "follow_up" } })];
  const first = planNotifications({ apps, now });
  assert.equal(planNotifications({ apps, now, sent: new Set([first[0].key]) }).length, 0);
  assert.equal(planNotifications({ apps, now, prefs: { applications: false } }).length, 0);
});

test("offers, news about the person's cities and brands to contact, at most 3", () => {
  const matches = [1, 2, 3, 4].map((i) => ({ job_id: "j" + i, match_score: 70 + i, priority_score: 80 + i, brand: "B" + i, title: "Buying Intern" }));
  const news = [{ id: "n1", title: "Il lusso a fine anno", published_at: "2026-12-12T06:00:00Z" }, { id: "n2", title: "Brave Kid opens first flagship in Milan", published_at: "2026-12-12T05:00:00Z" }];
  const brands = [{ key: "brave-kid", brand: "Brave Kid", cities: ["Milano"], signals: [{ date: "2026-12-10", description: "Primo flagship store a Milano." }] }];
  const out = planNotifications({ matches, news, brands, cities: ["Milano"], now });
  assert.equal(out.length, 3);
  assert.equal(out[0].title, "3 nuove offerte per te");
  assert.deepEqual(out[0].extraKeys, ["job:j4", "job:j3", "job:j2"]);
  assert.equal(out[1].title, "Fashion News dalle tue città");
  assert.match(out[1].body, /Milan/);
  assert.match(out[2].title, /Brave Kid/);
  // A brand in a city the person did not choose is not sent.
  assert.equal(planNotifications({ brands, cities: ["Roma"], now, prefs: { jobs: false, news: false } }).length, 0);
  // Low matches are not offers "for you".
  assert.equal(planNotifications({ matches: [{ job_id: "x", match_score: 50, priority_score: 90 }], now, prefs: { news: false, brands: false } }).length, 0);
});

test("helpers", () => {
  assert.equal(romeDay(Date.parse("2026-12-12T23:30:00Z")), "2026-12-13");
  assert.deepEqual(cityWords(["Parigi", "Lugano"]), ["parigi", "paris", "lugano"]);
});

test("sectors and kinds of work to avoid never reach the phone", () => {
  const now = Date.parse("2026-12-15T09:00:00Z");
  const matches = [
    { job_id: "a", match_score: 90, priority_score: 90, title: "Retail Intern", brand: "Sephora" },
    { job_id: "b", match_score: 88, priority_score: 80, title: "Sales Associate", brand: "Prada" },
    { job_id: "c", match_score: 85, priority_score: 70, title: "Buying Intern", brand: "Prada" },
  ];
  const plan = planNotifications({ matches, avoidSectors: ["beauty"], avoidTraits: ["store_sales"], now });
  const jobs = plan.find((n) => n.kind === "jobs");
  assert.deepEqual(jobs.extraKeys, ["job:c"]);
  const brands = [{ key: "k1", brand: "Glossier", cities: ["Milano"], signals: [{ date: "2026-12-14", description: "Primo negozio." }] }];
  assert.ok(!planNotifications({ brands, cities: ["Milano"], avoidSectors: ["beauty"], now }).some((n) => n.kind === "brands"));
  assert.ok(planNotifications({ brands, cities: ["Milano"], now }).some((n) => n.kind === "brands"));
});
