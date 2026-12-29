// Run: node --test src/lib/wa-catalogue.test.mjs
// Catalogue and payment inside WhatsApp (src/lib/wa-catalogue.ts): the tap-lists, the shop's switch, a customer who picks and pays on the
// official number (through Meta's door, the webhook), the AI's two marks, the paid word, and what happens when the database or Razorpay
// gives no answer. The database, WhatsApp, Razorpay and the AI are stand-ins: no message leaves this computer, no money moves.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createJiti } from "jiti";
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", GEMINI_API_KEY: "test", WA_BRIDGE_URL: "http://bridge.test", NEXT_PUBLIC_SITE_URL: "https://site.test" });
for (const k of ["WA_ONBOARD_OWNER_ID", "NOTIFY_WA_USER"]) delete process.env[k];
const at = (p) => new URL(p, import.meta.url).pathname;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-cat-")); process.chdir(dir); test.after(() => { process.chdir(os.tmpdir()); fs.rmSync(dir, { recursive: true, force: true }); });
const clock = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...rest) => { const t = clock(f, ms >= 1_000 && ms <= 5_000 ? 5 : ms, ...rest); if (ms > 5_000) t.unref(); return t; };
const jiti = createJiti(import.meta.url, { alias: { "@": at("../"), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const W = await jiti.import("@/lib/wa-catalogue");
const { seal } = await jiti.import("@/lib/merchant-pay");

const CARD = "22222222-2222-4222-8222-222222222222", LEAD = "44444444-4444-4444-8444-444444444444", FROM = "919000000005";
let db, sent, quiet, ai, asked, owner, rzp, rzpDown, n = 0;
const answer = (b, status = 200) => new Response(b === null ? null : JSON.stringify(b), { status });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method ?? "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : null, prefer = new Headers(init.headers ?? {}).get("prefer") ?? "";
  await new Promise((r) => setTimeout(r, 1));
  if (u.host === "graph.facebook.com") { if (body?.status !== "read") sent.push(body); return answer({ messages: [{ id: `wamid.OUT${sent.length}` }] }); }
  if (u.host === "generativelanguage.googleapis.com") { asked++; return answer({ candidates: [{ content: { parts: [{ text: typeof ai === "function" ? ai() : ai }] } }] }); }
  if (u.host === "api.razorpay.com") {
    if (rzpDown) return answer({ error: { description: "down" } }, 500);
    const m = u.pathname.match(/^\/v1\/payment_links(?:\/(plink_\w+))?(\/cancel)?$/);
    if (!m) return answer({}, 404);
    if (method === "POST" && !m[1]) { const link = { id: `plink_TEST000${rzp.length + 1}`, short_url: `https://rzp.test/l/${rzp.length + 1}`, status: "created", amount: body.amount, amount_paid: 0, notes: body.notes, payments: [] }; rzp.push(link); return answer(link); }
    const link = rzp.find((l) => l.id === m[1]); if (!link) return answer({ error: { description: "no such link" } }, 400);
    if (m[2]) { link.status = "cancelled"; return answer(link); }
    return answer(link);
  }
  if (u.host !== "db.test") return answer({}, 503);
  const t = u.pathname.replace("/rest/v1/", "");
  const how = quiet(method, t, body); if (how) return answer({ message: "busy" }, how);
  if (t === "rpc/wa_log_message") {
    if (!db.wa_messages.some((r) => r.wa_id === body.p_wa_id)) db.wa_messages.push({ owner_id: body.p_owner, phone: body.p_phone, wa_id: body.p_wa_id, direction: body.p_direction, sender: body.p_sender, kind: body.p_kind, text: body.p_text, sent_at: body.p_sent_at });
    let l = db.leads.find((r) => r.phone === body.p_phone); if (!l) db.leads.push(l = { id: LEAD, owner_id: body.p_owner, phone: body.p_phone, name: body.p_name, tags: [], status: "new", opted_out: false });
    return answer(l.id);
  }
  if (t.startsWith("rpc/")) return answer([]);
  db[t] ??= [];
  const hit = db[t].filter((r) => [...u.searchParams].every(([k, v]) => !v.startsWith("eq.") || !(k in r) || String(r[k]) === v.slice(3)));
  if (method === "PATCH") { for (const r of hit) Object.assign(r, structuredClone(body)); return prefer.includes("representation") ? answer(structuredClone(hit)) : answer(null, 204); }
  if (method === "POST") {
    if (t === "owner_prefs" && prefer.includes("merge-duplicates")) { const r = db[t].find((x) => x.owner_id === body.owner_id); if (r) Object.assign(r, body); else db[t].push(body); return answer(null, 201); }
    const rows = [body].flat().map((r) => (t === "shop_orders" ? { ...BLANK, ...r } : r));   // the table's defaults (migration 0146)
    db[t].push(...rows); return prefer.includes("representation") ? answer(structuredClone(rows)) : answer(null, 201);
  }
  return answer(structuredClone(u.searchParams.get("order") === "sent_at.desc" ? [...hit].sort((a, b) => Date.parse(b.sent_at) - Date.parse(a.sent_at)) : hit));
};
const BLANK = { status: "open", name: "", phone: "", address: "", note: "", lang: "hi", test: false, link_id: "", link_url: "", link_until: null, payment_id: "", paid_paise: 0, method: "", paid_at: null, told_at: null, recorded_at: null, lead_id: null, check_at: null, card_id: null };
const items = (k) => Array.from({ length: k }, (_, i) => ({ name: `TEST Item ${i + 1}`, price: `₹${(i + 1) * 100}`, category: i < 5 ? "Barfi" : "Laddu", features: [], specs: [] }));
const card = (prod = items(3)) => ({ id: CARD, username: "test-asha", name: "TEST Asha", company: "TEST Asha Sweets", links: [{ type: "phone", value: "9000000001" }], pages: [{ id: "h", slug: "home", blocks: [{ id: "b1", kind: "product", title: "Sweets", items: prod }] }], themeColor: "#aa0033" });
const KEYS = { onlinePay: { keyId: "rzp_test_ABCDEFGH1234", sealed: seal("secret-test") } };
/** A shop with the official number and the AI on, one customer who wrote before. `crm`: owner_prefs.crm (the switch, the Razorpay keys). */
const shop = (crm = {}, prod) => {
  sent = []; asked = 0; rzp = []; rzpDown = false; quiet = () => null; ai = "TEST answer of the AI"; owner = `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  db = {
    wa_cloud_accounts: [{ owner_id: owner, phone_number_id: `PN${n}`, waba_id: "", access_token: "test", app_secret: "", verify_token: "", display_phone: "+91 90000 00009", enabled: true, ai_enabled: true, last_error: "" }],
    cards: [{ id: CARD, owner_id: owner, username: "test-asha", active: true, data: card(prod) }],
    profiles: [{ id: owner, plan: "pro", plan_expires_at: "2099-01-01T00:00:00Z", saas_expires_at: null }],
    leads: [{ id: LEAD, owner_id: owner, phone: `+${FROM}`, name: "TEST Ravi", tags: [], status: "contacted", opted_out: false }],
    owner_prefs: [{ owner_id: owner, crm }], wa_messages: [], lead_events: [], shop_orders: [],
  };
};
const ON = { waCatalogue: { on: true } };
const says = async (text, more = {}) => {
  const { POST } = await jiti.import("@/app/api/whatsapp/webhook/route");
  const value = { metadata: { phone_number_id: db.wa_cloud_accounts[0].phone_number_id }, contacts: [{ wa_id: FROM, profile: { name: "TEST Ravi" } }], messages: [{ id: `wamid.IN${++n}`, from: FROM, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: text }, ...more }] };
  const r = await POST(new Request("http://site.test/api/whatsapp/webhook", { method: "POST", body: JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field: "messages", value }] }] }) }));
  assert.equal(r.status, 200);
  await new Promise((go) => clock(go, 25));
};
const tap = (id, title = "x") => says("", { type: "interactive", text: undefined, interactive: { type: "list_reply", list_reply: { id, title } } });
const press = (id, title = "x") => says("", { type: "interactive", text: undefined, interactive: { type: "button_reply", button_reply: { id, title } } });
const kinds = () => sent.map((b) => (b.type === "interactive" ? b.interactive.type : b.type));
const texts = () => sent.filter((b) => b.type === "text").map((b) => b.text.body);

test("the tap-lists: ten rows a message (Meta's limit over all sections), the rows of one kind together, titles and prices cut to size", () => {
  const list = W.listMessages(itemsOf(23), { shop: "TEST Asha Sweets", link: "https://site.test/c/test-asha", hi: true });
  assert.equal(list.length, 3);
  const rows = (m) => m.action.sections.flatMap((s) => s.rows);
  assert.deepEqual(list.map((m) => rows(m).length), [10, 10, 3]);
  assert.deepEqual(list[0].action.sections.map((s) => [s.title, s.rows.length]), [["Barfi", 5], ["Laddu", 5]]);
  assert.deepEqual(rows(list[0])[0], { id: "wacat:c1", title: "TEST Item 1", description: "₹100" });
  assert.equal(rows(list[2])[2].id, "wacat:c23");
  assert.match(list[0].body.text, /\(1\/3\)/); assert.match(list[0].body.text, /https:\/\/site\.test\/c\/test-asha/);
  assert.ok(list[0].action.button.length <= 20 && list[0].footer.text.length <= 60);
  for (const m of list) for (const s of m.action.sections) { assert.ok(s.title.length <= 24); for (const r of s.rows) assert.ok(r.title.length <= 24 && r.description.length <= 72); }
  const long = W.listMessages([{ id: "c1", name: "A very long product name that will not fit in a row", price: "₹1,200 onwards", paise: 0, sold: true, category: "", badge: "Bestseller of the season", image: "" }], { shop: "", link: "", hi: false });
  const r = rows(long[0])[0];
  assert.equal(r.title.length, 24); assert.ok(r.title.endsWith("…"));
  assert.equal(r.description, "₹1,200 onwards · Bestseller of the season · sold out");
  assert.deepEqual(long[0].action.sections[0].title, "Products");
  assert.deepEqual(W.listMessages([], { shop: "", link: "", hi: true }), []);
});
const itemsOf = (k) => items(k).map((p, i) => ({ id: `c${i + 1}`, name: p.name, price: p.price, paise: (i + 1) * 10000, sold: false, category: p.category, badge: "", image: "" }));

test("the bill's words and Meta's order_details: the fields of the payment gateway Razorpay, amounts in paise with offset 100", () => {
  const lines = [{ name: "TEST Item 1", qty: 2, price: "₹100", paise: 20000 }, { name: "TEST Item 2", qty: 1, price: "₹200", paise: 20000 }];
  const t = W.billText({ shop: "TEST Asha Sweets", code: "W-ABCDEF", lines, total: 40000, link: "https://rzp.test/l/1", hi: true, test: true });
  assert.match(t, /W-ABCDEF/); assert.match(t, /2 × TEST Item 1 — ₹200/); assert.match(t, /\*कुल: ₹400\*/); assert.match(t, /https:\/\/rzp\.test\/l\/1/); assert.match(t, /30 मिनट/); assert.match(t, /TEST: असली पैसा नहीं/);
  const od = W.orderDetailsMessage({ referenceId: "W-ABCDEF-12345678", payConfig: "shop_rzp", code: "W-ABCDEF", lines, total: 40000, text: "TEST Asha Sweets · W-ABCDEF", orderId: "id-1", hi: true });
  assert.equal(od.type, "order_details"); assert.equal(od.action.name, "review_and_pay");
  const p = od.action.parameters;
  assert.deepEqual([p.reference_id, p.type, p.currency, p.total_amount], ["W-ABCDEF-12345678", "digital-goods", "INR", { value: 40000, offset: 100 }]);
  assert.deepEqual(p.payment_settings, [{ type: "payment_gateway", payment_gateway: { type: "razorpay", configuration_name: "shop_rzp", razorpay: { receipt: "W-ABCDEF", notes: { order_id: "id-1", order_code: "W-ABCDEF" } } } }]);
  assert.equal(p.order.status, "pending");
  assert.deepEqual(p.order.items[0], { name: "TEST Item 1", amount: { value: 10000, offset: 100 }, quantity: 2, country_of_origin: "India" });
  assert.deepEqual(p.order.subtotal, { value: 40000, offset: 100 });
  assert.equal(p.order.items.reduce((s, i) => s + i.amount.value * i.quantity, 0), p.total_amount.value);
});

test("the switch: off for every shop; on needs products; a catalog id and a payment configuration are checked; no answer is never 'off'", async () => {
  shop({}); assert.deepEqual(await W.catalogueSettings(owner), { on: false, catalogId: "", payConfig: "" });
  shop({}, []); const r0 = await W.saveCatalogueSettings(owner, { on: true }); assert.equal(r0.ok, false); assert.match(r0.error, /products first/);
  shop({}); const r1 = await W.saveCatalogueSettings(owner, { on: true }); assert.deepEqual(r1, { ok: true, settings: { on: true, catalogId: "", payConfig: "" } });
  assert.equal(db.owner_prefs[0].crm.waCatalogue.on, true);
  assert.equal((await W.saveCatalogueSettings(owner, { catalogId: "abc" })).ok, false);
  assert.equal((await W.saveCatalogueSettings(owner, { payConfig: "has space" })).ok, false);
  const r2 = await W.saveCatalogueSettings(owner, { catalogId: " 1234567890 ", payConfig: "shop_rzp" }); assert.deepEqual(r2.settings, { on: true, catalogId: "1234567890", payConfig: "shop_rzp" });
  const r3 = await W.saveCatalogueSettings(owner, { on: false }); assert.equal(r3.settings.on, false); assert.equal(db.owner_prefs[0].crm.waCatalogue.catalogId, "1234567890", "the other settings stay");
  shop(ON); quiet = (m, t) => (t === "owner_prefs" ? 503 : null);
  assert.equal(await W.catalogueSettings(owner), null);
  assert.equal((await W.saveCatalogueSettings(owner, { on: false })).ok, false);
  shop({ ...KEYS, ...ON }); const st = await W.catalogueState(owner); assert.deepEqual([st.settings.on, st.products, st.payable, st.razorpay, st.cloud], [true, 3, 3, true, true]);
});

test("off: 'catalogue bhejo' goes to the AI as before; a tap id means nothing", async () => {
  shop({}); await says("catalogue bhejo");
  assert.deepEqual([kinds(), asked], [["text"], 1]);
  shop({}); await tap("wacat:c1", "TEST Item 1");
  assert.deepEqual(kinds(), ["text"]);
});

test("on, with the shop's Razorpay keys: the list, a tap, 'Pay now' → one order in shop_orders and the bill with the payment page's link", async () => {
  shop({ ...KEYS, ...ON });
  await says("aapke paas kya kya hai?");
  assert.deepEqual([kinds(), asked], [["list"], 0], "the list, no AI");
  assert.equal(sent[0].interactive.action.sections.flatMap((s) => s.rows).length, 3);
  assert.equal(db.wa_messages.filter((m) => m.direction === "out").length, 1, "the list is in the CRM log");
  await tap("wacat:c2", "TEST Item 2"); await tap("wacat:c2", "TEST Item 2"); await tap("wacat:c1", "TEST Item 1");
  assert.deepEqual(kinds().slice(1), ["button", "button", "button"]);
  assert.match(sent.at(-1).interactive.body.text, /2 × TEST Item 2 — ₹400/); assert.match(sent.at(-1).interactive.body.text, /कुल: ₹500/);
  assert.deepEqual(sent.at(-1).interactive.action.buttons.map((b) => b.reply.id), ["wacat:pay", "wacat:more", "wacat:clear"]);
  await press("wacat:pay", "Payment link लें");
  const o = db.shop_orders[0];
  assert.ok(o, "the order row"); assert.equal(db.shop_orders.length, 1);
  assert.deepEqual([o.owner_id, o.card_id, o.cart_key, o.total_paise, o.status, o.phone, o.test, o.link_id, o.link_url, o.shop, o.note], [owner, CARD, `wa:${owner}:${FROM}`, 50000, "open", `+${FROM}`, true, "plink_TEST0001", "https://rzp.test/l/1", "TEST Asha Sweets", "WhatsApp"]);
  assert.deepEqual(o.lines, [{ name: "TEST Item 2", qty: 2, price: "₹200", paise: 40000 }, { name: "TEST Item 1", qty: 1, price: "₹100", paise: 10000 }]);
  assert.deepEqual([rzp[0].amount, rzp[0].notes.order_id, rzp[0].notes.via], [50000, o.id, "whatsapp"]);
  const bill = texts().at(-1);
  assert.match(bill, new RegExp(o.code)); assert.match(bill, /https:\/\/rzp\.test\/l\/1/); assert.match(bill, /\*कुल: ₹500\*/); assert.match(bill, /TEST/);
  assert.ok(db.lead_events.some((e) => e.text.includes(o.code) && /payment link sent/.test(e.text)));
  assert.equal(db.leads[0].ai_intent, "Order");
  assert.equal(asked, 0, "no AI in the whole of it");
  // Once more: the old page is closed first, one page can be paid.
  await tap("wacat:c3", "TEST Item 3"); await press("wacat:pay");
  assert.deepEqual([db.shop_orders.length, db.shop_orders[0].status, db.shop_orders[1].status, rzp[0].status], [2, "void", "open", "cancelled"]);
});

test("on, without Razorpay keys: the order is said back and noted for the owner, no payment link, nothing in shop_orders", async () => {
  shop(ON); await tap("wacat:c1", "TEST Item 1"); await press("wacat:pay");
  assert.deepEqual([db.shop_orders.length, rzp.length], [0, 0]);
  assert.match(texts().at(-1), /order नोट हो गया/); assert.match(texts().at(-1), /1 × TEST Item 1 — ₹100/);
  assert.ok(db.lead_events.some((e) => /no online payment/.test(e.text)));
});

test("a thing without a fixed price or sold out cannot be paid for here; 'Clear' empties the order; 'Pay' with nothing shows the list", async () => {
  shop({ ...KEYS, ...ON }, [{ name: "Gift box", price: "₹1,200 onwards", features: [], specs: [] }, { name: "Rasgulla", price: "₹400", badge: "Sold out", features: [], specs: [] }, { name: "Laddu", price: "300", features: [], specs: [] }]);
  await tap("wacat:c1", "Gift box"); assert.match(texts().at(-1), /payment नहीं हो सकता/);
  await tap("wacat:c2", "Rasgulla"); assert.match(texts().at(-1), /अभी खत्म/);
  await tap("wacat:c3", "Laddu"); assert.equal(kinds().at(-1), "button");
  await press("wacat:clear"); assert.match(texts().at(-1), /खाली कर दिया/);
  await press("wacat:pay"); assert.match(texts().at(-1), /पहले list से चुनिए/); assert.equal(kinds().at(-1), "list");
  assert.equal(db.shop_orders.length, 0);
});

test("the AI's two tools: its [[CATALOGUE]] mark sends the list after its words; its ORDER line of listed things gets the bill and the link", async () => {
  shop({ ...KEYS, ...ON }); ai = "ये रही हमारी list 👇\n[[CATALOGUE]]";
  await says("kuch dikhao jo aap bechte ho");
  assert.deepEqual(kinds(), ["text", "list"]); assert.equal(texts()[0], "ये रही हमारी list 👇", "the mark never reaches the customer");
  shop({ ...KEYS, ...ON }); ai = 'Ji, bill aur payment link abhi bhejta hoon. [[ORDER: {"kind":"order","name":"Ravi Kumar","items":[{"name":"TEST Item 1","qty":2,"price":"₹100"},{"name":"TEST Item 3","qty":1,"price":"₹300"}],"total":"₹500"}]]';
  await says("2 item 1 aur 1 item 3 de do");
  assert.deepEqual(kinds(), ["text", "text"]);
  assert.equal(db.shop_orders.length, 1); assert.equal(db.shop_orders[0].total_paise, 50000);
  assert.match(texts()[1], /https:\/\/rzp\.test\/l\/1/);
  assert.deepEqual([db.leads[0].name, db.leads[0].value_paise, db.leads[0].tags], ["Ravi Kumar", 50000, ["order"]], "the lead carries the order as before");
  // A thing that is not in the list: the old way (the owner confirms), no payment page.
  shop({ ...KEYS, ...ON }); ai = 'Ji. [[ORDER: {"kind":"order","name":"Ravi","items":[{"name":"Jalebi","qty":1,"price":"₹100"}],"total":"₹100"}]]';
  await says("1 jalebi"); assert.deepEqual([db.shop_orders.length, kinds()], [0, ["text"]]);
  // The mark with the switch off: taken out, no list.
  shop(KEYS); ai = "Ji 🙂\n[[CATALOGUE]]"; await says("list do"); assert.deepEqual([kinds(), texts()], [["text"], ["Ji 🙂"]]);
});

test("Razorpay gives no answer: the customer hears that nothing was paid, the row is void, the owner's keys stay", async () => {
  shop({ ...KEYS, ...ON }); rzpDown = true;
  await tap("wacat:c1"); await press("wacat:pay");
  assert.match(texts().at(-1), /कोई पैसा नहीं कटा/);
  assert.deepEqual([db.shop_orders.length, db.shop_orders[0].status, db.shop_orders[0].link_id], [1, "void", ""]);
});

test("the shop's settings cannot be read: the catalogue stays out of the way and the AI answers as before", async () => {
  shop({ ...KEYS, ...ON }); quiet = (m, t) => (t === "owner_prefs" ? 503 : null);
  await says("catalogue bhejo");
  assert.deepEqual([kinds(), asked], [["text"], 1]);
});

test("paid: the customer hears it on the official number, with the receipt; an order of the website's cart gets no such word", async () => {
  shop({ ...KEYS, ...ON });
  const x = { id: "33333333-3333-4333-8333-333333333333", token: "abcdef0123456789abcdef01", owner_id: owner, card_id: CARD, code: "W-TEST01", cart_key: `wa:${owner}:${FROM}`, shop: "TEST Asha Sweets", lines: [{ name: "TEST Item 1", qty: 2, price: "₹100", paise: 20000 }], total_paise: 20000, status: "paid", phone: `+${FROM}`, lang: "hi", test: false, paid_paise: 20000 };
  assert.equal(await W.tellPaid(x), true);
  assert.equal(texts().length, 1); assert.match(texts()[0], /Payment मिल गया — ₹200/); assert.match(texts()[0], /W-TEST01/); assert.match(texts()[0], /https:\/\/site\.test\/wo\/33333333-3333-4333-8333-333333333333\?t=abcdef0123456789abcdef01/);
  assert.equal(db.wa_messages.filter((m) => m.direction === "out").length, 1, "in the CRM log");
  shop({ ...KEYS, ...ON });
  assert.equal(await W.tellPaid({ ...x, cart_key: "browser-cart-key" }), false); assert.equal(sent.length, 0);
});

test("'Send my catalogue' from the CRM: on the official number as lists; off → told to switch on", async () => {
  shop({ ...KEYS, ...ON });
  const r = await W.sendCatalogueTo(owner, `+${FROM}`, { staffId: null });
  assert.deepEqual(r, { ok: true, via: "cloud", count: 1 }); assert.deepEqual(kinds(), ["list"]);
  assert.equal(db.wa_messages.filter((m) => m.direction === "out")[0].sender, "owner", "the staff's own sending, so the AI is quiet in that chat");
  shop({}); const off = await W.sendCatalogueTo(owner, `+${FROM}`); assert.equal(off.ok, false); assert.match(off.error, /Switch on/);
});
