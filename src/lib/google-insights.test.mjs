// Run: node --test src/lib/google-insights.test.mjs
// The weekly Google profile line (src/lib/google-insights.ts): counted from the kept day series, compared with the week before, nothing
// written when nothing was ever read.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const G = await jiti.import("./google-insights.ts");

const series = (n, v) => Array.from({ length: n }, (_, i) => ({ day: `2026-12-${String(i + 1).padStart(2, "0")}`, impressions: typeof v === "function" ? v(i) : v }));

test("seven days against the seven before, with the 28-day taps", () => {
  const w = G.weekOf({ days: 28, impressions: 900, calls: 9, directions: 14, website: 21, series: series(28, (i) => (i >= 21 ? 20 : 10)) });
  assert.deepEqual(w, { views: 140, before: 70, change: 70, calls: 9, directions: 14, website: 21, days: 28 });
  assert.equal(G.googleLine({ series: series(28, (i) => (i >= 21 ? 20 : 10)), calls: 9, directions: 14, website: 21, days: 28 }, false), "📍 Google profile this week: 140 views (+70 on the week before) · 28 days: 9 calls, 14 directions, 21 website taps");
  assert.ok(G.googleLine({ series: series(28, 10), calls: 1, directions: 0, website: 0 }, true).includes("पिछले हफ़्ते जितने"));
  assert.ok(G.googleLine({ series: series(28, (i) => (i >= 21 ? 5 : 10)), calls: 0, directions: 0, website: 0 }, false).includes("(−35 on the week before)"));
});

test("a week with nothing before it has no comparison; no series, no line", () => {
  const w = G.weekOf({ series: series(5, 3), calls: "2" });
  assert.equal(w.change, null); assert.equal(w.views, 15); assert.equal(w.calls, 2); assert.equal(w.days, 28);
  assert.ok(!G.googleLine({ series: series(5, 3) }, false).includes("week before"));
  assert.equal(G.weekOf(null), null);
  assert.equal(G.weekOf({ review_url: "x", place_id: "y" }), null);
  assert.equal(G.googleLine({}, true), "");
  assert.equal(G.weekOf({ series: [{ nonsense: 1 }, null, "x"] }), null);
});
