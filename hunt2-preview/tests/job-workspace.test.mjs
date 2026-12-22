import {test} from "node:test";
import assert from "node:assert/strict";
import {renderJobWorkspace,describePosition} from "../job-workspace.js";

const facts={
 summary:"Il ruolo collega stock, allocazioni e la pianificazione commerciale. Il progetto Gucci offre una base formativa.",
 duties:["Sviluppare piani di produzione per SKU","Monitorare lo stock","Supportare allocazione e reporting"],
 relevant:[
  {text:"Competenze Excel richieste",match:{state:"detected",evidence:"Excel (avanzato)"}},
  {text:"1–2 anni di esperienza in planning",match:{state:"missing",evidence:""}}
 ],
 cvs:[{id:"a",name:"Merchandising",selected:true,primary:true,verified:true,readable:true},
      {id:"b",name:"Fashion Management",selected:false,primary:false,readable:true}],
 officiallyVerified:true,sourceUrl:"https://jobs.lever.co/mulberry/test"
};

test("Editorial role explanation is the first thing visitors see",()=>{
 const html=renderJobWorkspace(facts);
 assert.match(html,/Dentro la posizione/);
 assert.match(html,/Il ruolo, in sintesi/);
 assert.match(html,/HUNT propone la versione più pertinente\. La scelta finale è tua\./);
 assert.match(html,/Curriculum da utilizzare/);
 assert.match(html,/class="hwRoleDescription"/);
 assert.match(html,/In relazione al tuo profilo/);
 assert.match(html,/Il progetto Gucci offre una base formativa/);
 assert.doesNotMatch(html,/hwDisclosureList|hwSummaryCard|data-job-workspace-tab|role="tablist"/);
});
test("Duties and requirements are visible at once, with the full list on demand",()=>{
 const many={...facts,duties:["Uno","Due","Tre","Quattro","Cinque"]};
 const html=renderJobWorkspace(many);
 assert.match(html,/class="hwBrief"/);
 assert.match(html,/Cosa farai/);
 assert.match(html,/Cosa ti chiedono/);
 assert.match(html,/0 di 2 confermati nel CV/);
 assert.doesNotMatch(html,/class="hwExploreChoice"|Per approfondire/);
 // first four duties visible, the fifth only in the complete list
 const brief=html.slice(html.indexOf('class="hwBrief"'),html.indexOf("hwExplorePanels"));
 assert.ok(brief.includes("Quattro")&&!brief.includes("Cinque"));
 assert.match(html,/data-hunt-explore="tasks" aria-controls="huntExplore-tasks" aria-expanded="false">Tutte le attività \(5\)/);
 assert.doesNotMatch(html,/data-hunt-explore="criteria"/);
 assert.match(html,/data-hunt-explore-panel="tasks"/);
 assert.match(html,/data-hunt-explore-panel="criteria"/);
});
test("Without a CV no 'already in your CV' count is claimed",()=>{
 const html=renderJobWorkspace({...facts,cvs:[]});
 assert.doesNotMatch(html,/confermati nel CV/);
});
test("CV choices, requirement evidence, and responsibilities remain available",()=>{
 const html=renderJobWorkspace(facts);
 assert.match(html,/<option value="a" selected>/);
 assert.match(html,/<option value="b" >/);
 assert.match(html,/id="dossierCv"/);
 assert.match(html,/Gestisci i tuoi CV/);
 for(const duty of facts.duties)assert.ok(html.includes(duty));
 assert.match(html,/Conoscenza di Excel/);
 assert.match(html,/Excel \(avanzato\)/);
 assert.match(html,/Indicato nel CV/);
 assert.match(html,/Non indicato nel CV/);
});
test("CV with unverified data offers a direct verification route",()=>{
 const html=renderJobWorkspace({...facts,cvs:[{id:"x",name:"Planning",selected:true,readable:true,verified:false}]});
 assert.match(html,/Verifica i dati del CV/);
 assert.match(html,/Dati del CV ancora da verificare/);
});
test("Job application URL is safe and appears once",()=>{
 const html=renderJobWorkspace(facts);
 assert.equal((html.match(/href="https:\/\/jobs\.lever\.co\/mulberry\/test"/g)||[]).length,1);
 const attack=renderJobWorkspace({...facts,duties:['<img src=x onerror=alert(1)>'],sourceUrl:"javascript:alert(1)"});
 assert.doesNotMatch(attack,/<img src=x/);
 assert.match(attack,/&lt;img/);
 assert.doesNotMatch(attack,/href="javascript:/);
});
test("Missing source details do not cause made-up descriptions",()=>{
 const html=renderJobWorkspace({...facts,duties:[],relevant:[],sourceUrl:"",summary:""});
 assert.match(html,/non è ancora disponibile una descrizione/);
 assert.match(html,/L’annuncio non elenca requisiti sufficienti/);
 assert.doesNotMatch(html,/In relazione al tuo profilo/);
});
test("Role narrative stays grounded in duties",()=>{
 const text=describePosition(["Supportare pianificazione e monitoraggio dei budget","Monitorare stock e allocazione dei prodotti"]);
 assert.match(text,/pianificazione commerciale/);
 assert.match(text,/controllo dei budget/);
 assert.ok(text.length>370,"The rich overview should not collapse into a one-sentence list");
 assert.doesNotMatch(describePosition([],"Retail Intern"),/analisi vendite/i);
});

import {letterJobFingerprint,letterSourceNotice,saveLetterMetadata,letterVacancyChanged,letterCvChanged} from "../dossier-letter-state.mjs";
const letterCvA={id:"A",updated_at:"2026-12-01T10:00:00Z"},letterCvB={id:"B",updated_at:"2026-12-02T10:00:00Z"};
const vacancy={id:"job",canonical_title:"Buying Intern",description:"Official responsibilities",primary_apply_url:"https://example.com/job"};
const savedLetter=saveLetterMetadata({cv:letterCvA,job:vacancy,text:"Text A",generatedText:"Text A",generatedEvidence:[{origin:"CV",value:"Order entry"}],now:"2026-12-21T10:00:00Z"});
test("saved letter is not reassigned when selecting a different CV",()=>{
 assert.match(letterSourceNotice(savedLetter,letterCvB,vacancy),/altro CV/);
 const saved=saveLetterMetadata({previous:savedLetter,cv:letterCvB,job:vacancy,text:"Manual edit",now:"2026-12-21T11:00:00Z"});
 assert.equal(saved.letter_cv_id,"A");
 assert.equal(saved.letter_cv_updated_at,letterCvA.updated_at);
 assert.deepEqual(saved.letter_evidence,savedLetter.letter_evidence);
 assert.equal(saved.user_edited,true);
});
test("only explicit regeneration refreshes letter provenance, including new evidence",()=>{
 const changed={...vacancy,description:"New responsibilities"};
 const saved=saveLetterMetadata({previous:savedLetter,cv:letterCvB,job:changed,text:"Text B",generatedText:"Text B",generatedEvidence:[{origin:"CV B",value:"Forecast"}],now:"2026-12-21T11:00:00Z"});
 assert.equal(saved.letter_cv_id,"B");
 assert.equal(saved.letter_job_fingerprint,letterJobFingerprint(changed));
 assert.equal(saved.letter_evidence[0].origin,"CV B");
 assert.equal(letterSourceNotice(saved,letterCvB,changed),"");
});
test("updated CV, changed vacancy and legacy letter are visibly marked for review",()=>{
 assert.match(letterSourceNotice(savedLetter,{...letterCvA,updated_at:"2026-12-21"},vacancy),/CV è stato aggiornato/);
 assert.match(letterSourceNotice(savedLetter,letterCvA,{...vacancy,description:"Changed"}),/annuncio è cambiato/);
 assert.match(letterSourceNotice({letter_cv_id:"A"},letterCvA,vacancy),/precedente ai controlli/);
 assert.match(letterSourceNotice({},letterCvA,vacancy),/non è identificabile/);
});

test("historical dossier preserves a saved letter without enabling new preparation",()=>{
 const html=renderJobWorkspace({...facts,sourceActionable:false,letter:{text:"Bozza conservata",canGenerate:false,notice:"Annuncio chiuso"}});
 assert.match(html,/Controlla la fonte originale/);
 assert.doesNotMatch(html,/Vai all’annuncio e candidati|id="letterRegenerate"|id="letterGenerate"/);
 assert.match(html,/Bozza conservata/);
 assert.match(html,/id="letterSave"/);
 assert.match(html,/id="letterCopy"/);
 assert.match(html,/id="letterWord"/);
 assert.match(html,/Annuncio chiuso/);
});

test("Only confirmed evidence counts towards the requirement summary; OCR is explicitly provisional",()=>{
 const html=renderJobWorkspace({...facts,relevant:[...facts.relevant,{text:"English C1",match:{state:"found",evidence:"English C1"}}]});
 assert.match(html,/1 di 3 confermati nel CV/);
 assert.match(html,/Indicato nel CV · da confermare/);
 assert.match(html,/Presente nel CV/);
 assert.doesNotMatch(html,/2 di 3 confermati/);
});

test("letter generation rejects changed description, destination, company and city, not verification timestamps",()=>{
 const opened={...vacancy,company_id:"companyA",companies:{name:"Maison A"},city:"Milano",last_verified_at:"old"};
 assert.equal(letterVacancyChanged(opened,{...opened,last_verified_at:"new",description:"  Official   responsibilities  "}),false);
 for(const patch of [{description:"New responsibilities"},{primary_apply_url:"https://example.com/new"},{canonical_title:"Senior Buyer"},{company_id:"companyB"},{companies:{name:"Maison B"}},{city:"Roma"}]){
  assert.equal(letterVacancyChanged(opened,{...opened,...patch}),true,JSON.stringify(patch));
  assert.notEqual(letterJobFingerprint(opened),letterJobFingerprint({...opened,...patch}));
 }
});
test("letter generation requires the selected active CV revision",()=>{
 const open={id:"A",updated_at:"2026-12-01T10:00:00Z"};
 assert.equal(letterCvChanged(open,{...open,active:true}),false);
 for(const fresh of [null,{...open,active:false},{...open,active:true,id:"B"},{...open,active:true,updated_at:null},{...open,active:true,updated_at:"2026-12-22T10:00:00Z"}])assert.equal(letterCvChanged(open,fresh),true);
});

test("legacy v1 letter fingerprint remains recognizable without claiming a change",()=>{
 const value=JSON.stringify([vacancy.id,vacancy.canonical_title,vacancy.primary_apply_url,vacancy.description]);
 let hash=2166136261;
 for(let i=0;i<value.length;i++)hash=Math.imul(hash^value.charCodeAt(i),16777619)>>>0;
 const legacy={...savedLetter,letter_job_fingerprint:"v1-"+hash.toString(16).padStart(8,"0")};
 assert.match(letterSourceNotice(legacy,letterCvA,vacancy),/precedente ai controlli completi/);
 assert.match(letterSourceNotice(legacy,letterCvA,{...vacancy,description:"Changed"}),/annuncio è cambiato/);
});
