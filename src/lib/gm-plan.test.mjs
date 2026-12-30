import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import path from "node:path";
const here = path.dirname(fileURLToPath(import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { "@": path.resolve(here, "..") } });
const P = await jiti.import("./gm-plan.ts");

const facts = { year_sale: 5_000_000, best: "Water ionizer", sources: "WhatsApp, old customers", busy: [10, 11], slow: [7], budget: 10_000, note: "" };

test("the plan begins this month, or the next when under a week is left", () => {
  assert.equal(P.planStart("2026-12-30"), "2027-01-01");
  assert.equal(P.planStart("2026-12-25"), "2026-12-01");
  assert.equal(P.planStart("2027-02-23"), "2027-03-01");
  assert.equal(P.planStart("2027-02-22"), "2027-02-01");
});

test("twelve months add up to the year to the rupee, quarters are their three months, a strong month gets more", () => {
  for (const year of [5_000_000, 999_999, 61_234, 1200]) {
    const s = P.spans("2027-01-01", year, [10, 11], [7]);
    assert.equal(s.months.length, 12);
    assert.equal(s.months.reduce((a, m) => a + m.target, 0), year);
    assert.equal(s.quarters.reduce((a, q) => a + q.target, 0), year);
    assert.equal(s.year.from, "2027-01-01"); assert.equal(s.year.to, "2027-12-31");
    for (let i = 1; i < 12; i += 1) assert.ok(s.months[i].from > s.months[i - 1].to);
  }
  const s = P.spans("2027-01-01", 5_000_000, [10], [7]);
  assert.ok(s.months[9].target > s.months[4].target && s.months[4].target > s.months[6].target);
  assert.equal(s.months[1].to, "2027-02-28");
  assert.deepEqual([s.quarters[0].from, s.quarters[0].to], ["2027-01-01", "2027-03-31"]);
});

test("a plan that begins mid-year runs twelve months over the year's end", () => {
  const s = P.spans("2027-06-01", 1_200_000, [], []);
  assert.equal(s.year.to, "2028-05-31");
  assert.equal(s.months[8].to, "2028-02-29");
});

test("\"you decide\": the year comes from the record, and only when there is enough of it", () => {
  assert.equal(P.suggestYear(null), null);
  assert.equal(P.suggestYear({ days: 10, sale: 90000, leads: 3 }), null);
  assert.equal(P.suggestYear({ days: 60, sale: 0, leads: 3 }), null);
  const y = P.suggestYear({ days: 60, sale: 600_000, leads: 30 });
  assert.equal(y, 4_380_000);
  assert.equal(P.leadsMonth({ days: 60, sale: 1, leads: 30 }), 18);
  assert.equal(P.leadsMonth({ days: 60, sale: 1, leads: 0 }), 0);
});

const plan = (day = "2026-12-30") => { const start = P.planStart(day), s = P.spans(start, 5_000_000, facts.busy, facts.slow); return { made: day, start, ...s, leads_month: 18, basis: "owner", words: P.plainWords(true) }; };

test("the goals wanted: year, this quarter, this month and the month's leads; before the start, the first ones", () => {
  const w = P.goalsWanted(plan(), "2026-12-30");
  assert.equal(w.length, 4);
  assert.deepEqual(w.map((g) => g.from_day), ["2027-01-01", "2027-01-01", "2027-01-01", "2027-01-01"]);
  assert.ok(w.every((g) => P.isPlanGoal(g)));
  const later = P.goalsWanted(plan(), "2027-05-10");
  assert.deepEqual(later.map((g) => g.from_day), ["2027-01-01", "2027-04-01", "2027-05-01", "2027-05-01"]);
  assert.equal(P.goalsWanted(plan(), "2028-01-01").length, 0);
});

test("goal changes: nothing when they stand, the month rolls over, the owner's own goals are never touched", () => {
  const want = P.goalsWanted(plan(), "2027-01-05"), have = want.map((w, i) => ({ id: `g${i}`, ...w }));
  const own = { id: "mine", kind: "sale", title: "Diwali sale", target: 100, from_day: "2027-01-01", to_day: "2027-01-31" };
  assert.deepEqual(P.goalChanges([...have, own], want), { add: [], drop: [] });
  const feb = P.goalChanges([...have, own], P.goalsWanted(plan(), "2027-02-01"));
  assert.equal(feb.add.length, 2); assert.deepEqual(feb.drop.sort(), ["g2", "g3"]);
  assert.deepEqual(P.goalChanges([...have, own], []).drop.sort(), ["g0", "g1", "g2", "g3"]);
});

test("the AI's words: a line with a figure of its own, a rupee sign or a per cent is dropped", () => {
  const known = "sale of ₹5000000 last 60 days 600000";
  const w = P.cleanPlanWords({ year: ["Sell more ionizers to old customers.", "Reach ₹75,00,000 by Diwali."], quarter: ["Grow 20% each month."], month: ["Call 250 customers.", "Finish the product photos."], daily: ["Answer every enquiry.", "Bill every sale."], weekly: [], watch: [], first: "Bill today." }, known);
  assert.deepEqual(w.year, ["Sell more ionizers to old customers."]);
  assert.deepEqual(w.quarter, []);
  assert.deepEqual(w.month, ["Finish the product photos."]);
  assert.equal(P.wordsEnough(w), false);
  assert.equal(P.wordsEnough(P.plainWords(false)), true);
});

test("questions: only as many as may still be asked, none twice", () => {
  const asked = [{ q: "Who does the selling?", a: "Me" }];
  assert.deepEqual(P.cleanQuestions({ questions: ["Who does the selling?", "How many people work with you?", "ok?", "Do customers come back?"] }, asked, 1), ["How many people work with you?"]);
  assert.deepEqual(P.cleanQuestions(null, [], 3), []);
});

test("the kept state: a broken plan is left out, facts are made safe, pending never passes the limit", () => {
  assert.deepEqual(P.cleanState(null), P.EMPTY);
  const s = P.cleanState({ facts: { year_sale: "50,00,000", busy: [10, 11, 13, "x"], slow: [10, 7], budget: -5, best: " a\nb " }, asked: [{ q: "q?", a: "" }], pending: ["What stops more sales today?"], plan: { made: "2026-12-30" } });
  assert.equal(s.facts.year_sale, 5_000_000); assert.deepEqual(s.facts.busy, [10, 11]); assert.deepEqual(s.facts.slow, [7]); assert.equal(s.facts.budget, 0); assert.equal(s.facts.best, "a b");
  assert.equal(s.asked.length, 0); assert.equal(s.pending.length, 1); assert.equal(s.plan, null);
  const whole = P.cleanState(JSON.parse(JSON.stringify({ facts, asked: [], pending: [], plan: plan() })));
  assert.equal(whole.plan.months.length, 12); assert.equal(whole.plan.year.target, 5_000_000);
});

test("for the manager's answers: no plan says how to make one; a plan gives this month's target", () => {
  assert.equal(P.planForAnswers(P.EMPTY, "2027-01-05").plan.made, false);
  const a = P.planForAnswers({ ...P.EMPTY, plan: plan() }, "2027-02-10").plan;
  assert.equal(a.this_month.from, "2027-02-01"); assert.equal(a.this_month.new_leads_target, 18);
  assert.ok(P.planForAnswers({ ...P.EMPTY, plan: plan() }, "2028-03-01").plan.over);
});

test("festivals: only those in the span, in order; the month before; the review line holds the record's figures", () => {
  const all = [{ date: "2027-03-04", en: "Holi", hi: "होली" }, { date: "2027-01-14", en: "Makar Sankranti", hi: "मकर संक्रांति" }, { date: "2027-11-01", en: "Diwali", hi: "दीपावली" }];
  assert.deepEqual(P.festivalsIn(all, "2027-01-01", "2027-03-31").map((x) => x.en), ["Makar Sankranti", "Holi"]);
  assert.equal(P.monthBefore(plan(), "2027-01-20"), null);
  assert.equal(P.monthBefore(plan(), "2027-02-01").from, "2027-01-01");
  assert.equal(P.monthBefore(plan(), "2028-02-01"), null);
  const r = P.reviewOf({ from: "2027-01-01", to: "2027-01-31", target: 400000 }, 250000.4);
  assert.deepEqual([r.pct, r.reached, r.short], [63, false, 150000]);
  assert.match(P.reviewLine(r, true), /₹4,00,000.*₹2,50,000.*₹1,50,000 कम/);
  assert.match(P.reviewLine(P.reviewOf({ from: "a", to: "b", target: 100 }, 120), false), /target reached/);
});
test("Monday's message: the week's and the day's work, a festival in the next two weeks; nothing once the year is over", () => {
  const all = [{ date: "2027-01-14", en: "Makar Sankranti", hi: "मकर संक्रांति" }, { date: "2027-03-04", en: "Holi", hi: "होली" }];
  const t = P.weekText(plan(), "2027-01-04", all);
  assert.match(t, /इस हफ़्ते की योजना/); assert.match(t, /मकर संक्रांति \(14\/01\)/); assert.ok(!t.includes("होली"));
  assert.equal(P.weekText(plan(), "2028-02-01", all), "");
});
test("ticks: today's only, and a tick can be taken back", () => {
  const a = P.withDone([], "Bill every sale", true, "2027-01-05");
  assert.deepEqual(P.doneToday(a, "2027-01-05"), ["Bill every sale"]);
  assert.deepEqual(P.doneToday(a, "2027-01-06"), []);
  assert.deepEqual(P.doneToday(P.withDone(["x", "y"], "x", false, "d"), "d"), ["y"]);
  assert.deepEqual(P.doneToday("not json", "d"), []);
});

test("a short month changes the plan: shared over the coming months, no month raised by more than a quarter, the rest off the year, once only", () => {
  const p = plan(), jan = p.months[0];
  const same = P.rebalance(p, jan, jan.target + 5);
  assert.deepEqual(same.months, p.months); assert.deepEqual(same.settled, [jan.from]); assert.equal(same.changes, undefined);
  const r = P.rebalance(p, jan, jan.target - 110_000);
  assert.equal(r.year.target, p.year.target); assert.equal(r.months[0].target, jan.target);
  assert.equal(r.months.slice(1).reduce((a, m) => a + m.target, 0), p.months.slice(1).reduce((a, m) => a + m.target, 0) + 110_000);
  assert.equal(r.quarters.reduce((a, q) => a + q.target, 0), r.months.reduce((a, m) => a + m.target, 0));
  assert.deepEqual(r.changes.at(-1), { month: jan.from, short: 110_000, spread: 110_000, lowered: 0 });
  assert.deepEqual(P.rebalance(r, jan, 0), r);
  // The second-last month fell short by all of it: only December can take a quarter more, the rest comes off the year.
  const nov = p.months[10], dec = p.months[11], late = P.rebalance(p, nov, 0);
  assert.equal(late.months[11].target, dec.target + Math.floor(dec.target * 0.25));
  assert.equal(late.year.target, p.year.target - (nov.target - Math.floor(dec.target * 0.25)));
  assert.match(P.changeLine(late.changes.at(-1), true), /योजना बदली/); assert.equal(P.changeLine(undefined, true), "");
});
test("new month: the work lines are due again, and not once they are written for it", () => {
  const p = { ...plan(), month_for: "2027-01-01", quarter_for: "2027-01-01" };
  assert.equal(P.wordsDue(p, "2027-01-20"), null);
  assert.equal(P.wordsDue(p, "2027-02-02").month.from, "2027-02-01"); assert.equal(P.wordsDue(p, "2027-02-02").quarter, null);
  assert.equal(P.wordsDue(p, "2027-04-02").quarter.from, "2027-04-01");
  assert.equal(P.wordsDue({ ...p, month_for: "2027-02-01" }, "2027-02-02"), null);
  assert.equal(P.wordsDue(p, "2028-04-02"), null);
});
test("the talk: the next question is the first not put and not answered; what was heard is laid over the facts and said back", () => {
  assert.equal(P.nextKey(P.BLANK, []), "year_sale");
  assert.equal(P.nextKey(P.BLANK, ["year_sale"]), "best");
  assert.equal(P.nextKey({ ...P.BLANK, year_sale: 5, best: "x", sources: "y" }, []), "busy");
  assert.equal(P.nextKey(P.BLANK, [...P.CHAT_KEYS]), "");
  const m = P.mergeHeard({ ...P.BLANK, best: "Ionizer" }, { year_sale: 5000000, best: "", busy: [10, 11], slow: [11, 7], budget: null, skip: false, answer: " two people " });
  assert.equal(m.facts.year_sale, 5000000); assert.equal(m.facts.best, "Ionizer"); assert.deepEqual(m.facts.slow, [7]); assert.equal(m.answer, "two people"); assert.equal(m.skip, false);
  assert.match(P.heardLine(P.BLANK, m.facts, true), /₹50,00,000/);
  assert.equal(P.heardLine(m.facts, m.facts, true), "");
  assert.equal(P.mergeHeard(P.BLANK, "junk").facts.year_sale, 0);
  assert.ok(P.chatQuestion("year_sale", true, 1766000).includes("₹17,66,000"));
  assert.ok(P.wantsNew("नई योजना बनाओ")); assert.ok(!P.wantsNew("मेरी योजना क्या है"));
  const kept = P.cleanState({ chat: { on: "best", seen: ["year_sale"], ai: false } });
  assert.deepEqual(kept.chat, { on: "best", seen: ["year_sale"], ai: false });
  assert.match(P.planSaid(plan(), "2027-01-05", true), /साल का लक्ष्य: ₹50,00,000/);
});

test("the talk: an answer that cannot be read is asked for once more, then left; 'make my plan' is no answer", () => {
  assert.deepEqual(P.seenAfter([], "best", P.BLANK, false), ["best?"]);
  assert.equal(P.nextKey(P.BLANK, ["year_sale", "best?"]), "best");
  assert.deepEqual(P.seenAfter(["best?"], "best", P.BLANK, false), ["best?", "best"]);
  assert.deepEqual(P.seenAfter([], "best", { ...P.BLANK, best: "Ionizer" }, false), ["best"]);
  assert.deepEqual(P.seenAfter([], "budget", P.BLANK, true), ["budget"]);
  assert.deepEqual(P.seenAfter(["best"], "q", P.BLANK, false), ["best"]);
  assert.ok(P.asksPlan("mera plan banao")); assert.ok(P.asksPlan("योजना बनाओ")); assert.ok(!P.asksPlan("do log hain dukaan par"));
});
