import test from "node:test";
import assert from "node:assert/strict";
import { thankYouMessage, followUpAfterApplication, followUpAfterInterview, mailtoLink } from "../agenda-messages.mjs";
import { stepOf, statusForStep, visibleInAgenda, suggestedMessage } from "../applications-agenda.mjs";

test("real selection path and what the agenda shows", () => {
  assert.equal(stepOf({ status: "interview", metadata: { step: "second_interview" } }), "second_interview");
  assert.equal(statusForStep("assessment"), "interview");
  assert.equal(statusForStep("outcome", "rejected"), "rejected");
  assert.equal(visibleInAgenda({ status: "preparing", metadata: {} }), false);
  assert.equal(visibleInAgenda({ status: "preparing", metadata: { user_selected: true } }), true);
  assert.equal(visibleInAgenda({ status: "applied" }), true);
});

test("the right message at the right moment", () => {
  const now = Date.parse("2026-12-11T18:00:00Z");
  assert.equal(suggestedMessage({ status: "interview", metadata: { step: "first_interview", step_at: "2026-12-11T09:00:00Z" } }, now), "thank_you");
  assert.equal(suggestedMessage({ status: "interview", metadata: { step: "first_interview", step_at: "2026-12-11T09:00:00Z", thanked: true } }, now), null);
  assert.equal(suggestedMessage({ status: "interview", metadata: { step: "first_interview", step_at: "2026-12-03T09:00:00Z" } }, now), "follow_up_interview");
  assert.equal(suggestedMessage({ status: "applied", applied_at: "2026-11-25T09:00:00Z" }, now), "follow_up_application");
  assert.equal(suggestedMessage({ status: "applied", applied_at: "2026-12-08T09:00:00Z" }, now), null);
});

test("messages are natural, neutral and only use agenda data", () => {
  const t = thankYouMessage({ role: "Merchandising Intern", company: "Gucci", interviewAt: "2026-12-01T09:00:00Z", contact: "dott.ssa Rossi", name: "Giulia Prova" });
  assert.match(t.body, /^Gentile dott\.ssa Rossi,/);
  assert.match(t.body, /primo colloquio per il ruolo di Merchandising Intern/);
  assert.match(t.body, /Giulia Prova$/);
  for (const m of [t, followUpAfterApplication({ role: "R", company: "C", appliedAt: "2026-11-25" }), followUpAfterInterview({ role: "R", company: "C" })]) {
    assert.doesNotMatch(m.body, /\(|\)|interessat[ao]\b|grat[ao]\b/);
  }
  assert.match(mailtoLink({ subject: "A b", body: "c" }), /^mailto:\?subject=A%20b&body=c$/);
});

test("diary of an application and the one thing to do now", async () => {
  const { timelineOf, nowStep } = await import("../applications-agenda.mjs");
  const app = { status: "interview", applied_at: "2026-12-02T09:00:00Z", metadata: { step: "first_interview", step_at: "2026-12-10T09:00:00Z", contact_name: "dott.ssa Rossi",
    history: [{ at: "2026-12-02T09:00:00Z", status: "applied" }, { at: "2026-12-05T09:00:00Z", sent: "follow_up_application" }, { at: "2026-12-06T09:00:00Z", step: "first_interview", step_at: "2026-12-10T09:00:00Z" }] } };
  assert.deepEqual(timelineOf(app).map((d) => d.label), ["Candidatura inviata", "Sollecito inviato", "Primo colloquio"]);
  const now = nowStep(app, Date.parse("2026-12-11T12:00:00Z"));
  assert.equal(now.kind, "thank_you");
  const thanked = { ...app, metadata: { ...app.metadata, thanked: true, history: [...app.metadata.history, { at: "2026-12-10T18:00:00Z", sent: "thank_you" }] } };
  assert.deepEqual(timelineOf(thanked).map((d) => d.label).slice(-1), ["Ringraziamento inviato"]);
  assert.match(nowStep(thanked, Date.parse("2026-12-11T12:00:00Z")).text, /^Aspetta l’esito\. Se non ti scrivono/);
  assert.equal(nowStep({ status: "applied", applied_at: "2026-11-20T09:00:00Z" }, Date.parse("2026-12-11")).kind, "follow_up_application");
});

test("thank-you text uses actual local calendar day, not a rolling 36-hour window", () => {
  const now=Date.parse("2026-12-28T09:00:00Z");
  const base={role:"Merchandising Intern",company:"Prada",step:"first_interview"};
  const today=thankYouMessage({...base,interviewAt:"2026-12-28T08:00:00Z"},now);
  assert.match(today.body,/dedicato oggi durante/);
  const yesterday=thankYouMessage({...base,interviewAt:"2026-12-27T18:00:00Z"},now);
  assert.match(yesterday.body,/dedicato il /);
  assert.doesNotMatch(yesterday.body,/dedicato oggi/);
  const future=thankYouMessage({...base,interviewAt:"2026-12-28T12:00:00Z"},now);
  assert.doesNotMatch(future.body,/dedicato oggi/);
  const missing=thankYouMessage({...base,interviewAt:"nonsensical"},now);
  assert.doesNotMatch(missing.body,/Invalid Date|oggi/);
});

test("a follow-up already sent is not suggested again until next reminder", () => {
  const now=Date.parse("2026-12-28T12:00:00Z");
  const sentAt="2026-12-28T09:00:00Z";
  const nextAt="2027-01-04T09:00:00Z";
  const applied={status:"applied",applied_at:"2026-12-01T09:00:00Z",
    next_action_at:nextAt,metadata:{history:[{at:sentAt,sent:"follow_up_application"}]}};
  assert.equal(suggestedMessage(applied,now),null);
  assert.equal(suggestedMessage(applied,Date.parse("2027-01-04T08:59:00Z")),null);
  assert.equal(suggestedMessage(applied,Date.parse(nextAt)),"follow_up_application");
  const interview={status:"interview",next_action_at:nextAt,
    metadata:{step:"first_interview",step_at:"2026-12-15T09:00:00Z",thanked:true,
      history:[{at:sentAt,sent:"follow_up_interview"}]}};
  assert.equal(suggestedMessage(interview,now),null);
  assert.equal(suggestedMessage(interview,Date.parse(nextAt)),"follow_up_interview");
  const legacy={...interview,next_action_at:null};
  assert.equal(suggestedMessage(legacy,now),null);
  assert.equal(suggestedMessage(legacy,now+7*86400000),"follow_up_interview");
  const justInterviewed={status:"interview",metadata:{step:"first_interview",step_at:"2026-12-28T09:00:00Z"}};
  assert.equal(suggestedMessage(justInterviewed,now),"thank_you");
});

test("persisted closed and rejected statuses win over stale interview metadata", async () => {
  const {quickChoices,nowStep,agendaItems,calendarEvents,nextAgendaAction}=await import("../applications-agenda.mjs");
  const now=Date.parse("2026-12-28T12:00:00Z");
  for (const status of ["closed","rejected"]) {
    const app={id:status,status,applied_at:"2026-12-01T09:00:00Z",next_action_at:"2026-12-29T09:00:00Z",
      metadata:{step:"second_interview",step_at:"2026-12-15T09:00:00Z",next_action_kind:"interview"}};
    assert.equal(stepOf(app),"outcome");
    assert.equal(suggestedMessage(app,now),null);
    assert.deepEqual(quickChoices(app,now),[]);
    assert.equal(nowStep(app,now).action,null);
    assert.equal(nextAgendaAction(app),null);
    assert.deepEqual(agendaItems([app],now),[]);
    assert.deepEqual(calendarEvents([app]).map(e=>e.kind),["sent"]);
  }
  assert.equal(stepOf({status:"interview",metadata:{step:"second_interview"}}),"second_interview");
  assert.equal(stepOf({status:"offer",metadata:{step:"offer"}}),"offer");
});
