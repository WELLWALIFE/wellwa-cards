// Run: node --test src/lib/app-path.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { appPath } = await jiti.import("./app-path.ts");

test("old screens open today's screens", () => {
  assert.equal(appPath("/leads"), "/poster/crm");
  assert.equal(appPath("/leads?id=7"), "/poster/crm");
  assert.equal(appPath("/dashboard"), "/poster");
  assert.equal(appPath("/dashboard/"), "/poster");
  assert.equal(appPath("/settings"), "/poster/plan");
  assert.equal(appPath("/whatsapp"), "/poster/crm");
});
test("today's screens stay as they are, with their query", () => {
  for (const p of ["/poster/manager", "/poster/crm?lead=abc", "/poster/crm?tag=order", "/admin", "/poster/plan", "/c/someone", "/poster/manager?ring=1#top"]) assert.equal(appPath(p), p);
  assert.equal(appPath("/leadsmore"), "/leadsmore", "only the whole old path is mapped");
});
test("nothing, or an address outside the site, opens Home", () => {
  for (const p of [undefined, null, "", "  ", "/", "https://evil.example/x", "//evil.example", "poster", "/\\evil"]) assert.equal(appPath(p), "/poster", String(p));
});
