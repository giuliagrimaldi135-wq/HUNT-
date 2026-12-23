import test from "node:test";
import assert from "node:assert/strict";
import {validateRadar,jobRow,resolveCompany,jobsToClose,slugify,trust,RUNNER,descriptionsPayload} from "./radar-import.mjs";

const NOW=Date.parse("2026-12-11T12:00:00Z");
const job=(o={})=>({id:"x",brand:"Gucci",title:"GUCCI Global Business Planning Intern",role:"Planning & Allocation",level:"internship",
 city:"Firenze",country:"IT",published_at:"2026-12-09T00:00:00Z",first_seen_at:"2026-12-10T15:41:18Z",last_verified_at:"2026-12-11T08:22:33Z",
 url:"https://www.kering.com/it/talenti/offerte-di-lavoro/europe/gucci-global-business-planning-intern/",ats:"sitemap_jsonld",
 source_key:"sitemap_jsonld:Kering",origin:"official_jobposting",...o});

test("a radar job becomes a jobs row without inventing anything",()=>{
 const row=jobRow(job(),"2026-12-11T08:22:33.000Z");
 assert.equal(row.canonical_title,"GUCCI Global Business Planning Intern");
 assert.equal(row.role_family,"Planning & Allocation");
 assert.equal(row.seniority,"internship");
 assert.equal(row.employment_type,"internship");
 assert.equal(row.state,"active_verified");
 assert.equal(row.published_at,"2026-12-09T00:00:00.000Z");
 assert.equal(row.metadata.discovered_by,RUNNER);
 assert.equal("description" in row,false);       // left to the official-description repair
 const unknown=jobRow(job({published_at:null,city:"",country:"",role:"",level:"unspecified"}),"2026-12-11T08:22:33.000Z");
 assert.equal(unknown.published_at,null);
 assert.equal(unknown.city,null);
 assert.equal(unknown.country_code,null);
 assert.equal(unknown.role_family,null);
 assert.equal(unknown.metadata.provider_date,"unknown");
});

test("unsafe or empty rows are refused",()=>{
 assert.equal(jobRow(job({url:"http://example.org/job"}),""),null);
 assert.equal(jobRow(job({url:"https://user:pw@example.org/job"}),""),null);
 assert.equal(jobRow(job({title:"Job"}),""),null);
});

test("web-search and page-only jobs are never marked as verified",()=>{
 assert.equal(trust({origin:"web_search_unverified"}).state,"active_likely");
 assert.equal(trust({origin:"official_page_found_by_search"}).state,"active_likely");
 assert.equal(trust({origin:"official_ats"}).state,"active_verified");
});

test("the radar file must be a real, recent radar run",()=>{
 assert.equal(validateRadar({jobs:[]},NOW).ok,false);
 assert.equal(validateRadar({jobs:[],generated_at:"2026-12-11T08:00:00Z",sources_successful:0},NOW).ok,false);
 assert.equal(validateRadar({jobs:[],generated_at:"2026-12-13T08:00:00Z",sources_successful:5},NOW).ok,false);
 const fresh=validateRadar({jobs:[],generated_at:"2026-12-11T08:00:00Z",sources_successful:5},NOW);
 assert.equal(fresh.ok&&fresh.fresh,true);
 assert.equal(validateRadar({jobs:[],generated_at:"2026-12-09T08:00:00Z",sources_successful:5},NOW).fresh,false);
});

test("brands are matched to existing companies or created unmonitored",()=>{
 const bySlug=new Map([["gucci",{id:"c1"}]]),byName=new Map([["hugo boss",{id:"c2"}]]);
 assert.deepEqual(resolveCompany("Gucci",bySlug,byName),{id:"c1"});
 assert.deepEqual(resolveCompany("HUGO BOSS",bySlug,byName),{id:"c2"});
 const created=resolveCompany("L'Oréal",bySlug,byName).create;
 assert.equal(created.slug,"l-oreal");
 assert.equal(created.monitored,false);
 assert.equal(slugify("Dolce&Gabbana"),"dolce-and-gabbana");
});

test("only radar jobs missing from the current radar are closed",()=>{
 const rows=[{id:"a",primary_apply_url:"https://x/1"},{id:"b",primary_apply_url:"https://x/2"}];
 assert.deepEqual(jobsToClose(rows,new Set(["https://x/1"])),["b"]);
});

test("unknown level is stored as entry_level but marked unknown, never claimed from the title", () => {
  const base = { url: "https://jobs.example.com/a/1", title: "Sales Associate", role: "Retail & Retail Operations", brand: "X" };
  const unknown = jobRow({ ...base, level: "unspecified" }, "2026-12-21T00:00:00Z");
  assert.equal(unknown.seniority, "entry_level");
  assert.equal(unknown.metadata.level_source, "unknown");
  const known = jobRow({ ...base, title: "Store Manager", level: "manager" }, "2026-12-21T00:00:00Z");
  assert.equal(known.seniority, "manager");
  assert.equal(known.metadata.level_source, "title");
});

test("official texts from the radar: https only, 250-12000 characters, bounded", () => {
  const ok = "x".repeat(300);
  const out = descriptionsPayload({ "https://careers.otb.net/job/A/1": ok, "http://x/1": ok, "https://x/2": "short",
    "https://x/3": "y".repeat(12001), "https://x/4": 5 });
  assert.deepEqual(Object.keys(out), ["https://careers.otb.net/job/A/1"]);
  assert.deepEqual(descriptionsPayload([ok]), {});
  assert.equal(Object.keys(descriptionsPayload({ "https://a/1": ok, "https://a/2": ok, "https://a/3": ok }, 2)).length, 2);
});

import { transientReadError, readWithRetry } from "./radar-import.mjs";

test("gateway HTML pages, 5xx and timeouts are temporary; data errors are not", () => {
  assert.equal(transientReadError({ message: "<!DOCTYPE html>\n<!--[if lt IE 7]> <html class=\"no-js ie6 oldie\"" }), true);
  assert.equal(transientReadError({ message: "upstream connect error", status: 503 }), true);
  assert.equal(transientReadError({ message: "TypeError: fetch failed" }), true);
  assert.equal(transientReadError({ message: "canceling statement due to statement timeout", code: "57014" }), true);
  assert.equal(transientReadError({ message: "column jobs.foo does not exist", code: "42703" }), false);
  assert.equal(transientReadError({ message: "permission denied for table jobs", code: "42501" }), false);
  assert.equal(transientReadError(null), false);
});

test("a temporary failure is read again, at most twice, then the result is returned", async () => {
  const waits = [];
  const sleep = async (ms) => { waits.push(ms); };
  let calls = 0;
  const ok = await readWithRetry(async () => (++calls === 1 ? { error: { message: "<!DOCTYPE html>" } } : { data: [1], error: null }), { sleep });
  assert.deepEqual(ok, { data: [1], error: null });
  assert.equal(calls, 2); assert.deepEqual(waits, [1000]);

  calls = 0; waits.length = 0;
  const failed = await readWithRetry(async () => { calls++; return { error: { message: "fetch failed" } }; }, { sleep });
  assert.equal(calls, 3); assert.deepEqual(waits, [1000, 3000]); assert.ok(failed.error);

  calls = 0; waits.length = 0;
  await readWithRetry(async () => { calls++; return { error: { message: "column x does not exist", code: "42703" } }; }, { sleep });
  assert.equal(calls, 1); assert.deepEqual(waits, []);
});
