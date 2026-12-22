import test from "node:test";
import assert from "node:assert/strict";
import { prepareCoverLetter, vacancyHighlights, pickCompanyNews, BANNED, BANNED_EN, cvContacts, italianDate } from "../cover-letter.mjs";
import { enClause, roleDuty, isEnglish } from "../letter-en.mjs";

// Invented person and CV: no real personal data in the repository.
const now = Date.parse("2026-12-15T10:00:00Z");
const enDescription = "As Merchandising Intern you will support the team on assortment planning and product mix, prepare weekly sales analysis and sell-through reports, monitor stock levels and allocation across the store network, and collaborate with buying on collection reviews. Requirements: degree in fashion management, fluent English.";
const itDescription = "Il/la Merchandising Intern supporterà il team nella gestione dell'assortimento e nell'analisi delle vendite settimanali, monitorando lo stock e le allocazioni sulla rete dei negozi. Collaborerà con il buying nelle revisioni delle collezioni. Requisiti: laurea in fashion management, ottima conoscenza dell'inglese e di Excel.";
const job = (description) => ({ canonical_title: "Merchandising Intern", city: "Milano", description, companies: { name: "Example Maison" } });
const enCv = { parsed_profile: { profile_confirmed_by_user: true, raw_text: "Anna Prova\nanna@example.com | 333 1234567 | Milano (MI)",
  experience: [
    { company: "Showroom Example (Example Group)", role: "Sales Intern", start: "2025-11", end: "2026-02", evidence: ["Entered and managed client orders during the sales campaign", "Kept the sample collection in order and the showroom ready for appointments", "Stock allocation and inventory management"] },
    { company: "Studio Rossi S.r.l.", role: "Secretary", evidence: ["Kept invoices and records up to date", "Handled the office agenda"] }],
  projects: [{ name: "Gucci academic project", evidence: ["Analysed collections, stores, pricing and competitors", "Defined the assortment and the merchandising plan"] }],
  education: [{ program: "Diploma in Fashion Management", school: "Istituto Example Milano", end: "06/2026" }],
  tools: ["Excel avanzato", "PowerPoint avanzato"], languages: ["Italiano madrelingua", "Inglese avanzato C1"] } };
const itCv = { parsed_profile: { profile_confirmed_by_user: true, raw_text: "Anna Prova\nanna@example.com | 333 1234567 | Milano (MI)",
  experience: [
    { company: "Showroom Example", role: "Sales Intern", start: "2025-11", end: "2026-02", evidence: ["Gestione dello stock e delle allocazioni", "Gestito 120 ordini della campagna vendite"] },
    { company: "Studio Rossi S.r.l.", role: "Segretaria", evidence: ["Gestito fatture e archivio", "Organizzato l'agenda dell'ufficio"] }],
  projects: [{ name: "Gucci academic project", evidence: ["Analisi delle collezioni e dei competitor", "Definizione dell'assortimento e del piano di merchandising"] }],
  education: [{ program: "Diploma in Fashion Management", school: "Istituto Example Milano", end: "06/2026" }],
  tools: ["Excel avanzato"], languages: ["Italiano madrelingua", "Inglese fluente"] } };

test("English posting → English letter with the layout of the user's example", () => {
  const r = prepareCoverLetter({ job: job(enDescription), cv: enCv, name: "Anna Prova", availability: "Posso iniziare da subito.", now });
  assert.equal(r.lang, "en");
  assert.match(r.text, /^Anna Prova\nanna@example\.com \| 333 1234567 \| Milano \(MI\)\n\n15 December 2026\n\nHiring Team\nExample Maison\n\nDear Hiring Team,\n\n/);
  // 1. The role in the company (the posting's words), why, the studies with the end date.
  assert.match(r.text, /At Example Maison, the Merchandising Intern will support the team on assortment planning and product mix and prepare weekly sales analysis and sell-through reports\./);
  assert.match(r.text, /I'm applying because this role puts assortment, sales analysis and stock at its center\./);
  assert.match(r.text, /in my Diploma in Fashion Management at Istituto Example Milano, which I finished in June 2026\./);
  // 2. Studies and projects, named; tools from the CV.
  assert.match(r.text, /was the core of my studies\. In a project on Gucci, I defined the assortment and the merchandising plan/);
  assert.match(r.text, /I work in Excel and PowerPoint at an advanced level\./);
  // 3. Work experience with dates and concrete tasks, then the job before.
  assert.match(r.text, /From November 2025 to February 2026, I worked as a Sales Intern at Showroom Example \(Example Group\)\. I entered and managed client orders/);
  assert.match(r.text, /In another role, as a Secretary at Studio Rossi S\.r\.l\., I kept invoices and records up to date and handled the office agenda\./);
  // 4. Languages, start date, thanks, next step.
  assert.match(r.text, /I'm a native Italian speaker with advanced English\. I can start right away\. Thank you for your time\. I look forward to discussing how I can support the Example Maison team\.\n\nSincerely,\nAnna Prova$/);
  assert.doesNotMatch(r.text, BANNED_EN);
  assert.ok(r.text.split(/\s+/).length < 300);
  assert.equal(r.file, "Cover letter Example Maison Prova.docx");
});

test("Italian posting → Italian letter, same layout, the CV's own words and numbers", () => {
  const r = prepareCoverLetter({ job: job(itDescription), cv: itCv, name: "Anna Prova", availability: "Posso iniziare da subito.", now });
  assert.notEqual(r.lang, "en");
  assert.match(r.text, /^Anna Prova\nanna@example\.com \| 333 1234567 \| Milano \(MI\)\n\n15 dicembre 2026\n\nTeam di selezione\nExample Maison\n\nGentile team di selezione,\n\n/);
  assert.match(r.text, /Parlate di assortimento, stock e allocazioni\./);
  assert.match(r.text, /Mi candido perché al centro di questo ruolo ci sono l’assortimento e la gestione dello stock/);
  assert.match(r.text, /presso l’Istituto Example Milano, che ho concluso a giugno 2026\./);
  // CV bullets written as nouns or results become "ho …" sentences.
  assert.match(r.text, /In un progetto universitario su Gucci ho analizzato le collezioni e i competitor e definito l'assortimento e il piano di merchandising\./);
  assert.match(r.text, /Da novembre 2025 a febbraio 2026 ho lavorato come Sales Intern presso Showroom Example\. Ho gestito lo stock e le allocazioni e ho gestito 120 ordini della campagna vendite\./);
  assert.match(r.text, /In un’altra esperienza, come Segretaria presso Studio Rossi S\.r\.l\., ho gestito fatture e archivio e ho organizzato l'agenda dell'ufficio\./);
  assert.match(r.text, /Parlo italiano come madrelingua e inglese a livello avanzato\. Uso Excel a livello avanzato\. Posso iniziare da subito\./);
  assert.match(r.text, /Cordiali saluti,\nAnna Prova$/);
  assert.doesNotMatch(r.text, BANNED);
  assert.doesNotMatch(r.text, /\[|\]|XXX/);
  assert.equal(r.file, "Lettera di presentazione Example Maison Prova.docx");
});

test("no letter without confirmed CV, real vacancy text or linked evidence", () => {
  const j = job(enDescription);
  assert.ok(prepareCoverLetter({ job: j, cv: null, name: "A B" }).reason);
  assert.ok(prepareCoverLetter({ job: j, cv: { parsed_profile: { ...enCv.parsed_profile, profile_confirmed_by_user: false } }, name: "A B" }).needsVerification);
  assert.match(prepareCoverLetter({ job: { ...j, description: "Short." }, cv: enCv, name: "A B" }).reason, /troppo breve/);
  const unrelated = { parsed_profile: { profile_confirmed_by_user: true, experience: [{ company: "Bar", evidence: ["Served coffee to customers"] }], projects: [] } };
  assert.match(prepareCoverLetter({ job: j, cv: unrelated, name: "A B" }).reason, /non ci sono esperienze/);
});

test("vacancy activities, language and duty of the posting", () => {
  assert.ok(vacancyHighlights("Analisi delle vendite e gestione delle giacenze").length >= 2);
  assert.deepEqual(vacancyHighlights("We are a great company"), []);
  assert.ok(isEnglish(enDescription));
  assert.ok(!isEnglish(itDescription));
  assert.equal(roleDuty("You will support the buying team, manage samples, and prepare reports for the weekly meeting with the regional managers of the company."), "support the buying team, manage samples and prepare reports for the weekly meeting with the regional managers of the company");
  assert.equal(enClause("Entered orders in SAP"), "entered orders in SAP");
  assert.equal(enClause("Managing the sample collection"), "managed the sample collection");
  assert.equal(enClause("Stock allocation and inventory management"), "worked on stock allocation and inventory management");
  assert.equal(enClause("Gestito fatture e archivio"), null);
});

test("recent business news of the company; old or gossip news does not count", () => {
  const n = Date.parse("2026-12-11");
  const news = [
    { title: "Example Maison apre un flagship a Milano", source: "FashionUnited", url: "https://example.test/news/1", date: "2026-12-02" },
    { title: "Best dressed at the gala", source: "Mag", url: "https://example.test/news/2", date: "2026-12-10" },
    { title: "Example Maison opens in Paris", source: "WWD", url: "https://example.test/news/3", date: "2026-06-01" },
  ];
  assert.equal(pickCompanyNews(news, n).source, "FashionUnited");
  const r = prepareCoverLetter({ job: job(itDescription), cv: itCv, name: "Anna Prova", news, now: n });
  assert.match(r.text, /Ho letto la notizia «Example Maison apre un flagship a Milano»\. Ho visto il vostro annuncio per il ruolo di Merchandising Intern/);
  assert.doesNotMatch(r.text, /sta aprendo|FashionUnited/);
  assert.ok(r.evidence.some((e) => /Notizia su/.test(e.origin)));
});

test("contacts and date: missing details are left out, never invented", () => {
  assert.deepEqual(cvContacts("Anna Prova\nESPERIENZE", "a@b.it"), { email: "a@b.it", phone: "", city: "" });
  assert.equal(cvContacts("Anna Prova\nMilano (MI) | anna@example.com").city, "Milano (MI)");
  assert.equal(italianDate(now), "15 dicembre 2026");
  const long = { parsed_profile: { ...itCv.parsed_profile, education: [{ program: "Fashion Management ".repeat(60), school: "Example School" }] } };
  assert.ok(prepareCoverLetter({ job: job(itDescription), cv: long, name: "Anna Prova", now }).text.split(/\s+/).length <= 300);
});

test("the Word file has the chosen layout", async () => {
  const { letterDocumentXml, letterDocx } = await import("../docx-letter.mjs");
  const x = letterDocumentXml("Anna Prova\nanna@example.com\n\nGentile team di X & Y,\n\nTesto.", "Anna Prova");
  assert.match(x, /<w:b\/><w:sz w:val="32"\/>.*Anna Prova/);
  assert.match(x, /<w:sz w:val="20"\/>.*anna@example\.com/);
  assert.match(x, /X &amp; Y/);
  assert.match(x, /w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/);
  assert.match(x, /w:after="120" w:line="276"/);
  assert.doesNotMatch(x, /w:jc w:val="both"|<w:tbl|<w:numPr|w:headerReference/);
  const bytes = letterDocx("A\n\nB", "A");
  assert.equal(bytes[0], 0x50); assert.equal(bytes[1], 0x4b);
});

test("result-first and noun-first CV bullets become letter sentences", async () => {
  const { itClause, cleanPlace, titleCase, studyAreas } = await import("../letter-it.mjs");
  assert.equal(itClause("Ordini registrati e gestiti durante la campagna vendite, attraverso l'inserimento delle richieste."), "ho registrato e gestito gli ordini durante la campagna vendite");
  assert.equal(itClause("Campionario organizzato e pronto per gli appuntamenti commerciali, attraverso il riordino dei capi."), "ho organizzato il campionario per gli appuntamenti commerciali");
  assert.equal(itClause("Progettazione di un pop-up per un department store, traducendo posizionamento e assortimento in una proposta retail per valutarne le performance."), "ho progettato un pop-up per un department store, traducendo posizionamento e assortimento in una proposta retail");
  assert.equal(itClause("Attività quotidiane dell'ufficio organizzate in autonomia, gestendo agenda e priorità."), "ho organizzato le attività quotidiane dell'ufficio in autonomia, gestendo agenda e priorità");
  assert.equal(itClause("Bella esperienza"), null);
  assert.equal(cleanPlace("Istituto Example Milano Milano, Italia"), "Istituto Example Milano");
  assert.equal(cleanPlace("Studio Rossi S.r.l. Civitavecchia, Italia"), "Studio Rossi S.r.l.");
  assert.equal(titleCase("STAGE STOCK SPECIALIST PART TIME"), "Stage Stock Specialist Part Time");
  assert.deepEqual(studyAreas([{ evidence: ["Tesi. Principali aree di studio: Merchandising - Buying - Pricing"] }]), ["Merchandising", "Buying", "Pricing"]);
});

test("cityIt gives the Italian name of a foreign city", async () => {
  const { cityIt } = await import("../letter-it.mjs");
  assert.equal(cityIt("Paris"), "Parigi");
  assert.equal(cityIt("London"), "Londra");
  assert.equal(cityIt("Bologna"), "Bologna");
});

test("a well-written but unrelated Italian CV cannot generate a specialist letter",()=>{
 const unrelated={parsed_profile:{profile_confirmed_by_user:true,experience:[{role:"Segretaria",company:"Studio",evidence:["Gestito fatture e archivio","Organizzato l'agenda dell'ufficio"]}]}};
 const r=prepareCoverLetter({job:job(itDescription),cv:unrelated,name:"Anna Prova",now});
 assert.match(r.reason,/non ci sono esperienze/);
 assert.equal(r.text,undefined);
});

test("period parsing does not invent an exact end date or ongoing status",async()=>{
 const {cvPeriod,dateStatus,workPeriod,monthYearLabel}=await import("../letter-dates.mjs");
 for(const d of ["2027-02","02/2027","02.2027","02-2027"])assert.equal(dateStatus(d,now),"future");
 for(const d of ["2026-12","12/2026","2026"])assert.equal(dateStatus(d,now),"current_period");
 for(const d of ["2026-00","2026-13","00/2026","not present","",null])assert.equal(cvPeriod(d).kind,"unknown");
 for(const d of ["present","presente","in corso","ongoing","oggi","current"])assert.equal(dateStatus(d,now),"ongoing");
 assert.equal(monthYearLabel("2027-02","en"),"February 2027");
 assert.equal(workPeriod({start:"2025-11"},now).kind,"unknown");
 assert.equal(workPeriod({start:"2026-11",end:"2026-01"},now).kind,"unknown");
 assert.equal(workPeriod({start:"2027-01",end:"present"},now).kind,"future");
});
test("future, current-month and missing study end dates never imply graduation",()=>{
 for(const [cv,description,isEn] of [[itCv,itDescription,false],[enCv,enDescription,true]]){
  for(const end of ["2027-06","06/2027","2026-12","2026","present","", "2026-13"]){
   const copy=structuredClone(cv);copy.parsed_profile.education[0].end=end;
   const r=prepareCoverLetter({job:job(description),cv:copy,name:"Anna Prova",now});
   assert.ok(r.text,end);
   assert.doesNotMatch(r.text,/ho conseguito|ho concluso|I finished|undefined/i,end);
   if(end==="2027-06")assert.match(r.text,isEn?/expected end in June 2027/:/termine previsto a giugno 2027/);
  }
 }
});
test("missing and future work dates do not become employment claims",()=>{
 for(const [cv,description] of [[itCv,itDescription],[enCv,enDescription]]){
  const copy=structuredClone(cv);delete copy.parsed_profile.experience[0].end;
  const absent=prepareCoverLetter({job:job(description),cv:copy,name:"Anna Prova",now});
  assert.ok(absent.text);assert.doesNotMatch(absent.text,/Da novembre 2025 lavoro|Since November 2025|Before that|In precedenza/);
  copy.parsed_profile.experience[0].start="2027-01";copy.parsed_profile.experience[0].end="present";
  const future=prepareCoverLetter({job:job(description),cv:copy,name:"Anna Prova",now});
  assert.ok(future.text);assert.doesNotMatch(future.text,/Showroom Example|January 2027|gennaio 2027/);
 }
});
test("news needs a dated source link; plans, closures and speculation stay attributed",()=>{
 const base={source:"Example News",url:"https://example.test/article",date:"2026-12-10"};
 const future={...base,date:"2026-12-16",title:"Example Maison opens stores"};
 const noUrl={...base,url:"",title:"Example Maison opens stores"};
 const closure={...base,title:"Example Maison announces closure of two boutiques"};
 assert.equal(pickCompanyNews([future,noUrl],now),null);
 for(const [cv,description] of [[itCv,itDescription],[enCv,enDescription]]){
  const r=prepareCoverLetter({job:job(description),cv,name:"Anna Prova",now,news:[future,closure]});
  assert.match(r.text,/announces closure of two boutiques/);
  assert.doesNotMatch(r.text,/is opening new stores|sta aprendo nuovi spazi/);
  assert.ok(r.evidence.some(e=>e.value.includes(base.url)&&e.value.includes(base.date)));
 }
});

test("a letter quotes only news whose headline explicitly identifies a non-ambiguous company",()=>{
 const base={source:"Example News",url:"https://example.test/article",date:"2026-12-10"};
 const wrong={...base,title:"Other Maison opens new boutique",summary:"Example Maison is a competitor"};
 const prefix={...base,title:"Example Maisonneuve opens a flagship"};
 const correct={...base,title:"Example Maison announces shop expansion",date:"2026-12-09"};
 for(const [cv,description] of [[itCv,itDescription],[enCv,enDescription]]){
  const r=prepareCoverLetter({job:job(description),cv,name:"Anna Prova",now,news:[wrong,prefix,correct]});
  assert.equal(r.news.title,correct.title);assert.doesNotMatch(r.text,/Other Maison|Maisonneuve/);
  const noNews=prepareCoverLetter({job:job(description),cv,name:"Anna Prova",now,news:[wrong,prefix]});
  assert.equal(noNews.news,null);
  const ambiguous=prepareCoverLetter({job:{...job(description),companies:{name:"Coach"}},cv,name:"Anna Prova",now,news:[{...base,title:"Coach appointed director at football club"}]});
  assert.equal(ambiguous.news,null);assert.doesNotMatch(ambiguous.text,/football club/);
 }
});
