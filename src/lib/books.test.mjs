// The books: every entry and every trial balance sums to zero, the GST is the GST page's, the dues are the app's dues, and the profit is
// the profit report's with every difference named. Run on made-up shops (books-sample.mjs). Run: node --test src/lib/books.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
import { makeShop, OWN, uid } from "./books-sample.mjs";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const B = await jiti.import("./books.ts"), A = await jiti.import("./books-assets.ts"), K = await jiti.import("./books-stock.ts"), S = await jiti.import("./books-statements.ts");
const G = await jiti.import("./gst.ts"), M = await jiti.import("./mobile.ts"), R = await jiti.import("./mobile-reports.ts"), P = await jiti.import("./papers.ts");
const { istDate } = await jiti.import("./jewellery-reports.ts"), { agesOf } = await jiti.import("./books-ages.ts");

const sumOf = (xs) => xs.reduce((a, x) => a + x, 0);
const months = (from, to) => { const out = []; for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = G.addMonths(m, 1)) out.push(m); return out; };
const booksOf = (shop) => { const st = K.stockBook(shop.stock); return { st, b: B.buildBooks({ ...shop.facts, stockAt: (d) => st.on(d).total }) }; };
const SHOPS = [];
for (const [seed, o] of [[1, {}], [2, {}], [3, { entity: "firm" }], [4, { entity: "company" }], [5, { begin: "2026-10-01" }], [6, { begin: "2026-04-01", to: "2026-12-28", entity: "llp" }], [7, { busy: 1.6 }], [8, { entity: "huf", begin: "2027-01-01" }]]) { const shop = makeShop({ M, G }, seed, o); SHOPS.push({ seed, shop, ...booksOf(shop) }); }

test("the sample shops are worth testing", () => {
  const f = SHOPS[0].shop.facts, some = (n, xs) => assert.ok(xs.length >= n, `${xs.length} of ${n}`);
  some(300, f.bills); some(3, f.bills.filter((b) => b.kind === "return")); some(2, f.bills.filter((b) => b.status === "cancelled")); some(40, f.purchases); some(3, f.papers.filter((p) => p.kind === "debit"));
  some(5, f.papers.filter((p) => p.kind === "voucher" && p.purchase_id)); some(5, f.papers.filter((p) => p.kind === "receipt" && p.meta.uses.length)); some(5, f.jobs.filter((j) => j.bill_id)); some(20, f.slips);
  assert.ok(f.purchases.some((p) => p.gst?.rcm) && f.purchases.some((p) => p.gst?.rows?.some((r) => !r.credit)) && f.purchases.some((p) => !p.gst) && f.purchases.some((p) => /Paid ₹/.test(p.notes)));
});

test("every entry, the opening and every trial balance sum to zero", () => {
  for (const { seed, shop, b } of SHOPS) {
    for (const e of b.entries) { assert.equal(B.entrySum(e), 0, `${seed} ${e.id}`); assert.ok(e.lines.every((l) => Number.isInteger(l.p) && l.p !== 0 && b.accs.has(l.acc)), `${seed} ${e.id}`); assert.ok(e.day >= shop.days.begin); }
    assert.equal(new Set(b.entries.map((e) => e.id)).size, b.entries.length, "each entry has a name of its own");
    assert.equal(sumOf(b.opening.map((l) => l.p)), 0);
    let last = null;
    for (const m of months(shop.days.begin, shop.days.to)) {
      const { from, to } = G.monthRange(m), t = B.trialOf(b, from, to);
      assert.equal(sumOf(t.map((x) => x.open)), 0); assert.equal(sumOf(t.map((x) => x.dr)), sumOf(t.map((x) => x.cr))); assert.equal(sumOf(t.map((x) => x.close)), 0);
      const by = new Map(t.map((x) => [`${x.acc} ${x.party}`, x.open]));
      // Inside a year a month opens where the last one closed; on 1 April income and expenses start again.
      if (last && !m.endsWith("-04")) for (const x of last) assert.equal(by.get(`${x.acc} ${x.party}`) ?? 0, x.close, `${seed} ${m} ${x.acc}`);
      if (m.endsWith("-04")) for (const x of t) if (B.isPl(B.accOf(b, x.acc).g)) assert.equal(x.open, 0);
      last = t;
    }
  }
});

test("on every month's end what there is and what is owed differ by the profit, and the new year opens as the old one closed", () => {
  for (const { seed, shop, b } of SHOPS) for (const m of months(shop.days.begin, shop.days.to)) {
    const day = G.monthRange(m).to > shop.days.to ? shop.days.to : G.monthRange(m).to, s = S.standingOn(b, day), pl = S.profitLoss(b, A.fyStart(A.fyOf(day)), day), rows = S.capitalRows(b, day, pl.after); let real = 0, own = 0;
    for (const [k, v] of s) { const g = B.accOf(b, k).g; for (const x of v.values()) { if (!B.isPl(g)) real += x; if (["capital", "reserves"].includes(g)) own -= x; } }
    assert.equal(real, pl.after, `${seed} ${day}`); assert.equal(B.profitIn(b, s), pl.after, `${seed} ${day}`); assert.equal(sumOf(rows.map((r) => r.p)), own + pl.after, `${seed} ${day} capital`);
    for (const r of rows) if (r.sub) assert.equal(sumOf(r.sub.map((x) => x.p)), r.p, `${seed} ${day} ${r.en}`);
    if (day.endsWith("-03-31") && day < shop.days.to) {
      const next = B.balancesOn(b, A.addDays(day, 1)); assert.equal(B.balOf(next, "stock"), B.balOf(s, "stock")); assert.equal(B.balOf(s, "stock"), b.stockAt(day)); let now = 0; for (const [k, v] of next) if (["capital", "reserves"].includes(B.accOf(b, k).g)) for (const x of v.values()) now -= x;
      assert.equal(now, sumOf(rows.map((r) => r.p)), `${seed} capital after ${day}`);
    }
  }
});

test("GST: each month is the GST page's month, to the paisa", () => {
  for (const { seed, shop, b } of SHOPS) for (const m of months(shop.days.begin, shop.days.to)) {
    if (m === shop.days.begin.slice(0, 7) && !shop.days.begin.endsWith("-01")) continue;
    const range = G.monthRange(m), sale = G.salesOf(shop.facts.bills, OWN, range).tax, c = G.creditOf(B.gstRowsOf(shop.facts.purchases, shop.facts.papers), range, OWN, null), t = new Map();
    for (const e of B.between(b, range.from, range.to)) if (["bill", "return", "purchase", "debit"].includes(e.src)) for (const l of e.lines) t.set(l.acc, (t.get(l.acc) ?? 0) + l.p);
    for (const h of ["igst", "cgst", "sgst"]) {
      assert.equal(0 - (t.get(`out_${h}`) ?? 0), sale[h], `${seed} ${m} out ${h}`); assert.equal(t.get(`in_${h}`) ?? 0, c.a3[h] + c.a5[h] - c.b1[h], `${seed} ${m} in ${h}`); assert.equal(0 - (t.get(`rcm_${h}`) ?? 0), c.rcm[h], `${seed} ${m} rcm ${h}`);
    }
    assert.equal(t.get("gst_blocked") ?? 0, G.taxOf(c.b1), `${seed} ${m} blocked`);
  }
});

test("dues: customers and suppliers owe what the app says they owe", () => {
  for (const { seed, shop, b } of SHOPS) {
    const f = shop.facts, app = new Map(), put = (k, v) => app.set(k, (app.get(k) ?? 0) + v), c = B.partyBook("c", [...f.papers.filter((p) => p.kind === "receipt").map((p) => ({ name: p.party_name, phone: p.party_phone, gstin: p.party_gstin })), ...f.jobs.map((j) => ({ name: j.customer_name, phone: j.customer_phone })), ...f.bills.map((x) => ({ name: x.customer_name, phone: x.customer_phone, gstin: x.customer_gstin }))]);
    for (const x of f.bills) if (x.kind === "sale" && x.status !== "cancelled") put(c.keyOf({ name: x.customer_name, phone: x.customer_phone, gstin: x.customer_gstin }), x.balance_paise);
    for (const p of f.papers) put(c.keyOf({ name: p.party_name, phone: p.party_phone, gstin: p.party_gstin }), -P.advanceLeft(p));
    for (const j of f.jobs) if (!j.bill_id) for (const p of j.payments) put(c.keyOf({ name: j.customer_name, phone: j.customer_phone }), -p.paise);
    put("t:9100000009", 120000);
    const got = new Map(B.duesOf(b, "customers", shop.days.to).map((x) => [x.party.key, x.paise])); for (const k of new Set([...app.keys(), ...got.keys()])) assert.equal(got.get(k) ?? 0, app.get(k) ?? 0, `${seed} ${k}`);
    // Suppliers: the bill less what was paid; goods sent back on a paid bill are money the supplier owes.
    let owed = 450000 + 4000000 + 720000; for (const p of f.purchases) owed += p.total_paise - p.paid_paise;
    if ("2026-06-02" < shop.days.begin) owed -= 4000000 + 720000;   // that computer was bought before the books: its account has no opening here
    for (const p of f.papers) if (p.kind === "debit") { const g = G.cleanPurchaseGst(p.meta.gst); owed -= G.billTotalOf(p.total_paise, g) - p.meta.adjusted; }
    assert.equal(-sumOf(B.duesOf(b, "suppliers", shop.days.to).map((x) => x.paise)), owed, `${seed} suppliers`);
  }
});

test("one supplier is one page, however the bill was written", () => {
  const b = SHOPS[0].b, s = [...b.parties.s.values()]; assert.equal(s.filter((p) => /wholesale/i.test(p.name)).length, 1); assert.equal(s.find((p) => /wholesale/i.test(p.name)).key, "p:TESTA0002B");
  const p = B.partyBook("s", [{ name: "TEST One", phone: "9000000001" }, { name: "test  one!", gstin: `07TESTA0002B1Z${G.gstinEnd("07TESTA0002B1Z")}` }, { name: "TEST Two", phone: "9000000002" }, { name: "TEST Two", phone: "9000000003" }]);
  assert.equal(p.keyOf({ name: "Test One" }), "p:TESTA0002B"); assert.equal(p.keyOf({ phone: "+91 90000 00001" }), "t:9000000001"); assert.equal(p.now("n:test one"), "p:TESTA0002B");
  assert.equal(p.keyOf({ name: "TEST Two" }), "n:test two");                        // two phones under one name: not guessed
  assert.equal(p.keyOf({}), "counter"); assert.equal(B.partyBook("c", []).keyOf({ name: "Asha", phone: "9100000001" }), "t:9100000001"); assert.equal(B.partyBook("e", []).keyOf({ name: "Dinesh", phone: "9100000001" }), "n:dinesh");
});

test("money: each month and way of paying is the profit report's; what is moved to another account moves there only", () => {
  for (const { seed, shop, b } of SHOPS) for (const m of months(shop.days.begin, shop.days.to)) {
    const f = shop.facts, range = G.monthRange(m), adv = f.papers.filter((p) => p.kind === "receipt").map((p) => ({ mode: p.meta.mode, paise: P.advanceLeft(p), ref: "", at: p.created_at })).filter((p) => p.paise > 0);
    // The report puts the used part of an advance on its bill, with the day the money came; the books have it on the receipt.
    const r = R.buildMsReport(f.bills, f.jobs, OWN, range, adv), by = {}; for (const e of B.between(b, range.from, range.to)) if (["paid", "refund", "advance", "job"].includes(e.src)) by[e.mode] = (by[e.mode] ?? 0) + sumOf(e.lines.filter((l) => l.acc !== "customers").map((l) => l.p));
    for (const k of ["cash", "upi", "card", "bank", "cheque", "other"]) assert.equal(by[k] ?? 0, r.money[k] ?? 0, `${seed} ${m} ${k}`);
  }
  const { shop, st, b } = SHOPS[0], pay = b.entries.find((e) => e.src === "paid" && e.mode === "upi"), tap = b.entries.find((e) => e.src === "supplier" && e.warn?.includes("mode")); assert.ok(pay && tap);
  assert.equal(pay.lines.find((l) => l.p > 0).acc, "bank:b1"); assert.equal(tap.lines.find((l) => l.p < 0).acc, "cash");
  const again = B.buildBooks({ ...shop.facts, stockAt: (d) => st.on(d).total, moved: { [pay.id]: "bank:b2", [tap.id]: "bank:b1", [`x`]: "cash" } }), now = (id) => again.entries.find((e) => e.id === id);
  assert.equal(now(pay.id).lines.find((l) => l.p > 0).acc, "bank:b2"); assert.equal(now(tap.id).lines.find((l) => l.p < 0).acc, "bank:b1"); assert.equal(now(tap.id).warn, undefined); assert.equal(again.entries.length, b.entries.length);
});

test("profit: the report's figure, and every rupee of the difference has a name", () => {
  for (const { seed, shop, st, b } of SHOPS) for (const m of [...months(shop.days.begin, shop.days.to), "2026", "2027"]) {
    const y = m.length === 4, from = y ? `${m}-04-01` : G.monthRange(m).from, end = y ? `${Number(m) + 1}-03-31` : G.monthRange(m).to, to = end > shop.days.to ? shop.days.to : end; if (from > to || to < shop.days.begin) continue;
    const w = S.explainProfit(b, shop.facts, st, from, to), at = { from: from < shop.days.begin ? shop.days.begin : from, to }, r = R.buildMsReport(shop.facts.bills, shop.facts.jobs, OWN, at), spent = sumOf(shop.facts.expenses.filter((e) => e.day >= at.from && e.day <= at.to).map((e) => e.amount_paise));
    assert.equal(w.report, r.profit - spent, `${seed} ${m} report`); assert.equal(w.report + sumOf(w.lines.map((l) => l.p)), w.books, `${seed} ${m}`); assert.ok(w.lines.every((l) => l.en && l.hi));
  }
});

test("goods: the count of any earlier evening is what stood there that evening", () => {
  for (const { seed, shop, st } of SHOPS) for (let d = shop.days.from; d <= shop.days.to; d = A.addDays(d, 9)) {
    const on = new Map(st.on(d).rows.map((x) => [x.id, x.qty])), was = shop.truth(d);
    for (const g of shop.goods) if (g.kind !== "service") assert.equal(on.get(g.id) ?? 0, Math.max(0, was.get(g.id) ?? 0), `${seed} ${d} ${g.name}`);
  }
});

test("goods at cost: the newest purchases stand on the shelf, without the GST that comes back", () => {
  const near = `07TESTA0002B1Z${G.gstinEnd("07TESTA0002B1Z")}`, at = (day) => `${day}T06:30:00.000Z`, gst = (o = {}) => ({ kind: "tax", inter: false, with: true, rcm: false, rows: [{ name: "Cover", hsn: "", bp: 1800, taxable: 100000, igst: 0, cgst: 9000, sgst: 9000, credit: true }], ...o });
  const buy = (n, day, qty, cost, g, gstin = near) => ({ id: uid(n, 2), supplier_name: "TEST", supplier_phone: "", supplier_gstin: gstin, bill_no: "", bill_date: null, created_at: at(day), total_paise: qty * cost, paid_paise: 0, notes: "", gst: g, lines: [{ itemId: uid(1), name: "Cover", qty, cost, imeis: [] }] });
  const goods = [{ id: uid(1), name: "Cover", kind: "part", serial: false, qty: 12, cost_paise: 11800 }], sale = { id: "s", kind: "sale", status: "paid", code: "MB/1", customer_name: "", customer_phone: "", customer_gstin: "", customer_state: "", lines: [{ itemId: uid(1), name: "Cover", hsn: "", qty: 3, price: 20000, discount: 0, gstBp: 1800, imei: "", unitId: "", warrantyMonths: 0, cost: 11800 }], payments: [], discount_paise: 0, gst_on: true, created_at: at("2026-06-10") };
  const facts = { bills: [sale], papers: [], units: [], openJobs: [], goods, purchases: [buy(1, "2026-05-01", 10, 10000, null), buy(2, "2026-06-01", 10, 11800, gst())] }, st = K.stockBook(facts);
  // 12 left: 10 of June at ₹100 (₹118 with GST), 2 of May at ₹100 as typed.
  assert.deepEqual(st.on("2026-06-30"), { rows: [{ id: uid(1), name: "Cover", qty: 12, paise: 120000 }], total: 120000, minus: 0 });
  assert.equal(st.on("2026-06-09").rows[0].qty, 15); assert.equal(st.on("2026-06-09").total, 150000); assert.equal(st.on("2026-05-31").rows[0].qty, 5); assert.equal(st.on("2026-05-31").total, 50000);
  assert.equal(st.on("2026-04-30").total, 0); assert.equal(st.on("2026-04-30").minus, 1);                    // 5 more were sold or stand there than ever were bought
  assert.equal(st.net({ itemId: uid(1), unitId: "", qty: 3, cost: 11800 }, "2026-06-10"), 30000); assert.equal(st.net({ itemId: uid(1), unitId: "", qty: 3, cost: 10000 }, "2026-05-10"), 30000);
  // No GSTIN of the supplier, or no credit by law: the tax stays in the cost.
  assert.equal(K.stockBook({ ...facts, purchases: [facts.purchases[0], buy(2, "2026-06-01", 10, 11800, gst(), "")] }).on("2026-06-30").total, 138000);
  assert.equal(K.stockBook({ ...facts, purchases: [facts.purchases[0], buy(2, "2026-06-01", 10, 11800, gst({ rows: [{ ...gst().rows[0], credit: false }] }))] }).on("2026-06-30").total, 138000);
  // The lines of a purchase add up to its cost in the books.
  for (const { shop } of SHOPS.slice(0, 3)) { const rows = new Map(B.gstRowsOf(shop.facts.purchases, shop.facts.papers).map((r) => [r.id, r])); for (const p of shop.facts.purchases) assert.equal(sumOf(K.lineCosts(p, rows.get(p.id))), sumOf(B.buyLines(rows.get(p.id), "x").lines.filter((l) => ["purchases", "gst_blocked", "gst_nogstin"].includes(l.acc)).map((l) => l.p))); }
});

test("a supplier's payments: first, by voucher, by one tap (day and amount from the app's own line)", () => {
  const p = (o) => ({ id: "p", paid_paise: 0, notes: "", bill_date: null, created_at: "2026-05-01T06:30:00.000Z", ...o });
  assert.deepEqual(B.paidParts(p({}), 0, 0), []); assert.deepEqual(B.paidParts(p({ paid_paise: 5000 }), 0, 0), [{ id: "purchase:p:first", day: "2026-05-01", paise: 5000 }]);
  const n = "Box 3 · Paid ₹1,250 on 2026-06-02 (Asha) · Paid ₹300 on 2026-06-09 (Asha) · Paid ₹300 on 2026-06-09 (Asha)";
  assert.deepEqual(B.paidParts(p({ paid_paise: 400000, notes: n }), 100000, 50000).map((x) => [x.id, x.day, x.paise]), [["purchase:p:first", "2026-05-01", 65000], ["purchase:p:2026-06-02:1,250", "2026-06-02", 125000], ["purchase:p:2026-06-09:300", "2026-06-09", 30000], ["purchase:p:2026-06-09:300:2", "2026-06-09", 30000]]);
  assert.deepEqual(B.paidParts(p({ paid_paise: 125040, notes: n.slice(0, 40) }), 0, 0).map((x) => x.paise), [125040]);      // the app wrote whole rupees
  assert.equal(sumOf(B.paidParts(p({ paid_paise: 99, notes: n }), 0, 0).map((x) => x.paise)), 99);                          // never more than was paid
});

test("salary belongs to its month, an advance counts only when it was given", () => {
  assert.equal(B.slipMonth("December 2026", "2027-01-05"), "2026-12"); assert.equal(B.slipMonth("दिसंबर 2026", "2027-01-05"), "2026-12"); assert.equal(B.slipMonth("Salary 11/2026", "2026-12-05"), "2026-11"); assert.equal(B.slipMonth("Dec", "2027-01-05"), "2026-12"); assert.equal(B.slipMonth("Bonus", "2027-01-05"), "2027-01");
  for (const [title, made, want] of [["Mayank Nov 2026", "2026-12-05", "2026-11"], ["Junaid October 2026", "2026-11-01", "2026-10"], ["Margin bonus Nov 2026", "2026-12-01", "2026-11"], ["2026-11", "2026-12-05", "2026-11"], ["Bonus 2026-27", "2026-12-05", "2026-12"], ["मानव नवम्बर 2026", "2026-12-05", "2026-11"], ["राजन", "2026-12-05", "2026-12"],
    ["फ़रवरी 2027", "2027-03-01", "2027-02"], ["अक्तूबर", "2026-11-01", "2026-10"], ["Decmber 2026", "2027-01-05", "2026-12"], ["paid in Jan for Dec 2026", "2027-01-05", "2026-12"], ["Sept. 2026", "2026-10-01", "2026-09"], ["30/11/2026", "2026-12-01", "2026-11"], ["Nov-26", "2026-12-01", "2026-11"], ["May", "2026-06-01", "2026-05"], ["मई 2026", "2026-06-01", "2026-05"]]) assert.equal(B.slipMonth(title, made), want, title);
  assert.equal(B.monthEnd("2028-02"), "2028-02-29");
  const slip = (o, d) => ({ id: "s1", title: "June 2026", person: "TEST Dinesh", phone: "", day: null, status: "due", created_at: "2026-07-05T06:00:00Z", ...o, data: { basic: 1000000, advance: 200000, pf: 60000, ...d } });
  const make = (o) => B.buildBooks({ setup: B.newSetup("2026-12-28"), stateCode: OWN, today: "2026-12-28", bills: [], purchases: [], papers: [], expenses: [], jobs: [], slips: [], items: [], accounts: [], vouchers: [], opening: [], moved: {}, ...o });
  const due = make({ slips: [slip({}, {})] }); assert.deepEqual(due.entries.map((e) => [e.day, e.lines.map((l) => [l.acc, l.p])]), [["2026-06-30", [["salary", 800000], ["salary_pay", -740000], ["pf_pay", -60000]]]]);
  const adv = { id: "v", kind: "payment", code: "V/1", day: "2026-06-10", lines: [{ acc: "staff_adv", party: "n:test dinesh", p: 200000 }, { acc: "cash", p: -200000 }], who: "", about: "", ref: "", ca: false, cancelled: false, created_at: "", created_by_name: "", src: "" };
  const paid = make({ slips: [slip({ status: "paid", day: "2026-07-06" }, { expenseId: "e1", mode: "bank" })], vouchers: [adv], expenses: [{ id: "e1", day: "2026-07-07", category: "salary", amount_paise: 740000, mode: "cash", note: "", created_at: "2026-07-07T06:00:00Z" }] });
  assert.deepEqual(paid.entries.map((e) => [e.id, e.day, e.lines.map((l) => [l.acc, l.p])]), [["voucher:v", "2026-06-10", [["staff_adv", 200000], ["cash", -200000]]], ["slip:s1", "2026-06-30", [["salary", 1000000], ["salary_pay", -740000], ["pf_pay", -60000], ["staff_adv", -200000]]], ["expense:e1", "2026-07-06", [["salary_pay", 740000], ["bank:main", -740000]]]]);
  assert.equal(B.duesOf(paid, "staff_adv", "2026-07-31").length, 0); assert.equal(B.duesOf(paid, "salary_pay", "2026-07-31").length, 0); assert.equal(B.duesOf(paid, "salary_pay", "2026-07-01")[0].party.name, "TEST Dinesh");
});

test("an advance comes off the salary only up to what was earned, and only one that was given by then", () => {
  const RS = 100, slip = (id, title, data, o = {}) => ({ id, title, person: "TEST Dinesh", phone: "", day: null, status: "due", created_at: `${B.monthEnd(B.slipMonth(title, "2026-12-01"))}T12:00:00Z`, ...o, data: { basic: 10000 * RS, ...data } });
  const adv = (id, day, rs, o = {}) => ({ id, kind: "payment", code: "", day, lines: [{ acc: "staff_adv", party: "n:test dinesh", p: rs * RS }, { acc: "cash", p: -rs * RS }], who: "", about: "", ref: "", ca: false, cancelled: false, created_at: `${day}T06:00:00Z`, created_by_name: "", src: "", ...o });
  const make = (o) => B.buildBooks({ setup: { ...B.newSetup("2026-12-28"), begin: "2026-04-01" }, stateCode: OWN, today: "2026-12-28", bills: [], purchases: [], papers: [], expenses: [], jobs: [], slips: [], items: [], accounts: [], vouchers: [], opening: [], moved: {}, ...o });
  const on = (b, acc, day = "2026-12-28") => B.balOf(S.standingOn(b, day), acc) / RS, seen = (b) => ["salary", "salary_pay", "pf_pay", "tds_pay", "staff_adv"].map((k) => on(b, k));
  // The whole salary was given before: it is a salary all the same, and the advance is worked off.
  assert.deepEqual(seen(make({ slips: [slip("a", "November 2026", { advance: 10000 * RS })], vouchers: [adv("v", "2026-11-10", 10000)] })), [10000, 0, 0, 0, 0]);
  // More was given than earned: what is over stays with the worker.
  assert.deepEqual(seen(make({ slips: [slip("a", "November 2026", { advance: 12000 * RS })], vouchers: [adv("v", "2026-11-10", 12000)] })), [10000, 0, 0, 0, 2000]);
  assert.deepEqual(seen(make({ slips: [slip("a", "November 2026", { pf: 1200 * RS, advance: 12000 * RS })], vouchers: [adv("v", "2026-11-10", 12000)] })), [10000, 0, -1200, 0, 3200]);
  assert.deepEqual(seen(make({ slips: [slip("a", "November 2026", { cut: 9000 * RS, tds: 500 * RS, advance: 5000 * RS })], vouchers: [adv("v", "2026-11-10", 5000)] })), [1000, 0, 0, -500, 4500]);
  // An advance that nobody wrote: the smaller amount is the salary. One given long after the slip changes nothing in it, and is there for the next one.
  const nov = slip("a", "November 2026", { advance: 1000 * RS }), dec = slip("b", "December 2026", { advance: 2000 * RS }, { created_at: "2026-12-28T06:00:00Z" }), late = adv("v", "2026-12-10", 2000);
  assert.equal(on(make({ slips: [nov] }), "salary", "2026-11-30"), 9000); assert.equal(on(make({ slips: [nov], vouchers: [late] }), "salary", "2026-11-30"), 9000);
  const both = make({ slips: [dec, { ...nov, status: "paid", day: "2026-12-05" }], vouchers: [late], today: "2026-12-31" }); assert.deepEqual([on(both, "salary", "2026-11-30"), on(both, "salary", "2026-12-31"), on(both, "staff_adv", "2026-12-31")], [9000, 19000, 0]);
  // Given on the 3rd, taken off the salary of the month before when that was paid on the 7th.
  const seventh = { ...slip("a", "November 2026", { advance: 2000 * RS }), status: "paid", day: "2026-12-07" }; assert.deepEqual([on(make({ slips: [seventh], vouchers: [adv("v", "2026-12-03", 2000)] }), "salary", "2026-11-30"), on(make({ slips: [seventh], vouchers: [adv("v", "2026-12-03", 2000)] }), "staff_adv")], [10000, 0]);
  // The slip of the earlier month first, whichever was written first.
  const two = make({ slips: [slip("b", "November 2026", { advance: 1500 * RS }, { created_at: "2026-11-30T05:00:00Z" }), slip("a", "October 2026", { advance: 1500 * RS }, { created_at: "2026-12-01T05:00:00Z" })], vouchers: [adv("v", "2026-10-10", 2000)] }); assert.deepEqual([on(two, "salary", "2026-10-31"), on(two, "salary"), on(two, "staff_adv")], [10000, 19000, 0]);
  // A locked month keeps what its lock kept: nothing given, taken back or paid since moves it.
  const shut = (keep) => ({ to: "2026-11-30", at: { "2026-11": "2026-12-02T06:00:00Z" }, ...(keep ? { keep: { "2026-11": { goods: 0, adv: keep } } } : {}) }), known = adv("w", "2026-12-01", 1000);
  for (const [keep, want] of [[{}, 9000], [{ a: 1000 * RS }, 10000]]) for (const o of [{}, { vouchers: [known] }, { vouchers: [known], slips: [{ ...nov, status: "paid", day: "2026-12-05" }] }, { vouchers: [{ ...known, cancelled: true }] }]) assert.equal(on(make({ slips: [nov], locks: shut(keep), ...o }), "salary", "2026-11-30"), want);
});

test("wear of machines: half in a short first year, by days the company way, never below 5%", () => {
  const it = { cls: "machine", cost: 10000000, bought: "2026-06-01", way: "it", bp: 1500, life: 15 };
  assert.deepEqual(A.wearYears(it, null, "2026-04-01", 2028).map((y) => [y.year, y.wear, y.close]), [[2026, 1500000, 8500000], [2027, 1275000, 7225000], [2028, 1083800, 6141200]]);
  assert.equal(A.wearYears({ ...it, bought: "2026-10-03" }, null, "2026-04-01", 2026)[0].wear, 1500000); assert.equal(A.wearYears({ ...it, bought: "2026-10-04" }, null, "2026-04-01", 2026)[0].wear, 750000);   // 180 days, 179 days
  assert.equal(A.wearYears({ ...it, used: "2026-12-01" }, null, "2026-04-01", 2026)[0].wear, 750000);
  // Bought in one year, used first in a later one: nothing before that day; the half rate of the income tax is only for the year it was bought in.
  const idle = { ...it, cost: 100_000_00, bought: "2027-03-20", used: "2027-06-01" }, wear = (a, to) => A.wearYears(a, null, "2026-04-01", to).map((y) => y.wear); assert.deepEqual(wear({ ...idle, way: "slm", life: 10 }, 2028), [0, 7_917_00, 9_500_00]); assert.deepEqual(wear({ ...idle, way: "it", bp: 1500, used: "2028-11-01" }, 2028), [0, 0, 15_000_00]);
  assert.deepEqual(A.wearYears({ ...it, sold: "2027-08-01", got: 8000000 }, null, "2026-04-01", 2030).map((y) => [y.wear, y.out, y.close, y.gain]), [[1500000, 0, 8500000, 0], [0, 8500000, 0, -500000]]);
  assert.equal(A.wdvBp(15), 1810); assert.equal(A.wdvBp(3), 6316); assert.equal(A.wdvBp(8), 3123);
  const slm = { ...it, way: "slm", life: 5, bought: "2026-04-01" }, y = A.wearYears(slm, null, "2026-04-01", 2034); assert.deepEqual(y.slice(0, 5).map((x) => x.wear), [1900000, 1900000, 1900000, 1900000, 1900000]); assert.equal(y[8].close, 500000);
  assert.equal(A.wearYears({ ...it, way: "wdv", bp: 1810 }, 5000000, "2026-10-01", 2026)[0].wear, Math.round((5000000 * 0.181 * 182) / 365 / 100) * 100);   // books begin in October: half a year
  assert.equal(A.cleanAsset({ cost: 5 }), null); assert.deepEqual(A.cleanAsset({ cls: "Machine!", cost: "100000", bought: "2026-06-01", bp: 99999, from: "bank:b1; drop", vendor: " TEST  Co ", gst: { cgst: 9000, sgst: 9000 } }), { cls: "achine", cost: 100000, bought: "2026-06-01", way: "it", bp: 10000, life: 0, vendor: "TEST Co", gst: { igst: 0, cgst: 9000, sgst: 9000 } });
});

test("a loan: EMI, interest on what is left, the last one only the rest", () => {
  assert.equal(A.emiFor(10000000, 1200, 12), 888500); assert.equal(A.emiFor(1200000, 0, 12), 100000); assert.equal(A.addMonthsTo("2026-01-31", 1), "2026-02-28"); assert.equal(A.addMonthsTo("2026-11-15", 14), "2028-01-15");
  const e = A.emisOf({ bp: 1200, emi: 888500, first: "2026-05-10" }, 10000000, "2026-04-01", "2028-01-01"); assert.equal(e.length, 12); assert.equal(e[0].interest, 100000); assert.equal(sumOf(e.map((x) => x.principal)), 10000000); assert.equal(e[11].left, 0); assert.ok(e[11].paise <= 888500);
  assert.equal(A.emisOf({ bp: 1200, emi: 888500, first: "2026-05-10" }, 10000000, "2026-04-01", "2026-07-09").length, 2); assert.equal(A.emisOf({ bp: 1200, emi: 50000, first: "2026-05-10" }, 10000000, "2026-04-01", "2028-01-01").length, 1);
});

test("a loan closed early, a part paid early, more drawn, put away: the bank takes no EMI that is not owed", () => {
  const TO = "2026-12-28", data = { lender: "TEST Bank", day: "2026-04-10", principal: 12000000, bp: 1200, emi: 1066200, first: "2026-05-10", from: "bank:main", into: "bank:main", auto: true, secured: false }, by = (id, day, lines) => ({ id, kind: "payment", code: "", day, lines, who: "", about: "", ref: "", ca: false, cancelled: false, created_at: `${day}T06:00:00Z`, created_by_name: "", src: "" });
  const make = (vouchers, more = {}) => B.buildBooks({ setup: { ...B.newSetup(TO), begin: "2026-04-01" }, stateCode: OWN, today: TO, bills: [], purchases: [], papers: [], expenses: [], jobs: [], slips: [], items: [], accounts: [{ id: "L1", kind: "loan", name: "TEST Loan", opening: null, data: { ...data, ...more }, active: true }], vouchers, opening: [{ acc: "bank:main", p: 50000000 }], moved: {} });
  const at = (b) => { const bal = S.standingOn(b, TO); return [b.entries.filter((e) => e.src === "emi").length, B.balOf(bal, "loan:L1"), B.balOf(bal, "interest")]; }, rest = make([]).entries.filter((e) => e.src === "emi").slice(0, 3).reduce((a, e) => a - e.lines[0].p, 12000000);
  assert.deepEqual(at(make([])).slice(0, 1), [8]); assert.equal(rest, 9132919);
  // All of it paid on 15 July: three EMIs were taken before, and none after.
  const closed = make([by("c", "2026-07-15", [{ acc: "loan:L1", p: rest }, { acc: "bank:main", p: -rest }])]); assert.deepEqual(at(closed), [3, 0, 331519]);
  // The bank's own last figure is some paise more or less: that is no loan any more.
  assert.deepEqual(at(make([by("c", "2026-07-15", [{ acc: "loan:L1", p: rest - 60 }, { acc: "bank:main", p: 60 - rest }])])), [3, -60, 331519]); assert.equal(at(make([by("c", "2026-07-15", [{ acc: "loan:L1", p: rest + 40000 }, { acc: "bank:main", p: -rest - 40000 }])]))[0], 3);
  // ₹60,000 early: less interest from August on, and the last EMI is what is left.
  const part = make([by("c", "2026-07-15", [{ acc: "loan:L1", p: 6000000 }, { acc: "bank:main", p: -6000000 }])]).entries.filter((e) => e.src === "emi"); assert.equal(part[3].lines.find((l) => l.acc === "interest").p, Math.round((rest - 6000000) / 100)); assert.equal(part.length, 6); assert.equal(sumOf(part.map((e) => e.lines[0].p)), 6000000);
  // More drawn on the same loan in September, after it was paid back: the EMIs begin again.
  const again = make([by("c", "2026-07-15", [{ acc: "loan:L1", p: rest }, { acc: "bank:main", p: -rest }]), by("d", "2026-09-20", [{ acc: "bank:main", p: 2000000 }, { acc: "loan:L1", p: -2000000 }])]).entries.filter((e) => e.src === "emi"); assert.deepEqual(again.map((e) => e.day.slice(5)), ["05-10", "06-10", "07-10", "10-10", "11-10"]);
  // Closed with a day: what is still owed then stands there, and nothing leaves the bank by itself. The balance sheet has it as due.
  const away = make([], { until: "2026-07-31" }); assert.deepEqual(at(away), [3, -rest, 331519]); assert.equal(A.cleanLoan({ ...data, until: "2026-07-31" }).until, "2026-07-31"); assert.equal(A.cleanLoan({ ...data, until: "2026-03-31" }).until, undefined);
});

test("an expense is paid from where it says, whatever words its reference has", () => {
  const make = (o) => B.buildBooks({ setup: { ...B.newSetup("2026-12-28"), begin: "2026-04-01" }, stateCode: OWN, today: "2026-12-28", bills: [], purchases: [], papers: [], expenses: [], jobs: [], slips: [], items: [], accounts: [], vouchers: [], opening: [], moved: {}, ...o });
  const spent = { id: uid(1, 4), day: "2026-12-05", category: "other", amount_paise: 800000, mode: "bank", note: "", store: "", created_at: "2026-12-05T06:00:00Z" }, slip = (ref) => ({ id: uid(2, 4), kind: "voucher", code: "VO/1", status: "open", party_name: "TEST Finance", party_phone: "", party_gstin: "", lines: [], total_paise: 800000, meta: { mode: "bank", ref }, purchase_id: null, expense_id: spent.id, created_at: "2026-12-05T06:00:00Z" });
  for (const ref of ["", "EMI Dec 2026", "Razorpay pay_TEST"]) assert.deepEqual(make({ expenses: [spent], papers: [slip(ref)] }).entries.map((e) => e.lines.filter((l) => l.p < 0).map((l) => [l.acc, l.p])), [[["bank:main", -800000]]], ref);
});

test("an old phone in exchange is paid by its bill; when the bill is cancelled its value is owed to the customer, and nothing hangs between the accounts", () => {
  let seen = 0;
  for (const { seed, shop, b } of SHOPS) {
    const f = shop.facts, to = shop.days.to, end = A.addDays(to, 1), of = (p) => f.bills.find((x) => x.code === p.bill_no), owes = (x, p) => -B.balOf(B.balancesOn(x, end), "suppliers", x.keyOf.s({ name: p.supplier_name, phone: p.supplier_phone, gstin: "" }));
    assert.equal(B.balOf(B.balancesOn(b, end), "exchange"), 0, `${seed}`); const p = f.purchases.find((x) => x.notes.startsWith("Old phone") && istDate(x.created_at) >= shop.days.begin && of(x).status !== "cancelled" && !f.bills.some((r) => r.ref_bill_id === of(x).id)); if (!p) continue; seen += 1;
    // Cancelled, and as the server reads it: a cancelled bill does not come along at all.
    const now = B.buildBooks({ ...f, bills: f.bills.filter((x) => x.code !== p.bill_no) }); assert.equal(owes(B.buildBooks({ ...f, bills: f.bills.map((x) => (x.code === p.bill_no ? { ...x, status: "cancelled" } : x)) }), p), owes(now, p));
    assert.equal(B.balOf(B.balancesOn(now, end), "exchange"), 0); assert.equal(owes(now, p) - owes(b, p), p.paid_paise); const doc = agesOf(now, f, "suppliers", to).rows.flatMap((r) => r.docs).find((d) => d.no === p.bill_no); assert.equal(doc?.left, p.paid_paise, "it stands on the list of those to pay");
    // The phone goes back with a debit note: nobody owes anybody anything.
    const note = { id: uid(910100), kind: "debit", code: "DN/9", status: "open", party_name: p.supplier_name, party_phone: p.supplier_phone, party_gstin: "", lines: p.lines.map((l) => ({ ...l, price: l.cost, discount: 0, unitId: "" })), total_paise: p.total_paise, meta: { adjusted: 0 }, purchase_id: p.id, bill_id: null, expense_id: null, created_at: `${to}T06:00:00Z` };
    assert.equal(owes(B.buildBooks({ ...f, bills: f.bills.filter((x) => x.code !== p.bill_no), papers: [...f.papers, note] }), p), owes(b, p));
  }
  assert.ok(seen >= 3, `${seen}`);
});

test("a ledger runs from its opening to its close; a person's page is part of it", () => {
  const { b, shop } = SHOPS[1], from = "2026-07-01", to = "2026-09-30", t = new Map(B.trialByAcc(B.trialOf(b, from, to)).map((x) => [x.acc, x]));
  for (const key of ["cash", "bank:b1", "customers", "suppliers", "sales", "in_cgst"]) { const l = B.ledgerOf(b, key, null, from, to), x = t.get(key); assert.equal(l.open, x.open); assert.equal(l.close, x.close, key); assert.equal(l.open + l.dr - l.cr, l.close); if (l.rows.length) assert.equal(l.rows.at(-1).bal, l.close); assert.ok(l.rows.every((r) => r.with.length > 0)); }
  const all = [...b.parties.c.keys()].map((k) => B.ledgerOf(b, "customers", k, from, to)); assert.equal(sumOf(all.map((l) => l.close)), t.get("customers").close);
  assert.ok(shop.days.to > to);
});

test("nothing typed, nothing there: quiet empty books", () => {
  const b = B.buildBooks({ setup: B.newSetup("2026-12-28"), stateCode: "", today: "2026-12-28", bills: [], purchases: [], papers: [], expenses: [], jobs: [], slips: [], items: [], accounts: [], vouchers: [], opening: [], moved: {} });
  assert.equal(b.setup.begin, "2026-04-01"); assert.deepEqual(b.entries, []); assert.deepEqual(b.opening, []); assert.equal([...S.standingOn(b, "2026-12-28").values()].flatMap((m) => [...m.values()]).some(Boolean), false); assert.equal(S.profitLoss(b, "2026-04-01", "2026-12-28").net, 0); assert.deepEqual(B.trialOf(b, "2026-12-01", "2026-12-31"), []);
  assert.deepEqual(B.shareOut(100, [1, 1, 1]), [33, 33, 34]); assert.deepEqual(B.shareOut(-100, [6000, 4000]), [-60, -40]); assert.equal(istDate("2026-03-31T19:00:00Z"), "2026-04-01");
});
