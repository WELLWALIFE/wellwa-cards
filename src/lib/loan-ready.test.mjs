// Run: node --test src/lib/loan-ready.test.mjs
// The loan-readiness report from a shop's own figures (src/lib/loan-ready.ts): twelve months, udhaar share, bank share, GST months, the
// indicative band (never an offer), the score, and the WhatsApp the owner sends themselves. Sample data only; nothing is read or written.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const L = await jiti.import("./loan-ready.ts");

const TODAY = "2026-12-29";
const bill = (day, total, paidSameDay = total, extra = {}) => ({ kind: "sale", status: paidSameDay >= total ? "paid" : "open", total_paise: total, balance_paise: Math.max(0, total - paidSameDay), created_at: `${day}T06:00:00Z`, payments: paidSameDay ? [{ paise: paidSameDay, at: `${day}T06:30:00Z` }] : [], ...extra });
/** Twelve months of ₹1,00,000 sales, a fifth of it on udhaar; the bank sees 60 %. */
function sample() {
  const months = L.lastMonths(TODAY), bills = [], bank = [];
  for (const m of months) {
    bills.push(bill(`${m}-05`, 60_000_00)); bills.push(bill(`${m}-15`, 20_000_00)); bills.push(bill(`${m}-25`, 20_000_00, 0));   // the last one is udhaar
    bank.push({ day: `${m}-06`, paise: 60_000_00 }); bank.push({ day: `${m}-07`, paise: -5_000_00 });                          // money out does not count
  }
  return { today: TODAY, since: "2024-03-10", bills, bank, gst: { on: true, gstin: "08ABCDE1234F1Z5", filed: months.slice(0, 10) }, shop: { name: "Ram Mobile", city: "Jaipur" } };
}

test("the last twelve months, the oldest first, end with this month", () => {
  const m = L.lastMonths(TODAY);
  assert.equal(m.length, 12); assert.equal(m[0], "2026-01"); assert.equal(m[11], "2026-12");
  assert.equal(L.monthAfter("2026-12"), "2027-01");
  assert.equal(L.monthsBetween("2024-03-10", TODAY), 33); assert.equal(L.monthsBetween("2026-11-30", TODAY), 0); assert.equal(L.monthsBetween("2026-10-29", TODAY), 2);
});

test("udhaar is what did not come on the bill's own day", () => {
  assert.equal(L.creditOf(bill("2026-05-05", 50_000_00)), 0);
  assert.equal(L.creditOf(bill("2026-05-05", 50_000_00, 0)), 50_000_00);
  assert.equal(L.creditOf({ kind: "sale", status: "paid", total_paise: 50_000_00, balance_paise: 0, created_at: "2026-05-05T06:00:00Z", payments: [{ paise: 20_000_00, at: "2026-05-05T07:00:00Z" }, { paise: 30_000_00, at: "2026-06-01T07:00:00Z" }] }), 30_000_00);
});

test("the report from twelve full months: turnover, udhaar share, bank share, GST months, band and score", () => {
  const r = L.readinessOf(sample());
  assert.equal(r.months.length, 12); assert.equal(r.activeMonths, 12);
  assert.equal(r.turnover12, 12 * 1_00_000_00); assert.equal(r.avgMonth, 1_00_000_00);
  assert.equal(r.creditBp, 2000);                                          // ₹20,000 of every ₹1,00,000
  assert.equal(r.udhaarOpen, 12 * 20_000_00);
  assert.equal(r.bankIn12, 12 * 60_000_00); assert.equal(r.bankBp, 6000); assert.equal(r.bankMonths, 12);
  assert.equal(r.ageMonths, 33);
  // GSTR-3B of November is due on 20 December: asked for; December is not yet. Eleven filed, November missing.
  assert.deepEqual(r.gst.due, L.lastMonths(TODAY).slice(0, 11)); assert.deepEqual(r.gst.missing, ["2026-11"]); assert.equal(r.gst.filed.length, 10);
  assert.deepEqual(r.range, { low: 1_80_000_00, high: 3_00_000_00 });    // 15–25 % of ₹12 lakh
  const got = Object.fromEntries(r.score.lines.map((l) => [l.key, l.ok]));
  assert.deepEqual(got, { age: true, months: true, turnover: true, gst: false, bank: true, credit: true });
  assert.equal(r.score.points, 80);                                      // 80 of 100: the GST month
  assert.ok(r.checklist.some((c) => /GSTR-3B/.test(c.en)));
  assert.ok(r.schemes.find((s) => s.key === "mudra").fit); assert.equal(r.schemes.find((s) => s.key === "standup").fit, false);
});

test("a shop without GST, bank lines or a known age: those lines are neither for nor against, the score counts the rest", () => {
  const f = sample(); f.gst = { on: false, gstin: "", filed: [] }; f.bank = []; f.since = null;
  const r = L.readinessOf(f);
  assert.equal(r.bankBp, null); assert.equal(r.ageMonths, null); assert.deepEqual(r.gst.due, []);
  const got = Object.fromEntries(r.score.lines.map((l) => [l.key, l.ok]));
  assert.deepEqual(got, { age: null, months: true, turnover: true, gst: null, bank: null, credit: true });
  assert.equal(r.score.points, 100);
  assert.ok(!r.checklist.some((c) => /GSTR-3B/.test(c.en)));
});

test("a young shop: the band is grown to a year from at least three months, never from less; new-business schemes fit", () => {
  const f = sample(); f.since = "2026-09-01"; f.bills = f.bills.filter((b) => b.created_at >= "2026-09"); f.gst.on = false; f.bank = [];
  const r = L.readinessOf(f);
  assert.equal(r.activeMonths, 4); assert.equal(r.ageMonths, 3);
  assert.deepEqual(r.range, { low: 1_80_000_00, high: 3_00_000_00 });    // 4 months × ₹1 lakh → ₹12 lakh a year
  assert.equal(r.score.lines.find((l) => l.key === "age").ok, false);
  assert.ok(r.schemes.find((s) => s.key === "standup").fit); assert.ok(r.schemes.find((s) => s.key === "pmegp").fit);
  const one = { ...f, bills: f.bills.filter((b) => b.created_at >= "2026-12") };
  assert.equal(L.readinessOf(one).range, null);                           // one month says nothing
});

test("nothing at all: an empty report, no band, nothing breaks", () => {
  const r = L.readinessOf({ today: TODAY, since: null, bills: [], bank: [], gst: { on: false, gstin: "", filed: [] }, shop: { name: "", city: "" } });
  assert.equal(r.turnover12, 0); assert.equal(r.range, null); assert.equal(r.creditBp, 0); assert.equal(r.udhaarOpen, 0);
  assert.equal(r.months.every((m) => m.sales === 0 && m.gstFiled === null), true);
  assert.equal(r.schemes.length, 7);
});

test("cancelled bills and returns: a return takes from the month, a cancelled bill is not there", () => {
  const f = sample();
  f.bills.push(bill("2026-06-10", 5_00_000_00, 5_00_000_00, { status: "cancelled" }));
  f.bills.push({ kind: "return", status: "paid", total_paise: 10_000_00, balance_paise: 0, created_at: "2026-06-11T06:00:00Z", payments: [] });
  const r = L.readinessOf(f), june = r.months.find((m) => m.month === "2026-06");
  assert.equal(june.sales, 1_00_000_00); assert.equal(june.returns, 10_000_00); assert.equal(june.net, 90_000_00);
  assert.equal(r.turnover12, 12 * 1_00_000_00 - 10_000_00);
});

test("the WhatsApp to the CA or bank says the figures, marks the band as no offer, and is in the owner's language", () => {
  const r = L.readinessOf(sample());
  const hi = L.askText(r, "Ram Mobile", true), en = L.askText(r, "Ram Mobile", false);
  assert.match(hi, /Ram Mobile/); assert.match(hi, /₹12,00,000/); assert.match(hi, /offer नहीं/); assert.match(hi, /10 महीनों की return/);
  assert.match(en, /₹1,80,000 – ₹3,00,000/); assert.match(en, /not an offer/); assert.match(en, /60 % of sales/);
  assert.doesNotMatch(en, /Shubhora (lends|offers)/);
});
