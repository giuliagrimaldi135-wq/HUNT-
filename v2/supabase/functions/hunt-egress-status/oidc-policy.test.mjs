import test from "node:test";
import assert from "node:assert/strict";
import { allowedMonitorClaims, monitorDecision, loggableClaims, monitorView, ISSUER, AUDIENCE, WORKFLOW_REF } from "./oidc-policy.mjs";

// Shape of a real token of a normal (non-reusable) job: job_workflow_ref is the same file.
const good = { iss: ISSUER, aud: AUDIENCE, repository: "giuliagrimaldi135-wq/HUNT-", repository_id: "1442108359",
  repository_owner_id: "351166990", ref: "refs/heads/main", workflow_ref: WORKFLOW_REF, job_workflow_ref: WORKFLOW_REF,
  event_name: "schedule", sub: "repo:giuliagrimaldi135-wq/HUNT-:ref:refs/heads/main" };

test("the guard workflow on main of this repository is accepted", () => {
  assert.equal(allowedMonitorClaims(good), true);
  assert.equal(allowedMonitorClaims({ ...good, event_name: "workflow_dispatch" }), true);
  assert.equal(allowedMonitorClaims({ ...good, aud: ["x", AUDIENCE] }), true);
  const { job_workflow_ref, ...withoutJob } = good;
  assert.equal(allowedMonitorClaims(withoutJob), true);
});
test("the identity is workflow_ref; a reusable workflow from elsewhere cannot borrow it", () => {
  assert.equal(monitorDecision({ ...good, workflow_ref: "giuliagrimaldi135-wq/HUNT-/.github/workflows/other.yml@refs/heads/main" }), "workflow_ref");
  assert.equal(monitorDecision({ ...good, job_workflow_ref: "someone/tools/.github/workflows/reusable.yml@refs/heads/main" }), "job_workflow_ref");
  assert.equal(monitorDecision({ ...good, workflow_ref: WORKFLOW_REF.replace("@refs/heads/main", "@refs/heads/claude/x") }), "workflow_ref");
});
test("forks, re-created repositories, other branches, pull requests and other audiences are refused", () => {
  assert.equal(monitorDecision({ ...good, repository: "someone/HUNT-" }), "repository");
  assert.equal(monitorDecision({ ...good, repository_id: "1" }), "repository_id");
  assert.equal(monitorDecision({ ...good, repository_owner_id: "2" }), "repository_id");
  assert.equal(monitorDecision({ ...good, ref: "refs/heads/claude/x" }), "ref");
  assert.equal(monitorDecision({ ...good, event_name: "pull_request" }), "event");
  assert.equal(monitorDecision({ ...good, aud: "https://github.com/giuliagrimaldi135-wq" }), "audience");
  assert.equal(monitorDecision({ ...good, iss: "https://evil.example" }), "issuer");
  assert.equal(monitorDecision(null), "no_claims");
});
test("logged claims never include the subject token pieces beyond identity fields", () => {
  const logged = loggableClaims({ ...good, jti: "secret-ish", actor: "someone" });
  assert.equal(logged.workflow_ref, WORKFLOW_REF);
  assert.equal("jti" in logged || "actor" in logged || "sub" in logged, false);
});
test("the response carries only level, codes and time", () => {
  assert.deepEqual(monitorView({ ok: false, level: "minimal", alerts: ["telemetry_untrusted"], info: [], checked_at: "t", extra: 1 }),
    { ok: false, level: "minimal", alerts: ["telemetry_untrusted"], info: [], checked_at: "t" });
  assert.deepEqual(monitorView(null), { ok: false, level: null, alerts: [], info: [], checked_at: null });
});
