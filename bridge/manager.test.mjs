// node --test bridge/manager.test.mjs
// The manager (manager.mjs) with STAND-IN workers: the real manager.mjs is copied into a temp folder beside a small index.mjs that
// only counts what it is asked to send. No WhatsApp, no real number, its own ports and its own tenants folder.
// What is proved: a slow send is answered "still sending" (202) and is sent exactly once; a refusal is passed on as it is; a late
// failure is counted for the watchman; a new worker is refused with the "busy" answer when there is no room, and the running one stays.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
/** A port nobody uses: two windows may run the tests at the same time. */
const freePort = () => new Promise((r) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => r(port)); }); });
const FAR = "2099-01-01T00:00:00.000Z";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STUB = `
import { createServer } from "node:http";
import fs from "node:fs";
import path from "node:path";
const log = path.join(process.env.WA_DATA_DIR, "sent.log");
createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
  const say = (code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
  if (req.method === "GET") return say(200, { tenantId: process.env.WA_TENANT_ID, state: "connected" });
  if (body.code === 409) return say(409, { error: "not connected" });           // refused before anything is sent
  fs.appendFileSync(log, req.url + " " + body.text + "\\n");                       // "sent"
  if (body.die) return setTimeout(() => process.exit(1), 200);
  setTimeout(() => say(body.code || 200, body.code ? { error: "send failed" } : { ok: true, id: "m1" }), body.delay || 0);
}).listen(Number(process.env.WA_PORT), "127.0.0.1");
`;

function setUp(tenants) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mgr-test-"));
  fs.copyFileSync(path.join(HERE, "manager.mjs"), path.join(dir, "manager.mjs"));
  fs.writeFileSync(path.join(dir, "index.mjs"), STUB);
  fs.writeFileSync(path.join(dir, "manager-line.mjs"), STUB);
  for (const id of tenants) {
    fs.mkdirSync(path.join(dir, "tenants", id, "auth"), { recursive: true });
    fs.writeFileSync(path.join(dir, "tenants", id, "auth", "creds.json"), JSON.stringify({ me: { id: "stand-in" }, account: { x: 1 } }));
    fs.writeFileSync(path.join(dir, "tenants", id, "meta.json"), JSON.stringify({ userId: id, expiresAt: FAR }));
  }
  return dir;
}
async function startManager(dir, extra = {}) {
  const port = await freePort();
  const proc = spawn(process.execPath, [path.join(dir, "manager.mjs")], {
    cwd: dir, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, WA_MANAGER_PORT: String(port), WA_WORKER_PORT_START: String(port + 10), WA_WAIT_SEND_MS: "500", WA_WAIT_STATUS_MS: "900", WA_LATE_MS: "6000", WA_MIN_FREE_MB: "0", ...extra },
  });
  let out = "";
  proc.stdout.on("data", (c) => { out += c; }); proc.stderr.on("data", (c) => { out += c; });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/manager-status`)).ok) break; } catch { /* not up yet */ } await sleep(100); }
  return { proc, port, log: () => out };
}
const call = (m, id, route, body, method = "POST") => fetch(`http://127.0.0.1:${m.port}${route}`, {
  method, headers: { "x-shubhora-user": id, "x-shubhora-plan-expires": FAR, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
}).then(async (r) => ({ status: r.status, data: await r.json().catch(() => ({})) }));
const status = (m) => fetch(`http://127.0.0.1:${m.port}/manager-status`).then((r) => r.json());
const sentLines = (dir, id) => { try { return fs.readFileSync(path.join(dir, "tenants", id, "sent.log"), "utf8").trim().split("\n").filter(Boolean); } catch { return []; } };

let dir, m;
before(async () => { dir = setUp([A]); m = await startManager(dir); });
after(async () => { if (process.env.SHOW) console.log(m.log()); m?.proc.kill("SIGTERM"); await sleep(300); fs.rmSync(dir, { recursive: true, force: true }); });

test("a quick send: the worker's own answer, as before", async () => {
  const r = await call(m, A, "/send", { to: "910000000000", text: "quick" });
  assert.equal(r.status, 200); assert.equal(r.data.ok, true); assert.equal(r.data.id, "m1"); assert.equal(r.data.pending, undefined);
});

test("a slow send: 202 'still sending' in time, sent exactly once, and its good end is not a failure", async () => {
  const t = Date.now();
  const r = await call(m, A, "/send", { to: "910000000000", text: "slow", delay: 1300 });
  assert.equal(r.status, 202); assert.equal(r.data.pending, true); assert.equal(r.data.ok, true);
  assert.ok(Date.now() - t < 1100, "answered at its patience, not at the worker's end");
  assert.equal((await status(m)).pendingSends, 1);
  await sleep(1300);
  const s = await status(m);
  assert.equal(s.pendingSends, 0); assert.equal(s.lateFailed1h, 0);
  assert.equal(sentLines(dir, A).filter((l) => l.endsWith(" slow")).length, 1);
});

test("a WhatsApp Status has its own, longer patience", async () => {
  const r = await call(m, A, "/status", { text: "status-ok", delay: 700 });   // over the send's 500 ms, under the Status's 900 ms
  assert.equal(r.status, 200); assert.equal(r.data.pending, undefined);
  const late = await call(m, A, "/status", { text: "status-slow", delay: 1300 });
  assert.equal(late.status, 202); assert.equal(late.data.pending, true);
  await sleep(700);
  assert.equal(sentLines(dir, A).filter((l) => l.endsWith(" status-slow")).length, 1);
});

test("a refusal (not connected) is passed on as it is: the caller may try again", async () => {
  const r = await call(m, A, "/send", { to: "910000000000", text: "refused", code: 409 });
  assert.equal(r.status, 409); assert.equal(r.data.error, "not connected");
  assert.equal(sentLines(dir, A).filter((l) => l.endsWith(" refused")).length, 0);
});

test("a slow send that fails in the end is counted for the watchman", async () => {
  const r = await call(m, A, "/send", { to: "910000000000", text: "slow-fail", delay: 900, code: 500 });
  assert.equal(r.status, 202);
  await sleep(700);
  const s = await status(m);
  assert.equal(s.lateFailed1h, 1); assert.equal(s.lastLate.at(-1).route, "/send"); assert.match(s.lastLate.at(-1).why, /500/);
});

test("a number that is not linked: 409 without starting anything", async () => {
  const r = await call(m, B, "/send", { to: "910000000000", text: "x" });
  assert.equal(r.status, 409);
  assert.equal((await status(m)).activeWorkers, 1);
});

test("other requests pass through (GET /status)", async () => {
  const r = await call(m, A, "/status", undefined, "GET");
  assert.equal(r.status, 200); assert.equal(r.data.tenantId, A);
});

test("the worker dies in the middle of a send: 'unsure', never an invitation to send again", async () => {
  const r = await call(m, A, "/send", { to: "910000000000", text: "dies", die: true });
  assert.equal(r.status, 202); assert.equal(r.data.pending, true); assert.equal(r.data.unsure, true);
  assert.equal((await status(m)).lateFailed1h, 2);
});

test("no room: a new worker is refused with the 'busy' answer, the running one stays, the linked number waits", async () => {
  const d2 = setUp([A, B]);
  const m2 = await startManager(d2, { WA_MAX_WORKERS: "1" });
  try {
    await sleep(2600);   // the manager brings linked numbers back one per second: the first gets the only place
    const s = await status(m2);
    assert.equal(s.activeWorkers, 1); assert.equal(s.room, false); assert.equal(s.maxWorkers, 1);
    const running = s.workers[0].id === A.slice(0, 8) ? A : B, other = running === A ? B : A;
    const no = await call(m2, other, "/send", { to: "910000000000", text: "no-room" });
    assert.equal(no.status, 503); assert.equal(no.data.error, "busy"); assert.ok(no.data.message);
    assert.equal(sentLines(d2, other).length, 0);
    const yes = await call(m2, running, "/send", { to: "910000000000", text: "still-here" });
    assert.equal(yes.status, 200);
    const s2 = await status(m2);
    assert.equal(s2.activeWorkers, 1); assert.equal(s2.waiting, 1); assert.equal(s2.workers[0].pid, s.workers[0].pid);
    assert.equal((m2.log().match(/not starting/g) ?? []).length, 1, "one line in the log, not one per request");
  } finally { m2.proc.kill("SIGTERM"); await sleep(300); fs.rmSync(d2, { recursive: true, force: true }); }
});

test("no room by memory: the floor of free memory refuses a new worker", async () => {
  const d3 = setUp([A]);
  const m3 = await startManager(d3, { WA_MIN_FREE_MB: "99999999" });
  try {
    await sleep(1500);
    const s = await status(m3);
    if (!s.freeMb) return;   // free memory cannot be read on this machine: never a reason to refuse
    assert.equal(s.activeWorkers, 0); assert.equal(s.waiting, 1);
    const no = await call(m3, A, "/send", { to: "910000000000", text: "x" });
    assert.equal(no.status, 503); assert.equal(no.data.error, "busy");
  } finally { m3.proc.kill("SIGTERM"); await sleep(300); fs.rmSync(d3, { recursive: true, force: true }); }
});
