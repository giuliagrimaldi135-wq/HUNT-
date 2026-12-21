// Synthetic scale rehearsal: same Edge handler + mocked compact transport,
 // no live traffic. Profiles/offers are fictional, constructed from holdout.
import {db} from "../equivalence/mock-supabase.ts";
import process from "node:process";
const data=JSON.parse(await Deno.readTextFile(new URL("./cases.json",import.meta.url)));
let handler:any;
Object.defineProperty(Deno,"serve",{value:(h:any)=>{handler=h;return {}},configurable:true,writable:true});
Deno.env.set("SUPABASE_URL","http://capacity.invalid");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY","synthetic-capacity-only");
Deno.env.delete("SUPABASE_SECRET_KEYS");
globalThis.fetch=async()=>{throw Error("network disabled in capacity rehearsal")};
await import(Deno.args[0]||new URL("../index.ts",import.meta.url).href);
const n=Number(Deno.args[1]||5827), fraction=Number(Deno.args[2]||0.4);
if(!Number.isInteger(n)||n<1||n>12000||!Number.isFinite(fraction)||fraction<0||fraction>1)throw Error("bad scale");
const base=Date.parse(data.asOf);Date.now=()=>base;
const iso=(x:number)=>new Date(base-x*86400000).toISOString();
const uid=(g:number,i:number)=>String(g).padStart(8,"0")+"-0000-4000-8000-"+String(i).padStart(12,"0");
const original=new Map(data.users.map((u:any)=>[u.id,u])) as Map<string,any>;
const users=["P01","P03","P11"].map((p,i)=>({...original.get(p),uid:uid(1,i+1)}));
const templates=data.cases.filter((c:any)=>c.expected.expect==="recommend"&&!c.short);
const prose=" The role is part of a regional operational department working with several teams. Prepare reliable updates for internal meetings, follow established processes, and coordinate timely information. Candidates should be attentive to detail and comfortable collaborating across functions. The employer supports professional development and provides training appropriate to the responsibilities.";
const hash=[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("capacity-token")))].map(x=>x.toString(16).padStart(2,"0")).join("");
const jobs=Array.from({length:n},(_,i)=>{
 const t=templates[i%templates.length],owner=original.get(t.user),full=(i%100)<fraction*100;
 // Vary geography deterministically; most jobs are outside the three profiles.
 const city=i%10===0?users[Math.floor(i/10)%users.length].city:(t.city??owner.city);
 const desc=full?t.description+prose.repeat(5):"";
 return {id:uid(2,i+1),company_id:uid(3,(i%100)+1),requisition_id:"cap-"+i,primary_apply_url:"https://capacity.invalid/"+i,
 canonical_title:t.title,role_family:t.role_family??owner.family,seniority:t.seniority??null,employment_type:t.employment_type??owner.contracts[0],city,remote_mode:t.remote_mode??"onsite",description:desc,
 published_at:iso(3+(i%13)),first_seen_at:iso(3+(i%13)),last_verified_at:iso(0.2),vacancy_confidence:90,state:"active_verified",metadata:{}};
});
let ci=0;
const cvs=users.flatMap(u=>{
 const versions=[{...u,is_default:!u.extra},...(u.extra||[]).map((v:any)=>({...u,...v,is_default:v.default===true})),...(u.id==="P03"?[{...u,is_default:false,evidence:["Forecast reporting, team coordination, budget review and inventory planning"],tools:["Excel"]}]:[])];
 return versions.map(v=>({id:uid(4,++ci),user_id:u.uid,parsed_profile:{profile_confirmed_by_user:true,relevant_years_experience:u.years,experience:[{role:"Synthetic experience",company:"Synthetic employer",evidence:[...v.evidence,"Prepared weekly internal updates","Reviewed documents for consistency","Coordinated cross-team meetings","Maintained tracking logs"]}],tools:v.tools,languages:u.languages,projects:[]},is_default:v.is_default,active:true,target_role_families:[u.family],updated_at:data.asOf}));
});
db.tables={internal_runtime_secrets:[{name:"hunt_cron_token",secret_hash:hash}],jobs,
 career_preferences:users.map(u=>({user_id:u.uid,primary_role_families:[u.family],preferred_locations:[u.city],relocation_locations:u.relocate||[],employment_types:u.contracts,preferences:{radar_scope:"smart"}})),
 profiles:users.map(u=>({user_id:u.uid,seniority:u.level,onboarding_completed:true})),
 user_personalization:users.map(u=>({user_id:u.uid,interest_areas:u.interests||[],avoid_role_traits:u.avoid||[]})),
 user_cvs:cvs,user_job_matches:[]};
db.state=null;db.rpcEnabled=true;
const start=performance.now();
let cpu:ReturnType<typeof process.cpuUsage>|null=null;
try{cpu=process.cpuUsage()}catch{/* timing is informational, not the test gate */}
const res=await handler(new Request("http://capacity.invalid/",{method:"POST",headers:{"x-hunt-cron":"capacity-token","content-type":"application/json"},body:JSON.stringify({full:true})}));
const stats=await res.json(),elapsed=Math.round(performance.now()-start);
let cpuMs:number|null=null;
try{if(cpu){const used=process.cpuUsage(cpu);cpuMs=Math.round((used.user+used.system)/1000)}}catch{/* unsupported runtime */}
if(res.status!==200||!stats.ok||stats.mode!=="full"||db.tables.jobs.length!==n)throw Error("failed run "+JSON.stringify(stats));
const snapshot=db.tables.user_job_matches.map((m:any)=>({u:m.user_id,j:m.job_id,s:m.match_score,p:m.priority_score,r:m.reasons,g:m.gaps,v:m.model_version})).sort((a:any,b:any)=>(a.u+a.j).localeCompare(b.u+b.j));
const jobAnalysis=db.tables.jobs.map((j:any)=>({id:j.id,f:j.role_family,s:j.seniority,hr:j.metadata?.hard_requirements?{y:j.metadata.hard_requirements.min_years_experience,l:j.metadata.hard_requirements.required_languages,sp:j.metadata.hard_requirements.specialist_signals}:null}));
const digest=async(x:any)=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(x))))].map(y=>y.toString(16).padStart(2,"0")).join("");
console.log(JSON.stringify({n,fraction,users:users.length,cvs:cvs.length,elapsedMs:elapsed,cpuMs,stats,matchDigest:await digest(snapshot),analysisDigest:await digest(jobAnalysis)},null,2));
