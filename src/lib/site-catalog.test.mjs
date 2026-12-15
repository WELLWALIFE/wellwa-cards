// Run: node --test src/lib/site-catalog.test.mjs
// The Products / Services section's stored settings (lib/site-catalog.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { cleanCatalog, catalogOf, CATALOG_LIMITS } = await jiti.import("./site-catalog.ts");

test("nothing stored, or rubbish: no setting at all (the section as before)", () => {
  for (const v of [undefined, null, "", 3, [], {}, { kicker: "   ", line: 7 }, { other: "x" }]) assert.equal(cleanCatalog(v), null);
  assert.equal(catalogOf({}), null);
  assert.equal(catalogOf({ site: { enabled: true } }), null);
});
test("words are trimmed, spaces joined and capped; unknown fields are dropped", () => {
  assert.deepEqual(cleanCatalog({ kicker: "  Our   range ", line: " Hand-picked,  every week. ", evil: 1 }), { kicker: "Our range", line: "Hand-picked, every week." });
  assert.equal(cleanCatalog({ kicker: "k".repeat(90) }).kicker.length, CATALOG_LIMITS.kicker);
  assert.equal(cleanCatalog({ line: "l".repeat(900) }).line.length, CATALOG_LIMITS.line);
  assert.deepEqual(cleanCatalog({ line: "Only a line" }), { line: "Only a line" });
});
test("read from the card", () => {
  assert.deepEqual(catalogOf({ site: { enabled: true, catalog: { kicker: "Menu" } } }), { kicker: "Menu" });
});
