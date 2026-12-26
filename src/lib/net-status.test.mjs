// Run: node --test src/lib/net-status.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const N = await jiti.import("./net-status.ts");

test("a request the caller stopped is not a network failure", () => {
  const c = new AbortController(); c.abort();
  assert.equal(N.isCallerAbort(new TypeError("Failed to fetch"), c.signal), true);
  assert.equal(N.isCallerAbort(Object.assign(new Error("x"), { name: "AbortError" })), true);
  assert.equal(N.isCallerAbort(new TypeError("Failed to fetch")), false);
  assert.equal(N.isCallerAbort(new TypeError("Failed to fetch"), new AbortController().signal), false);
  assert.equal(N.isCallerAbort(null), false);
});

test("the bar: down when unreachable, 'back online' only after it was down, gone after it was shown", () => {
  assert.equal(N.nextNet("ok", "unreachable"), "down"); assert.equal(N.nextNet("back", "unreachable"), "down"); assert.equal(N.nextNet("down", "unreachable"), "down");
  assert.equal(N.nextNet("down", "reached"), "back"); assert.equal(N.nextNet("ok", "reached"), "ok"); assert.equal(N.nextNet("back", "reached"), "back");
  assert.equal(N.nextNet("back", "shown"), "ok"); assert.equal(N.nextNet("down", "shown"), "down"); assert.equal(N.nextNet("ok", "shown"), "ok");
});

test("asking again: quick at first, never faster than 4 seconds, 15 seconds in the long run", () => {
  assert.equal(N.probeDelay(0), 4000); assert.equal(N.probeDelay(5), 8000); assert.equal(N.probeDelay(50), 15000);
  for (let i = 0; i < 100; i += 1) assert.ok(N.probeDelay(i) >= 4000 && N.probeDelay(i) <= 15000);
});

test("only the two billing screens with their own strip keep the shell's bar away", () => {
  for (const p of ["/poster/mobile", "/poster/mobile/", "/poster/mobile/bill"]) assert.equal(N.ownOfflineStrip(p), true, p);
  for (const p of ["/poster", "/poster/mobile/bills", "/poster/mobile/bill/abc", "/poster/mobile/items", "/poster/crm", ""]) assert.equal(N.ownOfflineStrip(p), false, p);
});
