import test from "node:test";
import assert from "node:assert/strict";
import { parseBrands, brandMatches, allowedByPreferences, preferredBoost, rankBoost, orderScore, requiredLanguages, missingLanguages, withDeclaredLanguages, cvLanguages, cvStudyStatus, avoidedSector, AVOID_DESCRIPTION_RULES, SECTOR_OPTIONS, SECTOR_RULES, ROLE_AVOID_OPTIONS, isLargeHouse, avoidedByTraits, AVOID_RULES, availabilitySentence, startMonths, STUDY_OPTIONS } from "../member-preferences.mjs";

test("brands typed by the person", () => {
  assert.deepEqual(parseBrands("Prada, Loro Piana;prada\nJacquemus"), ["Prada", "Loro Piana", "Jacquemus"]);
  assert.ok(brandMatches("Prada Group", ["prada"]));
  assert.ok(!brandMatches("Pradaxx", ["Prada"]));
  assert.equal(preferredBoost("Loro Piana", { preferred_brands: ["Loro Piana"] }), 1);
});

test("hide only what the person excluded", () => {
  const intern = { canonical_title: "Merchandising Intern", seniority: "internship" };
  const curricular = { canonical_title: "Stage curricolare Buying", seniority: "internship" };
  assert.ok(allowedByPreferences(intern, "Gucci", {}));
  assert.ok(!allowedByPreferences(intern, "Gucci", { excluded_brands: ["Gucci"] }));
  assert.ok(!allowedByPreferences(curricular, "X", { preferences: { study_status: "graduate" } }));
  assert.ok(allowedByPreferences(curricular, "X", { preferences: { study_status: "studying" } }));
  // The contract question no longer exists: saved contract values never hide offers (bug of 15/12).
  assert.ok(allowedByPreferences(intern, "X", { employment_types: ["permanent"] }));
  assert.ok(allowedByPreferences({ canonical_title: "Store Operations Business Process Owner", seniority: "entry_level" }, "Prada Group", { employment_types: ["internship", "full_time"] }));
  // Old saved values ("full_time") are not a choice: nothing is hidden.
  assert.ok(allowedByPreferences(intern, "X", { employment_types: ["full_time"] }));
});

test("start date in the letter", () => {
  const now = Date.parse("2026-12-14T10:00:00Z");
  assert.equal(availabilitySentence({ preferences: { available_from: "now" } }, now), "Posso iniziare da subito.");
  assert.equal(availabilitySentence({ preferences: { available_from: "2027-02" } }, now), "Sono disponibile a iniziare da febbraio 2027.");
  assert.equal(availabilitySentence({ preferences: { available_from: "2026-10" } }, now), "Posso iniziare da subito.");
  assert.equal(availabilitySentence({}, now), "");
  assert.equal(startMonths(now)[0][0], "2027-01");
  assert.doesNotMatch(JSON.stringify(STUDY_OPTIONS), /laureata|laureato/);
});

test("«Cosa vuoi evitare»: every answer hides something", () => {
  const titles = {
    store_sales: "Sales Associate - Milano", social_content: "Social Media Intern", pure_commercial: "Business Development Intern",
    backoffice_admin: "Back Office Assistant", operations_logistics: "Warehouse Associate", constant_customer_contact: "Customer Service Stage",
    technical_it: "Software Engineer Intern",
  };
  for (const [trait, title] of Object.entries(titles)) {
    assert.ok(avoidedByTraits({ canonical_title: title }, [trait]), trait);
    assert.ok(!allowedByPreferences({ canonical_title: title }, "X", { avoid_role_traits: [trait] }), trait);
  }
  // Every option of the question has a rule ("none" excluded).
  for (const k of Object.keys(titles)) assert.ok(AVOID_RULES[k], k);
  assert.ok(!avoidedByTraits({ canonical_title: "Merchandising Intern" }, Object.keys(titles)));
  assert.ok(avoidedByTraits({ canonical_title: "Digital Intern", role_family: "Technology" }, ["technical_it"]));
  assert.ok(allowedByPreferences({ canonical_title: "Social Media Intern" }, "X", { avoid_role_traits: ["none"] }));
});

test("«Tipo di azienda» changes the order", () => {
  assert.ok(isLargeHouse("Prada Group") && isLargeHouse("Tod's Group") && isLargeHouse("LVMH Perfumes & Cosmetics"));
  assert.ok(!isLargeHouse("Khaite") && !isLargeHouse("Mulberry"));
  assert.equal(rankBoost("Khaite", { company_preference: "independent" }), 1);
  assert.equal(rankBoost("Prada Group", { company_preference: "independent" }), 0);
  assert.equal(rankBoost("Prada Group", { company_preference: "large" }), 1);
  assert.equal(rankBoost("Khaite", { company_preference: "both" }), 0);
  // A brand the person loves still comes before the kind of company.
  assert.ok(rankBoost("Prada Group", { company_preference: "independent", preferred_brands: ["Prada"] }) > rankBoost("Khaite", { company_preference: "independent" }));
});

test("«Quali lingue parli»: offers and letters use the answer", () => {
  const prefs = { preferences: { languages: [{ name: "Inglese", level: "fluent" }, { name: "Francese", level: "base" }] } };
  const both = { canonical_title: "Merchandising Intern", description: "Fluent French and English required." };
  const english = { canonical_title: "Buying Intern", description: "Excellent command of English." };
  const plus = { canonical_title: "Stage Buying", description: "Ottima conoscenza della lingua inglese; il francese è un plus." };
  assert.deepEqual(requiredLanguages(both), ["Inglese", "Francese"]);
  assert.deepEqual(requiredLanguages(plus), ["Inglese"]);
  assert.deepEqual(missingLanguages(both, prefs), ["Francese"]); // basic level does not count
  assert.deepEqual(missingLanguages(english, prefs), []);
  assert.deepEqual(missingLanguages(both, {}), []); // never answered: nothing assumed
  assert.deepEqual(missingLanguages(english, { preferences: { languages: [] } }), ["Inglese"]); // only Italian
  assert.ok(orderScore(english, "X", prefs) > orderScore(both, "X", prefs));
  // Declared languages fill the CV for the letter, without duplicates and without basic levels.
  assert.deepEqual(withDeclaredLanguages({ languages: [] }, prefs).languages, ["inglese fluente (C1)"]);
  assert.deepEqual(withDeclaredLanguages({ languages: ["English C1"] }, prefs).languages, ["English C1"]);
});

test("«Settori» hide the offers of the sectors chosen", () => {
  assert.deepEqual(SECTOR_OPTIONS.map(([k]) => k).sort(), Object.keys(SECTOR_RULES).sort());
  const prefs = { preferences: { avoid_sectors: ["beauty", "fast_fashion"] } };
  assert.ok(!allowedByPreferences({ canonical_title: "Retail Intern" }, "Sephora Italia", prefs));
  assert.ok(!allowedByPreferences({ canonical_title: "Buying Intern" }, "H&M Group", prefs));
  assert.ok(!allowedByPreferences({ canonical_title: "Fragrance Marketing Intern" }, "Prada Group", prefs));
  assert.ok(allowedByPreferences({ canonical_title: "Buying Intern" }, "Prada Group", prefs));
  assert.ok(avoidedSector({ canonical_title: "Fine Jewellery Merchandiser" }, "Mulberry", ["jewelry_watches"]));
  assert.ok(!avoidedSector({ canonical_title: "Gap analysis intern" }, "Moncler", ["fast_fashion"]));
  // Every kind of work in the question has a rule.
  assert.deepEqual(ROLE_AVOID_OPTIONS.map(([k]) => k).sort(), [...Object.keys(AVOID_RULES), ...Object.keys(AVOID_DESCRIPTION_RULES)].sort());
  const cases = { finance_accounting: "Accounting Intern", hr: "HR Intern", events_pr: "Events Coordinator", visual_merchandising: "Visual Merchandiser", design_creative: "Junior Graphic Designer", production_quality: "Stage Controllo Qualità" };
  for (const [trait, title] of Object.entries(cases)) {
    assert.ok(avoidedByTraits({ canonical_title: title }, [trait]), trait);
    assert.ok(!avoidedByTraits({ canonical_title: "Merchandising Intern" }, [trait]), trait + " on merchandising");
  }
  assert.ok(avoidedByTraits({ canonical_title: "Retail Coordinator", description: "Frequent travel across the region." }, ["travel"]));
  assert.ok(avoidedByTraits({ canonical_title: "Store Operations Intern", description: "Disponibilità a lavorare nel weekend." }, ["shifts_weekend"]));
  assert.ok(!avoidedByTraits({ canonical_title: "Buying Intern", description: "Office based in Milan." }, ["travel", "shifts_weekend"]));
});

test("studies and languages come from the CV", () => {
  const now = Date.parse("2026-12-15T10:00:00Z");
  assert.equal(cvStudyStatus([{ school: "Università Bocconi", end: "07/2027" }], now), "studying");
  assert.equal(cvStudyStatus([{ school: "IED", end: "in corso" }], now), "studying");
  assert.equal(cvStudyStatus([{ school: "IED", end: "2025" }, { school: "Liceo", end: "06/2021" }], now), "not_studying");
  assert.equal(cvStudyStatus([{ school: "IED" }], now), undefined); // no dates: nothing assumed
  assert.equal(cvStudyStatus(undefined, now), undefined);
  const curricular = { canonical_title: "Stage curricolare Buying" };
  assert.ok(!allowedByPreferences(curricular, "X", { preferences: { study_status: cvStudyStatus([{ end: "2024" }], now) } }));
  assert.ok(allowedByPreferences(curricular, "X", { preferences: { study_status: cvStudyStatus([{ end: "2027" }], now) } }));
  assert.deepEqual(cvLanguages(["English C1", "Francese base", "Italiano madrelingua"]), [{ name: "Inglese", level: "fluent" }, { name: "Francese", level: "base" }]);
  assert.equal(cvLanguages([]), undefined);
});

test("guard: with every answer of today's questions empty or default, no offer is hidden", async () => {
  const { hiddenReason, internshipFirst } = await import("../member-preferences.mjs");
  // What the app saves for a new member who answers nothing in «Conosciamoci».
  const defaults = { employment_types: ["internship", "full_time"], preferred_brands: [], excluded_brands: [], avoid_role_traits: [], company_preference: "both",
    preferences: { radar_scope: "smart", avoid_sectors: [], available_from: "now" } };
  const jobs = [["Store Operations Business Process Owner", "Prada Group"], ["Stock Specialist Milano", "Prada Group"], ["Junior Buyer", "Valentino"],
    ["Merchandising Assistant", "Moncler Group"], ["E-commerce Specialist", "Zalando"], ["Stage Buying", "OTB"]];
  for (const [title, company] of jobs) assert.equal(hiddenReason({ canonical_title: title }, company, defaults), "", title);
  // The level only changes the order.
  assert.equal(internshipFirst({ canonical_title: "Stage Buying" }, "internship"), 1);
  assert.equal(internshipFirst({ canonical_title: "Junior Buyer" }, "internship"), 0);
  // A hidden offer always says why.
  assert.equal(hiddenReason({ canonical_title: "Sales Associate" }, "Prada", { avoid_role_traits: ["store_sales"] }), "lavoro da evitare");
  assert.equal(hiddenReason({ canonical_title: "Retail Intern" }, "Sephora", { preferences: { avoid_sectors: ["beauty"] } }), "settore da evitare");
});

test("daily feed audit explains hidden offers and raises the alarm", async () => {
  const { audit } = await import("../e2e/feed-audit.mjs");
  const r = audit({ prefs: { avoid_role_traits: ["store_sales"], preferences: { avoid_sectors: ["beauty"] } },
    jobs: [{ title: "Sales Associate", company: "Prada" }, { title: "Retail Intern", company: "Sephora" }, { title: "Junior Buyer", company: "Valentino" }] });
  assert.equal(r.shown, 1);
  assert.deepEqual(r.byReason, { "lavoro da evitare": 1, "settore da evitare": 1 });
  assert.deepEqual(r.bigHidden, ["Prada · Sales Associate → lavoro da evitare"]);
});

test("mandatory language notices do not promote preferences, alternatives or market titles", () => {
  assert.deepEqual(requiredLanguages({canonical_title:"German Market Intern",description:"Fluent English required. French preferred. Chinese is not required."}),["Inglese"]);
  assert.deepEqual(requiredLanguages({description:"Maîtrise du français. Deutschkenntnisse erforderlich. Italian or Spanish required."}),["Francese","Tedesco"]);
  assert.deepEqual(requiredLanguages({description:"Fluent Mandarin preferred; Japanese required."}),["Giapponese"]);
  assert.deepEqual(requiredLanguages({description:"Fluent English or French."}),[]);
  assert.deepEqual(requiredLanguages({canonical_title:"Fluent French Market Intern"}),[]);
  assert.deepEqual(cvLanguages(["English","French B2","Non parlo tedesco","No knowledge of Chinese"]),[{name:"Inglese",level:"unknown"},{name:"Francese",level:"intermediate"}]);
  assert.deepEqual(missingLanguages({description:"Fluent English required."},{preferences:{languages:cvLanguages(["English"])}}),["Inglese"]);
  assert.deepEqual(cvLanguages(["English, French B2"]),[{name:"Inglese",level:"unknown"},{name:"Francese",level:"unknown"}]);
  assert.deepEqual(cvLanguages(["English, Italian native"]),[{name:"Inglese",level:"unknown"}]);
  assert.deepEqual(cvLanguages(["English C1; French B2"]),[{name:"Inglese",level:"fluent"},{name:"Francese",level:"intermediate"}]);
});

test("mandatory language scope matches the matcher also for Japanese, Mandarin and Portuguese",()=>{
 assert.deepEqual(requiredLanguages({description:"French is required and Japanese is a plus."}),["Francese"]);
 assert.deepEqual(requiredLanguages({description:"Japanese fluency is mandatory. Mandarin or Arabic preferred."}),["Giapponese"]);
 assert.deepEqual(requiredLanguages({description:"Portuguese is required and Russian desirable."}),["Portoghese"]);
 assert.deepEqual(cvLanguages(["Japanese B2","Mandarin C1","Português B2","Non parlo russo"]),[{name:"Giapponese",level:"intermediate"},{name:"Cinese",level:"fluent"},{name:"Portoghese",level:"intermediate"}]);
});

test("Beauty is a product division, not a store-floor activity (Prada 21864, Dec 2026)", async () => {
  const {hiddenReason}=await import("../member-preferences.mjs");
  const {isStoreFloorRole}=await import("../preview-preference-policy.mjs");
  const job={canonical_title:"Beauty Retail and Performance Intern",seniority:"internship",description:"Support Beauty retail performance and analyze store sales KPIs and stock flows."};
  const office={canonical_title:"Retail Analyst Intern",seniority:"internship",description:"HQ retail analyses and collaboration with teams managing boutiques."};
  const floor={canonical_title:"Beauty Advisor",seniority:"entry_level"};
  const beauty={preferences:{avoid_sectors:["beauty"]}};
  const stores={avoid_role_traits:["store_sales"]};
  // This real public HQ vacancy belongs to the beauty division; respect both
  // dimensions independently. Do not treat every Retail title as store sales.
  assert.equal(hiddenReason(job,"1913 Group",beauty),"settore da evitare");
  assert.equal(hiddenReason(job,"Prada Group",stores),"");
  assert.equal(hiddenReason(job,"Prada Group",{}),"");
  assert.equal(isStoreFloorRole(job.canonical_title),false);
  assert.equal(hiddenReason(office,"Prada Group",{...beauty,...stores}),"");
  assert.equal(isStoreFloorRole(office.canonical_title),false);
  assert.equal(hiddenReason(floor,"Prada Group",stores),"lavoro da evitare");
  assert.equal(isStoreFloorRole(floor.canonical_title),true);
});
