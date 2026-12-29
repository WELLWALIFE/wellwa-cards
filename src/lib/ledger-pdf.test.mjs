// The customer's account statement as a sheet (lib/ledger-pdf.ts). Run: node --test src/lib/ledger-pdf.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const [L, P] = await Promise.all([jiti.import("./ledger.ts"), jiti.import("./ledger-pdf.ts")]);
const bills = [
  { kind: "sale", status: "open", code: "MB/2026-27/12", total_paise: 250000, payments: [{ mode: "cash", paise: 100000, at: "2026-12-01T06:00:00Z" }], created_at: "2026-12-01T05:00:00Z" },
  { kind: "sale", status: "paid", code: "MB/2026-27/19", total_paise: 49950, payments: [{ mode: "upi", paise: 49950, ref: "UPI 1234", at: "2026-12-10T06:00:00Z" }], created_at: "2026-12-10T05:00:00Z" },
];

test("the sheet names the shop and the customer, every entry with its running balance, the totals and what is due", () => {
  const l = L.ledgerOf(bills), h = P.ledgerHtml(l, { name: "Asha <Verma>", phone: "+919876543210" }, { name: "TEST Kirana & Sons", address: "Main Road", phone: "9000000000", gstin: "08ABCDE1234F1Z5" }, "2026-12-29");
  assert.match(h, /<h1>TEST Kirana &amp; Sons<\/h1>/); assert.match(h, /GSTIN 08ABCDE1234F1Z5/); assert.match(h, /<h2>Asha &lt;Verma&gt; <span class="muted">· 9876543210<\/span><\/h2>/);
  assert.match(h, /As on<\/div>.*29 Dec 2026|As on 29 Dec 2026/s);
  assert.match(h, /<td>1 Dec 2026<\/td><td>MB\/2026-27\/12<\/td><td class="n">₹2,500<\/td><td class="n"><\/td><td class="n b">₹2,500<\/td>/);
  assert.match(h, /<td class="n"><\/td><td class="n">₹1,000<\/td><td class="n b">₹1,500<\/td>/); assert.match(h, /UPI · UPI 1234/);
  assert.match(h, /<td class="n">₹499\.50<\/td>/, "paise are shown when there are any");
  assert.match(h, /<tfoot><tr><td colspan="2">Total<\/td><td class="n">₹2,999\.50<\/td><td class="n">₹1,499\.50<\/td><td class="n">₹1,500<\/td>/);
  assert.match(h, /<p class="due">Balance to pay: <b>₹1,500<\/b><\/p>/);
  assert.equal((h.match(/<tr>/g) ?? []).length, 1 + 4 + 1);
});

test("in Hindi, and a settled account", () => {
  const l = L.ledgerOf([bills[1]]), h = P.ledgerHtml(l, { name: "", phone: "+919876543210" }, { name: "TEST Kirana" }, "2026-12-29", true);
  assert.match(h, /<html lang="hi">/); assert.match(h, /खाते का विवरण/); assert.match(h, /<h2>ग्राहक /); assert.match(h, /<p class="ok">कुछ बाक़ी नहीं — धन्यवाद।<\/p>/); assert.ok(!h.includes("GSTIN"));
  assert.equal(P.statementCaption(l, { name: "Asha", phone: "+919876543210" }, "TEST Kirana"), "🙏 Asha जी, TEST Kirana में आपके खाते का विवरण (PDF)। कुल बिल ₹500 · जमा ₹500 · कुछ बाक़ी नहीं ✅");
  assert.match(P.statementCaption(L.ledgerOf(bills), { name: "Asha", phone: "" }, "TEST Kirana", false), /\*balance ₹1,500\*$/);
  assert.equal(P.statementFileName("+919876543210", "2026-12-29"), "statement_9876543210_2026-12-29.pdf");
});
