import test from "node:test";
import assert from "node:assert/strict";
import { prepareCoverLetter, vacancyHighlights, BANNED, cvContacts, italianDate } from "../cover-letter.mjs";

const description = "As Merchandising Intern you will support the team on assortment planning and product mix, prepare weekly sales analysis and sell-through reports, monitor stock levels and allocation across the store network, and collaborate with buying on collection reviews. Requirements: degree in fashion management, fluent English.";
const job = { canonical_title: "Merchandising Intern", description, companies: { name: "Example Maison" } };
const cv = { parsed_profile: { profile_confirmed_by_user: true,
  experience: [{ company: "Showroom Example", role: "Sales intern", evidence: ["Entered sales campaign orders using product codes", "Stock allocation and inventory management"] }],
  projects: [{ name: "Gucci academic project", evidence: ["Merchandising mix and assortment", "Capsule collection planning and product costing"] }],
  education: [{ program: "Fashion Management", school: "Example School" }] } };

test("letter uses only duties written in the vacancy and confirmed CV evidence", () => {
  const r = prepareCoverLetter({ job, cv, name: "Giulia Prova" });
  assert.ok(r.text, r.reason);
  assert.match(r.text, /Example Maison/);
  assert.match(r.text, /Merchandising Intern/);
  assert.match(r.text, /Gucci|Showroom Example/);
  assert.match(r.text, /Giulia Prova$/);
  assert.match(r.subject, /^Candidatura Merchandising Intern, Giulia Prova$/);
  assert.match(r.text, /^Giulia Prova\n/);
  assert.match(r.text, /\n\nGentile team di Example Maison,\n/);
  // Built from the CV, said plainly; the phrases the user rejected never come back.
  // Prompt rules (15/12): a real detail of the posting in its own words, no stock phrases.
  assert.match(r.text, /Ho letto il vostro annuncio per il ruolo di Merchandising Intern\. Parlate di assortment/);
  assert.doesNotMatch(r.text, BANNED);
  assert.match(r.text, /Come Sales intern presso Showroom Example ho seguito la gestione dello stock e le allocazioni\./);
  assert.match(r.text, /Nei miei progetti universitari ho lavorato anche sull’assortimento/);
  assert.match(r.text, /Ho studiato Fashion Management presso Example School\./);
  assert.doesNotMatch(r.text, /familiarità concreta|voglia di imparare|partire da zero|Mi ha colpito|metta al centro|Al team di/);
  assert.doesNotMatch(r.text, /Gucci academic project|Nel progetto/);
  assert.doesNotMatch(r.text, /\b(30%|leadership|C1|raddoppiat|portata)\b/i);
  assert.ok(r.evidence.length > 0);
});

test("no letter without confirmed CV, real vacancy text or linked evidence", () => {
  assert.ok(prepareCoverLetter({ job, cv: null, name: "A B" }).reason);
  assert.ok(prepareCoverLetter({ job, cv: { parsed_profile: { ...cv.parsed_profile, profile_confirmed_by_user: false } }, name: "A B" }).needsVerification);
  assert.match(prepareCoverLetter({ job: { ...job, description: "Short." }, cv, name: "A B" }).reason, /troppo breve/);
  const unrelated = { parsed_profile: { profile_confirmed_by_user: true, experience: [{ company: "Bar", evidence: ["Served coffee to customers"] }], projects: [] } };
  assert.match(prepareCoverLetter({ job, cv: unrelated, name: "A B" }).reason, /non ci sono esperienze/);
});

test("vacancy activities are recognised in English and Italian", () => {
  assert.ok(vacancyHighlights("Analisi delle vendite e gestione delle giacenze").length >= 2);
  assert.deepEqual(vacancyHighlights("We are a great company"), []);
});

test("recent business news of the company opens the letter; old or gossip news does not", async () => {
  const { pickCompanyNews } = await import("../cover-letter.mjs");
  const now = Date.parse("2026-12-11");
  const news = [
    { title: "Example Maison apre un flagship a Milano", source: "FashionUnited", date: "2026-12-02" },
    { title: "Best dressed at the gala", source: "Mag", date: "2026-12-10" },
    { title: "Example Maison opens in Paris", source: "WWD", date: "2026-06-01" },
  ];
  assert.equal(pickCompanyNews(news, now).source, "FashionUnited");
  const r = prepareCoverLetter({ job, cv, name: "Giulia Prova", news, now });
  // Said naturally: no article titles, sources or parentheses (user request).
  assert.match(r.text, /Example Maison sta aprendo nuovi spazi e ho visto che cercate una persona per il ruolo di Merchandising Intern/);
  assert.doesNotMatch(r.text, /«|\(|FashionUnited/);
  assert.ok(r.evidence.some((e) => /Notizia su/.test(e.origin)));
});

test("two CVs give two different letters, quoting the person's own Italian words", () => {
  const it = { parsed_profile: { profile_confirmed_by_user: true,
    experience: [{ role: "Merchandising Intern", company: "Brand accessori", bullets: ["Analisi sell-out settimanale", "Gestito i riassortimenti dei negozi"] }],
    education: [{ degree: "Laurea in Economia e Management della Moda", school: "Università di Milano" }],
    tools: ["Excel avanzato"], languages: ["Italiano madrelingua", "Inglese fluente"] } };
  const withReq = { ...job, description: job.description + " Excel avanzato e inglese fluente sono richiesti." };
  const a = prepareCoverLetter({ job: withReq, cv, name: "Giulia Prova" }).text;
  const b = prepareCoverLetter({ job: withReq, cv: it, name: "Sara Rossi" }).text;
  assert.notEqual(a.replace("Giulia Prova", ""), b.replace("Sara Rossi", ""));
  assert.match(b, /Ho conseguito la laurea in Economia e Management della Moda presso l’Università di Milano\./);
  assert.match(b, /ho seguito l’analisi sell-out settimanale e ho gestito i riassortimenti dei negozi\./);
  assert.match(b, /Uso Excel a livello avanzato e parlo inglese fluente, come richiesto nell’annuncio\./);
  assert.doesNotMatch(b, /\(|\)|madrelingua/);
  // Gender-neutral wording.
  assert.doesNotMatch(a + b, /\b(portata|laureata|abituata|stata|interessata)\b/);
});

test("prompt rules: header from the CV, the CV's own numbers, under 300 words, no placeholders", () => {
  const withHeader = { parsed_profile: { ...cv.parsed_profile, raw_text: "Giulia Prova\nMilano · giulia@example.com · +39 333 123 4567\nESPERIENZE",
    experience: [{ ...cv.parsed_profile.experience[0], evidence: [...cv.parsed_profile.experience[0].evidence, "Gestito 120 ordini della campagna vendite"] }] } };
  const now = Date.parse("2026-12-15T10:00:00Z");
  const r = prepareCoverLetter({ job: { ...job, city: "Milano" }, cv: withHeader, name: "Giulia Prova", now, availability: "Posso iniziare da subito." });
  assert.match(r.text, /^Giulia Prova\ngiulia@example\.com · \+39 333 123 4567 · Milano\n\nMilano, 15 dicembre 2026\nAlla cortese attenzione del team di Example Maison/);
  assert.match(r.text, /In numeri: ho gestito 120 ordini della campagna vendite\./);
  assert.match(r.text, /Possiamo parlarne in un colloquio quando vi è più comodo\./);
  assert.doesNotMatch(r.text, BANNED);
  assert.doesNotMatch(r.text, /\[|\]|XXX|segnaposto/);
  assert.ok(r.text.split(/\s+/).length < 300);
  assert.equal(r.file, "Lettera di presentazione Example Maison Prova.docx");
  // Missing details are left out, never invented: only the account email here.
  assert.deepEqual(cvContacts("Giulia Prova\nESPERIENZE", "a@b.it"), { email: "a@b.it", phone: "", city: "" });
  assert.equal(italianDate(now), "15 dicembre 2026");
  // A long CV is cut below 300 words.
  const long = { parsed_profile: { ...withHeader.parsed_profile, education: [{ program: "Fashion Management ".repeat(60), school: "Example School" }] } };
  assert.ok(prepareCoverLetter({ job, cv: long, name: "Giulia Prova", now }).text.split(/\s+/).length <= 300);
});

test("the Word file has the chosen layout", async () => {
  const { letterDocumentXml, letterDocx } = await import("../docx-letter.mjs");
  const x = letterDocumentXml("Giulia Prova\ngiulia@example.com\n\nGentile team di X & Y,\n\nTesto.", "Giulia Prova");
  assert.match(x, /<w:b\/><w:sz w:val="32"\/>.*Giulia Prova/);
  assert.match(x, /<w:sz w:val="20"\/>.*giulia@example\.com/);
  assert.match(x, /X &amp; Y/);
  assert.match(x, /w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/);
  assert.match(x, /w:after="120" w:line="276"/);
  assert.doesNotMatch(x, /w:jc w:val="both"|<w:tbl|<w:numPr|w:headerReference/);
  const bytes = letterDocx("A\n\nB", "A");
  assert.equal(bytes[0], 0x50); assert.equal(bytes[1], 0x4b); // ZIP
});
