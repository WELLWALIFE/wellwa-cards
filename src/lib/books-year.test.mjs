// The year-end sheets: figures for the return, the audit sheet, what does not agree, and the tables of the income tax. On made-up shops of
// every kind the sheets must say what the books say; the rules are checked with sums worked out by hand. Every name is invented.
import assert from "node:assert/strict"; import { test } from "node:test"; import { createJiti } from "jiti";
import { makeShop, rnd, uid } from "./books-sample.mjs";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const [M, G, B, K, S, L, V, Y, I, A, X, W, T, R] = await Promise.all(["mobile", "gst", "books", "books-stock", "books-statements", "books-law", "books-tds-view", "books-year-facts", "books-itr", "books-audit", "books-match", "books-year-view", "books-tax-in", "books-turnover"].map((f) => jiti.import(`./${f}.ts`)));
const Lakh = 1_00_000_00, sum = (xs) => xs.reduce((a, x) => a + x, 0), KINDS = ["prop", "firm", "llp", "company", "huf"], MS = { gstin: "07TESTZ0009Z1Z" + G.gstinEnd("07TESTZ0009Z1Z"), shopName: "TEST Shop", address: "1 TEST Road\nTEST City", stateCode: "07", phone: "" };
const headOf = (facts, o = {}) => ({ saved: true, setup: facts.setup, prefs: { modes: {}, main: "b1", unknown: "cash", legal: "", pan: "", tan: "", place: {} }, opening: facts.opening, accounts: facts.accounts, moves: {}, parties: [], years: [], locks: { to: "", at: {} }, ...o });
/** The books of a shop, as the server hands them on. */
function load(facts, stock, o = {}) { const st = K.stockBook(stock), f = { ...facts, stockAt: (d) => st.on(d).total, known: o.parties ?? [] }, b = B.buildBooks(f); return { b, facts: f, st, head: headOf(f, o) }; }
const year = (x, y, o = {}) => Y.yearFacts(x, V.bookOf(x, []), MS, y, { place: x.head.prefs.place, last: o.last ?? {}, small: () => false });
const tax = (y, t) => [{ year: y, stock_paise: null, stock_by_name: "", stock_at: null, data: { tax: { ...T.NO_TAX_IN, ...t } } }];
const SHOPS = KINDS.map((entity, i) => { const shop = makeShop({ M, G }, 31 + i, { entity, begin: i % 2 ? "2026-04-01" : "2026-01-15" }); return { entity, shop, x: load(shop.facts, shop.stock) }; });
const YEARS = SHOPS.flatMap(({ entity, shop, x }) => Y.taxYears(x).map((y) => ({ entity, shop, x, y, v: year(x, y), at: `${entity} ${y}` })));
const total = (rows, id) => rows.find((r) => r.id === id)?.now, okTable = (t, at) => { for (const r of t.rows) { assert.ok(r.c.length <= t.cols.length, `${at} ${t.key}: more cells than columns`); r.c.forEach((c, i) => { if (t.cols[i].k === "money" && c !== null) assert.ok(Number.isInteger(c) && !Object.is(c, -0), `${at} ${t.key} ${i}: ${c}`); if (c && typeof c === "object") assert.ok(c.en !== undefined && c.hi !== undefined && !/undefined|NaN|null/.test(c.en + c.hi), `${at} ${t.key}: ${c.en}`); }); } for (const n of [t.title, t.sub, ...t.notes]) assert.ok(n.en && n.hi && !/undefined|NaN|null/.test(n.en + n.hi), `${at} ${t.key}: ${n.en}`); };

test("the figures for the return are those of the final accounts, to the rupee", () => {
  for (const { v, at, entity } of YEARS) {
    const i = I.itrOf(v, null), line = (k) => i.pl.find((l) => l.say.en === L.ITR_PL[k].en)?.p, foot = [...v.final.pl].reverse().find((r) => r.s === "total"), taxes = sum(v.final.pl.filter((r) => ["tax", "deferred"].includes(r.at)).map((r) => r.now ?? 0));
    assert.equal(i.form, { prop: "ITR-3", huf: "ITR-3", firm: "ITR-5", llp: "ITR-5", company: "ITR-6" }[entity], at); assert.equal(line("after"), foot.now, `${at}: profit after tax`); assert.equal(line("net"), foot.now + taxes, `${at}: before tax`); assert.ok(Math.abs(line("gross") - v.final.gross.gross) <= 300, `${at}: gross profit`);
    assert.equal(i.bs.from, i.bs.has, `${at}: both sides`); const owed = sum(i.bs.lines.filter((l) => ["creditors", "owed", "taxProv", "prov"].some((k) => L.ITR_BS[k].en === l.say.en)).map((l) => Math.abs(l.p))); assert.equal(i.bs.from + (entity === "company" ? 0 : owed), total(v.final.bs, "I.total"), `${at}: the total of the balance sheet`);
    for (const l of [...i.pl, ...i.bs.lines]) { assert.equal(Math.abs(l.p) % 100, 0, at); if (l.from.length) assert.equal(sum(l.from.map((k) => k.p)), l.p, `${at} ${l.say.en}`); if (!l.s) assert.ok(l.no, `${at}: ${l.say.en} has no number`); }
    // Every account of the statements stands in one item, none in two.
    const own = i.pl.flatMap((l) => l.from.map((k) => k.p)); assert.equal(own.length, v.final.pl.filter((r) => r.at).flatMap((r) => (r.kids?.length ? r.kids.flatMap((k) => (r.at === "change" ? (k.sub ?? []).filter((s) => s.now) : k.now ? [k] : [])) : r.now ? [r] : [])).length, at);
    for (const t of I.itrReports(v, i)) okTable(t, at);
  }
});

test("which form: the short one only with the presumptive scheme and nothing against it", () => {
  const { shop, x } = SHOPS[0], form = (t) => I.formFor(year({ ...x, head: headOf(x.facts, { years: tax(2026, t) }) }, 2026)); const v = year({ ...x, head: headOf(x.facts, { years: tax(2026, { presume: true }) }) }, 2026); assert.ok(v.presumed.ok); assert.ok(shop);
  // the made-up computer was sold in April 2027, so 2026-27 has no gain on machines
  assert.deepEqual([form({ presume: true }).form, form({}).form, form({ presume: true, long: true }).form, form({ presume: true, loss: 100 }).form, form({ presume: true, other: [{ what: "x", p: 60 * Lakh, k: "interest" }] }).form], ["ITR-4", "ITR-3", "ITR-3", "ITR-3", "ITR-3"]);
  const i = I.itrOf(v, 5 * Lakh), four = (no) => i.four.find((l) => l.no === no)?.p; assert.equal(four("E1"), Math.round(v.turn.total / 100) * 100); assert.ok(Math.abs(four(L.ITR4.income) - v.income.business) <= 200); assert.equal(four(L.ITR4.outward), 5 * Lakh); assert.ok(Math.abs(four("E1") - four(L.ITR4.bank) - four(L.ITR4.cash) - four(L.ITR4.rest)) <= 200);
  for (const k of L.ITR4.must) assert.ok(i.bs.lines.some((l) => l.no === L.ITR_BS[k].no[1]), `${k} may not be missing`); assert.equal(i.bs.from, total(v.final.bs, "I.total")); for (const t of I.itrReports(v, i)) okTable(t, "itr4");
});

test("is an audit needed: the limits, cash, and a profit below the presumptive one", () => {
  const turn = (cr, cash = 0) => ({ total: cr * 1e9, bank: cr * 1e9 * (1 - cash), cash: cr * 1e9 * cash, other: 0 }), flow = (i, o) => ({ in: 1000, out: 1000, cashIn: i, cashOut: o });
  const need = (o) => { const t = { ...T.NO_TAX_IN, ...(o.t ?? {}) }, e = o.entity ?? "prop"; return Y.needOf({ y: o.y ?? 2026, entity: e, turn: o.turn, flow: o.flow ?? flow(0, 0), t, presumed: R.presumeOf(o.turn, e, t), business: o.income ?? 1e9, total: o.income ?? 1e9 }).need; };
  assert.equal(need({ turn: turn(1) }), "no"); assert.equal(need({ turn: turn(4) }), "no", "hardly any cash: up to ten crore"); assert.equal(need({ turn: turn(4), flow: flow(50, 50) }), "no", "5 % is still free"); assert.equal(need({ turn: turn(4), flow: flow(51, 0) }), "yes"); assert.equal(need({ turn: turn(4), flow: flow(0, 51) }), "yes"); assert.equal(need({ turn: turn(10.01) }), "yes");
  assert.equal(need({ turn: turn(0.5), t: { work: "prof" } }), "no"); assert.equal(need({ turn: turn(0.51), t: { work: "prof" } }), "yes");
  // eighty lakh by bank: the presumptive scheme gives 4,80,000
  const low = 4.5 * Lakh; assert.equal(need({ turn: turn(0.8), income: 5 * Lakh }), "no"); assert.equal(need({ turn: turn(0.8), income: low }), "ask", "the new Act is read in two ways"); assert.equal(need({ turn: turn(0.8), income: low, y: 2025 }), "no"); assert.equal(need({ turn: turn(0.8), income: low, y: 2025, t: { used: true } }), "yes"); assert.equal(need({ turn: turn(0.8), income: 4 * Lakh, y: 2025, t: { used: true } }), "no", "no tax on so little"); assert.equal(need({ turn: turn(0.8), income: 1 * Lakh, y: 2025, t: { used: true }, entity: "firm" }), "yes", "a firm pays tax from the first rupee"); assert.equal(need({ turn: turn(0.8), income: low, t: { presume: true } }), "no");
  for (const { v, entity, y } of YEARS) { assert.equal(v.due, entity === "company" || v.need.need === "yes" ? (y === 2025 ? "2026-11-21" : `${y + 1}-10-31`) : `${y + 1}-08-31`); assert.equal(Y.ownAudit(v) === null, !["company", "llp"].includes(entity)); }
});

/** The suppliers' statement that belongs to the purchases of a shop: by month, some bills late, some missing, some wrong. */
function files(shop, r) {
  const by = new Map(), out = { none: new Set(), diff: 0, extra: 0 }, next = (m) => (m.endsWith("-12") ? `${Number(m.slice(0, 4)) + 1}-01` : `${m.slice(0, 5)}${String(Number(m.slice(5)) + 1).padStart(2, "0")}`), put = (m, d) => by.set(m, [...(by.get(m) ?? []), d]);
  for (const k of B.gstRowsOf(shop.facts.purchases, shop.facts.papers)) {
    if (!G.okGstin(k.gstin) || k.gst?.kind !== "tax" || !G.taxOf(G.gstSums(k.gst))) continue; const s = G.gstSums(k.gst), p = r(), m = k.day.slice(0, 7); if (p < 0.12) { out.none.add(k.id); continue; }
    const add = p > 0.9 ? 5000 : 0, h = k.gst.inter ? { igst: s.igst + add, cgst: 0, sgst: 0 } : { igst: 0, cgst: s.cgst + add, sgst: s.sgst + add }, d = { kind: k.kind === "debit" ? "credit" : "inv", gstin: k.gstin, name: k.name, no: k.kind === "debit" ? k.code : k.no, day: k.day, pos: "07", value: 0, cess: 0, rcm: k.gst.rcm, itc: !(p > 0.2 && p < 0.23), amend: false, taxable: s.taxable, ...h, rates: [{ bp: 1800, taxable: s.taxable, ...h }] };
    put(p > 0.8 && p <= 0.9 ? next(m) : m, d);
  }
  for (const m of [...by.keys()]) if (r() < 0.4) { out.extra += 1; put(m, { kind: "inv", gstin: "07TESTX0008X1Z" + G.gstinEnd("07TESTX0008X1Z"), name: "TEST Stranger", no: `X/${m}`, day: `${m}-15`, pos: "07", value: 11800, cess: 0, rcm: false, itc: true, amend: false, taxable: 10000_00, igst: 0, cgst: 900_00, sgst: 900_00, rates: [] }); }
  return { ...out, kept: [...by].map(([month, docs]) => ({ month, docs, opening: G.noTax(), basis: "2b" })) };
}
test("GST: books and return agree month by month, and with a 2B file every rupee of the difference has its reason", () => {
  const came = new Set(); for (const { v, at, shop, y } of YEARS) {
    const plain = X.gstMonths(v, [], []); for (const m of plain.slice(v.from.endsWith("-01") ? 0 : 1)) { assert.equal(m.sales[0], m.sales[1], `${at} ${m.month} sales`); assert.equal(m.tax[0], m.tax[1], `${at} ${m.month} tax`); assert.equal(m.credit[0], m.credit[1], `${at} ${m.month} credit`); }
    const f = files(shop, rnd(y)), ms = X.gstMonths(v, f.kept, ["2026-05"]); for (const m of ms.slice(v.from.endsWith("-01") ? 0 : 1)) { assert.equal(m.rest, 0, `${at} ${m.month}: ${JSON.stringify(m.why)}`); assert.equal(m.credit[0] - m.credit[1], sum(Object.values(m.why)), `${at} ${m.month}`); }
    for (const m of ms) for (const [k, p] of Object.entries(m.why)) if (p) came.add(k); if (y !== 2026) continue;
    const r = X.matchOf({ v, gst: f.kept, filed: ["2026-05"], bank: [], fix: 0, tds: 0 }), id = (k) => r.gaps.find((g) => g.id === k); assert.ok(id("mine") && id("theirs")); assert.ok(!id("sales") && !id("tax") && !id("credit"), at); assert.match(id("theirs").href, /r=match&y=2026&open=theirs/);
    const mine = r.tables.gst.find((t) => t.key === "mine"); assert.equal(sum(mine.rows.map((q) => q.c[5])), id("mine").p); assert.equal(sum(ms.map((m) => m.why.none)), id("mine").p, `${at}: the list is the reason`); assert.equal(r.tables.gst.find((t) => t.key === "theirs").rows.filter((q) => q.c[1] === "TEST Stranger").length, sum(ms.map((m) => (f.kept.some((k) => k.month === m.month && k.docs.some((d) => d.name === "TEST Stranger")) ? 1 : 0))));
    const itc = r.tables.gst.find((t) => t.key === "itc").rows; assert.equal(sum(itc.slice(0, -1).map((q) => q.c[1])), itc.at(-1).c[1], `${at}: from the books to the return`);
    for (const t of [...X.matchReports(v, r), ...Object.values(r.tables).flat()]) okTable(t, at);
  }
  assert.deepEqual([...came].sort(), [...X.WHYS].sort(), "every reason came up in one of the shops");
});
test("GST: nothing is said about it without a GSTIN, and a page that is not there yet is said once", () => {
  const { x } = SHOPS[0], v = year(x, 2026), at = (o, ms = v.ms) => X.matchOf({ v: { ...v, ms }, gst: [], filed: [], bank: [], fix: 0, tds: 0, ...o }); assert.ok(!at({}, { ...MS, gstin: "" }).gaps.some((g) => g.g === "gst")); assert.deepEqual(at({ gst: "off" }).gaps.filter((g) => g.g === "gst").map((g) => g.id), ["gstoff"]);
  const quiet = at({}); assert.ok(quiet.fine.some((f) => f.g === "gst"), "the same on both sides is said too"); assert.ok(quiet.gaps.some((g) => g.id === "no2b") && quiet.gaps.some((g) => g.id === "unfiled")); assert.ok(!at({ filed: null }).gaps.some((g) => g.id === "unfiled"), "not known is not said to be open");
});

test("bank: a statement that agrees is said so, everything else is named", () => {
  const { x } = SHOPS[1], v = year(x, 2026), key = "bank:b1", moves = x.b.entries.flatMap((e) => { const p = sum(e.lines.filter((l) => l.acc === key).map((l) => l.p)); return p && e.day <= "2027-03-31" ? [{ e, p }] : []; }); let bal = 1_00_000_00;
  const lines = moves.map(({ e, p }, i) => { bal += p; return { id: `n${i}`, account: "b1", day: e.day, seq: i, n: 1, paise: p, text: "TEST", ref: "", bal, state: "done", money: [{ id: e.id, p }], data: {}, file: null, by: "", at: null }; }), ask = (bank) => X.matchOf({ v, gst: [], filed: [], bank, fix: 0, tds: 0 }), of = (r) => r.gaps.filter((g) => g.g === "bank" && g.id.endsWith(":b1")).map((g) => g.id.split(":")[0]);
  const good = ask(lines), upTo = lines.at(-1).day; assert.deepEqual(of(good), upTo === "2027-03-31" ? [] : ["until"]); const row = good.tables.bank[0].rows[0].c; assert.equal(row[2], row[3]); assert.deepEqual([row[4], row[5]], [0, 0]);
  assert.ok(good.gaps.some((g) => g.id === "nofile:b2"), "the other bank has no statement yet"); assert.ok(of(ask(lines.map((l, i) => (i === 5 ? { ...l, state: "open", money: [] } : l)))).includes("open"));
  // a payment in the books that never reached the bank
  const at = lines.findIndex((l) => l.day > "2026-06-01"), gone = lines[at], without = lines.filter((_, i) => i !== at).map((l) => (l.seq > gone.seq ? { ...l, bal: l.bal - gone.paise } : l)), old = ask(without).gaps.find((g) => g.id === "old:b1"); assert.ok(old); assert.equal(old.p, gone.paise);
  assert.deepEqual(ask("off").gaps.filter((g) => g.g === "bank").map((g) => g.id), ["bankoff"]);
});

test("TDS of others, and what the books still leave open", () => {
  const { shop } = SHOPS[0], got = { id: uid(1, 6), kind: "journal", code: "JV/1", day: "2026-08-10", lines: [{ acc: "tds_rec", p: 5000_00 }, { acc: "customers", party: "t:9100000002", p: -5000_00 }], who: "TEST Bharat Stores", about: "", ref: "", ca: false, cancelled: false, created_at: "2026-08-10T06:00:00.000Z", created_by_name: "TEST", src: "hand" };
  const run = (t, o = {}) => { const x = load({ ...shop.facts, vouchers: [...shop.facts.vouchers, got] }, shop.stock, { years: tax(2026, t) }), v = year(x, 2026); return X.matchOf({ v, gst: [], filed: [], bank: [], fix: 0, tds: 0, ...o }); }, id = (r, k) => r.gaps.find((g) => g.id === k);
  assert.equal(id(run({}), "f168").p, 5000_00); assert.ok(!id(run({ form168: 5000_00 }), "f168")); assert.ok(run({ form168: 5000_00 }).fine.some((f) => f.g === "tds")); assert.equal(id(run({ form168: 4000_00 }), "f168").p, 1000_00); assert.ok(!id(run({ form168: 6000_00, cut: 1000_00 }), "f168"), "tax cut from the owner's own income stands there too");
  assert.equal(run({}).tables.tds[0].rows.at(-1).c[2], 5000_00); assert.ok(id(run({}, { tds: 3 }), "todo")); assert.ok(id(run({}, { fix: 2 }), "fix")); assert.ok(id(run({}), "stock"), "nobody counted the goods"); assert.ok(!id(run({}), "early"));
  const late = SHOPS[2], v = year(late.x, 2025); assert.ok(v.part); assert.ok(X.matchOf({ v, gst: [], filed: [], bank: [], fix: 0, tds: 0 }).gaps.some((g) => g.id === "early"), "the books began in January");
});

test("the audit sheet: every clause, with the figures of the books", () => {
  for (const { v, at, entity, y } of YEARS) {
    const a = A.auditOf(v), get = (k) => a.clauses.find((c) => c.k === k), all = L.AUDIT_CLAUSES.filter((c) => c.no[y >= 2026 ? 1 : 0] !== "–"); assert.equal(a.form.en, y >= 2026 ? "Form 26, Part D" : "Form 3CD"); assert.equal(a.clauses.length, all.filter((c) => !c.only || (c.only === "firm" ? ["firm", "llp"].includes(entity) : entity === "company")).length, at); assert.equal(new Set(a.clauses.map((c) => c.k)).size, a.clauses.length);
    for (const c of a.clauses) { assert.ok(["found", "none", "ask"].includes(c.state)); if (c.t) { assert.equal(c.state, "found", `${at} ${c.no}`); okTable(c.t, `${at} ${c.no}`); } if (c.p !== undefined) assert.ok(Number.isInteger(c.p), `${at} ${c.no}: ${c.p}`); } assert.equal(a.ask, a.clauses.filter((c) => c.state === "ask").length);
    const ratio = get("ratios").t.rows; assert.equal(ratio[0].c[1], sum(S.profitLoss(v.x.b, v.from, v.to).sales.map((r) => r.p)), `${at}: turnover`); assert.equal(get("stock").p, v.final.gross.close); if (get("wear")?.t) assert.equal(get("wear").p, sum(v.income.blocks.map((b) => b.wear)), at);
    for (const r of get("goods").t?.rows ?? []) { const [, o, bought, sold, c, d] = r.c; assert.equal(o + bought - sold + (d ?? 0), c, `${at} ${r.c[0]}`); } for (const t of A.auditReports(v, a)) okTable(t, at);
  }
});

test("the tables of the income tax carry the figures of the computation", () => {
  for (const { v, at } of YEARS) {
    const [main, ...lists] = W.taxReports(v), pick = (id) => v.income.lines.find((l) => l.id === id)?.p; okTable(main, at); for (const t of lists) okTable(t, at); assert.equal(main.rows.filter((r) => r.c[2] === pick("total") && r.s === "total").length >= 1, true, at);
    const steps = W.stepsReport(v), last = steps.rows.at(-1); assert.equal(last.c[2], Math.abs(v.advance.left), at); const blocks = W.blocksReport(v).rows.at(-1); if (blocks) assert.equal(blocks.c[6], sum(v.income.blocks.map((b) => b.wear)));
    const view = W.taxView(v); assert.equal(view.all, v.income.all); assert.equal(view.left, view.all - view.cut - view.given + v.advance.part + v.advance.less + v.advance.late + v.advance.fee, at); assert.equal(JSON.parse(JSON.stringify(view)).lines.length, v.income.lines.length); if (view.regime) assert.ok([view.regime.neu, view.regime.old].includes(view.all)); if (view.alt) assert.notEqual(view.alt.presume, v.income.presume);
    const top = W.topOf(v); assert.equal(top.report === "", v.need.need !== "yes");
  }
  const t = { key: "x", title: { en: "x", hi: "x" }, sub: { en: "x", hi: "x" }, cols: [], rows: [...Array(100).keys()].map((n) => ({ c: [n] })).concat([{ c: ["T"], s: "total" }]), notes: [] }, s = W.shortOf(t, 60); assert.equal(s.rows.length, 61); assert.equal(s.more, 40); assert.equal(s.rows.at(-1).c[0], "T"); assert.equal(W.shortOf(t, 200).more, 0);
});
test("no two lines of a list go by the same name: a page would show only one of them", () => {
  const once = (names, at) => assert.equal(new Set(names).size, names.length, `${at}: ${names.filter((n, i) => names.indexOf(n) !== i).join()}`);
  for (const { x, y, at } of YEARS) for (const t of [{}, { presume: true }, { regime: "old", off: Lakh, loss: Lakh, wear: Lakh, cut: Lakh, adj: [{ what: "TEST", p: 100 }, { what: "TEST", p: 200 }], other: [{ k: "house", what: "", p: -Lakh }, { k: "house", what: "", p: Lakh }, { k: "other", what: "TEST", p: Lakh }], paid: [{ day: "2026-06-01", p: 100 }, { day: "2026-06-01", p: 100 }] }]) {
    const v = year({ ...x, head: headOf(x.facts, { years: tax(y, t) }) }, y), w = W.taxView(v), a = A.auditOf(v); once(w.lines.map((l) => l.id), `${at} tax`); once(w.lists.map((l) => l.k), `${at} lists`); once(w.paid.map((p) => p.id).filter(Boolean), `${at} paid`); once(w.notes.map((n) => n.en), `${at} notes`); once(I.itrOf(v, null).stops.map((s) => s.en), `${at} stops`); once(w.cash.map((c) => c.key), `${at} cash`); once(a.clauses.map((c) => c.k), `${at} audit`);
    const m = X.matchOf({ v, gst: [], filed: [], bank: [], fix: 1, tds: 1 }); once(m.gaps.map((g) => g.id), `${at} gaps`); once(m.fine.map((f) => f.say.en), `${at} fine`); once(Object.values(m.tables).flat().map((g) => g.key), `${at} tables`);
  }
});
test("the other way of working it out: presumptive beside the books, old regime beside the new", () => {
  const { x } = SHOPS[4], by = (t) => year({ ...x, head: headOf(x.facts, { years: tax(2026, t) }) }, 2026), a = by({}), b = by({ presume: true }); assert.equal(a.alt.all, b.income.all); assert.equal(b.alt.all, a.income.all); assert.equal(a.alt.total, b.income.total);
  const old = by({ regime: "old", off: Lakh }), neu = by({ off: Lakh }); assert.deepEqual(old.regime, neu.regime); assert.equal(old.income.all, old.regime.old); assert.equal(neu.income.all, neu.regime.neu); assert.equal(year(SHOPS[1].x, 2026).regime, null, "a firm has no regimes");
});
