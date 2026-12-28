// Payments that the income tax looks at one by one (lib/books-disallow.ts): cash, loans, dues, provident fund, small suppliers, expenses
// without TDS. Every figure is worked out by hand from the rules named in lib/books-law.ts. Names are invented.
import assert from "node:assert/strict"; import { test } from "node:test"; import { createJiti } from "jiti";
import { uid } from "./books-sample.mjs";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const B = await jiti.import("./books.ts"), D = await jiti.import("./books-disallow.ts"), V = await jiti.import("./books-tds-view.ts"), Turn = await jiti.import("./books-turnover.ts"), G = await jiti.import("./gst.ts");
const rs = (n) => n * 100, YEAR = { from: "2026-04-01", to: "2027-03-31" };
const facts = (o = {}) => ({ setup: { ...B.newSetup("2027-06-10"), begin: "2026-04-01", entity: "prop" }, stateCode: "07", today: "2027-06-10", bills: [], purchases: [], papers: [], expenses: [], jobs: [], slips: [], items: [], accounts: [], vouchers: [], opening: [], moved: {}, stockAt: () => 0, ...o });
let n = 0; const l = (acc, p, party) => ({ acc, p: rs(p), ...(party ? { party } : {}) });
const hand = (day, kind, lines, o = {}) => ({ id: uid(++n, 6), kind, code: `V/${n}`, day, lines, who: "", about: "", ref: "", ca: false, cancelled: false, created_at: `${day}T06:00:00+00:00`, created_by_name: "TEST", src: "hand", ...o });
const spent = (day, rupees, category = "other", mode = "cash", o = {}) => ({ id: uid(++n, 7), day, amount_paise: rs(rupees), category, mode, note: "", created_at: `${day}T06:00:00+00:00`, ...o });
/** A tax invoice: goods 10,000 and GST 1,800 that comes back, unless said otherwise. */
const bought = (day, rupees, name = "TEST Maker", o = {}) => ({ id: uid(++n, 2), supplier_name: name, supplier_phone: "", supplier_gstin: "", bill_no: `B${n}`, bill_date: day, created_at: `${day}T06:00:00+00:00`, total_paise: rs(rupees), paid_paise: 0, notes: "", gst: { kind: "none", inter: false, with: true, rcm: false, rows: [] }, lines: [], ...o });
const books = (o) => B.buildBooks(facts(o));

test("cash: more than ten thousand to one person on one day, and only what is an expense", () => {
  const b = books({ vouchers: [
    hand("2026-05-05", "payment", [l("suppliers", 7000, "n:test maker"), l("cash", -7000)], { who: "TEST Maker" }), hand("2026-05-05", "payment", [l("suppliers", 4000, "n:test maker"), l("cash", -4000)], { who: "TEST Maker" }), // 11,000 in two parts
    hand("2026-05-06", "payment", [l("suppliers", 10000, "n:test maker"), l("cash", -10000)]), // the limit itself is free
    hand("2026-05-07", "payment", [l("suppliers", 50000, "n:test maker"), l("bank:main", -50000)]), // by bank
    hand("2026-05-08", "contra", [l("bank:main", 90000), l("cash", -90000)]), hand("2026-05-09", "payment", [l("drawings", 40000), l("cash", -40000)]), // own money
    hand("2026-05-10", "payment", [l("salary_pay", 15000, "n:test worker"), l("cash", -15000)]), hand("2026-05-11", "payment", [l("suppliers", 30000, "n:test maker"), l("cash", -12000), l("bank:main", -18000)]), // half and half: only the cash
  ], expenses: [spent("2026-06-01", 12000, "rent"), spent("2026-06-02", 6000), spent("2026-06-02", 6000), spent("2026-06-03", 90000, "ads", "upi")] });
  const r = D.cashOut(b, YEAR); assert.deepEqual(r.map((x) => [x.day, x.p / 100, x.parts.length, x.guess]), [["2026-05-05", 11000, 2, false], ["2026-05-10", 15000, 1, false], ["2026-05-11", 12000, 1, false], ["2026-06-01", 12000, 1, false]]); assert.equal(r[3].who.en, "No name"); assert.equal(r[0].cost, r[0].p, "without a bill the whole sum is taken");
  // the same payee said twice makes one person of two expenses; what the CA lets pass stays on the list, marked
  const same = D.cashOut(b, YEAR, { payee: (e) => (e.day === "2026-06-02" ? "n:test driver" : ""), free: ["2026-05-10|e|n:test worker"], pan: () => "TSTPA0001A" }); assert.deepEqual(same.filter((x) => x.day === "2026-06-02").map((x) => [x.p, x.pan]), [[rs(12000), "TSTPA0001A"]]); assert.deepEqual(same.filter((x) => x.free).map((x) => x.day), ["2026-05-10"]);
});
test("cash to a supplier: GST that comes back is no cost, and a payment whose way nobody wrote is only a question", () => {
  const gst = { kind: "tax", inter: false, with: true, rcm: false, rows: [{ name: "x", hsn: "", bp: 1800, taxable: rs(10000), igst: 0, cgst: rs(900), sgst: rs(900), credit: true }] };
  const x = bought("2026-07-01", 11800, "TEST Maker", { gst, paid_paise: rs(11800), supplier_gstin: "07TESTA0002B1Z" + G.gstinEnd("07TESTA0002B1Z") }), b = books({ purchases: [x] }), [r] = D.cashOut(b, YEAR); assert.ok(r, "taken for cash"); assert.equal(r.guess, true); assert.equal(r.p, rs(11800)); assert.equal(r.cost, rs(10000));
});
test("cash from customers: two lakh on a day, or for one bill over several days", () => {
  const bill = (id, day, rupees, pays, o = {}) => ({ id: uid(id, 1), kind: "sale", status: "open", code: `T/${id}`, customer_name: "TEST Asha", customer_phone: "9100000001", customer_gstin: "", customer_state: "", lines: [{ itemId: "", name: "x", hsn: "", qty: 1, price: rs(rupees), discount: 0, gstBp: 0, imei: "", unitId: "", warrantyMonths: 0, cost: 0 }], payments: pays.map(([d, p, mode = "cash"]) => ({ mode, paise: rs(p), ref: "", at: `${d}T06:00:00.000Z` })), discount_paise: 0, balance_paise: 0, gst_on: false, created_at: `${day}T06:00:00.000Z`, updated_at: `${day}T06:00:00.000Z`, ref_bill_id: null, ...o });
  const list = [bill(1, "2026-08-01", 300000, [["2026-08-01", 100000], ["2026-08-05", 100000]]), bill(2, "2026-09-01", 120000, [["2026-09-01", 120000]]), bill(3, "2026-09-01", 80000, [["2026-09-01", 80000]]), bill(4, "2026-10-01", 500000, [["2026-10-01", 500000, "bank"], ["2026-10-02", 199999]]), bill(5, "2026-11-01", 90000, [["2026-11-01", 90000, "upi"]])];
  const b = books({ bills: list }), r = D.cashIn(b, YEAR); assert.deepEqual(r.map((x) => [x.why, x.p / 100, x.n]), [["bill", 200000, 2], ["day", 200000, 2]]); assert.equal(r[1].no, "T/2, T/3");
  const f = D.flowOf(b, YEAR); assert.deepEqual([f.in, f.cashIn, f.out, f.cashOut].map((p) => p / 100), [1189999, 599999, 0, 0]); assert.equal(D.within(5, 100, 500), true); assert.equal(D.within(5.01, 100, 500), false); assert.equal(D.within(0, 0, 500), true);
  const t = Turn.turnOf(b, facts({ bills: list }), YEAR.from, YEAR.to, "2027-07-31"); assert.deepEqual([t.total, t.bank, t.cash, t.other].map((p) => p / 100), [1090000, 590000, 400000, 100000], "bill 4 is paid by bank already: the cash above it is no sale");
});
test("the year's flow leaves out what only moved between the own cash and banks", () => {
  const b = books({ vouchers: [hand("2026-05-08", "contra", [l("bank:main", 90000), l("cash", -90000)]), hand("2026-05-09", "receipt", [l("cash", 40000), l("sales", -40000)]), hand("2026-05-10", "payment", [l("rent", 25000), l("cash", -5000), l("bank:main", -20000)])] }), f = D.flowOf(b, YEAR); assert.deepEqual([f.in, f.out, f.cashIn, f.cashOut].map((p) => p / 100), [40000, 25000, 40000, 5000]);
});
test("loans: from twenty thousand on, the highest day, and what moved in cash", () => {
  const loan = { id: "L1", kind: "loan", name: "TEST Friend", opening: -rs(50000), active: true, data: {} }, small = { id: "L2", kind: "loan", name: "TEST Small", opening: 0, active: true, data: {} };
  const f = { accounts: [loan, small], vouchers: [hand("2026-06-01", "receipt", [l("bank:main", 100000), l("loan:L1", -100000)]), hand("2026-07-01", "receipt", [l("cash", 25000), l("loan:L1", -25000)]), hand("2026-08-01", "payment", [l("loan:L1", 60000), l("cash", -60000)]), hand("2026-06-02", "receipt", [l("cash", 19999), l("loan:L2", -19999)])] }, b = books(f), r = D.loanRows(b, f.accounts, YEAR);
  assert.equal(r.length, 1); assert.deepEqual([r[0].taken, r[0].takenCash, r[0].repaid, r[0].repaidCash, r[0].high, r[0].close].map((p) => p / 100), [125000, 25000, 60000, 60000, 175000, 115000]); assert.deepEqual(r[0].days.map((d) => [d.day, d.p / 100]), [["2026-07-01", 25000], ["2026-08-01", -60000]]);
});
const slip = (day, title, pay, pf) => ({ id: uid(++n, 5), status: "due", title, person: "TEST Worker", phone: "", day: null, data: { basic: rs(pay), pf: rs(pf) }, created_at: `${day}T06:00:00+00:00` });
test("PF and ESI: the oldest month is paid first, and the fifteenth of the next month is the day", () => {
  const s = [slip("2026-05-31", "2026-05", 20000, 2400), slip("2026-06-30", "2026-06", 20000, 2400), slip("2027-03-31", "2027-03", 20000, 2400)], b = books({ slips: s, vouchers: [hand("2026-05-31", "journal", [l("pf_own", 2600), l("pf_pay", -2600)]), hand("2026-06-15", "payment", [l("pf_pay", 5000), l("bank:main", -5000)]), hand("2026-07-20", "payment", [l("pf_pay", 2400), l("bank:main", -2400)])] });
  const made = b.entries.filter((e) => e.src === "salary").map((e) => e.day.slice(0, 7)); assert.equal(made.length, 3); const r = D.pfMonths(b, YEAR, "2027-06-10");
  assert.deepEqual(r.map((m) => [m.month, m.staff / 100, m.own / 100, m.due, m.late / 100, m.left / 100]), [["2026-05", 2400, 2600, "2026-06-15", 0, 0], ["2026-06", 2400, 0, "2026-07-15", 2400, 0], ["2027-03", 2400, 0, "2027-04-15", 2400, 2400]]); assert.equal(D.pfMonths(b, YEAR, "2027-04-10")[2].late, 0, "its day has not come");
});
test("dues on 31 March, and what was paid until the return's last day", () => {
  const b = books({ vouchers: [hand("2027-03-20", "journal", [l("pf_own", 5000), l("pf_pay", -5000)]), hand("2027-04-10", "payment", [l("pf_pay", 3000), l("bank:main", -3000)]), hand("2027-05-10", "payment", [l("pf_pay", 9000), l("bank:main", -9000)]), hand("2027-03-21", "journal", [l("rent", 700), l("tds_pay", -700)]), hand("2027-04-02", "journal", [l("tds_pay", 700), l("rent", -700)])] });
  assert.deepEqual(D.duesAt(b, 2026, "2027-04-30").map((d) => [d.k, d.owed / 100, d.paid / 100, d.left / 100, d.cost]), [["pf", 5000, 3000, 2000, true], ["tds", 700, 0, 700, false]], "a journal is no payment"); assert.equal(D.duesAt(b, 2026, "2027-06-10")[0].left, 0); assert.deepEqual(D.duesAt(books({}), 2026, "2027-06-10"), []);
});
test("a small supplier: fifteen days, or as agreed up to forty-five; paid in time after the year is no loss", () => {
  const mark = (o = {}) => D.cleanMark({ msme: "small", ...o }), f = { purchases: [bought("2027-02-01", 10000), bought("2027-03-25", 20000), bought("2027-03-26", 5000, "TEST Other"), bought("2027-03-30", 4000, "TEST Credit")], vouchers: [hand("2027-04-09", "payment", [l("suppliers", 22000, "n:test maker"), l("bank:main", -22000)])] }, b = books(f), all = facts(f);
  assert.deepEqual([D.msmeDays(mark()), D.msmeDays(mark({ days: 30 })), D.msmeDays(mark({ days: 90 }))], [15, 30, 45]); assert.deepEqual(D.cleanMark({ msme: "big", udyam: "udyam-dl-01-0000001!", trader: true, days: -4 }), { kind: "", no: "UDYAM-DL-01-0000001", trader: true, days: 0 });
  const marks = new Map([["n:test maker", mark()], ["n:test credit", mark({ days: 60 })], ["n:test other", D.cleanMark({ msme: "medium" })]]), r = D.smallDues(b, all, marks, 2026, "2027-06-10");
  // B1 of 1 Feb: due 16 Feb, open on 31 March: lost. B2 of 25 March: due 9 April; of 22,000 paid that day 10,000 went to B1, 12,000 to B2: 8,000 late. TEST Credit: 45 days = 14 May, nothing paid.
  assert.deepEqual(r.map((x) => [x.day, x.last, x.left / 100, x.late / 100, x.open]).sort(), [["2027-02-01", "2027-02-16", 10000, 10000, false], ["2027-03-25", "2027-04-09", 20000, 8000, false], ["2027-03-30", "2027-05-14", 4000, 4000, false]]); assert.deepEqual(r.map((x) => x.since / 100).sort((a, z) => a - z), [0, 0, 10000], "paid since: comes off in the next year");
  const soon = D.smallDues(b, all, marks, 2026, "2027-04-05"); assert.deepEqual(soon.filter((x) => x.open).map((x) => [x.day, x.late / 100]).sort(), [["2027-03-25", 20000], ["2027-03-30", 4000]], "their day has not come: may still be paid in time"); assert.deepEqual(D.smallDues(b, all, new Map(), 2026, "2027-06-10"), []);
});
test("expenses without TDS: thirty per cent, of payments from April 2026 on", () => {
  const people = [{ side: "s", key: "n:test lawyer", name: "TEST Lawyer", phone: "", gstin: "", pan: "TSTPA0001A", data: { tds: { kind: "fees" } } }], f = facts({ setup: { ...B.newSetup("2027-06-10"), begin: "2026-04-01", entity: "firm" }, purchases: [bought("2026-09-01", 80000, "TEST Lawyer"), bought("2026-10-01", 10000, "TEST Shop")], known: people }), b = B.buildBooks(f);
  const t = V.bookOf({ b, facts: f, st: null, head: { parties: people, accounts: [], moves: [], years: [], prefs: {} } }, []); assert.deepEqual(D.noTdsOf(t, 2026).map((x) => [x.day, x.who, x.p / 100, x.off / 100, x.tax / 100, x.why]), [["2026-09-01", "TEST Lawyer", 80000, 24000, 8000, "cut"]]); assert.deepEqual(D.noTdsOf(t, 2025), []);
});
test("cash for transport: a goods vehicle may get 35,000 in a day, everybody else ten thousand", () => {
  const b = books({ expenses: [spent("2026-07-01", 20000, "transport"), spent("2026-07-02", 35000, "transport"), spent("2026-07-03", 36000, "transport"), spent("2026-07-04", 20000, "rent"), spent("2026-07-05", 9000, "transport")], vouchers: [hand("2026-07-06", "payment", [l("transport", 12000), l("rent", 3000), l("cash", -15000)], { who: "TEST Driver" })] });
  assert.deepEqual(D.cashOut(b, YEAR).map((x) => [x.day, x.p / 100]), [["2026-07-03", 36000], ["2026-07-04", 20000], ["2026-07-06", 15000]], "with rent in the same payment it is not for the vehicle alone"); assert.equal(D.carried(D.cashDays(b, YEAR)), rs(55000), "what only the usual limit would have stopped");
});
test("sales written by hand: their money in the same entry is cash or bank, and GST in it is no sale", () => {
  const gst = [l("out_cgst", -9000), l("out_sgst", -9000)], b = books({ vouchers: [hand("2026-05-01", "receipt", [l("cash", 118000), l("sales", -100000), ...gst]), hand("2026-05-02", "receipt", [l("bank:main", 59000), l("sales", -50000), l("out_igst", -9000)]), hand("2026-05-03", "receipt", [l("cash", 30000), l("bank:main", 70000), l("sales", -100000)]), hand("2026-05-04", "journal", [l("customers", 40000, "t:9100000001"), l("sales", -40000)]), hand("2026-05-05", "payment", [l("sales", 10000), l("cash", -10000)])] });
  const t = Turn.turnOf(b, facts(), YEAR.from, YEAR.to, "2027-07-31"); assert.deepEqual([t.total, t.bank, t.cash, t.other].map((p) => p / 100), [280000, 120000, 120000, 40000], "money given back comes off, what nobody has paid yet is neither");
});
const OLD = { ...B.newSetup("2027-06-10"), begin: "2025-04-01", entity: "prop" }, plainDay = (y) => `${y + 1}-08-31`;
test("a small supplier still waiting a year later: a cost taken back in the year of the bill, not once more in the next", () => {
  const f = facts({ setup: OLD, purchases: [bought("2025-12-01", 100000), bought("2026-12-01", 30000)], vouchers: [hand("2026-08-01", "payment", [l("suppliers", 40000, "n:test maker"), l("bank:main", -40000)])] }), b = B.buildBooks(f), marks = new Map([["n:test maker", D.cleanMark({ msme: "micro" })]]), of = (y, now) => D.smallDues(b, f, marks, y, now).map((x) => [x.day, x.left / 100, x.cost / 100, x.since / 100]).sort();
  assert.deepEqual(of(2025, "2026-06-10"), [["2025-12-01", 100000, 100000, 0]]); assert.deepEqual(of(2025, "2027-03-31"), [["2025-12-01", 100000, 100000, 40000]], "40,000 of it paid in 2026-27: comes off there"); assert.deepEqual(of(2026, "2027-06-10"), [["2025-12-01", 60000, 0, 0], ["2026-12-01", 30000, 30000, 0]]);
});
test("PF and ESI of an earlier year stand by themselves, and come off in the year they are paid in", () => {
  const b = books({ setup: OLD, slips: [slip("2026-01-31", "2026-01", 20000, 2000)], vouchers: [hand("2026-01-31", "journal", [l("pf_own", 6000), l("pf_pay", -6000)]), hand("2026-03-31", "journal", [l("pf_own", 52000), l("pf_pay", -52000)]), hand("2026-09-30", "journal", [l("pf_own", 5000), l("pf_pay", -5000)]), hand("2026-10-10", "payment", [l("pf_pay", 20000), l("bank:main", -20000)]), hand("2027-04-20", "payment", [l("pf_pay", 42000), l("bank:main", -42000)])] }), of = (y, day) => D.duesAt(b, y, day).map((d) => [d.owed / 100, d.paid / 100, d.left / 100, d.cost]);
  // 60,000 open on 31 March 2026; 20,000 of it paid in October. On 31 March 2027 40,000 of it and 5,000 of the new year are open.
  assert.deepEqual(of(2025, "2026-08-31"), [[60000, 0, 60000, true]]); assert.deepEqual(of(2026, "2027-04-19"), [[5000, 0, 5000, true], [40000, 0, 40000, false]]); assert.deepEqual(of(2026, "2027-06-10"), [[5000, 2000, 3000, true], [40000, 40000, 0, false]], "the oldest is paid first");
  // Of January's 8,000 a quarter was cut from the worker: paid too late it is lost, only the shop's 6,000 come back.
  assert.equal(D.pfBack(b, YEAR, plainDay), rs(18000)); assert.equal(D.pfBack(b, YEAR, () => "2026-11-21"), 0, "with an audit there is time until November"); assert.equal(D.pfBack(b, { from: "2027-04-01", to: "2028-03-31" }, plainDay), rs(40000), "what belongs to 2026-27 was paid in time");
});
test("TDS paid in only after the return's last day: like not paid in, and a cost of the year of the challan", () => {
  const id = uid(1, 8), row = { id, day: "2026-09-01", cut_day: "2026-09-01", entry: "", party: "n:test lawyer", name: "TEST Lawyer", pan: "TSTPA0001A", type: "own", kind: "fees", code: "1027", base_paise: rs(1000000), rate_bp: 1000, tax_paise: rs(100000), flag: "", cert: "", how: "due", note: "", data: {}, created_at: "2026-09-01T07:00:00+00:00", created_by_name: "TEST" };
  const book = (day, o = {}) => { const f = facts({ tds: [row], ...o }), b = B.buildBooks(f); return V.bookOf({ b, facts: f, st: null, head: { parties: [], accounts: [], moves: [], years: [], prefs: {} } }, day ? [{ id: uid(1, 9), day, bsr: "0000001", serial: "00001", tax_paise: rs(100000), interest_paise: 0, fee_paise: 0, other_paise: 0, minor: "200", form: "140", covers: [`tds:${id}`], entry: "", voucher_id: null, note: "", created_at: `${day}T07:00:00+00:00`, created_by_name: "TEST" }] : []); };
  const of = (day) => D.noTdsOf(book(day), 2026, "2027-08-31").map((x) => [x.why, x.off / 100]), back = (day, from) => D.noTdsBack(book(day), { from, to: `${Number(from.slice(0, 4)) + 1}-03-31` }, plainDay) / 100;
  assert.deepEqual([of(""), of("2027-08-31"), of("2027-10-15")], [[["paid", 300000]], [], [["late", 300000]]]); assert.deepEqual([back("2027-10-15", "2027-04-01"), back("2027-08-31", "2027-04-01"), back("2027-10-15", "2028-04-01"), back("", "2027-04-01")], [300000, 0, 0, 0]);
  assert.equal(D.noTdsBack(book("2027-10-15", { setup: { ...B.newSetup("2027-06-10"), begin: "2027-04-01", entity: "prop" } }), { from: "2027-04-01", to: "2028-03-31" }, plainDay), 0, "of a year before the books nobody here knows what its return did");
});
