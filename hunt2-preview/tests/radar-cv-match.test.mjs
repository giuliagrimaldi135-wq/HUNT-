import test from "node:test";
import assert from "node:assert/strict";
import {cvFitForRadarJob,rankRadarWithCvs} from "../radar-cv-match.mjs";

const merchCv={id:"cv-merch",name:"CV Merchandising",is_default:false,parsed_profile:{profile_confirmed_by_user:true,
 experience:[{role:"Merchandising intern",company:"Atelier",evidence:["Analisi assortimento e capsule collection"]}]}};
const retailCv={id:"cv-retail",name:"CV Negozio",is_default:true,parsed_profile:{profile_confirmed_by_user:true,
 experience:[{role:"Sales assistant",company:"Boutique",evidence:["Accoglienza clienti"]}]}};
const rec=(title,role,url)=>({job:{title,role,url,brand:"Brand"},locationType:"city"});

test("the CV with linked experiences is chosen and explained without percentages",()=>{
 const fit=cvFitForRadarJob([retailCv,merchCv],{title:"RTW Collection Merchandising Intern",role:"Merchandising"});
 assert.equal(fit.cvId,"cv-merch");
 assert.equal(fit.linked,true);
 assert.match(fit.note,/CV «CV Merchandising» contiene esperienze o progetti collegati/);
 assert.doesNotMatch(fit.note,/%/);
});

test("no linked experience is said plainly, never invented",()=>{
 const fit=cvFitForRadarJob([retailCv],{title:"Tax Analyst",role:"Finance & Legal"});
 assert.equal(fit.linked,false);
 assert.match(fit.note,/Nessuna esperienza collegata/);
});

test("offers linked to the CV come first, the rest keep their order",()=>{
 const recs=[rec("Tax Analyst","Finance & Legal","https://a/1"),rec("Store Manager","Retail & Retail Operations","https://a/2"),
  rec("Merchandising Intern","Merchandising","https://a/3")];
 const out=rankRadarWithCvs(recs,[merchCv]);
 assert.equal(out[0].job.url,"https://a/3");
 assert.deepEqual(out.slice(1).map(r=>r.job.url),["https://a/1","https://a/2"]);
 assert.ok(out.every(r=>r.cvFit));
});

test("without CVs nothing changes",()=>{
 const recs=[rec("A job title","Merchandising","https://a/1")];
 assert.equal(rankRadarWithCvs(recs,[]),recs);
 assert.equal(cvFitForRadarJob([],recs[0].job),null);
});
