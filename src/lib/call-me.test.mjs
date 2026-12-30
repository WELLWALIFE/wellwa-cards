import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url);
const { callMeFields } = await jiti.import("./call-me.ts");

test("a number that can be dialled is kept as +91 and ten digits, however it was typed", () => {
  for (const p of ["8708275430", "+91 87082 75430", "08708275430", "918708275430"]) assert.equal(callMeFields({ phone: p })?.phone, "+918708275430");
});
test("no number, a short one or a landline-looking one is refused", () => {
  for (const p of ["", "12345", "1234567890", "87082754301"]) assert.equal(callMeFields({ phone: p }), null);
  assert.equal(callMeFields(null), null);
});
test("the screen is the path only: nothing after a ?, nothing that is not a path", () => {
  assert.equal(callMeFields({ phone: "8708275430", screen: "/poster/crm?q=9812217888" })?.screen, "/poster/crm");
  assert.equal(callMeFields({ phone: "8708275430", screen: "https://x.y/z" })?.screen, "");
  assert.equal(callMeFields({ phone: "8708275430", note: "x".repeat(900) })?.note.length, 500);
});
