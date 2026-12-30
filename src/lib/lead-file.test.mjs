// node --test src/lib/lead-file.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const L = await jiti.import("./lead-file.ts");

test("an Excel sheet becomes the text of the import box: a mobile typed as a number stays whole, empty rows go", () => {
  const t = L.sheetToText([{ name: "Empty", rows: [["", ""]] }, { name: "List", rows: [["Name", "Mobile", "City"], ["", "", ""], ["Ramesh\tji", 9876543210, "Jai\npur"]] }]);
  assert.equal(t, "Name\tMobile\tCity\nRamesh ji\t9876543210\tJai pur");
  assert.equal(L.sheetToText([]), "");
});
