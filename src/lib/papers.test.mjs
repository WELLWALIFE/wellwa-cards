// Business papers: what has gone, one bill from many challans, goods coming back, advances. Run: node --test src/lib/papers.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const P = await jiti.import("./papers.ts"), M = await jiti.import("./mobile.ts"), L = await jiti.import("./ledger.ts");

const A = "aaaaaaaa-0000-4000-8000-000000000001", B = "bbbbbbbb-0000-4000-8000-000000000002", Z = "cccccccc-0000-4000-8000-000000000003";   // items are uuids
const line = (x = {}) => ({ ...M.cleanLine({ itemId: "", name: "Filter", qty: 10, price: 11800 }), gstBp: 1800, ...x });
const order = { lines: [line({ itemId: "a" }), line({ itemId: "b", name: "Pipe", qty: 4, price: 5000, discount: 1000 })], discount_paise: 0 };

test("an order knows what has gone and what is left", () => {
  const ch = (status, back = 0) => ({ kind: "challan", status, lines: [{ ...line({ itemId: "a", qty: 6 }), ref: 0, back }] });
  assert.deepEqual(P.goneOf(order, [ch("open")], []), [6, 0]);
  assert.deepEqual(P.goneOf(order, [ch("cancelled")], []), [0, 0]);
  assert.deepEqual(P.goneOf(order, [ch("open", 2)], [{ status: "open", lines: [{ ...line({ qty: 4 }), ref: 1 }] }]), [4, 4]);
  // A receipt of the order's advance never counts as goods.
  assert.deepEqual(P.goneOf(order, [{ kind: "receipt", status: "open", lines: [{ ...line(), ref: 0 }] }], []), [0, 0]);
  const rest = P.restLines(order, [6, 2]);
  assert.deepEqual(rest.map((l) => [l.qty, l.ref, l.discount]), [[4, 0, 0], [2, 1, 500]]);
  assert.equal(P.orderStatus(order, [0, 0]), "open"); assert.equal(P.orderStatus(order, [6, 0]), "part");
  assert.equal(P.orderStatus(order, [10, 4]), "done"); assert.equal(P.orderStatus(order, [12, 5]), "done");
});

test("many challans, one bill: same item and price on one line, IMEI alone, what came back left out", () => {
  const a = { lines: [line({ itemId: "a", qty: 5, cost: 6000, ref: 0 })], discount_paise: 1000 };
  const b = { lines: [line({ itemId: "a", qty: 5, back: 2, cost: 8000 }), line({ itemId: "p", name: "Phone", qty: 1, imei: "123456789012345", unitId: "u1" })], discount_paise: 0 };
  const r = P.challanBillLines([a, b]);
  assert.equal(r.discount, 1000);
  assert.deepEqual(r.lines.map((l) => [l.itemId, l.qty, l.cost]), [["a", 8, 6750], ["p", 1, 0]]);
  assert.ok(r.lines.every((l) => !("ref" in l) && !("back" in l)));
  assert.equal(P.challanBillLines([{ lines: [line({ qty: 3, back: 3 })], discount_paise: 500 }]).lines.length, 0);
});

test("the paper's discount is split by value", () => {
  const p = { lines: [line({ qty: 10, price: 1000 })], discount_paise: 1000 };
  assert.equal(P.discountShare(p, [line({ qty: 4, price: 1000 })]), 400);
  assert.equal(P.discountShare(p, p.lines), 1000);
  assert.equal(P.discountShare({ lines: [], discount_paise: 5 }, []), 0);
});

test("goods come back by the line, never more than are out", () => {
  const ls = [line({ qty: 5, back: 1 }), line({ qty: 2 })];
  const r = P.takeBack(ls, [4, 0]);
  assert.equal(r.lines[0].back, 5); assert.deepEqual(r.came.map((l) => l.qty), [4]); assert.ok(P.stillOut(r.lines));
  assert.equal(P.takeBack(ls, [5, 0]), null); assert.equal(P.takeBack(ls, [0, 0]), null); assert.equal(P.takeBack(ls, [-1, 0]), null);
  assert.equal(P.stillOut(P.takeBack(r.lines, [0, 2]).lines), false);
});

const adv = (id, paise, at, meta = {}) => ({ id, code: `RC/${id}`, kind: "receipt", status: "open", total_paise: paise, created_at: at, meta: { advance: true, mode: "upi", ...meta } });
test("advances: oldest first, only what the bill needs, freed when the bill is cancelled", () => {
  const a = adv("1", 5000, "2026-12-01T05:00:00Z"), b = adv("2", 5000, "2026-11-01T05:00:00Z");
  const r = P.putAdvances([a, b], 7000, "B1");
  assert.deepEqual(r.payments.map((p) => [p.paise, p.at, p.mode]), [[5000, b.created_at, "upi"], [2000, a.created_at, "upi"]]);
  assert.deepEqual(r.rows.map((x) => x.status), ["done", "open"]);
  const used = { ...a, meta: r.rows[1].meta };
  assert.equal(P.advanceLeft(used), 3000);
  assert.equal(P.advanceLeft({ ...used, meta: P.freeAdvance(used.meta, "B1") }), 5000);
  assert.equal(P.advanceLeft({ ...a, status: "cancelled" }), 0);
  assert.equal(P.advanceLeft({ ...a, meta: { mode: "cash" } }), 0);   // a bill's receipt is not an advance
  assert.equal(P.putAdvances([a], 0, "B").payments.length, 0);
});

test("day close: an advance counts on its own Indian day, and never twice", () => {
  const zero = M.dayClose([], "2026-12-27"), a = adv("1", 5000, "2026-12-26T19:00:00Z");   // 00:30 on the 27th in India
  const c = P.addAdvances(zero, [a], "2026-12-27");
  assert.equal(c.money.upi, 5000); assert.equal(c.moneyTotal, 5000); assert.equal(zero.moneyTotal, 0);
  assert.equal(P.addAdvances(zero, [a], "2026-12-26").moneyTotal, 0);
  assert.equal(P.addAdvances(zero, [adv("1", 5000, a.created_at, { uses: [{ bill: "B", paise: 5000 }] })], "2026-12-27").moneyTotal, 0);
});

test("the khaata shows an advance as money with the shop", () => {
  const l = L.ledgerOf([], [{ code: "RC/1", at: "2026-12-26T19:00:00Z", paise: 5000, mode: "cash" }]);
  assert.equal(l.rows.length, 1); assert.equal(l.rows[0].credit, 5000); assert.equal(l.rows[0].day, "2026-12-27"); assert.equal(l.rows[0].balance, -5000);
});

test("a CRM quotation: its before-tax rates become prices with the tax in them", () => {
  const r = P.quoteLines({ number: "Q1", items: [{ name: "ionizer X", qty: 2, rate_paise: 100000, discount_pct: 10 }], discount_paise: 10000, gst_pct: 18 }, [{ id: A, name: "Ionizer X", hsn: "8421" }]);
  assert.equal(r.lines[0].itemId, A); assert.equal(r.lines[0].price, 118000); assert.equal(r.lines[0].discount, 23600); assert.equal(r.discount, 11800);
  const t = P.paperTotals({ lines: r.lines, discount_paise: r.discount, party_state: "", gst_on: true }, "06");
  assert.equal(t.total, Math.round((200000 * 0.9 - 10000) * 1.18));   // the quotation's own sum
  // Two items of one name: the app does not guess.
  assert.equal(P.quoteLines({ number: "", items: [{ name: "x", qty: 1, rate_paise: 1 }], discount_paise: 0, gst_pct: 0 }, [{ id: A, name: "x", hsn: "" }, { id: B, name: "X", hsn: "" }]).lines[0].itemId, "");
});

test("goods received: ordered, came, short", () => {
  const r = P.grnLines([{ itemId: A, name: "A", qty: 8, cost: 100 }, { itemId: Z, name: "Z", qty: 1, cost: 5 }], [{ itemId: A, name: "A", qty: 10 }, { itemId: B, name: "B", qty: 3 }]);
  assert.deepEqual(r.map((l) => [l.itemId, l.ordered, l.qty]), [[A, 10, 8], [Z, 0, 1], [B, 3, 0]]);
  assert.equal(P.grnLines([{ itemId: A, name: "A", qty: 8, cost: 1 }], null)[0].ordered, undefined);
  assert.deepEqual(P.cleanBroken(r, [99, "x", 1]).map((l) => l.broken), [8, 0, 0]);
});

test("what is typed is cleaned; the app's own marks are never taken from outside", () => {
  const m = P.cleanMeta({ purpose: "jobwork", vehicle: "hr26 ab 1234", their_date: "nonsense", day: "2026-12-31", mode: "gold", advance: true, uses: [{ bill: "x", paise: 9 }], adjusted: 5, pay_at: "x", hold: "y", terms: "a\nb" });
  assert.deepEqual(m, { purpose: "jobwork", vehicle: "HR26 AB 1234", day: "2026-12-31", terms: "a\nb" });
  assert.equal(P.cleanPaperLine({ name: "a", qty: 1, price: 1, ref: 2 }).ref, 2);
  assert.equal(P.cleanPaperLine({ name: "a", qty: 1, price: 1, ref: -1 }).ref, undefined);
  assert.equal(P.isPaperKind("bill"), false); assert.equal(P.isPaperKind("challan"), true);
});

test("every kind has its message and its status words", () => {
  for (const d of P.PAPERS) for (const status of ["open", "part", "done", "cancelled"]) {
    const p = { kind: d.key, code: "X/1", party_name: "Asha", total_paise: 12345, meta: {}, status, bill_id: null };
    assert.match(P.paperMessage(p, "Shop", "https://l"), /X\/1[\s\S]*https:\/\/l/);
    assert.ok(P.statusWord(p, true).t && P.statusWord(p, false).t);
  }
});
