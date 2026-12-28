// Run: node --test src/lib/shop-pay-server.test.mjs
// "Pay online" in a website's cart, from the visitor's tap to the row in the shop's customers, through the real routes. The database and
// Razorpay are stand-ins: the database knows the filters of PostgREST and the locks of migration 0146, Razorpay the rules of its public
// documentation for payment links. Nothing leaves this computer, no money moves, and every name, number and key is made up.
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { createJiti } from "jiti";
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "http://db.test", SUPABASE_SERVICE_ROLE_KEY: "test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", NEXT_PUBLIC_SITE_URL: "https://site.test", SHOP_PAY_WAIT_MS: "5" });
const MIN = 60_000, HOUR = 60 * MIN, START = Date.parse("2026-12-28T10:00:00Z"), clone = structuredClone;

/* ---------------- the database ---------------- */

const SQL = fs.readFileSync(new URL("../../supabase/migrations/0146_shop_orders.sql", import.meta.url), "utf8");
const COLS = [...SQL.split("create table if not exists public.shop_orders (")[1].split("\n);")[0].matchAll(/^ {2}([a-z0-9_]+) +(uuid|text|jsonb|bigint|boolean|timestamptz)/gm)].map((m) => m[1]);
const BLANK = { status: "open", name: "", phone: "", address: "", note: "", lang: "hi", test: false, link_id: "", link_url: "", link_until: null, payment_id: "", paid_paise: 0, method: "", paid_at: null, told_at: null, recorded_at: null, lead_id: null, check_at: null, card_id: null };
let db, seq, down, before146, asked;
/** Tables that take the question and never answer. */
const hangs = new Set();
/** Times come back the way the database writes them ("+00:00"), so that a "+" lost in an address would be seen. */
const kept = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" && /^\d{4}-\d\d-\d\dT.*Z$/.test(v) ? v.replace("Z", "+00:00") : v]));
const isTime = (v) => /^\d{4}-\d\d-\d\dT/.test(v), cmp = (a, b) => (isTime(a) && isTime(b) ? Date.parse(a) - Date.parse(b) : typeof a === "number" || /^-?\d+$/.test(a) ? Number(a) - Number(b) : String(a).localeCompare(String(b)));
/** "a","b \"c\"" → [a, b "c"] */
const names = (s) => [...s.matchAll(/"((?:[^"\\]|\\.)*)"|([^,]+)/g)].map((m) => (m[1] !== undefined ? m[1].replace(/\\(.)/g, "$1") : m[2]));
function holds(v, e) {
  if (e.startsWith("not.")) return !holds(v, e.slice(4));
  const i = e.indexOf("."), op = e.slice(0, i), arg = e.slice(i + 1);
  if (op === "is") return arg === "null" ? v === null || v === undefined : v === (arg === "true");
  if (v === null || v === undefined) return false;
  if (op === "in") return names(arg.slice(1, -1)).includes(String(v));
  if (op === "cs") return JSON.parse(arg).every((want) => v.some((x) => Object.entries(want).every(([k, y]) => x[k] === y)));
  if (op === "like") return new RegExp(`^${arg.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^]*")}$`).test(String(v));
  const c = cmp(v, arg), all = { eq: c === 0, neq: c !== 0, lt: c < 0, lte: c <= 0, gt: c > 0, gte: c >= 0 };
  assert.ok(op in all, e); return all[op];
}
function rest(u, method, init) {
  const t = u.pathname.split("/").pop(), prefer = new Headers(init.headers).get("prefer") ?? "", body = init.body ? JSON.parse(init.body) : null, q = u.searchParams, out = (s, b) => new Response(b === null ? null : JSON.stringify(b), { status: s });
  asked.push(`${method} ${t}`);
  if (hangs.has(t)) return new Promise(() => undefined);
  if (down.has(t)) return out(503, { message: "busy" });
  if (before146 && (t === "shop_orders" || /cart_pay/.test(u.search + (init.body ?? "")))) return t === "shop_orders" ? out(404, { message: "no such table" }) : out(400, { message: "column cards.cart_pay does not exist" });
  const rows = (db[t] ??= []);
  if (t === "shop_orders") for (const k of [...Object.keys(body ?? {}), ...(q.get("select") ?? "").split(",").filter(Boolean), ...[...q.keys()].filter((k) => !["select", "order", "limit"].includes(k))]) assert.ok(COLS.includes(k), `shop_orders.${k} is not in the migration`);
  let hit = rows.filter((r) => [...q].every(([k, e]) => ["select", "order", "limit", "offset", "on_conflict"].includes(k) || holds(r[k], e)));
  const locked = (r) => t === "shop_orders" && rows.some((o) => o !== r && ((r.status === "open" && o.status === "open" && o.cart_key === r.cart_key) || (r.link_id && o.link_id === r.link_id) || (r.payment_id && o.payment_id === r.payment_id)));
  if (method === "GET") {
    const [by, way] = (q.get("order") ?? "").split(",")[0].split(".");
    if (by) hit = [...hit].sort((a, b) => (way === "desc" ? -1 : 1) * cmp(a[by], b[by]));
    if (q.get("select")?.includes("links:data->links")) hit = hit.map((r) => ({ ...r, links: r.data.links }));
    return out(200, clone(hit.slice(0, Number(q.get("limit") ?? 1e9))));
  }
  if (method === "POST") {
    const row = kept({ id: `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`, created_at: new Date().toISOString(), ...(t === "shop_orders" ? BLANK : {}), ...body });
    const same = rows.find((r) => (t === "owner_prefs" ? r.owner_id === row.owner_id : r.id === row.id));
    if (same && prefer.includes("merge-duplicates")) { Object.assign(same, row); return out(201, null); }
    if (same && prefer.includes("ignore-duplicates")) return out(201, null);
    if (same || locked(row)) return out(409, { code: "23505" });
    if (t === "shop_orders") assert.ok(row.total_paise >= 100 && Number.isInteger(row.total_paise));
    rows.push(row); return out(201, prefer.includes("representation") ? [clone(row)] : null);
  }
  for (const r of hit) { const was = clone(r); Object.assign(r, kept(clone(body))); if (locked(r)) { Object.assign(r, was); return out(409, { code: "23505" }); } }
  return out(200, prefer.includes("representation") ? clone(hit) : null);
}

/* ---------------- Razorpay ---------------- */

const KEY = "rzp_live_AshaSweets01", SECRET = "madeup-secret-0001", KEY2 = "rzp_live_AshaSweets02", KEY3 = "rzp_test_AshaSweets03", OTHER = "rzp_live_SecondAccount";
/** Which account a key belongs to: a new key of the same account knows the pages of the old one. */
const ACCOUNT = { [KEY]: "asha", [KEY2]: "asha", [KEY3]: "asha-test", [OTHER]: "second" };
let rzp;
const links = () => [...rzp.pages.values()];
async function razorpay(u, method, init) {
  const [key, secret] = Buffer.from(init.headers.authorization.slice(6), "base64").toString().split(":"), path = u.pathname.replace("/v1", ""), body = init.body ? JSON.parse(init.body) : null;
  const out = (s, b) => new Response(JSON.stringify(b), { status: s }), no = (d) => out(400, { error: { code: "BAD_REQUEST_ERROR", description: d } });
  rzp.calls.push(`${method} ${path.replace(/plink_\w+/, ":id")}`);
  if (rzp.silent) throw new Error("socket hang up");
  if (!ACCOUNT[key] || secret !== SECRET || rzp.off.has(key)) return out(401, { error: { description: "Authentication failed" } });
  const account = ACCOUNT[key], view = (l) => { const { account: _a, callback_url: _c, ...x } = l; void _a; void _c; return clone({ ...x, status: l.status === "created" && Date.now() > l.expire_by * 1000 ? "expired" : l.status, payments: l.payments.length ? l.payments : null }); };
  if (path === "/payment_links" && method === "GET") return out(200, { payment_links: links().filter((l) => l.account === account && (!u.searchParams.get("reference_id") || l.reference_id === u.searchParams.get("reference_id"))).map(view) });
  if (path === "/payment_links") {
    // The rules of the documentation.
    assert.ok(Number.isInteger(body.amount) && body.amount >= 100); assert.equal(body.currency, "INR"); assert.equal(body.accept_partial, false); assert.equal(body.callback_method, "get");
    assert.ok(body.reference_id.length <= 40 && body.description.length <= 2048); if (body.notes.order_id) assert.ok(body.expire_by * 1000 >= Date.now() + 15 * MIN); assert.deepEqual(body.notify, { sms: false, email: false });
    // The names its list of customers takes, the length of a number; and `strict`: no sign but the plain ones anywhere.
    if (body.customer?.name !== undefined && (/\p{M}/u.test(body.customer.name) || body.customer.name.length < 3)) return no("The name format is invalid.");
    if (body.customer?.contact !== undefined && !/^\+\d{7,13}$/.test(body.customer.contact)) return no("contact: the length must be between 8 and 14.");
    assert.ok(!/[\u{10000}-\u{10FFFF}\p{Cs}]/u.test(body.description)); if (rzp.strict && /[^\x20-\x7e]/.test(body.description)) return no("The description contains invalid characters.");
    assert.ok(Object.values(body.notes).every((v) => typeof v === "string" && v.length <= 255));
    if (links().some((l) => l.reference_id === body.reference_id)) return no("payment link creation with reference ID already attempted");
    const n = rzp.pages.size + 1, l = { id: `plink_MadeUp${String(n).padStart(8, "0")}`, short_url: `https://rzp.test/l/${n}`, status: "created", amount: body.amount, amount_paid: 0, reference_id: body.reference_id, expire_by: body.expire_by, notes: body.notes, payments: [], account, callback_url: body.callback_url, description: body.description, customer: body.customer };
    rzp.pages.set(l.id, l);
    if (rzp.slow) await new Promise((r) => setTimeout(r, rzp.slow));
    if (rzp.lose) { rzp.lose = false; throw new Error("socket hang up"); }
    return out(200, view(l));
  }
  const l = rzp.pages.get(/plink_\w+/.exec(path)?.[0]);
  if (!l || l.account !== account) return no("The id provided does not exist");
  if (path.endsWith("/cancel")) { const s = view(l).status; if (s !== "created") return no(s === "paid" ? "cannot cancel or expire an already paid link" : "cannot cancel or expire an expired link"); l.status = "cancelled"; return out(200, view(l)); }
  return out(200, view(l));
}
/** The visitor pays on the page; answers with the address Razorpay sends them back to. */
function pays(l, secret = SECRET) {
  l.payments.push({ payment_id: `pay_MadeUp${crypto.randomBytes(4).toString("hex")}`, plink_id: l.id, amount: l.amount, method: "upi", status: "captured", created_at: Math.floor(Date.now() / 1000) });
  Object.assign(l, { status: "paid", amount_paid: l.amount });
  return backTo(l, l.payments.at(-1).payment_id, secret);
}
const backTo = (l, payment, secret = SECRET, status = "paid") => `${l.callback_url}&razorpay_payment_id=${payment}&razorpay_payment_link_id=${l.id}&razorpay_payment_link_reference_id=${l.reference_id}&razorpay_payment_link_status=${status}&razorpay_signature=${crypto.createHmac("sha256", secret).update([l.id, l.reference_id, status, payment].join("|")).digest("hex")}`;

/* ---------------- the shop ---------------- */

const id = (c) => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`, ME = id("a"), CARD = id("c"), STRANGER = id("e"), THEIRS = id("f");
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), method = init.method ?? "GET";
  if (u.host === "api.razorpay.com") return razorpay(u, method, init);
  assert.equal(u.host, "db.test", String(url));
  if (u.pathname === "/auth/v1/user") { const who = { me: ME, stranger: STRANGER }[String(init.headers.Authorization).replace("Bearer ", "")]; return new Response(JSON.stringify(who ? { id: who } : {}), { status: who ? 200 : 401 }); }
  return u.pathname.startsWith("/rest/v1/rpc/") ? new Response("null", { status: 200 }) : rest(u, method, init);
};
mock.timers.enable({ apis: ["Date"], now: START });
const alias = { "@": new URL("..", import.meta.url).pathname.replace(/\/$/, ""), "server-only": new URL("../../../../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname };
try { fs.accessSync(alias["server-only"]); } catch { alias["server-only"] = new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname; }
const jiti = createJiti(import.meta.url, { jsx: true, alias });
const S = await jiti.import("./shop-pay-server.ts"), M = await jiti.import("./merchant-pay.ts"), PAY = await jiti.import("../app/api/shop/pay/route.ts"), PAID = await jiti.import("../app/api/shop/paid/route.ts"), ORDER = await jiti.import("../app/api/shop/order/route.ts"), SET = await jiti.import("../app/api/mobile/online-pay/route.ts");
const { specFromSeed } = await jiti.import("./site-advanced-archetypes.ts");

const product = (name, price, more = {}) => ({ name, desc: "", price, features: [], specs: [], ...more });
const cardData = (username, more = {}) => {
  const c = { id: "draft", username, name: "Asha", company: "Asha Sweets", lead: "business", language: "hi", links: [{ id: "l1", type: "whatsapp", label: "WhatsApp", value: "+91 98765 43210" }],
    site: { enabled: true, modules: { cart: { on: true } } }, pages: [{ id: "p1", slug: "home", label: "Home", blocks: [{ id: "b1", kind: "product", title: "Products", items: [product("Kaju Katli", "₹1,099 / kg"), product("Laddu", "₹549.50"), product("Party order", "Price on request"), product("Barfi", "₹400", { badge: "Sold out" })] }] }], ...more };
  return { ...c, site: { ...c.site, advanced: specFromSeed(c) } };
};
async function fresh({ on = true, keys = KEY } = {}) {
  mock.timers.setTime(Math.max(START, Date.now()) + 48 * HOUR);      // a new day: what an earlier test counted (tries, the job's clock) is over
  seq = 0; hangs.clear(); down = new Set(); before146 = false; asked = []; rzp = { pages: new Map(), calls: [], silent: false, lose: false, slow: 0, strict: false, off: new Set() };
  db = { profiles: [{ id: ME, plan: "pro", plan_expires_at: null, full_name: "Asha" }, { id: STRANGER, plan: "pro", plan_expires_at: null, full_name: "Someone" }], shop_orders: [], leads: [], lead_events: [], notification_log: [], owner_prefs: [],
    cards: [{ id: CARD, owner_id: ME, username: "asha-sweets", active: true, site_paused: false, cart_pay: on, created_at: "2026-01-01T00:00:00+00:00", data: cardData("asha-sweets") }, { id: THEIRS, owner_id: STRANGER, username: "someone", active: true, cart_pay: false, created_at: "2026-01-01T00:00:00+00:00", data: cardData("someone") }] };
  if (keys) assert.deepEqual(await M.saveMerchantKeys(ME, keys, SECRET), { ok: true });
  asked = []; rzp.calls = []; delete globalThis.__shopOrders?.x; Object.assign(globalThis.__shopOrders, { due: Infinity, read: Date.now(), busy: false });
}
let ip = 0;
const KATLI = [{ name: "Kaju Katli", qty: 2, price: "₹1,099 / kg" }], key = (n = 1) => `${String(n).padStart(8, "0")}-0000-4000-8000-000000000000`;
async function press(more = {}, headers = {}) {
  const r = await PAY.POST(new Request("https://site.test/api/shop/pay", { method: "POST", headers: { origin: "https://site.test", "content-type": "application/json", "x-forwarded-for": `10.0.${++ip >> 8}.${ip & 255}`, ...headers }, body: JSON.stringify({ username: "asha-sweets", key: key(), lines: KATLI, name: "Ravi", phone: "98111 22333", address: "Dharuhera", note: "", hi: false, again: false, ...more }) }));
  return { status: r.status, ...(await r.json()) };
}
const comesBack = async (address) => { const r = await PAID.GET(new Request(address)); assert.equal(r.status, 303); return r.headers.get("location"); };
const state = async (o) => (await PAY.GET(new Request(`https://site.test/api/shop/pay?id=${o.id}&t=${o.t}`, { headers: { "x-forwarded-for": `10.1.0.${++ip & 255}` } }))).json();
const minute = (min = 0) => { mock.timers.tick(min * MIN); return S.ordersDue(); };
const told = () => db.notification_log.filter((n) => String(n.ref ?? "").startsWith("shop-order:")).length;
const receipt = (o) => `https://site.test/wo/${o.id}?t=${o.t}`;

/* ---------------- the way that goes right ---------------- */

test("the amount asked from Razorpay is worked out here, from the shop's own prices", async () => {
  await fresh();
  const r = await press({ lines: [...KATLI, { name: "Laddu", qty: 3, price: "₹549.50" }], total: 1, amount: 100, total_paise: 100, discount: "99%", coupon: "FREE", currency: "USD" });
  assert.equal(r.status, 200); assert.equal(r.url, "https://rzp.test/l/1"); assert.equal(r.paid, false);
  const [l] = links(), [o] = db.shop_orders;
  assert.equal(l.amount, 2 * 109900 + 3 * 54950); assert.equal(o.total_paise, l.amount);
  assert.deepEqual(o.lines, [{ name: "Kaju Katli", qty: 2, price: "₹1,099 / kg", paise: 219800 }, { name: "Laddu", qty: 3, price: "₹549.50", paise: 164850 }]);
  assert.deepEqual([o.status, o.owner_id, o.card_id, o.shop, o.phone, o.link_id, o.test], ["open", ME, CARD, "Asha Sweets", "+919811122333", l.id, false]);
  assert.equal(l.notes.order_id, o.id); assert.match(l.description, /^W-[2-9A-Z]{6} · Asha Sweets: 2 × Kaju Katli, 3 × Laddu$/);
  assert.equal(db.leads.length, 0, "nothing is in the shop's list before the money is there");
});

test("a price changed in the browser: nothing is made, the visitor sees the real one and presses again", async () => {
  await fresh();
  for (const price of ["₹1", "₹1,099 / piece", "", "₹-5"]) {
    const r = await press({ lines: [{ name: "Kaju Katli", qty: 2, price }] });
    assert.deepEqual([r.status, r.code, r.prices], [409, "changed", [{ name: "Kaju Katli", price: "₹1,099 / kg" }]], price);
    assert.match(r.error, /Kaju Katli.*₹1,099/);
  }
  assert.equal(links().length, 0); assert.equal(db.shop_orders.length, 0);
  // The shop itself changes the price while the visitor looks at the old page.
  db.cards[0].data.pages[0].blocks[0].items[0].price = "₹1,199 / kg";
  assert.equal((await press()).code, "changed");
  assert.equal((await press({ lines: [{ name: "Kaju Katli", qty: 2, price: "₹1,199 / kg" }] })).status, 200);
  assert.equal(links()[0].amount, 239800);
});

test("paid: one row in the shop's customers with the payment's id, the owner told, a receipt that opens again", async () => {
  await fresh();
  const o = await press({ note: "शाम को", hi: true }), [l] = links();
  assert.equal(await comesBack(pays(l)), receipt(o));
  const [lead] = db.leads, [row] = db.shop_orders, pay = l.payments[0].payment_id;
  assert.equal(db.leads.length, 1);
  assert.deepEqual([lead.owner_id, lead.card_id, lead.name, lead.phone, lead.source, lead.src, lead.tags, lead.value_paise, lead.address], [ME, CARD, "Ravi", "+919811122333", "form", "website-order", ["order", "paid-online"], 219800, "Dharuhera"]);
  assert.match(lead.message, new RegExp(`^PAID ONLINE: पैसा आ गया ₹2,198 · ${o.code} · Razorpay ${pay}\\n`)); assert.match(lead.message, /1\. Kaju Katli × 2 — ₹1,099 \/ kg = ₹2,198/); assert.match(lead.message, /नोट: शाम को/);
  assert.deepEqual([row.status, row.payment_id, row.paid_paise, row.method, row.lead_id, row.check_at], ["paid", pay, 219800, "upi", lead.id, null]); assert.ok(row.recorded_at);
  assert.equal(told(), 1);
  // The whole order once more as a line of its own in the customer's Activity: who, where and what, and that it is paid.
  const [line] = db.lead_events; assert.equal(db.lead_events.length, 1); assert.deepEqual([line.owner_id, line.lead_id, line.kind], [ME, lead.id, "order"]); assert.equal(line.text, lead.message); assert.match(line.text, /\nनाम: Ravi\nपता: Dharuhera\nनोट: शाम को\n/);
  for (let i = 0; i < 3; i += 1) assert.deepEqual(await state(o), { state: "paid", code: o.code, total: "₹2,198", receipt: receipt(o) });
  mock.timers.tick(300 * 24 * HOUR);
  assert.equal((await state(o)).state, "paid", "and next year too");
  assert.equal((await state({ id: o.id, t: "0".repeat(24) })).error, "Order not found.");
  // The same cart pressed once more: its receipt, no second page.
  const again = await press(); assert.deepEqual([again.paid, again.url], [true, receipt(o)]); assert.equal(links().length, 1);
});

/* ---------------- reported twice, and from every side ---------------- */

test("a payment that is reported many times at once is written down once and told once", async () => {
  await fresh();
  const o = await press(), [l] = links(), back = pays(l);
  Object.assign(globalThis.__shopOrders, { due: 0 }); mock.timers.tick(3 * MIN);
  await Promise.all([comesBack(back), comesBack(back), state(o), comesBack(back), S.ordersDue(), state(o)]);
  await comesBack(back); await minute(5); await minute(60);
  assert.deepEqual([db.leads.length, told(), db.shop_orders.length, db.lead_events.length], [1, 1, 1, 1]);
  assert.equal(db.leads[0].message.split("PAID ONLINE").length, 2);
});

test("two orders of one number found paid in the same minute, by phones that were closed: one customer, both orders whole", async () => {
  for (const known of [false, true]) {
    await fresh();
    if (known) db.leads.push({ id: id("9"), owner_id: ME, card_id: CARD, phone: "+919811122333", name: "Ravi ji", message: "Asked about a wedding", tags: [], value_paise: 0, unread: 0, created_at: "2026-05-01T00:00:00+00:00" });
    const a = await press(), b = await press({ key: key(2), lines: [{ name: "Laddu", qty: 3, price: "₹549.50" }] });
    for (const l of links()) pays(l);
    await minute(3); await minute(3);
    assert.equal(db.leads.length, 1); assert.deepEqual([told(), db.lead_events.length], [2, 2]);
    for (const o of [a, b]) { assert.ok(db.leads[0].message.includes(o.code), "in the customer's row"); assert.equal(db.lead_events.filter((e) => e.text.includes(o.code) && e.lead_id === db.leads[0].id).length, 1, "and a line of its own"); }
  }
});

test("a customer the shop already has gets the paid order in the same row; a later order over WhatsApp is not marked paid", async () => {
  await fresh();
  db.leads.push({ id: id("9"), owner_id: ME, card_id: CARD, phone: "09811122333", name: "Ravi ji", message: "Asked about a wedding", tags: ["vip"], value_paise: 0, unread: 0, created_at: "2026-05-01T00:00:00+00:00" });
  const o = await press(), [l] = links();
  await comesBack(pays(l)); await comesBack(backTo(l, l.payments[0].payment_id));
  assert.equal(db.leads.length, 1);
  assert.deepEqual([db.leads[0].tags, db.leads[0].value_paise, db.leads[0].unread, db.shop_orders[0].lead_id], [["vip", "order", "paid-online"], 219800, 1, id("9")]);
  assert.match(db.leads[0].message, new RegExp(`: PAID ONLINE ₹2,198 · ${o.code}[^]*— Asked about a wedding$`));
  const sent = await ORDER.POST(new Request("https://site.test/api/shop/order", { method: "POST", headers: { origin: "https://site.test" }, body: JSON.stringify({ username: "asha-sweets", text: "Hi, I'd like to order: Laddu × 1", phone: "9811122333", total: 549.5 }) }));
  assert.equal(sent.status, 200); assert.deepEqual(db.leads[0].tags, ["vip", "order"]); assert.equal(db.leads.length, 1);
  // The row has room for 2,000 letters: whoever knows the number can fill it with a new order. The paid one stays whole in the Activity.
  await ORDER.POST(new Request("https://site.test/api/shop/order", { method: "POST", headers: { origin: "https://site.test" }, body: JSON.stringify({ username: "asha-sweets", text: "x".repeat(2000), phone: "9811122333", total: 1 }) }));
  assert.ok(!db.leads[0].message.includes(o.code)); assert.deepEqual(db.lead_events.map((e) => [e.kind, e.lead_id, e.text.slice(0, 12)]), [["order", id("9"), "PAID ONLINE "], ["order", id("9"), "Hi, I'd like"], ["order", id("9"), "xxxxxxxxxxxx"]], "each order has a line of its own");
  assert.match(db.lead_events[0].text, new RegExp(`^PAID ONLINE ₹2,198 · ${o.code} · Razorpay ${l.payments[0].payment_id}\nName: Ravi\nAddress: Dharuhera\n[^]*Total: ₹2,198$`));
});

test("an order over WhatsApp: a new customer, then the same number with its name; the whole order stays readable, however long", async () => {
  await fresh();
  const send = (b) => ORDER.POST(new Request("https://site.test/api/shop/order", { method: "POST", headers: { origin: "https://site.test" }, body: JSON.stringify({ username: "asha-sweets", phone: "98111 22333", total: 549.5, ...b }) }));
  assert.equal((await send({ text: "Laddu × 1" })).status, 200);
  assert.deepEqual([db.leads.length, db.leads[0].name, db.leads[0].phone], [1, "Website order", "+919811122333"]); assert.deepEqual(db.lead_events.map((e) => [e.lead_id === db.leads[0].id, e.text]), [[true, "Laddu × 1"]]);
  const long = `${"1. Assorted gift box × 2 — ₹1,250\n".repeat(90)}Name: Ravi Kumar\nAddress: House 12, Rewari`;
  await send({ text: long, name: "Ravi  Kumar", address: "House 12, Rewari" });
  assert.deepEqual([db.leads.length, db.leads[0].name], [1, "Ravi Kumar"], "nobody is called Website order once they said their name");
  assert.ok(db.leads[0].message.length === 2000 && !db.leads[0].message.includes("House 12")); assert.equal(db.lead_events[1].text, long);
  await send({ text: "Barfi × 1", name: "R." });
  assert.equal(db.leads[0].name, "Ravi Kumar", "a name the shop knows stays");
});

test("a long order: the customer's row is cut at its end, never the name and the address; the Activity has all of it", async () => {
  await fresh();
  const many = Array.from({ length: 30 }, (_, i) => product(`Assorted dry fruit gift box with a silk ribbon no. ${i + 1}`, "₹1,250 / box"));
  db.cards[0].data.pages[0].blocks[0].items = many;
  const o = await press({ lines: many.map((p) => ({ name: p.name, qty: 12, price: p.price })), address: "House 12, Sector 4, near the old bus stand, Dharuhera, Rewari 123106", note: "Before Friday, please" });
  await comesBack(pays(links()[0])); const [lead] = db.leads, [line] = db.lead_events;
  assert.equal(lead.message.length, 2000); for (const x of [o.code, "Name: Ravi", "Rewari 123106", "Before Friday"]) assert.ok(lead.message.includes(x), x);
  assert.ok(line.text.length > 2000); assert.ok(many.every((p) => line.text.includes(p.name))); assert.match(line.text, /\nTotal: ₹4,50,000$/);
});

/* ---------------- the phone is closed right after paying ---------------- */

test("a phone closed after paying: the minute job finds it, writes it down and tells the owner", async () => {
  await fresh();
  const o = await press(), [l] = links();
  mock.timers.tick(MIN); assert.deepEqual(await S.ordersDue(), { read: false, looked: 0 }, "not due yet: the database is not asked");
  pays(l);                                                              // …and the visitor never comes back
  await minute(1.5);
  assert.deepEqual([db.shop_orders[0].status, db.leads.length, told()], ["paid", 1, 1]);
  assert.equal((await state(o)).state, "paid");
  asked = []; await minute(2); assert.ok(asked.length <= 1, "one more look, in case whoever wrote it down did not get to the end");
  asked = []; for (let i = 0; i < 50; i += 1) await minute(1);
  assert.deepEqual(asked, [], "nothing is waiting: fifty quiet minutes ask the database nothing");
});

test("paid at the last moment, or let through late by the bank: still found, also after the order was given up", async () => {
  await fresh();
  await press(); const [l] = links();
  for (let i = 0; i < 40; i += 1) await minute(1);                      // half an hour and more: nobody paid
  assert.equal(db.shop_orders[0].status, "void"); assert.equal(db.leads.length, 0); assert.ok(db.shop_orders[0].check_at);
  pays(l);
  for (let i = 0; i < 25; i += 1) await minute(1);
  assert.deepEqual([db.shop_orders[0].status, db.leads.length, told()], ["paid", 1, 1]);
  // The page keeps the name it was closed under, and the money is there all the same: the money counts.
  for (const word of ["expired", "cancelled"]) {
    await fresh(); const o = await press(); for (let i = 0; i < 40; i += 1) await minute(1);
    pays(links()[0]); links()[0].status = word; for (let i = 0; i < 25; i += 1) await minute(1);
    assert.deepEqual([db.shop_orders[0].status, db.leads.length, told()], ["paid", 1, 1], word); assert.equal((await state(o)).state, "paid");
  }
  // Nobody pays: a handful of questions, and then never again.
  await fresh(); await press(); rzp.calls = [];
  for (let i = 0; i < 24 * 60; i += 1) await minute(1);
  assert.deepEqual([db.shop_orders[0].status, db.shop_orders[0].check_at, db.leads.length], ["void", null, 0]);
  assert.ok(rzp.calls.length <= 12, String(rzp.calls.length)); rzp.calls = []; for (let i = 0; i < 120; i += 1) await minute(1); assert.deepEqual(rzp.calls, []);
});

test("the server starts again in between: the first minute looks into the database by itself", async () => {
  await fresh();
  await press(); pays(links()[0]); mock.timers.tick(10 * MIN);
  Object.assign(globalThis.__shopOrders, { due: 0, read: 0 });          // what a new process knows
  assert.deepEqual(await S.ordersDue(), { read: true, looked: 1 });
  assert.equal(db.leads.length, 1);
});

test("the database gives no answer while the order is being written down: finished later, once", async () => {
  await fresh();
  const o = await press(), back = pays(links()[0]);
  down.add("leads"); assert.equal(await comesBack(back), receipt(o));
  assert.deepEqual([db.shop_orders[0].status, db.shop_orders[0].recorded_at, db.leads.length, told()], ["paid", null, 0, 0]);
  await minute(3); down.clear(); await comesBack(back);
  await minute(4); await minute(4); await minute(4);
  assert.deepEqual([db.leads.length, told(), !!db.shop_orders[0].recorded_at], [1, 1, true]);
  assert.equal(db.lead_events.length, 1);
  // The customer's row is written, the line of the Activity is not: the order is not finished before it is, and nothing stands there twice.
  await fresh(); down.add("lead_events"); await press(); await comesBack(pays(links()[0])); await minute(3);
  assert.deepEqual([db.leads.length, db.shop_orders[0].recorded_at, told()], [1, null, 0]);
  down.clear(); for (let i = 0; i < 4; i += 1) await minute(3);
  assert.deepEqual([db.leads.length, db.leads[0].message.split("PAID ONLINE").length, db.lead_events.length, told(), !!db.shop_orders[0].recorded_at], [1, 2, 1, 1, true]);
  // Written, and cut off before that could be said: not written a second time.
  Object.assign(db.shop_orders[0], { recorded_at: null, told_at: new Date(Date.now() - HOUR).toISOString(), check_at: new Date().toISOString() });
  Object.assign(globalThis.__shopOrders, { due: 0 }); await S.ordersDue();
  assert.deepEqual([db.leads.length, db.leads[0].message.split("PAID ONLINE").length, !!db.shop_orders[0].recorded_at, db.lead_events.length], [1, 2, true, 1]);
});

test("the database gives no answer in the moment after paying: nobody is told that there is no such order", async () => {
  await fresh();
  const o = await press(), back = pays(links()[0]), ask = (t) => PAY.GET(new Request(`https://site.test/api/shop/pay?id=${o.id}&t=${t}`, { headers: { "x-forwarded-for": `10.2.0.${++ip & 255}` } }));
  down.add("shop_orders");
  assert.equal(await comesBack(back), receipt(o), "to their own receipt, which goes on asking");
  assert.equal(await S.orderNow(o.id, o.t), "silent");
  const r = await ask(o.t); assert.equal(r.status, 503, "the cart forgets an order only at 404: with its key gone, it could be paid for again"); const said = await r.json(); assert.equal(said.state, undefined); assert.match(said.error, /do not pay again/);
  // Pressed again meanwhile: no second page. Who has been on the first one never reads that nothing was paid; who has not is not told of an earlier payment.
  for (const t of ["shop_orders", "cards"]) {
    down.clear(); down.add(t); const once = await press({ before: true }), first = await press();
    assert.deepEqual([once.status, once.code, first.status, first.code, links().length], [503, "wait", 503, "busy", 1], t); assert.match(once.error, /If money left your account, do not pay again/); assert.doesNotMatch(once.error, /nothing was paid/);
  }
  down.clear();
  assert.equal((await state(o)).state, "paid"); assert.deepEqual([db.leads.length, told()], [1, 1]);
  assert.equal((await ask("0".repeat(24))).status, 404, "a wrong token is an answer");
});

test("the reminders of the last minute hang: the orders are looked at all the same", async () => {
  await fresh(); process.env.CRON_KEY = "made-up";
  const CRON = await jiti.import("../app/api/cron/reminders/route.ts"), run = () => CRON.POST(new Request("http://127.0.0.1/api/cron/reminders", { method: "POST", headers: { "x-cron-key": "made-up" } }));
  await press(); pays(links()[0]); hangs.add("mgr_self"); void run();
  for (let i = 0; i < 3; i += 1) { mock.timers.tick(2 * MIN); assert.equal((await (await run()).json()).busy, true); await new Promise((r) => setTimeout(r, 20)); }
  assert.deepEqual([db.shop_orders[0].status, db.leads.length, told()], ["paid", 1, 1]);
});

/* ---------------- a wrong signature ---------------- */

test("an address with a wrong signature settles nothing and is not even asked about; a right one is asked about, not believed", async () => {
  await fresh();
  const o = await press(), [l] = links(), fake = "pay_Fake0001";
  rzp.calls = [];
  const good = backTo(l, fake);
  for (const bad of [backTo(l, fake, "another-secret"), good.replace(/signature=\w+/, "signature="), good.replace(/&razorpay_signature=\w+/, ""), good.replace("status=paid", "status=created"), good.replace(fake, "pay_Fake0002"), `${good.slice(0, -1)}${good.endsWith("0") ? "1" : "0"}`,
    good.replace(l.id, "plink_Another0001"), `https://site.test/api/shop/paid?id=${o.id}&t=${o.t}&paid=1&razorpay_payment_link_status=paid`]) {
    assert.equal(await comesBack(bad), receipt(o)); assert.equal(db.shop_orders[0].status, "open"); assert.equal(db.leads.length, 0);
  }
  assert.deepEqual(rzp.calls, []);
  // Signed rightly, but Razorpay itself says that nobody has paid.
  await comesBack(good); assert.deepEqual(rzp.calls, ["GET /payment_links/:id"]); assert.deepEqual([db.shop_orders[0].status, db.leads.length], ["open", 0]);
  // A wrong token opens nothing, whatever stands beside it.
  assert.equal(await comesBack(good.replace(o.t, "0".repeat(24))), receipt({ id: o.id, t: "0".repeat(24) })); assert.equal(await S.orderNow(o.id, "0".repeat(24)), null, "a page that says: not found");
  assert.equal(await comesBack("https://site.test/api/shop/paid?id=x&t=y"), "https://site.test/");
});

test("a page that is paid for less, or that belongs to another order, does not pay this one", async () => {
  await fresh();
  const a = await press(), [la] = links();
  await press({ key: key(2), phone: "9000000001", lines: [{ name: "Laddu", qty: 1, price: "₹549.50" }] }); const lb = links()[1];
  Object.assign(la, { status: "paid", amount_paid: 100 }); await comesBack(backTo(la, "pay_Part")); assert.equal(db.shop_orders[0].status, "open");
  Object.assign(la, { status: "created", amount_paid: 0 });
  const cheap = pays(lb);                                               // the cheap order is paid; its answer is held against the dear one
  await comesBack(cheap.replace(/id=[^&]+&t=[^&]+/, `id=${a.id}&t=${a.t}`));
  assert.deepEqual(db.shop_orders.map((x) => x.status), ["open", "open"]);
  await comesBack(cheap); assert.deepEqual(db.shop_orders.map((x) => x.status), ["open", "paid"]);
});

/* ---------------- nobody pays twice ---------------- */

test("two taps at once, and a tap after coming back: one payment page", async () => {
  await fresh(); rzp.slow = 20;
  const both = await Promise.all([press(), press(), press()]);
  assert.deepEqual(both.map((r) => [r.status, r.url]), Array(3).fill([200, "https://rzp.test/l/1"])); assert.equal(links().length, 1); assert.equal(db.shop_orders.length, 1);
  mock.timers.tick(4 * MIN);
  const later = await press({ address: "House 5" }); assert.equal(later.url, "https://rzp.test/l/1"); assert.equal(db.shop_orders[0].address, "House 5");
});

test("the cart changes after the page was opened: the old page is closed before there is a new one", async () => {
  await fresh();
  await press(); const more = [{ ...KATLI[0], qty: 3 }], r = await press({ lines: more });
  assert.deepEqual(links().map((l) => [l.status, l.amount]), [["cancelled", 219800], ["created", 329700]]); assert.equal(r.url, "https://rzp.test/l/2");
  assert.deepEqual(db.shop_orders.map((x) => x.status), ["void", "open"]);
  // It was paid meanwhile: the receipt of what was paid, and no other page.
  pays(links()[1]); const s = await press({ lines: [{ ...KATLI[0], qty: 5 }] });
  assert.deepEqual([s.paid, links().length, db.leads.length], [true, 2, 1]);
  // Paid in the very moment in which it is being closed.
  await fresh(); await press(); const [l] = links(), real = rzp.pages.get.bind(rzp.pages); let n = 0;
  rzp.pages.get = (k) => { if (++n === 2) pays(l); return real(k); };
  const t = await press({ lines: more }); assert.deepEqual([t.paid, links().length, db.leads.length], [true, 1, 1]);
});

test("nobody can say whether the first page is paid: no second one, and never the words that no money was taken", async () => {
  await fresh();
  await press(); rzp.silent = true;
  const r = await press({ lines: [{ ...KATLI[0], qty: 3 }] });
  assert.deepEqual([r.status, r.code, links().length], [503, "wait", 1]); assert.match(r.error, /do not pay again/);
  rzp.silent = false; assert.equal((await press({ lines: [{ ...KATLI[0], qty: 3 }] })).status, 200);
});

test("the same things from the same number in another window: a paid one needs a second yes, an open one is closed", async () => {
  await fresh();
  await press(); const other = await press({ key: key(2) });
  assert.equal(other.status, 200); assert.deepEqual(links().map((l) => l.status), ["cancelled", "created"]);
  await comesBack(pays(links()[1]));
  const third = await press({ key: key(3) }); assert.deepEqual([third.status, third.code, links().length], [409, "twice", 2]);
  assert.ok(!JSON.stringify(third).includes(other.code), "another person who knows the number learns nothing more");
  const yes = await press({ key: key(3), again: true }); assert.equal(yes.status, 200); assert.equal(links().length, 3);
  assert.equal((await press({ key: key(4), phone: "9000000002" })).status, 200, "another number is another customer");
  mock.timers.tick(4 * HOUR); assert.equal((await press({ key: key(5) })).status, 200, "in the evening the same order is simply an order");
});

test("two payments for one cart: the shop is told to look, nothing is sent back by itself", async () => {
  await fresh();
  await press({ hi: false }); const [l] = links(); pays(l); const back = pays(l);
  await comesBack(back);
  assert.equal(db.leads.length, 1); assert.match(db.leads[0].message, new RegExp(`paid twice \\(${l.payments[1].payment_id}\\)`)); assert.ok(!rzp.calls.some((c) => /refund/.test(c)));
});

/* ---------------- Razorpay or the database does not answer ---------------- */

test("no payment page: said plainly, nothing left behind, and the next press works", async () => {
  await fresh(); rzp.silent = true;
  const r = await press(); assert.deepEqual([r.status, r.code], [502, "busy"]); assert.equal(db.shop_orders[0].status, "void"); assert.equal(db.shop_orders[0].check_at, null);
  rzp.silent = false; rzp.lose = true;                                  // made, and the answer lost on the way
  const s = await press(); assert.equal(s.status, 200); assert.equal(links().length, 1, "found again by its reference, not made twice");
  await comesBack(pays(links()[0])); assert.equal(db.leads.length, 1);
  await fresh(); rzp.off.add(KEY); const t = await press(); assert.deepEqual([t.status, t.code], [403, "off"]);
  assert.equal(db.notification_log.filter((n) => String(n.ref).startsWith("cart-pay-keys:")).length, 1, "the owner hears that the keys do not work any more");
});

test("a name in Hindi, one of two letters, a picture in a product's name, a long number from abroad: the page opens all the same, once", async () => {
  await fresh();
  assert.equal((await press({ name: "रवि कुमार", hi: true })).status, 200); assert.deepEqual([rzp.calls.length, links()[0].customer], [1, { contact: "+919811122333" }]); assert.equal(db.shop_orders[0].name, "रवि कुमार");
  assert.equal((await press({ key: key(2), name: "Om", phone: "9811100002" })).status, 200); assert.equal((await press({ key: key(3), name: "Ravi Kumar", phone: "9811100003" })).status, 200);
  assert.deepEqual(links().slice(1).map((l) => l.customer), [{ contact: "+919811100002" }, { name: "Ravi Kumar", contact: "+919811100003" }]);
  db.cards[0].data.pages[0].blocks[0].items[0].name = "🎂 Birthday cake 🎉"; rzp.calls = [];
  assert.equal((await press({ key: key(4), phone: "9811100004", lines: [{ name: "🎂 Birthday cake 🎉", qty: 1, price: "₹1,099 / kg" }] })).status, 200); assert.equal(rzp.calls.length, 1); assert.match(links()[3].description, /: 1 × Birthday cake$/);
  // Refused as it was written: once more without a word that a person typed, for the same money.
  db.cards[0].data.pages[0].blocks[0].items[0].name = "Kaju Katli"; rzp.calls = []; const far = await press({ key: key(5), phone: "+971 50 1234 567 890" }); assert.deepEqual([far.status, rzp.calls.length, links().length, links()[4].customer, links()[4].description, links()[4].amount], [200, 2, 5, undefined, `Order ${far.code}`, 219800]);
  await fresh(); rzp.strict = true; const s = await press({ name: "रवि" }); assert.deepEqual([s.status, links().length, links()[0].description], [200, 1, `Order ${s.code}`]);
  await comesBack(pays(links()[0])); assert.deepEqual([db.shop_orders[0].status, db.leads[0].name], ["paid", "रवि"]);
  // A bill's page (the same keys) does not depend on the customer's name either.
  await fresh(); const bill = { id: id("b"), owner_id: ME, code: "MB/2026/7", kind: "sale", status: "open", balance_paise: 50000, customer_name: "रवि कुमार", customer_phone: "9811122333" };
  assert.deepEqual(await M.createBillLink(bill, "Asha Sweets", "https://site.test/api/mb/paid"), { ok: true, url: "https://rzp.test/l/1" }); assert.equal(rzp.calls.length, 2);
  rzp.calls = []; assert.equal((await M.createBillLink({ ...bill, customer_name: "Ravi" }, "Asha Sweets", "https://site.test/api/mb/paid")).ok, true); assert.deepEqual([rzp.calls.length, links()[1].customer.name], [1, "Ravi"]);
});

test("the page's own id could not be kept: its address is not given out and the page is closed", async () => {
  await fresh(); rzp.slow = 15;
  const p = press(); setTimeout(() => down.add("shop_orders"), 8); const r = await p; down.clear();
  assert.equal(r.code, "busy"); assert.equal(links()[0].status, "cancelled");
  mock.timers.tick(3 * MIN); await S.ordersDue(); assert.equal(db.shop_orders[0].status, "void");
});

/* ---------------- switched off, and what cannot be paid for ---------------- */

test("a shop that has not switched it on takes no payment, whoever asks", async () => {
  const off = async (f) => { await fresh(); await f(); const r = await press(); assert.deepEqual([r.status, r.code, links().length, db.shop_orders.length], [403, "off", 0, 0], f.toString()); };
  await off(() => { db.cards[0].cart_pay = false; });
  await off(() => { delete db.cards[0].cart_pay; db.cards[0].data.site.cartPay = true; });
  await off(() => { before146 = true; });                               // the migration has not run
  await off(() => { db.cards[0].active = false; });
  await off(() => { db.cards[0].site_paused = true; });
  await off(() => { db.cards[0].data.site.modules = {}; });
  await off(() => { db.cards[0].data.site.advancedOn = false; });
  await off(() => { db.owner_prefs = []; });
  await fresh(); assert.equal((await press({ username: "nobody" })).code, "off");
  before146 = true; Object.assign(globalThis.__shopOrders, { due: 0, read: 0 }); assert.deepEqual(await S.ordersDue(), { read: true, looked: 0 }); asked = []; await minute(5); assert.deepEqual(asked, []);
  await fresh(); down.add("cards"); assert.equal((await press()).code, "busy");
});

test("no fixed price, sold out on the page or in the bill book, unknown: named, and nothing is made", async () => {
  await fresh();
  const one = async (name, price = "") => { const r = await press({ lines: [...KATLI, { name, qty: 1, price }] }); return [r.status, r.code, r.item]; };
  assert.deepEqual(await one("Party order", "Price on request"), [409, "noprice", "Party order"]);
  assert.deepEqual(await one("Barfi", "₹400"), [409, "sold", "Barfi"]);
  assert.deepEqual(await one("Gold coin", "₹1"), [409, "gone", "Gold coin"]);
  const book = (more) => { db.ms_items = [{ id: id("7"), owner_id: ME, kind: "accessory", name: "Kaju Katli", variant: "", qty: 0, low_qty: 0, serial: false, active: true, ...more }]; };
  book({}); assert.equal((await press()).status, 200, "brought in from the website, never counted");
  await fresh(); book({}); db.ms_purchases = [{ id: id("6"), owner_id: ME, lines: [{ itemId: id("7"), qty: 5 }] }]; assert.deepEqual([(await press()).code, links().length], ["sold", 0]);
  await fresh(); book({ qty: 3 }); assert.equal((await press()).status, 200);
  await fresh(); book({ serial: true }); db.ms_units = [{ owner_id: ME, item_id: id("7"), status: "sold" }]; assert.equal((await press()).code, "sold");
  await fresh(); down.add("ms_items"); assert.deepEqual([(await press()).code, links().length], ["busy", 0]);
  await fresh(); db.cards[0].data.pages[0].blocks[0].items = [product('He said "hi", (50%), \\ & more', "₹10")]; db.ms_items = [{ id: id("7"), owner_id: ME, kind: "part", name: 'He said "hi", (50%), \\ & more', variant: "", qty: 0, low_qty: 2, serial: false, active: true }];
  assert.equal((await press({ lines: [{ name: 'He said "hi", (50%), \\ & more', qty: 1, price: "₹10" }] })).code, "sold", "any sign in a name finds its item");
});

test("thirty long Hindi names fit in the questions to the database", async () => {
  await fresh();
  const items = Array.from({ length: 30 }, (_, i) => product(`शुद्ध देसी घी वाली स्पेशल काजू कतली डिब्बा नंबर ${i + 1} बड़ा`, "₹10")); db.cards[0].data.pages[0].blocks[0].items = items;
  const real = globalThis.fetch; let longest = 0; globalThis.fetch = (u, i) => { longest = Math.max(longest, String(u).length); return real(u, i); };
  const r = await press({ lines: items.map((x) => ({ name: x.name, qty: 1, price: "₹10" })) }); globalThis.fetch = real;
  assert.equal(r.status, 200); assert.equal(links()[0].amount, 30000); assert.ok(longest < 6000, String(longest));
});

test("the visitor's own mistakes, and requests that are not from the website", async () => {
  await fresh();
  assert.deepEqual([(await press({ phone: "123" })).code, (await press({ lines: [] })).code, (await press({ lines: "x" })).code], ["phone", "empty", "empty"]);
  assert.match((await press({ phone: "", hi: true })).error, /मोबाइल नंबर/);
  assert.equal((await press({}, { origin: "https://evil.test" })).status, 403);
  assert.equal((await press({ key: "' or 1=1" })).status, 400); assert.equal((await press({ website: "http://spam" })).status, 400);
  assert.equal(links().length, 0);
  let last; for (let i = 0; i < 16; i += 1) last = await press({ phone: "1" }, { "x-forwarded-for": "10.9.9.9" }); assert.deepEqual([last.status, last.code], [429, "many"]);
});

/* ---------------- the shopkeeper's side ---------------- */

const settings = async (method, body, who = "me") => { const r = await SET[method](new Request("https://site.test/api/mobile/online-pay", { method, headers: { authorization: `Bearer ${who}` }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, ...(await r.json()) }; };

test("the switch starts off, one tap puts the cart on with it, and only on the owner's own website", async () => {
  await fresh({ on: false }); db.cards[0].data.site.modules = { team: { on: true, people: [{ name: "Asha" }] } };
  const g = await settings("GET"); assert.deepEqual([g.connected, g.carts.length], [true, 1]);
  assert.deepEqual(g.carts[0], { id: CARD, name: "Asha Sweets", address: "site.test/c/asha-sweets", on: false, live: true, premium: true, wa: true, cart: false, can: 2, cannot: ["Party order", "Barfi"] });
  assert.equal((await press()).code, "off");
  const r = await settings("PUT", { cart: { id: CARD, on: true } }); assert.equal(r.status, 200); assert.deepEqual([r.carts[0].on, r.carts[0].cart], [true, true]);
  assert.deepEqual(db.cards[0].data.site.modules, { cart: { on: true }, team: { on: true, people: [{ name: "Asha" }] } }, "the other parts of the website stay");
  assert.equal((await press()).status, 200);
  assert.equal((await settings("PUT", { cart: { id: THEIRS, on: true } })).status, 400); assert.equal(db.cards[1].cart_pay, false);
  assert.equal((await settings("PUT", { cart: { id: CARD, on: true } }, "stranger")).status, 400);
  assert.equal((await settings("PUT", { cart: { id: CARD, on: false } })).carts[0].on, false); assert.equal((await press({ key: key(9) })).code, "off");
  db.cards[0].data.links = []; const w = await settings("PUT", { cart: { id: CARD, on: true } }); assert.equal(w.status, 400); assert.match(w.error, /WhatsApp/);
  before146 = true; assert.equal((await settings("GET")).carts, null, "before the migration there is nothing to switch");
  await fresh({ keys: null, on: false }); assert.equal((await settings("PUT", { cart: { id: CARD, on: true } })).status, 400); assert.equal(db.cards[0].cart_pay, false);
});

test("the keys go: open pages are asked about once more and closed, and the button goes from the website", async () => {
  await fresh();
  await press(); await press({ key: key(2), phone: "9000000003" }); pays(links()[0]);
  const r = await settings("DELETE"); assert.deepEqual([r.status, r.connected, r.carts], [200, false, null]);
  assert.deepEqual(db.shop_orders.map((x) => x.status), ["paid", "void"]); assert.equal(links()[1].status, "cancelled"); assert.equal(db.leads.length, 1); assert.equal(db.cards[0].cart_pay, false);
  assert.equal((await press({ key: key(3) })).code, "off");
  // Closed for certain, by us or by itself: without keys nothing more is asked, and the owner is not sent to look for a payment that nobody made.
  await fresh();
  await press(); await press({ lines: [{ ...KATLI[0], qty: 3 }] }); links()[1].status = "expired"; await settings("DELETE");
  assert.deepEqual([db.shop_orders.map((x) => x.status), links().map((l) => l.status)], [["void", "void"], ["cancelled", "expired"]]);
  rzp.calls = []; for (let i = 0; i < 26 * 6; i += 1) await minute(10);
  assert.deepEqual([db.shop_orders.map((x) => x.check_at), rzp.calls, db.notification_log.length], [[null, null], [], 0]);
});

test("another key: of the same account it still finds what was paid; keys Razorpay refuses change nothing", async () => {
  await fresh();
  await press(); const [l] = links();
  assert.equal((await settings("PUT", { keyId: KEY2, keySecret: "wrong-secret-00" })).status, 400); assert.equal(l.status, "created"); assert.equal(db.shop_orders[0].status, "open");
  rzp.off.add(KEY);                                                     // the old key was switched off in Razorpay first
  assert.equal((await settings("PUT", { keyId: KEY2, keySecret: SECRET })).status, 200); assert.equal(db.shop_orders[0].status, "void");
  pays(l); for (let i = 0; i < 12; i += 1) await minute(1);
  assert.deepEqual([db.shop_orders[0].status, db.leads.length], ["paid", 1]); assert.equal(db.cards[0].cart_pay, true, "the switch stays");
  // The page was closed with the old key, and the bank lets the payment through a little later: the new key finds it.
  await fresh(); await press(); const [m] = links(); await settings("PUT", { keyId: KEY2, keySecret: SECRET }); assert.deepEqual([m.status, db.shop_orders[0].status, db.shop_orders[0].link_url], ["cancelled", "void", ""]);
  pays(m); for (let i = 0; i < 12; i += 1) await minute(1);
  assert.deepEqual([db.shop_orders[0].status, db.leads.length, told()], ["paid", 1, 1]);
  // Another account does not know the page. Nobody can say, so in the end the shop is asked to look.
  await fresh(); await press(); rzp.off.add(KEY); await settings("PUT", { keyId: OTHER, keySecret: SECRET });
  for (let i = 0; i < 26 * 6; i += 1) await minute(10);
  assert.deepEqual([db.shop_orders[0].status, db.shop_orders[0].check_at, db.notification_log.filter((n) => String(n.ref).startsWith("shop-order-ask:")).length], ["void", null, 1]);
});

test("the shop's settings cannot be read at this moment: that is not \"no keys\", for the visitor, for a late payment and for the settings themselves", async () => {
  await fresh(); down.add("owner_prefs"); assert.deepEqual([(await press()).code, links().length], ["busy", 0], "not: this shop takes no payment"); down.clear();
  // Closed for certain, then let through late by the bank; the database is silent at the very look that would have been the last one.
  await press(); const [l] = links(); await settings("PUT", { keyId: KEY2, keySecret: SECRET }); assert.equal(db.shop_orders[0].link_url, ""); pays(l);
  down.add("owner_prefs"); for (let i = 0; i < 40; i += 1) await minute(1);
  assert.deepEqual([db.shop_orders[0].status, !!db.shop_orders[0].check_at], ["void", true]); down.clear();
  for (let i = 0; i < 12; i += 1) await minute(1);
  assert.deepEqual([db.shop_orders[0].status, db.leads.length, told()], ["paid", 1, 1]);
  // Saving or removing the keys writes all the settings of the shop back: not when they could not be read.
  await fresh(); Object.assign(db.owner_prefs[0].crm, { followup: { on: true }, fields: [{ key: "size" }] }); const was = clone(db.owner_prefs[0].crm), real = globalThis.fetch;
  globalThis.fetch = (u, i) => (String(u).includes("/owner_prefs?") && (i?.method ?? "GET") === "GET" ? Promise.resolve(new Response("{}", { status: 503 })) : real(u, i));
  assert.deepEqual(await M.saveMerchantKeys(ME, KEY2, SECRET), { ok: false, error: "Could not save. Please try again." }); assert.equal((await settings("DELETE")).status, 500); globalThis.fetch = real;
  assert.deepEqual(db.owner_prefs[0].crm, was);
  assert.equal((await settings("DELETE")).status, 200); assert.deepEqual(db.owner_prefs[0].crm, { followup: { on: true }, fields: [{ key: "size" }] });
});

test("test keys: everything says TEST", async () => {
  await fresh({ keys: KEY3 });
  await press(); assert.equal(db.shop_orders[0].test, true); await comesBack(pays(links()[0]));
  assert.match(db.leads[0].message, /^TEST: no real money/);
});

/* ---------------- the website ---------------- */

test("the website learns of the button from the column alone; without it the card is what it was, to the letter", async () => {
  await fresh({ on: false });
  const { fetchCloudCard } = await jiti.import("./supabase/public.ts"), read = async () => (await fetchCloudCard("asha-sweets")).site;
  const was = JSON.stringify(db.cards[0].data.site);
  assert.equal(JSON.stringify(await read()), was); delete db.cards[0].cart_pay; assert.equal(JSON.stringify(await read()), was);
  db.cards[0].data.site.cartPay = true; assert.equal((await read()).cartPay, false, "a word in the card's own JSON switches nothing on");
  delete db.cards[0].data.site.cartPay; db.cards[0].cart_pay = true; assert.equal((await read()).cartPay, true);
});
