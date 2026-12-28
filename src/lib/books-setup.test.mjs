// What a person types into the books: cleaned, and refused in both languages when it cannot be right. Run: node --test src/lib/books-setup.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const S = await jiti.import("./books-setup.ts"), A = await jiti.import("./books-accounts.ts");

const own = [["bank:b1", "bank", "TEST Bank"], ["bank:b2", "bank", "TEST Bank 2"], ["ledger:x", "expenses", "TEST Own"], ["loan:l", "loans", "TEST Loan"]].map(([key, g, en]) => ({ key, g, en, hi: en }));
const accs = new Map([...A.FIXED, ...own].map((a) => [a.key, a])), ctx = { accs, begin: "2026-04-01", today: "2026-12-28" };
const v = (o) => S.cleanVoucher({ kind: "receipt", day: "2026-12-01", lines: [{ acc: "cash", p: 50000 }, { acc: "capital", p: -50000 }], ...o }, ctx);

test("an entry: two sides that agree, in the books' time, cash and bank where they belong", () => {
  const ok = v({ who: " TEST  Owner ", ref: "UTR1", client_id: "c1" }); assert.equal(ok.kind, "receipt"); assert.equal(ok.who, "TEST Owner"); assert.deepEqual(ok.lines, [{ acc: "cash", p: 50000 }, { acc: "capital", p: -50000 }]);
  for (const [o, en] of [
    [{ kind: "x" }, /kind of entry/], [{ day: "2026-02-30" }, /Choose the date/], [{ day: "2026-12-29" }, /still to come/], [{ day: "2026-03-31" }, /begin on 2026-04-01/], [{ lines: [] }, /amount/],
    [{ lines: [{ acc: "cash", p: 50000 }, { acc: "capital", p: -40000 }] }, /differ by ₹100/], [{ lines: [{ acc: "cash", p: 5 }, { acc: "nothing", p: -5 }] }, /account in every line/], [{ lines: [{ acc: "cash", p: 5 }, { acc: "stock_change", p: -5 }] }, /account in every line/],
    [{ lines: [{ acc: "cash", p: -5 }, { acc: "rent", p: 5 }] }, /where the money came/], [{ kind: "payment" }, /where the money went from/], [{ kind: "contra" }, /two different places/], [{ kind: "contra", lines: [{ acc: "cash", p: 5 }, { acc: "cash", p: -5 }] }, /two different places/],
    [{ kind: "journal" }, /not a journal/], [{ lines: [{ acc: "cash", p: 5 }, { acc: "customers", p: -5 }] }, /name or mobile/],
  ]) { const x = v(o); assert.match(x.en ?? "", en); assert.ok(/[ऀ-ॿ]/.test(x.hi)); assert.ok(S.isSay(x)); }
  assert.equal(v({ kind: "contra", lines: [{ acc: "cash", p: -5 }, { acc: "bank:b1", p: 5 }] }).kind, "contra"); assert.equal(v({ kind: "journal", lines: [{ acc: "audit_fee", p: 5 }, { acc: "audit_pay", p: -5 }] }).kind, "journal"); assert.ok(!S.isSay(ok));
  const c = v({ lines: [{ acc: "cash", p: 5 }, { acc: "customers", phone: "+91 91000-00001", name: "TEST Asha", p: -5 }] }); assert.deepEqual(c.lines[1], { acc: "customers", party: "t:9100000001", name: "TEST Asha", p: -5 }); assert.equal(c.who, "TEST Asha");
  assert.equal(S.voucherCode("journal", "2027-03-31", 7), "JV/2026-27/7");
});

test("a person is known by a key, a mobile or a name", () => {
  assert.deepEqual(S.cleanWho({ party: "p:TESTA0002B" }), { party: "p:TESTA0002B", name: "" }); assert.deepEqual(S.cleanWho({ name: "TEST  Traders." }), { party: "n:test traders", name: "TEST Traders." });
  assert.equal(S.cleanWho({ name: " ", phone: "123" }), null); assert.equal(S.cleanWho({ party: "x:1" }), null); assert.deepEqual(S.cleanWho({ party: "counter" }), { party: "counter", name: "" });
});

test("opening balances: only what stands in a balance sheet, once each; banks and loans have their own", () => {
  const o = S.cleanOpening([{ acc: "cash", p: 100 }, { acc: "cash", p: 200 }, { acc: "sales", p: -5 }, { acc: "rent", p: 5 }, { acc: "bank:b1", p: 5 }, { acc: "bank:main", p: 5 }, { acc: "ledger:x", p: 5 }, { acc: "open_diff", p: 5 }, { acc: "customers", name: "TEST A", p: 70 }, { acc: "customers", name: "test a", p: 80 }, { acc: "customers", p: 9 }, { acc: "suppliers", phone: "9000000001", p: -30 }, { acc: "deposits", p: 0 }, { acc: "deposits", p: "50.4" }], new Map([...accs, ["bank:main", { key: "bank:main", g: "bank", en: "Bank", hi: "Bank" }]]));
  assert.deepEqual(o, [{ acc: "cash", p: 100 }, { acc: "bank:main", p: 5 }, { acc: "customers", party: "n:test a", name: "TEST A", p: 70 }, { acc: "suppliers", party: "t:9000000001", name: "", p: -30 }, { acc: "deposits", p: 50 }]);
  assert.deepEqual(S.cleanOpening("x", accs), []); assert.deepEqual(S.cleanOpening([{ acc: "stock", p: 0 }, { acc: "cash", p: 0 }], accs), [{ acc: "stock", p: 0 }], "no goods on the first morning is a figure, not a gap");
});

test("accounts of the owner, the settings, the first day", () => {
  assert.deepEqual(S.cleanAccount({ kind: "bank", name: "TEST Bank", opening: "5000", data: { bank: "TEST", last: "xx1234", ifsc: "test0001234" } }), { kind: "bank", name: "TEST Bank", opening: 5000, data: { bank: "TEST", last: "1234", ifsc: "TEST0001234" } });
  const l = S.cleanAccount({ kind: "loan", name: "TEST Van loan", opening: 900000, data: { day: "2025-06-10", principal: 3000000, bp: 1200, emi: 150000, auto: true, from: "bank:b1" } }); assert.equal(l.opening, -900000); assert.equal(l.data.first, "2025-07-10"); assert.equal(l.data.lender, "TEST Van loan");
  assert.match(S.cleanAccount({ kind: "loan", name: "x", data: { day: "2025-06-10", principal: 3000000, auto: true } }).en, /EMI/); assert.match(S.cleanAccount({ kind: "loan", name: "x", data: {} }).en, /amount/); assert.match(S.cleanAccount({ kind: "bank" }).en, /name/);
  assert.equal(S.cleanAccount({ kind: "asset", name: "Van", opening: 99999999, data: { cost: 5000000, bought: "2025-01-01", way: "it", bp: 1500 } }).opening, 5000000); assert.match(S.cleanAccount({ kind: "asset", name: "Van", data: { cost: 5, bought: "2025-01-01" } }).en, /kind of thing/);
  assert.deepEqual(S.cleanAccount({ kind: "partner", name: "TEST One", opening: -500, data: { share: 60000, pan: "testa0002b" } }), { kind: "partner", name: "TEST One", opening: -500, data: { share: 10000, pan: "TESTA0002B" } });
  assert.equal(S.cleanAccount({ kind: "ledger", name: "Fuel", opening: 5, data: { g: "expenses" } }).opening, null); assert.match(S.cleanAccount({ kind: "ledger", name: "Fuel", data: { g: "sales" } }).en, /group/); assert.match(S.cleanAccount({ kind: "x", name: "y" }).en, /Nothing/);
  assert.deepEqual(S.cleanPrefs({ modes: { upi: "b1", card: "b2; drop", gold: "b1" }, main: "b1", unknown: "bank", pan: "testa0002b", tan: "DELT12345A", legal: " TEST  Co ", place: { "ledger:l1": "other_cur", rent: "a b", "x<y": "other", fees: 5 } }), { modes: { upi: "b1" }, main: "b1", unknown: "bank", legal: "TEST Co", pan: "TESTA0002B", tan: "DELT12345A", place: { "ledger:l1": "other_cur" } });
  assert.equal(S.cleanPrefs(null).unknown, "cash"); assert.equal(S.cleanEntity("trust"), "prop"); assert.equal(S.cleanBegin("2026-04-01", "2026-12-28"), "2026-04-01"); assert.equal(S.cleanBegin("2027-04-01", "2026-12-28"), null); assert.equal(S.cleanBegin("2019-04-01", "2026-12-28"), null);
  assert.deepEqual(S.yearsOf("2025-10-01", "2027-05-01"), [2027, 2026, 2025]); assert.deepEqual(S.yearSpan(2025, "2025-10-01", "2027-05-01"), { from: "2025-10-01", to: "2026-03-31" }); assert.deepEqual(S.yearSpan(2027, "2025-10-01", "2027-05-01"), { from: "2027-04-01", to: "2027-05-01" });
});

test("what the TDS statements need: cleaned, kept only when given", () => {
  assert.equal("tds" in S.cleanPrefs({ main: "b1" }), false); const t = S.cleanPrefs({ tds: { person: " TEST  Owner ", role: "PARTNER", ppan: "tstpa0001a", flat: "12/A", road: "TEST Road", area: "", district: "New Delhi", state: "07", pin: "11 00 01", email: "test@example.test", phone: "+91 98765-00000", prof: true, no: ["ads", "sales", "<x>", "ads"] } }).tds;
  assert.equal(t.person, "TEST Owner"); assert.equal(t.ppan, "TSTPA0001A"); assert.equal(t.pin, "110001"); assert.equal(t.state, "07"); assert.equal(t.prof, true); assert.ok(t.no.includes("ads")); assert.equal(new Set(t.no).size, t.no.length); assert.ok(!t.no.includes("<x>"));
  const none = S.cleanTds(null); assert.equal(none.prof, false); assert.deepEqual(none.no, []); assert.equal(S.cleanTds({ ppan: "WRONG" }).ppan, ""); assert.equal(S.cleanTds({ pin: "12" }).pin.length === 6, false);
  assert.ok(S.okTan("DELT12345A")); assert.ok(!S.okTan("TSTPA0001A"));
});

test("the lists of choices name accounts that exist, and money spent on an expense goes to Expenses", () => {
  for (const k of [...S.MONEY_IN, ...S.MONEY_OUT]) assert.ok(accs.has(k), k);
  assert.ok(S.isSpend(accs, "rent") && S.isSpend(accs, "charges") && S.isSpend(accs, "freight") && S.isSpend(accs, "ledger:x")); for (const k of ["drawings", "suppliers", "sales_ret", "purchases", "wear", "stock_change", "nothing"]) assert.ok(!S.isSpend(accs, k), k);
  const p = S.pickable(accs.values()); assert.ok(!p.some((a) => A.OWN_ACCS.includes(a.key))); assert.equal(p[0].key, "cash"); assert.equal(new Set(A.FIXED.map((a) => a.key)).size, A.FIXED.length); assert.ok(A.FIXED.every((a) => a.en && a.hi && a.g in A.GROUPS));
});
