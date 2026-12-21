import test from "node:test";
import assert from "node:assert/strict";
import {chooseRelevantCvProfile,matchingCvEvidence,requiredLanguageEvidence} from "./cv-evidence.mjs";
const cv=(evidence,projects=[],is_default=false)=>({is_default,parsed_profile:{profile_confirmed_by_user:true,experience:[{company:"Showroom",evidence}],projects:projects.map(([name,evidence])=>({name,evidence})),tools:[]}});
test("does not use an unconfirmed uploaded CV",()=>{assert.deepEqual(chooseRelevantCvProfile([{parsed_profile:{experience:[{company:"X",evidence:["buying budget"]}]}}],"Buying","buyer"),{})});
test("two CVs mentioning showroom differ by distinct documented projects",()=>{
 const generic=cv(["Client reception and showroom orders"],[],true);
 const specific=cv(["Client reception and showroom orders"],[["Gucci study",["Product assortment and merchandising mix","KPI sales analysis and capsule collection"]]]);
 assert.equal(chooseRelevantCvProfile([generic,specific],"Merchandising","Assortment planning and KPI performance"),specific.parsed_profile);
});
test("generic showroom/customer wording does not outrank store operations evidence",()=>{
 const generic=cv(["Client reception and showroom orders"],[],true);
 const retail=cv(["Store operations and boutique team coordination"],[],false);
 assert.equal(chooseRelevantCvProfile([generic,retail],"Retail & Retail Operations","Store operations"),retail.parsed_profile);
});
test("tie goes to confirmed main version, never file name",()=>{
 const preferred=cv(["Showroom"],[],true),other=cv(["Showroom"],[],false);
 assert.equal(chooseRelevantCvProfile([other,preferred],"Merchandising","retail"),preferred.parsed_profile);
});
test("no free points for repeated identical evidence from one source",()=>{
 const repeated=cv(["Showroom","Showroom","Showroom"]);
 const wide=cv(["Showroom"],[["Buying assignment",["Buying budget and assortment"]]]);
 assert.equal(chooseRelevantCvProfile([repeated,wide],"Buying","Buying budget and assortment"),wide.parsed_profile);
});


const confirmed=(evidence=[],tools=[],languages=[])=>({profile_confirmed_by_user:true,experience:[{company:"Synthetic brand",evidence}],projects:[],tools,languages});

test("specific shared duties distinguish vacancies with the same role family",()=>{
  const cv=confirmed(["Assortimento prodotto, OTB, analisi delle vendite"],["Excel"],["Italiano madrelingua","Inglese B2"]);
  const strong=matchingCvEvidence(cv,"Support product assortment, open-to-buy and sales analysis using Excel.");
  const weak=matchingCvEvidence(cv,"Manage prototypes and develop samples using Photoshop.");
  assert.equal(strong.points,13);
  assert.equal(weak.points,0);
  assert.ok(strong.reasons.some(r=>r.includes("Open-to-buy")));
  assert.ok(weak.gaps.length>0);
});
test("no fabricated expertise from repeated generic words or title/company name",()=>{
  const cv={...confirmed(["Showroom","merchandising merchandising"]),experience:[{role:"Excel Analyst",company:"SAP",evidence:["showroom"]}]};
  const fit=matchingCvEvidence(cv,"Excel, SAP, assortment.");
  assert.equal(fit.points,0);
  assert.equal(fit.reasons.length,0);
});
test("an unconfirmed CV cannot earn skill-fit points",()=>{
  const cv={...confirmed(["OTB"],["Excel"]),profile_confirmed_by_user:false};
  const fit=matchingCvEvidence(cv,"Open-to-buy and Excel");
  assert.equal(fit.points,0);
  assert.match(fit.gaps[0],/non confermato/);
});
test("repeat evidence and overlapping CV sources do not multiply a concept",()=>{
  const cv=confirmed(["Excel Excel Excel"],["Excel","Excel"]);
  cv.projects=[{name:"Synthetic project",evidence:["Excel"]}];
  assert.equal(matchingCvEvidence(cv,"Excel, Excel, Excel").points,2);
});
test("skill overlap works for HR and technical profiles as well as fashion merchandising",()=>{
  assert.equal(matchingCvEvidence(confirmed(["Recruiting and onboarding"],["Power BI"]),"Talent acquisition and employee training; Power BI").points,10);
  assert.ok(matchingCvEvidence(confirmed([],["AutoCAD"]),"AutoCAD").points>0);
});
test("choose the verified CV with actual overlap, even when default is generic",()=>{
  const selected=chooseRelevantCvProfile([
    {is_default:true,parsed_profile:confirmed(["Assortment and sell-out"])},
    {is_default:false,parsed_profile:confirmed(["Open-to-buy and costing"],["Excel"])}
  ],"Buying","Open-to-buy and costing, Excel");
  assert.deepEqual(selected.tools,["Excel"]);
});
test("language gaps distinguish non-documentation from lack of ability",()=>{
  const cv=confirmed([],[],["Italiano madrelingua","Inglese B2"]);
  const fit=requiredLanguageEvidence(cv,["english","french","french"]);
  assert.equal(fit.penalty,2);
  assert.equal(fit.gaps.length,1);
  assert.match(fit.gaps[0],/francese.*Da verificare/);
  assert.equal(requiredLanguageEvidence(confirmed(),["german"]).penalty,0);
  assert.deepEqual(requiredLanguageEvidence({},["german"]),{penalty:0,gaps:[]});
});

test("an explicitly absent CV skill is not positive match evidence",()=>{
  const cv=confirmed(["No experience with SAP; Excel reporting","Non conosco Photoshop"]);
  const fit=matchingCvEvidence(cv,"SAP, Photoshop and Excel");
  assert.deepEqual(fit.matched,["Excel"]);
});
test("synthetic combinations produce more than ten distinct evidence scores",()=>{
  const words=["product assortment","sales analysis","sell-out","KPI","open-to-buy","Excel","allocation"];
  const cv=confirmed(words,["Excel"]);
  const scores=new Set();
  for(let i=0;i<128;i++){
    const description=words.filter((_,k)=>i&(1<<k)).join("; ");
    scores.add(matchingCvEvidence(cv,description).points);
  }
  assert.ok(scores.size>=10, "only "+scores.size+" distinct values");
});


// Synthetic labelled excerpts, not a scrape or user CV. These exercise the
// actual parser imported by the handler. Optional/alternative languages must
// never become individual hard requirements.
import {requiredLanguages,documentedLanguages} from "./required-languages.mjs";
const languageCases=[
 ["Fluent English and Italian are required. French is a plus.",["italian","english"]],
 ["Excellent command of English and Italian; Spanish preferred.",["italian","english"]],
 ["English required and French preferred",["english"]],
 ["English preferred and French required",["french"]],
 ["Ottima conoscenza della lingua inglese e italiana. La conoscenza del francese è un plus.",["italian","english"]],
 ["Buona conoscenza del tedesco, inglese richiesto",["english","german"]],
 ["Maîtrise de l'anglais et du français exigée. Italien souhaitable.",["english","french"]],
 ["Sehr gute Deutsch- und Englischkenntnisse. Französisch von Vorteil.",["english","german"]],
 ["Dominio del inglés y del español; alemán valorable.",["english","spanish"]],
 ["English or French required",[]],
 ["English/French required",[]],
 ["French not required; English mandatory",["english"]],
 ["Le français est un atout, allemand obligatoire",["german"]],
 ["Native Italian speaker preferred",[]],
 ["Native Italian speaker required",["italian"]],
 ["Required languages: English, French and Italian.",["italian","english","french"]],
 ["Please submit your CV in English.",[]],
 ["Fluency in English is not required.",[]],
 ["B2 Englisch und Französisch erforderlich",["english","french"]],
 ["Conoscenza della lingua inglese obbligatoria e francese gradito",["english"]],
 ["The Italian luxury brand seeks candidates with fluent English.",["english"]],
 ["English (written and spoken) required; Italian is a plus",["english"]],
 ["English required to work with suppliers, SAP is a plus.",["english"]],
 ["Excellent knowledge of the English language.",["english"]],
 ["Conoscenza del francese non richiesta. Inglese fluente.",["english"]],
 ["English is a must. Spanish desirable.",["english"]],
 ["Fluent French is preferred but English is required",["english"]],
 ["Deutsch nicht erforderlich; Spanisch erforderlich.",["spanish"]],
 ["Le français n'est pas obligatoire. Anglais courant.",["english"]],
 ["No se requiere alemán; se requiere inglés.",["english"]],
 ["Italian suppliers and German offices; the brand launches worldwide.",[]],
 ["English and French training offered.",[]],
 ["English: B2 minimum; italiano madrelingua.",["italian","english"]],
 ["Maîtrise de l'anglais et du français.",["english","french"]],
 ["Ottima conoscenza dell’inglese e del tedesco.",["english","german"]],
 ["We partner with French brands. Business fluent English.",["english"]],
 ["Fluent English preferred or Spanish fluency desirable.",[]],
 ["Fluency in Italian is an advantage; German mandatory.",["german"]],
 ["Excellent command of Italian and English, French desirable.",["italian","english"]],
 ["Anglais ou français obligatoire.",[]],
 ["No English required.",[]],
 ["No knowledge of German required; English mandatory.",["english"]],
 ["Excellent verbal and written communication skills in English.",["english"]],
 ["Optional English, French required.",["french"]],
 ["Fundierte Französischkenntnisse für den Arbeitsalltag.",["french"]],
 ["Vous possédez de très bonnes compétences linguistiques en allemand.",["german"]],
 ["Richiesta conoscenza lingua tedesca.",["german"]],
];
for(const [phrase,expected] of languageCases)test("language requirements: "+phrase,()=>assert.deepEqual(requiredLanguages(phrase),expected));
const cvLanguageCases=[
 [["Inglese B2"],["english"]],
 [["Italiano madrelingua"],["italian"]],
 [["Français C1"],["french"]],
 [["Deutsch B2"],["german"]],
 [["Español B1"],["spanish"]],
 [[{language:"Inglés",level:"C1"}],["english"]],
 [[{name:"Allemand",level:"B2"}],["german"]],
 [[{name:"Italiano",level:"C2"}],["italian"]],
 [["Non parlo inglese"],[]],
 [["No English"],[]],
 [["French not spoken"],[]],
 [["English: none; Italiano C1"],["italian"]],
 [["No knowledge of SAP"],[]],
 [["Francés avanzado"],["french"]],
 [["Spanischkenntnisse"],["spanish"]],
 [["Anglais B2; Italien C1"],["english","italian"]],
 [["Alemán B2; inglés C1"],["german","english"]],
 [["Espagnol", "Français"],["spanish","french"]],
 [[{language:"English",level:"not spoken"},{language:"Italian",level:"B2"}],["italian"]],
 [[],[]],
];
for(const [values,expected] of cvLanguageCases)test("CV language evidence: "+JSON.stringify(values),()=>assert.deepEqual(documentedLanguages(values).sort(),[...expected].sort()));
test("multilingual job requirements appear as CV gaps, never as invented skills",()=>{
 const cv=confirmed([],[],[{language:"Inglés",level:"B2"},"Non parlo tedesco"]);
 const languages=requiredLanguages("Sehr gute Deutsch- und Englischkenntnisse. Französisch von Vorteil.");
 const x=requiredLanguageEvidence(cv,languages);
 assert.equal(x.penalty,2);
 assert.equal(x.gaps.length,1);
 assert.match(x.gaps[0],/tedesco.*Da verificare/);
});

test("the other five language choices are recognized with local mandatory/optional scope",()=>{
 for(const [text,want] of [
  ["French is required and Japanese is a plus.",["french"]],
  ["Japanese fluency is mandatory for daily communication.",["japanese"]],
  ["Spanish required; Portuguese desirable.",["spanish"]],
  ["Mandarin required; Arabic preferred.",["chinese"]],
  ["Maîtrise du portugais. Russe souhaitable.",["portuguese"]],
  ["Fluent Russian or Arabic required.",[]],
  ["Fluent Arabic and English required.",["english","arabic"]],
  ["Japanese fashion house seeks fluent English.",["english"]],
  ["No knowledge of Russian required.",[]],
  ["Japanisch erforderlich. Chinesisch von Vorteil.",["japanese"]],
 ])assert.deepEqual(requiredLanguages(text),want,text);
 assert.deepEqual(documentedLanguages(["Giapponese B2","Mandarin C1","Português B2","Non parlo russo","Arabic B1"]).sort(),["arabic","chinese","japanese","portuguese"]);
 const cv=confirmed([],[],["French B2"]);
 const fit=requiredLanguageEvidence(cv,["french","japanese"]);
 assert.equal(fit.penalty,2);assert.equal(fit.gaps.length,1);assert.match(fit.gaps[0],/giapponese/);
});

test("single confirmed CV needs no ranking or description tokenization",()=>{
 const profile=confirmed(["Assortment"],["Excel"],["English B2"]);
 const unconfirmed={...profile,profile_confirmed_by_user:false};
 const unusable={toString(){throw Error("ranking was not needed")}};
 assert.equal(chooseRelevantCvProfile([{parsed_profile:unconfirmed,is_default:true},{parsed_profile:profile,is_default:false}],"Merchandising",unusable),profile);
});
test("reused global language regexes do not retain state between descriptions",()=>{
 for(let i=0;i<20;i++){
  assert.deepEqual(requiredLanguages("No language requirement; English training offered."),[]);
  assert.deepEqual(requiredLanguages("Fluent Japanese required. French preferred."),["japanese"]);
  assert.deepEqual(requiredLanguages("No specific language required."),[]);
 }
});
