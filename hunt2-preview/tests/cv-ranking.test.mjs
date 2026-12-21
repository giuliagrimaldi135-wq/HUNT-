import {test} from "node:test";import assert from "node:assert/strict";
import {scoreCvForJob,chooseRelevantCv} from "../cv-ranking.js";
const main={id:"main",is_default:true,parsed_profile:{profile_confirmed_by_user:true,experience:[{role:"Showroom assistant",evidence:["Entered orders and greeted clients"]}],projects:[]}};
const second={id:"second",is_default:false,parsed_profile:{profile_confirmed_by_user:true,projects:[{name:"Gucci",evidence:["Merchandising mix and assortment planning"]}]}};
test("Automatically choose specialist secondary CV for specialist role, without manual tagging",()=>{
 const cv=chooseRelevantCv([main,second],{canonical_title:"Retail Merchandising Intern",role_family:"Merchandising"});
 assert.equal(cv.id,"second");
});
test("Prioritise confirmed evidence over unverified keyword-rich OCR",()=>{
 const unverified={id:"unverified",is_default:false,parsed_profile:{draft_profile:{projects:[{evidence:["Merchandising mix assortment fashion merchandising"]}]}}};
 const chosen=chooseRelevantCv([main,unverified],{canonical_title:"Retail Merchandising Intern",role_family:"Merchandising"});
 assert.equal(chosen.id,"main");
});
test("Do not override automatic superior match with unrelated stale saved recommendation",()=>{
 const selected=chooseRelevantCv([main,second],{canonical_title:"Retail Merchandising Intern",role_family:"Merchandising"},"main");
 assert.equal(selected.id,"second");
});

test("same confirmed CV as matcher, even if a generic primary CV has the role keyword",()=>{
 const generic={id:"generic",is_default:true,parsed_profile:{profile_confirmed_by_user:true,experience:[{role:"Merchandising Intern",evidence:["Merchandising mix and assortment planning"]}]}};
 const kpi={id:"kpi",parsed_profile:{profile_confirmed_by_user:true,projects:[{name:"Planning",evidence:["Sales analysis, stock allocation and inventory management"]}]}};
 const job={canonical_title:"Merchandising Intern",role_family:"Merchandising",description:"Sales analysis, stock allocation and inventory management"};
 assert.equal(chooseRelevantCv([generic,kpi],job,"generic").id,"kpi");
});
test("a rich unconfirmed draft cannot outrank any confirmed CV",()=>{
 const draft={id:"draft",is_default:true,parsed_profile:{draft_profile:{experience:[{evidence:["Merchandising mix, stock allocation, sales analysis"]}],projects:[{evidence:["Merchandising"]}]}}};
 const verified={id:"verified",parsed_profile:{profile_confirmed_by_user:true,experience:[{evidence:["Administrative support"]}]}};
 assert.equal(chooseRelevantCv([draft,verified],{canonical_title:"Merchandising",role_family:"Merchandising",description:"Stock allocation and sales analysis"},"draft").id,"verified");
});
