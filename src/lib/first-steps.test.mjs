// Run: node --test src/lib/first-steps.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const F = await jiti.import("./first-steps.ts");
const NOW = Date.parse("2026-12-25T08:00:00Z");
const NEW = { card: true, paid: true, products: 0, bills: 0, told: 0, social: false, google: false, people: 0, since: "2026-12-24T08:00:00Z" };
const FULL = { ...NEW, products: 3, bills: 1, told: 2, social: true, google: true, people: 1 };
const M = F.NO_MARKS;

test("a new account: seven steps, open, the first one next", () => {
  const v = F.firstView(NEW, false, M, NOW);
  assert.equal(v.total, 7); assert.equal(v.done, 0); assert.equal(v.show, "open"); assert.equal(v.next.key, "whatsapp");
  assert.deepEqual(v.steps.map((s) => s.key), F.FIRST_KEYS);
  for (const s of v.steps) for (const k of ["en", "hi", "whyEn", "whyHi", "goEn", "goHi", "href"]) assert.ok(s[k], `${s.key}.${k}`);
});
test("before the card is made, or while that is not known, nothing shows", () => {
  for (const card of [false, null]) assert.equal(F.firstView({ ...NEW, card }, false, M, NOW, true).show, "none");
});
test("each step ticks itself from the records; the next one moves on", () => {
  assert.equal(F.firstView(NEW, true, M, NOW).next.key, "product");
  const v = F.firstView({ ...NEW, products: 1 }, true, M, NOW);
  assert.equal(v.done, 2); assert.equal(v.next.key, "bill"); assert.ok(v.next.say.hi && v.next.say.en);
});
test("what could not be read is never ticked and never pushed", () => {
  const v = F.firstView({ ...NEW, products: null }, null, M, NOW);
  assert.equal(v.steps[0].done, null); assert.equal(v.steps[1].done, null); assert.equal(v.done, 0); assert.equal(v.next.key, "bill");
  assert.equal(F.firstView({ ...FULL, google: null }, true, { ...M, seen: ["report"] }, NOW).show, "none");
});
test("a free account gets steps that are open to it", () => {
  const v = F.firstView({ ...NEW, paid: false }, false, M, NOW), by = (k) => v.steps.find((s) => s.key === k);
  assert.equal(by("bill").href, "/poster/manager"); assert.match(by("bill").en, /AI Manager/); assert.equal(by("poster").href, "/poster/share");
  assert.equal(F.firstView({ ...NEW, paid: false, told: 1 }, false, M, NOW).steps[2].done, true);
  assert.equal(F.firstView({ ...NEW, paid: false }, false, { ...M, seen: ["poster"] }, NOW).steps[3].done, true);
  assert.match(F.firstView({ ...NEW, paid: null }, false, M, NOW).steps[2].en, /bill/);
});
test("a skipped step counts as over, and a later tick wins over the skip", () => {
  const v = F.firstView(NEW, false, { ...M, skip: ["whatsapp"] }, NOW);
  assert.equal(v.done, 1); assert.equal(v.next.key, "product"); assert.equal(v.steps[0].skipped, true);
  assert.equal(F.firstView(NEW, true, { ...M, skip: ["whatsapp"] }, NOW).steps[0].skipped, false);
});
test("an old account: one line; opened once it takes part", () => {
  const old = { ...NEW, since: "2026-06-01T00:00:00Z" };
  assert.equal(F.firstView(old, false, M, NOW).show, "line");
  assert.equal(F.firstView({ ...NEW, since: "" }, false, M, NOW).show, "line");
  assert.equal(F.firstView(old, false, { ...M, seen: ["product"] }, NOW).show, "open");
});
test("finished: said once to who walked it, nothing to who had it all, nothing after it is put away", () => {
  const seen = { ...M, seen: ["report"] };
  assert.equal(F.firstView(FULL, true, seen, NOW).show, "end");
  assert.equal(F.firstView(FULL, true, { ...seen, hide: true }, NOW).show, "none");
  assert.equal(F.firstView(FULL, true, { ...M, skip: ["report"] }, NOW).show, "none");
  assert.equal(F.firstView(NEW, false, { ...M, hide: true }, NOW).show, "none");
  assert.equal(F.firstView(NEW, false, { ...M, hide: true }, NOW, true).show, "open");
});
test("marks from the account are cleaned", () => {
  assert.deepEqual(F.cleanMarks(null), M);
  assert.deepEqual(F.cleanMarks({ skip: ["staff", "x", 3], seen: "report", hide: "yes" }), { skip: ["staff"], seen: [], hide: false });
});

test("finished: Home says well done, the set-up page keeps the list to change a step", () => {
  const seen = { ...M, seen: ["poster", "report"] };
  assert.equal(F.firstView(FULL, true, seen, NOW).show, "end");
  assert.equal(F.firstView(FULL, true, seen, NOW, true).show, "open");
});
