import test from "node:test";
import assert from "node:assert/strict";
import {DIRECT_VACANCY_COLUMNS,resolveDirectVacancies,directVacancyUrl} from "../outreach-vacancies.mjs";

const now=Date.parse("2026-12-21T12:00:00Z");
const day=86400000,at=days=>new Date(now-days*day).toISOString();
const leads=[{key:"one",brand:"Label One"},{key:"two",brand:"Label Two"},{key:"alias",brand:"Alias"}];
const prefs={primary_role_families:["Merchandising"],preferred_locations:["Milano"],relocation_locations:["Parigi"]};
const company={id:"c1",name:"LABEL ONE",slug:"label-one"};
const job=(id,patch={})=>({id,company_id:"c1",canonical_title:"Merchandising Intern",role_family:"Merchandising",seniority:"internship",city:"Milan",last_verified_at:at(1),published_at:at(2),first_seen_at:at(5),primary_apply_url:"https://careers.example.com/"+id,state:"active_verified",level_source:"title",...patch});
function clientWith(tables={},fail=[]){
 const calls=[];
 return {calls,from(table){
  const entry={table,columns:"",filters:[],limit:null};
  calls.push(entry);
  const api={
   select(columns){entry.columns=columns;return api},
   in(field,values){entry.filters.push(["in",field,values]);return api},
   eq(field,value){entry.filters.push(["eq",field,value]);return api},
   gte(field,value){entry.filters.push(["gte",field,value]);return api},
   order(){return api},
   limit(n){entry.limit=n;return api},
   then(resolve,reject){
    const rows=(tables[table]||[]).filter(row=>entry.filters.every(([op,f,v])=>op==="in"?v.includes(row[f]):op==="eq"?row[f]===v:String(row[f])>=String(v)));
    return Promise.resolve(fail.includes(table)?{error:{message:"offline"},data:null}:{data:entry.limit==null?rows:rows.slice(0,entry.limit),error:null}).then(resolve,reject);
   }
  };
  return api;
 }};
}
test("a bounded lookup suggests only recent exact-brand, area and city listings; no CV or posting body",async()=>{
 const rows=[
  job("valid"),job("relocation",{city:"Paris"}),job("duplicate",{primary_apply_url:"https://careers.example.com/valid"}),
  job("wrong-city",{city:"Rome"}),job("wrong-role",{role_family:"HR"}),job("wrong-company",{company_id:"else"}),
  job("senior",{canonical_title:"Head of Merchandising",seniority:"entry_level"}),job("unknown",{canonical_title:"Merchandiser",seniority:"entry_level",level_source:"unknown"}),
  job("years",{min_years_experience:3}),job("old",{published_at:at(20)}),job("unverified",{last_verified_at:at(8)}),
  job("likely",{state:"active_likely"}),job("quarantined",{quality_quarantine:true}),job("no-title",{canonical_title:""}),
  job("applied"),job("followed"),job("already-closed"),job("merged",{merged_into:"canonical-job-id"}),job("hidden"),job("duplicate-hidden",{primary_apply_url:"https://careers.example.com/hidden"}),job("future",{published_at:at(-0.2)}),job("unsafe",{primary_apply_url:"javascript:alert(1)"})
 ];
 const c=clientWith({companies:[company,{id:"c2",name:"Label Two Group",slug:"label-two"},{id:"c3",name:"Alias",slug:"alias"},{id:"c4",name:"Alias",slug:"alias"}],jobs:rows,applications:[{job_id:"applied",user_id:"u",status:"applied"},{job_id:"followed",user_id:"u",status:"follow_up"},{job_id:"already-closed",user_id:"u",status:"closed"},{job_id:"valid",user_id:"another",status:"applied"}],user_job_feedback:[{job_id:"hidden",user_id:"u",feedback_type:"hide"},{job_id:"relocation",user_id:"another",feedback_type:"hide"}]});
 const result=await resolveDirectVacancies(c,leads,prefs,"entry_level","u",now);
 assert.deepEqual(result.one.jobs.map(j=>j.id),["valid","relocation"]);
 assert.equal(result.two.status,"unlinked");
 assert.equal(result.alias.status,"unlinked");
 assert.deepEqual(c.calls.map(x=>x.table),["companies","jobs","user_job_feedback","applications"]);
 assert.equal(c.calls[1].columns,DIRECT_VACANCY_COLUMNS);
 assert.match(DIRECT_VACANCY_COLUMNS,/\bmerged_into\b/);
 assert.equal(c.calls[1].limit,120);
 assert.doesNotMatch(c.calls[1].columns,/\bdescription\b|(?:^|,)metadata(?:,|$)/);
 for(const read of c.calls.slice(2))assert.ok(read.filters.some(([op,f,v])=>op==="eq"&&f==="user_id"&&v==="u"));
});
test("no profile or no exact association never claims no vacancy and avoids jobs query",async()=>{
 const c=clientWith({companies:[{id:"bad",name:"Label One Group",slug:"label-one"}]});
 assert.equal((await resolveDirectVacancies(c,leads,{},"entry_level","u",now)).one.status,"needs_preferences");
 assert.equal(c.calls.length,0);
 assert.equal((await resolveDirectVacancies(c,leads,prefs,"entry_level","u",now)).one.status,"unlinked");
 assert.deepEqual(c.calls.map(x=>x.table),["companies"]);
});
test("distinguish no result, a partial search, and errors without hiding spontaneous leads",async()=>{
 const empty=clientWith({companies:[company],jobs:[]});
 assert.equal((await resolveDirectVacancies(empty,leads,prefs,"entry_level","u",now)).one.status,"not_found");
 assert.deepEqual(empty.calls.map(x=>x.table),["companies","jobs"]);
 const partial=clientWith({companies:[company],jobs:Array.from({length:120},(_,i)=>job("x"+i,{city:"Rome"}))});
 assert.equal((await resolveDirectVacancies(partial,leads,prefs,"entry_level","u",now)).one.status,"partial");
 const failure=clientWith({companies:[company]},["jobs"]);
 assert.equal((await resolveDirectVacancies(failure,leads,prefs,"entry_level","u",now)).one.status,"unavailable");
 const privateFailure=clientWith({companies:[company],jobs:[job("a")]},["applications"]);
 assert.equal((await resolveDirectVacancies(privateFailure,leads,prefs,"entry_level","u",now)).one.status,"unavailable");
});
test("apply link safety and early-career restrictions",async()=>{
 for(const bad of ["http://example.com","javascript:alert(1)","https://user:secret@example.com","https://jobs.indeed.com/a","https://www.linkedin.com/jobs/a"])assert.equal(directVacancyUrl(bad),"");
 const c=clientWith({companies:[company],jobs:[job("manager",{seniority:"manager",canonical_title:"Merchandising Manager"}),job("junior")]});
 const result=await resolveDirectVacancies(c,leads,prefs,"manager","u",now);
 assert.deepEqual(result.one.jobs.map(j=>j.id),["manager"]);
});
