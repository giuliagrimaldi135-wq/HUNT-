/* Real product workspace for applications.
 * Source facts and candidate evidence arrive separately. No personality scoring. */
const esc=v=>String(v??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
const qualityLabel={
 found:"Presente nel CV",detected:"Indicato nel CV",partial:"Presente in parte",
 alternate:"Solo in un altro CV",missing:"Non indicato nel CV"
};
const stateIcon={found:"✓",detected:"✓",partial:"·",alternate:"↗",missing:"—"};
function safeSource(u){
 try{const link=new URL(String(u));return ["http:","https:"].includes(link.protocol)?link.href:""}
 catch{return ""}
}
function req(item,compact=false){
 const match=item.match||{},state=match.state||"missing";
 const label=qualityLabel[state]||match.label||"Non indicato nel CV";
 const rawTitle=String(item.text||"").trim();
 const title=/^competenze excel richieste$/i.test(rawTitle)?"Conoscenza di Excel":rawTitle;
 // The short preview should show the specific skill actually written in the CV,
 // not just a vague status such as "detected" or "in a different document".
 const evidence=String(match.evidence||"").trim();
 const shortEvidence=compact&&["found","detected"].includes(state)&&evidence.length<=95;
 return '<div class="hwRequirement '+(compact?"is-compact":"")+'">'+
   '<span class="hwRequirementIcon hwRequirementIcon-'+esc(state)+'" aria-hidden="true">'+(stateIcon[state]||"·")+'</span>'+
   '<div class="hwRequirementCopy"><strong>'+esc(title)+'</strong>'+
   ((!compact||shortEvidence)&&evidence?'<p class="'+(compact?"hwCompactEvidence":"")+'">'+esc(evidence)+'</p>':"")+'</div>'+
   '<span class="hwRequirementStatus">'+esc(label)+'</span></div>';
}
function responsibilities(duties,limit){
 const list=Array.isArray(duties)?duties.filter(Boolean):[];
 return list.length?'<ul class="hwTaskList">'+list.slice(0,limit||list.length).map(t=>'<li><p>'+esc(t)+'</p></li>').join("")+'</ul>':
 '<p class="hwEmpty">La descrizione acquisita non contiene attività sufficientemente dettagliate. Il collegamento all’annuncio originale rimane disponibile.</p>';
}
function naturalJoin(items){
 if(!items.length)return "";
 if(items.length===1)return items[0];
 return items.slice(0,-1).join(", ")+" e "+items.at(-1);
}
export function describePosition(duties=[],title=""){
 const text=(Array.isArray(duties)?duties:[]).filter(Boolean).join(" ").toLowerCase();
 const topics=[
  [/budget|spes[ae]|finanz|financial planning/,"pianificazione e monitoraggio dei budget"],
  [/stock|giacenz|inventar|disponibilit[aà] dei prodotti/,"gestione delle disponibilità di prodotto"],
  [/allocaz|allocation|distribuzione dei prodotti/,"allocazione dei prodotti"],
  [/vendit|sales performance|sales report|sales data/,"analisi delle vendite"],
  [/assortiment|product mix|mix di prodotto/,"assortimenti e mix di prodotto"],
  [/produzione|production plan|pianificazione.*sku/,"pianificazione della produzione"],
  [/fornitor|sourcing|supplier/,"rapporti con i fornitori"],
  [/e-commerce|ecommerce|online store/,"attività e-commerce"],
  [/client|customer|accoglienz/,"relazione con i clienti"],
  [/visual merchandis|allestiment|vetrin/,"presentazione dei prodotti negli spazi di vendita"],
  [/campagn|marketing|comunicazion|content/,"iniziative commerciali e di comunicazione"],
  [/retail|negoz|boutique|store operations/,"attività operative nei punti vendita"]
 ];
 const matched=topics.filter(([re])=>re.test(text)).map(x=>x[1]);
 if(/budget/.test(text)&&/stock|giacenz|allocaz/.test(text)){
  return "La posizione si concentra sulla pianificazione commerciale e sulla disponibilità dei prodotti. L’annuncio descrive un lavoro che collega il controllo dei budget al monitoraggio dello stock e delle allocazioni: informazioni da leggere insieme per seguire la disponibilità dei prodotti. Nel concreto, il ruolo prevede di tenere sotto osservazione questi aspetti e di supportare le attività di pianificazione. È quindi una posizione che mette in relazione analisi commerciale e gestione operativa del prodotto, con un’attenzione particolare ai budget, alle giacenze e alla loro distribuzione.";
 }
 if(matched.length>=2)return "Dalla descrizione emerge una posizione che mette in relazione "+naturalJoin(matched.slice(0,3))+". Le responsabilità pubblicate si concentrano su queste aree e sul modo in cui vengono gestite nel lavoro quotidiano. Qui sotto trovi i compiti e i requisiti indicati dall’azienda.";
 if(matched.length===1)return "Il lavoro si concentra soprattutto su "+matched[0]+". È l’area che emerge con maggiore chiarezza dalle responsabilità pubblicate dal brand. Nella sezione «Attività e responsabilità» puoi leggere i compiti descritti nell’annuncio, senza aggiungere attività non indicate dall’azienda.";
 const role=String(title||"").trim();
 if((Array.isArray(duties)?duties:[]).filter(Boolean).length){
  return "Per il ruolo"+(role?" di "+role:"")+" l'annuncio originale elenca alcune attività: le trovi qui sotto.";
 }
 return "Per questa posizione non è ancora disponibile una descrizione delle responsabilità sufficientemente dettagliata. Puoi consultare l'annuncio originale per verificare mansioni e perimetro del ruolo.";
}

// Cover letter: written only from confirmed CV evidence linked to the vacancy,
// editable and saved by the person. Without evidence it explains why.
export function letterSection(letter){
 if(!letter)return "";
 const evidence=Array.isArray(letter.evidence)?letter.evidence:[];
 const head='<header class="hwLetterHead"><span class="hwBriefKicker">Il tuo dossier</span><h3>Lettera di presentazione</h3>'+
  '<p>Scritta da HUNT con le esperienze e i risultati del CV scelto, collegati alle attività di questo annuncio con le sue parole e, quando ci sono, alle notizie recenti dell’azienda. Nessuna competenza o risultato inventato, meno di 300 parole. Prima di inviarla aggiungi un dettaglio tuo, salvala e scaricala in Word.</p></header>';
 if(!letter.text){
  return '<section class="hwLetter" id="huntLetter">'+head+
   (letter.reason?'<p class="hwLetterReason">'+esc(letter.reason)+'</p>':"")+
   (letter.canGenerate?'<button class="hwLetterPrimary" type="button" id="letterGenerate">Prepara la lettera</button>':"")+
   '</section>';
 }
 const status=letter.savedAt?"Salvata il "+esc(letter.savedAt)+(letter.edited?" · con le tue modifiche":""):"Bozza non ancora salvata";
 return '<section class="hwLetter" id="huntLetter">'+head+
  (letter.notice?'<p class="hwLetterReason">'+esc(letter.notice)+'</p>':"")+
  '<label class="hwLetterLabel" for="letterSubject">Oggetto</label><input id="letterSubject" class="hwLetterSubject" value="'+esc(letter.subject||"")+'">'+
  '<label class="hwLetterLabel" for="letterText">Testo</label><textarea id="letterText" class="hwLetterText" rows="18">'+esc(letter.text)+'</textarea>'+
  '<div class="hwLetterBar"><span class="hwLetterStatus" id="letterStatus">'+status+'</span><div class="hwLetterActions">'+
   '<button type="button" class="hwLetterPrimary" id="letterSave">Salva</button>'+
   '<button type="button" class="hwLetterSecondary" id="letterCopy">Copia</button>'+
   '<button type="button" class="hwLetterSecondary" id="letterWord">Scarica in Word</button>'+
   (letter.canGenerate?'<button type="button" class="hwLetterSecondary" id="letterRegenerate" title="Crea una nuova versione partendo da CV, annuncio e notizie dell’azienda">Genera una nuova versione</button>':"")+
  '</div></div>'+
  (evidence.length?'<details class="hwLetterSources"><summary>Da quali parti del CV viene</summary><ul>'+evidence.map(e=>'<li><strong>'+esc(e.origin||"")+'</strong> · '+esc(e.value||"")+'</li>').join("")+'</ul></details>':"")+
  '</section>';
}
export function renderJobWorkspace(data={}){
 const summary=String(data.summary||"").trim();
 const duties=Array.isArray(data.duties)?data.duties:[];
 const relevant=Array.isArray(data.relevant)?data.relevant:[];
 const cvs=Array.isArray(data.cvs)?data.cvs:[];
 const source=safeSource(data.sourceUrl);
 const chosen=cvs.find(x=>x.selected)||null;
 const cvOpts=cvs.map(cv=>'<option value="'+esc(cv.id)+'" '+(cv.selected?"selected":"")+'>'+esc(cv.name)+(cv.primary?" · principale":"")+'</option>').join("");
 const roleDescription=describePosition(duties,data.roleTitle||"");
 const verification=!chosen?"Nessun CV selezionato":chosen.verified?"Informazioni del CV verificate":chosen.readable?"Dati del CV ancora da verificare":"CV da leggere e verificare";
 // The announcement's duties and requirements are shown directly (first
 // points visible), not hidden behind two empty "+" buttons. The complete
 // list opens in place only when there is more to read.
 const PREVIEW=4;
 const dutyList=duties.filter(Boolean);
 const inCv=relevant.filter(r=>["found","detected"].includes(r.match?.state)).length;
 const more=(id,label,count)=>count>PREVIEW?
  '<button class="hwBriefMore" type="button" data-hunt-explore="'+id+'" aria-controls="huntExplore-'+id+'" aria-expanded="false">'+label+' ('+count+') <span aria-hidden="true">↓</span></button>':"";
 const pane=(id,body)=>
  '<section class="hwExplorePanel" data-hunt-explore-panel="'+id+'" id="huntExplore-'+id+'" hidden>'+
    '<button class="hwExploreClose" type="button" data-hunt-explore-close="'+id+'">Chiudi <span aria-hidden="true">×</span></button>'+body+'</section>';
 const tasks=pane("tasks",
  '<h4>Tutte le attività previste</h4><p class="hwPanelSubhead">Responsabilità riportate nell’annuncio.</p>'+responsibilities(duties));
 const criteria=pane("criteria",
  '<h4>Tutti i requisiti</h4><p class="hwPanelSubhead">Confronto basato sulle informazioni disponibili nel CV scelto.</p>'+
  '<div class="hwRequirementList is-full">'+relevant.map(r=>req(r,false)).join("")+'</div>');
 const dutyCol='<section class="hwBriefCol" aria-labelledby="hwBriefTasks"><header><span class="hwBriefKicker">Nell’annuncio</span><h3 id="hwBriefTasks">Cosa farai</h3></header>'+
  (dutyList.length?'<ol class="hwBriefTasks">'+dutyList.slice(0,PREVIEW).map(t=>'<li>'+esc(t)+'</li>').join("")+'</ol>':
   '<p class="hwEmpty">L’annuncio non descrive le attività in modo sufficiente: controllale sull’annuncio originale.</p>')+
  more("tasks","Tutte le attività",dutyList.length)+'</section>';
 const reqCol='<section class="hwBriefCol" aria-labelledby="hwBriefReqs"><header><span class="hwBriefKicker">'+
  (relevant.length&&chosen?esc(inCv+" di "+relevant.length+" già nel tuo CV"):"Nell’annuncio")+'</span><h3 id="hwBriefReqs">Cosa ti chiedono</h3></header>'+
  (relevant.length?'<div class="hwRequirementList">'+relevant.slice(0,PREVIEW).map(r=>req(r,true)).join("")+'</div>':
   '<p class="hwEmpty">L’annuncio non elenca requisiti sufficienti per un confronto documentato.</p>')+
  more("criteria","Tutti i requisiti",relevant.length)+'</section>';
 return '<section id="huntJobPreparation" class="section huntWorkspace huntWorkspaceEditorial" aria-label="Dettaglio della posizione">'+
  '<div class="hwLayout"><div class="hwMain">'+
   '<article class="hwRoleStory"><header class="hwRoleStoryHead"><span class="hwEyebrow">Dentro la posizione</span>'+
   '<h2>Il ruolo, in sintesi</h2></header>'+
   '<p class="hwRoleDescription">'+esc(roleDescription)+'</p>'+
   (summary?'<section class="hwRoleFit"><span class="hwRoleFitLabel">In relazione al tuo profilo</span><p>'+esc(summary)+'</p></section>':"")+
   '</article>'+
   '<div class="hwBrief" role="group" aria-label="Attività e requisiti della posizione">'+dutyCol+reqCol+'</div>'+
   '<div class="hwExplorePanels">'+tasks+criteria+'</div>'+
   letterSection(data.letter)+
   '<footer class="hwSource"><span>'+(data.sourceActionable===false?"Dal testo acquisito in precedenza: disponibilità della posizione non confermata":data.officiallyVerified?"Dal testo dell’annuncio ufficiale":"Dal testo disponibile dell’annuncio: verifica i dettagli sull’originale")+'</span></footer>'+
  '</div><aside class="hwAside" aria-label="Prepara la candidatura">'+
   '<section class="hwAsideCard"><span class="hwEyebrow">Il tuo dossier</span><h3>Curriculum da utilizzare</h3>'+
   '<p>HUNT propone la versione più pertinente. La scelta finale è tua.</p>'+
   '<label for="dossierCv" class="hwCvLabel">Curriculum</label>'+
   '<select id="dossierCv" aria-label="CV da utilizzare">'+(cvOpts||'<option value="">Nessun CV caricato</option>')+'</select>'+
   '<p class="hwCvState"><span class="hwCvStateDot" aria-hidden="true"></span><span>'+esc(verification)+'</span></p>'+
   '<button class="hwAsideTextAction" type="button" id="reviewRequirementsProfile">'+(chosen&&!chosen.verified?"Verifica i dati del CV":"Gestisci i tuoi CV")+' <span aria-hidden="true">↗</span></button></section>'+
   (source?'<a href="'+esc(source)+'" target="_blank" rel="noopener noreferrer" class="hwOpenSource">'+(data.sourceActionable===false?"Controlla la fonte originale":"Vai all’annuncio e candidati")+' <span aria-hidden="true">↗</span></a>':"")+
   '</aside></div></section>';
}
