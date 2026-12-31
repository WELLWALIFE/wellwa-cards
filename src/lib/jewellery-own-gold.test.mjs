// node --test src/lib/jewellery-own-gold.test.mjs — the customer's own gold on an order: written on the note, read back for the bill.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const O = await jiti.import("./jewellery-own-gold.ts");
const J = await jiti.import("./jewellery.ts");

const a = { metal: "gold", grossMg: 10000, lessMg: 200, touchBp: 9160 };
const b = { metal: "silver", grossMg: 250500, lessMg: 0, touchBp: 8000 };

test("fine weight: (gross − less) × touch, the same as old gold on a bill", () => {
  assert.equal(O.ownFineMg(a), 8977);                                        // 9.800 g × 91.6% = 8.9768 g
  assert.equal(O.ownFineMg(a), J.oldAmounts({ desc: "", metal: "gold", grossMg: 10000, lessMg: 200, touchBp: 9160, rate: 0 }).fineMg);
  assert.equal(O.ownFineMg(b), 200400);
  assert.equal(O.ownFineMg({ ...a, lessMg: 20000 }), 0);
});

test("the sentence on the receipt, and reading it back", () => {
  assert.equal(O.ownGoldLine(a), "Customer's gold received: gold, gross 10.000 g, less 0.200 g, touch 91.60%, fine 8.977 g.");
  const note = O.noteWithOwnGold([a, b], "  Bangle design 4,\n old chain given ");
  assert.equal(note, `${O.ownGoldLine(a)} ${O.ownGoldLine(b)} Bangle design 4, old chain given`);
  assert.deepEqual(O.ownGoldIn(note), [a, b]);
  // The server puts the note on one line and cuts it at 400: the sentences survive that.
  const saved = note.replace(/\s+/g, " ").trim().slice(0, 400);
  assert.deepEqual(O.ownGoldIn(saved), [a, b]);
  assert.deepEqual(O.ownGoldIn("Bangle design 4"), []);
  assert.deepEqual(O.ownGoldIn(null), []);
});

test("a long typed note is cut, never the gold; at most two pieces; a sentence typed by hand is not written twice", () => {
  const long = "x".repeat(600);
  const note = O.noteWithOwnGold([a, b, a], long);
  assert.equal(note.length, 400);
  assert.deepEqual(O.ownGoldIn(note), [a, b]);
  assert.equal(O.noteWithOwnGold([], long).length, 400);
  assert.equal(O.noteWithOwnGold([], "plain"), "plain");
  assert.equal(O.noteWithOwnGold([a], `${O.ownGoldLine(b)} ring`), `${O.ownGoldLine(a)} ring`);
});

test("a sentence changed by hand so that its figures no longer agree is not read", () => {
  const bad = O.ownGoldLine(a).replace("fine 8.977 g", "fine 9.977 g");
  assert.deepEqual(O.ownGoldIn(bad), []);
  assert.deepEqual(O.ownGoldIn(O.ownGoldLine(a).replace("gross 10.000 g", "gross 12.000 g")), []);
});

test("what the app sends is made safe", () => {
  assert.equal(O.cleanOwnGold({ grossMg: 0 }), null);
  assert.equal(O.cleanOwnGold(null), null);
  assert.deepEqual(O.cleanOwnGold({ metal: "evil", grossMg: 5000.4, lessMg: 9000, touchBp: 20000 }), { metal: "gold", grossMg: 5000, lessMg: 5000, touchBp: 10000 });
});
