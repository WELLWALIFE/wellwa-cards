// Run: node --test src/lib/setup-fill.test.mjs
// What is typed right on the Set-up page, and "Not now", against stand-ins for the database and the app's own API.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
const ME = { id: "00000000-0000-4000-8000-000000000001", token: "t" };
let w;
const fresh = () => { w = { business: { name: "Shop", address: "", about: "" }, facts: {}, crm: {}, api: 200, prefs: true, writes: [] }; };
const say = (status, body) => new Response(body === null ? "" : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), m = init.method ?? "GET", b = init.body ? JSON.parse(init.body) : null;
  if (m !== "GET") w.writes.push(`${m} ${u.pathname}`);
  if (u.pathname === "/api/card/facts") {
    if (w.api !== 200) return say(w.api, { error: "no" });
    if (m === "PATCH") { w.facts = { ...w.facts, ...b.facts }; return say(200, { facts: w.facts }); }
    return say(200, { setup: { ...w.business }, facts: w.facts });
  }
  if (u.pathname.startsWith("/auth/v1/admin/users/")) { if (m === "PUT") { w.business = { ...w.business, ...b.user_metadata.business }; } return say(200, { id: ME.id, user_metadata: { business: w.business } }); }
  if (u.pathname.endsWith("/owner_prefs")) {
    if (!w.prefs) return say(500, { message: "down" });
    if (m === "GET") return say(200, [{ crm: w.crm }]);
    const row = Array.isArray(b) ? b[0] : b; w.crm = row.crm; return say(200, [{ crm: w.crm }]);
  }
  return say(404, { message: `no stand-in for ${m} ${u.pathname}` });
};
const here = (p) => new URL(p, import.meta.url).pathname, jiti = createJiti(import.meta.url, { alias: { "@": here("../"), "server-only": here("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const F = await jiti.import("./setup-fill-server.ts");

test("a detail is kept where the AI Manager keeps it, and what stood there before is told", async () => {
  fresh();
  assert.deepEqual(await F.fillField(ME, "address", " 12  Main Road "), { ok: true, value: "12 Main Road", was: "" });
  assert.equal(w.business.address, "12 Main Road"); assert.equal(w.business.name, "Shop");
  assert.deepEqual(await F.fillField(ME, "upi", "shop@okaxis"), { ok: true, value: "shop@okaxis", was: "" });
  assert.equal(w.facts.upi, "shop@okaxis");
  const n = w.writes.length;
  assert.deepEqual(await F.fillField(ME, "upi", "shop@okaxis"), { ok: true, value: "shop@okaxis", was: "shop@okaxis" });
  assert.equal(w.writes.length, n, "the same thing again writes nothing");
});
test("a wrong value is refused in both languages and nothing is written", async () => {
  fresh();
  for (const [f, v] of [["upi", "98765"], ["map", "my shop"], ["address", "  "]]) {
    const r = await F.fillField(ME, f, v);
    assert.equal(r.ok, false, f); assert.equal(r.status, 400); assert.match(r.error.hi, /[\u0900-\u097F]/); assert.ok(r.error.en && !/[\u0900-\u097F]/.test(r.error.en));
  }
  assert.deepEqual(w.writes, []);
});
test("the bill book: an empty UPI or address is filled, one the shop has written is never touched, and GST is never switched on", async () => {
  fresh(); w.crm = { mobileSetup: { shop: "Shop", upi: "", address: "Old Market", gstOn: false }, other: 1 };
  await F.fillField(ME, "upi", "shop@okaxis"); await F.fillField(ME, "address", "12 Main Road"); await F.fillField(ME, "gstin", "06AAAAA0000A1Z5");
  assert.deepEqual(w.crm, { mobileSetup: { shop: "Shop", upi: "shop@okaxis", address: "Old Market", gstOn: false }, other: 1 });
  fresh(); await F.fillField(ME, "upi", "shop@okaxis"); assert.deepEqual(w.crm, {});       // never saved: the bills read the account by themselves
});
test("no answer, and no profile yet, are told apart; nothing is called saved", async () => {
  fresh(); w.api = 500; assert.equal((await F.fillField(ME, "hours", "10 am to 8 pm")).status, 503);
  fresh(); const was = globalThis.fetch;
  globalThis.fetch = async (u, i = {}) => (i.method === "PATCH" ? say(409, { error: "no profile" }) : was(u, i));
  const r = await F.fillField(ME, "hours", "10 am to 8 pm"); globalThis.fetch = was;
  assert.equal(r.status, 409); assert.match(r.error.en, /name and business first/);
});
test("not now: kept with the account beside everything else, taken up again, and not called kept when it was not", async () => {
  fresh(); w.crm = { other: 1 };
  assert.deepEqual(await F.setSkip(ME.id, ["gst", "ca"], true), ["gst", "ca"]); assert.deepEqual(w.crm, { other: 1, setupSkip: ["gst", "ca"] });
  assert.deepEqual(await F.setSkip(ME.id, ["gst"], false), ["ca"]);
  w.prefs = false; assert.equal(await F.setSkip(ME.id, ["gst"], true), null);
  assert.ok(F.isField("upi")); assert.ok(!F.isField("name")); assert.ok(!F.isField(4));
});
