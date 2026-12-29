import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const G = await jiti.import("./gm-guide.ts");
const C = await jiti.import("./tool-catalog.ts");
const S = await jiti.import("./setup-all.ts");

test("every FILLS entry names a real screen of the catalogue (a renamed screen is caught here)", () => {
  const hrefs = new Set(C.TOOL_GROUPS.flatMap((g) => g.tools.map((t) => t.href)));
  for (const k of Object.keys(G.FILLS)) assert.ok(hrefs.has(k), `FILLS has ${k}, the catalogue has not`);
  for (const f of Object.values(G.FILLS)) { assert.ok(f.fill.length >= 1); assert.ok(f.why[0] && f.why[1]); for (const s of f.fill) assert.ok(s[0] && s[1]); }
});
test("the owner's words, Hindi or Hinglish, find the tool", () => {
  assert.equal(G.findTool("bill kaise banaye").tool.href, "/poster/mobile/bill");
  assert.equal(G.findTool("बिल कैसे बनाऊँ").tool.href, "/poster/mobile/bill");
  assert.equal(G.findTool("GST kahan bhare").tool.href, "/poster/mobile/gst");
  assert.equal(G.findTool("Phone AI").tool.href, "/poster/crm/phone-ai");
  assert.equal(G.findTool("ye Phone AI kya hai").tool.href, "/poster/crm/phone-ai");
  assert.equal(G.findTool("staff ki salary kaise nikale").tool.href, "/poster/biz/salary");
  assert.equal(G.findTool("Books for your CA").tool.href, "/poster/mobile/books");
  assert.ok(["/poster/mobile/collect", "/poster/mobile/bills"].includes(G.findTool("udhaar kaise wasool karu").tool.href));   // both screens collect udhaar
  assert.equal(G.findTool("website me product kaise jode").tool.href, "/poster/products");
  assert.equal(G.findTool("reel banani hai").tool.href, "/poster/reel");
  assert.equal(G.findTool("xyzzy plugh"), null);
  assert.equal(G.findTool(""), null);
});
test("a tool is told in the owner's language, with what to fill and why, and a link", () => {
  const hit = G.findTool("bill"), hi = G.guideOf(hit, true), en = G.guideOf(hit, false);
  assert.equal(hi.name, "नया बिल"); assert.equal(en.name, "New bill"); assert.equal(hi.href, "/poster/mobile/bill");
  assert.ok(hi.fill.length === 3 && hi.fill.every((x) => /[\u0900-\u097F]/.test(x)));
  assert.ok(en.fill.every((x) => !/[\u0900-\u097F]/.test(x)));
  const text = G.guideText(hi, true);
  assert.match(text, /क्या भरना है:/); assert.match(text, /क्यों:/); assert.match(text, /बिल और payment/);
  // a tool with no FILLS entry still has a name, a note and a group
  const plain = G.guideOf(G.findTool("All my work"), false);
  assert.equal(plain.fill.length, 0); assert.equal(plain.why, ""); assert.match(G.guideText(plain, false), /It is under Brand, posters/);
});
test("the names list for the AI holds every tool once; a group can be told whole", () => {
  const names = G.toolNames();
  for (const g of C.TOOL_GROUPS) for (const t of g.tools) assert.ok(names.includes(t.en), t.en);
  const grp = G.groupText("bills", true);
  assert.match(grp.text, /बिल और payment — 9 tools/); assert.equal(grp.href, "/poster/mobile");
  assert.equal(G.groupText("nothing", true), null);
});
test("a new owner is told the first open steps from the Set-up page's own order, never a guess", () => {
  const facts = { ...S.NO_FACTS, business: { name: true, kind: true }, mobile: true, wa: { linked: false, broken: false }, aiOn: null, who: null, card: { id: "c", real: true, site: false, hours: false, taught: false }, products: 0, billsOpen: true, bills: { shop: false, pay: false }, google: { conn: "none", autoPost: false }, social: { facebook: "none", instagram: "none", autoPost: false }, aiPlan: true, postsPlan: true };
  const s = G.startText(S.setupView(facts), true, "Meera");
  assert.match(s.text, /आपका set-up: 2 of 10 हो गया/);
  assert.match(s.text, /1\. 💬 ग्राहकों वाला WhatsApp नंबर/);            // the first open step in the page's order
  assert.match(s.text, /मैं, Meera, भर दूँगा/);
  assert.equal(s.href, "/poster/leads?tab=wa");
  const en = G.startText(S.setupView(facts), false, "AI Manager");
  assert.match(en.text, /Your set-up: 2 of 10 done/); assert.match(en.text, /1\. 💬 WhatsApp number for customers/);
  // all done
  const all = S.setupView({ ...facts, wa: { linked: true, broken: false }, who: "ai", card: { id: "c", real: true, site: true, hours: true, taught: true }, products: 3, bills: { shop: true, pay: true }, google: { conn: "ok", autoPost: true } });
  assert.ok(all.allDone); assert.match(G.startText(all, true, "Meera").text, /पूरा है/);
});
