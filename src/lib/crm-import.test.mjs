// node --test src/lib/crm-import.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const I = await jiti.import("./crm-import.ts");
const read = (text, pick) => { const t = I.splitTable(text), g = I.guessColumns(t); return { g, rows: I.rowsFrom(t, pick ? I.withChoice(g.map, pick) : g.map, g.hasHeader) }; };

test("the documented paste (name, phone, city, tags, note) reads as before", () => {
  const { g, rows } = read("Rajesh Kumar\t9876543210\tDelhi\tAura Plus;Demo\tWants demo");
  assert.deepEqual(g.map, { name: 0, phone: 1, city: 2, tags: 3, note: 4 });
  assert.equal(g.hasHeader, false);
  assert.equal(g.sure, false);   // five columns without headings: the sheet shows the chooser
  assert.deepEqual(rows, [{ name: "Rajesh Kumar", phone: "9876543210", city: "Delhi", tags: ["Aura Plus", "Demo"], note: "Wants demo" }]);
});

test("a header row is believed, in any order, and then nothing is asked", () => {
  const { g, rows } = read("Mobile No,Remark,Customer Name\n9876543210,\"Wants AC, soon\",Sita\n9876543211,,Gita");
  assert.equal(g.hasHeader, true); assert.equal(g.sure, true);
  assert.deepEqual(g.map, { name: 2, phone: 0, city: -1, tags: -1, note: 1 });
  assert.deepEqual(rows[0], { name: "Sita", phone: "9876543210", city: "", tags: [], note: "Wants AC, soon" });
  assert.equal(rows.length, 2);
});

test("without a header the mobile is the column that holds mobile numbers", () => {
  const { g, rows } = read("9876543210\tRamesh\n9876543211\tSuresh");
  assert.equal(g.map.phone, 0); assert.equal(g.map.name, 1); assert.equal(g.sure, true);
  assert.deepEqual(rows.map((r) => r.name), ["Ramesh", "Suresh"]);
});

test("only numbers: each becomes a customer without a name", () => {
  const { g, rows } = read("9876543210\n98765 43211");
  assert.equal(g.sure, true); assert.equal(g.map.name, -1);
  assert.deepEqual(rows.map((r) => [r.name, r.phone]), [["", "9876543210"], ["", "98765 43211"]]);
});

test("two columns of numbers, or headings nobody knows: not sure, and the person's choice wins", () => {
  const two = read("Ramesh\t9876543210\t9876500000\nSuresh\t9876543211\t9876500001");
  assert.equal(two.g.sure, false);
  const odd = read("A,B,C\nNice man,Ramesh,9876543210", { name: 1, note: 0 });
  assert.equal(odd.g.sure, false);
  assert.deepEqual(odd.rows, [{ name: "Ramesh", phone: "9876543210", city: "", tags: [], note: "Nice man" }]);
});

test("a column chosen for one thing is taken from the others; 'none' is kept", () => {
  assert.deepEqual(I.withChoice({ name: 0, phone: 1, city: 2, tags: 3, note: 4 }, { note: 2, name: -1 }), { name: -1, phone: 1, city: -1, tags: 3, note: 2 });
  assert.deepEqual(I.withChoice({ name: 0, phone: 1, city: -1, tags: -1, note: -1 }, { phone: 0 }), { name: -1, phone: 0, city: -1, tags: -1, note: -1 });
});

test("a row without any mobile number is left out; a number in the wrong cell is still found", () => {
  const { rows } = read("Name,Phone\nRamesh,\nSuresh,call 9876543211\n9876543212,");
  assert.deepEqual(rows.map((r) => [r.name, r.phone]), [["Suresh", "call 9876543211"], ["", "9876543212"]]);
  assert.deepEqual(I.splitTable(""), []);
  assert.deepEqual(I.columnNames([["Name", "Phone"]], 3), ["Name", "Phone", ""]);
});
