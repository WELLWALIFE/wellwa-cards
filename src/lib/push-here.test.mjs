// "Log out" takes the phone off the account's notifications first; the next login on the phone does not get them, the same one gets them back.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const m = new Map();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } } });
Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: globalThis.localStorage });
const stub = join(mkdtempSync(join(tmpdir(), "push-here-")), "browser.mjs");
writeFileSync(stub, "export const getBrowserSupabase = () => globalThis.__sb;");
const jiti = createJiti(import.meta.url, { alias: { "@/lib/supabase/browser": stub, "@": join(root, "src") } });
const P = await jiti.import("./push-here.ts"), L = await jiti.import("./local-reset.ts");

const A = "aaaaaaaa-0000-4000-8000-000000000001", B = "bbbbbbbb-0000-4000-8000-000000000002", MARK = "shubhora.push-for";
/** The server's two lists, by the login that is in the browser; `net` false = no connection. */
let me = "", rows, devices, log, net, sub;
const world = () => { m.clear(); rows = new Map(); devices = new Map(); log = []; net = true; sub = { endpoint: "https://push/1", toJSON: () => ({ endpoint: "https://push/1" }), unsubscribe: async () => { log.push("unsubscribe"); sub = null; } }; };
const login = (id) => { me = id; L.switchLogin(id); };
globalThis.__sb = { auth: { getSession: async () => ({ data: { session: me ? { access_token: `t-${me}` } : null } }), signOut: async ({ scope }) => { log.push(`signOut ${scope}`); me = ""; } } };
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { serviceWorker: { getRegistration: async () => ({ pushManager: { getSubscription: async () => sub } }) } } });
globalThis.fetch = async (url, init = {}) => {
  if (!net) throw new TypeError("no network");
  const b = init.body ? JSON.parse(init.body) : {};
  if (url === "/partners/logout") { log.push("partner"); return Response.json({}); }
  if (!me) return Response.json({ error: "Please log in." }, { status: 401 });
  if (url === "/api/push/subscribe") {
    log.push(`${init.method} push`);
    if (init.method === "POST") { rows.set(b.subscription.endpoint, me); return Response.json({ ok: true }); }
    const mine = rows.get(b.endpoint) === me; if (mine) rows.delete(b.endpoint); return Response.json({ ok: true, removed: mine ? 1 : 0 });
  }
  if (url === "/api/poster/devices") { assert.equal(init.headers.authorization, `Bearer t-${me}`); if (devices.get(b.token) === me) devices.delete(b.token); log.push("DELETE device"); return Response.json({ ok: true }); }
  throw new Error(url);
};

test("logged out: the server forgets the phone before the login ends; the same login gets its notifications back by itself", async () => {
  world(); login(A); await P.savePush(sub); assert.equal(m.get(MARK), A);
  devices.set("tok", A); m.set("akp-push-token", "tok"); log = [];
  await P.logOutHere();
  assert.equal(rows.size, 0); assert.equal(devices.size, 0); assert.equal(m.has("akp-push-token"), false);
  assert.equal(log.at(-1), "signOut global", "the login ends last, or the server would not know whose phone it is"); assert.ok(log.includes("partner"));
  login(B); log = [];
  assert.equal(await P.pushIsMine(sub), false, "another login is told 'off'"); assert.deepEqual(log, []); assert.equal(rows.size, 0);
  await P.logOutHere(); assert.equal(m.get(MARK), `-${A}`);
  login(A); assert.equal(await P.pushIsMine(sub), true); assert.equal(rows.get("https://push/1"), A); assert.equal(m.get(MARK), A);
});

test("another login's notifications in the same browser are left alone by a log out, and taken over only by the switch", async () => {
  world(); login(A); await P.savePush(sub);
  login(B); assert.equal(await P.pushIsMine(sub), false); log = []; await P.logOutHere("local");
  assert.deepEqual(log, ["partner", "signOut local"]); assert.equal(rows.get("https://push/1"), A);
  login(B); await P.savePush(sub); assert.equal(rows.get("https://push/1"), B); assert.equal(await P.pushIsMine(sub), true);
});

test("turned on before the mark was kept: as before, and a log out takes off only what is this login's", async () => {
  world(); rows.set("https://push/1", A); login(A); assert.equal(await P.pushIsMine(sub), true);
  await P.logOutHere(); assert.equal(rows.size, 0); assert.equal(m.get(MARK), `-${A}`);
  world(); rows.set("https://push/1", A); login(B); await P.logOutHere(); assert.equal(rows.get("https://push/1"), A); assert.equal(m.has(MARK), false);
});

test("no connection: the browser itself stops taking them, and the log out goes on", async () => {
  world(); login(A); await P.savePush(sub); net = false; log = [];
  await P.logOutHere();
  assert.deepEqual(log, ["unsubscribe", "signOut global"]); assert.equal(m.has(MARK), false);
});
