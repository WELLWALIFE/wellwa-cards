// Run: node --test src/lib/home-remind.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { orderReminders, shownReminders } = await jiti.import("./home-remind.ts");
const r = (key, tone) => ({ key, tone });
const keys = (l) => l.map((x) => x.key).join("");

test("broken first, then to do, then the rest; the order inside each stays", () => {
  assert.equal(keys(orderReminders([r("a", "plain"), r("b", "amber"), r("c", "red"), r("d", "amber"), r("e", "red")])), "cebda");
});

test("three lines, the rest behind See all", () => {
  const list = [r("a", "plain"), r("b", "plain"), r("c", "amber"), r("d", "plain"), r("e", "plain")];
  assert.deepEqual([keys(shownReminders(list, false).rows), shownReminders(list, false).more], ["cab", 2]);
  assert.deepEqual([keys(shownReminders(list, true).rows), shownReminders(list, true).more], ["cabde", 0]);
});

test("one line alone is never behind a button, and nothing broken is hidden", () => {
  const four = [r("a", "plain"), r("b", "plain"), r("c", "plain"), r("d", "plain")];
  assert.deepEqual([shownReminders(four, false).rows.length, shownReminders(four, false).more], [4, 0]);
  const reds = ["a", "b", "c", "d", "e"].map((k) => r(k, "red"));
  const out = shownReminders([...reds, r("x", "plain"), r("y", "plain")], false);
  assert.deepEqual([keys(out.rows), out.more], ["abcde", 2]);
  assert.deepEqual(shownReminders([], false), { rows: [], more: 0 });
});
