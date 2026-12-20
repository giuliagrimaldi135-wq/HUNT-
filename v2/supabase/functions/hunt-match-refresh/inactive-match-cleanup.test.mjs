import test from "node:test";
import assert from "node:assert/strict";
import {inactiveMatchRows} from "./inactive-match-cleanup.mjs";

test("returns only matches for known users whose jobs left the active actionable set",()=>{
 const rows=[
  {user_id:"u1",job_id:"active"},
  {user_id:"u1",job_id:"stale"},
  {user_id:"u2",job_id:"closed"},
  {user_id:"deleted-user",job_id:"stale"}
 ];
 assert.deepEqual(
  inactiveMatchRows(rows,new Set(["active"]),new Set(["u1","u2"])),
  [rows[1],rows[2]]
 );
});
test("handles empty snapshots without inventing matches",()=>{
 assert.deepEqual(inactiveMatchRows([],new Set(),new Set(["u1"])),[]);
 assert.deepEqual(inactiveMatchRows([{user_id:"u1",job_id:"j1"}],new Set(["j1"]),new Set(["u1"])),[]);
});
