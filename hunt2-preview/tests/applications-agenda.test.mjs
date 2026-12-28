import test from "node:test";
import assert from "node:assert/strict";
import { stageOf, suggestedFollowUp, appliedPayload, agendaItems, calendarEvents, nextAgendaAction, monthGrid, icsFor } from "../applications-agenda.mjs";

test("stages and the 12-day follow-up", () => {
  assert.equal(stageOf({ status: "rejected" }), "closed");
  assert.equal(stageOf({ status: "interview" }), "interview");
  const f = new Date(suggestedFollowUp("2026-12-01T09:00:00"));
  assert.equal(f.getDate(), 13); assert.equal(f.getHours(), 10);
  const p = appliedPayload("2026-12-01T09:00:00.000Z", { note: "x" });
  assert.equal(p.status, "applied");
  assert.equal(p.metadata.next_action_kind, "follow_up");
  assert.equal(p.metadata.note, "x");
  assert.equal(p.metadata.history.length, 1);
});

test("agenda: dated next steps in order, overdue flagged, closed ignored", () => {
  const now = Date.parse("2026-12-11T12:00:00Z");
  const items = agendaItems([
    { id: 1, status: "applied", next_action_at: "2026-12-15T10:00:00Z", metadata: { next_action_kind: "follow_up" } },
    { id: 2, status: "interview", next_action_at: "2026-12-09T10:00:00Z", metadata: { next_action_kind: "interview" } },
    { id: 3, status: "rejected", next_action_at: "2026-12-12T10:00:00Z" },
    { id: 4, status: "applied" },
  ], now);
  assert.deepEqual(items.map((i) => i.app.id), [2, 1]);
  assert.equal(items[0].overdue, true);
  assert.equal(items[1].soon, true);
});

test("month grid starts on Monday and places events on their day", () => {
  const events = calendarEvents([{ status: "applied", applied_at: "2026-12-03T09:00:00", next_action_at: "2026-12-15T10:00:00" }]);
  const weeks = monthGrid(2026, 11, events);
  assert.equal(weeks[0][0].key, "2026-11-30"); // 1 December 2026 is a Tuesday
  const all = weeks.flat();
  assert.equal(all.find((d) => d.key === "2026-12-03").events[0].kind, "sent");
  assert.equal(all.find((d) => d.key === "2026-12-15").events.length, 1);
  assert.ok(weeks.length >= 5 && weeks.length <= 6);
});

test("calendar file for the phone", () => {
  const ics = icsFor({ title: "Sollecito: Prada, Merchandising Intern", at: "2026-12-15T09:00:00.000Z", description: "Scrivi, al recruiter", url: "https://example.org" }, "2026-12-11T00:00:00.000Z");
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART:20261215T090000Z/);
  assert.match(ics, /DTEND:20261215T093000Z/);
  assert.match(ics, /SUMMARY:Sollecito: Prada\\, Merchandising Intern/);
  assert.match(ics, /BEGIN:VALARM/);
});

test("«Cosa è successo?» offers the right ready answers at each step", async () => {
  const { quickChoices, manualApplication } = await import("../applications-agenda.mjs");
  const now = Date.parse("2026-12-12T10:00:00Z");
  const sent = { status: "applied", applied_at: "2026-12-01T09:00:00Z", metadata: {} };
  assert.deepEqual(quickChoices(sent, now).map((c) => c.outcome || c.do), ["first_interview", "rejected", "message"]);
  const future = { status: "interview", metadata: { step: "first_interview", step_at: "2026-12-15T10:00:00Z" } };
  assert.equal(quickChoices(future, now)[0].do, "ics");
  const past = { status: "interview", metadata: { step: "first_interview", step_at: "2026-12-11T10:00:00Z" } };
  assert.deepEqual(quickChoices(past, now).map((c) => c.kind || c.outcome), ["thank_you", "second_interview", "offer", "rejected"]);
  assert.deepEqual(quickChoices({ status: "offer", metadata: { step: "offer" } }, now).map((c) => c.outcome), ["accepted", "declined"]);
  assert.deepEqual(quickChoices({ status: "rejected", metadata: { step: "outcome", outcome: "rejected" } }, now), []);
  // Labels are gender-neutral.
  assert.doesNotMatch(JSON.stringify([sent, future, past].map((a) => quickChoices(a, now))), /candidata|chiamata|stata/);
  const m = manualApplication({ brand: " Valentino ", role: "Merchandising Intern", appliedDay: "2026-12-02" }, "2026-12-12T10:00:00Z");
  assert.equal(m.row.status, "applied");
  assert.equal(m.row.job_id, null);
  assert.equal(m.row.metadata.brand, "Valentino");
  assert.equal(m.row.metadata.user_selected, true);
  assert.ok(Date.parse(m.row.next_action_at) > Date.parse(m.row.applied_at));
  assert.ok(manualApplication({ brand: "", role: "x" }).error);
});

test("calendar exports escape separators, backslashes and embedded newlines", () => {
  const result=icsFor({
    title:"Colloquio; Milano, Sales \\ Buying",
    at:"2026-12-28T10:00:00.000Z",
    description:"Prima riga; dettagli,\nSeconda riga",
    url:"https://example.org/?next=a;b"
  },"2026-12-27T12:00:00Z");
  assert.ok(result.includes("SUMMARY:Colloquio\\; Milano\\, Sales \\\\ Buying"));
  assert.ok(result.includes("DESCRIPTION:Prima riga\\; dettagli\\,\\nSeconda riga"));
  assert.ok(result.includes("URL:https://example.org/?next=a\\;b"));
  assert.equal((result.match(/\r\nBEGIN:VEVENT\r\n/g)||[]).length,1);
});

test("interview with only metadata.step_at appears in agenda and month calendar",()=>{
 const app={id:"int-only",status:"interview",applied_at:"2026-12-10T10:00:00Z",next_action_at:null,metadata:{step:"second_interview",step_at:"2026-12-30T14:00:00Z"}};
 const items=agendaItems([app],Date.parse("2026-12-28T09:00:00Z"));
 assert.equal(items.length,1);
 assert.equal(items[0].at,app.metadata.step_at);
 assert.equal(items[0].kind,"interview");
 const dates=calendarEvents([app]);
 assert.deepEqual(dates.map(x=>x.kind),["sent","interview"]);
 assert.equal(nextAgendaAction(app)?.at,app.metadata.step_at);
 const events=monthGrid(2026,11,dates).flat().find(x=>x.key==="2026-12-30").events;
 assert.equal(events.length,1);
 assert.equal(events[0].kind,"interview");
});
test("explicit action date takes precedence; completed or closed interviews never resurface",()=>{
 const step="2026-12-30T14:00:00Z";
 const app={id:"int",status:"interview",next_action_at:"2027-01-06T10:00:00Z",metadata:{step:"first_interview",step_at:step,next_action_kind:"follow_up"}};
 assert.equal(nextAgendaAction(app)?.kind,"follow_up");
 assert.equal(nextAgendaAction(app)?.at,app.next_action_at);
 const done={...app,next_action_at:null,metadata:{...app.metadata,history:[{at:"2026-12-30T15:00:00Z",done:"interview"}]}};
 assert.equal(nextAgendaAction(done),null);
 assert.equal(agendaItems([done]).length,0);
 assert.equal(calendarEvents([done]).length,0);
 assert.equal(nextAgendaAction({...app,status:"closed"}),null);
 const bad={...app,next_action_at:"not-a-date",metadata:{...app.metadata,step_at:"also-not-a-date"}};
 assert.equal(nextAgendaAction(bad),null);
});

test("manual applications reject impossible, malformed and future dates without changing data",async()=>{
  const {manualApplication}=await import("../applications-agenda.mjs");
  const now="2026-12-28T15:00:00Z";
  const base={brand:"Valentino",role:"Merchandising Intern"};
  for(const appliedDay of ["2026-02-30","2026-13-01","2026-12-32","not-a-day","2026-12-29","2027-01-01"]){
    const result=manualApplication({...base,appliedDay},now);
    assert.ok(result.error,appliedDay+" must fail");
    assert.equal(result.row,undefined);
  }
  const leap=manualApplication({...base,appliedDay:"2024-02-29"},now);
  assert.equal(leap.error,undefined);
  assert.equal(new Date(leap.row.applied_at).getFullYear(),2024);
  const today=manualApplication({...base,appliedDay:"2026-12-28"},now);
  assert.equal(today.error,undefined);
  assert.equal(today.row.status,"applied");
  const noDate=manualApplication(base,now);
  assert.equal(noDate.row.applied_at,now);
});
