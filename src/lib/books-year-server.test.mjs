// The page "Year end" of the books (lib/books-year-server.ts, api/mobile/books/year) against a database in memory: a small shop whose
// figures are worked out by hand, from the bills to the tax and its instalments; what is typed and ticked and by whom; the files; and a
// whole made-up shop with GST and a bank. Every name is invented. Run: node --test src/lib/books-year-server.test.mjs
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createJiti } from "jiti";
import { standIn } from "./books-db.mjs";
import { makeShop, shopRows, uid } from "./books-sample.mjs";

const TODAY = "2026-12-28", NOW = Date.parse(`${TODAY}T06:00:00Z`); mock.timers.enable({ apis: ["Date"], now: NOW });
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const here = (p) => new URL(p, import.meta.url).pathname, jiti = createJiti(import.meta.url, { alias: { "@/lib/render-page": here("./books-pdf-stand.mjs"), "@": here("../"), "server-only": here("../../node_modules/next/dist/compiled/server-only/empty.js") } }), api = (p) => jiti.import(`../app/api/mobile/${p}/route.ts`);
const [RX, M, G, SR, RY, RF, RC, RD, RS] = await Promise.all([jiti.import("./books-ca.ts"), jiti.import("./mobile.ts"), jiti.import("./gst.ts"), jiti.import("./sheet-read.ts"), api("books/year"), api("books/file"), api("books/ca"), api("books/dues"), api("books/reports")]);

const rs = (n) => n * 100, OWNER = uid(1, 9), CA = uid(2, 9), STAFF = uid(3, 9), BANK = uid(11, 9), at = (day) => `${day}T06:00:00.000Z`;
const TEAM = { staff: { [uid(31, 9)]: { title: "CA", rights: ["books"], store: "", commissionBp: 0, repairBp: 0, target: 0 }, [uid(32, 9)]: { title: "Counter", rights: ["bill"], store: "", commissionBp: 0, repairBp: 0, target: 0 } } }, MS = { ...M.DEFAULT_MS_SETUP, shopName: "TEST Small Shop", gstOn: false, stateCode: "07", ...TEAM };
const sale = (n, day, rupees, mode) => ({ id: uid(n, 1), owner_id: OWNER, number: n, fin_year: "2026-27", code: `T/${n}`, token: `t${n}`, kind: "sale", status: "open", gst_on: false, state_code: "07", customer_name: "TEST Buyer", customer_phone: "9100000001", customer_gstin: "", lines: [{ name: "TEST Goods", hsn: "", qty: 1, price: rs(rupees), discount: 0, gstBp: 0, cost: 0 }], discount_paise: 0, taxable_paise: rs(rupees), gst_paise: 0, total_paise: rs(rupees), paid_paise: rs(rupees), balance_paise: 0, payments: [{ mode, paise: rs(rupees), ref: "", at: at(day) }], created_at: at(day), updated_at: at(day) });
const spent = (n, day, rupees, category, mode = "cash") => ({ id: uid(n, 7), owner_id: OWNER, day, category, amount_paise: rs(rupees), mode, note: "", store: "", created_at: at(day) }), tax = (n, day, rupees) => ({ id: uid(n, 6), owner_id: OWNER, kind: "payment", number: n, fin_year: "2026-27", code: `PV/${n}`, day, lines: [{ acc: "advance_tax", p: rs(rupees) }, { acc: `bank:${BANK}`, p: -rs(rupees) }], who: "", about: "TEST tax", ref: "", src: "hand", ca: false, cancelled_at: null, created_by_name: "TEST Owner", created_at: at(day) });
const bought = { id: uid(1, 2), owner_id: OWNER, supplier_name: "TEST Maker", supplier_phone: "", supplier_gstin: "", bill_no: "B1", bill_date: "2026-05-02", created_at: at("2026-05-02"), total_paise: rs(4_00_000), paid_paise: rs(3_00_000), notes: "", gst: { kind: "none" }, lines: [{ name: "TEST Goods", qty: 1, cost: rs(4_00_000) }], store: "" };
const good = (r) => { assert.equal(r.status, 200, JSON.stringify(r.d)); return r.d; }, bad = (r, status = 409, words) => { assert.equal(r.status, status, JSON.stringify(r.d)); assert.ok(r.d.error, "says why"); if (status !== 403) assert.ok(/[ऀ-ॿ]/.test(r.d.hi ?? ""), "in both languages"); if (words) assert.match(r.d.error, words); };
/** Sales of 12,00,000 (10,00,000 by bank), goods for 4,00,000, a rent of 20,000 and a light bill of 5,000 in cash; 60,000 of tax paid. Or a whole made-up shop. */
function open(rows, ms = MS) {
  const x = standIn({ paths: new Map([[RY, "/api/mobile/books/year"], [RF, "/api/mobile/books/file"], [RC, "/api/mobile/books/ca"], [RD, "/api/mobile/books/dues"], [RS, "/api/mobile/books/reports"]]) }); globalThis.fetch = x.fetch; globalThis.pdfStand = { on: true, docs: [] };
  const own = rows ?? { ms_books: [{ owner_id: OWNER, begin_day: "2026-04-01", entity: "prop", setup: { modes: {}, main: BANK, unknown: "cash" }, opening: [] }], ms_book_accounts: [{ id: BANK, owner_id: OWNER, kind: "bank", name: "TEST Bank", opening_paise: rs(5_00_000), data: {}, active: true, created_at: at("2026-04-01") }], ms_bills: [sale(1, "2026-05-10", 10_00_000, "bank"), sale(2, "2026-06-10", 2_00_000, "cash")], ms_purchases: [bought], ms_expenses: [spent(1, "2026-05-05", 20_000, "rent"), spent(2, "2026-05-06", 5_000, "power")], ms_book_vouchers: [tax(1, "2026-04-10", 10_000), tax(2, "2026-09-14", 50_000)] };
  for (const [t, list] of Object.entries(own)) x.put(t, list); if (!own.profiles) x.put("profiles", [{ id: OWNER, full_name: "TEST Owner", plan: "pro", plan_expires_at: null, saas_expires_at: null }]); if (!own.owner_prefs) x.put("owner_prefs", [{ owner_id: OWNER, crm: { mobileSetup: ms } }]);
  x.put("profiles", [{ id: CA, full_name: "TEST Accountant", plan: "free" }, { id: STAFF, full_name: "TEST Counter", plan: "free" }]); x.put("crm_agents", [{ id: uid(31, 9), owner_id: OWNER, agent_user_id: CA, name: "TEST Accountant", role: "manager", active: true, tasks: null }, { id: uid(32, 9), owner_id: OWNER, agent_user_id: STAFF, name: "TEST Counter", role: "agent", active: true, tasks: null }]);
  const as = (who) => (who === OWNER ? "" : `as=${OWNER}&`), get = (q = "", who = OWNER, r = RY) => x.call(r, "GET", `?${as(who)}${q}`, who), post = (body, who = OWNER, r = RY) => x.call(r, "POST", "", who, { ...(who === OWNER ? {} : { as: OWNER }), ...body });
  const file = async (q, who = OWNER) => { const r = await RF.GET(new Request(`http://app.test/api?${as(who)}${q}`, { headers: { Authorization: `Bearer ${x.token(who)}` } })); return { status: r.status, name: /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "", data: Buffer.from(await r.arrayBuffer()) }; };
  /** Types what is given and leaves the rest as it is. */
  const type = async (more, who = OWNER, year = 2026) => post({ action: "tax", year, tax: { ...good(await get(`r=ask&y=${year}`)).ask.t, ...more } }, who), sheet = async (r, q = "") => good(await get(`r=${r}${q}`))[r], line = (t, id) => t.lines.find((l) => l.id === id)?.p;
  return { ...x, get, post, file, type, sheet, line };
}
const PARTS = ["match", "tax", "itr", "audit", "ask"];

test("every part opens for the owner and the CA, not for the counter; before the migration quietly; reading writes nothing", async () => {
  const x = open(); for (const r of PARTS) { const a = good(await x.get(`r=${r}`)), c = good(await x.get(`r=${r}`, CA)); assert.deepEqual([a.ready, a.write, a.y, a.years, c.write, c.ca], [true, true, 2026, [2026], false, true], r); assert.ok(a[r] && c[r], r); bad(await x.get(`r=${r}`, STAFF), 403); }
  assert.equal(good(await x.get("r=nothing")).match.gaps.length > 0, true, "an unknown part opens the first"); assert.equal(good(await x.get("r=tax&y=1999")).y, 2026); assert.ok(x.seen.every((s) => s.startsWith("GET ")), "reading writes nothing");
  for (const t of Object.keys(x.db).filter((n) => n.startsWith("ms_book")).concat("ms_book_tds", "ms_book_challans", "ms_book_years", "ms_book_parties")) x.off.add(t); for (const r of PARTS) assert.equal(good(await x.get(`r=${r}`)).ready, false, r); bad(await x.post({ action: "tax", year: 2026, tax: {} })); bad(await x.post({ action: "tick", year: 2026, k: "free", id: "x" }));
});

test("from the bills to the tax: every step worked out by hand", async () => {
  const x = open(); good(await x.type({ expect: rs(20_00_000) })); const t = await x.sheet("tax");
  // 12,00,000 − 4,00,000 − 25,000 = 7,75,000 so far; 20,00,000 expected; the rent of 20,000 went out in cash.
  assert.deepEqual([x.line(t, "net"), x.line(t, "cash"), t.total], [rs(7_75_000), rs(20_000), rs(20_20_000)]);
  // 4 to 8 lakh 5%, to 12 lakh 10%, to 16 lakh 15%, to 20 lakh 20%, then 25%: 2,05,000 and 4% cess.
  assert.deepEqual([t.all, t.given, t.cut], [rs(2_13_200), rs(60_000), 0]); assert.deepEqual(t.next, { day: "2027-03-15", p: rs(1_53_200) }); const steps = t.lists.find((l) => l.k === "steps").t.rows;
  assert.deepEqual(steps.slice(0, 4).map((r) => r.c.slice(2, 5)), [[31_980, 10_000, 21_980], [95_940, 60_000, 35_940], [1_59_900, 60_000, 99_900], [2_13_200, 60_000, 1_53_200]].map((r) => r.map(rs)));
  // One percent a month on the shortfall, a part of 100 left out: 3 months, 3 months; the third runs until the last instalment.
  assert.deepEqual(steps.slice(0, 2).map((r) => r.c[5]), [rs(657), rs(1077)]);
  good(await x.type({ other: [{ k: "salary", what: "TEST Job", p: rs(3_00_000) }], cut: rs(20_000) })); const u = await x.sheet("tax"); assert.deepEqual([u.total, u.all, u.cut], [rs(23_20_000), rs(2_91_200), rs(20_000)]);
  // The old regime: 5% from 2.5 lakh, 20% from 5 lakh, 30% from 10 lakh; 1,50,000 of savings taken off.
  good(await x.type({ regime: "old", off: rs(1_50_000) })); const o = await x.sheet("tax"); assert.deepEqual([o.total, o.all, o.regime], [rs(21_70_000), Math.round((12_500 + 1_00_000 + 3_51_000) * 1.04) * 100, { neu: rs(2_91_200), old: Math.round(4_63_500 * 1.04) * 100 }]);
  // By the presumptive scheme: 6% of 10,00,000 and 8% of 2,00,000.
  good(await x.type({ regime: "", off: 0, other: [], cut: 0, presume: true, expect: null })); const p = await x.sheet("tax"), i = await x.sheet("itr"); assert.equal(p.alt.presume, false); assert.equal(i.form, "ITR-4"); assert.equal(i.tables[0].key, "itr4"); assert.deepEqual(i.tables[0].rows.slice(0, 7).map((r) => r.c[2]), [12_00_000, 10_00_000, 2_00_000, 0, 60_000, 16_000, 76_000].map(rs));
});

test("what is typed: by the owner or the CA, kept with its history; nonsense is refused, and nothing is written twice", async () => {
  const x = open(), said = () => x.db.ms_book_years.find((r) => r.year === 2026)?.data.tax;
  good(await x.type({ loss: rs(40_000), adj: [{ what: "TEST home expense", p: rs(7_000) }] }, CA)); assert.equal(said().loss, rs(40_000)); bad(await x.post({ action: "tax", year: 2026, tax: { loss: 5 } }, STAFF), 403);
  bad(await x.type({ filed: "2026-12-01" }), 409, /after 31 March/); bad(await x.type({ paid: [{ day: "2027-02-01", p: rs(5) }] }), 409, /future/); bad(await x.type({ loss: 1 }, OWNER, 2024), 409, /year/); bad(await x.post({ action: "tax", year: 2027, tax: {} }), 409, /year/); bad(await x.post({ action: "junk" })); assert.equal(said().loss, rs(40_000));
  const n = x.db.ms_book_trace.length; good(await x.type({})); assert.equal(x.db.ms_book_trace.length, n, "the same again leaves nothing behind"); const h = good(await x.get("tab=history", OWNER, RC)).history.find((r) => r.what === "tax"), s = RX.traceSay(h); assert.equal(h.by ?? h.by_name, "TEST Accountant"); assert.equal(s.title.en, "Income tax details of 2026-27 changed"); assert.equal(s.more.en, "Loss brought forward · Added or taken off");
  // The other things kept for the year stay.
  x.db.ms_book_years.find((r) => r.year === 2026).data.turn = 77; good(await x.type({ loss: 0 })); assert.equal(x.db.ms_book_years.find((r) => r.year === 2026).data.turn, 77);
});

test("ticks: a cash payment the CA lets pass, and tax that belongs to the year before", async () => {
  const x = open(); good(await x.type({ expect: rs(20_00_000) })); const t = await x.sheet("tax"), rent = (s) => s.cash.find((c) => !c.guess), key = rent(t).key; assert.deepEqual([t.cash.map((c) => c.guess), rent(t).free, t.paid.length], [[false, true], false, 2], "how the supplier was paid is not written: shown at the end, not counted");
  const old = good(await x.get("r=ask")).ask.t; good(await x.post({ action: "tick", year: 2026, k: "free", id: key, on: true }, CA)); const u = await x.sheet("tax"); assert.deepEqual([u.total, u.all, rent(u).free], [rs(20_00_000), rs(2_08_000), true]);
  // A page that was open before the tick does not take it back.
  good(await x.post({ action: "tax", year: 2026, tax: { ...old, expect: rs(21_00_000) } })); assert.equal(rent(await x.sheet("tax")).free, true); good(await x.post({ action: "tick", year: 2026, k: "free", id: key, on: false })); assert.equal((await x.sheet("tax")).total, rs(21_20_000));
  const first = u.paid.find((p) => p.day === "2026-04-10"); assert.deepEqual([first.mine, first.old, first.fixed], [true, false, false]); good(await x.post({ action: "tick", year: 2026, k: "before", id: first.id, on: true })); const v = await x.sheet("tax"); assert.equal(v.given, rs(50_000)); assert.deepEqual(v.paid.map((p) => p.old), [true, false]);
  bad(await x.post({ action: "tick", year: 2026, k: "before", id: "" })); bad(await x.post({ action: "tick", year: 2026, k: "loss", id: "x" })); const h = good(await x.get("tab=history", OWNER, RC)).history.filter((r) => r.what === "tax").map((r) => RX.traceSay(r).title.en); assert.ok(h.some((s) => /Cash payment of 2026-05-05 let pass/.test(s)) && h.some((s) => /not let pass any more/.test(s)) && h.some((s) => /counted for the year before 2026-27/.test(s)), h.join(" | "));
});

test("a small supplier who waits too long: on the income, in the balance sheet and in the audit sheet", async () => {
  const x = open(), s = good(await x.get("", OWNER, RD)).suppliers[0]; assert.equal(s.paise, rs(1_00_000)); const was = (await x.sheet("tax")).total, bs = async () => good(await x.get("r=bs", OWNER, RS)).final.bs.find((r) => r.at === "msme")?.now ?? 0; assert.equal(await bs(), 0);
  good(await x.post({ action: "days", party: s.party, name: s.name.en, days: 0, msme: "small", udyam: "UDYAM-DL-00-0000001" }, OWNER, RD)); const t = await x.sheet("tax"); assert.equal(x.line(t, "small"), rs(1_00_000)); assert.ok(t.total > was); assert.equal(await bs(), rs(1_00_000)); const row = t.lists.find((l) => l.k === "small").t.rows[0]; assert.deepEqual([row.c[1], row.c[3], row.c[4]], ["B1", "2026-05-17", rs(1_00_000)]); assert.match(row.href, /entry\?id=purchase%3A/);
  const a = await x.sheet("audit"); assert.equal(a.clauses.find((c) => c.k === "small").p, rs(1_00_000)); assert.equal(a.need.need, "no"); assert.ok(a.clauses.some((c) => c.state === "ask"));
});

test("the files say what the page says", async () => {
  const x = open(); good(await x.type({ expect: rs(20_00_000) })); const NAMES = { match: "What does not agree", tax: "Income tax", itr: "Figures for the return", audit: "Tax audit data sheet" };
  for (const [what, name] of Object.entries(NAMES)) for (const who of [OWNER, CA]) { const e = await x.file(`what=${what}&y=2026&f=xlsx`, who); assert.equal(e.status, 200, what); assert.equal(e.name, `TEST Small Shop - ${name} 2026-27.xlsx`); const s = SR.readSheetFile(e.data); assert.ok(s.ok && s.sheets[0].rows.length > 5, what); const p = await x.file(`what=${what}&y=2026&f=pdf`, who); assert.equal(p.status, 200); const doc = globalThis.pdfStand.docs.at(-1).html; assert.ok(!/undefined|NaN|\[object/.test(doc), what); assert.ok(doc.includes("TEST Small Shop")); }
  const rows = SR.readSheetFile((await x.file("what=tax&y=2026&f=xlsx")).data).sheets[0].rows.map((r) => r.map(String)); assert.ok(rows.some((r) => r.includes("2020000")) && rows.some((r) => r.includes("213200")), "income and tax stand in the file"); assert.equal((await x.file("what=tax&y=2026&f=xlsx", STAFF)).status, 403);
});

test("a whole shop with GST, a 2B file and a bank: the differences are named and lead to their place", async () => {
  mock.timers.tick(70_000); // the shop's settings are kept for a minute
  const ms = { ...MS, gstOn: true, gstin: "07TESTZ0009Z1Z" + G.gstinEnd("07TESTZ0009Z1Z"), shopName: "TEST Mobile House" }, made = shopRows(makeShop({ M, G }, 5, { to: TODAY }), OWNER, ms), x = open(made.rows, ms), m = await x.sheet("match"), ids = m.gaps.map((g) => g.id); assert.ok(!ids.some((i) => ["sales", "tax", "credit"].includes(i)), ids.join()); assert.ok(ids.includes("no2b") && ids.includes("unfiled"), ids.join()); assert.ok(ids.some((i) => i.startsWith("nofile:")));
  // One month's file with one of its bills, and one that nobody entered.
  const mine = made.rows.ms_purchases.filter((p) => p.gst?.kind === "tax" && G.okGstin(p.supplier_gstin) && (p.bill_date || p.created_at).startsWith("2026-08")), k = mine[0], sum = G.gstSums(k.gst), doc = (o) => ({ kind: "inv", gstin: k.supplier_gstin, name: k.supplier_name, no: k.bill_no, day: k.bill_date || "2026-08-05", pos: "07", value: k.total_paise, cess: 0, rcm: false, itc: true, amend: false, taxable: sum.taxable, igst: sum.igst, cgst: sum.cgst, sgst: sum.sgst, rates: [], ...o });
  assert.ok(mine.length > 1); x.put("ms_gst_months", [{ owner_id: OWNER, month: "2026-08", docs: [doc({}), doc({ no: "X/77", name: "TEST Stranger", taxable: 1_00_000, igst: 0, cgst: 9_000, sgst: 9_000 })], file: "2B.json", basis: "2b", opening: null }]); const n = await x.sheet("match"), g = (id) => n.gaps.find((y) => y.id === id); assert.equal(g("theirs").p, 18_000); assert.match(g("theirs").href, /year\?r=match&y=2026&open=theirs/); assert.ok(g("mine")); assert.equal(n.tables.gst.find((t) => t.key === "mine").rows.length, mine.length - 1); assert.ok(!g("credit"));
  // The bank says the same as the books, but for one line that nobody sorted.
  const BK = uid(11, 9); x.put("ms_bank_files", [{ id: uid(1, 8), owner_id: OWNER, account: BK, name: "TEST.xlsx", from_day: "2026-12-20", to_day: "2026-12-27", created_at: at("2026-12-28") }]); x.put("ms_bank_lines", [{ id: uid(2, 8), owner_id: OWNER, account: BK, file_id: uid(1, 8), day: "2026-12-21", seq: 0, n: 1, paise: 12_345, text: "TEST UNKNOWN", ref: "", bal_paise: 99_00_000, state: "open", money: [], data: {}, done_by_name: "", done_at: null }]);
  const b = await x.sheet("match"), open1 = b.gaps.find((y) => y.id === `open:${BK}`); assert.ok(open1, b.gaps.map((y) => y.id).join()); assert.match(open1.href, new RegExp(`books/bank\\?acc=${BK}&tab=open`)); x.off.add("ms_gst_months"); assert.ok((await x.sheet("match")).gaps.some((y) => y.id === "gstoff"));
});

test("books from before April 2025: the income tax from 2025-26 on, the comparison for every year", async () => {
  const x = open({ ms_books: [{ owner_id: OWNER, begin_day: "2024-04-01", entity: "prop", setup: { modes: {}, main: BANK, unknown: "cash" }, opening: [] }], ms_book_accounts: [{ id: BANK, owner_id: OWNER, kind: "bank", name: "TEST Bank", opening_paise: 0, data: {}, active: true, created_at: at("2024-04-01") }], ms_book_vouchers: [{ ...tax(1, "2024-06-10", 0), kind: "receipt", lines: [{ acc: `bank:${BANK}`, p: rs(12_00_000) }, { acc: "sales", p: -rs(12_00_000) }] }] }), of = async (q) => { const d = good(await x.get(q)); return [d.years, d.y]; };
  for (const r of ["tax", "itr", "audit", "ask"]) assert.deepEqual(await of(`r=${r}&y=2024`), [[2026, 2025], 2025], r); assert.deepEqual(await of("r=match&y=2024"), [[2026, 2025, 2024], 2024]); assert.deepEqual(await of("r=match"), [[2026, 2025, 2024], 2025]);
  // The values of machines on 1 April 2025 come from the last return: the app does not know what the years before gave.
  const { first, before } = good(await x.get("r=ask&y=2025")).ask; assert.deepEqual([first, before], [true, null]); assert.equal(good(await x.get("r=ask&y=2026")).ask.first, false);
  const f = await x.file("what=tax&y=2024&f=xlsx"), rows = SR.readSheetFile(f.data).sheets[0].rows.map((r) => r.map(String)); assert.equal(f.status, 200); assert.ok(rows.some((r) => r.some((c) => /income tax of 2024-25 is not worked out here/i.test(c))), "the file of an older year says so too");
});
