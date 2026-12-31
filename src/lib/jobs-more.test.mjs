// node --test src/lib/jobs-more.test.mjs — urgent and trial marks, how an advance was paid, the day report, piece-rate wages.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const M = await jiti.import("./jobs-more.ts");

test("payment mode: what was picked, else what the note says, else not said", () => {
  assert.equal(M.cleanMode("UPI"), "upi"); assert.equal(M.cleanMode(" bank "), "bank"); assert.equal(M.cleanMode("cheque"), ""); assert.equal(M.cleanMode(null), "");
  assert.equal(M.modeOf({ status: "card", note: "Cash" }), "card");            // the picked one wins
  assert.equal(M.modeOf({ status: "", note: "UPI" }), "upi");                  // an old line of the delivery box
  assert.equal(M.modeOf({ note: "Balance at delivery" }), "");
  assert.equal(M.modeOf({ note: "नकद मिला" }), "cash");
  assert.equal(M.modeOf({ status: "ready", note: "" }), "");                   // a step's key is never a mode
  assert.equal(M.modeLabel("cash", true), "नकद"); assert.equal(M.modeLabel("upi", false), "UPI"); assert.equal(M.modeLabel("x", false), "");
});

test("days and months in India time", () => {
  assert.deepEqual(M.dayRange("2026-12-31"), { start: "2026-12-30T18:30:00.000Z", end: "2026-12-31T18:30:00.000Z" });
  assert.deepEqual(M.monthRange("2026-12"), { start: "2026-11-30T18:30:00.000Z", end: "2026-12-31T18:30:00.000Z" });
  assert.deepEqual(M.monthRange("2027-02"), { start: "2027-01-31T18:30:00.000Z", end: "2027-02-28T18:30:00.000Z" });
  assert.equal(M.istDayOf("2026-12-30T19:00:00Z"), "2026-12-31");              // 00:30 at night in India is the next day
  assert.equal(M.dayPlus("2026-12-31", 1), "2027-01-01"); assert.equal(M.dayPlus("2027-03-01", -1), "2027-02-28");
  assert.ok(M.isDay("2026-12-31")); assert.ok(!M.isDay("31-12-2026")); assert.ok(M.isMonth("2026-01")); assert.ok(!M.isMonth("2026-13"));
});

test("urgent on top, the rest as it came; a closed job is never urgent; trial today", () => {
  const jobs = [
    { id: "a", status: "cutting" }, { id: "b", status: "stitching", urgent: true }, { id: "c", status: "delivered", urgent: true },
    { id: "d", status: "received", urgent: true }, { id: "e", status: "ready" },
  ];
  assert.deepEqual(M.urgentFirst(jobs).map((j) => j.id), ["b", "d", "a", "c", "e"]);
  assert.deepEqual(M.urgentFirst([{ id: "x", status: "ready" }, { id: "y", status: "ready" }]).map((j) => j.id), ["x", "y"]);   // no new field: nothing moves
  assert.ok(M.isTrialToday({ status: "stitching", trial_date: "2026-12-31" }, "2026-12-31"));
  assert.ok(!M.isTrialToday({ status: "stitching", trial_date: "2027-01-02" }, "2026-12-31"));
  assert.ok(!M.isTrialToday({ status: "delivered", trial_date: "2026-12-31" }, "2026-12-31"));
  assert.ok(!M.isTrialToday({ status: "stitching" }, "2026-12-31"));
});

test("day report: taken, delivered, money in by mode, still pending", () => {
  const day = "2026-12-31";
  const jobs = [
    // booked today, ₹800, ₹300 advance, urgent, trial today
    { status: "cutting", created_at: "2026-12-31T05:00:00Z", delivered_at: null, due_date: "2027-01-05", amount_paise: 80000, advance_paise: 30000, urgent: true, trial_date: day },
    // booked today and cancelled: not "taken"
    { status: "cancelled", created_at: "2026-12-31T06:00:00Z", delivered_at: null, due_date: null, amount_paise: 50000, advance_paise: 0 },
    // old job handed over today, fully paid
    { status: "delivered", created_at: "2026-12-20T05:00:00Z", delivered_at: "2026-12-31T10:00:00Z", due_date: day, amount_paise: 120000, advance_paise: 120000 },
    // old job handed over yesterday with ₹200 still to come
    { status: "delivered", created_at: "2026-12-18T05:00:00Z", delivered_at: "2026-12-30T10:00:00Z", due_date: "2026-12-30", amount_paise: 60000, advance_paise: 40000 },
    // late: was due on the 28th, still being stitched, nothing paid, to be given... and one due today
    { status: "stitching", created_at: "2026-12-15T05:00:00Z", delivered_at: null, due_date: "2026-12-28", amount_paise: 40000, advance_paise: 0 },
    { status: "ready", created_at: "2026-12-22T05:00:00Z", delivered_at: null, due_date: day, amount_paise: 0, advance_paise: 0 },
  ];
  const pays = [
    { amount_paise: 30000, status: "upi", note: "Advance", at: "2026-12-31T05:00:02Z" },
    { amount_paise: 70000, status: "", note: "Cash", at: "2026-12-31T10:00:00Z" },          // an old-style line
    { amount_paise: 10000, status: "", note: "Payment", at: "2026-12-31T11:00:00Z" },       // mode not said
    { amount_paise: 5000, status: "cash", note: "Payment", at: "2026-12-31T12:00:00Z" },
    { amount_paise: -5000, status: "cash", note: "Correction", at: "2026-12-31T12:05:00Z" }, // undone: comes off
    { amount_paise: 99900, status: "cash", note: "Advance", at: "2026-12-30T10:00:00Z" },   // yesterday
  ];
  const r = M.dayReport(jobs, pays, day);
  assert.deepEqual(r.taken, { jobs: 1, paise: 80000 });
  assert.deepEqual(r.delivered, { jobs: 1, paise: 120000 });
  assert.deepEqual(r.money, { cash: 70000, upi: 30000, card: 0, bank: 0, other: 10000, total: 110000 });
  assert.deepEqual(r.pending, { jobs: 3, urgent: 1, late: 1, dueJobs: 3, duePaise: 50000 + 20000 + 40000 });
  assert.equal(r.dueThatDay, 1); assert.equal(r.trials, 1);
  // an empty day
  assert.deepEqual(M.dayReport([], [], day).money, { cash: 0, upi: 0, card: 0, bank: 0, other: 0, total: 0 });
});

test("piece-rate wage: pieces x rate, the job's own rate first, no rate is said and not guessed", () => {
  const karigars = [{ id: "k1", name: "Salim", rate_paise: 3000 }, { id: "k2", name: "Rekha", rate_paise: 0 }, { id: "k3", name: "Old" }];
  const jobs = [
    { id: "1", number: 101, item: "Saree", work: "Fall-pico", qty: 4, karigar_id: "k1" },                              // 4 x ₹30
    { id: "2", number: 102, item: "Blouse", work: "Stitching", qty: 1, karigar_id: "k1", karigar_rate_paise: 25000 },   // 1 x ₹250
    { id: "3", number: 103, item: "Saree", work: "Fall-pico", qty: 2, karigar_id: "k2" },                              // no rate
    { id: "4", number: 104, item: "Kurti", work: "Stitching", qty: 1, karigar_id: "k2", karigar_rate_paise: 20000 },
    { id: "5", number: 105, item: "Suit", work: "Stitching", qty: 1, karigar_id: null },                               // no karigar
    { id: "6", number: 106, item: "Suit", work: "Stitching", qty: 1, karigar_id: "gone" },
  ];
  assert.deepEqual(M.wageRows(jobs, karigars), [
    { id: "k1", name: "Salim", jobs: 2, pieces: 5, paise: 37000, noRate: 0 },
    { id: "k2", name: "Rekha", jobs: 2, pieces: 3, paise: 20000, noRate: 2 },
  ]);
  assert.equal(M.pieceRate({ karigar_rate_paise: 0 }, { rate_paise: 3000 }), 3000);
  assert.equal(M.pieceRate({}, null), 0);
});

test("a job counts in the month it first became ready", () => {
  const first = M.firstFinished([
    { job_id: "a", at: "2026-12-10T05:00:00Z" }, { job_id: "a", at: "2027-01-02T05:00:00Z" },   // ready in December, handed over in January
    { job_id: "b", at: "2026-12-31T19:00:00Z" },                                                // 00:30 on 1 January in India
    { job_id: "c", at: "2026-11-30T18:29:00Z" },                                                // 23:59 on 30 November in India
  ]);
  const dec = M.monthRange("2026-12"), jan = M.monthRange("2027-01");
  assert.deepEqual(M.finishedIn(first, dec.start, dec.end), ["a"]);
  assert.deepEqual(M.finishedIn(first, jan.start, jan.end), ["b"]);
});
