// Run: node --test src/lib/gm-eyes-calc.test.mjs
// The AI Manager's eyes on the rest of the business: what it says about each source, which three things come first, and the week's
// review. A source that was not read is never spoken of.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const E = await jiti.import("./gm-eyes-calc.ts");

const NOW = Date.UTC(2026, 11, 25, 5, 0), TODAY = "2026-12-25", DAY = 86_400_000;
const ago = (d) => new Date(NOW - d * DAY).toISOString();
const NONE = { today: TODAY, now: NOW, expenses: null, purchases: null, jobs: null, orders: null, tickets: null, followups: null, webOrders: null, bookings: null, google: null, posts: null, accounts: null, work: null, days: [],
  advice: 0, untouched: 0, oldOwed: 0, oldBills: 0, goalsBehind: [], fileMust: null, papersLate: 0 };
const EMPTY = { ...NONE, expenses: [], purchases: [], jobs: [], orders: [], tickets: [], followups: [], webOrders: [], bookings: [], posts: [], work: [] };
const keys = (l) => l.map((x) => x.key);

test("nothing read: nothing said, nothing asked, no review", () => {
  const e = E.eyesOf(NONE);
  assert.deepEqual(e, { three: [], seen: [], calm: [], week: null });
});

test("read and quiet: it says what it looked at, and that nothing waits", () => {
  const e = E.eyesOf(EMPTY);
  assert.deepEqual(e.seen, []);
  assert.deepEqual(e.three, []);
  assert.ok(e.calm.length >= 6);
});

test("expenses: this month to date against last month to the same date, and the category that rose", () => {
  const r = { ...NONE, expenses: [{ day: "2026-12-03", category: "power", amount_paise: 900000 }, { day: "2026-12-10", category: "tea", amount_paise: 50000 }, { day: "2026-11-05", category: "power", amount_paise: 400000 }, { day: "2026-11-28", category: "rent", amount_paise: 2000000 }] };
  const s = E.lookAround(r).seen[0];
  assert.equal(s.key, "expenses");
  assert.equal(s.level, "watch");
  assert.match(s.lines[0].en, /This month so far ₹9,500; last month by this date ₹4,000 \(\+138%\)/);   // the rent of the 28th is after this date
  assert.match(s.lines[1].en, /electricity: ₹4,000 → ₹9,000/);
});

test("repairs: late ones need action, ready ones that wait are money waiting", () => {
  let s = E.lookAround({ ...NONE, jobs: [{ status: "repairing", due_date: "2026-12-20", updated_at: ago(1) }, { status: "ready", due_date: "2026-12-10", updated_at: ago(5) }, { status: "received", due_date: null, updated_at: ago(0) }] }).seen[0];
  assert.equal(s.level, "act");
  assert.match(s.lines[0].en, /2 in work, 1 ready/);
  assert.match(s.lines[1].en, /1 is past the promised date/);    // a ready one is not "late"
  assert.match(s.lines[2].en, /ready for over 3 days/);
  s = E.lookAround({ ...NONE, jobs: [{ status: "ready", due_date: null, updated_at: ago(1) }] }).seen[0];
  assert.equal(s.level, "ok");
});

test("the three: the heaviest first, three at most, each with its reason and where to go", () => {
  const r = { ...EMPTY, webOrders: [{ value_paise: 250000, created_at: ago(1) }], tickets: [{ day: "2026-12-20", urgent: true, created_at: ago(6) }], advice: 2, untouched: 4, oldOwed: 18000, oldBills: 3,
    followups: [{ due_at: ago(3) }], goalsBehind: [{ title: "Sale", perDay: "₹12,000", daysLeft: 6 }], papersLate: 1, fileMust: 2 };
  const e = E.eyesOf(r);
  assert.deepEqual(keys(e.three), ["weborders", "complaints", "advice"]);
  for (const t of e.three) { assert.ok(t.en && t.hi && t.whyEn && t.whyHi && t.href, t.key); }
  assert.match(e.three[0].en, /Answer 1 website order/);
  assert.match(e.three[1].whyEn, /past the fix-by date/);
  // Take the first three away and the next ones come up, in order.
  const next = E.eyesOf({ ...r, webOrders: [], tickets: [], advice: 0 });
  assert.deepEqual(keys(next.three), ["papers", "untouched", "followups"]);
  const last = E.eyesOf({ ...EMPTY, fileMust: 2 });
  assert.deepEqual(keys(last.three), ["file"]);
});

test("Google and posting: a login that ran out is said first; unanswered reviews only when known", () => {
  let e = E.eyesOf({ ...NONE, google: { status: "reconnect", rating: 4.5, reviews: 20, unanswered: 3 }, accounts: { any: true, reconnect: false }, posts: [] });
  assert.equal(e.seen[0].key, "google");
  assert.equal(e.seen[0].level, "act");
  assert.equal(e.three[0].key, "google");
  assert.match(e.seen.find((s) => s.key === "posting").lines[0].en, /Nothing was posted in the last 7 days/);
  e = E.eyesOf({ ...NONE, google: { status: "ok", rating: 4.5, reviews: 20, unanswered: null }, accounts: { any: true, reconnect: false }, posts: [{ status: "ok", created_at: ago(1) }, { status: "error", created_at: ago(2) }, { status: "ok", created_at: ago(9) }] });
  assert.deepEqual(e.seen.find((s) => s.key === "google").lines.map((l) => l.en), ["Rating 4.5 from 20 reviews."]);
  assert.match(e.seen.find((s) => s.key === "posting").lines[0].en, /1 post went out in the last 7 days, 1 did not go/);
  // No account connected: posting is not spoken of at all.
  assert.ok(!keys(E.eyesOf({ ...NONE, accounts: { any: false, reconnect: false }, posts: [] }).seen).includes("posting"));
});

test("the week: the last seven full days against the seven before; today is not counted; a short record is said", () => {
  const days = [];
  for (let i = 14; i >= 0; i -= 1) days.push({ day: new Date(NOW - i * DAY).toISOString().slice(0, 10), sale: i <= 7 ? 1000 : 500, orders: 1, profit: 0, leads: i <= 7 ? 2 : 4 });
  const w = E.weekReview({ ...NONE, days, expenses: [{ day: "2026-12-20", category: "tea", amount_paise: 70000 }, { day: "2026-12-12", category: "tea", amount_paise: 30000 }] });
  assert.equal(w.from, "2026-12-18"); assert.equal(w.to, "2026-12-24"); assert.equal(w.short, false);
  const row = (k) => w.rows.find((x) => x.key === k);
  assert.deepEqual([row("sale").a, row("sale").b], [7000, 3500]);
  assert.deepEqual([row("leads").a, row("leads").b], [14, 28]);
  assert.deepEqual([row("expenses").a, row("expenses").b, row("expenses").lowGood], [700, 300, true]);
  assert.equal(row("profit"), undefined);                       // nothing either week: the row is not shown
  assert.equal(E.weekReview({ ...NONE, days: days.slice(8) }).short, true);
  assert.equal(E.change(150, 100), 50); assert.equal(E.change(5, 0), null);
});

test("for the AI that answers: only what was seen, in words", () => {
  const f = E.eyesFactsOf(E.eyesOf({ ...EMPTY, advice: 1, followups: [{ due_at: ago(1) }] }));
  assert.match(f.most_important_today[0], /advice waits for your yes or no/);
  assert.match(f.around_the_business.followups, /1 follow-up is past its time/);
  assert.equal(f.last_7_days_vs_the_7_before, undefined);
});
