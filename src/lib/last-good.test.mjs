// Run: node --test src/lib/last-good.test.mjs
// A customer's page while the database gives no answer (28 Dec 2026): the helper with a folder of its own, then the real look-ups of a
// visit (lib/supabase/public.ts) and the real proxy, with a stand-in fetch as the database.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createJiti } from "jiti";

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "last-good-"));
Object.assign(process.env, { LAST_GOOD_DIR: DIR, NEXT_PUBLIC_SUPABASE_URL: "http://db.test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" });
test.after(() => fs.rmSync(DIR, { recursive: true, force: true }));
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname }, jsx: { runtime: "automatic" } });
const files = () => (fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith(".json")) : []);
const again = async () => (await createJiti(import.meta.url, { moduleCache: false, fsCache: false, alias: { "@": new URL("../", import.meta.url).pathname } }).import("./last-good.ts"));

const L = await jiti.import("./last-good.ts"), { forgetGood, soon, patience, stored } = L;
const lastGood = async (...a) => { const r = await L.lastGood(...a); await stored(); return r; };
const good = (value) => async () => ({ ok: true, value });
const refused = async () => ({ ok: false, value: null });

test("a refusal, an error and a silence show the last good answer; with nothing kept nobody claims to know", async () => {
  assert.deepEqual(await lastGood("a", refused), { value: null, from: "unknown" });
  assert.deepEqual(await lastGood("a", good({ x: 1 })), { value: { x: 1 }, from: "live" });
  assert.deepEqual(await lastGood("a", refused), { value: { x: 1 }, from: "kept" });
  assert.deepEqual(await lastGood("a", async () => { throw new Error("no way there"); }), { value: { x: 1 }, from: "kept" });
  assert.deepEqual(await lastGood("a", () => new Promise(() => {}), { wait: 30 }), { value: { x: 1 }, from: "kept" });
  assert.deepEqual(await lastGood("b", refused), { value: null, from: "unknown" });
});

test("no answer in time and nothing kept: the late answer is waited for; a late one is remembered too", async () => {
  const late = (value) => () => new Promise((r) => setTimeout(() => r({ ok: true, value }), 60));
  assert.deepEqual(await lastGood("late", late("one"), { wait: 10 }), { value: "one", from: "live" });
  assert.deepEqual(await lastGood("late", late("two"), { wait: 10 }), { value: "one", from: "kept" });
  await new Promise((r) => setTimeout(r, 120));
  assert.deepEqual(await lastGood("late", refused), { value: "two", from: "kept" });
});

test("the small look-ups of a page: their answer, or the page without them; after a silence nobody waits long", async () => {
  await lastGood("back", good(1)); assert.equal(patience(6000), 6000);
  assert.equal(await soon(Promise.resolve("x"), null), "x");
  assert.equal(await soon(Promise.reject(new Error("no")), "without"), "without");
  assert.equal(await soon(new Promise(() => {}), "without", 20), "without");
  await lastGood("back", refused); assert.equal(patience(6000), 1500); assert.equal(patience(200), 200);
  await lastGood("back", good(1)); assert.equal(patience(6000), 6000);
});

test("the page does not wait for the disk; the last answer is the one that stays", async () => {
  const all = [1, 2, 3, 4, 5].map((n) => L.lastGood("quick", good(n)));
  assert.deepEqual((await Promise.all(all)).map((r) => r.value), [1, 2, 3, 4, 5]); await stored();
  assert.deepEqual(await lastGood("quick", refused), { value: 5, from: "kept" });
});

test("it outlives a restart, and an answer 'there is none' throws it away", async () => {
  await lastGood("c", good("shop"));
  const next = await again();
  assert.deepEqual(await next.lastGood("c", refused), { value: "shop", from: "kept" });
  assert.deepEqual(await next.lastGood("c", good(null)), { value: null, from: "live" }); await next.stored();
  assert.deepEqual(await next.lastGood("c", refused), { value: null, from: "unknown" });
  await lastGood("d", good("x")); await forgetGood(["d"]);
  assert.deepEqual(await lastGood("d", refused), { value: null, from: "unknown" });
});

test("an unchanged answer writes nothing, a view counter is no change, half a day later it is written again", async () => {
  let t = Date.now(); const now = () => t, same = (v) => v.name;
  const before = files().length;
  await lastGood("e", good({ name: "A", views: 1 }), { same, now });
  assert.equal(files().length, before + 1);
  await lastGood("e", good({ name: "A", views: 2 }), { same, now });
  assert.deepEqual((await lastGood("e", refused, { now })).value, { name: "A", views: 1 });
  t += 13 * 3600e3;
  await lastGood("e", good({ name: "A", views: 3 }), { same, now });
  assert.deepEqual((await lastGood("e", refused, { now })).value, { name: "A", views: 3 });
  await lastGood("e", good({ name: "B", views: 3 }), { same, now });
  assert.deepEqual((await lastGood("e", refused, { now })).value, { name: "B", views: 3 });
});

test("after 30 days without a good answer it is neither shown nor kept", async () => {
  await lastGood("old", good("x"));
  assert.equal((await lastGood("old", refused)).value, "x");
  const past = new Date(Date.now() - 31 * 864e5);
  for (const f of files()) fs.utimesSync(path.join(DIR, f), past, past);
  assert.deepEqual(await lastGood("old", refused), { value: null, from: "unknown" });
  await lastGood("fresh", good("y"), { now: () => Date.now() + 1.5 * 864e5 });   // the daily sweep comes with a write
  assert.equal(files().length, 1); assert.equal((await lastGood("fresh", refused)).value, "y");
});

test("a damaged file is no answer, and a folder that cannot be written costs nobody the page", async () => {
  await lastGood("f", good("x"));
  for (const f of files()) fs.writeFileSync(path.join(DIR, f), "{ half");
  assert.deepEqual(await lastGood("f", refused), { value: null, from: "unknown" });
  process.env.LAST_GOOD_DIR = path.join(DIR, files()[0], "such");   // under a file, not a folder
  try { assert.deepEqual(await lastGood("g", good("x")), { value: "x", from: "live" }); } finally { process.env.LAST_GOOD_DIR = DIR; }
});

/* ---- the look-ups of a visit ---- */
let mode = "ok"; const asked = [];
const CARD = { username: "asha-sweets", name: "Asha", company: "Asha Sweets", pages: [], links: [], site: { enabled: true } };
let row = { id: "11111111-1111-4111-8111-111111111111", username: "asha-sweets", active: true, views: 5, site_paused: false, data: CARD };
globalThis.fetch = async (to, init) => {
  const url = String(to?.url ?? to); asked.push(url);
  if (mode === "slow") await new Promise((r) => setTimeout(r, 2000));
  if (mode === "limit") return new Response(JSON.stringify({ message: "exceeded" }), { status: 402, headers: { "content-type": "application/json" } });
  if (mode === "gone") throw new TypeError("fetch failed");
  if (mode === "busy") return new Response("upstream", { status: 503, headers: { "retry-after": "5" } });
  const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
  if (/\/cards\?/.test(url)) { const hit = row && decodeURIComponent(url).includes(`username=eq.${row.username}`) ? [row] : []; return json(/vnd\.pgrst\.object/.test(new Headers(init?.headers).get("accept") ?? "") ? hit[0] ?? null : hit); }
  if (/\/card_domains\?/.test(url)) { const u = decodeURIComponent(url); return json(u.includes("domain=eq.ashasweets.in") ? [{ username: "asha-sweets" }] : u.includes("username=eq.asha-sweets") ? [{ domain: "www.ashasweets.in" }, { domain: "ashasweets.in" }] : []); }
  if (/resolve_brand_host/.test(url)) return json(/asha\.partner\.in/.test(String(init?.body)) ? [{ username: "asha-sweets" }] : []);
  return json(null);
};

test("a slow database: a card that is not kept yet gets its full time, one that is kept is shown at once", async () => {
  const P = await jiti.import("./supabase/public.ts");
  mode = "ok"; await P.fetchCloudCard("asha-sweets"); await stored();
  mode = "slow";
  await L.lastGood("x", refused);   // known to be in trouble
  let from = Date.now(); assert.equal((await P.fetchCloudCard("asha-sweets")).company, "Asha Sweets"); assert.ok(Date.now() - from < 1900, `kept, after ${Date.now() - from} ms`);
  await new Promise((r) => setTimeout(r, 1200)); await forgetGood(["card:asha-sweets"]); await L.lastGood("x", refused);
  from = Date.now(); assert.equal((await P.fetchCloudCard("asha-sweets")).company, "Asha Sweets"); assert.ok(Date.now() - from > 1900, "waited for");
  mode = "ok"; await P.fetchCloudCard("asha-sweets"); await stored();
});

test("the website's card: from the database, then as last read while it refuses; switched off = gone, also in an outage", async () => {
  const P = await jiti.import("./supabase/public.ts");
  assert.equal(await P.fetchCloudCard("nobody"), null);
  assert.equal(await P.cardUnknown("nobody"), false, "the database said: there is none");
  assert.equal((await P.fetchCloudCard("asha-sweets")).company, "Asha Sweets"); await stored();
  for (mode of ["limit", "gone", "busy"]) {
    const from = Date.now(), c = await P.fetchCloudCard("asha-sweets");
    assert.ok(Date.now() - from < 1500, `a visitor does not wait ${Date.now() - from} ms (${mode})`);
    assert.equal(c.company, "Asha Sweets"); assert.equal(c.id, row.id); assert.equal(c.site.paused, undefined);
    assert.equal(await P.cardUnknown("asha-sweets"), false);
    assert.equal(await P.cardUnknown("never-seen"), true); assert.equal(await P.fetchCloudCard("never-seen"), null);
    assert.equal(await P.fetchCardPaused("asha-sweets"), false); assert.equal(await P.fetchCardExpired("asha-sweets"), false);
  }
  mode = "ok"; assert.equal(await P.fetchCardDomain("asha-sweets"), "ashasweets.in"); await stored();
  mode = "limit"; assert.equal(await P.fetchCardDomain("asha-sweets"), "ashasweets.in");
  mode = "ok"; row = { ...row, site_paused: true }; assert.equal((await P.fetchCloudCard("asha-sweets")).site.paused, true); await stored();
  mode = "limit"; assert.equal((await P.fetchCloudCard("asha-sweets")).site.paused, true);
  mode = "ok"; row = { ...row, active: false }; assert.equal(await P.fetchCloudCard("asha-sweets"), null); await stored();
  mode = "limit"; assert.equal(await P.fetchCloudCard("asha-sweets"), null); assert.equal(await P.cardUnknown("asha-sweets"), true);
  mode = "ok"; row = { ...row, active: true, site_paused: false };
});

test("a customer's own address: their website in an outage too, never Shubhora's home page; a refusal is not remembered as 'nobody's'", async () => {
  const { proxy } = await jiti.import("../proxy.ts");
  const { NextRequest } = await jiti.import("next/server");
  const visit = async (host, p = "/") => { const r = await proxy(new NextRequest(`https://${host}${p}`, { headers: { host } })); return { status: r.status, to: r.headers.get("x-middleware-rewrite")?.replace(/^https?:\/\/[^/]+/, "") ?? null, next: r.headers.get("x-middleware-next") }; };
  mode = "limit";
  assert.deepEqual(await visit("ashasweets.in"), { status: 503, to: null, next: null });
  assert.deepEqual(await visit("ashasweets.in"), { status: 503, to: null, next: null });
  mode = "ok";
  assert.equal((await visit("ashasweets.in")).to, "/c/asha-sweets", "asked again at once, not after a minute");
  assert.equal((await visit("asha.partner.in")).to, "/c/asha-sweets");
  assert.equal((await visit("strange.example")).next, "1"); await new Promise((r) => setTimeout(r, 50));
  // a new process (after a restart) in the middle of an outage
  mode = "gone";
  const later = createJiti(import.meta.url, { moduleCache: false, fsCache: false, alias: { "@": new URL("../", import.meta.url).pathname } });
  const second = await later.import("../proxy.ts");
  const see = async (host) => { const r = await second.proxy(new NextRequest(`https://${host}/products`, { headers: { host } })); return r.headers.get("x-middleware-rewrite")?.replace(/^https?:\/\/[^/]+/, "") ?? r.status; };
  assert.equal(await see("ashasweets.in"), "/c/asha-sweets/products");
  assert.equal(await see("asha.partner.in"), "/c/asha-sweets/products");
  assert.equal(await see("strange.example"), 503);
  // our own addresses never ask
  const n = asked.length; assert.equal((await visit("shubhora.com")).next, "1"); assert.equal(asked.length, n);
  mode = "ok";
});
