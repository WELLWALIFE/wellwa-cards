// Part D of the final review, the shop screens: the rules of the folds, and that the pages keep what the owner asked for.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
const here = path.dirname(fileURLToPath(import.meta.url));
const jiti = createJiti(import.meta.url);
const E = await jiti.import("./shop-easy.ts");
const read = (...p) => fs.readFileSync(path.join(here, "..", ...p), "utf8");
const ITEM = { id: "", kind: "accessory", brand: "", variant: "", price2: "", cost: "", low: "", barcode: "", warranty: "", mrp: "", hsn: "", fits: "", trackBatch: false };

test("a fold: the person's tap wins, else the screen decides", () => {
  assert.equal(E.foldOpen(null, false), false); assert.equal(E.foldOpen(null, true), true);
  assert.equal(E.foldOpen(false, true), false); assert.equal(E.foldOpen(true, false), true);
});

test("item form: More is closed for a new item, open for a phone and for a saved item with a filled box", () => {
  assert.equal(E.itemMoreAuto(ITEM), false);
  assert.equal(E.itemMoreAuto({ ...ITEM, kind: "phone" }), true);
  assert.equal(E.itemMoreAuto({ ...ITEM, id: "x" }), false);
  for (const k of ["brand", "variant", "price2", "cost", "low", "barcode", "warranty", "mrp", "hsn", "fits"]) assert.equal(E.itemMoreAuto({ ...ITEM, id: "x", [k]: "1" }), true, k);
  assert.equal(E.itemMoreAuto({ ...ITEM, id: "x", trackBatch: true }), true);
  assert.equal(E.itemMoreFilled({ ...ITEM, brand: "   " }), false);
  // a new item being typed does not open by what is typed (the boxes are only reachable when it is open)
  assert.equal(E.itemMoreAuto({ ...ITEM, brand: "boAt" }), false);
});

test("bill: More opens when the GSTIN, state, a date or the note is there", () => {
  const none = { gstin: "", state: "", due: "", day: "" };
  assert.equal(E.billMoreFilled(none, ""), false); assert.equal(E.billMoreFilled(none, "  "), false);
  assert.equal(E.billMoreFilled(none, "deliver by 5"), true);
  for (const k of Object.keys(none)) assert.equal(E.billMoreFilled({ ...none, [k]: "x" }, ""), true, k);
});

test("books: closed for the owner on cash, bank and dues; open for the CA and on a CA page", () => {
  for (const at of E.BOOKS_OWN) { assert.equal(E.caFoldAuto(false, at), false, at); assert.equal(E.caFoldAuto(true, at), true, at); }
  for (const at of ["reports", "tds", "year", "company", "ca", "setup"]) assert.equal(E.caFoldAuto(false, at), true, at);
});

test("the pages: four groups on the bills home, the folds, no browser box", () => {
  const home = read("app", "poster", "mobile", "page.tsx");
  for (const g of ["sell", "money", "stock", "reports"]) assert.match(home, new RegExp(`data-group="${g}"`), g);
  for (const href of ["bill", "bills", "papers", "recurring", "ledger", "expenses", "items", "purchase", "transfer", "reports", "gst", "books", "repair", "repairs"]) assert.ok(home.includes(`/poster/mobile/${href}\${`), `home lost the tile ${href}`);
  const bill = read("app", "poster", "mobile", "bill", "page.tsx");
  assert.match(bill, /data-fold="bill-more"/);
  // payment and total stand before the customer and the fold; one mobile box
  const at = (s) => { const i = bill.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at('T("Payment", "पेमेंट")') < at('T("Total", "कुल")') && at('T("Total", "कुल")') < at('T("Customer name", "ग्राहक का नाम")') && at('T("Customer name", "ग्राहक का नाम")') < at('data-fold="bill-more"') && at('data-fold="bill-more"') < at("Save &amp; WhatsApp"));
  assert.equal(bill.split("value={cust.phone}").length - 1, 1);
  const items = read("app", "poster", "mobile", "items", "page.tsx");
  assert.match(items, /data-fold="item-more"/); assert.match(items, /data-fold="items-bring"/);
  const books = read("components", "mobile", "books-parts.tsx");
  assert.match(books, /data-fold="ca"/);
  for (const f of [home, bill, items, books, read("app", "poster", "mobile", "books", "page.tsx"), read("components", "mobile", "estimate-answer.tsx")]) assert.ok(!/(^|[^a-zA-Z.])(window\.)?(confirm|alert)\(/m.test(f), "a browser box is left");
});
