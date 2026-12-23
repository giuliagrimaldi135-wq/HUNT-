// HUNT radar -> Supabase jobs. Authorised by the user on 11/12/2026.
// Reads the public radar file (official sources only, refreshed on GitHub) and
// writes it into `jobs` with the same columns as the other scanners, so radar
// offers get the same matching, dossier and application flow.
import {meterUsage} from "./usage-meter.mjs";
import {createClient} from "npm:@supabase/supabase-js@2";
import {RUNNER,MAX_NEW_PER_RUN,validateRadar,jobRow,resolveCompany,slugify,descriptionsPayload,readWithRetry} from "./radar-import.mjs";
import {canonicalApplyUrl,IDENTITY_COLUMNS,pickExistingJob,groupByCanonical} from "./job-identity.mjs";

const RADAR_URL="https://raw.githubusercontent.com/giuliagrimaldi135-wq/HUNT-/main/hunt2-preview/radar/jobs.json";
// Official texts read by the radar on sites that refuse the Supabase servers.
const DESCRIPTIONS_URL="https://raw.githubusercontent.com/giuliagrimaldi135-wq/HUNT-/main/hunt2-preview/radar/descriptions.json";
const enc=new TextEncoder();
async function sha(v:string){return [...new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(v)))].map(x=>x.toString(16).padStart(2,"0")).join("")}
function equal(a:string,b:string){if(a.length!==b.length)return false;let v=0;for(let i=0;i<a.length;i++)v|=a.charCodeAt(i)^b.charCodeAt(i);return v===0}
function db(){
 const url=Deno.env.get("SUPABASE_URL")||"",raw=Deno.env.get("SUPABASE_SECRET_KEYS");
 let key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
 if(raw){try{const v=JSON.parse(raw);key=String(v.default||Object.values(v)[0]||key)}catch{}}
 if(!url||!key)throw Error("Missing Supabase environment");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
const chunks=<T,>(list:T[],size:number)=>{const out:T[][]=[];for(let i=0;i<list.length;i+=size)out.push(list.slice(i,i+size));return out};
// PostgREST returns at most 1,000 rows per request: read long lists page by page.
async function readAll(build:(from:number,to:number)=>any,max=30000){
 const out:any[]=[];
 for(let from=0;from<max;from+=1000){
  const {data,error}=await readWithRetry(()=>build(from,from+999));
  if(error)throw Error("paged_read_failed: "+String(error.message||error.code||"").slice(0,80));
  out.push(...(data||[]));
  if((data||[]).length<1000)break;
 }
 return out;
}

Deno.serve(meterUsage("hunt-radar-import",async req=>{
 if(req.method!=="POST")return Response.json({error:"method_not_allowed"},{status:405});
 const client=db(),token=req.headers.get("x-hunt-cron")||"";
 const {data:secret,error:secretError}=await client.from("internal_runtime_secrets").select("secret_hash").eq("name","hunt_cron_token").single();
 if(secretError||!secret||!token||!equal(await sha(token),secret.secret_hash))return Response.json({error:"unauthorized"},{status:401});
 const dry=Boolean((await req.json().catch(()=>({})))?.dry_run);
 try{
  // Incoming download (not Supabase egress).
  const res=await fetch(RADAR_URL,{signal:AbortSignal.timeout(30000),headers:{"accept":"application/json","user-agent":"HUNT/2 radar-import"}});
  if(!res.ok)return Response.json({ok:false,error:"radar_unavailable",status:res.status},{status:503});
  const payload=await res.json();
  const check=validateRadar(payload);
  if(!check.ok)return Response.json({ok:false,error:check.reason},{status:422});

  const companies=await readAll((a,b)=>client.from("companies").select("id,name,slug").order("id").range(a,b));
  const bySlug=new Map<string,any>(),byName=new Map<string,any>();
  for(const c of companies||[]){bySlug.set(String(c.slug),c);byName.set(String(c.name).toLowerCase(),c)}

  // Every radar row, mapped; the same offer (same normalized official URL,
  // e.g. with and without the trailing slash) is kept once.
  const rows=new Map<string,{row:any,brand:string}>();
  for(const job of payload.jobs){
   const row=jobRow(job,check.generatedAt);
   const key=row&&canonicalApplyUrl(row.primary_apply_url);
   if(key&&!rows.has(key))rows.set(key,{row,brand:String(job.brand||"")});
  }
  const urls=[...rows.keys()];

  // Which of these offers are already jobs (written by any scanner), matched on
  // the normalized official URL. Only identity columns are read (egress).
  const existing=new Map<string,any>();
  // Small batches: each URL travels in the request line (long URLs, 414 otherwise).
  for(const part of chunks(urls,30)){
   const {data,error}=await readWithRetry(()=>client.from("jobs").select(IDENTITY_COLUMNS).in("canonical_apply_url",part));
   if(error)throw Error("jobs_lookup_failed: "+String(error.message||error.code||"").slice(0,80));
   for(const [key,list] of groupByCanonical(data||[])){const pick=pickExistingJob(list);if(pick)existing.set(key,pick)}
  }

  // Companies missing for new jobs (created as not monitored: no extra scans).
  const toCreate=new Map<string,any>();
  for(const [url,{brand}] of rows){
   if(existing.has(url))continue;
   const c=resolveCompany(brand,bySlug,byName);
   if(c?.create&&!toCreate.has(c.create.slug))toCreate.set(c.create.slug,c.create);
  }
  let companiesCreated=0;
  if(!dry&&toCreate.size){
   for(const part of chunks([...toCreate.values()],200)){
    const {data,error}=await client.from("companies").upsert(part,{onConflict:"slug",ignoreDuplicates:false}).select("id,name,slug");
    if(error)throw Error("companies_write_failed: "+String(error.message||error.code||"").slice(0,80));
    for(const c of data||[]){bySlug.set(String(c.slug),c);byName.set(String(c.name).toLowerCase(),c);companiesCreated++}
   }
  }

  // New jobs: inserted (bounded per run). Existing radar jobs: refreshed.
  // Jobs written by another scanner keep their data; only their sighting is noted.
  const inserts:any[]=[],refreshes:any[]=[];
  for(const [url,{row,brand}] of rows){
   const prior=existing.get(url);
   if(!prior){
    const company=bySlug.get(slugify(brand))||byName.get(brand.toLowerCase());
    if(company&&inserts.length<MAX_NEW_PER_RUN)inserts.push({...row,company_id:company.id});
    continue;
   }
   if(prior.discovered_by===RUNNER&&!prior.redirected_from){
    // Radar-owned row: rewritten in bulk with what the radar sees now.
    refreshes.push({...row,id:prior.id,company_id:prior.company_id,closed_at:null});
   }
  }
  let inserted=0,refreshed=0,closed=0,failures=0,descriptionsSet=0;
  if(!dry){
   for(const part of chunks(inserts,200)){
    const {error}=await client.from("jobs").insert(part);
    if(error){failures++;console.error("insert",error.message.slice(0,160))}else inserted+=part.length;
   }
   for(const part of chunks(refreshes,200)){
    const {error}=await client.from("jobs").upsert(part,{onConflict:"id"});
    if(error){failures++;console.error("refresh",error.message.slice(0,160))}else refreshed+=part.length;
   }
   // Texts go only into radar offers that still have none (decided in the
   // database); the download is from GitHub, not Supabase egress.
   try{
    const dres=await fetch(DESCRIPTIONS_URL,{signal:AbortSignal.timeout(20000),headers:{"accept":"application/json","user-agent":"HUNT/2 radar-import"}});
    if(dres.ok){
     const texts=descriptionsPayload(await dres.json());
     if(Object.keys(texts).length){
      const {data:n,error:de}=await client.rpc("hunt_radar_set_descriptions",{p_texts:texts});
      if(de)console.error("descriptions",String(de.message||de.code||"").slice(0,120));else descriptionsSet=Number(n)||0;
     }
    }
   }catch(e){console.error("descriptions",String(e).slice(0,120))}
   // Closing is decided only on a fresh radar file.
   if(check.fresh){
    // The database closes radar offers missing from the file: no list of
    // radar jobs travels back to this function (egress).
    const {data:closedCount,error:closeError}=await client.rpc("hunt_radar_close_missing",{p_canonical_urls:urls});
    if(closeError)failures++;else closed=Number(closedCount)||0;
   }
  }
  return Response.json({ok:failures===0,dry_run:dry,radar_generated_at:check.generatedAt,radar_fresh:check.fresh,
   radar_jobs:payload.jobs.length,mapped:rows.size,already_in_db:existing.size,companies_created:companiesCreated,
   companies_needed:toCreate.size,new_jobs:dry?inserts.length:inserted,refreshed,closed,descriptions_set:descriptionsSet,failures});
 }catch(e){
  console.error("HUNT radar-import:",String(e instanceof Error?e.message:e).slice(0,200));
  return Response.json({ok:false,error:String(e instanceof Error?e.message:e).slice(0,120)},{status:500});
 }
}));
