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
