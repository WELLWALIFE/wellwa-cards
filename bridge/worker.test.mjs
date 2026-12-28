// node --test bridge/worker.test.mjs
// The REAL worker of one linked number (index.mjs) with a stand-in WhatsApp, a stand-in database and a clock that can be moved: it is
// copied into a temp folder with its own files. No WhatsApp, no real number, no .env.local, no AI key (the menu answers).
// What is proved: at rest it asks the database nothing; a customer's message brings what the owner changed (the card within 5 minutes, the
// menu within one); a database that does not answer never costs the customer the answer; a card made again, or switched off.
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
  if (req.url === "/in") { n += 1; ev.emit("messages.upsert", { type: b.type ?? "notify", messages: [{ key: { remoteJid: b.jid, id: "IN" + n, fromMe: !!b.fromMe }, message: { conversation: b.text }, pushName: "Ravi", messageTimestamp: Math.floor(Date.now() / 1000) }] }); }
  res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(out));
}).listen(${CTL}, "127.0.0.1");
`;

/* ---------------- the stand-in database ---------------- */
const FACTS = /^(cards|card_templates|platform_settings|wa_flows|rpc\/card_ai_context|rpc\/card_owner_username)\b/;
const card = (o = {}) => ({ id: "c0000000-0000-4000-8000-000000000001", owner_id: OWNER, username: "demo-shop", active: true, data: { name: "Asha", company: "Asha Bakery" }, ...o });
const menu = (text) => ({ enabled: true, data: { greetNew: false, triggers: ["menu"], nodes: [{ id: "root", title: "Menu", text, options: [{ label: "Cakes", action: "text", text: "All cakes from 500" }] }] } });
const db = { cards: [card()], flow: menu("Welcome to {business}"), columns: true, away: false, slow: 0 };
let asked = [];
const base = createServer(async (req, res) => {
  const u = new URL(req.url, "http://db"), what = u.pathname.replace("/rest/v1/", ""), q = u.searchParams;
  asked.push(what + (what === "platform_settings" ? `?${q.get("select")}` : ""));
  for await (const _ of req) void _;
  const say = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  if (db.slow) await sleep(db.slow);
  if (db.away) return say(500, { message: "away" });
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
const forward = (ms) => ctl("/clock", { ms });
let people = 0;
/** A new customer writes "menu"; the text of the answer ("" = none within `wait` ms). */
async function writes(text = "menu", { wait = 6000, jid = `9198000000${String(++people).padStart(2, "0")}@s.whatsapp.net`, ...more } = {}) {
  const had = (await sent(jid)).length;
  await ctl("/in", { jid, text, ...more });
  for (const until = Date.now() + wait; Date.now() < until;) { const now = await sent(jid); if (now.length > had) return now.at(-1); await sleep(40); }
  return "";
}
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
  proc = spawn(process.execPath, [path.join(bridge, "index.mjs")], { cwd: dir, stdio: ["ignore", "pipe", "pipe"], env: { PATH: process.env.PATH, HOME: dir, WA_PORT: String(WA), WA_TENANT_ID: OWNER, WA_DATA_DIR: data,
    WA_PLAN_EXPIRES_AT: "2099-01-01T00:00:00.000Z", NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DB}`, SUPABASE_SERVICE_ROLE_KEY: "stand-in", APP_INTERNAL_URL: `http://127.0.0.1:${DB}` } });
  proc.stdout.on("data", (c) => { log += c; }); proc.stderr.on("data", (c) => { log += c; });
  for (let i = 0; i < 150; i++) { try { if ((await (await fetch(`http://127.0.0.1:${WA}/status`)).json()).state === "connected") break; } catch { /* not up yet */ } await sleep(100); }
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
