// node --test bridge/worker.test.mjs
// The REAL worker of one linked number (index.mjs) with a stand-in WhatsApp, a stand-in database and a clock that can be moved: it is
// copied into a temp folder with its own files. No WhatsApp, no real number, no .env.local, no AI key (the menu answers).
// What is proved: at rest it asks the database nothing; a customer's message brings what the owner changed (the card within 5 minutes, the
// menu within one); a database that does not answer never costs the customer the answer; a card made again, or switched off.
// And since 28 Dec 2026: a database that does not answer never puts the AI into a chat that is the owner's (taken over, personal, the
// team, handed over): there the message waits until the CRM can say whose chat it is, and a follow-up is neither sent nor ended.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** A port nobody uses: two windows may run the tests at the same time. */
const freePort = () => new Promise((r) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => r(port)); }); });
const OWNER = "11111111-1111-4111-8111-111111111111", WA = await freePort(), CTL = await freePort(), DB = await freePort();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIN = 60_000;

/* ---------------- the stand-in WhatsApp library ---------------- */
const LIB = `
import { EventEmitter } from "node:events";
import { createServer } from "node:http";
// The clock can be moved, and what a person would wait for ("typing…") is twenty times shorter.
const Real = Date; let ahead = 0;
globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + ahead); } static now() { return Real.now() + ahead; } };
const later = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => later(f, ms > 1000 ? ms / 20 : ms, ...a);
// What the worker does by the clock can be asked for at once ("/beat": everything that runs every \`ms\`).
const every = globalThis.setInterval, beats = []; globalThis.setInterval = (f, ms, ...a) => { beats.push({ f, ms }); return every(f, ms, ...a); };
const ev = new EventEmitter(), out = []; let n = 0;
const sock = { ev, user: { id: "919999999999:7@s.whatsapp.net", name: "Stand-in" }, end() {}, async logout() {}, async sendPresenceUpdate() {}, async readMessages() {}, async presenceSubscribe() {}, waUploadToServer: async () => ({}),
  async sendMessage(jid, content) { n += 1; out.push({ jid, text: String(content.text ?? content.caption ?? "") }); return { key: { id: "OUT" + n, fromMe: true, remoteJid: jid }, message: { conversation: content.text ?? "" }, messageTimestamp: Math.floor(Date.now() / 1000) }; } };
export default function makeWASocket() { later(() => ev.emit("connection.update", { connection: "open" }), 20); return sock; }
export const useMultiFileAuthState = async () => ({ state: { creds: { me: { id: sock.user.id }, account: {}, registered: true }, keys: {} }, saveCreds() {} });
export const DisconnectReason = { loggedOut: 401 }, Browsers = { ubuntu: (x) => ["Ubuntu", x, "1"] };
export const downloadMediaMessage = async () => Buffer.alloc(0), fetchLatestWaWebVersion = async () => ({ version: [2, 3000, 1] }), getUrlInfo = async () => undefined;
createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const b = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
  if (req.url === "/clock") ahead += b.ms;
  if (req.url === "/beat") for (const x of beats) if (x.ms === b.ms) x.f();
  if (req.url === "/in") { n += 1; ev.emit("messages.upsert", { type: b.type ?? "notify", messages: [{ key: { remoteJid: b.jid, remoteJidAlt: b.alt, id: "IN" + n, fromMe: !!b.fromMe }, message: { conversation: b.text }, pushName: "Ravi", messageTimestamp: Math.floor(Date.now() / 1000) }] }); }
  res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(out));
}).listen(${CTL}, "127.0.0.1");
`;

/* ---------------- the stand-in database ---------------- */
const FACTS = /^(cards|card_templates|platform_settings|wa_flows|rpc\/card_ai_context|rpc\/card_owner_username)\b/;
const card = (o = {}) => ({ id: "c0000000-0000-4000-8000-000000000001", owner_id: OWNER, username: "demo-shop", active: true, data: { name: "Asha", company: "Asha Bakery" }, ...o });
const menu = (text) => ({ enabled: true, data: { greetNew: false, triggers: ["menu"], nodes: [{ id: "root", title: "Menu", text, options: [{ label: "Cakes", action: "text", text: "All cakes from 500" }] }] } });
/** `away`: no answer to anything; `no`: none for these tables; `gone`: an older database without these tables. */
const db = { cards: [card()], flow: menu("Welcome to {business}"), columns: true, away: false, slow: 0, no: new Set(), gone: new Set(), leads: [], crm: {}, mine: "" };
let asked = [], wrote = [];
const base = createServer(async (req, res) => {
  const u = new URL(req.url, "http://db"), what = u.pathname.replace("/rest/v1/", ""), q = u.searchParams;
  asked.push(what + (what === "platform_settings" ? `?${q.get("select")}` : ""));
  const chunks = []; for await (const c of req) chunks.push(c);
  const say = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  if (db.slow) await sleep(db.slow);
  if (db.away || db.no.has(what)) return say(500, { message: "away" });
  if (db.gone.has(what)) return say(404, { code: "PGRST205", message: `Could not find the table 'public.${what}' in the schema cache` });
  const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : null;
  if (body && !FACTS.test(what)) wrote.push({ what, method: req.method, body });
  if (what === "leads") {
    const is = (k) => q.get(k)?.slice(3), rows = db.leads.filter((l) => (!q.has("phone") || l.phone === is("phone")) && (!q.has("id") || l.id === is("id")));
    if (req.method === "PATCH") for (const l of rows) Object.assign(l, body);
    return say(200, rows);
  }
  if (what === "owner_prefs") return say(200, [{ crm: db.crm }]);
  if (what === "mgr_settings") return say(200, db.mine ? [{ owner_phone: db.mine }] : []);
  if (what === "cards") {
    const name = q.get("username")?.slice(3), live = q.get("active") === "eq.true";
    return say(200, db.cards.filter((c) => (!name || c.username === name) && (!live || c.active)).slice(0, Number(q.get("limit") ?? 1000)));
  }
  if (what === "wa_flows") return say(200, db.flow ? [db.flow] : []);
  if (what === "platform_settings") {
    const all = { bot_persona: "", bot_knowledge: "", shubhora_persona: "", shubhora_knowledge: "", shubhora_faq: "", ...(db.columns ? { shubhora_menu: {}, ai_v2: "off" } : {}) };
    const cols = q.get("select").split(",");
    return cols.every((c) => c in all) ? say(200, [Object.fromEntries(cols.map((c) => [c, all[c]]))]) : say(400, { code: "42703", message: "column does not exist" });
  }
  if (what === "rpc/card_owner_username") return say(200, "asha");
  return say(200, []);
});

/* ---------------- the worker ---------------- */
let dir, proc, log = "";
const ctl = (route, body) => fetch(`http://127.0.0.1:${CTL}${route}`, { method: "POST", body: JSON.stringify(body ?? {}) }).then((r) => r.json());
const sent = async (jid) => (await ctl("/out")).filter((x) => x.jid === jid).map((x) => x.text);
const facts = () => asked.filter((x) => FACTS.test(x));
let ahead = 0;
const forward = (ms) => { ahead += ms; return ctl("/clock", { ms }); };
/** Everything the worker does every `ms`, now; and the time a message needs to go all the way. */
const beat = async (ms, wait = 900) => { await ctl("/beat", { ms }); await sleep(wait); };
let people = 0;
/** A new customer writes "menu"; the text of the answer ("" = none within `wait` ms). */
async function writes(text = "menu", { wait = 6000, jid = `9198000000${String(++people).padStart(2, "0")}@s.whatsapp.net`, ...more } = {}) {
  const had = (await sent(jid)).length;
  await ctl("/in", { jid, text, ...more });
  for (const until = Date.now() + wait; Date.now() < until;) { const now = await sent(jid); if (now.length > had) return now.at(-1); await sleep(40); }
  return "";
}
async function start() {
  ahead = 0;
  proc = spawn(process.execPath, [path.join(dir, "bridge", "index.mjs")], { cwd: dir, stdio: ["ignore", "pipe", "pipe"], env: { PATH: process.env.PATH, HOME: dir, WA_PORT: String(WA), WA_TENANT_ID: OWNER, WA_DATA_DIR: path.join(dir, "data"),
    WA_PLAN_EXPIRES_AT: "2099-01-01T00:00:00.000Z", NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DB}`, SUPABASE_SERVICE_ROLE_KEY: "stand-in", APP_INTERNAL_URL: `http://127.0.0.1:${DB}` } });
  proc.stdout.on("data", (c) => { log += c; }); proc.stderr.on("data", (c) => { log += c; });
  for (let i = 0; i < 150; i++) { try { if ((await (await fetch(`http://127.0.0.1:${WA}/status`)).json()).state === "connected") break; } catch { /* not up yet */ } await sleep(100); }
}
/** The worker is ended and started again with the files it has (a deploy, a crash, the server's own restart), all but `without`. */
async function again(without = "") {
  await beat(30_000, 100);   // what it keeps of its chats is on the disk
  const gone = new Promise((r) => proc.once("exit", r)); proc.kill("SIGKILL"); await gone;
  if (without) fs.rmSync(path.join(dir, "data", without), { force: true });
  await start();
}
const settings = (body) => fetch(`http://127.0.0.1:${WA}/config`, { method: "POST", body: JSON.stringify(body) }).then(() => sleep(400));
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-worker-"));
  const bridge = path.join(dir, "bridge"), mods = path.join(dir, "node_modules"), data = path.join(dir, "data");
  for (const d of [bridge, data]) fs.mkdirSync(d, { recursive: true });
  for (const f of fs.readdirSync(HERE)) if (f.endsWith(".mjs") && !f.endsWith(".test.mjs")) fs.copyFileSync(path.join(HERE, f), path.join(bridge, f));
  // Its three packages are stand-ins as well (they live in bridge/node_modules, which a copy of the project may not have).
  for (const [name, code] of [["@whiskeysockets/baileys", LIB], ["pino", "export default () => ({});"], ["qrcode", "export default { toDataURL: async () => \"\" };"]]) {
    fs.mkdirSync(path.join(mods, name), { recursive: true });
    fs.writeFileSync(path.join(mods, name, "package.json"), JSON.stringify({ name, type: "module", main: "index.js" }));
    fs.writeFileSync(path.join(mods, name, "index.js"), code);
  }
  fs.writeFileSync(path.join(data, "config.json"), JSON.stringify({ cardUsername: "demo-shop", businessName: "Asha Bakery" }));
  await new Promise((r) => base.listen(DB, "127.0.0.1", r));
  await start();
});
after(async () => { if (process.env.SHOW) console.log(log); proc?.kill("SIGTERM"); base.close(); await sleep(200); fs.rmSync(dir, { recursive: true, force: true }); });

test("at the start everything is read once, and at rest nothing", async () => {
  await sleep(600);
  assert.deepEqual(facts().map((x) => x.split("?")[0]).sort(), ["card_templates", "cards", "platform_settings", "rpc/card_ai_context", "rpc/card_owner_username", "wa_flows"]);
  asked = [];
  await forward(50 * MIN); await sleep(1500);
  assert.deepEqual(facts(), []);
});

test("a message after a long rest is answered with what the owner has saved meanwhile", async () => {
  db.cards = [card({ data: { name: "Asha", company: "Asha Cake House" } })]; db.flow = menu("Namaste from {business}");
  asked = [];
  assert.match(await writes(), /^Namaste from Asha Cake House/);
  assert.equal(facts().length, 6);
});

test("the menu follows within a minute, the card within five, and a busy number does not ask at every message", async () => {
  db.cards = [card({ data: { name: "Asha", company: "Asha Sweets" } })]; db.flow = menu("Hello from {business}");
  asked = [];
  assert.match(await writes(), /^Namaste from Asha Cake House/);
  assert.deepEqual(facts(), []);
  await forward(MIN + 1000);
  assert.match(await writes(), /^Hello from Asha Cake House/);
  assert.deepEqual(facts(), ["wa_flows"]);
  await forward(4 * MIN);
  assert.match(await writes(), /^Hello from Asha Sweets/);
});

test("groups, statuses and the holder's own messages bring no question", async () => {
  await forward(20 * MIN); asked = [];
  for (const [jid, more] of [["120363000000@g.us", {}], ["status@broadcast", {}], ["919800000099@s.whatsapp.net", { fromMe: true }]]) await writes("menu", { jid, wait: 250, ...more });
  assert.deepEqual(facts(), []);
});

test("the database does not answer, or answers late: the customer still gets the menu, with the card we have", async () => {
  await forward(6 * MIN); db.away = true;
  assert.match(await writes(), /^Hello from Asha Sweets/);
  db.away = false;
  await forward(6 * MIN); db.slow = 900;                 // longer than a message may be held (4 s, here 200 ms)
  assert.match(await writes(), /^Hello from Asha Sweets/);
  db.slow = 0; await sleep(2500);
});

test("a database without the newer columns: the rest is still read", async () => {
  await forward(6 * MIN); db.columns = false; asked = [];
  assert.match(await writes(), /^Hello from Asha Sweets/);
  assert.equal(asked.filter((x) => x.startsWith("platform_settings")).length, 5);
  db.columns = true;
});

test("the card was made again under another name: the owner's live card takes over", async () => {
  db.cards = [card({ id: "c0000000-0000-4000-8000-000000000002", username: "demo-shop-2", data: { name: "Asha", company: "Asha New Shop" } })];
  await forward(6 * MIN);
  assert.match(await writes(), /^Hello from Asha New Shop/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "data", "config.json"), "utf8")).cardUsername, "demo-shop-2");
});

test("the only card is switched off: nobody gets an answer; switched on again, they do", async () => {
  db.cards[0].active = false; await forward(6 * MIN);
  assert.equal(await writes("menu", { wait: 1500 }), "");
  db.cards[0].active = true; await forward(6 * MIN);
  assert.match(await writes(), /^Hello from Asha New Shop/);
});

test("the owner saves the WhatsApp settings: everything is read at once", async () => {
  asked = [];
  await fetch(`http://127.0.0.1:${WA}/config`, { method: "POST", body: JSON.stringify({ businessName: "Asha" }) });
  await sleep(400);
  assert.equal(facts().length, 6);
});

test("with the bot switched off the CRM still gets the message, and the card is read once an hour at most", async () => {
  await fetch(`http://127.0.0.1:${WA}/config`, { method: "POST", body: JSON.stringify({ enabled: false }) });
  await sleep(400); await forward(30 * MIN); asked = [];
  assert.equal(await writes("menu", { wait: 500 }), "");
  assert.deepEqual(facts(), []);
  assert.ok(asked.some((x) => x === "rpc/wa_log_message"), asked.join(" "));
  await forward(31 * MIN); asked = [];
  await writes("menu", { wait: 500 });
  assert.equal(asked.filter((x) => x === "cards").length, 1);
});

/* ---------------- whose chat is it? (28 Dec 2026) ---------------- */
let numbers = 0;
/** A chat of its own: a customer with a lead in the CRM. `lid` = WhatsApp hides the number behind an address of its own. */
function chat({ lid = false, tags = [] } = {}) {
  const phone = `9198110000${String(++numbers).padStart(2, "0")}`;
  const lead = { id: `lead-${numbers}`, phone: `+${phone}`, name: "Ravi", tags, status: "new", opted_out: false };
  db.leads.push(lead);
  return { lead, to: lid ? { jid: `5550000000000${numbers}@lid`, alt: `${phone}@s.whatsapp.net` } : { jid: `${phone}@s.whatsapp.net` } };
}
const said = (c, text, wait) => writes(text, { ...c.to, ...(wait ? { wait } : {}) });
const inCrm = (c) => wrote.filter((w) => w.what === "rpc/wa_log_message" && w.body.p_direction === "in" && w.body.p_phone === c.lead.phone).map((w) => w.body.p_text);
const QUIET = 1300;   // long enough for an answer that must not come
const HELLO = /^Hello from Asha New Shop/;
/** The database answers everything again, and the bot is on. */
const calm = async () => { Object.assign(db, { away: false, no: new Set(), gone: new Set(), crm: {}, mine: "", flow: menu("Hello from {business}") }); await settings({ enabled: true, answerMode: "ai" }); };

test("started again while the database is silent: no word in a chat that was there before, until the CRM says whose it is", async () => {
  const off = chat(), taken = chat({ lid: true }), free = chat();
  await said(off, "hello", 300);                                        // the bot is still switched off: only the CRM gets it
  await calm();
  assert.match(await said(taken, "menu"), HELLO);
  assert.match(await said(free, "menu"), HELLO);
  off.lead.tags = ["ai-off"]; taken.lead.tags = ["ai-off"];            // "I answer this chat myself", tapped in the CRM
  db.away = true;
  await again();
  const fresh = "919822000009@s.whatsapp.net";                          // never seen: right after a start it waits too (the lists of the owner's own people are not read yet)
  assert.equal(await writes("menu", { jid: fresh, wait: QUIET }), "");
  const silent = await Promise.all([said(off, "price?", QUIET), said(taken, "menu", QUIET), said(free, "kitne ka hai?", QUIET)]);
  assert.deepEqual(silent, ["", "", ""]);
  assert.equal(await said(free, "menu", QUIET), "");
  db.away = false; wrote = [];
  await beat(60_000, 1500);
  assert.match((await sent(free.to.jid)).join("|"), HELLO);            // one answer, with the card and the menu as they are now
  assert.equal((await sent(free.to.jid)).length, 1);
  assert.equal((await sent(fresh)).length, 1);
  assert.deepEqual([await sent(off.to.jid), await sent(taken.to.jid)], [[], []]);
  assert.deepEqual([inCrm(off), inCrm(taken), inCrm(free)], [["price?"], ["menu"], ["kitne ka hai?", "menu"]]);   // and the CRM has what came meanwhile
  assert.match(await said(free, "menu"), HELLO);
  assert.equal(await said(taken, "menu", QUIET), "");
});

test("a short silence of the database: the answer comes a moment later by itself", async () => {
  await calm(); const c = chat(); await said(c, "menu"); await again();
  db.no.add("leads");
  const answer = said(c, "menu"); await sleep(120); db.no.clear();
  assert.match(await answer, HELLO);
});

test("the owner took the chat over after the marks were read; where nobody has written since, a silent database costs no answer", async () => {
  await calm(); const theirs = chat(), free = chat();
  assert.match(await said(theirs, "menu"), HELLO);
  assert.match(await said(free, "menu"), HELLO);
  await writes("main khud batata hoon", { ...theirs.to, fromMe: true, wait: 200 });
  theirs.lead.tags = ["ai-off"];
  await forward(16 * MIN); db.no.add("leads");                          // the 15 minutes after the owner's own words are over
  assert.equal(await said(theirs, "menu", QUIET), "");
  assert.match(await said(free, "menu"), HELLO);
  db.no.clear(); await beat(60_000, QUIET);
  assert.equal((await sent(theirs.to.jid)).length, 1);
});

test("personal numbers and the owner's own number after a start: a list that could not be read is not an empty one", async () => {
  await calm(); const family = chat(), own = chat(), free = chat();
  for (const c of [family, own, free]) await said(c, "menu");
  db.crm = { blocked: [family.lead.phone.slice(-10)] }; db.mine = own.lead.phone;
  db.no = new Set(["owner_prefs", "mgr_settings"]);
  await again();
  assert.deepEqual(await Promise.all([family, own, free].map((c) => said(c, "menu", QUIET))), ["", "", ""]);
  db.no.clear(); await beat(60_000, 1500);
  assert.deepEqual([(await sent(family.to.jid)).length, (await sent(own.to.jid)).length, (await sent(free.to.jid)).length], [0, 0, 1]);
});

test("an older database without the team's tables: a chat that was there before is answered as ever", async () => {
  await calm(); const c = chat(); await said(c, "menu");
  db.gone = new Set(["mgr_people", "mgr_settings"]); await again();
  assert.match(await said(c, "menu"), HELLO);
});

test("handed over to the people while the CRM could not take the mark: the chat stays theirs, and the mark is written as soon as it can be", async () => {
  await calm(); const c = chat();
  db.flow.data.nodes[0].options.push({ label: "Talk to us", action: "human" });
  await settings({ answerMode: "ai_then_me" });
  assert.match(await said(c, "menu"), /Talk to us/);
  db.no.add("leads");
  await said(c, "2", 1200);                                             // both tries to write the mark are over then
  db.no.clear(); wrote = [];
  await forward(16 * MIN);
  assert.equal(await said(c, "menu", QUIET), "");
  await beat(60_000);
  assert.deepEqual(c.lead.tags, ["ai-off"]);
  assert.equal(wrote.filter((w) => w.what === "lead_events" && w.body.lead_id === c.lead.id).length, 1);
  await forward(2 * MIN); await beat(60_000);
  assert.equal(await said(c, "menu", QUIET), "");
  c.lead.tags = []; await forward(2 * MIN);                             // given back in the CRM
  assert.match(await said(c, "menu"), HELLO);
});

test("a follow-up while the database is silent: neither sent nor ended; a stop said in that moment is kept", async () => {
  const theirs = chat(), free = chat(), stops = chat(), PLAN = "Cake taiyaar hai";
  db.cards[0].data = { ...db.cards[0].data, botFollow: { steps: [{ on: true, mode: "own", text: PLAN, after: 1 }] } };
  await calm(); await again("followups.json");
  for (const c of [theirs, free, stops]) assert.match(await said(c, "menu"), HELLO);
  theirs.lead.tags = ["ai-off"];
  const list = async () => { const all = (await (await fetch(`http://127.0.0.1:${WA}/followups`)).json()).contacts; return [theirs, free, stops].map((c) => { const e = all.find((x) => x.phone === c.lead.phone); return e.optedOut ? "stop" : e.active ? "waits" : "over"; }); };
  const got = async () => { const out = []; for (const c of [theirs, free, stops]) out.push((await sent(c.to.jid)).filter((t) => t.startsWith(PLAN)).length); return out; };
  /** Two days later at 11 in the morning in India: every follow-up of day 1 is due. */
  const due = () => { const now = Date.now() + ahead, d = new Date(now + 5.5 * 60 * MIN + 48 * 60 * MIN); d.setUTCHours(11, 0, 0, 0); return forward(d.getTime() - 5.5 * 60 * MIN - now); };
  await due(); db.no.add("leads");
  await beat(10 * MIN);
  assert.deepEqual([await got(), await list()], [[0, 0, 0], ["waits", "waits", "waits"]]);
  db.no.clear(); db.crm = { stopAll: true }; db.no.add("owner_prefs");   // "Stop all automatic sending", and nobody can read it after a start
  await again(); await due();
  assert.equal(await said(stops, "stop", 300), "");
  await beat(10 * MIN);
  assert.deepEqual([await got(), await list()], [[0, 0, 0], ["waits", "waits", "stop"]]);
  db.crm = {}; db.no.clear();
  await beat(10 * MIN, 1500);
  assert.deepEqual([await got(), await list()], [[0, 1, 0], ["over", "waits", "stop"]]);
});

test("a message that waited while the database was silent is not answered a second time after a newer one was", async () => {
  await calm(); const c = chat();
  assert.match(await said(c, "menu"), /^Hello from/);
  await again(); db.no.add("leads");
  assert.equal(await said(c, "menu", QUIET), "");
  db.no.clear();
  assert.match(await said(c, "menu"), /^Hello from/);
  await beat(60_000, 1500);
  assert.equal((await sent(c.to.jid)).length, 1);
  assert.equal(inCrm(c).filter((t) => t === "menu").length >= 3, true);   // the one that waited is in the CRM all the same
});

test("after a start with a silent database a number never seen waits too: it may be one of the owner's own people", async () => {
  await calm(); await again(); db.away = true;
  const jid = "919822000001@s.whatsapp.net";
  assert.equal(await writes("menu", { jid, wait: QUIET }), "");
  db.away = false; await beat(60_000, 1500);
  assert.match((await sent(jid)).at(-1) ?? "", /^Hello from/);
});
