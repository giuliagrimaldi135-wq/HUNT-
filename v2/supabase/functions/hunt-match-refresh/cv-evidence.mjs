const FAMILIES={
 "Merchandising":[/merchandising mix|product mix|assortimento|assortment|product assortment/i,/sell.?in|sell.?out|kpi|sales analysis|retail performance/i,/capsule|collection planning|collezion/i,/showroom/i],
 "Buying":[/open.to.buy|\botb\b|buying budget/i,/buyer|buying|supplier|vendor/i,/assortiment|assortment|product selection/i,/ordini|orders|showroom/i],
 "Planning & Allocation":[/allocation|allocazione|stock allocation/i,/forecast|planning|pianificazion/i,/budget|\bkpi\b|sales analysis|performance/i,/inventory|stock|assortment/i],
 "E-commerce & Digital":[/e.commerce|ecommerce|e.shop/i,/conversion|digital sales|online sales/i,/product assortment|assortimento|site merchandising/i,/analytics|performance|\bkpi\b/i],
 "Retail & Retail Operations":[/store operations|retail operations|retail network/i,/\bkpi\b|performance|stock|processes/i,/boutique operations|store team|store staff|store network/i,/order entry|inserimento ordini|registrazione ordini/i]
};
function evidenceFacts(profile) {
 const rows=[];
 for(const e of profile?.experience||[]){
   for(const fact of e.evidence||[])if(typeof fact==="string"&&fact.trim())rows.push({text:fact,source:"experience:"+String(e.company||e.role||"")});
 }
 for(const p of profile?.projects||[]){
   for(const fact of p.evidence||[])if(typeof fact==="string"&&fact.trim())rows.push({text:fact,source:"project:"+String(p.name||"")});
 }
 for(const tool of profile?.tools||[])if(typeof tool==="string"&&tool.trim())rows.push({text:tool,source:"tool"});
 return rows;
}
export function chooseRelevantCvProfile(versions,family,description) {
 const verified=(versions||[]).filter(v=>v?.parsed_profile?.profile_confirmed_by_user||v?.parsed_profile?.profile_verified_from_user_history);
 if(!verified.length)return {};
 const patterns=FAMILIES[family]||[];
 const needs=new Set(String(description||"").toLowerCase().match(/\b[a-z]{5,}\b/g)||[]);
 const ranked=verified.map(v=>{
   const facts=evidenceFacts(v.parsed_profile);
   // Repeated showroom phrases must not inflate the score across different CVs.
   const domainCoverage=patterns.reduce((sum,re,index)=>{
     const matched=facts.some(f=>re.test(f.text));
     return sum+(matched?(index===0?17:index===1?12:index===2?9:4):0);
   },0);
   const relatedFacts=facts.filter(f=>patterns.some(re=>re.test(f.text)));
   const distinctOrigins=new Set(relatedFacts.map(f=>f.source)).size;
   const lexical=new Set();
   for(const fact of relatedFacts)for(const w of fact.text.toLowerCase().match(/\b[a-z]{5,}\b/g)||[])
     if(needs.has(w)&&!["about","their","these","other","roles","skills","years","work","experience"].includes(w))lexical.add(w);
   const score=domainCoverage+Math.min(distinctOrigins,3)*3+Math.min(lexical.size,7)*2+(v.is_default?1:0);
   return {profile:v.parsed_profile,score,overlap:matchingCvEvidence(v.parsed_profile,description).points,default:!!v.is_default};
 });
 ranked.sort((a,b)=>b.overlap-a.overlap||b.score-a.score||Number(b.default)-Number(a.default));
 return ranked[0].profile;
}

// Career-fit points require a specific concept on BOTH sides of the match.
// Generic role names, employer names and a lone "showroom" do not count.
// Each concept contributes at most once regardless of repetition.
const CONCEPTS=[
 ["Assortimento e mix prodotto",3,/\b(?:assortment|assortimento|product mix|merchandising mix|product selection|selezione prodotto)\b/i],
 ["Collezioni e capsule",2,/\b(?:collection planning|collection development|capsule|pianificazione (?:delle )?collezioni|sviluppo collezioni)\b/i],
 ["Analisi vendite e performance",4,/\b(?:sales analysis|sales reporting|sales performance|analisi (?:delle )?vendite|analisi performance|retail performance)\b/i],
 ["Sell-in e sell-out",3,/\b(?:sell[ -]?in|sell[ -]?out)\b/i],
 ["KPI e report",2,/\b(?:kpis?|key performance indicators|indicatori di performance|reporting|reportistica)\b/i],
 ["Forecast e pianificazione domanda",4,/\b(?:forecast(?:ing|s)?|demand planning|previsioni di vendita|pianificazione (?:della )?domanda)\b/i],
 ["Allocazione",4,/\b(?:allocation|allocazione|stock allocation)\b/i],
 ["Stock e inventario",3,/\b(?:inventory|inventario|stock levels?|stock management|gestione stock|gestione scorte)\b/i],
 ["Open-to-buy",4,/\b(?:open[ -]to[ -]buy|otb)\b/i],
 ["Costing e marginalità",4,/\b(?:costing|gross margin|marginalit[aà]|analisi (?:dei )?costi)\b/i],
 ["Ordini",3,/\b(?:order entry|order processing|purchase orders?|inserimento (?:degli )?ordini|presa ordini|gestione ordini)\b/i],
 ["Fornitori e sourcing",3,/\b(?:vendor management|supplier management|supplier sourcing|product sourcing|gestione fornitori|ricerca fornitori)\b/i],
 ["Sviluppo prodotto",4,/\b(?:product development|sviluppo prodotto|prototype development|sample development|sviluppo campioni)\b/i],
 ["Operatività retail",3,/\b(?:store operations|retail operations|retail network|operativit[aà] (?:dei )?negozi)\b/i],
 ["Logistica e distribuzione",3,/\b(?:logistics|distribution|logistica|distribuzione|spedition)\b/i],
 ["Recruiting e selezione",4,/\b(?:recruiting|recruitment|talent acquisition|candidate screening|selezione (?:del )?personale)\b/i],
 ["Onboarding e formazione",3,/\b(?:onboarding|employee training|formazione (?:del )?personale)\b/i],
 ["Visual merchandising",3,/\b(?:visual merchandising|window displays?|allestimento vetrine)\b/i],
 ["CRM e clienteling",3,/\b(?:crm|clienteling|customer relationship management)\b/i],
 ["E-commerce",3,/\b(?:e[ -]?commerce|e[ -]?shop|digital sales|online sales|vendite online)\b/i],
 ["Marketing digitale",3,/\b(?:digital marketing|campagne digitali|paid media|search engine optimization|seo)\b/i],
 ["Excel",2,/\bexcel\b/i],
 ["Tabelle pivot",3,/\b(?:pivot tables?|tabelle pivot)\b/i],
 ["SAP",3,/\bsap\b/i],
 ["Power BI",3,/\bpower\s*bi\b/i],
 ["SQL",3,/\bsql\b/i],
 ["Adobe Illustrator",3,/\b(?:adobe illustrator|illustrator)\b/i],
 ["Photoshop",3,/\bphotoshop\b/i],
 ["AutoCAD",3,/\bautocad\b/i]
];

// A CV fact saying a skill is absent must never award points. This is a
// deliberately conservative heuristic, not a natural-language qualification parser.
function affirmativeFact(text,pattern){
  return String(text||"").split(/[;.!?\n]+/).some(clause=>
    pattern.test(clause)&&
    !/\b(?:no experience|without experience|not familiar|not proficient|no knowledge|nessuna esperienza|senza esperienza|non conosco|non possiedo|non ho esperienza)\b/i.test(clause));
}

export function matchingCvEvidence(profile,description){
  const confirmed=Boolean(profile?.profile_confirmed_by_user||profile?.profile_verified_from_user_history);
  if(!confirmed)return {points:0,reasons:[],gaps:["CV non confermato: la compatibilità con competenze ed esperienze non è ancora verificabile."],matched:[]};
  const facts=evidenceFacts(profile);
  const job=String(description||"");
  const requested=CONCEPTS.filter(([, , pattern])=>pattern.test(job));
  const matches=requested.flatMap(([label,points,pattern])=>{
    const sources=facts.filter(f=>affirmativeFact(f.text,pattern)).map(f=>f.source);
    return sources.length?[{label,points,source:sources.some(s=>s.startsWith("experience:"))?"esperienza":sources.some(s=>s.startsWith("project:"))?"progetto":"strumento"}]:[];
  }).sort((a,b)=>b.points-a.points||a.label.localeCompare(b.label,"it"));
  const reasons=matches.slice(0,4).map(m=>"Nell’annuncio e nel CV: "+m.label+" ("+m.source+(m.source==="esperienza"?" documentata":" documentato")+").");
  const gaps=requested.length&&!matches.length?["Il CV confermato non documenta ancora competenze specifiche in comune con quelle riconosciute nell’annuncio."]:[];
  return {points:Math.min(16,matches.reduce((n,m)=>n+m.points,0)),reasons,gaps,matched:matches.map(m=>m.label)};
}

const LANGUAGE_NAMES={
 italian:/\b(?:italian|italiano|italiana|italien)\b/i,
 english:/\b(?:english|inglese|anglais|ingles)\b/i,
 french:/\b(?:french|francese|fran[cç]ais)\b/i,
 german:/\b(?:german|tedesco|deutsch|allemand)\b/i,
 spanish:/\b(?:spanish|spagnolo|espa[nñ]ol|espagnol)\b/i
};
const LANGUAGE_LABELS={italian:"italiano",english:"inglese",french:"francese",german:"tedesco",spanish:"spagnolo"};
export function requiredLanguageEvidence(profile,required=[]){
  if(!(profile?.profile_confirmed_by_user||profile?.profile_verified_from_user_history))return {penalty:0,gaps:[]};
  const names=(Array.isArray(profile.languages)?profile.languages:[]).filter(v=>typeof v==="string").join("; ");
  const missing=[...new Set(required)].filter(l=>LANGUAGE_NAMES[l]&&!LANGUAGE_NAMES[l].test(names));
  return {penalty:names.trim()?Math.min(6,missing.length*2):0,gaps:missing.map(l=>"Lingua richiesta nell’annuncio non documentata nel CV: "+LANGUAGE_LABELS[l]+". Da verificare.")};
}
