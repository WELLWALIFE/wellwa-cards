// Run: node --test src/lib/payment-sound.test.mjs
// The words the phone says when money comes in (src/lib/payment-sound.ts): Hindi and English, lakh and crore, a number instead of a name,
// the sum of a day, and what a phone and a shop keep about the sound.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const S = await jiti.import("./payment-sound.ts");

test("rupees with the Indian commas, whole rupees only", () => {
  assert.equal(S.inrIndian(50000), "₹500");
  assert.equal(S.inrIndian(99900), "₹999");
  assert.equal(S.inrIndian(100000), "₹1,000");
  assert.equal(S.inrIndian(15000000), "₹1,50,000");
  assert.equal(S.inrIndian(123456789 * 100), "₹12,34,56,789");
  assert.equal(S.inrIndian(-2550), "−₹26");
});

test("English words: hundreds, thousand, lakh, crore", () => {
  assert.equal(S.wordsEn(0), "zero");
  assert.equal(S.wordsEn(5), "five");
  assert.equal(S.wordsEn(19), "nineteen");
  assert.equal(S.wordsEn(45), "forty-five");
  assert.equal(S.wordsEn(500), "five hundred");
  assert.equal(S.wordsEn(1250), "one thousand two hundred fifty");
  assert.equal(S.wordsEn(150000), "one lakh fifty thousand");
  assert.equal(S.wordsEn(12345678), "one crore twenty-three lakh forty-five thousand six hundred seventy-eight");
  assert.equal(S.wordsEn(2500000000), "two hundred fifty crore");
});

test("Hindi words: every number to 99 has its own word, then सौ, हज़ार, लाख, करोड़", () => {
  assert.equal(S.wordsHi(0), "शून्य");
  assert.equal(S.wordsHi(1), "एक");
  assert.equal(S.wordsHi(21), "इक्कीस");
  assert.equal(S.wordsHi(99), "निन्यानवे");
  assert.equal(S.wordsHi(500), "पाँच सौ");
  assert.equal(S.wordsHi(101), "एक सौ एक");
  assert.equal(S.wordsHi(1250), "एक हज़ार दो सौ पचास");
  assert.equal(S.wordsHi(150000), "एक लाख पचास हज़ार");
  assert.equal(S.wordsHi(12345678), "एक करोड़ तेईस लाख पैंतालीस हज़ार छह सौ अठहत्तर");
  assert.equal(S.wordsHi(2500000000), "दो सौ पचास करोड़");
});

test("the sentence: shown with the figure, spoken in words; the payer with जी; one rupee is singular", () => {
  const hi = S.paySentence({ paise: 50000, payer: "Ram", lang: "hi" });
  assert.equal(hi.text, "₹500 आए, Ram जी से");
  assert.equal(hi.speech, "पाँच सौ रुपये आए, Ram जी से।");
  const en = S.paySentence({ paise: 15000000, payer: "Priya Traders", lang: "en" });
  assert.equal(en.text, "₹1,50,000 received from Priya Traders");
  assert.equal(en.speech, "one lakh fifty thousand rupees received from Priya Traders.");
  assert.equal(S.paySentence({ paise: 100, lang: "hi" }).speech, "एक रुपया आया।");
  assert.equal(S.paySentence({ paise: 100, lang: "en" }).speech, "one rupee received.");
  assert.equal(S.paySentence({ paise: 20000, lang: "hi" }).text, "₹200 आए");
  assert.equal(S.paySentence({ paise: 20000, lang: "en", test: true }).speech, "Test. two hundred rupees received.");
});

test("a payer that is only a phone number is not read out digit by digit", () => {
  const hi = S.paySentence({ paise: 120000, payer: "+91 98765 43210", lang: "hi" });
  assert.equal(hi.text, "₹1,200 आए, +91 98765 43210 से");
  assert.equal(hi.speech, "एक हज़ार दो सौ रुपये आए, नंबर 3210 वाले ग्राहक से।");
  const en = S.paySentence({ paise: 120000, payer: "9876543210", lang: "en" });
  assert.equal(en.speech, "one thousand two hundred rupees received from the customer whose number ends 3210.");
});

test("the sum of a day in IST leaves out other days and test payments", () => {
  const ev = [
    { amount_paise: 50000, at: "2026-12-28T20:30:00Z", test: false },    // 29 Dec, 02:00 IST
    { amount_paise: 20000, at: "2026-12-29T10:00:00Z", test: false },
    { amount_paise: 99900, at: "2026-12-29T11:00:00Z", test: true },
    { amount_paise: 30000, at: "2026-12-29T18:31:00Z", test: false },    // 30 Dec, 00:01 IST
  ];
  assert.deepEqual(S.sumOfDay(ev, "2026-12-29"), { paise: 70000, count: 2 });
  assert.deepEqual(S.sumOfDay(ev, "2026-12-30"), { paise: 30000, count: 1 });
  assert.deepEqual(S.sumOfDay([], "2026-12-29"), { paise: 0, count: 0 });
  assert.equal(S.istDayOf("2026-12-28T20:30:00Z"), "2026-12-29");
});

test("what a phone keeps: off until switched on here, volume within bounds, Hindi unless English was chosen", () => {
  assert.deepEqual(S.cleanPhoneSound(null, "d1"), { on: false, volume: 1, lang: "hi", chime: true, device: "d1" });
  assert.deepEqual(S.cleanPhoneSound({ on: true, volume: 7, lang: "en", chime: false, device: "d9" }, "d1"), { on: true, volume: 1, lang: "en", chime: false, device: "d9" });
  assert.equal(S.cleanPhoneSound({ volume: 0 }, "d1").volume, 0.1);
  assert.equal(S.cleanPhoneSound({ on: "yes" }, "d1").on, false);
});

test("what the shop keeps: the push is on until switched off; one phone alone may be chosen to speak", () => {
  assert.deepEqual(S.cleanShopSound(undefined), { push: true, only: "" });
  assert.deepEqual(S.cleanShopSound({ push: false, only: "d1" }), { push: false, only: "d1" });
  assert.equal(S.maySpeak({ push: true, only: "" }, "d2"), true);
  assert.equal(S.maySpeak({ push: true, only: "d1" }, "d2"), false);
  assert.equal(S.maySpeak({ push: true, only: "d1" }, "d1"), true);
});
