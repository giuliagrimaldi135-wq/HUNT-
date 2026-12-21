import {meterUsage} from "./usage-meter.mjs";
import {inactiveMatchRows} from "./inactive-match-cleanup.mjs";

import { createClient } from "npm:@supabase/supabase-js@2";
import { chooseUniqueJobs, freshnessCutoff } from "./recommendation-guard.mjs";
import { chooseRelevantCvProfile } from "./cv-evidence.mjs";
import { supplierRiskNeedsExplicitInterest, fashionSourcingEvidence } from "./role-specialization.mjs";
import {seniorityOverrideFromTitle} from "./seniority-guard.mjs";
import {analysisNeedsWrite,matchNeedsWrite,existingRecommendationKey} from "./match-write-policy.mjs";
import {LIGHT_JOB_COLUMNS,FULL_JOB_COLUMNS,fromCompactLight,lightJob,jobFingerprint,userFingerprint,duplicateCandidateIds,planEvaluation,nextState,priorityScore,canSkipRun} from "./incremental-plan.mjs";

const enc=new TextEncoder();
const DAY=86400000;
const MODEL_VERSION="eligibility-v2";
// Bump whenever scoring/eligibility logic below changes: it forces a FULL
// evaluation of every user and vacancy on the next run.
const ENGINE_VERSION="match-engine-2026-12-20.1|"+MODEL_VERSION;

async function sha256Hex(v:string){
  const b=await crypto.subtle.digest("SHA-256",enc.encode(v));
  return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function safeEqual(a:string,b:string){if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0}
function admin(){
  const url=Deno.env.get("SUPABASE_URL")!;
  const raw=Deno.env.get("SUPABASE_SECRET_KEYS");
  let key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
  if(raw){try{const p=JSON.parse(raw);key=p.default||Object.values(p)[0]||key}catch{}}
  if(!url||!key)throw new Error("Missing Supabase admin environment");
  return createClient(url,String(key),{auth:{persistSession:false,autoRefreshToken:false}});
}
function roleFamily(title:string){
  const t=title.toLowerCase();
  if(/facilit|store planning|store design|construction|architect|building services|maintenance coordinator|real estate/.test(t)) return "Facilities & Store Development";
  if(/human resources|\bhr\b|talent|people intern|people partner|people manager/.test(t)) return "HR & Talent";
  if(/finance|controll|accounting|legal|treasury|tax/.test(t)) return "Finance & Legal";
  if(/visual merchandis/.test(t)) return "Visual Merchandising";
  if(/supply chain|logistics|warehouse/.test(t)) return "Supply Chain & Logistics";
  if(/production|sourcing|procurement/.test(t)) return "Production & Sourcing";
  if(/planning|allocation|planner|demand planning/.test(t)) return "Planning & Allocation";
  if(/e.?commerce|digital commerce|site merchandising/.test(t)) return "E-commerce & Digital";
  if(/product developer|product development|product manager|product management/.test(t)) return "Product Management & Development";
  if(/\bbuy(er|ing)?\b/.test(t)) return "Buying";
  if(/merchandis/.test(t)) return "Merchandising";
  if(/retail operations|store operations|retail performance|retail excellence/.test(t)) return "Retail & Retail Operations";
  if(/wholesale|commercial|sales operations/.test(t)) return "Wholesale & Commercial";
  if(/crm|clienteling/.test(t)) return "CRM & Clienteling";
  if(/communication|public relations|\bpr\b|event/.test(t)) return "PR, Communications & Events";
  if(/marketing|brand/.test(t)) return "Marketing & Brand";
  if(/design|creative|designer/.test(t)) return "Design & Creative";
  if(/data|analytics|business intelligence/.test(t)) return "Data & Analytics";
  if(/strategy|project manager|project management/.test(t)) return "Strategy & Project Management";
  if(/sustainab/.test(t)) return "Sustainability";
  if(/technology|\bit\b|software developer|engineer/.test(t)) return "Technology";
  return null;
}
function seniority(title:string,desc:string){
  const titleOverride=seniorityOverrideFromTitle(title);
  if(titleOverride)return titleOverride;
  const t=(title+" "+desc.slice(0,1200)).toLowerCase();
  if(/intern|stage|tirocin/.test(title.toLowerCase())) return "internship";
  if(/trainee|graduate/.test(title.toLowerCase())) return "trainee";
  if(/assistant/.test(title.toLowerCase())) return "assistant";
  if(/junior|jr\.?/.test(title.toLowerCase())) return "junior";
  if(/director|head of/.test(title.toLowerCase())) return "head_director";
  if(/senior manager/.test(title.toLowerCase())) return "senior_manager";
  if(/\bmanager\b|\blead\b/.test(title.toLowerCase())) return "manager";
  const y=extractMinYears(desc);
  if(y!==null&&y>=7)return "senior_manager";
  if(y!==null&&y>=5)return "manager";
  if(y!==null&&y>=3)return "mid_level";
  if(y!==null&&y>=2)return "junior";
  return "entry_level";
}
function extractMinYears(desc:string){
  const t=desc.toLowerCase()
    .replace(/\bone\s+year/g,"1 year")
    .replace(/\btwo\s+years/g,"2 years")
    .replace(/\bthree\s+years/g,"3 years")
    .replace(/\bfour\s+years/g,"4 years")
    .replace(/\bfive\s+years/g,"5 years")
    .replace(/\bsix\s+years/g,"6 years")
    .replace(/\bseven\s+years/g,"7 years")
    .replace(/\beight\s+years/g,"8 years")
    .replace(/\bnine\s+years/g,"9 years")
    .replace(/\bten\s+years/g,"10 years");
  const patterns=[
    /minimum(?: of)?\s+(\d{1,2})\s*(?:\+)?\s*years?/,
    /at least\s+(\d{1,2})\s*(?:\+)?\s*years?/,
    /(\d{1,2})\s*[-–]\s*\d{1,2}\s*years?\s+of\s+(?:relevant\s+)?experience/,
    /(\d{1,2})\s*\+\s*years?\s+of\s+(?:relevant\s+)?experience/,
    /(\d{1,2})\s+years?\s+of\s+(?:relevant\s+)?experience/
  ];
  for(const p of patterns){const m=t.match(p);if(m)return Number(m[1])}
  return null;
}
function requiredLanguages(desc:string){
  const t=desc.toLowerCase();
  const langs:string[]=[];
  for(const lang of ["italian","english","french","german","spanish"]){
    const re=new RegExp("(fluent|fluency|business fluent|professional proficiency|native).{0,25}"+lang+"|"+lang+".{0,25}(required|mandatory|fluent)");
    if(re.test(t))langs.push(lang);
  }
  return langs;
}
function specialistSignals(desc:string,title:string){
  const t=(title+" "+desc).toLowerCase();
  const signals:string[]=[];
  if(/autocad|dwg|mep|technical drawings|building services/.test(t))signals.push("facilities_technical");
  if(/pattern making|garment construction|fitting|leatherwear|tailoring/.test(t))signals.push("product_technical");
  if(/after effects|photoshop|illustrator|indesign|motion design/.test(t))signals.push("creative_technical");
  return signals;
}
function experienceCapacity(parsed:any):number|null{
  // Profile seniority is NOT a factual number of years. Trust explicit
  // structured evidence from a confirmed CV only.
  const raw=parsed?.relevant_years_experience??parsed?.years_experience;
  if(raw===null||raw===undefined||raw==="")return null;
  const years=Number(raw);
  return Number.isFinite(years)&&years>=0&&years<=45?years:null;
}

function adjacency(primary:string[],family:string|null){
  if(!family)return false;
  const map:Record<string,string[]>={
    "Merchandising":["Buying","Planning & Allocation","E-commerce & Digital","Visual Merchandising","Retail & Retail Operations","Product Management & Development"],
    "Buying":["Merchandising","Planning & Allocation","E-commerce & Digital","Wholesale & Commercial"],
    "Planning & Allocation":["Merchandising","Buying","E-commerce & Digital","Retail & Retail Operations","Supply Chain & Logistics"],
    "Retail & Retail Operations":["Merchandising","Planning & Allocation","CRM & Clienteling","Visual Merchandising"],
    "E-commerce & Digital":["Merchandising","Buying","Planning & Allocation","Data & Analytics","Marketing & Brand"],
    "Product Management & Development":["Merchandising","Production & Sourcing","Design & Creative"],
    "Production & Sourcing":["Product Management & Development","Supply Chain & Logistics"],
    "Supply Chain & Logistics":["Production & Sourcing","Planning & Allocation"],
    "Wholesale & Commercial":["Buying","Merchandising","Retail & Retail Operations"]
  };
  return primary.some(p=>(map[p]||[]).includes(family));
}
function locationHit(city:string|null,arr:any[]){
  if(!city)return false;
  const normalize=(v:string)=>{
    const n=v.toLowerCase().trim();
    return n.replace(/milano\b/g,"milan").replace(/parigi\b/g,"paris")
      .replace(/londra\b/g,"london").replace(/roma\b/g,"rome")
      .replace(/ginevra\b/g,"geneva").replace(/zurigo\b/g,"zurich")
      .replace(/bruxelles\b/g,"brussels").replace(/monaco di baviera/g,"munich");
  };
  const c=normalize(city);
  return (arr||[]).some(x=>{const a=normalize(String(x));return a.length>2&&(c.includes(a)||a.includes(c))});
}
function roleEvidence(desc:string,title:string,family:string|null,personal:any){
  const t=(title+" "+desc).toLowerCase();
  const interests=new Set(personal?.interest_areas||[]);
  const out:string[]=[];
  if(family==="Merchandising"){
    if(interests.has("product_assortment")&&/assort|collection|product mix|range|category|merchandis/.test(t))out.push("merch_product");
    if(interests.has("numbers_performance")&&/sales|performance|sell-in|sell-out|best seller|slow mover|kpi|report|analysis|stock/.test(t))out.push("merch_performance");
  }
  if(family==="Planning & Allocation"){
    if(/forecast|demand|budget|stock|inventory|allocation|sales plan|financial plan/.test(t))out.push("planning_core");
    if(interests.has("numbers_performance")&&/analysis|performance|sales|kpi|forecast|budget/.test(t))out.push("planning_numbers");
  }
  if(family==="Buying"){
    if(/buying|vendor|supplier|order|assort|otb|open to buy|budget/.test(t))out.push("buying_core");
    if(interests.has("product_assortment")&&/product|assort|collection|category/.test(t))out.push("buying_product");
  }
  if(family==="Production & Sourcing"){
    out.push(...fashionSourcingEvidence(title,desc,personal?.interest_areas||[]));
  }
  if(family==="Supply Chain & Logistics"){
    if(/logistics|shipment|shipping|distribution|warehouse|inventory|supply chain|delivery|order flow/.test(t))out.push("supply_core");
    if(interests.has("organization_operations")&&/coordin|planning|process|flow|operations/.test(t))out.push("supply_ops");
  }
  if(family==="Retail & Retail Operations"){
    if(/store operations|retail operations|process|procedure|store network|boutique|outlet/.test(t))out.push("retail_ops_core");
    if(interests.has("numbers_performance")&&/report|scorecard|performance|kpi|sales|stock/.test(t))out.push("retail_ops_numbers");
  }
  if(family==="E-commerce & Digital"){
    if(/e-commerce|ecommerce|site merchandising|pdp|plp|conversion|digital sales|online/.test(t))out.push("ecom_core");
    if(interests.has("numbers_performance")&&/performance|conversion|analytics|kpi|sales/.test(t))out.push("ecom_numbers");
  }
  if(family==="Product Management & Development"){
    if(/product development|sample|prototype|materials|fitting|technical specification/.test(t))out.push("product_dev_core");
  }
  return [...new Set(out)];
}

function flattenProfileText(cv:any){
  const chunks:string[]=[];
  for(const e of cv?.experience||[]){
    chunks.push(String(e.role||""),String(e.company||""));
    for(const x of e.evidence||[])chunks.push(String(x));
  }
  for(const p of cv?.projects||[]){
    chunks.push(String(p.name||""));
    for(const x of p.evidence||[])chunks.push(String(x));
  }
  for(const x of cv?.tools||[])chunks.push(String(x));
  return chunks.join(" ").toLowerCase();
}
function profileEvidence(cv:any,family:string|null){
  if(!cv||typeof cv!=="object")return [];
  // Only cite specific facts actually in a confirmed profile, not a bundle of
  // adjacent skills inferred from one keyword such as "order" or "client".
  const t=flattenProfileText(cv);
  const out:string[]=[];
  const add=(regex:RegExp,text:string)=>{if(regex.test(t))out.push(text)};
  if(family==="Merchandising"){
    add(/merchandising mix/,"Nel CV è documentato un progetto sul merchandising mix");
    add(/assortment|assortimento/,"Nel CV compaiono attività di assortimento");
    add(/capsule/,"Nel CV compaiono attività su capsule e collezioni");
  }
  if(family==="Buying"){
    add(/\bbuying\b/,"Nel CV compare un'attività formativa sul buying");
    add(/assortment|assortimento/,"Nel CV compaiono attività di assortimento");
    add(/open.to.buy|\botb\b/,"Nel CV è riportato lavoro su OTB");
  }
  if(family==="Planning & Allocation"){
    add(/\bkpi\b/,"Il CV riporta attività legate ai KPI");
    add(/\bplanning\b|pianificazion/,"Il CV riporta attività di pianificazione");
    add(/allocation|allocazione/,"Il CV contiene attività di allocazione");
  }
  if(family==="Retail & Retail Operations"){
    // A showroom can be wholesale, sales, or an academic project; it is not
    // sufficient evidence of store/retail operations on its own.
    add(/order entry|inserimento (?:degli )?ordini|registrazione ordini/,"Il CV riporta attività di inserimento ordini");
    add(/store operations|operativit[aà] (?:dei )?negozi/,"Il CV descrive attività operative nella rete retail");
  }
  if(family==="Supply Chain & Logistics"){
    add(/inventory|inventario|\bstock\b/,"Il CV riporta esperienza su stock e inventario");
    add(/distribution|distribuzion/,"Il CV cita attività di distribuzione");
    add(/logistics|logistica/,"Il CV cita attività di logistica");
  }
  if(family==="E-commerce & Digital"){
    add(/e-commerce|ecommerce|e-shop/,"Nel CV è documentata un'attività legata all'e-commerce");
    add(/digital strategy|digital experience/,"Nel CV è riportato un progetto sull'esperienza digitale");
  }
  if(family==="Product Management & Development"){
    add(/product development|sviluppo prodotto/,"Nel CV compaiono attività di sviluppo prodotto");
    add(/capsule/,"Nel CV è documentato un progetto su capsule e collezioni");
    add(/costing/,"Nel CV è documentato lavoro sul costing");
  }
  return [...new Set(out)].slice(0,2);
}

// Light rows of every fresh vacancy, page by page, at most MAX_ACTIVE_JOBS.
const MAX_ACTIVE_JOBS=12000;
// Same vacancies and columns in compact form, with md5(description), from
// public.hunt_match_light_jobs (one call per 2000 vacancies). null when the
// function is not available: the caller then reads as before.
async function readActiveJobsCompact(db:any,cutoff:string,verifiedSince:string){
  const data:any[]=[],digests=new Map<string,string>();
  let after:string|null=null;
  while(data.length<MAX_ACTIVE_JOBS){
    const page:any=await db.rpc("hunt_match_light_jobs",{p_cutoff:cutoff,p_verified_since:verifiedSince,p_after:after,p_limit:2000});
    if(page.error||!Array.isArray(page.data))return null;
    for(const values of page.data){
      const {row,descriptionMd5}:any=fromCompactLight(values);
      data.push(row);digests.set(String(row.id),descriptionMd5);
    }
    if(page.data.length<2000)break;
    after=String(page.data[page.data.length-1][0]);
  }
  return {data:data.slice(0,MAX_ACTIVE_JOBS),digests,raw:data.length};
}
// Compact read first; the paged object read is the fallback.
async function readActiveJobs(db:any,cutoff:string,verifiedSince:string):Promise<{data:any[]|null,error:any,digests:Map<string,string>|null}>{
  const compact=await readActiveJobsCompact(db,cutoff,verifiedSince).catch(()=>null);
  if(compact)return {data:compact.data,error:null,digests:compact.digests};
  const paged=await readActiveJobsPaged(db,cutoff,verifiedSince);
  return {...paged,digests:null};
}
async function readActiveJobsPaged(db:any,cutoff:string,verifiedSince:string){
  const data:any[]=[];
  for(let from=0;from<MAX_ACTIVE_JOBS;from+=1000){
    const page=await db.from("jobs").select(LIGHT_JOB_COLUMNS)
      .in("state",["active_verified","active_likely"])
      .or(`published_at.gte.${cutoff},and(published_at.is.null,first_seen_at.gte.${cutoff})`)
      .gte("last_verified_at",verifiedSince)
      .order("id",{ascending:true})
      .range(from,from+999);
    if(page.error)return {data:null,error:page.error};
    data.push(...(page.data||[]));
    if((page.data||[]).length<1000)break;
  }
  return {data,error:null};
}

Deno.serve(meterUsage("hunt-match-refresh",async(req)=>{
  const db=admin();
  const supplied=req.headers.get("x-hunt-cron")||"";
  const {data:secret}=await db.from("internal_runtime_secrets").select("secret_hash").eq("name","hunt_cron_token").single();
  if(!secret||!supplied||!safeEqual(await sha256Hex(supplied),secret.secret_hash))return new Response('{"error":"unauthorized"}',{status:401});

  const cutoff=freshnessCutoff();
  const params=await req.json().catch(()=>({}));
  const nowMs=Date.now();
  let readBytesEstimate=0;
  const measure=(rows:any)=>{try{readBytesEstimate+=JSON.stringify(rows??null).length}catch{}return rows};
  // 1) Cheap check first: a Postgres-side digest of every input the matcher
  // reads (vacancies, users, CVs, preferences, recommendations). It is read
  // BEFORE the data, so any change made after this point is seen next run.
  const [stateRead,tokenRead]=await Promise.all([
    db.rpc("hunt_match_refresh_state_get"),
    db.rpc("hunt_match_change_token")
  ]);
  // State is optional: without it (migration not applied yet) every run is FULL,
  // exactly like the previous matcher.
  const previousState=stateRead?.error?null:measure(stateRead?.data??null);
  const changeToken=tokenRead?.error?null:(measure(tokenRead?.data)?String(tokenRead.data):null);
  if(canSkipRun({state:previousState,engineVersion:ENGINE_VERSION,token:changeToken,nowMs,forceFull:params?.full===true})){
    return new Response(JSON.stringify({ok:true,mode:"skipped",modeReason:"no_input_changed",readBytesEstimate}),{headers:{"content-type":"application/json"}});
  }
  const [{data:jobs,error:jobsError,digests:compactDigests},{data:prefs,error:prefsError},{data:profiles,error:profilesError},{data:personal,error:personalError},{data:cvs,error:cvsError},{data:existingMatches,error:existingMatchesError}]=await Promise.all([
    // Light columns only: descriptions are read below just for vacancies that
    // must be evaluated again (see incremental-plan.mjs).
    // Read page by page (PostgREST returns at most 1,000 rows per request): with
    // the radar import (11/12/2026) there are several thousand fresh vacancies.
    readActiveJobs(db,cutoff,new Date(nowMs-7*DAY).toISOString()),
    db.from("career_preferences").select("user_id,primary_role_families,preferred_locations,relocation_locations,employment_types,preferences"),
    db.from("profiles").select("user_id,seniority").eq("onboarding_completed",true),
    db.from("user_personalization").select("user_id,interest_areas,avoid_role_traits"),
    db.from("user_cvs").select("id,user_id,parsed_profile,is_default,active,target_role_families,updated_at").eq("active",true),
    db.from("user_job_matches").select("user_id,job_id,match_score,priority_score,reasons,gaps,model_version,calculated_at").limit(5000)
  ]);
  // Never transform a transient database error into a false "zero recommendations".
  if(jobsError||prefsError||profilesError||personalError||cvsError||existingMatchesError||(existingMatches||[]).length>=5000){
    console.error("HUNT match-refresh: one or more source reads failed");
    return new Response('{"ok":false,"error":"data_unavailable"}',{status:503,headers:{"content-type":"application/json"}});
  }
  [jobs,prefs,profiles,personal,cvs,existingMatches].forEach(measure);
  const lightRows=(jobs||[]).map((row:any)=>lightJob(row));
  const fullRows=new Map<string,any>();
  const loadFull=async(ids:string[])=>{
    const missing=[...new Set(ids.map(String))].filter(id=>!fullRows.has(id));
    for(let i=0;i<missing.length;i+=100){
      const {data,error}=await db.from("jobs").select(FULL_JOB_COLUMNS).in("id",missing.slice(i,i+100));
      if(error)throw Error("full_job_read_failed");
      for(const row of measure(data)||[])fullRows.set(String(row.id),row);
    }
  };
  const withFull=(rows:any[])=>rows.map((row:any)=>fullRows.get(String(row.id))||row);
  // Description digests are computed inside Postgres: 32 characters per job
  // instead of the full description text.
  const digests=new Map<string,string>();
  let digestsAvailable=false;
  if(compactDigests){
    // Already read with the compact rows: no separate digest calls.
    for(const [id,md5] of compactDigests)digests.set(id,md5);
    digestsAvailable=lightRows.every((j:any)=>digests.has(String(j.id)));
  }else if(lightRows.length){
    // Blocks of 1000: the RPC reads at most 2000 ids and PostgREST returns at
    // most 1000 rows, so one call for ~5000 radar jobs forced FULL mode (~10 MB).
    let digestFailed=false;
    for(let i=0;i<lightRows.length&&!digestFailed;i+=1000){
      const {data:digestRows,error:digestError}=await db.rpc("hunt_job_description_digests",{p_job_ids:lightRows.slice(i,i+1000).map((j:any)=>j.id)});
      if(digestError||!Array.isArray(digestRows)){digestFailed=true;break}
      for(const row of measure(digestRows))digests.set(String(row.id),String(row.description_md5||""));
    }
    digestsAvailable=!digestFailed&&lightRows.every((j:any)=>digests.has(String(j.id)));
  }else digestsAvailable=true;
  try{
    // Exact canonical choice among duplicates still needs their descriptions.
    await loadFull([...duplicateCandidateIds(lightRows,Date.parse(cutoff),nowMs)]);
  }catch{
    return new Response('{"ok":false,"error":"data_unavailable"}',{status:503,headers:{"content-type":"application/json"}});
  }
  // The database keeps every observation; personal suggestions only use actionable,
  // recently verified vacancies, with one representative per official requisition.
  const {jobs:uniqueLight,duplicateIds}=chooseUniqueJobs(withFull(lightRows),Date.parse(cutoff),nowMs);
  const storedMatches=new Map((existingMatches||[]).map((m:any)=>[existingRecommendationKey(m.user_id,m.job_id),m]));
  const storedJobIds=new Set((existingMatches||[]).map((m:any)=>String(m.job_id)));
  const userFps:Record<string,string>={};
  {
    const byUser=(rows:any[])=>{const m=new Map<string,any[]>();for(const r of rows||[]){if(!m.has(r.user_id))m.set(r.user_id,[]);m.get(r.user_id)!.push(r)}return m};
    const profilesBy=byUser(profiles||[]),personalBy=byUser(personal||[]),cvsBy=byUser(cvs||[]);
    for(const pref of prefs||[])userFps[pref.user_id]=await userFingerprint({
      pref,profile:(profilesBy.get(pref.user_id)||[])[0]||null,
      personal:(personalBy.get(pref.user_id)||[])[0]||null,cvs:cvsBy.get(pref.user_id)||[]
    });
  }
  const jobFps=new Map<string,string>();
  for(const job of uniqueLight)jobFps.set(String(job.id),await jobFingerprint(job,digests.get(String(job.id))));
  const uniqueJobIds=uniqueLight.map((j:any)=>String(j.id));
  const plan=planEvaluation({
    state:previousState,engineVersion:ENGINE_VERSION,nowMs,uniqueJobIds,jobFps,userFps,
    storedMatchKeys:(existingMatches||[]).filter((m:any)=>m.model_version===MODEL_VERSION&&m.user_id in userFps).map((m:any)=>existingRecommendationKey(m.user_id,m.job_id)),
    digestsAvailable,forceFull:params?.full===true
  });
  try{await loadFull([...plan.evaluate])}catch{
    return new Response('{"ok":false,"error":"data_unavailable"}',{status:503,headers:{"content-type":"application/json"}});
  }
  const uniqueJobs=withFull(uniqueLight);
  const removeIdsByUser=new Map<string,Set<string>>();
  const markForRemoval=(userId:string,jobId:string)=>{
    if(!storedMatches.has(existingRecommendationKey(userId,jobId)))return;
    if(!removeIdsByUser.has(userId))removeIdsByUser.set(userId,new Set());
    removeIdsByUser.get(userId)!.add(jobId);
  };
  // Remove recommendations whose vacancies have left the actionable set
  // (closed, stale, too old, or no longer verified). Preserve the vacancy row,
  // user CVs, applications and dossiers; only stale recommendation rows go.
  const inactiveRows=inactiveMatchRows(existingMatches||[],new Set(uniqueJobIds),new Set(Object.keys(userFps)));
  for(const row of inactiveRows)markForRemoval(String(row.user_id),String(row.job_id));
  let analysisWrites=0,recommendationWrites=0,skippedWrites=0,priorityOnlyRefreshes=0;
  const exactCutoffMs=Date.parse(cutoff);
  const provablyOldJobIDs=(jobs||[]).filter((j:any)=>{
    if(!j.provider_creation_at)return false;
    const age=Date.parse(String(j.provider_creation_at));
    return !Number.isFinite(age)||age<exactCutoffMs;
  }).map((j:any)=>j.id);
  // These matches can have recent first_seen_at despite being created many
  // weeks earlier. Clear computed recommendations; never delete vacancies,
  // CVs, user applications, or human-added feedback.
  const oldWithMatches=provablyOldJobIDs.filter((id:string)=>storedJobIds.has(String(id)));
  for(let i=0;i<oldWithMatches.length;i+=100){
    const {error}=await db.from("user_job_matches").delete()
      .in("job_id",oldWithMatches.slice(i,i+100));
    if(error)return new Response('{"ok":false,"error":"provider_age_cleanup_failed"}',
      {status:503,headers:{"content-type":"application/json"}});
  }
  const profileMap=new Map((profiles||[]).map((x:any)=>[x.user_id,x]));
  const personalMap=new Map((personal||[]).map((x:any)=>[x.user_id,x]));
  // Keep every CV version. Different vacancies can require different evidence.
  const cvMap=new Map<string,any[]>();
  for(const cv of cvs||[]){
    if(!cvMap.has(cv.user_id))cvMap.set(cv.user_id,[]);
    cvMap.get(cv.user_id)!.push(cv);
  }
  const chooseForFamily=(userId:string,family:string,desc:string)=>
    chooseRelevantCvProfile(cvMap.get(userId)||[],family,desc);

  let considered=0,matched=0,rejected=0,missingDetails=0;
  const pendingUpserts:any[]=[];
  const matchedKeys=new Set<string>();
  const evaluated=new Set<string>();
  for(const job of uniqueJobs){
    if(!plan.evaluate.has(String(job.id)))continue;
    // A partial (light) row must never be evaluated or written back.
    if(job.__light)return new Response('{"ok":false,"error":"incomplete_job_read"}',{status:503,headers:{"content-type":"application/json"}});
    evaluated.add(String(job.id));
    const desc=String(job.description||"");
    if(desc.trim().length<250){
      // Do not claim strong CV fit when employer duties or mandatory
      // qualifications are missing; keep vacancy accessible for repair.
      for(const row of existingMatches||[])if(row.job_id===job.id)markForRemoval(row.user_id,job.id);
      missingDetails++;
      continue;
    }
    const family=roleFamily(job.canonical_title)||job.role_family;
    const minYears=extractMinYears(desc);
    const jobSeniority=seniority(job.canonical_title,desc);
    const languages=requiredLanguages(desc);
    const specialist=specialistSignals(desc,job.canonical_title);
    const analysis={
      min_years_experience:minYears,
      required_languages:languages,
      specialist_signals:specialist
    };
    if(analysisNeedsWrite(job,family,jobSeniority,analysis)){
      const now=new Date().toISOString();
      const metadata={
        ...(job.metadata||{}),
        hard_requirements:{...analysis,analyzed_at:now,analyzer_version:"eligibility-v2"}
      };
      const {error:writeError}=await db.from("jobs").update({
        role_family:family,
        seniority:jobSeniority,
        metadata,
        updated_at:now
      }).eq("id",job.id);
      if(writeError)return new Response('{"ok":false,"error":"job_analysis_write_failed"}',
        {status:503,headers:{"content-type":"application/json"}});
      analysisWrites++;
      // Fingerprint what is now stored, so our own write is not seen as a change.
      jobFps.set(String(job.id),await jobFingerprint({...job,role_family:family,seniority:jobSeniority,metadata},digests.get(String(job.id))));
    }

    for(const pref of prefs||[]){
      considered++;
      const profile=profileMap.get(pref.user_id) as any;
      const pers=personalMap.get(pref.user_id) as any;
      const cv=chooseForFamily(pref.user_id,family,desc);
      const primary=pref.primary_role_families||[];
      const radar=String(pref.preferences?.radar_scope||"smart");
      const direct=Boolean(family&&primary.includes(family));
      const adjacent=adjacency(primary,family);
      const preferredHit=locationHit(job.city,pref.preferred_locations||[]);
      const relocationHit=locationHit(job.city,pref.relocation_locations||[]);
      const capacity=experienceCapacity(cv);
      const hardReasons:string[]=[];

      if(job.remote_mode!=="remote"&&(pref.preferred_locations||[]).length+(pref.relocation_locations||[]).length>0&&!preferredHit&&!relocationHit)hardReasons.push("location");
      const cvParsed=Boolean(cv?.profile_confirmed_by_user||cv?.profile_verified_from_user_history);
      const earlyCareer=["internship","trainee","entry_level","assistant","junior"].includes(profile?.seniority||"entry_level");
      if(minYears!==null&&capacity!==null&&minYears>capacity+0.25)hardReasons.push("experience_years");
      // With no verified years of experience, 3+ year roles are not entry-level.
      if(minYears!==null&&capacity===null&&minYears>=3)hardReasons.push("experience_years_unverified");
      if(minYears!==null&&minYears>0&&earlyCareer&&!cvParsed)hardReasons.push("experience_unverified_until_cv");
      if(["manager","senior_manager","head_director"].includes(jobSeniority)&&earlyCareer)hardReasons.push("seniority");
      if(supplierRiskNeedsExplicitInterest(job.canonical_title,pers?.interest_areas||[]))hardReasons.push("supplier_risk_specialization_not_selected");
      if(radar==="focused"&&!direct)hardReasons.push("outside_focused_target");
      if(radar==="smart"&&!direct&&!adjacent)hardReasons.push("outside_smart_adjacency");
      if(!family)hardReasons.push("unclassified_role");

      const avoid=pers?.avoid_role_traits||[];
      const lower=job.canonical_title.toLowerCase();
      if(avoid.includes("store_sales")&&/(sales assistant|sales specialist|sales consultant|style advisor|client advisor|sales associate|sales advisor)/.test(lower))hardReasons.push("excluded_store_sales");
      if(avoid.includes("technical_it")&&family==="Technology")hardReasons.push("excluded_technology");
      if(avoid.includes("constant_customer_contact")&&/(customer service|customer care|customer support|client advisor|sales advisor)/.test(lower))hardReasons.push("excluded_constant_customer_contact");
      if(avoid.includes("backoffice_admin")&&/(back.office|administrative assistant|data entry|invoice entry|invoice processing)/.test(lower))hardReasons.push("excluded_backoffice_admin");
      if(avoid.includes("pure_commercial")&&/(sales representative|business development|account executive|area sales manager|field sales)/.test(lower))hardReasons.push("excluded_pure_commercial");

      if(hardReasons.length){
        markForRemoval(pref.user_id,job.id);
        rejected++;continue;
      }

      let score=25;
      const reasons:string[]=[];
      const gaps:string[]=[];
      if(direct){score+=42;reasons.push("Target professionale diretto: "+family)}
      else if(adjacent){score+=20;reasons.push("Ruolo adiacente ai tuoi target, con contenuti professionali collegati")}
      const signals=roleEvidence(desc,job.canonical_title,family,pers);
      score+=Math.min(15,signals.length*5);
      if(signals.includes("merch_product"))reasons.push("Il lavoro riguarda direttamente assortimento, collezione o mix prodotto")
      if(signals.includes("merch_performance"))reasons.push("Il ruolo usa vendite, performance, stock o analisi per guidare decisioni di merchandising")
      if(signals.includes("planning_core"))reasons.push("Le attività includono forecast, budget, stock, inventory o allocation")
      if(signals.includes("planning_numbers"))reasons.push("La componente quantitativa è centrale: analisi, performance e pianificazione")
      if(signals.includes("buying_core"))reasons.push("Il ruolo lavora su buying, ordini, budget o relazione con fornitori")
      if(signals.includes("buying_product"))reasons.push("La selezione e costruzione dell'assortimento prodotto è parte del lavoro")
      if(signals.includes("sourcing_operations"))reasons.push("Le mansioni includono gestione dei fornitori, degli ordini o dei processi produttivi")
      if(signals.includes("sourcing_product"))reasons.push("L’attività di sourcing riguarda materiali, collezioni o sviluppo del prodotto moda")
      if(signals.includes("supply_core"))reasons.push("Le responsabilità riguardano flussi logistici, distribuzione, stock o consegne")
      if(signals.includes("supply_ops"))reasons.push("Il ruolo richiede coordinamento operativo dei flussi e dei processi")
      if(signals.includes("retail_ops_core"))reasons.push("Il lavoro è focalizzato su processi e operatività della rete retail")
      if(signals.includes("retail_ops_numbers"))reasons.push("Il ruolo usa report, KPI e performance per migliorare le operazioni retail")
      if(signals.includes("ecom_core"))reasons.push("Le attività sono direttamente legate a e-commerce e merchandising digitale")
      if(signals.includes("ecom_numbers"))reasons.push("La posizione misura performance e conversione del canale digitale")
      if(signals.includes("product_dev_core"))reasons.push("Il ruolo include attività concrete di sviluppo prodotto, campioni o materiali")
      const cvReasons=profileEvidence(cv,family);
      if(cvReasons.length){
        score+=Math.min(10,cvReasons.length*5);
        reasons.push(...cvReasons);
      }
      if(preferredHit||relocationHit)score+=5;
      if(minYears!==null&&capacity!==null&&minYears>capacity)gaps.push("La vacancy richiede almeno "+minYears+" anni di esperienza, da verificare rispetto al CV");
      if(minYears!==null&&capacity===null&&minYears>0)gaps.push("Il CV non documenta un numero di anni verificabile rispetto al requisito richiesto");
      if(specialist.length&&Object.keys(cv||{}).length===0)gaps.push("La vacancy richiede competenze specialistiche che HUNT verificherà sul CV prima di consigliarla con alta confidenza")
      score=Math.max(0,Math.min(100,score));

      const priority=priorityScore(score,job.vacancy_confidence,job.published_at||job.first_seen_at,nowMs);
      const minScore=radar==="explore"?60:radar==="focused"?72:68;
      if(score<minScore){
        markForRemoval(pref.user_id,job.id);
        rejected++;continue;
      }
      const computed={
        user_id:pref.user_id,job_id:job.id,match_score:score,
        priority_score:priority,reasons,gaps,
        model_version:MODEL_VERSION,calculated_at:new Date().toISOString()
      };
      const oldMatch=storedMatches.get(existingRecommendationKey(pref.user_id,job.id));
      if(matchNeedsWrite(oldMatch,computed))pendingUpserts.push(computed);
      else skippedWrites++;
      matchedKeys.add(existingRecommendationKey(pref.user_id,job.id));
      matched++;
    }
  }
  // Vacancies and users unchanged since the last evaluation keep their score,
  // reasons and gaps; only time-dependent priority (posting age, vacancy
  // confidence) is recomputed, with no description read.
  for(const job of uniqueJobs){
    if(evaluated.has(String(job.id)))continue;
    for(const pref of prefs||[]){
      const key=existingRecommendationKey(pref.user_id,job.id);
      const oldMatch=storedMatches.get(key) as any;
      if(!oldMatch||oldMatch.model_version!==MODEL_VERSION)continue;
      const computed={
        user_id:oldMatch.user_id,job_id:oldMatch.job_id,match_score:oldMatch.match_score,
        priority_score:priorityScore(Number(oldMatch.match_score),job.vacancy_confidence,job.published_at||job.first_seen_at,nowMs),
        reasons:oldMatch.reasons||[],gaps:oldMatch.gaps||[],
        model_version:MODEL_VERSION,calculated_at:new Date().toISOString()
      };
      if(matchNeedsWrite(oldMatch,computed)){pendingUpserts.push(computed);priorityOnlyRefreshes++}
      else skippedWrites++;
      matched++;
    }
  }
  // Batch only changed recommendations. A 5-minute scan must not rewrite
  // every unchanged user's job match or issue DELETE for nonexistent rows.
  for(let i=0;i<pendingUpserts.length;i+=100){
    const batch=pendingUpserts.slice(i,i+100);
    const {error}=await db.from("user_job_matches").upsert(batch,{onConflict:"user_id,job_id"});
    if(error)return new Response('{"ok":false,"error":"recommendation_write_failed"}',
      {status:503,headers:{"content-type":"application/json"}});
    recommendationWrites+=batch.length;
  }
  // Only delete rows we actually observed, scoped to their original owner.
  for(const [userId,ids] of removeIdsByUser){
    const all=[...ids];
    for(let i=0;i<all.length;i+=100){
      const {error}=await db.from("user_job_matches").delete()
        .eq("user_id",userId).in("job_id",all.slice(i,i+100));
      if(error)return new Response('{"ok":false,"error":"rejected_match_cleanup_failed"}',
        {status:503,headers:{"content-type":"application/json"}});
    }
  }
  // Preserve source vacancies, CVs, applications and feedback.
  const duplicatesWithMatches=duplicateIds.filter((id:string)=>storedJobIds.has(String(id)));
  for(let i=0;i<duplicatesWithMatches.length;i+=100){
    const {error}=await db.from("user_job_matches").delete().in("job_id",duplicatesWithMatches.slice(i,i+100));
    if(error)return new Response('{"ok":false,"error":"duplicate_cleanup_failed"}',
      {status:503,headers:{"content-type":"application/json"}});
  }
  // Persist the evaluation state only after every write above succeeded.
  const state=nextState({previous:previousState,mode:plan.mode,engineVersion:ENGINE_VERSION,nowMs,uniqueJobIds,jobFps,userFps,evaluated,matchedKeys,token:changeToken});
  const {error:stateError}=await db.rpc("hunt_match_refresh_state_put",{p_state:state});
  return new Response(JSON.stringify({ok:true,jobsRead:compactDigests?"compact":"paged",mode:plan.mode,modeReason:plan.reason,changeReasons:plan.reasons,jobsEvaluated:evaluated.size,descriptionsRead:fullRows.size,digestsAvailable,stateSaved:!stateError,readBytesEstimate,priorityOnlyRefreshes,considered,matched,rejected,missingDetails,uniqueVacancies:uniqueJobs.length,duplicateRecommendationsRemoved:duplicatesWithMatches.length,providerOldCandidatesExcluded:provablyOldJobIDs.length,analysisWrites,recommendationWrites,skippedWrites,actualDeletes:[...removeIdsByUser.values()].reduce((n,s)=>n+s.size,0)}),{headers:{"content-type":"application/json"}});
}));
