import test from "node:test";
import assert from "node:assert/strict";
import {requiresSeniorExperience,safeWithoutCvJob,safePreliminaryJob} from "../preview-preference-policy.mjs";

const long="Join the merchandising team and support assortment decisions. ".repeat(7);
const job={canonical_title:"Merchandising Assistant",seniority:"entry_level",role_family:"Merchandising",description:long,primary_apply_url:"https://example.org/jobs/123"};

test("title marked Senior cannot enter the early-career feed even as an intern",()=>{
 assert.equal(requiresSeniorExperience("Senior Merchandising Intern","internship"),true);
 assert.equal(requiresSeniorExperience("Sr. Buying Internship","internship"),true);
 assert.equal(requiresSeniorExperience("Buying Intern","internship"),false);
 assert.equal(safeWithoutCvJob({...job,canonical_title:"Senior Merchandising Intern",seniority:"internship"},["Merchandising"]),false);
 assert.equal(safePreliminaryJob({...job,canonical_title:"Senior Merchandising Intern",seniority:"internship",description:"short"},["Merchandising"]),false);
});

test("explicit years of required experience block CV-less recommendations even with junior labels",()=>{
 assert.equal(safeWithoutCvJob({...job,description:long+" A minimum of 3 years of relevant experience is required."},["Merchandising"]),false);
 assert.equal(safeWithoutCvJob({...job,canonical_title:"Merchandising Intern",seniority:"internship",description:long+" At least 2 years of experience required."},["Merchandising"]),false);
 assert.equal(safeWithoutCvJob(job,["Merchandising"]),true);
});
