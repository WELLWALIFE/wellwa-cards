import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./tool-catalog.ts");
const { BIZ_APPS } = await jiti.import("./biz.ts");

test("the list of all tools: every tool once, with a name and a line in both languages, and the count is the list's own length", () => {
  const hrefs = C.ALL_TOOLS.map((x) => x.href);
  assert.equal(new Set(hrefs).size, hrefs.length);
  for (const x of C.ALL_TOOLS) { assert.match(x.href, /^\/poster(\/|$)/); for (const k of ["emoji", "en", "hi", "noteEn", "noteHi"]) assert.ok(x[k].trim(), `${x.href} ${k}`); assert.ok(x.noteEn.length <= 80, x.noteEn); }
  assert.equal(C.TOOL_COUNT, C.ALL_TOOLS.length); assert.ok(C.TOOL_COUNT >= 50);
  for (const a of BIZ_APPS.filter((b) => !b.hidden)) assert.ok(hrefs.includes(`/poster/biz/${a.kind}`), a.kind);   // a new small tool is counted by itself
  assert.ok(C.TOOL_GROUPS.every((g) => g.tools.length > 0));
});
test("search finds a tool by a word of its name or its line, in English or Hindi", () => {
  assert.ok(C.findTools("khaata").some((g) => g.tools.some((x) => x.href === "/poster/mobile/ledger")));
  assert.ok(C.findTools("उधार").some((g) => g.tools.some((x) => x.href === "/poster/mobile/ledger")));
  assert.equal(C.findTools("zzzz").length, 0);
  assert.equal(C.findTools("  ").length, C.TOOL_GROUPS.length);
});

test("which tools need a plan, and which tool a screen belongs to", () => {
  assert.equal(C.needsPlan("/poster/mobile/bill?kind=estimate"), true); assert.equal(C.needsPlan("/poster/biz/ticket"), true);
  assert.equal(C.needsPlan("/poster/site"), false); assert.equal(C.needsPlan("/poster/mobiles"), false);
  assert.equal(C.toolAt("/poster/video/real"), "/poster/video/real"); assert.equal(C.toolAt("/poster/video"), "/poster/video");
  assert.equal(C.toolAt("/poster/mobile/bills"), "/poster/mobile/bills"); assert.equal(C.toolAt("/poster/mobile/bill/abc"), "/poster/mobile/bill");
  assert.equal(C.toolAt("/poster"), ""); assert.equal(C.toolAt("/poster/plan"), "");
});

test("twelve headings in the order of a shop's day, and every tool under its own heading", () => {
  assert.deepEqual(C.TOOL_GROUPS.map((g) => g.key), ["make", "video", "marketing", "customers", "ai", "bills", "stock", "accounts", "site", "trade", "team", "office"]);
  const of = (href) => C.TOOL_GROUPS.find((g) => g.tools.some((x) => x.href === href))?.key;
  assert.equal(of("/poster/leads?tab=wa"), "ai"); assert.equal(of("/poster/leads"), undefined);   // bare /poster/leads goes to Customers
  // The logo maker is not in All tools (final review C10, owner 31 Dec 2026): it was left out of Create as not good enough.
  assert.equal(C.ALL_TOOLS.some((x) => x.href === "/poster/brand"), false);
  const want = { "/poster/brand/setup": "make", "/poster/explainer": "video", "/poster/jingle": "video", "/poster/ads": "marketing", "/poster/biz/refer": "marketing",
    "/poster/testimonials": "marketing", "/poster/crm": "customers", "/poster/biz/ticket": "customers", "/poster/manager": "ai", "/poster/crm/phone-ai": "ai",
    "/poster/mobile/bill": "bills", "/poster/mobile/items": "stock", "/poster/mobile/purchase": "stock", "/poster/mobile/gst": "accounts", "/poster/mobile/expenses": "accounts",
    "/poster/biz/blog": "site", "/poster/crm?tag=order": "site", "/poster/mobile/repairs": "trade", "/poster/biz/table": "trade", "/poster/biz/course": "trade",
    "/poster/crm/leaderboard": "team", "/poster/biz/salary": "team", "/poster/connect": "office", "/poster/biz/task": "office" };
  for (const [href, key] of Object.entries(want)) assert.equal(of(href), key, href);
  for (const g of C.TOOL_GROUPS) assert.ok(g.tools.length >= 3 && g.tools.length <= 9, `${g.key} has ${g.tools.length}`);
  const emo = C.ALL_TOOLS.map((x) => x.emoji); const twice = emo.filter((e, i) => emo.indexOf(e) !== i);
  assert.ok(twice.length <= 3, `same icon on several tools: ${twice.join(" ")}`);
});
