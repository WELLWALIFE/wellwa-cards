// Run: node --test src/lib/cut.test.mjs
// A text made shorter never stops in the middle of a word (28 Dec 2026: what Google shows of a product page, and a price list's third column).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const { cut, cutSentence, forLogin } = await jiti.import("./cut.ts");
const { productDescription } = await jiti.import("./seo.ts");
const { priceTable } = await jiti.import("./trade-pages.ts");

/** Every word of the shortened text is a word of the long one. */
const wholeWords = (short, long) => { const all = new Set(long.split(/\s+/).flatMap((w) => [w, w.replace(/[.,;:]+$/, "")])); return short.replace(/…\.?$/, "").split(/\s+/).filter(Boolean).every((w) => all.has(w)); };

test("a longer text stops after a whole word, a short one stays as it is", () => {
  const s = "Compact countertop smart ionizer engineered for everyday water control in standard residential kitchens.";
  assert.equal(cut(s, 60), "Compact countertop smart ionizer engineered for everyday…");
  assert.equal(cut(s, 200), s);
  for (let n = 20; n < s.length; n++) { const c = cut(s, n); assert.ok(c.length <= n, `${n}`); assert.ok(wholeWords(c, s), c); }
  assert.equal(cut("सर्दियों के लिए ख़ास ऑफ़र, सिर्फ़ इस हफ़्ते", 24), "सर्दियों के लिए ख़ास…");
});

test("a line that must read as finished keeps whole sentences", () => {
  const s = "Discover bridal lehengas and silk sarees at Mamta's Wedding Zone in Ajmer. Wholesale and retail available across India and abroad.";
  assert.equal(cutSentence(s, 110), "Discover bridal lehengas and silk sarees at Mamta's Wedding Zone in Ajmer.");
  assert.equal(cutSentence(s, 400), s);
  assert.equal(cutSentence("शादी की हर साड़ी यहाँ मिलती है। थोक और खुदरा दोनों में, पूरे भारत में भेजते हैं।", 50), "शादी की हर साड़ी यहाँ मिलती है।");
  // "Rs. 500" is not the end of a sentence, and one short sentence does not stand for a long text.
  assert.equal(cutSentence("Home cleaning from only Rs. 500 for a flat with two rooms and one kitchen in Jaipur", 40), "Home cleaning from only Rs. 500 for a…");
  assert.equal(cutSentence("Welcome. We repair every phone and laptop while you wait in our shop near the bus stand", 50), "Welcome. We repair every phone and laptop while…");
});

test("a text kept on the login is limited by its weight, and what the set-up form allows always fits", () => {
  const weight = (s) => Buffer.byteLength(s, "utf8"), hi = "हम पानी की मशीन बेचते हैं और घर पर लगाते हैं। ", en = "We sell and install water ionizers. ";
  for (const long of [hi.repeat(150), en.repeat(300)]) { const s = forLogin(long.trim()); assert.ok(weight(s) <= 4502 && weight(s) > 4200, `${weight(s)}`); assert.ok(long.startsWith(s)); assert.match(s, /[।.]$/); }
  for (const w of ["स्वास्थ्यवर्धक", "commercially"]) { const s = Array(150).fill(w).join(" "); if (weight(s) <= 4500) assert.equal(forLogin(s), s); }
  assert.equal(forLogin(hi.repeat(25)), hi.repeat(25)); assert.equal(forLogin(""), "");
});

test("a product's line for Google: price and seller whole, the product's words cut at a word", () => {
  const desc = "Commercial grade alkaline water ionizer unit designed for institutional and continuous use.";
  const d = productDescription({ desc, price: "₹5,75,000" }, "Licure Technology, Dharuhera");
  assert.ok(d.length <= 155, `${d.length}`);
  assert.ok(d.endsWith(" Price ₹5,75,000. Order from Licure Technology, Dharuhera on WhatsApp."), d);
  assert.ok(wholeWords(d.slice(0, d.indexOf(" Price")), desc), d);
  assert.equal(productDescription({ desc: "Soft cotton saree", price: "₹900" }, "Asha Silk, Jaipur"), "Soft cotton saree. Price ₹900. Order from Asha Silk, Jaipur on WhatsApp.");
  assert.equal(productDescription({ desc: "Games and drill for every class", price: "" }, "Vidya School"), "Games and drill for every class. Message Vidya School on WhatsApp.");
  assert.equal(productDescription({ desc: "", price: "Ask" }, "Asha Silk"), "Message Asha Silk on WhatsApp.");
  for (const seller of ["A", "National Academy SR. SEC school, Bharatpur, Rajasthan", "x ".repeat(90)]) for (const price of ["", "₹1,299 onwards", "Ask"]) {
    const t = productDescription({ desc: `${desc} ${desc}`, price }, seller);
    assert.ok(t.length <= 155 && !/\bon What?s?A?p?$/.test(t), t);
  }
});

test("a new price list says how the description begins, in whole words", () => {
  const t = priceTable([{ name: "Aura 5", price: "80000", desc: "Compact countertop smart ionizer engineered for everyday water control in kitchens." }, { name: "Aura 7", price: "125000", features: ["7 plates", "Wi-Fi", "App"], desc: "x" }], "shop", "products", "en");
  assert.deepEqual(t.rows.map((r) => r[2]), ["Compact countertop smart ionizer engineered for everyday…", "7 plates, Wi-Fi"]);
});
