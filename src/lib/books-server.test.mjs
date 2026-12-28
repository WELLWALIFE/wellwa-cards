// The server part of the books (lib/books-server.ts, lib/books-money.ts, api/mobile/books/…) against a database in memory that takes its
// tables from the migrations (lib/books-db.mjs): what is read gives the same books as the papers, and every button writes once, in the one
// place where the app already keeps such a thing. Run: node --test src/lib/books-server.test.mjs
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createJiti } from "jiti";
import { standIn } from "./books-db.mjs";
import { makeShop, shopRows, uid } from "./books-sample.mjs";

const TODAY = "2026-12-28"; mock.timers.enable({ apis: ["Date"], now: Date.parse(`${TODAY}T06:00:00Z`) });
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const here = (p) => new URL(p, import.meta.url).pathname, jiti = createJiti(import.meta.url, { alias: { "@": here("../"), "server-only": here("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const M = await jiti.import("./mobile.ts"), G = await jiti.import("./gst.ts"), B = await jiti.import("./books.ts"), ST = await jiti.import("./books-stock.ts"), SV = await jiti.import("./books-server.ts"), R = await jiti.import("../app/api/mobile/books/route.ts"), RS = await jiti.import("../app/api/mobile/books/setup/route.ts"), RD = await jiti.import("../app/api/mobile/books/dues/route.ts");

const OWNER = uid(1, 9), CA = uid(2, 9), STAFF = uid(3, 9), STRANGER = uid(4, 9), NEW = uid(5, 9), MS = { ...M.DEFAULT_MS_SETUP, shopName: "TEST Mobile House", gstOn: true, stateCode: "07" };
const made = shopRows(makeShop({ M, G }, 7, { to: TODAY }), OWNER, { shopName: MS.shopName, gstOn: true, stateCode: "07" }), stock = makeShop({ M, G }, 7, { to: TODAY }).stock;
/** A shop of its own for every test. */
function open() {
  const x = standIn(); globalThis.fetch = x.fetch; for (const [t, rows] of Object.entries(made.rows)) x.put(t, rows);
  x.put("profiles", [{ id: CA, full_name: "TEST Accountant", plan: "free" }, { id: STAFF, full_name: "TEST Counter", plan: "free" }, { id: STRANGER, full_name: "TEST Stranger", plan: "free" }, { id: NEW, full_name: "TEST New Owner", plan: "pro", plan_expires_at: null, saas_expires_at: null }]);
  x.put("crm_agents", [{ id: uid(31, 9), owner_id: OWNER, agent_user_id: CA, name: "TEST Accountant", role: "manager", active: true }, { id: uid(32, 9), owner_id: OWNER, agent_user_id: STAFF, name: "TEST Counter", role: "agent", active: true }]);
  const get = (q = "", who = OWNER, r = R) => x.call(r, "GET", `?${q}`, who), post = (body, who = OWNER, r = R) => x.call(r, "POST", "", who, body), bank = `bank:${made.facts.setup.main}`;
  const close = async (acc, party) => (await get(`view=ledger&acc=${encodeURIComponent(acc)}${party ? `&party=${encodeURIComponent(party)}` : ""}`)).d.ledger.close, entry = async (id) => (await get(`view=entry&id=${encodeURIComponent(id)}`)).d.entry;
  const sound = async () => { const { b } = await SV.loadBooks(OWNER, MS, TODAY); let all = 0; for (const e of b.entries) assert.equal(B.entrySum(e), 0, e.id); for (const m of B.balancesOn(b, "2099-01-01").values()) for (const v of m.values()) all += v; assert.equal(all, 0); return b; };
  return { ...x, get, post, close, entry, sound, bank };
}
const good = (r) => { assert.equal(r.status, 200, JSON.stringify(r.d)); return r.d; }, bad = (r, status = 400) => { assert.equal(r.status, status, JSON.stringify(r.d)); assert.ok(r.d.error, "says why"); if (status !== 403) assert.ok(r.d.hi, "in both languages"); };

test("the server finds the same books in the database as the papers give", async () => {
  const x = open(), got = await SV.loadBooks(OWNER, MS, TODAY), st = ST.stockBook(stock), pure = B.buildBooks({ ...made.facts, stockAt: (d) => st.on(d).total, today: TODAY });
  assert.ok(pure.entries.length > 800); const show = (b) => b.entries.map((e) => JSON.stringify([e.id, e.day, e.at, e.lines])); assert.deepEqual(show(got.b), show(pure));
  const bal = (b) => [...B.balancesOn(b, "2099-01-01")].flatMap(([k, m]) => [...m].filter(([, v]) => v).map(([p, v]) => `${k}|${p}|${v}`)).sort(); assert.deepEqual(bal(got.b), bal(pure));
  assert.ok(!x.seen.some((s) => s.startsWith("OUTSIDE")), "nothing else is called"); assert.ok(x.seen.every((s) => s.startsWith("GET ")), "reading writes nothing"); await x.sound();
});

test("every view opens; an account that is not there says so", async () => {
  const { get } = open(); for (const q of ["", "view=home", "view=trial", "view=day&from=2026-12-01&to=2026-12-28", "view=ledger&acc=cash", "view=ledger&acc=customers", "view=fix&k=mode", "view=new"]) assert.equal(good(await get(q)).ready, true, q);
  const t = good(await get("view=trial")).trial; assert.equal(t.rows.reduce((a, r) => a + r.close, 0), 0); bad(await get("view=ledger&acc=nothing"), 404); good(await get("", OWNER, RS)); good(await get("", OWNER, RD));
});

test("an entry by hand: once however often it is tapped, both sides equal, cancelled only with a reason", async () => {
  const { post, get, close, entry, sound, bank, db } = open(), before = await close("cash"), one = { kind: "payment", day: TODAY, lines: [{ acc: "drawings", p: 50000 }, { acc: "cash", p: -50000 }], about: "TEST home", client_id: "k1" };
  const a = good(await post({ action: "entry", entry: one })), again = good(await post({ action: "entry", entry: one })); assert.equal(again.id, a.id); assert.equal(await close("cash"), before - 50000); assert.equal((await entry(a.id)).p, 50000);
  const max = Math.max(...db.ms_book_vouchers.filter((v) => v.kind === "payment").map((v) => v.number)); assert.equal(a.code, `BP/2026-27/${max}`);
  bad(await post({ action: "cancel", id: a.id.slice(8), reason: " " })); good(await post({ action: "cancel", id: a.id.slice(8), reason: "typed twice" })); assert.equal(await close("cash"), before); const gone = good(await get(`view=entry&id=${encodeURIComponent(a.id)}`)); assert.equal(gone.entry, null); assert.equal(gone.hand.cancelled, true);
  bad(await post({ action: "entry", entry: { kind: "journal", day: TODAY, lines: [{ acc: "rent", p: 100 }, { acc: "exp_pay", p: -99 }] } })); bad(await post({ action: "entry", entry: { kind: "contra", day: "2099-01-01", lines: [{ acc: "cash", p: 100 }, { acc: bank, p: -100 }] } })); bad(await post({ action: "entry", entry: { kind: "contra", day: "2026-03-31", lines: [{ acc: "cash", p: 100 }, { acc: bank, p: -100 }] } })); await sound();
});

test("an expense goes into Expenses, and its bank and its head can be put right", async () => {
  const { post, entry, sound, bank, db } = open(), r = good(await post({ action: "spend", acc: "travel", from: bank, paise: 123400, day: TODAY, note: "TEST petrol" })), rows = db.ms_expenses.filter((e) => e.note === "TEST petrol"); assert.equal(rows.length, 1); assert.equal(rows[0].amount_paise, 123400); assert.equal(rows[0].mode, "bank");
  let e = await entry(r.id); assert.deepEqual(e.lines.map((l) => [l.acc, l.p]), [["travel", 123400], [bank, -123400]]);
  good(await post({ action: "move", what: "head", id: r.id, to: "drawings" })); good(await post({ action: "move", what: "money", id: r.id, to: "cash" })); e = await entry(r.id); assert.deepEqual(e.lines.map((l) => l.acc), ["drawings", "cash"]);
  bad(await post({ action: "move", what: "money", id: r.id, to: "rent" })); bad(await post({ action: "move", what: "head", id: r.id, to: "cash" })); await sound();
});

test("an expense typed in the books is written once, however often one tap comes", async () => {
  const { post, db, bank, close } = open(), was = await close("insurance"), one = { action: "spend", acc: "insurance", from: bank, paise: 432100, day: TODAY, note: "TEST policy", client_id: "spend-1" }, mine = () => db.ms_expenses.filter((e) => e.note === "TEST policy"), lost = deaf("POST", "ms_expenses", 1, true); await post(one); lost(); assert.equal(mine().length, 1, "written, but nobody heard it");
  const a = good(await post(one)), b = good(await post(one)); assert.equal(a.id, b.id); assert.equal(mine().length, 1); assert.equal(await close("insurance"), was + 432100); good(await post({ ...one, client_id: "spend-2" })); assert.equal(mine().length, 2, "another tap is another expense");
  const old = { ...one }; delete old.client_id; good(await post(old)); good(await post(old)); assert.equal(mine().length, 4, "a page from before sends no name: as it was");
});
test("the first morning's GST could not be read: no books rather than books without it", async () => {
  const { get, put, off } = open(), month = made.facts.setup.begin.slice(0, 7); put("ms_gst_months", [{ owner_id: OWNER, month, opening: { igst: 100000_00, cgst: 0, sgst: 0 } }]); const real = globalThis.fetch, was = good(await get("view=trial"));
  globalThis.fetch = async (u, init) => (String(u).includes("/rest/v1/ms_gst_months?") ? new Response("{}", { status: 503 }) : real(u, init)); bad(await get("view=trial"), 502); globalThis.fetch = real; assert.deepEqual(good(await get("view=trial")).trial, was.trial);
  off.add("ms_gst_months"); good(await get("view=trial")); off.delete("ms_gst_months");
});
test("paying a supplier: the oldest bill first, once per tap, the rest is an advance with them", async () => {
  const { post, get, sound, bank, db } = open(), sup = async (p) => good(await get("", OWNER, RD)).suppliers.find((s) => !p || s.party === p), was = good(await get("", OWNER, RD)).suppliers.find((s) => s.open.length > 1), pay = { action: "give", party: was.party, name: was.name.en, phone: was.phone, paise: was.open[0].left + 100, day: TODAY, acc: bank, mode: "upi", ref: "UTR TEST 1", client_id: "g1" };
  assert.equal(good(await post(pay, OWNER, RD)).ids.length, 2); await post(pay, OWNER, RD); let now = await sup(was.party); assert.equal(now.paise, was.paise - pay.paise, "the same tap twice pays once"); assert.ok(!now.open.some((o) => o.id === was.open[0].id)); assert.equal(db.ms_purchases.find((p) => p.id === was.open[0].id).paid_paise, db.ms_purchases.find((p) => p.id === was.open[0].id).total_paise); await sound();
  good(await post({ ...pay, paise: now.open.reduce((a, o) => a + o.left, 0) + 77700, acc: "cash", client_id: "g2" }, OWNER, RD)); now = await sup(was.party); assert.equal(now.open.length, 0); assert.ok(now.paise < 0, "they have our advance"); await sound();
});

test("money from a customer lowers the udhaar of the app and the account in the books by the same", async () => {
  const { post, get, close, sound, bank, db } = open(), who = good(await get("view=ledger&acc=customers")).ledger.people.find((p) => p.close > 200000 && p.party.startsWith("t:")), tel = who.party.slice(2), udhaar = () => db.ms_bills.filter((b) => b.status === "open" && b.customer_phone.endsWith(tel)).reduce((a, b) => a + b.balance_paise, 0), before = udhaar(), paise = Math.min(before, 150000); assert.ok(paise > 0);
  good(await post({ action: "take", party: who.party, name: who.name.en, paise, day: TODAY, acc: bank, mode: "upi", client_id: "t1" }, OWNER, RD)); assert.equal(udhaar(), before - paise); assert.equal(await close("customers", who.party), who.close - paise); await sound();
});

/** The database gives no answer to the n-th write of a kind; before it, the write itself goes through or not. */
function deaf(method, table, nth, kept) { const real = globalThis.fetch; let n = 0; globalThis.fetch = async (u, init = {}) => { if ((init.method ?? "GET") !== method || !String(u).includes(`/rest/v1/${table}?`) || ++n !== nth) return real(u, init); if (kept) await real(u, init); return new Response("{}", { status: 503 }); }; return () => { globalThis.fetch = real; }; }

test("a supplier's payment whose answer got lost, or of which half was written: the same tap again writes only what is missing", async () => {
  const { post, close, sound, db, put } = open(), P = (n, total) => ({ id: uid(600 + n, 9), owner_id: OWNER, supplier_name: "TEST Three Bills", supplier_phone: "9100000077", bill_no: `T${n}`, bill_date: `2026-12-0${n}`, lines: [], total_paise: total, paid_paise: 0, status: "received", created_at: `2026-12-0${n}T06:00:00Z` }); put("ms_purchases", [P(1, 1000000), P(2, 50000), P(3, 800000)]);
  const mine = () => db.ms_purchases.filter((p) => p.supplier_name === "TEST Three Bills").sort((a, b) => (a.bill_no < b.bill_no ? -1 : 1)).map((p) => p.paid_paise), owe = () => close("suppliers", "t:9100000077"), papers = () => db.ms_papers.filter((p) => p.party_phone === "9100000077" && p.status !== "cancelled").reduce((a, p) => a + p.total_paise, 0), give = { action: "give", name: "TEST Three Bills", phone: "9100000077", paise: 1010000, day: TODAY, acc: "cash", client_id: "lost-1" };
  assert.equal(await owe(), -1850000); good(await post(give, OWNER, RD)); assert.deepEqual(mine(), [1000000, 10000, 0]); good(await post(give, OWNER, RD)); assert.deepEqual(mine(), [1000000, 10000, 0], "nothing is paid a second time"); bad(await post({ ...give, paise: 5000 }, OWNER, RD), 409, "another amount under the same name"); assert.equal(papers(), 1010000); assert.equal(await owe(), -840000);
  // The rest by another way of payment is another payment.
  good(await post({ ...give, paise: 40000, client_id: "lost-2" }, OWNER, RD)); assert.deepEqual(mine(), [1000000, 50000, 0]);
  put("ms_purchases", [P(4, 30000), P(5, 20000)]); const back = deaf("PATCH", "ms_purchases", 2, false), all = { ...give, paise: 870000, client_id: "half-1" }; const r = await post(all, OWNER, RD); bad(r, 409); assert.match(r.d.error, /8,000 of ₹8,700/); back(); assert.deepEqual(mine(), [1000000, 50000, 800000, 0, 0]);
  good(await post(all, OWNER, RD)); assert.deepEqual(mine(), [1000000, 50000, 800000, 30000, 20000]); assert.equal(await owe(), 20000, "what is over is an advance with them"); await sound();
});

test("a customer's payment and the TDS they kept back: the same tap again credits them once, and half of it goes on", async () => {
  const { post, close, sound, db, put } = open(), like = db.ms_bills.filter((b) => b.kind === "sale" && b.status === "open" && b.total_paise > 200000).slice(0, 3), T = like.map((b, i) => ({ ...b, id: uid(700 + i, 9), number: 90001 + i, code: `T-${i}`, client_id: null, customer_name: "TEST Udhaar", customer_phone: "9100000078", customer_gstin: "", payments: [], balance_paise: b.total_paise, created_at: `2026-12-0${i + 1}T06:00:00Z`, updated_at: `2026-12-0${i + 1}T06:00:00Z` })); assert.equal(T.length, 3); put("ms_bills", T);
  const [a, b, c] = T.map((x) => x.total_paise), left = () => db.ms_bills.filter((x) => x.customer_phone === "9100000078").sort((x, y) => (x.code < y.code ? -1 : 1)).map((x) => x.balance_paise), owe = () => close("customers", "t:9100000078"), take = { action: "take", name: "TEST Udhaar", phone: "9100000078", day: TODAY, acc: "cash", paise: a + 100, client_id: "in-1" };
  assert.equal(await owe(), a + b + c); good(await post(take, OWNER, RD)); assert.deepEqual(left(), [0, b - 100, c]); good(await post(take, OWNER, RD)); assert.deepEqual(left(), [0, b - 100, c], "credited once"); assert.equal(await owe(), b + c - 100);
  // Half of it: the second bill cannot be written just now.
  const back = deaf("PATCH", "ms_bills", 2, false), more = { ...take, paise: b + 400, tds: 700, client_id: "in-2" }, r = await post(more, OWNER, RD); bad(r, 409); back(); assert.equal(left()[1], 0); assert.ok(left()[2] > c - 1100); good(await post(more, OWNER, RD)); good(await post(more, OWNER, RD)); assert.deepEqual(left(), [0, 0, c - 1200]); assert.equal(await owe(), c - 1200); await sound();
  // The write went through and only its answer was lost: the last bill is paid and there is an advance, both once.
  const lost = deaf("PATCH", "ms_bills", 1, true), end = { ...take, paise: c - 1200 + 5000, client_id: "in-3" }; await post(end, OWNER, RD); lost(); good(await post(end, OWNER, RD)); good(await post(end, OWNER, RD)); assert.deepEqual(left(), [0, 0, 0]); assert.equal(await owe(), -5000); await sound();
});

test("a cheque with a date is money only on the day the bank passes it, and only once", async () => {
  const { post, get, close, sound, bank, db } = open(), before = await close(bank); good(await post({ action: "cheque", side: "in", name: "TEST Buyer", paise: 90000, day: "2026-12-20", no: "000123", bank: "TEST Bank" }, OWNER, RD)); const c = good(await get("", OWNER, RD)).cheques[0]; assert.equal(c.state, "waiting"); assert.equal(await close(bank), before);
  good(await post({ action: "chequeDone", id: c.id, state: "cleared", day: TODAY }, OWNER, RD)); assert.equal(await close(bank), before + 90000); bad(await post({ action: "chequeDone", id: c.id, state: "cleared", day: TODAY }, OWNER, RD)); assert.equal(await close(bank), before + 90000);
  good(await post({ action: "cheque", side: "out", name: "TEST Landlord", acc: "rent", paise: 1500000, day: "2026-12-20", no: "77" }, OWNER, RD)); const rent = good(await get("", OWNER, RD)).cheques[0]; good(await post({ action: "chequeDone", id: rent.id, state: "cleared", day: TODAY }, OWNER, RD)); assert.equal(db.ms_expenses.filter((e) => e.note.startsWith("TEST Landlord")).length, 1);
  good(await post({ action: "cheque", side: "in", name: "TEST Buyer", paise: 5000, day: "2026-12-21" }, OWNER, RD)); const b = good(await get("", OWNER, RD)).cheques[0], still = await close(bank); good(await post({ action: "chequeDone", id: b.id, state: "bounced", day: TODAY }, OWNER, RD)); assert.equal(await close(bank), still); await sound();
});

test("settings: bank accounts, the first day, days of credit", async () => {
  const { post, get, sound } = open(), d = good(await get("", OWNER, RS)), r = good(await post({ action: "one", one: { kind: "bank", name: "TEST Bank 3", opening: 500000, data: { bank: "SBI", last: "1234" } } }, OWNER, RS)); bad(await post({ action: "one", one: { kind: "bank", name: "test bank 3", opening: 0, data: {} } }, OWNER, RS));
  good(await post({ action: "off", id: r.id }, OWNER, RS)); bad(await post({ action: "off", id: made.facts.setup.main }, OWNER, RS)); good(await post({ action: "begin", begin: "2026-04-01", entity: "prop", opening: [{ acc: "cash", p: 777700 }], prefs: d.prefs }, OWNER, RS)); assert.deepEqual(good(await get("", OWNER, RS)).opening.map((l) => [l.acc, l.p]), [["cash", 777700]]);
  const s = good(await get("", OWNER, RD)).suppliers[0]; good(await post({ action: "days", party: s.party, name: s.name.en, days: 30 }, OWNER, RD)); assert.equal(good(await get("", OWNER, RD)).marks[s.party].days, 30);
  // A micro enterprise by law: 15 days without an agreement, at most 45 with one; saving only the days leaves the mark alone.
  const last = async () => good(await get("", OWNER, RD)).suppliers.find((x) => x.party === s.party), gap = (x) => (Date.parse(x.last) - Date.parse(x.since)) / 86_400_000; assert.equal(gap(await last()), 30); good(await post({ action: "days", party: s.party, name: s.name.en, days: 90, msme: "micro", udyam: "udyam-dl-00-0000001", trader: true }, OWNER, RD)); assert.equal(gap(await last()), 45);
  good(await post({ action: "days", party: s.party, name: s.name.en, days: 0 }, OWNER, RD)); assert.equal(gap(await last()), 15); assert.deepEqual(good(await get("", OWNER, RD)).marks[s.party], { kind: "micro", no: "UDYAM-DL-00-0000001", trader: true, days: 0 }); await sound();
});

test("who may look, who may write", async () => {
  const { get, post } = open(), as = `as=${OWNER}`; good(await get(as, CA)); for (const r of [R, RS, RD]) { bad(await get(as, STAFF, r), 403); bad(await post({ as: OWNER, action: "entry", entry: {} }, STAFF, r), 403); bad(await get(as, STRANGER, r), 403); }
  assert.equal((await get("", "")).status, 401);
});

test("a new shop opens quietly with nothing in it, and its first bank account is the main one", async () => {
  const { get, post } = open(), h = good(await get("", NEW)); assert.equal(h.saved, false); assert.equal(h.home.net, 0); assert.deepEqual(h.home.fix, []); good(await get("", NEW, RD)); const r = good(await post({ action: "one", one: { kind: "bank", name: "TEST First bank", opening: 100000, data: {} } }, NEW, RS)); assert.equal(good(await get("", NEW, RS)).prefs.main, r.id);
});

test("before the migration has run the pages open quietly, and saving says why it cannot", async () => {
  const { get, post, off } = open(); for (const t of ["ms_books", "ms_book_accounts", "ms_book_vouchers", "ms_book_moves", "ms_book_parties", "ms_book_cheques", "ms_book_years"]) off.add(t);
  for (const r of [R, RS, RD]) { const a = await get("", OWNER, r); assert.equal(a.status, 200); assert.equal(a.d.ready, false); bad(await post({ action: "entry", entry: {}, one: {}, name: "x", paise: 100, day: TODAY }, OWNER, r), 409); }
});
