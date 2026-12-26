// Shubhora multi-tenant WhatsApp bridge manager.
// One isolated Baileys worker (one node process) is created per authenticated Supabase user.
// The manager is localhost-only; the Next.js proxy supplies the verified user
// id and current plan expiry on every request.
//
// Memory safety (owner's review, 28 Sep 2026 — the whole box has ~3.6 GB, and a worker takes ~70–150 MB):
// - A worker starts only for a number that is LINKED, or while its owner is on the WhatsApp page linking it
//   (/qr, /pair, /config, GET /status?link=1). The setup bar, notifications, CRM and other background calls for a
//   number that was never linked are answered without starting a process.
// - An unlinked worker that nobody is linking stops after 10 minutes. Boot restores linked numbers only, paid first,
//   one per second.
// - Free numbers (no AI) are capped at WA_MAX_FREE_WORKERS (default 10); paid numbers always start.
// - Each worker's heap is capped; a worker above WA_WORKER_MAX_MB (default 700) RSS twice in a row is restarted.
// - A worker that keeps crashing backs off (2.5 s → 5 min) and is parked for 10 minutes after 5 crashes in 10 minutes.
// - Ports come from a pool and are reused (they used to grow by one on every start).
// - Room for one more (26 Dec 2026): a NEW worker starts only while the box has room: at most WA_MAX_WORKERS (default 22) in all, and
//   free memory that stays above WA_MIN_FREE_MB (default 600) after the worker's own WA_WORKER_NEED_MB (default 150). Otherwise the
//   caller hears 503 "busy". A running worker is never stopped for this, and a linked number that was refused waits in a list: the
//   minute sweep starts it as soon as there is room (paid numbers first).
//
// Never sent twice (26 Dec 2026): the manager used to give up on a worker after 20 s and answer 503, while the worker went on
// sending; the caller then sent again (the same Status video two or three times, a festival wish twice). Now a SEND (/send, /status,
// /self-note) that the worker has not finished in time is answered 202 { pending: true }: "handed to WhatsApp, still going, do not
// send it again". The manager keeps listening and writes down how it ended. 202 is only ever said for a message the worker has got;
// a message that was not handed over (the worker could not start, or the caller had already left) is answered 503 or dropped.

import { createServer, request as httpRequest } from "node:http";
import os from "node:os";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.WA_MANAGER_PORT || 8787);
const TENANTS_DIR = path.join(__dirname, "tenants");
const WORKER_FILE = path.join(__dirname, "index.mjs");
// The AI Manager's own number (24 Dec 2026): the same account's second WhatsApp, "<owner id>.mgr" — its own folder, login and a small
// worker without anything of the customer side. Asked for with the header X-Shubhora-Line: manager.
const LINE_FILE = path.join(__dirname, "manager-line.mjs");
const LINE_END = ".mgr";
const isLine = (id) => id.endsWith(LINE_END);
const USER_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PORT_START = Number(process.env.WA_WORKER_PORT_START || 8800);
const PORT_COUNT = 200;
const MAX_FREE = Number(process.env.WA_MAX_FREE_WORKERS || 10);
const WORKER_HEAP_MB = Number(process.env.WA_WORKER_HEAP_MB || 512);
const WORKER_MAX_MB = Number(process.env.WA_WORKER_MAX_MB || 700);
const IDLE_UNLINKED_MS = Number(process.env.WA_IDLE_UNLINKED_MS || 10 * 60_000);
const SWEEP_MS = Number(process.env.WA_SWEEP_MS || 60_000);
const CRASH_WINDOW_MS = 10 * 60_000;
const MAX_WORKERS = Number(process.env.WA_MAX_WORKERS || 22);
const MIN_FREE_MB = Number(process.env.WA_MIN_FREE_MB || 600);
const WORKER_NEED_MB = Number(process.env.WA_WORKER_NEED_MB || 150);
// How long a caller is given the worker's real answer before it hears "still sending" (202). The app's own callers give up at 15 s
// (lib/notify.ts) and 25 s (lib/crm-server.ts bridge()); a Status caller at 300 s (Node's own limit for an answer). The worker may
// need far longer: a file download up to 90 s, then up to 3 × 90 s waiting for its connection, then the upload.
const WAIT_SEND_MS = Number(process.env.WA_WAIT_SEND_MS || 12_000);
const WAIT_STATUS_MS = Number(process.env.WA_WAIT_STATUS_MS || 240_000);
const WAIT_OTHER_MS = Number(process.env.WA_WAIT_OTHER_MS || 20_000);
const LATE_MS = Number(process.env.WA_LATE_MS || 15 * 60_000);   // how long the manager itself listens for a slow send's end
mkdirSync(TENANTS_DIR, { recursive: true });

const workers = new Map();      // userId -> { proc, port, expiresAt, aiUntil, intentional, startedAt, over }
const starting = new Map();     // userId -> Promise<entry>
const usedPorts = new Set();
const portCooldown = new Map(); // port -> ms until it may be used again (a crashed worker may have left it odd)
const linkSeen = new Map();     // userId -> last time the WhatsApp page asked (link actions)
const crashes = new Map();      // userId -> [crash times]
const parkedUntil = new Map();  // userId -> ms
const waiting = new Map();      // userId -> { expiresAt, aiUntil, at }: linked numbers refused for room, started by the sweep
const saidNoRoom = new Map();   // userId -> last time the refusal was logged (one line per number per 10 minutes)
let pendingSends = 0;           // sends answered 202 whose end is not known yet
const lateFails = [];           // { at, id, route, why }: sends answered 202 that then failed (kept for an hour, for the watchman)

function activeExpiry(value) {
  const time = Date.parse(value || "");
  return Number.isFinite(time) && time > Date.now();
}
/** Same moment, however it was written ("…+00:00" and "….000Z" are one time — a string compare restarted workers). */
const sameTime = (a, b) => a === b || (Number.isFinite(Date.parse(a ?? "")) && Date.parse(a ?? "") === Date.parse(b ?? ""));
/** aiUntil is "none" (free: linked, no AI) or a date. */
const sameAi = (a, b) => a === b || (a !== "none" && b !== "none" && sameTime(a, b));

function tenantDir(userId) {
  return path.join(TENANTS_DIR, userId);
}

function metaPath(userId) {
  return path.join(tenantDir(userId), "meta.json");
}

function readMeta(userId) {
  try { return JSON.parse(readFileSync(metaPath(userId), "utf8")); } catch { return null; }
}

function saveMeta(userId, expiresAt, aiUntil) {
  mkdirSync(tenantDir(userId), { recursive: true });
  const file = metaPath(userId);
  // Written to a side file first and then renamed: a crash never leaves a half-written meta.json.
  writeFileSync(`${file}.tmp`, JSON.stringify({ userId, expiresAt, ...(aiUntil !== undefined ? { aiUntil } : {}), updatedAt: new Date().toISOString() }, null, 2));
  renameSync(`${file}.tmp`, file);
}

/** Is a WhatsApp account linked for this number? Baileys writes `me` and `account` into creds.json when linking
 *  succeeds (QR or code); a link that was started and never finished has no `account`. */
function isLinked(userId) {
  try {
    const creds = JSON.parse(readFileSync(path.join(tenantDir(userId), "auth", "creds.json"), "utf8"));
    return Boolean(creds?.me?.id && creds?.account);
  } catch {
    return false;
  }
}

function takePort() {
  const now = Date.now();
  for (let p = PORT_START; p < PORT_START + PORT_COUNT; p += 1) {
    if (!usedPorts.has(p) && (portCooldown.get(p) ?? 0) <= now) { usedPorts.add(p); return p; }
  }
  throw new Error("No free port for a WhatsApp worker.");
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitReady(port, userId, proc) {
  for (let i = 0; i < 60; i += 1) {
    // Died while starting (a crash, or killed): fail now instead of waiting out the 15 s.
    if (proc.exitCode !== null || proc.signalCode !== null) throw new Error("WhatsApp worker exited while starting.");
    try {
      const response = await fetch(`http://127.0.0.1:${port}/status`, { signal: AbortSignal.timeout(750) });
      if (response.ok) {
        const s = await response.json().catch(() => ({}));
        // Only this number's worker counts — never another process that happens to sit on the port.
        if (!s.tenantId || s.tenantId === userId) return;
      }
    } catch { /* worker is still starting */ }
    await sleep(250);
  }
  throw new Error("WhatsApp worker did not become ready.");
}

/** Resolves when the process has exited; kills it hard if it takes longer than `ms`. */
function waitExit(proc, ms) {
  if (proc.exitCode !== null || proc.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const t = setTimeout(() => { try { proc.kill("SIGKILL"); } catch { /* gone */ } resolve(); }, ms);
    proc.once("exit", () => { clearTimeout(t); resolve(); });
  });
}

const freeRunning = () => [...workers.values()].filter((w) => w.aiUntil === "none").length;

/** Memory the box can still give out, in MB: Linux's own "MemAvailable" (free + what it can take back from its file cache), else
 *  Node's figure. 0 = could not be read (then memory is not a reason to refuse). */
function freeMb() {
  try {
    const m = readFileSync("/proc/meminfo", "utf8").match(/MemAvailable:\s+(\d+)\s+kB/);
    if (m) return Math.round(Number(m[1]) / 1024);
  } catch { /* not Linux */ }
  return Math.round(os.freemem() / 1024 / 1024);
}
/** Why one more worker may not start now ("" = there is room). */
function noRoom() {
  if (workers.size >= MAX_WORKERS) return `${workers.size} WhatsApp numbers are running (limit ${MAX_WORKERS})`;
  const free = freeMb();
  if (free > 0 && free - WORKER_NEED_MB < MIN_FREE_MB) return `free memory is ${free} MB (a worker needs ${WORKER_NEED_MB} MB and ${MIN_FREE_MB} MB must stay free)`;
  return "";
}

/** aiUntil: until when the AI auto-reply may run ("none" = free plan: the number is linked, no AI). Undefined = the
 *  caller did not say (background jobs) — the running worker keeps what it has. */
async function startWorker(userId, expiresAt, aiUntil) {
  // One start at a time per number (a second caller used to kill the first caller's new process). Asked FIRST (26 Dec 2026): the new
  // process is in `workers` before it listens, and a caller that came during its start was handed it at once and got "offline".
  if (starting.has(userId)) return starting.get(userId);
  const current = workers.get(userId);
  if (current && !current.proc.killed && sameTime(current.expiresAt, expiresAt) && (aiUntil === undefined || sameAi(current.aiUntil, aiUntil))) return current;
  if (aiUntil === undefined) aiUntil = current?.aiUntil;
  // Not running yet and the caller did not say: what this number was last started with (a free number stays free).
  if (aiUntil === undefined) aiUntil = readMeta(userId)?.aiUntil;
  if ((parkedUntil.get(userId) ?? 0) > Date.now()) throw Object.assign(new Error("parked after repeated crashes"), { code: "parked" });
  if (!current && aiUntil === "none" && freeRunning() >= MAX_FREE) {
    console.error(`[manager] free WhatsApp limit reached (${MAX_FREE}) — not starting ${userId.slice(0, 8)}`);
    throw Object.assign(new Error("free worker limit"), { code: "busy" });
  }
  // A NEW worker only while the box has room for it (a plan change of a running one takes the place it already has).
  const full = current ? "" : noRoom();
  if (full) {
    const linked = isLinked(userId);
    if (linked) waiting.set(userId, { expiresAt, aiUntil, at: waiting.get(userId)?.at ?? Date.now() });
    if (Date.now() - (saidNoRoom.get(userId) ?? 0) > 10 * 60_000) {
      saidNoRoom.set(userId, Date.now());
      console.error(`[manager] not starting ${userId.slice(0, 8)}: ${full}${linked ? " — it waits and starts when there is room" : ""}`);
    }
    throw Object.assign(new Error("no room for a worker"), { code: "busy" });
  }
  waiting.delete(userId);

  const task = (async () => {
    if (current) {
      // A plan change: the old process must be gone before the new one opens the same login files.
      current.intentional = true;
      current.proc.kill("SIGTERM");
      await waitExit(current.proc, 5000);
      if (workers.get(userId) === current) workers.delete(userId);
    }
    saveMeta(userId, expiresAt, aiUntil);
    const port = takePort();
    const proc = spawn(process.execPath, [`--max-old-space-size=${isLine(userId) ? 256 : WORKER_HEAP_MB}`, isLine(userId) ? LINE_FILE : WORKER_FILE], {
      cwd: __dirname,
      env: {
        ...process.env,
        WA_PORT: String(port),
        WA_TENANT_ID: userId,
        WA_DATA_DIR: tenantDir(userId),
        WA_PLAN_EXPIRES_AT: expiresAt,
        ...(aiUntil !== undefined ? { WA_AI_UNTIL: aiUntil } : {}),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const entry = { proc, port, expiresAt, aiUntil, intentional: false, startedAt: Date.now(), over: 0 };
    workers.set(userId, entry);
    proc.on("error", (error) => console.error(`[manager] tenant ${userId.slice(0, 8)} spawn error`, error?.message ?? error));
    proc.stdout.on("data", (chunk) => process.stdout.write(`[tenant:${userId.slice(0, 8)}] ${chunk}`));
    proc.stderr.on("data", (chunk) => process.stderr.write(`[tenant:${userId.slice(0, 8)}] ${chunk}`));
    proc.on("exit", (code, signal) => onExit(userId, entry, code, signal));
    try {
      await waitReady(port, userId, proc);
    } catch (error) {
      entry.intentional = true;
      proc.kill("SIGTERM");
      // Never leave a dead entry behind (a spawn that failed outright may not even report an exit).
      if (workers.get(userId) === entry) workers.delete(userId);
      usedPorts.delete(port);
      throw error;
    }
    return entry;
  })().finally(() => starting.delete(userId));

  starting.set(userId, task);
  return task;
}

function onExit(userId, entry, code, signal) {
  usedPorts.delete(entry.port);
  portCooldown.set(entry.port, Date.now() + 60_000);
  if (workers.get(userId) === entry) workers.delete(userId);
  if (entry.intentional) return;
  const now = Date.now();
  console.error(`[manager] tenant ${userId.slice(0, 8)} worker exited (code ${code}, signal ${signal})`);
  // It ran fine for a while: this crash starts a fresh count.
  let list = now - entry.startedAt > CRASH_WINDOW_MS ? [] : (crashes.get(userId) ?? []).filter((t) => now - t < CRASH_WINDOW_MS);
  list.push(now);
  crashes.set(userId, list);
  const parked = list.length >= 5;
  if (parked) {
    parkedUntil.set(userId, now + CRASH_WINDOW_MS);
    crashes.delete(userId);
    console.error(`[manager] tenant ${userId.slice(0, 8)} crashed 5 times in 10 minutes — parked for 10 minutes`);
  }
  // Only a linked number is brought back by itself; an unlinked one starts again when its owner opens the WhatsApp page.
  if (!activeExpiry(entry.expiresAt) || !isLinked(userId)) return;
  // Backing off 2.5 s → 5 min; a parked number gets one more try when its 10 minutes are over.
  const delay = parked ? CRASH_WINDOW_MS + 1000 : Math.min(2500 * 2 ** (list.length - 1), 5 * 60_000);
  const retry = () => {
    if (workers.has(userId) || (parkedUntil.get(userId) ?? 0) > Date.now()) return;
    // A start still in flight (e.g. the one this crash interrupted): wait for it to settle, then look again.
    const pending = starting.get(userId);
    if (pending) { pending.then(() => {}, () => setTimeout(retry, 1000)); return; }
    startWorker(userId, entry.expiresAt, entry.aiUntil).catch((error) => console.error("[manager] restart", error?.message ?? error));
  };
  setTimeout(retry, delay);
}

function stopWorker(userId) {
  const entry = workers.get(userId);
  if (!entry) return;
  entry.intentional = true;
  entry.proc.kill("SIGTERM");
  workers.delete(userId);
}

/** Resident memory of a process in MB (Linux); 0 when it cannot be read. */
function rssMb(pid) {
  try {
    const m = readFileSync(`/proc/${pid}/status`, "utf8").match(/VmRSS:\s+(\d+)\s+kB/);
    return m ? Math.round(Number(m[1]) / 1024) : 0;
  } catch {
    return 0;
  }
}

// Every minute: stop unlinked workers nobody is linking, and restart a worker that has grown too big.
setInterval(() => {
  const now = Date.now();
  for (const [userId, entry] of workers) {
    if (!isLinked(userId) && now - Math.max(linkSeen.get(userId) ?? 0, entry.startedAt) > IDLE_UNLINKED_MS) {
      console.log(`[manager] tenant ${userId.slice(0, 8)} not linked and idle for 10 minutes — stopped`);
      stopWorker(userId);
      continue;
    }
    const mb = rssMb(entry.proc.pid);
    entry.over = mb > WORKER_MAX_MB ? entry.over + 1 : 0;
    if (entry.over >= 2) {
      console.error(`[manager] tenant ${userId.slice(0, 8)} uses ${mb} MB (limit ${WORKER_MAX_MB}) — restarting it`);
      entry.proc.kill("SIGTERM"); // not intentional: onExit brings a linked number back
    }
  }
  // Linked numbers that were refused for room: one of them per sweep, paid first, as soon as there is room.
  for (const [userId, w] of [...waiting].sort((a, b) => Number(a[1].aiUntil === "none") - Number(b[1].aiUntil === "none"))) {
    if (workers.has(userId) || !activeExpiry(w.expiresAt) || !isLinked(userId)) { waiting.delete(userId); continue; }
    if (starting.has(userId) || (parkedUntil.get(userId) ?? 0) > now) continue;
    if (noRoom()) break;
    console.log(`[manager] room again — starting ${userId.slice(0, 8)} (waited ${Math.round((now - w.at) / 60_000)} min)`);
    startWorker(userId, w.expiresAt, w.aiUntil).catch((error) => console.error("[manager] waiting start", userId.slice(0, 8), error?.message ?? error));
    break;
  }
  while (lateFails.length && now - lateFails[0].at > 3600_000) lateFails.shift();
}, SWEEP_MS).unref();

/** The caller's body, read once (before the worker is started: a send is handed over whole, or not at all). */
async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

/** Ask the worker and wait up to `ms` for its whole answer. Rejects when the worker cannot be reached (`refused`: nothing was
 *  handed over), hangs up, or is too slow (code "timeout"). */
function askWorker(worker, req, body, ms) {
  return new Promise((resolve, reject) => {
    const out = httpRequest({ host: "127.0.0.1", port: worker.port, path: req.url, method: req.method, agent: false,
      headers: body ? { "content-type": req.headers["content-type"] || "application/json", "content-length": body.length } : {} }, (r) => {
      const chunks = [];
      r.on("data", (c) => chunks.push(c));
      r.on("end", () => { clearTimeout(timer); resolve({ status: r.statusCode ?? 502, type: r.headers["content-type"] || "application/json", payload: Buffer.concat(chunks) }); });
      r.on("error", (e) => { clearTimeout(timer); reject(e); });
    });
    const timer = setTimeout(() => out.destroy(Object.assign(new Error("the worker did not answer in time"), { code: "timeout" })), ms);
    out.on("error", (e) => { clearTimeout(timer); reject(Object.assign(e, { refused: e?.code === "ECONNREFUSED" })); });
    out.end(body);
  });
}
function pass(res, answer) {
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(answer.status, { "content-type": answer.type });
  res.end(answer.payload);
}
const errorOf = (answer) => { try { return String(JSON.parse(answer.payload.toString("utf8")).error ?? "").slice(0, 120); } catch { return ""; } };
function lateFail(userId, route, why) {
  lateFails.push({ at: Date.now(), id: userId.slice(0, 8), route, why });
  if (lateFails.length > 200) lateFails.shift();
  console.error(`[manager] tenant ${userId.slice(0, 8)} ${route}: the caller was told "still sending", then it FAILED (${why}) — nobody sends it again`);
}

/** A send, handed to the worker. Its own answer when that comes within the route's patience, counted from the caller's arrival;
 *  else 202 "still sending", and the end is written down here when it comes. */
async function handOver(req, res, worker, body, userId, route, arrived) {
  const patience = route === "/status" ? WAIT_STATUS_MS : WAIT_SEND_MS;
  // (When the worker itself took long to start, it still gets 2 s after the hand-over: a refusal such as "not connected" comes at once.)
  const asked = askWorker(worker, req, body, LATE_MS).then((answer) => ({ answer }), (error) => ({ error }));
  let timer;
  const first = await Promise.race([asked, new Promise((resolve) => { timer = setTimeout(() => resolve(null), Math.max(2000 > patience ? patience : 2000, arrived + patience - Date.now())); })]);
  clearTimeout(timer);
  if (first?.answer) return pass(res, first.answer);
  // Never reached: nothing was handed over, the caller may try again as before.
  if (first?.error?.refused) throw first.error;
  // The worker got it and then went away (it crashed in the middle): nobody knows whether it was sent.
  if (first?.error) {
    lateFail(userId, route, first.error?.message ?? "the worker went away");
    return send(res, 202, { ok: true, pending: true, unsure: true, message: "WhatsApp did not confirm this message. It may have gone: do not send it again." });
  }
  pendingSends += 1;
  console.log(`[manager] tenant ${userId.slice(0, 8)} ${route}: not finished after ${Math.round((Date.now() - arrived) / 1000)} s — the caller is told "still sending"`);
  send(res, 202, { ok: true, pending: true, message: "WhatsApp is still sending this. Do not send it again." });
  asked.then((late) => {
    pendingSends -= 1;
    const took = Math.round((Date.now() - arrived) / 1000);
    if (late.answer && late.answer.status < 400) console.log(`[manager] tenant ${userId.slice(0, 8)} ${route}: sent after ${took} s`);
    else lateFail(userId, route, late.answer ? `${late.answer.status} ${errorOf(late.answer)}`.trim() : late.error?.message ?? "no answer");
  });
}

function send(res, code, obj) {
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
}

const server = createServer(async (req, res) => {
  if (req.url === "/manager-status") {
    const parked = [...parkedUntil.values()].filter((t) => t > Date.now()).length;
    const list = [...workers].map(([id, w]) => ({ id: id.slice(0, 8), pid: w.proc.pid, port: w.port, free: w.aiUntil === "none", mb: rssMb(w.proc.pid), upMin: Math.round((Date.now() - w.startedAt) / 60_000) }));
    return send(res, 200, { ok: true, activeWorkers: workers.size, freeWorkers: freeRunning(), freeLimit: MAX_FREE, parked, workers: list,
      maxWorkers: MAX_WORKERS, freeMb: freeMb(), minFreeMb: MIN_FREE_MB, room: !noRoom(), waiting: waiting.size, pendingSends,
      lateFailed1h: lateFails.filter((f) => Date.now() - f.at < 3600_000).length, lastLate: lateFails.slice(-5) });
  }

  // The app was renamed: the Next.js proxy and the CRM send X-Shubhora-*; the old X-NeuralEdge-* names
  // still work. (Reading only the old names answered every request with 401 "verified_user_required",
  // which the WhatsApp page showed as "Please sign in again" — nobody could scan the QR.)
  const accountId = String(req.headers["x-shubhora-user"] || req.headers["x-neuraledge-user"] || "").trim();
  const userId = req.headers["x-shubhora-line"] === "manager" ? accountId + LINE_END : accountId;
  const expiresAt = String(req.headers["x-shubhora-plan-expires"] || req.headers["x-neuraledge-plan-expires"] || "").trim();
  const aiHeader = req.headers["x-shubhora-ai-until"];
  const aiUntil = aiHeader === undefined ? undefined : String(aiHeader).trim() || "none";
  if (!USER_RE.test(accountId)) return send(res, 401, { error: "verified_user_required" });
  if (!activeExpiry(expiresAt)) {
    // A job for a paid feature (broadcast, a cron's status post) on an account without the plan: refused. The number
    // stays linked — a free account keeps its WhatsApp for Status and leads (owner's call, 27 Sep 2026).
    return send(res, 402, { error: "plan_expired" });
  }

  const url = new URL(req.url, "http://localhost");
  const route = url.pathname;
  // The owner is on the WhatsApp page, linking or setting up this number: these may start a worker.
  const linking = route === "/qr" || route === "/pair" || route === "/config"
    || (route === "/status" && req.method === "GET" && url.searchParams.get("link") === "1");
  if (linking) linkSeen.set(userId, Date.now());
  if (!workers.has(userId) && !starting.has(userId) && !linking && !isLinked(userId)) {
    // Never linked (or unlinked since): answer without starting a WhatsApp process. The app's setup bar asks for the
    // status on every screen, for every account.
    if (req.method === "GET" && route === "/status") return send(res, 200, { state: "disconnected", me: null, linked: false });
    if (route === "/logout") return send(res, 200, { ok: true });
    return send(res, 409, { error: "not connected" });
  }

  const sending = req.method === "POST" && (route === "/send" || route === "/status" || route === "/self-note");
  const arrived = Date.now();
  let gone = false;   // the caller hung up before it had an answer
  res.on("close", () => { if (!res.writableEnded) gone = true; });
  try {
    const body = await readBody(req);
    const worker = await startWorker(userId, expiresAt, aiUntil);
    if (!sending) return pass(res, await askWorker(worker, req, body, WAIT_OTHER_MS));
    // The caller gave up while the worker was starting: it counts this message as not sent, so it is not sent behind its back.
    if (gone) { console.error(`[manager] tenant ${userId.slice(0, 8)} ${route}: the caller left before the worker was ready — not sent`); return; }
    await handOver(req, res, worker, body, userId, route, arrived);
  } catch (error) {
    if (error?.code === "busy") return send(res, 503, { error: "busy", message: "WhatsApp is busy right now. Please try again in a few minutes." });
    if (error?.code === "parked") return send(res, 503, { error: "restarting", message: "WhatsApp is restarting. Please try again in a few minutes." });
    console.error("[manager] request", error?.message ?? error);
    if (!res.headersSent) send(res, 503, { error: "bridge_offline", message: "Your WhatsApp session could not start." });
  }
});
server.on("error", (error) => { console.error("[manager] server error", error); process.exit(1); });

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[manager] multi-tenant WhatsApp bridge on http://127.0.0.1:${PORT}`);
  // Linked numbers only, paid ones first, one per second (all at once used to pin both cores for a minute).
  const restore = readdirSync(TENANTS_DIR, { withFileTypes: true })
    .filter((item) => item.isDirectory() && USER_RE.test(isLine(item.name) ? item.name.slice(0, -LINE_END.length) : item.name))
    .map((item) => ({ id: item.name, meta: readMeta(item.name) }))
    .filter((t) => t.meta && activeExpiry(t.meta.expiresAt) && isLinked(t.id))
    .sort((a, b) => Number(a.meta.aiUntil === "none") - Number(b.meta.aiUntil === "none"));
  restore.forEach((t, i) => setTimeout(() => {
    startWorker(t.id, t.meta.expiresAt, t.meta.aiUntil).catch((error) => console.error("[manager] restore", t.id.slice(0, 8), error?.message ?? error));
  }, i * 1000));
  console.log(`[manager] restoring ${restore.length} linked number(s)`);
});

function shutdown() {
  for (const [userId] of workers) stopWorker(userId);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
