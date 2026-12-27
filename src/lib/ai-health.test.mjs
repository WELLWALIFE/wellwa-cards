// Run: node --test src/lib/ai-health.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const h = await createJiti(import.meta.url).import("./ai-health.ts");

test("an empty balance and a refused key are told", () => {
  for (const [s, w] of [[402, ""], [429, "Your prepayment credits are depleted. Please go to AI Studio to manage your project and billing."], [400, "Billing account not configured"]]) assert.equal(h.aiProblem(s, w)?.key, "ai-balance", `${s} ${w}`);
  for (const [s, w] of [[403, "PERMISSION_DENIED"], [400, "API key not valid. Please pass a valid API key."], [401, ""]]) assert.equal(h.aiProblem(s, w)?.key, "ai-key", `${s} ${w}`);
});
test("passing trouble is not told", () => {
  for (const [s, w] of [[429, "Resource has been exhausted (e.g. check quota)."], [503, "The model is overloaded. Please try again later."], [500, "Internal error"], [400, "Unsupported field thinkingLevel"], [0, "fetch failed"]]) assert.equal(h.aiProblem(s, w), null, `${s} ${w}`);
});
test("the last answer and the last refusal are remembered", () => {
  h.aiFailed(402, "x", 100); h.aiWorked(200);
  assert.deepEqual(h.aiMark(), { okAt: 200, badAt: 100, status: 402, why: "x" });
});
