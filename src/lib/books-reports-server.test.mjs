// The statements over the network (api/mobile/books/reports and …/file) against a database in memory: the same figures as the pure
// functions give, what is typed on the page counts at once and can be taken back, every file opens, and nobody sees them without the right.
// Run: node --test src/lib/books-reports-server.test.mjs
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createJiti } from "jiti";
import { standIn } from "./books-db.mjs";
import { makeShop, shopRows, uid } from "./books-sample.mjs";

const TODAY = "2026-12-28"; mock.timers.enable({ apis: ["Date"], now: Date.parse(`${TODAY}T06:00:00Z`) });
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const here = (p) => new URL(p, import.meta.url).pathname, jiti = createJiti(import.meta.url, { alias: { "@/lib/render-page": here("./books-pdf-stand.mjs"), "@": here("../"), "server-only": here("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const [M, G, B, K, F, P, X, SV] = await Promise.all(["mobile", "gst", "books", "books-stock", "books-final", "books-print", "sheet-read", "books-server"].map((f) => jiti.import(`./${f}.ts`))), R = await jiti.import("../app/api/mobile/books/reports/route.ts"), RF = await jiti.import("../app/api/mobile/books/file/route.ts"), LIM = await jiti.import("./api-security.ts");

const OWNER = uid(1, 9), CA = uid(2, 9), STAFF = uid(3, 9), STRANGER = uid(4, 9), MS = { ...M.DEFAULT_MS_SETUP, shopName: "TEST Mobile House", address: "12 TEST Market\nDharuhera", gstOn: true, stateCode: "07" };
const shop = makeShop({ M, G }, 7, { from: "2026-01-05", begin: "2026-01-15", to: TODAY }), made = shopRows(shop, OWNER, { shopName: MS.shopName, address: MS.address, gstOn: true, stateCode: "07" });
const st = K.stockBook(shop.stock), pure = B.buildBooks({ ...made.facts, stockAt: (d) => st.on(d).total, today: TODAY });
const good = (r) => { assert.equal(r.status, 200, JSON.stringify(r.d)); return r.d; }, bad = (r, status = 400) => { assert.equal(r.status, status, JSON.stringify(r.d)); assert.ok(r.d.error); if (status !== 403) assert.ok(r.d.hi, "in both languages"); return r.d; };
function open() {
  const x = standIn(); globalThis.fetch = x.fetch; for (const [t, rows] of Object.entries(made.rows)) x.put(t, rows); globalThis.pdfStand = { on: true, docs: [] };
  x.put("profiles", [{ id: CA, full_name: "TEST Accountant", plan: "free" }, { id: STAFF, full_name: "TEST Counter", plan: "free" }, { id: STRANGER, full_name: "TEST Stranger", plan: "free" }]);
  x.put("crm_agents", [{ id: uid(31, 9), owner_id: OWNER, agent_user_id: CA, name: "TEST Accountant", role: "manager", active: true }, { id: uid(32, 9), owner_id: OWNER, agent_user_id: STAFF, name: "TEST Counter", role: "agent", active: true }]);
  const get = (q = "", who = OWNER) => x.call(R, "GET", `?${q}`, who), post = (body, who = OWNER) => x.call(R, "POST", "", who, body);
  const file = async (q, who = OWNER) => { const r = await RF.GET(new Request(`http://app.test/api/mobile/books/file?${q}`, { headers: { Authorization: `Bearer x.${Buffer.from(JSON.stringify({ sub: who })).toString("base64url")}.y` } })), buf = Buffer.from(await r.arrayBuffer()); return { status: r.status, name: /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1], type: r.headers.get("content-type"), buf, d: r.status === 200 ? null : JSON.parse(buf.toString()) }; };
  return { ...x, get, post, file };
}
const line = (rows, id) => rows.find((r) => r.id === id), foot = (rows) => rows.filter((r) => r.s === "total").at(-1);

test("the list, and a business whose tables are not there yet", async () => {
  const x = open(), d = good(await x.get()); assert.deepEqual(d.years, [2026, 2025]); assert.ok(d.banks.length >= 1 && d.banks.every((b) => b.acc.startsWith("bank:") && b.en && b.hi)); assert.equal(d.machines, true); assert.equal(d.write, true);
  assert.ok(x.seen.every((s) => s.startsWith("GET ")), "looking writes nothing"); for (const t of ["ms_books", "ms_book_accounts", "ms_book_vouchers", "ms_book_moves", "ms_book_parties", "ms_book_years"]) x.off.add(t);
  assert.deepEqual(good(await x.get("r=bs")), { ready: false, today: TODAY }); assert.equal((await x.file("what=final&f=pdf")).status, 409); bad(await x.post({ action: "stock", year: 2025, paise: 1 }), 409);
});

test("both statements say what the books say, for a year and up to any day of it", async () => {
  const { get } = open();
  for (const [y, to] of [[2025, "2026-03-31"], [2026, TODAY], [2026, "2026-09-30"]]) {
    const f = F.finalAccounts({ b: pure, accounts: made.facts.accounts }, y, to, 100), bs = good(await get(`r=bs&y=${y}&to=${to}`)), pl = good(await get(`r=pl&y=${y}&to=${to}`)), plain = (v) => JSON.parse(JSON.stringify(v));
    assert.deepEqual(bs.final.bs, plain(f.bs), `${y} ${to}`); assert.deepEqual(pl.final.pl, plain(f.pl)); assert.deepEqual([bs.final.pl, pl.final.bs], [[], []], "one at a time"); assert.equal(bs.y, y); assert.equal(bs.to, to);
    assert.equal(foot(bs.final.bs.slice(0, bs.final.bs.findIndex((r) => r.id === "II"))).now, foot(bs.final.bs).now); assert.equal(pl.why.lines.reduce((a, l) => a + l.p, pl.why.report), pl.why.books, "the difference is explained");
  }
  // Days outside the books or in the future are brought back into them.
  assert.equal(good(await get("r=bs&y=2026&to=2027-02-01")).to, TODAY); assert.equal(good(await get("r=bs&y=1999")).y, 2026); assert.equal(good(await get("r=bs&y=2025&to=2026-10-10")).to, "2026-03-31");
});

test("goods counted on 31 March change the balance sheet, the profit and the next year, and can be taken back", async () => {
  const x = open(), by = (r) => line(r.final.bs, "stock") ?? r.final.bs.find((l) => l.at === "stock"), was = good(await x.get("r=bs&y=2025")), pl0 = good(await x.get("r=pl&y=2025")), next0 = good(await x.get("r=pl&y=2026")), list = st.on("2026-03-31").total, said = list + 1234500;
  assert.deepEqual(good(await x.get("r=stock&y=2025")).count, { year: 2025, day: "2026-03-31", said: null, list }); assert.equal(good(await x.get("r=stock&y=2026")).count, null, "that year is not over");
  good(await x.post({ action: "stock", year: 2025, paise: said })); const row = x.db.ms_book_years.find((r) => r.year === 2025); assert.equal(row.stock_paise, said); assert.ok(row.stock_at);
  const now = good(await x.get("r=bs&y=2025")), pl1 = good(await x.get("r=pl&y=2025")), next1 = good(await x.get("r=pl&y=2026")); assert.equal(by(now).now - by(was).now, 1234500); assert.equal(foot(pl1.final.pl).now - foot(pl0.final.pl).now, 1234500); assert.equal(foot(next1.final.pl).now - foot(next0.final.pl).now, -1234500);
  assert.ok(good(await x.get("r=stock&y=2025")).report.notes.some((n) => /counted/.test(n.en))); good(await x.post({ action: "stock", year: 2025, paise: null })); assert.deepEqual(good(await x.get("r=bs&y=2025")).final.bs, was.final.bs);
  bad(await x.post({ action: "stock", year: 2026, paise: 5 })); bad(await x.post({ action: "stock", year: 2024, paise: 5 })); bad(await x.post({ action: "stock", year: 2025, paise: -5 })); bad(await x.post({ action: "stock", year: 2025, paise: "abc" })); assert.equal(x.db.ms_book_years.filter((r) => r.year !== 2025).length, 0);
});

test("the year before the books: typed once, kept beside the goods' value, only for that year", async () => {
  const x = open(), d = good(await x.get("r=pl&y=2025")); assert.equal(d.final.was.pl, "none"); assert.equal(d.lastLines.length, 11); assert.deepEqual(d.last, {}); assert.equal(good(await x.get("r=pl&y=2026")).lastLines, undefined);
  good(await x.post({ action: "last", year: 2024, pl: { revenue: 50000000, purchases: 30000000, open: 1000000, close: 1500000, other: 9000000, junk: 5 } })); const n = good(await x.get("r=pl&y=2025")); assert.equal(n.final.was.pl, "typed"); assert.equal(foot(n.final.pl).was, 50000000 - 30000000 + 500000 - 9000000);
  assert.deepEqual(n.last, { revenue: 50000000, open: 1000000, purchases: 30000000, close: 1500000, other: 9000000 }); bad(await x.post({ action: "last", year: 2025, pl: {} })); bad(await x.post({ action: "last", year: 2023, pl: {} }));
});

test("an account on another line: the totals stay, the settings page does not lose it, and it can go back", async () => {
  const x = open(), was = good(await x.get("r=pl")), at = (r, k) => r.final.pl.filter((l) => l.at === k)[0]?.now ?? 0, kid = was.final.pl.flatMap((r) => (r.at === "other" ? r.kids : [])).find((k) => k.acc && was.movable.includes(k.acc)); assert.ok(kid);
  good(await x.post({ action: "place", acc: kid.acc, to: "finance" })); const now = good(await x.get("r=pl")); assert.equal(at(now, "other"), at(was, "other") - kid.now); assert.equal(at(now, "finance"), at(was, "finance") + kid.now); assert.equal(foot(now.final.pl).now, foot(was.final.pl).now); assert.deepEqual(now.place, { [kid.acc]: "finance" });
  const RS = await jiti.import("../app/api/mobile/books/setup/route.ts"), s = good(await x.call(RS, "GET", "", OWNER)); assert.deepEqual(s.prefs.place, { [kid.acc]: "finance" }); good(await x.call(RS, "POST", "", OWNER, { action: "begin", prefs: { ...s.prefs, legal: "TEST Traders" } })); assert.deepEqual(good(await x.get("r=pl")).place, { [kid.acc]: "finance" });
  for (const [acc, to] of [["customers", "cash"], ["cash", "receivables"], [kid.acc, "cash"], [kid.acc, "nothing"], [kid.acc, "revenue"], ["ledger:none", "other"]]) bad(await x.post({ action: "place", acc, to })); good(await x.post({ action: "place", acc: kid.acc, to: null })); assert.deepEqual(good(await x.get("r=pl")).final.pl, was.final.pl);
});

test("every file opens and has the right name; what is asked wrongly says so", async () => {
  const { file } = open();
  for (const [q, name] of [["what=final&y=2025", "Final accounts 2025-26"], ["what=ledger&acc=cash", `Cash Book 2026-04-01 to ${TODAY}`], ["what=ledger&acc=customers&from=2026-05-01&to=2026-05-31", "Customers 2026-05-01 to 2026-05-31"], ["what=day&from=2026-12-01&to=2026-12-05", "Day book 2026-12-01 to 2026-12-05"], ["what=trial&y=2026", `Trial balance 2026-04-01 to ${TODAY}`], ["what=stock&y=2025", "Stock 2026-03-31"], ["what=assets&y=2025", "Machines and depreciation 2026-01-15 to 2026-03-31"], ["what=owed", `Customers who owe ${TODAY}`], ["what=owing", `Suppliers to pay ${TODAY}`]]) {
    const e = await file(`${q}&f=xlsx`); assert.equal(e.status, 200, q); assert.equal(e.name, `TEST Mobile House - ${name}.xlsx`); const s = X.readSheetFile(e.buf); assert.ok(s.ok && s.sheets[0].rows.length > 4, q); assert.equal(s.sheets[0].rows[0][0], "TEST Mobile House");
    const p = await file(`${q}&f=pdf`); assert.equal(p.status, 200, q); assert.equal(p.type, "application/pdf"); assert.equal(p.name, `TEST Mobile House - ${name}.pdf`); const doc = globalThis.pdfStand.docs.at(-1); assert.deepEqual(doc.sheet, { format: "A4" }); assert.ok(doc.html.includes("12 TEST Market, Dharuhera") && doc.html.includes("Not audited.")); assert.equal(doc.html.includes("Chartered Accountant"), q.startsWith("what=final"));
  }
  bad(await file("what=ledger&acc=none&f=pdf"), 404); bad(await file("what=junk&f=pdf"), 404); globalThis.pdfStand.on = false; bad(await file("what=trial&f=pdf"), 503); assert.equal((await file("what=trial&f=xlsx")).status, 200);
});

test("the files for Tally: accounts with the opening of the year, entries of the chosen days", async () => {
  const { file } = open(), m = await file("what=tally&part=masters&y=2026"), v = await file("what=tally&part=vouchers&y=2026&from=2026-06-01&to=2026-06-30"), xml = m.buf.toString(), ent = v.buf.toString();
  assert.equal(m.name, "TEST Mobile House - Tally 1 accounts 2026-04-01.xml"); assert.equal(v.name, "TEST Mobile House - Tally 2 entries 2026-06-01 to 2026-06-30.xml"); const open0 = [...xml.matchAll(/<OPENINGBALANCE>(-?[\d.]+)</g)].reduce((a, x) => a + Math.round(Number(x[1]) * 100), 0); assert.equal(open0 + 0, 0, "the opening balances add up to nothing");
  assert.equal((ent.match(/<VOUCHER>/g) ?? []).length, pure.entries.filter((e) => e.day >= "2026-06-01" && e.day <= "2026-06-30").length); const names = new Set([...xml.matchAll(/<LEDGER NAME="([^"]+)"/g)].map((x) => x[1])); for (const [, n] of ent.matchAll(/<LEDGERNAME>([^<]+)</g)) assert.ok(names.has(n), n);
});

test("a long list is not printed; too many files at once are held back", async () => {
  const x = open(); const PR = P.PDF_ROWS; assert.ok(PR > 1000); const bills = Array.from({ length: 900 }, (_, i) => ({ ...made.rows.ms_bills.find((b) => b.kind === "sale" && b.status !== "cancelled"), id: uid(50_000 + i, 5), code: `X/${i}`, created_at: "2026-11-02T06:00:00Z" })); x.put("ms_bills", bills);
  const r = await x.file("what=day&f=pdf&from=2026-11-01&to=2026-11-30"); assert.match(bad(r).error, /Excel/); assert.equal((await x.file("what=day&f=xlsx&from=2026-11-01&to=2026-11-30")).status, 200);
  for (let i = 0; i < 60; i++) LIM.rateLimited(`books-file:${OWNER}`, 60, 600_000); bad(await x.file("what=trial&f=xlsx"), 429);
});

test("who may see and who may write", async () => {
  const x = open(), as = `as=${OWNER}`; assert.equal(good(await x.get(`${as}&r=bs`, CA)).ready, true); mock.timers.tick(700_000); assert.equal((await x.file(`${as}&what=trial&f=xlsx`, CA)).status, 200);
  for (const who of [STAFF, STRANGER]) { bad(await x.get(`${as}&r=bs`, who), 403); bad(await x.file(`${as}&what=trial&f=xlsx`, who), 403); bad(await x.post({ as: OWNER, action: "stock", year: 2025, paise: 5 }, who), 403); } assert.equal(x.db.ms_book_years?.length ?? 0, 0);
  const { b } = await SV.loadBooks(OWNER, MS, TODAY); for (const e of b.entries) assert.equal(B.entrySum(e), 0);
});
