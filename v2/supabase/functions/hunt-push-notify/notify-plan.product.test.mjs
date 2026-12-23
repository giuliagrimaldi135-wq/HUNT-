// Product-level notification regression tests. No network, credentials or database.
// Run: node --test v2/supabase/functions/hunt-push-notify/notify-plan.product.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { planNotifications, cityWords } from "./notify-plan.mjs";

const now = Date.parse("2026-12-22T11:00:00Z");
const match = (id, priority = 90) => ({ job_id: id, title: "Merchandising Intern", brand: "Gucci", match_score: 85, priority_score: priority });
const applied = (id, followup = "2026-12-21T11:00:00Z") => ({ id, brand: "Gucci", role: "Merchandising Intern", metadata: { step: "applied", next_action_kind: "follow_up" }, next_action_at: followup });

test("notification categories respect explicit user opt-out", () => {
  const result = planNotifications({ now, matches: [match(1)], apps: [applied(1)], prefs: { applications: false, jobs: false, news: false, brands: false } });
  assert.deepEqual(result, []);
});

test("notifications prioritize applications before new jobs", () => {
  const result = planNotifications({ now, apps: [applied(1)], matches: [match(1)], prefs: { news: false, brands: false } });
  assert.deepEqual(result.map((x) => x.kind), ["applications", "jobs"]);
  assert.match(result[0].title, /sollecito/i);
});

test("at most three notifications are returned per scheduled run", () => {
  const apps = [1, 2, 3, 4, 5].map((id) => applied(id));
  const result = planNotifications({ now, apps, matches: [match(6)], max: 3, prefs: { news: false, brands: false } });
  assert.equal(result.length, 3);
  assert.ok(result.every((item) => item.kind === "applications"));
});

test("previously sent keys suppress follow-up and job digest duplicates", () => {
  const first = planNotifications({ now, apps: [applied(1)], matches: [match(2)], prefs: { news: false, brands: false } });
  const sent = new Set(first.flatMap((item) => [item.key, ...(item.extraKeys || [])]));
  assert.deepEqual(planNotifications({ now, apps: [applied(1)], matches: [match(2)], sent, prefs: { news: false, brands: false } }), []);
});

test("muted sectors are excluded from job notifications", () => {
  const matches = [
    { ...match(1), title: "Beauty Advisor" },
    { ...match(2), title: "Merchandising Intern" },
  ];
  const result = planNotifications({ now, matches, avoidSectors: ["beauty"], prefs: { applications: false, news: false, brands: false } });
  assert.equal(result.length, 1);
  assert.match(result[0].body, /Merchandising Intern/);
});

test("Italian and English city aliases are used for notifications", () => {
  assert.deepEqual(new Set(cityWords(["Milano", "Roma"])), new Set(["milano", "milan", "roma", "rome"]));
});

test("Lugano and explicit Lugano e Ticino have different notification scopes", () => {
  const brands = [{
    key:"north-face-stabio", brand:"The North Face", cities:["Stabio"],
    signals:[{date:"2026-12-22",description:"New office opening"}]
  }];
  const prefs = {jobs:false,news:false,applications:false};
  const strict = planNotifications({now, brands, cities:["Lugano"], prefs});
  const expanded = planNotifications({now, brands, cities:["Lugano e Ticino"], prefs});
  assert.equal(strict.length,0);
  assert.equal(expanded.length,1);
  assert.equal(expanded[0].kind,"brands");
});

test("news place match uses whole words, not substrings", () => {
  const news = [{id:1,title:"A new showroom opens in Romano",published_at:"2026-12-22T10:00:00Z"}];
  const result = planNotifications({now,news,cities:["Roma"],prefs:{jobs:false,brands:false,applications:false}});
  assert.equal(result.length,1);
  assert.equal(result[0].title,"Fashion News di oggi");
});

test("Ticino-area headlines qualify as local only on explicit opt-in", () => {
  const news = [{id:1,title:"Stabio boutique opening",published_at:"2026-12-22T10:00:00Z"}];
  const prefs={jobs:false,brands:false,applications:false};
  assert.equal(planNotifications({now,news,cities:["Lugano"],prefs})[0].title,"Fashion News di oggi");
  assert.equal(planNotifications({now,news,cities:["Lugano e Ticino"],prefs})[0].title,"Fashion News dalle tue città");
});

test("future-dated news never displaces a genuinely published local headline", () => {
  const news = [
    {id:"tomorrow",title:"New boutique opens in Milan tomorrow",published_at:"2026-12-24T11:00:00Z"},
    {id:"current",title:"New boutique opens in Milan",published_at:"2026-12-22T10:00:00Z"}
  ];
  const out = planNotifications({now,news,cities:["Milano"],prefs:{jobs:false,brands:false,applications:false}});
  assert.equal(out.length,1);
  assert.deepEqual(out[0].extraKeys,["newsitem:current"]);
});
test("malformed or distant future news must not trigger notifications",()=>{
  const news = [
    {id:"bad",title:"Fashion new store",published_at:"unknown"},
    {id:"future",title:"Fashion new store in Rome",published_at:"2026-12-23T12:00:00Z"},
  ];
  assert.deepEqual(planNotifications({now,news,cities:["Roma"],prefs:{jobs:false,brands:false,applications:false}}),[]);
});
test("future-dated brand signals do not create premature notifications",()=>{
  const brands = [{
    key:"test-rome",brand:"Test House",cities:["Roma"],
    signals:[{date:"2026-12-23",description:"Un futuro negozio"}]
  }];
  const prefs={jobs:false,news:false,applications:false};
  assert.deepEqual(planNotifications({now,brands,cities:["Roma"],prefs}),[]);
});
test("when a brand has future and past signals, only the published one is used",()=>{
  const brands = [{
    key:"test-rome",brand:"Test House",cities:["Roma"],
    signals:[
      {date:"2026-12-23",description:"Notizia futura"},
      {date:"2026-12-21",description:"Negozio inaugurato"}
    ]
  }];
  const out=planNotifications({now,brands,cities:["Roma"],prefs:{jobs:false,news:false,applications:false}});
  assert.equal(out.length,1);
  assert.match(out[0].body,/Negozio inaugurato/);
  assert.doesNotMatch(out[0].body,/Notizia futura/);
});

test("interview near midnight is called dopodomani rather than domani",()=>{
  const late=Date.parse("2026-12-22T22:30:00Z"); // 23:30 Europe/Rome on Dec 22
  const apps=[{id:"interview-2",brand:"Valentino",role:"Buyer",
    next_action_at:null,metadata:{step:"second_interview",step_at:"2026-12-24T02:00:00Z"}}];
  const out=planNotifications({now:late,apps,prefs:{jobs:false,news:false,brands:false}});
  assert.equal(out.length,1);
  assert.match(out[0].title,/Secondo colloquio dopodomani alle 03:00/);
});
test("offer deadlines are labeled using Rome local date, including today and dopodomani",()=>{
  const now=Date.parse("2026-12-22T22:30:00Z");
  const offer=(date)=>({id:"offer-1",brand:"Fendi",next_action_at:date,metadata:{step:"offer",next_action_kind:"deadline"}});
  const tomorrow=planNotifications({now,apps:[offer("2026-12-23T12:00:00Z")],prefs:{jobs:false,news:false,brands:false}});
  assert.match(tomorrow[0].title,/entro domani/);
  const twoDays=planNotifications({now,apps:[offer("2026-12-24T02:00:00Z")],prefs:{jobs:false,news:false,brands:false}});
  assert.match(twoDays[0].title,/entro dopodomani/);
  const todayNow=Date.parse("2026-12-22T08:30:00Z");
  const today=planNotifications({now:todayNow,apps:[offer("2026-12-22T20:00:00Z")],prefs:{jobs:false,news:false,brands:false}});
  assert.match(today[0].title,/entro oggi/);
});
test("imminent interviews are never hidden by three old follow-ups",()=>{
 const now=Date.parse("2026-12-22T11:00:00Z");
 const followups=Array.from({length:5},(_,i)=>({
   id:"fu"+i,brand:"Brand"+i,next_action_at:"2026-12-21T11:00:00Z",
   metadata:{step:"applied",next_action_kind:"follow_up"}
 }));
 const interview={id:"interview",brand:"Celine",next_action_at:null,
   metadata:{step:"first_interview",step_at:"2026-12-23T09:00:00Z"}};
 const out=planNotifications({now,apps:[...followups,interview],prefs:{jobs:false,news:false,brands:false}});
 assert.equal(out.length,3);
 assert.equal(out[0].key,"int:interview:2026-12-23T09:00:00Z");
 assert.match(out[0].title,/Primo colloquio domani/);
 assert.equal(out.filter(n=>n.key.startsWith("fu:")).length,2);
});
test("interviews due sooner appear first regardless of insertion order",()=>{
 const now=Date.parse("2026-12-22T11:00:00Z");
 const event=(id,date)=>({id,brand:"Test",metadata:{step:"assessment",step_at:date}});
 const out=planNotifications({now,apps:[event("later","2026-12-23T09:00:00Z"),event("soon","2026-12-22T13:00:00Z")],prefs:{jobs:false,news:false,brands:false}});
 assert.deepEqual(out.map(n=>n.key),["int:soon:2026-12-22T13:00:00Z","int:later:2026-12-23T09:00:00Z"]);
});
