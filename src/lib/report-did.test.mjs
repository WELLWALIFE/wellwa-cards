import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import path from "node:path";
const here = path.dirname(fileURLToPath(import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { "@": path.resolve(here, "..") } });
const { didLines, notInUse } = await jiti.import("./report-did.ts");
const { rupeeCommas } = await jiti.import("./ai-manager-biz-calc.ts");
const { ALL_TOOLS } = await jiti.import("./tool-catalog.ts");
const full = { aiReplies: 1200, aiRepliesMore: true, bills: 4, fbOn: true, googleOn: true, posts: 18, posters: 20, calendarPlanned: 9 };
const empty = { aiReplies: 0, bills: 0, fbOn: false, googleOn: false, posts: 0, posters: 0, calendarPlanned: 0 };

test("what the app did: a count of 0 gets no line, a capped count says so", () => {
  assert.equal(didLines(empty, true).length, 0);
  const l = didLines(full, true);
  assert.equal(l.length, 4);
  assert.match(l[0], /1,200\+/);
});
test("not in use: nothing when all is in use, never more than three, every link is a real tool", () => {
  assert.equal(notInUse(full, true).length, 0);
  const n = notInUse(empty, false);
  assert.equal(n.length, 3);
  const hrefs = new Set(ALL_TOOLS.map((t) => t.href));
  for (const x of notInUse(empty, true).concat(notInUse({ ...empty, fbOn: true, aiReplies: 5, googleOn: true }, true))) assert.ok(hrefs.has(x.href), x.href);
});
test("connected but nothing planned asks for a plan, not for a connection", () => {
  const n = notInUse({ ...full, calendarPlanned: 0 }, true);
  assert.deepEqual(n.map((x) => x.href), ["/poster/calendar"]);
});
test("rupee amounts get Indian commas, and only where they are missing", () => {
  assert.equal(rupeeCommas("बिक्री ₹241900 की हुई"), "बिक्री ₹2,41,900 की हुई");
  assert.equal(rupeeCommas("₹2,41,900 और ₹999 और ₹ 12000.50"), "₹2,41,900 और ₹999 और ₹ 12,000.50");
  assert.equal(rupeeCommas("phone 9812217888, bill 241900"), "phone 9812217888, bill 241900");
});
