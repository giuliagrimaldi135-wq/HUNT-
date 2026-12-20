import test from "node:test";
import assert from "node:assert/strict";
import {roleFamily} from "./ats-role-family.mjs";

test("classifies common fashion retail roles without requiring the word retail",()=>{
 for(const title of ["Client Advisor","Sales Assistant","Style Advisor","Full Time Sales Lead","Assistant Store Manager","Floor Manager","Stock Room Associate","Sales Supervisor"])
  assert.equal(roleFamily(title),"Retail & Retail Operations",title);
});
test("keeps merchandising, planning and e-commerce distinct",()=>{
 assert.equal(roleFamily("Visual Merchandiser"),"Visual Merchandising");
 assert.equal(roleFamily("Senior Site Merchandiser"),"E-commerce & Digital");
 assert.equal(roleFamily("Merchandising Manager"),"Merchandising");
 assert.equal(roleFamily("Demand Planner"),"Planning & Allocation");
 assert.equal(roleFamily("Category Manager"),"Buying");
});
test("classifies production and client relationship roles",()=>{
 assert.equal(roleFamily("Sourcing Specialist - Internship"),"Production & Sourcing");
 assert.equal(roleFamily("Private Client Relations Manager"),"CRM & Clienteling");
 assert.equal(roleFamily("Business Development Manager"),"Wholesale & Commercial");
});
test("does not force ambiguous or unrelated roles into fashion families",()=>{
 assert.equal(roleFamily("Operations Leader - Full Time"),null);
 assert.equal(roleFamily("Asset Protection Partner"),null);
 assert.equal(roleFamily("Mechanical Project Manager"),"Strategy & Project Management");
});
