// HUNT «Brand da contattare» automatico (authorised by the user on 14/12/2026).
// Every 6 hours: read the Fashion News of the last 45 days (titles only),
// keep the commercial moves of independent brands in a named city, and save
// them in outreach_auto_signals (public data, no personal information).
import {meterUsage} from "./usage-meter.mjs";
import {createClient} from "npm:@supabase/supabase-js@2";
import {leadsFromNews} from "./outreach-auto.mjs";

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
const MOVES="(apre|aprirà|apertura|inaugur|primo negozio|prima boutique|flagship|pop-up|pop up|debutt|sbarca|arriva|approda|showroom|wholesale|opens|opening|first store|launch|lancia|raccoglie|investment|funding|expands|enters)";

Deno.serve(meterUsage("hunt-outreach-signals",async req=>{
 if(req.method!=="POST")return Response.json({error:"method_not_allowed"},{status:405});
 const client=db(),token=req.headers.get("x-hunt-cron")||"";
 const {data:secret,error:e}=await client.from("internal_runtime_secrets").select("secret_hash").eq("name","hunt_cron_token").single();
 if(e||!secret||!token||!equal(await sha(token),secret.secret_hash))return Response.json({error:"unauthorized"},{status:401});
 const now=Date.now();
 // Titles and links only: a few KB per run.
 const {data:news,error}=await client.from("world_news_items").select("title,url,published_at")
   .gte("published_at",new Date(now-45*86400000).toISOString()).filter("title","imatch",MOVES)
   .order("published_at",{ascending:false}).limit(600);
 if(error)return Response.json({error:error.message},{status:500});
 const leads=leadsFromNews(news||[],now);
 if(leads.length){
  const rows=leads.map(l=>({key:l.key,brand:l.brand,cities:l.cities,lead:l,latest_at:l.signals[0].date,updated_at:new Date(now).toISOString()}));
  const {error:we}=await client.from("outreach_auto_signals").upsert(rows,{onConflict:"key"});
  if(we)return Response.json({error:we.message},{status:500});
 }
 // The list is rebuilt each run: brands no longer found (older than 45 days,
 // or excluded by improved rules) disappear.
 const keep=leads.map(l=>l.key);
 if(keep.length)await client.from("outreach_auto_signals").delete().not("key","in","("+keep.map(k=>'"'+k+'"').join(",")+")");
 return Response.json({ok:true,news:(news||[]).length,leads:leads.length});
}));
