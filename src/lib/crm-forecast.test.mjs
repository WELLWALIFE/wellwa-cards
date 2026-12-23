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
