// Checks how hunt-public-radar.yml decides to read the sources (29/12/2026).
// Run: node --test scripts/test_radar_triggers_workflow.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, writeFileSync, mkdtempSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";

const yml = readFileSync(new URL("../.github/workflows/hunt-public-radar.yml", import.meta.url), "utf8");
const lines = yml.split("\n");
const start = lines.findIndex(l => l.trim() === "python3 - <<'PY'") + 1;
const end = lines.findIndex((l, i) => i >= start && l.trim() === "PY");
const indent = lines[start].match(/^\s*/)[0].length;
const script = lines.slice(start, end).map(l => l.slice(indent)).join("\n");

function decide(event, ageHours) {
  const dir = mkdtempSync(join(tmpdir(), "radar-"));
  const out = join(dir, "out");
  writeFileSync(out, "");
  execFileSync("mkdir", ["-p", join(dir, "hunt2-preview/radar")]);
  const generated = new Date(Date.now() - ageHours * 3600000).toISOString();
  writeFileSync(join(dir, "hunt2-preview/radar/jobs.json"), JSON.stringify({generated_at: generated, jobs: []}));
  execFileSync("python3", ["-c", script], {cwd: dir, env: {...process.env, EVENT: event, GITHUB_OUTPUT: out}});
  return readFileSync(out, "utf8").trim();
}

test("the end of other workflows is a second clock", () => {
  for (const name of ["HUNT 2.0 Core Tests", "HUNT Supabase Guard", "HUNT Health",
                      "HUNT Radar Discovery (official boards)", "Deploy HUNT"])
    assert.ok(yml.includes(`"${name}"`), name);
  assert.match(yml, /workflow_run:\s*\n\s*workflows:/);
  assert.match(yml, /types: \[completed\]/);
  assert.ok(!yml.includes('"HUNT Public Radar (no Supabase)"'), "the radar never triggers itself");
});

test("automatic starts read the sources only when the radar is older than 4 hours", () => {
  for (const event of ["schedule", "workflow_run"]) {
    assert.equal(decide(event, 3.5), "due=false", event);
    assert.equal(decide(event, 4.5), "due=true", event);
  }
});

test("a manual start or a change to the radar code always refreshes", () => {
  assert.equal(decide("workflow_dispatch", 0.5), "due=true");
  assert.equal(decide("push", 0.5), "due=true");
});

test("the main cron still runs every 6 hours", () => {
  assert.match(yml, /cron: "17 \*\/6 \* \* \*"/);
});

test("only the refresh job is queued, so freshness-only runs cannot replace a forced refresh", () => {
  const top = yml.split("\njobs:")[0];
  assert.ok(!/^concurrency:/m.test(top), "no workflow-level concurrency group");
  const refresh = yml.slice(yml.indexOf("  refresh-public-ats:"));
  assert.match(refresh.slice(0, 400), /concurrency:\s*\n\s*group: hunt-public-radar\s*\n\s*cancel-in-progress: false/);
  const freshness = yml.slice(yml.indexOf("  freshness:"), yml.indexOf("  refresh-public-ats:"));
  assert.ok(!freshness.includes("concurrency"), "the freshness check is never queued");
});

function blockAfter(marker) {
  const at = lines.findIndex(l => l.includes(marker));
  const s = lines.findIndex((l, i) => i > at && l.trim() === "python3 - <<'PY'") + 1;
  const e = lines.findIndex((l, i) => i >= s && l.trim() === "PY");
  const ind = lines[s].match(/^\s*/)[0].length;
  return lines.slice(s, e).map(l => l.slice(ind)).join("\n");
}

function recheck(event, ageHours) {
  const dir = mkdtempSync(join(tmpdir(), "radar-"));
  const out = join(dir, "out");
  writeFileSync(out, "");
  execFileSync("mkdir", ["-p", join(dir, "hunt2-preview/radar")]);
  writeFileSync(join(dir, "hunt2-preview/radar/jobs.json"),
    JSON.stringify({generated_at: new Date(Date.now() - ageHours * 3600000).toISOString(), jobs: []}));
  execFileSync("python3", ["-c", blockAfter("Check again that an automatic refresh is still due")],
    {cwd: dir, env: {...process.env, EVENT: event, GITHUB_OUTPUT: out}});
  return readFileSync(out, "utf8").trim();
}

test("a queued automatic run does not read the sources again after a fresh refresh", () => {
  assert.equal(recheck("workflow_run", 0.4), "go=false");
  assert.equal(recheck("schedule", 0.4), "go=false");
  assert.equal(recheck("workflow_run", 4.5), "go=true");
  assert.equal(recheck("push", 0.4), "go=true");
  assert.equal(recheck("workflow_dispatch", 0.4), "go=true");
});

test("every step that reads, publishes or starts the monitor depends on the second check", () => {
  const job = yml.slice(yml.indexOf("  refresh-public-ats:"));
  for (const name of ["Fetch limited public official ATS feeds", "Validate safe public JSON", "Publish only updated public vacancies",
                      "Open or close the alert for sources that stopped", "Start the Supabase consumption monitor"]) {
    const at = job.indexOf(`- name: ${name}`);
    assert.ok(at > 0, name);
    assert.match(job.slice(at, at + 250), /steps\.recheck\.outputs\.go == 'true'/, name);
  }
});
