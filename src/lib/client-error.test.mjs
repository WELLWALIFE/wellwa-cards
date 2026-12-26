// Run: node --test src/lib/client-error.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./client-error.ts");

test("the fault as sent: name and message on one line, the digest, the path without its query", () => {
  const e = Object.assign(new TypeError("x is\nundefined"), { digest: "123abc" });
  const f = C.faultOf(e, "/poster/crm?token=secret#top");
  assert.match(f.message, /^TypeError: x is undefined/); assert.ok(!f.message.includes("\n"));
  assert.equal(f.digest, "123abc"); assert.equal(f.path, "/poster/crm");
  assert.equal(C.faultOf(null, "/").message, "unknown error");
  assert.equal(C.faultOf("plain words", "/a").message, "plain words");
  assert.ok(C.faultOf(new Error("y".repeat(5000)), "/a").message.length <= 600);
  assert.ok(JSON.stringify(C.faultOf(new Error("y".repeat(5000)), `/${"p".repeat(900)}`)).length < 2000);
});

test("what the server keeps: short, one line, no query; junk and empty bodies give nothing", () => {
  assert.deepEqual(C.readFault(JSON.stringify({ message: "boom\n[client-error] fake line", digest: "d1", path: "/poster/x?a=1", extra: "no" })), { message: "boom [client-error] fake line", digest: "d1", path: "/poster/x" });
  assert.equal(C.readFault(""), null); assert.equal(C.readFault("   "), null); assert.equal(C.readFault("{}"), null); assert.equal(C.readFault("[1,2]")?.message, "[1,2]");
  assert.equal(C.readFault("not json at all").message, "not json at all");
  assert.ok(C.readFault(JSON.stringify({ message: "m".repeat(5000) }).slice(0, 2000)).message.length <= 600);   // cut short = kept as words
  assert.equal(C.readFault(JSON.stringify({ message: 42, path: null })).message, "42");
});

test("Home: the app from the app's screens, the site's first page from a public page", () => {
  for (const p of ["/poster", "/poster/crm", "/dashboard", "/pay/x", "/settings"]) assert.equal(C.homeFor(p), "/poster", p);
  for (const p of ["/", "/c/someone", "/blog/a", "/posters", "/pricing", ""]) assert.equal(C.homeFor(p), "/", p);
});

test("a fault only a fresh page cures", () => {
  assert.equal(C.needsReload(Object.assign(new Error("Loading chunk 12 failed."), { name: "ChunkLoadError" })), true);
  assert.equal(C.needsReload(new TypeError("Failed to fetch dynamically imported module: /x.js")), true);
  assert.equal(C.needsReload(new TypeError("x is undefined")), false); assert.equal(C.needsReload(null), false);
});
