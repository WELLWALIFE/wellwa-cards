// Barcode label sheets (lib/label-sheet.ts): sizes, a start position on a part-used sheet, the page CSS. Run: node --test src/lib/label-sheet.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const L = await jiti.import("./label-sheet.ts");

test("six sizes, three on a roll; an unknown key is the 50 × 25 roll", () => {
  assert.equal(L.LABEL_SIZES.length, 6); assert.equal(L.LABEL_SIZES.filter((s) => s.roll).length, 3);
  assert.equal(L.labelSize("nothing").key, "r50x25"); assert.equal(L.labelSize("a4x65").cols * L.labelSize("a4x65").rows, 65); assert.equal(L.labelSize("a4x40").cols * L.labelSize("a4x40").rows, 40); assert.equal(L.labelSize("a4x24").cols * L.labelSize("a4x24").rows, 24);
  for (const s of L.LABEL_SIZES) if (!s.roll) assert.ok(s.left + s.cols * s.w + (s.cols - 1) * s.gapX <= 210.5 && s.top + s.rows * s.h + (s.rows - 1) * s.gapY <= 297.5, `${s.key} fits an A4 page`);
});

test("the plan: blanks first on a part-used sheet, none on a roll, every item as often as asked", () => {
  const items = [{ it: "A", n: 2 }, { it: "B", n: 1 }, { it: "C", n: 0 }];
  assert.deepEqual(L.labelPlan(items, L.labelSize("a4x65"), 3), [null, null, null, "A", "A", "B"]);
  assert.deepEqual(L.labelPlan(items, L.labelSize("r50x25"), 3), ["A", "A", "B"], "a roll has no start position");
  assert.equal(L.labelPlan([{ it: "A", n: 9999 }], L.labelSize("a4x24"), 0).length, 500, "at most 500 of one item");
  assert.equal(L.labelPlan([{ it: "A", n: 500 }, { it: "B", n: 500 }], L.labelSize("a4x24"), 0, 600).length, 600, "and a cap for the whole print");
  assert.equal(L.labelPlan([{ it: "A", n: 1 }], L.labelSize("a4x24"), 99).length, 24, "the start position stays on the first sheet");
});

test("the saved choice is cleaned: a bad size, a start position on a roll, the fields", () => {
  assert.deepEqual(L.cleanLabelChoice(null), { size: "r50x25", skip: 0, fields: { price: true, mrp: false, shop: true, code: true } });
  assert.deepEqual(L.cleanLabelChoice({ size: "a4x65", skip: 70, fields: { mrp: true, shop: false } }), { size: "a4x65", skip: 64, fields: { price: true, mrp: true, shop: false, code: true } });
  assert.equal(L.cleanLabelChoice({ size: "r38x25", skip: 5 }).skip, 0);
});

test("the page CSS: a roll is one sticker per page with no margin; a sheet is A4 with a grid and a page break after a full sheet", () => {
  const roll = L.sheetCss(L.labelSize("r50x25")); assert.match(roll, /@page \{ size: 50mm 25mm; margin: 0; \}/); assert.match(roll, /page-break-after: always/); assert.match(roll, /width: 50mm; height: 25mm/);
  const a4 = L.sheetCss(L.labelSize("a4x65")); assert.match(a4, /@page \{ size: A4; margin: 10.7mm 0 0 4.7mm; \}/); assert.match(a4, /grid-template-columns: repeat\(5, 38.1mm\); column-gap: 2.5mm/); assert.match(a4, /nth-child\(65n\) \{ break-after: page; \}/);
  const fit = L.labelFit(L.labelSize("a4x65"), L.LABEL_FIELDS_DEFAULT); assert.equal(fit.shopRoom, false, "a 21 mm sticker has no room for the shop's name"); assert.ok(fit.bar >= 6);
  assert.equal(L.labelFit(L.labelSize("r50x30"), L.LABEL_FIELDS_DEFAULT).shopRoom, true);
});
