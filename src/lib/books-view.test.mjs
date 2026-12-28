// The books as the screens show them (lib/books-view.ts, lib/books-words.ts): every figure on a page is the engine's, checked here the other
// way round on a made-up shop. Run: node --test src/lib/books-view.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
import { makeShop } from "./books-sample.mjs";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const M = await jiti.import("./mobile.ts"), G = await jiti.import("./gst.ts"), B = await jiti.import("./books.ts"), V = await jiti.import("./books-view.ts"), W = await jiti.import("./books-words.ts"), ST = await jiti.import("./books-stock.ts");

const shop = (seed, entity = "prop") => { const { facts, stock } = makeShop({ M, G }, seed, { entity }), st = ST.stockBook(stock); facts.stockAt = (d) => st.on(d).total; return { facts, st, b: B.buildBooks(facts) }; };
const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);

test("the overview shows the balances of the accounts, and what is to be put right", () => {
  for (const seed of [1, 2, 3]) {
    const { b, st } = shop(seed), h = V.homeView(b, true, st), all = B.balancesOn(b, "2099-01-01"), bal = B.balancesOn(b, V.homeView(b, true, st).to.slice(0, 10) > b.today ? b.today : "2099-01-01");
    for (const m of h.money) assert.equal(m.paise, B.balOf(all, m.acc), m.acc);
    assert.equal(h.customers.owe - h.customers.adv, B.balOf(bal, "customers")); assert.equal(h.suppliers.adv - h.suppliers.owe, B.balOf(bal, "suppliers"));
    const year = b.entries.filter((e) => e.day >= h.from && e.day <= h.to);
    assert.equal(h.sales, 0 - sum(year.flatMap((e) => e.lines), (l) => (B.accOf(b, l.acc).g === "sales" ? l.p : 0)), "sales without GST");
    for (const f of h.fix.filter((x) => ["mode", "nogst", "nogstin", "total"].includes(x.key))) { const es = year.filter((e) => e.warn?.includes(f.key)); assert.equal(f.n, es.length); assert.equal(f.day, es[0].day); assert.equal(f.paise, sum(es, V.amountOf)); }
    const cash = h.fix.find((f) => f.key === "cashminus"); let run = B.balOf(B.balancesOn(b, h.from), "cash"), worst = 0; for (const day of new Set(year.map((e) => e.day))) { run += sum(year.filter((e) => e.day === day).flatMap((e) => e.lines), (l) => (l.acc === "cash" ? l.p : 0)); worst = Math.min(worst, run); }
    assert.equal(cash?.paise ?? 0, worst, "the lowest the cash ever was at the end of a day");
  }
  const { b, st } = shop(4), h = V.homeView(b, false, st); assert.ok(!h.fix.some((f) => ["nogst", "nogstin", "total"].includes(f.key)), "a shop without GST is not asked for GSTINs");
});

test("a ledger runs from the opening to the closing balance, and people add up to the whole", () => {
  const { b } = shop(5), from = "2026-06-01", to = "2026-09-30";
  for (const acc of ["cash", "sales", "rent", b.setup.main ? `bank:${b.setup.main}` : "bank:main"]) {
    const l = V.ledgerView(b, acc, null, from, to); assert.equal(l.open + l.dr - l.cr, l.close, acc); let run = l.open; for (const r of l.rows) { run += r.p; assert.equal(r.bal, run); assert.ok(r.day >= from && r.day <= to); } assert.equal(run, l.close); assert.equal(l.people, null);
    for (const r of l.rows) for (const w of r.with) assert.ok(l.accs[w]?.en, `a name for ${w}`);
  }
  for (const acc of ["customers", "suppliers"]) {
    const l = V.ledgerView(b, acc, null, from, to); assert.ok(l.people.length > 1); assert.equal(l.rows.length, 0); assert.equal(sum(l.people, (p) => p.close), l.close);
    const p = l.people.find((x) => x.party.startsWith("t:")), one = V.ledgerView(b, acc, p.party, from, to); assert.equal(one.close, p.close); assert.equal(one.open, p.open); assert.ok(one.who.en);
  }
});

test("the day book holds every entry of the days, both sides equal", () => {
  const { b } = shop(6), d = V.dayView(b, "2026-07-01", "2026-07-31"), es = b.entries.filter((e) => e.day >= "2026-07-01" && e.day <= "2026-07-31");
  assert.equal(d.rows.length, es.length); assert.equal(d.more, 0); for (const r of d.rows) { assert.equal(sum(r.lines, (l) => l.p), 0); assert.equal(sum(r.lines, (l) => Math.max(0, l.p)), r.p); }
  const m = V.dayView(b, "2026-04-01", "2027-03-31", (e) => !!e.warn?.includes("mode")); assert.ok(m.rows.length > 0 && m.rows.every((r) => r.warn.includes("mode")));
});

test("one entry: which bank it was, and which head, can be chosen only where that is true", () => {
  const { b } = shop(7), first = (src) => b.entries.find((e) => e.src === src), look = (src) => V.entryView(b, first(src).id);
  assert.equal(V.entryView(b, "bill:nothing"), null); assert.equal(look("bill").move, ""); assert.equal(look("bill").head, ""); assert.ok(look("bill").href.startsWith("/poster/mobile/"));
  const paid = look("paid"); assert.ok(paid.move === "cash" || paid.move.startsWith("bank:") || ["online", "emi", "other_money"].includes(paid.move)); const ex = look("expense"); assert.equal(ex.head, ex.lines[0].acc); assert.equal(ex.p, ex.lines[0].p);
  for (const e of b.entries) { const t = W.entryTitle(e, (k) => ({ en: B.accOf(b, k).en, hi: B.accOf(b, k).hi })); assert.ok(t.en.trim() && t.hi.trim(), e.id); }
});

test("suppliers' dues: what the purchases have open, the oldest first, with the last day to pay", () => {
  const { b, facts } = shop(8), key = (p) => b.keyOf.s({ name: p.supplier_name, phone: p.supplier_phone, gstin: p.supplier_gstin }), rows = V.supplierDues(b, facts.purchases, key, {});
  assert.ok(rows.length > 1); assert.ok(rows.every((r, i) => !i || rows[i - 1].paise >= r.paise), "the largest due first"); assert.equal(sum(rows, (r) => r.paise), 0 - B.balOf(B.balancesOn(b, "2099-01-01"), "suppliers"));
  for (const r of rows) for (let i = 1; i < r.open.length; i++) assert.ok(r.open[i - 1].day <= r.open[i].day);
  const one = rows.find((r) => r.open.length), late = V.supplierDues(b, facts.purchases, key, { [one.party]: 30 }).find((r) => r.party === one.party); assert.equal(late.last, new Date(Date.parse(one.since) + 30 * 864e5).toISOString().slice(0, 10));
});

test("the trial balance: debit equals credit, before, during and after", () => {
  for (const entity of ["prop", "firm", "company"]) { const { b } = shop(9, entity), t = V.trialView(b, "2026-04-01", "2026-12-31"); for (const k of ["open", "close"]) assert.equal(sum(t.rows, (r) => r[k]), 0, `${entity} ${k}`); assert.equal(sum(t.rows, (r) => r.dr), sum(t.rows, (r) => r.cr)); for (const r of t.rows) assert.equal(r.open + r.dr - r.cr, r.close, r.acc); }
});
