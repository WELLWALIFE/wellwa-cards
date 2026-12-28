// TDS and TCS: who deducts, the limits, the rates, what a deduction does to the books, deposits, interest, quarters. The dates and amounts
// are worked out by hand from the rules named in lib/books-law.ts. Every name is invented. Run: node --test src/lib/books-tds.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
import { makeShop, rnd, uid } from "./books-sample.mjs";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const T = await jiti.import("./books-tds.ts"), B = await jiti.import("./books.ts"), L = await jiti.import("./books-law.ts"), K = await jiti.import("./books-stock.ts"), S = await jiti.import("./books-statements.ts"), M = await jiti.import("./mobile.ts"), G = await jiti.import("./gst.ts"), Biz = await jiti.import("./biz.ts");

const rs = (n) => n * 100, PERSON = "TSTPA0001A", FIRM = "TSTFA0002B", CO = "TSTCA0003C", sumOf = (xs) => xs.reduce((a, x) => a + x, 0);
const facts = (o = {}, entity = "firm") => ({ setup: { begin: "2026-04-01", entity, modes: {}, main: "", unknown: "cash" }, stateCode: "07", today: "2026-12-28", bills: [], purchases: [], papers: [], expenses: [], jobs: [], slips: [], items: [], accounts: [], vouchers: [], opening: [], moved: {}, ...o });
const spent = (n, day, rupees, category = "rent", note = "") => ({ id: uid(n, 7), day, amount_paise: rs(rupees), category, mode: "bank", note, created_at: `${day}T06:00:00+00:00` });
const bought = (n, day, rupees, name = "TEST Printer", o = {}) => ({ id: uid(n, 2), supplier_name: name, supplier_phone: "", supplier_gstin: "", bill_no: `B${n}`, bill_date: day, created_at: `${day}T06:00:00+00:00`, total_paise: rs(rupees), paid_paise: 0, notes: "", gst: { kind: "none", inter: false, with: true, rcm: false, rows: [] }, lines: [], ...o });
const hand = (n, day, lines, o = {}) => ({ id: uid(n, 6), kind: "journal", code: `JV/${n}`, day, lines, who: "", about: "", ref: "", ca: false, cancelled: false, created_at: `${day}T06:00:00+00:00`, created_by_name: "TEST", src: "hand", ...o });
const row = (n, o) => ({ id: uid(n, 8), day: o.cut_day, entry: "", party: "n:test person", name: "TEST Person", pan: PERSON, type: "own", kind: "rent", code: "1009", base_paise: 0, rate_bp: 1000, tax_paise: 0, flag: "", cert: "", how: "due", note: "", data: {}, created_at: `${o.cut_day}T07:00:00+00:00`, created_by_name: "TEST", ...o });
const party = (key, name, o = {}, tds = {}) => ({ side: "s", key, name, phone: "", gstin: "", pan: "", data: { tds }, ...o });
const watcher = (f, rows = [], o = {}) => { const b = B.buildBooks({ ...f, tds: rows, known: o.people ?? [] }); return { b, payer: o.payer ?? T.payerOf(f.setup.entity, 0, false), payees: T.payeesOf(b, o.people ?? [], f.accounts), moved: f.moved, no: o.no ?? [], rows }; };
const bal = (b, key, who) => B.balOf(B.balancesOn(b, "2027-01-01"), key, who);

test("who has to deduct: a firm and a company always, one owner only after a year above the limit", () => {
  for (const e of ["firm", "llp", "company"]) assert.equal(T.payerOf(e, null, false).must, true); const small = T.payerOf("prop", rs(1_00_00_000), false); assert.equal(small.must, false); assert.equal(small.ask, false);
  assert.equal(T.payerOf("prop", rs(1_00_00_001), false).must, true); assert.equal(T.payerOf("huf", rs(50_00_001), true).must, true); assert.equal(T.payerOf("huf", rs(50_00_001), false).must, false); assert.equal(T.payerOf("prop", null, false).ask, true);
  assert.equal(T.payerOf("company", rs(10_00_00_000), false).goods, false); assert.equal(T.payerOf("company", rs(10_00_00_001), false).goods, true);
  const shop = makeShop({ M, G }, 2), st = K.stockBook(shop.stock), b = B.buildBooks({ ...shop.facts, stockAt: (d) => st.on(d).total }), pl = S.profitLoss(b, "2026-04-01", "2027-03-31"); assert.equal(T.salesOf(b, 2026), sumOf(pl.sales.map((r) => r.p))); assert.ok(T.salesOf(b, 2026) > 0); assert.equal(T.salesOf(b, 2027), null); assert.equal(T.salesOf(b, 2025), null);
});

test("limits: one payment, a month, the year; and from which day the tax was to be kept back", () => {
  const parts = (key, xs) => T.taxedParts(T.kindOf(key), xs.map(([day, n]) => ({ day, base: rs(n) }))), on = (key, xs) => parts(key, xs).map((p) => p.on / 100);
  assert.deepEqual(on("contract", [["2026-05-01", 25000], ["2026-06-01", 30000], ["2026-07-01", 25000], ["2026-08-01", 20000]]), [0, 0, 0, 0]);             // 30,000 and 1,00,000 themselves are free
  assert.deepEqual(on("contract", [["2026-05-01", 25000], ["2026-06-01", 30001], ["2026-07-01", 25000]]), [0, 30001, 0]);
  const year = parts("contract", [["2026-05-01", 25000], ["2026-06-01", 30001], ["2026-07-01", 25000], ["2026-08-01", 20000], ["2026-09-01", 100]]); assert.deepEqual(year.map((p) => p.on / 100), [25000, 30001, 25000, 20000, 100]);
  assert.deepEqual(year.map((p) => p.since), ["2026-08-01", "2026-06-01", "2026-08-01", "2026-08-01", "2026-09-01"]);
  assert.deepEqual(on("rent", [["2026-05-01", 50000], ["2026-06-01", 30000], ["2026-06-20", 20001], ["2026-07-01", 50000]]), [0, 30000, 20001, 0]); assert.deepEqual(parts("rent", [["2026-06-01", 30000], ["2026-06-20", 20001]]).map((p) => p.since), ["2026-06-20", "2026-06-20"]);
  assert.deepEqual(on("goods", [["2026-05-01", 4000000], ["2026-06-01", 2000000], ["2026-07-01", 300]]), [0, 1000000, 300]); assert.deepEqual(on("director", [["2026-05-01", 1]]), [1]);
  assert.deepEqual(on("property", [["2026-05-01", 4999999]]), [0]); assert.deepEqual(on("property", [["2026-05-01", 5000000]]), [5000000]); assert.deepEqual(on("fees", [["2026-05-01", 50000]]), [0]); assert.deepEqual(on("partner", [["2026-05-01", 20001]]), [20001]);
  for (const k of L.TDS_KINDS) { const s = T.limitSay(k); assert.ok(s.en && /[ऀ-ॿ₹]/.test(s.hi), k.key); }
});

test("rates: person or firm, no PAN, certificate, small transporter; never less than the exact tax", () => {
  const p = (o) => ({ pan: PERSON, type: "own", few: false, cert: null, ...o }), r = (key, o, day = "2026-06-01") => T.rateFor(T.kindOf(key), p(o), day);
  assert.equal(r("contract").bp, 100); assert.equal(r("contract", { pan: CO, type: "co" }).bp, 200); assert.deepEqual(r("contract", { pan: "" }), { bp: 2000, flag: "C", cert: "" }); assert.equal(r("goods", { pan: "" }).bp, 500);
  assert.deepEqual(r("transport", { few: true }), { bp: 0, flag: "T", cert: "" }); assert.equal(r("transport", { few: true, pan: "" }).bp, 2000); assert.equal(r("fees", { few: true }).bp, 1000);
  const cert = { no: "TESTCERT01", bp: 50, from: "2026-05-01", to: "2027-03-31" }; assert.deepEqual(r("fees", { cert }), { bp: 50, flag: "A", cert: "TESTCERT01" }); assert.equal(r("fees", { cert }, "2026-04-30").bp, 1000);
  assert.equal(T.taxOfBase(rs(33333), 100), rs(334)); assert.equal(T.taxOfBase(rs(60000), 1000), rs(6000)); assert.equal(T.taxOfBase(rs(1000000), 10), rs(1000)); assert.equal(T.taxOfBase(0, 1000), 0);
  assert.equal(T.taxOnTop(rs(45000), 1000), rs(5000)); assert.equal(T.taxOnTop(rs(50000), 1000), rs(5556)); assert.equal(T.taxOnTop(rs(99000), 100), rs(1000));
  assert.equal(T.typeOfPan(PERSON), "own"); assert.equal(T.typeOfPan(FIRM), "other"); assert.equal(T.typeOfPan(CO), "co"); assert.equal(T.typeOfPan("X"), null); assert.equal(T.tcsRate("scrap", PERSON), 200); assert.equal(T.tcsRate("scrap", ""), 500); assert.equal(T.tcsRate("nothing", ""), 0);
});

test("payments that are watched, and whose they are", () => {
  const people = [party("n:test landlord", "TEST Landlord", { pan: PERSON }, { heads: ["rent"] }), party("n:test printer", "TEST Printer", { pan: FIRM }, { kind: "contract" }), party("n:test lawyer", "TEST Lawyer", { pan: PERSON }, { kind: "fees" })];
  const f = facts({ expenses: [spent(1, "2026-05-05", 60000), spent(2, "2026-06-05", 40000), spent(3, "2026-07-05", 60000, "other", "Paid to TEST Lawyer for the notice"), spent(4, "2026-07-09", 999999, "tea"), spent(5, "2026-08-01", 35000, "outside", "sign board")], purchases: [bought(1, "2026-06-10", 118000, "TEST Printer", { gst: null }), bought(2, "2026-06-12", 90000, "TEST Goods Seller")] });
  f.moved[`head:${uid(3, 7)}`] = "fees"; const w = watcher(f, [], { people }), { groups, unknown } = T.watchOf(w, [], 2026), g = (key) => groups.find((x) => x.key === key);
  const rent = g("n:test landlord\nrent"); assert.equal(rent.sum, rs(100000)); assert.deepEqual(rent.items.map((i) => i.tax), [rs(6000), 0]); assert.equal(rent.todo, rs(6000)); assert.equal(rent.name, "TEST Landlord");
  assert.equal(g("n:test lawyer\nfees").todo, rs(6000)); assert.equal(g("n:test printer\ncontract").todo, rs(2360));                                                    // no GST details: on the whole bill
  assert.ok(!groups.some((x) => x.key.includes("goods seller"))); assert.deepEqual(unknown.map((u) => [u.acc, u.n, u.sum]), [["outside", 1, rs(35000)]]);
  assert.deepEqual(T.watchOf({ ...w, no: ["outside"] }, [], 2026).unknown, []); const told = watcher({ ...f, moved: { ...f.moved, [`to:${uid(5, 7)}`]: "n:test printer" } }, [], { people }); assert.equal(T.watchOf(told, [], 2026).groups.find((x) => x.key === "n:test printer\ncontract").sum, rs(153000));
  const abroad = watcher(f, [], { people: people.map((p) => (p.name === "TEST Lawyer" ? { ...p, data: { tds: { kind: "fees", abroad: true } } } : p)) }); assert.equal(T.watchOf(abroad, [], 2026).groups.find((x) => x.payee === "n:test lawyer").todo, 0);
  const none = T.watchOf(watcher(facts({ expenses: [spent(1, "2026-05-05", 50000)] })), [], 2026); assert.deepEqual([none.groups.length, none.unknown.length], [0, 0]);          // cannot pass a limit: nobody is asked
});

test("GST that stands on the bill is left out; goods only for a very large buyer", () => {
  const gst = G.draftGst({ ...G.newTax(), kind: "tax", inter: false, rcm: false, with: true }, [{ name: "Printing", hsn: "9988", bp: 1800, amount: rs(118000) }], false), f = facts({ purchases: [bought(1, "2026-06-10", 118000, "TEST Printer", { gst })] });
  const w = watcher(f, [], { people: [party("n:test printer", "TEST Printer", { pan: FIRM }, { kind: "contract" })] }), i = T.watchOf(w, [], 2026).groups[0].items[0]; assert.equal(i.paise, rs(118000)); assert.equal(i.base, rs(100000)); assert.equal(i.tax, rs(2000));
  const big = watcher(facts({ purchases: [bought(1, "2026-06-10", 6000000, "TEST Mill")] }, "company"), [], { payer: T.payerOf("company", rs(20_00_00_000), false), people: [party("n:test mill", "TEST Mill", { pan: CO })] }); assert.equal(T.watchOf(big, [], 2026).groups[0].todo, rs(1000)); assert.equal(T.watchOf({ ...big, payer: T.payerOf("company", rs(1), false) }, [], 2026).groups.length, 0);
});

test("one owner below the limit: only large rents, once a year, and very large contracts; property for everybody", () => {
  const people = [party("n:test landlord", "TEST Landlord", { pan: PERSON }, { heads: ["rent"] })], f = facts({ expenses: [spent(1, "2026-05-05", 60000), spent(2, "2026-06-05", 60000), spent(3, "2026-07-05", 45000), spent(4, "2026-08-05", 60000, "outside")] }, "prop");
  const { groups, unknown } = T.watchOf(watcher(f, [], { people, payer: T.payerOf("prop", rs(500000), false) }), [], 2026); assert.equal(groups.length, 1); assert.equal(groups[0].kind, "rent141"); assert.equal(unknown.length, 0); assert.equal(groups[0].wait, "2027-03-31");
  assert.deepEqual(groups[0].items.map((i) => [i.on, i.tax, i.open]), [[rs(60000), 0, false], [rs(60000), 0, false], [rs(120000), rs(2400), true]]);
  const noPan = T.watchOf(watcher(f, [], { people: [{ ...people[0], pan: "" }], payer: T.payerOf("prop", 0, false) }), [], 2026).groups[0]; assert.equal(noPan.todo, rs(24000));                                          // 20 %, but never more than the last month's rent
  const acc = { id: uid(1, 4), kind: "asset", name: "TEST Shop building", opening: null, active: true, data: { cls: "building", cost: rs(6000000), bought: "2026-09-01", vendor: "TEST Seller", way: "it", bp: 1000, life: 0, from: "bank:main" } }, own = { ...facts({}, "prop"), accounts: [acc] };
  const g = T.watchOf(watcher(own, [], { payer: T.payerOf("prop", 0, false) }), [acc], 2026).groups; assert.equal(g.length, 1); assert.equal(g[0].kind, "property"); assert.equal(g[0].todo, rs(1200000)); assert.equal(g[0].name, "TEST Seller");
});

test("a deduction in the books: less paid, on top, taken off, collected; and a payment that is gone", () => {
  const e = (n) => `expense:${uid(n, 7)}`, f = facts({ expenses: [spent(1, "2026-05-05", 60000), spent(2, "2026-06-05", 54000), spent(3, "2026-07-05", 60000)], purchases: [bought(1, "2026-06-10", 118000, "TEST Printer", { paid_paise: rs(2000) })], accounts: [{ id: "p1", kind: "partner", name: "TEST Partner", opening: null, active: true, data: { share: 10000 } }], vouchers: [hand(1, "2026-08-31", [{ acc: "partner_salary", p: rs(50000) }, { acc: "partner:p1", p: -rs(50000) }])] });
  const rows = [row(1, { entry: e(1), how: "in", cut_day: "2026-05-05", base_paise: rs(60000), tax_paise: rs(6000) }), row(2, { entry: e(2), how: "on", cut_day: "2026-06-05", base_paise: rs(60000), tax_paise: rs(6000) }), row(3, { entry: e(3), how: "due", cut_day: "2026-08-02", base_paise: rs(60000), tax_paise: rs(6000) }),
    row(4, { entry: `purchase:${uid(1, 2)}`, party: "n:test printer", kind: "contract", how: "due", cut_day: "2026-06-10", base_paise: rs(118000), tax_paise: rs(2000), data: { adj: rs(2000) } }), row(5, { entry: `voucher:${uid(1, 6)}`, party: "partner:p1", kind: "partner", how: "due", cut_day: "2026-08-31", base_paise: rs(50000), tax_paise: rs(5000) }),
    row(6, { party: "t:9100000001", kind: "scrap", how: "got", cut_day: "2026-09-01", tax_paise: rs(200), data: { acc: "cash" } }), row(7, { party: "t:9100000001", kind: "scrap", how: "got", cut_day: "2026-09-02", tax_paise: rs(300) }), row(8, { entry: `expense:${uid(99, 7)}`, how: "in", cut_day: "2026-05-05", tax_paise: rs(1) }), row(9, { entry: e(3), how: "skip", cut_day: "2026-07-05" }), row(10, { entry: e(2), how: "in", cut_day: "2026-06-05", tax_paise: rs(70000) })];
  const b = B.buildBooks({ ...f, tds: rows }), was = B.buildBooks(f), at = (id) => b.entries.find((x) => x.id === id), t = (n) => at(`tds:${uid(n, 8)}`); for (const x of b.entries) assert.equal(B.entrySum(x), 0, x.id);
  assert.deepEqual(at(e(1)).lines, [{ acc: "rent", p: rs(60000) }, { acc: "bank:main", p: -rs(54000) }, { acc: "tds_pay", p: -rs(6000) }]); assert.deepEqual(at(e(2)).lines, was.entries.find((x) => x.id === e(2)).lines); assert.deepEqual(t(2).lines, [{ acc: "rent", p: rs(6000) }, { acc: "tds_pay", p: -rs(6000) }]);
  assert.deepEqual(t(3).lines, [{ acc: "suppliers", party: "n:test person", p: rs(6000) }, { acc: "tds_pay", p: -rs(6000) }]); assert.equal(t(3).day, "2026-08-02"); assert.deepEqual(t(5).lines[0], { acc: "partner:p1", p: rs(5000) }); assert.equal(t(6).kind, "Receipt"); assert.deepEqual(t(7).lines[0], { acc: "customers", party: "t:9100000001", p: rs(300) });
  assert.deepEqual(b.lost, [uid(8, 8), uid(10, 8)]); assert.deepEqual(T.goneRows(b, rows).map((r) => r.id), b.lost); assert.equal(bal(b, "tds_pay"), -rs(6000 + 6000 + 6000 + 2000 + 5000)); assert.equal(bal(b, "tcs_pay"), -rs(500));
  assert.equal(bal(b, "suppliers", "n:test printer"), -rs(116000)); assert.ok(!b.entries.some((x) => x.id.endsWith(":first")));                                              // what is written as paid was only the tax: no money left for it
  assert.equal(bal(b, "rent"), rs(60000 + 60000 + 60000)); assert.equal(b.accs.get("tds_pay").g, "duties");
});

test("TDS on a salary slip, and TDS that a customer kept back", () => {
  const data = { basic: rs(150000), cut: rs(5000), pf: rs(1800), advance: 0, tds: rs(8000) }; assert.equal(Biz.salaryNet(data), rs(135200)); assert.equal(Biz.salaryNet({ basic: rs(100) }), rs(100));
  const slip = { id: uid(1, 9), title: "November 2026", person: "TEST Dinesh", phone: "", day: "2026-12-02", status: "paid", data, created_at: "2026-12-02T06:00:00+00:00" }, bill = { id: uid(1, 1), kind: "sale", status: "paid", code: "MB/1", customer_name: "TEST Co Buyer", customer_phone: "9100000002", customer_gstin: "", customer_state: "", lines: [{ itemId: "", name: "Work", hsn: "", qty: 1, price: rs(50000), discount: 0, gstBp: 0, imei: "", unitId: "", warrantyMonths: 0, cost: 0 }], payments: [{ mode: "other", paise: rs(1000), ref: "TDS 2026-27", at: "2026-11-05T06:00:00Z" }, { mode: "bank", paise: rs(49000), ref: "", at: "2026-11-05T06:00:00Z" }], discount_paise: 0, balance_paise: 0, gst_on: false, created_at: "2026-11-01T06:00:00Z", ref_bill_id: null };
  const b = B.buildBooks(facts({ slips: [slip], bills: [bill] })), e = (id) => b.entries.find((x) => x.id === id); for (const x of b.entries) assert.equal(B.entrySum(x), 0, x.id);
  assert.deepEqual(e(`slip:${slip.id}`).lines, [{ acc: "salary", p: rs(145000) }, { acc: "salary_pay", party: "n:test dinesh", p: -rs(135200) }, { acc: "pf_pay", p: -rs(1800) }, { acc: "tds_pay", p: -rs(8000) }]); assert.equal(bal(b, "salary_pay"), 0);
  assert.equal(e(`bill:${bill.id}:0`).src, "tdsgot"); assert.deepEqual(e(`bill:${bill.id}:0`).lines, [{ acc: "tds_rec", p: rs(1000) }, { acc: "customers", party: "t:9100000002", p: -rs(1000) }]); assert.equal(bal(b, "customers"), 0); assert.ok(M.isReturnAdjust({ ref: "TDS 2026-27" }));
  const cut = T.cutsOf(b, [], [slip], [{ side: "e", key: "n:test dinesh", name: "", phone: "", gstin: "", pan: PERSON, data: {} }], []); assert.equal(cut.length, 1); assert.deepEqual([cut[0].id, cut[0].form, cut[0].day, cut[0].paise, cut[0].tax, cut[0].pan, cut[0].code], [`slip:${slip.id}`, "138", "2026-12-02", rs(145000), rs(8000), PERSON, "1002"]);
  assert.equal(T.cutsOf(b, [], [{ ...slip, status: "draft" }], [], []).length, 1); assert.equal(T.cutsOf(B.buildBooks(facts({ slips: [{ ...slip, status: "draft" }] })), [], [{ ...slip, status: "draft" }], [], []).length, 0);           // a slip counts when it is paid
});

test("salaries over the free amount: how much to keep back in each month that is left", () => {
  const slips = ["April", "May", "June"].map((m, i) => ({ id: uid(i, 9), title: `${m} 2026`, person: "TEST Dinesh", phone: "", day: "2026-07-01", status: "paid", data: { basic: rs(130000), tds: i ? 0 : rs(1000) }, created_at: "2026-07-01T06:00:00+00:00" })), small = { ...slips[0], id: uid(9, 9), person: "TEST Small", data: { basic: rs(106250) } };
  const b = B.buildBooks(facts({ slips: [...slips, small] })), [x, ...rest] = T.salaryWatch(b, [...slips, small], 2026); assert.equal(rest.length, 0); assert.equal(x.year, rs(1560000)); assert.equal(x.tax, rs(106860)); assert.equal(x.cut, rs(1000)); assert.equal(x.left, 9); assert.equal(x.month, rs(11763));      // (1,06,860 − 1,000) / 9 = 11,762.2
});

test("dates: the 7th, 30 April for March, 30 days for Form 141; statements and certificates", () => {
  for (const [cut, due] of [["2026-04-01", "2026-05-07"], ["2026-12-31", "2027-01-07"], ["2027-02-28", "2027-03-07"], ["2027-03-01", "2027-04-30"], ["2027-03-31", "2027-04-30"]]) assert.equal(T.dueOf(cut, "140"), due, cut);
  for (const [cut, due] of [["2026-04-10", "2026-05-30"], ["2026-07-31", "2026-08-30"], ["2027-01-15", "2027-03-02"], ["2027-02-01", "2027-03-30"], ["2027-03-05", "2027-04-30"]]) assert.equal(T.dueOf(cut, "141"), due, cut);
  assert.deepEqual(T.QUARTERS.map((q) => T.statementDue(2026, q)), ["2026-07-31", "2026-10-31", "2027-01-31", "2027-05-31"]); assert.deepEqual(T.QUARTERS.map((q) => T.certificateDue(2026, q)), ["2026-08-15", "2026-11-15", "2027-02-15", "2027-06-15"]);
  assert.deepEqual(["2026-04-01", "2026-06-30", "2026-07-01", "2026-12-31", "2027-01-01", "2027-03-31"].map(T.quarterOf), [1, 1, 2, 3, 4, 4]); assert.deepEqual(T.QUARTERS.map((q) => T.quarterSpan(2026, q)), [["2026-04-01", "2026-06-30"], ["2026-07-01", "2026-09-30"], ["2026-10-01", "2026-12-31"], ["2027-01-01", "2027-03-31"]].map(([from, to]) => ({ from, to })));
});

test("interest: every calendar month touched, on whole hundreds, only when the day has passed", () => {
  const c = (day, cut_day, tax, form = "140") => ({ day, cut_day, tax: rs(tax), form }); assert.equal(T.monthsTouched("2026-10-31", "2026-11-08"), 2);
  assert.equal(T.interestOf([c("2026-10-31", "2026-10-31", 10050)], "2026-11-07"), 0); assert.equal(T.interestOf([c("2026-10-31", "2026-10-31", 10050)], "2026-11-08"), rs(300));                    // 10,000 × 1.5 % × 2
  assert.equal(T.interestOf([c("2026-05-05", "2026-08-02", 6000)], "2026-09-07"), rs(240)); assert.equal(T.interestOf([c("2026-05-05", "2026-08-02", 6000)], "2026-09-08"), rs(240 + 180));             // kept back 4 months late: 1 %; then paid a day late: 1.5 % × 2
  assert.equal(T.interestOf([c("2026-10-01", "2026-10-01", 60), c("2026-10-09", "2026-10-09", 60)], "2026-12-01"), rs(5));                                                                                  // 120 → 100 × 1.5 % × 3 = 4.5
  assert.equal(T.interestOf([], "2026-12-01"), 0);
});

test("deposits and quarters: by month, statement and company; what has a challan is done; a late statement costs", () => {
  const rows = [row(1, { cut_day: "2026-06-05", base_paise: rs(60000), tax_paise: rs(6000) }), row(2, { cut_day: "2026-06-20", type: "co", pan: CO, base_paise: rs(50000), tax_paise: rs(1000), kind: "contract", code: "1024" }), row(3, { cut_day: "2026-07-05", base_paise: rs(60000), tax_paise: rs(6000) }), row(4, { cut_day: "2026-08-10", kind: "transport", how: "none", flag: "T", base_paise: rs(40000) }), row(5, { cut_day: "2026-08-10", kind: "rent141", tax_paise: rs(1200) }), row(6, { cut_day: "2026-08-10", kind: "scrap", how: "got", tax_paise: rs(40), code: "1073" }), row(7, { cut_day: "2026-08-10", how: "skip" })];
  const challan = { id: "c1", day: "2026-07-06", bsr: "0001234", serial: "00007", tax_paise: rs(6000), interest_paise: 0, fee_paise: 0, other_paise: 0, minor: "200", form: "140", covers: [`tds:${uid(1, 8)}`], entry: "", voucher_id: null, note: "", created_at: "", created_by_name: "" };
  const b = B.buildBooks(facts({ tds: rows })), cuts = T.cutsOf(b, rows, [], [], [challan]); assert.equal(cuts.length, 6); assert.equal(cuts[0].challan, "c1"); const owed = T.owedOf(cuts, "2026-08-08");
  assert.deepEqual(owed.map((o) => [o.key, o.due, o.late, o.tax, o.interest]), [["2026-06|140|co", "2026-07-07", true, rs(1000), rs(45)], ["2026-07|140|", "2026-08-07", true, rs(6000), rs(180)], ["2026-08|143|", "2026-09-07", false, rs(40), 0], ["2026-08|141|", "2026-09-30", false, rs(1200), 0]]);
  const q1 = T.statementsOf(cuts, [challan], {}, 2026, 1, "2026-08-04"); assert.equal(q1.length, 1); assert.deepEqual([q1[0].form, q1[0].tax, q1[0].deposited, q1[0].paid, q1[0].challans.length, q1[0].fee, q1[0].due], ["140", rs(7000), rs(6000), rs(110000), 1, rs(800), "2026-07-31"]);
  const q2 = T.statementsOf(cuts, [challan], { "140-q2": { day: "2026-11-02", token: "123456789012345", by: "TEST" } }, 2026, 2, "2026-12-28"); assert.deepEqual(q2.map((s) => [s.form, s.rows.length, s.fee]), [["140", 2, rs(400)], ["143", 1, rs(40)]]); assert.equal(q2[0].filed.token, "123456789012345");
  assert.equal(T.taxIn(cuts, [`tds:${uid(1, 8)}`, `tds:${uid(3, 8)}`]), rs(12000)); assert.deepEqual(T.statementsOf(cuts, [], {}, 2026, 3, "2026-12-28"), []);
});

test("whole shops with deductions on every payment that is watched: all sums hold, the register is the account, dues stay the app's", () => {
  for (const seed of [3, 4, 7]) {
    const shop = makeShop({ M, G }, seed, { entity: seed === 4 ? "company" : "firm" }), st = K.stockBook(shop.stock), base = { ...shop.facts, stockAt: (d) => st.on(d).total }, r = rnd(seed), rows = [], was = B.buildBooks(base); let n = 0;
    const people = [...was.parties.s.values()].map((p) => ({ side: "s", key: p.key, name: p.name, phone: p.phone, gstin: p.gstin, pan: "", data: { tds: { kind: r() < 0.6 ? "contract" : "" } } })), w = { b: was, payer: T.payerOf(base.setup.entity, 0, false), payees: T.payeesOf(was, people, base.accounts), moved: {}, no: [], rows };
    for (const i of T.itemsOf(w, base.accounts, 2026)) {
      const bp = 100 + Math.floor(r() * 900), how = i.src === "purchase" ? "due" : r() < 0.4 ? "in" : r() < 0.5 ? "on" : "due", tax = T.taxOfBase(i.base, bp), x = base.purchases.find((p) => i.id === `purchase:${p.id}`), adj = x ? Math.min(tax, x.total_paise - x.paid_paise) : 0;
      rows.push(row(++n, { entry: i.id, party: i.payee || "n:test nobody", how, day: i.day, cut_day: i.day, base_paise: i.base, rate_bp: bp, tax_paise: tax, data: adj ? { adj } : {} })); if (adj) x.paid_paise += adj;
    }
    assert.ok(rows.length > 10, `${seed} ${rows.length}`); const b = B.buildBooks({ ...base, tds: rows }), day = shop.days.to; assert.deepEqual(b.lost, []); for (const e of b.entries) { assert.equal(B.entrySum(e), 0, e.id); assert.ok(e.lines.every((l) => l.p !== 0 && b.accs.has(l.acc)), e.id); }
    assert.equal(-B.balOf(B.balancesOn(b, "2027-06-01"), "tds_pay") + B.balOf(B.balancesOn(was, "2027-06-01"), "tds_pay"), sumOf(rows.map((x) => x.tax_paise)), `${seed} register`);
    const cost = S.profitLoss(was, "2026-04-01", "2027-03-31").net - S.profitLoss(b, "2026-04-01", "2027-03-31").net, top = rows.filter((x) => x.how === "on" && B.isPl(B.accOf(b, b.entries.find((e) => e.id === `tds:${x.id}`)?.lines[0].acc).g)); assert.equal(cost, sumOf(top.map((x) => x.tax_paise)), `${seed} only what the owner bears changes the profit`);
    const w2 = S.explainProfit(b, base, st, "2026-04-01", "2027-03-31"); assert.equal(w2.report + sumOf(w2.lines.map((l) => l.p)), w2.books, `${seed} explained`);
    const due = (x) => new Map(B.duesOf(x, "suppliers", day).map((d) => [d.party.key, d.paise])), a = due(was), z = due(b), off = new Map(); for (const x of rows) if (x.how === "due") off.set(x.party, (off.get(x.party) ?? 0) + x.tax_paise); for (const k of new Set([...a.keys(), ...z.keys(), ...off.keys()])) assert.equal(z.get(k) ?? 0, (a.get(k) ?? 0) + (off.get(k) ?? 0), `${seed} ${k}`);
    const cuts = T.cutsOf(b, rows, base.slips, [], []), owed = T.owedOf(cuts, "2027-05-20"); assert.equal(sumOf(owed.map((o) => o.tax)), sumOf(cuts.map((c) => c.tax))); assert.equal(sumOf(T.QUARTERS.flatMap((q) => T.statementsOf(cuts, [], {}, 2026, q, "2027-05-20")).map((s) => s.tax)), sumOf(cuts.map((c) => c.tax)));
  }
});
