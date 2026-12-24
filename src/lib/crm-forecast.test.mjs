// Run: node --test src/lib/crm-forecast.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const F = await jiti.import("./crm-forecast.ts");

test("the pipeline weighed by stage: value, else budget, times the stage's chance", () => {
  assert.equal(F.likelyPaise([{ status: "interested", value_paise: 100000 }, { status: "visit_done", value_paise: 0, budget_paise: 200000 }, { status: "new", value_paise: 900000 }, { status: "follow_up", value_paise: null, budget_paise: null }]), 30000 + 150000);
  assert.equal(F.likelyPaise([]), 0);
});
test("a campaign becomes one short tag", () => {
  assert.equal(F.campaignTag("Diwali Offer 2026!"), "ad:diwali-offer-2026"); assert.equal(F.campaignTag(""), ""); assert.equal(F.campaignTag("???"), "");
  assert.ok(F.campaignTag("x".repeat(80)).length <= 24);
});
test("a month as a Monday-first grid, and things counted by India day", () => {
  const g = F.monthGrid("2026-12");   // 1 Dec 2026 is a Tuesday
  assert.equal(g.length, 1 + 31); assert.equal(g[0], null); assert.equal(g[1], "2026-12-01"); assert.equal(g.at(-1), "2026-12-31");
  assert.equal(F.monthGrid("2027-02").filter(Boolean).length, 28); assert.deepEqual(F.monthGrid("x"), []);
  assert.deepEqual(F.countByDay(["2026-12-23T20:00:00Z", "2026-12-24T03:00:00Z", "bad"]), { "2026-12-24": 2 });
});
test("a quotation's answer on the link: the newest line counts, only for that quotation, and only while it is open", () => {
  const yes = F.quoteAnswerText("Q-2026-0007", true), no = F.quoteAnswerText("Q-2026-0007", false);
  assert.equal(F.quoteAnswerOf([no, yes], "Q-2026-0007"), "no"); assert.equal(F.quoteAnswerOf([yes], "Q-2026-0008"), ""); assert.equal(F.quoteAnswerOf([], "Q-1"), "");
  assert.equal(F.quoteOpen({ status: "sent", valid_till: "2026-12-24" }, "2026-12-24"), true); assert.equal(F.quoteOpen({ status: "sent", valid_till: "2026-12-23" }, "2026-12-24"), false);
  assert.equal(F.quoteOpen({ status: "accepted", valid_till: null }, "2026-12-24"), false); assert.equal(F.quoteOpen({ status: "draft", valid_till: null }, "2026-12-24"), true);
});
test("the owner's own stage names: only known stages, short, and the app's name when none is given", () => {
  assert.deepEqual(F.cleanStageNames({ new: "  Naya   grahak ", lost: "", nope: "x", visit_fixed: "y".repeat(40) }), { new: "Naya grahak", visit_fixed: "y".repeat(18) });
  assert.deepEqual(F.cleanStageNames(null), {});
  F.setStageNames({ interested: "Pakka" }); assert.equal(F.stageName("interested", "Interested"), "Pakka"); assert.equal(F.stageName("lost", "Lost"), "Lost");
  F.setStageNames({}); assert.equal(F.stageName("interested", "Interested"), "Interested");
});
test("deals to close this month: only this month's days count, weighted by stage, and late ones are counted", () => {
  const rows = [{ status: "visit_fixed", value_paise: 100000, close_on: "2026-12-28" }, { status: "interested", budget_paise: 50000, close_on: "2026-12-10" }, { status: "follow_up", value_paise: 70000, close_on: "2027-01-05" }, { status: "interested", value_paise: 9000, close_on: null }];
  assert.deepEqual(F.closingThisMonth(rows, "2026-12", "2026-12-24"), { paise: 150000, likely_paise: 60000 + 15000, deals: 2, late: 1 });
  assert.deepEqual(F.closingThisMonth([], "2026-12", "2026-12-24"), { paise: 0, likely_paise: 0, deals: 0, late: 0 });
});
test("stage rules: only known stages, empty ones dropped, days kept in 0..60; the message fills the name and the shop", () => {
  assert.deepEqual(F.cleanStageRules({ visit_fixed: { text: " See you! ", task: "", days: 99 }, lost: { text: "", task: "" }, nope: { text: "x" }, contacted: { task: " Send  the catalogue ", days: 2 } }), { contacted: { text: "", task: "Send the catalogue", days: 2 }, visit_fixed: { text: "See you!", task: "", days: 60 } });
  assert.equal(F.fillRule("Namaste {name} ji, {business} se.", { name: "Ravi Kumar", business: "Om Mobiles" }), "Namaste Ravi ji, Om Mobiles se.");
  assert.equal(F.fillRule("Namaste {name} , thanks", { name: "" }), "Namaste, thanks");
});
test("lead sharing rules: the first rule that fits wins; a rule needs a source or a city and a real person", () => {
  const a = "11111111-1111-1111-1111-111111111111", b = "22222222-2222-2222-2222-222222222222";
  const rules = F.cleanAssignRules([{ source: " IndiaMART ", city: "", agent: a }, { source: "", city: "Jaipur", agent: b }, { source: "", city: "", agent: a }, { source: "x", city: "", agent: "nobody" }]);
  assert.deepEqual(rules, [{ source: "indiamart", city: "", agent: a }, { source: "", city: "Jaipur", agent: b }]);
  assert.equal(F.assignFor(rules, { source: "IndiaMART lead", city: "Jaipur" }), a); assert.equal(F.assignFor(rules, { source: "website", city: " jaipur " }), b); assert.equal(F.assignFor(rules, { source: "website", city: "Delhi" }), "");
});
