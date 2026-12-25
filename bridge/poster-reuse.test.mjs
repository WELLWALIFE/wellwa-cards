import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sameStyle, isAiPoster, isStandIn, aiWasDown, aiRetryDue, claimAiRetry, noteAiFail, aiFailOf, readyAiFor, markKept } from "./poster-reuse.mjs";

const PID = "1fa3b29e-9b96-405b-aaa1-f595fb75fa20", DAY = "2026-12-25", TODAY = { today: DAY };
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "posters-"));
const put = (d, name, spec) => { const f = path.join(d, name); fs.writeFileSync(f, "x"); fs.writeFileSync(`${f}.spec.json`, JSON.stringify({ phone: "1", lang: "hi", meta: { kind: "festival" }, hero: { mode: "photo", file: "a" }, ...spec })); return f; };
const spec = (f) => JSON.parse(fs.readFileSync(`${f}.spec.json`, "utf8"));
const AI = `${PID}-${DAY}-ghea-sfes-h3b4fi6-sige2.jpg`, OLD = `${PID}-${DAY}-signature-ai-ghea-sfes-h3b4fi6-sige2.jpg`;

test("the poster made ahead is the app's poster, whatever old style name its row has", () => {
  assert.equal(sameStyle({ url: `/api/poster/img/${AI}`, style: "classic" }, "signature-ai"), true);
  assert.equal(sameStyle({ url: `/api/poster/img/${AI}?v=3`, style: "signature" }, "signature-ai"), true);
  assert.equal(sameStyle({ url: `/api/poster/img/${AI}`, style: "signature-ai" }, "signature-ai"), true);
});
test("another design is still drawn again; an old version the owner kept is not", () => {
  assert.equal(sameStyle({ url: `/x/${AI}`, style: "signature-ai" }, "signature"), false);
  assert.equal(sameStyle({ url: `/x/${PID}-${DAY}-h1-sigv2.jpg`, style: "signature" }, "signature-ai"), false);
  assert.equal(sameStyle({ url: `/x/${PID}-${DAY}-h1-sigv2.jpg`, style: "signature-ai" }, "signature-ai"), true);
  assert.equal(sameStyle({ url: `/x/${PID}-${DAY}-h1-t3.jpg`, style: null }, "classic"), true);
  assert.equal(sameStyle({ url: `/x/${PID}-${DAY}-h1-t3.jpg`, style: "classic" }, "signature-ai"), false);
  assert.equal(sameStyle(null, "signature-ai"), false);
});
test("a stand-in is told from an AI poster and from a picture the owner changed", () => {
  const d = dir();
  const ai = put(d, AI, { look: "editorial" }), old = put(d, OLD, { look: "vibrant" });
  assert.deepEqual([isAiPoster(ai), isStandIn(ai), isAiPoster(old), isStandIn(old)], [true, false, false, true]);
  assert.equal(isStandIn(put(d, OLD.replace(".jpg", "-e1x.jpg"), { look: "vibrant" })), false);
  assert.equal(isStandIn(put(d, OLD.replace(".jpg", "-r1x.jpg"), { look: "vibrant" })), false);
  assert.equal(isStandIn(put(d, `${PID}-${DAY}-vc-h1-sigv2.jpg`, { look: "vibrant" })), false);   // the Sunday card / Colourful chosen
  assert.equal(isStandIn(path.join(d, "gone-sige2.jpg")), false);
});
test("only an AI that could not be reached or paid is asked again", () => {
  for (const m of ["gemini-3.1-flash-lite-image 402: {\"error\":{\"message\":\"Your prepayment credits are depleted\"}}", "gemini-x 429: {}", "gemini-x 503: {}", "fetch failed"]) assert.equal(aiWasDown(m), true, m);
  for (const m of ["the AI headline did not come out right", "AI poster limit (40/40)", "gemini-x: no image", "gemini-x 400: {\"m\":\"bad 402\"}", "no AI picture to keep", ""]) assert.equal(aiWasDown(m), false, m);
});
test("asked again after half an hour, by one caller, never for a past day", () => {
  const d = dir(), f = put(d, OLD, { look: "vibrant", aiFail: { at: 1_000_000, retry: true } });
  assert.equal(aiRetryDue(f, DAY, { ...TODAY, now: 1_000_000 + 29 * 60_000 }), false);
  const now = 1_000_000 + 31 * 60_000;
  assert.equal(aiRetryDue(f, DAY, { today: "2026-12-26", now }), false);
  assert.equal(claimAiRetry(f, DAY, { ...TODAY, now }), true);
  assert.equal(claimAiRetry(f, DAY, { ...TODAY, now: now + 1000 }), false);
  noteAiFail(f, { retry: false, now });
  assert.equal(aiRetryDue(f, DAY, { ...TODAY, now: now + 9e9 }), false);
  assert.deepEqual(aiFailOf(f), { at: now, retry: false });
  assert.equal(spec(f).phone, "1");   // the rest of the note stays
});
test("a stand-in from before this rule is asked once; an AI poster never", () => {
  const d = dir(), old = put(d, OLD, { look: "vibrant" }), ai = put(d, AI, { look: "editorial" });
  assert.equal(aiRetryDue(old, DAY, TODAY), true);
  assert.equal(aiRetryDue(ai, DAY, TODAY), false);
  noteAiFail(ai, { retry: true });
  assert.equal(spec(ai).aiFail, undefined);
});
test("the good poster of the same day and words comes back, and nothing else does", () => {
  const d = dir(), old = put(d, OLD, { look: "vibrant" }), ai = put(d, AI, { look: "editorial" });
  put(d, `${PID}-2026-12-26-ghea-sfes-h3b4fi6-sige2.jpg`, { look: "editorial" });            // another day
  put(d, `${PID}-${DAY}-ghea-sfes-hzzzzzz-sige2.jpg`, { look: "editorial" });                // other words
  put(d, `00d9bc65-0000-405b-aaa1-f595fb75fa20-${DAY}-h3b4fi6-sige2.jpg`, { look: "editorial" });   // another business
  put(d, `${PID}-${DAY}-biz-h3b4fi6-sige2.jpg`, { look: "editorial" });                      // the page's business post
  fs.writeFileSync(`${ai}.raw.jpg`, "x");
  assert.equal(readyAiFor(old, PID, DAY), ai);
  assert.equal(readyAiFor(ai, PID, DAY), "");
  for (const x of [{ phone: "2" }, { lang: "en" }, { meta: { kind: "product" } }, { hero: { mode: "product", file: "b" } }]) { put(d, AI, { look: "editorial", ...x }); assert.equal(readyAiFor(old, PID, DAY), "", JSON.stringify(x)); }
});
test("the owner's own choice of the Colourful picture stays", () => {
  const d = dir(), old = put(d, OLD, { look: "vibrant" }); put(d, AI, { look: "editorial" });
  markKept(old);
  assert.deepEqual([isStandIn(old), aiRetryDue(old, DAY, TODAY), readyAiFor(old, PID, DAY)], [false, false, ""]);
});
