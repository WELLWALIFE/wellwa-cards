// What a line of the bank is: proposals against a made-up shop whose bank prints lines as banks do, so that every answer can be checked;
// and the reconciliation, which must come out to the paisa. Run: node --test src/lib/books-bank.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { bankOf } from "./books-bank-sample.mjs";
import { makeShop, rnd, uid } from "./books-sample.mjs";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const M = await jiti.import("./mobile.ts"), G = await jiti.import("./gst.ts"), B = await jiti.import("./books.ts");
const K = await jiti.import("./books-bank.ts");
const BANK = uid(1, 9), KEY = `bank:${BANK}`;
function shop(seed, o = {}) {
  const s = makeShop({ M, G }, seed, { from: "2026-06-01", to: "2026-12-20", begin: "2026-04-01", busy: 1.4, ...o }), facts = { ...s.facts, today: "2026-12-28", accounts: [...s.facts.accounts, { id: BANK, kind: "bank", name: "TEST Bank", opening: 50_000_00, data: {}, active: true }] };
  facts.setup = { ...facts.setup, main: BANK, modes: {} }; const b = B.buildBooks(facts), open = B.balOf(B.balancesOn(b, "2026-06-01"), KEY); return { b, facts, lines: bankOf(b, BANK, rnd, { from: "2026-06-01", to: "2026-12-20", open }) };
}
const ctx = (b, lines, more = {}) => ({ money: K.moneyFor(b, BANK, K.takenBy(lines)), rules: [], cheques: [], customers: [], suppliers: [], loans: [], ok: (a) => b.accs.has(a), ...more });
const L = (o) => ({ id: "x", account: BANK, day: "2026-11-05", seq: 0, n: 1, paise: 0, text: "", ref: "", bal: null, state: "open", money: [], data: {}, ...o });
const P = (o) => ({ id: "m", day: "2026-11-05", p: 0, all: 0, src: "paid", mode: "upi", who: "", no: "", note: "", on: KEY, how: "here", ...o });
const bare = { money: [], rules: [], cheques: [], customers: [], suppliers: [], loans: [], ok: () => true };

test("a year of a shop: what is called sure is right, and most lines need only the one tap", () => {
  let all = 0, sure = 0, right = 0, wrong = [], known = 0, found = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const { b, lines } = shop(seed), ideas = K.ideasFor(lines, ctx(b, lines)), e = new Map(b.entries.map((x) => [x.id, x])), sig = (id) => { const x = e.get(id); return `${x.day}|${x.mode}|${x.lines.map((l) => l.p).join()}`; }, used = new Set();
    for (const l of lines) {
      all++; const i = ideas.get(l.id), t = l.truth; if (t.ids || t.acc || t.pair) known++;
      if (i?.k === "same") for (const id of i.ids) { assert.ok(!used.has(id), "one payment for two lines"); used.add(id); }
      if (i?.k === "same") assert.equal(i.ids.reduce((a, id) => a + K.moneyFor(b, BANK, { on: new Map(), way: new Set() }).find((m) => m.id === id).p, 0) + i.gap, l.paise);
      const ok = !i ? false : i.k === "same" ? !!t.ids && i.ids.length === t.ids.length && [...i.ids].map(sig).sort().join(";") === [...t.ids].map(sig).sort().join(";") : i.k === "pair" ? !!t.pair && lines.find((x) => x.id === i.id).truth.pair === t.pair : i.k === "new" ? i.acc === t.acc : false;
      if (ok) found++; if (i?.sure) { sure++; if (ok) right++; else wrong.push([seed, l.day, l.text, l.paise, JSON.stringify(i).slice(0, 120), JSON.stringify(t).slice(0, 120)]); }
    }
  }
  console.log(`      lines ${all}, called sure ${sure} (${Math.round((sure / all) * 100)}%), of them right ${right}; proposal right for ${found} of ${known} lines that are something the books know`);
  assert.deepEqual(wrong, []); assert.ok(sure / all > 0.6, `sure only ${sure} of ${all}`); assert.ok(found / known > 0.93, `found ${found} of ${known}`);
});
/** As the owner would: every line that is in the books is matched (payments without a way are first moved to the bank), its charges written. */
function confirmed(seed) {
    const { b, lines } = shop(seed), open = K.moneyFor(b, BANK, { on: new Map(), way: new Set() }), by = new Map(open.map((m) => [m.id, m]));
    const moved = {}, fees = []; for (const l of lines) if (l.truth.ids) { l.state = "done"; l.money = l.truth.ids.map((id) => ({ id, p: by.get(id).p })); for (const id of l.truth.ids) if (by.get(id).on !== KEY) moved[id] = KEY; if (l.truth.gap) { const id = `fee-${l.id}`; fees.push({ id, kind: "payment", code: id, day: l.day, lines: [{ acc: "charges", p: -l.truth.gap }, { acc: KEY, p: l.truth.gap }], who: "", about: "", ref: "", ca: false, cancelled: false, created_at: `${l.day}T10:00:00Z`, created_by_name: "", src: "bank" }); l.money.push({ id: `voucher:${id}`, p: l.truth.gap }); } } else if (l.truth.pair) l.state = "skip";
    const { facts } = shop(seed), b2 = B.buildBooks({ ...facts, moved: { ...facts.moved, ...moved }, vouchers: [...facts.vouchers, ...fees] }); return { b: b2, lines };
}
test("confirmed lines leave nothing over: the bank and the books agree to the paisa, on the last day and in the middle", () => {
  for (const seed of [1, 5, 9]) {
    const { b: b2, lines } = confirmed(seed), now = K.checkLinks(b2, lines); assert.equal(now.filter((l) => l.lost).length, 0);
    for (const day of ["2026-12-20", "2026-09-30", "2026-07-15"]) {
      const c = K.reconcile(b2, BANK, now, day); assert.equal(c.start, 0, `seed ${seed}, ${day}`); assert.equal(c.holes.length, 0);
      const waits = c.waiting.reduce((a, m) => a + m.p, 0), missing = lines.filter((l) => c.missing.includes(l.id)).reduce((a, l) => a + l.paise, 0), left = lines.filter((l) => c.left.includes(l.id)).reduce((a, l) => a + l.paise, 0); assert.equal(c.bank, c.books - waits + missing + left + c.early);
      for (const m of c.waiting) assert.ok(m.day <= day); if (day === "2026-12-20") assert.ok(c.missing.every((id) => { const t = lines.find((l) => l.id === id).truth; return t.acc || t.none; }));
    }
  }
});
test("a wrong opening balance, a missing month and a line left out are each told apart", () => {
  const { b, lines } = confirmed(2), wrong = lines.map((l) => ({ ...l, bal: l.bal + 1234_00 })), day = "2026-12-20", c = K.reconcile(b, BANK, wrong, day); assert.equal(c.start, 1234_00); assert.equal(K.reconcile(b, BANK, lines, day).start, 0);
  const cut = lines.filter((l) => l.day < "2026-08-01" || l.day > "2026-08-31"), h = K.reconcile(b, BANK, cut, day); assert.equal(h.holes.length, 1); assert.equal(h.start, 0, "a missing month is not a wrong opening balance"); assert.ok(h.holes[0].after < "2026-08-01" && h.holes[0].before > "2026-08-31"); assert.equal(h.holes[0].paise, lines.filter((l) => l.day.startsWith("2026-08")).reduce((a, l) => a + l.paise, 0));
  const dim = K.reconcile(b, BANK, cut.map((l, i) => (i % 3 ? { ...l, bal: null } : l)), day); assert.equal(dim.holes.length, 1, "a line without a balance does not hide it"); assert.equal(dim.holes[0].paise, h.holes[0].paise); assert.equal(dim.start, 0);
  assert.equal(K.reconcile(b, BANK, [], day), null); assert.equal(K.reconcile(b, BANK, lines.map((l) => ({ ...l, bal: null })), day).bank, null);
});
test("a bill cancelled afterwards opens its line again", () => {
  const { b, facts, lines } = shop(3), l = lines.find((x) => x.truth.ids?.[0].startsWith("bill:") && x.truth.gap === 0), id = l.truth.ids[0]; l.state = "done"; l.money = [{ id, p: l.paise }];
  assert.equal(K.checkLinks(b, lines).find((x) => x.id === l.id).lost, undefined); const bill = id.split(":")[1], b2 = B.buildBooks({ ...facts, bills: facts.bills.map((x) => (x.id === bill ? { ...x, status: "cancelled" } : x)) }), now = K.checkLinks(b2, lines).find((x) => x.id === l.id);
  assert.equal(now.lost, true); assert.ok(K.isOpen(now)); assert.equal(K.takenBy([now]).on.size, 0);
});
test("one payment in the books, two at the bank: it stays open until both are there", () => {
  const { b, lines } = shop(4), m = K.moneyFor(b, BANK, K.takenBy(lines)).find((x) => x.how === "here" && x.p < -200_00), a = L({ id: "a", paise: Math.round(m.p / 2), state: "done", money: [{ id: m.id, p: Math.round(m.p / 2) }] });
  assert.equal(K.moneyFor(b, BANK, K.takenBy([a])).find((x) => x.id === m.id).p, m.p - Math.round(m.p / 2)); const z = { ...a, id: "z", paise: m.p - Math.round(m.p / 2), money: [{ id: m.id, p: m.p - Math.round(m.p / 2) }] };
  assert.equal(K.moneyFor(b, BANK, K.takenBy([a, z])).find((x) => x.id === m.id), undefined); assert.ok(K.checkLinks(b, [a, z]).every((x) => !x.lost)); assert.equal(K.checkLinks(b, [a, { ...z, paise: m.p, money: [{ id: m.id, p: m.p }] }])[1].lost, true, "more than the entry has");
});

test("the bank's words: way, UPI address, names, numbers", () => {
  const s = K.saidIn("UPI-ASHA TEST-9100000001@OKSBI-SBIN0001234-633412345671-PAYMENT FROM PHONE"); assert.equal(s.way, "upi"); assert.equal(s.vpa, "9100000001@oksbi"); assert.deepEqual(s.words, ["asha", "test"]); assert.deepEqual(s.phones, ["9100000001"]); assert.ok(s.digits.includes("633412345671"));
  for (const [t, w] of [["NEFT DR-ICIC0000104-TEST", "bank"], ["TO TRANSFER-UPI/DR/6334/TEST", "upi"], ["ATW-4160-TEST", "cash"], ["CHQ PAID-MICR", "cheque"], ["POS 4160 TEST", "card"], ["IMPS-6334-TEST", "bank"], ["TEST", ""]]) assert.equal(K.saidIn(t).way, w, t);
  assert.equal(K.nameFit("Asha Test", s), 1); assert.equal(K.nameFit("Asha Kumar", s), 1, "a common name does not count against it"); assert.equal(K.nameFit("Bharat Stores", s), 0); assert.equal(K.nameFit("", s), 0);
  assert.equal(K.nameFit("Chandrashekhar Test", K.saidIn("UPI/CR/1/CHANDRASHE/YESB")), 0.5, "cut by the bank"); assert.ok(K.nameFit("Kumar Traders", K.saidIn("NEFT KUMAR TRADERS")) < 0.7, "only common words"); assert.equal(K.nameFit("Chandan Mobile", K.saidIn("UPI/CR/1/x/chandan.mobile@ybl")), 1);
});
test("what is remembered: the UPI address, else the words; never only a common name", () => {
  const w = (t) => K.ruleWords(K.saidIn(t)); assert.equal(w("UPI/DR/633412345671/TESTFLIX/testflix@icici/MONTHLY"), "@testflix@icici"); assert.equal(w("ACH D- TESTFIN SERVICES-LN001234"), "testfin services"); assert.equal(w("UPI/DR/633412345671/KUMAR/"), ""); assert.equal(w("NEFT DR 12345"), "");
  const rules = [{ side: "out", words: "@testflix@icici", acc: "misc", party: "", name: "", phone: "" }, { side: "out", words: "testfin", acc: "interest", party: "", name: "", phone: "" }, { side: "out", words: "testfin services", acc: "fees", party: "", name: "", phone: "" }], f = (t, p) => K.ruleFor(p, K.saidIn(t), rules)?.acc;
  assert.equal(f("UPI/DR/999912345671/TESTFLIX/testflix@icici/DEC", -649_00), "misc"); assert.equal(f("ACH D- TESTFIN SERVICES-LN777", -1), "fees", "the longer one"); assert.equal(f("ACH D- TESTFIN-LN777", -1), "interest"); assert.equal(f("ACH C- TESTFIN-LN777", 1), undefined, "the other way round"); assert.equal(f("UPI/DR/1/OTHER/other@icici", -1), undefined);
});
test("charges, interest and cash by their words", () => {
  const g = (t, p) => K.wordsGuess(t, p); assert.deepEqual(g("SMS CHRG JUL-SEP", -17_70), { acc: "charges", sure: true }); assert.deepEqual(g("DEBIT CARD AMC", -295_00), { acc: "charges", sure: true }); assert.equal(g("TEST SCHOOL CHARGES", -5000_00), null); assert.equal(g("COURIER CHARGES TEST", -50_00).acc, "transport"); assert.equal(g("LOAN CHARGES", -5000_00).sure, false);
  assert.equal(g("Int.Pd:01-09-2026", 5).acc, "interest_in"); assert.equal(g("INT.COLL:01-09", -5).acc, "interest"); assert.equal(g("ATM-CASH/TEST", -5).acc, "cash"); assert.equal(g("BY CASH TEST", 5).acc, "cash"); assert.equal(g("GST PAYMENT CPIN", -5).acc, "gst_paid"); assert.equal(g("UPI/TEST/x", 5), null);
});
test("a bank charge is no cash, and money sent to somebody is no bank charge", () => {
  const g = (t, p = -295_00) => K.wordsGuess(t, p);
  for (const t of ["ATM AMC CHARGES", "ATM ANNUAL FEE 2026", "ATM CARD ISSUE CHARGES", "CASH DEPOSIT CHARGES NOV", "CASH HANDLING CHGS", "CHRG: INSTA ALERT DEC26", "MIN BAL CHGS OCT-DEC", "CHQ BOOK ISSUE CHARGES", "ECS RTN CHARGES", "NEFT CHGS 01-12-2026", "UPI TXN CHRG DEC", "DEBIT CARD ANNUAL FEE INCL GST"]) assert.deepEqual(g(t), { acc: "charges", sure: true }, t);
  // What a person wrote beside a payment is not the bank's word.
  for (const t of ["UPI/DR/633400000001/RAJU/LABOUR CHARGES/raju@ybl", "UPI-SERVICE CHARGES-TESTR@OKSBI-SBIN0001234-633400000002", "UPI/DR/633400000003/SERVICE CHARGES", "NEFT DR-ICIC0000104-TEST LABOUR CHARGES", "IMPS/P2A/633400000004/FITTING CHARGES", "TRF TO RAJU FITTING CHARGES", "ATM TRADERS UPI/DR/633400000005/x@ybl", "UPI/DR/633400000006/RAJU/INT COLLECTED/raju@ybl"]) assert.notEqual(g(t, -1500_00)?.sure, true, t);
  for (const t of ["UPI/CR/633400000007/RAJU/BY CASH/raju@ybl", "NEFT CR-ICIC0000104-TEST TRADERS-INT PAID", "TEST SERVICE CHARGES"]) assert.notEqual(g(t, 800_00)?.sure, true, t); assert.equal(g("TEST SERVICE CHARGES", 800_00), null); assert.deepEqual(g("SMS CHARGES REVERSED", 17_70), { acc: "charges", sure: false });
  // Cash with its charge in one sum, or the charge alone: the words fit both, so it is asked.
  assert.deepEqual(g("ATM WDL INCL CHGS", -5023_60), { acc: "cash", sure: false }); assert.deepEqual(g("CASH WDL CHARGES", -59_00), { acc: "charges", sure: false }); assert.deepEqual(g("ATM WDL TEST CITY", -5000_00), { acc: "cash", sure: true }); assert.deepEqual(g("CASH PAID RAMESH TEST", -5000_00), { acc: "cash", sure: false }); assert.deepEqual(g("CASH PAID TO SELF", -5000_00), { acc: "cash", sure: true });
  assert.equal(K.ideasFor([L({ paise: -1500_00, text: "UPI/DR/633400000001/RAJU/LABOUR CHARGES/raju@ybl" })], bare).get("x").sure, false);
});
test("a cheque by its number, a loan by its EMI, a customer by name or by an odd amount", () => {
  const one = (l, c) => K.ideasFor([L(l)], { ...bare, ...c }).get("x");
  const q = { id: "q", side: "out", paise: 5000_00, no: "000123", day: "2026-11-04", name: "TEST Wholesale", account: null };
  assert.deepEqual(one({ paise: -5000_00, text: "CHQ PAID-MICR CTS", ref: "000123" }, { cheques: [q] }), { k: "cheque", id: "q", sure: true }); assert.equal(one({ paise: -5000_00, text: "CHQ PAID WHOLESALE" }, { cheques: [q] }).sure, false); assert.equal(one({ paise: -5000_00, text: "UPI/OTHER" }, { cheques: [q] }), undefined); assert.equal(one({ paise: -5000_00, text: "CHQ PAID 000123", day: "2026-10-01" }, { cheques: [q] }), undefined, "before its date");
  assert.deepEqual(one({ paise: -11250_00, text: "ACH D- SOME FINANCE" }, { loans: [{ key: "loan:1", name: "TEST Finance", emi: 11250_00 }] }).acc, "loan:1");
  const bill = (left, id = "b1") => ({ id, no: `MB/${id}`, left }), who = { party: "t:9100000001", name: "TEST Asha", phone: "9100000001", total: 4321_00, bills: [bill(4321_00)] }; assert.equal(one({ paise: 2000_00, text: "UPI/CR/1/ASHA TEST/a@ybl" }, { customers: [who] }).party, "t:9100000001"); assert.equal(one({ paise: 4321_00, text: "UPI/CR/1/XYZ/a@ybl" }, { customers: [who] }).acc, "customers"); assert.equal(one({ paise: 4321_00, text: "UPI/CR/1/XYZ/a@ybl" }, { customers: [who, { ...who, party: "n:b", name: "B", phone: "" }] }), undefined, "two owe the same"); assert.equal(one({ paise: 4000_00, text: "UPI/CR/1/XYZ/a@ybl" }, { customers: [{ ...who, bills: [bill(4000_00)], total: 4000_00 }] }), undefined, "a round sum proves nothing");
  assert.deepEqual(one({ paise: 4000_00, text: "UPI/CR/1/ASHA TEST/a@ybl" }, { customers: [{ ...who, bills: [bill(500_00, "b0"), bill(4000_00)], total: 4500_00 }] }).bill, { id: "b1", no: "MB/b1" }, "the bill of just this amount"); assert.equal(one({ paise: 300_00, text: "UPI/CR/1/ASHA TEST/a@ybl" }, { customers: [who] }).bill, undefined);
  assert.deepEqual(K.loanSplit({ bp: 1200, auto: false }, 100000_00, 11250_00), { interest: 1000_00, principal: 10250_00 }); assert.deepEqual(K.loanSplit({ bp: 1200, auto: true }, 100000_00, 5000_00), { interest: 0, principal: 5000_00 }); assert.deepEqual(K.loanSplit({ bp: 1200, auto: false }, 200_00, 500_00), { interest: 300_00, principal: 200_00 }, "never more than is left");
  // Small payments every day: what of the month's interest is written already does not come again.
  assert.deepEqual(K.loanSplit({ bp: 1200, auto: false }, 100000_00, 500_00, 500_00), { interest: 500_00, principal: 0 }); assert.deepEqual(K.loanSplit({ bp: 1200, auto: false }, 100000_00, 500_00, 800_00), { interest: 200_00, principal: 300_00 }); assert.deepEqual(K.loanSplit({ bp: 1200, auto: false }, 99500_00, 500_00, 1000_00), { interest: 0, principal: 500_00 });
});
test("who comes first, and what is never called sure", () => {
  const ideas = (ls, money, more = {}) => K.ideasFor(ls.map((l, i) => L({ id: `l${i}`, seq: i, ...l })), { ...bare, money: money.map((m, i) => P({ id: `m${i}`, ...m, all: m.p })), ...more });
  // Written by hand under Expenses already: the line is that, not a second one by the remembered choice.
  let i = ideas([{ paise: -649_00, text: "UPI/DR/1/TESTFLIX/testflix@icici" }], [{ p: -649_00, src: "expense" }], { rules: [{ side: "out", words: "@testflix@icici", acc: "misc", party: "", name: "", phone: "" }] }); assert.equal(i.get("l0").k, "same");
  // Two came, one is written: nobody can say which.
  i = ideas([{ paise: 500_00, text: "UPI/CR/1/AAA" }, { paise: 500_00, text: "UPI/CR/2/BBB" }], [{ p: 500_00 }]); assert.equal(i.get("l0").sure, false); assert.equal(i.get("l1"), undefined);
  // Two came, two are written on one day in one way: all the same for the books.
  i = ideas([{ paise: 500_00, text: "UPI/CR/1/AAA" }, { paise: 500_00, text: "UPI/CR/2/BBB" }], [{ p: 500_00 }, { p: 500_00 }]); assert.ok(i.get("l0").sure && i.get("l1").sure); assert.notEqual(i.get("l0").ids[0], i.get("l1").ids[0]);
  // The name decides between two of the same amount.
  i = ideas([{ paise: 500_00, text: "UPI/CR/1/CHANDAN/x@ybl" }], [{ p: 500_00, who: "TEST Asha" }, { p: 500_00, who: "Chandan" }]); assert.deepEqual(i.get("l0").ids, ["m1"]); assert.ok(i.get("l0").sure);
  // Cash that somebody wrote as cash is not looked for at the bank; a payment nobody knows the way of is.
  i = ideas([{ paise: -900_00, text: "NEFT DR TEST WHOLESALE" }], [{ p: -900_00, src: "supplier", mode: "", on: "cash", how: "guess", who: "TEST Wholesale" }]); assert.equal(i.get("l0").k, "same"); assert.ok(i.get("l0").sure);
  // Too long ago.
  assert.equal(ideas([{ paise: 500_00, text: "UPI/CR/1" }], [{ p: 500_00, day: "2026-10-01" }]).get("l0"), undefined); assert.equal(ideas([{ paise: 500_00, text: "CLG" }], [{ p: 500_00, day: "2026-10-01", mode: "cheque" }]).get("l0").k, "same", "a cheque may take months");
});
test("a sum of several payments, with and without charges", () => {
  const ideas = (l, money) => K.ideasFor([L(l)], { ...bare, money: money.map((m, i) => P({ id: `m${i}`, ...m, all: m.p })) }).get("x"), day = "2026-11-04";
  assert.deepEqual(ideas({ paise: 1500_00, text: "PHONEPE SETTLEMENT" }, [{ p: 700_00, day }, { p: 800_00, day }]), { k: "same", ids: ["m0", "m1"], gap: 0, sure: true });
  assert.deepEqual(ideas({ paise: 9882_00, text: "TEST PINE LABS SETTL" }, [{ p: 4000_00, day, mode: "card" }, { p: 6000_00, day, mode: "card" }]), { k: "same", ids: ["m0", "m1"], gap: -118_00, sure: false });
  assert.equal(ideas({ paise: 9000_00, text: "TEST PINE LABS SETTL" }, [{ p: 4000_00, day, mode: "card" }, { p: 6000_00, day, mode: "card" }]), undefined, "ten percent are no charges"); assert.equal(ideas({ paise: 9882_00, text: "NEFT CR SOMEBODY" }, [{ p: 4000_00, day, mode: "bank" }, { p: 6000_00, day, mode: "bank" }]), undefined);
  assert.deepEqual(ideas({ paise: 3000_00, text: "RAZORPAY SOFTWARE" }, [{ p: 1000_00, day: "2026-11-02", mode: "other", on: "online", how: "way" }, { p: 2000_00, day: "2026-11-03", mode: "other", on: "online", how: "way" }]).ids.sort(), ["m0", "m1"], "two days together");
});
test("every proposal is the same however the lines are ordered", () => {
  const { b, lines } = shop(7), a = K.ideasFor(lines, ctx(b, lines)), z = K.ideasFor([...lines].reverse(), ctx(b, lines)); for (const l of lines) assert.deepEqual(z.get(l.id), a.get(l.id));
});
test("choosing by hand: the likely ones first, never the other direction", () => { const l = L({ paise: -900_00, text: "NEFT DR TEST WHOLESALE" }), got = K.nearby(l, [P({ id: "a", p: -500_00 }), P({ id: "b", p: -900_00, day: "2026-10-01" }), P({ id: "c", p: 900_00 }), P({ id: "d", p: -1800_00, who: "TEST Wholesale" })]); assert.deepEqual(got.map((m) => m.id).sort(), ["a", "b", "d"]); assert.notEqual(got[0].id, "a"); });
