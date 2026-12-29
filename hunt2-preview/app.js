import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { checkRequirements, assessDossier, applicationInsight, newsTeaser } from "./dossier-intelligence.js?v=20261222-evidence-guard";
import { interpretCvText, withCvGaps } from "./cv-interpreter.js?v=20261215-4";
import { findSimilarOpportunities } from "./opportunity-similarity.js?v=20261109-70";
import { chooseRelevantCv } from "./cv-ranking.js?v=20261221-dossier";
import {letterSourceNotice,saveLetterMetadata,letterVacancyChanged,letterCvChanged} from "./dossier-letter-state.mjs?v=20261222-source-check";
import { prioritizeRequirements, compareKeyRequirement } from "./requirement-priority.js?v=20261222-evidence-guard";
import {renderJobWorkspace,letterSection} from "./job-workspace.js?v=20261222-evidence-guard";
import {CONTRACT_OPTIONS,SECTOR_OPTIONS,ROLE_AVOID_OPTIONS,parseBrands,brandMatches,allowedByPreferences,internshipFirst,orderScore,missingLanguages,withDeclaredLanguages,cvLanguages,cvStudyStatus,avoidedSector,availabilitySentence,startMonths} from "./member-preferences.mjs?v=20261221-lang";
import {FEED_CV_COLUMNS,resolveFeedCv} from "./feed-cv-policy.mjs?v=20261221-1";
import {NOTIFICATION_KINDS,pushSupport,currentSubscription,subscriptionRegisteredFor,enablePush,disablePush,disconnectPushOnLogout,testNotification} from "./push-client.mjs?v=20261223-logout-cleanup";
import {relevanceBoost,cvTextOf,freshnessBoost} from "./rank-fit.mjs?v=20261229-future-date";
import {learnFromFeedback,learnedBoost,learnedSummary,REASONS} from "./user-learning.mjs?v=20261215-1";
import {prepareCoverLetter} from "./cover-letter.mjs?v=20261222-source-check";
import {isActionablePreviewJob,dossierAvailability} from "./job-actionability.mjs?v=20261222-dossier-availability";
import {buildOutreachLeads,rankOutreachByPlaces,attachBrandNews,enrichOutreachLeads,chooseOutreachCv,describeOutreachCv,composeOutreachEmail,renderOutreachCards,renderOutreachFolder,renderOutreachHistory,renderOutreachHistoryFolder} from "./outreach-intelligence.js?v=20261222-history";
import {isSavedOutreachRecord,savedOutreachHistory,persistOutreachDraft} from "./outreach-draft-state.mjs?v=20261222-history";
import {resolveDirectVacancies} from "./outreach-vacancies.mjs?v=20261221-1";
import {addChosenCity,findCitySuggestions,ticinoSuggestions} from "./onboarding-locations.mjs?v=20261223-ticino-area";
import {safeWithoutCvJob,safePreliminaryJob,evidenceRankBoost,requiresSeniorExperience,filterOutreachForMember,isStoreFloorRole,wantsStoreFloor} from "./preview-preference-policy.mjs?v=20261229-seniority";
import {serviceErrorMessage,radarFreshness} from "./service-health.mjs?v=20261119-1";
import {PUBLIC_JOBS_URL,PUBLIC_FAMILIES,publicFreshness,readPublicPrefs,writePublicPrefs,profileFromForm,publicReady,publicRecommendations,publicCardHtml} from "./public-opportunities.mjs?v=20261211-2";
import {rankRadarWithCvs} from "./radar-cv-match.mjs?v=20261211-1";
import {resolveOpportunityRadar} from "./opportunity-radar-fallback.mjs?v=20261222-1";
import {newSinceLastVisit,lastVisitText} from "./personal-feed.mjs?v=20261217-1";
import {fetchWorldNewsSnapshot,selectWorldNews,saveWorldNewsRead,newsReadKey} from "./world-news-session.mjs?v=20261221-2";
import {STAGES,STAGE_LABEL,ACTIONS,ACTION_LABEL,stageOf,suggestedFollowUp,appliedPayload,agendaItems,calendarEvents,nextAgendaAction,monthGrid,dayKey,icsFor,STEPS,STEP_LABEL,stepOf,statusForStep,isInterviewStep,visibleInAgenda,suggestedMessage,timelineOf,nowStep,quickChoices,manualApplication} from "./applications-agenda.mjs?v=20261228-closed-status";
import {thankYouMessage,followUpAfterApplication,followUpAfterInterview,mailtoLink} from "./agenda-messages.mjs?v=20261228-thanks-date";

const SUPABASE_URL="https://dfiokxjfgqoboxckcuut.supabase.co";
const SUPABASE_KEY="sb_publishable_9F3UoJWHMYSKSGqTibcZDg_VMRCGsI_";
// Capture the callback before the SDK consumes its URL fragment. A URL alone
// never authorizes a password change; only PASSWORD_RECOVERY with a session does.
const recoveryStorageKey="hunt_recovery_pending";
const callbackHash=new URLSearchParams(location.hash.slice(1));
const callbackQuery=new URLSearchParams(location.search);
const hasRecoveryLink=[callbackHash,callbackQuery].some(p=>p.get("type")==="recovery");
const hasAuthLinkError=[callbackHash,callbackQuery].some(p=>p.has("error_code")||p.has("error_description"));
let interruptedRecovery=false;
try{interruptedRecovery=sessionStorage.getItem(recoveryStorageKey)==="1"}catch{}
let recoveryPhase=hasAuthLinkError||interruptedRecovery?"invalid":hasRecoveryLink?"waiting":"idle";
let recoveryOwner=null,recoveryBusy=false,recoveryChanged=false;
function markRecovery(active){try{if(active)sessionStorage.setItem(recoveryStorageKey,"1");else sessionStorage.removeItem(recoveryStorageKey)}catch{}}
if(recoveryPhase!=="idle")markRecovery(true);
const supabase=createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}});
const app=document.getElementById("app");
let currentUser=null;
// A late response from an earlier screen or account must never replace the
// current private screen. A generation also covers A -> B -> A navigation.
let privateViewGeneration=0;
function invalidatePrivateViews(){privateViewGeneration++}
function beginPrivateView(){
 const owner=currentUser?.id, generation=++privateViewGeneration;
 return ()=>Boolean(owner&&currentUser?.id===owner&&privateViewGeneration===generation);
}
function clearPrivateViewState(){
 invalidatePrivateViews();
 resetWorldRadar();
 selectedJobId=null;selectedDossierCvId=null;dossierCvChoices.clear();
 outreachCache={leads:[],drafts:{},cvs:[],person:{},preferences:{},selectedCv:{},owner:null};
 agendaMonth=null;agendaStage="active";agendaDay=null;
 relocationExpanded=false;opportunitySort="priority";
}
// Public mode: the official HUNT shows the public radar of official sources
// without an account (no Supabase calls). Account features stay behind login.
let publicMode=false;
let publicEditing=false;
// ?view= opens a section directly (links in phone notifications).
let currentView=(v=>["outreach","applications","radar","profile"].includes(v)?v:"opportunities")(new URLSearchParams(window.location.search).get("view"));
let selectedJobId=null;
let selectedDossierCvId=null;
const dossierCvChoices=new Map();
let opportunitySort="priority";
let radarSignalFilter="all";
let radarCompanyFilter="all";
let radarShowRead=false;
let radarForYou=true;
let worldRadarRequest=0;
// Only pending writes, never cached feed data or read history across accounts.
const worldRadarWrites=new Map();
function resetWorldRadar(){worldRadarRequest++;radarSignalFilter="all";radarCompanyFilter="all";radarShowRead=false;radarForYou=true;}
let relocationExpanded=false; // Fashion News: first the ones about the person's cities and brands.
// Per-device memory of the previous visit to Opportunità (a convenience only).
// Offers older than this (publication date, or first seen) are not shown
// (user, 16/12/2026: «max 15» giorni, prima 20).
const MAX_OFFER_AGE_DAYS=15;
function readLastVisit(){try{return localStorage.getItem("hunt_last_opps_visit_"+currentUser?.id)}catch{return null}}
function writeLastVisit(iso){try{localStorage.setItem("hunt_last_opps_visit_"+currentUser?.id,iso)}catch{}}
const pendingDossiers=new Set();

const macroAreas=[
  "Merchandising",
  "Buying",
  "Planning & Allocation",
  "Retail & Retail Operations",
  "E-commerce & Digital",
  "Product Management & Development",
  "Production & Sourcing",
  "Wholesale & Commercial",
  "Marketing & Brand",
  "PR, Communications & Events",
  "CRM & Clienteling",
  "Visual Merchandising",
  "Supply Chain & Logistics",
  "Design & Creative",
  "Data & Analytics",
  "Strategy & Project Management",
  "HR & Talent",
  "Finance & Legal",
  "Sustainability",
  "Technology"
];
// One line under each area, for whoever is not yet sure what the name means.
const areaDescriptions={
  "Merchandising":"Decidere quali prodotti, in che quantità e a che prezzo vanno in collezione e nei negozi.",
  "Buying":"Scegliere e acquistare le collezioni per i negozi e per l'online.",
  "Planning & Allocation":"Pianificare vendite e stock e decidere quanta merce mandare a ogni negozio.",
  "Retail & Retail Operations":"Il lavoro in sede che organizza i negozi: risultati, processi, persone. Non la vendita in negozio.",
  "E-commerce & Digital":"Gestire il negozio online: prodotti sul sito, vendite, promozioni, marketplace.",
  "Product Management & Development":"Seguire un prodotto dall'idea al prototipo, con stilisti, modellisti e fornitori.",
  "Production & Sourcing":"Trovare fornitori e materiali e seguire la produzione: tempi, costi, qualità.",
  "Wholesale & Commercial":"Vendere le collezioni a boutique, department store e distributori, anche in showroom.",
  "Marketing & Brand":"Costruire l'immagine del brand: campagne, lanci, posizionamento.",
  "PR, Communications & Events":"Rapporti con la stampa e con le celebrity, comunicati, sfilate ed eventi.",
  "CRM & Clienteling":"Conoscere e fidelizzare i clienti con dati, newsletter e iniziative dedicate.",
  "Visual Merchandising":"Allestire vetrine e spazi del negozio perché il prodotto si presenti al meglio.",
  "Supply Chain & Logistics":"Far arrivare la merce dal fornitore al magazzino, ai negozi e ai clienti.",
  "Design & Creative":"Disegnare collezioni, grafiche e contenuti visivi del brand.",
  "Data & Analytics":"Leggere i numeri di vendite e clienti e trasformarli in report e decisioni.",
  "Strategy & Project Management":"Seguire progetti e piani di sviluppo dell'azienda, coordinando più reparti.",
  "HR & Talent":"Selezione del personale, formazione e gestione delle persone.",
  "Finance & Legal":"Bilanci, controllo dei costi, contratti e tutela dei marchi.",
  "Sustainability":"Ridurre l'impatto ambientale e sociale di prodotti e filiera, con dati e certificazioni.",
  "Technology":"Sistemi informatici, software e strumenti digitali dell'azienda."
};
// Four levels in plain Italian (user, 15/12: "internship, entry level, assistant
// sono uguali"). The stored values stay the ones the matching already knows.
const seniorityLevels=[
  ["internship","Cerco uno stage"],
  ["junior","Primo lavoro (entry level, assistant, junior)"],
  ["associate","Ho 1-3 anni di esperienza"],
  ["manager","Ho più di 3 anni di esperienza"]
];
// Old answers from the longer list are shown as the closest of the four.
const seniorityGroup=v=>({internship:"internship",trainee:"junior",entry_level:"junior",assistant:"junior",junior:"junior",associate:"associate",coordinator_specialist:"associate",mid_level:"associate",manager:"manager",senior_manager:"manager",head_director:"manager"})[v]||"";
const seniorityLabel=v=>(seniorityLevels.find(([k])=>k===seniorityGroup(v))||[])[1]||"";
// Level of a vacancy in Italian; unknown when the source title gives no level.
const JOB_LEVEL_IT={internship:"Stage",trainee:"Trainee",entry_level:"Entry level",assistant:"Assistant",junior:"Junior",associate:"Associate",mid_level:"Esperienza intermedia",manager:"Manager",senior_manager:"Senior manager",head_director:"Direzione"};
const jobLevelLabel=j=>(j?.metadata?.level_source==="unknown"||!j?.seniority)?"Livello da verificare":(JOB_LEVEL_IT[j.seniority]||"Livello da verificare");
const radarScopes=[
  ["focused","Solo i miei target","Mostrami quasi esclusivamente i ruoli che scelgo come obiettivo."],
  ["smart","Allarga in modo intelligente","Consigliami anche ruoli vicini che possono essere un buon ponte verso il mio obiettivo."],
  ["explore","Fammi esplorare","Mostrami anche alternative più ampie se il mio profilo è forte, spiegandomi sempre perché."]
];
const esc=(s="")=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function authView(message="",bad=false){
 if(recoveryPhase!=="idle")return;
 invalidatePrivateViews();
 app.innerHTML=`<section class="authWrap"><div class="auth">
   <div class="logo">HUNT<span>.</span></div>
   <div class="eyebrow">Fashion & Luxury Career Intelligence</div>
   <h1>Il tuo radar personale.</h1>
   <p class="lead">Un account. Il mercato filtrato per te. Opportunità, CV, dossier e candidature nello stesso posto.</p>
   <form id="authForm" class="card stack authCard">
     <label><div class="eyebrow">Email</div><input class="input" id="email" type="email" required autocomplete="email"></label>
     <label><div class="eyebrow">Password</div><input class="input" id="password" type="password" minlength="8" required autocomplete="current-password"></label>
     ${message?`<div class="msg ${bad?"bad":"good"}">${esc(message)}</div>`:""}
     <div class="actions"><button class="btn primary" id="loginBtn" type="button">Accedi</button><button class="btn" id="signupBtn" type="button">Crea account</button></div>
     <button class="btn" id="forgotPasswordBtn" type="button">Password dimenticata?</button>
   </form>
   <p class="muted" style="font-size:12px;margin-top:14px">HUNT · versione beta. I tuoi CV sono privati: li vedi solo tu.</p>
 </div></section>`;
 document.getElementById("loginBtn").onclick=login;
 document.getElementById("signupBtn").onclick=signup;
 document.getElementById("forgotPasswordBtn").onclick=()=>requestRecoveryView(document.getElementById("email").value.trim());
 document.getElementById("authForm").onsubmit=e=>{e.preventDefault();login()};
}

function recoveryCard(title,description,content){
 invalidatePrivateViews();
 app.innerHTML=`<section class="authWrap"><div class="auth">
 <div class="logo">HUNT<span>.</span></div><h1>${title}</h1>
 <p class="lead">${description}</p>${content}</div></section>`;
}
const resetRequestNotice="Se l’indirizzo è associato a un account, riceverai un link per impostare una nuova password. Controlla anche lo spam; se non arriva, attendi qualche minuto e riprova.";
function requestRecoveryView(email=""){
 if(recoveryPhase!=="idle")return;
 recoveryCard("Recupera la password.","Inserisci l’indirizzo email con cui ti sei iscritta o iscritto.",`
 <form id="recoveryRequest" class="card stack authCard">
 <label><div class="eyebrow">Email</div><input class="input" id="recoveryEmail" type="email" required autocomplete="email" value="${esc(email)}"></label>
 <div id="recoveryRequestNotice" role="status" aria-live="polite"></div>
 <div class="actions"><button class="btn primary" type="submit">Invia link</button><button class="btn" id="backToLogin" type="button">Torna all’accesso</button></div>
 </form>`);
 const form=document.getElementById("recoveryRequest"),submit=form.querySelector("[type=submit]");
 document.getElementById("backToLogin").onclick=()=>authView();
 form.onsubmit=async e=>{
  e.preventDefault();if(submit.disabled||!form.reportValidity())return;
  submit.disabled=true;
  const notice=form.querySelector("#recoveryRequestNotice");
  notice.textContent="Invio richiesta…";
  try{
   await supabase.auth.resetPasswordForEmail(form.querySelector("#recoveryEmail").value.trim(),{redirectTo:location.origin+location.pathname});
  }catch{}
  // Identical notice for existing, unknown or temporarily unavailable accounts.
  if(form.isConnected){notice.textContent=resetRequestNotice;submit.disabled=false}
 };
}
function recoveryUnavailable(message="Il link non è valido, è scaduto o non può essere utilizzato in questa sessione. Richiedine uno nuovo dalla pagina di accesso."){
 recoveryPhase="invalid";recoveryOwner=null;recoveryBusy=false;
 recoveryCard("Recupero password.",message,`<div class="card stack authCard"><button class="btn primary" id="recoveryExit" type="button">Torna all’accesso (esci dalla sessione)</button></div>`);
 document.getElementById("recoveryExit").onclick=finishRecovery;
}
function renderRecoveryUpdate(){
 recoveryCard("Imposta una nuova password.","Scegli una password di almeno 8 caratteri.",`
 <form id="recoveryUpdate" class="card stack authCard">
 <label><div class="eyebrow">Nuova password</div><input class="input" id="newPassword" type="password" minlength="8" required autocomplete="new-password"></label>
 <label><div class="eyebrow">Conferma password</div><input class="input" id="confirmPassword" type="password" minlength="8" required autocomplete="new-password"></label>
 <div id="recoveryUpdateNotice" role="status" aria-live="polite"></div>
 <div class="actions"><button class="btn primary" type="submit">Salva nuova password</button><button class="btn" id="recoveryExit" type="button">Annulla ed esci</button></div>
 </form>`);
 const form=document.getElementById("recoveryUpdate"),submit=form.querySelector("[type=submit]"),exit=form.querySelector("#recoveryExit");
 exit.onclick=finishRecovery;
 form.onsubmit=async e=>{
  e.preventDefault();
  if(recoveryPhase!=="ready"||recoveryBusy||!recoveryOwner||!form.reportValidity())return;
  const password=form.querySelector("#newPassword").value,notice=form.querySelector("#recoveryUpdateNotice");
  if(password!==form.querySelector("#confirmPassword").value){notice.textContent="Le password non coincidono.";return}
  const owner=recoveryOwner;
  recoveryBusy=true;submit.disabled=exit.disabled=true;
  notice.textContent="Salvataggio…";
  try{
   const {data,error}=await supabase.auth.getSession();
   if(recoveryPhase!=="ready"||owner!==recoveryOwner||!form.isConnected)return;
   if(error||data?.session?.user?.id!==owner){recoveryUnavailable();return}
   const updated=await supabase.auth.updateUser({password});
   if(recoveryPhase!=="ready"||owner!==recoveryOwner||!form.isConnected)return;
   if(updated.error||updated.data?.user?.id!==owner){notice.textContent="Password non aggiornata. Prova una password diversa o richiedi un nuovo link.";return}
   recoveryChanged=true;
   form.reset();
   recoveryBusy=false;
   await finishRecovery();
  }catch{
   if(form.isConnected)notice.textContent="Password non aggiornata. Riprova o richiedi un nuovo link.";
  }finally{
   if(form.isConnected&&recoveryPhase==="ready"){recoveryBusy=false;submit.disabled=exit.disabled=false}
  }
 };
}
function cleanRecoveryUrl(){
 // Do not retain tokens/errors in a link or accept a redirect supplied by it.
 const url=new URL(location.href);
 url.hash="";
 for(const key of ["type","code","access_token","refresh_token","expires_in","expires_at","token_type","error","error_code","error_description"])url.searchParams.delete(key);
 history.replaceState(null,"",url.pathname+url.search);
}
async function finishRecovery(){
 if(recoveryBusy||recoveryPhase==="idle"||recoveryPhase==="finishing")return;
 recoveryPhase="finishing";recoveryBusy=true;
 recoveryCard("Recupero password.","Chiusura della sessione…",'<div role="status">Attendi un momento.</div>');
 try{
  const {error}=await supabase.auth.signOut({scope:"local"});
  if(error){
   const check=await supabase.auth.getSession();
   if(check.error||check.data?.session)throw error;
  }
  clearPrivateViewState();currentUser=null;recoveryOwner=null;
  cleanRecoveryUrl();markRecovery(false);
  const changed=recoveryChanged;
  recoveryChanged=false;recoveryPhase="idle";recoveryBusy=false;
  authView(changed?"Password aggiornata. Accedi con la nuova password.":"Ora puoi accedere o richiedere un nuovo link.");
 }catch{
  recoveryUnavailable(recoveryChanged?"Password aggiornata, ma non è stato possibile chiudere la sessione. Riprova a uscire.":"Non è stato possibile chiudere la sessione. Riprova a uscire.");
 }
}
function beginRecovery(session){
 if(recoveryPhase==="finishing"||recoveryChanged)return;
 clearPrivateViewState();currentUser=null;publicMode=false;markRecovery(true);
 if(!session?.user?.id){recoveryUnavailable();return}
 recoveryOwner=session.user.id;recoveryBusy=false;recoveryPhase="ready";
 renderRecoveryUpdate();
}

async function login(){
 const email=document.getElementById("email").value.trim();
 const password=document.getElementById("password").value;
 if(!email||password.length<8){authView("Inserisci email e password di almeno 8 caratteri.",true);return}
 try{
  const {error}=await supabase.auth.signInWithPassword({email,password});
  if(error){authView(serviceErrorMessage(error),true);return}
  await bootstrap();
 }catch(error){authView(serviceErrorMessage(error),true)}
}

async function signup(){
 const email=document.getElementById("email").value.trim();
 const password=document.getElementById("password").value;
 if(!email||password.length<8){authView("Inserisci email e password di almeno 8 caratteri.",true);return}
 try{
  const redirectTo=location.origin+location.pathname;
  const {data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:redirectTo}});
  if(error){authView(serviceErrorMessage(error),true);return}
  if(data.session){await bootstrap();return}
  authView("Account creato. Controlla la tua email e conferma l'indirizzo; poi torna qui e accedi.");
 }catch(error){authView(serviceErrorMessage(error),true)}
}

// Supply a token only for the account that started the action. The SDK
// must never silently use the new account's session for an old request.
function privateAccountClient(owner,assertCurrent){
 return createClient(SUPABASE_URL,SUPABASE_KEY,{accessToken:async()=>{
  assertCurrent();
  const {data,error}=await supabase.auth.getSession();
  assertCurrent();
  if(error||data?.session?.user?.id!==owner||!data.session.access_token)throw new Error("Sessione cambiata.");
  return data.session.access_token;
 }});
}
let logoutInProgress=false;
async function logout(){
 if(logoutInProgress||!currentUser)return;
 logoutInProgress=true;
 const owner=currentUser.id;
 clearPrivateViewState();
 const generation=privateViewGeneration;
 const assertCurrent=()=>{if(currentUser?.id!==owner||privateViewGeneration!==generation)throw new Error("Sessione cambiata.")};
 app.innerHTML='<section class="loading" role="status">Uscita dall’account…</section>';
 let disconnected=false;
 try{
  try{disconnected=await disconnectPushOnLogout(privateAccountClient(owner,assertCurrent),owner,assertCurrent)}catch{}
  assertCurrent();
  const {data,error:sessionError}=await supabase.auth.getSession();
  assertCurrent();
  if(sessionError)throw sessionError;
  if(data?.session?.user?.id!==owner){currentUser=null;authView();return}
  currentUser=null;
  const {error}=await supabase.auth.signOut();
  if(error)throw error;
  if(!currentUser)authView(disconnected?"":"Uscita completata. Non è stato possibile confermare lo spegnimento delle notifiche: disattivale nelle impostazioni del dispositivo.",!disconnected);
 }catch(error){if(!currentUser||currentUser.id===owner)authView("Uscita non completata. Riprova: "+serviceErrorMessage(error),true)}
 finally{logoutInProgress=false}
}

async function getProfile(){
 const {data,error}=await supabase.from("profiles").select("*").eq("user_id",currentUser.id).maybeSingle();
 if(error)throw error;
 return data;
}

async function getPersonalization(){
 const {data,error}=await supabase.from("user_personalization").select("*").eq("user_id",currentUser.id).maybeSingle();
 if(error)throw error;
 return data;
}

async function bootstrap(){
 if(recoveryPhase!=="idle")return;
 let isCurrent=()=>true;
 try{
  const {data:{session},error:sessionError}=await supabase.auth.getSession();
  if(recoveryPhase!=="idle")return;
  if(sessionError)throw sessionError;
  if(currentUser?.id!==session?.user?.id)clearPrivateViewState();
  currentUser=session?.user||null;
  if(!currentUser){authView();return}
  publicMode=false;
  isCurrent=beginPrivateView();
  const profile=await getProfile();
  if(!isCurrent())return;
  if(!profile?.onboarding_completed){onboardingView(profile);return}
  const personalization=await getPersonalization();
  if(!isCurrent())return;
  if(!personalization?.completed){await personalizationView(profile,personalization);return}
  await renderShell();
 }catch(error){
  // A rejected database query must never look like a missing profile:
  // otherwise an existing member wrongly sees onboarding again.
  if(isCurrent())authView(serviceErrorMessage(error),true);
 }
}

// The same questions as the first access, also used later from the Profile to
// change areas, level, radar width and cities (existing = saved preferences).
function onboardingView(profile,existing=null){
 invalidatePrivateViews();
 const editing=Boolean(existing);
 const chosenRoles=new Set(existing?.primary_role_families||[]);
 const chosenScope=String(existing?.preferences?.radar_scope||"");
 const roleHtml=`<div class="choiceGrid">${macroAreas.map(r=>`<label class="choice areaChoice"><input type="checkbox" name="primary" value="${esc(r)}" ${chosenRoles.has(r)?"checked":""}><span><strong>${esc(r)}</strong>${areaDescriptions[r]?`<small>${esc(areaDescriptions[r])}</small>`:""}</span></label>`).join("")}</div>`;
 const seniorityHtml=seniorityLevels.map(([value,label])=>`<option value="${value}" ${editing&&seniorityGroup(profile?.seniority)===value?"selected":""}>${label}</option>`).join("");
 const radarHtml=radarScopes.map(([value,title,description],i)=>`<label class="radarOption"><input type="radio" name="radar_scope" value="${value}" ${(chosenScope?chosenScope===value:i===1)?"checked":""}><span><strong>${title}</strong><small>${description}</small></span></label>`).join("");

 app.innerHTML=`<div class="main" style="margin:auto"><div class="eyebrow">Personalizzazione</div><h1>${editing?"Le tue scelte.":"Costruiamo il tuo HUNT."}</h1>
 <p class="lead">${editing?"Cambia aree, livello e città quando vuoi: opportunità, brand da contattare e dossier si adattano alle nuove scelte.":"Non devi conoscere tutti i titoli di lavoro del settore. Tu ci dici dove vuoi andare; HUNT può allargare il radar senza perdere di vista il tuo obiettivo."}</p>
 <form id="onboarding" class="stack section">
  <section class="card"><div class="eyebrow">1 · Chi sei</div><div class="grid2" style="margin-top:12px">
   <label><div class="eyebrow">Nome</div><input class="input" name="first_name" placeholder="Es. Mario" value="${esc(profile?.first_name||"")}" required></label>
   <label><div class="eyebrow">Cognome</div><input class="input" name="last_name" placeholder="Es. Rossi" value="${esc(profile?.last_name||"")}" required></label>
  </div><label style="display:block;margin-top:12px"><div class="eyebrow">A che livello sei oggi?</div><select class="input" name="seniority">${seniorityHtml}</select></label>
  </section>

  <section class="card"><div class="eyebrow">2 · Obiettivo professionale</div><h2 style="margin:5px 0">Cosa vuoi davvero fare?</h2><p class="lead">Scegli una o più macro-aree. HUNT cercherà poi automaticamente tutti i ruoli e i titoli pertinenti dentro ogni area.</p>${roleHtml}</section>

  <section class="card"><div class="eyebrow">3 · Ampiezza del radar</div><h2>Quanto vuoi che HUNT allarghi gli orizzonti?</h2><p class="lead">Non ti chiediamo di conoscere in anticipo tutti i “ruoli adiacenti”. Decidi solo quanto vuoi esplorare; sarà HUNT a proporre alternative sensate e a spiegarti il collegamento.</p><div class="radarGrid">${radarHtml}</div></section>

  <section class="card"><div class="eyebrow">4 · Dove</div><h2>Dove vorresti lavorare?</h2><p class="lead">Scegli una o più città in cui vuoi cercare lavoro, anche se ci vivi già. Tocca il campo per vedere le città suggerite oppure scrivi qualsiasi altra città e aggiungila.</p>
   <div class="locationPicker"><label><div class="eyebrow">Città in cui vuoi lavorare</div><input class="input" id="preferredCity" placeholder="Cerca una città, es. Milano" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="preferredCityOptions"></label><div class="locationResults" id="preferredCityOptions" role="listbox" hidden></div></div>
   <div class="actions"><button class="btn" type="button" id="addPreferredLocation">+ Aggiungi città</button></div>
   <div id="preferredLocationsList" class="tagList"></div>
   <p class="locationHint">Cerchi anche nei comuni vicini? Seleziona <strong>«Lugano e Ticino»</strong> nei suggerimenti per includere Lugano, Stabio, Mendrisio, Bioggio, Coldrerio, Manno e Cadempino. Se scegli solo «Lugano», la ricerca resta limitata a Lugano. <strong>Per ora l’area ampliata è supportata dal Radar pubblico: gli abbinamenti personalizzati del database saranno attivati dopo il rilascio verificato del matcher.</strong> Puoi cambiare scelta dal Profilo.</p>
   <div id="preferredNearbyCities" hidden></div>

   <div style="height:1px;background:var(--line);margin:20px 0"></div>

   <div class="eyebrow">Dove saresti disposta/o a trasferirti?</div><p class="locationHint">Aggiungi solo città in cui accetteresti di cambiare residenza. Se non vuoi trasferirti, lascia questo campo vuoto. Le due liste servono a cose diverse.</p>
   <div class="locationPicker"><label style="display:block;margin-top:12px"><div class="eyebrow">Altre città per un possibile trasferimento</div><input class="input" id="relocationCity" placeholder="Cerca una città, es. Parigi" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="relocationCityOptions"></label><div class="locationResults" id="relocationCityOptions" role="listbox" hidden></div></div>
   <div class="actions"><button class="btn" type="button" id="addRelocationLocation">+ Aggiungi città</button></div>
   <div id="relocationLocationsList" class="tagList"></div>
   <div id="relocationNearbyCities" hidden></div>
  </section>
  <div id="onMsg"></div><div class="actions"><button class="btn green" type="submit">${editing?"Salva le modifiche":"Continua"}</button><button class="btn" id="logoutOn" type="button">${editing?"Annulla":"Esci"}</button></div>
 </form></div>`;
 const preferredLocations=[...(existing?.preferred_locations||[])];
 const relocationLocations=[...(existing?.relocation_locations||[])];
 const renderTicinoSuggestions=()=>{
  for(const [type,selected,other] of [["preferred",preferredLocations,relocationLocations],["relocation",relocationLocations,preferredLocations]]){
   const container=document.getElementById(type+"NearbyCities");
   const cities=ticinoSuggestions(selected,other);
   container.hidden=!cities.length;
   container.innerHTML=cities.length?'<p class="locationHint">Altri comuni del Ticino: aggiungi solo quelli in cui vuoi lavorare.</p><div class="actions">'+cities.map(city=>'<button type="button" class="btn" data-ticino-city="'+esc(city)+'" data-ticino-kind="'+type+'">+ '+esc(city)+'</button>').join("")+'</div>':"";
  }
 };
 const renderLocationTags=(id,items,type)=>{
  document.getElementById(id).innerHTML=items.map((item,index)=>
   '<span class="locationTag">'+esc(item)+'<button type="button" data-remove-location="'+type+'" data-index="'+index+'" aria-label="Rimuovi '+esc(item)+'">×</button></span>'
  ).join("");
  renderTicinoSuggestions();
 };
 const hideLocationMenu=id=>{
  const list=document.getElementById(id+"Options"),input=document.getElementById(id);
  if(list)list.hidden=true;
  if(input)input.setAttribute("aria-expanded","false");
 };
 const addLocation=(cityId,items,listId,type,chosen)=>{
  const input=document.getElementById(cityId);
  const updated=addChosenCity(items,chosen??input.value);
  items.splice(0,items.length,...updated);
  input.value="";
  renderLocationTags(listId,items,type);
  hideLocationMenu(cityId);
 };
 const pickerConfigs=[
  {id:"preferredCity",items:preferredLocations,list:"preferredLocationsList",type:"preferred"},
  {id:"relocationCity",items:relocationLocations,list:"relocationLocationsList",type:"relocation"}
 ];
 for(const picker of pickerConfigs){
  const input=document.getElementById(picker.id),list=document.getElementById(picker.id+"Options");
  const draw=()=>{
   const query=input.value.trim();
   const choices=findCitySuggestions(query,260);
   list.innerHTML=choices.map(city=>'<button type="button" role="option" data-city-choice="'+esc(city)+'">'+esc(city)+'</button>').join("")+
    (query&&!choices.some(x=>x.toLowerCase()===query.toLowerCase())?'<button type="button" data-city-choice="'+esc(query)+'">+ Aggiungi «'+esc(query)+'»</button>':"")+
    '<p>Non trovi la città? Scrivila e premi Invio o «Aggiungi città».</p>';
   list.hidden=false;
   input.setAttribute("aria-expanded","true");
  };
  input.addEventListener("focus",draw);
  input.addEventListener("input",draw);
  input.addEventListener("keydown",e=>{
   if(e.key==="Escape"){hideLocationMenu(picker.id);return;}
   if(e.key==="Enter"&&input.value.trim()){e.preventDefault();addLocation(picker.id,picker.items,picker.list,picker.type);}
  });
  list.addEventListener("click",e=>{
   const btn=e.target.closest("[data-city-choice]");
   if(btn)addLocation(picker.id,picker.items,picker.list,picker.type,btn.dataset.cityChoice);
  });
 }
 document.getElementById("addPreferredLocation").onclick=()=>addLocation("preferredCity",preferredLocations,"preferredLocationsList","preferred");
 document.getElementById("addRelocationLocation").onclick=()=>addLocation("relocationCity",relocationLocations,"relocationLocationsList","relocation");
 document.addEventListener("pointerdown",e=>{
  for(const picker of pickerConfigs)
   if(!e.target.closest("#"+picker.id+"Options")&&!e.target.closest("#"+picker.id))
    hideLocationMenu(picker.id);
 });

 document.getElementById("onboarding").onclick=(event)=>{
   const suggested=event.target.closest("[data-ticino-city]");
   if(suggested){
    const picker=pickerConfigs.find(p=>p.type===suggested.dataset.ticinoKind);
    if(picker)addLocation(picker.id,picker.items,picker.list,picker.type,suggested.dataset.ticinoCity);
    return;
   }
   const btn=event.target.closest("[data-remove-location]");
   if(!btn)return;
   const target=btn.dataset.removeLocation==="preferred"?preferredLocations:relocationLocations;
   target.splice(Number(btn.dataset.index),1);
   renderLocationTags(btn.dataset.removeLocation==="preferred"?"preferredLocationsList":"relocationLocationsList",target,btn.dataset.removeLocation);
 };
 renderLocationTags("preferredLocationsList",preferredLocations,"preferred");
 renderLocationTags("relocationLocationsList",relocationLocations,"relocation");
 document.getElementById("logoutOn").onclick=editing?()=>renderProfile():logout;
 document.getElementById("onboarding").onsubmit=(event)=>saveOnboarding(event,preferredLocations,relocationLocations,existing);
}

async function saveOnboarding(e,preferredLocations=[],relocationLocations=[],existing=null){
 e.preventDefault();
 const form=e.currentTarget, fd=new FormData(form), msg=document.getElementById("onMsg");
 const primary=fd.getAll("primary");
 const locations=addChosenCity(preferredLocations,document.getElementById("preferredCity")?.value||"");
 relocationLocations=addChosenCity(relocationLocations,document.getElementById("relocationCity")?.value||"");
 const firstName=String(fd.get("first_name")||"").trim();
 const lastName=String(fd.get("last_name")||"").trim();
 const radarScope=String(fd.get("radar_scope")||"smart");
 if(!firstName||!lastName){msg.innerHTML='<div class="msg bad">Inserisci nome e cognome.</div>';return}
 if(!primary.length){msg.innerHTML='<div class="msg bad">Scegli almeno un obiettivo professionale.</div>';return}
 if(!locations.length&&!relocationLocations.length){msg.innerHTML='<div class="msg bad">Aggiungi almeno una città in cui vuoi lavorare. Puoi cercarla tra i suggerimenti o scriverla liberamente.</div>';return}
 msg.innerHTML='<div class="msg good">Salvataggio…</div>';
 const now=new Date().toISOString();
 const p=await supabase.from("profiles").upsert({
   user_id:currentUser.id,
   first_name:firstName,
   last_name:lastName,
   display_name:firstName+" "+lastName,
   seniority:fd.get("seniority")||"entry_level",
   onboarding_completed:true,
   updated_at:now
 });
 if(p.error){msg.innerHTML='<div class="msg bad">'+esc(p.error.message)+'</div>';return}
 // When editing, choices not shown in this form (brands, other settings) stay as they were.
 const pref=await supabase.from("career_preferences").upsert({
   user_id:currentUser.id,
   primary_role_families:primary,
   secondary_role_families:existing?.secondary_role_families||[],
   excluded_role_families:existing?.excluded_role_families||[],
   preferred_locations:locations,
   relocation_locations:relocationLocations,
   employment_types:existing?.employment_types||["internship","full_time"],
   preferred_brands:existing?.preferred_brands||[],
   excluded_brands:existing?.excluded_brands||[],
   industries:existing?.industries||["fashion","luxury"],
   preferences:{...(existing?.preferences||{}),radar_scope:radarScope},
   updated_at:now
 });
 if(pref.error){msg.innerHTML='<div class="msg bad">'+esc(pref.error.message)+'</div>';return}
 if(existing){currentView="opportunities";await renderOpportunities();return} // The new choices act at once on the offers.
 // Next: the second questionnaire; the CV comes last, at its end.
 await personalizationView({display_name:firstName+" "+lastName,seniority:fd.get("seniority")||"entry_level"},null);
}

async function personalizationView(profile,personalization,editing=false){
 if(!currentUser)return;
 const isCurrent=beginPrivateView();
 const [prefRes,cvRes]=await Promise.all([
   supabase.from("career_preferences").select("*").eq("user_id",currentUser.id).maybeSingle(),
   supabase.from("user_cvs").select("id,name,is_default,active").eq("user_id",currentUser.id).eq("active",true)
 ]);
 if(!isCurrent())return;
 const pref=prefRes.data||{};
 const cvs=cvRes.data||[];
 const saved=personalization||{},extra=pref.preferences||{};
 const has=(list,v)=>Array.isArray(list)&&list.includes(v);
 const choice=(name,value,label,checked,type="checkbox")=>`<label class="choice"><input type="${type}" name="${name}" value="${value}" ${checked?"checked":""}><span>${label}</span></label>`;

 app.innerHTML=`<div class="main" style="margin:auto">
  <div class="eyebrow">Profilo personale</div>
  <h1>Conosciamoci un po' meglio.</h1>
  <p class="lead">Solo quello che il CV non dice: cosa non vuoi fare e quando puoi iniziare. Ogni risposta cambia le offerte, i brand da contattare e le lettere che HUNT ti prepara.</p>

  <form id="personalizationForm" class="stack section">
   <section class="card">
    <div class="eyebrow">1 · Settori</div>
    <h2>Ci sono settori in cui non vuoi lavorare?</h2>
    <p class="lead">Escludi un settore solo se non vuoi lavorarci, nemmeno in sede. Per esempio, Beauty esclude anche uno stage di merchandising o analisi delle vendite nella divisione Beauty. Se vanno tutti bene, non scegliere niente.</p>
    <div class="choiceGrid">${SECTOR_OPTIONS.map(([v,l])=>choice("avoid_sector",v,l,has(extra.avoid_sectors,v))).join("")}</div>
   </section>

   <section class="card">
    <div class="eyebrow">2 · Tipo di lavoro</div>
    <h2>Ci sono lavori che sai già di non voler fare?</h2>
    <p class="lead">Escludi solo le attività che non vuoi svolgere. «Vendita in negozio» non esclude i ruoli Retail d’ufficio, come analisi delle performance o merchandising. Se vanno tutti bene, non scegliere niente.</p>
    <div class="choiceGrid">${ROLE_AVOID_OPTIONS.map(([v,l])=>choice("avoid_trait",v,l,has(saved.avoid_role_traits,v))).join("")}</div>
   </section>

   <section class="card">
    <div class="eyebrow">3 · Inizio</div>
    <h2>Da quando puoi iniziare?</h2>
    <p class="lead">Lo scriviamo nelle tue lettere e nelle email ai brand.</p>
    <select class="input" name="available_from" style="margin-top:12px"><option value="now">Da subito</option>${startMonths().map(([v,l])=>`<option value="${v}" ${extra.available_from===v?"selected":""}>Da ${l}</option>`).join("")}</select>
   </section>

   ${!editing&&!cvs.length?`<section class="card">
    <div class="eyebrow">4 · Curriculum</div>
    <h2>Per ultimo, il tuo CV (facoltativo).</h2>
    <p class="lead">Dal CV HUNT ricava studi, esperienze e lingue: servono per la compatibilità con ogni offerta e per scrivere lettere ed email partendo dal tuo percorso. Puoi anche aggiungerlo dopo dal Profilo.</p>
    <div class="grid2" style="margin-top:12px"><label><div class="eyebrow">Nome CV</div><input class="input" name="cvname" placeholder="Es. Retail Merchandising"></label><label><div class="eyebrow">File</div><input class="input" name="cv" type="file" accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"></label></div>
   </section>`:""}
   <div id="personalizationMsg"></div>
   <div class="actions"><button class="btn green" type="submit">${editing?"Salva le modifiche":"Crea il mio HUNT"}</button>${editing?'<button class="btn" type="button" id="personalizationCancel">Annulla</button>':""}</div>
  </form>
 </div>`;

 const form=document.getElementById("personalizationForm");
 form.onsubmit=e=>savePersonalization(e,pref,editing);
 const cancel=document.getElementById("personalizationCancel");
 if(cancel)cancel.onclick=()=>renderProfile();
}

// Optional CV given at the end of the first access (last question).
// Returns the new CV id, null when no file was chosen, false on error.
async function uploadSignupCv(fd,roles,msg){
 const file=fd.get("cv");
 if(!(file instanceof File)||!file.size)return null;
 if(file.size>8*1024*1024){msg.innerHTML='<div class="msg bad">CV troppo grande: massimo 8 MB.</div>';return false}
 const ext=(file.name.split(".").pop()||"pdf").toLowerCase();
 const fileMimes={pdf:"application/pdf",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",txt:"text/plain",png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg"};
 if(!fileMimes[ext]){msg.innerHTML='<div class="msg bad">Formato CV non supportato.</div>';return false}
 const path=currentUser.id+"/"+crypto.randomUUID()+"."+ext;
 const up=await supabase.storage.from("cvs").upload(path,file,{contentType:fileMimes[ext],upsert:false});
 if(up.error){msg.innerHTML='<div class="msg bad">'+esc(up.error.message)+'</div>';return false}
 const row=await supabase.from("user_cvs").insert({user_id:currentUser.id,name:fd.get("cvname")||file.name,storage_path:path,target_role_families:roles,parsed_profile:{},is_default:true,active:true}).select("id").single();
 if(row.error){await supabase.storage.from("cvs").remove([path]);msg.innerHTML='<div class="msg bad">'+esc(row.error.message)+'</div>';return false}
 return row.data.id;
}

async function savePersonalization(e,pref={},editing=false){
 e.preventDefault();
 const fd=new FormData(e.currentTarget);
 const msg=document.getElementById("personalizationMsg");
 msg.innerHTML='<div class="msg good">Salvataggio…</div>';
 const {error}=await supabase.from("user_personalization").upsert({
   user_id:currentUser.id,
   company_preference:"both",
   avoid_role_traits:fd.getAll("avoid_trait"),
   completed:true,
   updated_at:new Date().toISOString()
 });
 if(error){msg.innerHTML='<div class="msg bad">'+esc(error.message)+'</div>';return}
 // Only the answers of this screen act on the offers; answers of removed
 // questions (brands, contracts, studies, languages) are cleared so that
 // nothing filters in the background. Studies and languages come from the CV.
 const {languages,study_status,...keep}=pref.preferences||{};
 const {error:prefError}=await supabase.from("career_preferences").update({
   employment_types:["internship","full_time"], // level and radar width (first screen) decide
   preferred_brands:[],
   excluded_brands:[],
   preferences:{...keep,avoid_sectors:fd.getAll("avoid_sector"),available_from:String(fd.get("available_from")||"now")},
   updated_at:new Date().toISOString()
 }).eq("user_id",currentUser.id);
 if(prefError){msg.innerHTML='<div class="msg bad">'+esc(prefError.message)+'</div>';return}
 if(editing){await renderProfile(null,"Preferenze salvate: offerte, brand e lettere si adattano alle nuove risposte.");return}
 const cvId=await uploadSignupCv(fd,pref.primary_role_families||[],msg);
 if(cvId===false)return;
 if(cvId){
   // The CV given as the last step is read right away in the private CV workspace.
   currentView="profile";
   await renderProfile();
   const reader=document.querySelector('#cvManagerRoot [data-cv-action="read"][data-cv-id="'+cvId+'"]');
   if(reader)reader.click();
   return;
 }
 renderShell();
}

function shell(inner){
 return `<div class="shell"><aside class="side"><div class="logo">HUNT<span>.</span></div><div class="sub">Fashion & Luxury Career Intelligence</div>
 <div class="nav">${["opportunities","outreach","radar","applications","profile"].map(v=>`<button data-view="${v}" class="${currentView===v?"active":""}">${({opportunities:"Opportunità",outreach:"Brand da contattare",radar:"Fashion News",applications:"Candidature",profile:"Profilo"})[v]}</button>`).join("")}</div>
 <div class="sideFoot">${publicMode?'Modalità senza account · <button type="button" data-public-login style="border:0;background:none;color:#fff;text-decoration:underline;font:inherit;padding:0;cursor:pointer">Accedi</button>':"HUNT · versione beta"}</div></aside><main class="main">${inner}</main></div>
 <nav class="mobileNav">${["opportunities","outreach","radar","applications","profile"].map(v=>`<button data-view="${v}">${({opportunities:"Opportunità",outreach:"Brand",radar:"Fashion News",applications:"Candidature",profile:"Profilo"})[v]}</button>`).join("")}</nav>`;
}

async function renderShell(){
 if(currentView==="opportunities") return renderOpportunities();
 if(currentView==="applications") return renderApplications();
 if(currentView==="outreach") return renderOutreach();
  if(currentView==="radar") return renderWorldRadar();
 return renderProfile();
}

async function getOpportunityFeed(limit=100,isCurrent=()=>true){
 const owner=currentUser?.id;
 if(!owner)return null;
 const [matchesRes,hiddenRes,applicationsRes,prefRes,cvsRes,profileRes,personalRes]=await Promise.all([
  supabase.from("user_job_matches").select("job_id,match_score,priority_score,reasons,gaps,model_version").eq("user_id",currentUser.id).order("priority_score",{ascending:false}).limit(limit),
  supabase.from("user_job_feedback").select("job_id,feedback_type,details,created_at,jobs(canonical_title,role_family,city,seniority,companies(name))").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(400),
  supabase.from("applications").select("job_id,status").eq("user_id",currentUser.id),
  supabase.from("career_preferences").select("primary_role_families,preferred_locations,relocation_locations,preferences,employment_types,preferred_brands,excluded_brands").eq("user_id",currentUser.id).maybeSingle(),
  supabase.from("user_cvs").select(FEED_CV_COLUMNS).eq("user_id",currentUser.id).eq("active",true).order("is_default",{ascending:false}).limit(1),
  supabase.from("profiles").select("seniority").eq("user_id",currentUser.id).maybeSingle(),
  supabase.from("user_personalization").select("avoid_role_traits,company_preference").eq("user_id",currentUser.id).maybeSingle()
 ]);
 if(!isCurrent()||currentUser?.id!==owner)return null;
 const error=matchesRes.error||hiddenRes.error||applicationsRes.error||prefRes.error||cvsRes.error||profileRes.error;
 if(error)return {data:[],explore:[],exploreOutside:[],noCv:false,error};
 const noCv=!(cvsRes.data||[]).length;
 const early=["internship","trainee","entry_level","assistant","junior"].includes(profileRes.data?.seniority||"entry_level");
 // «Cosa vuoi evitare» and «Tipo di azienda» travel with the other choices.
 // Languages come from the CV (no CV or no language section: nothing is assumed).
 const basePref=prefRes.data||{};
 // Only legacy, unstructured CV drafts need the raw OCR text.
 const cvInfo=await resolveFeedCv(cvsRes.data?.[0],async id=>{
  const {data,error}=await supabase.from("user_cvs").select("raw_text:parsed_profile->>raw_text")
    .eq("user_id",owner).eq("id",id).eq("active",true).maybeSingle();
  if(error)throw error;
  return data?.raw_text??data?.parsed_profile?.raw_text;
 },interpretCvText);
 if(!isCurrent()||currentUser?.id!==owner)return null;
 const pref={...basePref,preferences:{...(basePref.preferences||{}),languages:cvLanguages(cvInfo.languages)??basePref.preferences?.languages,
   // Still enrolled? Old answers first, otherwise the study dates written in the CV.
   study_status:basePref.preferences?.study_status||cvStudyStatus(cvInfo.education)},
   avoid_role_traits:personalRes.data?.avoid_role_traits||[],company_preference:personalRes.data?.company_preference||"both"};
 const selectedRoles=Array.isArray(pref.primary_role_families)?pref.primary_role_families:[];
 const cities=[...(pref.preferred_locations||[]),...(pref.relocation_locations||[])].map(x=>String(x).toLowerCase());
 const homeCities=(pref.preferred_locations||[]).map(x=>String(x).toLowerCase());
 const radar=String(pref.preferences?.radar_scope||"smart");
 const minMatch=radar==="explore"?60:radar==="focused"?75:70;
 const completed=new Set(["applied","interview","offer","accepted","rejected","withdrawn","declined"]);
 // What HUNT learned from this member (saved, applied, ignored with a reason): order only.
 const learned=learnFromFeedback(hiddenRes.data||[]);
 // How well each offer fits this member: areas in the title, first-job titles, CV activities.
 const fitCtx={roles:Array.isArray(prefRes.data?.primary_role_families)?prefRes.data.primary_role_families:[],seniority:profileRes.data?.seniority||"",cvText:cvInfo.confirmed?cvTextOf(cvInfo):""};
 const orderKeys=new Map();
 const keyOf=(job,company)=>{
  if(orderKeys.has(job.id))return orderKeys.get(job.id);
  const key=orderScore(job,company,pref)+learnedBoost({...job,company},learned)+relevanceBoost(job,fitCtx)+freshnessBoost(job);
  orderKeys.set(job.id,key);
  return key;
 };
 const excluded=new Set([...(hiddenRes.data||[]).filter(x=>x.feedback_type==="hide").map(x=>x.job_id),...(applicationsRes.data||[]).filter(x=>completed.has(x.status)).map(x=>x.job_id).filter(Boolean)]);
 const applications=new Map((applicationsRes.data||[]).map(x=>[x.job_id,x.status]));
 const cutoff=new Date();cutoff.setDate(cutoff.getDate()-MAX_OFFER_AGE_DAYS);cutoff.setHours(0,0,0,0);
 const normalize=v=>String(v||"").toLowerCase().trim()
  .replace(/milano\b/g,"milan").replace(/parigi\b/g,"paris").replace(/londra\b/g,"london").replace(/roma\b/g,"rome")
  .replace(/ginevra\b/g,"geneva").replace(/zurigo\b/g,"zurich").replace(/bruxelles\b/g,"brussels");
 const cityAllowed=job=>{
  if(job.remote_mode==="remote")return true;
  if(!cities.length)return true;
  if(!job.city)return false;
  const city=normalize(job.city);
  return cities.some(x=>{const area=normalize(x);return area.length>2&&(city.includes(area)||area.includes(city))});
 };
 // Preferred cities first; cities chosen only for a relocation are shown apart.
 const inHome=job=>{
  if(job.remote_mode==="remote"||!homeCities.length)return true;
  const city=normalize(job.city);
  return Boolean(job.city)&&homeCities.some(x=>{const area=normalize(x);return area.length>2&&(city.includes(area)||area.includes(city))});
 };
 const matches=matchesRes.data||[];
 let rows=[];
 if(matches.length){
  const ids=matches.map(x=>x.job_id).filter(id=>!excluded.has(id));
  if(ids.length){
   const {data:jobs,error:jobError}=await supabase.from("jobs")
    .select("id,company_id,canonical_title,role_family,seniority,city,remote_mode,vacancy_confidence,confidence_label,last_verified_at,published_at,first_seen_at,primary_apply_url,state,description,metadata,companies(name)")
    .in("id",ids);
   if(jobError)return {data:[],explore:[],exploreOutside:[],noCv,error:jobError};
   // In-store selling roles are not "Retail" in HUNT's sense (head-office work).
   const storeFloorOk=wantsStoreFloor({},selectedRoles);
   const valid=(jobs||[]).filter(job=>isActionablePreviewJob(job,cutoff.getTime())&&cityAllowed(job)
    &&(storeFloorOk||!isStoreFloorRole(job.canonical_title))
    &&!(early&&requiresSeniorExperience(job.canonical_title,job.seniority,job.description))
    &&allowedByPreferences(job,job.companies?.name,pref)
    &&(!noCv||safeWithoutCvJob(job,selectedRoles,profileRes.data?.seniority)));
   const byId=new Map(valid.map(job=>[job.id,job]));
   rows=matches.map(match=>({...match,job:byId.get(match.job_id),noCv,
     placeKind:byId.get(match.job_id)?(inHome(byId.get(match.job_id))?"home":"relocation"):null,
     applicationStatus:applications.get(match.job_id)||null}))
     .filter(x=>x.job&&!excluded.has(x.job_id)&&x.match_score>=(x.model_version==="cv-evidence-v3"?(radar==="explore"?60:radar==="focused"?72:68):minMatch))
     // Brands the person loves, then the kind of company they prefer, come first among equally good matches.
     .map(x=>({...x,missingLanguages:missingLanguages(x.job,pref)}))
     .sort((a,b)=>(keyOf(b.job,b.job.companies?.name)+evidenceRankBoost(b))-(keyOf(a.job,a.job.companies?.name)+evidenceRankBoost(a))
       ||internshipFirst(b.job,profileRes.data?.seniority)-internshipFirst(a.job,profileRes.data?.seniority));
  }
 }
 // A CV-less profile still deserves to browse REAL junior vacancies selected
 // by its own role and cities. Do not manufacture a numeric CV-fit score.
 let explore=[],exploreOutside=[];
 // Areas or cities changed a moment ago are not in the server's matches yet
 // (recomputed every 3 hours): real offers for them are shown at once (user, 15/12/2026:
 // «se cambio una preferenza non cambiano le offerte»).
 const countBy=(test)=>rows.filter(x=>test(x.job)).length;
 const gapRoles=selectedRoles.filter(r=>countBy(j=>j.role_family===r)<3);
 const gapCities=homeCities.filter(c=>countBy(j=>normalize(j.city).includes(normalize(c))||normalize(c).includes(normalize(j.city||"-")))<3);
 if(selectedRoles.length&&((noCv&&rows.length<4)||gapRoles.length||gapCities.length)){
  const exploreRoles=noCv||!gapRoles.length?selectedRoles:gapRoles;
  const {data:jobs,error:exploreError}=await supabase.from("jobs")
   .select("id,company_id,canonical_title,role_family,seniority,city,remote_mode,vacancy_confidence,confidence_label,last_verified_at,published_at,first_seen_at,primary_apply_url,state,description,metadata,companies(name)")
   .in("state",["active_verified","active_likely"]).in("role_family",exploreRoles)
   .gte("last_verified_at",new Date(Date.now()-7*86400000).toISOString())
   .order("last_verified_at",{ascending:false}).limit(400);
  if(!exploreError){
   const existing=new Set(rows.map(x=>x.job_id));
   const suggested=(jobs||[]).filter(job=>!excluded.has(job.id)&&!existing.has(job.id)
     &&isActionablePreviewJob(job,cutoff.getTime())
     &&(safeWithoutCvJob(job,selectedRoles,profileRes.data?.seniority)||safePreliminaryJob(job,selectedRoles))
     &&allowedByPreferences(job,job.companies?.name,pref)
     &&(wantsStoreFloor({},selectedRoles)||!isStoreFloorRole(job.canonical_title)));
   const rank=(a,b)=>Number(String(b.description||"").trim().length>=250)-Number(String(a.description||"").trim().length>=250)||keyOf(b,b.companies?.name)-keyOf(a,a.companies?.name)||
     Number(b.seniority==="internship")-Number(a.seniority==="internship")||
     new Date(b.published_at||b.first_seen_at)-new Date(a.published_at||a.first_seen_at);
   const convert=(job,outsideSelected)=>({job_id:job.id,job,match_score:null,priority_score:null,
      noCv,exploratory:true,incompleteDescription:String(job.description||"").trim().length<250,outsideSelected,placeKind:inHome(job)?"home":"relocation",applicationStatus:applications.get(job.id)||null,missingLanguages:missingLanguages(job,pref)});
   // Own cities and relocation cities are filled separately: a Paris offer must
   // never appear in the «Milano» list (found in the full check of 15/12/2026).
   const inCities=suggested.filter(cityAllowed).sort(rank);
   explore=[...inCities.filter(inHome).slice(0,noCv?Math.max(0,6-rows.length):12),...inCities.filter(j=>!inHome(j)).slice(0,noCv?3:6)].map(j=>convert(j,false));
   // Different cities are NEVER labeled "personal matches".
   if(noCv&&rows.length+explore.length<3)
    exploreOutside=suggested.filter(j=>!cityAllowed(j)).sort(rank).slice(0,4).map(j=>convert(j,true));
  }
 }
 return {data:rows,explore,exploreOutside,noCv,error:null,pref,seniority:profileRes.data?.seniority||null};
}

async function getOpportunityDetail(jobId,isCurrent=()=>true){
 const owner=currentUser?.id;
 if(!owner)return null;
 const [{data:job,error:jobError},{data:match},{data:application},{data:personalization},{data:cvs},{data:reposts},{data:dossier},{data:careerPrefs}]=await Promise.all([
   supabase.from("jobs").select("id,company_id,canonical_title,role_family,city,vacancy_confidence,confidence_label,last_verified_at,published_at,first_seen_at,primary_apply_url,state,description,metadata,companies(name,careers_url)").eq("id",jobId).maybeSingle(),
   supabase.from("user_job_matches").select("match_score,priority_score,reasons,gaps").eq("user_id",currentUser.id).eq("job_id",jobId).maybeSingle(),
   supabase.from("applications").select("*").eq("user_id",currentUser.id).eq("job_id",jobId).maybeSingle(),
   supabase.from("user_personalization").select("interest_areas,next_experience_drivers,company_preference,avoid_role_traits").eq("user_id",currentUser.id).maybeSingle(),
   supabase.from("user_cvs").select("id,name,target_role_families,parsed_profile,is_default,created_at,updated_at").eq("user_id",currentUser.id).eq("active",true).order("created_at",{ascending:false}),
   supabase.from("repost_events").select("id,detected_at,reason,evidence").eq("job_id",jobId).order("detected_at",{ascending:false}),
   supabase.from("user_job_dossiers").select("*").eq("user_id",currentUser.id).eq("job_id",jobId).maybeSingle(),
   supabase.from("career_preferences").select("primary_role_families,secondary_role_families,preferred_locations,relocation_locations,employment_types,preferences").eq("user_id",currentUser.id).maybeSingle()
 ]);
 if(!isCurrent()||currentUser?.id!==owner)return null;
 if(jobError)throw new Error("La posizione non può essere caricata: "+jobError.message);
 if(!job)throw new Error("Questa posizione non è più disponibile nel database di HUNT.");
 const companyName=String(job.companies?.name||"").trim();
 const searchBrand=companyName.replace(/\s+(Fashion Group|Group|Holdings|S\.p\.A\.|Ltd\.)$/i,"").trim();
 const [{data:signals},{data:relatedMatches},{data:brandMedia},{data:companyJobs},{data:nearbyJobs}]=await Promise.all([
   supabase.from("company_signals").select("id,signal_type,title,summary,source_name,source_url,published_at,relevance_score").eq("company_id",job.company_id).order("published_at",{ascending:false,nullsFirst:false}).limit(35),
   supabase.from("user_job_matches")
     .select("match_score,priority_score,jobs!inner(id,company_id,canonical_title,city,role_family,published_at,first_seen_at,last_verified_at,state,metadata)")
     .eq("user_id",currentUser.id)
     .eq("jobs.company_id",job.company_id)
     .neq("job_id",jobId)
     .gte("match_score",70)
     .order("priority_score",{ascending:false})
     .limit(5),
   searchBrand.length>=3
     ?supabase.from("world_news_items").select("id,title,summary,url,published_at,evidence,world_news_sources(publisher)").or("title.ilike.%"+searchBrand.replace(/[%_,().]/g," ").slice(0,75)+"%,summary.ilike.%"+searchBrand.replace(/[%_,().]/g," ").slice(0,75)+"%").order("published_at",{ascending:false}).limit(35)
     :Promise.resolve({data:[]}),
   supabase.from("jobs").select("id,canonical_title,city,role_family,seniority,employment_type,published_at,first_seen_at,last_verified_at,primary_apply_url,state,confidence_label,metadata")
     .eq("company_id",job.company_id).in("state",["active_verified","active_likely"])
     .neq("id",jobId).order("first_seen_at",{ascending:false}).limit(40),
   supabase.from("user_job_matches")
     .select("match_score,priority_score,jobs!inner(id,company_id,canonical_title,city,role_family,published_at,first_seen_at,last_verified_at,primary_apply_url,state,metadata,companies(name))")
     .eq("user_id",currentUser.id).gte("match_score",65)
     .in("jobs.state",["active_verified","active_likely"])
     .order("priority_score",{ascending:false}).limit(40)
 ]);
 if(!isCurrent()||currentUser?.id!==owner)return null;
 const cutoff=new Date();cutoff.setDate(cutoff.getDate()-MAX_OFFER_AGE_DAYS);cutoff.setHours(0,0,0,0);
 const sameJobs=(relatedMatches||[])
   .map(x=>({...x.jobs,match_score:x.match_score,priority_score:x.priority_score}))
   .filter(x=>isActionablePreviewJob(x,cutoff.getTime()));
 const candidates=(nearbyJobs||[]).map(x=>({...x.jobs,match_score:x.match_score,priority_score:x.priority_score}))
   .filter(x=>x.id&&x.id!==jobId&&x.company_id!==job.company_id&&isActionablePreviewJob(x,cutoff.getTime()));
 const alternatives=findSimilarOpportunities(job,candidates,4);
 const verifiedCompanyJobs=(companyJobs||[]).filter(x=>isActionablePreviewJob(x,cutoff.getTime()));
 return {job,...(match||{match_score:0,priority_score:0,reasons:[],gaps:[]}),application,personalization,cvs:cvs||[],reposts:reposts||[],signals:signals||[],brandMedia:brandMedia||[],companyJobs:verifiedCompanyJobs,sameJobs,alternatives,careerPrefs:careerPrefs||{},dossier:dossier||null};
}

function ageLabel(value,firstSeen=null){
 const date=value||firstSeen;
 if(!date)return "Data non verificata";
 const days=Math.max(0,Math.floor((Date.now()-new Date(date).getTime())/86400000));
 if(!value)return days===0?"Rilevata oggi":days===1?"Rilevata ieri":`Rilevata ${days} giorni fa`;
 return days===0?"Pubblicata oggi":days===1?"Pubblicata ieri":`Pubblicata ${days} giorni fa`;
}
function verifiedLabel(job){
 if(job.confidence_label==="VERIFIED ACTIVE"){
   if(!job.last_verified_at)return "Annuncio verificato";
   const d=new Date(job.last_verified_at);
   const today=new Date();
   return d.toDateString()===today.toDateString()?"Verificato oggi":"Verificato "+d.toLocaleDateString("it-IT",{day:"2-digit",month:"short"});
 }
 return "Attività da riconfermare";
}

function sourceLabel(job){
 const source=String(job?.metadata?.public_ats||"");
 if(source==="ats_lever")return "Fonte diretta · Lever";
 if(source==="ats_greenhouse")return "Fonte diretta · Greenhouse";
 if(source==="ats_ashby")return "Fonte diretta · Ashby";
 if(source==="ats_smartrecruiters")return "Fonte diretta · SmartRecruiters";
 if(source==="ats_workable")return "Fonte diretta · Workable";
 if(source==="ats_successfactors")return "Portale ufficiale · SuccessFactors";
 return "Fonte · Annuncio aziendale";
}
function partialJobSource(job){
 const meta=job?.metadata||{};
 return !meta.source_facts&&(meta.verification==="official_search_result"||meta.verification==="aggregator_search_result"||String(job?.description||"").length<340);
}
function opportunityCard(row,isNew=false){
 const job=row.job;
 const brand=job.companies?.name||"Brand";
 const matchReasons=Array.isArray(row.reasons)?row.reasons:[];
 const matchGaps=Array.isArray(row.gaps)?row.gaps:[];
 const cvReason=matchReasons.find(r=>typeof r==="string"&&r.startsWith("Nell’annuncio e nel CV:"));
 const cvUnconfirmed=matchGaps.some(g=>typeof g==="string"&&g.startsWith("CV non confermato:"));
 const matchGap=matchGaps.find(g=>typeof g==="string"&&(g.includes("non chiariscono il livello")||g.startsWith("Il CV confermato non documenta")));
 const matchNote=matchGap?.includes("non chiariscono il livello")?matchGap:(cvReason||matchGap);
 return `<article class="jobCard cleanJobCard">
  <div class="jobMain">
   <div class="eyebrow">${esc(brand)}${isNew?'<span class="newBadge">Nuova</span>':""}</div>
   <h3>${esc(job.canonical_title)}</h3>
   <div class="jobMeta">${esc(job.city||"Località da verificare")} · ${esc(job.role_family||"Altro")}</div>
   ${(row.missingLanguages||[]).length?`<p class="jobLangNote">Requisito linguistico da verificare: ${esc(row.missingLanguages.map(l=>l.toLowerCase()).join(" e "))}.</p>`:""}
   <div class="humanBadges editorialMeta">
    <span class="matchPill">${row.incompleteDescription?"Requisiti da verificare · Annuncio ufficiale":row.exploratory?(row.outsideSelected?"Altra città · Da esplorare":row.noCv?"In linea con i tuoi interessi · Da esplorare":"Nuova per le tue scelte · compatibilità con il CV in arrivo"):row.noCv?"In linea con interessi e città · CV facoltativo":partialJobSource(job)?"Match preliminare":cvUnconfirmed?"Compatibilità CV da verificare":"Affinità stimata"}</span>
    ${row.applicationStatus==="preparing"?'<span class="jobPreparing">In preparazione</span>':""}
    <span>${esc(ageLabel(job.published_at,job.first_seen_at))}</span>
    <span>${esc(verifiedLabel(job))}</span>
    <span class="sourceMeta">${esc(sourceLabel(job))}</span>
   </div>
   ${!row.exploratory&&!row.noCv&&matchNote?`<p class="source">${esc(matchNote)}</p>`:""}
   <div class="actions editorialActions">
    ${job.primary_apply_url?`<a class="btn primary" href="${esc(job.primary_apply_url)}" target="_blank" rel="noopener">Apri posizione ↗</a>`:""}
    ${row.incompleteDescription?'':row.noCv?'<span class="source">Dossier completo disponibile dopo il caricamento di un CV</span>':`<button class="btn" type="button" data-open-dossier="${job.id}">Apri dossier</button>`}
    <button class="btn" data-applied="${job.id}">Già candidata</button>
    <button class="btn ghostDanger" data-ignore="${job.id}">Ignora</button>
   </div>
  </div>
 </article>`;
}

// Read only the fields needed to confirm current availability, without loading CVs
// or the complete dossier. The account-scoped client refuses a switched session.
async function readDossierJobState(db,jobId,letterSource=false){
 const fields="id,company_id,state,last_verified_at,canonical_title,quality_quarantine:metadata->quality_quarantine";
 const {data,error}=await db.from("jobs").select(fields+(letterSource?",description,city,primary_apply_url,companies(name)":"")).eq("id",jobId).maybeSingle();
 if(error||!data)throw new Error("Impossibile confermare lo stato dell’annuncio.");
 return data;
}
const savingApplications=new Set();
async function saveApplication(jobId,status,button){
 if(!currentUser)return;
 if(status==="preparing")return openOpportunityFolder(jobId);
 if(status!=="applied")return;
 const owner=currentUser.id,generation=privateViewGeneration,key=owner+"|"+jobId;
 const active=()=>currentUser?.id===owner&&privateViewGeneration===generation&&(!button||button.isConnected);
 const assertCurrent=()=>{if(!active())throw new Error("Sessione cambiata.")};
 if(savingApplications.has(key)||!active())return;
 savingApplications.add(key);
 if(button)button.disabled=true;
 let recorded=false;
 try{
  const db=privateAccountClient(owner,assertCurrent);
  const [job,existingRes]=await Promise.all([
    readDossierJobState(db,jobId),
    db.from("applications").select("id,status,metadata,applied_at").eq("user_id",owner).eq("job_id",jobId).maybeSingle()
  ]);
  if(!active())return;
  if(existingRes.error)throw new Error("Candidatura non disponibile.");
  const existing=existingRes.data;
  if(existing&&existing.status!=="preparing"){
   alert("Candidatura già registrata: lo stato e la data precedenti sono stati conservati.");
   if(active())await renderApplications();
   return;
  }
  if(!dossierAvailability(job).canPrepare&&!confirm("L’annuncio non risulta aperto o verificato di recente. Registra la candidatura solo se l’hai già inviata. Confermi?"))return;
  if(!active())return;
  const now=new Date().toISOString();
  const payload={user_id:owner,job_id:jobId,company_id:job.company_id,status:"applied",applied_at:now,updated_at:now,
    ...appliedPayload(now,existing?.metadata||{})};
  const result=existing
   ?await db.from("applications").update(payload).eq("id",existing.id).eq("user_id",owner).eq("status","preparing").select("id").maybeSingle()
   :await db.from("applications").insert(payload).select("id").maybeSingle();
  if(!active())return;
  if(result.error||!result.data)throw new Error("Candidatura non registrata.");
  recorded=true;
  const feedback=await db.from("user_job_feedback").insert({user_id:owner,job_id:jobId,feedback_type:"apply",details:{source:"opportunity_action"}});
  if(!active())return;
  if(feedback.error)alert("Candidatura registrata; preferenza non salvata.");
  if(active())await renderApplications();
 }catch{
  if(active())alert(recorded?"Candidatura registrata; aggiornamento successivo non riuscito.":"Impossibile confermare il salvataggio. Controlla l’agenda prima di riprovare.");
 }finally{
  savingApplications.delete(key);
  if(active()&&button)button.disabled=false;
 }
}

// «Ignora» asks why in one tap: HUNT learns from the answer (role, brand, city, level).
function ignoreJob(jobId){
 const button=document.querySelector('[data-ignore="'+jobId+'"]');
 const box=button?.closest(".actions");
 if(!box||box.querySelector(".ignoreWhy")){return saveIgnore(jobId,"")}
 box.insertAdjacentHTML("beforeend",'<div class="ignoreWhy"><span>Perché non ti interessa?</span>'+REASONS.map(([k,l])=>'<button type="button" class="btn" data-why="'+k+'">'+esc(l)+'</button>').join("")+'</div>');
 box.querySelectorAll("[data-why]").forEach(b=>b.onclick=()=>saveIgnore(jobId,b.dataset.why));
}
async function saveIgnore(jobId,reason){
 const owner=currentUser?.id;if(!owner)return;
 const {error}=await supabase.from("user_job_feedback").insert({user_id:currentUser.id,job_id:jobId,feedback_type:"hide",details:{source:"opportunity_action",...(reason?{reason}:{})}});
 if(currentUser?.id!==owner)return;
 if(error){alert(error.message);return}
 currentView="opportunities";
 await renderOpportunities();
}

async function openOpportunityFolder(jobId,push=true){
 if(!currentUser||!/^[0-9a-f-]{36}$/i.test(String(jobId||"")))return;
 const isCurrent=beginPrivateView();
 const previousJob=selectedJobId;
 if(previousJob!==jobId)selectedDossierCvId=dossierCvChoices.get(jobId)||null;
 selectedJobId=jobId;
 app.innerHTML=shell('<div class="folderLoading" role="status"><div class="eyebrow">HUNT · Dossier candidatura</div><h2>Caricamento della posizione…</h2><p>Recupero annuncio, CV, informazioni aziendali e notizie senza modificare lo stato della candidatura.</p></div>');
 try{
   await renderOpportunityFolder(jobId,isCurrent);
   if(isCurrent()&&push&&selectedJobId===jobId)history.pushState({huntFolder:jobId},"","#job="+jobId);
 }catch(error){
   if(!isCurrent())return;
   console.error("HUNT dossier load failed",error);
   selectedJobId=previousJob;
   app.innerHTML=shell(`<section class="folderLoading folderError" role="alert"><div class="eyebrow">Dossier non disponibile</div><h2>Non siamo riusciti ad aprire questa posizione</h2><p>${esc(error instanceof Error?error.message:String(error))}</p><button type="button" class="btn primary" id="retryDossier">Riprova</button><button type="button" class="btn" id="returnToOpportunities">Torna alle opportunità</button></section>`);
   bindNav();
   const retry=document.getElementById("retryDossier");if(retry)retry.onclick=()=>openOpportunityFolder(jobId,false);
   const back=document.getElementById("returnToOpportunities");if(back)back.onclick=()=>{
      history.replaceState({},"",location.pathname+location.search);
      renderOpportunities().catch(e=>{console.error("HUNT feed recovery failed",e);location.reload()});
    };
 }
}

function bindOpportunityActions(){
 document.querySelectorAll("[data-applied]").forEach(b=>b.onclick=()=>saveApplication(b.dataset.applied,"applied",b));
 document.querySelectorAll("[data-ignore]").forEach(b=>b.onclick=()=>ignoreJob(b.dataset.ignore));
}
app.addEventListener("click",event=>{
 const target=event.target.closest?.("[data-open-dossier]");
 if(!target||!app.contains(target))return;
 event.preventDefault();
 if(target.disabled)return;
 openOpportunityFolder(target.dataset.openDossier);
});
function bindNav(){
 if(publicMode){
  document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{
   if(b.dataset.view==="opportunities"){renderPublicOpportunities();return}
   publicMode=false;
   authView("Questa sezione richiede l'accesso al tuo account. Senza account puoi consultare le Opportunità.");
  });
  document.querySelectorAll("[data-public-login]").forEach(b=>b.onclick=()=>{publicMode=false;authView()});
  return;
 }
 document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{currentView=b.dataset.view;renderShell()});
}

let publicPayload=null;
// Logged-in members also see public radar offers chosen ONLY by the areas and
// cities in their saved preferences (no CV fit claimed), minus jobs already shown.
const EARLY_SENIORITY=["internship","trainee","entry_level","assistant","junior"];
function accountRadarRows(feed,payload,max=12){
 if(!payload||!feed||feed.error)return [];
 const pref=feed.pref||{};
 const profile=profileFromForm({
  roles:[...(pref.primary_role_families||[]),...(pref.secondary_role_families||[])],
  cities:pref.preferred_locations||[],relocations:pref.relocation_locations||[],
  level:EARLY_SENIORITY.includes(feed.seniority||"entry_level")?"early":"all"});
 if(!publicReady(profile))return [];
 const shown=new Set([...(feed.data||[]),...(feed.explore||[]),...(feed.exploreOutside||[])]
  .map(x=>String(x.job?.primary_apply_url||"").split("?")[0]).filter(Boolean));
 const storeFloorOk=wantsStoreFloor({},pref.primary_role_families||[]);
 return publicRecommendations(payload,{profile})
  .filter(r=>!shown.has(String(r.job.url||"").split("?")[0])&&(storeFloorOk||!isStoreFloorRole(r.job.title||r.job.canonical_title||""))
   &&allowedByPreferences(r.job,r.job.company||r.job.brand||"",pref))
  .sort((a,b)=>orderScore(b.job,b.job.company||b.job.brand||"",pref)-orderScore(a.job,a.job.company||a.job.brand||"",pref)).slice(0,max);
}
let publicMemoryPrefs=null; // Used when the browser blocks local storage.
function storageOrNull(){try{return window.localStorage}catch{return null}}
async function loadPublicPayload(){
 if(publicPayload)return publicPayload;
 const res=await fetch(PUBLIC_JOBS_URL+"?ts="+Date.now(),{cache:"no-store"});
 if(!res.ok)throw new Error("Elenco delle offerte non disponibile (HTTP "+res.status+").");
 publicPayload=await res.json();
 return publicPayload;
}
function publicPrefsForm(profile){
 const roles=PUBLIC_FAMILIES.map(r=>`<label class="choice"><input type="checkbox" name="publicRole" value="${esc(r)}" ${profile.roles.includes(r)?"checked":""}><span>${esc(r)}</span></label>`).join("");
 const tags=(items,kind)=>items.map((c,i)=>`<span class="locationTag">${esc(c)}<button type="button" data-public-remove="${kind}" data-index="${i}" aria-label="Rimuovi ${esc(c)}">×</button></span>`).join("");
 return `<form id="publicPrefs" class="card section stack">
  <div class="eyebrow">La tua ricerca · salvata solo su questo dispositivo</div>
  <h2>Cosa cerchi e dove.</h2>
  <p class="lead">Scegli una o più aree professionali e almeno una città. HUNT ordina gli annunci solo in base a queste scelte: senza CV non stima alcuna compatibilità.</p>
  <div class="choiceGrid">${roles}</div>
  <div class="grid2">
   <label><div class="eyebrow">Città in cui vuoi lavorare</div><input class="input" id="publicCity" placeholder="Es. Milano" autocomplete="off"></label>
   <label><div class="eyebrow">Città per un possibile trasferimento</div><input class="input" id="publicReloc" placeholder="Es. Parigi" autocomplete="off"></label>
  </div>
  <div class="grid2"><div id="publicCityTags" class="tagList">${tags(profile.cities,"cities")}</div><div id="publicRelocTags" class="tagList">${tags(profile.relocations,"relocations")}</div></div>
  <label><div class="eyebrow">Livello</div><select class="input" id="publicLevel">
   <option value="early" ${profile.level==="early"?"selected":""}>Inizio carriera (stage, trainee, assistant, junior)</option>
   <option value="internship" ${profile.level==="internship"?"selected":""}>Solo stage</option>
   <option value="all" ${profile.level==="all"?"selected":""}>Tutti i livelli</option></select></label>
  <div id="publicPrefsMsg"></div>
  <div class="actions"><button class="btn green" type="submit">Mostra le opportunità</button></div>
 </form>`;
}
async function renderPublicOpportunities(){
 invalidatePrivateViews();
 publicMode=true;currentView="opportunities";selectedJobId=null;
 const storage=storageOrNull();
 const prefs=publicMemoryPrefs||readPublicPrefs(storage);
 const ready=publicReady(prefs.profile);
 let payload=null,loadError=null;
 try{payload=await loadPublicPayload()}catch(e){loadError=e}
 const recs=payload&&ready?publicRecommendations(payload,prefs):[];
 const checked=payload?publicFreshness(payload.last_ats_scan_at||payload.generated_at):null;
 const showForm=!ready||publicEditing;
 const summary=ready?`${prefs.profile.roles.join(", ")} · ${prefs.profile.cities.concat(prefs.profile.relocations).join(", ")}`:"";
 app.innerHTML=shell(`<div class="opportunitiesPage">
 <div class="eyebrow">Il tuo radar · senza account</div><h1>Opportunità</h1>
 <p class="lead">Annunci recenti da fonti ufficiali dei brand, scelti in base alle aree e alle città che indichi. Apri l'annuncio originale per candidarti.</p>
 <p class="msg good">Accesso senza account: il servizio privato è momentaneamente limitato. Dossier, CV, candidature salvate e compatibilità con il CV tornano disponibili quando potrai accedere al tuo account.</p>
 ${checked?`<p class="${checked.stale?"msg bad":"locationHint"}">${esc(checked.text)}</p>`:""}
 ${!storage?'<p class="locationHint">Il browser non permette di salvare le preferenze: dovrai sceglierle di nuovo alla prossima visita.</p>':""}
 ${showForm?publicPrefsForm(prefs.profile):`<div class="feedToolbar section"><strong>${recs.length} ${recs.length===1?"posizione":"posizioni"} · ${esc(summary)}</strong><button type="button" class="btn" id="publicEdit">Modifica ricerca</button></div>`}
 ${loadError?`<div class="msg bad section">${esc(loadError.message||String(loadError))}</div>`:""}
 ${ready&&!showForm&&payload?`<section class="section stack opportunityList">${recs.length?recs.map(r=>publicCardHtml(r,esc)).join(""):'<div class="emptyState"><h3>Nessuna posizione recente con queste scelte.</h3><p>HUNT non riempie il feed con ruoli non coerenti. Prova ad aggiungere un\'area o una città, oppure a scegliere «Tutti i livelli».</p></div>'}</section>`:""}
 <p class="locationHint section">La copertura è parziale: non tutti i brand pubblicano le offerte in un formato verificabile. Una posizione può chiudere prima del controllo successivo.</p>
 </div>`);
 bindNav();
 const edit=document.getElementById("publicEdit");
 if(edit)edit.onclick=()=>{publicEditing=true;renderPublicOpportunities()};
 const form=document.getElementById("publicPrefs");
 if(!form)return;
 const draft={cities:[...prefs.profile.cities],relocations:[...prefs.profile.relocations]};
 const drawTags=()=>{
  for(const [kind,id] of [["cities","publicCityTags"],["relocations","publicRelocTags"]])
   document.getElementById(id).innerHTML=draft[kind].map((c,i)=>`<span class="locationTag">${esc(c)}<button type="button" data-public-remove="${kind}" data-index="${i}" aria-label="Rimuovi ${esc(c)}">×</button></span>`).join("");
 };
 const addFrom=(inputId,kind)=>{
  const input=document.getElementById(inputId);
  const next=profileFromForm({[kind]:[...draft[kind],input.value]})[kind];
  draft[kind]=next;input.value="";drawTags();
 };
 for(const [inputId,kind] of [["publicCity","cities"],["publicReloc","relocations"]]){
  const input=document.getElementById(inputId);
  input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();addFrom(inputId,kind)}});
  input.addEventListener("change",()=>{if(input.value.trim())addFrom(inputId,kind)});
 }
 form.addEventListener("click",e=>{
  const btn=e.target.closest("[data-public-remove]");
  if(!btn)return;
  draft[btn.dataset.publicRemove].splice(Number(btn.dataset.index),1);drawTags();
 });
 form.onsubmit=e=>{
  e.preventDefault();
  for(const [inputId,kind] of [["publicCity","cities"],["publicReloc","relocations"]])
   if(document.getElementById(inputId).value.trim())addFrom(inputId,kind);
  const roles=[...form.querySelectorAll('input[name="publicRole"]:checked')].map(x=>x.value);
  const profile=profileFromForm({roles,cities:draft.cities,relocations:draft.relocations,level:document.getElementById("publicLevel").value});
  if(!publicReady(profile)){
   document.getElementById("publicPrefsMsg").innerHTML='<div class="msg bad">Scegli almeno un\'area professionale e una città.</div>';return;
  }
  publicMemoryPrefs={...prefs,profile};
  if(storage)writePublicPrefs(storage,publicMemoryPrefs);
  publicEditing=false;
  renderPublicOpportunities();
 };
}

async function renderOpportunities(){
 if(!currentUser)return;
 const isCurrent=beginPrivateView();
 currentView="opportunities";
 selectedJobId=null;
 const owner=currentUser.id;
 const [feed,latestCheck]=await Promise.all([
   getOpportunityFeed(250,isCurrent),
   supabase.from("jobs").select("last_verified_at").not("last_verified_at","is",null)
     .order("last_verified_at",{ascending:false}).limit(1)
 ]);
 if(!isCurrent()||!feed)return;
 const latestStatus=radarFreshness(latestCheck.data?.[0]?.last_verified_at);
 const dbStale=Boolean(latestCheck.error)||latestStatus.stale;
 // The public radar is only a fallback while the database is behind.
 // Read full CVs only if there are additional relevant offers to rank.
 const {radarRows,radarPayload,radarCvRanked}=await resolveOpportunityRadar({
   dbStale,feed,isCurrent,
   loadPublicPayload,
   candidateRows:payload=>accountRadarRows(feed,payload,60),
   loadCvs:()=>supabase.from("user_cvs").select("id,name,is_default,parsed_profile").eq("user_id",owner).eq("active",true),
   rank:rankRadarWithCvs
 });
 if(!isCurrent())return;
 // When HUNT's own database is behind (e.g. right after the Supabase unlock) but the
 // public radar shown below is fresh, say so instead of a misleading red warning.
 const radarStatus=radarPayload?publicFreshness(radarPayload.last_ats_scan_at||radarPayload.generated_at):null;
 const useRadarStatus=dbStale&&radarRows.length>0&&radarStatus&&!radarStatus.stale;
 const stale=dbStale&&!useRadarStatus;
 const statusText=useRadarStatus
   ?radarStatus.text+" Le offerte del database di HUNT sono in riverifica: intanto trovi sotto quelle del radar."
   :latestCheck.error?serviceErrorMessage(latestCheck.error):latestStatus.text;
 // Capture novelty once per actual load, not on local sorting or expansion.
 const lastVisit=readLastVisit();
 const fresh=newSinceLastVisit([...(feed.data||[]),...(feed.explore||[])],lastVisit);
 const noveltyText=!lastVisit?"Ecco le posizioni scelte per te. Da domani qui vedrai cosa è arrivato dopo la tua ultima visita."
   :fresh.size?(fresh.size===1?"1 nuova posizione per te":fresh.size+" nuove posizioni per te")+" dall’ultima visita ("+lastVisitText(lastVisit)+"). Le trovi segnate come «Nuova»."
   :"Nessuna nuova posizione dall’ultima visita ("+lastVisitText(lastVisit)+"). HUNT continua a cercare per te.";
 if(!feed.error)writeLastVisit(new Date().toISOString());
 const draw=()=>{
 if(!isCurrent())return;
 const rows=[...(feed.data||[])],explore=[...(feed.explore||[])],outside=[...(feed.exploreOutside||[])];
 if(opportunitySort==="recent"){
   rows.sort((a,b)=>new Date(b.job.published_at||b.job.first_seen_at||0)-new Date(a.job.published_at||a.job.first_seen_at||0));
 }
 // «Più adatte a me» keeps the order built in getOpportunityFeed (CV, choices,
 // what HUNT learned, how new the offer is): the server score alone is almost
 // the same for every offer and used to bury the new ones.
 // Own cities first; relocation cities in their own section below.
 const homeRows=rows.filter(x=>x.placeKind!=="relocation"),moveRows=[...rows,...explore].filter(x=>x.placeKind==="relocation");
 const exploreHome=explore.filter(x=>x.placeKind!=="relocation");
 const moveCities=[...new Set((feed.pref?.relocation_locations||[]).map(String))];
 const homeCityNames=(feed.pref?.preferred_locations||[]).map(String);
 const moveSection=moveRows.length?'<section class="section relocationSection"><div class="relocationHead"><div><div class="eyebrow">Città per un trasferimento</div><h2>'+esc(moveCities.join(" · ")||"Altre città scelte")+'</h2>'+
   '<p class="lead">Posizioni adatte a te nelle città dove hai detto che ti trasferiresti. Sono separate dalle tue città principali'+(homeCityNames.length?" ("+esc(homeCityNames.join(", "))+")":"")+'.</p></div><span class="relocationCount">'+moveRows.length+'</span></div>'+
   '<div class="stack opportunityList">'+moveRows.slice(0,relocationExpanded?moveRows.length:6).map(x=>opportunityCard(x,fresh.has(String(x.job.id)))).join("")+'</div>'+
   (moveRows.length>6&&!relocationExpanded?'<button type="button" class="relocationMore" id="relocationMore">Mostra tutte le '+moveRows.length+' posizioni ↓</button>':"")+'</section>':"";
 // Offers published (or first seen) in the last 3 days get their own block on
 // top (user, 16/12/2026: «non vedo niente di nuovo»); the rest follow.
 const homeListHtml=(list,freshIds)=>{
   const card=x=>opportunityCard(x,freshIds.has(String(x.job.id)));
   if(opportunitySort==="recent")return list.map(card).join("");
   const recent=list.filter(x=>freshnessBoost(x.job)>=2),rest=list.filter(x=>freshnessBoost(x.job)<2);
   if(!recent.length)return list.map(card).join("");
   return '<h3 class="feedGroupHead">Arrivate negli ultimi 3 giorni <span>'+recent.length+'</span></h3>'+recent.map(card).join("")+
     (rest.length?'<h3 class="feedGroupHead">Le altre posizioni <span>'+rest.length+'</span></h3>'+rest.map(card).join(""):"");
 };
 app.innerHTML=shell(`<div class="opportunitiesPage">
 <div class="eyebrow">Il tuo radar</div><h1>Opportunità</h1>
 <p class="lead">HUNT cerca posizioni recenti e verificabili nelle aree professionali e nelle città che hai scelto.</p>
 <p class="${stale?"msg bad":"locationHint"}">${esc(statusText)}</p>
 ${feed.error?"":'<div class="noveltyStrip'+(fresh.size?" has-new":"")+'"><strong>'+(fresh.size?"Novità":"Il tuo radar")+'</strong><span>'+esc(noveltyText)+'</span></div>'}
 ${feed.noCv?'<p class="locationHint">Non hai ancora caricato un CV? Puoi comunque esplorare annunci reali per interessi, livello e località. HUNT non attribuisce compatibilità con esperienze che non conosce. Potrai aggiungere il CV dal Profilo.</p>':""}
  <button type="button" class="outreachJump" data-view="outreach">Scopri i brand da contattare <span aria-hidden="true">↗</span></button>
 <div class="feedToolbar section">
   <strong>${homeRows.length+exploreHome.length} ${feed.noCv?"posizioni nelle città selezionate":"posizioni"+(homeCityNames.length?" a "+esc(homeCityNames.join(", ")):"")}</strong>
   <label class="sortControl"><span>Ordina per</span>
     <select id="opportunitySort">
       <option value="priority" ${opportunitySort==="priority"?"selected":""}>Più adatte a me</option>
       <option value="recent" ${opportunitySort==="recent"?"selected":""}>Più recenti</option>
     </select>
   </label>
 </div>
 <section class="section stack opportunityList">${feed.error?`<div class="msg bad">${esc(serviceErrorMessage(feed.error))}</div>`:(homeRows.length+exploreHome.length?homeListHtml(homeRows.concat(exploreHome),fresh):`<div class="emptyState"><h3>Nessun abbinamento personalizzato nelle tue città al momento.</h3><p>${radarRows.length?"Puoi comunque consultare le offerte dalle fonti ufficiali qui sotto. ":""}Puoi rivedere i settori e le attività escluse nel Profilo o esplorare altre località.</p><button class="btn" type="button" data-view="profile">Rivedi il profilo</button></div>`)}</section> ${moveSection}${outside.length?'<section class="section"><div class="eyebrow">Una ricerca più ampia</div><h2>Altre città, stessa area professionale</h2><p class="lead">Questi annunci sono reali, ma si trovano fuori dalle città che hai scelto: sono solo da esplorare, non consigli personali.</p><div class="stack opportunityList">'+outside.map(x=>opportunityCard(x)).join("")+'</div></section>':""}${radarRows.length?'<section class="section accountRadar"><div class="eyebrow">Dalle fonti ufficiali del radar</div><h2>Altre offerte per le tue aree e città</h2><p class="lead">'+(radarCvRanked?'Annunci pubblici dei siti carriere ufficiali, scelti in base alle aree e alle città del tuo profilo e messi in ordine confrontandoli con i tuoi CV: prima quelli collegati alle tue esperienze. Non hanno ancora un dossier né una percentuale di compatibilità: apri l\'annuncio originale per candidarti.':'Annunci pubblici dei siti carriere ufficiali, scelti solo in base alle aree e alle città del tuo profilo. Carica un CV dal Profilo per metterli in ordine in base alle tue esperienze. Apri l\'annuncio originale per candidarti.')+'</p><div class="stack opportunityList">'+radarRows.map(r=>publicCardHtml(r,esc)).join("")+'</div></section>':""}</div>`);
 bindNav();bindOpportunityActions();
 const more=document.getElementById("relocationMore");
 if(more)more.onclick=()=>{
   if(!isCurrent()||!more.isConnected)return;
   relocationExpanded=true;
   draw();
 };
 const sort=document.getElementById("opportunitySort");
 if(sort)sort.onchange=()=>{
   if(!isCurrent()||!sort.isConnected)return;
   opportunitySort=sort.value;
   draw();
   document.getElementById("opportunitySort")?.focus({preventScroll:true});
 };
 };
 draw();
}

function interestPhrase(personalization){
 const map={
   product_assortment:"prodotto e assortimento",
   numbers_performance:"numeri, KPI e performance",
   retail_market:"clienti, negozi e mercato",
   product_development:"sviluppo prodotto",
   commercial_relationships:"commerciale e relazioni",
   organization_operations:"organizzazione e processi",
   brand_communication:"brand e comunicazione",
   creative:"creatività e contenuti"
 };
 return (personalization?.interest_areas||[]).map(x=>map[x]).filter(Boolean).slice(0,3);
}

function fitSummary(row){
 const reasons=Array.isArray(row.reasons)?row.reasons:[];
 const family=row.job.role_family||"questa area";
 const strong=reasons.filter(x=>!/città|milano|livello|stage coerente/i.test(x));
 const detail=strong.filter(x=>!x.startsWith("Target professionale diretto:")&&!/ruolo adiacente/i.test(x));
 let opener="";
 if(strong.some(x=>x.startsWith("Target professionale diretto:"))){
   opener=`È un ruolo ${family} che rientra direttamente nelle aree che hai scelto come obiettivo.`;
 }else if(strong.some(x=>/ruolo adiacente/i.test(x))){
   opener=`Non è il tuo target principale, ma è abbastanza vicino alle aree che hai scelto da meritare attenzione.`;
 }else{
   opener=`HUNT ha trovato una coerenza concreta tra questa posizione e il tuo radar professionale.`;
 }
 const body=detail.slice(0,2).map(x=>x.replace(/^La vacancy /i,"La posizione ").replace(/^Il lavoro /i,"Il ruolo ")).join(" ");
 return [opener,body].filter(Boolean).join(" ");
}

function hasParsedCv(row){return (row.cvs||[]).some(cv=>String(cv.parsed_profile?.raw_text||"").length>=80)}
function verifiedCv(cv){const p=cv?.parsed_profile||{};return Boolean(p.profile_confirmed_by_user||p.profile_verified_from_user_history)}
function readableCv(cv){return verifiedCv(cv)||String(cv?.parsed_profile?.raw_text||"").length>=80}
function profileForAssessment(cv){
 const p=cv?.parsed_profile||{};
 return p.raw_text&&!p.draft_profile?.extracted_chars?{...p,draft_profile:interpretCvText(p.raw_text)}:p;
}
function chooseCv(row){
 const cvs=(row.cvs||[]).filter(readableCv);
 const userChoice=(row.cvs||[]).find(cv=>cv.id===selectedDossierCvId);
 if(userChoice)return userChoice;
 return chooseRelevantCv(cvs.length?cvs:row.cvs,row.job,row.dossier?.recommended_cv_id)||null;
}
// Cover letter state for the dossier: the saved letter if any, else the button
// (or the honest reason why HUNT cannot write one yet).
function letterSavedAt(iso){const d=new Date(iso||"");return Number.isNaN(d.getTime())?"":d.toLocaleDateString("it-IT",{day:"numeric",month:"long"})+" alle "+d.toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"})}
function letterState(row,cv){
 const availability=dossierAvailability(row.job);
 const saved=row.dossier?.ready_to_send_message;
 const from=row.dossier?.generated_from||{};
 if(saved)return {text:saved,subject:row.dossier.ready_to_send_subject||"",savedAt:letterSavedAt(from.letter_saved_at||row.dossier.updated_at),edited:Boolean(from.user_edited),evidence:from.letter_evidence||[],notice:[letterSourceNotice(from,cv,row.job),!availability.canPrepare?availability.message:""].filter(Boolean).join(" "),canGenerate:availability.canPrepare&&Boolean(verifiedCv(cv)&&String(row.job?.description||"").trim().length>=250)};
 if(!availability.canPrepare)return {reason:availability.message,canGenerate:false};
 if(!cv)return {reason:"Carica un CV dal Profilo: la lettera nasce dalle tue esperienze reali.",canGenerate:false};
 if(!verifiedCv(cv))return {reason:"Conferma prima esperienze e progetti di questo CV nel Profilo (pulsante «Verifica i dati del CV» qui a fianco): HUNT non scrive competenze non verificate.",canGenerate:false};
 if(String(row.job?.description||"").trim().length<250)return {reason:"L’annuncio disponibile è troppo breve per preparare una lettera specifica. Consulta il sito ufficiale.",canGenerate:false};
 return {canGenerate:true};
}
function bindLetter(row,cv,isCurrent){
 const owner=currentUser?.id,email=currentUser?.email||"";
 if(!owner||!isCurrent())return;
 const box=document.getElementById("huntLetter");
 if(!box)return;
 const active=()=>isCurrent()&&currentUser?.id===owner&&box.isConnected&&selectedJobId===row.job.id;
 const redraw=state=>{if(!active())return false;box.outerHTML=letterSection(state);bindLetter(row,cv,isCurrent);return true};
 const write=async()=>{
   if(!active())return;
   const control=gen||again;
   if(control?.disabled)return;
   if(control)control.disabled=true;
   const originalText=area?.value,originalSubject=subject?.value;
   try{
   const assertCurrent=()=>{if(!active())throw new Error("Sessione cambiata.")};
   const db=privateAccountClient(owner,assertCurrent);
   const fresh=await readDossierJobState(db,row.job.id,true);
   if(!active())return;
   const sourceChanged=letterVacancyChanged(row.job,fresh);
   row.job.state=fresh.state;
   row.job.last_verified_at=fresh.last_verified_at;
   // Keep the opened source immutable: a previous generated draft must retain
   // the original fingerprint even if the title changes before it is saved.
   row.job.metadata={...row.job.metadata,quality_quarantine:fresh.quality_quarantine??fresh.metadata?.quality_quarantine??null};
   const availability=dossierAvailability({...row.job,canonical_title:fresh.canonical_title});
   if(!availability.canPrepare){
     const label=document.getElementById("dossierAvailabilityLabel"),notice=document.getElementById("dossierAvailabilityNotice");
     if(label)label.textContent=availability.label;
     if(notice){notice.textContent=availability.message;notice.hidden=false}
     const hero=document.getElementById("dossierHeroLabel"),jump=document.getElementById("jumpToCv");
     if(hero)hero.textContent="Dossier storico";
     if(jump)jump.textContent="Consulta il dossier ↓";
     const applied=document.querySelector(".folderHero [data-applied]"),ignore=document.querySelector(".folderHero [data-ignore]"),source=document.querySelector(".hwOpenSource");
     if(applied)applied.textContent="Registra candidatura già inviata";
     if(ignore)ignore.remove();
     if(source)source.textContent="Controlla la fonte originale ↗";
     const sourceNote=document.querySelector(".hwSource span"),fit=document.querySelector(".hwRoleFit p");
     if(sourceNote)sourceNote.textContent="Dal testo acquisito in precedenza: disponibilità della posizione non confermata";
     if(fit)fit.textContent="Analisi conservata per consultazione; lo stato della posizione non è confermato come aperto.";
     if(control)control.remove();
     if(area&&status)status.textContent=availability.message;
     else redraw({reason:availability.message,canGenerate:false});
     return;
   }
   if(sourceChanged){
     const message="L’annuncio è cambiato. Riapri il dossier per aggiornare i dati prima di generare una lettera.";
     if(control)control.remove();
     if(area&&status)status.textContent=message;
     else redraw({reason:message,canGenerate:false});
     return;
   }
   // Check only the chosen CV revision; never retrieve the full CV again here.
   const cvRes=cv?.id?await db.from("user_cvs").select("id,updated_at,active").eq("id",cv.id).eq("user_id",owner).eq("active",true).maybeSingle():{data:null};
   if(!active())return;
   if(cvRes.error)throw new Error("Impossibile confermare la versione del CV.");
   if(letterCvChanged(cv,cvRes.data)){
     const message="Il CV è stato aggiornato o non è più disponibile. Riapri il dossier prima di generare una lettera.";
     if(control)control.remove();
     if(area&&status)status.textContent=message;
     else redraw({reason:message,canGenerate:false});
     return;
   }
   const [personRes,careerRes]=await Promise.all([
     db.from("profiles").select("display_name").eq("user_id",owner).maybeSingle(),
     db.from("career_preferences").select("preferences").eq("user_id",owner).maybeSingle()
   ]);
   if(!active())return;
   if(personRes.error||careerRes.error)throw new Error("Dati del profilo non disponibili.");
   const name=personRes.data?.display_name||"",career=careerRes.data;
   // Recent company news (official signals and press) for the opening of the letter.
   const news=[...(row.signals||[]).map(x=>({title:x.title,summary:x.summary,source:x.source_name||"",url:x.source_url,date:x.published_at})),
     ...(row.brandMedia||[]).map(x=>({title:x.title,summary:x.summary,source:x.evidence?.original_publisher||x.world_news_sources?.publisher||"",url:x.url,date:x.published_at}))];
   // Languages declared in «Conosciamoci» count even when the CV does not list them.
   const cvWithLanguages=cv?{...cv,parsed_profile:withDeclaredLanguages(withCvGaps(cv.parsed_profile||{}),career||{})}:cv;
   const r=prepareCoverLetter({job:row.job,cv:cvWithLanguages,name,news,availability:availabilitySentence(career||{}),email});
   if(!active())return;
   if(area&&(area.value!==originalText||subject?.value!==originalSubject)){if(status)status.textContent="Le tue modifiche non sono state sostituite.";return}
   if(r.reason){if(area&&status){status.textContent=r.reason;return}redraw({reason:r.reason,canGenerate:false});return}
   if(redraw({text:r.text,subject:r.subject,evidence:r.evidence,notice:r.notice||"",canGenerate:true})){
     const nextArea=document.getElementById("letterText");if(nextArea){nextArea.dataset.generated=r.text;nextArea.dataset.generatedEvidence=JSON.stringify(r.evidence||[])}
   }
   }catch{
     if(active()){if(status)status.textContent="Generazione non riuscita. Riprova.";else redraw({reason:"Generazione non riuscita. Riprova.",canGenerate:true})}
   }finally{if(active()&&control)control.disabled=false}
 };
 const gen=document.getElementById("letterGenerate");
 if(gen)gen.onclick=write;
 const again=document.getElementById("letterRegenerate");
 if(again)again.onclick=()=>{if(active()&&confirm("Generare una nuova versione della lettera da CV, annuncio e notizie dell’azienda? Il testo qui sotto verrà sostituito; quello già salvato resta finché non premi «Salva»."))write()};
 const area=document.getElementById("letterText"),subject=document.getElementById("letterSubject"),status=document.getElementById("letterStatus");
 const dirty=()=>{if(active()&&status)status.textContent="Modifiche non salvate"};
 if(area)area.oninput=dirty;
 if(subject)subject.oninput=dirty;
 // Word document with the layout the user chose (Calibri 11, name 16 bold, 1-inch margins).
 const word=document.getElementById("letterWord");
 if(word)word.onclick=async()=>{
   if(!active()||word.disabled)return;
   const text=String(area?.value||"").trim();
   if(!text){if(status)status.textContent="La lettera è vuota";return}
   word.disabled=true;
   try{
   const {letterDocx}=await import("./docx-letter.mjs?v=20261215-2");
   if(!active())return;
   const personRes=await supabase.from("profiles").select("display_name").eq("user_id",owner).maybeSingle();
   if(!active())return;
   if(personRes.error)throw new Error("Profilo non disponibile.");
   const person=personRes.data?.display_name||"";
   const company=String(row.job?.companies?.name||"").trim();
   const file=((/^Dear\b/m.test(text)?"Cover letter ":"Lettera di presentazione ")+company+" "+(person.split(/\s+/).slice(-1)[0]||"")).replace(/[\\/:*?"<>|]+/g," ").replace(/\s+/g," ").trim()+".docx";
   const blob=new Blob([letterDocx(text,person)],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
   const link=document.createElement("a");link.href=URL.createObjectURL(blob);link.download=file;document.body.appendChild(link);link.click();
   setTimeout(()=>{URL.revokeObjectURL(link.href);link.remove()},1000);
   if(status)status.textContent="Scaricata: "+file;
   }catch{if(active()&&status)status.textContent="Download non riuscito. Riprova."}
   finally{if(active())word.disabled=false}
 };
 const copy=document.getElementById("letterCopy");
 if(copy)copy.onclick=async()=>{
   if(!active())return;
   try{await navigator.clipboard.writeText((subject?.value?subject.value+"\n\n":"")+(area?.value||""));if(active()&&status)status.textContent="Copiata negli appunti"}
   catch{if(active()&&status)status.textContent="Copia non riuscita: seleziona il testo e copialo a mano"}
 };
 const save=document.getElementById("letterSave");
 if(save)save.onclick=async()=>{
   if(!active()||save.disabled)return;
   const text=String(area?.value||"").trim(),subjectText=String(subject?.value||"").trim();
   if(!text){if(status)status.textContent="La lettera è vuota";return}
   save.disabled=true;if(status)status.textContent="Salvataggio…";
   try{
     const now=new Date().toISOString();
     const from=saveLetterMetadata({previous:row.dossier?.generated_from,cv,job:row.job,text,now,generatedText:area?.dataset.generated||null,generatedEvidence:area?.dataset.generatedEvidence?JSON.parse(area.dataset.generatedEvidence):null});
     const {error}=await supabase.from("user_job_dossiers").upsert({user_id:owner,job_id:row.job.id,recommended_cv_id:row.dossier?.recommended_cv_id||cv?.id||null,
       ready_to_send_subject:subjectText||null,ready_to_send_message:text,generated_from:from,updated_at:now},{onConflict:"user_id,job_id"});
     if(!active())return;
     if(error){if(status)status.textContent="Non salvata: "+error.message;return}
     row.dossier={...(row.dossier||{}),ready_to_send_message:text,ready_to_send_subject:subjectText,generated_from:from,updated_at:now};
     const changed=String(area?.value||"").trim()!==text||String(subject?.value||"").trim()!==subjectText;
     if(status)status.textContent=changed?"Versione precedente salvata · modifiche non salvate":"Salvata il "+letterSavedAt(now)+(from.user_edited?" · con le tue modifiche":"");
   }catch{if(active()&&status)status.textContent="Salvataggio non riuscito. Riprova."}
   finally{if(active())save.disabled=false}
 };
}
async function requestDossier(jobId,language="en",cvId=null,forceRegenerate=false){
 const body={job_id:jobId,language,force_regenerate:forceRegenerate};
 if(cvId)body.cv_id=cvId;
 const {data,error}=await supabase.functions.invoke("hunt-application-dossier",{body});
 if(error){
   let message=error.message||"Impossibile generare il dossier.";
   try{if(error.context?.json){const detail=await error.context.json();message=detail.error||message}}catch{}
   throw new Error(message);
 }
 if(data?.error)throw new Error(data.error);
 return data;
}
async function downloadPrivateCv(cvId){
 const {data:entry,error:infoError}=await supabase.from("user_cvs").select("name,storage_path").eq("user_id",currentUser.id).eq("id",cvId).eq("active",true).maybeSingle();
 if(infoError||!entry)throw new Error("CV non disponibile.");
 const {data:blob,error}=await supabase.storage.from("cvs").download(entry.storage_path);
 if(error||!blob)throw new Error(error?.message||"Impossibile aprire il file privato.");
 const url=URL.createObjectURL(blob);
 const a=document.createElement("a");
 const ext=entry.storage_path?.split(".").pop()||"pdf";
 a.href=url;a.download=(entry.name||"CV").replace(/\.[^.]+$/,"")+"."+ext;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function likelyInterviewQuestions(row){
 const brand=row.job.companies?.name||"l'azienda";
 const role=row.job.role_family||"il ruolo";
 const out=[`Perché ${brand} e perché questo ruolo?`];
 if(/Merchandising|Planning|Buying|E-commerce/.test(role))out.push("Raccontami una situazione in cui hai usato dati, KPI o insight sul prodotto per prendere una decisione.");
 else out.push("Quale tua esperienza o progetto ti prepara meglio a questo ruolo?");
 out.push("Cosa vorresti imparare nei primi mesi e come pensi di poter contribuire?");
 return out;
}

function jobTextEvidence(description){
 const original=String(description||"").replace(/<[^>]+>/g," ").replace(/[•·▪]/g,"\n").replace(/\r/g,"\n");
 // Prefer the genuine job section over employer-history and marketing paragraphs.
 const marker=original.search(/\b(descrizione del ruolo|responsabilit[aà]|your responsibilities|key responsibilities|your mission|what you will do|about the role|the opportunity|job description|mansioni principali)\b/i);
 const relevant=marker>=0?original.slice(marker):original;
 const separated=relevant
   .replace(/(Good interpersonal and communication skills|Passion for fashion and luxury trends|Excellent Excel and PowerPoint proficiency|What benefits do we offer|Proficiency in English is required|Involvement in curricular university activities)/gi,"\n$1")
   .replace(/(Key Accountabilities|What are the basics|What will you learn with us|Qualifications|Attività e responsabilità|Requisiti richiesti)/gi,"\n$1\n");
 const sentences=separated.split(/\n+|(?<=[.!?])\s+(?=[A-ZÀ-Ü])/)
   .map(x=>x.replace(/\s+/g," ").trim())
   .filter(x=>x.length>=30&&x.length<=750&&
     !/^(about us|about the company|equal opportunity|who we are|privacy|cookie policy)/i.test(x));
 const isBrandHistory=x=>/(founded in|founded by|pioneer of|headquartered in|in 20\d\d.*(created|became|changed)|\bemployees\b|operat(?:es|ing) in \d+ countries|billion (?:euros|dollars)|azienda fondata nel|fatturato del gruppo)/i.test(x);
 const tasks=sentences.filter(x=>!isBrandHistory(x)&&!/^(the opportunity to learn|what will you learn|what are the basics|qualifications|key accountabilities|what benefits)/i.test(x)&&/support|coordinate|responsibilit|manage|monitor|analys|plan|merchandis|buying|purchase|assort|stock|allocation|report|collection|product|vendit|acquist|gestione|pianific|analisi|assortimento|negozi|retail/i.test(x)).slice(0,15);
 const requirements=sentences.filter(x=>!isBrandHistory(x)&&/\b(required|requirement|must|minimum|at least|years? of experience|proficient|fluent|excel|degree|preferred|conoscenza|requisiti|esperienza|laurea|lingua|padronanza|necessari|essenziale)\b/i.test(x)).slice(0,15);
 const clip=x=>x.length>290?x.slice(0,287).trim()+"…":x;
 return {tasks:tasks.map(clip),requirements:requirements.map(clip),hasDetails:original.length>=150};
}

function evidenceItSummary(text,type="task"){
 const t=String(text||"").toLowerCase();
 const hits=[];
 const add=(test,label)=>{if(test.test(t)&&!hits.includes(label))hits.push(label)};
 if(type==="requirement"){
   if(/\b(english|inglese)\b/i.test(t)){
     if(/\b(c1|cefr c1|qcer c1)\b/i.test(t))hits.push("Inglese C1 richiesto");
     else hits.push("Conoscenza dell'inglese richiesta");
   }
   add(/\b(excel|spreadsheet|fogli di calcolo)\b/i,"Competenze Excel richieste");
   add(/\b(powerpoint|power point|presentation software)\b/i,"Conoscenza di PowerPoint richiesta");
   add(/\b(interpersonal|communication skills|capacità comunicative)\b/i,"Capacità comunicative e relazionali");
   add(/(?:1\s*[-–]\s*2|one\s+to\s+two)\s+years?['’]?\s*(?:of\s+)?experience/i,"1–2 anni di esperienza professionale pertinente richiesti");
   add(/strong numerical capability|numerical skills|capacità numeriche/i,"Solide capacità numeriche");
   add(/analytical skills|analytical capability|capacità analitiche/i,"Capacità di analisi dei dati");
   add(/commercial mindset|commercially minded|orientamento commerciale/i,"Orientamento commerciale");
   add(/stakeholders|cross.function|collaborative relationships|teamwork/i,"Collaborazione con stakeholder di diverse funzioni");
   add(/translate (?:analytical )?(?:findings|data|information).*?(?:insights|commercial)|interpret data/i,"Tradurre dati e analisi in indicazioni commerciali");
   add(/takes ownership|shows initiative|proactiv|initiative/i,"Iniziativa e autonomia nel lavoro");
   add(/attention to detail|accuracy|precisione/i,"Precisione e attenzione ai dettagli");
   add(/manage priorities|tight deadlines|scadenze/i,"Gestione delle priorità e delle scadenze");
   add(/develop their planning expertise|take on increasing responsibility/i,"Motivazione a sviluppare competenze di planning");

   add(/\b(curricular|university activit|universitar|volunteer)\b/i,"Partecipazione ad attività universitarie o di volontariato");
   add(/\b(fashion and luxury|luxury trends|passion for fashion)\b/i,"Interesse per moda e lusso");
   const years=t.match(/\b(\d{1,2})\s*\+?\s*(?:years?|anni)\s+(?:of\s+)?experience\b/i);
   if(years)hits.push("Almeno "+years[1]+" anni di esperienza richiesti");
   add(/\b(french|français|francese)\b/i,"Conoscenza della lingua francese");
   if(/\b(master'?s?\s+degree|master of|laurea magistrale)\b/i.test(t)){
     if(/econom|finance|business/i.test(t))hits.push("Laurea magistrale in Economia o disciplina affine richiesta");
     else hits.push("Laurea magistrale richiesta");
   }else if(/\b(degree|bachelor|laurea)\b/i.test(t))hits.push("Titolo di studio richiesto");
   return hits;
 }
 if(/(collection|collezion)/i.test(t)&&/(creat|structur|present|ciclo|lifecycle|life of the product)/i.test(t))
   hits.push("Seguire le fasi di sviluppo e presentazione della collezione");
 add(/\b(sales data|sales report|sell-through|monitoring of sales|analisi vendite|vendite e performance|sales performance)\b/i,"Analizzare dati di vendita e andamento del prodotto");
 add(/\b(assortment|assortimento|product mix|gamma prodotti|merchandising mix)\b/i,"Contribuire alle attività di assortimento e mix di prodotto");
 add(/\b(budget|forecasting|planning|pianificazion)\b/i,"Supportare pianificazione e monitoraggio dei budget");
 add(/\b(stock|allocation|inventory|giacenz)\b/i,"Monitorare stock e allocazione dei prodotti");
 add(/\b(wholesale|order processing|order management|sales campaign|inserimento ordini)\b/i,"Supportare gestione ordini e attività commerciali");
 add(/\b(retail performance|retail network|store operations|rete di negozi)\b/i,"Supportare attività della rete retail");
 add(/\b(competitor|market analysis|benchmark)\b/i,"Analizzare mercato e concorrenti");
 if(!hits.length&&/\b(merchandis|ready to wear|men ready to wear)\b/i.test(t))
   hits.push("Conoscere i metodi di lavoro del merchandising"+(/men ready to wear/i.test(t)?" con focus sull'abbigliamento uomo":""));
 if(!hits.length&&/\b(product development|product lifecycle|fine vita|end of life)\b/i.test(t))
   hits.push("Seguire le attività di prodotto durante il suo ciclo di vita");
 return hits;
}
function italianEvidenceFromJob(description,evidence){
 const tasks=new Set();
 const requirements=new Set();
 // Only derive Italian descriptions from explicit words found in the original vacancy.
 for(const item of evidence.tasks){for(const hit of evidenceItSummary(item,"task"))tasks.add(hit)}
 for(const item of evidence.requirements){for(const hit of evidenceItSummary(item,"requirement"))requirements.add(hit)}
 // Some requirements run together in the original source and are not split into sentences.
 const full=String(description||"");
 for(const hit of evidenceItSummary(full,"requirement"))requirements.add(hit);
 return {tasks:[...tasks].slice(0,20),requirements:[...requirements].slice(0,24)};
}

function documentedRequirement(item,profile){
 const t=String(item||"").toLowerCase(),p=profile||{};
 const tools=(Array.isArray(p.tools)?p.tools:[]).join(" ").toLowerCase();
 const education=(Array.isArray(p.education)?p.education:[]).map(x=>String(x.program||"")+" "+String(x.school||"")).join(" ").toLowerCase();
 const languages=(Array.isArray(p.languages)?p.languages:[]).join(" ").toLowerCase();
 if(/excel/.test(t)&&!(/powerpoint|power point/.test(t))&&/excel/.test(tools))return true;
 if(/powerpoint|power point/.test(t)&&!(/excel/.test(t))&&/powerpoint|power point/.test(tools))return true;
 if(/c1|cefr c1|qcer c1/.test(t))return /english\s*c1|inglese\s*c1/.test(languages);
 if(/laurea magistrale in economia|master.s degree in economics/.test(t))return /(?:master|magistrale|msc).{0,35}(?:econom|business)/.test(education);
 return false;
}

// All vacancy parsers must expose the same shape. The Italian evidence parser
// returns "tasks" whereas the official bilingual source uses "duties".
// Never let a missing source section make the whole application folder crash.
function normalizeVacancyFacts(facts){
 const input=facts&&typeof facts==="object"?facts:{};
 const duties=Array.isArray(input.duties)?input.duties:Array.isArray(input.tasks)?input.tasks:[];
 const requirements=Array.isArray(input.requirements)?input.requirements:[];
 return {
   duties:duties.filter(v=>typeof v==="string"&&v.trim()).map(v=>v.trim()),
   requirements:requirements.filter(v=>typeof v==="string"&&v.trim()).map(v=>v.trim())
 };
}

function expandedDuties(duties){
 if(!Array.isArray(duties)||duties.length<=5)return "";
 return '<details class="luxMoreDuties"><summary>Mostra tutte le '+duties.length+' responsabilità <span>+'+(duties.length-5)+' altre</span></summary>'+
   '<ol class="luxDutyList" start="6">'+duties.slice(5).map((t,i)=>'<li><span class="luxDutyOrdinal">'+String(i+6).padStart(2,"0")+'</span>'+esc(t)+'</li>').join("")+'</ol></details>';
}

async function renderOpportunityFolder(jobId,isCurrent=beginPrivateView()){
 if(!currentUser||!isCurrent())return;
 const owner=currentUser.id;
 selectedJobId=jobId;
 const preferredLocale="it";
 const row=await getOpportunityDetail(jobId,isCurrent);
 if(!isCurrent())return;
 if(!row)throw new Error("Dossier non disponibile per questa posizione.");
 const savedCv=(row.cvs||[]).find(x=>x.id===row.dossier?.recommended_cv_id);
 const lastCvUpdate=row.dossier?.generated_from?.cv_updated_at;
 const dossierStale=Boolean(lastCvUpdate&&savedCv?.updated_at&&new Date(savedCv.updated_at)>new Date(lastCvUpdate));
 const modelStale=Boolean(row.dossier?.model_version!=="evidence_dossier_v11");
 const languageStale=Boolean(row.dossier?.generated_from?.language!==preferredLocale&&!row.dossier?.generated_from?.user_edited);
 // The cover-letter feature is paused: viewing a job never regenerates or overwrites a letter.
 if(selectedJobId!==jobId)return;
 const job=row.job;
 const availability=dossierAvailability(job);
 const brand=job.companies?.name||"Brand";
 const companyName=String(brand).trim();
 const evidence=jobTextEvidence(job.description);
 const actualFacts=job.metadata?.source_facts;
 const reviewedOfficial=actualFacts?.verification==="official_page_reviewed_2026_11_09";
 const aiQuoteChecked=actualFacts?.verification==="ai_source_quote_checked";
 const haveVerifiedSections=(reviewedOfficial||aiQuoteChecked)
   &&Array.isArray(actualFacts?.sections?.en?.duties)
   &&Array.isArray(actualFacts?.sections?.it?.duties);
 const bilingualFacts=haveVerifiedSections?actualFacts.sections:null;
 const summaryOnly=!haveVerifiedSections&&(String(job.description||"").length<340||job.metadata?.verification==="official_search_result");
 const factLists={
   it:normalizeVacancyFacts(haveVerifiedSections?bilingualFacts.it:italianEvidenceFromJob(job.description,evidence)),
   en:normalizeVacancyFacts(haveVerifiedSections?bilingualFacts.en:{duties:evidence.tasks,requirements:evidence.requirements})
 };
 // A source excerpt is not a translation; do not show English tasks in the Italian view.
 const dossierLang="it";

 const appStatus=row.application?.status||null;
 const cv=chooseCv(row);
 const selectedCv=cv;
 const evidencedProfile=profileForAssessment(selectedCv);
 const alternatives=(row.cvs||[]).filter(x=>x.id!==selectedCv?.id);
 const cvChecklistIt=checkRequirements(factLists.it.requirements,evidencedProfile,{alternatives});
 const cvChecklistEn=checkRequirements(factLists.en.requirements,evidencedProfile,{alternatives});
 const keyRequirements=prioritizeRequirements(factLists.it.requirements,4).map(x=>({...x,match:compareKeyRequirement(x,cvChecklistIt[x.sourceIndex],evidencedProfile)}));
 const assessmentIt=assessDossier(job,evidencedProfile,factLists.it.duties,cvChecklistIt,summaryOnly,"it");
 const assessmentEn=assessDossier(job,evidencedProfile,factLists.en.duties,cvChecklistEn,summaryOnly,"en");
 const cvAssessment=dossierLang==="it"?assessmentIt:assessmentEn;
 const fit=row.dossier?.model_version==="evidence_dossier_v11"&&row.dossier?.recommended_cv_id===selectedCv?.id&&row.dossier?.why_you?row.dossier.why_you:"L’analisi specifica dell’annuncio non è ancora aggiornata. Verifica i requisiti prima di dare priorità a questa candidatura.";
 const focusItems=Array.isArray(row.dossier?.generated_from?.duty_focus)?row.dossier.generated_from.duty_focus:[];
 const topDuty=focusItems[0]?.[1]||"";
 const smartQuestion=row.dossier?.generated_from?.interview_question||"";
 const opportunityValue=row.dossier?.generated_from?.opportunity_cost||"";
 const cvReady=hasParsedCv(row);
 const dossierEvidence=Array.isArray(row.dossier?.what_to_emphasize)?row.dossier.what_to_emphasize:[];
 const dossierGaps=Array.isArray(row.dossier?.gaps)?row.dossier.gaps:[];
 const dossierCvId=cv?.id||row.dossier?.recommended_cv_id||"";
 const dossierCvOptions=(row.cvs||[]).map((x,index)=>`<option value="${esc(x.id)}" ${x.id===(selectedCv?.id||"")?"selected":""}>${index+1}. ${esc(x.name||"CV")}${x.is_default?" · principale":""}${verifiedCv(x)?" · confermato":readableCv(x)?" · da confermare":" · da leggere"}</option>`).join("");
 const repostCount=(row.reposts||[]).length;
 const firstSeen=job.published_at?new Date(job.published_at):null;
 const repostSummary=repostCount
   ? `Questa posizione è ricomparsa ${repostCount} volt${repostCount===1?"a":"e"} dopo la prima pubblicazione. HUNT continua a considerare come riferimento la data originale (${firstSeen?firstSeen.toLocaleDateString("it-IT"):"—"}), così una ripubblicazione non viene presentata come una nuova opportunità.`
   : `HUNT memorizza la prima data in cui trova ogni annuncio. Se lo stesso brand lo ripubblica tra qualche giorno o settimana, non te lo mostrerà come “nuovo”: vedrai la data originale e l'eventuale ripubblicazione. Per questa posizione non sono ancora state rilevate ripubblicazioni.`;
 const signals=row.signals||[];
 const media=row.brandMedia||[];
 const sameJobs=row.sameJobs||[];
 const knownMatches=new Map(sameJobs.map(j=>[j.id,j.match_score]));
 const allCompanyOpenings=(row.companyJobs||[]).filter(j=>["active_verified","active_likely"].includes(j.state));
 const selectedRoles=[...(row.careerPrefs?.primary_role_families||[]),...(row.careerPrefs?.secondary_role_families||[])];
 const selectedCities=[...(row.careerPrefs?.preferred_locations||[]),...(row.careerPrefs?.relocation_locations||[])];
 const scope=row.careerPrefs?.preferences?.radar_scope||"smart";
 const withinCities=j=>!selectedCities.length||selectedCities.some(city=>{
   const a=String(city).toLowerCase().replace("milano","milan").trim();
   const b=String(j.city||"").toLowerCase().replace("milano","milan");
   return a.length>=3&&b.includes(a);
 });
 const companyOpenings=allCompanyOpenings.filter(j=>knownMatches.has(j.id)||
   (["internship","trainee","entry_level","junior","assistant"].includes(j.seniority)&&
    (selectedRoles.includes(j.role_family)||(scope==="explore"&&j.role_family))&&withinCities(j)));
 const otherCompanyOpenings=allCompanyOpenings.filter(j=>!companyOpenings.some(x=>x.id===j.id));
 const companyNewsDedup=new Map();
 for(const x of signals){
   if(x.title&&safeRadarUrl(x.source_url)){
     companyNewsDedup.set(x.source_url,{id:x.id,kind:"company",title:x.title,summary:x.summary,source:x.source_name||"Fonte ufficiale",url:x.source_url,date:x.published_at});
   }
 }
 for(const x of media){
   if(x.title&&safeRadarUrl(x.url)&&!companyNewsDedup.has(x.url)){
     companyNewsDedup.set(x.url,{
       id:x.id,kind:"industry",title:x.title,summary:x.summary,
       source:x.evidence?.original_publisher||x.world_news_sources?.publisher||"Testata internazionale",
       aggregator:x.evidence?.aggregator||null,
       url:x.url,date:x.published_at
     });
   }
 }
 const interestWords=[...(row.personalization?.interest_areas||[]),job.role_family||"","retail","merchandising","product","buying","assortment","collection","planning","allocation","sales","performance"]
   .join(" ").toLowerCase().match(/[a-zà-ÿ]{5,}/g)||[];
 const focusWords=[...new Set(interestWords)].filter(w=>!["fashion","brand","luxury","retail"].includes(w));
 const newsQuality=item=>{
   const title=String(item.title||"").toLowerCase();
   const txt=(String(item.title||"")+" "+String(item.summary||"")).toLowerCase();
   let score=item.kind==="company"?2:0;
   if(/merchandis|buying|product|assort|collection|retail|store|business|commercial|performance|executive|strategy|expansion|results|sales|growth|revenue|distribution|launch|investment/i.test(txt))score+=3;
   if(/red carpet|celebrity|viral|gossip|best dressed|horoscope|outfit|review|unboxing/i.test(txt))score-=3;
   score+=Math.min(4,focusWords.filter(w=>txt.includes(w)).length);
   if(item.date&&new Date(item.date).getTime()>Date.now()-7*86400000)score+=2;
   if(title.includes(companyName.toLowerCase()))score+=1;
   return score;
 };
 const companyNews=[...companyNewsDedup.values()]
   .map(x=>({...x,curation_score:newsQuality(x)}))
   .sort((a,b)=>b.curation_score-a.curation_score||new Date(b.date||0)-new Date(a.date||0));
 const {data:readRows,error:brandReadError}=companyNews.length
   ?await supabase.from("user_news_reads").select("item_id,source_kind").eq("user_id",currentUser.id).in("item_id",companyNews.map(x=>x.id))
   :{data:[],error:null};
 if(!isCurrent())return;
 const brandReadIds=new Set((readRows||[]).map(x=>x.source_kind+":"+x.item_id));
 const showInterview=appStatus==="interview";

 app.innerHTML=shell(`<div class="folderTopbar">
   <button class="textBack" id="backToFeed">← Opportunità</button>
   ${appStatus?`<span class="folderStatus">${esc(statusLabel(appStatus))}</span>`:""}
 </div>

 <section class="folderHero section">
  <div class="folderLabel" id="dossierHeroLabel">${availability.canPrepare?"Preparazione candidatura":"Dossier storico"}</div>
  <div class="eyebrow brandEyebrow">${esc(brand)}</div>
  <h1>${esc(job.canonical_title)}</h1>
  <p class="lead">${esc(job.city||"—")} · ${esc(job.role_family||"—")}</p>
  <div class="heroMeta editorialMeta darkMeta">
   <span class="heroMatch">${haveVerifiedSections?"Analisi su "+factLists.it.requirements.length+" requisiti aziendali":"Analisi basata sul testo acquisito"}</span>
   <span>${esc(ageLabel(job.published_at,job.first_seen_at))}</span>
   <span id="dossierAvailabilityLabel">${esc(availability.label)}</span>
  </div>
  <p id="dossierAvailabilityNotice" class="lead" role="status" ${availability.message?"":"hidden"}>${esc(availability.message)}</p>
  <div class="actions">
   <button class="btn green" type="button" id="jumpToCv">${availability.canPrepare?"Prepara candidatura ↓":"Consulta il dossier ↓"}</button>
   <button class="btn darkSecondary" data-applied="${job.id}">${availability.canPrepare?"Segna come candidata":"Registra candidatura già inviata"}</button>
   ${availability.canPrepare?`<button class="btn darkGhost" data-ignore="${job.id}">Ignora</button>`:""}
  </div>
 </section>

 <div class="folderTabs section">
   <button class="folderTab active" data-folder-tab="application">Candidatura</button>
   <button class="folderTab" data-folder-tab="company">Azienda</button>
   ${showInterview?'<button class="folderTab" data-folder-tab="interview">Colloquio</button>':""}
 </div>

 <div data-folder-panel="application">
   ${renderJobWorkspace({
     roleTitle:job.canonical_title,
     summary:availability.canPrepare?applicationInsight(assessmentIt,cvChecklistIt,factLists.it.duties):"Analisi conservata per consultazione; lo stato della posizione non è confermato come aperto.",
     sourceActionable:availability.canPrepare,
     duties:factLists.it.duties,
     relevant:keyRequirements,
     cvs:(row.cvs||[]).map(x=>({id:x.id,name:x.name||"Curriculum",primary:!!x.is_default,selected:x.id===selectedCv?.id,verified:verifiedCv(x),readable:readableCv(x)})),
     officiallyVerified:haveVerifiedSections,
     sourceUrl:safeRadarUrl(job.primary_apply_url)?job.primary_apply_url:"",
     letter:letterState(row,selectedCv)
   })}

 </div>

 <div class="hide" data-folder-panel="company">
   <section class="section brandGlobalNews">
     <div class="brandGlobalNewsHead">
       <div><div class="eyebrow">News & mondo fashion</div><h2>${esc(brand)} nel mondo</h2>
         <p>Notizie aziendali e stampa internazionale raccolte dalle fonti monitorate da HUNT. Ogni articolo riporta la fonte. Non sono annunci di lavoro.</p>
       </div>
       <div class="brandGlobalNewsNav"><button type="button" class="worldReadToggle" id="brandReadToggle">Archivio lette</button><button type="button" class="worldReadToggle" id="brandGoFashionNews">Tutte le Fashion News</button></div>
     </div>
     <div class="brandNewsSwitch" role="group" aria-label="Filtra le notizie del brand">
       <button type="button" class="active" data-brand-news-filter="all">Tutte le notizie</button>
       <button type="button" data-brand-news-filter="company">Comunicati ufficiali</button>
       <button type="button" data-brand-news-filter="industry">Stampa internazionale</button>
     </div>
     <p id="brandNewsCounter" class="brandNewsCounter"></p>
     <button type="button" class="brandNewsMore" id="brandNewsMore" hidden>Mostra altre notizie rilevanti</button>
     <p id="brandNewsError" class="dossierError" role="alert" hidden></p>
     <div id="brandNewsList" class="brandGlobalNewsList"></div>
   </section>
   <section class="section companyOpenRoles">
     <div class="companyOpenRolesHead"><div class="eyebrow">Opportunità nel brand</div><h2>Altre posizioni aperte di ${esc(brand)}</h2>
       <p>Prima le posizioni vicine ai tuoi obiettivi; separatamente, le altre offerte pubbliche che HUNT ha trovato nel gruppo. Non tutte sono adatte al tuo CV e il database non è completo.</p>
       ${safeRadarUrl(job.companies?.careers_url)?`<a class="brandCareersLink" href="${esc(job.companies.careers_url)}" target="_blank" rel="noopener noreferrer">Vedi tutte le offerte sul sito aziendale</a>`:""}
     </div>
     ${companyOpenings.length?`<div class="companyOpenRolesList">
       ${[...companyOpenings].sort((a,b)=>(knownMatches.has(b.id)?1:0)-(knownMatches.has(a.id)?1:0)).map(j=>`<article class="brandJobItem">
         <div class="brandJobContent"><div class="eyebrow">${esc(j.role_family||"Fashion / Luxury")} ${knownMatches.has(j.id)?`· Match ${knownMatches.get(j.id)}%`:""}</div>
           <h3>${esc(j.canonical_title)}</h3><p>${esc(j.city||"Località da verificare")} · ${esc(ageLabel(j.published_at,j.first_seen_at))} · ${esc(j.confidence_label==="VERIFIED ACTIVE"?"Annuncio verificato":"Disponibilità da ricontrollare")}</p>
         </div>
         <div class="brandJobActions">
           <button class="btn" type="button" data-open-dossier="${esc(j.id)}">Apri dossier</button>
           ${safeRadarUrl(j.primary_apply_url)?`<a href="${esc(j.primary_apply_url)}" class="btn primary" target="_blank" rel="noopener noreferrer">Annuncio originale</a>`:""}
         </div>
       </article>`).join("")}
     </div>`:`<div class="companyNoJobs"><strong>Non ci sono altre offerte del brand coerenti con i target e le città che hai scelto.</strong><p>La ricerca continua. Qui sotto puoi aprire anche le posizioni rilevate fuori dai tuoi filtri, senza confonderle con i consigli per te.</p></div>`}
     ${otherCompanyOpenings.length?`<details class="brandOtherPositions"><summary>${otherCompanyOpenings.length} altre posizioni del brand fuori dai tuoi target</summary>
        <p>Rilevate nelle fonti dell'azienda, ma non raccomandate automaticamente. Verifica sede, seniority e requisiti.</p>
        <div class="companyOpenRolesList">${otherCompanyOpenings.slice(0,12).map(j=>`<article class="brandJobItem">
           <div class="brandJobContent"><div class="eyebrow">Fuori dal tuo feed · ${esc(jobLevelLabel(j))}</div>
             <h3>${esc(j.canonical_title)}</h3><p>${esc(j.city||"Località da verificare")} · ${esc(j.role_family||"Altro settore")}</p></div>
           <div class="brandJobActions"><button class="btn" type="button" data-open-dossier="${esc(j.id)}">Apri dossier</button>
             ${safeRadarUrl(j.primary_apply_url)?`<a class="btn primary" href="${esc(j.primary_apply_url)}" target="_blank" rel="noopener noreferrer">Annuncio ufficiale</a>`:""}</div>
         </article>`).join("")}</div>
       </details>`:""}
   </section>
   ${row.alternatives?.length?`<section class="section companyAlternatives">
     <div class="eyebrow">Opzioni vicine al tuo obiettivo</div><h2>Ruoli simili in altri brand</h2>
     <p>Stessa area professionale, specializzazione comparabile e livello compatibile. Un punteggio HUNT alto, da solo, non rende due lavori simili.</p>
     <div class="companyOpenRolesList">${row.alternatives.slice(0,6).map(j=>`<article class="brandJobItem">
       <div class="brandJobContent"><div class="eyebrow">${esc(j.companies?.name||"Altro brand")} · Affinità stimata</div>
         <h3>${esc(j.canonical_title)}</h3><p>${esc(j.city||"Località da verificare")} · ${esc(j.role_family||"Ruolo")}</p></div>
       <div class="brandJobActions"><button type="button" class="btn" data-open-dossier="${esc(j.id)}">Apri dossier</button>
         ${safeRadarUrl(j.primary_apply_url)?`<a class="btn primary" href="${esc(j.primary_apply_url)}" target="_blank" rel="noopener noreferrer">Annuncio originale</a>`:""}
       </div></article>`).join("")}</div>
   </section>`:""}
 </div>

 ${showInterview?`<div class="hide" data-folder-panel="interview">
   <section class="section companyIntro"><div class="eyebrow">Preparazione colloquio</div><h2>Preparazione specifica per questo colloquio</h2><p>Questa sezione userà CV, vacancy, informazioni recenti sul brand e storico della candidatura. Non verrà riempita con domande generiche.</p></section>
 </div>`:""}`);

 bindNav();bindOpportunityActions();
 document.getElementById("jumpToCv")?.addEventListener("click",()=>{
   document.getElementById("huntJobPreparation")?.scrollIntoView({behavior:"smooth",block:"start"});
 });
 let brandArchive=false;
 let brandFeedFilter="all";
 let brandShowAll=false;
 const renderBrandFeed=()=>{
   if(!isCurrent())return;
   const area=document.getElementById("brandNewsList");
   const counter=document.getElementById("brandNewsCounter");
   const toggle=document.getElementById("brandReadToggle");
   if(!area)return;
   const eligible=companyNews.filter(n=>brandReadIds.has(n.kind+":"+n.id)===brandArchive&&(brandFeedFilter==="all"||n.kind===brandFeedFilter));
   const rows=brandShowAll?eligible.slice(0,30):eligible.slice(0,8);
   const more=document.getElementById("brandNewsMore");
   if(more){more.hidden=eligible.length<=8;more.textContent=brandShowAll?"Mostra solo le 8 notizie principali":"Mostra altre notizie ("+(eligible.length-8)+")"}
   const unreadCount=companyNews.filter(n=>!brandReadIds.has(n.kind+":"+n.id)).length;
   document.querySelectorAll("[data-brand-news-filter]").forEach(el=>el.classList.toggle("active",el.dataset.brandNewsFilter===brandFeedFilter));
   if(counter)counter.textContent=unreadCount+" da leggere · "+rows.length+" mostrate in ordine di pertinenza"+(brandArchive?" (archivio)":"");
   if(toggle)toggle.textContent=brandArchive?"← Torna alle notizie":"Archivio lette";
   area.innerHTML=rows.length?rows.map(item=>{
     const date=item.date?new Date(item.date):null;
     const when=date&&!Number.isNaN(date.getTime())?date.toLocaleDateString("it-IT"):"Data da verificare";
     const teaser=newsTeaser(item.title,item.summary);
     const sourceText=item.aggregator?item.source+" · via "+item.aggregator:item.source;
     return `<article class="brandNewsItem">
       <div class="brandNewsMeta"><span>${esc(sourceText)}</span><span>${esc(when)}</span></div>
       <h3>${esc(item.title)}</h3>
       <p class="brandNewsTeaser"><span class="brandNewsBriefLabel">In breve</span>${esc(teaser)}</p>
       <div class="brandNewsActions"><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${item.aggregator?"Apri articolo tramite Google News":"Leggi la fonte"} ↗</a>
         <button type="button" class="worldReadAction" data-brand-news-id="${esc(item.id)}" data-brand-news-kind="${esc(item.kind)}" data-brand-news-action="${brandArchive?"unread":"read"}" ${brandReadError?"disabled":""}>${brandArchive?"Ripristina":"✓ Letto"}</button>
       </div>
     </article>`;
   }).join(""):`<div class="emptyState"><h3>${brandArchive?"Nessuna notizia nell'archivio":"Nessuna nuova notizia da leggere"}</h3><p>${brandArchive?"Puoi tornare alle notizie attive.":"HUNT continuerà a cercare notizie sulle fonti aziendali e internazionali collegate."}</p></div>`;
   area.querySelectorAll("[data-brand-news-action]").forEach(button=>button.onclick=async()=>{
     if(brandReadError||!isCurrent()||!button.isConnected||button.disabled)return;
     const kind=button.dataset.brandNewsKind,id=button.dataset.brandNewsId,action=button.dataset.brandNewsAction;
     if(!["industry","company"].includes(kind)||!/^[0-9a-f-]{36}$/i.test(id))return;
     button.disabled=true;
     const result=action==="read"
       ?await supabase.from("user_news_reads").upsert({user_id:owner,source_kind:kind,item_id:id},{onConflict:"user_id,source_kind,item_id",ignoreDuplicates:true})
       :await supabase.from("user_news_reads").delete().eq("user_id",owner).eq("source_kind",kind).eq("item_id",id);
     if(!isCurrent())return;
     if(result.error){
       const err=document.getElementById("brandNewsError");if(err){err.hidden=false;err.textContent=result.error.message}
       button.disabled=false;return;
     }
     if(action==="read")brandReadIds.add(kind+":"+id);else brandReadIds.delete(kind+":"+id);
     renderBrandFeed();
   });
 };
 const brandMore=document.getElementById("brandNewsMore");
 if(brandMore)brandMore.onclick=()=>{brandShowAll=!brandShowAll;renderBrandFeed()};
 document.querySelectorAll("[data-brand-news-filter]").forEach(btn=>btn.onclick=()=>{
   brandFeedFilter=btn.dataset.brandNewsFilter||"all";
   renderBrandFeed();
 });
 const toggleBrandArchive=document.getElementById("brandReadToggle");
 if(toggleBrandArchive)toggleBrandArchive.onclick=()=>{brandArchive=!brandArchive;renderBrandFeed()};
 const goAllNews=document.getElementById("brandGoFashionNews");
 if(goAllNews)goAllNews.onclick=()=>{radarCompanyFilter="all";radarSignalFilter="all";renderWorldRadar()};
 if(brandReadError){const el=document.getElementById("brandNewsError");if(el){el.hidden=false;el.textContent="Stato di lettura non disponibile: "+brandReadError.message}}
 renderBrandFeed();
 document.getElementById("backToFeed").onclick=()=>{
   history.replaceState({},"",location.pathname+location.search);
   renderOpportunities().catch(e=>{console.error("HUNT feed return failed",e);location.reload()});
 };
 document.querySelectorAll("[data-folder-tab]").forEach(btn=>btn.onclick=()=>{
   const tab=btn.dataset.folderTab;
   document.querySelectorAll("[data-folder-tab]").forEach(x=>x.classList.toggle("active",x.dataset.folderTab===tab));
   document.querySelectorAll("[data-folder-panel]").forEach(x=>x.classList.toggle("hide",x.dataset.folderPanel!==tab));
 });
 const openBrand=document.getElementById("openCompanyTab");
 if(openBrand)openBrand.onclick=()=>document.querySelector('[data-folder-tab="company"]')?.click();
 const exploreButtons=[...document.querySelectorAll("[data-hunt-explore]")];
 const setExploration=id=>{
   const wasOpen=id&&exploreButtons.some(b=>b.dataset.huntExplore===id&&b.getAttribute("aria-expanded")==="true");
   const next=wasOpen?null:id;
   exploreButtons.forEach(b=>{
     const active=Boolean(next&&b.dataset.huntExplore===next);
     b.classList.toggle("is-selected",active);
     b.setAttribute("aria-expanded",String(active));
   });
   document.querySelectorAll("[data-hunt-explore-panel]").forEach(p=>{p.hidden=p.dataset.huntExplorePanel!==next});
 };
 exploreButtons.forEach(b=>b.onclick=()=>setExploration(b.dataset.huntExplore));
 document.querySelectorAll("[data-hunt-explore-close]").forEach(b=>b.onclick=()=>setExploration(null));
 bindLetter(row,selectedCv,isCurrent);
 const dossierCvSelector=document.getElementById("dossierCv");
 if(dossierCvSelector)dossierCvSelector.onchange=async()=>{
   if(!isCurrent()||!dossierCvSelector.isConnected)return;
   const next=dossierCvSelector.value;
   selectedDossierCvId=next;
   dossierCvChoices.set(jobId,next);
   dossierCvSelector.disabled=true;
   try{await renderOpportunityFolder(jobId)}
   catch(error){dossierCvSelector.disabled=false;console.error("CV comparison failed",error)}
 };
 const profileButton=document.getElementById("reviewRequirementsProfile");
 if(profileButton)profileButton.onclick=async()=>{
   if(!isCurrent()||!profileButton.isConnected)return;
   if(profileButton.textContent.includes("Verifica")){
     const cvId=dossierCvSelector?.value;
     if(cvId){
       const {requestCvVerification}=await import("./cv-profile.js?v=20261215-3");
       if(!isCurrent()||!profileButton.isConnected)return;
       requestCvVerification(cvId);
     }
   }
   if(isCurrent())await renderProfile(jobId);
 };

}

function statusLabel(status){
 return ({preparing:"Da preparare",applied:"Candidata",follow_up:"Follow-up",interview:"Colloquio",offer:"Offerta",rejected:"Rifiutata",closed:"Chiusa"})[status]||status;
}

// Candidature as an agenda: next steps, month calendar, and each application's
// path (to prepare -> sent -> follow-up -> interview -> offer -> closed).
let agendaMonth=null; // {y,m} shown in the calendar
let agendaStage="active";
let agendaDay=null;
async function renderApplications(){
 if(!currentUser)return;
 const owner=currentUser.id,isCurrent=beginPrivateView();
 currentView="applications";
 const [{data:applications,error},{data:sentOutreach,error:outreachError},personRes]=await Promise.all([
  supabase.from("applications").select("*").eq("user_id",owner).order("updated_at",{ascending:false}),
  supabase.from("user_outreach_drafts").select("outreach_key,brand_name,status,updated_at").eq("user_id",owner).eq("status","applied"),
  Promise.resolve(supabase.from("profiles").select("display_name").eq("user_id",owner).maybeSingle()).catch(()=>({data:null,error:true}))
 ]);
 if(!isCurrent())return;
 const apps=(applications||[]).filter(visibleInAgenda);
 const ids=apps.map(x=>x.job_id).filter(Boolean);
 let jobs=[];
 if(ids.length){
  const res=await supabase.from("jobs").select("id,canonical_title,city,primary_apply_url,companies(name)").in("id",ids);
  jobs=res.data||[];
 }
 if(!isCurrent())return;
 const byId=new Map(jobs.map(x=>[x.id,x]));
 const brandOf=a=>byId.get(a.job_id)?.companies?.name||a.metadata?.brand||"";
 const roleOf=a=>byId.get(a.job_id)?.canonical_title||a.metadata?.role||"Posizione";
 const cityOf=a=>byId.get(a.job_id)?.city||a.metadata?.city||"";
 const title=a=>(brandOf(a)||"Candidatura")+" · "+roleOf(a);
 const now=Date.now();
 const fmtDay=iso=>new Date(iso).toLocaleDateString("it-IT",{weekday:"short",day:"numeric",month:"short"});
 const fmtTime=iso=>new Date(iso).toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"});
 const toLocalInput=iso=>{if(!iso)return "";const d=new Date(iso);if(isNaN(d))return "";const p=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes())};
 const myName=personRes.error?"":personRes.data?.display_name||"";
 const active=el=>isCurrent()&&currentUser?.id===owner&&!!el?.isConnected;
 let pending=false;
 // A single mutation per agenda view avoids sending conflicting updates based
 // on the same history snapshot; navigation and account changes stay allowed.
 const write=async(button,task,msgEl=null,failLabel="Non salvato")=>{
   if(!active(button)||button.disabled||pending)return false;
   pending=true;
   const locked=[...document.querySelectorAll(".agendaPage input,.agendaPage select,.agendaPage textarea,#agAddOpen,#agAddSave,[data-ag-stage],[data-ag-month],[data-ag-day],[data-ag-done],[data-ag-do],[data-ag-sent],[data-ag-save-next],[data-ag-outcome],[data-ag-save-details]")].filter(el=>!el.disabled);
   locked.forEach(el=>el.disabled=true);
   const page=document.querySelector(".agendaPage");page?.setAttribute("aria-busy","true");
   if(msgEl)msgEl.textContent="Salvataggio…";
   const fail=message=>{if(!active(button))return;if(msgEl)msgEl.textContent=failLabel+": "+message;else alert(message)};
   try{
     const {error}=await task();
     if(!active(button))return false;
     if(error){fail(error.message);return false}
     return true;
   }catch{fail("Connessione non disponibile. Riprova.");return false}
   finally{pending=false;if(isCurrent()){locked.forEach(el=>{if(el.isConnected)el.disabled=false});page?.removeAttribute("aria-busy")}}
 };
 const reload=()=>{if(isCurrent())renderApplications()};
 const draw=()=>{
 if(!isCurrent())return;
 const items=agendaItems(apps,now);
 const agendaHtml=items.length?items.slice(0,8).map(it=>{
   const j=byId.get(it.app.job_id);
   return '<li class="agItem'+(it.overdue?" is-overdue":it.soon?" is-soon":"")+'"><div class="agWhen"><strong>'+esc(fmtDay(it.at))+'</strong><span>'+esc(fmtTime(it.at))+'</span></div>'+
    '<div class="agWhat"><span class="agKind">'+esc(ACTION_LABEL[it.kind]||"Promemoria")+(it.overdue?" · in ritardo":"")+'</span><strong>'+esc(title(it.app))+'</strong>'+
    (it.kind==="follow_up"?'<small>Scrivi due righe gentili per chiedere a che punto è la selezione.</small>':it.kind==="interview"?'<small>Rileggi il dossier e l’annuncio prima del colloquio.</small>':"")+'</div>'+
    '<div class="agActions"><button type="button" data-ag-done="'+esc(it.app.id)+'">Fatto</button><button type="button" data-ag-ics="'+esc(it.app.id)+'">Aggiungi al calendario</button>'+(j?'<button type="button" data-app-folder="'+esc(it.app.job_id)+'">Dossier</button>':"")+'</div></li>';
 }).join(""):'<li class="agEmpty">Nessun impegno in programma. Quando segni una candidatura come inviata, HUNT ti propone un sollecito dopo 12 giorni.</li>';
 const today=new Date();
 if(!agendaMonth)agendaMonth={y:today.getFullYear(),m:today.getMonth()};
 const weeks=monthGrid(agendaMonth.y,agendaMonth.m,calendarEvents(apps));
 const todayKey=dayKey(today);
 const monthName=new Date(agendaMonth.y,agendaMonth.m,1).toLocaleDateString("it-IT",{month:"long",year:"numeric"});
 const picked=agendaDay?weeks.flat().find(d=>d.key===agendaDay):null;
 const calHtml='<div class="agCal"><div class="agCalHead"><button type="button" data-ag-month="-1" aria-label="Mese precedente">←</button><strong>'+esc(monthName)+'</strong><button type="button" data-ag-month="1" aria-label="Mese successivo">→</button></div>'+
  '<div class="agCalGrid">'+["lun","mar","mer","gio","ven","sab","dom"].map(d=>'<span class="agCalDow">'+d+'</span>').join("")+
  weeks.flat().map(d=>'<button type="button" class="agCalDay'+(d.inMonth?"":" is-out")+(d.key===todayKey?" is-today":"")+(d.key===agendaDay?" is-picked":"")+'" data-ag-day="'+d.key+'" aria-label="'+d.day+(d.events.length?", "+d.events.length+" impegni":"")+'"><span>'+d.day+'</span>'+
   (d.events.length?'<i>'+d.events.slice(0,3).map(e=>'<b class="agDot agDot-'+esc(e.kind)+'"></b>').join("")+'</i>':"")+'</button>').join("")+'</div>'+
  '<div class="agLegend"><span><b class="agDot agDot-sent"></b>Inviata</span><span><b class="agDot agDot-follow_up"></b>Sollecito</span><span><b class="agDot agDot-interview"></b>Colloquio</span><span><b class="agDot agDot-deadline"></b>Scadenza</span></div>'+
  (agendaDay?'<div class="agDayList"><strong>'+esc(new Date(agendaDay+"T12:00:00").toLocaleDateString("it-IT",{weekday:"long",day:"numeric",month:"long"}))+'</strong>'+
   ((picked?.events||[]).map(e=>'<div>'+esc(e.kind==="sent"?"Inviata":(ACTION_LABEL[e.kind]||"Promemoria"))+' · '+esc(title(e.app))+'</div>').join("")||'<div>Nessun impegno.</div>')+'</div>':"")+
  '</div>';
 // The real path of a selection, one clear row per application. The details
 // open only when needed: "Prossima tappa", "Com'è andata?", messages.
 const ongoing=apps.filter(a=>stepOf(a)!=="outcome"),finished=apps.filter(a=>stepOf(a)==="outcome");
 if(!["active","done"].includes(agendaStage))agendaStage="active";
 const stageTabs='<div class="agTabs"><button type="button" class="'+(agendaStage==="active"?"active":"")+'" data-ag-stage="active">In corso ('+ongoing.length+')</button>'+
  '<button type="button" class="'+(agendaStage==="done"?"active":"")+'" data-ag-stage="done">Concluse ('+finished.length+')</button></div>';
 const shown=agendaStage==="done"?finished:ongoing;
 const longDay=iso=>new Date(iso).toLocaleDateString("it-IT",{weekday:"long",day:"numeric",month:"long"})+" alle "+new Date(iso).toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"});
 const shortDay=iso=>new Date(iso).toLocaleDateString("it-IT",{day:"numeric",month:"long"});
 const outcomeLabel={accepted:"Hai accettato l’offerta",declined:"Hai rifiutato l’offerta",rejected:"Non è andata: il brand ha scelto un altro profilo",withdrawn:"Hai deciso di ritirarti"};
 const sentence=a=>{
   const step=stepOf(a),at=a.metadata?.step_at||a.next_action_at,sent=a.applied_at?"Candidatura inviata il "+shortDay(a.applied_at)+".":"Candidatura inviata.";
   if(step==="preparing"||a.status==="preparing")return "Vuoi candidarti: prepara CV e lettera dal dossier, poi segnala l’invio.";
   if(step==="outcome")return outcomeLabel[a.metadata?.outcome]||"Selezione conclusa.";
   if(step==="offer")return "Hai ricevuto un’offerta"+(at?": rispondi entro "+longDay(at)+".":". Segna qui la tua decisione quando la prendi.");
   if(isInterviewStep(step)){
     if(at&&Date.parse(at)>now)return STEP_LABEL[step]+" "+longDay(at)+". Rileggi il dossier e l’annuncio prima dell’incontro.";
     return STEP_LABEL[step]+(at?" fatto "+(new Date(at).toDateString()===new Date(now).toDateString()?"oggi":"il "+shortDay(at)):"")+". Com’è andata? Segna il prossimo passo.";
   }
   const follow=a.next_action_at&&Date.parse(a.next_action_at)>now?" Se non ricevi risposta, il sollecito è previsto per "+shortDay(a.next_action_at)+".":"";
   return sent+follow;
 };
 const pathFor=a=>{
   const step=stepOf(a),idx=STEPS.findIndex(([k])=>k===step);
   const visible=STEPS.filter(([k],i)=>i<=Math.max(idx,1)||k==="offer"||k==="outcome"||k===step);
   return '<ol class="agPath" aria-label="Percorso della selezione">'+visible.map(([k,l])=>{const i=STEPS.findIndex(([x])=>x===k);return '<li class="'+(i<idx?"done":i===idx?"current":"")+'">'+esc(l)+'</li>'}).join("")+'</ol>';
 };
 const nextOptions=a=>{const idx=STEPS.findIndex(([k])=>k===stepOf(a));return STEPS.filter(([k],i)=>i>idx&&k!=="outcome")};
 const diaryDay=iso=>new Date(iso).toLocaleDateString("it-IT",{day:"numeric",month:"short"});
 const cards=shown.map(a=>{
   const j=byId.get(a.job_id),step=stepOf(a),todo=nowStep(a,now);
   const diary=timelineOf(a),choices=quickChoices(a,now);
   return '<article class="agRow agDiaryRow" data-ag-card="'+esc(a.id)+'">'+
    '<div class="agRowMain"><span class="agRowBrand">'+esc(brandOf(a))+(cityOf(a)?" · "+esc(cityOf(a)):"")+'</span><h3>'+esc(roleOf(a))+'</h3>'+
    pathFor(a)+
    '<div class="agNow"><span class="agNowLabel">A che punto sei</span><p>'+esc(todo.text)+'</p>'+
     (choices.length?'<div class="agAsk"><strong>Cosa è successo?</strong><div class="agChoiceRow">'+choices.map(c=>'<button type="button" class="'+(c.primary?"agPrimary":"agChoice")+'" '+(c.do?'data-ag-do="'+esc(c.do)+'"'+(c.kind?' data-kind="'+esc(c.kind)+'"':""):'data-ag-outcome="'+esc(c.outcome)+'"')+' data-id="'+esc(a.id)+'">'+esc(c.label)+'</button>').join("")+'</div></div>':"")+
     '<div class="agNowActions">'+(j?'<button type="button" class="agLink" data-app-folder="'+esc(a.job_id)+'">Apri dossier</button>':"")+
     '<button type="button" class="agLink" data-ag-do="details" data-id="'+esc(a.id)+'">Appunti e data di invio</button>'+
     (step!=="outcome"&&a.status!=="preparing"?'<button type="button" class="agLink" data-ag-outcome="withdrawn" data-id="'+esc(a.id)+'">Mi ritiro</button>':"")+'</div></div>'+
    (diary.length?'<ol class="agDiary" aria-label="Il percorso di questa candidatura">'+diary.map(d=>'<li><time>'+esc(diaryDay(d.at))+'</time><span>'+esc(d.label)+(d.detail?' <small>'+esc(d.detail)+'</small>':"")+'</span></li>').join("")+'</ol>':"")+
    '</div>'+
    // Next step (interview or offer) with its date
    '<div class="agPanel" data-panel="next" hidden><h4>Quando?</h4><p class="agEditIntro">Metti giorno e ora: la tappa finisce nelle prossime date e, se vuoi, nel calendario del telefono.</p><div class="agFields">'+
     '<label><span>Che tappa è?</span><select data-f="step">'+nextOptions(a).map(([k,l])=>'<option value="'+k+'">'+esc(l)+'</option>').join("")+'</select></label>'+
     '<label><span>Quando?</span><input type="datetime-local" data-f="step_at"></label>'+
     '<label class="agNotes"><span>Con chi? (facoltativo, per il messaggio di ringraziamento)</span><input type="text" data-f="contact" placeholder="Es. dott.ssa Bianchi, HR" value="'+esc(a.metadata?.contact_name||"")+'"></label></div>'+
     '<div class="agCardBar"><span data-ag-msg></span><button type="button" class="agSecondary" data-ag-close>Annulla</button><button type="button" class="agPrimary" data-ag-save-next="'+esc(a.id)+'">Salva</button></div></div>'+
    // How did it go?
    '<div class="agPanel" data-panel="outcome" hidden><h4>Com’è andata?</h4><p class="agEditIntro">Scegli cosa è successo: HUNT aggiorna il percorso e ti propone il passo successivo.</p><div class="agChoices">'+
     nextOptions(a).filter(([k])=>k!=="applied").map(([k,l])=>'<button type="button" data-ag-outcome="'+k+'" data-id="'+esc(a.id)+'">'+esc(k==="offer"?"Ho ricevuto un’offerta":"Prossima tappa: "+l.toLowerCase())+'</button>').join("")+
     (step==="offer"?'<button type="button" data-ag-outcome="accepted" data-id="'+esc(a.id)+'">Ho accettato</button><button type="button" data-ag-outcome="declined" data-id="'+esc(a.id)+'">Ho rifiutato</button>':"")+
     '<button type="button" data-ag-outcome="rejected" data-id="'+esc(a.id)+'">Non è andata</button><button type="button" data-ag-outcome="withdrawn" data-id="'+esc(a.id)+'">Ho deciso di ritirarmi</button></div>'+
     '<div class="agCardBar"><button type="button" class="agSecondary" data-ag-close>Chiudi</button></div></div>'+
    // Message ready to send
    '<div class="agPanel" data-panel="message" hidden><h4 data-msg-title>Messaggio pronto</h4><p class="agEditIntro">Rileggilo e personalizzalo: poi copialo o aprilo nel tuo programma email.</p>'+
     '<label class="agMsgLabel">Oggetto<input type="text" data-f="msg_subject"></label><label class="agMsgLabel">Testo<textarea data-f="msg_body" rows="10"></textarea></label>'+
     '<div class="agCardBar"><span data-ag-msg></span><button type="button" class="agSecondary" data-ag-close>Chiudi</button><button type="button" class="agSecondary" data-ag-copy>Copia</button><a class="agSecondary" data-ag-mailto href="#">Apri nell’email</a><button type="button" class="agPrimary" data-ag-sent="'+esc(a.id)+'">L’ho inviato</button></div></div>'+
    // Details and notes
    '<div class="agPanel" data-panel="details" hidden><h4>Dettagli e appunti</h4><div class="agFields">'+
     '<label><span>Data di invio della candidatura</span><input type="date" data-f="applied_at" value="'+esc(toLocalInput(a.applied_at).slice(0,10))+'"></label>'+
     '<label><span>Persona di riferimento</span><input type="text" data-f="contact_d" value="'+esc(a.metadata?.contact_name||"")+'" placeholder="Es. dott. Rossi, HR"></label>'+
     '<label class="agNotes"><span>Appunti (domande del colloquio, cosa ti hanno detto, cosa preparare)</span><textarea data-f="notes" rows="4">'+esc(a.notes||"")+'</textarea></label></div>'+
     '<div class="agCardBar"><span data-ag-msg></span><button type="button" class="agSecondary" data-ag-close>Annulla</button><button type="button" class="agPrimary" data-ag-save-details="'+esc(a.id)+'">Salva</button></div></div>'+
    '</article>';
 }).join("");
 const spontaneousCards=(sentOutreach||[]).map(item=>
  '<article class="agRow"><div class="agRowMain"><span class="agRowBrand">Candidatura spontanea</span><h3>'+esc(item.brand_name)+'</h3><p class="agRowSentence">Inviata il '+esc(new Date(item.updated_at).toLocaleDateString("it-IT",{day:"numeric",month:"long"}))+'.</p></div>'+
  '<div class="agRowActions"><button class="agSecondary" data-outreach-folder="'+esc(item.outreach_key)+'">Apri</button></div></article>'
 ).join("");
 const guide='<ol class="agGuide">'+
  '<li><b>1</b><div><strong>Ti candidi</strong><span>Su un’offerta premi «Già candidata», oppure aggiungi qui una candidatura fatta altrove.</span></div></li>'+
  '<li><b>2</b><div><strong>Segni cosa succede</strong><span>Su ogni candidatura rispondi a «Cosa è successo?»: colloquio, risposta, offerta.</span></div></li>'+
  '<li><b>3</b><div><strong>HUNT ti ricorda i passi</strong><span>Le date restano qui; sollecito dopo 12 giorni e messaggi di ringraziamento già scritti.</span></div></li></ol>';
 const todayIso=dayKey(new Date()); // HTML date inputs follow the user's local day, not UTC.
 const addForm='<div class="agAdd"><button type="button" class="agPrimary" id="agAddOpen">+ Aggiungi una candidatura</button>'+
  '<div class="agPanel agAddPanel" id="agAddPanel" hidden><h4>Una candidatura fatta fuori da HUNT</h4><div class="agFields">'+
  '<label><span>Brand</span><input type="text" id="agAddBrand" placeholder="Es. Valentino"></label>'+
  '<label><span>Ruolo</span><input type="text" id="agAddRole" placeholder="Es. Merchandising Intern"></label>'+
  '<label><span>Città (facoltativo)</span><input type="text" id="agAddCity" placeholder="Es. Milano"></label>'+
  '<label><span>Quando l’hai inviata?</span><input type="date" id="agAddDay" value="'+todayIso+'" max="'+todayIso+'"></label></div>'+
  '<div class="agCardBar"><span id="agAddMsg"></span><button type="button" class="agSecondary" id="agAddClose">Annulla</button><button type="button" class="agPrimary" id="agAddSave">Aggiungi</button></div></div></div>';
 app.innerHTML=shell('<div class="agendaPage"><div class="eyebrow">Il tuo percorso</div><h1>Candidature</h1>'+
  '<p class="lead">Qui segui ogni candidatura passo dopo passo, come un diario.</p>'+guide+addForm+
  (error?'<div class="msg bad">'+esc(error.message)+'</div>':
  '<section class="section agPipeline"><h2>Le tue candidature</h2>'+stageTabs+
   (cards+(agendaStage==="active"?spontaneousCards:"")||'<div class="agEmptyBox"><h3>'+(apps.length?(agendaStage==="done"?"Nessuna selezione conclusa.":"Nessuna candidatura in corso."):"Nessuna candidatura ancora.")+'</h3><p>Premi «Già candidata» su un’offerta oppure «+ Aggiungi una candidatura» qui sopra.</p></div>')+
  '</section>'+
  '<section class="section"><h2>Le prossime date</h2><div class="agTop"><section class="agUpcoming"><ul>'+agendaHtml+'</ul></section>'+calHtml+'</div></section>')+
  (outreachError?'<div class="msg bad">Non riesco a leggere le spontanee: '+esc(outreachError.message)+'</div>':"")+'</div>');
 bindNav();
 document.querySelectorAll("[data-app-folder]").forEach(b=>b.onclick=()=>{if(active(b))renderOpportunityFolder(b.dataset.appFolder)});
 document.querySelectorAll("[data-outreach-folder]").forEach(b=>b.onclick=async()=>{if(!active(b))return;const key=b.dataset.outreachFolder;if(await renderOutreach()&&currentUser?.id===owner&&currentView==="outreach")openOutreachFolder(key)});
 const addPanel=document.getElementById("agAddPanel");
 document.getElementById("agAddOpen").onclick=()=>{if(!active(addPanel)||pending)return;addPanel.hidden=false;document.getElementById("agAddBrand").focus()};
 document.getElementById("agAddClose").onclick=()=>{if(active(addPanel)&&!pending)addPanel.hidden=true};
 document.getElementById("agAddSave").onclick=async()=>{
   if(!active(addPanel)||pending)return;
   const out=document.getElementById("agAddMsg"),btn=document.getElementById("agAddSave");
   const r=manualApplication({brand:document.getElementById("agAddBrand").value,role:document.getElementById("agAddRole").value,city:document.getElementById("agAddCity").value,appliedDay:document.getElementById("agAddDay").value});
   if(r.error){out.textContent=r.error;return}
   if(await write(btn,()=>supabase.from("applications").insert({...r.row,user_id:owner}),out,"Non salvata")&&isCurrent()){
     agendaStage="active";reload();
   }
 };
 document.querySelectorAll("[data-ag-stage]").forEach(b=>b.onclick=()=>{if(!active(b)||pending)return;agendaStage=b.dataset.agStage;draw()});
 document.querySelectorAll("[data-ag-month]").forEach(b=>b.onclick=()=>{if(!active(b)||pending)return;const d=new Date(agendaMonth.y,agendaMonth.m+Number(b.dataset.agMonth),1);agendaMonth={y:d.getFullYear(),m:d.getMonth()};agendaDay=null;draw()});
 document.querySelectorAll("[data-ag-day]").forEach(b=>b.onclick=()=>{if(!active(b)||pending)return;agendaDay=agendaDay===b.dataset.agDay?null:b.dataset.agDay;draw()});
 const byAppId=new Map(apps.map(a=>[String(a.id),a]));
 document.querySelectorAll("[data-ag-ics]").forEach(b=>b.onclick=()=>{
   if(!active(b))return;
   const a=byAppId.get(b.dataset.agIcs);if(!a)return;
   const j=byId.get(a.job_id),next=nextAgendaAction(a);if(!next)return;
   const kind=next.kind;
   const ics=icsFor({title:(ACTION_LABEL[kind]||"Promemoria")+": "+title(a),at:next.at,description:kind==="follow_up"?"Sollecito gentile sulla candidatura inviata.":"Promemoria dalla tua agenda HUNT.",url:j?.primary_apply_url||""});
   const blob=new Blob([ics],{type:"text/calendar"});
   const link=document.createElement("a");link.href=URL.createObjectURL(blob);link.download="hunt-"+kind+".ics";document.body.appendChild(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(link.href),2000);
 });
 document.querySelectorAll("[data-ag-done]").forEach(b=>b.onclick=async()=>{
   if(!active(b)||pending)return;
   const a=byAppId.get(b.dataset.agDone);if(!a)return;
   const next=nextAgendaAction(a);if(!next)return;
   const kind=next.kind,nowIso=new Date().toISOString();
   const history=[...(a.metadata?.history||[]),{at:nowIso,done:kind}];
   if(await write(b,()=>supabase.from("applications").update({next_action_at:null,metadata:{...(a.metadata||{}),next_action_kind:null,history},updated_at:nowIso}).eq("id",a.id).eq("user_id",owner)))reload();
 });
 const cardOf=el=>el.closest("[data-ag-card]");
 const openPanel=(card,name)=>{card.querySelectorAll(".agPanel").forEach(p=>p.hidden=p.dataset.panel!==name);const p=card.querySelector('[data-panel="'+name+'"]');p?.querySelector("select,input,textarea")?.focus();return p};
 const save=(a,patch,msgEl,button)=>write(button,()=>supabase.from("applications").update({...patch,updated_at:new Date().toISOString()}).eq("id",a.id).eq("user_id",owner),msgEl);
 const messageFor=(a,kind)=>{
   const base={role:byId.get(a.job_id)?.canonical_title||a.metadata?.role||"la posizione",company:brandOf(a)||"il vostro team",contact:a.metadata?.contact_name||"",name:myName};
   const step=stepOf(a),at=a.metadata?.step_at||a.next_action_at;
   if(kind==="thank_you")return {title:"Messaggio di ringraziamento",...thankYouMessage({...base,interviewAt:at,step})};
   if(kind==="follow_up_interview")return {title:"Sollecito dopo il colloquio",...followUpAfterInterview({...base,interviewAt:at,step})};
   return {title:"Sollecito sulla candidatura",...followUpAfterApplication({...base,appliedAt:a.applied_at})};
 };
 document.querySelectorAll("[data-ag-close]").forEach(b=>b.onclick=()=>{if(!active(b)||pending)return;const p=b.closest(".agPanel");if(p)p.hidden=true});
 document.querySelectorAll("[data-ag-do]").forEach(b=>b.onclick=async()=>{
   if(!active(b)||pending)return;
   const a=byAppId.get(b.dataset.id),card=cardOf(b);if(!a||!card)return;
   const what=b.dataset.agDo;
   if(what==="next"||what==="details"||what==="outcome"){openPanel(card,what);return}
   if(what==="sent"){const nowIso=new Date().toISOString();if(await save(a,{...appliedPayload(nowIso,a.metadata||{}),metadata:{...appliedPayload(nowIso,a.metadata||{}).metadata,step:"applied"}},null,b))reload();return}
   if(what==="ics"){const j=byId.get(a.job_id),at=a.metadata?.step_at||a.next_action_at;if(!at)return;
     const ics=icsFor({title:STEP_LABEL[stepOf(a)]+": "+title(a),at,description:"Rileggi il dossier su HUNT prima dell’incontro.",url:j?.primary_apply_url||""});
     const link=document.createElement("a");link.href=URL.createObjectURL(new Blob([ics],{type:"text/calendar"}));link.download="hunt-colloquio.ics";document.body.appendChild(link);link.click();link.remove();return}
   if(what==="message"){
     const m=messageFor(a,b.dataset.kind),p=openPanel(card,"message");
     p.dataset.kind=b.dataset.kind;p.querySelector("[data-msg-title]").textContent=m.title;
     p.querySelector('[data-f="msg_subject"]').value=m.subject;p.querySelector('[data-f="msg_body"]').value=m.body;
     const refresh=()=>{p.querySelector("[data-ag-mailto]").href=mailtoLink({subject:p.querySelector('[data-f="msg_subject"]').value,body:p.querySelector('[data-f="msg_body"]').value})};
     refresh();p.querySelectorAll("input,textarea").forEach(x=>x.oninput=refresh);
     p.querySelector("[data-ag-mailto]").onclick=e=>{if(!active(b))e.preventDefault()};
   }
 });
 document.querySelectorAll("[data-ag-copy]").forEach(b=>b.onclick=async()=>{
   if(!active(b))return;
   const p=b.closest(".agPanel"),out=p.querySelector("[data-ag-msg]");
   try{await navigator.clipboard.writeText(p.querySelector('[data-f="msg_subject"]').value+"\n\n"+p.querySelector('[data-f="msg_body"]').value);if(active(b))out.textContent="Copiato"}catch{if(active(b))out.textContent="Seleziona il testo e copialo a mano"}
 });
 document.querySelectorAll("[data-ag-sent]").forEach(b=>b.onclick=async()=>{
   if(!active(b)||pending)return;
   const a=byAppId.get(b.dataset.agSent),p=b.closest(".agPanel");if(!a)return;
   const kind=p.dataset.kind,nowIso=new Date().toISOString();
   const history=[...(a.metadata?.history||[]),{at:nowIso,sent:kind}];
   const meta={...(a.metadata||{}),history,...(kind==="thank_you"?{thanked:true}:{})};
   // After a follow-up, the next reminder comes a week later.
   const next=kind==="thank_you"?a.next_action_at:new Date(Date.now()+7*86400000).toISOString();
   if(await save(a,{metadata:{...meta,next_action_kind:kind==="thank_you"?a.metadata?.next_action_kind:"follow_up"},next_action_at:next},p.querySelector("[data-ag-msg]"),b))reload();
 });
 document.querySelectorAll("[data-ag-save-next]").forEach(b=>b.onclick=async()=>{
   if(!active(b)||pending)return;
   const a=byAppId.get(b.dataset.agSaveNext),card=cardOf(b),p=b.closest(".agPanel");if(!a)return;
   const step=p.querySelector('[data-f="step"]').value,when=p.querySelector('[data-f="step_at"]').value,contact=p.querySelector('[data-f="contact"]').value.trim();
   const out=p.querySelector("[data-ag-msg]");
   if(!when){out.textContent="Inserisci la data";return}
   const at=new Date(when).toISOString(),nowIso=new Date().toISOString();
   const meta={...(a.metadata||{}),step,step_at:at,thanked:false,contact_name:contact||a.metadata?.contact_name||"",next_action_kind:step==="offer"?"deadline":"interview",history:[...(a.metadata?.history||[]),{at:nowIso,step,step_at:at}]};
   if(await save(a,{status:statusForStep(step),next_action_at:at,metadata:meta},out,b))reload();
 });
 document.querySelectorAll("[data-ag-outcome]").forEach(b=>b.onclick=async()=>{
   if(!active(b)||pending)return;
   const a=byAppId.get(b.dataset.id);if(!a)return;
   const o=b.dataset.agOutcome,nowIso=new Date().toISOString();
   if(STEP_LABEL[o]){ // next interview step or offer: ask for its date
     const card=cardOf(b),p=openPanel(card,"next");p.querySelector('[data-f="step"]').value=o;
     p.querySelector("h4").textContent=o==="offer"?"Entro quando devi rispondere all’offerta?":"Quando è il "+(STEP_LABEL[o]||"colloquio").toLowerCase()+"?";
     p.querySelector('[data-f="step_at"]').focus();return;
   }
   const meta={...(a.metadata||{}),step:"outcome",outcome:o,next_action_kind:null,history:[...(a.metadata?.history||[]),{at:nowIso,outcome:o}]};
   if(await save(a,{status:statusForStep("outcome",o),next_action_at:null,metadata:meta},null,b))reload();
 });
 document.querySelectorAll("[data-ag-save-details]").forEach(b=>b.onclick=async()=>{
   if(!active(b)||pending)return;
   const a=byAppId.get(b.dataset.agSaveDetails),p=b.closest(".agPanel");if(!a)return;
   const d=p.querySelector('[data-f="applied_at"]').value;
   if(await save(a,{applied_at:d?new Date(d+"T09:00:00").toISOString():a.applied_at,notes:p.querySelector('[data-f="notes"]').value||null,metadata:{...(a.metadata||{}),contact_name:p.querySelector('[data-f="contact_d"]').value.trim()}},p.querySelector("[data-ag-msg]"),b))reload();
 });
 };
 draw();
}

/* Spontanee: rebuild the original HUNT folder using public evidence and private drafts. */
let outreachCache={leads:[],drafts:{},cvs:[],person:{},preferences:{},selectedCv:{},owner:null};
async function renderOutreach(){
 if(!currentUser)return false;
 const owner=currentUser.id,isCurrent=beginPrivateView();
 currentView="outreach";
 const [curatedRes,brandSourcesRes,contactsRes,signalsRes,draftsRes,cvsRes,personRes,preferencesRes,careerRes,autoRes]=await Promise.all([
   fetch("../data/outreach_signals_public.json?v=20261211-contatti",{cache:"no-store"}).then(async r=>r.ok?await r.json():[]).catch(()=>[]),
   fetch("../data/outreach_brand_sources.json?v=20261211-fresh",{cache:"no-store"}).then(async r=>r.ok?await r.json():{}).catch(()=>({})),
   // Emails written on the brands' official sites (radar/contacts.py, daily).
   fetch("../data/outreach_contacts.json",{cache:"no-store"}).then(async r=>r.ok?await r.json():{}).catch(()=>({})),
   supabase.from("company_signals").select("id,signal_type,title,summary,source_url,published_at,detected_at,companies(name,is_independent,size_band,careers_url)").order("published_at",{ascending:false,nullsFirst:false}).limit(200),
   supabase.from("user_outreach_drafts").select("outreach_key,brand_name,subject,email_body,status,updated_at,cv_id").eq("user_id",currentUser.id),
   supabase.from("user_cvs").select("id,name,is_default,parsed_profile,target_role_families").eq("user_id",currentUser.id).eq("active",true),
   supabase.from("profiles").select("display_name,first_name,last_name,seniority").eq("user_id",currentUser.id).maybeSingle(),
   supabase.from("user_personalization").select("career_goal,communication_style,interest_areas,avoid_role_traits").eq("user_id",currentUser.id).maybeSingle(),
  supabase.from("career_preferences").select("primary_role_families,preferred_locations,relocation_locations,preferred_brands,excluded_brands,preferences").eq("user_id",currentUser.id).maybeSingle(),
  // Found automatically every 6 hours in the Fashion News (public data).
  supabase.from("outreach_auto_signals").select("lead").order("latest_at",{ascending:false}).limit(150)
 ]);
 if(!isCurrent())return false;
 // Hand-checked brands come last so they win over an automatic entry of the same brand.
 const allCurated=[...(autoRes.data||[]).map(x=>x.lead).filter(Boolean),...(Array.isArray(curatedRes)?curatedRes:[])];
 const baseLeads=rankOutreachByPlaces(
   filterOutreachForMember(buildOutreachLeads(allCurated,signalsRes.data||[]),careerRes.data?.primary_role_families||[])
    .filter(l=>!brandMatches(l.brand,careerRes.data?.excluded_brands||[])&&!avoidedSector({},l.brand,careerRes.data?.preferences?.avoid_sectors)),
   careerRes.data?.preferred_locations||[],careerRes.data?.relocation_locations||[]);
 // Lookup all currently displayed brands together; no per-brand jobs query and
 // no CV or posting bodies. Existing drafts and the spontaneous route stay intact.
 const currentDrafts=Object.fromEntries((draftsRes.data||[]).map(d=>[d.outreach_key,d]));
 const vacancyLeads=baseLeads.filter(l=>currentDrafts[l.key]?.status!=="archived");
 const vacancyPromise=careerRes.error||personRes.error||preferencesRes.error||draftsRes.error
   ?Promise.resolve(Object.fromEntries(vacancyLeads.map(l=>[l.key,{status:"unavailable",jobs:[]}])))
   :resolveDirectVacancies(supabase,vacancyLeads,{...(careerRes.data||{}),avoid_role_traits:preferencesRes.data?.avoid_role_traits||[]},personRes.data?.seniority,owner);
 // A small brand can be buried among thousands of general news results.
 const [directVacancies,newsMatches]=await Promise.all([vacancyPromise,Promise.all(baseLeads.map(async lead=>{
   const term=String(lead.brand||"").replace(/[%_,().]/g," ").trim().slice(0,80);
   if(!term)return {key:lead.key,data:[]};
   try{
     const result=await supabase.from("world_news_items").select("title,summary,url,published_at").or("title.ilike.%"+term+"%,summary.ilike.%"+term+"%").order("published_at",{ascending:false,nullsFirst:false}).limit(20);
     return {key:lead.key,data:result.data||[],error:result.error};
   }catch(e){return {key:lead.key,data:[],error:e}}
 }))]);
 if(!isCurrent())return false;
 const allLeads=enrichOutreachLeads(baseLeads.map(lead=>{
   const match=newsMatches.find(x=>x.key===lead.key);
   return {...attachBrandNews([lead],match?.data||[])[0],directVacancies:directVacancies[lead.key]};
 }),brandSourcesRes||{});
 const siteEmails=contactsRes?.brands||{};
 for(const lead of allLeads){
   const found=siteEmails[String(lead.brand||"").toLowerCase().replace(/[^a-z0-9]+/g,"")];
   if(lead.contactEmail||!found?.email||!found.source_url)continue;
   lead.contactEmail=found.email;lead.contactSourceUrl=found.source_url;
   lead.contactKind=found.kind==="hr"?"Email per le candidature, scritta sul sito ufficiale":"Email generale del brand, scritta sul sito ufficiale (non è un indirizzo HR)";
 }
 const drafts=Object.fromEntries((draftsRes.data||[]).map(d=>[d.outreach_key,d]));
 // «Ignora» (user, 16/12/2026): an ignored brand is stored as an archived draft
 // (nothing is deleted) and leaves the list; «Mostra di nuovo» brings it back.
 const ignored=allLeads.filter(l=>drafts[l.key]?.status==="archived");
 const leads=allLeads.filter(l=>drafts[l.key]?.status!=="archived");
 const history=savedOutreachHistory(allLeads,drafts);
 outreachCache={leads,drafts,cvs:(cvsRes.data||[]).map(cv=>({...cv,parsed_profile:withDeclaredLanguages(withCvGaps(cv.parsed_profile||{}),careerRes.data||{})})),person:personRes.data||{},preferences:{...(preferencesRes.data||{}),availability:availabilitySentence(careerRes.data||{})},career:careerRes.data||{},selectedCv:{},owner};
 const errors=[signalsRes.error,draftsRes.error,cvsRes.error,careerRes.error].filter(Boolean).map(e=>e.message);
 const ignoredBox=list=>list.length?'<details class="outIgnored"><summary>'+(list.length===1?"1 brand ignorato":list.length+" brand ignorati")+'</summary>'+list.map(l=>'<div class="outIgnoredRow"><span>'+esc(l.brand)+'</span><button type="button" data-outreach-restore="'+esc(l.key)+'">Mostra di nuovo</button></div>').join("")+'</details>':"";
 app.innerHTML=shell('<div class="outPage"><div class="eyebrow">HUNT / Ricerca brand</div>'+
 '<header class="outPageHeader"><h1>Brand da contattare</h1><p>HUNT individua occasioni concrete per presentarti a marchi indipendenti ed emergenti, anche quando non pubblicano un annuncio.</p></header>'+
 '<div class="outAbout">I brand seguono le aree professionali e le città che hai scelto (prima le tue città, poi quelle per un trasferimento; puoi cambiarle dal Profilo) e compaiono solo con una notizia degli ultimi 45 giorni. I segnali non confermano assunzioni: verifica sempre le fonti e il canale ufficiale. '+(!(cvsRes.data||[]).length?'Puoi esplorare anche senza CV, ma una candidatura personale richiede esperienze documentate.':'')+'</div>'+
 (errors.length?'<div class="msg bad">Alcuni dati non sono disponibili: '+esc(errors.join(" · "))+'</div>':"")+
 (leads.length?renderOutreachCards(leads,drafts)+ignoredBox(ignored):ignored.length?ignoredBox(ignored):'<section class="outEmpty"><h2>Nessun brand con notizie recenti per le tue aree e città.</h2><p>HUNT mostra solo brand con uno sviluppo concreto negli ultimi 45 giorni (un negozio, un pop-up, un nuovo mercato): una notizia di mesi fa non è più un buon motivo per scrivere. La lista si aggiorna ogni giorno.</p></section>')+renderOutreachHistory(history)+'</div>');
 bindNav();
 document.querySelectorAll("[data-outreach-open]").forEach(button=>button.onclick=()=>openOutreachFolder(button.dataset.outreachOpen));
 const setOutreachStatus=async(key,status)=>{
   if(!isCurrent())return;
   const lead=allLeads.find(l=>l.key===key);if(!lead)return;
   const assertCurrent=()=>{if(!isCurrent()||currentUser?.id!==owner)throw new Error("Sessione cambiata.")};
   const {error}=await persistOutreachDraft(privateAccountClient(owner,assertCurrent),{user_id:owner,outreach_key:key,brand_name:lead.brand,status,updated_at:new Date().toISOString()},drafts[key]||null);
   if(!isCurrent())return;
   if(error){alert("Non riesco a salvare: "+error.message);renderOutreach();return}
   renderOutreach();
 };
 document.querySelectorAll("[data-outreach-ignore]").forEach(b=>b.onclick=()=>{b.disabled=true;setOutreachStatus(b.dataset.outreachIgnore,"archived")});
 document.querySelectorAll("[data-outreach-restore]").forEach(b=>b.onclick=()=>{b.disabled=true;setOutreachStatus(b.dataset.outreachRestore,"preparing")});
 return true;
}
function openOutreachFolder(key){
 if(!currentUser||outreachCache.owner!==currentUser.id)return;
 const isCurrent=beginPrivateView(),owner=currentUser.id;
 currentView="outreach";
 const lead=outreachCache.leads.find(item=>item.key===key);
 const draft=outreachCache.drafts[key]||null;
 if(!lead){
  if(!isSavedOutreachRecord(draft)){
   app.innerHTML=shell('<div class="outFolder"><button type="button" class="textBack" data-outreach-back>← Brand da contattare</button><p class="msg bad">La candidatura salvata non è disponibile. Aggiorna la lista.</p></div>');
  }else{
   app.innerHTML=shell(renderOutreachHistoryFolder(draft));
   const copy=app.querySelector("[data-outreach-history-copy]");
   if(copy)copy.onclick=async()=>{
    if(!isCurrent()||currentUser?.id!==owner)return;
    const notice=app.querySelector("#outHistoryNotice");
    try{await navigator.clipboard.writeText("Oggetto: "+String(draft.subject||"")+"\n\n"+String(draft.email_body||""));if(isCurrent())notice.textContent="Testo copiato. HUNT non ha inviato nulla."}
    catch{if(isCurrent())notice.textContent="Copia non disponibile: seleziona il testo e copialo manualmente."}
   };
  }
  bindNav();
  const back=app.querySelector("[data-outreach-back]");if(back)back.onclick=renderOutreach;
  return;
 }
 const cvs=outreachCache.cvs,person=outreachCache.person,preferences=outreachCache.preferences;
 const cvId=outreachCache.selectedCv[key]||(draft?.cv_id&&cvs.some(c=>c.id===draft.cv_id)?draft.cv_id:null)||chooseOutreachCv(cvs,lead.area,lead)?.id||"";
 app.innerHTML=shell(renderOutreachFolder(lead,{cvs,cvId,draft,person,preferences,career:outreachCache.career||{}}));
 bindNav();
 const back=app.querySelector("[data-outreach-back]");
 if(back)back.onclick=renderOutreach;
 const validTabs=["reason","application","news"];
 const setOutreachTab=name=>{
   const selected=validTabs.includes(name)?name:"reason";
   app.querySelectorAll("[data-outreach-panel]").forEach(panel=>{
     const active=panel.dataset.outreachPanel===selected;
     panel.hidden=!active;
     panel.classList.toggle("is-visible",active);
   });
   app.querySelectorAll('.outSectionNav [role="tab"]').forEach(tab=>{
     const active=tab.dataset.outreachJump===selected;
     tab.classList.toggle("active",active);
     tab.setAttribute("aria-selected",String(active));
     tab.tabIndex=active?0:-1;
   });
   app.querySelector(".outSectionNav")?.scrollIntoView({behavior:"smooth",block:"start"});
 };
 app.querySelectorAll("[data-outreach-jump]").forEach(button=>button.onclick=()=>{
   setOutreachTab(button.dataset.outreachJump);
 });
 app.querySelectorAll('.outSectionNav [role="tab"]').forEach((tab,index,tabs)=>{
   tab.onkeydown=e=>{
     if(!["ArrowRight","ArrowLeft","Home","End"].includes(e.key))return;
     e.preventDefault();
     const next=e.key==="Home"?0:e.key==="End"?tabs.length-1:(index+(e.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;
     setOutreachTab(tabs[next].dataset.outreachJump);
     tabs[next].focus();
   };
 });
 app.querySelectorAll("[data-outreach-news-filter]").forEach(button=>button.onclick=()=>{
   const kind=button.dataset.outreachNewsFilter||"all";
   let visible=0;
   app.querySelectorAll("[data-outreach-news-kind]").forEach(item=>{
     const match=kind==="all"||item.dataset.outreachNewsKind===kind;
     item.hidden=!match;
     if(match)visible++;
   });
   app.querySelectorAll("[data-outreach-news-filter]").forEach(x=>x.classList.toggle("active",x===button));
   const count=app.querySelector("#outNewsCounter");
   if(count)count.textContent=visible+" notizie e segnali mostrati"+(kind==="all"?"":" · "+button.textContent.trim());
 });
 const allNews=app.querySelector("[data-outreach-all-news]");
 if(allNews)allNews.onclick=()=>{currentView="radar";renderWorldRadar()};
 const cv=app.querySelector("#outCvChoice"),subject=app.querySelector("#outSubject"),body=app.querySelector("#outBody"),notice=app.querySelector("#outSaveState");
 const cvExplanation=app.querySelector("#outCvReason");
 const cvEvidence=app.querySelector("#outCvEvidence"),brandEvidence=app.querySelector("#outBrandEvidence");
 const say=(message,bad=false)=>{if(!notice)return;notice.textContent=message;notice.classList.toggle("is-error",bad)};
 let activeCvId=cv?.value||"";
 // An existing draft keeps its original CV reference until explicit regeneration,
 // even if the original CV was removed and the visible selector has a fallback.
 let letterCvId=draft&&(draft.subject||draft.email_body)?draft.cv_id||null:activeCvId;
 if(draft&&(draft.subject||draft.email_body)&&letterCvId!==activeCvId)say("Il CV originale della bozza non è disponibile. Il testo e il riferimento salvati restano invariati finché non generi una nuova versione.");
 let pendingSave=false;
 const selectedById=id=>cvs.find(x=>x.id===id)||null;
 const draftFor=id=>composeOutreachEmail(lead,selectedById(id),person,preferences);
 const refreshCvExplanation=id=>{
   const selected=selectedById(id);
   if(cvExplanation)cvExplanation.textContent=describeOutreachCv(selected,lead.area).text;
   if(cvEvidence)cvEvidence.innerHTML=renderOutreachCvInsight(lead,selected,cvs);
   if(brandEvidence)brandEvidence.innerHTML=renderOutreachBrandEvidence(lead,selected);
 };
 const replaceWithCv=id=>{
   const next=draftFor(id);
   subject.value=next.subject;body.value=next.body;
   activeCvId=id;
   letterCvId=id||null;
   outreachCache.selectedCv[key]=id;
   refreshCvExplanation(id);
   say(next.verifiedCv?"Email aggiornata con esperienza, progetti e obiettivi del CV selezionato.":"Testo aggiornato. Questo CV non ha dati verificati, quindi non sono state aggiunte esperienze.");
 };
 if(cv)cv.onchange=()=>{
   const nextId=cv.value,original=draftFor(activeCvId);
   const wasEdited=subject.value!==original.subject||body.value!==original.body;
   if(wasEdited&&!window.confirm("Questa email contiene modifiche tue. Cambiare CV crea un nuovo testo e sostituisce quello visibile. Vuoi continuare?")){
     cv.value=activeCvId;return;
   }
   replaceWithCv(nextId);
 };
 const regenerate=app.querySelector("[data-outreach-regenerate]");
 if(regenerate)regenerate.onclick=()=>{
   const next=draftFor(cv?.value||"");
   if((subject.value!==next.subject||body.value!==next.body)&&!window.confirm("Ripristinando il testo suggerito perderai le modifiche visualizzate. Continuare?"))return;
   replaceWithCv(cv?.value||"");
 };
 const mailto=app.querySelector("[data-outreach-mailto]");
 if(mailto)mailto.onclick=()=>{
   if(!lead.contactEmail)return;
   const url="mailto:"+encodeURIComponent(lead.contactEmail)+"?subject="+encodeURIComponent(subject.value)+"&body="+encodeURIComponent(body.value);
   window.location.href=url; // Opens the user's mail app: it does not send.
 };
 const copy=app.querySelector("[data-outreach-copy]");
 if(copy)copy.onclick=async()=>{
   try{await navigator.clipboard.writeText("Oggetto: "+subject.value+"\n\n"+body.value);say("Oggetto e testo copiati. HUNT non ha inviato nessuna email.")}
   catch(e){say("Copia non disponibile: seleziona il testo e copialo manualmente.",true)}
 };
 app.querySelectorAll("[data-outreach-save]").forEach(button=>button.onclick=async()=>{
   const status=button.dataset.outreachSave;
   if(pendingSave||!isCurrent()||currentUser?.id!==owner)return;
   const expected=outreachCache.drafts[key]||null;
   if(expected?.status==="applied"){say("Questa candidatura è già registrata come inviata. Il testo e la data salvati non cambiano.",true);return}
   if(status==="applied"&&!window.confirm("Confermi di aver già inviato personalmente questa candidatura? HUNT non invia messaggi."))return;
   if(!isCurrent())return;
   const payload={user_id:owner,outreach_key:lead.key,brand_name:lead.brand,cv_id:letterCvId,subject:subject.value.trim(),email_body:body.value.trim(),status,updated_at:new Date().toISOString()};
   const assertCurrent=()=>{if(!isCurrent()||currentUser?.id!==owner)throw new Error("Sessione cambiata.")};
   const controls=[...app.querySelectorAll("[data-outreach-save]")];
   pendingSave=true;controls.forEach(b=>b.disabled=true);
   const {data,error}=await persistOutreachDraft(privateAccountClient(owner,assertCurrent),payload,expected);
   if(!isCurrent())return;
   pendingSave=false;controls.forEach(b=>b.disabled=false);
   if(error){say("Non è stato possibile salvare: "+error.message,true);return}
   outreachCache.drafts[key]={...expected,...payload,...data};
   say(status==="applied"?"Candidatura registrata come inviata. La ritrovi in Candidature.":"Bozza salvata nel tuo account HUNT.");
 });
}

const RADAR_TYPES={
  retail_expansion:["Retail & aperture","Espansione o presenza commerciale"],
  leadership:["Leadership","Nuove responsabilità e organizzazione"],
  results:["Risultati","Andamento e priorità aziendali"],
  strategy:["Strategia","Decisioni e direzione del brand"],
  product:["Prodotto","Collezioni, categorie e lanci"],
  sustainability:["Sostenibilità","Progetti e impegni aziendali"],
  industry:["News dal mondo","Aggiornamenti dai media internazionali"],
  news:["Altre notizie","Contesto e aggiornamenti"]
};
function safeRadarUrl(raw){
  try{const u=new URL(String(raw));return ["https:","http:"].includes(u.protocol)?u.href:null}
  catch{return null}
}
function worldRadarIsCurrent(owner,request){
  return currentUser?.id===owner&&currentView==="radar"&&request===worldRadarRequest;
}
function trackWorldRadarWrite(owner,promise){
  let pending=worldRadarWrites.get(owner);
  if(!pending){pending=new Set();worldRadarWrites.set(owner,pending)}
  pending.add(promise);
  const done=()=>{pending.delete(promise);if(!pending.size&&worldRadarWrites.get(owner)===pending)worldRadarWrites.delete(owner)};
  promise.then(done,done);
  return promise;
}
async function renderWorldRadar(){
  const owner=currentUser?.id;
  if(!owner)return;
  invalidatePrivateViews();
  currentView="radar";
  const request=++worldRadarRequest;
  const isCurrent=()=>worldRadarIsCurrent(owner,request);
  app.innerHTML=shell('<div class="worldRadar"><h1>Fashion News</h1><p class="lead" role="status">Aggiornamento delle notizie…</p></div>');
  bindNav();
  // A return to this view waits only for this account's outstanding read writes,
  // so a refresh cannot race and redisplay a just-marked article as unread.
  await Promise.allSettled([...(worldRadarWrites.get(owner)||[])]);
  if(!isCurrent())return;
  try{
    const snapshot=await fetchWorldNewsSnapshot(supabase,owner,isCurrent);
    if(snapshot&&isCurrent())paintWorldRadar(snapshot,request);
  }catch(error){
    if(!isCurrent())return;
    app.innerHTML=shell('<div class="worldRadar"><h1>Fashion News</h1><p class="msg bad">'+esc(serviceErrorMessage(error))+'</p><button id="radarRetry" type="button" class="worldReadToggle">Riprova</button></div>');
    bindNav();
    document.getElementById("radarRetry").onclick=renderWorldRadar;
  }
}
function paintWorldRadar(snapshot,request){
  const owner=snapshot.owner;
  const isCurrent=()=>worldRadarIsCurrent(owner,request);
  if(!isCurrent())return;
  const {myCities,error,readError,partialSources,personalError,pending,writeError}=snapshot;
  const {unread,baseList,personal,brands,types,rows,readKnown,effectiveShowRead}=selectWorldNews(snapshot,{
    showRead:radarShowRead,forYou:radarForYou,signalFilter:radarSignalFilter,companyFilter:radarCompanyFilter
  });
  const options=(items,chosen,labels)=>items.map(x=>`<option value="${esc(x)}" ${x===chosen?"selected":""}>${esc(labels?.[x]||x)}</option>`).join("");
  const cards=rows.map(s=>{
    const category=RADAR_TYPES[s.signal_type]||RADAR_TYPES.news;
    const url=safeRadarUrl(s.source_url);
    const date=s.published_at?new Date(s.published_at):null;
    const dateText=date&&!isNaN(date.getTime())?date.toLocaleDateString("it-IT"):"Data da verificare";
    return `<article class="worldSignal">
      <div class="worldSignalMeta"><span class="worldSignalBrand">${esc(s.companies?.name||s.source_name||"Fonte")}</span><span>${esc(category[0])}</span><span>${esc(s.region==="aziende"?"Fonte aziendale":s.region||"Internazionale")}</span><span>${esc(dateText)}</span></div>
      <h2>${esc(s.title)}</h2>
      ${s.summary?`<p class="worldSignalSummary">${esc(s.summary)}</p>`:""}
      <div class="worldSignalBottom"><span>${esc(category[1])} · Fonte: ${esc(s.source_name||"Sito di origine")}</span>
        <div class="worldSignalActions">
          ${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Leggi la fonte ↗</a>`:""}
          <button type="button" class="worldReadAction" data-news-action="${effectiveShowRead?"unread":"read"}" data-news-kind="${esc(s.kind)}" data-news-id="${esc(s.id)}" ${!readKnown||pending.has(newsReadKey(s.kind,s.id))?"disabled":""}>${pending.has(newsReadKey(s.kind,s.id))?"Salvataggio…":effectiveShowRead?"Ripristina":"✓ Letto"}</button>
        </div>
      </div>
    </article>`;
  }).join("");
  app.innerHTML=shell(`<div class="worldRadar">
    <div class="eyebrow">Fashion & Luxury Intelligence</div>
    <h1>Fashion News</h1>
    <p class="lead">Notizie dal fashion e dal lusso nel mondo: stampa internazionale, mercati e comunicazioni ufficiali dei brand. Ogni aggiornamento rimanda alla fonte originale.</p>
    <div class="worldRadarToolbar section">
      <div class="newsScope" role="group" aria-label="Quali notizie mostrare">
        <button type="button" class="${radarForYou?"active":""}" data-news-scope="mine">Per te${personal.length?" ("+personal.length+")":""}</button>
        <button type="button" class="${radarForYou?"":"active"}" data-news-scope="all">Tutte (${baseList.length})</button>
      </div>
      <strong>${readKnown?unread.length+" da leggere · ":"Stato di lettura non disponibile · "}${rows.length} ${effectiveShowRead?"lette":"mostrate"}</strong>
      <div class="worldRadarFilters">
        <label>Argomento <select id="radarType"><option value="all">Tutti</option>${options(types,radarSignalFilter,Object.fromEntries(Object.entries(RADAR_TYPES).map(([k,v])=>[k,v[0]])))}</select></label>
        <label>Fonte / azienda <select id="radarCompany"><option value="all">Tutte</option>${options(brands,radarCompanyFilter)}</select></label>
        <button type="button" id="radarReadToggle" class="worldReadToggle" ${readKnown?"":"disabled"}>${effectiveShowRead?"← Torna alle notizie da leggere":"Archivio lette"}</button>
        <button type="button" id="radarRefresh" class="worldReadToggle" ${pending.size?"disabled":""}>Aggiorna</button>
      </div>
    </div>
    ${radarForYou?`<p class="newsScopeNote">${personalError?"Alcune preferenze non sono disponibili: la selezione può essere incompleta.":personal.length?"Notizie che parlano delle tue città ("+esc(myCities.join(", "))+") o dei brand delle posizioni scelte per te.":"Nessuna notizia recente sulle tue città o sui tuoi brand: ti mostriamo tutte le notizie disponibili."}</p>`:""}
    ${partialSources?`<p class="worldReadError">Alcune fonti non sono disponibili: il feed è parziale.</p>`:""}
    ${readError?`<p id="radarReadError" class="worldReadError" role="alert">Non riesco a caricare lo stato di lettura: ${esc(readError.message)}. Puoi consultare le notizie e riprovare con Aggiorna.</p>`:writeError?`<p id="radarReadError" class="worldReadError" role="alert">Impossibile aggiornare la notizia: ${esc(writeError)}</p>`:`<p id="radarReadError" class="worldReadError" role="alert" hidden></p>`}
    <section class="worldRadarList">${error?`<div class="msg bad">${esc(error.message)}</div>`:(cards||`<div class="emptyState"><h3>${!readKnown?"Nessuna notizia disponibile con questi filtri.":effectiveShowRead?"Nessuna notizia letta con questi filtri.":"Nessuna notizia da leggere con questi filtri."}</h3><p>${effectiveShowRead?"Torna alle novità da leggere oppure cambia i filtri.":"Usa Aggiorna o cambia i filtri per consultare le notizie disponibili."}</p></div>`)}</section>
    <p class="worldRadarFoot">Fonti ufficiali e testate internazionali monitorate a rotazione. Le notizie non sono prove di assunzione: verifica sempre il link originale.</p>
  </div>`);
  bindNav();
  const type=document.getElementById("radarType"),company=document.getElementById("radarCompany");
  const repaint=()=>paintWorldRadar(snapshot,request);
  if(type)type.onchange=()=>{if(!isCurrent())return;radarSignalFilter=type.value;repaint()};
  if(company)company.onchange=()=>{if(!isCurrent())return;radarCompanyFilter=company.value;repaint()};
  document.querySelectorAll("[data-news-scope]").forEach(b=>b.onclick=()=>{if(!isCurrent())return;radarForYou=b.dataset.newsScope==="mine";repaint()});
  const toggle=document.getElementById("radarReadToggle"),refresh=document.getElementById("radarRefresh");
  if(toggle)toggle.onclick=()=>{if(!isCurrent()||!readKnown)return;radarShowRead=!radarShowRead;repaint()};
  if(refresh)refresh.onclick=()=>{if(isCurrent()&&!pending.size)renderWorldRadar()};
  document.querySelectorAll("[data-news-action]").forEach(button=>button.onclick=async()=>{
    if(!isCurrent()||!readKnown)return;
    const kind=button.dataset.newsKind,id=button.dataset.newsId,action=button.dataset.newsAction;
    if(pending.has(newsReadKey(kind,id)))return;
    const writing=trackWorldRadarWrite(owner,saveWorldNewsRead(supabase,snapshot,{kind,id,action},currentUser?.id));
    repaint();
    await writing;
    if(isCurrent())repaint();
  });
}

async function renderProfile(fromJobId=null,notice=""){
 if(!currentUser)return;
 const isCurrent=beginPrivateView();
 currentView="profile";
 const [p,pref]=await Promise.all([
  getProfile(),
  supabase.from("career_preferences").select("*").eq("user_id",currentUser.id).maybeSingle()
 ]);
 if(!isCurrent())return;
 const roles=pref.data?.primary_role_families||[];
 const homes=pref.data?.preferred_locations||[],moves=pref.data?.relocation_locations||[];
 app.innerHTML=shell(`<div class="profilePage profileWorkspacePage">
  <header class="profileWorkspaceHeading">
    <div><div class="eyebrow">Il tuo spazio</div><h1>Profilo e curriculum</h1>
      <p>Gestisci le tue versioni del CV e controlla le informazioni utilizzate da HUNT per le candidature.</p></div>
    <div class="profileHeaderActions">
      ${fromJobId?`<button class="profileBackToJob" id="profileBackToJob">← Torna alla posizione</button>`:""}
      <button class="profileEditChoices" type="button" id="configurePush" aria-controls="pushBox">Configura notifiche</button>
      <button class="profileSignout" id="logoutBtn">Esci</button>
    </div>
  </header>
  <div class="profileAccountStrip"><span><strong>${esc(p?.display_name||"Profilo personale")}</strong><small>${esc(currentUser.email||"")}</small></span>
   <span><small>Aree di interesse</small><strong>${esc(Array.isArray(roles)&&roles.length?roles.slice(0,3).join(" · ")+(roles.length>3?" +"+(roles.length-3):""):"Da definire")}</strong></span>
   <span><small>Città</small><strong>${esc(homes.length?homes.join(" · "):"Da definire")}${moves.length?'</strong><small>Trasferimento: '+esc(moves.join(" · "))+'</small>':"</strong>"}</span>
   <button class="profileEditChoices" id="editChoices" type="button">Modifica aree e città</button>
   <button class="profileEditChoices" id="editPreferences" type="button">Modifica preferenze</button></div>
  ${notice?'<div class="msg good">'+esc(notice)+'</div>':""}
  <section class="learnedBox" id="learnedBox" aria-label="Cosa HUNT ha imparato da te"></section>
  <section class="pushBox" id="pushBox" aria-label="Notifiche sul telefono"></section>
  <div id="cvManagerRoot"><p class="lead">Apertura del tuo archivio CV…</p></div>
  <section class="deleteBox" aria-label="Elimina il mio account">
   <h2>Elimina il mio account</h2>
   <p>Cancella per sempre account, CV caricati, candidature, lettere, preferenze e notifiche. Non si può annullare.</p>
   <button type="button" class="deleteOpen" id="deleteOpen">Elimina il mio account</button>
   <div class="deleteConfirm" id="deleteConfirm" hidden>
    <label>Per confermare scrivi <strong>ELIMINA</strong><input class="input" id="deleteWord" autocomplete="off"></label>
    <div class="pushActions"><button type="button" class="agSecondary" id="deleteCancel">Annulla</button><button type="button" class="deleteFinal" id="deleteFinal" disabled>Elimina definitivamente</button></div>
    <span class="pushMsg" id="deleteMsg"></span>
   </div>
  </section>
 </div>`);
 bindNav();
 document.getElementById("logoutBtn").onclick=logout;
 document.getElementById("configurePush").onclick=()=>document.getElementById("pushBox")?.scrollIntoView({behavior:"smooth",block:"center"});
 document.getElementById("editChoices").onclick=()=>onboardingView(p,pref.data||{});
 mountPushBox(pref.data||{},isCurrent,currentUser.id).catch(()=>{});
 mountLearnedBox().catch(()=>{});
 document.getElementById("editPreferences").onclick=async()=>{const preferences=await getPersonalization().catch(()=>null);if(isCurrent())personalizationView(p,preferences,true)};
 const owner=currentUser.id,delBox=document.getElementById("deleteConfirm"),delWord=document.getElementById("deleteWord"),delFinal=document.getElementById("deleteFinal"),delOpen=document.getElementById("deleteOpen"),delCancel=document.getElementById("deleteCancel");
 let deleting=false;
 const deletionCurrent=()=>isCurrent()&&currentUser?.id===owner&&delFinal.isConnected;
 const assertDeletionCurrent=()=>{if(!deletionCurrent())throw new Error("Sessione o schermata cambiata.")};
 delOpen.onclick=()=>{if(!deletionCurrent()||deleting)return;delBox.hidden=false;delWord.focus()};
 delCancel.onclick=()=>{if(!deletionCurrent()||deleting)return;delBox.hidden=true;delWord.value="";delFinal.disabled=true};
 delWord.oninput=()=>{delFinal.disabled=deleting||delWord.value.trim().toUpperCase()!=="ELIMINA"};
 delFinal.onclick=async()=>{
   if(!deletionCurrent()||deleting||delWord.value.trim().toUpperCase()!=="ELIMINA")return;
   const out=document.getElementById("deleteMsg");
   deleting=true;delFinal.disabled=delWord.disabled=delCancel.disabled=delOpen.disabled=true;
   out.textContent="Eliminazione in corso… Non chiudere questa schermata.";
   let removalAttempted=false,rpcSucceeded=false;
   try{
     const {data:sessionData,error:sessionError}=await supabase.auth.getSession();
     assertDeletionCurrent();
     const session=sessionData?.session;
     if(sessionError||session?.user?.id!==owner||!session.access_token)throw new Error("Sessione non verificata.");
     // Every destructive request uses only the token of the member who
     // confirmed the operation, never a later session of the shared client.
     // The accessToken callback runs at request time and fails closed if the view changed.
     const token=session.access_token;
     const scoped=createClient(SUPABASE_URL,SUPABASE_KEY,{accessToken:async()=>{assertDeletionCurrent();return token}});
     const {data:files,error:filesError}=await scoped.from("user_cvs").select("storage_path").eq("user_id",owner);
     assertDeletionCurrent();
     if(filesError)throw filesError;
     const paths=(files||[]).map(f=>f.storage_path).filter(Boolean);
     if(paths.length){removalAttempted=true;const {error:se}=await scoped.storage.from("cvs").remove(paths);assertDeletionCurrent();if(se)throw se}
     removalAttempted=true;
     await disablePush(scoped,assertDeletionCurrent);
     assertDeletionCurrent();
     removalAttempted=true;
     const {error}=await scoped.rpc("hunt_delete_my_account");
     if(error)throw error;
     rpcSucceeded=true;
     // A successfully sent deletion cannot be cancelled. Never close or
     // replace a different member's session if the response arrived late.
     if(!deletionCurrent())return;
     const check=await supabase.auth.getSession();
     if(!deletionCurrent())return;
     if(!check.error&&!check.data?.session){clearPrivateViewState();currentUser=null;authView("Il tuo account è stato eliminato. Puoi crearne uno nuovo quando vuoi.");return}
     if(check.error||check.data?.session?.user?.id!==owner){
       out.textContent="Account eliminato. Chiudi questa pagina e accedi di nuovo.";return;
     }
     const signedOut=await supabase.auth.signOut({scope:"local"});
     // SIGNED_OUT may already have redrawn the login screen.
     if(currentUser&&currentUser.id!==owner)return;
     if(signedOut.error){if(deletionCurrent())out.textContent="Account eliminato, ma l’uscita non è riuscita. Chiudi questa pagina.";return}
     clearPrivateViewState();currentUser=null;
     authView("Il tuo account è stato eliminato. Puoi crearne uno nuovo quando vuoi.");
   }catch{
     if(!deletionCurrent())return;
     out.textContent=rpcSucceeded?"Account eliminato, ma l’uscita non è stata completata. Chiudi questa pagina.":removalAttempted?"Eliminazione non completata. Alcuni CV o altre informazioni potrebbero essere già stati rimossi. Riprova per completare la procedura.":"Eliminazione non avviata. Riprova dopo aver verificato la sessione.";
     if(!rpcSucceeded){deleting=false;delWord.disabled=delCancel.disabled=delOpen.disabled=false;delWord.value="";delFinal.disabled=true}
   }
 };
 const backToJob=document.getElementById("profileBackToJob");
 if(backToJob&&fromJobId)backToJob.onclick=()=>openOpportunityFolder(fromJobId,false);
 try{
   const {mountCvManager}=await import("./cv-profile.js?v=20261215-3");
   const root=document.getElementById("cvManagerRoot");
   if(isCurrent()&&root)await mountCvManager(root,{supabase,user:currentUser,refresh:()=>{if(isCurrent())renderProfile(fromJobId)},roleFamilies:macroAreas});
 }catch(e){
   const root=document.getElementById("cvManagerRoot");
   if(isCurrent()&&root)root.textContent="Impossibile aprire la gestione dei CV: "+(e.message||String(e));
 }
}

// Profilo → «Notifiche sul telefono»: turn on/off on this device and choose what to receive.
// Profile: what HUNT learned from the member, in plain words (transparency).
async function mountLearnedBox(){
 const box=document.getElementById("learnedBox");if(!box)return;
 const {data}=await supabase.from("user_job_feedback").select("job_id,feedback_type,details,created_at,jobs(canonical_title,role_family,city,seniority,companies(name))").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(400);
 const rows=data||[];
 const s=learnedSummary(learnFromFeedback(rows),rows);
 box.innerHTML='<h2>Cosa HUNT ha imparato da te</h2>'+(s.signals
  ?'<p>Da '+s.signals+' tue scelte (offerte salvate, candidature e offerte ignorate con il motivo). Cambia solo l’ordine delle offerte, non ne nasconde nessuna.</p>'+
   (s.likes.length?'<p><strong>Ti mostriamo prima:</strong> '+esc(s.likes.join(", "))+'</p>':"")+
   (s.dislikes.length?'<p><strong>Ti mostriamo dopo:</strong> '+esc(s.dislikes.join(", "))+'</p>':"")
  :'<p>Ancora niente. Quando salvi un’offerta, ti candidi o ne ignori una dicendo perché, HUNT impara cosa ti interessa e mette prima le offerte simili.</p>');
}

async function mountPushBox(prefRow,isCurrent,owner,notice=""){
 const box=document.getElementById("pushBox");if(!box||!isCurrent()||currentUser?.id!==owner)return;
 const stamp={};box.huntPushMount=stamp;
 const active=()=>isCurrent()&&currentUser?.id===owner&&box.isConnected&&box.huntPushMount===stamp;
 const assertCurrent=()=>{if(!active())throw new Error("Sessione o schermata cambiata.")};
 const scoped=privateAccountClient(owner,assertCurrent);
 const support=pushSupport();
 const chosen={...(prefRow.preferences?.notifications||{})};
 let sub=null,registered=false,unknown=false;
 try{
  sub=await currentSubscription();assertCurrent();
  registered=await subscriptionRegisteredFor(scoped,sub,owner,assertCurrent);
 }catch{unknown=true}
 if(!active())return;
 const kinds=NOTIFICATION_KINDS.map(([k,l,d])=>'<label class="pushKind"><input type="checkbox" data-push-kind="'+k+'"'+(chosen[k]!==false?" checked":"")+'><span><strong>'+esc(l)+'</strong><small>'+esc(d)+'</small></span></label>').join("");
 const status=support.state==="ios_home"?'<p class="pushHelp"><strong>Su iPhone serve un passaggio in più.</strong> Apri HUNT con Safari, tocca il pulsante Condividi (il quadrato con la freccia) e scegli «Aggiungi alla schermata Home». Poi apri HUNT dall’icona sulla Home e torna qui: comparirà «Attiva le notifiche».</p>'
  :support.state==="unsupported"?'<p class="pushHelp">Questo browser non riceve notifiche. Su Android usa Chrome; su iPhone aggiungi HUNT alla schermata Home.</p>'
  :support.state==="denied"?'<p class="pushHelp">Le notifiche sono bloccate per questo sito: riattivale dalle impostazioni del browser (icona del lucchetto accanto all’indirizzo), poi ricarica la pagina.</p>'
  :unknown?'<p class="pushHelp">Non è stato possibile verificare le notifiche su questo dispositivo.</p><div class="pushActions"><button type="button" class="agSecondary" id="pushRetry">Riprova</button></div>'
   :registered?'<p class="pushOn">Notifiche attive per questo account su questo dispositivo.</p><div class="pushActions"><button type="button" class="agSecondary" id="pushTest">Mostra una notifica di prova sul telefono</button><button type="button" class="agLink" id="pushOff">Disattiva su questo dispositivo</button></div>'
  :sub?'<p class="pushHelp">Il dispositivo non è associato a questo account. Se attivi le notifiche qui, saranno associate al tuo account attuale.</p><div class="pushActions"><button type="button" class="agPrimary" id="pushOn">Attiva per questo account</button><button type="button" class="agLink" id="pushOff">Disattiva su questo dispositivo</button></div>'
  :'<p class="pushHelp">Non hai ancora attivato gli avvisi su questo dispositivo. È una scelta facoltativa: HUNT chiederà il permesso solo dopo che tocchi il pulsante.</p><div class="pushActions"><button type="button" class="agPrimary" id="pushOn">Attiva le notifiche</button></div>';
 box.innerHTML='<div class="pushHead"><h2>Notifiche sul telefono</h2><p>Un avviso solo quando serve davvero: un colloquio domani, un sollecito da mandare, nuove offerte adatte a te, una notizia o un brand nelle tue città.</p></div>'+status+
  '<div class="pushKinds">'+kinds+'</div><span class="pushMsg" id="pushMsg" role="status"></span>';
 const msg=t=>{if(active())box.querySelector("#pushMsg").textContent=t};
 msg(notice);
 let busy=false;
 const setBusy=value=>{busy=value;if(active())box.querySelectorAll("button,input").forEach(el=>{el.disabled=value})};
 const run=async(action,fail)=>{
   if(!active()||busy)return;
   setBusy(true);
   try{await action()}catch(error){if(active()){
     // Surface only the explicit, safe troubleshooting messages from push-client.
     const detail=String(error?.message||"");
     const helpful=/^(Hai bloccato le notifiche|Notifiche non autorizzate|Le notifiche si stanno ancora attivando|Non è stato possibile associare|Non è stato possibile verificare l’associazione)/.test(detail);
     msg(helpful?detail:fail);
   }}
   finally{if(active())setBusy(false)}
 };
 const on=box.querySelector("#pushOn");
 if(on)on.onclick=()=>run(async()=>{
   msg("Attivazione…");
   await enablePush(scoped,assertCurrent);
   await mountPushBox(prefRow,isCurrent,owner,"Registrazione completata. Puoi inviare una notifica di prova.");
 },"Attivazione non completata. Controlla i permessi del dispositivo e riprova.");
 const off=box.querySelector("#pushOff");
 if(off)off.onclick=()=>run(async()=>{
   await disablePush(scoped,assertCurrent,owner);
   await mountPushBox(prefRow,isCurrent,owner,"Notifiche disattivate su questo dispositivo.");
 },"Disattivazione non completata. Riprova.");
 const retry=box.querySelector("#pushRetry");
 if(retry)retry.onclick=()=>run(()=>mountPushBox(prefRow,isCurrent,owner),"Verifica non completata. Riprova.");
 const test=box.querySelector("#pushTest");
 if(test)test.onclick=()=>run(async()=>{
   if(!await subscriptionRegisteredFor(scoped,await currentSubscription(),owner,assertCurrent))throw new Error("Dispositivo non associato.");
   await testNotification(assertCurrent);
   msg("Prova locale mostrata sul dispositivo. Questo non verifica l’invio automatico dal server.");
 },"Notifica di prova non inviata. Ricarica il Profilo e riprova.");
 box.querySelectorAll("[data-push-kind]").forEach(c=>c.onchange=async()=>{
   const kind=c.dataset.pushKind;
   if(!active()||busy){c.checked=chosen[kind]!==false;return}
   const next={...chosen,[kind]:c.checked};
   await run(async()=>{
    try{
     const preferences={...(prefRow.preferences||{}),notifications:next};
     const updatedAt=new Date().toISOString();
     let req=scoped.from("career_preferences").update({preferences,updated_at:updatedAt}).eq("user_id",owner);
     if(prefRow.updated_at)req=req.eq("updated_at",prefRow.updated_at);
     const {data,error}=await req.select("user_id,updated_at").maybeSingle();
     assertCurrent();
     if(error||data?.user_id!==owner)throw new Error("Preferenze cambiate o non disponibili.");
     Object.assign(chosen,next);prefRow.preferences=preferences;prefRow.updated_at=data.updated_at||updatedAt;
     msg("Preferenze salvate.");
    }catch(error){if(active())c.checked=chosen[kind]!==false;throw error}
   },"Preferenze non salvate. Ricarica il Profilo e riprova.");
 });
}

window.addEventListener("popstate",(event)=>{
 if(!currentUser&&!publicMode)return;
 const jobId=event.state?.huntFolder;
 if(jobId){openOpportunityFolder(jobId,false);return}
 currentView="opportunities";
 if(publicMode){renderPublicOpportunities();return}
 renderOpportunities();
});
supabase.auth.onAuthStateChange((event,session)=>{
 // No awaited Auth calls inside the callback (SDK lock). Other events cannot
 // open the private area until the recovery session has been closed.
 if(event==="PASSWORD_RECOVERY"){beginRecovery(session);return}
 if(recoveryPhase!=="idle"){
  if(recoveryPhase==="ready"&&(event==="SIGNED_OUT"||(session?.user&&session.user.id!==recoveryOwner)))recoveryUnavailable();
  return;
 }
 if(event==="SIGNED_OUT"&&currentUser){clearPrivateViewState();currentUser=null;authView();return}
 if(session?.user&&session.user.id!==currentUser?.id){clearPrivateViewState();currentUser=session.user;publicMode=false;setTimeout(bootstrap,0)}
});
if(recoveryPhase==="waiting"){
 recoveryCard("Recupero password.","Verifichiamo il link ricevuto per email.",'<div role="status">Verifica in corso…</div>');
 setTimeout(()=>{if(recoveryPhase==="waiting")recoveryUnavailable()},5000);
}else if(recoveryPhase==="invalid")recoveryUnavailable();
else if(new URLSearchParams(window.location.search).get("view")==="public")renderPublicOpportunities();
else bootstrap();
