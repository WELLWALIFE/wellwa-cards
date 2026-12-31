// Run: node --test src/lib/gm-tell-server.test.mjs
// "Tell the manager, it does it", the server part, against a stand-in for the database and stand-ins for the AI and for the app's own
// API, with the clock held still. It proves the flow: a sentence → a card → the owner's yes or no → the work, once → taking it back.
// It cannot prove that the AI reads a real sentence rightly, nor that the real API answers as the stand-in does: that is seen only on
// the live app, after migration 0129 has run.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";

/* ---------------- the clock ---------------- */
const RealDate = Date;
let NOW = RealDate.UTC(2026, 11, 24, 5, 0);            // Thursday 24 Dec 2026, 10:30 in India
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };
const MIN = 60_000, HOUR = 60 * MIN;
const later = (ms) => { NOW += ms; };

/* ---------------- the stand-in database ---------------- */
const TABLES = ["gm_commands", "cards", "poster_products", "ms_items", "ms_bills", "leads", "poster_profiles", "posters", "mgr_rules"];
const db = Object.fromEntries(TABLES.map((t) => [t, []]));
const DEFAULTS = { gm_commands: () => ({ source: "app", undo: null, can_undo: false, status: "waiting", result: {}, decided_at: null, claimed_at: null }), mgr_rules: () => ({ paused: false, last_at: null, last_text: "", last_ok: null }) };
let seq = 0, migrated = false;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const cmp = (a, b) => (typeof a === "number" || typeof a === "boolean" ? Number(a) - Number(b) : String(a).includes("T") && String(b).includes("T") ? RealDate.parse(a) - RealDate.parse(b) : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);
function holds(v, expr) {
  const [op, ...rest] = expr.split("."), arg = rest.join(".");
  if (op === "is") return arg === "null" ? v == null : v === (arg === "true");
  if (v == null) return false;
  if (op === "eq") return String(v) === arg;
  if (op === "neq") return String(v) !== arg;
  if (op === "gt") return cmp(v, typeof v === "number" ? Number(arg) : arg) > 0;
  if (op === "gte") return cmp(v, typeof v === "number" ? Number(arg) : arg) >= 0;
  if (op === "ilike") return new RegExp(`^${arg.split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`, "i").test(String(v));
  throw new Error(`the stand-in does not know "${op}"`);
}
const WORDS = new Set(["select", "order", "limit"]);
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), table = u.pathname.split("/").pop(), method = init.method ?? "GET", prefer = String(init.headers?.Prefer ?? "");
  const answer = (status, body) => new Response(body === null ? "" : JSON.stringify(body), { status });
  if (!db[table] || (!migrated && table === "gm_commands")) return answer(404, { code: "PGRST205", message: `Could not find the table 'public.${table}' in the schema cache` });
  const filters = [...u.searchParams].filter(([k]) => !WORDS.has(k));
  const fits = (r) => filters.every(([k, e]) => (k === "or" ? e.replace(/^\(|\)$/g, "").split(",").some((part) => { const [col, ...x] = part.split("."); return holds(r[col], x.join(".")); }) : holds(r[k], e)));
  const rows = () => db[table].filter(fits);
  if (method === "GET") {
    const order = (u.searchParams.get("order") ?? "").split(",").filter(Boolean).map((o) => o.split("."));
    const out = [...rows()].sort((a, b) => { for (const [k, dir] of order) { const c = cmp(a[k] ?? "", b[k] ?? ""); if (c) return dir === "desc" ? -c : c; } return 0; });
    return answer(200, out.slice(0, Number(u.searchParams.get("limit") ?? 1e9)));
  }
  const body = init.body ? JSON.parse(init.body) : null;
  if (method === "DELETE") { const hit = rows(); db[table] = db[table].filter((r) => !hit.includes(r)); return answer(200, prefer.includes("return=representation") ? hit : null); }
  if (method === "POST") { const fresh = { id: uuid(), created_at: new Date().toISOString(), ...(DEFAULTS[table]?.() ?? {}), ...body }; db[table].push(fresh); return answer(201, prefer.includes("return=representation") ? [fresh] : null); }
  if (method === "PATCH") { const hit = rows(); for (const r of hit) Object.assign(r, body); return answer(200, prefer.includes("return=representation") ? hit : null); }
  return answer(405, { message: "no" });
};

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const S = await jiti.import("./gm-tell-server.ts");

/* ---------------- a business, the AI, and the app's own API ---------------- */
const STAGES = ["new", "contacted", "interested", "follow_up", "visit_fixed", "visit_done", "converted", "lost"];
const ITEM0 = { kind: "accessory", category: "other", name: "", brand: "", model: "", variant: "", hsn: "", gst_bp: 1800, price_paise: 0, mrp_paise: 0, cost_paise: 0, barcode: "", qty: 0, low_qty: 0, fits: [], serial: false, warranty_months: 0, active: true };
let owners = 0;
/** A new account, with nothing in it. `w.routed` is what the AI answers next; `w.calls` is everything asked of the app's own API. */
function world({ hi = false } = {}) {
  const owner = `aaaaaaaa-aaaa-4aaa-8aaa-${String(++owners).padStart(12, "0")}`;
  const w = { owner, calls: [], routed: { kind: "none" }, heard: [], answer: "This month: ₹12,000", credits: 10, freeFix: false, plan: "growth", sitePlan: "growth", shopOpen: true, multi: false, combos: [], sent: true,
    team: [], crm: { names: {}, rules: {}, reviewAsk: false }, siteOps: null, fail: new Map(), tasks: [], selfs: [], days: [] };
  const ok = (data) => ({ ok: true, status: 200, data, error: "" });
  const no = (status, error, data = { error }) => ({ ok: false, status, data, error });
  const api = async (path, init = {}) => {
    const method = init.method ?? (init.json === undefined ? "GET" : "POST"), j = init.json ?? {}, [p] = path.split("?");
    w.calls.push({ path: p, method, json: init.json, ms: init.ms });
    const forced = w.fail.get(`${method} ${p}`);
    if (forced === "dead") return { ok: false, status: 0, data: null, error: "" };
    if (forced === "throw") throw new Error("boom");
    if (forced) return no(forced.status, forced.error, forced.data ?? { error: forced.error });
    if (p === "/api/poster/products") {
      if (j.id) { const row = db.poster_products.find((x) => x.id === j.id && x.user_id === owner); if (!row) return no(400, "not found"); const rest = { ...j }; delete rest.id; Object.assign(row, rest); return ok({ product: row }); }
      const row = { id: uuid(), user_id: owner, sort: 0, created_at: new Date().toISOString(), active: true, price: null, mrp: null, ...j }; db.poster_products.push(row); return ok({ product: row });
    }
    if (p === "/api/mobile/items" && method === "GET") return ok({ items: w.own.items });
    if (p === "/api/poster/calendar" && j.action === "offer") { w.own.offers.push(j); return ok({ ok: true }); }
    if (p === "/api/mobile/items") {
      const it = j.id ? db.ms_items.find((x) => x.id === j.id && x.owner_id === owner) : null;
      if (j.action === "adjust") { if (!it || it.serial) return no(400, "Pick a counted item."); it.qty = j.qty; return ok({ item: it }); }
      if (j.id) { if (!it) return no(404, "Not found."); const rest = { ...j }; delete rest.id; Object.assign(it, rest); return ok({ item: it }); }
      const fresh = { ...ITEM0, id: uuid(), owner_id: owner, ...j }; db.ms_items.push(fresh); return ok({ item: fresh });
    }
    if (p === "/api/mobile/bills") {
      const had = db.ms_bills.find((b) => b.owner_id === owner && b.client_id === j.client_id); if (had) return ok({ bill: had, sent: null });
      const gross = j.lines.reduce((a, l) => a + l.qty * l.price, 0), total = Math.round((gross - j.discount_paise - w.combos.reduce((a, c) => a + c.off, 0)) / 100) * 100, paid = j.payments.reduce((a, x) => a + x.paise, 0);
      if (paid > total) return no(400, "The money received is more than the bill.");
      if (j.kind === "sale" && total > paid && !j.customer_phone) return no(400, "For udhaar (money left), type the customer's mobile.");
      const bill = { id: uuid(), owner_id: owner, kind: j.kind, status: "open", code: `${j.kind === "estimate" ? "E" : "S"}-${db.ms_bills.length + 1}`, client_id: j.client_id, customer_name: j.customer_name, customer_phone: j.customer_phone, total_paise: total, balance_paise: j.kind === "sale" ? total - paid : 0, lines: j.lines, created_at: new Date().toISOString() };
      db.ms_bills.push(bill);
      if (j.kind === "sale") for (const l of j.lines) { const it = db.ms_items.find((x) => x.id === l.itemId); if (it) it.qty -= l.qty; }
      return ok({ bill, sent: null });
    }
    if (p === "/api/mobile/papers") { const x = { id: uuid(), code: "DC/1", total_paise: j.lines.reduce((a, l) => a + l.qty * l.price, 0) - j.discount_paise, status: "open" }; (w.own.papers ??= []).push({ ...x, sent: j }); return ok({ paper: x }); }
    const pap = p.match(/^\/api\/mobile\/papers\/([0-9a-f-]{36})$/);
    if (pap) { const x = (w.own.papers ?? []).find((y) => y.id === pap[1]); if (!x) return no(404, "Paper not found."); x.status = "cancelled"; return ok({ paper: x }); }
    const one = p.match(/^\/api\/mobile\/bills\/([0-9a-f-]{36})$/);
    if (one) {
      const bill = db.ms_bills.find((b) => b.id === one[1] && b.owner_id === owner); if (!bill) return no(404, "Bill not found.");
      if (j.action === "pay") { if (j.payment.paise > bill.balance_paise) return no(400, "Only that much is due."); bill.balance_paise -= j.payment.paise; bill.paid_by = j.payment.mode; return ok({ bill }); }
      if (j.action === "cancel") { if (bill.status === "cancelled") return no(400, "Already cancelled."); bill.status = "cancelled"; bill.cancel_reason = j.reason; return ok({ bill }); }
    }
    if (p === "/api/crm/lead" && method === "POST") {
      const had = db.leads.find((l) => l.owner_id === owner && l.phone === j.phone); if (had) return no(409, "This number is already in your leads.", { error: "This number is already in your leads.", id: had.id });
      const lead = { id: uuid(), owner_id: owner, name: j.name, phone: j.phone, alt_phone: "", city: j.city, status: "new", message: j.note, notes: "", updated_at: new Date().toISOString() }; db.leads.push(lead); return ok({ lead });
    }
    if (p === "/api/crm/lead" && method === "PATCH") {
      const lead = db.leads.find((l) => l.id === j.id && l.owner_id === owner); if (!lead) return no(404, "Lead not found.");
      if (j.note) lead.notes = `${lead.notes}${j.note}`;
      if (STAGES.includes(j.status)) { lead.status = j.status; lead.lost_reason = j.lost_reason ?? ""; }
      return ok({ lead });
    }
    if (p === "/api/crm/tasks") { w.tasks.push(j); return ok({ task: { id: uuid(), ...j } }); }
    if (p === "/api/manager") { if (j.action === "task_add") { w.tasks.push(j); return ok({ ok: true, sent: w.sent, made: 1 }); } if (j.action === "self_add") { w.selfs.push(j); return ok({ ok: true }); } }
    if (p === "/api/poster/idea") { if (method === "GET") return ok({ price: 2, credits: w.credits }); w.credits -= 2; return ok({ url: "/out/idea-1.jpg", caption: "A caption", hashtags: ["#offer", "#shop"], credits: w.credits }); }
    if (p === "/api/poster/remake") {
      if (method === "GET") return ok({ credits: w.credits, freeFix: w.freeFix, price: 1 });
      if (j.action === "make") return ok({ candidate: `/out/${j.profile}-${j.date}-c1.jpg?v=7`, ai: true, charged: j.fix ? 0 : 1, credits: w.credits });
      if (j.action === "keep") { const row = db.posters.find((x) => x.profile_id === j.profile && x.for_date === j.date); row.url = j.url.split("?")[0]; return ok({ poster: row }); }
    }
    if (p === "/api/poster/calendar") { w.days.push(j); return ok({ ok: true, overrides: j.overrides }); }
    if (p === "/api/ads/campaigns") return ok({ campaigns: w.own.ads, live: w.own.live });
    if (p === "/api/ads/status" || p === "/api/ads/update") { w.own.adCalls.push({ p, ...j }); return w.own.adFails ? no(400, "Connect Facebook first.") : ok({ ok: true }); }
    if (p === "/api/mobile/bills/remind") { w.own.remindAll += 1; return ok({ sent: 2, skipped: 1, manual: [] }); }
    if (/^\/api\/mobile\/bills\/[0-9a-f-]{36}$/.test(p) && j.action === "remind") { w.own.reminded.push(p.split("/").pop()); return ok(w.own.linked ? { sent: true } : { sent: false, link: "https://wa.me/919876500001?text=hi", error: "not linked" }); }
    if (p === "/api/mobile/purchases") { if (method === "GET") return ok({ purchases: w.own.purchases }); if (method === "PATCH") { w.own.cancelled.push(j.id); return ok({ ok: true }); } const id = uuid(); w.own.orders.push({ id, ...j }); return ok({ ok: true, id, total_paise: j.lines.reduce((a, l) => a + l.qty * l.cost, 0), order: true }); }
    if (p === "/api/social/accounts") return ok({ accounts: w.soc.accounts });
    if (p === "/api/google/status") return ok(w.soc.google);
    if (p === "/api/poster/today") return w.soc.today ? ok({ poster: w.soc.today }) : no(402, "plan", { error: "plan" });
    if (p === "/api/social/post-status") return ok({ posted: w.soc.posted });
    if (p === "/api/poster/caption") { if (j.ai) return ok({ caption: "Fresh sweets today! #sweets" }); w.soc.today.caption = j.caption; return ok({ caption: j.caption }); }
    if (p === "/api/social/post") return ok({ ok: true, results: j.account_ids.map((id) => ({ id, ok: !w.soc.badPost.includes(id), ...(w.soc.badPost.includes(id) ? { error: "Please reconnect this account." } : {}) })) });
    if (p === "/api/google/post") return w.soc.googleFails ? no(502, "Google session expired — reconnect.") : ok({ ok: true, name: "posts/1" });
    if (p === "/api/social/reviews") { if (method === "GET") return ok({ items: w.soc.items }); w.soc.sent.push(j); return ok({ ok: true }); }
    if (p === "/api/social/reviews/draft") return ok({ reply: `Thank you, ${j.author}!` });
    if (p === "/api/biz" && method === "DELETE") { w.own.gone.push(path.split("id=")[1]); return ok({ ok: true }); }
    if (p === "/api/biz" && j.kind === "ticket") { const id = uuid(); w.own.tickets.push({ id, ...j.record }); return ok({ record: { id, ...j.record } }); }
    if (p === "/api/biz") { w.soc.blogs.push(j); return ok({ record: { id: uuid(), ...j.record } }); }
    if (p === "/api/card/facts") {
      if (method === "PATCH") { if (!w.biz.profile) return no(409, "Please finish About you first."); const f = j.facts ?? {}; w.biz.facts = { ...w.biz.facts, ...f, social: { ...w.biz.facts.social, ...(f.social ?? {}) } }; return ok({ facts: w.biz.facts }); }
      return ok({ setup: { ...w.biz.meta }, facts: w.biz.facts });
    }
    return no(404, `the stand-in has no ${method} ${p}`);
  };
  w.hands = {
    api,
    route: async (system, input) => { w.heard.push(input); return w.routed; },
    siteOps: async (card, words, lang) => { w.calls.push({ siteOps: words, lang }); return w.siteOps; },
    answer: async () => w.answer,
    gform: async (about) => { w.calls.push({ gform: about }); if (w.gform === null) throw new Error("down"); return w.gform ?? ""; },
    team: async () => ({ people: w.team }),
    shop: async () => ({ open: w.shopOpen, items: db.ms_items.filter((i) => i.owner_id === owner && i.active !== false), multi: w.multi, gstOn: false, stateCode: "06", combos: w.combos }),
    crm: async () => w.crm,
    plan: async () => w.plan,
    sitePlan: async () => w.sitePlan,
    seoFacts: async () => w.seoFacts, seoWords: async (f) => { w.calls.push({ seoWords: f }); return w.seoWords; },
    bizMeta: async (patch) => { if (!w.biz.metaOk) return false; w.metaWrites.push(patch); for (const [k, v] of Object.entries(patch)) if (k !== "aboutMade") w.biz.meta[k] = v; if ("about" in patch) w.biz.meta.aboutGuessed = false; return true; },
  };
  w.biz = { profile: true, metaOk: true, meta: { address: "", about: "", map: "", gstin: "", aboutGuessed: false }, facts: { hours: "", upi: "", whatsapp: "", since: "", areas: "", social: {} } };
  w.metaWrites = [];
  w.soc = { accounts: [], google: { connected: false, status: "none" }, today: { id: uuid(), title: "Fresh today", caption: null }, posted: {}, badPost: [], googleFails: false, items: [], sent: [], blogs: [], blog: { title: "How to keep sweets fresh", body: `## Storing\n\n${"Keep them in a cool and dry place. ".repeat(20)}` } };
  w.own = { ads: [], live: {}, adCalls: [], adFails: false, offers: [], remindAll: 0, reminded: [], tickets: [], gone: [], linked: true, items: [], purchases: [], orders: [], cancelled: [] };
  w.hands.blog = async (topic) => { w.calls.push({ blog: topic }); return w.soc.blog; };
  /** A request's own context, as the route makes one for every request. */
  w.ctx = () => S.ctxOf(owner, hi, w.hands);
  w.say = (text, prev) => S.tellSay(w.ctx(), text, prev);
  w.does = (...actions) => { w.routed = { kind: "do", actions }; return w.say("do it"); };
  w.yes = (id) => S.tellYes(w.ctx(), id);
  w.no = (id) => S.tellNo(w.ctx(), id);
  w.undo = (id) => S.tellUndo(w.ctx(), id);
  w.sent = () => w.calls.filter((c) => c.path);
  w.row = (id) => db.gm_commands.find((r) => r.id === id);
  w.mine = () => db.gm_commands.filter((r) => r.owner_id === owner);
  w.bills = () => db.ms_bills.filter((b) => b.owner_id === owner);
  w.item = (x) => { const it = { ...ITEM0, id: uuid(), owner_id: owner, created_at: new Date().toISOString(), ...x }; db.ms_items.push(it); return it; };
  w.product = (x) => { const p = { id: uuid(), user_id: owner, sort: 0, created_at: new Date().toISOString(), active: true, price: null, mrp: null, ...x }; db.poster_products.push(p); return p; };
  w.lead = (x) => { const l = { id: uuid(), owner_id: owner, name: "", phone: "", alt_phone: "", city: "", status: "new", updated_at: new Date().toISOString(), ...x }; db.leads.push(l); return l; };
  w.bill = (x) => { const b = { id: uuid(), owner_id: owner, kind: "sale", status: "open", code: `S-${db.ms_bills.length + 1}`, customer_name: "", customer_phone: "", total_paise: 0, balance_paise: 0, created_at: new Date().toISOString(), ...x }; db.ms_bills.push(b); return b; };
  w.site = (data = {}) => { const c = { id: uuid(), owner_id: owner, username: `shop${owners}`, active: true, created_at: new Date().toISOString(), data: { name: "Asha", jobTitle: "Owner", company: "Asha Store", tagline: "Since 1990", about: "A shop.", themeColor: "#112233", language: "en", pages: [{ slug: "home", label: "Home", blocks: [] }], ...data } }; db.cards.push(c); return c; };
  w.poster = (style = "signature-ai") => { const prof = { id: uuid(), user_id: owner, name: "Asha Store", is_default: true, created_at: new Date().toISOString() }; db.poster_profiles.push(prof); const day = new RealDate(NOW + 5.5 * HOUR).toISOString().slice(0, 10); db.posters.push({ id: uuid(), profile_id: prof.id, for_date: day, style, url: "/out/today.jpg" }); return { prof, day }; };
  return w;
}
const card1 = async (w, ...actions) => { const r = await w.does(...actions); assert.equal(r.kind, "cards", JSON.stringify(r)); assert.equal(r.rows.length, 1, JSON.stringify(r)); return r.rows[0]; };
const note1 = async (w, ...actions) => { const r = await w.does(...actions); assert.equal(r.kind, "cards", JSON.stringify(r)); assert.deepEqual(r.rows, []); assert.equal(r.notes.length, 1); return r.notes[0]; };
const ask1 = async (w, ...actions) => { const r = await w.does(...actions); assert.equal(r.kind, "ask", JSON.stringify(r)); return r.text; };

/* ---------------- the tests ---------------- */
test("before the database step has run it says so, and afterwards it is there", async () => {
  assert.equal(await S.tellReady(), false);
  migrated = true;
  assert.equal(await S.tellReady(), true);
});

test("the set-up step by step: the page's own sentences ask no AI, \"not now\" is kept and the next step told, and a step that is done meanwhile is not put aside", async () => {
  const { NO_FACTS } = await jiti.import("./setup-all.ts");
  const w = world(), kept = [];
  let facts = { ...NO_FACTS, business: { name: false, kind: false }, mobile: true, values: { address: "", about: "", map: "", hours: "", upi: "" }, skip: [] };
  w.hands.setup = async () => facts; w.hands.name = async () => "Meera";
  w.hands.setupSkip = async (keys, on) => { kept.push([keys, on]); return [...facts.skip, ...keys]; };
  const one = await w.say("Take me through my set-up");
  assert.equal(w.heard.length, 0, "no AI is asked");
  assert.match(one.text, /Do this now \(1\. You and your business\):/); assert.equal(one.link.href, "/poster/onboard?step=kind"); assert.deepEqual(kept, []);
  const two = await w.say(one.next[1].say);
  assert.deepEqual(kept, [[["business"], true]]); assert.match(two.text, /not now\. Do it from the Set-up page/); assert.match(two.text, /Address/); assert.equal(two.next[0].fill, "Our address is: ");
  // the owner's own words, read by the AI
  facts = { ...facts, skip: ["business"] };
  w.routed = { kind: "start", skip: true };
  await w.say("leave this one"); assert.deepEqual(kept.at(-1), [["where"], true]);
  // done meanwhile: the button of an older answer puts nothing aside
  facts = { ...facts, values: { ...facts.values, address: "12 Main Road" } };
  const n = kept.length, on = await w.say("Not now: Address");
  assert.equal(kept.length, n); assert.match(on.text, /Google Maps/);
  // it could not be kept: said so, and nothing is called put aside
  w.hands.setupSkip = async () => null;
  assert.match((await w.say("Not now: Location on Google Maps")).text, /was not kept/);
  // the set-up could not be read at all: the page is pointed to
  w.hands.setup = async () => { throw new Error("down"); };
  assert.equal((await w.say("Tell me the next step")).link.href, "/poster/setup/all");
});

test("a question is answered from the records, a greeting is greeted, and nothing is written down", async () => {
  const w = world();
  w.routed = { kind: "answer" };
  assert.deepEqual(await w.say("How much did we sell?"), { kind: "text", text: "This month: ₹12,000" });
  w.routed = { kind: "hello" };
  assert.equal((await w.say("namaste")).kind, "text");
  w.routed = { kind: "ask", question: "Which product?" };
  assert.deepEqual(await w.say("change the price"), { kind: "ask", text: "Which product?" });
  w.routed = { kind: "cannot", screen: "setup" };
  assert.deepEqual(await w.say("change my phone number"), { kind: "text", text: "I cannot do this myself yet.", link: { href: "/poster/setup/all", label: "Set-up" }, open: true });
  w.routed = { kind: "open", screen: "website" };
  assert.deepEqual(await w.say("open the website editor"), { kind: "text", text: "All right.", link: { href: "/poster/website/edit", label: "Website editor" }, open: true });
  w.routed = "I think you should…";
  assert.equal((await w.say("hmm")).kind, "text");
  assert.equal(w.mine().length, 0);
  assert.equal(w.sent().length, 0);
});

test("the AI is told the business's own names, and an answer to its question goes with what was said before", async () => {
  const w = world();
  w.site(); w.product({ name: "Face Wash" }); w.item({ name: "Ceiling Fan" }); w.team = [{ id: uuid(), name: "Sunil" }]; w.crm.names = { converted: "Sold" };
  w.routed = { kind: "hello" };
  await w.say("ceiling wala", { said: "fan ka daam 950 karo", asked: "Which fan?" });
  const heard = w.heard[0];
  assert.match(heard, /BUSINESS: Asha Store/);
  assert.match(heard, /PRODUCTS \(website\): Face Wash/);
  assert.match(heard, /ITEMS \(bill book\): Ceiling Fan/);
  assert.match(heard, /TEAM: Sunil/);
  assert.match(heard, /converted = Sold/);
  assert.match(heard, /EARLIER the owner said: "fan ka daam 950 karo"/);
  assert.match(heard, /OWNER: "ceiling wala"/);
});

test("a price: shown for the website and the bill book, done on yes, done once, and taken back", async () => {
  const w = world();
  const p = w.product({ name: "Face Wash", price: "₹249", mrp: "299" }), it = w.item({ name: "Face Wash", brand: "Asha", price_paise: 24900, mrp_paise: 29900, cost_paise: 15000, gst_bp: 500, hsn: "3401", barcode: "890" });
  const row = await card1(w, { do: "price", name: "face wash", price: 275 });
  assert.equal(row.status, "waiting");
  assert.deepEqual(row.card.lines, ["In Products: ₹249 → ₹275", "In the bill book: ₹249 → ₹275"]);
  assert.equal(row.card.undo, true);
  assert.equal("plan" in row, false);                         // what the app found is never sent to the screen
  assert.equal("undo" in row, false);
  assert.equal(w.sent().length, 0);                           // nothing is done before the yes
  assert.equal(p.price, "₹249");

  const done = await w.yes(row.id);
  assert.equal(done.status, "done");
  assert.equal(done.result.sync, "products");
  assert.equal(done.can_undo, true);
  assert.equal(p.price, "275");
  assert.equal(it.price_paise, 27500);
  const [toSite, toBook] = w.sent();
  assert.deepEqual(toSite.json, { id: p.id, price: "275" });  // only the price: the product's other fields are not touched
  // The bill book saves a whole item, so the whole item is sent, as it stood, with the new price.
  assert.deepEqual(toBook.json, { id: it.id, kind: "accessory", category: "other", name: "Face Wash", brand: "Asha", model: "", variant: "", price_paise: 27500, mrp_paise: 29900, cost_paise: 15000, barcode: "890", low_qty: 0, fits: [], warranty_months: 0, gst_bp: 500, hsn: "3401", serial: false });

  assert.equal((await w.yes(row.id)).status, "done");         // a second tap
  assert.equal(w.sent().length, 2);

  const back = await w.undo(row.id);
  assert.equal(back.status, "undone");
  assert.equal(back.can_undo, false);
  assert.equal(back.result.sync, "products");
  assert.equal(p.price, "₹249");
  assert.equal(it.price_paise, 24900);
  assert.equal(it.mrp_paise, 29900);
  await w.undo(row.id);
  assert.equal(w.sent().length, 4);                           // taken back once
});

test("a price: with an MRP, a tail like /kg, only one place, the same price, and what changed meanwhile", async () => {
  const w = world();
  const p = w.product({ name: "Paneer", price: "400/kg", mrp: "450" }), it = w.item({ name: "Paneer", price_paise: 40000, mrp_paise: 45000 });
  const a = await card1(w, { do: "price", name: "paneer", price: 420, mrp: 480 });
  assert.deepEqual(a.card.lines, ["In Products: ₹400/kg → ₹420/kg", "MRP in Products: ₹450 → ₹480", "In the bill book: ₹400 → ₹420", "MRP in the bill book: ₹450 → ₹480"]);
  await w.yes(a.id);
  assert.deepEqual([p.price, p.mrp, it.price_paise, it.mrp_paise], ["420/kg", "480", 42000, 48000]);
  // The owner changes the website price by hand: taking it back leaves that alone, and still puts the bill book right.
  p.price = "430/kg";
  const back = await w.undo(a.id);
  assert.equal(back.status, "undone");
  assert.match(back.result.text, /price in Products was changed again/);
  assert.equal(p.price, "430/kg");
  assert.deepEqual([it.price_paise, it.mrp_paise], [40000, 45000]);

  const only = await card1(w, { do: "price", name: "paneer", price: 410, where: "bill" });
  assert.deepEqual(only.card.lines, ["In the bill book: ₹400 → ₹410"]);
  assert.match((await note1(w, { do: "price", name: "paneer", price: 430, where: "site" })).text, /already ₹430/);
  assert.match((await card1(w, { do: "price", name: "paneer", price: 500, where: "bill" })).card.warn[0], /above the MRP \(₹450\)/);
  assert.match(await ask1(w, { do: "price", name: "paneer", price: null }), /new price of paneer/);
  assert.match(await ask1(w, { do: "price", name: "paneer", price: 500, mrp: 450 }), /MRP is lower/);
  assert.match(await ask1(w, { do: "price", name: "ghee", price: 500 }), /could not find "ghee"/);
});

test("two that fit the name: it asks which, and nothing is kept; a sentence with several things waits until all of it is clear", async () => {
  const w = world();
  w.product({ name: "Face Wash Neem", price: "199" }); w.product({ name: "Face Wash Rose", price: "249" });
  const q = await ask1(w, { do: "price", name: "face wash", price: 275 });
  assert.match(q, /"face wash" fits 2 — which one\? 1\) Face Wash Neem \(₹199\)  2\) Face Wash Rose \(₹249\)/);
  assert.equal(w.mine().length, 0);
  const r = await w.does({ do: "remind", title: "Call the bank" }, { do: "price", name: "face wash rose", price: null }, { do: "remind", title: "Pay rent" });
  assert.equal(r.kind, "ask");
  assert.equal(w.mine().length, 0);
  const three = await w.does({ do: "remind", title: "Call the bank" }, { do: "price", name: "face wash rose", price: 260 }, { do: "product_off", name: "ghee" });
  assert.equal(three.kind, "ask");                              // "ghee" is not there: asked, nothing kept
  const two = await w.does({ do: "remind", title: "Call the bank" }, { do: "price", name: "face wash rose", price: 249 });
  assert.equal(two.rows.length, 1);                             // the reminder waits for a yes
  assert.equal(two.notes.length, 1);                            // the price is already that
  assert.equal(w.mine().length, 1);
});

test("a new product, and a product taken off the website: neither is ever deleted", async () => {
  const w = world();
  const row = await card1(w, { do: "product_add", name: "Aloe Gel", price: 199, mrp: 249, about: "For dry skin" });
  assert.match(row.card.lines[0], /Aloe Gel — ₹199 \(MRP ₹249\)/);
  const done = await w.yes(row.id);
  assert.equal(done.result.sync, "products");
  assert.deepEqual(w.sent()[0].json, { name: "Aloe Gel", price: "199", mrp: "249", benefits: ["For dry skin"] });
  const made = db.poster_products.find((x) => x.name === "Aloe Gel");
  assert.equal(made.active, true);
  await w.undo(row.id);
  assert.equal(made.active, false);
  assert.equal(db.poster_products.includes(made), true);
  assert.match((await note1(w, { do: "product_add", name: "aloe gel", price: 150 })).text, /already in your products/);

  made.active = true;
  const off = await card1(w, { do: "product_off", name: "aloe" });
  assert.equal(off.card.title, "This product will be switched off: Aloe Gel");
  assert.equal(off.card.lines[0], "A product that is off does not show on the website.");
  assert.equal((await w.yes(off.id)).result.sync, "products");
  assert.equal(made.active, false);
  assert.equal((await w.undo(off.id)).status, "undone");
  assert.equal(made.active, true);
  made.active = false;
  assert.match(await ask1(w, { do: "product_off", name: "aloe" }), /could not find "aloe"/);        // already off
});

test("the website follows the list by itself (told on WhatsApp, no screen is open to do it), and the list follows the website", async () => {
  const w = world(), it = (name, x = {}) => ({ name, features: [], specs: [], ...x });
  const p = w.product({ name: "Face Wash", price: "249", mrp: "299" });
  const c = w.site({ botKnowledge: "Asha Store.\nProducts: Face Wash — ₹249 | Soap — ₹40", pages: [{ id: "h", slug: "home", label: "Home", blocks: [{ id: "a", kind: "about", title: "", body: "The Face Wash is ₹249 only." }] },
    { id: "p", slug: "products", label: "Products", blocks: [{ id: "b", kind: "product", title: "", items: [it("Face Wash", { price: "₹249", mrp: "₹299" }), it("Soap", { price: "₹40" })] }] }] });
  const shown = () => c.data.pages.find((x) => x.slug === "products").blocks[0].items.map((x) => `${x.name} ${x.price ?? ""}`.trim());
  const a = await card1(w, { do: "price", name: "face wash", price: 275 });
  await w.yes(a.id);
  assert.deepEqual([p.price, shown()], ["275", ["Face Wash ₹275", "Soap ₹40"]]);
  assert.match(c.data.pages[0].blocks[0].body, /₹275 only/); assert.match(c.data.botKnowledge, /Face Wash — ₹275 \| Soap — ₹40/);
  await w.undo(a.id);
  assert.deepEqual([p.price, shown()], ["249", ["Face Wash ₹249", "Soap ₹40"]]);

  const add = await card1(w, { do: "product_add", name: "Aloe Gel", price: 199 });
  await w.yes(add.id);
  assert.deepEqual(shown(), ["Face Wash ₹249", "Soap ₹40", "Aloe Gel ₹199"]);
  const off = await card1(w, { do: "product_off", name: "aloe" });
  await w.yes(off.id);
  assert.deepEqual(shown(), ["Face Wash ₹249", "Soap ₹40"]);
  await w.undo(off.id);
  assert.deepEqual(shown(), ["Face Wash ₹249", "Soap ₹40", "Aloe Gel ₹199"]);

  // The website changed by telling: the price list of the owner takes the price; taken back, it takes the old one again.
  w.siteOps = { ops: [{ op: "set_item", id: "b", index: 0, price: "₹260" }], summary: "Price changed" };
  const e = await card1(w, { do: "site_edit", words: "face wash 260 on the website" });
  await w.yes(e.id);
  assert.deepEqual([shown()[0], p.price], ["Face Wash ₹260", "260"]);
  assert.match(c.data.pages[0].blocks[0].body, /₹260 only/);
  await w.undo(e.id);
  assert.deepEqual([shown()[0], p.price], ["Face Wash ₹249", "249"]);
  // Two websites and none chosen as the main one: neither is touched.
  w.site(); const b = await card1(w, { do: "price", name: "face wash", price: 280 }); await w.yes(b.id);
  assert.deepEqual([p.price, shown()[0]], ["280", "Face Wash ₹249"]);
});

test("a new bill-book item, and the stock count: more pieces are added to what stands at the yes, not at the card", async () => {
  const w = world();
  assert.match(await ask1(w, { do: "item_add", name: "LED Bulb 9W", price: null }), /selling price/);
  const add = await card1(w, { do: "item_add", name: "LED Bulb 9W", price: 90, qty: 40 });
  await w.yes(add.id);
  assert.deepEqual(w.sent()[0].json, { kind: "accessory", category: "other", name: "LED Bulb 9W", price_paise: 9000, gst_bp: 1800, qty: 40 });
  const bulb = db.ms_items.find((x) => x.name === "LED Bulb 9W");
  assert.match((await note1(w, { do: "item_add", name: "led bulb 9w", price: 95 })).text, /already in the bill book/);

  const more = await card1(w, { do: "stock", name: "bulb", mode: "add", qty: 10 });
  assert.equal(more.card.lines[0], "40 → 50");
  bulb.qty = 38;                                                // two are sold before the owner taps yes
  const done = await w.yes(more.id);
  assert.equal(bulb.qty, 48);
  assert.match(done.result.text, /38 to 48/);
  bulb.qty = 45;                                                // three more are sold
  await w.undo(more.id);
  assert.equal(bulb.qty, 35);                                   // the ten come off again, the sales stay

  const set = await card1(w, { do: "stock", name: "bulb", mode: "set", qty: 30 });
  await w.yes(set.id);
  assert.equal(bulb.qty, 30);
  bulb.qty = 29;
  const left = await w.undo(set.id);
  assert.equal(left.status, "done");                            // counted again since: left alone, and not offered again
  assert.equal(left.can_undo, false);
  assert.equal(bulb.qty, 29);

  assert.match(await ask1(w, { do: "stock", name: "bulb", mode: "less", qty: 60 }), /Only 29/);
  assert.match(await ask1(w, { do: "stock", name: "bulb", mode: "set", qty: null }), /What count/);
  assert.match((await note1(w, { do: "stock", name: "bulb", mode: "set", qty: 29 })).text, /already 29/);
  w.item({ name: "Phone X", serial: true });
  assert.equal((await note1(w, { do: "stock", name: "phone x", mode: "set", qty: 3 })).link.href, "/poster/mobile/items");
  w.multi = true;
  assert.match((await note1(w, { do: "stock", name: "bulb", mode: "set", qty: 3 })).text, /more than one branch/);
  w.shopOpen = false;
  assert.equal((await note1(w, { do: "item_add", name: "Fan", price: 100 })).link.href, "/poster/plan");

  // Taking a new item back switches it off; it is never deleted.
  w.shopOpen = true; w.multi = false;
  await w.undo(add.id);
  assert.equal(bulb.active, false);
  assert.equal(db.ms_items.includes(bulb), true);
});

test("the website: the change is shown, saved on yes, and taken back only while nothing else has touched the website", async () => {
  const w = world();
  w.sitePlan = "free";
  assert.equal((await note1(w, { do: "site_edit", words: "write closed on Sunday" })).link.href, "/poster/plan");
  assert.equal(w.calls.length, 0);                              // the AI is not even asked
  w.sitePlan = "growth";
  assert.equal((await note1(w, { do: "site_edit", words: "write closed on Sunday" })).link.href, "/poster/card/build");
  const site = w.site();
  assert.match((await note1(w, { do: "site_edit", words: "write closed on Sunday" })).text, /AI did not answer/);

  w.siteOps = { ops: [{ op: "set_notice", text: "Closed on Sunday" }], summary: "A notice" };
  const row = await card1(w, { do: "site_edit", words: "write closed on Sunday" });
  assert.deepEqual(w.calls.at(-1), { siteOps: "write closed on Sunday", lang: "en" });
  assert.deepEqual(row.card.lines, ['Notice on: "Closed on Sunday"']);
  assert.equal(site.data.notice, undefined);
  const done = await w.yes(row.id);
  assert.equal(done.status, "done");
  assert.deepEqual(done.result.link, { href: `/c/${site.username}`, label: "See the website" });
  assert.equal(site.data.notice.text, "Closed on Sunday");
  assert.equal(site.name, "Asha");                              // the card's own columns are written as the app writes them
  assert.equal(site.theme_color, "#112233");
  assert.equal(done.can_undo, true);

  const back = await w.undo(row.id);
  assert.equal(back.status, "undone");
  assert.equal(site.data.notice, undefined);
  assert.equal(w.row(row.id).undo, null);                       // the old website is not kept once it is back

  // A second change: the first one's way back is dropped, the second can be taken back until the owner edits the website himself.
  const one = await card1(w, { do: "site_edit", words: "write closed on Sunday" });
  await w.yes(one.id);
  w.siteOps = { ops: [{ op: "set_notice", text: "Open all days" }], summary: "" };
  const two = await card1(w, { do: "site_edit", words: "write open all days" });
  await w.yes(two.id);
  assert.equal(w.row(one.id).can_undo, false);
  assert.equal(w.row(one.id).undo, null);
  site.data = { ...site.data, tagline: "Edited by hand" };
  const left = await w.undo(two.id);
  assert.equal(left.status, "done");
  assert.equal(left.can_undo, false);
  assert.match(left.result.text, /changed again after this/);
  assert.equal(site.data.tagline, "Edited by hand");
  assert.equal(site.data.notice.text, "Open all days");
});

test("the website: the business name is not changed from here, and its traps are said on the card", async () => {
  const w = world({ hi: true });
  const site = w.site({ language: "hi", site: { hero: { slides: [{}, {}] } } });
  w.siteOps = { ops: [{ op: "set_identity", company: "New Name" }], summary: "" };
  const n = await note1(w, { do: "site_edit", words: "naam New Name kar do" });
  assert.equal(n.link.href, "/poster/setup/all");
  assert.deepEqual(w.calls.at(-1), { siteOps: "naam New Name kar do", lang: "hi" });       // the website's own language, not the screen's
  w.siteOps = { ops: [{ op: "set_identity", company: "New Name", tagline: "शहर की सबसे अच्छी दुकान" }, { op: "set_hero", headline: "स्वागत है" }], summary: "" };
  const row = await card1(w, { do: "site_edit", words: "tagline badlo" });
  assert.equal(row.card.warn.length, 2);                        // the sliding banners, and the name
  await w.yes(row.id);
  assert.equal(site.data.company, "Asha Store");
  assert.equal(site.data.tagline, "शहर की सबसे अच्छी दुकान");
});

test("a bill: the card shows every line and the total, the yes makes one bill, and it can be cancelled", async () => {
  const w = world();
  const fan = w.item({ name: "Ceiling Fan", price_paise: 240000, qty: 5 }), bulb = w.item({ name: "LED Bulb", price_paise: 4000, qty: 100 });
  const row = await card1(w, { do: "bill", type: "sale", customer: "Asha", phone: "", lines: [{ name: "fan", alt: "", qty: 2, price: null }, { name: "bulb", alt: "", qty: 3, price: null }], paid: "cash", discount: 20 });
  assert.deepEqual(row.card.lines, ["Customer: Asha", "2 × Ceiling Fan @ ₹2,400 = ₹4,800", "3 × LED Bulb @ ₹40 = ₹120", "Discount: ₹20", "Total: ₹4,900", "Paid in full: cash", "The stock goes down as soon as the bill is made.", "No message goes to the customer."]);
  assert.equal(w.bills().length, 0);

  const [a, b] = await Promise.all([w.yes(row.id), w.yes(row.id)]);                          // two taps at once
  const posts = w.sent().filter((c) => c.path === "/api/mobile/bills");
  assert.equal(posts.length, 1);
  assert.deepEqual(posts[0].json, { kind: "sale", client_id: `gm-${row.id}`, customer_name: "Asha", customer_phone: "", discount_paise: 2000, send: false,
    lines: [{ itemId: fan.id, name: "Ceiling Fan", qty: 2, price: 240000, discount: 0 }, { itemId: bulb.id, name: "LED Bulb", qty: 3, price: 4000, discount: 0 }], payments: [{ mode: "cash", paise: 490000, ref: "" }] });
  assert.ok([a.status, b.status].includes("done"));
  const done = await w.yes(row.id);
  assert.match(done.result.text, /The bill is made: S-\d+ — ₹4,900, paid in full/);
  assert.equal(fan.qty, 3);
  const bill = db.ms_bills.at(-1);
  const back = await w.undo(row.id);
  assert.equal(back.status, "undone");
  assert.equal(bill.status, "cancelled");
  assert.match(bill.cancel_reason, /AI Manager/);
});

test("a bill: on credit needs the customer's number, an estimate takes no money, and what it will not do itself", async () => {
  const w = world();
  const fan = w.item({ name: "Ceiling Fan", price_paise: 240000, qty: 1 });
  const line = (x = {}) => ({ name: "fan", alt: "", qty: 2, price: null, ...x });
  const bill = (x = {}) => ({ do: "bill", type: "sale", customer: "Asha", phone: "", lines: [line()], paid: "", discount: 0, ...x });
  assert.match(await ask1(w, bill()), /cash \/ UPI \/ card \/ bank/);
  assert.match(await ask1(w, bill({ phone: "12345" })), /10-digit/);
  const credit = await card1(w, bill({ phone: "98765 43210" }));
  assert.ok(credit.card.lines.includes("On credit: ₹4,800 stays due"));
  assert.match(credit.card.warn[0], /only 1 are in stock; the bill is for 2/);
  await w.yes(credit.id);
  assert.equal(w.sent().at(-1).json.customer_phone, "+919876543210");
  assert.deepEqual(w.sent().at(-1).json.payments, []);
  assert.equal(db.ms_bills.at(-1).balance_paise, 480000);

  // The number comes from the CRM only for exactly that name.
  w.lead({ name: "Asha Devi", phone: "+919000011111" });
  assert.equal((await w.does(bill())).kind, "ask");
  w.lead({ name: "Asha", phone: "+919000022222" });
  const known = await card1(w, bill());
  assert.match(known.card.lines[0], /Customer: Asha — 90000 22222 \(number from the CRM\)/);

  const est = await card1(w, bill({ type: "estimate", paid: "cash" }));
  assert.equal(est.card.title, "An estimate will be made");
  assert.equal(est.card.lines.some((l) => /stock goes down|Paid/.test(l)), false);
  const made = await w.yes(est.id);
  assert.match(made.result.text, /The estimate is made/);
  assert.deepEqual(w.sent().at(-1).json.payments, []);
  assert.equal(fan.qty, -1);                                     // only the credit sale took stock, the estimate did not

  const typed = await card1(w, bill({ paid: "upi", lines: [line({ name: "Fitting charge", qty: 1, price: 300 })] }));
  await w.yes(typed.id);
  assert.deepEqual(w.sent().at(-1).json.lines, [{ itemId: "", name: "Fitting charge", qty: 1, price: 30000, discount: 0 }]);
  assert.match(await ask1(w, bill({ paid: "upi", lines: [line({ name: "Fitting charge" })] })), /not among the bill-book items/);
  w.item({ name: "Phone X", serial: true, price_paise: 1500000 });
  assert.equal((await note1(w, bill({ paid: "cash", lines: [line({ name: "phone x" })] }))).link.href, "/poster/mobile/bill");
  w.multi = true;
  assert.match((await note1(w, bill({ paid: "cash" }))).text, /more than one branch/);
});

test("a challan, an order and a proforma are papers: made on yes in their own place, never a bill, and cancelled there", async () => {
  const w = world();
  const fan = w.item({ name: "Ceiling Fan", price_paise: 240000, qty: 1 });
  const row = await card1(w, { do: "bill", type: "challan", customer: "Asha", phone: "", lines: [{ name: "fan", alt: "", qty: 2, price: null }], paid: "cash", discount: 0 });
  assert.match(row.card.title, /challan/); assert.match(row.card.warn[0], /the challan is for 2/);
  assert.ok(row.card.lines.some((l) => /stock goes down as soon as the challan/.test(l))); assert.ok(!row.card.lines.some((l) => /Paid|credit/.test(l)));
  assert.equal(w.own.papers, undefined);
  const done = await w.yes(row.id);
  assert.equal(w.bills().length, 0); assert.equal(w.own.papers.length, 1);
  assert.deepEqual(w.own.papers[0].sent, { kind: "challan", client_id: `gm-${row.id}`, lines: [{ itemId: fan.id, name: "Ceiling Fan", qty: 2, price: 240000, discount: 0 }], party_name: "Asha", party_phone: "", discount_paise: 0, meta: { purpose: "sale" } });
  assert.match(done.result.text, /challan is made: DC\/1/); assert.match(done.result.link.href, /\/poster\/mobile\/papers\//);
  assert.equal((await w.undo(row.id)).status, "undone"); assert.equal(w.own.papers[0].status, "cancelled");
  // Whose it is must be said; an IMEI item may be on an order but not on a challan from here.
  assert.equal((await w.does({ do: "bill", type: "order", customer: "", phone: "", lines: [{ name: "fan", alt: "", qty: 1, price: null }], paid: "", discount: 0 })).kind, "ask");
  w.item({ name: "Phone Z", price_paise: 100000, qty: 0, serial: true });
  const z = (type) => ({ do: "bill", type, customer: "Asha", phone: "", lines: [{ name: "Phone Z", alt: "", qty: 1, price: null }], paid: "", discount: 0 });
  assert.match((await card1(w, z("order"))).card.title, /order/); assert.equal((await note1(w, z("challan"))).link.href, "/poster/mobile/papers");
});

test("a bill is never made for another total than the card showed", async () => {
  const w = world();
  const fan = w.item({ name: "Ceiling Fan", price_paise: 240000, qty: 5 }), bulb = w.item({ name: "LED Bulb", price_paise: 4000, qty: 9 });
  const row = await card1(w, { do: "bill", type: "sale", customer: "", phone: "", lines: [{ name: "fan", alt: "", qty: 1, price: null }, { name: "bulb", alt: "", qty: 1, price: null }], paid: "cash", discount: 0 });
  w.combos = [{ id: "c1", name: "Fan + bulb", items: [fan.id, bulb.id], off: 4000 }];          // an offer is switched on before the yes
  const done = await w.yes(row.id);
  assert.equal(done.status, "failed");
  assert.match(done.result.text, /total now comes to ₹2,400/);
  assert.equal(w.bills().length, 0);
  assert.equal(w.sent().length, 0);
  const again = await card1(w, { do: "bill", type: "sale", customer: "", phone: "", lines: [{ name: "fan", alt: "", qty: 1, price: null }, { name: "bulb", alt: "", qty: 1, price: null }], paid: "cash", discount: 0 });
  assert.ok(again.card.lines.includes("Combo offer: ₹40"));
  assert.ok(again.card.lines.includes("Total: ₹2,400"));
});

test("money received: laid on the oldest due bill first, never more than is due, and how it came must be said", async () => {
  const w = world();
  const old = w.bill({ customer_name: "Asha Devi", customer_phone: "+919876543210", total_paise: 30000, balance_paise: 30000, created_at: new RealDate(NOW - 5 * 24 * HOUR).toISOString() });
  const young = w.bill({ customer_name: "Asha Devi", customer_phone: "+919876543210", total_paise: 50000, balance_paise: 50000, created_at: new RealDate(NOW - 24 * HOUR).toISOString() });
  w.bill({ customer_name: "Asha Devi", customer_phone: "+919876543210", total_paise: 90000, balance_paise: 0 });
  const pay = (x = {}) => ({ do: "bill_pay", who: "asha", alt: "", amount: 600, mode: "cash", ...x });
  assert.match(await ask1(w, pay({ mode: "" })), /cash, UPI, card or bank/);
  assert.match(await ask1(w, pay({ amount: null })), /How much/);
  assert.match(await ask1(w, pay({ amount: 900 })), /owes ₹800 in all/);
  assert.match(await ask1(w, pay({ who: "ravi" })), /no bill with money due/);
  const row = await card1(w, pay());
  assert.equal(row.card.undo, false);
  assert.deepEqual(row.card.lines.slice(0, 2), [`Bill ${old.code}: ₹300 entered — fully paid`, `Bill ${young.code}: ₹300 entered — ₹200 stays due`]);
  await w.yes(row.id);
  assert.deepEqual(w.sent().map((c) => [c.path, c.json]), [[`/api/mobile/bills/${old.id}`, { action: "pay", payment: { mode: "cash", paise: 30000, ref: "" } }], [`/api/mobile/bills/${young.id}`, { action: "pay", payment: { mode: "cash", paise: 30000, ref: "" } }]]);
  assert.deepEqual([old.balance_paise, young.balance_paise], [0, 20000]);
  assert.equal((await w.undo(row.id)).status, "done");         // money entered is not taken back from here
  assert.equal(w.sent().length, 2);

  w.bill({ customer_name: "Asha Rani", customer_phone: "+919111122222", total_paise: 10000, balance_paise: 10000 });
  assert.match(await ask1(w, pay({ amount: 100 })), /which one\?/);
  const byPhone = await card1(w, pay({ who: "91111 22222", amount: 100, mode: "upi" }));
  assert.match(byPhone.card.title, /₹100 received from Asha Rani \(UPI\)/);
});

test("leads: a new one, a note, a follow-up, and a stage that warns when it writes to the customer", async () => {
  const w = world();
  assert.match(await ask1(w, { do: "lead_add", name: "Ravi", phone: "", city: "", note: "" }), /mobile number of Ravi/);
  const add = await card1(w, { do: "lead_add", name: "Ravi Kumar", phone: "98765 43210", city: "Hisar", note: "Wants a fan" });
  assert.equal(add.card.lines[0], "Ravi Kumar — 98765 43210 — Hisar");
  const done = await w.yes(add.id);
  const ravi = db.leads.at(-1);
  assert.deepEqual(w.sent()[0].json, { phone: "+919876543210", name: "Ravi Kumar", city: "Hisar", note: "Wants a fan" });
  assert.equal(done.result.link.href, `/poster/crm?lead=${ravi.id}`);
  assert.equal((await note1(w, { do: "lead_add", name: "Ravi", phone: "9876543210", city: "", note: "" })).link.href, `/poster/crm?lead=${ravi.id}`);

  const note = await card1(w, { do: "lead_note", who: "ravi", alt: "", note: "Call after 5 pm" });
  await w.yes(note.id);
  assert.equal(ravi.notes, "Call after 5 pm");

  assert.match(await ask1(w, { do: "lead_task", who: "ravi", alt: "", type: "call", title: "", at: "" }), /When should I remind you/);
  assert.match(await ask1(w, { do: "lead_task", who: "ravi", alt: "", type: "call", title: "", at: "2026-12-23T11:00" }), /has passed/);
  const task = await card1(w, { do: "lead_task", who: "98765 43210", alt: "", type: "visit", title: "Show the fans", at: "2026-12-25T11:00" });
  await w.yes(task.id);
  assert.deepEqual(w.tasks.at(-1), { lead_id: ravi.id, kind: "visit", title: "Show the fans", text: "", due_at: "2026-12-25T05:30:00.000Z", source: "ai" });

  assert.match(await ask1(w, { do: "lead_stage", who: "ravi", alt: "", stage: "", reason: "" }), /Which stage/);
  assert.match((await note1(w, { do: "lead_stage", who: "ravi", alt: "", stage: "new", reason: "" })).text, /already in "New"/);
  assert.match(await ask1(w, { do: "lead_stage", who: "sunita", alt: "", stage: "lost", reason: "" }), /could not find a lead/);
  const stage = await card1(w, { do: "lead_stage", who: "ravi", alt: "", stage: "interested", reason: "" });
  assert.deepEqual(stage.card.lines, ["New → Interested"]);
  assert.equal(stage.card.undo, true);
  assert.equal(stage.card.warn, undefined);
  await w.yes(stage.id);
  assert.equal(ravi.status, "interested");
  await w.undo(stage.id);
  assert.equal(ravi.status, "new");

  // The owner's own rule sends the customer a WhatsApp at "won": said on the card. Going back to a stage with a rule is not offered.
  w.crm = { names: { converted: "Sold" }, rules: { converted: { text: "Thank you for your order!", task: "" }, new: { text: "", task: "Call the new lead" } }, reviewAsk: true };
  const won = await card1(w, { do: "lead_stage", who: "ravi", alt: "", stage: "converted", reason: "" });
  assert.deepEqual(won.card.lines, ["New → Sold"]);
  assert.equal(won.card.warn.length, 2);
  assert.match(won.card.warn[0], /Thank you for your order!/);
  assert.match(won.card.warn[1], /review/);
  assert.equal(won.card.undo, false);
  const ok = await w.yes(won.id);
  assert.equal(ok.can_undo, false);
  assert.match(ok.result.text, /now in "Sold"/);

  // A rule that sets a follow-up is said on the card as a plain line; a lead that is given to someone is told about a fixed visit.
  const ria = w.lead({ name: "Ria", phone: "+919000044444", status: "interested", assigned_to: uuid() });
  w.crm.rules.visit_fixed = { text: "", task: "Confirm the visit" };
  const visit = await card1(w, { do: "lead_stage", who: "ria", alt: "", stage: "visit_fixed", reason: "" });
  assert.deepEqual(visit.card.lines, ["Interested → Visit fixed", 'Your rule for this stage also sets this follow-up: "Confirm the visit"', "The person this lead is given to gets a notice in the app."]);
  assert.equal(visit.card.warn, undefined);
  assert.equal(visit.card.undo, true);                          // the stage it came from has no rule: going back does nothing else
  await w.yes(visit.id);
  assert.equal(ria.status, "visit_fixed");

  w.lead({ name: "Ravi Sharma", phone: "+919000033333" });
  assert.match(await ask1(w, { do: "lead_note", who: "ravi", alt: "", note: "x" }), /"ravi" fits 2/);
  assert.equal((await w.does({ do: "lead_note", who: "ravi kumar", alt: "", note: "x" })).kind, "cards");
});

test("work for the team and the owner's own to-do", async () => {
  const w = world();
  assert.equal((await note1(w, { do: "work", to: "sunil", alt: "", title: "Put up the board", at: "" })).link.href, "/poster/manager/desk?tab=people");
  w.team = [{ id: uuid(), name: "Sunil Kumar" }, { id: uuid(), name: "Ravi" }];
  assert.match(await ask1(w, { do: "work", to: "mohan", alt: "", title: "Put up the board", at: "" }), /could not find "mohan" in your team/);
  assert.match(await ask1(w, { do: "work", to: "sunil", alt: "", title: "Put up the board", at: "2026-12-20T10:00" }), /has passed/);
  const row = await card1(w, { do: "work", to: "sunil", alt: "", title: "Put up the board", at: "2026-12-25T18:00" });
  assert.equal(row.card.title, "Work will go to Sunil Kumar");
  const done = await w.yes(row.id);
  assert.deepEqual(w.tasks.at(-1), { action: "task_add", title: "Put up the board", person_ids: [w.team[0].id], due_at: "2026-12-25T12:30:00.000Z" });
  assert.match(done.result.text, /sent to Sunil Kumar on WhatsApp/);
  w.sent = false;
  const quiet = await card1(w, { do: "work", to: "ravi", alt: "", title: "Count the stock", at: "" });
  assert.match((await w.yes(quiet.id)).result.text, /no WhatsApp went/);
  assert.equal("due_at" in w.tasks.at(-1), false);

  const mine = await card1(w, { do: "remind", title: "Go to the bank", at: "2026-12-25T10:00" });
  await w.yes(mine.id);
  assert.deepEqual(w.selfs.at(-1), { action: "self_add", title: "Go to the bank", due_at: "2026-12-25T04:30:00.000Z" });
  assert.equal((await w.yes(mine.id)).can_undo, false);
});

test("a new poster: the cost is on the card, and it is made only on yes", async () => {
  const w = world();
  w.plan = "free";
  assert.equal((await note1(w, { do: "poster_make", idea: "New Year offer" })).link.href, "/poster/plan");
  w.plan = "growth";
  assert.equal((await note1(w, { do: "poster_make", idea: "New Year offer" })).link.href, "/poster");       // no poster setup yet
  w.poster();
  w.credits = 1;
  assert.equal((await note1(w, { do: "poster_make", idea: "New Year offer" })).link.href, "/poster/credits");
  w.credits = 10;
  const row = await card1(w, { do: "poster_make", idea: "New Year offer" });
  assert.equal(row.card.cost, "Cost: 2 credits (you have 10)");
  assert.equal(w.credits, 10);
  const done = await w.yes(row.id);
  assert.equal(w.credits, 8);
  assert.equal(done.result.image, "/out/idea-1.jpg");
  assert.equal(done.result.caption, "A caption\n\n#offer #shop");
  assert.equal(done.can_undo, false);
  assert.equal(w.sent().at(-1).ms, 240_000);                    // a picture takes its time

  const short = await card1(w, { do: "poster_make", idea: "Holi offer" });
  w.fail.set("POST /api/poster/idea", { status: 402, error: "Not enough credits.", data: { error: "credits", message: "Not enough credits." } });
  const bad = await w.yes(short.id);
  assert.equal(bad.status, "failed");
  assert.equal(bad.result.link.href, "/poster/credits");
});

test("today's poster: the new one is shown first, and the day changes only on 'keep this one'", async () => {
  const w = world();
  assert.match((await note1(w, { do: "poster_words", title: "Big Sale", sub: "", offer: "", note: "" })).text, /not made yet/);
  const { prof, day } = w.poster("classic");
  assert.match((await note1(w, { do: "poster_words", title: "", sub: "", offer: "", note: "make it brighter" })).text, /not an AI picture/);
  const plain = await card1(w, { do: "poster_words", title: "Big Sale", sub: "", offer: "", note: "make it brighter" });
  assert.equal(plain.card.cost, "No cost.");
  assert.deepEqual(plain.card.lines.slice(0, 2), ["Heading: “Big Sale”", "I will show you the new poster first. Today's poster changes only when you tap Keep this."]);                    // the note is left out: this poster is not an AI picture

  db.posters.at(-1).style = "signature-ai";
  w.freeFix = true;
  const row = await card1(w, { do: "poster_words", title: "Big Sale", sub: "", offer: "Flat 10% off", note: "" });
  assert.match(row.card.cost, /free remake/);
  const made = await w.yes(row.id);
  assert.deepEqual(w.sent().at(-1).json, { action: "make", profile: prof.id, date: day, overrides: { title: "Big Sale", custom: "Flat 10% off" }, design: "", note: "", fix: true });
  assert.equal(made.result.keep, "wait");
  assert.equal(db.posters.at(-1).url, "/out/today.jpg");        // the day's poster has not changed yet
  const kept = await S.tellKeep(w.ctx(), row.id, true);
  assert.equal(kept.result.keep, "kept");
  assert.deepEqual(w.days.at(-1), { action: "day", profile: prof.id, for_date: day, overrides: { title: "Big Sale", custom: "Flat 10% off" } });
  assert.equal(db.posters.at(-1).url, `/out/${prof.id}-${day}-c1.jpg`);
  const calls = w.sent().length;
  await S.tellKeep(w.ctx(), row.id, true);
  assert.equal(w.sent().length, calls);                         // kept once

  w.freeFix = false;
  const paid = await card1(w, { do: "poster_words", title: "", sub: "Only this week", offer: "", note: "" });
  assert.equal(paid.card.cost, "Cost: 1 credit (you have 10)");
  await w.yes(paid.id);
  assert.equal(w.sent().at(-1).json.fix, false);
  const dropped = await S.tellKeep(w.ctx(), paid.id, false);
  assert.equal(dropped.result.keep, "dropped");
  assert.equal(w.sent().at(-1).json.action, "make");            // nothing was saved
  assert.equal(db.posters.at(-1).url, `/out/${prof.id}-${day}-c1.jpg`);
});

test("a card waits half an hour; a no is a no; and nobody answers another business's card", async () => {
  const w = world(), other = world();
  const a = await card1(w, { do: "remind", title: "Pay rent" });
  assert.equal(await other.yes(a.id), null);
  assert.equal(await other.no(a.id), null);
  assert.equal(await other.undo(a.id), null);
  assert.equal(w.row(a.id).status, "waiting");

  const refused = await w.no(a.id);
  assert.equal(refused.status, "refused");
  assert.equal((await w.yes(a.id)).status, "refused");
  assert.equal(w.selfs.length, 0);
  assert.deepEqual(await S.tellList(w.owner), []);              // what was refused is not listed

  const b = await card1(w, { do: "remind", title: "Pay rent" });
  later(31 * MIN);
  const late = await w.yes(b.id);
  assert.equal(late.status, "expired");
  assert.equal(w.selfs.length, 0);
  assert.equal((await S.tellList(w.owner))[0].status, "expired");
  const c = await card1(w, { do: "remind", title: "Pay rent" });
  later(29 * MIN);
  assert.equal((await w.yes(c.id)).status, "done");
  assert.equal(w.selfs.length, 1);
  assert.deepEqual((await S.tellList(w.owner)).map((r) => r.status), ["done", "expired"]);    // the newest first
});

test("taking back is offered for a day; work that never came back is not shown as 'being done' for ever", async () => {
  const w = world();
  const p = w.product({ name: "Soap", price: "40" });
  const row = await card1(w, { do: "price", name: "soap", price: 45 });
  await w.yes(row.id);
  later(25 * HOUR);
  assert.equal((await S.tellList(w.owner))[0].can_undo, false);
  const still = await w.undo(row.id);
  assert.equal(still.status, "done");
  assert.equal(p.price, "45");

  const stuck = await card1(w, { do: "remind", title: "Pay rent" });
  Object.assign(w.row(stuck.id), { status: "doing", claimed_at: new Date().toISOString(), decided_at: new Date().toISOString() });
  assert.equal((await S.tellList(w.owner))[0].status, "doing");
  later(11 * MIN);
  const seen = (await S.tellList(w.owner))[0];
  assert.equal(seen.status, "failed");
  assert.equal(seen.result.text, "");                           // the screen says, in the owner's language, to look before trying again
});

test("when the app's own API refuses, breaks or does not answer, the card says so and nothing is claimed as done", async () => {
  const w = world();
  w.item({ name: "Soap", price_paise: 4000, qty: 5 });
  const a = await card1(w, { do: "stock", name: "soap", mode: "set", qty: 9 });
  w.fail.set("POST /api/mobile/items", { status: 403, error: "You may not change stock." });
  const refused = await w.yes(a.id);
  assert.equal(refused.status, "failed");
  assert.match(refused.result.text, /count did not change: You may not change stock\./);
  assert.equal(refused.can_undo, false);

  const b = await card1(w, { do: "stock", name: "soap", mode: "set", qty: 9 });
  w.fail.set("POST /api/mobile/items", "dead");
  assert.match((await w.yes(b.id)).result.text, /no answer came\. Look at the screen first/);

  const c = await card1(w, { do: "stock", name: "soap", mode: "set", qty: 9 });
  w.fail.set("POST /api/mobile/items", "throw");
  const broke = await w.yes(c.id);
  assert.equal(broke.status, "failed");
  assert.match(broke.result.text, /could not be finished/);
  assert.equal(db.ms_items.at(-1).qty, 5);
});

test("the words are Hindi when the owner's screen is Hindi", async () => {
  const w = world({ hi: true });
  w.item({ name: "पंखा", price_paise: 240000, qty: 5 });
  const row = await card1(w, { do: "stock", name: "pankha", alt: "पंखा", mode: "add", qty: 10 });
  assert.equal(row.card.title, "स्टॉक की गिनती बदलेगी: पंखा");
  assert.match((await w.yes(row.id)).result.text, /गिनती 5 से 15 हो गई/);
  w.routed = { kind: "none" };
  assert.match((await w.say("…")).text, /समझ नहीं पाया/);
});

/* ---------------- phase 3: a business detail, told ---------------- */
test("a business detail: asked again when it cannot be right, shown before → after, written on yes, and taken back", async () => {
  const w = world();
  // A GST number that is not one: a question back, nothing kept.
  let r = await w.does({ do: "biz_set", field: "gstin", value: "12345" });
  assert.equal(r.kind, "ask");
  assert.match(r.text, /15/);
  assert.equal(db.gm_commands.filter((c) => c.owner_id === w.owner).length, 0);

  r = await w.does({ do: "biz_set", field: "hours", value: "Mon-Sat 10 am - 8 pm, Sunday closed" });
  assert.equal(r.kind, "cards");
  const card = r.rows[0];
  assert.equal(card.kind, "biz_set");
  assert.match(card.card.lines[0], /Timings: \(empty\) → “Mon-Sat 10 am - 8 pm, Sunday closed”/);
  assert.equal(card.card.undo, true);
  assert.equal(w.biz.facts.hours, "", "nothing is written before the yes");

  const done = await w.yes(card.id);
  assert.equal(done.status, "done");
  assert.equal(w.biz.facts.hours, "Mon-Sat 10 am - 8 pm, Sunday closed");
  assert.deepEqual(done.result.set, { field: "hours", value: "Mon-Sat 10 am - 8 pm, Sunday closed", was: "" });
  assert.equal(done.result.sync, "setup");
  assert.equal(done.can_undo, true);
  // A second yes does nothing more.
  const patches = () => w.calls.filter((c) => c.path === "/api/card/facts" && c.method === "PATCH").length;
  const before = patches();
  await w.yes(card.id);
  assert.equal(patches(), before);

  const undone = await S.tellUndo(w.ctx(), card.id);
  assert.equal(undone.status, "undone");
  assert.equal(w.biz.facts.hours, "");
  assert.deepEqual(undone.result.set, { field: "hours", value: "", was: "Mon-Sat 10 am - 8 pm, Sunday closed" });
});

test("a business detail: the address goes to the account, a social link beside the others, and the same value is not a change", async () => {
  const w = world({ hi: true });
  w.biz.facts.social = { facebook: "myshop" };
  let r = await w.does({ do: "biz_set", field: "address", value: "Shop 12, Main Bazaar, Sector 14" }, { do: "biz_set", field: "instagram", value: "@my.shop" });
  assert.equal(r.rows.length, 2);
  for (const row of r.rows) assert.equal((await w.yes(row.id)).status, "done");
  assert.deepEqual(w.metaWrites, [{ address: "Shop 12, Main Bazaar, Sector 14" }]);
  assert.deepEqual(w.biz.facts.social, { facebook: "myshop", instagram: "my.shop" });

  r = await w.does({ do: "biz_set", field: "address", value: "Shop 12, Main Bazaar, Sector 14" });
  assert.equal(r.rows.length, 0);
  assert.match(r.notes[0].text, /पहले से यही है/);
});

test("a business detail: an About in the owner's words replaces the app's guess without a warning, a written one with a warning; the bill book's own GST is said", async () => {
  const w = world();
  const words = "We repair mobile phones and laptops the same day. We have been in Sector 14 for twelve years.";
  w.biz.meta.about = "Welcome to our shop."; w.biz.meta.aboutGuessed = true;
  let r = await w.does({ do: "biz_set", field: "about", value: words });
  assert.equal(r.rows[0].card.warn, undefined);
  await w.yes(r.rows[0].id);
  assert.deepEqual(w.metaWrites[0], { about: words, aboutMade: "" });

  r = await w.does({ do: "biz_set", field: "about", value: `${words} Home pick-up too.` });
  assert.match(r.rows[0].card.warn[0], /takes its place/);

  r = await w.does({ do: "biz_set", field: "gstin", value: "06abcde1234f1z5" });
  assert.match(r.rows[0].card.lines[0], /06ABCDE1234F1Z5/);
  assert.match(r.rows[0].card.warn[0], /bill book keeps its own GST number/);
});

test("a business detail: changed elsewhere since the card → left alone; not written → said, with the way to Setup; changed after → not taken back", async () => {
  const w = world();
  let r = await w.does({ do: "biz_set", field: "upi", value: "shop@okhdfcbank" });
  w.biz.facts.upi = "other@upi";
  let done = await w.yes(r.rows[0].id);
  assert.equal(done.status, "failed");
  assert.equal(w.biz.facts.upi, "other@upi");

  w.biz.facts.upi = "";
  r = await w.does({ do: "biz_set", field: "upi", value: "shop@okhdfcbank" });
  w.biz.profile = false;
  done = await w.yes(r.rows[0].id);
  assert.equal(done.status, "failed");
  assert.match(done.result.text, /About you/);
  assert.equal(done.result.link.href, "/poster/setup/all");

  w.biz.profile = true;
  r = await w.does({ do: "biz_set", field: "since", value: "since 2012" });
  assert.match(r.rows[0].card.lines[0], /“2012”/);
  await w.yes(r.rows[0].id);
  w.biz.facts.since = "2015";
  const undone = await S.tellUndo(w.ctx(), r.rows[0].id);
  assert.equal(undone.status, "done");
  assert.equal(undone.can_undo, false);
  assert.equal(w.biz.facts.since, "2015");
});

/* ---------------- phase 5: its own channels ---------------- */
test("today's poster: goes where the owner is connected, not twice to one place, with the words shown first", async () => {
  const w = world();
  let r = await w.does({ do: "post_today", where: [] });
  assert.match(r.notes[0].text, /Finish the poster setup first/);
  w.poster();
  r = await w.does({ do: "post_today", where: [] });
  assert.match(r.notes[0].text, /No social account is connected/);
  assert.equal(r.notes[0].link.href, "/poster/social");

  const fb = uuid(), ig = uuid(), off = uuid();
  w.soc.accounts = [{ id: fb, provider: "facebook", name: "Asha Sweets", status: "ok", is_active: true }, { id: ig, provider: "instagram", username: "asha.sweets", status: "ok", is_active: true }, { id: off, provider: "facebook", name: "Old page", status: "reconnect", is_active: true }, { id: uuid(), provider: "whatsapp", name: "Status", status: "ok", is_active: true }];
  w.soc.google = { connected: true, status: "ok", title: "Asha Sweets" };
  w.soc.posted = { instagram: "2026-12-24T03:00:00Z" };
  r = await w.does({ do: "post_today", where: [] });
  const card = r.rows[0];
  assert.match(card.card.lines[0], /Where: Facebook \(Asha Sweets\), Google$/);
  assert.match(card.card.lines.join("|"), /Written with it: “Fresh sweets today! #sweets”/);
  assert.match(card.card.warn.join("|"), /cannot be taken back.*already gone to Instagram today/);
  assert.equal(card.card.undo, false);
  assert.equal(w.calls.filter((c) => c.path === "/api/social/post").length, 0, "nothing goes before the yes");

  const done = await w.yes(card.id);
  assert.equal(done.status, "done");
  assert.match(done.result.text, /gone to: Facebook \(Asha Sweets\), Google\./);
  const post = w.calls.find((c) => c.path === "/api/social/post");
  assert.deepEqual(post.json.account_ids, [fb]);
  assert.equal(post.json.caption, "Fresh sweets today! #sweets");
  assert.equal(w.soc.today.caption, "Fresh sweets today! #sweets", "the words are kept on the poster");
  assert.deepEqual(w.calls.find((c) => c.path === "/api/google/post").json, { poster_id: w.soc.today.id });
  await w.yes(card.id);
  assert.equal(w.calls.filter((c) => c.path === "/api/social/post").length, 1, "a second yes sends nothing more");

  // Only the place the owner named; everywhere already → nothing to do.
  w.soc.posted = {};
  r = await w.does({ do: "post_today", where: ["instagram"] });
  assert.match(r.rows[0].card.lines[0], /Where: Instagram \(asha.sweets\)$/);
  w.soc.posted = { instagram: "x", facebook: "x", google: "x" };
  r = await w.does({ do: "post_today", where: [] });
  assert.match(r.notes[0].text, /already gone to/);
});

test("today's poster: what did not go is said; nothing gone is not called done; no plan, no poster", async () => {
  const w = world();
  w.poster();
  const fb = uuid();
  w.soc.accounts = [{ id: fb, provider: "facebook", name: "Page", status: "ok", is_active: true }];
  w.soc.google = { connected: true, status: "ok" };
  w.soc.today.caption = "Ready";
  w.soc.googleFails = true;
  let r = await w.does({ do: "post_today", where: [] });
  let done = await w.yes(r.rows[0].id);
  assert.equal(done.status, "done");
  assert.match(done.result.text, /gone to: Facebook \(Page\)\. It did not go to: Google: Google session expired/);

  w.soc.badPost = [fb];
  r = await w.does({ do: "post_today", where: [] });
  done = await w.yes(r.rows[0].id);
  assert.equal(done.status, "failed");
  assert.match(done.result.text, /did not go anywhere/);

  w.soc.today = null;
  r = await w.does({ do: "post_today", where: [] });
  assert.match(r.notes[0].text, /paid plan/);
});

test("reviews: the unanswered ones get a written reply each, three at a time, sent only on yes; one person's, in the owner's words", async () => {
  const w = world();
  const item = (id, author, extra = {}) => ({ provider: "google", kind: "review", id, author, text: `Review of ${author}`, rating: 5, replied: null, ...extra });
  w.soc.items = [item("r1", "Ramesh Kumar"), item("r2", "Sunita", { rating: 2 }), item("r3", "Old one", { replied: "Thanks" }), item("r4", "Page review", { provider: "facebook" }), item("r5", "Stars only", { text: "" }),
    item("c1", "Imran", { provider: "instagram", kind: "comment", rating: null }), item("r6", "Deepak")];
  let r = await w.does({ do: "review_reply", who: "", alt: "", text: "", only: "" });
  const card = r.rows[0];
  assert.equal(card.card.title, "These 3 replies will be sent");
  assert.match(card.card.lines[0], /Google · Ramesh Kumar ★★★★★: “Review of Ramesh Kumar”/);
  assert.equal(card.card.lines[1], "→ “Thank you, Ramesh Kumar!”");
  assert.match(card.card.lines[2], /Sunita ★★☆☆☆/);
  assert.match(card.card.lines[4], /Instagram · Imran: /);
  assert.match(card.card.lines[6], /1 more are waiting/);
  assert.equal(w.soc.sent.length, 0);
  const done = await w.yes(card.id);
  assert.match(done.result.text, /3 replies are sent/);
  assert.deepEqual(w.soc.sent.map((x) => [x.provider, x.item_id, x.kind, x.text]), [["google", "r1", "review", "Thank you, Ramesh Kumar!"], ["google", "r2", "review", "Thank you, Sunita!"], ["instagram", "c1", "comment", "Thank you, Imran!"]]);

  // The owner's own words need to know whose they are for.
  r = await w.does({ do: "review_reply", who: "", alt: "", text: "Sorry, we will make it right.", only: "" });
  assert.equal(r.kind, "ask");
  r = await w.does({ do: "review_reply", who: "sunita", alt: "", text: "Sorry, we will make it right.", only: "" });
  assert.equal(r.rows[0].card.title, "This reply will be sent");
  assert.equal(r.rows[0].card.lines[1], "→ “Sorry, we will make it right.”");
  r = await w.does({ do: "review_reply", who: "Nobody", alt: "", text: "", only: "" });
  assert.match(r.notes[0].text, /no unanswered review or comment from "Nobody"/);
  r = await w.does({ do: "review_reply", who: "", alt: "", text: "", only: "comment" });
  assert.equal(r.rows[0].card.lines.length, 2);
  w.soc.items = [];
  r = await w.does({ do: "review_reply", who: "", alt: "", text: "", only: "" });
  assert.match(r.notes[0].text, /No review or comment is waiting/);
});

test("a Google update: only with a profile that is connected, the exact words on the card, sent on yes", async () => {
  const w = world();
  let r = await w.does({ do: "google_post", text: "We are closed this Sunday for Christmas." });
  assert.match(r.notes[0].text, /not connected/);
  w.soc.google = { connected: true, status: "ok", title: "Asha Sweets" };
  r = await w.does({ do: "google_post", text: "We are closed this Sunday for Christmas." });
  assert.equal(r.rows[0].card.lines[0], "“We are closed this Sunday for Christmas.”");
  const done = await w.yes(r.rows[0].id);
  assert.equal(done.status, "done");
  assert.deepEqual(w.calls.find((c) => c.path === "/api/google/post").json, { text: "We are closed this Sunday for Christmas." });
  w.soc.googleFails = true;
  r = await w.does({ do: "google_post", text: "New stock has arrived today." });
  assert.equal((await w.yes(r.rows[0].id)).status, "failed");
});

test("a blog article: written, shown, and kept only as a draft; not without the plan; not when the writing failed", async () => {
  const w = world();
  let r = await w.does({ do: "blog_write", topic: "how to keep sweets fresh" });
  assert.match(r.rows[0].card.title, /kept as a draft/);
  assert.match(r.rows[0].card.lines[0], /Title: How to keep sweets fresh/);
  assert.match(r.rows[0].card.lines[2], /Nobody sees it yet/);
  assert.equal(w.soc.blogs.length, 0);
  const done = await w.yes(r.rows[0].id);
  assert.equal(done.result.link.href, "/poster/biz/blog");
  assert.deepEqual([w.soc.blogs[0].kind, w.soc.blogs[0].record.status, w.soc.blogs[0].record.title], ["blog", "draft", "How to keep sweets fresh"]);
  w.soc.blog = { title: "x", body: "too short" };
  r = await w.does({ do: "blog_write", topic: "anything" });
  assert.match(r.notes[0].text, /could not write the article/);
  w.shopOpen = false;
  r = await w.does({ do: "blog_write", topic: "anything" });
  assert.match(r.notes[0].text, /not in your plan/);
});

/* ---------------- phase 6: on the owner's yes ---------------- */
test("an ad: paused, started again or its budget changed; which one is asked when there are two; a new one is not made", async () => {
  const w = world();
  let r = await w.does({ do: "ad_set", which: "", alt: "", act: "pause", rupees: null });
  assert.match(r.notes[0].text, /No ad is running/);
  const a = uuid(), b = uuid(), old = uuid();
  w.own.ads = [{ id: a, campaign_id: "c1", name: "Diwali sweets", daily_paise: 20000, status: "ACTIVE", ended_at: null }, { id: b, campaign_id: "c2", name: "New shop", daily_paise: 30000, status: "PAUSED", ended_at: null }, { id: old, campaign_id: "c3", name: "Old", daily_paise: 10000, status: "ACTIVE", ended_at: "2026-11-01T00:00:00Z" }];
  w.own.live = { c1: { status: "ACTIVE", spend: 1450, dailyPaise: 25000 } };
  r = await w.does({ do: "ad_set", which: "", alt: "", act: "pause", rupees: null });
  assert.equal(r.rows[0].card.title, "The ad will be paused");
  assert.deepEqual(r.rows[0].card.lines, ["Ad: Diwali sweets", "Daily budget: ₹250", "Spent so far: ₹1,450"]);
  assert.equal(r.rows[0].card.warn, undefined);
  assert.equal(w.own.adCalls.length, 0);
  assert.match((await w.yes(r.rows[0].id)).result.text, /"Diwali sweets" is paused/);
  assert.deepEqual(w.own.adCalls[0], { p: "/api/ads/status", id: a, status: "PAUSED" });

  r = await w.does({ do: "ad_set", which: "", alt: "", act: "resume", rupees: null });
  assert.match(r.rows[0].card.warn[0], /Facebook takes about ₹300 a day/);
  await w.yes(r.rows[0].id);
  assert.deepEqual(w.own.adCalls[1], { p: "/api/ads/status", id: b, status: "ACTIVE" });

  r = await w.does({ do: "ad_set", which: "", alt: "", act: "budget", rupees: 500 });
  assert.equal(r.kind, "ask");                                   // two ads: which one?
  r = await w.does({ do: "ad_set", which: "diwali", alt: "", act: "budget", rupees: null });
  assert.equal(r.kind, "ask");
  r = await w.does({ do: "ad_set", which: "diwali", alt: "", act: "budget", rupees: 50 });
  assert.match(r.text, /₹100 to ₹10,000/);
  r = await w.does({ do: "ad_set", which: "diwali", alt: "", act: "budget", rupees: 400 });
  assert.equal(r.rows[0].card.lines[1], "Daily budget: ₹250 → ₹400");
  assert.match(r.rows[0].card.warn[0], /₹150 more a day/);
  await w.yes(r.rows[0].id);
  assert.deepEqual(w.own.adCalls[2], { p: "/api/ads/update", id: a, daily_rupees: 400 });
  w.own.adFails = true;
  r = await w.does({ do: "ad_set", which: "diwali", alt: "", act: "budget", rupees: 200 });
  assert.equal(r.rows[0].card.warn, undefined);                  // spending less needs no warning
  assert.equal((await w.yes(r.rows[0].id)).status, "failed");
});

test("a poster offer: a last day is needed; it says what it does not do", async () => {
  const w = world();
  const today = new RealDate(NOW + 5.5 * HOUR).toISOString().slice(0, 10), plus = (d) => new RealDate(NOW + 5.5 * HOUR + d * 24 * HOUR).toISOString().slice(0, 10);
  let r = await w.does({ do: "offer", text: "10% off on all sweets", from: "", till: "" });
  assert.equal(r.kind, "ask");
  r = await w.does({ do: "offer", text: "10% off on all sweets", from: "", till: plus(-2) });
  assert.match(r.text, /last date has passed/);
  r = await w.does({ do: "offer", text: "10% off on all sweets", from: "", till: plus(200) });
  assert.match(r.text, /three months at most/);
  r = await w.does({ do: "offer", text: "10% off on all sweets", from: plus(-5), till: plus(6) });
  assert.match(r.rows[0].card.lines[1], /\(7 days\)/);
  assert.match(r.rows[0].card.warn[0], /no discount is put on a bill by itself/);
  await w.yes(r.rows[0].id);
  assert.deepEqual(w.own.offers[0], { action: "offer", offer: { text: "10% off on all sweets", starts: today, ends: plus(6), scope: "all", active: true } });
});

test("a payment reminder: to one customer by name or mobile, or to everyone; never before the yes; no WhatsApp gives a button", async () => {
  const w = world();
  let r = await w.does({ do: "dues_remind", who: "", alt: "" });
  assert.match(r.notes[0].text, /No customer owes any money/);
  const bill = (name, phone, paise, extra = {}) => { const b = { id: uuid(), owner_id: w.owner, kind: "sale", status: "open", code: `B${db.ms_bills.length + 1}`, customer_name: name, customer_phone: phone, balance_paise: paise, created_at: new RealDate(NOW - 40 * 24 * HOUR).toISOString(), reminded_at: null, ...extra }; db.ms_bills.push(b); return b; };
  const r1 = bill("Ramesh Kumar", "+919876500001", 150000); bill("Ramesh Kumar", "+919876500001", 50000);
  bill("Sunita Devi", "+919876500002", 80000, { reminded_at: new RealDate(NOW - 24 * HOUR).toISOString() });
  bill("Walk-in", "", 30000);
  r = await w.does({ do: "dues_remind", who: "", alt: "" });
  assert.equal(r.rows[0].card.title, "A payment reminder will go to 2 customers");
  assert.deepEqual(r.rows[0].card.lines, ["Owed in all: ₹2,800", "Ramesh Kumar: ₹2,000", "Sunita Devi: ₹800", "1 bill has no mobile: nothing goes to those."]);
  assert.equal(w.own.remindAll, 0);
  let done = await w.yes(r.rows[0].id);
  assert.equal(w.own.remindAll, 1);
  assert.match(done.result.text, /went to 2 customers\. 1 left out/);

  r = await w.does({ do: "dues_remind", who: "ramesh", alt: "" });
  assert.deepEqual(r.rows[0].card.lines.slice(0, 2), ["Owes: ₹2,000 (2 bills)", "Mobile: 98765 00001"]);
  assert.equal(r.rows[0].card.warn.length, 1);
  done = await w.yes(r.rows[0].id);
  assert.deepEqual(w.own.reminded, [r1.id]);
  assert.match(done.result.text, /₹2,000 went to Ramesh Kumar on WhatsApp/);

  r = await w.does({ do: "dues_remind", who: "9876500002", alt: "" });
  assert.match(r.rows[0].card.warn[1], /went to them 1 day ago/);
  w.own.linked = false;
  done = await w.yes(r.rows[0].id);
  assert.equal(done.result.link.href, "https://wa.me/919876500001?text=hi");
  assert.match(done.result.text, /did not go by itself/);
  r = await w.does({ do: "dues_remind", who: "Nobody", alt: "" });
  assert.equal(r.kind, "ask");
  w.shopOpen = false;
  assert.match((await w.does({ do: "dues_remind", who: "", alt: "" })).notes[0].text, /not in your plan/);
});

test("a purchase order: named items or whatever is low, to a supplier; written only, and it can be cancelled", async () => {
  const w = world();
  const item = (name, stock, low, cost) => ({ id: uuid(), active: true, kind: "goods", name, brand: "", model: "", variant: "", low_qty: low, stock, cost_paise: cost });
  const sugar = item("Sugar 50kg", 1, 4, 200000), ghee = item("Ghee tin", 9, 2, 800000), box = item("Sweet box", 0, 0, 0);
  w.own.items = [sugar, ghee, box, { ...item("Delivery", 0, 0, 0), kind: "service" }];
  w.own.purchases = [{ supplier_name: "Gupta Traders", supplier_phone: "+919811100001" }, { supplier_name: "Gupta Traders", supplier_phone: "+919811100001" }];
  let r = await w.does({ do: "po", supplier: "", alt: "", low: true, lines: [] });
  assert.match(r.text, /Which supplier/);
  r = await w.does({ do: "po", supplier: "gupta", alt: "", low: true, lines: [] });
  assert.equal(r.rows[0].card.title, "An order to Gupta Traders will be written");
  assert.deepEqual(r.rows[0].card.lines, ["Sugar 50kg × 7 — ₹14,000", "At the last buying price, about: ₹14,000"]);   // the box has no mark: it is not guessed
  assert.match(r.rows[0].card.warn.join("|"), /nothing goes to the supplier and no money moves.*above ₹10,000/);
  assert.equal(w.own.orders.length, 0);
  let done = await w.yes(r.rows[0].id);
  assert.deepEqual([w.own.orders[0].order, w.own.orders[0].supplier_name, w.own.orders[0].supplier_phone, w.own.orders[0].lines], [true, "Gupta Traders", "+919811100001", [{ itemId: sugar.id, qty: 7, cost: 200000 }]]);
  assert.equal(done.can_undo, true);
  const back = await w.undo(r.rows[0].id);
  assert.match(back.result.text, /cancelled/);
  assert.deepEqual(w.own.cancelled, [w.own.orders[0].id]);

  r = await w.does({ do: "po", supplier: "Sharma Dairy", alt: "", low: false, lines: [{ name: "ghee", alt: "", qty: 2 }, { name: "sweet box", alt: "", qty: 100 }] });
  assert.deepEqual(r.rows[0].card.lines, ["Ghee tin × 2 — ₹16,000", "Sweet box × 100", "At the last buying price, about: ₹16,000 (1 without a known price)"]);
  assert.match(r.rows[0].card.warn[0], /no supplier named "Sharma Dairy"/);
  r = await w.does({ do: "po", supplier: "gupta", alt: "", low: false, lines: [{ name: "ghee", alt: "", qty: null }] });
  assert.match(r.text, /How many of Ghee tin/);
  r = await w.does({ do: "po", supplier: "gupta", alt: "", low: false, lines: [{ name: "rice", alt: "", qty: 2 }] });
  assert.equal(r.kind, "ask");
  w.own.items = [ghee];
  r = await w.does({ do: "po", supplier: "gupta", alt: "", low: true, lines: [] });
  assert.match(r.notes[0].text, /No item is at or under its low-stock mark/);
});

/* ---------------- phase 7: a complaint, by telling ---------------- */
test("a complaint: needs the customer and a number (from the customers if known); written on yes; can be taken back", async () => {
  const w = world();
  let r = await w.does({ do: "ticket", who: "", phone: "", problem: "Fridge is not cooling", urgent: false });
  assert.match(r.text, /Whose complaint/);
  r = await w.does({ do: "ticket", who: "Ramesh", phone: "", problem: "Fridge is not cooling", urgent: false });
  assert.match(r.text, /What is Ramesh's mobile number/);
  db.leads.push({ id: uuid(), owner_id: w.owner, name: "Ramesh Kumar", phone: "+919876500001", alt_phone: "", city: "", status: "new", message: "", notes: "", updated_at: new Date().toISOString() });
  r = await w.does({ do: "ticket", who: "Ramesh", phone: "", problem: "Fridge is not cooling", urgent: true });
  assert.deepEqual(r.rows[0].card.lines.slice(0, 3), ["Customer: Ramesh Kumar · 98765 00001", "Problem: “Fridge is not cooling”", "Marked urgent"]);
  assert.equal(w.own.tickets.length, 0);
  const done = await w.yes(r.rows[0].id);
  assert.equal(done.result.link.href, "/poster/biz/ticket");
  assert.deepEqual({ ...w.own.tickets[0], id: 0 }, { id: 0, person: "Ramesh Kumar", phone: "+919876500001", title: "Fridge is not cooling", type: "complaint", priority: "urgent", status: "open" });
  await w.undo(r.rows[0].id);
  assert.deepEqual(w.own.gone, [w.own.tickets[0].id]);
  r = await w.does({ do: "ticket", who: "Naya Grahak", phone: "+919811122233", problem: "Late delivery", urgent: false });
  assert.match(r.rows[0].card.lines[0], /Naya Grahak · 98111 22233/);
  w.shopOpen = false;
  assert.match((await w.does({ do: "ticket", who: "X", phone: "", problem: "Late delivery", urgent: false })).notes[0].text, /not in your plan/);
});

test("the AI does not answer at all: it says so, and does not say it did not follow", async () => {
  const w = world();
  w.hands.route = async () => null;
  const r = await S.tellSay(w.ctx(), "kal 10 baje bank jana hai");
  assert.equal(r.kind, "text");
  assert.match(r.text, /My AI is not answering right now/);
});

test("the website for Google: fills only what is empty, the AI's words only inside their limits, and it can be taken back", async () => {
  const w = world();
  w.seoFacts = { business: "Asha Store", trade: "Sweet shop", city: "Jaipur", areas: [], reach: "local" };
  w.seoWords = { title: "Asha Store – Sweet Shop in Jaipur", description: "Fresh sweets and namkeen in Jaipur, made every day. Call or WhatsApp Asha Store to order today." };
  let r = await w.does({ do: "seo_fix" });
  assert.match(r.notes[0].text, /not made yet/);                               // no website
  const c = w.site({ about: "A shop.", seo: { googleVerify: "tag1" } });
  r = await w.does({ do: "seo_fix" });
  const card = r.rows[0].card;
  assert.match(card.title, /for Google/);
  assert.deepEqual(card.lines.slice(0, 5), ["City: “Jaipur”", "Type of business: “Sweet shop”", "Areas served: “Jaipur”", "The title Google shows: “Asha Store – Sweet Shop in Jaipur”", `The description Google shows: “${w.seoWords.description}”`]);
  assert.equal(card.warn.length, 2);                                           // the About is short, and there are no products
  assert.equal(c.data.seo.city, undefined);                                    // nothing changes before the yes
  const done = await w.yes(r.rows[0].id);
  assert.match(done.result.text, /no promise/);
  assert.deepEqual(c.data.seo, { googleVerify: "tag1", city: "Jaipur", category: "Sweet shop", areas: ["Jaipur"] });
  assert.equal(c.data.seoTitle, "Asha Store – Sweet Shop in Jaipur");
  assert.equal(c.data.about, "A shop.");                                       // the About is never written here
  // all filled now: nothing to do, and it says what is left for the owner
  r = await w.does({ do: "seo_fix" });
  assert.match(r.notes[0].text, /already filled in/); assert.match(r.notes[0].text, /About text is short/);
  // taken back
  const id = (await S.tellList(w.owner)).find((x) => x.can_undo)?.id;
  const back = await w.undo(id);
  assert.match(back.result?.text ?? back.text ?? "", /back as it was/);
  assert.deepEqual([c.data.seo, c.data.seoTitle], [{ googleVerify: "tag1" }, undefined]);
});

test("the website for Google: bad words from the AI are dropped, and a free plan is told so", async () => {
  const w = world();
  w.seoFacts = { business: "Asha Store", trade: "", city: "", areas: [], reach: "local" };
  w.seoWords = { title: "BEST SHOP", description: "short" };
  w.site({ about: "x".repeat(100), seo: { city: "Delhi", category: "Bakery", areas: ["Rohini"] } });
  let r = await w.does({ do: "seo_fix" });
  assert.match(r.notes[0].text, /already filled in/);                          // nothing by rule, and the AI's two lines were not fit to keep
  w.seoWords = null;
  r = await w.does({ do: "seo_fix" });
  assert.match(r.notes[0].text, /already filled in/);
  w.seoFacts = null;
  r = await w.does({ do: "seo_fix" });
  assert.match(r.notes[0].text, /could not read your details/);
  w.sitePlan = "free";
  r = await w.does({ do: "seo_fix" });
  assert.match(r.notes[0].text, /paid plan/);
});

test("the catalogue: the link when there are products, else what to do first", async () => {
  const w = world();
  let r = await w.does({ do: "catalogue" });
  assert.match(r.notes[0].text, /website is not made yet/);
  const c = w.site();
  r = await w.does({ do: "catalogue" });
  assert.match(r.notes[0].text, /catalogue is empty/); assert.equal(r.notes[0].link.href, "/poster/products");
  c.data.pages.push({ id: "p", slug: "products", label: "Products", blocks: [{ id: "b", kind: "product", title: "", items: [{ name: "Kaju Katli", price: "900", features: [], specs: [] }, { name: "Sample", sample: true, features: [], specs: [] }] }] });
  r = await w.does({ do: "catalogue" });
  assert.match(r.notes[0].text, /catalogue is ready: 1 products/); assert.equal(r.notes[0].link.href, `/c/${c.username}/catalogue`);
  assert.equal(r.rows.length, 0);                                              // nothing to say yes to: nothing is changed
  c.data.pages.push({ id: "c", slug: "catalogue", label: "Catalogue", blocks: [] });
  r = await w.does({ do: "catalogue" });
  assert.match(r.notes[0].text, /its own page named/);
});

test("talk, not work, and what it could not place go to the friend; its old line is what is said when the friend's AI gives no answer", async () => {
  const w = world(), heard = [];
  w.hands.talk = async (said, fallback) => { heard.push({ said, fallback }); return "Aaj ka din lamba raha. Paani pi kar 10 minute baith jaiye."; };
  w.routed = { kind: "hello" };
  assert.deepEqual(await w.say("aaj bahut thak gaya"), { kind: "text", text: "Aaj ka din lamba raha. Paani pi kar 10 minute baith jaiye." });
  w.routed = { kind: "something else" };                                   // not placed
  assert.equal((await w.say("pata nahi kya karun")).text, "Aaj ka din lamba raha. Paani pi kar 10 minute baith jaiye.");
  assert.deepEqual(heard.map((h) => h.said), ["aaj bahut thak gaya", "pata nahi kya karun"]);
  assert.match(heard[0].fallback, /tell me|बताइए/i);
  assert.match(heard[1].fallback, /did not follow|समझ नहीं पाया/);
  // the friend gives nothing, or fails: the old line
  w.hands.talk = async () => "";
  w.routed = { kind: "hello" };
  assert.match((await w.say("namaste")).text, /tell me|बताइए/i);
  w.hands.talk = async () => { throw new Error("down"); };
  w.routed = { kind: "none" };
  assert.match((await w.say("hmm")).text, /did not follow|समझ नहीं पाया/);
  // without the hand (the real route): friendReply itself; with no AI key it says the old line and reads nothing
  delete w.hands.talk; delete process.env.GEMINI_API_KEY;
  w.routed = { kind: "hello" };
  assert.match((await w.say("namaste")).text, /tell me|बताइए/i);
  // a question and work are not talk
  w.hands.talk = async () => { throw new Error("must not be asked"); };
  w.routed = { kind: "answer" };
  assert.equal((await w.say("How much did we sell?")).text, "This month: ₹12,000");
  assert.equal(w.mine().length, 0);
});

/* ---------------- the caring partner: a reminder that repeats (launch list A1) ---------------- */
test("a reminder that repeats: the card says every time, the yes saves them; with no time it asks", async () => {
  const w = world();
  const card = await card1(w, { do: "remind", title: "दवा", repeat: "daily", times: ["09:00", "21:00"], kind: "medicine" });
  assert.equal(card.card.title, "Your reminder will be written");
  assert.deepEqual(card.card.lines, ["💊 “दवा”", "When: Every day · 9:00 AM, 9:00 PM"]);
  assert.match((await w.yes(card.id)).result.text, /remind you on time/);
  assert.deepEqual(w.selfs.at(-1), { action: "self_add", title: "दवा", kind: "medicine", repeat: "daily", times: ["09:00", "21:00"], days: [], until: "" });
  const some = await card1(w, { do: "remind", title: "Gym", days: [1, 4], times: ["07:00"], until: "2027-01-31" });
  assert.match(some.card.lines[1], /^When: Mon, Thu · 7:00 AM$/);
  assert.match(some.card.lines[2], /^Until: /);
  await w.yes(some.id);
  assert.deepEqual(w.selfs.at(-1), { action: "self_add", title: "Gym", repeat: "daily", times: ["07:00"], days: [1, 4], until: "2027-01-31" });
  assert.match(await ask1(w, { do: "remind", title: "दवा", repeat: "daily" }), /At what time/);
});

/* ---------------- it follows the talk, and does small work by itself (27 Dec 2026) ---------------- */
test("the talk before and the notes go to the AI with the sentence, to the answer and to the friend", async () => {
  const w = world(), mem = { talk: [{ from: "owner", text: "Fan ka daam batao", at: new Date(NOW - MIN).toISOString() }, { from: "you", text: "₹900", at: new Date(NOW - MIN).toISOString() }], notes: [{ id: uuid(), text: "Closed on Sunday", kind: "fact" }] };
  const seen = [];
  w.hands.answer = async (q, m) => { seen.push(m); return "ok"; };
  w.routed = { kind: "answer" };
  await S.tellSay(w.ctx(), "aur kitna stock hai?", null, mem);
  assert.match(w.heard[0], /NOTES: Closed on Sunday\nEARLIER in this talk:\nOwner \(today \d\d:\d\d\): Fan ka daam batao\nYou \(today \d\d:\d\d\): ₹900\nOWNER: "aur kitna stock hai\?"/);
  assert.equal(seen[0], mem);
  await w.say("bina yaad ke");
  assert.doesNotMatch(w.heard[1], /EARLIER in|NOTES:/);
});
test("what the light AI could not place goes once to the strong one", async () => {
  const w = world(), hard = [];
  w.hands.route = async (s, i, h) => { hard.push(!!h); return h ? { kind: "answer" } : { kind: "none" }; };
  assert.equal((await w.say("hmm wahi wala")).text, "This month: ₹12,000");
  assert.deepEqual(hard, [false, true]);
});
test("small work inside the owner's limits is done at once, once, and can be taken back; outside them it asks", async () => {
  const w = world(), it = w.item({ name: "Ceiling fan", qty: 10, price_paise: 100000 });
  const limits = (own, more = {}) => { db.gm_settings = [{ id: uuid(), owner_id: w.owner, limits: { own, ...more } }]; };
  const count = (qty) => card1(w, { do: "stock", name: "Ceiling fan", mode: "set", qty });
  assert.equal((await count(12)).status, "waiting"); assert.equal(it.qty, 10);          // no settings row: everything asks
  limits({ stock: false }); assert.equal((await count(12)).status, "waiting");
  limits({ stock: true, pieces: 5, day: 2 });
  const done = await count(12);
  assert.equal(done.status, "done"); assert.equal(done.result.auto, true); assert.equal(done.can_undo, true); assert.equal(it.qty, 12);
  assert.equal((await count(40)).status, "waiting"); assert.equal(it.qty, 12);          // 28 pieces: over the limit
  const back = await w.undo(done.id);
  assert.equal(back.status, "undone"); assert.equal(it.qty, 10);
  assert.equal((await count(11)).status, "done");                                       // the second of the day
  assert.equal((await count(12)).status, "waiting"); assert.equal(it.qty, 11);          // the day's two are used, the one taken back counts too
  later(24 * HOUR);
  assert.equal((await count(12)).status, "done");
  delete db.gm_settings;
});
test("a bill, a new lead and a stage wait for the yes with every switch on", async () => {
  const w = world(); w.item({ name: "Fan", qty: 5, price_paise: 100000 }); w.lead({ name: "Raju", phone: "+919812234567" });
  db.gm_settings = [{ id: uuid(), owner_id: w.owner, limits: { auto_team: true, own: { notes: true, stock: true, price: true, pct: 20, pieces: 500, day: 50 } } }];
  assert.equal((await card1(w, { do: "bill", type: "sale", customer: "Raju", lines: [{ name: "Fan", qty: 1 }] })).status, "waiting");
  assert.equal((await card1(w, { do: "lead_add", name: "Mohan", phone: "9812299999" })).status, "waiting");
  assert.equal((await card1(w, { do: "lead_stage", who: "Raju", stage: "interested" })).status, "waiting");
  assert.equal((await card1(w, { do: "remind", title: "Bank", at: "2026-12-30T10:00" })).status, "done");
  delete db.gm_settings;
});

/* ---------------- standing rules, the web, and work on other people's apps (27 Dec 2026) ---------------- */
test("a standing rule: a card says when, what and that only the owner is told; the yes makes it, taking it back removes it", async () => {
  const w = world(), R = await jiti.import("./gm-rules-server.ts"); db.mgr_rules = []; R.forgetRules();
  const want = { do: "rule", title: "Dues list", ask: "Who owes us money?", source: "records", repeat: "weekly", days: [1], times: ["09:00"] };
  const c = await card1(w, want);
  assert.equal(c.status, "waiting"); assert.equal(db.mgr_rules.length, 0);
  assert.equal(c.card.title, "This rule will be made"); assert.match(c.card.lines[0], /Mon.*9:00 AM/); assert.match(c.card.lines[1], /Who owes us money/); assert.match(c.card.lines[3], /nothing goes to a customer/);
  const done = await w.yes(c.id);
  assert.equal(done.status, "done"); assert.equal(db.mgr_rules.length, 1); assert.equal(db.mgr_rules[0].owner_id, w.owner); assert.equal(done.can_undo, true);
  await w.yes(c.id); assert.equal(db.mgr_rules.length, 1);                                    // two taps, one rule
  const off = await card1(w, { do: "rule_off", which: "dues list" });
  await w.yes(off.id); assert.equal(db.mgr_rules[0].paused, true);
  await w.undo(off.id); assert.equal(db.mgr_rules[0].paused, false); assert.ok(db.mgr_rules[0].next_at);
  assert.equal((await w.undo(c.id)).status, "undone"); assert.equal(db.mgr_rules.length, 0);
  assert.match(await ask1(w, { ...want, repeat: "", days: [] }), /How often/);
});
test("a rule never makes itself, with every switch on; the fourth web rule is refused; before the migration it says later", async () => {
  const w = world(), R = await jiti.import("./gm-rules-server.ts"); db.mgr_rules = []; R.forgetRules();
  db.gm_settings = [{ id: uuid(), owner_id: w.owner, limits: { auto_team: true, own: { notes: true, stock: true, price: true, pct: 20, pieces: 500, day: 50 } } }];
  const web = (n) => ({ do: "rule", title: `Prices ${n}`, ask: `What do others take for fan ${n}?`, source: "web", repeat: "daily", times: ["09:00"] });
  for (const n of [1, 2, 3]) { const c = await card1(w, web(n)); assert.equal(c.status, "waiting"); await w.yes(c.id); }
  w.routed = { kind: "do", actions: [web(4)] }; const no = await w.say("one more");
  assert.equal(no.rows.length, 0); assert.match(no.notes[0].text, /already have 3 rules/); assert.equal(db.mgr_rules.length, 3);
  delete db.gm_settings; delete db.mgr_rules; R.forgetRules();
  w.routed = { kind: "do", actions: [web(5)] }; assert.match((await w.say("again")).notes[0].text, /ready in a little while/);
  db.mgr_rules = []; R.forgetRules();
});
test("the web: the answer with its pages; down: said plainly", async () => {
  const w = world(), asked = [];
  w.hands.web = async (q, links) => { asked.push([q, links]); return { text: "₹900 to ₹1,100", sources: [{ title: "shop.in", url: "https://shop.in/fan" }], searched: ["ceiling fan price Hisar"], ok: true }; };
  w.routed = { kind: "web", question: "Fan price in Hisar?", links: ["https://shop.in"] };
  const r = await w.say("dusre kitne ka bechte hain?");
  assert.deepEqual(asked[0], ["Fan price in Hisar?", ["https://shop.in"]]); assert.equal(r.text, "₹900 to ₹1,100");
  assert.deepEqual(r.sources, [{ href: "https://shop.in/fan", label: "shop.in" }, { href: "https://www.google.com/search?q=ceiling%20fan%20price%20Hisar", label: "See more on Google" }]);
  w.hands.web = async () => { throw new Error("down"); };
  assert.match((await w.say("phir se")).text, /could not look/);
});
test("a mail is written and shown, never sent; a calendar entry is a filled-in link; an unknown time is asked", async () => {
  const w = world();
  w.hands.write = async (want) => ({ what: want.what, to: want.to, subject: "Late parcel", body: "Dear Sir, please send order [order number]." });
  w.routed = { kind: "write", what: "mail", to: "a@b.co", points: "parcel is late" };
  const r = await w.say("supplier ko mail likho"); assert.equal(r.draft.to, "a@b.co"); assert.match(r.text, /Fill in the places/); assert.equal(w.mine().length, 0); assert.equal(w.sent().length, 0);
  w.hands.write = async () => null; assert.match((await w.say("x")).text, /could not write/);
  w.routed = { kind: "event", title: "CA meeting", at: "2026-12-28T10:00", minutes: 30 };
  assert.match((await w.say("calendar me dalo")).link.href, /^https:\/\/calendar\.google\.com\/.*dates=20261228T043000Z\/20261228T050000Z/);
  w.routed = { kind: "event", title: "CA meeting" }; assert.equal((await w.say("calendar")).kind, "ask");
});
test("Google profile: made when there is none, the linked one is named; a registration opens its own page", async () => {
  const w = world(); w.hands.googleName = async () => ""; w.routed = { kind: "profile" };
  const r = await w.say("google profile bana do"); assert.equal(r.link.href, "/poster/google/new"); assert.equal(r.open, true);
  w.hands.googleName = async () => "Asha Store"; assert.match((await w.say("google profile")).text, /Asha Store.*already linked/);
  w.routed = { kind: "outside", key: "udyam" }; assert.equal((await w.say("udyam karna hai")).link.href, "/poster/outside?key=udyam");
  w.routed = { kind: "outside", key: "passport" }; assert.equal((await w.say("passport")).link.href, "/poster/outside");
  // a Google Form: its questions are written and opened; nothing is made on Google before the owner presses it there
  w.routed = { kind: "gform", about: "free water test, ask name and mobile" }; w.gform = "Free water test"; const g = await w.say("google form banao"); assert.deepEqual([g.link.href, g.open, g.card], ["/poster/google/forms", true, undefined]); assert.match(g.text, /Free water test/);
  w.gform = null; assert.equal((await w.say("google form banao")).link.href, "/poster/google/forms"); w.routed = { kind: "gform", about: "" }; assert.equal((await w.say("google form")).kind, "ask");
});
