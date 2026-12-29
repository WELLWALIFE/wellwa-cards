// Run: node --test src/lib/jingle.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname.replace(/\/$/, "") } });
const J = await jiti.import("./jingle.ts");
const { makeJingle } = await jiti.import("./jingle-server.ts");
const L = await jiti.import("./credit-ledger.ts");
const C = await jiti.import("./create-list.ts");

test("the price: a paid step cheaper than the cheapest reel, said on the Create screen and read right in the ledger", async () => {
  const { CREDIT_PRICES } = await jiti.import("./media/banner.ts").catch(() => ({ CREDIT_PRICES: { reel_basic: 25 } }));
  assert.ok(J.JINGLE_CREDITS > 0 && J.JINGLE_CREDITS < CREDIT_PRICES.reel_basic, `${J.JINGLE_CREDITS} < reel_basic`);
  assert.equal(C.MAKES.find((m) => m.key === "jingle").costEn, `${J.JINGLE_CREDITS} credits`);
  assert.equal(C.MAKES.find((m) => m.key === "stickers").costEn, "free");
  assert.equal(L.ledgerLine("jingle").en, "Brand jingle"); assert.equal(L.ledgerLine("jingle-refund").back, true);
  for (const p of ["/poster/jingle", "/poster/stickers"]) assert.ok(fs.existsSync(new URL(`../app${p}/page.tsx`, import.meta.url)), p);
});

test("two lines, each short enough to sing; one sentence is split; rubbish is refused", () => {
  assert.deepEqual(J.cleanJingleText(["  Sharma Sweets — मिठास का नाम ", "आज ही आइए!", "a third line"]), ["Sharma Sweets — मिठास का नाम", "आज ही आइए!"]);
  assert.deepEqual(J.cleanJingleText("Sharma Sweets, Jaipur ki shaan, aaj hi aaiye"), ["Sharma Sweets", "Jaipur ki shaan, aaj hi aaiye"]);
  assert.deepEqual(J.cleanJingleText("one two three four"), ["one two", "three four"]);
  assert.equal(J.cleanJingleText(""), null); assert.equal(J.cleanJingleText(["hi"]), null); assert.equal(J.cleanJingleText(null), null);
  assert.ok(J.cleanJingleText(["x".repeat(100), "y".repeat(100)]).every((l) => l.length === J.LINE_MAX));
  assert.deepEqual(J.parseJingle('["A line", "B line"]'), ["A line", "B line"]); assert.equal(J.parseJingle("nothing"), null);
  const hi = J.fallbackJingle({ name: "Sharma Sweets", category: "मिठाई", city: "Jaipur", lang: "hi" }), en = J.fallbackJingle({ name: "", category: "", city: "", lang: "en" });
  assert.equal(hi.length, 2); assert.match(hi[0], /Sharma Sweets.*मिठाई/); assert.match(hi[1], /Jaipur/); assert.match(en[0], /Our shop/);
  assert.match(J.jinglePrompt({ name: "Sharma Sweets", category: "Sweets", city: "Jaipur", lang: "hi", tagline: "मिठास", usps: ["pure ghee"] }), /Sharma Sweets.*मिठास.*pure ghee.*exactly 2 strings/s);
  assert.equal(J.jingleKey("u1", "j1"), "poster/u1/jingle-j1.mp3"); assert.ok(J.MUSIC_KEY.test("calm-ambient") && J.MUSIC_KEY.test("") && !J.MUSIC_KEY.test("../x"));
});

const order = { ownerId: "u1", lines: ["a line", "b line"], voice: "el-anika", lang: "hi", music: "calm-ambient", title: "T jingle" };
function deps(over = {}) {
  const calls = { spend: [], refund: [], insert: [], upload: [] };
  const d = {
    newId: () => "job-1",
    spend: async (u, n, ref) => { calls.spend.push([u, n, ref]); return ""; },
    refund: async (u, n, ref) => { calls.refund.push([u, n, ref]); },
    ffmpeg: async () => "/usr/bin/ffmpeg",
    render: async () => ({ bytes: new Uint8Array(5000), seconds: 14, by: "eleven" }),
    upload: async (k, b) => { calls.upload.push([k, b.length]); return `https://x/${k}`; },
    insertJob: async (row) => { calls.insert.push(row); return ""; },
    ...over,
  };
  return { d, calls };
}
test("credits move once: charged before the work, never refunded on success, the row is 'done' with the sound's address", async () => {
  const { d, calls } = deps();
  const r = await makeJingle(order, d);
  assert.deepEqual(r, { ok: true, id: "job-1", url: "https://x/poster/u1/jingle-job-1.mp3", seconds: 14, cost: J.JINGLE_CREDITS, by: "eleven" });
  assert.deepEqual(calls.spend, [["u1", J.JINGLE_CREDITS, "job-1"]]); assert.equal(calls.refund.length, 0);
  assert.equal(calls.insert.length, 1); assert.equal(calls.insert[0].status, "done"); assert.equal(calls.insert[0].kind, "jingle"); assert.equal(calls.insert[0].output_url, r.url); assert.equal(calls.insert[0].cost, J.JINGLE_CREDITS);
  assert.deepEqual(calls.insert[0].input.lines, order.lines); assert.equal(calls.upload[0][1], 5000);
});
test("a short balance is 402 and nothing else happens; a render or upload failure refunds exactly once", async () => {
  const a = deps({ spend: async () => "short" }); const ra = await makeJingle(order, a.d);
  assert.equal(ra.ok, false); assert.equal(ra.status, 402); assert.match(ra.error, new RegExp(`${J.JINGLE_CREDITS} needed`)); assert.equal(a.calls.insert.length, 0); assert.equal(a.calls.refund.length, 0);
  const b = deps({ render: async () => { throw new Error("ffmpeg died"); } }); const rb = await makeJingle(order, b.d);
  assert.equal(rb.ok, false); assert.equal(rb.status, 502); assert.match(rb.error, /credits have been returned/); assert.deepEqual(b.calls.refund, [["u1", J.JINGLE_CREDITS, "job-1"]]); assert.equal(b.calls.insert.length, 0);
  const c = deps({ upload: async () => "" }); const rc = await makeJingle(order, c.d);
  assert.equal(rc.status, 502); assert.equal(c.calls.refund.length, 1);
  const e = deps({ spend: async () => "boom" }); assert.equal((await makeJingle(order, e.d)).status, 500);
});
test("no ffmpeg on the app's machine: a queued row waits for the worker; no row possible (migration not run) → refund, 503", async () => {
  const a = deps({ ffmpeg: async () => "" }); const ra = await makeJingle(order, a.d);
  assert.deepEqual(ra, { ok: true, id: "job-1", url: "", waiting: true, cost: J.JINGLE_CREDITS });
  assert.equal(a.calls.insert[0].status, "queued"); assert.match(a.calls.insert[0].progress.text, /worker/i); assert.equal(a.calls.refund.length, 0); assert.equal(a.calls.upload.length, 0);
  const b = deps({ ffmpeg: async () => "", insertJob: async () => 'violates check constraint "media_jobs_kind_check"' }); const rb = await makeJingle(order, b.d);
  assert.equal(rb.ok, false); assert.equal(rb.status, 503); assert.deepEqual(b.calls.refund, [["u1", J.JINGLE_CREDITS, "job-1"]]);
  // a done row refused (same cause) still hands over the sound: the file exists in storage
  const c = deps({ insertJob: async () => "constraint" }); const rc = await makeJingle(order, c.d); assert.equal(rc.ok, true); assert.ok(rc.url); assert.equal(c.calls.refund.length, 0);
});
test("a refund that itself fails is not a crash", async () => {
  const { d } = deps({ render: async () => { throw new Error("x"); }, refund: async () => { throw new Error("db down"); } });
  const r = await makeJingle(order, d); assert.equal(r.status, 502);
});
