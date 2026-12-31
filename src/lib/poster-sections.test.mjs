// Run: node --test src/lib/poster-sections.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { appPath, sectionNow, SECTION_NOW } = await jiti.import("./poster-sections.ts");
const page = (p) => new URL(`../app${p}/page.tsx`, import.meta.url);

test("every old section opens a page that exists", () => {
  for (const [k, to] of Object.entries(SECTION_NOW)) assert.ok(fs.existsSync(page(to.split("?")[0])), `${k} → ${to}`);
  assert.ok(!Object.values(SECTION_NOW).some((to) => to.startsWith("/poster/d/")), "no old screen is left as a target");
});

test("an old section, an unknown one, and names from Object.prototype", () => {
  assert.equal(sectionNow("leads"), "/poster/crm");
  assert.equal(sectionNow("overview"), "/poster");
  assert.equal(sectionNow("nothing"), "/poster");
  assert.equal(sectionNow("constructor"), "/poster");
});

test("links inside the old dashboard pages", () => {
  assert.equal(appPath("/dashboard"), "/poster");
  assert.equal(appPath("/settings"), "/poster/plan");
  assert.equal(appPath("/whatsapp"), "/poster/leads?tab=wa");
  assert.equal(appPath("/cards"), "/poster/site");
  assert.equal(appPath("/cards/abc-1"), "/poster/d/editor?id=abc-1", "a card still opens its editor");
  assert.equal(appPath("/poster/crm"), null);
  assert.equal(appPath("https://example.com/leads"), null);
});
