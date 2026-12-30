// Run: node --test src/lib/gm-server.test.mjs
// The general manager's server part against a stand-in for the database (the same REST questions, answered from memory), with the clock
// held still. It proves the flow: check → daily record → advice → the owner's yes or no → the work. It cannot prove that the real
// database understands every question: that is seen only after migration 0128 has run.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";

/* ---------------- the clock ---------------- */
const RealDate = Date;
let NOW = RealDate.UTC(2026, 11, 24, 5, 0);            // Thursday 24 Dec 2026, 10:30 in India
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };
const setClock = (y, m, d, hIst, min = 0) => { NOW = RealDate.UTC(y, m - 1, d, hIst, min) - 5.5 * 3600_000; };
const DAY = "2026-12-24";
/** n days before 24 Dec, at this hour in India. */
const iso = (ago, h = 12) => new RealDate(RealDate.UTC(2026, 11, 24 - ago, h) - 5.5 * 3600_000).toISOString();
const dayAgo = (ago) => new RealDate(RealDate.UTC(2026, 11, 24 - ago)).toISOString().slice(0, 10);

/* ---------------- the stand-in database ---------------- */
const TABLES = ["gm_settings", "gm_goals", "gm_days", "gm_proposals", "ms_bills", "crm_sales", "leads", "ms_items", "ms_units", "ad_campaigns", "cards", "card_events", "google_accounts", "mgr_settings", "mgr_self"];
const db = Object.fromEntries(TABLES.map((t) => [t, []]));
const DEFAULTS = { gm_proposals: () => ({ status: "pending", result: {}, base: {}, outcome: {}, weight: 0, decided_at: null }), gm_settings: () => ({ limits: {}, insight: {}, asked: [], check_day: null, brief_day: null, checked_at: null }), gm_goals: () => ({ done_at: null }), gm_days: () => ({ books: {}, state: {} }) };
let seq = 0, migrated = true;
const broken = new Set(), asked = [];
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const cmp = (v, arg) => (typeof v === "number" ? v - Number(arg) : String(v).includes("T") && String(arg).includes("T") ? RealDate.parse(v) - RealDate.parse(arg) : String(v) < arg ? -1 : String(v) > arg ? 1 : 0);
const inList = (arg) => arg.replace(/^\(|\)$/g, "").split(",").map((x) => x.replace(/^"|"$/g, ""));
function holds(v, expr) {
  const [op, ...rest] = expr.split("."), arg = rest.join(".");
  if (op === "not") return v == null ? false : !holds(v, arg);
  if (op === "is") return arg === "null" ? v == null : v === (arg === "true");
  if (v == null) return false;
  if (op === "eq") return String(v) === arg;
  if (op === "neq") return String(v) !== arg;
  if (op === "gt") return cmp(v, arg) > 0;
  if (op === "gte") return cmp(v, arg) >= 0;
  if (op === "lt") return cmp(v, arg) < 0;
  if (op === "lte") return cmp(v, arg) <= 0;
  if (op === "in") return inList(arg).includes(String(v));
  if (op === "cs") return arg.replace(/^\{|\}$/g, "").split(",").every((x) => Array.isArray(v) && v.includes(x));
  throw new Error(`the stand-in does not know "${op}"`);
}
const WORDS = new Set(["select", "order", "limit", "offset", "on_conflict"]);
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), table = u.pathname.split("/").pop(), method = init.method ?? "GET", prefer = String(init.headers?.Prefer ?? "");
  asked.push(`${method} ${table}`);
  const answer = (status, body, headers = {}) => new Response(body === null ? "" : JSON.stringify(body), { status, headers });
  if (!db[table] || (!migrated && table.startsWith("gm_"))) return answer(404, { code: "PGRST205", message: `Could not find the table 'public.${table}' in the schema cache` });
  if (broken.has(table)) return answer(500, { message: "the database is away" });
  const filters = [...u.searchParams].filter(([k]) => !WORDS.has(k));
  const rows = () => db[table].filter((r) => filters.every(([k, e]) => holds(r[k], e)));
  if (method === "GET") {
    let out = rows();
    const total = out.length, order = (u.searchParams.get("order") ?? "").split(",").filter(Boolean).map((o) => o.split("."));
    out = [...out].sort((a, b) => { for (const [k, dir] of order) { const c = cmp(a[k] ?? "", String(b[k] ?? "")); if (c) return dir === "desc" ? -c : c; } return 0; });
    const from = Number(u.searchParams.get("offset") ?? 0), n = Number(u.searchParams.get("limit") ?? 1e9);
    return answer(200, out.slice(from, from + n), prefer.includes("count=exact") ? { "content-range": `0-0/${total}` } : {});
  }
  const body = init.body ? JSON.parse(init.body) : null;
  if (method === "POST") {
    const keys = (u.searchParams.get("on_conflict") ?? "").split(",").filter(Boolean), made = [];
    for (const row of Array.isArray(body) ? body : [body]) {
      const old = keys.length ? db[table].find((r) => keys.every((k) => r[k] === row[k])) : null;
      if (old && prefer.includes("merge-duplicates")) { Object.assign(old, row); made.push(old); continue; }
      if (old && prefer.includes("ignore-duplicates")) continue;
      if (old) return answer(409, { message: "duplicate key value violates unique constraint" });
      const fresh = { id: uuid(), created_at: new Date().toISOString(), ...(DEFAULTS[table]?.() ?? {}), ...row };
      db[table].push(fresh); made.push(fresh);
    }
    return answer(201, prefer.includes("return=representation") ? made : null);
  }
  if (method === "PATCH") { const hit = rows(); for (const r of hit) Object.assign(r, body); return answer(200, prefer.includes("return=representation") ? hit : null); }
  if (method === "DELETE") { const hit = new Set(rows()); db[table] = db[table].filter((r) => !hit.has(r)); return answer(204, null); }
  return answer(405, { message: "no" });
};

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const S = await jiti.import("./gm-server.ts");

/* ---------------- a shop ---------------- */
const X = "11111111-1111-4111-8111-111111111111", Y = "22222222-2222-4222-8222-222222222222";
let owners = 0;
/** A new account with two months of records: Aata sold 10 before and 2 now and stands at zero; Cheeni is new, sells, and one is left;
 *  IndiaMART brought 10 leads the week before last and none last week, WhatsApp 4 last week. */
function shop() {
  const owner = `aaaaaaaa-aaaa-4aaa-8aaa-${String(++owners).padStart(12, "0")}`;
  const bill = (ago, id, name, qty, rupees, who) => db.ms_bills.push({ id: uuid(), owner_id: owner, kind: "sale", status: "paid", customer_name: who, customer_phone: "", total_paise: qty * rupees * 100, profit_paise: qty * rupees * 20, balance_paise: 0, created_at: iso(ago),
    lines: [{ itemId: id, name, qty, price: rupees * 100, discount: 0, cost: rupees * 80 }] });
  db.ms_items.push({ id: X, owner_id: owner, name: "Aata 10kg", brand: "", model: "", variant: "", qty: 0, low_qty: 2, serial: false, cost_paise: 40000, active: true, kind: "accessory", created_at: iso(200) },
    { id: Y, owner_id: owner, name: "Cheeni 5kg", brand: "", model: "", variant: "", qty: 1, low_qty: 0, serial: false, cost_paise: 20000, active: true, kind: "accessory", created_at: iso(20) });
  for (let i = 0; i < 10; i += 1) bill(35 + i, X, "Aata 10kg", 1, 500, `Customer ${i}`);
  bill(3, X, "Aata 10kg", 1, 500, "Customer 1"); bill(5, X, "Aata 10kg", 1, 500, "Customer 2");
  for (const ago of [2, 4, 6, 8, 10, 12]) bill(ago, Y, "Cheeni 5kg", 1, 250, `Buyer ${ago}`);
  const lead = (ago, source, h = 12) => db.leads.push({ id: uuid(), owner_id: owner, source, src: null, ad_title: null, status: "contacted", tags: [], created_at: iso(ago, h) });
  for (let i = 0; i < 10; i += 1) lead(8 + (i % 7), "indiamart", 10 + (i % 3));
  for (const ago of [1, 2, 3, 4]) lead(ago, "whatsapp");
  return owner;
}
const mkAll = (owner, x = {}) => ({ settings: { owner_id: owner, enabled: true, watch: {}, morning_hour: 9, ...(x.settings ?? {}) }, people: x.people ?? [], depts: x.depts ?? [], tasks: x.tasks ?? [] });
const TEAM = { depts: [{ id: "d-buy", kind: "purchase", name: "Purchase" }, { id: "d-sale", kind: "sales", name: "Sales" }],
  people: [{ id: "p-ravi", name: "Ravi", active: true, jobs_only: false, dept: "d-buy" }, { id: "p-sunil", name: "Sunil", active: true, jobs_only: false, dept: "d-buy" }, { id: "p-tech", name: "Tech", active: true, jobs_only: true, dept: "d-buy" }],
  tasks: [{ person_id: "p-ravi", status: "open" }, { person_id: "p-ravi", status: "open" }, { person_id: "p-sunil", status: "open" }] };
const mkHands = (log, awayIds = []) => ({
  giveWork: async (all, to, title, details, dueAt) => { log.push({ give: to[0].person.name, dept: to[0].dept?.name, title, details, dueAt }); return [{ id: `task-${log.length}`, person_id: to[0].person.id, title }]; },
  deptPeople: (all, deptId) => all.people.filter((p) => p.active && p.dept === deptId),
  sendTask: async (all, t) => { log.push({ sent: t.id }); return true; },
  away: (all, p) => awayIds.includes(p.id),
  tell: async (title, text) => { log.push({ tell: text }); return true; },
});
const mine = (table, owner) => db[table].filter((r) => r.owner_id === owner);

test("before the database step has run, every part stays quiet and writes nothing", async () => {
  const owner = shop(), log = [];
  migrated = false;
  try {
    assert.deepEqual(await S.gmState(owner), { missing: true });
    assert.equal(await S.gmCheck(owner, {}, [], false), null);
    assert.equal(await S.gmRun(mkAll(owner), mkHands(log)), 0);
    assert.deepEqual(await S.gmWaiting(owner), []);
    assert.equal(await S.gmAnswer(mkAll(owner), 1, true, mkHands(log)), "");
    assert.deepEqual(await S.gmReportLines(owner), []);
    assert.deepEqual(await S.gmFacts(owner), {});
    assert.equal(await S.saveLimits(owner, { brief: false }), false);
  } finally { migrated = true; }
  assert.deepEqual(log, []);
  assert.equal(mine("mgr_self", owner).length + mine("gm_days", owner).length + mine("gm_proposals", owner).length, 0);
});

test("a check keeps the daily record, the findings and the advice; a second check brings nothing twice", async () => {
  const owner = shop();
  assert.deepEqual((await S.gmState(owner)).proposals, []);                       // no row of its own yet: defaults, nothing waiting
  const got = await S.gmCheck(owner, {}, [], false);
  assert.deepEqual(got.fresh.map((p) => p.kind), ["leads_down", "item_out", "item_fall"]);
  // The daily record: 61 days, the sale of a day, and how things stood for today only.
  const days = mine("gm_days", owner);
  assert.equal(days.length, 61);
  assert.deepEqual(days.find((d) => d.day === dayAgo(3)).books, { sale: 500, orders: 1, profit: 100, leads: 1, by: { whatsapp: 1 } });
  assert.deepEqual(days.find((d) => d.day === dayAgo(3)).state, {});
  const today = days.find((d) => d.day === DAY);
  assert.deepEqual(today.state.out, [`i:${X}`]);
  assert.equal(today.state.low, 1); assert.equal(today.state.stock_value, 200);
  // The findings: leads over full days up to last night, and the per-item counts are not stored.
  const st = await S.gmState(owner);
  assert.equal(st.missing, false); assert.equal(st.day, DAY);
  assert.deepEqual([st.insight.leads.a, st.insight.leads.b, st.insight.leads.pct], [4, 10, -60]);
  assert.deepEqual(st.insight.products.units, {});
  assert.equal(st.insight.products.falling[0].name, "Aata 10kg");
  assert.deepEqual(st.insight.products.falling[0].why.map((w) => w.k), ["out", "fewer_buyers"]);
  assert.equal(st.insight.products.runout[0].name, "Cheeni 5kg");
  assert.deepEqual(st.proposals.map((p) => [p.kind, p.status]), [["leads_down", "pending"], ["item_out", "pending"], ["item_fall", "pending"]]);
  assert.deepEqual(st.insight.leads.todo, [{ k: "check_src", name: "indiamart" }, { k: "add_src", name: "ad,justdial" }]);
  const facts = await S.gmFacts(owner);
  assert.equal(facts.what_sells.sells_less_than_before[0].name, "Aata 10kg");
  assert.deepEqual(facts.leads_by_source.sources.map((s) => [s.from, s.last_7_days, s.the_7_before]), [["IndiaMART", 0, 10], ["WhatsApp", 4, 0]]);
  assert.equal(facts.goals, undefined);
  // Nobody to give work to: the work is offered for the owner's own list.
  assert.equal(st.proposals.find((p) => p.kind === "item_out").data.solo, true);
  // Again: the same refs are there, nothing new.
  assert.deepEqual((await S.gmCheck(owner, {}, [], false)).fresh, []);
  assert.equal(mine("gm_proposals", owner).length, 3);
  assert.equal(mine("gm_days", owner).length, 61);
});

test("records that could not be read in full: no check, nothing written", async () => {
  const owner = shop();
  broken.add("leads");
  try { assert.equal(await S.gmCheck(owner, {}, [], false), null); } finally { broken.delete("leads"); }
  assert.equal(mine("gm_days", owner).length + mine("gm_proposals", owner).length, 0);
  assert.equal((await S.gmState(owner)).insight, null);
});

test("a yes with nobody to give it to goes into the owner's own work; one answer only; a no is kept", async () => {
  const owner = shop(), log = [], all = mkAll(owner, { settings: { enabled: false } }), hands = mkHands(log);
  await S.gmCheck(owner, {}, [], false);
  const ps = (await S.gmState(owner)).proposals, down = ps.find((p) => p.kind === "leads_down"), out = ps.find((p) => p.kind === "item_out"), fall = ps.find((p) => p.kind === "item_fall");
  const done = await S.gmDecideById(all, out.id, true, hands);
  assert.deepEqual([done.status, done.result], ["done", { self: true }]);
  assert.deepEqual(mine("mgr_self", owner).map((x) => [x.title, x.due_at, x.repeat]), [["Cheeni 5kg 5 दिन में खत्म होगा: supplier से rate पूछें", null, ""]]);
  assert.equal(await S.gmDecideById(all, out.id, true, hands), null);              // a second tap
  assert.equal(await S.gmDecideById(all, out.id, false, hands), null);
  assert.equal(mine("mgr_self", owner).length, 1);
  const no = await S.gmDecideById(all, fall.id, false, hands);
  assert.deepEqual([no.status, no.result], ["rejected", {}]);
  assert.equal(await S.gmDecideById(all, "not-an-id", true, hands), null);
  assert.equal(await S.gmDecideById(mkAll(shop()), down.id, true, hands), null);   // another account cannot answer it
  assert.deepEqual(log, []);                                                       // nobody was written to
  // The next check does not bring the refused one, or the done one, again.
  assert.deepEqual((await S.gmCheck(owner, {}, [], false)).fresh, []);
  assert.deepEqual(mine("gm_proposals", owner).map((p) => p.status).sort(), ["done", "pending", "rejected"]);
  assert.match(S.resultLine(done), /^✅ आपके अपने काम में जोड़ दिया: Cheeni 5kg/);
  assert.match(S.resultLine(no), /^👍 ठीक है, ये नहीं करूँगा: /);
});

test("with a team, a yes gives the work to the least loaded person at work today and tells them at once", async () => {
  const owner = shop(), log = [], all = mkAll(owner, TEAM);
  await S.gmCheck(owner, {}, [], true);
  const ps = (await S.gmState(owner)).proposals, out = ps.find((p) => p.kind === "item_out"), fall = ps.find((p) => p.kind === "item_fall");
  assert.equal(out.data.solo, undefined);
  // Sunil has less work, but is away today: Ravi gets it.
  const a = await S.gmDecideById(all, out.id, true, mkHands(log, ["p-sunil"]));
  assert.deepEqual([a.status, a.result], ["done", { who: "Ravi", dept: "Purchase" }]);
  assert.equal(log[0].give, "Ravi"); assert.equal(log[0].dept, "Purchase");
  assert.equal(log[0].dueAt, new RealDate(NOW + 24 * 3600_000).toISOString());
  assert.deepEqual(log[1], { sent: "task-1" });
  // Nobody away: the one with the least open work, never the technician who only takes jobs.
  const b = await S.gmDecideById(all, fall.id, true, mkHands(log));
  assert.deepEqual(b.result, { who: "Sunil", dept: "Purchase" });
  assert.equal(mine("mgr_self", owner).length, 0);
  assert.match(S.resultLine(a), /^✅ Ravi को काम दे दिया: /);
  // Fewer leads: with nobody in marketing it goes into the owner's own work; with somebody there, to them, with two days for it.
  const down = ps.find((p) => p.kind === "leads_down"), owner3 = shop(), log3 = [];
  assert.deepEqual((await S.gmDecideById(all, down.id, true, mkHands(log))).result, { self: true });
  assert.match(mine("mgr_self", owner)[0].title, /^Lead बढ़ाएँ: IndiaMART का जोड़ \(connection\) जाँचें; /);
  await S.gmCheck(owner3, {}, [], true);
  const withMkt = mkAll(owner3, { ...TEAM, depts: [...TEAM.depts, { id: "d-mkt", kind: "marketing", name: "Marketing" }], people: [...TEAM.people, { id: "p-meena", name: "Meena", active: true, jobs_only: false, dept: "d-mkt" }] });
  assert.deepEqual((await S.gmDecideById(withMkt, (await S.gmState(owner3)).proposals.find((p) => p.kind === "leads_down").id, true, mkHands(log3))).result, { who: "Meena", dept: "Marketing" });
  assert.equal(log3[0].dueAt, new RealDate(NOW + 48 * 3600_000).toISOString());
  // Everybody away: the owner said yes, so it is still given.
  const owner2 = shop(), log2 = [];
  await S.gmCheck(owner2, {}, [], true);
  const out2 = (await S.gmState(owner2)).proposals.find((p) => p.kind === "item_out");
  assert.deepEqual((await S.gmDecideById(mkAll(owner2, TEAM), out2.id, true, mkHands(log2, ["p-ravi", "p-sunil"]))).result, { who: "Sunil", dept: "Purchase" });
});

test("the stock switch looks after an item under its own low mark: the same rate is not asked for a second time here", async () => {
  // Aata is out and has a low mark (2); Cheeni has none. With the switch on and a team, Aata is the switch's; without a team it comes here.
  const owner = shop(), kinds = (r) => r.fresh.map((p) => `${p.kind}:${p.data.name ?? ""}`);
  assert.deepEqual(kinds(await S.gmCheckNow(mkAll(owner, { ...TEAM, settings: { watch: { stock: true } } }))), ["leads_down:", "item_out:Cheeni 5kg"]);
  const owner2 = shop();
  assert.deepEqual(kinds(await S.gmCheckNow(mkAll(owner2, { settings: { watch: { stock: true } } }))), ["leads_down:", "item_out:Cheeni 5kg", "item_fall:Aata 10kg"]);
  const owner3 = shop();
  assert.deepEqual(kinds(await S.gmCheckNow(mkAll(owner3, TEAM))), ["leads_down:", "item_out:Cheeni 5kg", "item_fall:Aata 10kg"]);
});

test("old unpaid bills with a team: the switch is offered, and a yes turns it on without touching the other switches", async () => {
  const owner = shop(), log = [];
  for (const ago of [40, 50]) db.ms_bills.push({ id: uuid(), owner_id: owner, kind: "sale", status: "open", customer_name: "Udhaar", customer_phone: "", total_paise: 300000, profit_paise: 0, balance_paise: 300000, created_at: iso(ago), lines: [] });
  db.mgr_settings.push({ owner_id: owner, enabled: true, watch: { stock: true, set: true } });
  const all = mkAll(owner, { ...TEAM, settings: { watch: { stock: true, set: true } } });
  assert.equal((await S.gmCheck(owner, {}, [], false)).fresh.some((p) => p.kind === "watch_payments"), false);   // nobody to hand it to: not offered
  const got = await S.gmCheckNow(all);
  const w = got.fresh.find((p) => p.kind === "watch_payments");
  assert.deepEqual(w.data, { n: 2, amount: 6000 });
  const done = await S.gmDecideById(all, w.id, true, mkHands(log));
  assert.deepEqual(done.result, { watch: "payments" });
  assert.deepEqual(mine("mgr_settings", owner)[0].watch, { leads: false, stock: true, payments: true, sales: false, set: true });
  assert.equal(mine("mgr_settings", owner)[0].enabled, true);
  assert.equal(S.resultLine(done), "✅ आगे से वसूली का काम अपने आप टीम को दूँगा।");
  assert.deepEqual(log, []);
});

test("once a day by itself, with its advice on WhatsApp turned on: numbered advice to the owner, answered by its number", async () => {
  const owner = shop(), log = [], all = mkAll(owner, TEAM), hands = mkHands(log);
  await S.saveLimits(owner, { brief: true });
  setClock(2026, 12, 24, 8, 0);
  assert.equal(await S.gmRun(all, hands), 0);                                       // before the morning hour
  setClock(2026, 12, 24, 10, 30);
  assert.equal(await S.gmRun(mkAll(owner, { ...TEAM, settings: { enabled: false } }), hands), 0);   // switched off
  assert.equal(mine("gm_proposals", owner).length, 0);
  assert.equal(await S.gmRun(all, hands), 3);
  const tells = log.filter((x) => x.tell);
  assert.equal(tells.length, 1);
  assert.match(tells[0].tell, /^🧠 \*AI Manager की सलाह\*/);
  assert.match(tells[0].tell, /\*1\.\* इस हफ़्ते lead 60% कम आईं/);
  assert.match(tells[0].tell, /👉 ये काम लगा दूँ: IndiaMART का जोड़ \(connection\) जाँचें; /);
  assert.match(tells[0].tell, /\*3\.\* Aata 10kg की बिक्री 80% गिरी/);
  assert.match(tells[0].tell, /\*1 हाँ\* या \*1 नहीं\* — या AI Manager की screen पर दबाएँ।$/);   // nothing more waits on the screen
  const row = mine("gm_settings", owner)[0];
  assert.deepEqual([row.check_day, row.brief_day, row.asked.map((x) => x.n)], [DAY, DAY, [1, 2, 3]]);
  assert.equal(log.some((x) => x.give), false);                                     // nothing given without a yes
  // Later the same day: nothing again.
  setClock(2026, 12, 24, 12, 0);
  assert.equal(await S.gmRun(all, hands), 0);
  assert.equal(log.filter((x) => x.tell).length, 1);
  // The owner answers on WhatsApp.
  assert.deepEqual((await S.gmWaiting(owner)).map((x) => x.n), [1, 2, 3]);
  assert.match(await S.gmAnswer(all, 2, true, hands), /^✅ Sunil को काम दे दिया: Cheeni 5kg/);
  assert.equal(await S.gmAnswer(all, 2, true, hands), "");                          // already answered
  assert.equal(await S.gmAnswer(all, 9, true, hands), "");                          // no such number
  assert.match(await S.gmAnswer(all, 1, false, hands), /^👍 ठीक है/);
  assert.deepEqual((await S.gmWaiting(owner)).map((x) => x.n), [3]);
  assert.deepEqual(await S.gmReportLines(owner), ["\n🧠 मेरी 1 सलाह आपकी हाँ या ना के इंतज़ार में हैं (AI Manager की screen पर)।"]);
  // The next morning: nothing new, so nothing is written, and the numbers of the last message still stand.
  setClock(2026, 12, 25, 9, 15);
  assert.equal(await S.gmRun(all, hands), 0);
  assert.equal(mine("gm_settings", owner)[0].check_day, "2026-12-25");
  assert.equal(log.filter((x) => x.tell).length, 1);
  assert.deepEqual((await S.gmWaiting(owner)).map((x) => x.n), [3]);
  setClock(2026, 12, 24, 10, 30);
});

test("quiet hours: the daily check waits; as it starts (advice on WhatsApp off) it runs, writes to nobody and adds nothing to the night report", async () => {
  const owner = shop(), log = [], all = mkAll(owner, { ...TEAM, settings: { morning_hour: 6 } }), hands = mkHands(log);
  await S.saveLimits(owner, { brief: true });
  setClock(2026, 12, 24, 7, 0);                                                     // quiet until 8 by default
  assert.equal(await S.gmRun(all, hands), 0);
  assert.equal(mine("gm_proposals", owner).length, 0);
  setClock(2026, 12, 24, 8, 30);
  assert.equal(await S.gmRun(all, hands), 3);
  assert.equal(log.filter((x) => x.tell).length, 1);
  // Nothing set by the owner: anything that sends is off (owner, 24 Dec 2026). The advice waits on the screen.
  const owner2 = shop(), log2 = [];
  setClock(2026, 12, 24, 7, 0);
  assert.deepEqual((await S.gmState(owner2)).limits, { quiet_from: 21, quiet_to: 8, brief: false, auto_team: false, care: false, mgr_name: "", speak: "less", voice: "she", own: { notes: false, stock: false, pieces: 20, price: false, pct: 5, day: 10 } });
  assert.equal(await S.gmRun(mkAll(owner2, { ...TEAM, settings: { morning_hour: 6 } }), mkHands(log2)), 3);
  assert.deepEqual(log2, []);
  assert.deepEqual(mine("gm_settings", owner2)[0].asked, []);
  assert.deepEqual(await S.gmWaiting(owner2), []);
  assert.deepEqual(await S.gmReportLines(owner2), []);
  assert.equal((await S.gmState(owner2)).proposals.filter((p) => p.status === "pending").length, 3);
  setClock(2026, 12, 24, 10, 30);
});

test("allowed to give team work without asking: only to somebody at work today, and the owner is told what was given", async () => {
  const owner = shop(), log = [], all = mkAll(owner, TEAM);
  setClock(2026, 12, 24, 11, 0);
  await S.saveLimits(owner, { brief: true, quiet_from: 21, quiet_to: 8, auto_team: true });
  assert.equal(await S.gmRun(all, mkHands(log)), 3);
  assert.deepEqual(log.filter((x) => x.give).map((x) => x.give), ["Sunil", "Sunil"]);
  const ps = mine("gm_proposals", owner);
  assert.deepEqual(ps.filter((p) => p.status === "done").map((p) => [p.kind, p.result.auto]), [["item_out", true], ["item_fall", true]]);
  const tell = log.find((x) => x.tell).tell;
  assert.match(tell, /🤖 ये काम मैंने टीम को दे दिए:\n• Sunil को काम दे दिया: Cheeni 5kg/);
  assert.match(tell, /\*1\.\* इस हफ़्ते lead 60% कम आईं/);
  assert.deepEqual(mine("gm_settings", owner)[0].asked.map((x) => x.n), [1]);       // only what still needs the owner
  // Everybody away today: nothing is given by itself; it waits for the owner.
  const owner2 = shop(), log2 = [];
  setClock(2026, 12, 24, 11, 20);
  await S.saveLimits(owner2, { brief: true, quiet_from: 21, quiet_to: 8, auto_team: true });
  assert.equal(await S.gmRun(mkAll(owner2, TEAM), mkHands(log2, ["p-ravi", "p-sunil"])), 3);
  assert.equal(log2.some((x) => x.give), false);
  assert.equal(mine("gm_proposals", owner2).filter((p) => p.status === "pending").length, 3);
  setClock(2026, 12, 24, 10, 30);
});

test("goals: counted from the daily record, in the night report, and told on Monday even with no advice", async () => {
  const owner = shop();
  db.leads = db.leads.filter((l) => l.owner_id !== owner);                          // a business with no leads: nothing new on Monday
  db.gm_goals.push({ id: uuid(), owner_id: owner, kind: "sale", title: "", target: 10000, from_day: "2026-12-01", to_day: "2026-12-31", done_at: null, created_at: iso(20) },
    { id: uuid(), owner_id: owner, kind: "other", title: "दो और delivery वाले", target: 0, from_day: "2026-12-01", to_day: "2026-12-31", done_at: null, created_at: iso(19) });
  assert.equal((await S.gmState(owner)).goals[0].pace.done, 0);                     // nothing recorded yet
  await S.gmCheck(owner, {}, [], false);
  assert.deepEqual(await S.gmReportLines(owner), []);                               // its advice on WhatsApp is off: the night report says nothing of it
  await S.saveLimits(owner, { brief: true });
  const g = (await S.gmState(owner)).goals;
  // December so far: Aata 2 × 500 and Cheeni 6 × 250.
  assert.deepEqual([g[0].pace.done, g[0].pace.pct, g[0].pace.behind, g[0].pace.daysLeft], [2500, 25, true, 8]);
  assert.equal(g[1].kind, "other");
  const report = await S.gmReportLines(owner);
  assert.deepEqual(report.slice(0, 2), ["\n*🎯 लक्ष्य*", "• बिक्री: ₹2,500 / ₹10,000 (25%) — पीछे हैं; अब रोज़ ₹938 चाहिए (8 दिन बाकी)"]);
  assert.match(report[2], /मेरी 2 सलाह/);
  const facts = await S.gmFacts(owner);
  assert.deepEqual(facts.leads_by_source.sources, []);
  assert.deepEqual([facts.goals.length, facts.goals[0].done, facts.goals[0].needed_a_day], [1, 2500, 938]);
  // Monday 28 Dec: no new advice (all of it is there already), but the goal is told.
  const log = [];
  setClock(2026, 12, 28, 9, 30);
  assert.equal(await S.gmRun(mkAll(owner), mkHands(log)), 0);
  assert.equal(log.length, 1);
  assert.match(log[0].tell, /^🧠 \*AI Manager\*\n\n🎯 बिक्री: ₹2,500 \/ ₹10,000 \(25%\)/);
  setClock(2026, 12, 24, 10, 30);
});

test("housekeeping in a check: old unanswered advice goes, a yes that broke off is closed, and what a step changed is measured", async () => {
  const owner = shop();
  const row = (x) => { const r = { id: uuid(), owner_id: owner, area: "products", lane: "team", data: { name: "Aata 10kg" }, action: { type: "self" }, weight: 0, status: "pending", result: {}, base: {}, outcome: {}, decided_at: null, created_at: iso(1), ...x }; db.gm_proposals.push(r); return r; };
  const old = row({ ref: "old", kind: "dead_stock", created_at: iso(15) }), stuck = row({ ref: "stuck", kind: "dead_stock", decided_at: new RealDate(NOW - 20 * 60_000).toISOString() });
  const early = row({ ref: "early", kind: "item_fall", status: "done", decided_at: iso(5), base: { metric: "item_units", key: `i:${X}`, value: 9, day: dayAgo(5) } });
  const ripe = row({ ref: "ripe", kind: "item_fall", status: "done", decided_at: iso(15), base: { metric: "item_units", key: `i:${X}`, value: 9, day: dayAgo(15) } });
  const leads = row({ ref: "leads", kind: "leads_down", status: "done", decided_at: iso(8), base: { metric: "leads_week", value: 2, day: dayAgo(8) } });
  await S.gmCheck(owner, {}, [], false);
  assert.equal(old.status, "expired"); assert.equal(stuck.status, "failed");
  assert.deepEqual(early.outcome, {});
  assert.deepEqual(ripe.outcome, { value: 2, day: DAY });
  assert.deepEqual(leads.outcome, { value: 4, day: DAY });
});

test("no more than five new pieces of advice a day, and none while ten wait", async () => {
  const owner = shop();
  for (let i = 0; i < 10; i += 1) db.gm_proposals.push({ id: uuid(), owner_id: owner, ref: `w${i}`, area: "money", kind: "dead_stock", lane: "owner", data: {}, action: { type: "self" }, weight: 0, status: "pending", result: {}, base: {}, outcome: {}, decided_at: null, created_at: iso(1) });
  assert.deepEqual((await S.gmCheck(owner, {}, [], false)).fresh, []);
  assert.equal(mine("gm_proposals", owner).length, 10);
  db.gm_proposals.find((p) => p.owner_id === owner).status = "rejected";
  assert.equal((await S.gmCheck(owner, {}, [], false)).fresh.length, 3);
});

test("the questions it asks the database stay few", async () => {
  const owner = shop();
  asked.length = 0;
  await S.gmCheck(owner, {}, [], false);
  assert.ok(asked.length <= 22, `a check asked ${asked.length} times`);
  asked.length = 0;
  await S.gmState(owner);
  assert.ok(asked.length <= 4, `the screen asked ${asked.length} times`);
});
