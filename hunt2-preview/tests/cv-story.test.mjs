import test from "node:test";
import assert from "node:assert/strict";
import { withArticle, recordClauses, activitiesSentence, skillsSentence, studySentence, topicsIn } from "../cv-story.mjs";

test("Italian articles for CV phrases", () => {
  assert.equal(withArticle("analisi sell-out"), "l’analisi sell-out");
  assert.equal(withArticle("gestione ordini"), "la gestione ordini");
  assert.equal(withArticle("riassortimenti dei negozi"), "i riassortimenti dei negozi");
  assert.equal(withArticle("ordini wholesale"), "gli ordini wholesale");
  assert.equal(withArticle("stock dei negozi"), "lo stock dei negozi");
  assert.equal(withArticle("report settimanale"), "il report settimanale");
});

test("Italian bullets are quoted, English ones become Italian topics", () => {
  const it = recordClauses({ bullets: ["Analisi sell-out settimanale.", "Gestito i riassortimenti"] }, topicsIn("sell-out stock riassortimenti"));
  assert.equal(activitiesSentence(it.clauses), "ho seguito l’analisi sell-out settimanale e ho gestito i riassortimenti");
  const en = recordClauses({ evidence: ["Stock allocation and inventory management"] }, topicsIn("stock allocation"));
  assert.equal(activitiesSentence(en.clauses), "ho seguito la gestione dello stock e le allocazioni");
});

test("skills come only from the CV and, for a letter, only if the vacancy asks", () => {
  const p = { tools: ["Excel (advanced)", "Photoshop"], languages: ["English C1", "Italiano madrelingua"] };
  assert.equal(skillsSentence(p, "Advanced Excel and English required").text, "uso Excel a livello avanzato e parlo inglese a livello C1");
  assert.equal(skillsSentence(p, "Nothing").count, 0);
  assert.equal(skillsSentence({}, "").text, "");
  assert.equal(studySentence({ education: [{ program: "Master in Fashion Management", school: "Istituto Marangoni" }] }), "Ho conseguito il master in Fashion Management presso l’Istituto Marangoni");
});
