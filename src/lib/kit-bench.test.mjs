// Run: node --test src/lib/kit-bench.test.mjs
// Phase 7 round 2: the bench gate's pure part. The runs of one draft (each sample shop at a phone's width and a computer's) become
// one result and one decision; a page that did not open is never a pass; only a draft that passed may be approved without a warning.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const b = await jiti.import("./kit-bench.ts");
const { BENCH_SHOPS, SAMPLE_SHOP, SAMPLE_SHOP_HI, SAMPLE_SHOP_SPARSE } = await jiti.import("./kit-draft-sample.ts");
const { EXAMPLE_RECIPES, drawRecipe } = await jiti.import("./kit-recipe.ts");

const SHOPS = [{ key: "full", must: true, label: "Full shop" }, { key: "hindi", must: true, label: "Hindi shop" }, { key: "sparse", must: false, label: "Sparse shop" }];
const AT = "2026-12-01T10:00:00.000Z";
/** Every planned drawing, clean, drawn everywhere but on the sparse shop. */
const cleanRuns = () => b.benchPlan(SHOPS).map((p) => ({ ...p, drawn: p.shop !== "sparse", issues: [] }));
const withIssue = (runs, shop, width, ...issues) => runs.map((r) => (r.shop === shop && r.width === width ? { ...r, issues: [...r.issues, ...issues] } : r));

test("the plan is every shop at a phone's width and a computer's", () => {
  const plan = b.benchPlan(SHOPS);
  assert.equal(plan.length, 6);
  assert.deepEqual(plan.slice(0, 2), [{ shop: "full", width: 390 }, { shop: "full", width: 1280 }]);
  assert.deepEqual(b.BENCH_WIDTHS, [390, 1280]);
});

test("clean drawings pass at 100; nothing drawn on the sparse shop is right, not a fault", () => {
  const r = b.summarizeBench(cleanRuns(), SHOPS, AT);
  assert.equal(r.pass, true);
  assert.deepEqual([r.score, r.phone, r.computer, r.runs], [100, 100, 100, 6]);
  assert.deepEqual(r.drawnOn, ["full", "hindi"]);
  assert.deepEqual(r.reasons, []);
  assert.equal(r.at, AT);
});

test("a blocking fault fails the draft whatever the score, and says where", () => {
  const r = b.summarizeBench(withIssue(cleanRuns(), "hindi", 390, { rule: "overflow", where: "page", detail: "14px wider" }), SHOPS, AT);
  assert.equal(r.pass, false);
  assert.match(r.reasons.join(" | "), /wider than the screen — Hindi shop, phone: 14px wider/);
  assert.equal(r.issues[0].rule, "overflow");
  assert.equal(r.issues[0].phone, true);
  // Every blocking rule blocks on its own.
  for (const rule of b.BLOCKING) assert.equal(b.summarizeBench(withIssue(cleanRuns(), "full", 1280, { rule, where: "section" }), SHOPS, AT).pass, false, rule);
});

test("an English heading on the Hindi shop blocks: the recipe's own words need Hindi", () => {
  const r = b.summarizeBench(withIssue(cleanRuns(), "hindi", 390, { rule: "mixed-lang", where: "section: Before you visit", detail: "Before you visit" }), SHOPS, AT);
  assert.equal(r.pass, false);
  assert.match(r.reasons[0], /English heading on a Hindi page/);
});

test("small faults only lower the score: it passes at the line and fails under it", () => {
  const one = b.summarizeBench(withIssue(cleanRuns(), "full", 390, { rule: "small-tap", where: "a" }), SHOPS, AT);
  assert.equal(one.pass, true);
  assert.ok(one.score >= b.BENCH_PASS && one.score <= 100);
  // Thin sections on every phone drawing: no blocking rule, but the score falls under the line.
  let runs = cleanRuns();
  for (const shop of ["full", "hindi"]) for (const w of [390, 1280]) runs = withIssue(runs, shop, w, ...Array.from({ length: 4 }, (_, i) => ({ rule: "thin-section", where: `s${i}` })), ...Array.from({ length: 6 }, (_, i) => ({ rule: "tiny-text", where: `t${i}` })));
  const low = b.summarizeBench(runs, SHOPS, AT);
  assert.equal(low.pass, false);
  assert.ok(low.score < b.BENCH_PASS);
  assert.match(low.reasons.join(" | "), new RegExp(`Score ${low.score} is under ${b.BENCH_PASS}`));
});

test("page-level rules are the frame's, not the draft's: they cost nothing", () => {
  const r = b.summarizeBench(withIssue(cleanRuns(), "full", 390, { rule: "no-h1", where: "page" }, { rule: "no-contact", where: "page" }, { rule: "too-long", where: "page" }), SHOPS, AT);
  assert.equal(r.pass, true);
  assert.equal(r.score, 100);
  assert.deepEqual(r.issues, []);
});

test("a drawing that could not be opened is 'not checked' — never a silent pass", () => {
  const runs = cleanRuns().filter((r) => !(r.shop === "full" && r.width === 1280));
  const r = b.summarizeBench(runs, SHOPS, AT);
  assert.equal(r.pass, false);
  assert.match(r.reasons[0], /Not checked: Full shop on a computer/);
  assert.equal(b.summarizeBench([], SHOPS, AT).pass, false);
});

test("drawing nothing on a full shop fails; on both widths it is said once", () => {
  const runs = cleanRuns().map((r) => (r.shop === "full" ? { ...r, drawn: false } : r));
  const r = b.summarizeBench(runs, SHOPS, AT);
  assert.equal(r.pass, false);
  assert.deepEqual(r.reasons.filter((x) => /Draws nothing/.test(x)), ["Draws nothing on the Full shop"]);
  // The faults of a drawing with nothing on it are the frame's and are not scored.
  const all = b.summarizeBench(cleanRuns().map((r) => ({ ...r, drawn: false, issues: [{ rule: "overflow", where: "page" }] })), SHOPS, AT);
  assert.equal(all.pass, false);
  assert.equal(all.score, 0);
  assert.deepEqual(all.issues, []);
});

test("the same fault on both widths and several places is one line with its count; the costliest come first, ten are kept", () => {
  let runs = withIssue(cleanRuns(), "full", 390, { rule: "tiny-text", where: "p", detail: "x" }, { rule: "cut-off", where: "li", detail: "y" });
  runs = withIssue(runs, "full", 1280, { rule: "tiny-text", where: "p", detail: "x" });
  const r = b.summarizeBench(runs, SHOPS, AT);
  assert.equal(r.issues[0].rule, "cut-off");
  const tiny = r.issues.find((i) => i.rule === "tiny-text");
  assert.deepEqual([tiny.n, tiny.phone, tiny.computer], [2, true, true]);
  const many = b.summarizeBench(withIssue(cleanRuns(), "full", 390, ...Array.from({ length: 30 }, (_, i) => ({ rule: "small-tap", where: `a${i}` }))), SHOPS, AT);
  assert.equal(many.issues.length, b.BENCH_KEEP);
});

test("a stored result is read back safely; anything else is 'not checked', and a forged pass is not believed", () => {
  const good = b.summarizeBench(cleanRuns(), SHOPS, AT);
  assert.deepEqual(b.readBench(JSON.parse(JSON.stringify(good))), good);
  for (const bad of [null, undefined, "pass", 7, [], {}, { v: 2, pass: true, score: 100, at: AT }, { v: 1, pass: true, score: "100", at: AT }, { v: 1, pass: true, score: 100 }]) assert.equal(b.readBench(bad), null);
  assert.equal(b.readBench({ v: 1, pass: true, score: 60, at: AT }).pass, false);
  assert.equal(b.readBench({ v: 1, pass: true, score: 100, at: AT, reasons: ["Draws nothing"] }).pass, false);
  assert.equal(b.readBench({ v: 1, pass: true, score: 100, at: AT, issues: [{ rule: "overflow", shop: "full", where: "page", n: 1 }] }).pass, false);
  const odd = b.readBench({ v: 1, pass: false, score: 250, at: AT, issues: [{ rule: "nope", shop: "full", where: "x" }, "x", null], reasons: [3, "Score 40 is under 95"], drawnOn: [1, "full"] });
  assert.deepEqual([odd.score, odd.issues.length, odd.reasons, odd.drawnOn], [100, 0, ["Score 40 is under 95"], ["full"]]);
});

test("after a run an open draft is benched or new; Super Admin's decision is never changed", () => {
  const pass = b.summarizeBench(cleanRuns(), SHOPS, AT), fail = b.summarizeBench([], SHOPS, AT);
  assert.equal(b.statusAfterBench("new", pass), "benched");
  assert.equal(b.statusAfterBench("benched", pass), "benched");
  assert.equal(b.statusAfterBench("new", fail), "new");
  assert.equal(b.statusAfterBench("benched", fail), "new");
  for (const s of ["approved", "rejected"]) for (const r of [pass, fail]) assert.equal(b.statusAfterBench(s, r), s);
});

test("approve: a benched draft goes through; anything else needs the override and carries the warning", () => {
  const pass = b.summarizeBench(cleanRuns(), SHOPS, AT), fail = b.summarizeBench(withIssue(cleanRuns(), "full", 390, { rule: "overflow", where: "page" }), SHOPS, AT);
  assert.deepEqual(b.approveCheck("benched", pass), { ok: true, warning: "" });
  assert.deepEqual(b.approveCheck("rejected", pass), { ok: true, warning: "" });
  const never = b.approveCheck("new", null);
  assert.equal(never.ok, false);
  assert.match(never.warning, /has not checked/);
  const failed = b.approveCheck("new", fail);
  assert.equal(failed.ok, false);
  assert.match(failed.warning, /did not pass it: .*wider than the screen/);
  assert.equal(b.approveCheck("benched", fail).ok, false);
  assert.equal(b.approveCheck("new", pass).ok, false);
  // The override lets it through, and the warning comes back to be shown and written down.
  const over = b.approveCheck("new", fail, true);
  assert.equal(over.ok, true);
  assert.ok(over.warning.length > 10);
});

test("the one-line summary", () => {
  assert.equal(b.benchLine(null), "Not checked in a browser yet");
  assert.equal(b.benchLine(b.summarizeBench(cleanRuns(), SHOPS, AT)), "Passed · 100 (phone 100, computer 100) · 6 drawings");
  assert.match(b.benchLine(b.summarizeBench([], SHOPS, AT)), /^Did not pass · 0 /);
});

test("the sample shops: three, the full ones must draw, and the examples draw on both full shops (Hindi words on the Hindi one)", () => {
  assert.deepEqual(BENCH_SHOPS.map((s) => [s.key, s.hi, s.must]), [["full", false, true], ["hindi", true, true], ["sparse", false, false]]);
  assert.equal(BENCH_SHOPS[0].c, SAMPLE_SHOP);
  assert.equal(BENCH_SHOPS[1].c, SAMPLE_SHOP_HI);
  const can = { whatsapp: true, call: true, map: true };
  for (const ex of EXAMPLE_RECIPES) {
    for (const s of BENCH_SHOPS.filter((x) => x.must)) assert.ok(drawRecipe(ex, s.c, { n: 1, hi: s.hi, can }), `${ex.id} on ${s.key}`);
    const hi = drawRecipe(ex, SAMPLE_SHOP_HI, { n: 1, hi: true, can });
    const heading = hi.parts.find((p) => p.p === "heading");
    assert.match(heading.line.text, /[ऀ-ॿ]/);
  }
  // The sparse shop: no photo, no questions, one fact — the photo-and-promise example still has its two lines, the FAQ band has nothing.
  assert.equal(drawRecipe(EXAMPLE_RECIPES[1], SAMPLE_SHOP_SPARSE, { n: 1, hi: false, can }), null);
  const thin = drawRecipe(EXAMPLE_RECIPES[0], SAMPLE_SHOP_SPARSE, { n: 1, hi: false, can });
  assert.ok(thin && !thin.side && thin.parts.every((p) => p.p !== "photo"));
  // The owner's own words of each shop are known to the checks (never "English on a Hindi page").
  assert.ok(BENCH_SHOPS[1].own.includes("काजू कतली"));
});
