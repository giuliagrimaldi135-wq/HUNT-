import test from "node:test";
import assert from "node:assert/strict";
import {applicationReminderQuery} from "./application-reminder-query.mjs";
import {planNotifications} from "./notify-plan.mjs";

test("application query is owner-scoped, bounded and includes interviews without follow-up date", () => {
  const calls = [];
  const query = {
    select(value){calls.push(["select",value]);return this;},
    eq(key,value){calls.push(["eq",key,value]);return this;},
    order(key,opts){calls.push(["order",key,opts]);return this;},
    limit(n){calls.push(["limit",n]);return this;},
    not(){throw new Error("Must not filter out applications missing next_action_at");}
  };
  const db = {from(table){calls.push(["from",table]);return query;}};
  assert.equal(applicationReminderQuery(db,"user-123"),query);
  assert.deepEqual(calls[0],["from","applications"]);
  assert.ok(calls.some(x=>x[0]==="select"&&x[1].includes("metadata")));
  assert.ok(calls.some(x=>x[0]==="eq"&&x[1]==="user_id"&&x[2]==="user-123"));
  assert.ok(calls.some(x=>x[0]==="order"&&x[1]==="applied_at"));
  assert.ok(calls.some(x=>x[0]==="limit"&&x[1]===50));
});

test("interview metadata alone produces a reminder even when next_action_at is null",()=>{
  const now=Date.parse("2026-12-12T08:31:00Z");
  const apps=[{
    id:"interview-123",brand:"Valentino",role:"Merchandising Intern",
    next_action_at:null,
    metadata:{step:"first_interview",step_at:"2026-12-13T09:00:00Z"}
  }];
  const plan=planNotifications({apps,now,prefs:{jobs:false,news:false,brands:false}});
  assert.equal(plan.length,1);
  assert.equal(plan[0].kind,"applications");
  assert.match(plan[0].title,/Primo colloquio domani/);
  assert.equal(plan[0].view,"applications");
});
