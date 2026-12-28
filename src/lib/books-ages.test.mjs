// lib/books-ages.ts: how old each person's debt is, against the ledgers and against the bills of made-up shops.
import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const [M, G, B, S, K, O] = await Promise.all(["mobile", "gst", "books", "books-statements", "books-stock", "books-ages"].map((f) => jiti.import(`./${f}.ts`)));
const { makeShop, uid } = await import("./books-sample.mjs"), { istDate } = await jiti.import("./jewellery-reports.ts");
const sum = (xs) => xs.reduce((a, x) => a + x, 0);
const SHOPS = [[3, "2026-04-01"], [8, "2026-01-15"], [21, "2026-09-01"]].map(([seed, begin]) => { const shop = makeShop({ M, G }, seed, { begin }), st = K.stockBook(shop.stock); return { seed, shop, b: B.buildBooks({ ...shop.facts, stockAt: (d) => st.on(d).total }) }; });

test("every person's open bills add up to what the ledger says that evening", () => {
  for (const { seed, shop, b } of SHOPS) for (const day of ["2026-09-30", "2026-12-31", "2027-03-31", shop.days.to]) for (const [key, s] of [["customers", 1], ["suppliers", -1]]) {
    const a = O.agesOf(b, shop.facts, key, day), led = S.standingOn(b, day).get(key) ?? new Map(), at = `${seed} ${day} ${key}`, mine = new Map(a.rows.map((r) => [r.party, r.total]));
    for (const [party, v] of led) assert.equal(mine.get(party) ?? 0, Math.max(0, s * v), `${at} ${party}`);
    assert.equal(sum(a.parts), a.total, at); assert.equal(sum(a.rows.map((r) => r.total)), a.total, at);
    for (const r of a.rows) { assert.equal(sum(r.parts), r.total, at); assert.equal(sum(r.docs.map((d) => d.left)), r.total, at); assert.ok(r.docs.every((d) => d.day <= day && d.left > 0), at); }
  }
});

test("today, without loose money, everybody owes exactly on the bills that are open", () => {
  let seen = 0;
  for (const { shop } of SHOPS) {
    const f = { ...shop.facts, papers: [], jobs: [], vouchers: [], opening: [] }, b = B.buildBooks(f), a = O.agesOf(b, f, "customers", shop.days.to);
    for (const r of a.rows) { const open = shop.facts.bills.filter((x) => x.kind === "sale" && x.status === "open" && b.keyOf.c({ name: x.customer_name, phone: x.customer_phone, gstin: x.customer_gstin }) === r.party); assert.deepEqual(r.docs.map((d) => `${d.no} ${d.left}`).sort(), open.map((x) => `${x.code} ${x.balance_paise}`).sort()); seen++; }
  }
  assert.ok(seen >= 6, `${seen}`);
});

test("ages by the calendar, the oldest bill is paid first, an advance on its own bill", () => {
  assert.deepEqual([["2027-03-31", 0], ["2026-10-01", 0], ["2026-09-30", 1], ["2026-04-01", 1], ["2026-03-31", 2], ["2025-04-01", 2], ["2025-03-31", 3], ["2024-04-01", 3], ["2024-03-31", 4], ["2020-01-01", 4]].map(([d, n]) => O.ageAt(d, "2027-03-31") === n), Array(10).fill(true));
  const bill = (n, day, paise, o = {}) => ({ id: uid(n, 1), kind: "sale", status: "open", code: `T/${n}`, customer_name: "TEST Asha", customer_phone: "9100000001", customer_gstin: "", customer_state: "", lines: [{ itemId: "", name: "x", hsn: "", qty: 1, price: paise, discount: 0, gstBp: 0, imei: "", unitId: "", warrantyMonths: 0, cost: 0 }], payments: [], discount_paise: 0, balance_paise: paise, gst_on: false, created_at: `${day}T06:00:00.000Z`, ref_bill_id: null, ...o });
  const base = { setup: { ...B.newSetup("2027-03-31"), begin: "2026-04-01" }, stateCode: "", today: "2027-03-31", purchases: [], papers: [], expenses: [], jobs: [], slips: [], items: [], accounts: [], moved: {} };
  const bills = [bill(1, "2026-01-10", 10000), bill(2, "2026-05-10", 20000), bill(3, "2027-02-10", 40000)], voucher = { id: uid(9, 9), kind: "receipt", code: "BR/1", day: "2027-03-01", lines: [{ acc: "cash", p: 15000 }, { acc: "customers", party: "t:9100000001", p: -15000 }], who: "", about: "", ref: "", ca: false, cancelled: false, created_at: "2027-03-01T06:00:00Z", created_by_name: "", src: "hand" };
  const f = { ...base, bills, vouchers: [voucher], opening: [{ acc: "customers", party: "t:9100000001", name: "TEST Asha", p: 7000 }] }, a = O.agesOf(B.buildBooks(f), f, "customers", "2027-03-31");
  // Owed: 70 typed + 100 of January from before the books + 200 + 400; 150 came without a bill: the typed 70 and 80 of the January bill… the oldest date first.
  assert.equal(a.total, 62000); assert.deepEqual(a.rows[0].docs.map((d) => [d.no, d.day, d.left]), [["", "2026-03-31", 2000], ["T/2", "2026-05-10", 20000], ["T/3", "2027-02-10", 40000]]); assert.deepEqual(a.parts, [40000, 20000, 2000, 0, 0]);
  const adv = { id: uid(5, 3), kind: "receipt", status: "done", code: "RV/1", party_name: "TEST Asha", party_phone: "9100000001", party_gstin: "", lines: [], total_paise: 30000, meta: { mode: "cash", advance: true, uses: [{ bill: uid(3, 1), paise: 30000 }] }, purchase_id: null, expense_id: null, bill_id: null, created_at: "2027-01-05T06:00:00.000Z" };
  const paid = bill(3, "2027-02-10", 40000, { payments: [{ mode: "cash", paise: 30000, ref: "Advance RV/1", at: adv.created_at }], balance_paise: 10000 }), g = { ...base, bills: [bills[1], paid], papers: [adv], vouchers: [], opening: [] }, b = B.buildBooks(g);
  assert.deepEqual(O.agesOf(b, g, "customers", "2027-03-31").rows[0].docs.map((d) => [d.no, d.left]), [["T/2", 20000], ["T/3", 10000]]);
  // On 31 January the bill was not there yet: the advance stood against what was owed.
  assert.equal(O.agesOf(b, g, "customers", "2027-01-31").total, 0); assert.equal(istDate("2027-01-05T06:00:00.000Z"), "2027-01-05");
});
