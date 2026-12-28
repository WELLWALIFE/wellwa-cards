// Run: node --test bridge/fresh.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { kept } from "./fresh.mjs";

const MIN = 60_000;
const world = (o = {}) => { const w = { t: 1_000_000, reads: 0 }; w.k = kept(async () => { w.reads += 1; if (w.fail) throw new Error("away"); if (w.slow) await w.slow; }, { ms: 5 * MIN, now: () => w.t, ...o }); return w; };

test("nothing is read while nobody asks; a message after five minutes reads once", async () => {
  const w = world({ at: 1_000_000 });
  await w.k.fresh(); w.t += 5 * MIN; await w.k.fresh();
  assert.equal(w.reads, 0);
  w.t += 1; await w.k.fresh();
  assert.equal(w.reads, 1);
  w.t += 4 * MIN; await w.k.fresh();
  assert.equal(w.reads, 1);
});

test("two messages at the same moment share one read, and both wait for it", async () => {
  const w = world(); let open; w.slow = new Promise((r) => { open = r; });
  const seen = [], a = w.k.fresh().then(() => seen.push("a")), b = w.k.fresh().then(() => seen.push("b"));
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual([w.reads, seen], [1, []]);
  open(); await Promise.all([a, b]);
  assert.deepEqual([w.reads, seen], [1, ["a", "b"]]);
});

test("a slow database holds a message only for the waiting time, and the read goes on", async () => {
  const w = world({ wait: 20 }); let open; w.slow = new Promise((r) => { open = r; });
  await w.k.fresh();
  assert.equal(w.reads, 1);
  await w.k.fresh();                         // still running: no second read
  assert.equal(w.reads, 1);
  open(); await w.k.refresh();
  await w.k.fresh();
  assert.equal(w.reads, 1);
});

test("a read that fails throws at nobody and is tried again after its time", async () => {
  const w = world(); w.fail = true;
  await w.k.fresh(); await w.k.fresh();
  assert.equal(w.reads, 1);
  w.fail = false; w.t += 5 * MIN + 1; await w.k.fresh();
  assert.equal(w.reads, 2);
});

test("refresh() reads at once, however new the last read is", async () => {
  const w = world({ at: 1_000_000 });
  await w.k.refresh(); await w.k.refresh();
  assert.equal(w.reads, 2);
});

test("fresh() with its own age: newer for one caller, older is good enough for another", async () => {
  const w = world({ at: 1_000_000 }); w.t += 2 * MIN;
  await w.k.fresh(60 * MIN); await w.k.fresh(undefined);
  assert.equal(w.reads, 0);
  await w.k.fresh(MIN);
  assert.equal(w.reads, 1);
});
