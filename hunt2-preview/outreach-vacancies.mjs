// Bounded, read-only lookup of official Radar listings for brands shown in
// Brand da contattare. A result is NOT a CV match and absence is not exhaustive.
import {isActionablePreviewJob} from "./job-actionability.mjs?v=20261229-merged-guard";
import {requiresSeniorExperience,safePreliminaryJob,isStoreFloorRole,wantsStoreFloor} from "./preview-preference-policy.mjs?v=20261221-1";
import {allowedByPreferences} from "./member-preferences.mjs?v=20261221-feed";

const DAY=86400000, MAX_ROWS=120, MAX_PER_BRAND=3;
const EARLY=new Set(["internship","trainee","entry_level","assistant","junior"]);
const COMPLETED=new Set(["applied","follow_up","interview","offer","accepted","rejected","closed","withdrawn","declined"]);
export const DIRECT_VACANCY_COLUMNS="id,company_id,merged_into,canonical_title,role_family,seniority,city,last_verified_at,published_at,first_seen_at,primary_apply_url,state,quality_quarantine:metadata->quality_quarantine,level_source:metadata->>level_source,min_years_experience:metadata->hard_requirements->min_years_experience";
const fold=v=>String(v||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().trim();
const nameKey=v=>fold(v).replace(/['’]/g,"").replace(/[^a-z0-9]+/g," ").trim();
const slugsFor=v=>{
 const key=nameKey(v);
 const withSeparators=fold(v).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 return [...new Set([key.replace(/ /g,"-"),key.replace(/ /g,""),withSeparators].filter(x=>x&&x.length<=100))];
};
const cityKey=v=>nameKey(String(v||"").split(/[,;|]/)[0])
 .replace(/\bmilano\b/g,"milan").replace(/\broma\b/g,"rome").replace(/\bparigi\b/g,"paris")
 .replace(/\blondra\b/g,"london").replace(/\bfirenze\b/g,"florence").replace(/\btorino\b/g,"turin")
 .replace(/\bginevra\b/g,"geneva").replace(/\bzurigo\b/g,"zurich").replace(/\bnapoli\b/g,"naples").replace(/\bvenezia\b/g,"venice");
const cutoff=now=>{const d=new Date(now);d.setDate(d.getDate()-15);d.setHours(0,0,0,0);return d.getTime()};
export function directVacancyUrl(value){
 try{
  const u=new URL(String(value||""));
  // The Radar's primary apply URL, not a credential-bearing URL or a job aggregator.
  if(u.protocol!=="https:"||!u.hostname||u.username||u.password||/(^|\.)(linkedin\.com|indeed\.[a-z.]+|glassdoor\.[a-z.]+|jooble\.[a-z.]+)$/.test(u.hostname.toLowerCase()))return "";
  return u.href;
 }catch{return ""}
}
function eligible(row,prefs,seniority,now){
 const meta={...(row.metadata||{}),quality_quarantine:row.quality_quarantine??row.metadata?.quality_quarantine,level_source:row.level_source??row.metadata?.level_source,
 hard_requirements:{min_years_experience:row.min_years_experience??row.metadata?.hard_requirements?.min_years_experience}};
 const job={...row,metadata:meta};
 if(row.state!=="active_verified"||!String(row.canonical_title||"").trim()||!directVacancyUrl(row.primary_apply_url)||!isActionablePreviewJob(job,cutoff(now),now))return false;
 if(Date.parse(row.published_at||row.first_seen_at)>now||Date.parse(row.last_verified_at)>now)return false;
 if(!prefs.primary_role_families.includes(row.role_family))return false;
 const city=cityKey(row.city);
 if(!city||![...(prefs.preferred_locations||[]),...(prefs.relocation_locations||[])].some(c=>cityKey(c)===city))return false;
 if(!allowedByPreferences(job,row.company_name||"",prefs))return false;
 if(!wantsStoreFloor(prefs,prefs.primary_role_families)&&isStoreFloorRole(row.canonical_title))return false;
 if(EARLY.has(seniority||"entry_level")){
  if(!EARLY.has(row.seniority)||requiresSeniorExperience(row.canonical_title,row.seniority))return false;
  const years=meta.hard_requirements.min_years_experience;
  if(years!=null&&Number.isFinite(Number(years))&&Number(years)>=2)return false;
  // No body was read: explicit junior wording or a title-derived level only.
  if(meta.level_source!=="title"&&!safePreliminaryJob({...job,description:""},prefs.primary_role_families))return false;
 }else if(!row.seniority||meta.level_source==="unknown"){
  return false;
 }else if(["mid_level","manager","senior_manager","head_director"].includes(seniority)&&row.seniority!==seniority){
  return false;
 }
 return true;
}
const response=(leads,status)=>Object.fromEntries(leads.map(l=>[l.key,{status,jobs:[]}]));
const ok=result=>!result?.error&&Array.isArray(result?.data);
export async function resolveDirectVacancies(client,leads=[],prefs={},seniority="entry_level",userId="",now=Date.now()){
 if(!leads.length)return {};
 const roles=Array.isArray(prefs.primary_role_families)?prefs.primary_role_families.filter(Boolean):[];
 const cities=[...(prefs.preferred_locations||[]),...(prefs.relocation_locations||[])].map(cityKey).filter(Boolean);
 if(!roles.length||!cities.length||!userId)return response(leads,"needs_preferences");
 const slugs=[...new Set(leads.flatMap(l=>slugsFor(l.brand)))];
 if(!slugs.length)return response(leads,"unlinked");
 try{
  const companyResult=await client.from("companies").select("id,name,slug").in("slug",slugs).limit(Math.min(200,slugs.length+1));
  if(!ok(companyResult))return response(leads,"unavailable");
  const matches=Object.create(null);
  const results=response(leads,"unlinked");
  for(const lead of leads){
   // Slug narrows the query; the complete canonical name must also agree.
   const exact=companyResult.data.filter(c=>c.id&&nameKey(c.name)===nameKey(lead.brand)&&slugsFor(lead.brand).includes(c.slug));
   if(exact.length!==1)continue;
   matches[lead.key]=exact[0];
   results[lead.key]={status:"not_found",jobs:[]};
  }
  const ids=[...new Set(Object.values(matches).map(x=>x.id))];
  if(!ids.length)return results;
  const jobsResult=await client.from("jobs").select(DIRECT_VACANCY_COLUMNS)
   .in("company_id",ids).eq("state","active_verified").in("role_family",roles)
   .gte("last_verified_at",new Date(now-7*DAY).toISOString()).order("last_verified_at",{ascending:false}).limit(MAX_ROWS);
  if(!ok(jobsResult)){for(const key of Object.keys(matches))results[key]={status:"unavailable",jobs:[]};return results}
  const partial=jobsResult.data.length>=MAX_ROWS;
  const companyById=new Map(Object.values(matches).map(c=>[c.id,c.name]));
  const candidates=jobsResult.data.filter(row=>companyById.has(row.company_id)&&row.id&&eligible({...row,company_name:companyById.get(row.company_id)},prefs,seniority,now));
  const candidateIds=[...new Set(candidates.map(x=>x.id))];
  let excluded=new Set();
  if(candidateIds.length){
   // Respect this member's previous choices without retrieving CVs, descriptions or notes.
   const [hidden,applied]=await Promise.all([
    client.from("user_job_feedback").select("job_id").eq("user_id",userId).eq("feedback_type","hide").in("job_id",candidateIds),
    client.from("applications").select("job_id,status").eq("user_id",userId).in("job_id",candidateIds)
   ]);
   if(!ok(hidden)||!ok(applied)){for(const key of Object.keys(matches))results[key]={status:"unavailable",jobs:[]};return results}
   excluded=new Set([...hidden.data.map(x=>x.job_id),...applied.data.filter(x=>COMPLETED.has(x.status)).map(x=>x.job_id)]);
  }
  const excludedUrls=new Set(candidates.filter(row=>excluded.has(row.id)).map(row=>directVacancyUrl(row.primary_apply_url)));
  for(const [key,company] of Object.entries(matches)){
   const seen=new Set(),jobs=[];
   for(const row of candidates){
    if(row.company_id!==company.id||excluded.has(row.id))continue;
    const url=directVacancyUrl(row.primary_apply_url);
    if(seen.has(url)||excludedUrls.has(url))continue;
    seen.add(url);
    jobs.push({id:row.id,title:row.canonical_title,city:row.city,url,role:row.role_family,verifiedAt:row.last_verified_at});
    if(jobs.length>=MAX_PER_BRAND)break;
   }
   results[key]={status:jobs.length?"found":partial?"partial":"not_found",jobs};
  }
  return results;
 }catch{return response(leads,"unavailable")}
}
