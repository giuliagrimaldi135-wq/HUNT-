// Independent labelled benchmark; runs the actual Edge handler against the
// existing in-memory Supabase transport. No network, no production data.
import {db} from "../equivalence/mock-supabase.ts";
const fixture=JSON.parse(await Deno.readTextFile(new URL(Deno.args[1]||"./cases.json",import.meta.url)));
const implementation=Deno.args[0]||new URL("../index.ts",import.meta.url).href;
let handler:any;
Object.defineProperty(Deno,"serve",{value:(h:any)=>{handler=h;return {}},configurable:true,writable:true});
Deno.env.set("SUPABASE_URL","http://holdout.invalid");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY","synthetic-holdout-only");
Deno.env.delete("SUPABASE_SECRET_KEYS");
// Even a telemetry fetch cannot leave this process; mock transport is in-memory.
globalThis.fetch=async()=>{throw Error("network disabled in holdout")};
await import(implementation);
if(typeof handler!=="function")throw Error("matcher handler not captured");
const base=Date.parse(fixture.asOf);
Date.now=()=>base;
const iso=(days:number)=>new Date(base-days*86400000).toISOString();
const uuid=(group:number,i:number)=>String(group).padStart(8,"0")+"-0000-4000-8000-"+String(i).padStart(12,"0");
const users=new Map(fixture.users.map((u:any,i:number)=>[u.id,{...u,uid:uuid(1,i+1)}])) as Map<string,any>;
const cases=fixture.cases.map((c:any,i:number)=>({...c,jid:uuid(2,i+1)}));
const company=uuid(3,1);
const context=" The role reports to the team lead. The hiring process includes an introductory conversation and a meeting with the team. Further information about the start date and working arrangements is shared during the interview.";
const jobs=cases.map((c:any)=>{
 const u=users.get(c.user);
 if(!u)throw Error("unknown user "+c.user);
 const description=c.short?c.description:c.description+context;
 if(!c.short&&description.length<250)throw Error("long description unexpectedly short: "+c.id);
 return {id:c.jid,company_id:company,requisition_id:"synthetic-"+c.id,primary_apply_url:"https://holdout.invalid/"+c.id,canonical_title:c.title,role_family:c.role_family??null,seniority:c.seniority??null,employment_type:c.employment_type??u.contracts[0],city:c.city??u.city,remote_mode:c.remote_mode??"onsite",description,published_at:iso(c.age??3),first_seen_at:iso(c.age??3),last_verified_at:iso(c.verifiedAge??0.2),vacancy_confidence:90,state:c.state??"active_verified",metadata:{}};
});
let cvIndex=0;
const cvs=[...users.values()].flatMap(u=>{
 const make=(v:any,isDefault:boolean)=>({id:uuid(4,++cvIndex),user_id:u.uid,parsed_profile:{profile_confirmed_by_user:u.confirmed!==false,relevant_years_experience:u.years,experience:[{role:v.role??"Fictional candidate's documented activity",company:"Synthetic example employer",evidence:v.evidence}],tools:v.tools,languages:u.languages,projects:[]},is_default:isDefault,active:true,target_role_families:[u.family],updated_at:fixture.asOf});
 return [...(u.extra||[]).map((v:any)=>make(v,v.default===true)),make(u,!(u.extra||[]).some((v:any)=>v.default))];
});
const token="synthetic-holdout-request";
const hash=[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)))].map(x=>x.toString(16).padStart(2,"0")).join("");
db.tables={
 jobs,internal_runtime_secrets:[{name:"hunt_cron_token",secret_hash:hash}],
 career_preferences:[...users.values()].map(u=>({user_id:u.uid,primary_role_families:[u.family],preferred_locations:[u.city],relocation_locations:u.relocate||[],employment_types:u.contracts,preferences:{radar_scope:"focused"}})),
 profiles:[...users.values()].map(u=>({user_id:u.uid,seniority:u.level,onboarding_completed:true})),
 user_personalization:[...users.values()].map(u=>({user_id:u.uid,interest_areas:u.interests||[],avoid_role_traits:u.avoid||[]})),
 user_cvs:cvs,user_job_matches:[]
};
db.state=null;db.rpcEnabled=true;
const response=await handler(new Request("http://holdout.invalid/",{method:"POST",headers:{"x-hunt-cron":token,"content-type":"application/json"},body:JSON.stringify({full:true})}));
const stats=await response.json();
if(response.status!==200||!stats.ok||stats.mode!=="full"||stats.jobsRead!=="compact")throw Error("matcher did not complete expected full mock run: "+JSON.stringify(stats));
if(db.tables.jobs.length!==cases.length||db.tables.user_cvs.length!==cvs.length)throw Error("source fixture unexpectedly mutated");
const lower=(v:any)=>String(v||"").toLocaleLowerCase("it");
const has=(list:any[],needle:string)=>list.some(v=>lower(v).includes(lower(needle)));
const results=cases.map((c:any)=>{
 const u=users.get(c.user)!;
 const job=db.tables.jobs.find((j:any)=>j.id===c.jid);
 const match=db.tables.user_job_matches.find((m:any)=>m.job_id===c.jid&&m.user_id===u.uid);
 const e=c.expected, failures:string[]=[];
 if(e.expect==="recommend"&&!match)failures.push("expected_recommendation_missing");
 if(e.expect==="exclude"&&match)failures.push("unexpected_recommendation");
 const reasons=match?.reasons||[],gaps=match?.gaps||[];
 if(match&&e.reason&&!has(reasons,e.reason))failures.push("required_reason_missing");
 if(match&&e.gap&&!has(gaps,e.gap))failures.push("required_gap_missing");
 if(match&&e.forbidReason&&has(reasons,e.forbidReason))failures.push("unsupported_cv_reason");
 if(match&&e.forbidGap&&has(gaps,e.forbidGap))failures.push("optional_language_treated_as_gap");
 const actualLanguages=job.metadata?.hard_requirements?.required_languages??null;
 if(e.languages&&JSON.stringify([...e.languages].sort())!==JSON.stringify(Array.isArray(actualLanguages)?[...actualLanguages].sort():null))failures.push("required_languages_mismatch");
 return {id:c.id,user:c.user,title:c.title,expect:e.expect,critical:e.critical===true,why:e.why,failures,match:match?{score:match.match_score,reasons,gaps}:null,actualLanguages};
});
const errors=results.filter((r:any)=>r.failures.length);
console.log(JSON.stringify({fixture:fixture.fixture,users:users.size,cvVersions:cvs.length,labelledPairs:results.length,passed:results.length-errors.length,failed:errors.length,criticalFailed:errors.filter((r:any)=>r.critical).length,stats:{considered:stats.considered,matched:stats.matched,missingDetails:stats.missingDetails,jobsEvaluated:stats.jobsEvaluated},results},null,2));
