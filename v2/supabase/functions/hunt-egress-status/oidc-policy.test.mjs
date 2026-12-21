import test from "node:test";
import assert from "node:assert/strict";
import { allowedMonitorClaims, monitorView, ISSUER, AUDIENCE } from "./oidc-policy.mjs";

const good = { iss: ISSUER, aud: AUDIENCE, repository: "giuliagrimaldi135-wq/HUNT-", ref: "refs/heads/main",
  job_workflow_ref: "giuliagrimaldi135-wq/HUNT-/.github/workflows/hunt-supabase-guard.yml@refs/heads/main", event_name: "schedule" };

test("only the guard workflow on main of this repository is accepted", () => {
  assert.equal(allowedMonitorClaims(good), true);
  assert.equal(allowedMonitorClaims({ ...good, event_name: "workflow_dispatch" }), true);
  assert.equal(allowedMonitorClaims({ ...good, aud: ["x", AUDIENCE] }), true);
});
test("forks, other branches, other workflows, pull requests and other audiences are refused", () => {
  assert.equal(allowedMonitorClaims({ ...good, repository: "someone/HUNT-" }), false);
  assert.equal(allowedMonitorClaims({ ...good, ref: "refs/heads/claude/x" }), false);
  assert.equal(allowedMonitorClaims({ ...good, job_workflow_ref: "giuliagrimaldi135-wq/HUNT-/.github/workflows/other.yml@refs/heads/main" }), false);
  assert.equal(allowedMonitorClaims({ ...good, event_name: "pull_request" }), false);
  assert.equal(allowedMonitorClaims({ ...good, aud: "https://github.com/giuliagrimaldi135-wq" }), false);
  assert.equal(allowedMonitorClaims({ ...good, iss: "https://evil.example" }), false);
  assert.equal(allowedMonitorClaims(null), false);
});
test("the response carries only level, codes and time", () => {
  assert.deepEqual(monitorView({ ok: false, level: "minimal", alerts: ["telemetry_untrusted"], info: [], checked_at: "t", extra: 1 }),
    { ok: false, level: "minimal", alerts: ["telemetry_untrusted"], info: [], checked_at: "t" });
  assert.deepEqual(monitorView(null), { ok: false, level: null, alerts: [], info: [], checked_at: null });
});
