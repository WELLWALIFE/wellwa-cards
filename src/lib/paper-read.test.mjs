// Run: node --test src/lib/paper-read.test.mjs
// A paper read by the AI: only checked values are kept.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const P = await jiti.import("./paper-read.ts");
const TODAY = "2026-12-25";

test("what was read is kept, checked", () => {
  let r = P.paperRead({ title: " GST  Registration Certificate ", type: "GST", number: "06ABCDE1234F1Z5", valid_until: "2027-03-31", belongs_to: "Asha Store" }, "scan.jpg", TODAY);
  assert.deepEqual(r, { rec: { title: "GST Registration Certificate", tag: "GST", number: "06ABCDE1234F1Z5", day: "2027-03-31", owner: "Asha Store" }, read: true, status: "ok" });
  r = P.paperRead({ title: "Shop licence", valid_until: "2027-01-10" }, "x.pdf", TODAY);
  assert.equal(r.status, "renew");                                             // ends within 30 days
  assert.equal(P.paperRead({ title: "Old", valid_until: "2025-01-01" }, "x", TODAY).status, "renew");   // already over
});

test("nothing read, junk dates and an Aadhaar number", () => {
  let r = P.paperRead(null, "rent_agreement-2026.PDF", TODAY);
  assert.deepEqual([r.rec.title, r.read, r.status, r.rec.day], ["rent agreement 2026", false, "ok", ""]);
  assert.equal(P.paperRead({}, "", TODAY).rec.title, "Document");
  for (const d of ["2026-02-31", "31/03/2027", "1947-08-15", "2099-01-01", "", 20270331]) assert.equal(P.paperRead({ title: "T", valid_until: d }, "x", TODAY).rec.day, "", String(d));
  assert.equal(P.paperRead({ number: "1234 5678 9012" }, "x", TODAY).rec.number, "XXXX XXXX 9012");
  assert.equal(P.paperRead({ number: "123456789012" }, "x", TODAY).rec.number, "XXXX XXXX 9012");
  assert.equal(P.paperRead({ number: "1234567890123" }, "x", TODAY).rec.number, "1234567890123");       // not an Aadhaar
  assert.equal(P.paperRead({ title: "x".repeat(500), number: ["a"] }, "x", TODAY).rec.title.length, 120);
  assert.equal(P.PAPER_TYPES["application/pdf"], "pdf"); assert.equal(P.PAPER_TYPES["text/html"], undefined);
});
