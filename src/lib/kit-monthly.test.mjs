// Run: node --test src/lib/kit-monthly.test.mjs
// Phase 7 round 3: the monthly drafting's chooser — a few trade groups × needs where the kit is thin. Pure.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const m = await jiti.import("./kit-monthly.ts");
const { scoreLooks } = await jiti.import("./kit-usage.ts");
const { KIN, validateRecipe, draftPrompt } = await jiti.import("./kit-recipe.ts");
const { wordsProblem } = await jiti.import("./kit-recipe.ts");

const GROUPS = ["sweets", "clinic", "motors", "general"];
const KINS = m.MONTHLY_NEEDS.map((n) => n.kin);
const full = (group, status = "approved") => KINS.flatMap((kin) => [{ group, kin, status }, { group, kin, status }]);
const events = (kind, section, variant, group, n) => Array.from({ length: n }, () => ({ kind, section, variant, group }));

test("the needs are kinds the kit knows, in words that ask for nothing made up", () => {
  assert.equal(new Set(KINS).size, KINS.length);
  for (const n of m.MONTHLY_NEEDS) {
    assert.ok(KIN.includes(n.kin));
    assert.ok(n.need.length >= 40 && n.need.length <= 300);
    assert.doesNotMatch(n.need, /[0-9]/);
    assert.equal(wordsProblem(n.need), "");
    assert.match(draftPrompt({ need: n.need, group: "sweets" }).user, new RegExp(n.need.slice(0, 30).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  assert.ok(validateRecipe);
});

test("an empty kit: up to max asks, one per trade group, at most two of a kind", () => {
  const got = m.pickMonthlyAsks({ groups: GROUPS, have: [], max: 6 });
  assert.equal(got.length, 4, "four groups → four asks, never two for one trade in a run");
  assert.equal(new Set(got.map((a) => a.group)).size, 4);
  for (const k of KINS) assert.ok(got.filter((a) => a.kin === k).length <= 2);
  for (const a of got) { assert.ok(a.need); assert.match(a.why, /none of this kind/); }
  assert.equal(m.pickMonthlyAsks({ groups: GROUPS, have: [], max: 2 }).length, 2);
  // Many groups: the cap holds, and no kind more than twice.
  const many = m.pickMonthlyAsks({ groups: Array.from({ length: 30 }, (_, i) => `g${i}`), have: [], max: 6 });
  assert.equal(many.length, 6);
  for (const k of KINS) assert.ok(many.filter((a) => a.kin === k).length <= 2);
});

test("nothing is asked when nothing may be, or the kit is not thin", () => {
  assert.deepEqual(m.pickMonthlyAsks({ groups: GROUPS, have: [], max: 0 }), []);
  assert.deepEqual(m.pickMonthlyAsks({ groups: GROUPS, have: [], max: -3 }), []);
  assert.deepEqual(m.pickMonthlyAsks({ groups: GROUPS, have: [], max: NaN }), []);
  assert.deepEqual(m.pickMonthlyAsks({ groups: [], have: [], max: 6 }), []);
  // Two of every kind approved for every trade ("general") cover every trade.
  assert.deepEqual(m.pickMonthlyAsks({ groups: GROUPS, have: full("general"), max: 6 }), []);
  assert.equal(m.pickMonthlyAsks({ groups: GROUPS, have: [], max: 99 }).length <= m.MONTHLY_MAX_TOP, true);
});

test("thin = under two of a kind for the trade, counting drafts still waiting; a rejected one does not count", () => {
  // Sweets is full; clinic has everything but FAQ sections.
  const have = [...full("sweets"), ...full("clinic").filter((h) => h.kin !== "faq")];
  const got = m.pickMonthlyAsks({ groups: ["sweets", "clinic"], have, max: 6 });
  assert.deepEqual(got.map((a) => `${a.group}:${a.kin}`), ["clinic:faq"]);
  // One waiting FAQ draft for the clinic: still thin (one), but said so; two waiting: not asked again while nobody has looked.
  const one = m.pickMonthlyAsks({ groups: ["clinic"], have: [...have, { group: "clinic", kin: "faq", status: "new" }], max: 6 });
  assert.equal(one.length, 1);
  assert.match(one[0].why, /has one of this kind/);
  assert.deepEqual(m.pickMonthlyAsks({ groups: ["clinic"], have: [...have, { group: "clinic", kin: "faq", status: "new" }, { group: "clinic", kin: "faq", status: "benched" }], max: 6 }), []);
  assert.equal(m.pickMonthlyAsks({ groups: ["clinic"], have: [...have, { group: "clinic", kin: "faq", status: "rejected" }, { group: "clinic", kin: "faq", status: "rejected" }], max: 6 }).length, 1);
  // The emptiest comes first: a trade with none of a kind before a trade with one.
  const mixed = m.pickMonthlyAsks({ groups: ["sweets", "clinic"], have: [...full("sweets").filter((h) => h.kin !== "proof"), { group: "sweets", kin: "proof", status: "approved" }, ...full("clinic").filter((h) => h.kin !== "gallery")], max: 1 });
  assert.deepEqual(mixed.map((a) => `${a.group}:${a.kin}`), ["clinic:gallery"]);
});

test("usage: where owners take the kit's own looks back comes first, then the trades that use the editor", () => {
  // Motors owners undo the kit's FAQ look again and again (clinics keep it); sweets owners are simply busy and happy.
  const usage = scoreLooks([...events("undone", "faq", "accordion", "motors", 12), ...events("kept", "faq", "accordion", "clinic", 12), ...events("kept", "services", "price-list", "sweets", 30)]);
  const got = m.pickMonthlyAsks({ groups: GROUPS, have: [], usage, max: 2, month: 0 });
  assert.deepEqual(`${got[0].group}:${got[0].kin}`, "motors:faq");
  assert.match(got[0].why, /take the kit's own looks of this kind back/);
  assert.equal(got[1].group, "sweets", "then the trade that uses the editor");
  // No usage (null, or no events): still an answer.
  assert.equal(m.pickMonthlyAsks({ groups: GROUPS, have: [], usage: null, max: 3 }).length, 3);
  assert.equal(m.pickMonthlyAsks({ groups: GROUPS, have: [], usage: scoreLooks([]), max: 3 }).length, 3);
});

test("ties turn with the month: the same kit gets different asks next month, and the same asks for the same month", () => {
  const pick = (month) => m.pickMonthlyAsks({ groups: GROUPS, have: [], max: 2, month }).map((a) => `${a.group}:${a.kin}`);
  assert.deepEqual(pick(5), pick(5));
  assert.notDeepEqual(pick(5), pick(6));
  const seen = new Set(Array.from({ length: 12 }, (_, i) => pick(i)[0].split(":")[0]));
  assert.equal(seen.size, GROUPS.length, "over a year every trade comes first sometime");
});

test("the month: its index and its first moment (UTC)", () => {
  const t = Date.UTC(2026, 11, 31, 23, 59);
  assert.equal(m.monthStart(t), "2026-12-01T00:00:00.000Z");
  assert.equal(m.monthIndex(t) + 1, m.monthIndex(t + 2 * 60_000));
  assert.equal(m.monthStart(t + 2 * 60_000), "2027-01-01T00:00:00.000Z");
});
