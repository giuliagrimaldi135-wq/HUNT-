// Runs the inline script of .github/workflows/hunt-health.yml against fake
// GitHub and site responses. Run: node --test scripts/test_hunt_health_workflow.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const yml=readFileSync(new URL("../.github/workflows/hunt-health.yml",import.meta.url),"utf8");
const lines=yml.split("\n");
const start=lines.findIndex(l=>l.trim()==="script: |")+1;
const indent=lines[start].match(/^\s*/)[0].length;
const script=lines.slice(start).filter(l=>l.trim()===""||l.match(/^\s*/)[0].length>=indent).map(l=>l.slice(indent)).join("\n");
const AsyncFunction=Object.getPrototypeOf(async()=>{}).constructor;
const TITLE="HUNT · radar o sito non aggiornati";
const APP="https://giuliagrimaldi135-wq.github.io/HUNT-/hunt2-preview/";
const hoursAgo=h=>new Date(Date.now()-h*3600000).toISOString();

async function run({site=200,radar={status:200,body:{generated_at:hoursAgo(2),jobs:[{}]}},vercel=200,openIssues=[]}){
  const calls=[];
  globalThis.fetch=async(u)=>{
    u=String(u);
    const r=u===APP?{status:site}:u.endsWith("radar/jobs.json")?radar:u.includes("vercel.app")?{status:vercel}:{status:404};
    if(r instanceof Error)throw r;
    return {status:r.status,ok:r.status>=200&&r.status<300,json:async()=>r.body};
  };
  const runs={data:{workflow_runs:[{conclusion:"success",created_at:hoursAgo(1)}]}};
  const github={paginate:async()=>openIssues,rest:{actions:{listWorkflowRuns:async()=>runs},issues:{listForRepo:()=>{},
    create:async(a)=>calls.push(["create",a]),update:async(a)=>calls.push(["update",a])}}};
  const summary={addHeading(){return this},addTable(){return this},write:async()=>{}};
  const core={info(){},warning(){},summary};
  const context={repo:{owner:"o",repo:"r"},serverUrl:"https://github.com",runId:1};
  const origTimeout=globalThis.setTimeout;globalThis.setTimeout=(f)=>origTimeout(f,0);
  try{await new AsyncFunction("github","context","core",script)(github,context,core)}finally{globalThis.setTimeout=origTimeout}
  return calls;
}

test("fresh radar and reachable app close an open incident",async()=>{
  const calls=await run({openIssues:[{number:3,title:TITLE}]});
  assert.deepEqual(calls.map(c=>c[0]),["update"]);assert.equal(calls[0][1].state,"closed");
});
test("published radar older than 8 hours opens one incident",async()=>{
  const calls=await run({radar:{status:200,body:{generated_at:hoursAgo(9),jobs:[]}}});
  assert.equal(calls.length,1);assert.equal(calls[0][0],"create");assert.match(calls[0][1].body,/Radar generato 9\.\d ore fa/);
});
test("official app down opens one incident, not twice",async()=>{
  const first=await run({site:503});
  assert.equal(first[0][0],"create");
  assert.equal((await run({site:503,openIssues:[{number:3,title:TITLE}]})).length,0);
});
test("jobs.json missing or without a date counts as unhealthy",async()=>{
  assert.equal((await run({radar:{status:404}}))[0][0],"create");
  assert.equal((await run({radar:{status:200,body:{jobs:[]}}}))[0][0],"create");
});
test("the Vercel v2/web app and the v1 scanner never open an incident",async()=>{
  assert.equal((await run({vercel:500})).length,0);
  assert.doesNotMatch(yml,/workflow_id: 'hunt-radar\.yml'.*\n.*radarState/);
});
