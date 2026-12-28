// The income of a year for the income tax: every figure against a sum worked out by hand (lib/books-income.ts and what it stands on).
import assert from "node:assert/strict"; import { test } from "node:test"; import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const { buildBooks, newSetup } = await jiti.import("./books.ts"), { incomeOf, payLimit, interestOn, taxAsOf } = await jiti.import("./books-income.ts"), { NO_TAX_IN, cleanTaxIn } = await jiti.import("./books-tax-in.ts"), { blocksOf, leftAt } = await jiti.import("./books-blocks.ts"), { presumeOf, turnOf } = await jiti.import("./books-turnover.ts"), { advanceOf, monthsFrom, paidFor, taxPaidIn } = await jiti.import("./books-advance.ts"), law = await jiti.import("./books-law.ts");
const R = 100, Lakh = 100_000 * R;
let n = 0; const v = (day, kind, lines, o = {}) => ({ id: `v${++n}`, kind, code: `V${n}`, day, lines, who: "", about: "", ref: "", ca: false, cancelled: false, created_at: `${day}T10:00:00.000Z`, created_by_name: "", src: "hand", ...o });
const facts = (o = {}) => ({ setup: { ...newSetup("2027-06-10"), begin: "2026-04-01", entity: "prop" }, stateCode: "24", today: "2027-06-10", bills: [], purchases: [], papers: [], expenses: [], jobs: [], slips: [], items: [], accounts: [], vouchers: [], opening: [], moved: {}, stockAt: () => 0, ...o });
const l = (acc, p, party) => ({ acc, p, ...(party ? { party } : {}) });
/** Sales of `sale` and costs of `cost`, all by bank, in June 2026. */
const simple = (sale, cost, o = {}, more = []) => facts({ ...o, vouchers: [v("2026-06-10", "receipt", [l("cash", sale), l("sales", -sale)]), v("2026-06-11", "journal", [l("rent", cost), l("exp_pay", -cost)]), ...more] });
const ask = (f, o = {}, t = {}) => { const b = buildBooks(f), tax = { ...NO_TAX_IN, ...t }, y = o.y ?? 2026; const turn = turnOf(b, f, "2026-04-01", f.today < "2027-03-31" ? f.today : "2027-03-31", "2027-08-31"); return { b, ...incomeOf({ b, accounts: f.accounts, y, today: f.today, t: tax, typed: (yy) => (yy === y ? tax.blocks : {}), presumed: presumeOf(turn, f.setup.entity, tax), due: "2027-08-31", cash: [], dues: [], pf: [], small: [], noTds: [], back: { dues: 0, small: 0 }, ...o }) }; };
const at = (r, id) => r.lines.find((x) => x.id === id)?.p;

test("a plain shop: profit of the books, rounded to ten rupees, the tax of the new regime", () => {
  const r = ask(simple(20 * Lakh, 6.5 * Lakh)); assert.equal(at(r, "net"), 13.5 * Lakh); assert.equal(r.total, 13.5 * Lakh); assert.equal(r.as, "new");
  // 4 lakh free, 4 at 5 %, 4 at 10 %, 1.5 at 15 % = 20,000 + 40,000 + 22,500; cess 4 %
  assert.equal(r.tax.total, 85_800 * R); assert.equal(r.net, 85_800 * R); assert.equal(r.over, true); assert.equal(r.rest, 0);
  const small = ask(simple(20 * Lakh, 8 * Lakh)); assert.equal(small.total, 12 * Lakh); assert.equal(small.all, 0);
  const old = ask(simple(20 * Lakh, 10 * Lakh), {}, { regime: "old", off: 1.5 * Lakh }); assert.equal(old.total, 8.5 * Lakh); assert.equal(old.tax.tax, 82_500 * R); assert.equal(at(old, "off"), -1.5 * Lakh);
  assert.equal(ask(simple(20 * Lakh, 10 * Lakh), {}, { off: 1.5 * Lakh }).total, 10 * Lakh, "the new regime has no such deductions");
  assert.equal(ask({ ...simple(20 * Lakh, 8 * Lakh), setup: { ...newSetup("2027-06-10"), begin: "2026-04-01", entity: "huf" } }).tax.rebate, 0, "no rebate for an HUF");
});
test("every line of the computation adds up to the total", () => {
  const assets = [{ id: "a1", kind: "asset", name: "Car", opening: null, active: true, data: { cls: "car", cost: 6 * Lakh, bought: "2026-05-01", way: "slm", bp: 0, life: 8, from: "capital" } }];
  const f = simple(30 * Lakh, 8 * Lakh, { accounts: assets }, [v("2026-07-01", "journal", [l("fines", 5000 * R), l("exp_pay", -5000 * R)]), v("2026-08-01", "receipt", [l("bank:main", 12_000 * R), l("interest_in", -12_000 * R)])]);
  const r = ask(f, { back: { dues: 1000 * R, small: 2000 * R } }, { adj: [{ what: "Donation", p: 11_000 * R }, { what: "Allowed", p: -3000 * R }], other: [{ what: "House", p: 50_000 * R, k: "house" }], loss: 40_000 * R, wear: 10_000 * R });
  // Companies Act way in the books, 15 % of the block for the tax
  const book = at(r, "wear"); assert.ok(book > 0); assert.equal(at(r, "itwear"), -90_000 * R); assert.equal(at(r, "fines"), 5000 * R); assert.equal(at(r, "got"), -12_000 * R); assert.equal(at(r, "interest_in"), 12_000 * R);
  const business = 30 * Lakh - 8 * Lakh - 5000 * R + 5000 * R + 11_000 * R - 3000 * R - 90_000 * R - 3000 * R; assert.equal(r.business, business); assert.equal(r.total, business - 50_000 * R + 62_000 * R);
  let t = 0; for (const x of r.lines) { if (x.s === "sum" && x.id !== "all") assert.equal(Math.round(x.p), Math.round(t), x.id); else if (x.id === "total") { assert.equal(x.p, t); break; } else if (!x.s) t += x.p; }
});
test("partners: interest up to 12 % day by day, pay up to the limit of the book profit", () => {
  assert.equal(payLimit(-5 * Lakh), 3 * Lakh); assert.equal(payLimit(2 * Lakh), 3 * Lakh); assert.equal(payLimit(6 * Lakh), 5.4 * Lakh); assert.equal(payLimit(10 * Lakh), 7.8 * Lakh); assert.equal(payLimit(14.9 * Lakh), 10.74 * Lakh);
  const partners = ["A", "B"].map((x, i) => ({ id: x, kind: "partner", name: `TEST ${x}`, opening: -(i ? 5 : 10) * Lakh, active: true, data: { share: 50 } }));
  const f = simple(30 * Lakh, 10 * Lakh, { setup: { ...newSetup("2027-06-10"), begin: "2026-04-01", entity: "firm" }, accounts: partners }, [v("2027-03-31", "journal", [l("partner_interest", 1.8 * Lakh), l("partner:A", -1.2 * Lakh), l("partner:B", -0.6 * Lakh)]), v("2027-03-31", "journal", [l("partner_salary", 15 * Lakh), l("partner:A", -9 * Lakh), l("partner:B", -6 * Lakh)])]), r = ask(f);
  assert.ok(Math.abs(interestOn(r.b, "partner:A", "2026-04-01", "2027-03-31") - 1.2 * Lakh) < 700 * R, "ten lakh for a year at 12 %"); assert.equal(r.as, "firm");
  const interest = -at(r, "interest"), book = 20 * Lakh - interest; assert.equal(at(r, "book"), book); assert.equal(r.limit, payLimit(book)); assert.equal(-at(r, "pay"), payLimit(book)); assert.equal(r.business, book - payLimit(book));
  assert.equal(r.partners.reduce((a, p) => a + p.payOk, 0), payLimit(book)); assert.equal(r.tax.tax, Math.round(r.total * 0.3)); const after = 20 * Lakh - 1.8 * Lakh - 15 * Lakh - r.all; assert.equal(r.partners.reduce((a, p) => a + p.share, 0), after); assert.equal(r.partners[0].name, "TEST A");
});
test("losses: this year's against other income but not a salary, earlier ones only against the business", () => {
  const f = simple(5 * Lakh, 9 * Lakh), r = ask(f, {}, { other: [{ what: "Salary", p: 6 * Lakh, k: "salary" }, { what: "Interest", p: 1 * Lakh, k: "interest" }] });
  assert.equal(r.business, -4 * Lakh); assert.equal(r.total, 6 * Lakh); assert.equal(r.loss, 3 * Lakh);
  const g = ask(simple(9 * Lakh, 5 * Lakh), {}, { loss: 6 * Lakh, wear: 1 * Lakh, other: [{ what: "Interest", p: 0.4 * Lakh, k: "interest" }] }); assert.equal(g.loss, 2 * Lakh); assert.equal(g.wear, 0.6 * Lakh); assert.equal(g.total, 0);
  const old = ask(simple(9 * Lakh, 1 * Lakh), {}, { regime: "old", other: [{ what: "House", p: -3 * Lakh, k: "house" }] }); assert.equal(old.total, 6 * Lakh); assert.equal(ask(simple(9 * Lakh, 1 * Lakh), {}, { other: [{ what: "House", p: -3 * Lakh, k: "house" }] }).total, 8 * Lakh);
});
test("the block: half a year's rate, sold things, a block that is used up, and values from the return", () => {
  const a = (id, cls, cost, bought, o = {}, opening = null) => ({ id, kind: "asset", name: id, opening, active: true, data: { cls, cost: cost * R, bought, way: "it", bp: law.ASSET_CLASSES.find((c) => c.key === cls).bp, life: 5, from: "bank:main", ...o } }), none = () => ({});
  const [m] = blocksOf([a("1", "machine", 100_000, "2025-05-01", {}, 80_000 * R), a("2", "car", 200_000, "2026-06-01"), a("3", "office", 40_000, "2026-12-01"), a("4", "bike", 60_000, "2025-05-01", { sold: "2026-08-01", got: 30_000 * R, into: "cash" }, 50_000 * R)], "2026-04-01", 2026, none);
  assert.deepEqual([m.key, m.open, m.long, m.short, m.sold], ["machine1500", 130_000 * R, 200_000 * R, 40_000 * R, 30_000 * R]); assert.equal(m.wear, 45_000 * R + 3000 * R); assert.equal(m.close, 340_000 * R - 48_000 * R); assert.equal(m.from, "books");
  const two = blocksOf([a("2", "car", 200_000, "2026-06-01")], "2026-04-01", 2027, none)[0]; assert.equal(two.open, 170_000 * R); assert.equal(two.wear, 25_500 * R); assert.equal(two.from, "chain");
  const gone = blocksOf([a("4", "bike", 60_000, "2025-05-01", { sold: "2026-08-01", got: 70_000 * R, into: "cash" }, 50_000 * R)], "2026-04-01", 2026, none)[0]; assert.deepEqual([gone.wear, gone.close, gone.gain], [0, 0, 20_000 * R]);
  const last = blocksOf([a("4", "bike", 60_000, "2025-05-01", { sold: "2026-08-01", got: 20_000 * R, into: "cash" }, 50_000 * R)], "2026-04-01", 2026, none)[0]; assert.deepEqual([last.wear, last.close, last.gain], [0, 0, -30_000 * R]);
  const said = blocksOf([a("4", "bike", 60_000, "2025-05-01", { sold: "2026-08-01", got: 20_000 * R, into: "cash" }, 50_000 * R)], "2026-04-01", 2026, () => ({ machine1500: 90_000 * R }))[0]; assert.deepEqual([said.open, said.wear, said.from], [90_000 * R, 10_500 * R, "typed"]);
  const cash = blocksOf([a("5", "office", 25_000, "2026-05-01", { from: "cash" }), a("6", "office", 9000, "2026-05-01", { from: "cash" })], "2026-04-01", 2026, none)[0]; assert.deepEqual([cash.long, cash.cash], [9000 * R, 25_000 * R]);
  // bought 1 June 2024 for one lakh at 15 %: 85,000 after the first year, 72,250 after the second
  assert.equal(leftAt({ cls: "machine", cost: 100_000 * R, bought: "2024-06-01", way: "slm", bp: 0, life: 15 }, "2026-04-01"), 72_250 * R); assert.equal(leftAt({ cls: "machine", cost: 100_000 * R, bought: "2025-12-01", way: "slm", bp: 0, life: 15 }, "2026-04-01"), 92_500 * R);
});
test("the presumptive scheme: the example of the ICAI, its limits, and who cannot use it", () => {
  const t = (bank, cash, other = 0) => ({ total: (bank + cash + other) * Lakh, bank: bank * Lakh, cash: cash * Lakh, other: other * Lakh }), p = presumeOf(t(160, 20), "prop", NO_TAX_IN); assert.equal(p.income, 11.2 * Lakh); assert.equal(p.ok, true);
  assert.equal(presumeOf(t(200, 20), "prop", NO_TAX_IN).ok, false); assert.equal(presumeOf(t(280, 10), "prop", NO_TAX_IN).ok, true, "three crore when little of it is cash"); assert.equal(presumeOf(t(290, 0, 20), "firm", NO_TAX_IN).ok, false);
  for (const e of ["llp", "company"]) assert.equal(presumeOf(t(50, 0), e, NO_TAX_IN).ok, false); assert.equal(presumeOf(t(40, 2), "prop", { ...NO_TAX_IN, work: "prof" }).income, 21 * Lakh); assert.equal(presumeOf(t(40, 0), "huf", { ...NO_TAX_IN, work: "prof" }).ok, false); assert.equal(presumeOf(t(40, 0), "prop", { ...NO_TAX_IN, work: "agent" }).ok, false);
  const r = ask(simple(20 * Lakh, 1 * Lakh), {}, { presume: true }); assert.equal(r.presume, true); assert.equal(r.total, 1.6 * Lakh, "nothing came by bank: 8 %");
});
test("a running year is carried on to 31 March, or follows what the owner expects", () => {
  const f = { ...simple(10 * Lakh, 4 * Lakh), today: "2026-09-30" }, r = ask(f); assert.equal(r.over, false); assert.equal(r.to, "2026-09-30");
  // 183 of 365 days
  assert.equal(r.sofar + r.rest, Math.round((6 * Lakh * 365) / 183)); const e = ask(f, {}, { expect: 15 * Lakh }); assert.equal(e.total, 15 * Lakh); assert.equal(e.rest, 9 * Lakh);
  assert.equal(ask({ ...f, setup: { ...f.setup, begin: "2026-06-01" } }, {}, { early: 2 * Lakh, expect: 15 * Lakh }).sofar, 8 * Lakh);
});
test("a company: 25 % or the minimum tax on the profit of its books, whichever is more", () => {
  const f = simple(30 * Lakh, 10 * Lakh, { setup: { ...newSetup("2027-06-10"), begin: "2026-04-01", entity: "company" } }), r = ask(f); assert.equal(r.tax.total, 5.2 * Lakh); assert.equal(r.mat.total, Math.round(20 * Lakh * 0.14 * 1.04)); assert.equal(r.all, 5.2 * Lakh);
  const loss = ask(f, {}, { loss: 18 * Lakh }); assert.equal(loss.tax.total, 0.52 * Lakh); assert.equal(loss.all, Math.round(20 * Lakh * 0.14 * 1.04)); assert.ok(at(loss, "mat") > 0); assert.equal(ask(f, {}, { rate: "co22", loss: 18 * Lakh }).mat, null);
  assert.equal(taxAsOf("llp", NO_TAX_IN), "firm"); assert.equal(taxAsOf("prop", { ...NO_TAX_IN, regime: "old", age: "80" }), "old80"); assert.equal(taxAsOf("prop", { ...NO_TAX_IN, regime: "old", age: "80", abroad: true }), "old"); assert.equal(law.matBp(2025), 1500);
});
const pay = (day, p) => ({ id: "", day, p: p * R, note: "", href: "", old: false }), adv = (o) => advanceOf({ y: 2026, today: "2027-06-10", net: 100_000 * R, income: 20 * Lakh, paid: [], one: false, due: "2027-08-31", filed: "", ...o });
test("advance tax: four days, the interest for each, and none when twelve or thirty-six per cent was there", () => {
  const none = adv({}); assert.deepEqual(none.steps.map((s) => [s.day, s.need / R, s.interest / R]), [["2026-06-15", 15_000, 450], ["2026-09-15", 45_000, 1350], ["2026-12-15", 75_000, 2250], ["2027-03-15", 100_000, 1000]]); assert.equal(none.part, 5050 * R);
  assert.equal(none.less, 3000 * R, "April, May and a part of June on the whole tax"); assert.equal(none.left, 108_050 * R); assert.equal(none.fee, 0);
  const some = adv({ paid: [pay("2026-06-10", 12_000), pay("2026-09-14", 24_000), pay("2026-12-15", 39_000), pay("2027-03-31", 15_000)] }); assert.deepEqual(some.steps.map((s) => s.interest), [0, 0, 0, 250 * R]); assert.equal(some.less, 0, "ninety per cent by 31 March"); assert.equal(some.left, 10_250 * R);
  assert.equal(adv({ net: 9999 * R }).none, true); assert.equal(adv({ net: 9999 * R }).part, 0); const one = adv({ one: true }); assert.equal(one.steps.length, 1); assert.equal(one.part, 1000 * R);
  const later = adv({ paid: [pay("2027-05-20", 50_000)] }); assert.equal(later.after, 50_000 * R); assert.equal(later.less, 1000 * R + 1000 * R + 500 * R);
  const running = adv({ today: "2026-12-28", paid: [pay("2026-12-10", 20_000)] }); assert.deepEqual(running.steps.map((s) => s.state), ["over", "over", "over", "next"]); assert.equal(running.steps[3].short, 80_000 * R); assert.equal(running.less, 0);
});
test("a late return: interest from the next day on, the fee, and tax paid after the last day", () => {
  const r = adv({ today: "2027-11-05", paid: [pay("2027-03-10", 100_000)] }); assert.equal(r.late, 0); assert.equal(r.fee, 5000 * R); assert.equal(adv({ today: "2027-11-05", income: 5 * Lakh }).fee, 1000 * R);
  const l1 = adv({ today: "2027-11-05" }); assert.equal(l1.late, 3000 * R, "September, October and a part of November"); assert.equal(adv({ today: "2027-11-05", filed: "2027-08-31" }).isLate, false); assert.equal(adv({ today: "2027-11-05", filed: "2027-10-10" }).late, 2000 * R);
  assert.deepEqual([monthsFrom("2027-04-01", "2027-04-01"), monthsFrom("2027-04-01", "2027-04-30"), monthsFrom("2027-04-01", "2027-05-01"), monthsFrom("2026-11-22", "2026-12-21")], [1, 1, 2, 1]);
});
test("tax paid: from the books, marked for the year before, against a provision, and typed", () => {
  const f = simple(20 * Lakh, 5 * Lakh, {}, [v("2026-07-20", "payment", [l("advance_tax", 9000 * R), l("cash", -9000 * R)]), v("2026-09-10", "payment", [l("advance_tax", 40_000 * R), l("bank:main", -40_000 * R)]), v("2026-10-10", "payment", [l("tax_prov", 7000 * R), l("cash", -7000 * R)]), v("2027-05-02", "payment", [l("advance_tax", 3000 * R), l("cash", -3000 * R)]), v("2026-09-12", "journal", [l("advance_tax", 1), l("suspense", -1)])]), b = buildBooks(f), ids = f.vouchers.filter((x) => ["2026-07-20", "2027-05-02"].includes(x.day)).map((x) => `voucher:${x.id}`);
  const list = taxPaidIn(b, "2026-04-01", "2027-03-31", ids); assert.deepEqual(list.map((r) => [r.p / R, r.old]), [[9000, true], [40_000, false], [7000, true]]);
  assert.deepEqual(paidFor(b, 2026, { ...NO_TAX_IN, before: [ids[0]], paid: [{ day: "2026-12-01", p: 500 * R }] }, { ...NO_TAX_IN, before: [ids[1]] }).map((r) => r.p / R), [40_000, 500, 3000]); assert.deepEqual(paidFor(b, 2025, NO_TAX_IN, { ...NO_TAX_IN, before: [ids[0]] }).map((r) => r.p / R), [9000, 7000]);
});
test("what is typed is cleaned: nothing below zero where that makes no sense, no unknown words", () => {
  const t = cleanTaxIn({ regime: "x", age: "60", other: [{ what: " a  b ", p: 100.4, k: "nope" }, { p: 0 }], off: -5, loss: 1e20, adj: [{ what: "c", p: -7 }], blocks: { machine1500: 5, "bad key": 1, furniture1000: "9" }, expect: -3, paid: [{ day: "2026-02-30", p: 4 }, { day: "2026-06-10", p: 4 }], form168: 0, before: ["voucher:1", 3], filed: "2027-08-01", early: -9 });
  assert.deepEqual([t.regime, t.age, t.other, t.off, t.loss, t.adj, t.blocks, t.expect, t.paid.length, t.form168, t.before, t.filed, t.early], ["", "60", [{ what: "a b", p: 100, k: "other" }], 0, 0, [{ what: "c", p: -7 }], { machine1500: 5 }, -3, 1, 0, ["voucher:1"], "2027-08-01", -9]); assert.deepEqual(cleanTaxIn(null), NO_TAX_IN);
});
test("a late return: the interest runs until the return is given, also when the tax was paid soon after the last day", () => {
  const o = { today: "2027-12-28", filed: "2027-12-28" }; assert.equal(adv({ ...o, paid: [pay("2027-09-05", 100_000)] }).late, 4000 * R, "four months on what was missing on 31 August"); assert.equal(adv({ ...o, paid: [pay("2027-08-30", 100_000)] }).late, 0); assert.equal(adv({ ...o, paid: [pay("2027-08-30", 40_000), pay("2027-10-01", 60_000)] }).late, 2400 * R);
  // Who need not give a return pays no fee; a firm must give one with a loss too.
  const late = { today: "2027-11-05", net: 0 }; assert.deepEqual([adv({ ...late, income: 3 * Lakh, must: false }).fee, adv({ ...late, income: 3 * Lakh, must: true }).fee, adv({ ...late, income: 0, must: true }).fee], [0, 1000 * R, 1000 * R]);
});
test("a machine not used by 31 March wears down only from its first use on; one bought just before the books is a new one", () => {
  const a = (bought, o = {}, opening = null) => ({ id: "1", kind: "asset", name: "TEST", opening, active: true, data: { cls: "machine", cost: 200_000 * R, bought, way: "it", bp: 1500, life: 15, from: "bank:main", ...o } }), of = (x, begin, y) => blocksOf([x], begin, y, () => ({}))[0];
  const idle = a("2027-03-20", { used: "2027-04-10" }), one = of(idle, "2026-04-01", 2026), two = of(idle, "2026-04-01", 2027); assert.deepEqual([one.short, one.wear, one.close], [200_000 * R, 0, 200_000 * R]); assert.deepEqual([two.open, two.wear, two.close], [200_000 * R, 30_000 * R, 170_000 * R], "then at the full rate");
  for (const way of ["it", "wdv"]) { const m = of(a("2026-12-01", { way }, 200_000 * R), "2027-01-01", 2026); assert.deepEqual([m.open, m.short, m.wear], [0, 200_000 * R, 15_000 * R], `${way}: bought in December, the books begin in January`); }
  assert.equal(leftAt({ cls: "machine", cost: 100_000 * R, bought: "2025-03-20", used: "2025-04-10", way: "slm", bp: 0, life: 15 }, "2026-04-01"), 85_000 * R, "nothing for the year it stood still");
  const r = ask(simple(20 * Lakh, 5 * Lakh, { accounts: [idle] })), says = r.lines.find((x) => x.id === "itwear")?.note?.en ?? ""; assert.equal(at(r, "itwear"), undefined); assert.equal(says, ""); assert.equal(ask(simple(20 * Lakh, 5 * Lakh, { accounts: [idle, { ...a("2026-05-01"), id: "2" }] })).lines.find((x) => x.id === "itwear").note.en, "Nothing for ₹2,00,000 of things not used by 31 March: it starts in the year of their first use.");
});
test("this year's loss from a house goes before the losses of earlier years", () => {
  const r = ask(simple(9 * Lakh, 4 * Lakh), {}, { regime: "old", loss: 5 * Lakh, other: [{ what: "House", p: -2 * Lakh, k: "house" }] }); assert.deepEqual([at(r, "oldloss"), r.total, r.loss], [-3 * Lakh, 0, 2 * Lakh], "two lakh are still there for the next year");
  const job = ask(simple(9 * Lakh, 4 * Lakh), {}, { regime: "old", loss: 5 * Lakh, other: [{ what: "House", p: -2 * Lakh, k: "house" }, { what: "Job", p: 3 * Lakh, k: "salary" }] }); assert.deepEqual([job.total, job.loss], [1 * Lakh, 0], "the salary takes the house's loss first");
});
test("partners' interest without a partner's name: nothing is allowed, and the line says what to do", () => {
  const f = (to) => simple(30 * Lakh, 10 * Lakh, { setup: { ...newSetup("2027-06-10"), begin: "2026-04-01", entity: "firm" }, accounts: [{ id: "A", kind: "partner", name: "TEST A", opening: -10 * Lakh, active: true, data: { share: 100 } }] }, [v("2027-03-31", "journal", [l("partner_interest", 2.4 * Lakh), l(to, -2.4 * Lakh)])]), named = ask(f("partner:A")), none = ask(f("exp_pay"));
  assert.ok(Math.abs(at(named, "interest") + 1.2 * Lakh) < 700 * R, "12 % of ten lakh"); assert.equal(at(named, "whose"), undefined); assert.equal(at(none, "interest"), undefined); assert.equal(none.business, 20 * Lakh); assert.match(none.lines.find((x) => x.id === "whose").say.en, /^₹2,40,000 of partners' interest has no partner's name/);
});
test("the minimum tax just above one crore grows by no more than the profit", () => {
  // Hand: 14 % of 1,00,00,000 = 14,00,000. At 1,00,50,000 tax and surcharge stop at 14,50,000, at 1,02,00,000 7 % is less: 14,28,000 + 99,960. Then 4 % cess.
  const mat = (p) => ask(simple(p * Lakh + Lakh, Lakh, { setup: { ...newSetup("2027-06-10"), begin: "2026-04-01", entity: "company" } })).mat.total / R; assert.deepEqual([100, 100.5, 101, 102].map(mat), [1_456_000, 1_508_000, 1_560_000, 1_589_078.4]);
});
