import {meterUsage} from "./usage-meter.mjs";

import {createClient} from "npm:@supabase/supabase-js@2";
import {isRealCareerPosting,trustedSmartRecruitersIdentity,isEligibleForStaleTransition} from "./ats-ingestion-guard.mjs";
import {shouldProbeATS,atsScanStatus} from "./ats-source-health.mjs";
import {leverPostingCreatedAtISO} from "./lever-original-date.mjs";
import {leverPageUrl,leverNextPageOffset,leverCatalogComplete,providerCountryCode,successfulATSParserFlag,safeCatalogOffset} from "./ats-world-coverage.mjs";
import {needsATSVerification,selectATSCatalogSlice} from "./ats-egress-policy.mjs";
const enc=new TextEncoder();
const trim=(v:unknown,n=12000)=>String(v??"").replace(/\s+/g," ").trim().slice(0,n);
async function hash(v:string){const d=await crypto.subtle.digest("SHA-256",enc.encode(v));return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,"0")).join("")}
function eq(a:string,b:string){if(a.length!==b.length)return false;let v=0;for(let i=0;i<a.length;i++)v|=a.charCodeAt(i)^b.charCodeAt(i);return v===0}
function client(){
 const url=Deno.env.get("SUPABASE_URL")||"",raw=Deno.env.get("SUPABASE_SECRET_KEYS");
 let key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
 if(raw){try{const p=JSON.parse(raw);key=p.default||Object.values(p)[0]||key}catch{}}
 if(!url||!key)throw Error("Supabase credentials unavailable");
 return createClient(url,String(key),{auth:{persistSession:false,autoRefreshToken:false}});
}
function norm(s:string){return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g," ").trim()}
function cleanHTML(s:unknown){
 return trim(String(s??"").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&quot;/gi,'"').replace(/&#39;/gi,"'"),16000)
}
import {roleFamily} from "./ats-role-family.mjs";
import {canonicalApplyUrl,IDENTITY_COLUMNS,pickExistingJob} from "./job-identity.mjs";
// Source ingestion is global and must NEVER inherit a specific candidate's role filters.
// CV, seniority, geography and unwanted-role exclusions belong to hunt-match-refresh.
function eligible(title:string){
 const t=title.trim();
 return isRealCareerPosting(t);
}
function sen(title:string){
 if(/intern|stage|stagiaire/i.test(title))return "internship";
 if(/apprentice|trainee|graduate/i.test(title))return "trainee";
 if(/assistant/i.test(title))return "assistant";
 if(/junior|jr[.\s]/i.test(title))return "junior";
 if(/head of|director|chief|vice president/i.test(title))return "head_director";
 if(/senior|sr\.|principal/i.test(title))return "senior_manager";
 if(/manager|lead/i.test(title))return "manager";
 return "entry_level";
}
function safeURL(v:unknown){
 try{const u=new URL(String(v));return (u.protocol==="https:"&&!u.username&&!u.password)?u.href:null}catch{return null}
}
function apiURL(source:any){
 const board=trim(source.config?.board,90);
 if(!/^[a-z0-9_-]{2,90}$/i.test(board))throw Error("Invalid ATS board ID");
 if(source.source_family==="ats_lever")return leverPageUrl(board,source.config?.catalog_page_offset);
 if(source.source_family==="ats_greenhouse")return "https://boards-api.greenhouse.io/v1/boards/"+board+"/jobs?content=true";
 if(source.source_family==="ats_ashby")return "https://api.ashbyhq.com/posting-api/job-board/"+board;
 if(source.source_family==="ats_smartrecruiters"){
   const offset=Math.max(0,Math.min(50000,Number(source.config?.catalog_page_offset)||0));
   return "https://api.smartrecruiters.com/v1/companies/"+board+"/postings?limit=100&offset="+offset;
 }
 if(source.source_family==="ats_workable")return "https://www.workable.com/api/accounts/"+board+"?details=true";
 throw Error("Unsupported ATS family");
}
function mapped(source:any,data:any){
 if(source.source_family==="ats_lever"&&Array.isArray(data)){
  return data.map((x:any)=>({
    title:trim(x.text,200),location:trim(x.categories?.location||"",140),
    description:cleanHTML(x.descriptionPlain||x.description||""),
    url:safeURL(x.hostedUrl),apply:safeURL(x.applyUrl)||safeURL(x.hostedUrl),
    id:trim(x.id,110),remote:/remote/i.test(String(x.workplaceType||x.categories?.location||"")),
     countryCode:providerCountryCode(x.country),providerCreatedRaw:x.createdAt
  }));
 }
 if(source.source_family==="ats_greenhouse"&&Array.isArray(data.jobs)){
  return data.jobs.map((x:any)=>({
    title:trim(x.title,200),location:trim(x.location?.name||"",140),
    description:cleanHTML(x.content||""),
    url:safeURL(x.absolute_url),apply:safeURL(x.absolute_url),
    id:trim(x.id,100),remote:/remote/i.test(String(x.location?.name||""))
  }));
 }
 if(source.source_family==="ats_ashby"&&Array.isArray(data.jobs)){
  return data.jobs.filter((x:any)=>x.isListed!==false).map((x:any)=>({
    title:trim(x.title,200),location:trim(x.location||"",140),
    description:cleanHTML(x.descriptionPlain||x.descriptionHtml||""),
    url:safeURL(x.jobUrl),apply:safeURL(x.applyUrl)||safeURL(x.jobUrl),
    id:trim(x.id,100),remote:Boolean(x.isRemote)
  }));
 }
 if(source.source_family==="ats_workable"&&Array.isArray(data.jobs)){
  return data.jobs.map((x:any)=>({
    title:trim(x.title,200),location:trim([x.city,x.state,x.country].filter(Boolean).join(", "),140),
    description:cleanHTML(x.description||""),url:safeURL(x.application_url)||safeURL(x.url)||safeURL(x.shortlink),
    apply:safeURL(x.url)||safeURL(x.application_url)||safeURL(x.shortlink),
    id:trim(x.shortcode||x.code||x.id,110),
    remote:Boolean(x.telecommuting)||/remote/i.test(String(x.workplace_type||"")),
    posted:x.published_on||null,providerEmploymentType:trim(x.employment_type,90)
  }));
 }
 if(source.source_family==="ats_smartrecruiters"&&Array.isArray(data.content)){
  return data.content.map((x:any)=>({
    title:trim(x.name,200),location:trim([x.location?.city,x.location?.region].filter(Boolean).join(", "),140),
    description:"",url:safeURL(x.postingUrl),apply:safeURL(x.applyUrl)||safeURL(x.postingUrl),
    id:trim(x.id,110),remote:Boolean(x.location?.remote),
    posted:x.releasedDate||null
  }));
 }
 throw Error("Malformed public ATS response");
}
Deno.serve(meterUsage("hunt-ats-board-scan",async(req)=>{
 try{
  const db=client(),supplied=req.headers.get("x-hunt-cron")||"";
  const {data:secret,error:secretError}=await db.from("internal_runtime_secrets").select("secret_hash").eq("name","hunt_cron_token").single();
  if(secretError||!secret||!supplied||!eq(await hash(supplied),secret.secret_hash))return Response.json({error:"unauthorized"},{status:401});
  const params=await req.json().catch(()=>({}));
  let selection=db.from("sources")
    .select("id,company_id,source_family,base_url,config,last_scan_at,consecutive_failures")
    .eq("source_type","public_ats_board").eq("active",true);
  if(params?.source_id&&/^[0-9a-f-]{36}$/i.test(String(params.source_id)))selection=selection.eq("id",String(params.source_id));
  const {data:candidates,error}=await selection.order("last_scan_at",{ascending:true,nullsFirst:true}).limit(params?.source_id?1:80);
  if(error)throw Error(error.message);
  const eligibleSources=(candidates||[]).filter((s:any)=>params?.source_id||shouldProbeATS(s));
  const sources=eligibleSources.slice(0,6);
  const skippedBackoff=(candidates||[]).length-eligibleSources.length;
  let boards=0,available=0,inserted=0,updated=0,rejected=0,failedBoards=0,unchanged=0;
  const details:any[]=[];
  for(const source of sources||[]){
   boards++;
   let scanned=0,created=0,ignored=0;
   const at=new Date().toISOString();
   try{
    const response=await fetch(apiURL(source),{
      signal:AbortSignal.timeout(15000),
      headers:{"accept":"application/json","user-agent":"HUNT/2 career-board-reader (public published vacancies)"}
    });
    if(!response.ok)throw Error("ATS HTTP "+response.status);
    const raw=await response.text();
    if(raw.length>4500000)throw Error("ATS board response too large");
    const parsed=JSON.parse(raw);
    const entries=mapped(source,parsed);
    const pageOffset=safeCatalogOffset(source.config?.catalog_page_offset);
    // Do not retire a vacancy based on a partial catalog page.
    const isCompleteBoard=source.source_family==="ats_lever"
      ?leverCatalogComplete(pageOffset,entries.length)
      :source.source_family==="ats_smartrecruiters"
      ?pageOffset===0&&Number(parsed.totalFound||0)<=entries.length
      :entries.length<250;
    const liveURLs=new Set(entries.map((x:any)=>x.url).filter(Boolean));
    available+=entries.length;
    const recentLinks=new Set<string>();
    const previousCursor=Math.max(0,Number(source.config?.catalog_cursor)||0);
    const pageSize=source.source_family==="ats_smartrecruiters"?12:20;
    // Always include the newest official postings, then rotate older ones.
    // Never sacrifice new discovery just to save database reads.
    const {selected,nextCursor,wrapped}=selectATSCatalogSlice(entries,previousCursor,pageSize,4);
    const seenURLs=[...new Set(selected.map((x:any)=>x.url).filter(Boolean))];
    let selectedLinks:any[]=[];
    if(seenURLs.length){
      const {data,error:linksError}=await db.from("job_sources")
        .select("job_id,listing_url,last_verified_at,active")
        .eq("source_id",source.id).in("listing_url",seenURLs).limit(80);
      if(linksError)throw Error(linksError.message);
      selectedLinks=data||[];
    }
    const linksByURL=new Map(selectedLinks.map((x:any)=>[x.listing_url,x]));
    const previousOffset=pageOffset;
    const nextOffset=source.source_family==="ats_lever"
      ?leverNextPageOffset(previousOffset,entries.length,wrapped)
      :source.source_family==="ats_smartrecruiters"&&wrapped
      ?(Number(parsed.totalFound||0)>previousOffset+entries.length?previousOffset+entries.length:0)
      :previousOffset;
    for(const item of selected){
      if(!item.title||!eligible(item.title)){rejected++;ignored++;continue}
      const summaryURL=item.url;
      const seenLink:any=linksByURL.get(item.url);
      // An official ATS list confirms this posting still exists.
      // Avoid full description reads, PATCHes and link updates if recently verified.
      if(seenLink&&!needsATSVerification(seenLink)){
        scanned++;unchanged++;continue;
      }
      if(source.source_family==="ats_smartrecruiters"&&item.id){
        const board=trim(source.config?.board,90),id=encodeURIComponent(item.id);
        const detailURL="https://api.smartrecruiters.com/v1/companies/"+board+"/postings/"+id;
        try{
          const res=await fetch(detailURL,{signal:AbortSignal.timeout(8500),headers:{"accept":"application/json"}});
          if(!res.ok)throw Error("Posting details HTTP "+res.status);
          const details=await res.json();
          const sections=details.jobAd?.sections||{};
          const jobText=[sections.jobDescription?.text||"",sections.qualifications?.text||""].filter(Boolean).join("\n\n");
          item.description=cleanHTML(jobText);
          item.url=safeURL(details.postingUrl)||safeURL(details.applyUrl)||item.url;
          item.apply=safeURL(details.applyUrl)||safeURL(details.postingUrl)||item.apply;
          item.posted=details.releasedDate||item.posted||null;
          item.remote=Boolean(details.location?.remote||item.remote);
          if(details.location?.city)item.location=trim([details.location.city,details.location.region].filter(Boolean).join(", "),140);
        }catch{
          rejected++;ignored++;continue;
        }
      }
      if(!item.url||!item.description||item.description.length<75){rejected++;ignored++;continue}
      if(recentLinks.has(item.url))continue;recentLinks.add(item.url);scanned++;
       const providerCreated=source.source_family==="ats_lever"?leverPostingCreatedAtISO(item.providerCreatedRaw):null;
      // This is a live public ATS listing. Do not invent a publication date: first_seen_at is distinct.
      let existingLink:any=linksByURL.get(item.url)||null;
      if(!existingLink&&summaryURL!==item.url){
        const {data,error:linkLookupError}=await db.from("job_sources")
          .select("job_id,listing_url,last_verified_at,active")
          .eq("source_id",source.id).eq("listing_url",item.url).maybeSingle();
        if(linkLookupError)throw Error(linkLookupError.message);
        existingLink=data;
      }
      let existingId=existingLink?.job_id||null;
      const location=item.location||null;
      const stamp=new Date().toISOString();
      const role=roleFamily(item.title);
      // A board+requisition ID proves a specific official posting. Cross-source
      // lookups avoid creating a second job when a brand group shares a board.
      if(!existingId){
        const identity=trustedSmartRecruitersIdentity(source,item);
        if(identity){
          const {data:found,error:identityError}=await db.from("jobs")
            .select("id").eq("requisition_id",identity.id)
            .ilike("primary_apply_url",identity.postingsUrlPrefix+"%")
            .order("first_seen_at",{ascending:true}).limit(1);
          if(identityError)throw Error(identityError.message);
          existingId=found?.[0]?.id||null;
        }
      }
      if(!existingId){
        const {data:sharedLink,error:sharedError}=await db.from("job_sources")
          .select("job_id").eq("listing_url",item.url).order("last_seen_at",{ascending:false}).limit(1);
        if(sharedError)throw Error(sharedError.message);
        existingId=sharedLink?.[0]?.job_id||null;
      }
      // Same official posting already written by another scanner (e.g. the radar
      // with jobs.smartrecruiters.com/<board>/<id> while this scan sees
      // /<board>/<id>-<title>?oga=true): same normalized URL, no second job.
      if(!existingId){
        const key=canonicalApplyUrl(item.apply||item.url);
        if(key){
          const {data:sameURL,error:canonicalError}=await db.from("jobs")
            .select(IDENTITY_COLUMNS).eq("canonical_apply_url",key).limit(10);
          if(canonicalError)throw Error(canonicalError.message);
          existingId=pickExistingJob(sameURL||[])?.id||null;
        }
      }
      // Legacy/custom scanners may have created the canonical job before
      // recording a job_sources row. Exact official apply URLs are a safe
      // identity fallback; title similarity is deliberately not used.
      if(!existingId){
        const {data:byApplyURL,error:applyLookupError}=await db.from("jobs")
          .select("id").eq("primary_apply_url",item.apply||item.url)
          .order("first_seen_at",{ascending:true}).limit(1);
        if(applyLookupError)throw Error(applyLookupError.message);
        existingId=byApplyURL?.[0]?.id||null;
      }
      if(existingId){
        const {data:prior,error:readError}=await db.from("jobs")
          .select("description,published_at,country_code,metadata,role_family").eq("id",existingId).single();
        if(readError)throw Error(readError.message);
        const patch:any={
          last_seen_at:stamp,last_verified_at:stamp,updated_at:stamp,
          state:"active_verified",confidence_label:"VERIFIED ACTIVE",vacancy_confidence:96
        };
        if(item.description.length>String(prior?.description||"").length)patch.description=item.description;
        if(!prior?.role_family&&role)patch.role_family=role;
        if(!prior?.country_code&&item.countryCode)patch.country_code=item.countryCode;
         // Creation precedes publication. It can safely bound maximum
         // possible freshness without falsely claiming a datePosted.
         if(providerCreated)patch.metadata={...(prior?.metadata||{}),
           provider_creation_at:providerCreated,provider_creation_source:"lever_createdAt_public_postings_API",
           provider_creation_is_publication_date:false};
        if(!prior?.published_at&&item.posted&&Number.isFinite(Date.parse(item.posted))&&Date.parse(item.posted)<=Date.now())
          patch.published_at=new Date(item.posted).toISOString();
        const {error:jobError}=await db.from("jobs").update(patch).eq("id",existingId);
        if(jobError)throw Error(jobError.message);
        if(existingLink){
          const {error:linkUpdateError}=await db.from("job_sources")
            .update({last_seen_at:stamp,last_verified_at:stamp,active:true})
            .eq("source_id",source.id).eq("listing_url",item.url);
          if(linkUpdateError)throw Error(linkUpdateError.message);
        }else{
          const {error:newLinkError}=await db.from("job_sources").insert({
            job_id:existingId,source_id:source.id,external_job_id:item.id||null,
            listing_url:item.url,apply_url:item.apply,raw_title:item.title,
            raw_location:location,last_seen_at:stamp,last_verified_at:stamp,active:true
          });
          if(newLinkError)throw Error(newLinkError.message);
        }
        updated++;continue;
      }
      const {data:job,error:insertError}=await db.from("jobs").insert({
        company_id:source.company_id,canonical_title:item.title,normalized_title:norm(item.title),
        role_family:role,seniority:sen(item.title),employment_type:item.providerEmploymentType
          ?(/^intern|stag|tirocin|apprentice/i.test(item.providerEmploymentType)?"internship":/^part/i.test(item.providerEmploymentType)?"part_time":"full_time")
          :(sen(item.title)==="internship"?"internship":"full_time"),
        city:location,country_code:item.countryCode||null,remote_mode:item.remote?"remote":"onsite",
        description:item.description,requisition_id:item.id||null,
        primary_apply_url:item.apply,
        state:"active_verified",vacancy_confidence:96,confidence_label:"VERIFIED ACTIVE",
        published_at:item.posted&&Number.isFinite(new Date(item.posted).getTime())&&new Date(item.posted).getTime()<=Date.now()
          ?new Date(item.posted).toISOString():null,
        first_seen_at:stamp,last_seen_at:stamp,last_verified_at:stamp,
        metadata:{discovered_by:"hunt-ats-board-v4",catalog_scope:"all_public_roles",public_ats:source.source_family,posted_date:item.posted?"provider_date":"not_exposed",employment_type_inferred_from_title:!item.providerEmploymentType,source_verified_at:stamp,
          ...(providerCreated?{provider_creation_at:providerCreated,provider_creation_source:"lever_createdAt_public_postings_API",provider_creation_is_publication_date:false}:{})}
      }).select("id").single();
      if(insertError||!job)throw Error(insertError?.message||"Job insert failed");
      const {error:linkError}=await db.from("job_sources").insert({
        job_id:job.id,source_id:source.id,external_job_id:item.id||null,listing_url:item.url,
        apply_url:item.apply,raw_title:item.title,raw_location:location,last_seen_at:stamp,last_verified_at:stamp,active:true
      });
      if(linkError){await db.from("jobs").delete().eq("id",job.id);throw Error(linkError.message)}
      created++;inserted++;
    }
    // After three or more missed rotations, a posting absent from the full official
    // board list becomes stale. This is safer than treating web search snippets as current.
    let stale=0;
    if(entries.length>0&&isCompleteBoard){
      const {data:linked}=await db.from("job_sources")
        .select("job_id,listing_url,last_seen_at").eq("source_id",source.id).eq("active",true).limit(700);
      for(const link of linked||[]){
        if(liveURLs.has(link.listing_url))continue;
        if(!isEligibleForStaleTransition(link.last_seen_at))continue;
        // Deactivate only the missing source link. A job remains current if
        // another independent official source has still verified it.
        const {error:inactiveError}=await db.from("job_sources")
          .update({active:false}).eq("source_id",source.id).eq("listing_url",link.listing_url);
        if(inactiveError)continue;
        const {data:otherActive,error:otherError}=await db.from("job_sources")
          .select("id").eq("job_id",link.job_id).eq("active",true).limit(1);
        if(otherError||otherActive?.length)continue;
        const {error:jobError}=await db.from("jobs").update({
          state:"stale_possible",vacancy_confidence:50,confidence_label:"STALE / NEEDS RECHECK",
          updated_at:at
        }).eq("id",link.job_id).eq("state","active_verified");
        if(!jobError)stale++;
      }
    }
    const health=atsScanStatus(entries.length,scanned);
    if(health==="degraded")failedBoards++;
    const healthPatch:any={
      last_scan_at:at,health_status:health,
      consecutive_failures:health==="degraded"?(source.consecutive_failures||0)+1:0,
      config:{...(source.config||{}),catalog_cursor:nextCursor,catalog_page_offset:nextOffset}
    };
    if(health==="healthy"||health==="reachable_no_listings")healthPatch.last_success_at=at;
    const {error:healthError}=await db.from("sources").update(healthPatch).eq("id",source.id);
    if(healthError)throw Error("ATS health record update failed");
    if(health!=="healthy"||(source.consecutive_failures||0)>0){
      await db.from("source_scan_runs").insert({
        source_id:source.id,started_at:at,finished_at:new Date().toISOString(),
        request_ok:true,parser_ok:successfulATSParserFlag(),extracted_jobs:scanned,
        health_status:health,error_code:health==="degraded"?"ats_zero_accepted_jobs":null,
        metadata:{runner:"hunt-ats-board-scan-v6",family:source.source_family,
          fetched:entries.length,ignored,created,stale,catalog_page_offset:previousOffset,next_page_offset:nextOffset}
      });
    }
    details.push({family:source.source_family,board:source.config?.board,status:health,fetched:entries.length,created,checked:scanned,ignored,unchanged,stale,catalog_cursor:nextCursor,catalog_page_offset:nextOffset});
   }catch(e){
    failedBoards++;
    const msg=String(e instanceof Error?e.message:e).slice(0,180);
    const httpError=msg.match(/^Error:\s*ATS HTTP (\d{3})|^ATS HTTP (\d{3})/);
    const httpStatus=httpError?Number(httpError[1]||httpError[2]):null;
    await db.from("sources").update({
      last_scan_at:at,health_status:"degraded",consecutive_failures:(source.consecutive_failures||0)+1
    }).eq("id",source.id);
    await db.from("source_scan_runs").insert({
      source_id:source.id,started_at:at,finished_at:new Date().toISOString(),
      request_ok:httpStatus===null,parser_ok:false,extracted_jobs:0,
      health_status:"degraded",error_code:httpStatus?"ats_http_"+httpStatus:"ats_processing_error",
      metadata:{runner:"hunt-ats-board-scan-v6",family:source.source_family,error_detail:msg}
    });
    details.push({family:source.source_family,board:source.config?.board,status:"error",error:msg});
   }
  }
  return Response.json({ok:failedBoards===0,partial:failedBoards>0,failedBoards,
    backoffSkipped:skippedBackoff,boards,available,inserted,updated,rejected,unchanged,details});
 }catch(e){return Response.json({error:String(e instanceof Error?e.message:e)},{status:500})}
}));
