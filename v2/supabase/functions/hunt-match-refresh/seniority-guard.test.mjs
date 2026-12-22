import test from "node:test";
import assert from "node:assert/strict";
import {seniorityOverrideFromTitle as senior} from "./seniority-guard.mjs";
test("senior without minimum years is not junior",()=>{
 for(const t of ["KERING EYEWEAR Senior HR Business Partner","GUCCI Senior HR Controller","Senior Human Resources Partner","Director of HR"])
  assert.equal(senior(t),"senior_manager",t);
});
test("genuine internships and entry roles remain eligible",()=>{
 for(const t of ["HR & Office Manager internship","Human Resources Coordinator","Retail Merchandising Intern","Junior Buying Assistant"])
  assert.equal(senior(t),null,t);
});

import {assessSeniority,extractRequiredYears,isEarlyCareerMismatch} from "./seniority-guard.mjs";

test("assistant managers, process owners, supervisors and leads are not early career",()=>{
  for(const title of ["Assistant Manager, Amazon Merchandising","Store Operations Business Process Owner","Retail Supervisor","Merchandising Lead","HR Business Partner"]){
    const assessment=assessSeniority(title,"");
    assert.equal(assessment.level,"manager",title);
    assert.equal(isEarlyCareerMismatch("internship",assessment),true,title);
    assert.equal(isEarlyCareerMismatch("junior",assessment),true,title);
    assert.equal(isEarlyCareerMismatch("mid_level",assessment),false,title);
  }
});
test("genuine early career titles and internships in management departments remain eligible",()=>{
  for(const [title,level] of [["Merchandising Assistant","assistant"],["Junior Buyer","junior"],["Retail Operations Intern","internship"],["HR & Office Manager internship","internship"],["Stage Product Management","internship"],["Stagiaire Chef de Produit","internship"],["Graduate Trainee Retail Manager","trainee"]]){
    const a=assessSeniority(title,"");
    assert.equal(a.level,level,title);
    assert.equal(a.levelKnown,true,title);
    assert.equal(isEarlyCareerMismatch("entry_level",a),false,title);
  }
});
test("international and internal are not internship markers",()=>{
  assert.equal(assessSeniority("International Retail Manager","").level,"manager");
  assert.equal(assessSeniority("Graduate Recruitment Manager","").level,"manager");
  assert.equal(assessSeniority("Internal Controls Specialist","").levelKnown,false);
});
test("explicit prior experience wins over misleading junior titles",()=>{
  const a=assessSeniority("Junior Merchandising Assistant","At least three years of relevant professional experience.");
  assert.equal(a.minYears,3);
  assert.equal(a.level,"mid_level");
  assert.equal(isEarlyCareerMismatch("internship",a),true);
  assert.equal(isEarlyCareerMismatch("junior",assessSeniority("Buyer","2 years of buying experience.")),true);
  assert.equal(isEarlyCareerMismatch("junior",assessSeniority("Buyer","2 years of experience.")),true);
});
test("use the most demanding explicit qualification and the lower bound of ranges",()=>{
  assert.equal(extractRequiredYears("1 year of experience with Excel. Minimum 4 years of professional experience."),4);
  assert.equal(extractRequiredYears("0–2 years of experience."),0);
  assert.equal(extractRequiredYears("2-4 years' experience."),2);
  assert.equal(extractRequiredYears("Almeno 3 anni di esperienza."),3);
  assert.equal(extractRequiredYears("Expérience de 5 ans."),5);
  assert.equal(extractRequiredYears("3 años de experiencia."),3);
  assert.equal(extractRequiredYears("Mindestens 2 Jahre Berufserfahrung."),2);
  assert.equal(extractRequiredYears("Minimum of 3 years in a similar role."),3);
});
test("do not turn preferences, study duration or the age of a company into mandatory years",()=>{
  assert.equal(extractRequiredYears("3 years of experience preferred. A 2 year degree. Founded 20 years ago."),null);
  assert.equal(extractRequiredYears("At least 2 years of university studies. Six months internship."),null);
  assert.equal(extractRequiredYears("1 year of experience required; 3 years of experience preferred."),1);
});
test("unknown level is a placeholder not proof of entry-level suitability",()=>{
  assert.deepEqual(assessSeniority("Merchandising Specialist","Responsibilities include sales reporting."),{level:"entry_level",minYears:null,levelKnown:false});
});

test("local optional wording does not hide a prior mandatory requirement",()=>{
  assert.equal(extractRequiredYears("Requirements 3–5 years of experience in HR, ideally in a generalist role Previous experience with a particular tool is a plus."),3);
  assert.equal(extractRequiredYears("Preferred: 3 years of experience."),null);
  assert.equal(extractRequiredYears("2 years of experience in fashion preferred."),null);
  assert.equal(extractRequiredYears("Expérience confirmée (3 à 5 ans minimum) sur un poste similaire."),3);
});
test("ambiguous roles do not overwrite a previously experienced classification",()=>{
  assert.deepEqual(assessSeniority("HR Systems Administrator","Supports the HR system.","mid_level"),{level:"mid_level",minYears:null,levelKnown:false});
  assert.equal(isEarlyCareerMismatch("internship",assessSeniority("People Partner","")),true);
  assert.equal(isEarlyCareerMismatch("internship",assessSeniority("HR Digital Adoption Partner","")),true);
  assert.equal(isEarlyCareerMismatch("internship",assessSeniority("Staff Engineer","")),true);
  assert.equal(assessSeniority("HR Intern","","manager").level,"internship");
});

test("role-specific experience beyond the original vocabulary, without education/optional false positives",()=>{
 for(const [text,years] of [
  ["Minimum of 5 years of product development experience required.",5],
  ["Requires at least 6 years of directly relevant merchandising experience.",6],
  ["A minimum of 4 years of accounting experience is required.",4],
  ["At least four years of luxury retail operations management experience.",4],
  ["Two years of CRM campaign experience required.",2],
  ["3-5 years of financial reporting experience required.",3],
  ["3 years of textile development experience preferred.",null],
  ["Two years of academic studies and no experience required.",null],
  ["3 years of degree study, no experience required.",null],
  ["2 years of analytics experience is not required.",null],
  ["2 years of relevant experience required; 5 years of supplier management experience is a plus.",2],
 ])assert.equal(extractRequiredYears(text),years,text);
});

test("possessive years and textual experience ranges use the actual minimum",()=>{
 assert.equal(extractRequiredYears("Applicants must have at least 5 years' category management experience."),5);
 assert.equal(extractRequiredYears("5 years’ apparel development experience is desirable."),null);
 assert.equal(extractRequiredYears("Two to four years of visual merchandising experience required."),2);
 assert.equal(extractRequiredYears("2 to 4 years of accounting experience."),2);
 assert.equal(extractRequiredYears("Three–five years of experience."),3);
 assert.equal(extractRequiredYears("Two to four years of studies."),null);
});

test("reused year patterns and fast guard preserve independent descriptions",()=>{
 for(let i=0;i<20;i++){
  assert.equal(extractRequiredYears("At least four years of product development experience."),4);
  assert.equal(extractRequiredYears("The role includes coordination and team meetings."),null);
  assert.equal(extractRequiredYears("3 years of accounting experience preferred."),null);
 }
});

test("mandatory experience in months is converted to years without changing optional or unrelated durations",()=>{
 for(const [text,years] of [
  ["Minimum of 24 months of professional purchasing experience is mandatory.",2],
  ["At least six months of relevant experience is desirable but not mandatory.",null],
  ["A minimum of 12 months of relevant professional experience is required.",1],
  ["18 months' experience required.",1.5],
  ["Almeno 18 mesi di esperienza.",1.5],
  ["Expérience de 18 mois.",1.5],
  ["18 meses de experiencia.",1.5],
  ["Mindestens 24 Monate Berufserfahrung.",2],
  ["Six months internship; contract 12 months.",null],
  ["12 months of university studies.",null],
  ["6 to 12 months of practical experience.",0.5],
  ["Six to twelve months of professional experience.",0.5],
  ["18 months of accounting experience preferred.",null],
  ["12 months of professional experience required; 3 years of experience preferred.",1],
  ["12 months of experience is not required.",null],
  ["At least 4 years of accounting experience.",4],
  ["12 months of accounting experience required; 3 years of professional experience required.",3],
 ])assert.equal(extractRequiredYears(text),years,text);
 assert.equal(isEarlyCareerMismatch("junior",assessSeniority("Assistant Buyer","24 months of professional purchasing experience required")),true);
});
