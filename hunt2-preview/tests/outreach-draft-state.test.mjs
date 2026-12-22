import test from "node:test";
import assert from "node:assert/strict";
import {savedOutreachHistory,persistOutreachDraft,isSavedOutreachRecord} from "../outreach-draft-state.mjs";
const old={outreach_key:"old",brand_name:"Old Maison",status:"applied",subject:"Sent subject",email_body:"Sent text",updated_at:"2026-10-12T10:00:00Z"};
const payload={user_id:"fake-owner",outreach_key:"old",brand_name:"Old Maison",status:"preparing",subject:"Changed subject",email_body:"Changed text",updated_at:"2026-12-22T20:00:00Z"};
test("saved records survive a stale or filtered-out commercial signal without reappearing as new leads",()=>{
 const active={...old,outreach_key:"current"};
 const ignored={...old,outreach_key:"ignored",status:"archived"};
 const empty={...old,outreach_key:"empty",status:"preparing",subject:"",email_body:""};
 assert.deepEqual(savedOutreachHistory([{key:"current"}],{old,active,ignored,empty}).map(d=>d.outreach_key),["old","ignored"]);
 assert.equal(isSavedOutreachRecord({...old,status:"archived",subject:null,email_body:null}),false);
});
function mock(result){
 const calls=[];
 const query={update(v){calls.push(["update",v]);return this},insert(v){calls.push(["insert",v]);return this},
 eq(k,v){calls.push(["eq",k,v]);return this},select(v){calls.push(["select",v]);return this},maybeSingle(){return Promise.resolve(result)}};
 return {calls,client:{from(t){calls.push(["from",t]);return query}}};
}
test("a recorded sent application cannot be downgraded or have its date/text replaced",async()=>{
 const {calls,client}=mock({});
 const r=await persistOutreachDraft(client,payload,old);
 assert.match(r.error.message,/già inviata/);assert.deepEqual(calls,[]);
});
test("existing drafts are updated only against the same owner, key, revision and status",async()=>{
 const expected={...old,status:"preparing"};
 const {calls,client}=mock({data:{status:"preparing"},error:null});
 assert.equal((await persistOutreachDraft(client,payload,expected)).error,null);
 for(const entry of [["eq","user_id","fake-owner"],["eq","outreach_key","old"],["eq","updated_at",old.updated_at],["eq","status","preparing"]])assert.ok(calls.some(c=>JSON.stringify(c)===JSON.stringify(entry)));
 const change=calls.find(c=>c[0]==="update")[1];
 assert.equal(change.user_id,undefined);assert.equal(change.outreach_key,undefined);
 const conflict=mock({data:null,error:null});
 assert.match((await persistOutreachDraft(conflict.client,payload,expected)).error.message,/altra sessione/);
});
test("creation uses insert and reports a concurrent duplicate instead of overwriting",async()=>{
 const {calls,client}=mock({data:null,error:{code:"23505"}});
 assert.match((await persistOutreachDraft(client,payload)).error.message,/altra sessione/);
 assert.ok(calls.some(c=>c[0]==="insert"));assert.ok(!calls.some(c=>c[0]==="update"));
});
