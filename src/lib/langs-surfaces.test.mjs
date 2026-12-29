// Run: node --test src/lib/langs-surfaces.test.mjs
// Where the customer's languages reach (29 Dec 2026): the bill's WhatsApp text, the default follow-up steps and their fill-in, the
// booking / enquiry confirmations, the WhatsApp AI's pinned language (bridge/ai-rules.mjs) and its script detection. Pure code, no network.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const M = await jiti.import("./mobile.ts");
const F = await jiti.import("./crm-followup.ts");
const C = await jiti.import("./customer-confirm.ts");
const A = await jiti.import("./ai-training.ts");
const L = await jiti.import("./langs.ts");
const { ownLanguage } = await import("../../bridge/ai-rules.mjs");

const bill = { kind: "sale", code: "B-12", customer_name: "Ravi Kumar", total_paise: 125000, balance_paise: 0 };

test("bill text: Hindi and English as before; a Tamil customer reads Tamil words, the link and amounts unchanged", () => {
  const hi = M.billMessage(bill, "Raj Mobiles", "https://x/mb/1?t=a", true);
  assert.match(hi, /^नमस्ते Ravi Kumar जी 🙏\nRaj Mobiles से खरीदारी के लिए धन्यवाद।\nबिल B-12: ₹1,250\nपूरा भुगतान मिल गया ✅/);
  assert.equal(M.billMessage(bill, "Raj Mobiles", "https://x/mb/1?t=a", "hi"), hi);
  const en = M.billMessage(bill, "Raj Mobiles", "https://x/mb/1?t=a", false);
  assert.match(en, /^Hello Ravi Kumar 🙏\nThank you for shopping at Raj Mobiles\./);
  assert.equal(M.billMessage(bill, "Raj Mobiles", "https://x/mb/1?t=a", "en"), en);
  const ta = M.billMessage({ ...bill, balance_paise: 20000 }, "Raj Mobiles", "https://x/mb/1?t=a&lang=ta", "ta", "⭐ 5 points");
  assert.equal(ta, "வணக்கம் Ravi 🙏\nRaj Mobiles-இல் வாங்கியதற்கு நன்றி.\nபில் B-12: ₹1,250\nநிலுவை: ₹200\n⭐ 5 points\nபில்லைப் பார்க்க: https://x/mb/1?t=a&lang=ta");
  assert.match(M.billMessage({ ...bill, kind: "estimate" }, "Raj", "L", "gu"), /^નમસ્તે Ravi જી 🙏\nRaj: અંદાજ B-12 — ₹1,250\nબિલ જુઓ: L$/);
  assert.match(M.billMessage({ ...bill, kind: "return", customer_name: "" }, "Raj", "L", "te"), /^నమస్కారం 🙏\nRaj: వాపసు B-12 — ₹1,250\n/);
});

test("follow-up defaults: a shop's customer gets the four steps in their language, the same days; a sales sequence stays Hindi / English", () => {
  for (const code of ["mr", "gu", "ta", "te", "kn", "ml", "bn", "pa", "or", "as"]) {
    const steps = F.defaultSteps("shop", code);
    assert.deepEqual(steps.map((s) => s.day), [1, 3, 7, 14], code);
    for (const s of steps) { assert.ok(s.text.length > 20, code); assert.match(s.text, /\{name\}/, code); }
    assert.match(steps[0].text, /\{business\}[\s\S]*\{site\}/, code); assert.match(steps[1].text, /\{site\}/, code); assert.match(steps[2].text, /\{business\}/, code);
    assert.match(steps[3].text, /STOP/, code);
    assert.equal(L.detectLang(steps[0].text.replace(/\{\w+\}|[A-Za-z: /.\u0964]/g, "")), code === "mr" ? "hi" : code, `${code} script`);   // the Assamese step carries ৰ and is told apart
  }
  assert.deepEqual(F.defaultSteps("shop", "hi"), F.defaultSteps("shop", true));
  assert.deepEqual(F.defaultSteps("shop", "en"), F.defaultSteps("shop", false));
  assert.deepEqual(F.defaultSteps("sales", "ta"), F.defaultSteps("sales", false));
  assert.deepEqual(F.defaultSteps("sales", "hi"), F.defaultSteps("sales", true));
  // The owner's own steps win in every language.
  assert.equal(F.stepsOf({ steps: [{ day: 1, text: "Own words" }] }, "shop", "ta")[0].text, "Own words");
});

test("fill-in: an empty name drops the honorific of every language", () => {
  const te = F.defaultSteps("shop", "te")[0].text;
  assert.match(F.fillFollowup(te, { name: "", business: "Sri Stores", site: "https://s" }), /^నమస్కారం 🙏\n/);
  assert.match(F.fillFollowup(te, { name: "Ravi Teja", business: "Sri Stores", site: "https://s" }), /^నమస్కారం Ravi గారు 🙏\n/);
  assert.match(F.fillFollowup(F.defaultSteps("shop", "pa")[1].text, { name: "", site: "https://s" }), /^ਸਤ ਸ੍ਰੀ ਅਕਾਲ,\n/);
  assert.match(F.fillFollowup(F.defaultSteps("shop", "gu")[1].text, { name: "", site: "https://s" }), /^નમસ્તે,\n/);
  assert.match(F.fillFollowup(F.defaultSteps("shop", "kn")[1].text, { name: "", site: "https://s" }), /^ನಮಸ್ಕಾರ,\n/);
  assert.match(F.fillFollowup(F.defaultSteps("shop", "ta")[1].text, { name: "", site: "https://s" }), /^வணக்கம்,\n/);
});

test("confirmations: Hindi / English as before, the customer's language when given", () => {
  const o = { biz: "Raj Clinic", name: "Meena Devi", what: "Dental check", when: "Mon 5 Jan, 10:00" };
  assert.match(C.bookingConfirmText({ ...o, hindi: true }), /^नमस्ते Meena जी 🙏 धन्यवाद! \*Raj Clinic\* को आपकी बुकिंग मिल गई है/);
  assert.match(C.bookingConfirmText({ ...o, hindi: false }), /^Hello Meena 🙏 Thank you! \*Raj Clinic\* got your booking: Dental check, Mon 5 Jan, 10:00\./);
  assert.equal(C.bookingConfirmText({ ...o, hindi: true, lang: "en" }), C.bookingConfirmText({ ...o, hindi: false }));
  assert.equal(C.bookingConfirmText({ ...o, hindi: false, lang: "hi" }), C.bookingConfirmText({ ...o, hindi: true }));
  assert.equal(C.bookingConfirmText({ ...o, hindi: true, lang: "ml" }), "നമസ്കാരം Meena 🙏 നന്ദി! *Raj Clinic*-ന് നിങ്ങളുടെ ബുക്കിംഗ് ലഭിച്ചു: Dental check, Mon 5 Jan, 10:00. എന്തെങ്കിലും മാറ്റണമെങ്കിൽ ഇതേ ചാറ്റിൽ എഴുതുക.");
  assert.equal(C.enquiryConfirmText({ biz: "Raj Clinic", name: "Meena", hindi: true, lang: "bn" }), "নমস্কার Meena 🙏 ধন্যবাদ! *Raj Clinic* আপনার বার্তা পেয়েছে। শীঘ্রই উত্তর দেব।");
  assert.match(C.enquiryConfirmText({ biz: "Raj Clinic", name: "Meena", hindi: true, lang: "xx" }), /^नमस्ते Meena जी/);   // not ours: as before
  assert.match(C.enquiryConfirmText({ biz: "Raj Clinic", name: "Meena", hindi: true, lang: null }), /^नमस्ते Meena जी/);
});

test("the WhatsApp AI: a pinned language answers everyone in it, a customer's own ask still wins; auto = as before", () => {
  const card = { customerLang: "ta", botRules: { lang: "en" } };
  assert.equal(ownLanguage(card, "English", null), "Tamil");
  assert.equal(ownLanguage(card, "Hindi (Devanagari script)", null), "Tamil");
  assert.equal(ownLanguage(card, "English", "English"), null);   // asked for a language: the lock takes the ask
  assert.equal(ownLanguage({ customerLang: "mr" }, "English", null), "Marathi (Devanagari script)");
  assert.equal(ownLanguage({ customerLang: "auto", botRules: { lang: "en" } }, "Hindi (Devanagari script)", null), "English");
  assert.equal(ownLanguage({ customerLang: "zz", botRules: { lang: "mirror" } }, "Gujarati", null), null);
  assert.equal(ownLanguage({}, "English", null), null);
});

test("script detection knows Odia and Assamese now, on both sides", () => {
  assert.equal(A.detectLanguage("ଦାମ କେତେ?"), "Odia");
  assert.equal(A.detectLanguage("আপোনাৰ দোকান"), "Assamese (Bengali-Assamese script)");
  assert.equal(A.detectLanguage("দাম কত?"), "Bengali");
  assert.equal(A.detectLanguage("দাম কত।"), "Bengali");   // the danda । is not Hindi (it was read so until 29 Dec 2026)
  assert.equal(A.detectLanguage("ਧੰਨਵਾਦ।"), "Punjabi (Gurmukhi)");
  assert.equal(A.replyLanguage("ଦାମ କେତେ?"), "Odia");
  assert.equal(L.langFromName(A.detectLanguage("ଦାମ କେତେ?")), "or");
  assert.equal(L.langFromName(A.detectLanguage("আপোনাৰ")), "as");
});
