import test from "node:test";
import assert from "node:assert/strict";
import { brandOf, moveOf, cityOf, leadFromNews, leadsFromNews } from "./outreach-auto.mjs";

const now = Date.parse("2026-12-14T12:00:00Z");
test("real headlines from the Fashion News", () => {
  const a = leadFromNews({ title: "Brave Kid inaugura a Milano il primo flagship store", url: "https://fashionunited.it/x", published_at: "2026-12-09T08:00:00Z" }, now);
  assert.equal(a.brand, "Brave Kid"); assert.deepEqual(a.cities, ["Milano"]); assert.equal(a.signals[0].type, "first_permanent_store");
  assert.match(a.why_now, /^Brave Kid ha aperto il suo primo negozio a Milano/);
  const b = leadFromNews({ title: "Balzac Paris makes UK retail debut with flagship in London’s Marylebone", url: "https://www.theindustry.fashion/y", published_at: "2026-12-11" }, now);
  assert.equal(b.brand, "Balzac Paris"); assert.ok(b.cities.includes("Londra"));
  const c = leadFromNews({ title: "ViBi Venezia apre a Roma; per il marchio è la terza boutique monomarca in Italia", url: "https://fashionunited.it/z", published_at: "2026-12-04" }, now);
  assert.equal(c.brand, "ViBi Venezia"); assert.ok(c.cities.includes("Roma"));
});
test("big groups, no city, old news and vague headlines are skipped", () => {
  assert.equal(leadFromNews({ title: "Louis Vuitton opens LV The Place in Hong Kong", url: "https://wwd.com/a", published_at: "2026-12-10" }, now), null);
  assert.equal(leadFromNews({ title: "Small Label opens its first store", url: "https://wwd.com/b", published_at: "2026-12-10" }, now), null);
  assert.equal(leadFromNews({ title: "Brave Kid inaugura a Milano il primo flagship store", url: "https://x.it/c", published_at: "2026-09-01" }, now), null);
  assert.equal(leadFromNews({ title: "Il nuovo vantaggio competitivo del wholesale a Milano", url: "https://x.it/d", published_at: "2026-12-10" }, now), null);
  assert.equal(brandOf("The new wholesale advantage: better data"), "");
});
test("helpers and merge", () => {
  assert.equal(moveOf("Jacquemus apre un pop-up a Shanghai"), "pop_up");
  assert.deepEqual(cityOf("Opens in Paris and Milan"), ["Milano", "Parigi"]);
  const l = leadsFromNews([
    { title: "Brave Kid inaugura a Milano il primo flagship store", url: "https://fashionunited.it/x", published_at: "2026-12-09" },
    { title: "Brave Kid Opens First Flagship in Milan", url: "https://wwd.com/x", published_at: "2026-12-09" },
  ], now);
  assert.equal(l.length, 1); assert.equal(l[0].signals.length, 2);
});

test("noise found on the first real run is filtered", () => {
  const d = "2026-12-09", u = "https://x.com/a";
  assert.equal(leadFromNews({ title: "Sustainable fashion label Omnes opens first permanent store on London's Carnaby Street", url: u, published_at: d }, now).brand, "Omnes");
  for (const t of ["Kylie Jenner's Khy opens pop-up in Los Angeles", "Zalando Visionary award lands in Milan", "Arcus Real Estate apre a Roma", "Loro Piana opens in Tokyo", "TAG Heuer opens flagship in Tokyo", "New Balance opens London flagship", "Britain’s Oldest Luxury House opens in Paris"])
    assert.equal(leadFromNews({ title: t, url: u, published_at: d }, now), null, t);
});

test("chains, a car brand and a group house found on 15/12 are not brands to contact", async () => {
  const { isBigBrand } = await import("./outreach-auto.mjs");
  for (const b of ["Superdry & Co", "Ferrari Style", "Vhernier", "Dune London", "TFG London", "Palace Skateboards", "Wed2b", "Positive Retail"]) assert.ok(isBigBrand(b), b);
  for (const b of ["Pierre-Louis Mascia", "Brave Kid", "Mithridate"]) assert.ok(!isBigBrand(b), b);
});
