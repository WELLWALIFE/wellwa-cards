// ============================================================
// Shubhora — the AI Manager's own WhatsApp number (owner, 24 Dec 2026).
// One small process per linked number, started by bridge/manager.mjs from the folder tenants/<owner id>.mgr — beside, never instead
// of, the business number's worker (index.mjs). Nothing of the customer side runs here: no sales bot, no leads, no follow-ups, no
// status posts. It does three things: links the number, sends what the AI Manager says, and keeps what the owner and the team write
// (mgr_messages), then tells the app at once so the answer comes in seconds and not at the next quarter of an hour.
// Anybody else who writes to this number is not answered and not stored.
//
//   GET  /status → {state, me, pairPhone, pairCode, pairError}     GET  /qr   → {qr}
//   POST /pair   → {phone} | {cancel:true}                         POST /send → {to, text}
//   POST /logout
// ============================================================
import { readFileSync, writeFileSync, existsSync, rmSync, mkdirSync, openSync, closeSync, statSync, unlinkSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as baileys from "@whiskeysockets/baileys";
import QRCode from "qrcode";
import pino from "pino";
import { digitsOf, isNews, knownPhone, readMessage, sendGap } from "./manager-line-rules.mjs";

const makeWASocket = baileys.default ?? baileys.makeWASocket;
const { useMultiFileAuthState, DisconnectReason, downloadMediaMessage } = baileys;
const run = promisify(execFile);
process.on("unhandledRejection", (reason) => console.error("[line] unhandled rejection:", reason?.message ?? reason));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.WA_PORT);
const LINE_ID = process.env.WA_TENANT_ID || "";
const OWNER = LINE_ID.replace(/\.mgr$/, "");
const DATA_DIR = path.resolve(process.env.WA_DATA_DIR || ".");
const PLAN_EXPIRES_AT = process.env.WA_PLAN_EXPIRES_AT || "";
if (!PORT || !OWNER || OWNER === LINE_ID) { console.error("[line] started without an AI Manager number"); process.exit(1); }
mkdirSync(DATA_DIR, { recursive: true });

function loadEnv() {
  const env = { ...process.env };
  try {
    for (const line of readFileSync(path.join(__dirname, "..", ".env.local"), "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !(m[1] in process.env)) env[m[1]] = m[2];
    }
  } catch { /* no env file */ }
  return env;
}
const env = loadEnv();
const SUPA_URL = env.NEXT_PUBLIC_SUPABASE_URL, SUPA_KEY = env.SUPABASE_SERVICE_ROLE_KEY, GEMINI_KEY = env.GEMINI_API_KEY || "";
const APP_URL = env.APP_INTERNAL_URL || "http://127.0.0.1:3001";
const quiet = pino({ level: "silent" });
const planActive = () => !PLAN_EXPIRES_AT || Date.parse(PLAN_EXPIRES_AT) > Date.now();
const rest = (p, init = {}) => fetch(`${SUPA_URL}/rest/v1/${p}`, { ...init, signal: AbortSignal.timeout(15_000), headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });

/* ---------------- who may talk to it ---------------- */
const known = { at: 0, list: [] };
async function refreshKnown() {
  known.at = Date.now();
  try {
    const [p, s] = await Promise.all([rest(`mgr_people?owner_id=eq.${OWNER}&active=is.true&select=phone`), rest(`mgr_settings?owner_id=eq.${OWNER}&select=owner_phone`)]);
    if (!p.ok || !s.ok) return;
    const people = await p.json(), set = await s.json();
    known.list = [...people.map((x) => x.phone), set?.[0]?.owner_phone].filter(Boolean);
  } catch { /* keep the last list */ }
}
async function whoIs(digits) {
  if (Date.now() - known.at > 60_000) await refreshKnown();
  const hit = knownPhone(digits, known.list);
  if (hit || Date.now() - known.at < 5000) return hit;
  await refreshKnown();                                   // just added on the screen
  return knownPhone(digits, known.list);
}

/* WhatsApp often hides a number behind an "@lid" id: the number is learnt once and kept. */
const LID_FILE = path.join(DATA_DIR, "lid-map.json");
const lidPn = new Map();
try { for (const [k, v] of Object.entries(JSON.parse(readFileSync(LID_FILE, "utf8")))) lidPn.set(k, v); } catch { /* none yet */ }
function learnLid(jid, digits) {
  if (!digits || lidPn.get(jid) === digits) return;
  lidPn.set(jid, digits);
  try { writeFileSync(LID_FILE, JSON.stringify(Object.fromEntries(lidPn))); } catch { /* not fatal */ }
}
async function phoneOf(key) {
  const jid = key?.remoteJid ?? "";
  if (jid.endsWith("@s.whatsapp.net")) return digitsOf(jid);
  const alt = key?.remoteJidAlt ?? "";
  if (alt.endsWith("@s.whatsapp.net")) { learnLid(jid, digitsOf(alt)); return digitsOf(alt); }
  if (lidPn.has(jid)) return lidPn.get(jid);
  try { const pn = await sock?.signalRepository?.lidMapping?.getPNForLID?.(jid); if (pn) { learnLid(jid, digitsOf(pn)); return digitsOf(pn); } } catch { /* not known yet */ }
  return null;
}

/* ---------------- voice notes → words ---------------- */
const FFMPEG = process.env.WA_FFMPEG || "/opt/neuraledge/bin/ffmpeg";
const WHISPER_BIN = process.env.WA_WHISPER_BIN || "/opt/neuraledge/whisper/build/bin/whisper-cli";
const WHISPER_MODEL = process.env.WA_WHISPER_MODEL || "/opt/neuraledge/whisper/models/ggml-base.bin";
const WHISPER_LOCK = path.join(os.tmpdir(), "shubhora-whisper.lock");   // one transcription at a time on the whole box, shared with index.mjs
function takeLock() {
  try { closeSync(openSync(WHISPER_LOCK, "wx")); return true; } catch { /* taken, or left by a crash */ }
  try { if (Date.now() - statSync(WHISPER_LOCK).mtimeMs > 3 * 60_000) { unlinkSync(WHISPER_LOCK); closeSync(openSync(WHISPER_LOCK, "wx")); return true; } } catch { /* another took it */ }
  return false;
}
async function hearLocally(buf, seconds) {
  if (seconds > 120 || !existsSync(FFMPEG) || !existsSync(WHISPER_BIN) || !existsSync(WHISPER_MODEL) || !takeLock()) return "";
  const base = path.join(os.tmpdir(), `mgr-voice-${process.pid}-${Date.now()}`);
  try {
    await writeFile(`${base}.ogg`, buf);
    await run(FFMPEG, ["-y", "-i", `${base}.ogg`, "-ar", "16000", "-ac", "1", `${base}.wav`], { timeout: 30_000 });
    const { stdout } = await run("nice", ["-n", "10", WHISPER_BIN, "-m", WHISPER_MODEL, "-f", `${base}.wav`, "-l", "auto", "--no-timestamps", "-np"], { timeout: 120_000, maxBuffer: 1024 * 1024 });
    return stdout.replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
  } catch (e) { console.error("[line] voice (local) failed:", e?.message ?? e); return ""; }
  finally {
    for (const f of [`${base}.ogg`, `${base}.wav`, WHISPER_LOCK]) try { unlinkSync(f); } catch { /* gone */ }
  }
}
/** Orders with names and amounts are spoken here, so Gemini hears the note first (it is far better at Hindi); Whisper on this box when it cannot. */
async function hear(m) {
  const audio = m.message?.ephemeralMessage?.message?.audioMessage ?? m.message?.viewOnceMessage?.message?.audioMessage ?? m.message?.audioMessage;
  const seconds = audio?.seconds ?? 0;
  let buf;
  try { buf = await downloadMediaMessage(m, "buffer", {}, { logger: quiet, reuploadRequest: sock.updateMediaMessage }); } catch (e) { console.error("[line] voice download failed:", e?.message ?? e); return ""; }
  if (GEMINI_KEY && seconds <= 300) {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
        method: "POST", headers: { "x-goog-api-key": GEMINI_KEY, "Content-Type": "application/json" }, signal: AbortSignal.timeout(60_000),
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ inlineData: { mimeType: "audio/ogg", data: buf.toString("base64") } }, { text: "Write down exactly what is said in this voice note, in the language spoken (Hindi in Devanagari, numbers as digits). Only the words, nothing else. If nothing is said, write nothing." }] }] }),
      });
      const j = await r.json().catch(() => ({}));
      const text = (j?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
      if (text) return text;
    } catch (e) { console.error("[line] voice (gemini) failed:", e?.message ?? e); }
  }
  return hearLocally(buf, seconds);
}

/* ---------------- keeping messages, waking the app ---------------- */
async function keep(row) {
  const r = await rest("mgr_messages?on_conflict=owner_id,wa_id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: OWNER, ...row, text: String(row.text).slice(0, 4000) }) }).catch((e) => ({ ok: false, status: e?.message }));
  if (!r.ok) console.error("[line] message not kept:", r.status);
  return r.ok;
}
let wakeTimer = null;
/** People send three short messages in a row: the app is told once, four seconds after the last one. */
function wakeApp() {
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(() => {
    if (!env.CRON_KEY) return;
    fetch(`${APP_URL}/api/cron/ai-manager`, { method: "POST", signal: AbortSignal.timeout(120_000), headers: { "content-type": "application/json", "x-cron-key": env.CRON_KEY }, body: JSON.stringify({ owner: OWNER }) })
      .then((r) => { if (!r.ok) console.error("[line] app answered", r.status); }).catch((e) => console.error("[line] app not reached:", e?.message ?? e));   // the 15-minute run reads it then
  }, 4000);
}
async function onMessage(m) {
  if (!isNews(m, Date.now())) return;
  const said = readMessage(m.message); if (!said) return;
  const digits = await phoneOf(m.key), phone = digits ? await whoIs(digits) : null;
  if (!phone) { console.log("[line] message from a number that is not in the team: left alone"); return; }
  sock?.readMessages?.([m.key]).catch(() => {});
  // The words first, then the row: the app never sees a voice note it cannot read yet. sent_at is the time of the row for the same reason.
  if (said.kind === "audio") { const text = await hear(m); if (text) said.text = `🎤 ${text}`; }
  if (await keep({ phone, wa_id: m.key.id, direction: "in", kind: said.kind, text: said.text })) wakeApp();
}

/* ---------------- WhatsApp socket ---------------- */
let sock = null, state = "disconnected", lastQr = null, me = null, sockGen = 0, refused405 = 0;
let pair = { phone: null, code: null, error: null, asked: false, at: 0 };
let waVersion = { v: null, at: 0 };
/** The current WhatsApp Web version: the one built into the library ages and is then refused with 405 (see index.mjs). */
async function currentVersion(force) {
  if (!force && waVersion.v && Date.now() - waVersion.at < 6 * 3600_000) return waVersion.v;
  try {
    const r = await Promise.race([baileys.fetchLatestWaWebVersion({}), new Promise((res) => setTimeout(() => res(null), 8000))]);
    if (Array.isArray(r?.version) && r.version.length === 3 && r.version.every(Number.isInteger)) waVersion = { v: r.version, at: Date.now() };
  } catch { /* keep the one we have */ }
  return waVersion.v;
}
function reconnectLater(ms) {
  const gen = sockGen;
  setTimeout(() => { if (gen === sockGen) start().catch((e) => { console.error("[line] reconnect failed:", e?.message ?? e); reconnectLater(Math.min(ms * 2, 60_000)); }); }, ms);
}
const NO_PAIR = () => ({ phone: null, code: null, error: null, asked: false, at: 0 });
async function start() {
  const gen = ++sockGen;
  const version = await currentVersion(refused405 > 0 && refused405 % 5 === 0);
  const authDir = path.join(DATA_DIR, "auth");
  const { state: auth, saveCreds } = await useMultiFileAuthState(authDir);
  if (gen !== sockGen) return;
  if (auth.creds.pairingCode && !auth.creds.account) { auth.creds.me = undefined; auth.creds.pairingCode = undefined; }   // a code never typed
  const s = sock = makeWASocket({
    auth, logger: quiet, ...(version ? { version } : {}), ...(pair.phone ? { qrTimeout: 180_000 } : {}),
    browser: pair.phone ? baileys.Browsers.ubuntu("Chrome") : ["AI Manager", "Chrome", "1.0"],   // a link code is accepted only from a standard browser name
    syncFullHistory: false, shouldSyncHistoryMessage: () => false, markOnlineOnConnect: false,
  });
  s.ev.on("creds.update", saveCreds);
  const askCode = () => {
    if (!pair.phone || pair.asked || gen !== sockGen) return;
    pair.asked = true;
    s.requestPairingCode(pair.phone).then((code) => { if (gen === sockGen) pair.code = code; }).catch((e) => { if (gen === sockGen) { pair.error = e?.message || "code failed"; console.error("[line] link code failed:", pair.error); } });
  };
  s.ev.on("connection.update", ({ connection, lastDisconnect, qr }) => {
    if (gen !== sockGen) return;
    if (qr) { refused405 = 0; lastQr = qr; state = "awaiting_qr"; askCode(); }
    if (connection === "connecting" && pair.phone && !auth.creds.registered) setTimeout(askCode, 3000);
    if (connection === "open") {
      refused405 = 0; state = "connected"; lastQr = null; pair = NO_PAIR();
      me = s.user ? { id: s.user.id, name: s.user.name ?? "" } : null;
      console.log("[line] connected");
    }
    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      state = "disconnected"; me = null; lastQr = null;
      if (pair.phone) pair = NO_PAIR();
      if (code === DisconnectReason.loggedOut) {
        console.log("[line] logged out — clearing the login");
        try { rmSync(authDir, { recursive: true, force: true }); } catch { /* gone */ }
        reconnectLater(1500);
      } else {
        refused405 = code === 405 ? refused405 + 1 : 0;
        if (refused405 <= 3 || refused405 % 20 === 0) console.log("[line] connection closed (", code, ") — reconnecting");
        reconnectLater(code === 405 ? Math.min(2500 * 2 ** Math.min(refused405 - 1, 5), 60_000) : 2500);
      }
    }
  });
  s.ev.on("messages.upsert", ({ messages }) => {
    if (gen !== sockGen) return;
    for (const m of messages ?? []) onMessage(m).catch((e) => console.error("[line] message:", e?.message ?? e));
  });
}
function restart() {
  const old = sock; sockGen += 1; state = "disconnected"; lastQr = null;
  try { old?.end(undefined); } catch { /* closed */ }
  start().catch((e) => { console.error("[line] restart", e?.message ?? e); reconnectLater(2500); });
}

/* ---------------- sending: one at a time, with a pause ---------------- */
let lastSent = 0, queue = Promise.resolve();
function sendText(to, text) {
  const job = queue.then(async () => {
    const wait = sendGap(lastSent, Date.now());
    if (wait) await new Promise((r) => setTimeout(r, wait));
    if (state !== "connected") throw Object.assign(new Error("not connected"), { status: 409 });
    const sent = await sock.sendMessage(`${digitsOf(to)}@s.whatsapp.net`, { text });
    lastSent = Date.now();
    void keep({ phone: `+${digitsOf(to)}`, wa_id: sent?.key?.id ?? `out-${lastSent}`, direction: "out", kind: "text", text });
  });
  queue = job.catch(() => {});
  return job;
}

/* ---------------- HTTP API (this machine only) ---------------- */
const json = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
async function readBody(req) { let d = ""; for await (const c of req) d += c; return d ? JSON.parse(d) : {}; }
function pairPhone(raw) {
  let d = String(raw ?? "").replace(/[^0-9]/g, "");
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10 && /^[6-9]/.test(d)) d = "91" + d;
  return /^[1-9]\d{9,14}$/.test(d) ? d : null;
}
createServer(async (req, res) => {
  const route = `${req.method} ${new URL(req.url, "http://localhost").pathname}`;
  try {
    if (route === "GET /status") return json(res, 200, { state, me, tenantId: LINE_ID, pairPhone: pair.phone, pairCode: pair.code, pairError: pair.error });
    if (route === "GET /qr") return json(res, 200, { qr: lastQr ? await QRCode.toDataURL(lastQr, { width: 400, margin: 1 }) : null, state });
    if (route === "POST /pair") {
      const body = await readBody(req);
      if (state === "connected") return json(res, 409, { error: "already_connected" });
      if (body.cancel) { pair = NO_PAIR(); restart(); return json(res, 200, { ok: true }); }
      const phone = pairPhone(body.phone);
      if (!phone) return json(res, 400, { error: "bad_phone" });
      if (!(pair.phone === phone && pair.code && Date.now() - pair.at < 60_000)) { pair = { ...NO_PAIR(), phone, at: Date.now() }; restart(); }
      for (let i = 0; i < 60 && !pair.code && !pair.error; i += 1) await new Promise((r) => setTimeout(r, 250));
      return pair.code ? json(res, 200, { code: pair.code, phone }) : pair.error ? json(res, 502, { error: "code_failed" }) : json(res, 202, { pending: true, phone });
    }
    if (route === "POST /send") {
      if (!planActive()) return json(res, 402, { error: "plan_expired" });
      const { to, text } = await readBody(req);
      if (digitsOf(to).length < 10 || !String(text ?? "").trim()) return json(res, 400, { error: "bad_message" });
      if (me?.id && digitsOf(me.id) === digitsOf(to)) return json(res, 400, { error: "own_number" });
      await sendText(to, String(text));
      return json(res, 200, { ok: true });
    }
    if (route === "POST /logout") {
      sockGen += 1;
      try { await sock?.logout(); } catch { /* already out */ }
      try { rmSync(path.join(DATA_DIR, "auth"), { recursive: true, force: true }); } catch { /* gone */ }
      state = "disconnected"; me = null; lastQr = null; pair = NO_PAIR();
      reconnectLater(1000);
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: "not found" });
  } catch (e) { return json(res, e?.status ?? 500, { error: e?.message ?? "error" }); }
}).listen(PORT, "127.0.0.1", () => {
  console.log(`[line:${OWNER.slice(0, 8)}] http://127.0.0.1:${PORT}`);
  start().catch((e) => { console.error("[line] start failed", e?.message ?? e); reconnectLater(5000); });
});
