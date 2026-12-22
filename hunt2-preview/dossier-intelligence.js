const clean=v=>String(v??"").replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/\s+/g," ").trim();
const fold=v=>clean(v).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const brief=(v,n=135)=>{const t=clean(v);return t.length>n?t.slice(0,n-1).replace(/\s+\S*$/,"")+"…":t};
const arr=v=>Array.isArray(v)?v:[];
// A software claim can be confirmed by the user, or detected from an OCR source
// quote. An OCR hit is NEVER silently promoted to a confirmed qualification.
const toolRegex={
 excel:/\b(?:microsoft\s+|ms\s+)?excel\b/i,
 powerpoint:/\b(?:microsoft\s+|ms\s+)?power\s*point\b/i,
 word:/\b(?:microsoft\s+|ms\s+)?word\b/i
};
function sourceTools(profile){
 const p=profile||{};
 const confirmed=Boolean(p.profile_confirmed_by_user||p.profile_verified_from_user_history);
 const asTool=x=>clean(typeof x==="string"?x:((x?.name||"")+" "+(x?.level?"("+x.level+")":"")));
 const reported=arr(p.tools).map(asTool).filter(Boolean);
 const draft=arr(p.draft_profile?.tools).map(asTool).filter(Boolean);
 // Keep software evidence inside this CV. Never silently borrow another CV's skills.
 const softwareLines=String(p.raw_text||"").split(/\r?\n/).map(clean).filter(line=>/^(software|technical skills|digital skills|competenze informatiche|strumenti|tools)\s*:/i.test(line));
 const inferred=[];
 for(const line of softwareLines){
  const body=line.replace(/^[^:]*:/,"");
  for(const [key,re] of Object.entries(toolRegex)){
   const m=re.exec(body);if(!m)continue;
   const lvl=body.slice(m.index+m[0].length).match(/^\s*\((avanzat[oa]|advanced|intermedi[oa]|intermediate|base|basic|expert)\)/i)?.[1];
   const name=key==="powerpoint"?"PowerPoint":key==="excel"?"Excel":"Word";
   inferred.push(name+(lvl?" ("+lvl+")":""));
  }
 }
 const level=/avanzat|advanced|expert|intermedi|intermediate|basic|base/i;
 const get=key=>{
   const re=toolRegex[key];
   const structured=reported.find(x=>re.test(x));
   const extracted=[...draft,...inferred].filter(x=>re.test(x));
   const detailed=extracted.find(x=>level.test(x));
   // If the structured profile only says "Excel", do not discard "Excel (avanzato)"
   // written explicitly in the very same document. The more precise OCR evidence
   // is still provisional unless the user confirmed that same detailed claim.
   if(structured&&level.test(structured))return {value:structured,confirmed};
   if(detailed)return {value:detailed,confirmed:false};
   if(structured)return {value:structured,confirmed};
   if(extracted.length)return {value:extracted[0],confirmed:false};
   return null;
 };
 return {get};
}
// Compare named languages independently; never promote OCR or an adjacent
// qualification to a confirmed claim. This is a dossier check, not eligibility.
const languageNames=[
 ["Inglese",/\b(?:english|inglese|anglais|englisch)\b/g],
 ["Italiano",/\b(?:italian|italiano|italiana|italien|italienisch)\b/g],
 ["Francese",/\b(?:french|francese|francais|franzosisch)\b/g],
 ["Tedesco",/\b(?:german|tedesco|deutsch|allemand)\b/g],
 ["Spagnolo",/\b(?:spanish|spagnolo|espanol|espagnol)\b/g],
 ["Cinese",/\b(?:chinese|cinese|mandarin|mandarino|chinois)\b/g],
 ["Giapponese",/\b(?:japanese|giapponese|japonais)\b/g],
 ["Arabo",/\b(?:arabic|arabo|arabe)\b/g],
 ["Portoghese",/\b(?:portuguese|portoghese|portugues|portugais)\b/g]
];
function languageMentions(text){
 const t=fold(text);
 return languageNames.flatMap(([name,re])=>[...t.matchAll(re)].map(m=>({name,index:m.index,end:m.index+m[0].length}))).filter(m=>!/^\s*(?:market|mercato|marche|markt|mercado|region|territor)\b/.test(t.slice(m.end))).sort((a,b)=>a.index-b.index);
}
const cefr=["a1","a2","b1","b2","c1","c2"];
const explicitLevels=t=>[...new Set([...t.matchAll(/\b([abc][12])\b/g)].map(x=>x[1]))];
const fluent=t=>/\b(?:fluent|fluency|fluente|fluenza|courant|courante|madrelingua|native|bilingual|bilingue|excellent (?:command|knowledge|proficiency|english|french)|ottim[ao] conoscenza)\b/.test(t);
const negativeLanguage=t=>/\b(?:not fluent|no knowledge|non parlo|non fluente|nessuna conoscenza|not proficient|no proficiency|no command|none|nessuna)\b/.test(t);
function languageProof(text,p,confirmed){
 const t=fold(text),mentions=languageMentions(t);
 if(!mentions.length)return null;
 const structured=arr(p.languages),draft=arr(p.draft_profile?.languages);
 const entries=[...structured.map(x=>({value:x,confirmed})),...(!structured.length?draft.map(x=>({value:x,confirmed:false})):[])].map(x=>{
  const value=clean(typeof x.value==="string"?x.value:(x.value?.language||x.value?.name||"")+" "+(x.value?.level||""));
  return {...x,value,folded:fold(value),names:languageMentions(value).map(y=>y.name)};
 });
 const levels=explicitLevels(t);
 const names=[...new Set(mentions.map(x=>x.name))];
 const parts=names.map(name=>{
  const index=mentions.findIndex(x=>x.name===name),m=mentions[index];
  // Levels after a named language are scoped to that language when the source
  // lists multiple levels. A single level may be shared by the list.
  const after=t.slice(m.end,mentions[index+1]?.index??t.length);
  const local=explicitLevels(after);
  const wanted=levels.length===1?levels[0]:local.length===1?local[0]:null;
  const ambiguous=levels.length>1&&(!wanted||explicitLevels(t.slice(0,mentions[0].index)).length>0)||local.length>1;
  const matches=entries.filter(x=>x.names.includes(name)&&!negativeLanguage(x.folded));
  if(!matches.length)return {type:"missing",proof:name+" non indicato nel CV selezionato"};
  const match=matches.find(x=>x.confirmed)||matches[0];
  const evidenceLevels=explicitLevels(match.folded);
  const evidenceLevel=evidenceLevels.length===1?evidenceLevels[0]:null;
  const min= wanted ? cefr.indexOf(wanted) : -1;
  const evidenceRank=evidenceLevel?cefr.indexOf(evidenceLevel):-1;
  const conflicting=new Set(matches.flatMap(x=>explicitLevels(x.folded))).size>1;
  const before=t.slice(Math.max(0,m.index-32),m.index);
  const localWords=before.split(/[,;]|\band\b|\be\b/).at(-1)+" "+after.split(/[,;]|\band\b|\be\b/)[0];
  const advancedReq=fluent(t)||/\b(?:advanced|avanzat[oa]|proficient|professional working proficiency)\b/.test(localWords);
  const intermediateReq=/\b(?:intermediate|intermedi[oa])\b/.test(localWords);
  const basicReq=/\b(?:basic|base|beginner)\b/.test(localWords);
  const advancedEvidence=fluent(match.folded)||/\b(?:advanced|avanzat[oa]|proficient)\b/.test(match.folded)||evidenceRank>=4;
  const intermediateEvidence=advancedEvidence||/\b(?:intermediate|intermedi[oa])\b/.test(match.folded)||evidenceRank>=2;
  const basicEvidence=intermediateEvidence||/\b(?:basic|base|beginner)\b/.test(match.folded)||evidenceRank>=0;
  const ambiguousDescriptor=Number(advancedReq)+Number(intermediateReq)+Number(basicReq)>1;
  const sufficient= !ambiguous&&!conflicting&&!ambiguousDescriptor&&(wanted?evidenceRank>=min:advancedReq?advancedEvidence:intermediateReq?intermediateEvidence:basicReq?basicEvidence:true);
  if(!sufficient)return {type:"partial",proof:match.value+(wanted?" — il livello "+wanted.toUpperCase()+" non è esplicitato o raggiunto":" — livello richiesto da verificare")};
  return {type:match.confirmed?"found":"detected",proof:match.value};
 });
 // A clear list of alternatives is not a requirement to speak every language.
 // Mixed or ambiguous conjunctions must not be presented as complete matches.
 const alternative=/\b(?:or|oppure|ou|oder)\b/.test(t);
 if(alternative&&names.length>1){
  const best=parts.find(x=>x.type==="found")||parts.find(x=>x.type==="detected");
  if(best&&!/\b(?:and|e|et|und)\b/.test(t))return {...best,proof:best.proof+" — una delle lingue alternative indicate"};
  if(best)return {type:"partial",proof:parts.map(x=>x.proof).join(" · ")+" — combinazione di lingue da verificare"};
 }
 return combineProof(parts);
}
function combineProof(parts){
 const evidence=parts.filter(x=>x.type!=="missing");
 const type=parts.every(x=>x.type==="found")?"found":
  parts.every(x=>["found","detected"].includes(x.type))?"detected":evidence.length?"partial":"missing";
 return {type,proof:parts.map(x=>x.proof).filter(Boolean).join(" · ")};
}
const degreeRequirement=t=>/\b(?:laurea|bachelor|degree|diploma|master(?!\s+data))\b/.test(t);
function educationProof(t,p,confirmed){
 const structured=arr(p.education),fallback=arr(p.draft_profile?.education);
 const list=(structured.length?structured:fallback).map(x=>({
  qualification:clean(typeof x==="string"?x:[x?.program,x?.degree,x?.qualification].filter(Boolean).join(" ")),
  school:clean(typeof x==="object"?x?.school:"")
 }));
 const master=/magistrale|master.s degree|\bmsc\b|master of science/.test(t);
 const diploma=/\bdiploma\b/.test(t)&&!/\blaurea\b|\bdegree\b|\bbachelor\b|\bmaster\b/.test(t);
 const entry=list.find(({qualification:x})=>master?/laurea magistrale|master.s degree|\bmsc\b|master of science/i.test(x):
  diploma?/\bdiploma\b|\blaurea\b|\bdegree\b|\bbachelor\b|\bmaster\b/i.test(x):/\blaurea\b|\bbachelor\b|\bdegree\b|\bmaster\b/i.test(x));
 if(!entry)return {type:"missing",proof:"Titolo di studio richiesto non documentato"};
 const d=[entry.qualification,entry.school].filter(Boolean).join(" · ");
 if(/econom|finance|business/.test(t)&&!/econom|finance|business/i.test(entry.qualification))return {type:"partial",proof:d+" — indirizzo richiesto da verificare"};
 return {type:structured.length&&confirmed?"found":"detected",proof:d};
}
const cvTitle=x=>clean(x?.name||"un'altra versione").replace(/\.pdf$/i,"");
export function checkRequirements(requirements,profile,options={}){
 const p=profile||{},confirmed=Boolean(p.profile_confirmed_by_user||p.profile_verified_from_user_history);
 const proofTools=sourceTools(p);
 const rawDraft=p.draft_profile||{};

 const education=[...arr(p.education),...(!arr(p.education).length?arr(rawDraft.education):[])].map(x=>clean(typeof x==="string"?x:(x?.program||x?.degree||"")+" "+(x?.school||"")));
 const experience=[...arr(p.experience),...(!arr(p.experience).length?arr(rawDraft.experience):[])].flatMap(x=>arr(x.evidence).map(t=>({origin:x.company||x.role||"Esperienza",text:clean(t)})));
 const projects=[...arr(p.projects),...(!arr(p.projects).length?arr(rawDraft.projects):[])].flatMap(x=>arr(x.evidence).map(t=>({origin:x.name||"Progetto",text:clean(t)})));
 const allEvidence=[...experience.map(x=>({...x,kind:"Esperienza"})),...projects.map(x=>({...x,kind:"Progetto"}))];
 const evidenceHint=(x)=>{
   const t=fold(x.text);
   const description=/\bkpi\b|analisi comparativa|comparative analysis/.test(t)?"analisi comparativa e KPI":
     /costing|costi di prodotto/.test(t)?"analisi dei costi di prodotto":
     /planning|pianificazion/.test(t)?"attività di pianificazione":
     /autonom|independent client/.test(t)?"attività svolte in autonomia":
     /budget/.test(t)?"analisi di budget":
     /data|dati|analysis|analisi/.test(t)?"attività di analisi":"attività collegate al requisito";
   return x.kind+" "+x.origin+" — "+description;
 };

 const altCvs=arr(options.alternatives).filter(x=>x?.parsed_profile);
 return arr(requirements).map(requirement=>{
   const txt=clean(requirement),t=fold(txt);
   let type="missing",proof="",suggested_cv_id=null;
   const result=(state,evidence)=>{type=state;proof=evidence||""};
   const hasTool=key=>proofTools.get(key);
   const toolName=key=>({excel:"Excel",powerpoint:"PowerPoint",word:"Word"})[key];
   const requiredTools=["excel","powerpoint","word"].filter(key=>key==="excel"?/\bexcel\b/.test(t):key==="powerpoint"?/power\s*point/.test(t):/\b(?:Microsoft |MS )?Word\b/.test(txt)||/\b(?:microsoft|ms)\s+word\b/.test(t));
   const language=languageProof(t,p,confirmed);
   const degree=degreeRequirement(t)?educationProof(t,p,confirmed):null;
   const extraTools=/\b(?:sap|erp|sql|power bi|tableau|adobe|photoshop|illustrator|salesforce)\b/.test(t);
   const duration=/\b\d+\s*(?:[-–]\s*\d+\s*)?(?:years?|anni)\b/.test(t);
   if(requiredTools.length){
     const present=requiredTools.map(hasTool);
     const found=present.filter(Boolean);
     const missing=requiredTools.filter((_,i)=>!present[i]);
     if(!missing.length){
       const needsAdvanced=/ottim|excellent|advanced|avanzat|molto buon/i.test(t);
       const advanced=present.every(x=>/avanzat|advanced|expert/i.test(x.value));
       const state=needsAdvanced&&!advanced?"partial":present.every(x=>x.confirmed)?"found":"detected";
       result(state,present.map(x=>x.value).join(" · ")+(needsAdvanced&&!advanced?" — livello avanzato non confermato per tutti gli strumenti":""));
     }
     else if(found.length)result("partial",found.map(x=>x.value).join(" · ")+" presente; "+missing.map(toolName).join(" e ")+" non trovato nel CV selezionato");
   }else if(language){
     result(language.type,language.proof);
   }else if(degree){
     result(degree.type,degree.proof);
   }else if(/capacita analitiche|analytical skills|interpretare dati|commercial insights|capacita numeriche|numerical|orientamento commerciale|commercial mindset/.test(t)){
     const hit=allEvidence.find(x=>/\bkpi\b|analisi comparativa|comparative analysis|data analysis|analisi dei dati|\bbudget\b|costing/.test(fold(x.text)));
     if(hit)result("partial",brief(evidenceHint(hit),130));
   }else if(/iniziativa|autonomia|accuracy|precisione|attention to detail|attenzione ai dettagli/.test(t)){
     const hit=allEvidence.find(x=>/autonom|independently|ownership|precision|accurac/.test(fold(x.text)));
     if(hit)result("partial",brief(evidenceHint(hit),130));
   }else if(/gestire le priorita|scadenze|manage priorities|deadlines/.test(t)){
     const hit=allEvidence.find(x=>/deadline|scadenz|priorit|peak traffic|maggiore affluenza/.test(fold(x.text)));
     if(hit)result("partial",brief(evidenceHint(hit),130));
   }else if(/motivazione.*planning|planning expertise|develop planning|sviluppare competenze.*pianificazion/.test(t)){
     const hit=projects.find(x=>/planning|pianificazion|\botb\b/.test(fold(x.text)));
     if(hit)result("partial",brief("Progetto "+hit.origin+" — attività formative di pianificazione",120));
   }else if(/communication|comunicazion|teamwork|lavorare in team|interpersonal/.test(t)){
     const x=experience.find(v=>/client|customer|team|collabor|relazion|accoglienz/.test(fold(v.text)));
     if(x){
       const v=fold(x.text),facts=[];
       if(/client welcome|greet|accoglienz/.test(v))facts.push("accoglienza clienti");
       if(/garment presentation|presentazione (?:dei )?capi/.test(v))facts.push("presentazione dei capi");
       if(/team|collabor/.test(v))facts.push("collaborazione con il team");
       const summary=facts.length?facts.join(" · "):/\b[a-z]{4,}\b/.test(v)?"attività professionali riportate nel CV":x.text;
       result("partial",brief(x.origin+" — "+summary,125));
     }
   }else if(/fashion|luxury|moda|lusso/.test(t)){
     const d=education.find(v=>/fashion|moda|luxury|lusso/.test(fold(v)));
     if(d)result("partial",d);
   }else {
     // Never turn an informal estimated "relevant years" profile field into
     // evidence of dated work experience. Duration needs specific jobs and dates.
     // A missing explicit duration remains undocumented.
   }
   // A different CV is only relevant when the selected one has NO evidence.
   // Never overwrite a local Excel/PowerPoint match with an "other CV" result.
   if(requiredTools.length&&type==="missing"&&!language&&!degree&&!extraTools&&!duration){
     const other=altCvs.find(cv=>requiredTools.every(key=>{
       const match=sourceTools(cv.parsed_profile).get(key);
       return Boolean(match&&(!/ottim|excellent|advanced|avanzat|molto buon/i.test(t)||/avanzat|advanced|expert/i.test(match.value)));
     }));
     if(other){
       const matches=requiredTools.map(key=>sourceTools(other.parsed_profile).get(key));
       type="alternate";
       proof="Indicato nel CV «"+cvTitle(other)+"»: "+matches.map(x=>x.value+(x.confirmed?"":" (da confermare)")).join(" · ");
       suggested_cv_id=other.id||null;
     }
   }
   // If a line combines explicitly named qualifications, all must be
   // accounted for; never report Excel alone as evidence for English or a degree.
   const components=[];
   if(requiredTools.length)components.push({type,proof:proof||requiredTools.map(toolName).join(" e ")+" non documentati"});
   if(language)components.push(language);
   if(degree)components.push(degree);
   if(components.length&&extraTools)
     components.push({type:"missing",proof:"Altri strumenti richiesti: verifica le prove nel CV"});
   if(components.length&&duration)
     components.push({type:"missing",proof:"Durata dell’esperienza richiesta da verificare"});
   if(components.length>1){const total=combineProof(components);result(total.type,total.proof);suggested_cv_id=null}
   const label=type==="found"?"Presente nel CV":
     type==="detected"?"Indicato nel CV · da confermare":
     type==="alternate"?"Solo in un altro CV":
     type==="partial"?"Presente in parte":"Non indicato nel CV";
   return {text:txt,type,label,proof,suggested_cv_id};
 });
}
// Natural-language decision, grounded in the exact responsibilities and candidate's own evidence.
// Sober, short, evidence-led editorial assessment. Avoid awkward concatenation of
// raw infinitive job duties and never describe OCR-only data as verified.
export function assessDossier(job,profile,duties,checks,incomplete,language="it"){
 const it=language!=="en",p=profile||{},tasks=arr(duties).map(clean).filter(Boolean);
 const text=fold(tasks.join(" "));
 const verified=Boolean(p.profile_confirmed_by_user||p.profile_verified_from_user_history);
 const draft=p.draft_profile||{};
 const ex=arr(p.experience).length?arr(p.experience):arr(draft.experience);
 const pr=arr(p.projects).length?arr(p.projects):arr(draft.projects);
 const evidence=[
  ...ex.flatMap(x=>arr(x.evidence).map(t=>({origin:x.company||x.role||"",kind:"experience",text:clean(t),confirmed:verified&&arr(p.experience).length>0}))),
  ...pr.flatMap(x=>arr(x.evidence).map(t=>({origin:x.name||"",kind:"project",text:clean(t),confirmed:verified&&arr(p.projects).length>0})))
 ];
 const categories=[
  {re:/assort|selezione|prodotto|product|merchandis/,it:"selezione e assortimento dei prodotti",en:"product selection and assortment",proof:/assort|merchandis|product mix|capsule|collezion/},
  {re:/budget|planning|pianific|forecast/,it:"pianificazione commerciale",en:"commercial planning",proof:/\bplanning\b|forecast|pianificazion|\botb\b|open.to.buy|budget di vendita|sales budgeting/},
  {re:/vendit|sales|performance|kpi|sell.through/,it:"analisi delle vendite e della performance",en:"sales and performance analysis",proof:/analisi vendit|sales (?:analysis|report|data|performance)|\bkpi\b|sell.through|performance analysis/},
  {re:/stock|allocation|allocazion|inventar/,it:"stock e allocazioni",en:"stock and allocation",proof:/stock|allocation|allocazion|inventar/},
  {re:/visual|presentazion|collezion|collection/,it:"presentazione delle collezioni",en:"collection presentation",proof:/collezion|collection|capsule|present|garment|capi/},
  {re:/ordini|orders?|wholesale|showroom/,it:"processi wholesale e ordini",en:"wholesale and order processes",proof:/ordini|orders?|wholesale|showroom/}
 ];
 const mentioned=categories.filter(x=>x.re.test(text)).slice(0,3);
 const join=(a)=>a.length>1?a.slice(0,-1).join(", ")+(it?" e ":" and ")+a[a.length-1]:(a[0]||"");
 const work=incomplete?(it?"La descrizione disponibile non permette ancora una sintesi completa delle responsabilità.":"The available description is not sufficient for a complete assessment.")
  :mentioned.length?(it?"Le responsabilità si concentrano su ":"The responsibilities focus on ")+join(mentioned.map(x=>it?x.it:x.en))+"."
  :tasks.length?(it?"Le principali attività sono riportate nella scheda dell'annuncio, ma richiedono una lettura più approfondita.":"The main duties appear below; their scope needs a closer review.")
  :(it?"Non sono disponibili responsabilità sufficientemente dettagliate.":"The responsibilities are not described in enough detail.");
 const candidates=evidence.map(x=>{
  const relevant=mentioned.filter(cat=>cat.proof.test(fold(x.text)));
  return {...x,relevant,score:relevant.length*4+(x.kind==="experience"?0.1:0)};
 }).sort((a,b)=>b.score-a.score);
 const chosen=candidates.find(x=>x.score>=4)||null;
 let why;
 if(chosen){
  const origin=clean(chosen.origin).replace(/\s+academic project$/i,"").replace(/\s+progetto accademico$/i,"");
  const matchedArea=join(chosen.relevant.slice(0,2).map(x=>it?x.it:x.en));
  why=it
   ?(chosen.kind==="project"?"Il progetto «"+origin+"»":"L'esperienza presso "+origin)+" documenta attività collegate a "+matchedArea+"."
   :(chosen.kind==="project"?"The "+origin+" project":"Experience at "+origin)+" documents work related to "+matchedArea+".";
  if(!chosen.confirmed)why+=" "+(it?"Il testo del CV deve ancora essere confermato.":"The CV evidence still needs confirmation.");
 }else why=it?"Nel CV selezionato non emerge ancora un collegamento documentato con queste responsabilità.":"The selected CV does not yet provide direct evidence for these duties.";
 const unresolved=arr(checks).filter(x=>["missing","partial","detected"].includes(x.type));
 const alternate=arr(checks).filter(x=>x.type==="alternate");
 const shortRequirement=x=>brief(x.text,92);
 const significant=unresolved.filter(x=>languageMentions(x.text).length||/master|magistral|excel|powerpoint|degree|anni|years/i.test(x.text));
 const judgement=incomplete
  ?(it?"Analisi preliminare: annuncio incompleto":"Preliminary review: incomplete vacancy")
  :significant.length
    ?(it?"Attività pertinenti, requisiti da verificare":"Relevant duties, qualifications need review")
    :chosen
      ?chosen.confirmed?(it?"Esperienze coerenti con le attività del ruolo":"Experience aligns with the role's duties"):(it?"Collegamento da confermare nel CV":"CV evidence needs confirmation")
      :(it?"Coerenza ancora da dimostrare":"Role fit not yet established");
 const watchParts=[];
 if(unresolved.length)watchParts.push((it?"Da verificare: ":"To verify: ")+unresolved.slice(0,3).map(shortRequirement).join(" · "));
 if(alternate.length)watchParts.push(it?"Alcuni requisiti risultano in un'altra versione del CV.":"Some qualifications appear in another CV version.");
 const watch=watchParts.length?watchParts.join(" "):(it?"Non emergono lacune dai requisiti acquisiti; verifica comunque la versione completa dell'annuncio.":"No gaps are evident in the captured requirements; review the complete posting.");
 return {judgement,work,why,watch,missingCount:unresolved.length,alternateCount:alternate.length};
}

/**
 * A single employer-aware editorial explanation, rather than three disconnected
 * technical statements. Only claims already grounded by assessDossier are used.
 */
export function applicationInsight(assessment,checks=[],duties=[]){
 const a=assessment||{},proof=clean(a.why),source=fold(arr(duties).join(" "));
 const topics=[];
 const add=(re,value)=>{if(re.test(source)&&!topics.includes(value))topics.push(value)};
 add(/\bsku\b|piani di produzione|production plan/i,"pianificazione della produzione per SKU");
 add(/domanda e offerta|supply and demand|demand plan/i,"equilibrio tra domanda e disponibilità");
 add(/allocaz|allocation/i,"allocazioni di prodotto");
 add(/giacenz|stock|inventar/i,"monitoraggio delle giacenze");
 add(/report|kpi/i,"reporting e analisi");
 add(/assort|merchandis/i,"assortimento e merchandising");
 add(/client|customer|wholesale/i,"relazioni commerciali");
 const list=items=>items.length>1?items.slice(0,-1).join(", ")+" e "+items.at(-1):items[0]||"";
 const focus=topics.length?"Questa posizione unisce "+list(topics.slice(0,3))+".":clean(a.work);
 const hasProof=proof&&!/non emerge|does not yet provide|deve ancora essere confermato/i.test(proof);
 let fit="";
 if(hasProof){
   const project=/Il progetto «([^»]+)»/.exec(proof);
   fit=project
    ?"Il collegamento più concreto con il tuo CV è il progetto "+project[1]+": una base formativa pertinente, pur diversa dall'esperienza professionale richiesta per alcune attività."
    :proof.replace(/ documenta attività collegate a /," permette di valorizzare attività connesse a ");
 }else fit="Nel CV selezionato non emerge ancora un'esperienza chiaramente collegata a queste responsabilità.";
 const hard=arr(checks).filter(x=>["missing","partial","detected"].includes(x.type)&&/\banni\b|years|\b[abc][12]\b|english|inglese|francese|french|advanced|avanzat|laurea magistrale|degree/i.test(fold(x.text)));
 const final=hard.length
   ?"Un elemento da considerare è "+list(hard.slice(0,2).map(x=>clean(x.text).replace(/[.;]+$/,""))).toLowerCase()+": il curriculum scelto non ne documenta pienamente il possesso."
   :hasProof?"L'interesse per il ruolo è motivabile con queste esperienze, distinguendo ciò che hai già svolto da ciò che vorresti imparare.":"La pertinenza dell’esperienza va verificata confrontando i requisiti con le informazioni confermate del CV.";
 return [focus,fit,final].filter(Boolean).join(" ").replace(/\s+/g," ").trim();
}

export function newsTeaser(title,summary){
 const t=clean(title),s=clean(summary);
 const cleanHead=fold(t.replace(/\s+[–-]\s+[^–-]{2,50}$/,""));
 const cleanSummary=fold(s.replace(/\s+[–-]\s+[^–-]{2,50}$/,""));
 // Editorial extracts are taken from actual publisher copy; no invented article facts.
 if(s.length>=55&&cleanSummary!==cleanHead&&!cleanHead.includes(cleanSummary)&&!cleanSummary.includes(cleanHead)){
   const sentences=s.split(/(?<=[.!?])\s+/).filter(Boolean);
   const useful=sentences.filter(x=>fold(x)!==cleanHead).slice(0,3).join(" ").trim();
   return brief(useful||s,300);
 }
 // If only the headline is available, disclose the limited evidence.
 const h=fold(t);
 if(/revenue|growth|profit|sales|earnings|results|ricavi|fatturato|financial|bilancio/.test(h))
   return "La notizia riguarda risultati economici, vendite o andamento del gruppo. HUNT ha acquisito il titolo, ma non una sintesi dettagliata: apri la fonte per conoscere dati, periodo e contesto.";
 if(/ceo|director|management|appointment|nomina/.test(h))
   return "L'articolo segnala un cambiamento nella direzione o nell'organizzazione del brand. La fonte può chiarire il ruolo della persona coinvolta e le eventuali implicazioni strategiche; qui non è disponibile una sintesi completa.";
 if(/store|boutique|opening|expansion|flagship|retail|apertura/.test(h))
   return "La notizia riguarda la presenza retail del marchio, come punti vendita o mercati. Per sede, tempi e dimensioni dell'iniziativa occorre consultare l'articolo: HUNT dispone solo del titolo.";
 if(/collection|capsule|runway|collezion|product|fashion week/.test(h))
   return "L'aggiornamento tratta prodotto, collezioni o presentazioni del marchio. Per dettagli su assortimento, posizionamento e lancio, consulta l'articolo originale: la sintesi della fonte non è stata acquisita.";
 if(/campaign|creative|advertis|christmas|campagn/.test(h))
   return "Il titolo riguarda una campagna o un'iniziativa di comunicazione del brand. Il contenuto completo è disponibile presso l'editore; HUNT non ha una descrizione sufficientemente ricca per anticiparne i dettagli.";
 return "HUNT ha acquisito il titolo e la fonte della notizia, ma non abbastanza contenuto per un riepilogo affidabile. Apri l'articolo per il contesto e i dettagli.";
}
