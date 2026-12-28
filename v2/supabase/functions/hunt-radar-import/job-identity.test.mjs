import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canonicalApplyUrl, pickExistingJob, ownedByRadar, groupByCanonical } from "./job-identity.mjs";

const here = new URL(".", import.meta.url);
const cases = JSON.parse(readFileSync(new URL("../../tests/job_url_merge/canonical_cases.json", here)));

test("same canonical URL as the SQL rule for every shared case", () => {
  for (const [input, expected] of cases) assert.equal(canonicalApplyUrl(input), expected, input);
  assert.equal(canonicalApplyUrl(null), null);
});
test("identifying parameters and path case are kept", () => {
  assert.notEqual(canonicalApplyUrl("https://x.com/job?JobID=1"), canonicalApplyUrl("https://x.com/job?JobID=2"));
  assert.notEqual(canonicalApplyUrl("https://x.com/Job/A"), canonicalApplyUrl("https://x.com/job/a"));
  assert.equal(canonicalApplyUrl("https://x.com/j/1/"), canonicalApplyUrl("https://X.com/j/1?utm_source=a"));
});
test("the scanner copies are identical", () => {
  const a = readFileSync(new URL("job-identity.mjs", here), "utf8");
  for (const dir of ["hunt-source-discovery", "hunt-successfactors-public", "hunt-ats-board-scan"])
    assert.equal(readFileSync(new URL(`../${dir}/job-identity.mjs`, here), "utf8"), a, dir);
});
test("writes go to the live row, never to a merged duplicate", () => {
  const radar = { id: "b", state: "active_verified", discovered_by: "hunt-radar-import-v1" };
  const loser = { id: "a", state: "closed_verified", discovered_by: "hunt-source-discovery-v3", merged_into: "b" };
  const other = { id: "c", state: "active_verified", discovered_by: "hunt-source-discovery-v3" };
  assert.equal(pickExistingJob([loser, radar]).id, "b");
  assert.equal(pickExistingJob([other, radar]).id, "b");
  assert.equal(pickExistingJob([loser]).id, "b");
  assert.equal(pickExistingJob([loser]).redirected_from, "a");
  assert.equal(pickExistingJob([]), null);
  assert.equal(ownedByRadar(radar), true);
  assert.equal(ownedByRadar(other), false);
  assert.deepEqual([...groupByCanonical([{ canonical_apply_url: "k", id: 1 }, { canonical_apply_url: "k", id: 2 }]).get("k")].map(r => r.id), [1, 2]);
});

test("SmartRecruiters: radar and board-scan forms of one posting share the key", () => {
  const radar = "https://jobs.smartrecruiters.com/MaxMaraFashionGroup/744000168782629";
  const board = "https://jobs.smartrecruiters.com/MaxMaraFashionGroup/744000168782629-accounting-specialist?oga=true";
  assert.equal(canonicalApplyUrl(board), canonicalApplyUrl(radar));
  assert.notEqual(canonicalApplyUrl("https://jobs.smartrecruiters.com/MaxMaraFashionGroup/744000168782630"), canonicalApplyUrl(radar));
  assert.notEqual(canonicalApplyUrl("https://jobs.smartrecruiters.com/OtherBoard/744000168782629"), canonicalApplyUrl(radar));
  // the board scan then writes on the radar row instead of inserting a second job
  const rows = [{ id: "r", state: "active_verified", discovered_by: "hunt-radar-import-v1", canonical_apply_url: canonicalApplyUrl(radar) }];
  assert.equal(pickExistingJob(rows).id, "r");
});
