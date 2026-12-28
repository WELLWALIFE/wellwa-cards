// lib/books-final.ts: the balance sheet and the profit and loss in the official layouts, on made-up shops of every kind of business.
import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const [M, G, B, A, S, K, F] = await Promise.all(["mobile", "gst", "books", "books-assets", "books-statements", "books-stock", "books-final"].map((f) => jiti.import(`./${f}.ts`)));
const { makeShop, rnd } = await import("./books-sample.mjs");
const sum = (xs) => xs.reduce((a, x) => a + x, 0), KINDS = ["prop", "firm", "llp", "company", "huf"], UNITS = [1, 100, 1000, 100000];
const SHOPS = KINDS.map((entity, i) => { const shop = makeShop({ M, G }, 11 + i, { entity, begin: i % 2 ? "2026-04-01" : "2026-01-15" }), st = K.stockBook(shop.stock), b = B.buildBooks({ ...shop.facts, stockAt: (d) => st.on(d).total }); return { entity, shop, b, x: { b, accounts: shop.facts.accounts } }; });
const bigTotal = (rows, id) => rows.find((r) => r.id === `${id}.total`);
const cols = ["now", "was"];

test("both sides agree, every line is the sum of its accounts, in every unit", () => {
  for (const { entity, shop, b, x } of SHOPS) for (const y of [2025, 2026, 2027]) for (const q of UNITS) {
    const range = A.fyRange(y), to = range.to > shop.days.to ? shop.days.to : range.to; if (to < shop.days.begin || range.from > shop.days.to) continue;
    const f = F.finalAccounts(x, y, to, q), at = `${entity} ${y} ${q}`;
    for (const c of cols) {
      if (c === "was" && !f.was.bs) { assert.ok(f.bs.every((r) => r.was === null), at); continue; }
      assert.equal(bigTotal(f.bs, "I")[c], bigTotal(f.bs, "II")[c], `${at} ${c}`);
      for (const no of ["I", "II"]) { const i = f.bs.findIndex((r) => r.id === no), part = f.bs.slice(i + 1, f.bs.findIndex((r) => r.id === `${no}.total`)), lines = part.filter((r) => r.s === "line"); assert.equal(sum(lines.map((r) => r[c])), bigTotal(f.bs, no)[c], `${at} ${no} ${c}`); }
    }
    for (const r of [...f.bs, ...f.pl]) for (const c of cols) {
      if (r[c] !== null && !r.raw) assert.ok(r[c] % q === 0 && !Object.is(r[c], -0), `${at} ${r.id}`);
      if (r.kids && r[c] !== null && r.kids.every((k) => k[c] !== null)) assert.equal(sum(r.kids.map((k) => k[c])), r[c], `${at} ${r.id} ${c}`);
      for (const k of r.kids ?? []) if (k.sub?.length && k.sub.every((s) => s[c] !== null) && k[c] !== null) assert.equal(sum(k.sub.map((s) => s[c])), k[c], `${at} ${k.id} ${c}`);
    }
    // The profit in the capital is the one at the foot of the profit and loss; exact figures are those of the books.
    const pl = S.profitLoss(b, f.from, to), foot = [...f.pl].reverse().find((r) => r.s === "total"), gain = sum(f.bs.flatMap((r) => (r.kids ?? []).flatMap((k) => (k.sub ?? []).filter((s) => s.k === "gain").map((s) => s.now ?? 0))));
    assert.equal(foot.now, gain, at); assert.ok(Math.abs(foot.now - pl.after) <= q / 2, at); if (q === 1) assert.equal(foot.now, pl.after, at);
    const line = (id) => f.pl.find((r) => r.id === id)?.now ?? 0; assert.equal(line("revenue") + line("other_income") - sum(["materials", "purchases", "change", "staff", "finance", "wear", "other", "exceptional", "extraordinary", "partners", "tax", "deferred"].map(line)), foot.now, at);
  }
});

test("last year's column is last year's own statement", () => {
  for (const { entity, shop, x } of SHOPS) for (const y of [2026, 2027]) {
    if (y <= A.fyOf(shop.days.begin)) continue; const to = A.fyEnd(y) > shop.days.to ? shop.days.to : A.fyEnd(y), now = F.finalAccounts(x, y, to), last = F.finalAccounts(x, y - 1, A.fyEnd(y - 1));
    assert.equal(now.was.pl, "books"); assert.equal(now.was.to, A.fyEnd(y - 1));
    for (const part of ["bs", "pl"]) for (const r of last[part]) if (r.s === "line" && r.now) assert.equal(now[part].find((z) => z.id === r.id)?.was, r.now, `${entity} ${y} ${r.id}`);
    // The year opens as the last one closed.
    for (const q of UNITS) for (const r of F.finalAccounts(x, y, to, q).bs) for (const k of r.kids ?? []) { const s = k.sub?.find((v) => v.k === "start"); if (s && k.acc !== "drawings") assert.equal(s.now, k.was, `${entity} ${y} ${k.id} ${q}`); }
  }
});

test("the first year stands beside the opening balances, and last year's profit and loss can be typed", () => {
  const { x, shop } = SHOPS[1], f = F.finalAccounts(x, 2026, "2027-03-31"); assert.equal(shop.days.begin, "2026-04-01"); assert.deepEqual([f.was.bs, f.was.pl, f.was.to], [true, "none", "2026-03-31"]);
  assert.ok(f.pl.every((r) => r.was === null)); assert.equal(bigTotal(f.bs, "II").was, bigTotal(f.bs, "I").was);
  const t = F.finalAccounts({ ...x, last: F.cleanLast({ revenue: 5000000, purchases: 3000000, open: 700000, close: 900000.4, other: "700000", staff: -5, junk: 4 }) }, 2026, "2027-03-31"); assert.equal(t.was.pl, "typed"); assert.equal([...t.pl].reverse().find((r) => r.s === "total").was, 1500000);
  assert.ok(t.pl.find((r) => r.id === "revenue").kids.every((k) => k.was === null));
});

test("a company has every line of Schedule III, the others only what is there", () => {
  const co = SHOPS.find((s) => s.entity === "company"), f = F.finalAccounts(co.x, 2026, "2027-03-31"), ids = f.bs.filter((r) => r.s === "line").map((r) => r.id);
  assert.deepEqual(ids, ["capital", "reserves", "warrants", "application", "lt_loans", "dtl", "lt_other", "lt_prov", "st_loans", "msme", "payables", "ocl", "st_prov", "ppe", "intangible", "cwip", "iaud", "nc_invest", "dta", "lt_adv", "nc_other", "c_invest", "stock", "debtors", "cash", "st_adv", "c_other"]);
  assert.deepEqual(f.bs.filter((r) => r.s === "line" || r.s === "head").map((r) => r.ref), ["(a)", "(b)", "(c)", "(2)", "(a)", "(b)", "(c)", "(d)", "(a)", "(b)", "(A)", "(B)", "(c)", "(d)", "(a)", "(i)", "(ii)", "(iii)", "(iv)", "(b)", "(c)", "(d)", "(e)", "(a)", "(b)", "(c)", "(d)", "(e)", "(f)"]);
  assert.deepEqual(f.pl.map((r) => r.ref).filter((x) => /^[IVX]+$/.test(x)), ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI"]);
  assert.equal(f.pl.find((r) => r.ref === "XI").name.en, "Profit (Loss) for the period from continuing operations (IX − X)"); assert.ok(f.pl.filter((r) => r.raw).every((r) => r.now === null));
  const s = F.finalAccounts({ ...co.x, shares: () => 10000 }, 2026, "2027-03-31"); assert.equal(s.pl.find((r) => r.raw).now, Math.round(s.pl.find((r) => r.ref === "XV").now / 10000));
  const own = F.finalAccounts(SHOPS[0].x, 2026, "2027-03-31"); assert.ok(own.bs.concat(own.pl).filter((r) => r.s === "line").every((r) => r.now || r.was)); assert.equal(own.bs[0].name.en, "OWNER'S FUNDS AND LIABILITIES");
  // A company's machines at the income-tax rates: the Companies Act goes by the years of use. The computer of the made-up shop does already.
  const says = (f) => f.open.filter((s) => s.en.includes("Schedule II")).map((s) => s.en.split(" lose value")[0]); assert.deepEqual(says(f), ["Shop furniture, Van"]); assert.deepEqual(says(own), []);
  const right = co.x.accounts.map((a) => (a.kind === "asset" ? { ...a, data: { ...a.data, way: "wdv" } } : a)); assert.deepEqual(says(F.finalAccounts({ ...co.x, accounts: right }, 2026, "2027-03-31")), []);
});

test("words and numbers of the lines", () => {
  for (const { x } of SHOPS) { const f = F.finalAccounts(x, 2026, "2027-03-31"), all = [...f.bs, ...f.pl]; assert.ok(all.every((r) => r.name.en && r.name.hi && (r.kids ?? []).every((k) => k.name.en && k.name.hi && (k.sub ?? []).every((s) => s.name.en && s.name.hi)))); assert.deepEqual(all.filter((r) => r.note).map((r) => r.note), all.filter((r) => r.note).map((_, i) => i + 2)); }
  const b0 = { setup: { ...B.newSetup("2027-03-31"), begin: "2026-04-01" }, stateCode: "", today: "2027-03-31", bills: [], purchases: [], papers: [], expenses: [], jobs: [], slips: [], items: [], opening: [], moved: {} };
  const v = (id, lines) => ({ id: `00000000-0000-4000-8000-0000000000${id}`, kind: "journal", code: "", day: "2026-06-10", lines, who: "", about: "", ref: "", ca: false, cancelled: false, created_at: "2026-06-10T06:00:00Z", created_by_name: "", src: "hand" });
  const partner = (id, name, share) => ({ id, kind: "partner", name, opening: -1000000, data: { share }, active: true }), accounts = [partner("p1", "TEST One", 6000), partner("p2", "TEST Two", 4000)];
  const b = B.buildBooks({ ...b0, setup: { ...b0.setup, entity: "firm" }, accounts, vouchers: [v("01", [{ acc: "cash", p: 500000 }, { acc: "other_income", p: -500000 }]), v("02", [{ acc: "partner_salary", p: 200000 }, { acc: "partner:p1", p: -200000 }]), v("03", [{ acc: "income_tax", p: 50000 }, { acc: "tax_prov", p: -50000 }])] });
  const f = F.finalAccounts({ b, accounts }, 2026, "2027-03-31"), say = f.pl.filter((r) => ["sum", "total"].includes(r.s)).map((r) => `${r.ref} ${r.name.en} ${r.now / 100}`);
  assert.deepEqual(say, ["III Total Income (I + II) 5000", " Total expenses 0", "V Profit/(loss) before partners' remuneration and tax (III − IV) 5000", "VII Profit/(loss) before tax (V − VI) 3000", "IX Profit/(Loss) for the year (VII − VIII) 2500"]);
  const one = f.bs.find((r) => r.id === "capital").kids.find((k) => k.acc === "partner:p1"); assert.deepEqual(one.sub.map((s) => [s.k, s.now]), [["start", 1000000], ["work", 200000], ["gain", 150000]]);
});

test("a loan: what must be paid within a year stands apart; an account can be put on another line of its side only", () => {
  const loan = (id, data) => ({ id, kind: "loan", name: `TEST Loan ${id}`, opening: null, data: { lender: "TEST", day: "2026-04-10", principal: 12000000, bp: 1200, emi: 0, first: "2026-05-10", from: "cash", into: "cash", auto: false, secured: false, ...data }, active: true });
  const accounts = [loan("a", { emi: 1066200, auto: true }), loan("b", {}), loan("c", { term: "long" }), { id: "d", kind: "ledger", name: "TEST Deposit", opening: null, data: { g: "deposits" }, active: true }];
  const facts = { setup: { ...B.newSetup("2027-03-31"), begin: "2026-04-01" }, stateCode: "", today: "2027-03-31", bills: [], purchases: [], papers: [], expenses: [], jobs: [], slips: [], items: [], opening: [], moved: {}, accounts, vouchers: [{ id: "00000000-0000-4000-8000-000000000009", kind: "payment", code: "", day: "2026-06-10", lines: [{ acc: "ledger:d", p: 700000 }, { acc: "cash", p: -700000 }], who: "", about: "", ref: "", ca: false, cancelled: false, created_at: "2026-06-10T06:00:00Z", created_by_name: "", src: "hand" }] };
  const b = B.buildBooks(facts), x = { b, accounts }, f = F.finalAccounts(x, 2026, "2026-09-30"), kid = (at, id, g = f) => g.bs.find((r) => r.id === at)?.kids?.find((k) => k.id === id)?.now ?? 0, left = -B.balOf(S.standingOn(b, "2026-09-30"), "loan:a");
  assert.equal(kid("lt_loans", "loan:a") + kid("st_loans", "loan:a:soon"), left); const next = A.emisOf(accounts[0].data, left, "2026-10-01", "2027-09-30"); assert.equal(kid("st_loans", "loan:a:soon"), sum(next.map((e) => e.principal))); assert.ok(kid("st_loans", "loan:a:soon") === left);
  assert.equal(kid("st_loans", "loan:b:soon"), 12000000); assert.equal(kid("lt_loans", "loan:c"), 12000000); assert.equal(kid("nc_other", "ledger:d"), 700000);
  const g = F.finalAccounts({ ...x, place: { "ledger:d": "st_adv", "loan:b": "lt_loans", cash: "stock", "loan:c": "stock" } }, 2026, "2026-09-30"); assert.equal(kid("st_adv", "ledger:d", g), 700000); assert.equal(kid("lt_loans", "loan:b", g), 12000000); assert.equal(kid("lt_loans", "loan:c", g), 12000000); assert.ok(kid("cash", "cash", g)); assert.equal(bigTotal(g.bs, "I").now, bigTotal(f.bs, "I").now);
});

test("rounding: the parts always make the whole, and a round part is left alone", () => {
  const r = rnd(5);
  for (let i = 0; i < 4000; i++) { const q = UNITS[Math.floor(r() * 4)], ps = Array.from({ length: 1 + Math.floor(r() * 7) }, () => (r() < 0.2 ? 0 : Math.round((r() - 0.3) * 1e7))), total = Math.round(sum(ps) / q) * q || 0, out = F.roundParts(total, ps, q); assert.equal(sum(out), total); out.forEach((p, k) => { assert.ok(Math.abs(p - ps[k]) < q || q === 1); if (ps[k] % q === 0) assert.equal(p, ps[k]); }); }
  assert.deepEqual(F.roundParts(0, [], 100), []);
});

test("empty books: a quiet page", () => {
  const b = B.buildBooks({ setup: B.newSetup("2026-12-28"), stateCode: "", today: "2026-12-28", bills: [], purchases: [], papers: [], expenses: [], jobs: [], slips: [], items: [], accounts: [], vouchers: [], opening: [], moved: {} }), f = F.finalAccounts({ b, accounts: [] }, 2026, "2026-12-28");
  assert.equal(bigTotal(f.bs, "I").now, 0); assert.equal(f.was.bs, false); assert.equal(f.open.length, 1); assert.equal([...f.pl].reverse().find((r) => r.s === "total").now, 0);
});
