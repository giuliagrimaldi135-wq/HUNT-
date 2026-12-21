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
