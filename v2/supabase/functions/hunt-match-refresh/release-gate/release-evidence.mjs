// Offline evidence checker for the staged .6 matcher. Never calls Supabase,
// GitHub, or the network; never authorizes or performs a deployment.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const manifest = JSON.parse(readFileSync(new URL("./release-manifest.json", import.meta.url), "utf8"));
const HOUR = 3_600_000, STEP = 3 * HOUR, DAY = 24 * HOUR, MINUTE = 60_000;
// The previous production incident was on 21 December; do not count earlier days.
const FIRST_COMPLETE_STABLE_DAY = Date.parse("2026-12-22T00:00:00Z");
const date = value => typeof value === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN;
const int = value => Number.isSafeInteger(value) && value >= 0;
const sha = value => typeof value === "string" && /^[0-9a-f]{40}$/.test(value);
const bounded = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const scheduled = ms => Number.isFinite(ms) && new Date(ms).getUTCHours() % 3 === 0 &&
  new Date(ms).getUTCMinutes() === 43 && new Date(ms).getUTCSeconds() === 0 && ms % 1000 === 0;
function latestDue(now) {
  // Allow 20 minutes for dispatch/response and closure of its hourly bucket.
  const cutoff = now - 20 * MINUTE;
  const base = Math.floor(cutoff / STEP) * STEP + 43 * MINUTE;
  return base <= cutoff ? base : base - STEP;
}
const checks = () => {
  const issues = [];
  return { issues, require: (condition, code) => { if (!condition) issues.push(code); } };
};
export function verifyCandidateFiles(root = fileURLToPath(new URL("../", import.meta.url))) {
  return Object.entries(manifest.files).filter(([filename, expected]) => {
    try {
      const file = readFileSync(resolve(root, filename));
      const hash = createHash("sha1").update("blob " + file.length + "\0").update(file).digest("hex");
      return hash !== expected;
    } catch { return true; }
  }).map(([name]) => name);
}
// A cron dispatch status is NOT the HTTP status. Evidence must come from the
// correlated pg_net response, function log window and exact hourly bucket.
export function checkRun(run, { engine, version, mode, previousFullAt, now } = {}) {
  const c = checks(), at = date(run?.scheduledAt);
  c.require(scheduled(at) && at <= now, "scheduled_time");
  c.require(run?.dispatchStatus === "succeeded" && bounded(date(run?.dispatchAt), at, at + 5 * MINUTE), "cron_dispatch");
  c.require(run?.httpCorrelated === true && run?.httpStatus === 200 && run?.timedOut === false &&
    bounded(date(run?.httpAt), at, at + 10 * MINUTE), "actual_http_200");
  c.require(run?.edgeVersion === version && Number.isInteger(version) && version > 0 &&
    run?.edgeHttpStatus === 200 && run?.logsChecked === true &&
    [null, "EventLoopCompleted"].includes(run?.shutdownReason), "edge_logs_and_shutdown");
  const actualMode = run?.body?.mode;
  c.require(run?.body?.ok === true && (mode ? mode === actualMode : ["incremental", "skipped"].includes(actualMode)), "response_mode");
  const meter = run?.telemetry;
  c.require(date(meter?.bucket) === Math.floor(at / HOUR) * HOUR && now >= date(meter?.bucket) + HOUR && meter?.runs === 1 &&
    meter?.errorRuns === 0 && meter?.emptyRuns === 0 && int(meter?.bytes) && meter.bytes > 0, "hourly_telemetry");
  const state = run?.state;
  c.require(state?.engine === engine && int(state?.matchCount), "state_identity");
  const updated = date(state?.updatedAt), full = date(state?.fullAt);
  c.require(Number.isFinite(full) && full <= updated && updated <= now, "state_chronology");
  if (actualMode === "skipped") {
    // Successful no-change runs intentionally do not write state.
    c.require(run?.body?.modeReason === "no_input_changed" && Number.isFinite(updated) && updated < at &&
      at - updated <= DAY, "skipped_state_evidence");
  } else {
    c.require(run?.body?.stateSaved === true && bounded(updated, at, at + 10 * MINUTE), "state_saved_this_run");
  }
  if (mode === "full") {
    c.require(bounded(full, at, at + 10 * MINUTE) && full > date(previousFullAt), "new_full_timestamp");
    c.require(run?.body?.modeReason === "no_valid_state" && run?.body?.digestsAvailable === true, "expected_engine_change_full");
  } else {
    c.require(full < at, "no_unexpected_full");
    if (previousFullAt !== undefined) c.require(full === date(previousFullAt), "unexpected_full_timestamp");
  }
  return c.issues;
}
export function checkBudget(budget, now) {
  const c = checks(), end = date(budget?.windowEnd), latestClosedHour = Math.floor(now / HOUR) * HOUR;
  c.require(end === latestClosedHour && budget?.hours === 24 && int(budget?.meteredBytes) &&
    int(budget?.runs) && budget.runs > 0 && budget?.errorRuns === 0 && budget?.emptyRuns === 0,
    "fresh_complete_meter_window");
  c.require(budget?.quotaSuspended === false && budget?.quotaHttpStatus === 200 &&
    bounded(date(budget?.quotaCheckedAt), now - HOUR, now), "quota_probe");
  c.require(budget?.officialEgressReviewed === true && budget?.guardTrusted === true &&
    budget?.guardSafeForTrial === true && bounded(date(budget?.guardReviewedAt), now - HOUR, now),
    "official_egress_and_guard_review");
  // Deliberately reserve *all* trial bytes instead of subtracting the normal
  // incremental run; 25 MB incl. margin over 19.02 MB synthetic read estimate.
  // This is a conservative planning rule, not a measured runtime ceiling.
  const projected = int(budget?.meteredBytes) ? budget.meteredBytes + manifest.fullPlanningReserveBytes : null;
  c.require(projected !== null && projected < manifest.dailyTargetBytes, "trial_budget_headroom");
  return { issues: c.issues, projectedMeteredBytes: projected };
}
export function checkWeek(days, now) {
  const c = checks();
  const end = Math.floor(now / DAY) * DAY;
  c.require(Number.isFinite(end) && end - 7*DAY >= FIRST_COMPLETE_STABLE_DAY && Array.isArray(days) && days.length === 7, "seven_closed_days_after_rollback");
  if (Number.isFinite(end) && Array.isArray(days) && days.length === 7) {
    for (let i = 0; i < 7; i++) {
      const d = days[i], expected = new Date(end - (7-i)*DAY).toISOString().slice(0,10);
      c.require(d?.dayUtc === expected && d?.hours === 24 && int(d?.meteredBytes) &&
        d.meteredBytes < manifest.dailyTargetBytes &&
        int(d?.runs) && d.runs > 0 && d?.quotaPauses === 0 && d?.http402 === 0 &&
        d?.unexplainedAlerts === 0 && d?.evidenceComplete === true && d?.officialEgressReviewed === true &&
        int(d?.officialEgressBytes) && d.officialEgressBytes < 100_000_000, "day_"+expected);
    }
  }
  return c.issues;
}
export function evaluateEvidence(e, mismatchedFiles, evaluationTime = Date.now()) {
  const c = checks(), now = date(e?.observedAt);
  const fresh = bounded(now, evaluationTime - 30*MINUTE, evaluationTime);
  c.require(fresh, "observation_fresh");
  c.require(Array.isArray(mismatchedFiles) && mismatchedFiles.length === 0, "pinned_candidate_files");
  const quality = e?.quality;
  c.require(quality?.candidateCommit === manifest.candidateCommit &&
    sha(quality?.ciHead) && quality?.ciFilesVerifiedAgainstManifest === true &&
    quality?.ciSuccess === true && int(quality?.applicable) &&
    quality.applicable >= 30 && quality?.passedApplicable === quality.applicable &&
    quality?.criticalApplicable === 0 && int(quality?.syntheticCvVersions) &&
    quality.syntheticCvVersions >= 20, "pinned_quality_evidence");
  c.require(e?.cron?.active === true && e?.cron?.schedule === manifest.expectedSchedule, "unchanged_active_cron");
  const budget = checkBudget(e?.budget, now);
  c.issues.push(...budget.issues);
  c.require(e?.rollback?.source === manifest.rollbackCommit && e?.rollback?.filesVerified === true &&
    e?.rollback?.planReviewed === true && e?.coordinationReviewed === true, "rollback_and_coordination");
  const runs = e?.baselineRuns;
  c.require(Array.isArray(runs) && runs.length === 2, "two_latest_baseline_runs");
  if (Array.isArray(runs) && runs.length === 2) {
    c.require(date(runs[0]?.scheduledAt) === latestDue(now)-STEP &&
      date(runs[1]?.scheduledAt) === latestDue(now), "consecutive_latest_baseline_runs");
    for (let i = 0; i < 2; i++) c.issues.push(...checkRun(runs[i], {
      engine: manifest.rollbackEngine, version: manifest.rollbackVersion, now,
      ...(i ? {previousFullAt:runs[0]?.state?.fullAt} : {})
    }).map(code => "baseline_"+(i+1)+"_"+code));
  }
  const weekIssues = checkWeek(e?.days, now);
  if (!fresh) weekIssues.push("observation_fresh");
  // Even a clean result cannot authorize a production change.
  return { status:c.issues.length ? "BLOCKED" : "READY_FOR_EXPLICIT_APPROVAL",
    issues:c.issues, mismatchedFiles, projectedMeteredBytes:budget.projectedMeteredBytes,
    sevenDayGate: weekIssues.length ? "INCOMPLETE" : "PASS", sevenDayIssues:weekIssues,
    deployAuthorized:false };
}
export function evaluateTrial(e, mismatchedFiles, evaluationTime = Date.now()) {
  const c = checks(), now = date(e?.observedAt), deployed = date(e?.deployedAt);
  c.require(bounded(now, evaluationTime - 30*MINUTE, evaluationTime), "observation_fresh");
  c.require(Array.isArray(mismatchedFiles) && mismatchedFiles.length === 0 &&
    e?.deployedCommit === manifest.candidateCommit && Number.isInteger(e?.edgeVersion) &&
    e.edgeVersion > manifest.rollbackVersion, "candidate_identity");
  c.require(e?.approvedExplicitly === true && e?.cron?.active === true &&
    e?.cron?.schedule === manifest.expectedSchedule, "authorization_and_schedule");
  const priorFull = date(e?.previousFullAt);
  c.require(Number.isFinite(now) && Number.isFinite(deployed) && deployed < now &&
    Number.isFinite(priorFull) && priorFull < deployed, "trial_time");
  const due = Math.floor(deployed / STEP) * STEP + 43 * MINUTE;
  const first = due > deployed ? due : due + STEP;
  const runs = e?.trialRuns;
  const waitingForFirst = Array.isArray(runs) && runs.length === 0 && Number.isFinite(first) && latestDue(now) < first;
  c.require(waitingForFirst || (Array.isArray(runs) && runs.length >= 1 && runs.length <= 2), "first_scheduled_trial_runs");
  if (Array.isArray(runs) && runs.length >= 1 && runs.length <= 2) {
    for (let i = 0; i < runs.length; i++) {
      c.require(date(runs[i]?.scheduledAt) === first+i*STEP, "trial_"+(i+1)+"_scheduled_sequence");
      c.issues.push(...checkRun(runs[i], { engine:manifest.candidateEngine,version:e.edgeVersion,now,
        ...(i===0?{mode:"full",previousFullAt:e.previousFullAt}:{previousFullAt:runs[0]?.state?.fullAt})
      }).map(code=>"trial_"+(i+1)+"_"+code));
    }
    const last = runs[runs.length-1], aggregate = last?.aggregate;
    c.require(int(aggregate?.matchCount) && aggregate?.inactiveMatches === 0 && aggregate?.otherModelRows === 0 &&
      (aggregate.matchCount === last?.state?.matchCount || aggregate.differenceReviewed === true), "trial_aggregate_integrity");
    const fullBytes = runs[0]?.telemetry?.bytes;
    c.require(int(fullBytes) && fullBytes <= manifest.fullPlanningReserveBytes, "trial_full_meter_limit");
  }
  c.require(e?.quotaSuspended === false && e?.quotaHttpStatus === 200 &&
    bounded(date(e?.quotaCheckedAt), now-HOUR, now), "trial_quota_probe");
  const expiredSecond = Number.isFinite(first) && latestDue(now) >= first+STEP;
  if (expiredSecond) c.require(runs?.length === 2, "missing_due_followup_run");
  const status = c.issues.length ? "HOLD_AND_REVIEW_ROLLBACK" : waitingForFirst ? "SCHEDULED_TRIAL_PENDING" : runs.length === 2 ? "TWO_SCHEDULED_RUNS_VERIFIED" : "FIRST_FULL_VERIFIED_FOLLOWUP_PENDING";
  return {status,issues:c.issues,rollbackAuthorized:false,commercialLaunchAuthorized:false};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const evidence = JSON.parse(readFileSync(process.argv[2], "utf8"));
    const mismatched = verifyCandidateFiles();
    if (!["preflight","trial"].includes(evidence?.phase)) throw Error("phase must be preflight or trial");
    const result = evidence.phase === "trial" ? evaluateTrial(evidence,mismatched) : evaluateEvidence(evidence,mismatched);
    console.log(JSON.stringify(result,null,2));
    if (["BLOCKED","HOLD_AND_REVIEW_ROLLBACK"].includes(result.status)) process.exitCode = 2;
  } catch (error) {
    console.error("Invalid evidence:",error.message);
    process.exitCode = 2;
  }
}
