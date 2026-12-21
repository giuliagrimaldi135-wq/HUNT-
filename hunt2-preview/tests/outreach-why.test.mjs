import test from "node:test";
import assert from "node:assert/strict";
import { latestMoment, whatItMeans, whyForYou, timingLever } from "../outreach-why.mjs";

const lead = { brand: "Label", area: "Retail / Merchandising", cities: ["Milano"], evidence: [
  { date: "2026-11-01", type: "collection_and_brand_space", description: "Collezione", url: "https://a" },
  { date: "2026-12-09", type: "first_permanent_store", description: "Primo negozio", url: "https://b" },
  { date: "2026-12-10", type: "company_profile_verification", description: "Profilo", url: "https://c" },
] };

test("the newest commercial fact leads; profile checks are not news", () => {
  assert.equal(latestMoment(lead).url, "https://b");
  assert.match(whatItMeans(lead), /negozio diretto/);
});

test("why it matters for the person: their city, their areas, their CV", () => {
  const t = whyForYou(lead, { cities: ["Milano"], roles: ["Merchandising"], cvHighlight: "assortimenti (Stage)" });
  assert.match(t, /È a Milano, una delle città dove vuoi lavorare/);
  assert.match(t, /merchandising/);
  assert.match(t, /assortimenti \(Stage\)/);
  assert.match(whyForYou(lead, { relocation: ["Milano"] }), /ti trasferiresti/);
});

test("cost of waiting is explained with the real age of the news", () => {
  assert.match(timingLever(lead, Date.parse("2026-12-11")), /^Sono passati 2 giorni dalla data della notizia.*Non sappiamo se il brand stia assumendo/);
});

test("hiring signals, unknown dates, future events and city aliases are handled conservatively",()=>{
 const now=Date.parse("2026-12-21");
 const data={brand:"Example",signalAsOf:now,evidence:[
 {date:"2026-12-20",type:"hiring",description:"Crescita del team",url:"https://example.org/team"},
 {date:"2026-12-22",type:"retail_expansion_announcement",description:"Future",url:"https://example.org/future"},
 {date:"not dated",type:"store",description:"No date",url:"https://example.org/no-date"},
 {date:"2026-12-20",type:"store",description:"Unsafe",url:"javascript:alert(1)"}
 ]};
 assert.equal(latestMoment(data).description,"Crescita del team");
 assert.match(whatItMeans(data),/non prova che una posizione sia attiva/);
 assert.match(whatItMeans({}),/senza dedurre attività o assunzioni/);
 assert.match(whyForYou({...data,cities:["Roma"]},{cities:["Rome"]}),/È a Roma/);
 assert.doesNotMatch(whyForYou({...data,cities:["Romagna"]},{cities:["Roma"]}),/È a Romagna/);
});
