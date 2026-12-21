// The live smoke test is a read-only application-data test, not a penetration
// test or an RLS audit. Authentication creates/revokes test sessions only.
export const LIVE_BASE="https://giuliagrimaldi135-wq.github.io/HUNT-/hunt2-preview/";
const SITE_ORIGIN="https://giuliagrimaldi135-wq.github.io";
const API_ORIGIN="https://dfiokxjfgqoboxckcuut.supabase.co";
const CDN_ORIGIN="https://cdn.jsdelivr.net";
const TABLES=new Set([
 "applications","career_preferences","companies","company_signals","jobs",
 "outreach_auto_signals","profiles","repost_events","user_cvs","user_job_dossiers",
 "user_job_feedback","user_job_matches","user_news_reads","user_outreach_drafts",
 "user_personalization","world_news_items","push_subscriptions"
]);
const PRIVATE_TABLES=new Set(["applications","career_preferences","profiles","user_cvs","user_job_dossiers","user_job_feedback","user_job_matches","user_news_reads","user_outreach_drafts","user_personalization","push_subscriptions"]);
const READ_METHODS=new Set(["GET","HEAD"]);
const validId=value=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const validEmail=value=>typeof value==="string"&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export function liveConfiguration(env,base){
 if(base!==undefined&&base!==LIVE_BASE)throw new Error("Live test base must be the official HUNT URL.");
 if(env.HUNT_E2E_TEST_ACCOUNTS_CONFIRMED!=="synthetic-only")throw new Error("Explicit approval and two dedicated synthetic accounts are required.");
 if(env.HUNT_SHOT)throw new Error("Screenshots are disabled in live mode.");
 const accounts=[
  {email:env.HUNT_E2E_EMAIL,password:env.HUNT_E2E_PASSWORD,id:env.HUNT_E2E_USER_ID,role:"cv"},
  {email:env.HUNT_E2E_EMAIL_2,password:env.HUNT_E2E_PASSWORD_2,id:env.HUNT_E2E_USER_ID_2,role:"no_cv"}
 ];
 if(accounts.some(a=>!validEmail(a.email)||!validId(a.id)||typeof a.password!=="string"||a.password.length<8)
   ||accounts[0].email.toLowerCase()===accounts[1].email.toLowerCase()||accounts[0].id.toLowerCase()===accounts[1].id.toLowerCase())
  throw new Error("Two distinct test-account credentials and IDs must be provided through environment variables.");
 return {base:LIVE_BASE,accounts:accounts.map(a=>({...a,id:a.id.toLowerCase()}))};
}

export function classifyLiveRequest({url,method,preflightMethod}){
 let u;
 try{u=new URL(url)}catch{return "blocked"}
 if(u.protocol!=="https:"||u.username||u.password||u.hash||/%(?:2f|5c|2e|25)/i.test(u.pathname))return "blocked";
 const verb=String(method||"").toUpperCase();
 if(u.origin===SITE_ORIGIN&&u.pathname.startsWith("/HUNT-/")&&READ_METHODS.has(verb))return "static";
 if(u.origin===CDN_ORIGIN&&u.pathname.startsWith("/npm/")&&READ_METHODS.has(verb))return "static";
 if(u.origin!==API_ORIGIN)return "blocked";
 if(verb==="OPTIONS"){
  const intended=String(preflightMethod||"").toUpperCase();
  if(!["GET","HEAD","POST"].includes(intended))return "blocked";
  const allowed=classifyLiveRequest({url,method:intended});
  return ["read","auth"].includes(allowed)?"preflight":"blocked";
 }
 if(READ_METHODS.has(verb)){
  const table=/^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname)?.[1];
  if(TABLES.has(table)||u.pathname==="/auth/v1/user")return "read";
 }
 if(verb==="POST"){
  const grants=u.searchParams.getAll("grant_type");
  if(u.pathname==="/auth/v1/token"&&grants.length===1&&["password","refresh_token"].includes(grants[0])&&[...u.searchParams.keys()].length===1)return "auth";
  if(u.pathname==="/auth/v1/logout"&&[...u.searchParams.keys()].every(k=>k==="scope")&&u.searchParams.getAll("scope").length<=1
    &&(!u.searchParams.has("scope")||["global","local"].includes(u.searchParams.get("scope"))))return "auth";
 }
 return "blocked";
}

// Install before any pages. Never continue() to the browser: Playwright
// routes only the first URL in a redirect chain, so fetch once and reject
// every redirect instead. The caller must set serviceWorkers:"block".
export async function installLiveReadOnlyGuard(context,account){
 if(!validId(account?.id)||!validEmail(account?.email)||typeof account?.password!=="string")throw new Error("Missing approved test identity.");
 let authenticated=false,accessToken=null,refreshToken=null;
 if(typeof context.routeWebSocket!=="function")throw new Error("Playwright WebSocket routing is required.");
 const stats={static:0,read:0,auth:0,preflight:0,blocked:0,redirects:0,errors:0};
 await context.routeWebSocket("**/*",async ws=>{
  stats.blocked++;
  await ws.close();
 });
 await context.route("**/*",async route=>{
  let category="blocked",response;
  try{
   const req=route.request();
   category=classifyLiveRequest({url:req.url(),method:req.method(),preflightMethod:req.headers()["access-control-request-method"]});
   if(category!=="blocked"&&category!=="static"){
    const u=new URL(req.url()),table=/^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname)?.[1];
    // No application-data request until this exact approved identity is authenticated.
    // Even with a broken RLS policy, do not issue an unscoped private query.
    if(table&&(category==="read"||category==="preflight")){
     const owner=u.searchParams.getAll("user_id");
     const select=u.searchParams.get("select")||"";
     const embedsPrivate=[...PRIVATE_TABLES].some(t=>new RegExp("(^|[^a-z_])"+t+"(?:!|\\s*\\()","i").test(select));
     if(!authenticated||embedsPrivate||(PRIVATE_TABLES.has(table)&&(owner.length!==1||owner[0]!=="eq."+account.id)))category="blocked";
    }
    if(category==="read"&&(!authenticated||req.headers().authorization!=="Bearer "+accessToken))category="blocked";
    if(category==="auth"){
     if(u.pathname==="/auth/v1/token"&&u.searchParams.get("grant_type")==="password"){
      const body=req.postDataJSON();
      if(body?.email!==account.email||body?.password!==account.password)category="blocked";
     }else if(!authenticated)category="blocked";
     else if(u.pathname==="/auth/v1/token"&&req.postDataJSON()?.refresh_token!==refreshToken)category="blocked";
     else if(u.pathname==="/auth/v1/logout"&&req.headers().authorization!=="Bearer "+accessToken)category="blocked";
    }
   }
   if(category==="blocked"){stats.blocked++;await route.abort("blockedbyclient");return}
   // Do not leak credentials, request URLs, headers, bodies or response text to logs.
   stats[category]++;
   response=await route.fetch({maxRedirects:0,maxRetries:0,timeout:30000});
   if(response.status()>=300&&response.status()<400){
    stats.redirects++;await route.abort("blockedbyclient");return;
   }
   if(category==="auth"&&response.ok()){
    const u=new URL(req.url());
    if(u.pathname==="/auth/v1/token"){
     const auth=await response.json();
     if(auth?.user?.id!==account.id||!auth.access_token||!auth.refresh_token){authenticated=false;accessToken=null;refreshToken=null;stats.blocked++;await route.abort("blockedbyclient");return}
     authenticated=true;accessToken=auth.access_token;refreshToken=auth.refresh_token;
    }else if(u.pathname==="/auth/v1/logout"){authenticated=false;accessToken=null;refreshToken=null;}
   }
   await route.fulfill({response});
  }catch{
   stats.errors++;
   await route.abort("failed").catch(()=>{});
  }finally{
   if(response)await response.dispose().catch(()=>{});
  }
 });
 return stats;
}
