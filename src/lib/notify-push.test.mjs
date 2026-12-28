// Run: node --test src/lib/notify-push.test.mjs
// A push that never gets an answer must not hold up the job that sends it: by itself web-push waits for ever, and until 28 Dec 2026 so did we
// (the minute job of the reminders, the paid orders of the websites). The push service and the database are stand-ins; nothing is sent.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { createJiti } from "jiti";
const webpush = createRequire(import.meta.url)("web-push"), keys = webpush.generateVAPIDKeys();
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "http://db.test", SUPABASE_SERVICE_ROLE_KEY: "test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", NEXT_PUBLIC_SITE_URL: "https://site.test", VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey });
const alias = { "@": new URL("..", import.meta.url).pathname.replace(/\/$/, ""), "server-only": new URL("../../../../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname };
try { fs.accessSync(alias["server-only"]); } catch { alias["server-only"] = new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname; }

const PHONES = [{ endpoint: "https://push.test/one", p256dh: "a", auth: "b" }, { endpoint: "https://push.test/two", p256dh: "a", auth: "b" }];
let log, gone;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), t = u.pathname.split("/").pop(), out = (b) => new Response(b === null ? null : JSON.stringify(b), { status: 200 });
  assert.equal(u.host, "db.test");
  if (t === "push_subscriptions" && init.method === "DELETE") { gone.push(u.searchParams.get("endpoint")); return out(null); }
  if (t === "push_subscriptions") return out(PHONES);
  if (t === "notification_log" && init.method === "POST") { log.push(JSON.parse(init.body)); return out(null); }
  return out([]);
};
const { notify } = await createJiti(import.meta.url, { alias }).import("./notify.ts");
const send = (ref) => notify("00000000-0000-4000-8000-000000000001", "new_lead", { title: "₹2,198 paid online", body: "2 × Kaju Katli", path: "/poster/crm", ref, channels: ["push"] });

test("every push has an end: the service is given a time in which it has to answer", async () => {
  log = []; gone = []; const seen = [];
  webpush.sendNotification = async (to, _text, options) => { seen.push([to.endpoint, options.timeout, options.TTL]); return {}; };
  assert.deepEqual(await send("a"), { push: { ok: true } });
  assert.deepEqual(seen.map((s) => s[0]), PHONES.map((p) => p.endpoint)); for (const [, timeout, ttl] of seen) { assert.ok(timeout >= 5000 && timeout <= 15_000, String(timeout)); assert.equal(ttl, 12 * 3600); }
});

test("one phone does not answer in that time: the other one gets it, and nobody's subscription is thrown away for it", async () => {
  log = []; gone = [];
  webpush.sendNotification = async (to) => { if (to.endpoint.endsWith("one")) throw new Error("Socket timeout"); return {}; };
  assert.deepEqual(await send("b"), { push: { ok: true } }); assert.deepEqual(gone, []);
  webpush.sendNotification = async () => { throw new Error("Socket timeout"); };
  assert.deepEqual(await send("c"), { push: { ok: false, error: "push failed" } }); assert.deepEqual(gone, []); assert.equal(log.length, 2);
});
