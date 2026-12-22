import test from "node:test";
import assert from "node:assert/strict";
import { manifest, verifyCandidateFiles, evaluateEvidence as assessPreflight, evaluateTrial as assessTrial, checkWeek } from "./release-evidence.mjs";
const now="2026-12-22T18:05:00Z", previousFull="2026-12-21T21:43:02Z";
const evaluateEvidence=(e,mismatch)=>assessPreflight(e,mismatch,Date.parse(e?.observedAt||now));
const evaluateTrial=(e,mismatch)=>assessTrial(e,mismatch,Date.parse(e?.observedAt||now));
const v30=manifest.rollbackEngine, candidate=manifest.candidateEngine;
const add=(date,ms)=>new Date(Date.parse(date)+ms).toISOString();
const hour=date=>date.slice(0,13)+":00:00Z";
function run(at,{engine=v30,version=30,mode="incremental",fullAt=previousFull,updatedAt=add(at,3000)}={}){
 return {scheduledAt:at,dispatchAt:add(at,100),dispatchStatus:"succeeded",httpCorrelated:true,httpStatus:200,timedOut:false,
  httpAt:add(at,5000),edgeVersion:version,edgeHttpStatus:200,logsChecked:true,shutdownReason:null,
  body:{ok:true,mode,modeReason:mode==="full"?"no_valid_state":mode==="skipped"?"no_input_changed":"unchanged_users",digestsAvailable:true,...(mode==="skipped"?{}:{stateSaved:true})},
  telemetry:{bucket:hour(at),runs:1,errorRuns:0,emptyRuns:0,bytes:mode==="full"?19_500_000:3_500_000},
  state:{engine,updatedAt,fullAt,matchCount:200},aggregate:{matchCount:200,inactiveMatches:0,otherModelRows:0}};
}
function days(){
 return Array.from({length:7},(_,i)=>({dayUtc:"2026-12-"+(22+i),hours:24,meteredBytes:40_000_000,runs:70,quotaPauses:0,http402:0,unexplainedAlerts:0,evidenceComplete:true,officialEgressReviewed:true,officialEgressBytes:50_000_000}));
}
function baseline(){
 return {phase:"preflight",observedAt:now,quality:{candidateCommit:manifest.candidateCommit,ciHead:manifest.candidateCommit,
  ciFilesVerifiedAgainstManifest:true,ciSuccess:true,applicable:66,passedApplicable:66,criticalApplicable:0,syntheticCvVersions:42},
  cron:{active:true,schedule:manifest.expectedSchedule},
  budget:{windowEnd:"2026-12-22T18:00:00Z",hours:24,meteredBytes:34_000_000,runs:79,errorRuns:0,emptyRuns:0,quotaSuspended:false,quotaHttpStatus:200,quotaCheckedAt:"2026-12-22T17:39:00Z",officialEgressReviewed:true,guardTrusted:true,guardSafeForTrial:true,guardReviewedAt:"2026-12-22T18:01:00Z"},
  rollback:{source:manifest.rollbackCommit,filesVerified:true,planReviewed:true},coordinationReviewed:true,
  baselineRuns:[run("2026-12-22T12:43:00Z"),run("2026-12-22T15:43:00Z")],days:days()};
}
function trial(){
 const fullAt="2026-12-22T18:43:03Z";
 return {phase:"trial",observedAt:"2026-12-22T22:03:00Z",deployedAt:"2026-12-22T18:20:00Z",deployedCommit:manifest.candidateCommit,
  previousFullAt:previousFull,edgeVersion:31,approvedExplicitly:true,cron:{active:true,schedule:manifest.expectedSchedule},
  quotaSuspended:false,quotaHttpStatus:200,quotaCheckedAt:"2026-12-22T21:39:00Z",trialRuns:[
   run("2026-12-22T18:43:00Z",{engine:candidate,version:31,mode:"full",fullAt}),
   run("2026-12-22T21:43:00Z",{engine:candidate,version:31,mode:"skipped",fullAt,updatedAt:fullAt})]};
}
test("candidate evidence clean: only ready to ask for approval, never authorizes",()=>{
 const r=evaluateEvidence(baseline(),[]);assert.equal(r.status,"READY_FOR_EXPLICIT_APPROVAL");assert.equal(r.deployAuthorized,false);assert.equal(r.sevenDayGate,"INCOMPLETE");assert.deepEqual(checkWeek(days(),Date.parse("2026-12-29T00:00:00Z")),[]);assert.equal(r.projectedMeteredBytes,59_000_000);
});
test("a stale or future snapshot never authorizes or confirms a trial",()=>{
 const e=baseline();assert.ok(assessPreflight(e,[],Date.parse("2026-12-22T19:00:00Z")).issues.includes("observation_fresh"));
 assert.ok(assessPreflight(e,[],Date.parse("2026-12-22T18:00:00Z")).issues.includes("observation_fresh"));
 assert.ok(assessTrial(trial(),[],Date.parse("2026-12-23T00:00:00Z")).issues.includes("observation_fresh"));
});
test("actual 46.28 MB + 25 MB reserve is blocked independently of clean metering",()=>{
 const e=baseline();e.budget.meteredBytes=46_277_136;e.budget.officialEgressReviewed=false;e.budget.guardTrusted=false;
 const r=evaluateEvidence(e,[]);assert.equal(r.status,"BLOCKED");assert.equal(r.projectedMeteredBytes,71_277_136);
 assert.ok(r.issues.includes("trial_budget_headroom"));assert.ok(r.issues.includes("official_egress_and_guard_review"));
});
test("cron succeeded with pg_net 546 and CPU shutdown cannot pass",()=>{
 const e=baseline(),r=e.baselineRuns[1];r.httpStatus=546;r.edgeHttpStatus=546;r.shutdownReason="CPUTime";
 const result=evaluateEvidence(e,[]);assert.ok(result.issues.includes("baseline_2_actual_http_200"));assert.ok(result.issues.includes("baseline_2_edge_logs_and_shutdown"));
});
test("uncorrelated 200, stale telemetry and outdated snapshot fail closed",()=>{
 const e=baseline();e.baselineRuns[1].httpCorrelated=false;e.baselineRuns[1].telemetry.bucket="2026-12-22T14:00:00Z";e.budget.windowEnd="2026-12-22T17:00:00Z";
 const r=evaluateEvidence(e,[]);assert.ok(r.issues.includes("baseline_2_actual_http_200"));assert.ok(r.issues.includes("baseline_2_hourly_telemetry"));assert.ok(r.issues.includes("fresh_complete_meter_window"));
});
test("missing and contradictory data, altered artifacts and stale CI do not pass",()=>{
 const e=baseline();e.quality.ciFilesVerifiedAgainstManifest=false;e.rollback.filesVerified=false;e.baselineRuns[1].body.stateSaved=false;
 const r=evaluateEvidence(e,["index.ts"]);assert.equal(r.status,"BLOCKED");for(const k of ["pinned_candidate_files","pinned_quality_evidence","rollback_and_coordination","baseline_2_state_saved_this_run"])assert.ok(r.issues.includes(k));
 assert.equal(evaluateEvidence({},[]).status,"BLOCKED");assert.equal(evaluateEvidence(null,[]).status,"BLOCKED");
});
test("skip does not require state write but must prove the same engine and prior state",()=>{
 const e=baseline();e.baselineRuns[1]=run("2026-12-22T15:43:00Z",{mode:"skipped",updatedAt:"2026-12-22T12:43:03Z"});
 assert.equal(evaluateEvidence(e,[]).status,"READY_FOR_EXPLICIT_APPROVAL");
 e.baselineRuns[1].state.updatedAt="2026-12-22T15:43:00Z";assert.ok(evaluateEvidence(e,[]).issues.includes("baseline_2_skipped_state_evidence"));
});
test("not yet seven days: neither missing day nor gaps / duplicated day / budget exceed passes",()=>{
 const e=baseline();e.days=e.days.slice(0,6);assert.equal(evaluateEvidence(e,[]).sevenDayGate,"INCOMPLETE");
 const dateWeek=Date.parse("2026-12-29T00:00:00Z");
 const different=days();different[6].dayUtc=different[5].dayUtc;assert.ok(checkWeek(different,dateWeek).length);
 different[6]=days()[6];different[6].meteredBytes=60_000_000;assert.ok(checkWeek(different,dateWeek).length);
 assert.ok(checkWeek(days(),NaN).length);
 const missing=days();missing[5].officialEgressReviewed=false;assert.ok(checkWeek(missing,dateWeek).length);
});
test("candidate full followed by correctly skipped run verifies only two runs, not launch",()=>{
 const r=evaluateTrial(trial(),[]);assert.equal(r.status,"TWO_SCHEDULED_RUNS_VERIFIED");assert.equal(r.commercialLaunchAuthorized,false);
});
test("candidate full pending, then one verified run with followup not due",()=>{
 const e=trial();e.observedAt="2026-12-22T18:22:00Z";e.quotaCheckedAt="2026-12-22T18:21:00Z";e.trialRuns=[];
 assert.equal(evaluateTrial(e,[]).status,"SCHEDULED_TRIAL_PENDING");
 e.observedAt="2026-12-22T19:03:00Z";e.quotaCheckedAt="2026-12-22T18:39:00Z";e.trialRuns=[trial().trialRuns[0]];
 assert.equal(evaluateTrial(e,[]).status,"FIRST_FULL_VERIFIED_FOLLOWUP_PENDING");
 e.observedAt="2026-12-22T22:03:00Z";e.quotaCheckedAt="2026-12-22T21:39:00Z";assert.ok(evaluateTrial(e,[]).issues.includes("missing_due_followup_run"));
});
test("first skip, wrong engine, forced full, old timestamp and failed meter cannot confirm trial",()=>{
 const e=trial(),r=e.trialRuns[0];r.body.mode="skipped";r.body.modeReason="requested";r.state.engine=v30;r.state.fullAt=previousFull;r.telemetry.errorRuns=1;
 const result=evaluateTrial(e,[]);assert.equal(result.status,"HOLD_AND_REVIEW_ROLLBACK");assert.equal(result.rollbackAuthorized,false);
 for(const k of ["trial_1_response_mode","trial_1_state_identity","trial_1_expected_engine_change_full","trial_1_new_full_timestamp","trial_1_hourly_telemetry"])assert.ok(result.issues.includes(k));
});
test("no unnoticed second full, excessive trial full bytes, or mixed model rows",()=>{
 const e=trial();e.trialRuns[0].telemetry.bytes=25_000_001;e.trialRuns[1].body.mode="full";e.trialRuns[1].aggregate.otherModelRows=1;
 const r=evaluateTrial(e,[]);for(const k of ["trial_full_meter_limit","trial_2_response_mode","trial_aggregate_integrity"])assert.ok(r.issues.includes(k));
});
test("real tracked candidate source file hashes are still the frozen .6 version",()=>{
 assert.deepEqual(verifyCandidateFiles(),[]);
});
