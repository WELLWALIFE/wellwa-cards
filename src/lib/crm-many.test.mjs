// node --test src/lib/crm-many.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const M = await jiti.import("./crm-many.ts");
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("ids of a request: only real ids, each once, at most 200, the rest counted", () => {
  assert.deepEqual(M.pickIds([id(1), "x", 5, id(1), id(2)]), { ids: [id(1), id(2)], over: 0 });
  assert.deepEqual(M.pickIds("no"), { ids: [], over: 0 });
  const many = Array.from({ length: 205 }, (_, i) => id(i));
  const p = M.pickIds(many);
  assert.equal(p.ids.length, 200); assert.equal(p.over, 5);
  assert.deepEqual(M.pieces([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(M.pieces([]), []);
});

test("before a message to many: who gets it, who is left out and why", () => {
  const rows = [
    { id: id(1), phone: "+919876543210", name: "Ramesh Sharma", tags: [], opted_out: false },
    { id: id(2), phone: "+919876543211", name: "Sita", tags: [], opted_out: true },
    { id: id(3), phone: "+919876543212", name: "Mohan", tags: ["not-interested"] },
    { id: id(4), phone: "lid:abc", name: "Hidden" },
    { id: id(9), phone: "+919876543219", name: "Not chosen" },
  ];
  const c = M.sendCount([id(1), id(2), id(3), id(4), id(5)], rows);
  assert.deepEqual(c, { chosen: 5, send: 1, saidNo: 2, noNumber: 1, notFound: 1, over: 0, firstName: "Ramesh" });
  assert.equal(c.send + c.saidNo + c.noNumber + c.notFound + c.over, c.chosen);
  assert.deepEqual(M.sendCount([], rows), { chosen: 0, send: 0, saidNo: 0, noNumber: 0, notFound: 0, over: 0, firstName: "" });
  const big = M.sendCount(Array.from({ length: 203 }, (_, i) => id(i)), [], 200);
  assert.equal(big.over, 3); assert.equal(big.notFound, 200); assert.equal(big.chosen, 203);
});

test("a number a message can go to", () => {
  assert.equal(M.sendable("98765 43210"), true);
  assert.equal(M.sendable("+919876543210"), true);
  assert.equal(M.sendable("12345"), false);
  assert.equal(M.sendable(null), false);
});

test("the message as the customer reads it, the same way the real send fills it", () => {
  assert.equal(M.fillMany("Hi {name} ji, offer!", "Ramesh Sharma"), "Hi Ramesh ji, offer!");
  assert.equal(M.fillMany("Hi {name} ji, offer!", ""), "Hi, offer!");
  assert.equal(M.fillMany("  Namaste  ", "A"), "Namaste");
});

test("a source given by hand is short, lower case and plain", () => {
  assert.equal(M.cleanSource("  Walk-In "), "walk-in");
  assert.equal(M.cleanSource("Phone <b>call</b>"), "phone b call /b");
  assert.equal(M.cleanSource("दुकान पर"), "दुकान पर");
  assert.equal(M.cleanSource(5), "");
  assert.equal(M.cleanSource("x".repeat(60)).length, 40);
});
