import test from "node:test";
import assert from "node:assert/strict";
import { renderOutreachCards } from "../outreach-intelligence.js";

test("brand cards have «Ignora», except brands already contacted", () => {
  const leads = [{ key: "a", brand: "Brand A" }, { key: "b", brand: "Brand B" }];
  const html = renderOutreachCards(leads, { b: { status: "applied" } });
  assert.match(html, /data-outreach-ignore="a"/);
  assert.doesNotMatch(html, /data-outreach-ignore="b"/);
  assert.match(html, /Contattato/);
});

test("a brand brought back from «ignorati» without an email is not «In preparazione»", () => {
  const html = renderOutreachCards([{ key: "a", brand: "Brand A" }], { a: { status: "preparing", email_body: "" } });
  assert.doesNotMatch(html, /In preparazione/);
  assert.match(renderOutreachCards([{ key: "a", brand: "Brand A" }], { a: { status: "preparing", email_body: "Buongiorno" } }), /In preparazione/);
});
