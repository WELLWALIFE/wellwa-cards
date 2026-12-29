// Run: node --test src/lib/wa-template-library.test.mjs
// The ready templates of the official WhatsApp number (src/lib/wa-template-library.ts): every one must pass Meta's shape rules, and the
// picker must give a shop its language with the fitting ones first.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const m = await jiti.import("./wa-template-library.ts");

test("every template has matching variables and examples, a Meta-safe name, short footer and buttons", () => {
  for (const t of m.LIBRARY) assert.equal(m.libraryOk(t), true, t.key);
  assert.equal(new Set(m.LIBRARY.map((t) => t.key)).size, m.LIBRARY.length, "keys are unique");
  for (const k of Object.keys(m.KIND_WORDS)) assert.ok(m.LIBRARY.some((t) => t.kind === k && t.lang === "hi") && m.LIBRARY.some((t) => t.kind === k && t.lang === "en"), `${k} in both languages`);
});
test("payment and booking reminders are UTILITY (cheaper, and not marketing); offers are MARKETING", () => {
  for (const t of m.LIBRARY) assert.equal(t.category, ["payment", "booking"].includes(t.kind) ? "UTILITY" : "MARKETING", t.key);
});
test("libraryFor gives one language, a salon's booking template first, and never drops a template", () => {
  const hi = m.libraryFor("hi", "Beauty salon");
  assert.ok(hi.every((t) => t.lang === "hi"));
  assert.equal(hi[0].kind, "booking");
  assert.equal(hi.length, m.LIBRARY.filter((t) => t.lang === "hi").length);
  assert.notEqual(m.libraryFor("en", "Kirana shop")[0].kind, "booking");
});
test("libraryForm fills the Templates form the way the route reads it", () => {
  const f = m.libraryForm(m.LIBRARY.find((t) => t.key === "offer_sale_en"));
  assert.deepEqual(Object.keys(f).sort(), ["body", "buttons", "category", "examples", "footer", "header_text", "language", "name"]);
  assert.equal(f.examples, "Seema | 20% off on sarees | 15 January");
  assert.equal(f.buttons.length, 2);
});
test("libraryOk refuses a body whose examples are short", () => {
  assert.equal(m.libraryOk({ key: "x", body: "Hi {{1}} {{2}}", vars: ["name"], examples: ["A"], footer: "", buttons: [] }), false);
});
