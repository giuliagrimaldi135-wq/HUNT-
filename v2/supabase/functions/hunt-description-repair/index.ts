import {meterUsage} from "./usage-meter.mjs";
import { createClient } from "npm:@supabase/supabase-js@2";
import { extractOfficialDescription, officialText, isBotChallenge } from "./extract-description.mjs";
import { RADAR_RUNNER, radarCandidates, familiesFor, apiDetailUrl, descriptionHtmlFromApi, cityFilter, RADAR_REPAIR_COLUMNS, withAttempt } from "./radar-priority.mjs";
const HEADERS={"user-agent":"HUNT/2 official-job-description-check"};
// Read one vacancy's text from its official source. Redirects are followed
// only inside the same host (e.g. a trailing slash), never to another site.
// Why a page gave no text is recorded (description_repair.reason), so failures
// can be checked and temporary ones retried sooner (radar-priority.mjs).
type Read={description:string,method:string}|{reason:string};
async function readOfficial(job:any):Promise<Read>{
  const url=String(job.primary_apply_url||"");
  const u=new URL(url);
  if(u.protocol!=="https:"||u.username||u.password)return {reason:"invalid_url"};
  const api=apiDetailUrl(url);
  if(api){
    const res=await fetch(api.url,{redirect:"error",signal:AbortSignal.timeout(7500),headers:{...HEADERS,accept:"application/json"}});
    if(!res.ok)return {reason:"http_"+res.status};
    const text=officialText(descriptionHtmlFromApi(api.kind,await res.json()));
    return text?{description:text,method:api.kind+"_api"}:{reason:"no_description"};
  }
  const res=await fetch(url,{redirect:"follow",signal:AbortSignal.timeout(7500),headers:{...HEADERS,accept:"text/html,application/xhtml+xml"}});
  if(new URL(res.url||url).hostname!==u.hostname)return {reason:"redirect_offsite"};
  const body=/text\/html|application\/xhtml\+xml/i.test(res.headers.get("content-type")||"")?await res.text():"";
  if(isBotChallenge(body))return {reason:"anti_bot"};
  if(!res.ok)return {reason:"http_"+res.status};
  if(!body)return {reason:"not_html"};
  return extractOfficialDescription(body,job.canonical_title,job.requisition_id||"")||{reason:"no_description"};
}
async function repairOne(client:any,job:any,lightRow=false){
  let read:Read;
  try{read=await readOfficial(job)}catch(e){read={reason:/timeout|abort/i.test(String((e as any)?.name||e))?"timeout":"network"}}
  const result="description" in read?read:null;
  const at=new Date().toISOString();
  const repair={status:result?"repaired":"unavailable",attempted_at:at,...(result?{method:result.method}:{reason:(read as any).reason})};
  // A light radar row has no full metadata: only the repair key is sent and the
  // database merges it (guard on radar rows, hunt_jobs_identity_guard).
  const metadata=lightRow?{discovered_by:RADAR_RUNNER,description_repair:repair}:{...(job.metadata||{}),description_repair:repair};
  if(result){
    const {error}=await client.from("jobs").update({description:result.description,metadata,updated_at:at}).eq("id",job.id);
    if(!error)return true;
  }
  await client.from("jobs").update({metadata}).eq("id",job.id);
  return false;
}
// Radar vacancies have no text yet; read only those some user could receive.
async function repairRadar(client:any){
  const {data:prefs,error:pe}=await client.from("career_preferences").select("primary_role_families,preferred_locations,relocation_locations,preferences");
  if(pe)return {error:"preferences_failed"};
  // Only the role families some user could receive (smaller read).
  const families=[...new Set((prefs||[]).flatMap((p:any)=>[...familiesFor(p).keys()]))];
  if(!families.length)return {checked:0,repaired:0,unavailable:0};
  const rows:any[]=[];
  const places=cityFilter(prefs||[]);
  for(let from=0;from<12000;from+=1000){
    let q=client.from("jobs")
      .select(RADAR_REPAIR_COLUMNS)
      .eq("metadata->>discovered_by",RADAR_RUNNER).is("description",null)
      .in("state",["active_verified","active_likely"]).in("role_family",families);
    if(places)q=q.or(places);
    const {data,error}=await q.order("id").range(from,from+999);
    if(error)return {error:"radar_fetch_failed"};
    rows.push(...(data||[]).map(withAttempt));
    if((data||[]).length<1000)break;
  }
  const pending=radarCandidates(rows,prefs||[]);
  let repaired=0;
  // A few pages at a time: polite to the employer sites, fast enough here.
  for(let i=0;i<pending.length;i+=5){
    const done=await Promise.all(pending.slice(i,i+5).map(j=>repairOne(client,j,true)));
    repaired+=done.filter(Boolean).length;
  }
  return {checked:pending.length,repaired,unavailable:pending.length-repaired};
}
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
Deno.serve(meterUsage("hunt-description-repair",async req=>{
 if(req.method!=="POST")return Response.json({error:"method_not_allowed"},{status:405});
 const client=db(),token=req.headers.get("x-hunt-cron")||"";
 const {data:secret,error:e}=await client.from("internal_runtime_secrets").select("secret_hash").eq("name","hunt_cron_token").single();
 if(e||!secret||!token||!equal(await sha(token),secret.secret_hash))return Response.json({error:"unauthorized"},{status:401});
 const radar=await repairRadar(client);
 const {data:rows,error}=await client.from("jobs")
   .select("id,canonical_title,requisition_id,description,primary_apply_url,metadata")
   .in("state",["active_verified","active_likely"])
   // Not radar rows (handled above), and only rows whose text is missing or
   // shorter than 250 characters: reading every description just to discard
   // it cost ~5 MB of egress per run. One `or` holding both conditions.
   .or(`and(or(metadata->>discovered_by.is.null,metadata->>discovered_by.neq.${RADAR_RUNNER}),or(description.is.null,description.not.like.${"_".repeat(250)}*))`)
   .order("last_verified_at",{ascending:false}).limit(1400);
 if(error)return Response.json({ok:false,error:"fetch_failed"},{status:503});
 const now=Date.now();
 const pending=(rows||[]).filter((j:any)=>{
   if(String(j.description||"").trim().length>=250)return false;
   if(j.metadata?.discovered_by===RADAR_RUNNER)return false;
   const retry=Date.parse(j.metadata?.description_repair?.attempted_at||"");
   return !Number.isFinite(retry)||now-retry>24*3600000;
 }).slice(0,6);
 let checked=0,repaired=0;
 for(const job of pending){checked++;if(await repairOne(client,job))repaired++}
 const unavailable=checked-repaired;
 return Response.json({ok:true,checked,repaired,unavailable,pending:pending.length,radar});
}));
