// Locked months of the books: what is written later counts later, a locked month never moves, and if it does after all the page says
// where. Run on made-up shops (books-sample.mjs). Run: node --test src/lib/books-locks.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
import { makeShop, OWN, uid } from "./books-sample.mjs";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const B = await jiti.import("./books.ts"), K = await jiti.import("./books-stock.ts"), S = await jiti.import("./books-statements.ts"), L = await jiti.import("./books-locks.ts"), N = await jiti.import("./books-months.ts"), P = await jiti.import("./books-setup.ts"), A = await jiti.import("./books-assets.ts");
const G = await jiti.import("./gst.ts"), M = await jiti.import("./mobile.ts"), R = await jiti.import("./mobile-reports.ts"), J = await jiti.import("./mobile-repair.ts");

const sumOf = (xs) => xs.reduce((a, x) => a + x, 0), copy = (x) => structuredClone(x);
const books = (shop, more = {}) => { const st = K.stockBook(shop.stock); return B.buildBooks({ ...shop.facts, stockAt: (d) => st.on(d).total, ...more }); };
const frozen = (b, to) => N.monthsOf(b.setup.begin, to).filter((m) => L.endOf(m) <= to).map((m) => N.snapOf(b, m));
const lock = (month, at) => L.locksOf([{ month, locked_at: at }]);

test("a lock closes its month and all before it; the earliest lock counts", () => {
  const k = L.locksOf([{ month: "2026-04", locked_at: "2026-06-02T05:00:00Z" }, { month: "2026-05", locked_at: "2026-06-02T05:00:00Z" }, { month: "2026-06", locked_at: "2026-07-10T05:00:00Z" }, { month: "2026-07", locked_at: null }]);
  assert.equal(k.to, "2026-06-30"); assert.equal(L.shutAt(k, "2026-04"), "2026-06-02T05:00:00Z"); assert.equal(L.shutAt(k, "2026-06"), "2026-07-10T05:00:00Z"); assert.equal(L.shutAt(k, "2026-07"), "");
  // Only June kept a time (the months before it were locked with it): they are as closed as June.
  assert.equal(L.shutAt(lock("2026-06", "2026-07-10T05:00:00Z"), "2026-04"), "2026-07-10T05:00:00Z");
  assert.deepEqual(L.locksOf([]), L.NO_LOCKS); assert.equal(L.firstFree(L.NO_LOCKS, "2026-04-01"), "2026-04-01"); assert.equal(L.firstFree(k, "2026-04-01"), "2026-07-01");
});

test("a paper counts on its own day, unless its month was locked before it was written", () => {
  const k = lock("2026-06", "2026-07-10T05:00:00Z"), day = (d, w) => L.countDay(d, w, k);
  assert.equal(day("2026-06-20", "2026-06-21T05:00:00Z"), "2026-06-20"); assert.equal(day("2026-06-20", "2026-07-10T04:59:59Z"), "2026-06-20"); assert.equal(day("2026-06-20", "2026-07-10T05:00:01Z"), "2026-07-10");
  assert.equal(day("2026-06-20", "2026-08-01T20:00:00Z"), "2026-08-02", "the day in India"); assert.equal(day("2026-07-02", "2026-08-01T05:00:00Z"), "2026-07-02", "July is open"); assert.equal(day("2026-06-20", undefined), "2026-06-20"); assert.equal(L.countDay("2026-06-20", "2026-08-01T05:00:00Z", null), "2026-06-20");
  assert.ok(L.isShut(k, "2026-06-20", "2026-06-21T05:00:00Z")); assert.ok(!L.isShut(k, "2026-06-20", "2026-08-01T05:00:00Z")); assert.ok(L.isShut(k, "2026-06-30")); assert.ok(!L.isShut(k, "2026-07-01")); assert.ok(!L.isShut(L.NO_LOCKS, "2020-01-01"));
  // Locked on the last day of the month itself is not possible in the app; even then nothing goes back in time.
  assert.equal(L.countDay("2026-06-20", "2026-06-15T05:00:00Z", k), "2026-06-20");
  for (const s of [L.lockedDay(k), L.lockedPaper("2026-06-20"), L.lockedPaper("2026-06-20", { en: "Use this.", hi: "यह करें।" })]) assert.ok(s.en && s.hi && !/undefined/.test(s.en + s.hi)); assert.match(L.lockedDay(k).en, /up to 30 June 2026/); assert.match(L.lockedPaper("2026-06-20").hi, /जून 2026/);
});

test("papers written after the lock: a locked month stays as it was to the paisa, and nothing is lost", () => {
  for (const seed of [1, 3, 7]) {
    const shop = makeShop({ M, G }, seed, { to: "2026-12-28", entity: seed === 3 ? "firm" : "prop" }), at = "2026-11-05T06:00:00.000Z", k = lock("2026-10", at), before = books(shop, { locks: k }), was = frozen(before, k.to);
    const f = copy(shop.facts), p = f.purchases.find((x) => x.gst && !x.gst.rcm && B.purchaseDay(x) > "2026-06-01" && B.purchaseDay(x) < k.to), written = "2026-12-20T07:00:00.000Z";
    f.purchases.push({ ...copy(p), id: uid(900001), bill_no: "LATE/1", bill_date: "2026-08-14", created_at: written, notes: "" });
    f.expenses.push({ ...copy(f.expenses[0]), id: uid(900002), day: "2026-09-30", category: "rent", amount_paise: 123400, mode: "cash", note: "", created_at: written });
    f.slips.push({ id: uid(900003), title: "August 2026", person: "TEST Late", phone: "", day: null, status: "topay", data: { basic: 900000 }, created_at: written });
    const now = books(shop, { ...f, locks: k }), of = (id) => now.entries.find((e) => e.id === id);
    assert.deepEqual(frozen(now, k.to), was, `${seed} the locked months`); assert.ok(N.sameUpTo(before, now, k.to));
    const b = of(`purchase:${uid(900001)}`), e = of(`expense:${uid(900002)}`), s = of(`slip:${uid(900003)}`);
    assert.deepEqual([b.day, b.late, e.day, e.late, s.day, s.late], ["2026-12-20", "2026-08-14", "2026-12-20", "2026-09-30", "2026-12-20", "2026-08-31"]);
    assert.equal(of(`purchase:${uid(900001)}:first`)?.day ?? "2026-12-20", "2026-12-20", "what was paid with it moves with it");
    assert.equal(sumOf(B.trialOf(now, "2026-04-01", "2026-12-28").map((x) => x.close)), 0); assert.ok(!before.entries.some((x) => x.late));
    // The profit report has the expense on its own day: the difference has its name.
    const st = K.stockBook({ ...shop.stock, purchases: f.purchases });
    for (const [from, to] of [["2026-09-01", "2026-09-30"], ["2026-12-01", "2026-12-28"], ["2026-04-01", "2026-12-28"]]) {
      const w = S.explainProfit(now, f, st, from, to); assert.equal(w.report + sumOf(w.lines.map((l) => l.p)), w.books, `${seed} ${from}`);
      assert.equal(w.lines.find((l) => l.key === "late")?.p ?? 0, { "2026-09-01": 123400, "2026-12-01": -123400 }[from] ?? 0);
    }
    // Without the lock the same papers stand on their own days.
    assert.equal(books(shop, f).entries.find((x) => x.id === `purchase:${uid(900001)}`).day, "2026-08-14");
  }
});

/** A shop with one kind of cover at ₹100, 100 pieces on the first morning. */
const COVER = uid(700001), cover = (o = {}) => ({ id: COVER, name: "Cover", kind: "accessory", qty: 80, cost_paise: 10000, serial: false, ...o }), piece = (qty, price, cost) => ({ itemId: COVER, name: "Cover", hsn: "3926", qty, price, discount: 0, gstBp: 0, imei: "", unitId: "", warrantyMonths: 0, cost });
const sold = { id: uid(700002), kind: "sale", status: "paid", code: "INV/1", customer_name: "", customer_phone: "", customer_gstin: "", customer_state: "", lines: [piece(20, 20000, 10000)], payments: [{ mode: "cash", paise: 400000, ref: "", at: "2026-10-10T06:00:00.000Z" }], discount_paise: 0, balance_paise: 0, gst_on: false, created_at: "2026-10-10T06:00:00.000Z", ref_bill_id: null };
const covers = (today, goods, more = {}) => { const { purchases = [], locks, ...rest } = more, st = K.stockBook({ bills: [sold], purchases, papers: [], goods, units: [], openJobs: [], locks }); return B.buildBooks({ setup: { ...B.newSetup(today), begin: "2026-04-01" }, stateCode: OWN, today, bills: [sold], purchases, papers: [], expenses: [], jobs: [], slips: [], items: goods.map((g) => ({ id: g.id, kind: g.kind })), accounts: [], vouchers: [], opening: [], moved: {}, stockAt: (d) => st.on(d).total, locks, ...rest }); };
/** Locked as the server does it: each month with what it kept, the goods of the first morning among the opening balances. */
const shutUp = (b, month, at) => ({ locks: L.locksOf(N.monthsOf(b.setup.begin, `${month}-28`).map((m) => ({ month: m, locked_at: at, keep: JSON.parse(JSON.stringify(N.snapOf(b, m))).keep }))), opening: [{ acc: "stock", p: b.opening.find((l) => l.acc === "stock")?.p ?? 0 }] });
const gain = (b, from, to) => S.profitLoss(b, from, to).net / 100, first = (b) => ["stock", "capital"].map((k) => B.balOf(B.balancesOn(b, "2026-04-01"), k) / 100);

test("a count, a cost or an item put right after the lock: the locked year stays, the difference is a loss or a gain after it", () => {
  const April = "2027-04-05T06:00:00.000Z", was = covers("2027-04-05", [cover()]), YEAR = ["2026-04-01", "2027-03-31"], NEXT = ["2027-04-01", "2027-05-20"]; assert.deepEqual([gain(was, ...YEAR), first(was)], [2000, [10000, -10000]]); const shut = shutUp(was, "2027-03", April);
  // 70 instead of 80 are found on the shelf in May; the cost is typed anew; a new item comes in with a count.
  for (const [goods, next, why] of [[[cover({ qty: 80 })], 0, "nothing"], [[cover({ qty: 70 })], -1000, "a shortage"], [[cover({ cost_paise: 12000 })], 1600, "another cost"], [[cover(), cover({ id: uid(700009), name: "New", qty: 40, cost_paise: 50000 })], 20000, "a new item"]]) {
    const now = covers("2027-05-20", goods, shut); assert.deepEqual([gain(now, ...YEAR), first(now), gain(now, ...NEXT), now.stockAt("2027-03-31") / 100], [2000, [10000, -10000], next, 8000], why); assert.ok(N.sameUpTo(was, now, "2027-03-31"), why); assert.deepEqual(frozen(now, "2027-03-31"), frozen(was, "2027-03-31"), why);
    assert.equal(sumOf([...B.balancesOn(now, "2027-05-21").keys()].map((k) => B.balOf(B.balancesOn(now, "2027-05-21"), k))), 0);
  }
  // The same inside a year: April to November locked in December.
  const dec = covers("2026-12-05", [cover()]), half = shutUp(dec, "2026-11", "2026-12-05T06:00:00.000Z"), less = covers("2026-12-28", [cover({ qty: 70 })], half); assert.deepEqual([gain(less, "2026-04-01", "2026-11-30"), gain(less, "2026-12-01", "2026-12-28"), gain(less, "2026-04-01", "2026-12-28")], [2000, -1000, 1000]);
  assert.deepEqual(["2026-04-01", "2026-10-09", "2026-10-10", "2026-10-31", "2026-11-30", "2026-12-01"].map((d) => less.stockAt(d) / 100), [10000, 10000, 8000, 8000, 8000, 7000], "a day inside a locked month too");
  // Opened again up to September: what the lock of a month kept goes with it, the first morning stays.
  const back = { ...half, locks: L.locksOf(Object.entries(half.locks.keep).filter(([m]) => m <= "2026-08").map(([month, keep]) => ({ month, locked_at: "2026-12-05T06:00:00.000Z", keep }))) }, open = covers("2026-12-28", [cover({ qty: 70 })], back); assert.deepEqual([first(open)[0], open.stockAt("2026-08-31") / 100, open.stockAt("2026-09-30") / 100, gain(open, "2026-04-01", "2026-12-28")], [10000, 10000, 9000, 1000]);
  // A lock from before this was kept, or nothing locked: worked back from today's list as before.
  assert.equal(L.goodsAt((d) => d.length, null)("2026-04-01"), 10); assert.equal(covers("2026-12-28", [cover({ qty: 70 })], { locks: lock("2026-11", "2026-12-05T06:00:00.000Z") }).stockAt("2026-10-31"), 700000); assert.equal(first(covers("2026-12-28", [cover({ qty: 70 })]))[0], 9000);
});

test("a purchase typed after its month was locked: goods and cost count on the same day", () => {
  const buy = (day, written) => ({ id: uid(700010), supplier_name: "TEST Wholesale", supplier_phone: "", supplier_gstin: "", bill_no: "L/1", bill_date: day, status: "received", lines: [{ itemId: COVER, name: "Cover", qty: 500, cost: 10000, imeis: [] }], total_paise: 5000000, paid_paise: 0, gst: null, notes: "", created_at: written });
  for (const [day, written, month, at, end, until] of [["2026-10-20", "2026-11-10T06:00:00.000Z", "2026-10", "2026-11-05T06:00:00.000Z", "2026-10-31", "2026-12-28"], ["2027-03-20", "2027-04-10T06:00:00.000Z", "2027-03", "2027-04-05T06:00:00.000Z", "2027-03-31", "2027-05-20"]]) {
    const was = covers(at.slice(0, 10), [cover()]), shut = shutUp(was, month, at), now = covers(until, [cover({ qty: 580 })], { ...shut, purchases: [buy(day, written)] }), e = now.entries.find((x) => x.src === "purchase"); assert.deepEqual([e.day, e.late], [written.slice(0, 10), day]);
    assert.deepEqual([gain(now, "2026-04-01", end), gain(now, A.addDays(end, 1), until), now.stockAt(end) / 100, now.stockAt(written.slice(0, 10)) / 100], [2000, 0, 8000, 58000], day); assert.ok(N.sameUpTo(was, now, end));
    // Without what the lock kept, too: the goods themselves wait for the day the purchase was written.
    const st = K.stockBook({ bills: [sold], purchases: [buy(day, written)], papers: [], goods: [cover({ qty: 580 })], units: [], openJobs: [], locks: lock(month, at) }); assert.deepEqual([st.on(end).total, st.on(written.slice(0, 10)).total], [800000, 5800000]); assert.equal(st.net({ itemId: COVER, unitId: "", qty: 1, cost: 10000 }, end), 10000);
  }
});

test("an account made by hand that changes its group changes a locked month: seen, and said", () => {
  const own = (g) => ({ id: uid(700020), kind: "ledger", name: "TEST Shop deposit", opening: null, data: { g }, active: true }), paid = { id: uid(700021), kind: "payment", code: "V/1", day: "2026-10-05", lines: [{ acc: `ledger:${uid(700020)}`, p: 5000000 }, { acc: "cash", p: -5000000 }], who: "", about: "", ref: "", ca: false, cancelled: false, created_at: "2026-10-05T06:00:00Z", created_by_name: "", src: "hand" };
  const make = (g, today = "2026-12-28") => covers(today, [cover()], { accounts: [own(g)], vouchers: [paid] }), a = make("expenses"), b = make("deposits"); assert.deepEqual([gain(a, "2026-04-01", "2026-11-30"), gain(b, "2026-04-01", "2026-11-30")], [-48000, 2000]);
  assert.ok(!N.sameUpTo(a, b, "2026-11-30")); assert.ok(N.sameUpTo(a, b, "2026-10-04"), "before its first entry nothing changes"); assert.ok(N.sameUpTo(a, make("expenses"), "2026-11-30")); assert.notEqual(N.monthSum(a, "2026-10"), N.monthSum(b, "2026-10"));
  const snap = JSON.parse(JSON.stringify(N.snapOf(a, "2026-10"))), said = N.driftOf(b, "2026-10", snap, null); assert.deepEqual(said.map((d) => [d.name.en, d.k, d.was, d.now]), [["TEST Shop deposit", "group", 5000000, 5000000]]); assert.deepEqual(N.driftOf(a, "2026-10", snap, null), []);
});

test("bank money goes to a new account from the day after the lock; the locked months keep the old one", () => {
  const shop = makeShop({ M, G }, 2, { to: "2026-12-28" }), k = lock("2026-09", "2026-10-03T05:00:00.000Z"), old = { ...P.cleanPrefs({}), modes: shop.facts.setup.modes, main: shop.facts.setup.main, unknown: shop.facts.setup.unknown }, next = { ...old, modes: { ...old.modes, upi: "b2" }, main: "b2", unknown: "bank" };
  const was = books(shop, { locks: k }), at = (past) => books(shop, { locks: k, setup: { ...shop.facts.setup, modes: next.modes, main: next.main, unknown: next.unknown, ...(past ? { past } : {}) } });
  assert.ok(!N.sameUpTo(was, at(), k.to), "without the note the locked months would move"); const past = P.keepPast(old, next, k.to), now = at(past); assert.equal(past.length, 1); assert.ok(N.sameUpTo(was, now, k.to)); assert.deepEqual(frozen(now, k.to), frozen(was, k.to));
  const upi = (b, day) => b.entries.filter((e) => e.src === "paid" && e.mode === "upi" && (day ? e.day > k.to : e.day <= k.to)).map((e) => e.lines.find((l) => l.p > 0).acc); assert.ok(upi(now, true).length > 3 && upi(now, true).every((a) => a === "bank:b2")); assert.ok(upi(now, false).length > 3 && upi(now, false).every((a) => a === `bank:${old.modes.upi || old.main}`));
  // Kept as typed, twice the same, changed again after a later lock, and taken back.
  assert.deepEqual(P.cleanPrefs(JSON.parse(JSON.stringify({ ...next, past }))).past, past); assert.deepEqual(P.keepPast(old, old, k.to), []); assert.deepEqual(P.keepPast(old, next, ""), []);
  const third = { ...next, main: "b1" }, two = P.keepPast({ ...next, past }, third, "2026-11-30"); assert.deepEqual(two.map((x) => [x.to, x.main]), [["2026-09-30", old.main], ["2026-11-30", "b2"]]);
  assert.deepEqual(P.keepPast({ ...third, past: two }, third, "2026-08-31").map((x) => [x.to, x.main]), [["2026-08-31", old.main]], "opened again up to August: the months after it follow what is chosen now");
  assert.deepEqual(P.keepPast({ ...next, past }, old, k.to), [], "back to what it was: nothing to keep");
});

test("a repair advance: whole on its day, what the bill did not need goes back with the bill; given back after a lock it is money out", () => {
  const shop = makeShop({ M, G }, 5, { to: "2026-12-28" }), f = copy(shop.facts), c = { customer_name: "TEST Repair", customer_phone: "9100000019" };
  const line = { itemId: "", name: "Repair", hsn: "9987", qty: 1, price: 30000, discount: 0, gstBp: 0, imei: "", unitId: "", warrantyMonths: 0, cost: 0 };
  f.jobs.push({ id: uid(910001), code: "JOB/A", status: "delivered", ...c, payments: [{ mode: "upi", paise: 50000, ref: "", at: "2026-10-10T06:00:00.000Z" }], bill_id: uid(910002), created_at: "2026-10-10T06:00:00.000Z" });
  f.bills.push({ ...copy(f.bills[0]), id: uid(910002), kind: "sale", status: "paid", code: "INV/A", ...c, customer_gstin: "", customer_state: "", lines: [line], payments: [{ mode: "upi", paise: 30000, ref: "", at: "2026-10-10T06:00:00.000Z" }], discount_paise: 0, balance_paise: 0, gst_on: false, created_at: "2026-11-12T06:00:00.000Z", ref_bill_id: null });
  f.jobs.push({ id: uid(910003), code: "JOB/B", status: "returned", ...c, payments: [{ mode: "cash", paise: 20000, ref: "", at: "2026-10-11T06:00:00.000Z" }, { mode: "cash", paise: -20000, ref: "Refund", at: "2026-12-01T06:00:00.000Z" }], bill_id: null, created_at: "2026-10-11T06:00:00.000Z" });
  const b = books(shop, f), of = (id) => b.entries.find((e) => e.id === id), money = (e) => [e.day, e.kind, sumOf(e.lines.filter((l) => l.acc !== "customers").map((l) => l.p)), e.lines.find((l) => l.acc !== "customers").acc];
  assert.deepEqual(money(of(`job:${uid(910001)}:0`)), ["2026-10-10", "Receipt", 50000, `bank:${f.setup.modes.upi || f.setup.main}`]); assert.deepEqual(money(of(`job:${uid(910001)}:back`)), ["2026-11-12", "Payment", -20000, "cash"]);
  assert.deepEqual(money(of(`job:${uid(910003)}:0`)), ["2026-10-11", "Receipt", 20000, "cash"]); assert.deepEqual(money(of(`job:${uid(910003)}:1`)), ["2026-12-01", "Payment", -20000, "cash"]);
  assert.equal(B.balOf(B.balancesOn(b, "2026-12-28"), "customers", "t:9100000019"), 0, "nobody owes anybody anything"); assert.ok(b.entries.every((e) => B.entrySum(e) === 0)); assert.equal(new Set(b.entries.map((e) => e.id)).size, b.entries.length);
  const back = f.jobs.at(-1); assert.equal(J.jobTotals({ parts: [], labour_paise: 0, payments: back.payments }).paid, 0); assert.equal(J.jobTotals({ parts: [], labour_paise: 0, payments: back.payments.slice(0, 1) }).paid, 20000);
  const day = (d) => R.buildMsReport([], [{ ...back, labour_paise: 0, delivered_at: null }], OWN, { from: d, to: d }).money.cash; assert.deepEqual([day("2026-10-11"), day("2026-12-01")], [20000, -20000]);
});

test("the figures of a locked month are kept; what is different later stands with its account, and only once", () => {
  const shop = makeShop({ M, G }, 4, { to: "2026-12-28", entity: "company" }), b = books(shop), sep = N.snapOf(b, "2026-09"), oct = N.snapOf(b, "2026-10");
  assert.ok(sep.rows.length > 10 && sep.n > 10); assert.equal(sumOf(sep.rows.map((r) => r[1])), 0); assert.equal(sumOf(sep.rows.map((r) => r[2] - r[3])), 0); assert.deepEqual(N.driftOf(b, "2026-09", sep, null), []); assert.deepEqual(N.driftOf(b, "2026-10", oct, sep), []);
  // Something no rule closed changed a cash expense of September.
  const f = copy(shop.facts), e = f.expenses.find((x) => x.day.startsWith("2026-09") && x.mode === "cash" && B.headOf(x.category) !== "salary"); assert.ok(e); e.amount_paise += 5000;
  const now = books(shop, f), d9 = N.driftOf(now, "2026-09", sep, null), d10 = N.driftOf(now, "2026-10", oct, sep), head = B.headOf(e.category);
  assert.deepEqual(new Set(d9.map((x) => x.acc)), new Set(["cash", head])); assert.ok(d9.every((x) => x.k === "moved" && Math.abs(x.now - x.was) === 5000)); assert.deepEqual(d10, [], "October only carries it on"); assert.notEqual(N.monthSum(now, "2026-09"), N.monthSum(b, "2026-09")); assert.equal(N.monthSum(now, "2026-10"), N.monthSum(b, "2026-10")); assert.ok(!N.sameUpTo(b, now, "2026-09-30")); assert.ok(N.sameUpTo(b, now, "2026-08-31"));
  // The first balances changed: the first locked month says so, the later ones do not repeat it.
  const apr = N.snapOf(b, "2026-04"), may = N.snapOf(b, "2026-05"), moved = books(shop, { opening: [...shop.facts.opening, { acc: "cash", p: 70000 }, { acc: "share_capital", p: -70000 }] });
  assert.deepEqual(N.driftOf(moved, "2026-04", apr, null).map((x) => [x.acc, x.k, x.now - x.was]).sort(), [["cash", "open", 70000], ["share_capital", "open", -70000]]); assert.deepEqual(N.driftOf(moved, "2026-05", may, apr), []);
});

test("the list of months: what is open in each, ticks that still hold, what can be locked and opened", () => {
  const shop = makeShop({ M, G }, 6, { to: "2026-12-28" }), b = books(shop), t = "2026-12-01T05:00:00Z", none = { checked_at: null, checked_by_name: "", checked_sum: "", locked_at: null, locked_by_name: "", snap: null };
  const rows = [{ ...none, month: "2026-04", locked_at: t, locked_by_name: "TEST CA", snap: N.snapOf(b, "2026-04"), checked_at: t, checked_by_name: "TEST CA", checked_sum: N.monthSum(b, "2026-04") }, { ...none, month: "2026-05", checked_at: t, checked_by_name: "TEST CA", checked_sum: "00" }];
  const v = N.monthsView({ b, rows, bank: { "2026-06": 3 }, asks: { "2026-05": 1 }, filed: { gstr1: ["2026-04"], gstr3b: [], unsure: ["gstr3b 2026-04"] } }), of = (m) => v.find((x) => x.month === m);
  assert.deepEqual(v.map((x) => x.month), ["2026-12", "2026-11", "2026-10", "2026-09", "2026-08", "2026-07", "2026-06", "2026-05", "2026-04"]); assert.equal(sumOf(v.map((x) => x.n)), b.entries.filter((e) => e.day <= "2026-12-31").length, "the wear of the year stands on 31 March");
  assert.equal(of("2026-12").over, false); assert.ok(of("2026-11").over); assert.deepEqual([of("2026-04").checked.same, of("2026-05").checked.same, of("2026-04").locked.by, of("2026-05").locked, of("2026-06").bank, of("2026-05").asks], [true, false, "TEST CA", null, 3, 1]);
  assert.deepEqual(of("2026-04").gst, { gstr1: true, gstr3b: false, unsure: true }); assert.deepEqual(of("2026-04").drift, []);
  assert.equal(sumOf(v.map((x) => x.fix.mode ?? 0)), b.entries.filter((e) => e.warn?.includes("mode")).length);
  assert.deepEqual(N.toLock("2026-07", "2026-04-01", rows), ["2026-05", "2026-06", "2026-07"]); assert.deepEqual(N.toLock("2026-04", "2026-04-01", rows), []); assert.deepEqual(N.toOpen("2026-04", [...rows, { month: "2026-05", locked_at: t }]), ["2026-04", "2026-05"]); assert.deepEqual(N.toOpen("2026-05", rows), []);
  assert.deepEqual(N.yearsIn(["2026-02", "2026-03", "2026-04"]), [2025]); assert.deepEqual(N.yearsIn(["2026-04"]), []); assert.deepEqual(N.monthsOf("2026-04-15", "2026-06-02"), ["2026-04", "2026-05", "2026-06"]); assert.deepEqual(N.daysOfMonth({ setup: { begin: "2026-04-15" } }, "2026-04"), { from: "2026-04-15", to: "2026-04-30" });
  assert.notEqual(N.mark(["a", "b"]), N.mark(["a", "c"])); assert.equal(N.mark(["a", "b"]), N.mark(["b", "a"])); assert.equal(N.mark(["a"]).length, 14);
});
