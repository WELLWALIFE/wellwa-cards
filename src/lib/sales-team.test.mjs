// Run: node --test src/lib/sales-team.test.mjs
// Sales team (owner, 18 Dec 2026): the pure helpers — mobiles, codes and links, incentive maths, month and range bounds, the funnel.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const s = await jiti.import("./sales-team.ts");

test("a mobile is cleaned to ten digits, anything else is refused", () => {
  assert.equal(s.tenDigits("+91 98765 43210"), "9876543210");
  assert.equal(s.tenDigits("09876543210"), "9876543210");
  assert.equal(s.tenDigits("919876543210"), "9876543210");
  assert.equal(s.tenDigits("12345"), "");
  assert.equal(s.tenDigits("5876543210"), "");
  assert.equal(s.tenDigits(null), "");
});

test("the mobile of a login address: only the app's own mobile logins", () => {
  assert.equal(s.mobileOfLogin("p919876543210@phone.neuraledge.me"), "9876543210");
  assert.equal(s.mobileOfLogin("P919876543210@PHONE.neuraledge.me"), "9876543210");
  assert.equal(s.mobileOfLogin("someone@gmail.com"), "");
  assert.equal(s.mobileOfLogin(undefined), "");
});

test("roles: a manager sees every lead, the others only their own", () => {
  assert.equal(s.crmRoleOf("manager"), "manager");
  assert.equal(s.crmRoleOf("telecaller"), "agent");
  assert.equal(s.crmRoleOf("sales_executive"), "agent");
  assert.ok(s.isSalesRole("telecaller"));
  assert.ok(!s.isSalesRole("agent"));
  assert.ok(!s.isSalesRole(undefined));
});

test("member code and links", () => {
  const code = s.newMemberCode(() => 0);
  assert.equal(code, "AAAAAAA");
  assert.match(s.newMemberCode(), /^[A-Z2-9]{7}$/);
  assert.equal(s.newMemberCode(() => 0.999999).length, 7);
  assert.equal(s.cleanMemberCode(" ab-12 cd "), "AB12CD");
  assert.equal(s.memberSignupLink("https://shubhora.com/", "JAIPUR1", "AB12CDE"), "https://shubhora.com/start?f=JAIPUR1&s=AB12CDE");
  assert.equal(s.memberSignupLink("https://shubhora.com", null, "AB12CDE"), "https://shubhora.com/start?s=AB12CDE");
  assert.equal(s.memberCrmLink("https://shubhora.com", "o-1"), "https://shubhora.com/poster/crm?team=o-1");
});

test("the invite words: a linked member logs in, a new one signs up with the same mobile", () => {
  const base = { name: "Ravi Kumar", team: "Jaipur", mobile: "9876543210", site: "https://shubhora.com", crmOwnerId: "o-1" };
  const linked = s.inviteText({ ...base, linked: true });
  assert.match(linked, /^Ravi, you are now in the Jaipur sales team/);
  assert.match(linked, /poster\/crm\?team=o-1/);
  assert.doesNotMatch(linked, /signup/);
  const waiting = s.inviteText({ ...base, linked: false });
  assert.match(waiting, /shubhora\.com\/signup/);
  assert.match(waiting, /9876543210/);
  assert.match(waiting, /I will confirm your account/);
});

test("incentives: cleaned, flat per sale or a percent of the sale without GST", () => {
  const inc = s.cleanIncentives({ telecaller: { type: "flat", value: 20000.4 }, sales_executive: { type: "pct", value: 150 }, manager: { type: "pct", value: -3 }, other: 1 });
  assert.deepEqual(inc.telecaller, { type: "flat", value: 20000 });
  assert.deepEqual(inc.sales_executive, { type: "pct", value: 100 });
  assert.deepEqual(inc.manager, { type: "flat", value: 0 });
  assert.deepEqual(s.cleanIncentives(null).telecaller, { type: "flat", value: 0 });
  assert.equal(s.incentiveFor({ type: "flat", value: 20000 }, 3, 999999), 60000);
  assert.equal(s.incentiveFor({ type: "pct", value: 5 }, 3, 254153), 12708);
  assert.equal(s.incentiveFor({ type: "flat", value: 0 }, 9, 100), 0);
});

test("sales per member: one payment seen in two tables is counted once, the first line wins", () => {
  const by = s.salesByMember([
    { memberId: "m1", ref: "pay_1", netPaise: 254153, at: "2026-12-02T10:00:00Z" },
    { memberId: "m2", ref: "pay_1", netPaise: 254153, at: "2026-12-02T10:00:01Z" },
    { memberId: "m1", ref: "pay_2", netPaise: 100000, at: "2026-12-03T10:00:00Z" },
    { memberId: "", ref: "pay_3", netPaise: 5, at: "2026-12-03T10:00:00Z" },
    { memberId: "m2", ref: "", netPaise: 50000, at: "2026-12-04T10:00:00Z" },
  ]);
  assert.deepEqual(by.get("m1"), { count: 2, netPaise: 354153 });
  assert.deepEqual(by.get("m2"), { count: 1, netPaise: 50000 });
  assert.equal(by.size, 2);
});

test("month bounds are India months", () => {
  const dec = s.monthBounds("2026-12");
  assert.equal(dec.ym, "2026-12");
  assert.equal(dec.start, "2026-11-30T18:30:00.000Z");
  assert.equal(dec.end, "2026-12-31T18:30:00.000Z");
  // 31 Dec 2026, 20:00 UTC is already 1 Jan in India.
  assert.equal(s.monthBounds(null, new Date("2026-12-31T20:00:00Z")).ym, "2027-01");
  assert.equal(s.monthBounds("2026-13", new Date("2026-12-18T06:00:00Z")).ym, "2026-12");
});

test("ranges: today, 7 days, this month (India time)", () => {
  const now = new Date("2026-12-18T06:00:00Z");   // 11:30 am IST
  assert.deepEqual(s.rangeStart("today", now), { range: "today", since: "2026-12-17T18:30:00.000Z" });
  assert.deepEqual(s.rangeStart("week", now), { range: "week", since: "2026-12-11T18:30:00.000Z" });
  assert.deepEqual(s.rangeStart("month", now), { range: "month", since: "2026-11-30T18:30:00.000Z" });
  assert.equal(s.rangeStart("anything", now).range, "today");
});

test("funnel: each lead counts for every step it has reached", () => {
  const f = s.funnelOf([
    { status: "new" },
    { status: "new", called: true },
    { status: "contacted" },
    { status: "visit_fixed" },
    { status: "visit_done" },
    { status: "converted" },                       // sold on the phone: no visit invented
    { status: "won", visitFixed: true, visitDone: true },
    { status: "lost", visitFixed: true },
    { status: "lost" },
  ]);
  assert.deepEqual(f, { leads: 9, called: 8, visit_fixed: 4, visit_done: 2, paid: 2 });
  assert.deepEqual(s.funnelOf([]), s.emptyFunnel());
});

test("visits are read from the stage-change lines, so a lead that went on to Won keeps its visit", () => {
  const ev = [
    { lead_id: "a", text: "Stage → visit fixed" },
    { lead_id: "a", text: "Stage → visit done" },
    { lead_id: "a", text: "Stage → converted" },
    { lead_id: "b", text: "Stage → visit_fixed" },
    { lead_id: "c", text: "Stage → visit done" },          // straight to done: it was fixed too
    { lead_id: "d", text: "Stage → interested" },
    { lead_id: "e", text: "🚶 Visit · 18 Dec" },            // a task line, not a stage change
    { lead_id: null, text: "Stage → visit fixed" },
  ];
  const m = s.visitMarks(ev);
  assert.deepEqual([...m.fixed].sort(), ["a", "b", "c"]);
  assert.deepEqual([...m.done].sort(), ["a", "c"]);
  // visit fixed → visit done → converted counts once in every step.
  const f = s.funnelOf([{ status: "converted", visitFixed: m.fixed.has("a"), visitDone: m.done.has("a") }]);
  assert.deepEqual(f, { leads: 1, called: 1, visit_fixed: 1, visit_done: 1, paid: 1 });
});
