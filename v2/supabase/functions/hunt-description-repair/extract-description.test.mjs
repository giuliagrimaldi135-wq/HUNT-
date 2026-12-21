import test from "node:test";
import assert from "node:assert/strict";
import {extractOfficialDescription} from "./extract-description.mjs";
const text="You will support merchandising planning and analyze product assortment performance. ".repeat(9);
test("reads substantiated structured job description tied to target role",()=>{
 const html='<script type="application/ld+json">'+JSON.stringify({"@type":"JobPosting",title:"Retail Merchandising Intern",identifier:{value:"JR123"},description:"<p>"+text+"</p>"})+"</script>";
 const r=extractOfficialDescription(html,"Retail Merchandising Intern","JR123");
 assert.equal(r?.method,"jobposting_jsonld");assert.ok(r.description.includes("product assortment"));
});
test("rejects another vacancy description from a listing page",()=>{
 const html='<script type="application/ld+json">'+JSON.stringify({"@type":"JobPosting",title:"Software Engineer",description:text})+"</script>";
 assert.equal(extractOfficialDescription(html,"Retail Merchandising Intern"),null);
});
test("only uses a targeted job section on page with a matching title",()=>{
 const html="<h1>Retail Merchandising Intern</h1><main class='job-description'><h2>Responsibilities</h2><p>"+text+"</p></main>";
 const r=extractOfficialDescription(html,"Retail Merchandising Intern");assert.equal(r?.method,"verified_job_section");
});
test("rejects entire navigation text and a job page with no explicit job section",()=>{
 const html="<h1>Retail Merchandising Intern</h1><main><nav>"+("Shop Bags Accessories Store Locator ".repeat(30))+"</nav></main>";
 assert.equal(extractOfficialDescription(html,"Retail Merchandising Intern"),null);
});
test("does not hallucinate details when only headline is available",()=>{
 assert.equal(extractOfficialDescription("<h1>Buying Intern</h1>","Buying Intern"),null);
});

test("removes sharing/navigation and group footer from verified employer job article",()=>{
 const body="Key Responsibilities. "+("Manage assortment planning, reporting and coordination of sales performance. ".repeat(10));
 const html="<h1>Retail Merchandising Intern</h1><main class='job-description'>Open sharing options . Apply Now . Reference code: JR123. "+body+" Learn more . Richemont is the owner of prestigious Maisons.</main>";
 const found=extractOfficialDescription(html,"Retail Merchandising Intern","JR123");
 assert.equal(found?.method,"verified_job_section");
 assert.ok(found.description.startsWith("Key Responsibilities"));
 assert.ok(!found.description.includes("Open sharing options"));
 assert.ok(!found.description.includes("Richemont is the owner of prestigious Maisons"));
});

const duties = "You will welcome clients, advise them on the collection, manage stock and visual standards, support the store manager in daily operations, reach sales targets, keep client records up to date, coordinate deliveries with the warehouse team, train new colleagues on product knowledge, handle exchanges and alterations, and report weekly results. Requirements: two years of luxury retail experience, fluent Italian and English, flexibility on weekends and holidays.";

test("SAP SuccessFactors page with the title only in og:title (Tod's Group)", async () => {
  const { extractOfficialDescription } = await import("./extract-description.mjs");
  const html = `<html><head><meta property="og:title" content="Assistant Store Manager Hogan Milano"></head><body>
    <div class="jobDisplay"><span itemprop="description" class="rtltextaligneligible"><p>${duties}</p></span></div></body></html>`;
  const r = extractOfficialDescription(html, "Assistant Store Manager Hogan Milano");
  assert.equal(r.method, "jobposting_microdata");
  assert.match(r.description, /luxury retail experience/);
  assert.equal(extractOfficialDescription(html, "Chief Financial Officer"), null, "another role's page is never used");
});

test("Altamira page (Zegna): role text from jobDetail__body, company introduction left out", async () => {
  const { extractOfficialDescription } = await import("./extract-description.mjs");
  const html = `<html><head><meta property="og:title" content="Tailor Shop Coordinator in New York | Careers at ZEGNA"></head><body>
    <div class="jobDetail__main"><div class="jobDetail__body"><h3>ABOUT ZEGNA</h3><p>The global leader in luxury menswear, founded in 1910, with a long story of fabrics and craftsmanship across many decades and countries.</p>
    <h3>YOUR ROLE AT ZEGNA</h3><p>${duties}</p></div></div></body></html>`;
  const r = extractOfficialDescription(html, "Tailor Shop Coordinator");
  assert.equal(r.method, "altamira_job_body");
  assert.match(r.description, /^YOUR ROLE AT ZEGNA/);
  assert.doesNotMatch(r.description, /global leader/);
  assert.equal(extractOfficialDescription(html, "Head of Finance Japan"), null);
});

test("a bot check page is recognised and never parsed", async () => {
  const { isBotChallenge, extractOfficialDescription } = await import("./extract-description.mjs");
  const challenge = `<!DOCTYPE html><html><head><title>Just a moment...</title><script src="https://challenges.cloudflare.com/x.js"></script></head><body></body></html>`;
  assert.equal(isBotChallenge(challenge), true);
  assert.equal(isBotChallenge(`<html><head><title>Client Advisor</title></head></html>`), false);
  assert.equal(extractOfficialDescription(challenge, "Client Advisor"), null);
});
