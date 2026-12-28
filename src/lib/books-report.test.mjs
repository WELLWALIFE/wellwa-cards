// lib/books-report.ts, books-print.ts and books-tally.ts: the tables, the PDF's document, the Excel sheets and the files for Tally say
// what the books say, on made-up shops of every kind of business.
import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const [M, G, B, S, K, O, F, R, P, T, V] = await Promise.all(["mobile", "gst", "books", "books-statements", "books-stock", "books-ages", "books-final", "books-report", "books-print", "books-tally", "books-view"].map((f) => jiti.import(`./${f}.ts`)));
const { xlsxOf } = await jiti.import("./sheet-write.ts"), { readSheetFile } = await jiti.import("./sheet-read.ts"), { makeShop } = await import("./books-sample.mjs");
const sum = (xs) => xs.reduce((a, x) => a + (x ?? 0), 0), YEAR = ["2026-04-01", "2027-03-31"];
const SHOPS = ["prop", "firm", "company"].map((entity, i) => { const shop = makeShop({ M, G }, 31 + i, { entity, begin: i ? "2026-04-01" : "2026-01-15" }), st = K.stockBook(shop.stock), b = B.buildBooks({ ...shop.facts, stockAt: (d) => st.on(d).total }); return { entity, shop, st, b, accounts: shop.facts.accounts }; });
const every = (x) => [
  R.ledgerReport(x.b, "cash", null, ...YEAR), R.ledgerReport(x.b, "bank:b1", null, "2026-06-01", "2026-06-30"), R.ledgerReport(x.b, "customers", "t:9100000001", ...YEAR), R.dayReport(x.b, "2026-05-01", "2026-05-31"), R.trialReport(x.b, ...YEAR),
  R.stockReport(x.st, YEAR[1], null), R.wearReport(x.b, x.accounts, ...YEAR), R.agesReport(O.agesOf(x.b, x.shop.facts, "customers", YEAR[1]), "customers"), R.openReport(O.agesOf(x.b, x.shop.facts, "suppliers", YEAR[1]), "suppliers"),
  R.peopleReport(x.b, "customers", ...YEAR), ...R.finalReports(F.finalAccounts({ b: x.b, accounts: x.accounts }, 2026, YEAR[1], 1), "paise"),
];

test("every table: a cell for every column, words in both languages, dates and amounts of the right kind", () => {
  for (const x of SHOPS) for (const r of every(x)) {
    assert.ok(r.title.en && r.title.hi && r.sub.en && r.sub.hi && r.rows.length, r.key);
    for (const row of r.rows) { assert.ok(row.c.length <= r.cols.length, `${r.key} ${JSON.stringify(row)}`); row.c.forEach((c, i) => { const k = r.cols[i].k; if (c === null) return; if (typeof c === "object") { assert.ok(c.en && c.hi, `${r.key} ${JSON.stringify(c)}`); return; } if (k === "money" || k === "num") assert.ok(Number.isInteger(c), `${r.key} ${c}`); if (k === "day") assert.match(c, /^\d{4}-\d{2}-\d{2}$/); }); }
  }
});

test("ledger, day book and trial balance add up", () => {
  for (const { b } of SHOPS) {
    const l = R.ledgerReport(b, "cash", null, ...YEAR), body = l.rows.slice(1, -2), led = B.ledgerOf(b, "cash", null, ...YEAR); assert.equal(l.title.en, "Cash Book"); assert.equal(sum(body.map((r) => r.c[4])), led.dr); assert.equal(sum(body.map((r) => r.c[5])), led.cr); assert.equal(l.rows.at(-1).c[6], Math.abs(led.close)); assert.equal(l.rows.at(-1).c[7], led.close < 0 ? "Cr" : led.close > 0 ? "Dr" : "");
    const d = R.dayReport(b, ...YEAR), rows = d.rows.slice(0, -1); assert.equal(sum(rows.map((r) => r.c[4])), d.rows.at(-1).c[4]); assert.equal(sum(rows.map((r) => r.c[5])), d.rows.at(-1).c[5]); assert.equal(rows.filter((r) => r.s === "small").length, B.between(b, ...YEAR).length);
    const t = R.trialReport(b, ...YEAR), tot = t.rows.at(-1).c, lines = t.rows.filter((r) => r.acc), ppl = R.peopleReport(b, "customers", ...YEAR).rows, tc = lines.find((r) => r.acc === "customers").c; assert.equal(ppl.at(-1).c[4], tc[3]); assert.equal(ppl.at(-1).c[5], tc[4]); assert.equal(sum(ppl.slice(0, -1).map((r) => r.c[4])), tc[3]); assert.equal(ppl.at(-1).c[6], Math.abs((tc[5] ?? 0) - (tc[6] ?? 0))); for (const [i, k] of [[1, 2], [3, 4], [5, 6]]) { assert.equal(tot[i], tot[k]); assert.equal(sum(lines.map((r) => r.c[i])), tot[i]); } assert.equal(lines.length, V.trialView(b, ...YEAR).rows.filter((r) => r.open || r.close || r.dr || r.cr).length);
  }
});

test("machines: cost less depreciation is the value in the balance sheet, this year and last", () => {
  for (const { b, accounts } of SHOPS) for (const [from, to] of [YEAR, ["2027-04-01", "2027-05-20"]]) {
    const rows = R.wearRows(b, accounts, from, to), bal = S.standingOn(b, to), was = B.balancesOn(b, from); assert.ok(rows.length >= 2);
    for (const r of rows) { assert.equal(r.g1 - r.d1, r.n1, r.acc); assert.equal(r.g0 - r.d0, r.n0, r.acc); assert.equal(r.n1, B.balOf(bal, r.acc), r.acc); assert.equal(r.n0, B.balOf(was, r.acc), r.acc); assert.ok(r.d1 >= 0 && r.g1 >= 0, r.acc); }
  }
  const [x] = SHOPS, sold = R.wearRows(x.b, x.accounts, "2027-04-01", "2027-05-20").find((r) => r.gone); assert.ok(sold); assert.equal(sold.g1, 0); assert.equal(sold.d1, 0); assert.equal(sold.gone, 4000000);
});

test("goods and ages come to the figures of the balance sheet; a counted value is said", () => {
  for (const x of SHOPS) {
    const bal = S.standingOn(x.b, YEAR[1]); assert.equal(R.stockReport(x.st, YEAR[1], null).rows.at(-1).c[3], x.b.stockAt(YEAR[1])); assert.equal(R.stockReport(x.st, YEAR[1], 12345678).notes.length, R.stockReport(x.st, YEAR[1], null).notes.length + 1);
    for (const [key, s] of [["customers", 1], ["suppliers", -1]]) { const a = O.agesOf(x.b, x.shop.facts, key, YEAR[1]), r = R.agesReport(a, key), owe = sum([...bal.get(key).values()].map((v) => Math.max(0, s * v))); assert.equal(r.rows.at(-1).c[2], owe); assert.equal(sum(r.rows.slice(0, -1).map((z) => z.c[2])), owe); assert.equal(R.openReport(a, key).rows.at(-1).c[5], owe); }
  }
});

test("the notes explain every line of the statements to the last rupee, in every unit", () => {
  for (const x of SHOPS) for (const unit of Object.keys(R.UNITS)) {
    const f = F.finalAccounts({ b: x.b, accounts: x.accounts }, 2026, YEAR[1], R.UNITS[unit].q), [bs, pl, notes] = R.finalReports(f, unit); let at = 0;
    for (const r of [...bs.rows, ...pl.rows]) {
      if (!r.c[2]) continue; const i = notes.rows.findIndex((n) => n.s === "head" && n.c[0] === r.c[2]); assert.ok(i >= at, `${r.c[2]}`); at = i; let end = notes.rows.findIndex((n, k) => k > i && n.s === "head"); if (end < 0) end = notes.rows.length;
      const part = notes.rows.slice(i + 1, end), one = part.filter((n) => n.in === 1 && n.s !== "small"); assert.equal(sum(one.map((n) => n.c[2])), r.c[3], `${x.entity} ${unit} note ${r.c[2]}`); if (part.at(-1).s === "sum" && !part.at(-1).in) assert.equal(part.at(-1).c[2], r.c[3]);
    }
  }
  assert.deepEqual([[0, "rupees"], [123456700, "rupees"], [-123456700, "hundreds"], [123456000, "thousands"], [1234567800000, "lakhs"], [150, "paise"]].map(([p, u]) => R.moneyText(p, u)), ["–", "12,34,567", "(12,345.67)", "1,234.56", "1,23,456.78", "1.50"]);
});

test("the printed document: nothing unescaped, all pages there, places for signatures only, never 'audited' as a claim", () => {
  const x = SHOPS[1], f = F.finalAccounts({ b: x.b, accounts: x.accounts }, 2026, YEAR[1], 100), basis = R.basisNotes(f, x.accounts, true), nasty = 'TEST <b>"Shop" & Sons', paper = { name: nasty, lines: ["1 TEST Road", "GSTIN 07TEST"], today: "2027-04-10", parts: [...R.finalReports(f, "rupees").slice(0, 2), { key: "text", title: "1. How these accounts are made", lines: basis }, R.finalReports(f, "rupees")[2], ...every(x).slice(0, 9)], sign: "Partner" }, html = P.printHtml(paper);
  assert.ok(!html.includes("<b>\"Shop\"") && html.includes("TEST &lt;b&gt;&quot;Shop&quot; &amp; Sons")); assert.equal(html.match(/<section/g).length, paper.parts.length); assert.equal(html.match(/class="sign"/g).length, 2); assert.equal(html.match(/<section class="wide/g).length, 1);
  // Short parts share a page: one name at the top and one line at the foot for each run of them; the name in the margin is safe in a style sheet.
  const own = html.split(/(?=<section)/).slice(1), runs = own.filter((s) => !/^<section class="[^"]*next/.test(s)).length; assert.ok(runs < own.length && runs > 3, `${runs} of ${own.length}`); assert.equal(html.match(/class="head"/g).length, runs); assert.equal(html.match(/Not audited/g).length, runs); assert.ok(html.includes('content:"TEST \\3c b\\3e \\22 Shop\\22  & Sons"')); assert.ok(!html.includes("NAME"));
  assert.equal((html.match(/<tr/g) ?? []).length, (html.match(/<\/tr>/g) ?? []).length); assert.ok(!/undefined|NaN|\[object/.test(html)); for (const m of html.match(/.{0,8}audited/gi)) assert.match(m, /not audited/i); assert.ok(!/\bfiled\b/i.test(html)); assert.equal(P.rowsOf(paper), sum(paper.parts.map((p) => (p.key === "text" ? p.lines.length : p.rows.length))));
  assert.ok(basis.some((l) => l.includes("income-tax rates")) && basis.some((l) => l.includes("counted and entered")));
});

test("a printed column is as wide as its longest number, and a table that does not fit stands across the page", () => {
  const col = (en, k, w) => ({ en, hi: en, k, w }), one = (n, p) => ({ key: "x", title: { en: "x", hi: "x" }, sub: { en: "", hi: "" }, notes: [], cols: [col("Date", "day", 13), col("Name", "text", 30), ...Array.from({ length: n }, (_, i) => col(`A${i}`, "money", 15))], rows: [{ c: ["2026-12-28", "TEST", ...Array(n).fill(p)] }] });
  const at = (x) => { const h = P.printHtml({ name: "TEST", lines: [], today: "2026-12-28", parts: [x], sign: "" }); return { wide: h.includes('<section class="wide"'), of: [...h.matchAll(/<th style="width:([\d.]+)%"/g)].map((m) => Number(m[1])) }; }, all = (xs) => xs.reduce((a, x) => a + x, 0);
  const small = at(one(5, 12_345_00)), large = at(one(5, 99_99_99_999_00)), many = at(one(7, 99_99_99_999_00));
  assert.deepEqual(small.of, [13, 30, 15, 15, 15, 15, 15].map((w) => Number(((w / 118) * 100).toFixed(2)))); assert.equal(small.wide, false);
  assert.ok(large.of.slice(2).every((p) => (p / 100) * 188 > 25.5), String(large.of)); assert.ok(large.of[1] < small.of[1] && large.of[1] > small.of[1] * 0.69); assert.ok(Math.abs(all(large.of) - 100) < 0.1); assert.equal(large.wide, false);
  assert.equal(many.wide, true); assert.ok(Math.abs(all(many.of) - 100) < 0.1);
});

test("a heading with nothing beside it runs on to the edge of the table, one with a sum stays in its column", () => {
  const col = (en, k, w) => ({ en, hi: en, k, w }), row = (c, s) => ({ c, s }), x = { key: "x", title: { en: "x", hi: "x" }, sub: { en: "", hi: "" }, notes: [], cols: [col("No.", "num", 6), col("Name", "text", 40), col("Day", "day", 13), col("Amount", "money", 20)], rows: [row([null, "TEST alone", null, null], "head"), row([null, "TEST with a sum", null, 500], "head"), row([1, "TEST line", null, null])] };
  const h = P.printHtml({ name: "TEST", lines: [], today: "2026-12-28", parts: [x], sign: "" }), rows = [...h.matchAll(/<tr( class="[^"]*")?>(<td.*?)<\/tr>/g)].map((m) => m[2]);
  assert.deepEqual(rows.map((r) => [(r.match(/<td/g) ?? []).length, /colspan="3"[^>]*>TEST alone/.test(r)]), [[2, true], [4, false], [4, false]]);
});

test("the Excel file, read back: the same amounts to the paisa", async () => {
  for (const x of SHOPS) {
    const parts = every(x), file = xlsxOf(P.sheetsOf({ name: "TEST Shop", lines: [], today: "2027-04-10", parts, sign: "" })); assert.ok(file.length > 5000);
    const t = await readSheetFile(xlsxOf(P.sheetsOf({ name: "TEST Shop", lines: ["TEST Road"], today: "2027-04-10", parts: [parts[4]], sign: "" }))), rows = t.rows ?? t.sheets?.[0]?.rows ?? t; const flat = JSON.stringify(rows); const last = parts[4].rows.at(-1).c[3]; assert.ok(flat.includes(String(last / 100)), "the total stands in it"); assert.ok(flat.includes("Trial Balance"));
  }
});

test("Tally: names never twice, openings and every voucher come to nothing, nothing left out", () => {
  const pick = (s, tag) => [...s.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, "g"))].map((m) => m[1]);
  for (const x of SHOPS) for (const [from, to] of [YEAR, ["2026-04-01", "2026-04-30"]]) {
    const ls = T.tallyLedgers(x.b, x.accounts, from, to), names = ls.map((l) => l.name.toLowerCase()); assert.equal(new Set(names).size, names.length); assert.equal(sum(ls.map((l) => l.open)), 0); assert.ok(ls.every((l) => l.name && l.parent)); assert.ok(!names.includes("sundry debtors"));
    const m = T.tallyMasters(ls), v = T.tallyVouchers(x.b, ls, from, to), es = B.between(x.b, from, to); assert.equal(pick(m, "NAME").length, ls.length); assert.equal(v.n, es.length); assert.equal(Math.round(sum(pick(m, "OPENINGBALANCE").map(Number)) * 100) + 0, 0);
    const each = v.xml.split("<VOUCHER>").slice(1); assert.equal(each.length, es.length); const known = new Set(pick(m, "NAME"));
    each.forEach((s, i) => { const amounts = pick(s, "AMOUNT").map((a) => Math.round(Number(a) * 100)); assert.equal(sum(amounts) + 0, 0, es[i].id); assert.equal(amounts.length, es[i].lines.length); assert.ok(pick(s, "LEDGERNAME").every((n) => known.has(n)), es[i].id); const t = pick(s, "VOUCHERTYPENAME")[0], cash = es[i].lines.filter((l) => B.isMoneyAcc(l.acc)).length; if (t === "Journal") assert.equal(cash, 0); if (["Receipt", "Payment"].includes(t)) assert.ok(cash); if (t === "Contra") assert.equal(cash, es[i].lines.length); const flags = pick(s, "ISDEEMEDPOSITIVE"); amounts.forEach((a, k) => assert.equal(flags[k], a < 0 ? "Yes" : "No")); });
    assert.ok(!/&(?!amp;|lt;|gt;|quot;)/.test(m + v.xml)); for (const s of [m, v.xml]) assert.equal((s.match(/<[A-Z]/g) ?? []).length, (s.match(/<\/[A-Z]/g) ?? []).length);
  }
});
