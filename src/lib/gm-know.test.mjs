// What the AI Manager knows about the app (lib/gm-know.ts) and how it sounds (lib/gm-voice.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const jiti = createJiti(import.meta.url, { alias: { "@": join(root, "src") } });
const K = await jiti.import("./gm-know.ts");
const V = await jiti.import("./gm-voice.ts");
const C = await jiti.import("./tool-catalog.ts");
const B = await jiti.import("./billing.ts");
const S = await jiti.import("./site-order.ts");

test("the knowledge names every tool with its screen, and the prices the app charges", () => {
  const k = K.appKnowledge();
  for (const t of C.ALL_TOOLS) assert.ok(k.includes(`[${t.href}]`) && k.includes(t.en) && k.includes(t.hi), `${t.href} is missing`);
  const rs = (p) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
  for (const p of [B.SAAS_PLANS.growth.amount, S.SITE_PKG.site_standard.amount, S.SITE_PKG.site_premium.amount]) assert.ok(k.includes(rs(p)), `${rs(p)} is missing`);
  assert.ok(k.length < 60_000, `the knowledge is ${k.length} characters long`);
});

test("the instructions hold the knowledge, the voice and the rule against invented prices", () => {
  const s = K.knowSystem();
  assert.ok(s.includes("APP KNOWLEDGE") && s.includes(V.SENIOR) && s.includes("Never invent"));
  assert.ok(s.includes("बिक्री 12% बढ़ी है"));
});

test("an answer is kept only with words, a real screen and prices that stand in the knowledge", () => {
  const growth = `₹${Math.round(B.SAAS_PLANS.growth.amount / 100).toLocaleString("en-IN")}`;
  assert.deepEqual(K.cleanKnow({ text: `Growth Plan ${growth} महीना है।`, tool: "/poster/mobile/bill" }, "growth plan kitne ka hai"), { text: `Growth Plan ${growth} महीना है।`, href: "/poster/mobile/bill" });
  assert.equal(K.cleanKnow({ text: "Growth Plan ₹1,234 महीना है।", tool: "" }, "growth plan kitne ka hai"), null, "a price of its own");
  assert.equal(K.cleanKnow({ text: "₹500 का बिल ऐसे बनेगा: New bill खोलिए।", tool: "" }, "500 ka bill kaise banau").href, "", "the owner's own figure may be said back");
  assert.equal(K.cleanKnow({ text: "New bill खोलिए और ग्राहक का नाम लिखिए।", tool: "/poster/not-a-screen" }, "bill").href, "");
  assert.equal(K.cleanKnow({ text: "", tool: "" }, "x"), null);
  assert.equal(K.cleanKnow("words", "x"), null);
});

test("the voice: Hindi, English, another language, and the one that follows the owner's language", () => {
  assert.ok(V.nativeLines("hi").includes("HINDI AS IT IS SPOKEN"));
  assert.ok(V.nativeLines("Hindi (Devanagari)").includes("HINDI AS IT IS SPOKEN"));
  assert.ok(V.nativeLines("en").includes("ENGLISH"));
  assert.ok(V.nativeLines("Marathi, in Devanagari script").startsWith("MARATHI AS IT IS SPOKEN"));
  assert.ok(V.voice("hi").startsWith(V.SENIOR) && !V.voice("hi").includes("PLAIN INDIAN BUSINESS ENGLISH"));
  assert.ok(V.voice(null, true).includes("PLAIN INDIAN BUSINESS ENGLISH") && V.voice(null, true).includes("HINDI AS IT IS SPOKEN"));
});
