// Run: node --test src/lib/gm-learn-calc.test.mjs
// What the AI Manager has learned: the health score from what it could read, what the records show after its advice, the nearby
// businesses over the weeks. Nothing read → nothing said.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const L = await jiti.import("./gm-learn-calc.ts");

const NOW = Date.UTC(2026, 11, 25, 6, 0), DAY = 86_400_000;
const ago = (d) => new Date(NOW - d * DAY).toISOString();
const NONE = { now: NOW, seen: [], read: [], file: null, proposals: null, commands: null, checks: null };
const seen = (key, level) => ({ key, level, en: key, hi: key, lines: [{ en: `${key} line`, hi: `${key} line` }], href: "/" });
const ALL = ["expenses", "suppliers", "weborders", "complaints", "followups", "bookings", "repairs", "orders", "work", "google", "posting"];

test("nothing read: no score, no result, no rivals", () => {
  assert.deepEqual(L.learnOf(NONE), { health: null, trend: null, earned: null, rivals: null });
  assert.deepEqual(L.learnFactsOf(L.learnOf(NONE)), {});
});

test("health: all quiet is 100; each thing that needs action costs its part; a part that was not read is not counted", () => {
  let h = L.healthOf({ ...NONE, read: ALL, file: { known: 27, total: 27 } });
  assert.deepEqual([h.score, h.band, h.parts.length, h.pulls.length], [100, "good", 5, 0]);
  h = L.healthOf({ ...NONE, read: ALL, file: { known: 9, total: 27 }, seen: [seen("weborders", "act"), seen("complaints", "act"), seen("followups", "watch"), seen("expenses", "watch"), seen("google", "ok")] });
  const got = Object.fromEntries(h.parts.map((p) => [p.key, p.got]));
  assert.deepEqual(got, { money: 16, customers: 0, work: 20, presence: 20, records: 7 });
  assert.deepEqual([h.score, h.band], [63, "fair"]);
  assert.match(h.pulls[0].en, /^weborders: weborders line/);                 // what needs action comes first
  assert.match(h.pulls[h.pulls.length - 1].en, /knows 9 of 27 things/);
  // Only two parts could be read: no score is given.
  assert.equal(L.healthOf({ ...NONE, read: ["expenses", "google"] }), null);
  h = L.healthOf({ ...NONE, read: ["expenses", "google", "work"], seen: [seen("complaints", "act")] });   // complaints were not read here: they cost nothing
  assert.deepEqual([h.score, h.parts.length], [100, 3]);
});

test("what became of it: the last 30 days counted; a yes that was measured is shown as before and after, never as a cause", () => {
  const p = (kind, status, d, base, outcome, data = { name: "Kaju Katli", units: 4, was: 10, pct: 60 }) => ({ kind, data, status, base, outcome, created_at: ago(d), decided_at: ago(d) });
  const e = L.earnedOf({ ...NONE, proposals: [p("item_fall", "done", 20, { metric: "item_units", value: 4 }, { value: 9 }), p("leads_down", "done", 50, { metric: "leads_week", value: 12 }, { value: 7 }, { a: 12, b: 20, pct: 40 }), p("item_out", "rejected", 5, null, null), p("item_out", "expired", 6, null, null), p("item_out", "done", 3, { metric: "item_units", value: 5 }, {})],
    commands: [{ status: "done", created_at: ago(2) }, { status: "done", created_at: ago(40) }, { status: "refused", created_at: ago(1) }] });
  assert.deepEqual([e.advice, e.yes, e.no, e.lapsed, e.told, e.up, e.down], [4, 2, 1, 1, 1, 1, 1]);
  assert.equal(e.measured.length, 2);
  assert.match(e.measured[0].en, /4 sold in 30 days before, 9 after\.$/);
  assert.match(e.measured[1].en, /12 leads in a week before, 7 after\.$/);
  assert.equal(L.earnedOf({ ...NONE, proposals: [], commands: [] }), null);
});

test("rivals: the newest weekly report against the oldest, two weeks apart at least; only businesses in both", () => {
  const rep = (d, mine, rank, rivals) => ({ created_at: ago(d), report: { place: { rating: 4.5, reviews: mine }, rivals, local: { rank, total: 20 } } });
  const A = (reviews) => ({ id: "a", name: "Gupta Sweets", rating: 4.2, reviews }), B = (reviews) => ({ id: "b", name: "Sharma Sweets", rating: 4.7, reviews });
  let v = L.rivalsOf({ ...NONE, checks: [rep(1, 44, 4, [A(130), { id: "c", name: "New one", rating: 4, reviews: 9 }]), rep(15, 41, 6, [A(118)]), rep(29, 40, 6, [A(110), B(90)])] });
  assert.equal(v.days, 28);
  assert.deepEqual(v.you.map((y) => y.en), ["Your reviews: 40 → 44 (+4).", "Your rating: 4.5 → 4.5.", "Your place in the nearby list: 6 → 4 (up)."]);
  assert.deepEqual(v.others.map((o) => o.en), ["Gupta Sweets: reviews 110 → 130 (+20), rating 4.2."]);
  assert.match(v.lead.en, /Gupta Sweets gained 20 reviews in these 28 days; you gained 4/);
  v = L.rivalsOf({ ...NONE, checks: [rep(1, 70, 2, [A(112)]), rep(29, 40, 6, [A(110)])] });
  assert.match(v.lead.en, /You gained 30 reviews/);
  assert.equal(L.rivalsOf({ ...NONE, checks: [rep(1, 44, 4, [A(130)]), rep(8, 41, 6, [A(118)])] }), null);   // one week apart: too early
  assert.equal(L.rivalsOf({ ...NONE, checks: [rep(1, 44, 4, [])] }), null);
});

const dayAgo = (d) => new Date(NOW + 5.5 * 3600_000 - d * DAY).toISOString().slice(0, 10);
const FULL = { ...NONE, read: ALL, file: { known: 27, total: 27 } };

test("the score over the days: nothing to say on the first day; changes against a week and a month ago; a forecast only from enough days", () => {
  assert.equal(L.trendOf({ ...NONE }), null);                                  // no score, no trend
  assert.equal(L.trendOf({ ...FULL, history: [] }), null);                     // today only
  assert.equal(L.trendOf({ ...FULL, history: [{ day: dayAgo(0), score: 40 }] }), null);   // today's kept row is today, not a second day
  let t = L.trendOf({ ...FULL, history: [{ day: dayAgo(7), score: 90 }, { day: dayAgo(1), score: 96 }] });
  assert.deepEqual([t.days, t.week, t.month, t.ahead], [3, 10, null, null]);
  assert.equal(t.points[t.points.length - 1].score, 100);                      // today's point is today's score
  assert.match(t.say.en, /kept the score on 3 days/);
  // ten days, rising one point a day up to today's 100: the line points past 100 and is held at 100
  t = L.trendOf({ ...FULL, history: Array.from({ length: 12 }, (_, i) => ({ day: dayAgo(i + 1), score: 99 - i })) });
  assert.deepEqual([t.week, t.ahead], [7, 100]);
  assert.match(t.say.en, /held steady/);
  // falling two points a day
  const weak = { ...FULL, seen: [seen("weborders", "act"), seen("complaints", "act"), seen("followups", "act"), seen("expenses", "act"), seen("suppliers", "act")] };
  const now = L.healthOf(weak).score;
  t = L.trendOf({ ...weak, history: Array.from({ length: 12 }, (_, i) => ({ day: dayAgo(i + 1), score: Math.min(100, now + 2 * (i + 1)) })) });
  assert.equal(t.ahead, Math.max(0, now - 60));
  assert.match(t.say.en, /not a promise/);
  assert.equal(t.month, null);
  // junk and days older than 90 are left out; a month ago is found within five days
  t = L.trendOf({ ...FULL, history: [{ day: dayAgo(200), score: 10 }, { day: "x", score: 5 }, { day: dayAgo(33), score: 70 }, { day: dayAgo(3), score: Number.NaN }] });
  assert.deepEqual([t.days, t.week, t.month], [2, null, 30]);
  assert.match(JSON.stringify(L.learnFactsOf(L.learnOf({ ...FULL, history: [{ day: dayAgo(7), score: 90 }] }))), /\+10 against a week ago/);
});
