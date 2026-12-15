// HUNT phone notifications (authorised by the user on 12/12/2026). Three times
// a day: for each device that turned notifications on, decide what is new for
// that person (notify-plan.mjs) and send it with the Web Push standard.
// Only Supabase reads plus two small writes (log, failed devices).
import {meterUsage} from "./usage-meter.mjs";
import {createClient} from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import {planNotifications} from "./notify-plan.mjs";

const APP_URL="https://giuliagrimaldi135-wq.github.io/HUNT-/hunt2-preview/";
const BRANDS_URL="https://raw.githubusercontent.com/giuliagrimaldi135-wq/HUNT-/main/data/outreach_signals_public.json";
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

Deno.serve(meterUsage("hunt-push-notify",async req=>{
 if(req.method!=="POST")return Response.json({error:"method_not_allowed"},{status:405});
 const client=db(),token=req.headers.get("x-hunt-cron")||"";
 const {data:secret,error:e}=await client.from("internal_runtime_secrets").select("secret_hash").eq("name","hunt_cron_token").single();
 if(e||!secret||!token||!equal(await sha(token),secret.secret_hash))return Response.json({error:"unauthorized"},{status:401});
 // Keys live only in Supabase Vault. First run: generate them here and store
 // them directly, so the private key is never seen by anyone.
 let privateKey=String((await client.rpc("hunt_vapid_private_key")).data||"");
 let publicKey=String((await client.rpc("hunt_vapid_public_key")).data||"");
 if(!privateKey||!publicKey){
  const keys=webpush.generateVAPIDKeys();
  const {error:ke}=await client.rpc("hunt_store_vapid_keys",{p_public:keys.publicKey,p_private:keys.privateKey});
  if(ke)return Response.json({error:"vapid_store_failed"},{status:500});
  privateKey=String((await client.rpc("hunt_vapid_private_key")).data||"");
  publicKey=String((await client.rpc("hunt_vapid_public_key")).data||"");
  if(!privateKey||!publicKey)return Response.json({error:"missing_vapid_key"},{status:500});
 }
 webpush.setVapidDetails(APP_URL,publicKey,privateKey);

 const {data:subs,error:se}=await client.from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth,failures").lt("failures",5).limit(500);
 if(se)return Response.json({error:se.message},{status:500});
 const users=[...new Set((subs||[]).map((s:any)=>s.user_id))];
 if(!users.length)return Response.json({ok:true,users:0,sent:0});
 const now=Date.now();
 const since=new Date(now-30*3600000).toISOString();
 // Shared data, read once: today's news and the public list of brands to contact.
 const [{data:news},curated,{data:auto}]=await Promise.all([
  client.from("world_news_items").select("id,title,published_at").gte("published_at",since).order("published_at",{ascending:false}).limit(60),
  fetch(BRANDS_URL,{signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():[]).catch(()=>[]),
  client.from("outreach_auto_signals").select("lead").gte("latest_at",new Date(now-5*86400000).toISOString().slice(0,10)).limit(100)
 ]);
 const brands=[...(Array.isArray(curated)?curated:[]),...(auto||[]).map((x:any)=>x.lead).filter(Boolean)];
 let sent=0,failed=0;
 for(const userId of users){
  const [{data:pref},{data:apps},{data:matches},{data:log},{data:personal}]=await Promise.all([
   client.from("career_preferences").select("preferred_locations,relocation_locations,preferences").eq("user_id",userId).maybeSingle(),
   client.from("applications").select("id,status,applied_at,next_action_at,metadata,jobs(canonical_title,companies(name))").eq("user_id",userId).not("next_action_at","is",null).limit(50),
   client.from("user_job_matches").select("job_id,match_score,priority_score,jobs(canonical_title,companies(name))").eq("user_id",userId).gte("match_score",70).order("priority_score",{ascending:false}).limit(25),
   client.from("notification_log").select("key").eq("user_id",userId).gte("sent_at",new Date(now-60*86400000).toISOString()).limit(2000),
   client.from("user_personalization").select("avoid_role_traits").eq("user_id",userId).maybeSingle()
  ]);
  const prefs=pref?.preferences?.notifications||{};
  const plan=planNotifications({
   apps:(apps||[]).map((a:any)=>({...a,brand:a.jobs?.companies?.name||a.metadata?.brand||"",role:a.jobs?.canonical_title||a.metadata?.role||""})),
   matches:(matches||[]).map((m:any)=>({job_id:m.job_id,match_score:m.match_score,priority_score:m.priority_score,title:m.jobs?.canonical_title||"",brand:m.jobs?.companies?.name||""})),
   news:news||[],brands,prefs,
   cities:[...(pref?.preferred_locations||[]),...(pref?.relocation_locations||[])],
   avoidSectors:pref?.preferences?.avoid_sectors||[],avoidTraits:personal?.avoid_role_traits||[],
   sent:new Set((log||[]).map((x:any)=>x.key)),now
  });
  if(!plan.length)continue;
  const devices=(subs||[]).filter((s:any)=>s.user_id===userId);
  for(const n of plan){
   const payload=JSON.stringify({title:n.title,body:n.body,url:APP_URL+"?view="+n.view,tag:n.key});
   let delivered=false;
   for(const d of devices){
    try{
     await webpush.sendNotification({endpoint:d.endpoint,keys:{p256dh:d.p256dh,auth:d.auth}},payload,{TTL:12*3600});
     delivered=true;
     await client.from("push_subscriptions").update({last_success_at:new Date().toISOString(),failures:0}).eq("id",d.id);
    }catch(err:any){
     failed++;
     // 404/410: the device turned notifications off or the browser was reset.
     if(err?.statusCode===404||err?.statusCode===410)await client.from("push_subscriptions").delete().eq("id",d.id);
     else await client.from("push_subscriptions").update({failures:(d.failures||0)+1}).eq("id",d.id);
    }
   }
   if(delivered){
    sent++;
    await client.from("notification_log").upsert([n.key,...((n as any).extraKeys||[])].map(key=>({user_id:userId,key,title:n.title})),{onConflict:"user_id,key",ignoreDuplicates:true});
   }
  }
 }
 return Response.json({ok:true,users:users.length,sent,failed});
}));
