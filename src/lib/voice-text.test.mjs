import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const V = await createJiti(import.meta.url).import("./voice-text.ts");

test("amounts, percent, phone numbers and marks are said as a person would say them", () => {
  assert.equal(V.forVoice("इस महीने *₹1,25,000* की बिक्री 😀"), "इस महीने 125000 रुपये की बिक्री");
  assert.equal(V.forVoice("Sales: ₹1,200.50, up 12%"), "Sales: 1200.50 rupees, up 12 percent");
  assert.equal(V.forVoice("Call +91 98765 43210 now"), "Call 9 8 7 6 5, 4 3 2 1 0 now");
  assert.equal(V.forVoice("नंबर 9876543210"), "नंबर 9 8 7 6 5, 4 3 2 1 0");
  assert.equal(V.forVoice("देखें: https://shubhora.com/x?y=1 अभी"), "देखें: अभी");
  assert.equal(V.forVoice("Rating ★★★★☆ from Asha"), "Rating 4 star from Asha");
  assert.equal(V.forVoice("Bill 12345678901234"), "Bill 12345678901234");      // longer than a phone number: left alone
});
test("lines become sentences, bullets become pauses", () => {
  assert.equal(V.forVoice("Today\n• Ramesh: ₹500\n• Sita: ₹300"), "Today. Ramesh: 500 rupees. Sita: 300 rupees");
  assert.equal(V.forVoice("   \n "), "");
});
test("pieces end at a sentence, no piece is too long, and nothing is lost", () => {
  assert.deepEqual(V.voiceParts(""), []);
  assert.deepEqual(V.voiceParts("👍"), []);
  assert.deepEqual(V.voiceParts("Rate is 1.5 lakh. Good."), ["Rate is 1.5 lakh. Good."]);
  const long = Array.from({ length: 6 }, (_, i) => `यह वाक्य नंबर ${i} है और इसमें काफ़ी सारे शब्द रखे गए हैं ताकि यह लंबा हो।`).join(" ");
  const parts = V.voiceParts(long);
  assert.ok(parts.length > 1); assert.ok(parts.every((p) => p.length <= 170)); assert.equal(parts.join(" "), long);
  const one = V.voiceParts("word ".repeat(100));
  assert.ok(one.every((p) => p.length <= 170)); assert.equal(one.join(" ").split(" ").length, 100);
});
test("a very long answer is not read to the end, and it says so", () => {
  const p = V.voiceParts("This is one sentence of the answer. ".repeat(60));
  assert.equal(p.at(-1), "The rest is on the screen."); assert.ok(p.join(" ").length < 800);
  assert.equal(V.voiceParts("यह एक वाक्य है जो बार बार आता है। ".repeat(60)).at(-1), "बाकी स्क्रीन पर लिखा है।");
});
test("the voice: Hindi for Hindi words, the best one there is, none when there is none", () => {
  const list = [{ lang: "en-US", name: "David" }, { lang: "hi_IN", name: "Hindi" }, { lang: "hi-IN", name: "Google हिन्दी" }, { lang: "en-GB", name: "Google UK" }, { lang: "en-IN", name: "Heera" }];
  assert.equal(V.bestVoice(list, true).name, "Google हिन्दी"); assert.equal(V.bestVoice(list, false).name, "Heera");
  assert.equal(V.bestVoice([{ lang: "en-US", name: "David" }], true), null);
  assert.equal(V.inHindi("आज 5 bills"), true); assert.equal(V.inHindi("Today 5 bills"), false);
});
test("a bare yes or no, and nothing more", () => {
  for (const t of ["हाँ", "हां।", "हाँ, कर दो", "Yes, do it!", "कर दो", "OK"]) assert.equal(V.yesNo(t), "yes", t);
  for (const t of ["नहीं", "रहने दो", "No", "cancel"]) assert.equal(V.yesNo(t), "no", t);
  for (const t of ["", "हाँ लेकिन दाम 900", "नहीं 950 करो", "yes make it 900", "बिल बनाओ"]) assert.equal(V.yesNo(t), "", t);
});
test("cards said aloud: what could not be done, each card, then how to say yes", () => {
  assert.equal(V.cardsAloud([{ title: "दाम बदलूँगा", lines: ["₹900 से ₹950"] }], [], true), "दाम बदलूँगा. ₹900 से ₹950\nठीक है तो ‘हाँ, कर दो’ दबाइए।");
  assert.match(V.cardsAloud([{ title: "A" }, { title: "B" }], ["Not found."], false), /^Not found\.\nA\nB\nPress “Yes, do it” on each one\.$/);
  assert.equal(V.cardsAloud([], ["Not found."], false), "Not found.");
});

test("a woman's voice: the manager's own verbs become feminine, things and the owner's words stay", () => {
  assert.equal(V.sheSays("यह काम मैं अभी ख़ुद नहीं कर सकता।"), "यह काम मैं अभी ख़ुद नहीं कर सकती।");
  assert.equal(V.sheSays("Google के लिए जो मैं भर सकता हूँ, वह भरा है।"), "Google के लिए जो मैं भर सकती हूँ, वह भरा है।");
  assert.equal(V.sheSays("जवाब आपके अपने हिसाब से दूँगा।"), "जवाब आपके अपने हिसाब से दूँगी।");
  assert.equal(V.sheSays("Google profile मैं बना देता हूँ।"), "Google profile मैं बना देती हूँ।");
  assert.equal(V.sheSays("अभी internet पर देख नहीं पाया। फिर पूछें।"), "अभी internet पर देख नहीं पाई। फिर पूछें।");
  assert.equal(V.sheSays("कर रहा हूँ…"), "कर रही हूँ…");
  assert.equal(V.sheSays("कार्ड पर ‘हाँ, कर दो’ दबाइए, तभी करूँगा।"), "कार्ड पर ‘हाँ, कर दो’ दबाइए, तभी करूँगी।");
  assert.equal(V.sheSays("मैं ठीक से समझ नहीं पाया। एक बार फिर बताएँ।"), "मैं ठीक से समझ नहीं पाई। एक बार फिर बताएँ।");
  // things, not the speaker
  assert.equal(V.sheSays("ऑफ़र तीन महीने का हो सकता है।"), "ऑफ़र तीन महीने का हो सकता है।");
  assert.equal(V.sheSays("पोस्टर नहीं बन पाया"), "पोस्टर नहीं बन पाया");
  assert.equal(V.sheSays("यह काम पूरा नहीं हो पाया।"), "यह काम पूरा नहीं हो पाया।");
  assert.equal(V.sheSays("ग्राहक आ सकता है"), "ग्राहक आ सकता है");
  assert.equal(V.sheSays("Today 5 bills"), "Today 5 bills");
  assert.equal(V.asVoice("दूँगा", "he"), "दूँगा"); assert.equal(V.asVoice("दूँगा", "she"), "दूँगी");
});
test("the voice follows the chosen sex or name", () => {
  const list = [{ lang: "hi-IN", name: "Microsoft Madhur Online (Natural) - Hindi (India)" }, { lang: "hi-IN", name: "Microsoft Swara Online (Natural) - Hindi (India)" }, { lang: "hi-IN", name: "Google हिन्दी" }];
  assert.equal(V.voiceSex(list[0]), "he"); assert.equal(V.voiceSex(list[1]), "she"); assert.equal(V.voiceSex({ lang: "hi-IN", name: "Hindi" }), "");
  assert.match(V.bestVoice(list, true, { sex: "he" }).name, /Madhur/); assert.match(V.bestVoice(list, true, { sex: "she" }).name, /Swara|हिन्दी/);
  assert.equal(V.bestVoice(list, true, { name: "Google हिन्दी" }).name, "Google हिन्दी");
  assert.equal(V.bestVoice(list, true, { name: "gone" }).name, V.bestVoice(list, true).name);
});
