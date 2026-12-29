// Run: node --test src/lib/books-checklist.test.mjs
// The CA's questions for the shop (src/lib/books-checklist.ts): well formed, the GST ones only with GST, what counts as open, the sheet.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./books-checklist.ts");

test("every question has a key of its own, both languages, a usual answer and what to write otherwise", () => {
  const keys = C.CHECKS.map((c) => c.k);
  assert.equal(new Set(keys).size, keys.length);
  for (const c of C.CHECKS) { assert.ok(c.say.en && c.say.hi && c.more.en && c.more.hi, c.k); assert.ok(["yes", "no"].includes(c.calm), c.k); }
  assert.equal(C.checksFor(true).length, C.CHECKS.length);
  assert.equal(C.checksFor(false).length, C.CHECKS.length - 2);
  assert.ok(!C.checksFor(false).some((c) => c.gst));
  assert.equal(C.checkOf("cash").calm, "yes"); assert.equal(C.checkOf("nope"), null);
});

test("open: unanswered, or the unusual answer without a word; the usual answer closes it, the unusual one with words too", () => {
  const at = "2026-12-29T10:00:00Z";
  const answers = { cash: { a: "yes", text: "", by: "Ramesh", ca: false, at }, personal: { a: "yes", text: "", by: "Ramesh", ca: false, at }, loans: { a: "yes", text: "Father ₹2 lakh, by bank, no interest", by: "Ramesh", ca: false, at }, stock: { a: "", text: "", by: "", ca: false, at } };
  const open = C.openChecks(answers, false).map((c) => c.k);
  assert.ok(!open.includes("cash"), "usual answer");
  assert.ok(open.includes("personal"), "unusual answer, no words");
  assert.ok(!open.includes("loans"), "unusual answer with words");
  assert.ok(open.includes("stock") && open.includes("bank"));
  assert.ok(!open.includes("gstmatch"), "no GST, no GST question");
  assert.equal(C.openChecks({}, true).length, C.CHECKS.length);
  assert.equal(C.cleanChoice("yes"), "yes"); assert.equal(C.cleanChoice("maybe"), ""); assert.equal(C.cleanWords("  a \n b  "), "a b"); assert.equal(C.cleanWords("x".repeat(700)).length, 600);
});

test("the sheet names every question with its answer, words, who and the day", () => {
  const rows = C.checkRows({ cash: { a: "no", text: "₹1,200 short", by: "Ramesh", ca: false, at: "2026-12-29T10:00:00Z" } }, false, false);
  assert.equal(rows.length, C.CHECKS.length - 2);
  assert.deepEqual(rows[0], [C.CHECKS[0].say.en, "No", "₹1,200 short", "Ramesh", "2026-12-29"]);
  assert.deepEqual(rows[1].slice(1), ["— not answered", "", "", ""]);
  assert.equal(C.checkRows({}, true, true)[0][1], "— जवाब नहीं");
});
