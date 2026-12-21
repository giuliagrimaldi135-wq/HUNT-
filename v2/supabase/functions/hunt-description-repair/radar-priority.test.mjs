import test from "node:test";
import assert from "node:assert/strict";
import { radarCandidates, apiDetailUrl, descriptionHtmlFromApi, familiesFor, locationHit } from "./radar-priority.mjs";
import { officialText, extractOfficialDescription } from "./extract-description.mjs";

const merch = { primary_role_families: ["Merchandising"], preferred_locations: ["Milano"], relocation_locations: ["Parigi"], preferences: { radar_scope: "smart" } };
const hr = { primary_role_families: ["HR & Talent"], preferred_locations: ["Milano"], relocation_locations: [], preferences: { radar_scope: "focused" } };
const job = (id, role_family, city, extra = {}) => ({ id, role_family, city, remote_mode: "onsite", metadata: {}, ...extra });

test("only vacancies a user could receive are read, closest first", () => {
  const now = Date.parse("2026-12-11T12:00:00Z");
  const list = radarCandidates([
    job("paris-merch", "Merchandising", "Paris"),
    job("milan-buy", "Buying", "Milan"),
    job("milan-merch", "Merchandising", "Milano"),
    job("milan-hr", "HR & Talent", "Milan"),
    job("ny-merch", "Merchandising", "New York"),
    job("milan-tech", "Technology", "Milan"),
    job("done", "Merchandising", "Milan", { description: "x".repeat(300) }),
    job("tried", "Merchandising", "Milan", { metadata: { description_repair: { attempted_at: "2026-12-10T12:00:00Z", reason: "no_description" } } }),
  ], [merch, hr], now);
  assert.deepEqual(list.map((j) => j.id), ["milan-merch", "milan-hr", "paris-merch", "milan-buy"]);
});

test("a failed page is retried after a week, not before", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  const old = job("old", "Merchandising", "Milan", { metadata: { description_repair: { attempted_at: "2026-12-10T12:00:00Z" } } });
  assert.equal(radarCandidates([old], [merch], now).length, 1);
});

test("focused scope keeps only the chosen families", () => {
  assert.deepEqual([...familiesFor(hr).keys()], ["HR & Talent"]);
  assert.ok(familiesFor(merch).has("Buying"));
  assert.ok(locationHit("Paris, France", ["Parigi"]));
  assert.ok(!locationHit("New York", ["Milano"]));
});

test("official ATS APIs are derived only from the ATS hosts", () => {
  assert.deepEqual(apiDetailUrl("https://jobs.smartrecruiters.com/HMGroup/744000164974439"),
    { kind: "smartrecruiters", url: "https://api.smartrecruiters.com/v1/companies/HMGroup/postings/744000164974439" });
  assert.deepEqual(apiDetailUrl("https://jobs.lever.co/farfetch/842feb87-05da-4b83-aa4b-9050a231bbb6"),
    { kind: "lever", url: "https://api.lever.co/v0/postings/farfetch/842feb87-05da-4b83-aa4b-9050a231bbb6" });
  assert.deepEqual(apiDetailUrl("https://job-boards.greenhouse.io/acme/jobs/123456"),
    { kind: "greenhouse", url: "https://boards-api.greenhouse.io/v1/boards/acme/jobs/123456" });
  assert.equal(apiDetailUrl("https://careers.otb.net/job/London-Store-Manager/1371699057"), null);
  assert.equal(apiDetailUrl("http://jobs.lever.co/a/b"), null);
});

const duties = "You will analyse weekly sales, prepare assortment proposals, support the buying team with range reviews, coordinate with planning on stock levels and present performance reports to the category manager. ";
const reqs = "Degree in business or fashion management, fluent English and Italian, strong Excel skills, curiosity for product and attention to detail, first internship experience in retail or merchandising is a plus.";

test("ATS API text: role sections only, inactive postings ignored", () => {
  const sr = { active: true, jobAd: { sections: { companyDescription: { title: "About", text: "<p>We are great.</p>" }, jobDescription: { title: "Job Description", text: `<p>${duties}</p>` }, qualifications: { title: "Qualifications", text: `<p>${reqs}</p>` } } } };
  const text = officialText(descriptionHtmlFromApi("smartrecruiters", sr));
  assert.ok(text.includes("assortment proposals") && text.includes("fluent English"));
  assert.ok(!text.includes("We are great"));
  assert.equal(descriptionHtmlFromApi("smartrecruiters", { ...sr, active: false }), "");
  const lever = { description: `<div>${duties}</div>`, lists: [{ text: "Requirements", content: `<li>${reqs}</li>` }] };
  assert.ok(officialText(descriptionHtmlFromApi("lever", lever)).includes("Requirements"));
  const gh = { content: `&lt;p&gt;${duties}&lt;/p&gt;&lt;p&gt;${reqs}&lt;/p&gt;` };
  assert.ok(!officialText(descriptionHtmlFromApi("greenhouse", gh)).includes("<p>"));
  assert.equal(officialText("<p>Too short.</p>"), null);
});

test("microdata career pages: description of the same role only", () => {
  const page = (t) => `<html><body><nav>Menu</nav><span itemprop="title">${t}</span><span itemprop="description"><span class="jobdescription"><p>${duties}</p><ul><li>${reqs}</li></ul></span></span><footer>Cookies</footer></body></html>`;
  const r = extractOfficialDescription(page("Junior Merchandiser"), "Junior Merchandiser");
  assert.equal(r.method, "jobposting_microdata");
  assert.ok(r.description.includes("range reviews") && !r.description.includes("Cookies"));
  assert.equal(extractOfficialDescription(page("Warehouse Operator"), "Junior Merchandiser"), null);
});

test("candidate read filters cities on the server only with the users' places", async () => {
  const { cityFilter, withAttempt, radarCandidates } = await import("./radar-priority.mjs");
  const prefs = [{ primary_role_families: ["Merchandising"], preferred_locations: ["Milano", "Roma"], relocation_locations: ["Parigi"] },
                 { primary_role_families: ["HR & Talent"], preferred_locations: ["Milano"], relocation_locations: ["New York, NY"] }];
  assert.equal(cityFilter(prefs), "city.ilike.*milan*,city.ilike.*new york ny*,city.ilike.*paris*,city.ilike.*rome*,remote_mode.eq.remote");
  assert.equal(cityFilter([...prefs, { primary_role_families: ["Buying"], preferred_locations: [] }]), null);
  assert.equal(cityFilter([{ preferred_locations: ["Roma (RM)"] }]), "city.ilike.*rome rm*,remote_mode.eq.remote");
  const light = withAttempt({ id: "1", city: "Milano", role_family: "Merchandising", attempted_at: "2026-12-21T00:00:00Z", reason: "no_description" });
  assert.equal(light.metadata.description_repair.attempted_at, "2026-12-21T00:00:00Z");
  assert.equal(radarCandidates([light], prefs, Date.parse("2026-12-22T00:00:00Z")).length, 0, "retry window still applies");
  assert.equal(radarCandidates([withAttempt({ id: "2", city: "Milano", role_family: "Merchandising" })], prefs).length, 1);
});

test("temporary failures are retried after a day, bot checks after two weeks", async () => {
  const { retryAfterMs, radarCandidates, withAttempt } = await import("./radar-priority.mjs");
  const H = 3600000;
  assert.equal(retryAfterMs("http_503"), 24 * H);
  assert.equal(retryAfterMs("timeout"), 24 * H);
  assert.equal(retryAfterMs("http_429"), 24 * H);
  assert.equal(retryAfterMs("anti_bot"), 14 * 24 * H);
  assert.equal(retryAfterMs("no_description"), 7 * 24 * H);
  assert.equal(retryAfterMs(undefined), 24 * H, "failures recorded before reasons existed are retried once");
  const prefs = [{ primary_role_families: ["Retail & Retail Operations"], preferred_locations: ["Milano"] }];
  const now = Date.parse("2026-12-23T00:00:00Z");
  const row = (reason) => withAttempt({ id: reason, city: "Milano", role_family: "Retail & Retail Operations", attempted_at: "2026-12-21T12:00:00Z", reason });
  assert.deepEqual(radarCandidates([row("timeout"), row("no_description"), row("anti_bot")], prefs, now).map(j => j.id), ["timeout"]);
});
