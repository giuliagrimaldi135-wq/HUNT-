/* Spontanee — evidence-first discovery and folder rendering. No social scraping. */
import {latestMoment,whatItMeans,whyForYou,timingLever} from "./outreach-why.mjs?v=20261221-evidence";
import {directVacancyUrl} from "./outreach-vacancies.mjs?v=20261221-1";
import {isSavedOutreachRecord} from "./outreach-draft-state.mjs?v=20261222-history";
import {TOPICS,bestRecords,experienceSentence,projectSentence,studySentence,skillsSentence,capital} from "./cv-story.mjs?v=20261222-1";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const safeLink=value=>{try{const u=new URL(String(value||""));return ["https:","http:"].includes(u.protocol)?u.href:""}catch{return ""}};
export const emailAddress=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value||"").trim())?String(value).trim():"";
const dateText=value=>{const d=new Date(value||"");return !Number.isNaN(d.getTime())?d.toLocaleDateString("it-IT",{day:"numeric",month:"long",year:"numeric"}):"Data non disponibile"};
const daysAgo=(value,now)=>{const d=Date.parse(value||"");return Number.isFinite(d)&&d<=now+86400000?Math.max(0,Math.floor((now-d)/86400000)):null};
const keyName=value=>String(value||"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");

// A brand is suggested only while its news is recent: an opening from months
// ago is no longer a reason to write today.
export const OUTREACH_FRESH_DAYS=45;
const typeHeadline=type=>{const t=String(type||"");
 if(/announcement/.test(t))return "Annuncio di sviluppo commerciale";
 if(/hiring/.test(t))return "Notizia sul personale";
 if(/first_(permanent|milan)_store/.test(t))return "Primo negozio";
 if(/pop_up/.test(t))return "Nuovo pop-up";
 if(/new_market/.test(t))return "Progetto di nuovo mercato";
 if(/retail_expansion|shop_in_shop/.test(t))return "Sviluppo retail";
 if(/store/.test(t))return "Progetto negozio";
 if(/showroom|wholesale/.test(t))return "Sviluppo showroom o wholesale";
 if(/category|collection|launch/.test(t))return "Novità di prodotto";
 if(/investment/.test(t))return "Nuovo investimento";
 return "Uno sviluppo da conoscere"};
function evidenceFor(item){
 const arr=Array.isArray(item.signals)?item.signals:[];
 return arr.map(s=>({description:String(s.description||"").trim(),date:String(s.date||""),type:s.type||"news",url:safeLink(s.url)}))
  .filter(s=>s.description&&s.url);
}
export function buildOutreachLeads(curated=[],corporate=[],now=Date.now()){
 const byKey=new Map();
 for(const item of Array.isArray(curated)?curated:[]){
  const brand=String(item.brand||"").trim(),url=safeLink(item.source_url||item.url);
  const evidence=evidenceFor(item);
  if(!brand||!url||!evidence.length)continue; // No source means no unsolicited outreach recommendation.
  const moment=latestMoment({evidence},now);
  const age=moment?daysAgo(moment.date,now):null;
  if(age===null||age>OUTREACH_FRESH_DAYS)continue;
  const email=emailAddress(item.contact);
  const key=String(item.key||keyName(brand)).slice(0,180);
  byKey.set(keyName(brand),{
    key,brand,area:String(item.area||"Merchandising / Buying").trim(),
    cities:(Array.isArray(item.cities)?item.cities:[]).map(c=>String(c).trim()).filter(Boolean),
    whyNow:moment.description,sourceUrl:moment.url,curatedMomentUrl:moment.url,signalAsOf:now,
    evidence,priority:String(item.priority||"").toLowerCase(),
    dated:true,latestSignal:moment.date,checkedAt:item.updated_at||null,
    contactEmail:email,contactSourceUrl:safeLink(item.contact_source_url),contactKind:String(item.contact_kind||""),
    contactDescription:email?"Email indicata nel dossier: verifica sulla pagina ufficiale, non necessariamente recruiting":String(item.contact_hint||item.contact_kind||item.contact||"").trim(),
    careerUrl:safeLink(item.careers_url),signalOrigin:"curated",score:Number(item.score)||0
  });
 }
 // Corporate/newsroom evidence can supplement the folder, but an event does not prove recruitment.
 for(const signal of Array.isArray(corporate)?corporate:[]){
  const company=signal.companies||{},brand=String(company.name||"").trim();
  if(!brand||!safeLink(signal.source_url))continue;
  const type=String(signal.signal_type||"news"),published=signal.published_at||null;
  const e={description:String(signal.title||"").trim(),date:published,type,url:safeLink(signal.source_url)};
  if(!e.description)continue;
  const existing=byKey.get(keyName(brand));
  if(existing){
    if(!existing.evidence.some(x=>x.url===e.url))existing.evidence.push(e);
    const moment=latestMoment(existing,now);
    if(moment){existing.latestSignal=moment.date;existing.sourceUrl=moment.url;existing.whyNow=moment.description;}
    continue;
  }
  // Only independent/small companies with a targeted commercial signal qualify.
  if(company.is_independent!==true&&!["small","micro","startup"].includes(company.size_band))continue;
  if(!latestMoment({evidence:[e]},now)||daysAgo(published,now)>OUTREACH_FRESH_DAYS)continue;
  const key="signal-"+String(signal.id||keyName(brand));
  byKey.set(keyName(brand),{
   key,brand,area:"Da valutare sul tuo profilo",whyNow:e.description,sourceUrl:e.url,
   evidence:[e],priority:"da valutare",dated:true,latestSignal:published,checkedAt:signal.detected_at||null,signalAsOf:now,
   contactEmail:"",contactSourceUrl:"",contactDescription:"Nessun recapito recruiting verificato",
   careerUrl:safeLink(company.careers_url),signalOrigin:"company",score:0
  });
 }
 return [...byKey.values()].sort((a,b)=>String(b.latestSignal||"").localeCompare(String(a.latestSignal||""))||(b.score-a.score)).slice(0,35);
}

// The brand's place must match the cities the person chose at onboarding (and
// can change later): preferred cities first, then the ones for a relocation.
const placeKey=v=>String(v||"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").trim()
 .replace(/\bmilano\b/g,"milan").replace(/\bparigi\b/g,"paris").replace(/\blondra\b/g,"london")
 .replace(/\broma\b/g,"rome").replace(/\bginevra\b/g,"geneva").replace(/\bzurigo\b/g,"zurich")
 .replace(/\bnapoli\b/g,"naples").replace(/\bfirenze\b/g,"florence").replace(/\btorino\b/g,"turin").replace(/\bvenezia\b/g,"venice");
const placeHit=(cities,places)=>(cities||[]).find(c=>{const a=placeKey(c);return (places||[]).some(p=>{const b=placeKey(p);return b.length>2&&(a===b||a.includes(b)||b.includes(a))})})||null;
export function rankOutreachByPlaces(leads=[],preferred=[],relocation=[]){
 const pref=(preferred||[]).filter(Boolean),reloc=(relocation||[]).filter(Boolean);
 if(!pref.length&&!reloc.length)return leads;
 const out=[];
 for(const lead of leads||[]){
  const home=placeHit(lead.cities,pref),move=home?null:placeHit(lead.cities,reloc);
  if(home)out.push({...lead,place:home,placeKind:"preferred"});
  else if(move)out.push({...lead,place:move,placeKind:"relocation"});
 }
 return out.sort((a,b)=>(a.placeKind===b.placeKind?0:a.placeKind==="preferred"?-1:1)||String(b.latestSignal||"").localeCompare(String(a.latestSignal||"")));
}

/* World Radar is supplementary reading, never a substitute for evidence of hiring. */
const folded=value=>String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
export function attachBrandNews(leads=[],articles=[],now=Date.now()){
 return leads.map(lead=>{
  const name=folded(lead.brand),prior=new Set((lead.evidence||[]).map(s=>s.url));
  const related=(Array.isArray(articles)?articles:[]).filter(article=>{
   const url=safeLink(article.url),age=daysAgo(article.published_at,now);
   if(!url||prior.has(url)||age===null||age>180||!name)return false;
   const title=folded(article.title),summary=folded(article.summary);
   return (" "+title+" ").includes(" "+name+" ")&&(name.length>=8||(" "+summary+" ").includes(" "+name+" "));
  }).slice(0,5).map(article=>({title:String(article.title),summary:String(article.summary||""),url:safeLink(article.url),date:article.published_at}));
  return {...lead,news:related};
 });
}


export function enrichOutreachLeads(leads=[],registry={}){
 return leads.map(lead=>{
  const record=registry[lead.key]||{};
  const editorial=(record.articles||[]).filter(x=>safeLink(x.url)&&x.title).map(x=>({...x,kind:"press",url:safeLink(x.url)}));
  return {...lead,
   companyUrl:safeLink(record.company_url||lead.companyUrl),
   socialProfiles:(record.official_profiles||[]).filter(x=>safeLink(x.url)).map(x=>({...x,url:safeLink(x.url),sourceUrl:safeLink(x.source_url),kind:"official_profile"})),
   editorial,news:[...(lead.news||[])],messageAngle:String(record.message_angle||""),emailHook:String(record.email_hook||""),
   outreachStory:String(record.outreach_story||""),outreachRelevance:String(record.outreach_relevance||""),outreachCaution:String(record.outreach_caution||""),emailBridge:String(record.email_bridge||""),
   previewTitle:String(record.preview_title||""),previewSummary:String(record.preview_summary||""),
   contactKind:String(lead.contactKind||record.contact_kind||"")
  };
 });
}
function isConfirmedCv(cv){
 const p=cv?.parsed_profile||{};
 return Boolean(p.profile_confirmed_by_user||p.profile_verified_from_user_history);
}
function cvFocus(cv,area=""){
 const name=String(cv?.name||"").toLowerCase();
 const declared=Array.isArray(cv?.target_role_families)?cv.target_role_families.join(" ").toLowerCase():"";
 const basis=name||declared||String(area||"").toLowerCase();
 if(/merchandis|buying|allocat|planning/.test(basis))return {
  kind:"merchandising",label:"Merchandising e Retail Planning",
  intention:"Vorrei approfondire come vengono costruiti e monitorati gli assortimenti, collegando prodotto, stock e attività retail."};
 if(/wholesale|showroom|sales/.test(basis))return {
  kind:"wholesale",label:"Wholesale e Prodotto",
  intention:"Vorrei contribuire ai processi che collegano le collezioni alla distribuzione e ai rapporti commerciali."};
 if(/fashion management|brand|marketing|management/.test(basis))return {
  kind:"management",label:"Fashion Management e Prodotto",
  intention:"Vorrei crescere nella gestione del prodotto e nel coordinamento tra identità del brand, assortimenti ed esperienza retail."};
 return {kind:"general",label:String(area||"Merchandising e Prodotto").split("/").map(x=>x.trim()).filter(Boolean).slice(0,2).join(" e "),
 intention:"Vorrei imparare da vicino come si organizzano le attività di prodotto, retail e commerciali del brand."};
}
export function chooseOutreachCv(cvs=[],area="",lead=null){
 if(!Array.isArray(cvs)||!cvs.length)return null;
 const target=/merchandis|buying|planning|allocation|product|wholesale/i.test(String(area||""));
 const ranked=lead&&cvs.filter(isConfirmedCv).map(c=>({c,insight:analyzeOutreachCv(lead,c)})).sort((a,b)=>b.insight.score-a.insight.score||(Number(b.c.is_default)-Number(a.c.is_default)));
 if(ranked?.length&&ranked[0].insight.highlights.length&&ranked[0].insight.score>0)return ranked[0].c;
 const preferred=cvs.find(c=>target&&/merchandis|buying|planning|allocation/i.test(c.name||"")&&isConfirmedCv(c));
 return preferred||cvs.find(c=>c.is_default&&isConfirmedCv(c))||cvs.find(isConfirmedCv)||
   cvs.find(c=>target&&/merchandis|buying|planning|allocation/i.test(c.name||""))||
   cvs.find(c=>c.is_default)||cvs[0];
}
const normalizeContent=text=>String(text||"").replace(/\s+/g," ").trim();
function compactEvidence(x,max=135){
 return normalizeContent(x||"").replace(/[.!?]+$/,"").slice(0,max);
}
function confirmedProfile(cv,focus){
 const p=cv?.parsed_profile||{};
 if(!isConfirmedCv(cv))return {verified:false,proof:[],education:null,experience:null,project:null};
 const education=Array.isArray(p.education)?p.education.find(x=>x&&(x.school||x.program||x.degree)):null;
 const experience=Array.isArray(p.experience)?p.experience.find(x=>x&&(x.company||x.role)):null;
 const projects=Array.isArray(p.projects)?p.projects:[];
 const relevantWords=focus.kind==="merchandising"?/merchandis|buying|assort|retail|stock|planning|gucci|ala[iï]a/i:
   focus.kind==="wholesale"?/wholesale|showroom|sales|client|order/i:/brand|strategy|retail|management|marketing/i;
 const project=projects.find(x=>relevantWords.test([x.name,...(Array.isArray(x.evidence)?x.evidence:[])].join(" ")))||projects[0]||null;
 const proof=[];
 const program=compactEvidence(education?.program||education?.degree,85),school=compactEvidence(education?.school,85);
 const company=compactEvidence(experience?.company,90),role=compactEvidence(experience?.role,80),projectName=compactEvidence(project?.name,90);
 if(program)proof.push(school?program+" · "+school:program);
 if(company)proof.push((role?role+" · ":"")+company);
 if(projectName)proof.push("Progetto: "+projectName);
 const software=Array.isArray(p.tools)?p.tools.filter(x=>/excel|power bi|tableau|sap/i.test(typeof x==="string"?x:x?.name||"")):[];
 if(software.length)proof.push("Strumento documentato: "+compactEvidence(typeof software[0]==="string"?software[0]:software[0].name,75));
 return {verified:true,proof,education,experience,project};
}
export function describeOutreachCv(cv,area=""){
 if(!cv)return {verified:false,text:"Nessun CV selezionato. Aggiungi un curriculum e verificane i dati per personalizzare questa candidatura.",focus:"Profilo da aggiungere"};
 const focus=cvFocus(cv,area);
 const evidence=confirmedProfile(cv,focus);
 return {verified:evidence.verified,focus:focus.label,
  text:evidence.verified?
   "Email adattata alle informazioni confermate di questo CV."
   :"Il CV «"+String(cv.name||"Curriculum")+"» non contiene ancora informazioni confermate. HUNT non inserirà esperienze o competenze non verificate."};
}
const TOPICS_BY_FOCUS={merchandising:["assortment","sales","stock","allocation","buying","planning","collection","costing","ecommerce"],wholesale:["orders","wholesale","sales","product_data"],management:["stores","assortment","research","sales"]};
export function composeOutreachEmail(lead,cv={},person={},preferences={}){
 const focus=cvFocus(cv,lead.area||"");
 const evidence=confirmedProfile(cv,focus);
 const name=normalizeContent(person?.display_name||[person?.first_name,person?.last_name].filter(Boolean).join(" "));
 const company=String(lead.brand||"il brand").trim();
 const subject="Candidatura spontanea — "+focus.label+" | "+company+(name?" | "+name:"");
 // Reference the dated source's wording instead of deriving an event status or
 // event city from a classifier label or the brand's other locations.
 const moment=latestMoment(lead);
 const city=(lead.cities||[])[0]||"";
 const where=city?" a "+city:"";
 const fact=normalizeContent(moment?.description);
 const seen=fact&&fact.length<=250?"Mi ha incuriosito la notizia «"+fact.replace(/[.!?]+$/,"")+"».":moment?"Mi ha incuriosito il recente sviluppo del brand descritto nelle notizie.":"";

 // The body: only what the confirmed CV says, in the person's own words where possible.
 const wanted=TOPICS.filter(t=>(TOPICS_BY_FOCUS[focus.kind]||TOPICS.map(x=>x.id)).includes(t.id));
 const p=evidence.verified?(cv?.parsed_profile||{}):{};
 const best=evidence.verified?bestRecords(p,wanted):{experience:null,project:null};
 const anyJob=Array.isArray(p.experience)?p.experience.find(x=>x&&(x.company||x.role)):null;
 const expLine=best.experience?experienceSentence(best.experience):
   anyJob&&anyJob.company?"Ho lavorato presso "+compactEvidence(anyJob.company,95)+(anyJob.role?" come "+compactEvidence(anyJob.role,85):""):"";
 const proof=[studySentence(p),expLine,projectSentence(best.project,Boolean(expLine))].filter(Boolean).map(x=>x+".").join(" ");
 const skills=evidence.verified?skillsSentence(p).text:"";
 const interests=Array.isArray(preferences?.interest_areas)?preferences.interest_areas.map(normalizeContent).filter(Boolean):[];
 const userInterest=interests.find(x=>/merchandis|buying|product|retail|wholesale|planning/i.test(x));
 const goal=userInterest?userInterest:focus.label;
 const roleLabel=focus.kind==="wholesale"?"wholesale e supporto alle attività commerciali":
   focus.kind==="management"?"prodotto, merchandising e coordinamento retail":
   focus.kind==="merchandising"?"merchandising, buying e pianificazione retail":
   "prodotto e sviluppo commerciale";
 const work=focus.kind==="wholesale"?"ordini, clienti e campagna vendite":focus.kind==="management"?"prodotto e negozi":
   focus.kind==="merchandising"?"assortimento, stock e vendite":"prodotto e vendite";
 const short=/(brief|sintetic|concise|dirett)/i.test(String(preferences?.communication_style||""));
 // Who I am and what I ask for, then why now (the brand's latest dated fact), said plainly.
 const intro=(name?"mi chiamo "+name+" e vi scrivo":"vi scrivo")+" per proporvi la mia candidatura spontanea per uno stage o una posizione junior nell’area "+roleLabel+(moment?"":where)+".";
 const now=moment?seen+" Mi piacerebbe capire se ci fosse spazio per contribuire alle attività di "+work+".":"";
 const paragraph=proof?proof+(skills?" "+capital(skills)+".":""):
   "Il mio interesse professionale è rivolto alle attività di "+goal+".";
 const bridge=moment&&lead.editorial?.some(x=>x.url===moment.url)?normalizeContent(lead.emailBridge):"";
 const when=normalizeContent(preferences?.availability);
 const cvLine=cv?.id?"Vi allego il mio CV.":"Sarei felice di condividere il mio CV, se utile.";
 const end=(when?when+" ":"")+(short?"Se il profilo può esservi utile, sarei felice di conoscervi. ":"Se pensate che il mio profilo possa esservi utile, mi farebbe piacere presentarmi con una breve chiamata. ")+cvLine;
 const body="Buongiorno,\n\n"+intro+(now?" "+now:"")+"\n\n"+paragraph+(bridge?" "+bridge:"")+"\n\n"+end+
  "\n\nGrazie per l’attenzione.\nCordiali saluti"+(name?",\n"+name:"");
 return {subject,body,verifiedCv:evidence.verified,cvId:cv?.id||null,focus:focus.label,proof:evidence.proof};
}

// Source-traceable relevance, not a fabricated hiring or compatibility score.
const outreachTopics=[
 {key:"merchandising",name:"Assortimenti e pianificazione",pattern:/merchandis|buying|acquist|assort|allocat|stock|inventory|otb|open.to.buy|budget|planning|pianificazion|forecast|sell.through|product mix/i},
 {key:"wholesale",name:"Showroom e attività commerciali",pattern:/showroom|wholesale|campagna vendit|sales campaign|ordini|order|client|customer|distribuzion|commerciale|sales/i},
 {key:"product",name:"Prodotto e collezioni",pattern:/prodot|product|collezion|collection|capsule|costing|campionario|sample|prototip/i},
 {key:"retail",name:"Retail e canali digitali",pattern:/retail|negoz|boutique|store|e.commerce|ecommerce|online|digital|omnichannel/i}
];
const outreachLabel=(cv)=>String(cv?.name||"Curriculum");
const snippet=(value,max=170)=>{const original=normalizeContent(value);if(original.length<=max)return original;return original.slice(0,max).replace(/\s+\S*$/,"").trim()+"…";};
function evidenceFromCv(cv){
 if(!isConfirmedCv(cv))return [];
 const p=cv.parsed_profile||{},out=[];
 for(const item of Array.isArray(p.experience)?p.experience:[]){
  const owner=normalizeContent([item.role,item.company].filter(Boolean).join(" · "))||"Esperienza";
  const evidence=Array.isArray(item.evidence)?item.evidence.filter(x=>typeof x==="string"&&x.trim()):[];
  if(evidence.length)for(const line of evidence)out.push({kind:"Esperienza",source:owner,text:snippet(line,210),isDetail:true});
  else if(item.role||item.company)out.push({kind:"Esperienza",source:owner,text:owner,isDetail:false});
 }
 for(const item of Array.isArray(p.projects)?p.projects:[]){
  const owner=normalizeContent(item.name)||"Progetto";
  for(const line of Array.isArray(item.evidence)?item.evidence:[]){
   if(typeof line!=="string"||!line.trim())continue;
   out.push({kind:"Progetto",source:owner,text:snippet(line,210),isDetail:true});
  }
 }
 return out;
}
const focusOrder=lead=>{
 const words=[lead?.area,lead?.previewTitle,lead?.outreachStory].join(" ").toLowerCase();
 const preferred=[];
 if(/wholesale|showroom|distribuzion|commercial/.test(words))preferred.push("wholesale");
 if(/merchandis|buying|planning|stock|assort/.test(words))preferred.push("merchandising");
 if(/product|prodot|collezion|collection/.test(words))preferred.push("product");
 if(/retail|negoz|e.commerce|ecommerce|boutique/.test(words))preferred.push("retail");
 return [...new Set([...preferred,"merchandising","wholesale","product","retail"])];
};
export function analyzeOutreachCv(lead,cv){
 if(!cv)return {confirmed:false,score:0,highlights:[],coverage:[],reason:"Carica un CV e conferma i dati del tuo percorso per ottenere un confronto concreto."};
 if(!isConfirmedCv(cv))return {confirmed:false,score:0,highlights:[],coverage:[],reason:"Conferma le informazioni di questo CV nel Profilo: HUNT non utilizza esperienze non verificate."};
 const order=focusOrder(lead);
 const ranked=evidenceFromCv(cv).map(e=>{
  const matches=outreachTopics.filter(topic=>topic.pattern.test(e.text+(e.isDetail?"":" "+e.source))).map(topic=>topic.key);
  // A concrete planning activity stays in merchandising even if the text also mentions orders.
  // This distinguishes a buying/assortment project from repeated showroom order-taking bullets.
  const planning=/assort|buying plan|otb|open.to.buy|pianificazion|planning|allocat|stock|forecast/i.test(e.text);
  const salesWork=/ordini|order|showroom|campagna vendit|sales campaign/i.test(e.text);
  const primary=matches.includes("merchandising")&&planning?"merchandising":
   (matches.includes("wholesale")&&salesWork?"wholesale":
    matches.slice().sort((a,b)=>order.indexOf(a)-order.indexOf(b))[0]);
  return {...e,topics:matches,primary,weight:primary?Math.max(1,5-order.indexOf(primary))+(e.isDetail?2:0):0};
 }).filter(x=>x.weight>0).sort((a,b)=>b.weight-a.weight);
 // Repeated mentions of the same activity or topic must not inflate a CV recommendation.
 const selected=[],usedTopics=new Set(),usedTexts=new Set();
 for(const item of ranked){
  if(selected.length>=3)break;
  const fingerprint=folded(item.text);
  if(usedTopics.has(item.primary)||usedTexts.has(fingerprint))continue;
  usedTopics.add(item.primary);usedTexts.add(fingerprint);
  selected.push({...item,topic:outreachTopics.find(t=>t.key===item.primary)?.name||"Attività pertinenti"});
 }
 const coverage=[...usedTopics],score=selected.reduce((n,x)=>n+x.weight,0);
 const reason=selected.length?
  "Le attività riportate sotto sono presenti nel CV confermato e collegate ai segnali commerciali del brand.":
  "Questo CV è stato confermato, ma non contiene dettagli sufficienti per suggerire esperienze specifiche da raccontare.";
 return {confirmed:true,score,highlights:selected,coverage,focus:selected[0]?.topic||"",reason};
}
const uniqueEvidenceLabel=(item)=>item?.kind==="Progetto"?"Progetto documentato":"Esperienza professionale";
export function explainOutreachCvChoice(lead,cvs=[],recommended=null){
 const valid=(Array.isArray(cvs)?cvs:[]).filter(isConfirmedCv);
 const best=recommended||chooseOutreachCv(valid,lead?.area,lead);
 if(!best)return "Conferma i dati di un CV per ottenere un consiglio basato sulle esperienze.";
 const chosen=analyzeOutreachCv(lead,best);
 if(!chosen.highlights.length)return "HUNT propone il CV disponibile, ma non ha ancora elementi sufficienti per motivare una preferenza.";
 const other=valid.filter(x=>x.id!==best.id).map(cv=>({cv,insight:analyzeOutreachCv(lead,cv)}));
 const shared=other.length?chosen.coverage.filter(t=>other.some(x=>x.insight.coverage.includes(t))):[];
 const exclusive=chosen.highlights.find(h=>!other.some(x=>x.insight.coverage.includes(h.primary)));
 const sharedLabel=shared.length?outreachTopics.find(t=>t.key===shared[0])?.name.toLowerCase():"";
 if(other.length&&exclusive){
  const basis=exclusive.kind==="Progetto"?"il progetto «"+exclusive.source+"»":"l'esperienza «"+exclusive.source+"»";
  return (sharedLabel?"Entrambi i CV raccontano "+sharedLabel+". ":"")+
   "Qui HUNT privilegia "+outreachLabel(best)+" perché documenta anche "+exclusive.topic.toLowerCase()+" attraverso "+basis+".";
 }
 if(other.length&&sharedLabel)return "I CV documentano entrambi "+sharedLabel+". Non emerge una differenza decisiva dalle attività confermate: puoi scegliere quello che rappresenta meglio il tuo percorso.";
 return "HUNT propone "+outreachLabel(best)+" perché documenta "+chosen.highlights.map(x=>x.topic.toLowerCase()).slice(0,2).join(" e ")+".";
}
export function renderOutreachCvInsight(lead,cv,cvs=[]){
 const insight=analyzeOutreachCv(lead,cv);
 if(!insight.confirmed)return '<div class="outCvEmpty"><p>'+esc(insight.reason)+'</p></div>';
 const groups=[];
 for(const item of insight.highlights){
  let group=groups.find(x=>x.kind===item.kind&&x.source===item.source);
  if(!group){group={kind:item.kind,source:item.source,items:[]};groups.push(group)}
  group.items.push(item);
 }
 const plainSource=item=>item.kind==="Progetto"
   ?"Progetto universitario"+(/academic project/i.test(item.source)?"":": "+String(item.source))
   :"Esperienza: "+String(item.source);
 const rows=insight.highlights.map(item=>'<li><strong>'+esc(item.topic)+'</strong><span>'+esc(plainSource(item).replace(/\s+academic project$/i,""))+'</span>'+(String(item.text||"").trim()&&!String(item.source||"").includes(String(item.text||"").trim())?'<p>'+esc(String(item.text||"").trim())+'</p>':"")+'</li>').join("");
 return '<section class="outCvAnalysis outCvEditorialBrief outBringOut">'+
  '<h3>Cosa far emergere di te</h3>'+
  (rows?'<p class="outStepHint">Le parti del tuo CV collegate a quello che '+esc(lead.brand||"il brand")+' sta facendo adesso. Usale nel messaggio e, se ti chiamano, al colloquio.</p><ul class="outBringList">'+rows+'</ul>':
    '<p class="outProofEmpty">'+esc(insight.reason)+'</p>')+
  '</section>';
}
const sourceHost=url=>{try{return new URL(url).hostname.replace(/^www\./,"")}catch{return "Fonte"}};
function sourceCatalog(lead){
 const items=[];
 const push=x=>{const url=safeLink(x.url);if(!url||items.some(e=>e.url===url))return;items.push({...x,url});};
 (lead.evidence||[]).forEach(x=>push({title:x.description,date:x.date,url:x.url,type:"Segnale",publisher:sourceHost(x.url)}));
 (lead.editorial||[]).forEach(x=>push({title:x.title,date:x.date,url:x.url,type:"Stampa",publisher:x.publisher||sourceHost(x.url)}));
 (lead.news||[]).forEach(x=>push({title:x.title,date:x.date,url:x.url,type:"World Radar",publisher:x.publisher||sourceHost(x.url)}));
 if(lead.companyUrl)push({title:"Sito ufficiale "+lead.brand,url:lead.companyUrl,type:"Brand",publisher:sourceHost(lead.companyUrl)});
 (lead.socialProfiles||[]).forEach(x=>push({title:lead.brand+" su "+x.platform,url:x.url,type:"Social",publisher:x.platform,verification:x.status||"Link pubblicamente verificato",provenance:x.sourceUrl}));
 return items;
}
const sourceItem=x=>'<li class="outSourceRow"><div><span class="outSourceType">'+esc(x.type)+'</span><strong>'+esc(x.title)+'</strong>'+
 '<small>'+esc(x.publisher)+(x.date?" · "+esc(dateText(x.date)):"")+(x.verification?" · "+esc(x.verification):"")+'</small></div>'+
 '<a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">Apri fonte ↗</a></li>';
// Radar listings are alternatives to a spontaneous application, not a CV score.
function directVacancyBlock(lead,compact=false){
 const lookup=lead.directVacancies;
 if(!lookup)return "";
 const jobs=(lookup.jobs||[]).filter(job=>directVacancyUrl(job.url)&&job.title);
 if(lookup.status==="found"&&jobs.length){
  const shown=compact?jobs.slice(0,1):jobs;
  return '<div class="outDirectVacancies" data-outreach-direct-vacancies><p class="outSmallNote"><strong>Prima, valuta gli annunci nel radar</strong></p>'+
   '<div class="outEditorialSources">'+shown.map(job=>'<a data-outreach-direct-job="'+esc(job.id)+'" href="'+esc(directVacancyUrl(job.url))+'" target="_blank" rel="noopener noreferrer">'+esc(job.title)+(job.city?' · '+esc(job.city):"")+' ↗</a>').join("")+'</div>'+
   '<p class="outSmallNote">'+(compact?'Area e città coerenti; requisiti da verificare.':'Annunci recenti associati al brand nelle tue aree e città, con requisiti e disponibilità da verificare. Puoi comunque preparare una candidatura spontanea.')+'</p></div>';
 }
 if(compact)return "";
 const messages={
  needs_preferences:"Completa aree e città nel Profilo per individuare annunci nel radar.",
  unlinked:"Non abbiamo associato con certezza questo brand al radar delle offerte. Consulta anche il suo sito ufficiale.",
  unavailable:"Il controllo degli annunci nel radar non è disponibile al momento. Puoi consultare le fonti e preparare una candidatura spontanea.",
  partial:"La ricerca degli annunci nel radar è parziale: non ne sono stati individuati di pertinenti tra quelli consultati.",
  not_found:"Non abbiamo individuato altri annunci recenti nelle tue aree e città tra quelli consultati nel radar. Questo non significa che il brand non stia assumendo."
 };
 return '<p class="outSmallNote" data-outreach-direct-status="'+esc(lookup.status)+'">'+esc(messages[lookup.status]||messages.unavailable)+'</p>';
}
export function renderOutreachCards(leads=[],drafts={}){
 if(!leads.length)return '<section class="outEmpty"><h2>Nessun brand da segnalare per ora.</h2><p>Mostreremo i brand con sviluppi commerciali sostenuti da fonti consultabili.</p></section>';
 return '<div class="outResultsV6">'+leads.map(lead=>{
  const latest=latestMoment(lead);
  const date=latest?.date;
  const previewCurrent=!lead.curatedMomentUrl||lead.curatedMomentUrl===latest?.url;
  const headline=String((previewCurrent&&lead.previewTitle)||typeHeadline(latest?.type));
  const summary=String((previewCurrent&&lead.previewSummary)||latest?.description||"");
  const status=drafts[lead.key]?.status;
  const sources=[...(lead.editorial||[]),...(lead.evidence||[])].filter(x=>safeLink(x.url));
  const unique=[];
  for(const x of sources)if(!unique.some(a=>a.url===x.url))unique.push({url:x.url,publisher:x.publisher||sourceHost(x.url)});
  return '<article class="outEditorialRow"><div class="outEditorialIdentity">'+
   '<span class="outEditorialKicker">'+(lead.place?esc(String(lead.place).toUpperCase())+(lead.placeKind==="relocation"?" · CITTÀ PER UN TRASFERIMENTO":" · LA TUA CITTÀ"):"BRAND DA CONTATTARE")+'</span><h2>'+esc(lead.brand)+'</h2>'+
   (status==="applied"||(status==="preparing"&&drafts[lead.key]?.email_body)?'<span class="outDraftStatus">'+esc(status==="applied"?"Contattato":"In preparazione")+'</span>':"")+'</div>'+
   '<div class="outEditorialSignal"><span class="outEditorialKicker">DAL MONDO DEL BRAND · '+esc(dateText(date))+'</span>'+
   '<h3>'+esc(headline)+'</h3><p>'+esc(summary)+'</p>'+directVacancyBlock(lead,true)+
   '<div class="outEditorialSources">'+unique.slice(0,2).map(x=>'<a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">'+esc(x.publisher)+' ↗</a>').join("")+'</div></div>'+
   '<div class="outEditorialAction"><button type="button" data-outreach-open="'+esc(lead.key)+'">Apri analisi <span aria-hidden="true">↗</span></button>'+
   (status!=="applied"?'<button type="button" class="outIgnore" data-outreach-ignore="'+esc(lead.key)+'">Ignora</button>':"")+'</div></article>';
 }).join("")+'</div>';
}
const historyStatus=draft=>draft.status==="applied"?"Inviata":draft.status==="archived"?"Ignorata · testo conservato":"Bozza salvata";
export function renderOutreachHistory(records=[]){
 if(!records.length)return "";
 return '<section class="outV3Section" id="outreachHistory"><div class="outSectionIntro"><h2>Storico di bozze e candidature</h2>'+
  '<p>Questi testi restano disponibili anche se il brand non compare più tra i suggerimenti attuali. Non sono nuove opportunità.</p></div>'+
  '<div class="outResultsV6">'+records.filter(isSavedOutreachRecord).map(draft=>'<article class="outEditorialRow"><div class="outEditorialIdentity"><h2>'+esc(draft.brand_name)+'</h2><span class="outDraftStatus">'+esc(historyStatus(draft))+'</span></div>'+
  '<div class="outEditorialSignal"><span class="outEditorialKicker">'+esc(dateText(draft.updated_at))+'</span><p>'+esc(draft.subject||"Testo conservato")+'</p></div><div class="outEditorialAction"><button type="button" data-outreach-open="'+esc(draft.outreach_key)+'">Consulta lo storico</button></div></article>').join("")+'</div></section>';
}
export function renderOutreachHistoryFolder(draft){
 if(!isSavedOutreachRecord(draft))return "";
 return '<div class="outFolder outFolderV3"><div class="folderTopbar outTopbar"><button type="button" class="textBack" data-outreach-back>← Brand da contattare</button><span class="outFolderTag">Storico</span></div>'+
  '<header class="outBrandHero"><h1>'+esc(draft.brand_name)+'</h1><p>'+esc(historyStatus(draft))+' · '+esc(dateText(draft.updated_at))+'</p></header>'+
  '<section class="outV3Section outLetterSection"><div class="outSectionIntro"><h2>Testo salvato</h2><p>Il brand non compare tra i suggerimenti attuali. Questo non significa che abbia smesso di assumere. Puoi consultare o copiare il testo, senza rigenerarlo da fonti non più attuali.</p></div>'+
  '<label class="outField">Oggetto<input id="outHistorySubject" readonly value="'+esc(draft.subject||"")+'"></label>'+
  '<label class="outField">Testo email<textarea id="outHistoryBody" rows="13" readonly>'+esc(draft.email_body||"")+'</textarea></label>'+
  '<div class="outEmailActions"><button type="button" data-outreach-history-copy>Copia testo salvato</button></div><p id="outHistoryNotice" class="outSaveState" aria-live="polite"></p></section></div>';
}
export function renderOutreachBrandEvidence(lead,cv){
 const a=analyzeOutreachCv(lead,cv);
 if(!a.confirmed||!a.highlights.length)return "";
 const item=a.highlights[0];
 return '<div class="outBrandPersonalEvidence"><span>DAL TUO CV CONFERMATO</span><strong>'+esc(item.topic)+'</strong><small>'+esc(item.source)+'</small></div>';
}
export function renderOutreachFolder(lead,{cvs=[],cvId="",draft=null,person={},preferences={},career={}}={}){
 const suggestion=chooseOutreachCv(cvs,lead.area,lead);
 const selected=cvs.find(c=>c.id===cvId)||suggestion;
 const email=composeOutreachEmail(lead,selected,person,preferences);
 const cvExplanation=describeOutreachCv(selected,lead.area);
 const suggestedAnalysis=analyzeOutreachCv(lead,suggestion);
 const subject=draft?.subject??email.subject,body=draft?.email_body??email.body;
 const candidacyStatus=draft?.status==="applied"?"Candidatura inviata":draft?.status==="preparing"?"In preparazione":"Da preparare";
 const cvOptions=cvs.map(c=>'<option value="'+esc(c.id)+'" '+(selected?.id===c.id?"selected":"")+'>'+esc(c.name)+(c.is_default?" · principale":"")+'</option>').join("");
 const sources=sourceCatalog(lead);
 const priority=String(lead.priority||"").toLowerCase();
 const sourceCount=sources.length;
 const signalDate=latestMoment(lead)?.date;
 const roleTitle=String(lead.area||"Merchandising / Prodotto").split("/").map(x=>x.trim()).filter(Boolean).slice(0,3).join(" & ");
 // The newest dated fact leads; an older editorial story only when nothing newer exists.
 const moment=latestMoment(lead);
 const storyIsFresh=lead.outreachStory&&moment&&(!lead.curatedMomentUrl||lead.curatedMomentUrl===moment.url)&&
   (lead.editorial||[]).some(x=>x.url===moment.url&&Date.parse(x.date)>=Date.parse(moment.date)&&Date.parse(x.date)<=(lead.signalAsOf??Date.now()));
 const factsText=String(storyIsFresh?lead.outreachStory:(moment?.description||"Nessun segnale datato verificabile."));
 const cvTopic=(()=>{const a=analyzeOutreachCv(lead,selected);return a.confirmed&&a.highlights.length?String(a.highlights[0].topic||"").toLowerCase()+" ("+a.highlights[0].source+")":""})();
 const meaningText=whatItMeans(lead);
 const forYouText=whyForYou(lead,{cities:career.preferred_locations||[],relocation:career.relocation_locations||[],roles:career.primary_role_families||[],cvHighlight:cvTopic});
 const timingText=timingLever(lead);
 const relevanceText=String(lead.outreachRelevance||lead.messageAngle||"");
 const personalBrandEvidence=renderOutreachBrandEvidence(lead,selected);
 const caveatText=String(lead.outreachCaution||"Non è stato verificato un annuncio di assunzione collegato a questo segnale.");
 const news=[];
 const pushNews=(x)=>{
   const url=safeLink(x.url);
   if(!url||!x.title||news.some(i=>i.url===url))return;
   news.push({...x,url});
 };
 (lead.editorial||[]).forEach(x=>pushNews({title:x.title,source:x.publisher||sourceHost(x.url),date:x.date||null,url:x.url,summary:x.summary||"",kind:"press"}));
 (lead.news||[]).forEach(x=>pushNews({title:x.title,source:x.publisher||sourceHost(x.url),date:x.date||null,url:x.url,summary:x.summary||"",kind:"radar"}));
 (lead.evidence||[]).forEach(x=>pushNews({title:x.description,source:sourceHost(x.url),date:x.date||null,url:x.url,summary:"",kind:"signal"}));
 const newsLabels={press:"Stampa internazionale",radar:"World Radar",signal:"Segnale verificabile"};
 const press=news.filter(x=>x.kind==="press"||x.kind==="radar");
 const contact=lead.contactEmail&&lead.contactSourceUrl?
  '<strong class="outContactEmail">'+esc(lead.contactEmail)+'</strong>'+
  '<small>'+esc(lead.contactKind||"Email generale del brand; non HR")+'</small>'+
  '<a href="'+esc(lead.contactSourceUrl)+'" target="_blank" rel="noopener noreferrer">Verifica indirizzo ↗</a>':
  (lead.careerUrl?'<strong class="outContactEmail">Pagina carriere ufficiale</strong><small>'+esc(lead.contactKind||"Candidature dal sito del brand")+'</small><a href="'+esc(lead.careerUrl)+'" target="_blank" rel="noopener noreferrer">Apri la pagina carriere ↗</a>':
  '<p>Non è disponibile un contatto recruiting verificato. Consulta il sito ufficiale prima di scrivere.</p>'+
  (lead.contactSourceUrl?'<a href="'+esc(lead.contactSourceUrl)+'" target="_blank" rel="noopener noreferrer">Sito ufficiale ↗</a>':""))+
  // A search, not a claim: the person picks the right profile on LinkedIn.
  '<a href="https://www.linkedin.com/search/results/companies/?keywords='+encodeURIComponent(lead.brand||"")+'" target="_blank" rel="noopener noreferrer">Cerca il brand su LinkedIn ↗</a>';
 const socialLinks=(lead.socialProfiles||[]).filter(x=>safeLink(x.url)).map(x=>
   '<a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">'+esc(x.platform)+' ↗</a>').join("");
 const sourceRows=sources.map(sourceItem).join("");
 const newsCards=news.map((n,i)=>{
   const kind=String(n.kind||"press");
   const when=n.date?dateText(n.date):"Data da verificare";
   const intro=n.summary&&n.summary!==n.title?'<p class="brandNewsTeaser"><span class="brandNewsBriefLabel">In breve</span>'+esc(n.summary.slice(0,235))+'</p>':"";
   return '<article class="brandNewsItem" data-outreach-news-kind="'+esc(kind)+'">'+
    '<div class="brandNewsMeta"><span>'+esc(newsLabels[kind]||"Stampa")+' · '+esc(n.source||sourceHost(n.url))+'</span><span>'+esc(when)+'</span></div>'+
    '<h3>'+esc(n.title)+'</h3>'+intro+
    '<div class="brandNewsActions"><a href="'+esc(n.url)+'" target="_blank" rel="noopener noreferrer">Leggi la fonte ↗</a></div></article>';
 }).join("");
 return '<div class="outFolder outFolderV3 outFolderV4">'+
  '<div class="folderTopbar outTopbar"><button type="button" class="textBack" data-outreach-back>← Brand da contattare</button>'+
  '<span class="outFolderTag">Ricerca brand · Contatto mirato</span></div>'+
  '<header class="outBrandHero"><span class="outSectionKicker">BRAND DA CONTATTARE</span>'+
   '<h1>'+esc(lead.brand)+'</h1>'+
   '<p class="outBrandHeroSignal">Segnali pubblici da conoscere prima di proporre una collaborazione · '+esc(roleTitle)+'</p>'+
   '<div class="outBrandHeroMeta"><span>'+esc(lead.dated?"Segnale recente":"Segnale da ricontrollare")+'</span>'+
    '<span>Priorità '+esc(priority||"da valutare")+'</span><span>'+esc(dateText(signalDate))+'</span><span>'+sourceCount+' fonti collegate</span></div>'+
   '<div class="outBrandHeroActions"><button type="button" class="outOpen" data-outreach-jump="application">Prepara la candidatura ↗</button>'+
    '</div></header>'+
  '<nav class="outSectionNav" role="tablist" aria-label="Dossier brand">'+
   '<button type="button" class="folderTab active" role="tab" id="outTabReason" aria-selected="true" aria-controls="outReason" data-outreach-jump="reason">Il brand</button>'+
   '<button type="button" class="folderTab" role="tab" id="outTabApplication" aria-selected="false" aria-controls="outApplication" data-outreach-jump="application">La candidatura</button>'+
   '<button type="button" class="folderTab" role="tab" id="outTabNews" aria-selected="false" aria-controls="outNews" data-outreach-jump="news">News & fonti</button></nav>'+
  '<section class="outV3Section outReason outTabPanel" id="outReason" role="tabpanel" aria-labelledby="outTabReason" data-outreach-panel="reason">'+
    '<div class="outSectionIntro"><span class="outSectionKicker">IL BRAND, OGGI</span>'+
    '<h2>Perché contattare '+esc(lead.brand)+' adesso</h2></div>'+directVacancyBlock(lead)+
    '<div class="outBrandInsightGrid">'+
      '<article class="outSignalNarrative">'+
        '<span class="outInsightEyebrow">1 · LA NOTIZIA'+(moment?.date?' · '+esc(dateText(moment.date)):"")+'</span>'+
        '<p class="outV3Story">'+esc(factsText)+'</p>'+
        '<div class="outSignalSources">'+press.slice(0,2).map(x=>'<a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">'+
          esc(x.kind==="radar"?"World Radar":x.source)+' ↗</a>').join("")+(moment&&!press.some(x=>x.url===moment.url)?'<a href="'+esc(moment.url)+'" target="_blank" rel="noopener noreferrer">'+esc(sourceHost(moment.url))+' ↗</a>':"")+'</div>'+
        '<span class="outInsightEyebrow outInsightNext">2 · COSA SIGNIFICA PER IL BRAND</span>'+
        '<p class="outWhyText">'+esc(meaningText)+'</p></article>'+
      '<aside class="outEditorialInterpretation">'+
        '<span class="outInsightEyebrow">3 · PERCHÉ PUÒ INTERESSARTI</span><p>'+esc(forYouText)+'</p>'+
        '<div id="outBrandEvidence">'+personalBrandEvidence+'</div>'+
        '<span class="outInsightEyebrow outInsightNext">4 · PERCHÉ SCRIVERE ADESSO</span><p class="outTiming">'+esc(timingText)+'</p>'+
      '</aside>'+
    '</div></section>'+ 
  '<div class="outTabPanel outApplicationPane" id="outApplication" role="tabpanel" aria-labelledby="outTabApplication" data-outreach-panel="application" hidden><section class="outV3Section outV3Application"><div class="outSectionIntro">'+
   '<span class="outSectionKicker">COME CANDIDARTI</span><h2>La tua candidatura a '+esc(lead.brand)+'</h2>'+
   '<p>Quattro passi: il CV giusto, cosa raccontare di te, il messaggio, dove inviarlo. HUNT non invia nulla al posto tuo.'+(draft?.status==="applied"?' <strong>Hai già segnato questa candidatura come inviata.</strong>':"")+'</p></div>'+
   directVacancyBlock(lead)+'<div class="outStep"><span class="outStepNum">1</span><div class="outStepBody"><h3>Il CV da allegare</h3>'+
    '<select id="outCvChoice" aria-label="CV da allegare">'+(cvOptions||'<option value="">Nessun CV caricato</option>')+'</select>'+
    '<p class="outSuggestedCv" id="outSuggestedCv">'+(suggestion?
      'Consigliato: <strong>'+esc(suggestion.name)+'</strong>. '+esc(explainOutreachCvChoice(lead,cvs,suggestion)).replace(/\s+academic project/gi,"")+'':'Carica e conferma un CV dal tuo Profilo.')+'</p>'+
    '<p class="outCvReason" id="outCvReason" hidden>'+esc(cvExplanation.text)+'</p></div></div>'+
   '<div class="outStep"><span class="outStepNum">2</span><div class="outStepBody">'+
    '<div id="outCvEvidence">'+renderOutreachCvInsight(lead,selected,cvs)+'</div></div></div></section>'+
  '<section class="outV3Section outLetterSection" id="outLetter"><div class="outSectionIntro">'+
   '<span class="outStepNum">3</span><h2>Email pronta da personalizzare</h2>'+
   '<p>'+(email.verifiedCv?'Scritta con i dati confermati del tuo CV e con una notizia datata sul brand.':'Bozza basata sui tuoi interessi: completa la tua esperienza prima di inviarla.')+' Rileggila e aggiungi una frase tua: perché proprio questo brand.</p></div>'+
   '<label class="outField">Oggetto<input type="text" id="outSubject" value="'+esc(subject)+'" maxlength="300"></label>'+
   '<label class="outField">Testo email<textarea id="outBody" rows="13">'+esc(body)+'</textarea></label>'+
   '<div class="outEmailActions"><button type="button" data-outreach-save="preparing">Salva la bozza</button>'+
    '<button type="button" data-outreach-copy>Copia email</button>'+
    '<button type="button" data-outreach-regenerate title="Torna al testo preparato da HUNT, scartando le modifiche non salvate">Torna al testo di HUNT</button></div>'+
   '<p class="outSaveState" id="outSaveState" aria-live="polite"></p></section>'+
  '<section class="outV3Section outV3Contact"><div class="outSectionIntro"><span class="outStepNum">4</span>'+
   '<h2>Dove contattare il brand</h2></div>'+
   '<div class="outContactLine">'+contact+'</div>'+
   (lead.contactEmail&&lead.contactSourceUrl?'<button type="button" class="outMailtoAction" data-outreach-mailto>Apri nel programma email ↗</button>':"")+
   (lead.careerUrl?'<p><a href="'+esc(lead.careerUrl)+'" target="_blank" rel="noopener noreferrer">Controlla prima le posizioni ufficiali ↗</a></p>':"")+
   '<p class="outSmallNote">Un indirizzo generale non è un indirizzo HR. HUNT non invia email automaticamente.</p></section>'+
  '<footer class="outFolderFoot"><button type="button" data-outreach-save="applied" class="outApplied">L’ho inviata</button>'+
   '<span>La segni tra le tue candidature, nell’agenda: HUNT non invia nulla.</span></footer></div>'+
  '<section class="outV3Section brandGlobalNews outV3News outTabPanel" id="outNews" role="tabpanel" aria-labelledby="outTabNews" data-outreach-panel="news" hidden>'+
   '<div class="brandGlobalNewsHead"><div><div class="eyebrow">NOTIZIE E FONTI</div>'+
   '<h2>'+esc(lead.brand)+' · News & fonti</h2><p>Articoli e segnali pubblici con fonte e data. Non sono annunci di lavoro.</p></div></div>'+
   '<div class="brandNewsSwitch" role="group" aria-label="Filtra le notizie">'+
    '<button type="button" class="active" data-outreach-news-filter="all">Tutte</button>'+
    '<button type="button" data-outreach-news-filter="press">Stampa</button>'+
    '<button type="button" data-outreach-news-filter="radar">World Radar</button>'+
    '<button type="button" data-outreach-news-filter="signal">Segnali</button></div>'+
   '<p class="brandNewsCounter" id="outNewsCounter">'+news.length+' notizie e segnali documentati</p>'+
   '<div class="brandGlobalNewsList" id="outNewsList">'+newsCards+'</div>'+
   (news.length?'':'<p class="outV3Caution">Non sono disponibili altre notizie verificate per questo brand.</p>')+
   '<div class="outV3Sources"><h3>Fonti ufficiali e social</h3>'+
    (socialLinks?'<div class="outSocialLinks">'+socialLinks+'</div>':"")+
    '<p>I profili social sono collegamenti pubblici, non post acquisiti automaticamente.</p>'+
    '<details class="outEvidenceDetails"><summary>Tutte le fonti utilizzate <span>'+sourceCount+' collegamenti</span></summary>'+
    '<ul class="outSources">'+sourceRows+'</ul></details></div></section></div>';
}
