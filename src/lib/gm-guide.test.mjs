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
/* ---------------- the set-up, one step at a time ---------------- */
const MORE = { domain: true, seo: true, gsc: true, reviews: true, buyers: true, waApi: true, adAccount: true, gst: "on", einvoice: "on", books: true, ca: true, calls: true, sources: true, bizplan: true };
const FACTS = { ...S.NO_FACTS, business: { name: true, kind: true }, logo: true, mobile: true, wa: { linked: true, broken: false }, aiOn: true, who: "ai", push: "on", aiPlan: true, postsPlan: true, billsOpen: true,
  card: { id: "c", real: true, site: true, hours: false, taught: true }, products: 3, staff: 1, followups: true, bills: { shop: true, pay: false }, google: { conn: "ok", autoPost: true }, social: { facebook: "ok", instagram: "ok", autoPost: true },
  manager: { name: "Meera", named: true, speak: "less", line: true }, apps: { orders: false, jewellery: false, ordersSet: false, jewelSet: false, items: 2, payOn: true, repeat: 1, booking: true, links: true },
  values: { address: "", about: "We make sweets.", map: "https://maps.app.goo.gl/x", gstin: "", hours: "", upi: "" }, more: MORE, skip: [] };
test("the owner is told the ONE step that is on now, why, and how to say it; the next buttons put words in the box or put the step aside", () => {
  const v = S.setupView(FACTS), s = G.startText(v, true, "Meera");
  assert.equal(v.next.key, "where");
  assert.ok(s.text.startsWith(S.setupSay(v, true)));
  assert.match(s.text, /अभी यह करें \(1\. आप और आपका business\):\n📍 पता/);
  assert.match(s.text, /“हमारा पता है: …” और मैं, Meera, भर दूँगा/);
  assert.match(s.text, /साथ में ये भी बोल सकते हैं: .*UPI ID/);
  assert.equal(s.href, "/poster/setup/all?go=where");
  assert.deepEqual(s.next, [{ label: "अभी बताएँ", fill: "हमारा पता है: " }, { label: "अभी नहीं", say: "अभी नहीं: पता" }]);
  const en = G.startText(v, false, "AI Manager");
  assert.match(en.text, /Do this now \(1\. You and your business\):\n📍 Address/); assert.doesNotMatch(en.text, /[\u0900-\u097F]/);
  // a step with a screen of its own: its button opens it, with what to keep at hand
  const wa = G.startText(S.setupView({ ...FACTS, values: { ...FACTS.values, address: "x", hours: "y", upi: "a@b" }, wa: { linked: false, broken: false } }), false, "AI Manager");
  assert.equal(wa.href, "/poster/leads?tab=wa"); assert.match(wa.text, /Keep ready: The phone that has your business WhatsApp/); assert.match(wa.text, /button below/);
  assert.deepEqual(wa.next.map((n) => n.say), ["Tell me the next step", "Not now: WhatsApp number for customers"]);
});
test("nothing left: said with what was put aside; what could not be checked is named, never called done", () => {
  const full = { ...FACTS, values: { ...FACTS.values, address: "x", hours: "y", upi: "a@b" } };
  assert.match(G.startText(S.setupView(full), true, "Meera").text, /^Set-up पूरा\. अब कुछ करना बाक़ी नहीं/);
  assert.match(G.startText(S.setupView({ ...full, more: { ...MORE, ca: false }, skip: ["ca"] }), false, "M").text, /^Set-up complete · 1 not now/);
  const dark = G.startText(S.setupView({ ...full, more: { ...MORE, calls: null } }), false, "M");
  assert.match(dark.text, /could not check just now: .*AI/); assert.doesNotMatch(dark.text, /complete/); assert.deepEqual(dark.next, []);
});
test("the page's own sentences are known without any AI; everything else is not", () => {
  for (const x of [G.SETUP_SAY.go, G.SETUP_SAY.next]) for (const t of [x.hi, x.en, ` ${x.en}. `]) assert.deepEqual(G.setupSaid(t), { skip: "" }, t);
  assert.deepEqual(G.setupSaid("अभी नहीं: पता"), { skip: "पता" }); assert.deepEqual(G.setupSaid("Not now: Address"), { skip: "Address" });
  for (const t of ["अभी नहीं", "not now", "मेरा set-up कैसा है", "bill banao: 2 chair", ""]) assert.equal(G.setupSaid(t), null, t);
  const v = S.setupView(FACTS);
  assert.equal(G.lineToSkip(v, "UPI ID").key, "upi"); assert.equal(G.lineToSkip(v, "").key, "where");
  assert.equal(G.lineToSkip(v, "Products"), null); assert.equal(G.lineToSkip(v, "xyz"), null);     // done, or no such line: nothing is put aside
});
