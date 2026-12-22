import test from "node:test";
import assert from "node:assert/strict";
import {resolveOpportunityRadar} from "../opportunity-radar-fallback.mjs";

function setup(overrides={}){
 const calls=[];
 const payload={generated_at:"synthetic"};
 const candidates=Array.from({length:30},(_,i)=>({id:i}));
 const cvs=[{id:"synthetic-cv"}];
 const params={dbStale:true,feed:{noCv:false},isCurrent:()=>true,
  loadPublicPayload:async()=>{calls.push("public");return payload},
  candidateRows:p=>{assert.equal(p,payload);calls.push("candidates");return candidates},
  loadCvs:async()=>{calls.push("cv");return {data:cvs}},
  rank:(rows,list)=>{calls.push(["rank",list.length]);return list.length?[...rows].reverse():rows},
  ...overrides};
 return {calls,params,payload,candidates};
}
test("fresh database skips public payload, candidate calculation and full CV query",async()=>{
 const s=setup({dbStale:false});
 assert.deepEqual(await resolveOpportunityRadar(s.params),{radarRows:[],radarPayload:null,radarCvRanked:false});
 assert.deepEqual(s.calls,[]);
});
test("failed or absent feed never fetches a fallback",async()=>{
 for(const feed of [{error:"unavailable"},null]){
  const s=setup({feed});
  assert.equal((await resolveOpportunityRadar(s.params)).radarRows.length,0);
  assert.deepEqual(s.calls,[]);
 }
});
test("stale feed with matches ranks the candidates supplied by caller, caps output at 24",async()=>{
 const s=setup();
 const result=await resolveOpportunityRadar(s.params);
 assert.equal(result.radarPayload,s.payload);
 assert.equal(result.radarRows.length,24);
 assert.equal(result.radarRows[0].id,29);
 assert.equal(result.radarCvRanked,true);
 assert.deepEqual(s.calls,["public","candidates","cv",["rank",1]]);
});
test("stale feed with no candidate does not read CVs",async()=>{
 const s=setup({candidateRows:()=>[]});
 const result=await resolveOpportunityRadar(s.params);
 assert.equal(result.radarRows.length,0);
 assert.equal(result.radarCvRanked,false);
 assert.deepEqual(s.calls,["public"]);
});
test("known absence of a CV leaves preference order, with no full CV query",async()=>{
 const s=setup({feed:{noCv:true}});
 const result=await resolveOpportunityRadar(s.params);
 assert.equal(result.radarRows.length,24);
 assert.equal(result.radarRows[0].id,0);
 assert.equal(result.radarCvRanked,false);
 assert.deepEqual(s.calls,["public","candidates",["rank",0]]);
});
test("missing public payload and network failure leave fallback empty",async()=>{
 for(const loadPublicPayload of [async()=>null,async()=>{throw Error("network")}]) {
  const s=setup({loadPublicPayload});
  assert.equal((await resolveOpportunityRadar(s.params)).radarRows.length,0);
  assert.deepEqual(s.calls,[]);
 }
});
test("CV read failures retain eligible radar results without claiming CV ranking",async()=>{
 for(const loadCvs of [async()=>({error:"unavailable"}),async()=>{throw Error("network")}]) {
  const s=setup({loadCvs});
  const result=await resolveOpportunityRadar(s.params);
  assert.equal(result.radarRows.length,24);
  assert.equal(result.radarCvRanked,false);
  assert.equal(result.radarRows[0].id,0);
 }
});
test("already invalidated account/view does not start any read",async()=>{
 const s=setup({isCurrent:()=>false});
 assert.equal((await resolveOpportunityRadar(s.params)).radarRows.length,0);
 assert.deepEqual(s.calls,[]);
});
test("switch during public fetch prevents private CV read",async()=>{
 let current=true,release;
 const s=setup({isCurrent:()=>current,loadPublicPayload:()=>new Promise(r=>release=r)});
 const pending=resolveOpportunityRadar(s.params);
 current=false;release(s.payload);
 assert.equal((await pending).radarRows.length,0);
 assert.deepEqual(s.calls,[]);
});
test("switch during private CV read discards results and prevents ranking",async()=>{
 let current=true,release;
 const s=setup({isCurrent:()=>current,loadCvs:()=>new Promise(r=>release=r)});
 const pending=resolveOpportunityRadar(s.params);
 await Promise.resolve();
 assert.equal(typeof release,"function");
 current=false;release({data:[{id:"synthetic-only"}]});
 assert.deepEqual(await pending,{radarRows:[],radarPayload:null,radarCvRanked:false});
 assert.deepEqual(s.calls,["public","candidates"]);
});
