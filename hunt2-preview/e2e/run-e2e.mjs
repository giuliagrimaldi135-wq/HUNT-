#!/usr/bin/env node
// End-to-end check of the official HUNT (hunt2-preview) with an account.
//
//   Rehearsal on fake data (no network, no Supabase):
//     node hunt2-preview/e2e/run-e2e.mjs --mode=fake
//   Authorized live smoke (two dedicated synthetic accounts only): see README.
//   Application-data reads only; login/logout/refresh are session operations.
//   Live mode pins the official URL and never takes screenshots.
//   Options: --out=<folder for report; screenshots only in fake mode>
//
// Credentials come only from environment variables and are never printed or saved.
import {createServer} from "node:http";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {extname,join,normalize,resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
import {LIVE_BASE,liveConfiguration,installLiveReadOnlyGuard} from "./live-read-only.mjs";

const require=createRequire(import.meta.url);
const HERE=dirname(fileURLToPath(import.meta.url));
const REPO=resolve(HERE,"..","..");
const args=Object.fromEntries(process.argv.slice(2).map(a=>a.replace(/^--/,"").split("=")).map(([k,v])=>[k,v??"1"]));
const MODE=args.mode||"fake";
const OUT=resolve(args.out||join(process.cwd(),"hunt-e2e-report"));
if(!["fake","live"].includes(MODE)){console.error("Use --mode=fake or --mode=live");process.exit(2)}

const DAY=86400000,iso=ms=>new Date(ms).toISOString(),now=Date.now();
export function seedData({staleDb=false,moreRelocations=false}={}){
 const user="11111111-1111-4111-8111-111111111111";
 const company={id:"00000000-0000-4000-8000-0000000000c1",name:"Prada Group",slug:"prada-group",careers_url:"https://jobs.pradagroup.com/"};
 const description="The Merchandising Intern supports the Eyewear merchandising team in Milan. Responsibilities: analyse sell-out and stock data, prepare assortment proposals for each collection, update line sheets and coordinate with product development. Requirements: university degree in economics or fashion management, advanced Excel, fluent English and Italian, strong attention to detail.";
 const job=(id,title,role,city,days)=>({id,company_id:"00000000-0000-4000-8000-0000000000c1",canonical_title:title,role_family:role,seniority:"internship",city,remote_mode:"onsite",
  vacancy_confidence:0.95,confidence_label:"VERIFIED ACTIVE",last_verified_at:iso(staleDb?now-16*DAY:now-3600000),published_at:iso(now-(staleDb?days+20:days)*DAY),first_seen_at:iso(now-(staleDb?days+20:days)*DAY),
  primary_apply_url:`https://jobs.pradagroup.com/job/Milano/${id}`,state:"active_verified",description,metadata:{public_ats:"ats_successfactors"},companies:company});
 const jobs=[job("00000000-0000-4000-8000-0000000000a1","Eyewear Collection Merchandising Intern","Merchandising","Milano",1),
  job("00000000-0000-4000-8000-0000000000a2","Buying Intern - Womenswear","Buying","Milano",3),job("00000000-0000-4000-8000-0000000000a3","Merchandising Planning Intern","Merchandising","Milano",6),
  job("00000000-0000-4000-8000-0000000000a4","Retail Merchandising Intern","Merchandising","Paris",2)];
 if(moreRelocations)for(let i=5;i<=11;i++)jobs.push(job("00000000-0000-4000-8000-0000000000a"+i.toString(16),"Merchandising Intern – Paris fixture "+i,"Merchandising","Paris",i%3+1));
 return {
  auth_users:[{id:user,email:"giulia.prova@example.test",password:"prova-e2e-123"}],
  profiles:[{user_id:user,first_name:"Giulia",last_name:"Prova",display_name:"Giulia Prova",seniority:"internship",onboarding_completed:true}],
  career_preferences:[{user_id:user,primary_role_families:["Merchandising","Buying"],secondary_role_families:[],preferred_locations:["Milano"],relocation_locations:["Parigi"],employment_types:["internship"],preferences:{radar_scope:"smart"}}],
  user_personalization:[{user_id:user,interest_areas:["product_assortment"],next_experience_drivers:["skills"],company_preference:"both",avoid_role_traits:[],completed:true}],
  user_cvs:[{id:"00000000-0000-4000-8000-0000000000f1",user_id:user,name:"CV Merchandising",storage_path:user+"/cv1.pdf",target_role_families:["Merchandising"],is_default:true,active:true,created_at:iso(now-10*DAY),updated_at:iso(now-10*DAY),
   parsed_profile:{raw_text:"Giulia Prova. Laurea in Economia e Management della Moda. Stage in merchandising presso un brand di accessori: analisi sell-out, Excel avanzato, inglese fluente.",profile_confirmed_by_user:true,
    experience:[{role:"Merchandising Intern",company:"Brand accessori",bullets:["Analisi sell-out settimanale","Aggiornamento line sheet"]}],education:[{degree:"Laurea in Economia e Management della Moda"}],tools:["Excel avanzato"],languages:["Italiano madrelingua","Inglese fluente"]}}],
  jobs,companies:[company],
  outreach_auto_signals:[{lead:{key:"fixture-prada",brand:"Prada Group",area:"Retail Merchandising",cities:["Milano"],source_url:"https://example.test/fixture-signal",signals:[{date:iso(now-DAY),type:"retail_expansion_announcement",description:"Notizia sintetica di prova",url:"https://example.test/fixture-signal"}]}}],
  user_job_matches:jobs.map((j,i)=>({id:"00000000-0000-4000-8000-00000000009"+i.toString(16),user_id:user,job_id:j.id,match_score:i>=4?82:86-i*4,priority_score:i>=4?80:90-i*5,reasons:["Area professionale scelta","Città scelta"],gaps:[],jobs:j})),
  applications:[{id:"00000000-0000-4000-8000-0000000000b1",user_id:user,job_id:"00000000-0000-4000-8000-0000000000a3",company_id:"00000000-0000-4000-8000-0000000000c1",status:"applied",applied_at:iso(now-9*DAY),next_action_at:iso(now+3*DAY),notes:null,metadata:{next_action_kind:"follow_up"},created_at:iso(now-9*DAY),updated_at:iso(now-9*DAY)}],user_job_feedback:[],user_job_dossiers:[],repost_events:[],user_news_reads:[],user_outreach_drafts:[],
  company_signals:[{id:"00000000-0000-4000-8000-0000000000e1",company_id:"00000000-0000-4000-8000-0000000000c1",signal_type:"news",title:"Prada Group pubblica i risultati del trimestre",summary:"Comunicato ufficiale.",source_name:"Prada Group",source_url:"https://www.pradagroup.com/",published_at:iso(now-2*DAY),detected_at:iso(now-2*DAY),relevance_score:0.8,companies:{name:"Prada Group"}}],
  world_news_items:[{id:"00000000-0000-4000-8000-0000000000d1",theme:"industry",title:"Il lusso in Europa a fine 2026",summary:"Analisi di mercato.",url:"https://example.org/news/1",published_at:iso(now-DAY),detected_at:iso(now-DAY),relevance_score:0.7,evidence:{},world_news_sources:{publisher:"Testata di prova",region:"europe",language:"it"}}]
 };
}

// Public radar file served in fake mode: two recent official offers for the seeded
// member plus one copy of a database job (must not be shown twice).
export function radarSeed(){
 const job=(id,title,role,city,url)=>({id,brand:"Prada Group",title,role,level:"internship",city,country:"IT",
  published_at:iso(now-DAY),first_seen_at:iso(now-DAY),last_verified_at:iso(now-3600000),url,ats:"sitemap_jsonld",origin:"official_jobposting"});
 return {format:1,generated_at:iso(now-3600000),last_ats_scan_at:iso(now-3600000),sources_checked:40,sources_successful:40,sources_failed:[],jobs:[
  job("r1","Retail Merchandising Intern","Merchandising","Milano","https://jobs.pradagroup.com/job/Milano/r1"),
  job("r2","Buying Intern - Accessories","Buying","Paris","https://jobs.pradagroup.com/job/Paris/r2"),
  job("r3","Eyewear Collection Merchandising Intern","Merchandising","Milano","https://jobs.pradagroup.com/job/Milano/00000000-0000-4000-8000-0000000000a1")]};
}

const MIME={".html":"text/html; charset=utf-8",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".webmanifest":"application/manifest+json"};
async function serveRepo(){
 const server=createServer(async(req,res)=>{
  try{
   const path=normalize(decodeURIComponent(new URL(req.url,"http://x").pathname)).replace(/^([/\\])+/,"");
   let file=join(REPO,path);
   if(!file.startsWith(REPO)){res.writeHead(403).end();return}
   if(file.endsWith("/")||!extname(file))file=join(file,"index.html");
   const body=await readFile(file);
   res.writeHead(200,{"content-type":MIME[extname(file)]||"application/octet-stream"}).end(body);
  }catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 return {server,base:`http://127.0.0.1:${server.address().port}/hunt2-preview/`};
}

const results=[],liveGuards=[];
let shot=0;
async function step(page,name,fn){
 const started=Date.now();
 try{const detail=await fn();const safeDetail=MODE==="fake"?detail:null;results.push({name,ok:true,ms:Date.now()-started,...(safeDetail?{detail:safeDetail}:{})});console.log("  ✓ "+name+(safeDetail?" — "+safeDetail:""))}
 catch(e){
  if(MODE==="live"){results.push({name,ok:false,error:"Live check failed; details withheld to protect test credentials and data."});console.log("  ✗ "+name+" — controllo non riuscito (dettagli privati omessi)");return;}
  const file=join(OUT,`fail-${++shot}.png`);
  await page.screenshot({path:file,fullPage:true}).catch(()=>{});
  results.push({name,ok:false,error:String(e?.message||e).split("\n")[0],screenshot:file});
  console.log("  ✗ "+name+" — "+String(e?.message||e).split("\n")[0]);
 }
}
async function healthy(page,errors,label,{allowStaleRadar=false}={}){
 await page.waitForTimeout(400);
 let bad=await page.$$eval(".msg.bad, .folderError, .worldReadError:not([hidden])",els=>els.filter(e=>e.offsetParent!==null).map(e=>e.textContent.trim().slice(0,160)));
 // Right after the unlock the database is honestly flagged as stale: expected, not a bug.
 if(allowStaleRadar)bad=bad.filter(t=>!t.startsWith("Ultima verifica del radar"));
 if(bad.length)throw new Error(label+": messaggio di errore visibile «"+bad[0]+"»");
 if(errors.length)throw new Error(label+": errore JavaScript «"+errors.splice(0).join(" | ").slice(0,200)+"»");
 const wide=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
 if(wide)throw new Error(label+": la pagina scorre in orizzontale");
}
async function openView(page,mobile,view){
 const nav=mobile?".mobileNav":".nav";
 // The preceding profile step already waits for the profile. Do not trigger
 // a duplicate fetch and wait 20 seconds for its identical heading.
 if(view==="profile"&&await page.$(".profilePage")&&await page.$('.nav [data-view="profile"].active'))return;
 const before=await page.textContent(".main h1").catch(()=>"");
 await page.click(`${nav} [data-view="${view}"]`);
 await page.waitForFunction(b=>{const h=document.querySelector(".main h1");return h&&h.textContent!==b},before,{timeout:20000}).catch(()=>{});
 await page.waitForSelector(".main h1",{timeout:20000});
}

async function memberJourney(browser,base,{email,password,id,role,mobile,label,expectJobs,expectRadar=false,expectCvNotes=false,staleDb=false}){
 const device=mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1366,height:900}};
 const context=await browser.newContext({...device,...(MODE==="live"?{serviceWorkers:"block",acceptDownloads:false}:{})});
 await prepare(context,{email,password,id,role});
 // Seed a previous visit only on the fake browser, to check that local controls
 // do not consume the novelty markers or advance the stored visit.
 if(MODE==="fake")await context.addInitScript(({key,previous})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,previous);
 },{key:"hunt_last_opps_visit_11111111-1111-4111-8111-111111111111",previous:iso(now-4*DAY)});
 const page=await context.newPage();
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 console.log(`\n${label}`);
 await step(page,"Pagina di accesso",async()=>{await page.goto(base,{waitUntil:"domcontentloaded"});await page.waitForSelector("#authForm",{timeout:20000});if(await page.$("#publicBtn"))throw new Error("la pagina di accesso mostra ancora «senza account»")});
 await step(page,"Accesso con l'account",async()=>{
  await page.fill("#email",email);await page.fill("#password",password);await page.click("#loginBtn");
  await page.waitForSelector(".shell .main h1, #onboarding, #personalizationForm, .msg.bad",{timeout:30000});
  if(await page.$(".authWrap .msg.bad"))throw new Error("accesso rifiutato: "+(await page.textContent(".authWrap .msg.bad")).trim().slice(0,160));
  if(!await page.$(".shell"))throw new Error("l'account non ha completato onboarding o personalizzazione");
 });
 if(!await page.$(".shell")){await context.close();return}
 await step(page,"Opportunità",async()=>{
  await page.waitForSelector(".opportunitiesPage",{timeout:30000});
  await healthy(page,errors,"Opportunità");
  const cards=await page.$$eval(".opportunityList .jobCard",x=>x.length);
  const radar=await page.$$eval(".accountRadar .jobCard",x=>x.length);
  if(MODE==="live"&&role==="no_cv"){
   if(!(await page.locator(".opportunitiesPage").innerText()).includes("Non hai ancora caricato un CV"))throw new Error("Il secondo profilo non è quello di prova senza CV");
   if(await page.$(".opportunityList .matchPill:text-matches('%')")||await page.$("[data-open-dossier]"))throw new Error("Compatibilità CV o dossier mostrati senza CV");
  }
  if(MODE==="live"&&role==="cv"&&!(await page.$("[data-open-dossier]")))throw new Error("Il profilo di prova con CV non ha alcun dossier disponibile");
  if(expectJobs&&cards-radar<1)throw new Error("nessuna posizione dal database nel feed");
  // Own cities first; relocation cities (Paris here) in their own section.
  if(expectJobs){
   const firstCity=await page.$eval(".opportunityList .jobCard .jobMeta",x=>x.textContent).catch(()=>"");
   if(/Paris/.test(firstCity))throw new Error("una città di trasferimento compare prima delle città scelte");
   if(!await page.$(".relocationSection"))throw new Error("manca la sezione delle città per un trasferimento");
  }
  if(expectRadar&&!radar)throw new Error("nessuna offerta del radar pubblico per le aree e città del profilo");
  if(MODE==="fake"&&staleDb){
   const empty=page.locator(".opportunityList .emptyState");
   if(!(await empty.locator('[data-view="profile"]').isVisible())||!(await empty.innerText()).includes("fonti ufficiali qui sotto"))throw new Error("Feed personalizzato vuoto: manca spiegazione radar e accesso alle preferenze");
  }
  // With an up-to-date database the radar offers are in the main feed: no separate list.
  if(MODE==="fake"&&!staleDb&&radar)throw new Error("lista radar separata mostrata anche con il database aggiornato");
  if(MODE==="fake"){
   const fullReads=await page.evaluate(()=>(globalThis.__HUNT_FAKE_LOG__||[]).filter(x=>x==="projection user_cvs id,name,is_default,parsed_profile").length);
   if(fullReads!==(staleDb?1:0))throw new Error("Letture CV completi per il radar di emergenza inattese: "+fullReads);
  }
  const urls=await page.$$eval(".opportunityList .jobCard a.btn.primary",x=>x.map(a=>a.href.split("?")[0]));
  if(new Set(urls).size!==urls.length)throw new Error("la stessa offerta compare due volte");
  // With a CV, every radar card says which CV fits and why (never a percentage).
  const cvNotes=await page.$$eval(".accountRadar .cvFitNote",x=>x.map(n=>n.textContent));
  if(radar&&expectCvNotes&&cvNotes.length!==radar)throw new Error("le offerte del radar non sono confrontate con il CV");
  if(cvNotes.some(t=>/%/.test(t)))throw new Error("percentuale mostrata per un'offerta del radar");
  if(MODE==="fake"){
   const snapshot=()=>page.evaluate(()=>({
    queries:(globalThis.__HUNT_FAKE_LOG__||[]).filter(x=>x.startsWith("query ")).length,
    lastVisit:localStorage.getItem("hunt_last_opps_visit_11111111-1111-4111-8111-111111111111"),
    novelty:document.querySelector(".noveltyStrip")?.textContent,
    newBadges:document.querySelectorAll(".newBadge").length,
    titles:[...document.querySelectorAll(".opportunityList .jobCard h3")].map(x=>x.textContent).sort(),
    homeTitles:[...document.querySelectorAll(".opportunitiesPage > .opportunityList .jobCard h3")].map(x=>x.textContent),
    relocation:document.querySelectorAll(".relocationSection .jobCard").length
   }));
   const before=await snapshot();
   if(expectJobs&&(!before.newBadges||!before.novelty?.includes("dall’ultima visita")))throw new Error("Mancano le novità nel profilo sintetico");
   for(const order of ["recent","priority"]){
    await page.selectOption("#opportunitySort",order);
    const after=await snapshot();
    if(after.queries!==before.queries||after.lastVisit!==before.lastVisit||after.novelty!==before.novelty||after.newBadges!==before.newBadges)throw new Error("L'ordinamento ricarica dati o modifica le novità");
    // A sort can change which relocation cards are inside the first six,
    // but may not change their count or the number of visible offers.
    if(after.titles.length!==before.titles.length||after.relocation!==before.relocation)throw new Error("L'ordinamento modifica la portata del feed");
    if(await page.locator("#opportunitySort").inputValue()!==order)throw new Error("Ordinamento non applicato");
    if(expectJobs&&order==="recent"&&after.homeTitles[0]!=="Eyewear Collection Merchandising Intern")throw new Error("Le offerte più recenti non sono in testa");
    if(order==="priority"&&JSON.stringify(after.homeTitles)!==JSON.stringify(before.homeTitles))throw new Error("Non ripristina l’ordine per affinità");
   }
   if(expectJobs){
    if(before.relocation!==6||!await page.$("#relocationMore"))throw new Error("Scenario sintetico: mancano le offerte da espandere");
    await page.click("#relocationMore");
    const expanded=await snapshot();
    if(expanded.queries!==before.queries||expanded.lastVisit!==before.lastVisit||expanded.novelty!==before.novelty||expanded.relocation!==8||await page.$("#relocationMore"))throw new Error("Espansione trasferimenti ricarica dati o non mostra tutte le posizioni");
    if(expanded.newBadges<before.newBadges)throw new Error("Espansione trasferimenti perde le novità");
   }
   await healthy(page,errors,"Ordinamento ed espansione Opportunità");
  }
  return cards+" posizioni, di cui "+radar+" dal radar pubblico"+(cvNotes.length?" confrontate con il CV":"");
 });
 if(await page.$("[data-open-dossier]")){
  await step(page,"Dossier della prima posizione",async()=>{
   await page.click("[data-open-dossier]");
   await page.waitForSelector(".folderHero, .folderError",{timeout:45000});
   await healthy(page,errors,"Dossier");
   // Cover letter: either written from the confirmed CV, or an honest reason.
   if(MODE==="fake"&&await page.$("#letterGenerate")){
    await page.click("#letterGenerate");
    await page.waitForSelector("#letterText, .hwLetterReason",{timeout:15000});
    const text=await page.$eval("#letterText",x=>x.value).catch(()=>"");
    if(text&&/\b(30%|leadership|raddoppiat)\b/i.test(text))throw new Error("la lettera contiene affermazioni non documentate");
    if(process.env.HUNT_SHOT&&!mobile){await page.locator("#huntLetter").scrollIntoViewIfNeeded();await page.locator("#huntLetter").screenshot({path:process.env.HUNT_SHOT+"/letter.png"})}
   }else if(!await page.$("#huntLetter"))throw new Error("manca la sezione della lettera nel dossier");
   if(process.env.HUNT_SHOT&&await page.$(".hwBrief")){await page.locator(".hwBrief").scrollIntoViewIfNeeded();await page.locator(".hwBrief").screenshot({path:process.env.HUNT_SHOT+"/brief-"+(mobile?"m":"d")+".png"})}
   await page.goBack();await page.waitForSelector(".opportunitiesPage",{timeout:30000});
  });
 }else results.push({name:"Dossier della prima posizione",ok:true,skipped:true,detail:"nessun dossier apribile (manca il CV o il feed è vuoto)"});
 for(const [view,name] of [["outreach","Brand da contattare"],["radar","Fashion News"],["applications","Candidature"],["profile","Profilo e CV"]]){
  await step(page,name,async()=>{await openView(page,mobile,view);await healthy(page,errors,name);if(MODE==="fake"&&view==="radar"){
   await page.locator("#radarRefresh").waitFor({timeout:15000});
   const counts=()=>page.evaluate(()=>{const log=globalThis.__HUNT_FAKE_LOG__||[],count=(t,op)=>log.filter(x=>x==="query "+t+" "+op).length;return [count("world_news_items","select"),count("company_signals","select"),count("user_news_reads","select"),count("user_news_reads","upsert"),count("user_news_reads","delete")]});
   const before=await counts();
   await page.click('[data-news-scope="all"]');
   await page.selectOption("#radarType","industry");await page.selectOption("#radarType","all");
   await page.selectOption("#radarCompany","Testata di prova");await page.selectOption("#radarCompany","all");
   const button=page.locator('[data-news-action="read"]').first();
   const id=await button.getAttribute("data-news-id"),kind=await button.getAttribute("data-news-kind");
   const selector='[data-news-id="'+id+'"][data-news-kind="'+kind+'"]';
   await button.click();await page.locator(selector).waitFor({state:"detached"});
   await page.click("#radarReadToggle");await page.locator(selector+'[data-news-action="unread"]').click();
   await page.locator(selector).waitFor({state:"detached"});
   await page.click("#radarReadToggle");await page.locator(selector+'[data-news-action="read"]').waitFor();
   const after=await counts();
   if(after.slice(0,3).some((n,i)=>n!==before[i])||after[3]!==before[3]+1||after[4]!==before[4]+1)throw new Error("Fashion News ricarica inutilmente i dati o non salva ogni stato una volta: "+JSON.stringify({before,after}));
   await page.click("#radarRefresh");await page.locator("#radarRefresh").waitFor({timeout:15000});
   const refreshed=await counts();if(refreshed[0]!==before[0]+1||refreshed[1]!==before[1]+1||refreshed[2]!==before[2]+1)throw new Error("Aggiorna non ricarica il feed completo: "+JSON.stringify({before,refreshed}));
   await healthy(page,errors,"Fashion News dopo aggiornamento");
  }if(MODE==="fake"&&view==="outreach"){const card=page.locator('.outEditorialRow').filter({has:page.locator('[data-outreach-open="fixture-prada"]')});await card.waitFor({timeout:15000});if(!staleDb){if(!(await card.locator("[data-outreach-direct-job]").count()))throw new Error("manca il collegamento al Radar nel brand di prova");await card.locator("[data-outreach-open]").click();await page.locator("#outReason [data-outreach-direct-job]").first().waitFor({timeout:15000});if(await page.locator('#outReason [data-outreach-direct-job="00000000-0000-4000-8000-0000000000a3"]').count())throw new Error("propone di nuovo una candidatura già inviata");await healthy(page,errors,"Annunci diretti brand");}else if(await card.locator("[data-outreach-direct-job]").count())throw new Error("propone un annuncio scaduto");}if(view==="applications"&&!staleDb&&!await page.$(".agItem, .agEmpty"))throw new Error("manca l'agenda delle candidature");if(view==="applications"&&!staleDb&&!await page.$(".agNow"))throw new Error("manca il riquadro «Adesso» nelle candidature");if(MODE==="fake"&&view==="applications"&&!staleDb){if(!await page.$(".agGuide"))throw new Error("manca la guida in 3 passi");if(!await page.$('[data-ag-outcome="first_interview"]'))throw new Error("manca la risposta «Mi hanno chiamato per un colloquio»");await page.click('[data-ag-outcome="first_interview"]');if(!await page.isVisible('[data-panel="next"] [data-f="step_at"]'))throw new Error("«Mi hanno chiamato per un colloquio» non chiede la data");await page.click('[data-panel="next"] [data-ag-close]');await page.click("#agAddOpen");if(!await page.isVisible("#agAddBrand"))throw new Error("«Aggiungi una candidatura» non apre il modulo");await page.click("#agAddClose")}if(process.env.HUNT_SHOT&&view==="applications")await page.screenshot({path:process.env.HUNT_SHOT+"/agenda-"+(mobile?"m":"d")+".png",fullPage:true});if(process.env.HUNT_SHOT&&view==="outreach"&&!mobile)await page.screenshot({path:process.env.HUNT_SHOT+"/outreach.png"})});
 }
 await step(page,"Modifica aree e città dal Profilo",async()=>{
  await openView(page,mobile,"profile");
  await page.waitForSelector(".pushBox h2",{timeout:15000});
  if(await page.$$eval("[data-push-kind]",x=>x.length)!==4)throw new Error("mancano le 4 scelte delle notifiche");
  if(!await page.$("#editPreferences"))throw new Error("manca «Modifica preferenze»");
  if(MODE==="fake"){await page.click("#deleteOpen");if(!await page.isDisabled("#deleteFinal"))throw new Error("«Elimina definitivamente» attivo senza conferma");await page.click("#deleteCancel");}
  await page.click("#editPreferences");await page.waitForSelector('[name="avoid_sector"]',{timeout:15000});
  if(!await page.$('[name="available_from"]')||!await page.$('[name="avoid_trait"]'))throw new Error("mancano le domande di «Conosciamoci»");
  if(await page.$('#personalizationForm input[name="cv"]'))throw new Error("il CV non va chiesto modificando le preferenze");
  await page.click("#personalizationCancel");await page.waitForSelector(".pushBox h2",{timeout:15000});
  await page.click("#editChoices");
  await page.waitForSelector("#onboarding",{timeout:15000});
  const tags=await page.$$eval("#preferredLocationsList .locationTag",x=>x.length);
  const checked=await page.$$eval('#onboarding input[name="primary"]:checked',x=>x.length);
  if(!tags||!checked)throw new Error("il modulo non mostra le scelte già salvate");
  if(await page.$('#onboarding input[name="cv"]'))throw new Error("in modifica non deve chiedere di nuovo il CV");
  await page.click("#logoutOn");
  await page.waitForSelector("#editChoices",{timeout:15000});
 });
 await step(page,"Uscita",async()=>{
  await openView(page,mobile,"profile");await page.click("#logoutBtn");await page.waitForSelector("#authForm",{timeout:15000});
 });
 await context.close();
}

async function newMemberJourney(browser,base){
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await prepare(context);
 const page=await context.newPage();
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 console.log("\nNuova iscritta (telefono, dati finti)");
 await step(page,"Iscrizione",async()=>{
  await page.goto(base,{waitUntil:"domcontentloaded"});await page.waitForSelector("#authForm");
  await page.fill("#email","nuova.iscritta@example.test");await page.fill("#password","prova-e2e-456");await page.click("#signupBtn");
  await page.waitForSelector("#onboarding",{timeout:20000});
 });
 await step(page,"Onboarding senza CV",async()=>{
  await page.fill('input[name="first_name"]',"Anna");await page.fill('input[name="last_name"]',"Prova");
  await page.check('input[name="primary"][value="Merchandising"]');
  if(await page.$('#onboarding input[name="cv"]'))throw new Error("il CV compare già nella prima schermata: deve essere l'ultimo passo");
  await page.fill("#preferredCity","Lugano");await page.press("#preferredCity","Enter");
  await page.waitForSelector('#preferredNearbyCities [data-ticino-city="Manno"]');
  if(await page.$$eval("#preferredLocationsList .locationTag",x=>x.length)!==1)throw new Error("Lugano ha aggiunto altri comuni automaticamente");
  await page.click('#preferredNearbyCities [data-ticino-city="Manno"]');
  await page.waitForSelector('#preferredLocationsList [aria-label="Rimuovi Manno"]');
  if(await page.$$eval("#preferredLocationsList .locationTag",x=>x.length)!==2)throw new Error("Aggiunti comuni non scelti");
  await page.click('#preferredLocationsList [aria-label="Rimuovi Manno"]');
  await page.waitForSelector('#preferredNearbyCities [data-ticino-city="Manno"]');
  await page.click('#preferredLocationsList [aria-label="Rimuovi Lugano"]');
  if(await page.isVisible("#preferredNearbyCities"))throw new Error("Comuni suggeriti senza Lugano");
  await page.fill("#relocationCity","Lugano");await page.press("#relocationCity","Enter");
  await page.click('#relocationNearbyCities [data-ticino-city="Stabio"]');
  await page.waitForSelector('#relocationLocationsList [aria-label="Rimuovi Stabio"]');
  if(await page.$$eval("#preferredLocationsList .locationTag",x=>x.length)!==0)throw new Error("Trasferimento ha modificato le città preferite");
  await page.click('#relocationLocationsList [aria-label="Rimuovi Stabio"]');
  await page.click('#relocationLocationsList [aria-label="Rimuovi Lugano"]');
  await page.fill("#preferredCity","Milano");await page.press("#preferredCity","Enter");
  await page.click('#onboarding [type="submit"]');
  await page.waitForSelector("#personalizationForm",{timeout:20000});await healthy(page,errors,"Onboarding");
  const last=await page.$$eval("#personalizationForm section.card",x=>x.length?x[x.length-1].innerText:"");
  const nums=await page.$$eval("#personalizationForm section.card .eyebrow",x=>x.map(e=>e.textContent.trim().split(" ")[0]).filter(n=>/^\d+$/.test(n)).join(","));
  if(nums!=="1,2,3,4")throw new Error("numeri delle domande non in ordine: "+nums);
  if(!/curriculum/i.test(last)||!await page.$('#personalizationForm input[name="cv"]'))throw new Error("il CV non è l'ultimo passo delle domande");
 });
 await step(page,"Personalizzazione",async()=>{
  // Only what the CV cannot say: sectors, kinds of work, start date, then the CV.
  if(await page.$$eval('input[name="avoid_sector"]',x=>x.length)!==6)throw new Error("mancano le scelte dei settori da evitare");
  const choicesText=await page.textContent("#personalizationForm");
  if(!choicesText.includes("nemmeno in sede")||!choicesText.includes("non esclude i ruoli Retail d’ufficio"))throw new Error("Non è chiara la differenza tra settore e attività");
  for(const gone of ["contract","studying","company_preference","preferred_brands","interest_area"])
   if(await page.$('#personalizationForm [name="'+gone+'"]'))throw new Error("domanda tolta ancora presente: "+gone);
  await page.check('input[name="avoid_sector"][value="beauty"]');await page.check('input[name="avoid_trait"][value="store_sales"]');
  await page.click('#personalizationForm [type="submit"]');
  await page.waitForSelector(".shell .main h1",{timeout:20000});await healthy(page,errors,"Primo accesso");
 });
 await step(page,"Feed senza CV",async()=>{
  await page.waitForSelector(".opportunitiesPage",{timeout:20000});await healthy(page,errors,"Feed senza CV");
  const cards=await page.$$eval(".opportunityList .jobCard",x=>x.length);
  if(!cards)throw new Error("una nuova iscritta senza CV non vede posizioni reali della sua area");
  if(await page.$(".opportunityList .matchPill:text-matches('%')"))throw new Error("senza CV compare una percentuale di compatibilità");
  return cards+" posizioni da esplorare";
 });
 await context.close();
}

// Prove late private responses do not replace the current page or leak
// account A's cached draft after an explicit logout/login in the same window.
async function privateViewRace(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await prepare(context);
 const page=await context.newPage();
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 const login=async(email,password)=>{
  await page.fill("#email",email);await page.fill("#password",password);
  await page.click("#loginBtn");await page.waitForSelector(".shell .main h1",{timeout:30000});
 };
 await step(page,"Risposte tardive: navigazione e cambio account",async()=>{
  await page.goto(base,{waitUntil:"domcontentloaded"});
  await page.waitForSelector("#authForm");
  await login("giulia.prova@example.test","prova-e2e-123");
  await page.waitForSelector(".opportunitiesPage");
  await page.click('[data-open-dossier="00000000-0000-4000-8000-0000000000a1"]');
  await page.locator("#letterText").waitFor();
  // Save the confirmed synthetic text while the response is delayed; typing
  // again must not falsely label the newer edit as saved.
  await page.fill("#letterSubject","Oggetto sintetico confermato");
  await page.fill("#letterText","Lettera sintetica confermata");
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_HOLD__={table:"user_job_dossiers",op:"upsert"}});
  await page.click("#letterSave");
  await page.waitForFunction(()=>globalThis.__HUNT_FAKE_HOLD__?.started);
  await page.fill("#letterSubject","Oggetto sintetico non salvato");
  await page.fill("#letterText","Lettera sintetica non salvata");
  await page.evaluate(()=>globalThis.__HUNT_FAKE_HOLD__.release());
  await page.waitForFunction(()=>document.querySelector("#letterStatus")?.textContent.includes("modifiche non salvate")&& !document.querySelector("#letterSave")?.disabled);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("__hunt_fake_db")).user_job_dossiers.find(d=>d.job_id==="00000000-0000-4000-8000-0000000000a1"));
  if(saved.ready_to_send_subject!=="Oggetto sintetico confermato"||saved.ready_to_send_message!=="Lettera sintetica confermata")throw new Error("Non salva la versione confermata della lettera");
  // A normal export still works; an export whose profile read arrives after a
  // view/account switch must not download anything.
  const normalDownload=page.waitForEvent("download");
  await page.click("#letterWord");
  const download=await normalDownload;
  if(!download.suggestedFilename().endsWith("Prova.docx"))throw new Error("Nome Word inatteso");
  await download.cancel();
  await page.click('[data-folder-tab="company"]');
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_HOLD__={table:"user_news_reads",op:"upsert"}});
  await page.locator('[data-brand-news-action="read"]').first().click();
  await page.waitForFunction(()=>globalThis.__HUNT_FAKE_HOLD__?.started);
  await page.click("#backToFeed");await page.waitForSelector(".opportunitiesPage");
  await page.click('[data-open-dossier="00000000-0000-4000-8000-0000000000a2"]');
  await page.waitForSelector(".folderHero");
  await page.click('[data-folder-tab="company"]');await page.click("#brandReadToggle");
  await page.waitForSelector('[data-brand-news-action="unread"]');
  await page.evaluate(()=>globalThis.__HUNT_FAKE_HOLD__.release());
  await page.waitForTimeout(300);
  if(!await page.$('[data-brand-news-action="unread"]'))throw new Error("Risposta notizie tardiva ha sovrascritto l'archivio del nuovo dossier");
  // Keep the old dossier visible during an intentionally delayed navigation.
  await page.click("#backToFeed");await page.waitForSelector(".opportunitiesPage");
  await page.click('[data-open-dossier="00000000-0000-4000-8000-0000000000a1"]');
  await page.waitForSelector("#letterWord");
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_HOLD__={table:"profiles"}});
  let lateDownloads=0;page.on("download",()=>lateDownloads++);
  await page.click("#letterWord");
  await page.waitForFunction(()=>globalThis.__HUNT_FAKE_HOLD__?.started);
  await page.click('.nav [data-view="profile"]');
  await page.waitForSelector(".profileAccountStrip");
  await page.click("#logoutBtn");
  await page.waitForSelector("#authForm");
  await login("beta.seconda@example.test","prova-e2e-789");
  await page.click('.nav [data-view="profile"]');
  await page.waitForFunction(()=>document.querySelector(".profileAccountStrip")?.textContent.includes("Seconda Prova"));
  await page.evaluate(()=>globalThis.__HUNT_FAKE_HOLD__.release());
  await page.waitForTimeout(400);
  if(lateDownloads!==0)throw new Error("Download privato eseguito dopo cambio account");
  // Return to A for the independent, existing late-render scenario.
  await page.click("#logoutBtn");await page.waitForSelector("#authForm");
  await login("giulia.prova@example.test","prova-e2e-123");
  await page.click('.nav [data-view="opportunities"]');
  await page.waitForSelector(".opportunitiesPage");
  await page.click('[data-open-dossier="00000000-0000-4000-8000-0000000000a1"]');
  await page.locator("#letterSave").waitFor();
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_HOLD__={table:"user_outreach_drafts"}});
  await page.click('.nav [data-view="outreach"]');
  await page.waitForFunction(()=>globalThis.__HUNT_FAKE_HOLD__?.started);
  const oldSave=await page.evaluate(()=>{
   const count=()=>globalThis.__HUNT_FAKE_LOG__.filter(x=>x==="query user_job_dossiers upsert").length;
   const before=count(),button=document.getElementById("letterSave");
   if(!button)throw new Error("Scenario: vecchio dossier non più visibile");
   button.click();return before;
  });
  await page.waitForTimeout(100);
  if(await page.evaluate(()=>globalThis.__HUNT_FAKE_LOG__.filter(x=>x==="query user_job_dossiers upsert").length)!==oldSave)throw new Error("Dossier invalidato ha avviato un salvataggio");
  await page.evaluate(()=>globalThis.__HUNT_FAKE_HOLD__.release());
  await page.waitForSelector(".outEditorialRow");
  await page.click('.nav [data-view="opportunities"]');await page.waitForSelector(".opportunitiesPage");
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_HOLD__={table:"user_outreach_drafts"}});
  await page.click('.nav [data-view="outreach"]');
  await page.waitForFunction(()=>globalThis.__HUNT_FAKE_HOLD__?.started);
  await page.click('.nav [data-view="profile"]');
  await page.waitForSelector(".profileAccountStrip");
  await page.evaluate(()=>globalThis.__HUNT_FAKE_HOLD__.release());
  await page.waitForTimeout(600);
  if(!await page.$(".profileAccountStrip"))throw new Error("Risposta Brand tardiva ha sostituito il Profilo");
  // Repeat with a response in flight across logout and account B login.
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_HOLD__={table:"user_outreach_drafts"}});
  await page.click('.nav [data-view="outreach"]');
  await page.waitForFunction(()=>globalThis.__HUNT_FAKE_HOLD__?.started);
  await page.click('.nav [data-view="profile"]');
  await page.waitForSelector(".profileAccountStrip");
  await page.click("#logoutBtn");
  await page.waitForSelector("#authForm");
  await login("beta.seconda@example.test","prova-e2e-789");
  await page.click('.nav [data-view="profile"]');
  await page.waitForFunction(()=>document.querySelector(".profileAccountStrip")?.textContent.includes("Seconda Prova"));
  await page.evaluate(()=>globalThis.__HUNT_FAKE_HOLD__.release());
  await page.waitForTimeout(600);
  const own=await page.textContent(".profileAccountStrip").catch(()=>"");
  if(!own.includes("Seconda Prova")||own.includes("Giulia Prova"))throw new Error("Risposta dell'account precedente ha sostituito i dati del secondo profilo");
  await healthy(page,errors,"Cambio account");
 });
 await step(page,"Agenda: controlli locali e salvataggi durante il cambio account",async()=>{
  await page.click("#logoutBtn");await page.waitForSelector("#authForm");
  await login("giulia.prova@example.test","prova-e2e-123");
  await page.click('.nav [data-view="applications"]');await page.waitForSelector(".agendaPage");
  const count=()=>page.evaluate(()=>(globalThis.__HUNT_FAKE_LOG__||[]).filter(x=>x.startsWith("query ")).length);
  const before=await count(),month=await page.textContent(".agCalHead strong");
  await page.click('[data-ag-stage="done"]');
  if(!await page.$('[data-ag-stage="done"].active'))throw new Error("Filtro concluse non applicato");
  await page.click('[data-ag-stage="active"]');
  await page.click('[data-ag-month="1"]');
  if(await page.textContent(".agCalHead strong")===month)throw new Error("Mese successivo non applicato");
  await page.click('[data-ag-month="-1"]');
  if(await page.textContent(".agCalHead strong")!==month)throw new Error("Mese precedente non ripristinato");
  await page.click(".agCalDay.is-today");
  if(!await page.$(".agDayList"))throw new Error("Giorno del calendario non aperto");
  await page.click(".agCalDay.is-today");
  if(await page.$(".agDayList")||await count()!==before)throw new Error("Controlli agenda ricaricano il database");
  // A second mutation of the same snapshot must not be sent while a save is
  // pending. The first update itself must still refresh the current view.
  await page.click('[data-ag-do="details"]');
  await page.fill('[data-panel="details"] [data-f="notes"]',"Appunto sintetico salvato");
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_HOLD__={table:"applications",op:"update"}});
  await page.click("[data-ag-save-details]");
  await page.waitForFunction(()=>globalThis.__HUNT_FAKE_HOLD__?.started);
  if(!await page.isDisabled("[data-ag-done]")||!await page.isDisabled('[data-panel="details"] [data-f="notes"]'))throw new Error("Controlli modificabili durante un salvataggio");
  const updates=await page.evaluate(()=>{const n=globalThis.__HUNT_FAKE_LOG__.filter(x=>x==="query applications update").length;document.querySelector("[data-ag-done]")?.click();return n});
  await page.waitForTimeout(100);
  if(await page.evaluate(()=>globalThis.__HUNT_FAKE_LOG__.filter(x=>x==="query applications update").length)!==updates)throw new Error("Due aggiornamenti concorrenti della stessa agenda");
  await page.evaluate(()=>globalThis.__HUNT_FAKE_HOLD__.release());
  await page.waitForFunction(()=>!document.querySelector(".agendaPage")?.hasAttribute("aria-busy")&&document.querySelector('[data-panel="details"]')?.hidden);
  await page.click('[data-ag-do="details"]');
  if(await page.locator('[data-panel="details"] [data-f="notes"]').inputValue()!=="Appunto sintetico salvato")throw new Error("Appunto non riletto dopo il salvataggio");
  await page.click('[data-panel="details"] [data-ag-close]');
  // Simulate a manual application write whose response arrives after logout.
  await page.click("#agAddOpen");
  await page.fill("#agAddBrand","Brand sintetico di prova");
  await page.fill("#agAddRole","Ruolo sintetico di prova");
  await page.fill("#agAddCity","Milano");
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_HOLD__={table:"applications",op:"insert"}});
  await page.click("#agAddSave");await page.waitForFunction(()=>globalThis.__HUNT_FAKE_HOLD__?.started);
  await page.click('.nav [data-view="profile"]');await page.waitForSelector(".profileAccountStrip");
  await page.click("#logoutBtn");await page.waitForSelector("#authForm");
  await login("beta.seconda@example.test","prova-e2e-789");
  await page.click('.nav [data-view="profile"]');
  await page.waitForFunction(()=>document.querySelector(".profileAccountStrip")?.textContent.includes("Seconda Prova"));
  await page.evaluate(()=>globalThis.__HUNT_FAKE_HOLD__.release());
  await page.waitForTimeout(400);
  const state=await page.evaluate(()=>({
   profile:document.querySelector(".profileAccountStrip")?.textContent||"",
   rows:JSON.parse(localStorage.getItem("__hunt_fake_db")).applications.filter(x=>x.metadata?.brand==="Brand sintetico di prova").map(x=>x.user_id)
  }));
  if(!state.profile.includes("Seconda Prova")||!state.rows.includes("11111111-1111-4111-8111-111111111111")||state.rows.length!==1)throw new Error("Scrittura tardiva ha coinvolto l'altro account");
  await healthy(page,errors,"Agenda e cambio account");
 });
 await context.close();
}

async function pushJourney(browser,base){
 console.log("\nNotifiche: account distinti sullo stesso dispositivo (simulazione isolata)");
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await prepare(context);
 await context.addInitScript(()=>{
  const key="__hunt_fake_push_local", endpoint="https://push.invalid/device";
  if(localStorage.getItem(key)===null)localStorage.setItem(key,"on");
  const sub={endpoint,toJSON:()=>({endpoint,keys:{p256dh:"synthetic",auth:"synthetic"}}),
    async unsubscribe(){localStorage.setItem(key,"off");return true}};
  const reg={pushManager:{async getSubscription(){return localStorage.getItem(key)==="on"?sub:null},
    async subscribe(){localStorage.setItem(key,"on");return sub}},async showNotification(){}};
  Object.defineProperty(navigator,"serviceWorker",{value:{getRegistration:async()=>reg,register:async()=>reg,ready:Promise.resolve(reg)},configurable:true});
  Object.defineProperty(window,"PushManager",{value:function(){},configurable:true});
  Object.defineProperty(window,"Notification",{value:{permission:"granted",requestPermission:async()=>"granted"},configurable:true});
 });
 const page=await context.newPage();
 const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222";
 const login=async(email,password)=>{
  await page.waitForSelector("#authForm");await page.fill("#email",email);await page.fill("#password",password);
  await page.click("#loginBtn");await page.waitForSelector(".shell");
  await page.click('.nav [data-view="profile"]');await page.waitForSelector("#pushMsg",{state:"attached"});
 };
 await step(page,"Notifiche: associazione esplicita, preferenze isolate e logout",async()=>{
  await page.goto(base);
  await login("giulia.prova@example.test","prova-e2e-123");
  if(!await page.locator("#configurePush").isVisible())throw Error("Manca l’accesso visibile alle notifiche nella testata del Profilo");
  await page.click("#configurePush");
  if(await page.locator("#pushTest").count())throw Error("Non verificata: notifica di prova visibile per altro account");
  if(!await page.locator("#pushOn").textContent().then(t=>t.includes("questo account")))throw Error("Manca richiesta di associazione esplicita");
  await page.click("#pushOn");await page.waitForSelector("#pushTest");
  await page.click("#pushTest");
  await page.waitForFunction(()=>document.querySelector("#pushMsg")?.textContent.includes("Prova locale mostrata"));
  const row=await page.evaluate(()=>JSON.parse(localStorage.getItem("__hunt_fake_db")).push_subscriptions[0]);
  if(row.user_id!==a)throw Error("Registrazione associata all'account errato");
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_HOLD__={table:"career_preferences",op:"update"}});
  await page.locator('[data-push-kind="jobs"]').uncheck();
  await page.waitForFunction(()=>globalThis.__HUNT_FAKE_HOLD__?.started);
  if(!await page.locator('[data-push-kind="news"]').isDisabled())throw Error("Scrittura concorrente non bloccata");
  await page.click("#logoutBtn");
  await login("beta.seconda@example.test","prova-e2e-789");
  await page.evaluate(()=>globalThis.__HUNT_FAKE_HOLD__.release());await page.waitForTimeout(100);
  if(await page.locator("#pushTest").count())throw Error("Notifiche rimaste attive dopo logout");
  if(!await page.locator('[data-push-kind="jobs"]').isChecked())throw Error("Preferenza ereditata dall'altro account");
  const state=await page.evaluate(()=>({local:localStorage.getItem("__hunt_fake_push_local"),db:JSON.parse(localStorage.getItem("__hunt_fake_db"))}));
  if(state.local!=="off"||state.db.push_subscriptions.length!==0)throw Error("Logout non ha rimosso la sottoscrizione");
  if(state.db.career_preferences.find(r=>r.user_id===a).preferences.notifications.jobs!==false||state.db.career_preferences.find(r=>r.user_id===b).preferences?.notifications?.jobs===false)throw Error("Preferenze non isolate");
  return "due utenti sintetici, nessuna notifica reale";
 });
 await context.close();
}

async function deletionJourney(browser,base){
 console.log("\nCancellazione account (simulazione isolata; nessun dato reale)");
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await prepare(context);
 const page=await context.newPage();
 const login=async(email,password)=>{
  await page.waitForSelector("#authForm");await page.fill("#email",email);await page.fill("#password",password);
  await page.click("#loginBtn");await page.waitForSelector(".shell");
  await page.click('.nav [data-view="profile"]');await page.waitForSelector("#deleteOpen");
  await page.waitForFunction(()=>{const root=document.querySelector("#cvManagerRoot");return root&&root.innerText&&!root.innerText.includes("Apertura del tuo archivio CV")});
 };
 await step(page,"Cancellazione: risposta tardiva non tocca l’altro account",async()=>{
  await page.goto(base);await login("giulia.prova@example.test","prova-e2e-123");
  await page.click("#deleteOpen");await page.fill("#deleteWord","ELIMINA");
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_HOLD__={table:"user_cvs"}});
  await page.click("#deleteFinal");await page.waitForFunction(()=>globalThis.__HUNT_FAKE_HOLD__?.started);
  if(!await page.isDisabled("#deleteCancel")||!await page.isDisabled("#deleteWord"))throw new Error("Conferma non bloccata");
  await page.click("#logoutBtn");
  await login("beta.seconda@example.test","prova-e2e-789");
  await page.evaluate(()=>globalThis.__HUNT_FAKE_HOLD__.release());await page.waitForTimeout(300);
  const state=await page.evaluate(()=>({logs:globalThis.__HUNT_FAKE_LOG__,users:JSON.parse(localStorage.getItem("__hunt_fake_db")).auth_users.length,profile:document.querySelector(".profileAccountStrip")?.textContent}));
  if(state.logs.some(l=>l.startsWith("remove_files")||l.startsWith("delete_account")||l==="rpc hunt_delete_my_account")||state.users!==2||!state.profile.includes("Seconda Prova"))throw new Error("Cancellazione tardiva ha coinvolto un account");
 });
 await step(page,"Cancellazione: fallimento parziale dichiarato e conferma ripetuta",async()=>{
  await page.click("#logoutBtn");await login("giulia.prova@example.test","prova-e2e-123");
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_DELETE_FAIL__=true});
  await page.click("#deleteOpen");await page.fill("#deleteWord","ELIMINA");await page.click("#deleteFinal");
  await page.waitForFunction(()=>document.querySelector("#deleteMsg")?.textContent.includes("potrebbero essere già stati rimossi"));
  if(!await page.isDisabled("#deleteFinal")||await page.inputValue("#deleteWord")!=="")throw new Error("Riprova senza nuova conferma");
  const logs=await page.evaluate(()=>globalThis.__HUNT_FAKE_LOG__);
  if(!logs.includes("remove_files 11111111-1111-4111-8111-111111111111")||!logs.includes("delete_account 11111111-1111-4111-8111-111111111111"))throw new Error("Operazioni non vincolate all'account confermato");
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_DELETE_FAIL__=false});
  await page.fill("#deleteWord","ELIMINA");await page.click("#deleteFinal");
  await page.waitForSelector("#authForm");
  if(!/account è stato eliminato/.test(await page.textContent(".authWrap .msg")))throw new Error("Conferma finale mancante");
  const users=await page.evaluate(()=>JSON.parse(localStorage.getItem("__hunt_fake_db")).auth_users.map(u=>u.id));
  if(JSON.stringify(users)!==JSON.stringify(["22222222-2222-4222-8222-222222222222"]))throw new Error("Account errato cancellato nella simulazione");
  await login("beta.seconda@example.test","prova-e2e-789");
  if(!/Seconda Prova/.test(await page.textContent(".profileAccountStrip")))throw new Error("Secondo account non accessibile");
 });
 await context.close();
}

async function recoveryJourney(browser,base){
 console.log("\nRecupero password (solo dati finti, nessuna email)");
 const guest=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await prepare(guest);
 const page=await guest.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await step(page,"Recupero: richiesta riservata e redirect locale",async()=>{
  await page.goto(base);await page.waitForSelector("#authForm");
  await page.fill("#email","giulia.prova@example.test");await page.click("#forgotPasswordBtn");
  if(await page.inputValue("#recoveryEmail")!=="giulia.prova@example.test")throw new Error("Email non riportata");
  await page.click('#recoveryRequest [type=submit]');
  await page.waitForFunction(()=>document.querySelector("#recoveryRequestNotice")?.textContent.includes("Se l’indirizzo"));
  const known=await page.textContent("#recoveryRequestNotice");
  await page.fill("#recoveryEmail","unknown@example.test");await page.click('#recoveryRequest [type=submit]');
  await page.waitForFunction(()=>document.querySelector("#recoveryRequestNotice")?.textContent.includes("Se l’indirizzo"));
  if(known!==await page.textContent("#recoveryRequestNotice"))throw new Error("La risposta rivela l'esistenza dell'account");
  const logs=await page.evaluate(()=>globalThis.__HUNT_FAKE_LOG__||[]);
  if(logs.filter(l=>l==="auth reset_request").length!==2||logs.some(l=>l!=="auth reset_request"))throw new Error("Richieste di recupero non isolate");
  await healthy(page,errors,"Recupero richiesta");
 });
 await guest.close();
 const recovered=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await prepare(recovered);await recovered.addInitScript(()=>{globalThis.__HUNT_FAKE_RECOVERY__=true});
 const reset=await recovered.newPage(),resetErrors=[];
 reset.on("pageerror",e=>resetErrors.push(e.message));
 await step(reset,"Recupero: sessione valida, conferma e nuovo accesso",async()=>{
  await reset.goto(base+"#type=recovery");await reset.waitForSelector("#recoveryUpdate");
  if(await reset.$(".shell"))throw new Error("Area privata aperta durante recupero");
  await reset.fill("#newPassword","synthetic-new-123");await reset.fill("#confirmPassword","synthetic-no-123");
  await reset.click('#recoveryUpdate [type=submit]');
  await reset.waitForFunction(()=>document.querySelector("#recoveryUpdateNotice")?.textContent.includes("non coincidono"));
  if((await reset.evaluate(()=>globalThis.__HUNT_FAKE_LOG__||[])).length)throw new Error("Operazione prima della conferma");
  await reset.fill("#confirmPassword","synthetic-new-123");
  await reset.click('#recoveryUpdate [type=submit]');
  await reset.waitForSelector("#authForm");
  if(!/Password aggiornata/.test(await reset.textContent(".authWrap .msg")))throw new Error("Manca conferma cambio");
  const state=await reset.evaluate(()=>({logs:globalThis.__HUNT_FAKE_LOG__,session:localStorage.getItem("__hunt_fake_session"),pending:sessionStorage.getItem("hunt_recovery_pending")}));
  if(JSON.stringify(state.logs)!==JSON.stringify(["auth update_password"])||state.session||state.pending)throw new Error("Scrittura imprevista o sessione non chiusa");
  await reset.fill("#email","giulia.prova@example.test");await reset.fill("#password","prova-e2e-123");await reset.click("#loginBtn");
  await reset.waitForSelector(".authWrap .msg.bad");
  await reset.fill("#email","giulia.prova@example.test");await reset.fill("#password","synthetic-new-123");await reset.click("#loginBtn");
  await reset.waitForSelector(".shell");
  await healthy(reset,resetErrors,"Accesso dopo recupero");
 });
 await recovered.close();
 const interrupted=await browser.newContext();await prepare(interrupted);
 await interrupted.addInitScript(()=>{globalThis.__HUNT_FAKE_RECOVERY__=true});
 const unfinished=await interrupted.newPage();
 await step(unfinished,"Recupero: ricarica dopo il link valido richiede un nuovo link",async()=>{
  await unfinished.goto(base+"#type=recovery");await unfinished.waitForSelector("#recoveryUpdate");
  await unfinished.reload();await unfinished.waitForSelector("#recoveryExit");
  if(await unfinished.$("#recoveryUpdate,.shell")||(await unfinished.evaluate(()=>globalThis.__HUNT_FAKE_LOG__||[])).length)throw new Error("Un recupero interrotto ha aperto dati privati");
  await unfinished.click("#recoveryExit");await unfinished.waitForSelector("#authForm");
 });
 await interrupted.close();
 const forged=await browser.newContext();await prepare(forged);
 await forged.addInitScript(()=>{
  if(!sessionStorage.getItem("seed-session-once")){
   localStorage.setItem("__hunt_fake_session",JSON.stringify({access_token:"fake",user:{id:"11111111-1111-4111-8111-111111111111",email:"giulia.prova@example.test"}}));
   sessionStorage.setItem("seed-session-once","1");
  }
 });
 const invalid=await forged.newPage();
 await step(invalid,"Recupero: link contraffatto e ricarica non aprono l'area privata",async()=>{
  await invalid.goto(base+"#type=recovery");
  await invalid.waitForSelector("#recoveryExit",{timeout:10000});
  if(await invalid.$("#recoveryUpdate,.shell,#authForm")||(await invalid.evaluate(()=>globalThis.__HUNT_FAKE_LOG__||[])).length)throw new Error("Link non verificato ha aperto dati privati");
  await invalid.reload();await invalid.waitForSelector("#recoveryExit");
  if(await invalid.$("#recoveryUpdate,.shell")||(await invalid.evaluate(()=>globalThis.__HUNT_FAKE_LOG__||[])).length)throw new Error("Ricarica ha aperto dati privati");
  await invalid.click("#recoveryExit");await invalid.waitForSelector("#authForm");
  if(await invalid.evaluate(()=>!!localStorage.getItem("__hunt_fake_session")))throw new Error("Sessione non chiusa");
 });
 await forged.close();
 const expired=await browser.newContext();await prepare(expired);
 const expiredPage=await expired.newPage();
 await step(expiredPage,"Recupero: link scaduto, errore neutro e nessuna scrittura",async()=>{
  await expiredPage.goto(base+"#error=access_denied&error_code=otp_expired&error_description=not-for-display");
  await expiredPage.waitForSelector("#recoveryExit");
  const body=await expiredPage.textContent("body");
  if(body.includes("not-for-display")||await expiredPage.$("#recoveryUpdate,.shell")||(await expiredPage.evaluate(()=>globalThis.__HUNT_FAKE_LOG__||[])).length)throw new Error("Errore esposto o operazione non consentita");
  await expiredPage.click("#recoveryExit");await expiredPage.waitForSelector("#authForm");
  if(new URL(expiredPage.url()).hash)throw new Error("Frammento di recupero rimasto nel link");
 });
 await expired.close();
}

async function outreachHistoryJourney(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await prepare(context);
 const page=await context.newPage();
 const errors=[];page.on("pageerror",error=>errors.push(error.message));
 await step(page,"Spontanee: bozze storiche recuperabili anche senza notizia recente",async()=>{
  await page.goto(base,{waitUntil:"domcontentloaded"});
  await page.waitForSelector("#authForm");await page.fill("#email","giulia.prova@example.test");await page.fill("#password","prova-e2e-123");await page.click("#loginBtn");
  await page.waitForSelector(".opportunitiesPage");
  await openView(page,false,"outreach");
  await page.waitForSelector('#outreachHistory [data-outreach-open="expired-draft"]');
  await page.click('#outreachHistory [data-outreach-open="expired-draft"]');
  await page.waitForSelector("#outHistoryBody");
  if(await page.inputValue("#outHistoryBody")!=="Testo della bozza storica"||await page.locator("[data-outreach-regenerate],[data-outreach-mailto],[data-outreach-save]").count())throw new Error("Storico non conservato o contatto presentato come attuale");
  await page.click("[data-outreach-back]");await page.waitForSelector("#outreachHistory");
  await openView(page,false,"applications");
  await page.click('[data-outreach-folder="expired-sent"]');await page.waitForSelector("#outHistoryBody");
  if(await page.inputValue("#outHistoryBody")!=="Testo della candidatura inviata")throw new Error("Candidatura spontanea non recuperabile dall’agenda");
  await healthy(page,errors,"Storico candidature");
 });
 await step(page,"Spontanee: non si sovrascrive una bozza cambiata in altra sessione né una candidatura inviata",async()=>{
  await page.click("[data-outreach-back]");await page.waitForSelector('[data-outreach-open="fixture-prada"]');
  await page.click('[data-outreach-open="fixture-prada"]');
  await page.click("#outTabApplication");
  await page.waitForSelector("#outBody");
  await page.fill("#outBody","Prima bozza");
  await page.click('[data-outreach-save="preparing"]');
  await page.waitForFunction(()=>document.querySelector("#outSaveState")?.textContent.includes("Bozza salvata"));
  await page.evaluate(()=>{
   const db=JSON.parse(localStorage.getItem("__hunt_fake_db"));
   const draft=db.user_outreach_drafts.find(x=>x.outreach_key==="fixture-prada");
   draft.updated_at="2026-12-23T00:00:00Z";draft.email_body="Modifica da altra sessione";
   localStorage.setItem("__hunt_fake_db",JSON.stringify(db));
  });
  await page.fill("#outBody","Bozza in scheda superata");
  await page.click('[data-outreach-save="preparing"]');
  await page.waitForFunction(()=>document.querySelector("#outSaveState")?.textContent.includes("altra sessione"));
  const text=await page.evaluate(()=>JSON.parse(localStorage.getItem("__hunt_fake_db")).user_outreach_drafts.find(x=>x.outreach_key==="fixture-prada").email_body);
  if(text!=="Modifica da altra sessione")throw new Error("Bozza concorrente sovrascritta");
  await page.click("[data-outreach-back]");await page.waitForSelector('[data-outreach-open="fixture-prada"]');
  await page.click('[data-outreach-open="fixture-prada"]');await page.click("#outTabApplication");await page.waitForSelector("#outBody");
  page.once("dialog",d=>d.accept());await page.click('[data-outreach-save="applied"]');
  await page.waitForFunction(()=>document.querySelector("#outSaveState")?.textContent.includes("registrata come inviata"));
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem("__hunt_fake_db")).user_outreach_drafts.find(x=>x.outreach_key==="fixture-prada"));
  await page.fill("#outBody","Tentativo di sostituire il testo inviato");
  await page.click('[data-outreach-save="preparing"]');
  await page.waitForFunction(()=>document.querySelector("#outSaveState")?.textContent.includes("già registrata come inviata"));
  const after=await page.evaluate(()=>JSON.parse(localStorage.getItem("__hunt_fake_db")).user_outreach_drafts.find(x=>x.outreach_key==="fixture-prada"));
  if(after.status!=="applied"||after.updated_at!==before.updated_at||after.email_body!==before.email_body)throw new Error("Testo o stato inviato sovrascritto");
  await healthy(page,errors,"Protezione bozze");
 });
 await context.close();
}

async function staleLetterSourceJourney(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await prepare(context);
 const page=await context.newPage();
 const errors=[];page.on("pageerror",error=>errors.push(error.message));
 const job="00000000-0000-4000-8000-0000000000a1",selector='[data-open-dossier="'+job+'"]';
 await step(page,"Lettera: descrizione cambiata, bozza conservata",async()=>{
  await page.goto(base,{waitUntil:"domcontentloaded"});
  await page.waitForSelector("#authForm");
  await page.fill("#email","giulia.prova@example.test");
  await page.fill("#password","prova-e2e-123");
  await page.click("#loginBtn");
  await page.waitForSelector(".opportunitiesPage");
  await page.click(selector);
  await page.waitForSelector("#letterRegenerate");
  await page.fill("#letterText","Bozza utente da preservare");
  await page.evaluate(id=>{
   const db=JSON.parse(localStorage.getItem("__hunt_fake_db"));
   db.jobs.find(j=>j.id===id).description+=" Updated vacancy duties.";
   localStorage.setItem("__hunt_fake_db",JSON.stringify(db));
   globalThis.__HUNT_FAKE_LOG__=[];
  },job);
  page.once("dialog",d=>d.accept());
  await page.click("#letterRegenerate");
  await page.waitForFunction(()=>document.querySelector("#huntLetter")?.textContent.includes("L’annuncio è cambiato."));
  if(await page.inputValue("#letterText")!=="Bozza utente da preservare"||await page.locator("#letterRegenerate").count())throw new Error("Bozza sostituita o rigenerazione ancora possibile");
  const logs=await page.evaluate(()=>globalThis.__HUNT_FAKE_LOG__||[]);
  if(logs.some(x=>/^query (user_cvs|profiles|career_preferences)|upsert/.test(x)))throw new Error("Letture personali o scritture dopo annuncio cambiato");
  await healthy(page,errors,"Annuncio modificato");
 });
 await step(page,"Lettera: CV aggiornato in altra sessione, rigenerazione sospesa",async()=>{
  await page.goBack();await page.waitForSelector(".opportunitiesPage");
  await page.click(selector);
  await page.waitForSelector("#letterRegenerate");
  await page.fill("#letterText","Bozza utente con CV precedente");
  await page.evaluate(()=>{
   const db=JSON.parse(localStorage.getItem("__hunt_fake_db"));
   db.user_cvs[0].updated_at="2026-12-22T21:00:00Z";
   localStorage.setItem("__hunt_fake_db",JSON.stringify(db));
   globalThis.__HUNT_FAKE_LOG__=[];
  });
  page.once("dialog",d=>d.accept());
  await page.click("#letterRegenerate");
  await page.waitForFunction(()=>document.querySelector("#huntLetter")?.textContent.includes("Il CV è stato aggiornato"));
  if(await page.inputValue("#letterText")!=="Bozza utente con CV precedente"||await page.locator("#letterRegenerate").count())throw new Error("Bozza sostituita o rigenerazione ancora possibile");
  const logs=await page.evaluate(()=>globalThis.__HUNT_FAKE_LOG__||[]);
  if(!logs.includes("projection user_cvs id,updated_at,active")||logs.some(x=>/^query (profiles|career_preferences)|upsert/.test(x)))throw new Error("Sono stati richiesti dati superflui o eseguite scritture");
  await healthy(page,errors,"CV modificato");
 });
 await context.close();
}

async function archivedDossierJourney(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await prepare(context);
 const page=await context.newPage();
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 const job="00000000-0000-4000-8000-0000000000a1";
 const selector='[data-open-dossier="'+job+'"]';
 await step(page,"Dossier storico: chiusura durante la consultazione e bozza conservata",async()=>{
  await page.goto(base,{waitUntil:"domcontentloaded"});
  await page.waitForSelector("#authForm");
  await page.fill("#email","giulia.prova@example.test");
  await page.fill("#password","prova-e2e-123");
  await page.click("#loginBtn");
  await page.waitForSelector(".opportunitiesPage");
  await page.click(selector);
  await page.waitForSelector("#letterRegenerate");
  await page.fill("#letterText","Bozza sintetica ancora da salvare");
  await page.evaluate(id=>{
   const db=JSON.parse(localStorage.getItem("__hunt_fake_db"));
   db.jobs.find(j=>j.id===id).state="closed_verified";
   localStorage.setItem("__hunt_fake_db",JSON.stringify(db));
   globalThis.__HUNT_FAKE_LOG__=[];
  },job);
  page.once("dialog",d=>d.accept());
  await page.click("#letterRegenerate");
  await page.waitForFunction(()=>document.querySelector("#dossierAvailabilityLabel")?.textContent==="Annuncio chiuso");
  if(await page.inputValue("#letterText")!=="Bozza sintetica ancora da salvare"||await page.locator("#letterRegenerate").count())throw new Error("Bozza modificata o rigenerazione ancora possibile");
  if(!/Controlla la fonte originale/.test(await page.textContent(".hwOpenSource")))throw new Error("Link candidatura ancora attivo");
  const check=await page.evaluate(()=>globalThis.__HUNT_FAKE_LOG__||[]);
  if(check.some(x=>x.startsWith("query profiles")||x.startsWith("query career_preferences")||x.includes("upsert")))throw new Error("Letture personali o scritture non necessarie dopo chiusura");
  await page.goBack();await page.waitForSelector(".opportunitiesPage");
  if(await page.locator(selector).count())throw new Error("Annuncio chiuso rimasto nel feed");
  await page.goForward();await page.waitForSelector("#letterText");
  if(await page.inputValue("#letterText")!=="Lettera sintetica già salvata"||await page.locator("#letterRegenerate").count())throw new Error("Lettera storica non conservata al rientro");
  if(await page.textContent("#dossierAvailabilityLabel")!=="Annuncio chiuso")throw new Error("Stato storico non mostrato alla riapertura");
  await healthy(page,errors,"Dossier storico");
 });
 await step(page,"Candidatura storica: conferma esplicita, senza ricaricare il dossier né azzerare lo stato",async()=>{
  await page.evaluate(()=>{globalThis.__HUNT_FAKE_LOG__=[]});
  page.once("dialog",d=>d.dismiss());
  await page.click(".folderHero [data-applied]");
  await page.waitForFunction(()=>!document.querySelector(".folderHero [data-applied]")?.disabled);
  const initial=await page.evaluate(id=>JSON.parse(localStorage.getItem("__hunt_fake_db")).applications.filter(x=>x.job_id===id),job);
  if(initial.length)throw new Error("Candidatura registrata senza conferma");
  page.once("dialog",d=>d.accept());
  await page.click(".folderHero [data-applied]");
  await page.waitForSelector(".agendaPage");
  const result=await page.evaluate(id=>({rows:JSON.parse(localStorage.getItem("__hunt_fake_db")).applications.filter(x=>x.job_id===id),logs:globalThis.__HUNT_FAKE_LOG__||[]}),job);
  if(result.rows.length!==1||result.rows[0].status!=="applied")throw new Error("Candidatura storica non registrata correttamente");
  if(result.logs.some(x=>/^query (user_cvs|company_signals|user_job_dossiers) select/.test(x)))throw new Error("Dossier intero ricaricato per registrare la candidatura");
  await healthy(page,errors,"Candidatura storica");
 });
 await context.close();
}

let prepare=async()=>{};
async function main(){
 // Validate before loading Playwright, touching the output directory or opening a browser.
 let live=null;
 if(MODE==="live"){try{live=liveConfiguration(process.env,args.base)}catch(e){console.error(e.message);process.exit(2)}}
 const {chromium}=require("playwright");
 await mkdir(OUT,{recursive:true});
 const browser=await chromium.launch();
 let server=null,base=live?.base||LIVE_BASE;
 try{
  if(MODE==="fake"){
   const served=await serveRepo();server=served.server;base=served.base;
   const fake=await readFile(join(HERE,"fake-supabase.mjs"),"utf8");
   const radar=JSON.stringify(radarSeed());
   const fakeWith=seed=>async context=>{
    // One handler: the fake replaces supabase-js, every other outside request is refused.
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>
     route.request().url().startsWith("https://cdn.jsdelivr.net/npm/@supabase/")
      ?route.fulfill({contentType:"text/javascript",body:fake}):route.abort());
    await context.route(/\/radar\/jobs\.json/,route=>route.fulfill({contentType:"application/json",body:radar}));
    await context.addInitScript(s=>{globalThis.__HUNT_FAKE_SEED__=s},seed);
   };
   prepare=fakeWith(seedData());await recoveryJourney(browser,base);
   prepare=fakeWith(seedData({moreRelocations:true}));
   await memberJourney(browser,base,{email:"giulia.prova@example.test",password:"prova-e2e-123",mobile:false,label:"Iscritta con CV (computer, dati finti)",expectJobs:true});
   await memberJourney(browser,base,{email:"giulia.prova@example.test",password:"prova-e2e-123",mobile:true,label:"Iscritta con CV (telefono, dati finti)",expectJobs:true});
   await newMemberJourney(browser,base);
   const twoAccounts=seedData();
   twoAccounts.user_job_dossiers.push({user_id:"11111111-1111-4111-8111-111111111111",job_id:"00000000-0000-4000-8000-0000000000a1",recommended_cv_id:"00000000-0000-4000-8000-0000000000f1",ready_to_send_message:"Lettera sintetica già salvata",ready_to_send_subject:"Oggetto sintetico",generated_from:{},updated_at:iso(now-DAY)});
   const second="22222222-2222-4222-8222-222222222222";
   twoAccounts.auth_users.push({id:second,email:"beta.seconda@example.test",password:"prova-e2e-789"});
   twoAccounts.profiles.push({...twoAccounts.profiles[0],user_id:second,first_name:"Seconda",display_name:"Seconda Prova"});
   twoAccounts.career_preferences.push({...twoAccounts.career_preferences[0],user_id:second});
   twoAccounts.user_personalization.push({...twoAccounts.user_personalization[0],user_id:second});
   const historySeed=seedData();
   historySeed.user_outreach_drafts.push(
    {user_id:historySeed.auth_users[0].id,outreach_key:"expired-draft",brand_name:"Maison Storica",status:"preparing",subject:"Bozza vecchia",email_body:"Testo della bozza storica",updated_at:iso(now-60*DAY),cv_id:null},
    {user_id:historySeed.auth_users[0].id,outreach_key:"expired-sent",brand_name:"Maison Contattata",status:"applied",subject:"Email inviata",email_body:"Testo della candidatura inviata",updated_at:iso(now-61*DAY),cv_id:null});
   prepare=fakeWith(historySeed);await outreachHistoryJourney(browser,base);
   prepare=fakeWith(twoAccounts);await privateViewRace(browser,base);
   await deletionJourney(browser,base);
   twoAccounts.push_subscriptions=[{id:"synthetic-push",user_id:second,endpoint:"https://push.invalid/device"}];
   prepare=fakeWith(twoAccounts);await pushJourney(browser,base);
   await staleLetterSourceJourney(browser,base);
   await archivedDossierJourney(browser,base);
   prepare=fakeWith(seedData({staleDb:true}));
   await memberJourney(browser,base,{email:"giulia.prova@example.test",password:"prova-e2e-123",mobile:true,staleDb:true,expectRadar:true,expectCvNotes:true,
    label:"Giorno dello sblocco: offerte del database scadute (telefono, dati finti)",expectJobs:false});
  }else{
   prepare=async(context,account)=>{liveGuards.push(await installLiveReadOnlyGuard(context,account))};
   await memberJourney(browser,base,{...live.accounts[0],mobile:false,label:"Account sintetico A (computer, CV)",expectJobs:false});
   // Stop before opening a second real session if the first revealed a failed gate.
   if(!results.some(r=>!r.ok)&&!liveGuards.some(g=>g.blocked||g.redirects||g.errors))
    await memberJourney(browser,base,{...live.accounts[1],mobile:true,label:"Account sintetico B (telefono, senza CV)",expectJobs:false});
  }
 }finally{await browser.close();server?.close()}
 if(MODE==="live"){
  const stats={static:0,read:0,auth:0,preflight:0,blocked:0,redirects:0,errors:0};
  for(const guard of liveGuards)for(const key of Object.keys(stats))stats[key]+=guard[key];
  results.push({name:"Protezione rete live",ok:liveGuards.length===2&&stats.blocked===0&&stats.redirects===0&&stats.errors===0,counts:stats});
 }
 const executed=results.filter(r=>!r.skipped),failed=executed.filter(r=>!r.ok),skipped=results.length-executed.length;
 await writeFile(join(OUT,"report.json"),JSON.stringify({mode:MODE,base:MODE==="fake"?"local":base,at:new Date().toISOString(),results,summary:{executed:executed.length,passed:executed.length-failed.length,skipped,failed:failed.length}},null,1));
 console.log(`\n${executed.length-failed.length}/${executed.length} controlli eseguiti riusciti · ${skipped} saltati · report: ${join(OUT,"report.json")}`);
 process.exit(failed.length?1:0);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(MODE==="live"?"Controllo live interrotto (dettagli privati omessi).":e);process.exit(1)});
