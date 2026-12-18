// Run: node --test src/lib/crm-followup.test.mjs
// CRM automatic follow-up (Part 4, 18 Dec 2026): the pure rules — who may start, what stops it, the IST window, the 24-hour
// Cloud window, due times, retries, the settings cleaner and the fill-ins.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const f = await jiti.import("./crm-followup.ts");

const H = 3600_000;
const ist = (s) => Date.parse(`${s}+05:30`);
const lead = (o = {}) => ({ status: "new", opted_out: false, tags: [], phone: "+919876543210", ...o });

test("start: only after they wrote first or a call connected — never a cold number", () => {
  assert.equal(f.startReason({ lead: lead(), hasInbound: false, connectedCall: false, bridgeFollows: false }), null);
  assert.equal(f.startReason({ lead: lead(), hasInbound: true, connectedCall: false, bridgeFollows: false }), "inbound");
  assert.equal(f.startReason({ lead: lead(), hasInbound: false, connectedCall: true, bridgeFollows: false }), "call");
  assert.equal(f.startReason({ lead: lead(), hasInbound: true, connectedCall: true, bridgeFollows: false }), "inbound");
});

test("start: with the bridge AI following people up, anyone who ever wrote in is never started (no double messages)", () => {
  assert.equal(f.startReason({ lead: lead(), hasInbound: true, connectedCall: false, bridgeFollows: true }), null);
  assert.equal(f.startReason({ lead: lead(), hasInbound: true, connectedCall: true, bridgeFollows: true }), null);
  assert.equal(f.startReason({ lead: lead(), hasInbound: false, anyInbound: true, connectedCall: true, bridgeFollows: true }), null);
  assert.equal(f.startReason({ lead: lead(), hasInbound: false, anyInbound: false, connectedCall: true, bridgeFollows: true }), "call");
  assert.equal(f.startReason({ lead: lead(), hasInbound: true, connectedCall: true, bridgeFollows: false, lastInStop: true }), null);
});

test("start: never for opted out, not interested, personal, blocked, won, lost or a hidden number", () => {
  const go = (l, blocked = false) => f.startReason({ lead: l, blocked, hasInbound: true, connectedCall: true, bridgeFollows: false });
  assert.equal(go(lead({ opted_out: true })), null);
  assert.equal(go(lead({ tags: ["not-interested"] })), null);
  assert.equal(go(lead({ tags: ["personal"] })), null);
  assert.equal(go(lead({ tags: ["personal", "not-personal"] })), "inbound");
  assert.equal(go(lead(), true), null);
  for (const status of ["converted", "won", "lost"]) assert.equal(go(lead({ status })), null);
  assert.equal(go(lead({ phone: "" })), null);
  assert.equal(f.blockReason(lead({ status: "won" })), "converted");
  assert.equal(f.blockReason(lead({ opted_out: true })), "opted_out");
  assert.equal(f.blockReason(lead()), null);
  assert.ok(f.CONNECTED_OUTCOMES.includes("connected") && !f.CONNECTED_OUTCOMES.includes("no_answer"));
});

test("a reply after a send stops it; before the first send it only moves the start", () => {
  const startedAt = "2026-12-18T05:00:00.000Z";
  assert.equal(f.replyEffect({ lastInAt: "2026-12-19T06:00:00.000Z", startedAt, lastSentAt: "2026-12-19T05:00:00.000Z" }), "stop");
  assert.equal(f.replyEffect({ lastInAt: "2026-12-19T04:00:00.000Z", startedAt, lastSentAt: "2026-12-19T05:00:00.000Z" }), null);
  assert.equal(f.replyEffect({ lastInAt: "2026-12-18T06:00:00.000Z", startedAt, lastSentAt: null }), "rebase");
  assert.equal(f.replyEffect({ lastInAt: "2026-12-18T04:00:00.000Z", startedAt, lastSentAt: null }), null);
  assert.equal(f.replyEffect({ lastInAt: null, startedAt, lastSentAt: null }), null);
});

test("IST window: 10:00 to 19:00 only, and times outside move to the next 10:00", () => {
  assert.equal(f.inSendWindow(ist("2026-12-18T09:59:00")), false);
  assert.equal(f.inSendWindow(ist("2026-12-18T10:00:00")), true);
  assert.equal(f.inSendWindow(ist("2026-12-18T18:59:00")), true);
  assert.equal(f.inSendWindow(ist("2026-12-18T19:00:00")), false);
  assert.equal(f.intoWindow(ist("2026-12-18T07:30:00")), ist("2026-12-18T10:00:00"));
  assert.equal(f.intoWindow(ist("2026-12-18T21:15:00")), ist("2026-12-19T10:00:00"));
  assert.equal(f.intoWindow(ist("2026-12-18T23:59:00")), ist("2026-12-19T10:00:00"));
  assert.equal(f.intoWindow(ist("2026-12-18T12:34:00")), ist("2026-12-18T12:34:00"));
  assert.equal(f.istDay(ist("2026-12-19T01:00:00")), "2026-12-19");
  assert.equal(f.istDayStart(ist("2026-12-19T15:00:00")), ist("2026-12-19T00:00:00"));
});

test("due time: day N after the start, in the window, never within 20 hours of the last send", () => {
  const start = ist("2026-12-18T14:00:00");
  assert.equal(f.dueAt(start, 1), ist("2026-12-19T14:00:00"));
  assert.equal(f.dueAt(ist("2026-12-18T20:00:00"), 1), ist("2026-12-20T10:00:00"));
  // The start was days ago (picked up late): step 2 still waits 20 h after step 1 went.
  const sent = ist("2026-12-22T11:00:00");
  assert.equal(f.dueAt(start, 3, sent), ist("2026-12-23T10:00:00"));
});

test("Cloud API: free text only within 24 hours of their last message", () => {
  const now = ist("2026-12-19T12:00:00");
  assert.equal(f.cloudWindowOpen(new Date(now - 2 * H).toISOString(), now), true);
  assert.equal(f.cloudWindowOpen(now - 23 * H, now), true);
  assert.equal(f.cloudWindowOpen(now - 24 * H, now), false);
  assert.equal(f.cloudWindowOpen(now - 23 * H - 55 * 60_000, now), false);   // the 10-minute margin
  assert.equal(f.cloudWindowOpen(null, now), false);
});

test("after a step: the next one is due, and the end is marked", () => {
  const steps = [{ day: 1, text: "a" }, { day: 3, text: "b" }];
  const start = ist("2026-12-18T12:00:00"), now = ist("2026-12-19T12:00:00");
  assert.deepEqual(f.afterStep({ step: 0, steps, startedAt: start, now }), { step: 1, next_at: new Date(ist("2026-12-21T12:00:00")).toISOString(), done: false });
  assert.deepEqual(f.afterStep({ step: 1, steps, startedAt: start, now }), { step: 2, next_at: null, done: true });
});

test("a failed send is retried once, then the step is skipped", () => {
  const steps = [{ day: 1, text: "a" }, { day: 3, text: "b" }];
  const start = ist("2026-12-18T12:00:00"), now = ist("2026-12-19T12:00:00");
  const a = f.afterFailure({ fails: 0, step: 0, steps, startedAt: start, now });
  assert.equal(a.retry, true); assert.equal(a.step, 0); assert.equal(a.fails, 1);
  assert.equal(a.next_at, new Date(now + 15 * 60_000).toISOString());
  const b = f.afterFailure({ fails: 1, step: 0, steps, startedAt: start, now });
  assert.equal(b.retry, false); assert.equal(b.step, 1); assert.equal(b.fails, 0); assert.equal(b.done, false);
  const c = f.afterFailure({ fails: 1, step: 1, steps, startedAt: start, now });
  assert.equal(c.done, true); assert.equal(c.next_at, null);
  // A retry asked for at 18:55 IST waits for the next morning.
  assert.equal(f.afterFailure({ fails: 0, step: 0, steps, startedAt: start, now: ist("2026-12-19T18:55:00") }).next_at, new Date(ist("2026-12-20T10:00:00")).toISOString());
});

test("per-owner budget: 5 a run, 60 a day", () => {
  assert.equal(f.sendBudget(0), 5);
  assert.equal(f.sendBudget(57), 3);
  assert.equal(f.sendBudget(60), 0);
  assert.equal(f.sendBudget(99), 0);
});

test("settings: off by default, at most 5 steps, days 1–60 rising, empty texts dropped", () => {
  assert.deepEqual(f.cleanFollowup(undefined), { on: false, steps: [] });
  assert.deepEqual(f.cleanFollowup({ on: "yes" }), { on: false, steps: [] });
  const c = f.cleanFollowup({ on: true, steps: [{ day: 1, text: " hi " }, { day: 1, text: "same day" }, { day: 0, text: "x" }, { day: 3, text: "" }, { day: 4, text: "b" }, { day: 61, text: "late" }, { day: 5, text: "c" }, { day: 6, text: "d" }, { day: 7, text: "e" }, { day: 8, text: "f" }] });
  assert.equal(c.on, true);
  assert.deepEqual(c.steps.map((s) => s.day), [1, 4, 5, 6, 7]);
  assert.equal(c.steps[0].text, "hi");
  assert.equal(f.DEFAULT_FOLLOWUP.on, false);
});

test("defaults: four steps on days 1, 3, 7, 14; the last says STOP; sales ones carry the Google check link", () => {
  for (const kind of ["sales", "shop"]) for (const hi of [true, false]) {
    const s = f.defaultSteps(kind, hi);
    assert.deepEqual(s.map((x) => x.day), [1, 3, 7, 14]);
    assert.match(s[3].text, /STOP/);
    assert.deepEqual(f.cleanFollowup({ steps: s }).steps, s);
  }
  assert.match(f.defaultSteps("sales", false)[0].text, /\{checklink\}/);
  assert.doesNotMatch(f.defaultSteps("shop", false).map((x) => x.text).join(" "), /\{checklink\}|\{price\}/);
  assert.deepEqual(f.stepsOf({ steps: [] }, "shop", false), f.defaultSteps("shop", false));
  assert.deepEqual(f.stepsOf({ steps: [{ day: 2, text: "own" }] }, "shop", false), [{ day: 2, text: "own" }]);
});

test("fill-ins: first name, the business, links; no name drops 'ji' cleanly", () => {
  const v = { business: "Raj Sweets", site: "https://raj.in", checklink: "https://x/c?l=1", price: "₹2,999" };
  assert.equal(f.fillFollowup("Hi {name}, see {site} — {business}", { ...v, name: "Amit Kumar" }), "Hi Amit, see https://raj.in — Raj Sweets");
  assert.equal(f.fillFollowup("Hi {name}, see {site}", { ...v, name: "" }), "Hi, see https://raj.in");
  assert.equal(f.fillFollowup("नमस्ते {name} जी 🙏", { name: "" }), "नमस्ते 🙏");
  assert.equal(f.fillFollowup("नमस्ते {name} जी 🙏", { name: "सुरेश" }), "नमस्ते सुरेश जी 🙏");
  assert.equal(f.fillFollowup("Namaste {name} ji, {checklink} {price}", { ...v, name: "" }), "Namaste, https://x/c?l=1 ₹2,999");
  assert.equal(f.fillFollowup("{NAME} {Business}", { ...v, name: "Ravi" }), "Ravi Raj Sweets");
});

test("STOP: English, Hinglish and Hindi, the whole message only", () => {
  for (const s of ["STOP", "stop.", " Stop! ", "unsubscribe", "band karo", "Band kar do 🙏", "mat bhejo", "message mat bhejo", "बंद करो", "बंद", "मत भेजो", "मैसेज मत भेजो।", "dont message", "don't message"]) assert.ok(f.isStopText(s), s);
  for (const s of ["stop by the shop tomorrow?", "price batao", "band baaja", "kab band hota hai shop?", "", null]) assert.ok(!f.isStopText(s), String(s));
});

test("incoming messages: STOP wins, the bridge AI takes over, a reply stops, an early message moves the start", () => {
  const startedAt = "2026-12-18T05:00:00.000Z", sent = "2026-12-19T05:00:00.000Z";
  const m = (at, text = "hi") => ({ at, text });
  const v = (inbound, o = {}) => f.inboundVerdict({ inbound, startedAt, lastSentAt: null, bridgeFollows: false, ...o });
  assert.equal(v([]), null);
  assert.equal(v([m("2026-12-17T05:00:00.000Z")]), null);
  assert.equal(v([m("2026-12-17T05:00:00.000Z", "band karo")]), "opted_out");      // the last word before the start was STOP
  assert.equal(v([m("2026-12-19T06:00:00.000Z", "STOP")], { lastSentAt: sent }), "opted_out");
  assert.equal(v([m("2026-12-19T06:00:00.000Z", "ok")], { lastSentAt: sent }), "stop");
  assert.equal(v([m("2026-12-18T06:00:00.000Z")]), "rebase");
  assert.equal(v([m("2026-12-18T06:00:00.000Z")], { bridgeFollows: true }), "bridge_ai");
  assert.equal(v([m("2026-12-18T06:00:00.000Z", "मत भेजो")], { bridgeFollows: true }), "opted_out");
  assert.equal(v([m("2026-12-19T04:00:00.000Z")], { lastSentAt: sent }), null);   // before our last send: already seen
});

test("Cloud API: the first step goes ~20 h after their last message, inside the 24-hour window and 10:00–19:00 IST", () => {
  // Wrote at 15:00 → 11:00 next day (not day-1 15:00, which would be past 24 h).
  const at = ist("2026-12-18T15:00:00");
  assert.equal(f.firstDue({ startedAt: at, day: 1, cloud: true, lastInAt: at }), ist("2026-12-19T11:00:00"));
  // Wrote at 08:00 → +20 h is 04:00 (night); 10:00 would be 26 h later: no in-window moment → the usual day offset.
  const early = ist("2026-12-18T08:00:00");
  assert.equal(f.firstDue({ startedAt: early, day: 1, cloud: true, lastInAt: early }), ist("2026-12-19T10:00:00"));   // (becomes a task at send time)
  // Wrote at 13:00 → +20 h = 09:00 (before hours) → 10:00 is 21 h later, still inside 23.5 h.
  const noon = ist("2026-12-18T13:00:00");
  assert.equal(f.firstDue({ startedAt: noon, day: 1, cloud: true, lastInAt: noon }), ist("2026-12-19T10:00:00"));
  // Not Cloud: just the day offset.
  assert.equal(f.firstDue({ startedAt: at, day: 1, cloud: false, lastInAt: at }), ist("2026-12-19T15:00:00"));
  // Started by a call with no message: the day offset.
  assert.equal(f.firstDue({ startedAt: at, day: 1, cloud: true, lastInAt: null }), ist("2026-12-19T15:00:00"));
  // The result is always inside the window and inside 24 h of the message when it moved.
  const d = f.firstDue({ startedAt: at, day: 1, cloud: true, lastInAt: at });
  assert.ok(f.inSendWindow(d) && f.cloudWindowOpen(at, d));
});

test("fill-ins: a line whose link or price came out empty is dropped whole", () => {
  const t = "Hi {name},\nSee our work here: {site}\nJust {price} a year.\nThanks — {business}";
  assert.equal(f.fillFollowup(t, { name: "Amit", business: "Raj Sweets", site: "", price: "" }), "Hi Amit,\nThanks — Raj Sweets");
  assert.equal(f.fillFollowup(t, { name: "Amit", business: "Raj Sweets", site: "https://raj.in", price: "₹2,999" }), "Hi Amit,\nSee our work here: https://raj.in\nJust ₹2,999 a year.\nThanks — Raj Sweets");
  assert.equal(f.fillFollowup("👉 {checklink}\nbye", { checklink: " " }), "bye");
});
