// node --test src/lib/books-batches.test.mjs — the books with batches (migration 0147). The first rule: an item without batches is valued
// to the paisa as before, batches or no batches in the shop. Then: a batch is valued at its own cost, and its count on an earlier evening
// is worked back through the bills that took from it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
import { makeShop, uid } from "./books-sample.mjs";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const K = await jiti.import("./books-stock.ts"), G = await jiti.import("./gst.ts"), M = await jiti.import("./mobile.ts");

const at = (day) => `${day}T06:30:00.000Z`;
const buy = (n, day, item, qty, cost) => ({ id: uid(n, 2), supplier_name: "TEST", supplier_phone: "", supplier_gstin: "", bill_no: "", bill_date: null, created_at: at(day), total_paise: qty * cost, paid_paise: 0, notes: "", gst: null, lines: [{ itemId: item, name: "x", qty, cost, imeis: [] }] });
const item = (n, qty, cost) => ({ id: uid(n), name: `Item ${n}`, kind: "part", serial: false, qty, cost_paise: cost });
const line = (item, qty, cost, more = {}) => ({ itemId: item, name: "x", hsn: "", qty, price: cost * 2, discount: 0, gstBp: 1800, imei: "", unitId: "", warrantyMonths: 0, cost, ...more });
const sale = (id, day, lines) => ({ id, kind: "sale", status: "paid", code: `MB/${id}`, customer_name: "", customer_phone: "", customer_gstin: "", customer_state: "", lines, payments: [], discount_paise: 0, gst_on: true, created_at: at(day) });
const batch = (n, item, qty, cost, pid, day) => ({ id: uid(n, 7), item_id: item, qty, cost, purchase_id: pid, created_at: at(day) });
const DAYS = ["2026-04-30", "2026-05-31", "2026-06-09", "2026-06-30", "2026-12-31"];

test("no batches anywhere: every sample shop's stock, day by day, is the same to the paisa with the batch list empty or absent", () => {
  for (const seed of [1, 2, 3]) {
    const shop = makeShop({ M, G }, seed), a = K.stockBook(shop.stock), b = K.stockBook({ ...shop.stock, batches: [] });
    for (let d = shop.days.from; d <= shop.days.to; d = G.addMonths(d.slice(0, 7), 1) + d.slice(7)) assert.deepEqual(b.on(d), a.on(d), `${seed} ${d}`);
    for (const bill of shop.stock.bills.slice(0, 40)) for (const l of bill.lines) assert.equal(b.net(l, bill.created_at.slice(0, 10)), a.net(l, bill.created_at.slice(0, 10)));
  }
});

test("one item keeps batches, its neighbour does not: the neighbour's row is the one it had before, to the paisa", () => {
  const A = uid(1), B = uid(2);
  const base = { bills: [sale("s1", "2026-06-10", [line(A, 3, 12000), line(B, 2, 5000)])], papers: [], units: [], openJobs: [], goods: [item(1, 7, 12000), item(2, 8, 5000)],
    purchases: [buy(1, "2026-05-01", A, 5, 10000), buy(2, "2026-06-01", A, 5, 12000), buy(3, "2026-05-15", B, 10, 5000)] };
  const before = K.stockBook(base), after = K.stockBook({ ...base, batches: [batch(1, A, 5, 10000, uid(1, 2), "2026-05-01"), batch(2, A, 2, 13000, uid(2, 2), "2026-06-01")] });
  for (const d of DAYS) {
    const was = before.on(d).rows.find((r) => r.id === B), is = after.on(d).rows.find((r) => r.id === B);
    assert.deepEqual(is, was, `item B on ${d}`);
  }
  assert.equal(after.net(line(B, 2, 5000), "2026-06-10"), before.net(line(B, 2, 5000), "2026-06-10"));
});

test("a batch is valued at its own cost, and its count on an earlier evening is worked back through the bill that took from it", () => {
  const A = uid(1), P1 = uid(1, 2), P2 = uid(2, 2), B2 = uid(2, 7);
  // 10 came in two purchases (5 @ ₹100 in May, 5 @ ₹120 in June); the June batch was corrected by hand to ₹130; 3 of it sold on 10 June.
  const facts = { bills: [sale("s1", "2026-06-10", [line(A, 3, 13000, { batchId: B2, batchNo: "B2", expiry: "2027-06-30" })])], papers: [], units: [], openJobs: [], goods: [item(1, 7, 12000)],
    purchases: [buy(1, "2026-05-01", A, 5, 10000), buy(2, "2026-06-01", A, 5, 12000)], batches: [batch(1, A, 5, 10000, P1, "2026-05-01"), batch(2, A, 2, 13000, P2, "2026-06-01")] };
  const st = K.stockBook(facts), plain = K.stockBook({ ...facts, batches: undefined });
  // Today: 2 of B2 at ₹130 + 5 of B1 at ₹100.
  assert.deepEqual(st.on("2026-06-30"), { rows: [{ id: A, name: "Item 1", qty: 7, paise: 76000 }], total: 76000, minus: 0 });
  assert.equal(plain.on("2026-06-30").total, 80000, "without batches: 5 of June at ₹120 and 2 of May at ₹100, as before");
  // The evening before the sale: B2 had 5 again.
  assert.deepEqual(st.on("2026-06-09"), { rows: [{ id: A, name: "Item 1", qty: 10, paise: 115000 }], total: 115000, minus: 0 });
  // Before the June purchase: only the May batch, 5 at ₹100.
  assert.deepEqual(st.on("2026-05-31"), { rows: [{ id: A, name: "Item 1", qty: 5, paise: 50000 }], total: 50000, minus: 0 });
  assert.equal(st.on("2026-04-30").total, 0);
  // The same 7 pieces today, but 2 came back on a return bill (the batch has 4 now): worked back the same way.
  const ret = { ...sale("r1", "2026-06-20", [line(A, 2, 13000, { batchId: B2, batchNo: "B2" })]), kind: "return" };
  const st2 = K.stockBook({ ...facts, bills: [...facts.bills, ret], goods: [item(1, 9, 12000)], batches: [facts.batches[0], { ...facts.batches[1], qty: 4 }] });
  assert.equal(st2.on("2026-06-30").total, 4 * 13000 + 5 * 10000); assert.equal(st2.on("2026-06-15").total, 2 * 13000 + 5 * 10000); assert.equal(st2.on("2026-06-09").total, 115000);
  // A debit note sends 2 of B2 back to the supplier: it is a move of the batch too.
  const deb = { id: "d1", kind: "debit", status: "open", code: "DN/1", lines: [line(A, 2, 13000, { batchId: B2 })], created_at: at("2026-06-25"), meta: {}, discount_paise: 0, total_paise: 26000, gst_paise: 0 };
  const st3 = K.stockBook({ ...facts, papers: [deb], goods: [item(1, 5, 12000)], batches: [facts.batches[0], { ...facts.batches[1], qty: 0 }] });
  assert.equal(st3.on("2026-06-30").total, 50000); assert.equal(st3.on("2026-06-24").total, 76000);
});
