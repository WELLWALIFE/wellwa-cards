// node --test bridge/shubhora-agent.test.mjs
// The Shubhora partner assistant's fixed parts: menu, language, quick reads, link cleaning, the card check, and whole
// turns with a stand-in for the AI model (the real model is tested on the server from Super Admin → Shubhora AI →
// Test chats).
import test from "node:test";
import assert from "node:assert/strict";
import {
  v2Mode, agentLinks, languageRequest, scriptLanguage, looksEnglish, replyLanguage, quickRead, menuChoice, menuText,
  optionReply, cleanLinks, everydayHindi, dropRepeatGreeting, modelMessages, parseTags, wrongScript, agentTurn,
  agentFollowup, buildAgentSystem, personalLine, cardReadyNudge, linkKeys, callReply, cardCheck, cardLinkIn,
  fixRomanWords, dropPlaceholders, defersToSeller, dropDeferring, callAskNumber, callNoted, phoneIn, dropDisclaimers, hasDisclaimer,
  tooLong, isAdOpener, menuFor,
} from "./shubhora-agent.mjs";
import { addItem, cleanMenuConfig, editItemHidden, editItemText, editLink, editWelcome, editWelcomeImage, fillTemplate, moveItem, removeLink, resolveMenu, visibleItems } from "./shubhora-menu.mjs";
import { SHUBHORA_FAQ, SHUBHORA_KNOWLEDGE, SHUBHORA_PERSONA, ownPersona } from "./shubhora-kb.mjs";

const links = agentLinks({ site: "https://shubhora.com", cardUrl: "https://shubhora.com/c/niteen", ownerUsername: "Delhi" });
const TEMPLATE_PERSONA = "A clear, friendly Shubhora advisor. Explains the digital V-Card in simple words in the visitor's own language, asks what work they do, shows how the card would help that trade, never pressures, and never promises any income. Offers a live demo and a callback whenever something needs confirming.";
const card = { name: "Niteen", jobTitle: "Shubhora Partner", company: "Shubhora Digital V-Card", kb: "shubhora", botPersona: TEMPLATE_PERSONA, botKnowledge: "PRODUCT: old copy\nSAFETY: When unsure, offer a callback.\nMy office: Jaipur, Mon-Sat" };
const ctx = { seller: "Niteen", card, links, override: {} };
const T0 = Date.parse("2026-09-26T05:00:00Z"); // 10:30 IST
const H = 3600_000, D = 24 * H;
const strip = (t) => t.replace(/[⁠​⁣]/g, "");

/** A stand-in model: returns the queued answers in order and records what it was asked. */
function fakeModel(...answers) {
  const calls = [];
  const complete = async (req) => {
    calls.push(req);
    const a = answers.length > 1 ? answers.shift() : answers[0];
    if (a instanceof Error) throw a;
    return { text: typeof a === "function" ? a(req) : a, blocked: false };
  };
  return { complete, calls };
}

// A customer's card, as the database has it (the check reads only real data).
const rameshCard = {
  name: "Ramesh Gupta", company: "Ramesh Kirana Store", avatarUrl: "https://cdn.x/ramesh.jpg", coverUrl: "",
  about: "Daily grocery, dal, rice, oil and snacks at the best rates in Sector 5, delivered free above ₹500.",
  links: [{ type: "whatsapp", value: "+91 98765 43210" }, { type: "email", value: "you@example.com" }],
  pages: [{ slug: "home", blocks: [
    { kind: "product", items: [{ name: "Basmati rice 5 kg", price: "₹450", images: ["https://cdn.x/rice.jpg"] }, { name: "Mustard oil 1 L", price: "" }] },
    { kind: "gallery", images: [{ url: "/api/stock/banners/kirana-1.jpg" }] },
  ] }],
};

test("switch: off, all Shubhora cards, everything, pilot cards", () => {
  assert.equal(v2Mode("", true, "niteen"), null);
  assert.equal(v2Mode("off", true, "niteen"), null);
  assert.equal(v2Mode("shubhora", true, "niteen"), "shubhora");
  assert.equal(v2Mode("shubhora", false, "drsharma"), null);
  assert.equal(v2Mode("all", false, "drsharma"), "generic");
  assert.equal(v2Mode("niteen, next_level", true, "niteen"), "shubhora");
  assert.equal(v2Mode("niteen, next_level", true, "someone"), null);
});

test("links: joining link from the owner's username, fallback, templates", () => {
  assert.equal(links.join, "https://shubhora.com/join/Delhi");
  assert.equal(agentLinks({ site: "https://shubhora.com", cardUrl: "c" }).join, "https://shubhora.com/signup");
  assert.equal(agentLinks({ site: "https://shubhora.com", ownerUsername: "bad name!", joinFallback: "https://shubhora.com/signup?ref=SH1" }).join, "https://shubhora.com/signup?ref=SH1");
  const l2 = agentLinks({ site: "https://shubhora.com", extraTemplates: [{ key: "kirana-store", name: "Kirana store" }, { key: "vcard-reseller", name: "x" }] });
  assert.ok(l2.templates.some((t) => t.url === "https://shubhora.com/templates/kirana-store"));
  assert.ok(!l2.templates.some((t) => t.key === "vcard-reseller"));
});

test("facts: no free card, own domain bought by the customer, the November 2026 plan, no callbacks", () => {
  assert.match(SHUBHORA_KNOWLEDGE, /THERE IS NO FREE CARD OR FREE PLAN NOW/);
  assert.match(SHUBHORA_KNOWLEDGE, /personal domain \(yourbusiness\.com\) buys it itself from any domain company/);
  assert.match(SHUBHORA_KNOWLEDGE, /DIRECT SALE BONUS = 10% of the plan's BV.*₹250 on a Website Standard sale, ₹500 on a Website Premium sale/);
  assert.match(SHUBHORA_KNOWLEDGE, /Website Standard ID up to ₹10,000 a day \(20 pairs × 2 closings × ₹250\); Website Premium ID up to ₹20,000 a day/);
  assert.match(SHUBHORA_KNOWLEDGE, /Level 1 \(direct partners\) 40%, Level 2 20%, Level 3 20%, Level 4 10%, Level 5 10%/);
  assert.match(SHUBHORA_KNOWLEDGE, /twice a day, at 3 PM and 3 AM.*Global Ambassador 6,00,000 — ₹60 crore.*every Wednesday, after TDS and a 5% admin charge/s);
  // no nervous disclaimers as facts (the owner, 27 Sep): the only mention is the rule against them
  assert.match(SHUBHORA_KNOWLEDGE, /INCOME IS NOT GUARANTEED and you never say it is/);
  for (const t of [SHUBHORA_KNOWLEDGE, SHUBHORA_FAQ, SHUBHORA_PERSONA]) assert.doesNotMatch(t, /3,00,000 a month|हर पेयर पर ₹500|फ्री V-Card से/);
  // single services (owner, 28 Nov 2026): each alone by the month, the Growth Plan shown when two or more are wanted
  assert.match(SHUBHORA_KNOWLEDGE, /WhatsApp AI assistant 24×7 ₹1,499 · CRM \(leads, follow-ups, pipeline, reports\) ₹999 · daily posters \+ Facebook\/Instagram auto-post ₹1,499 · Google review replies and posts ₹699/);
  assert.match(SHUBHORA_FAQ, /Growth Plan देखिए — ₹2,999 महीने में चारों/);
  assert.match(SHUBHORA_FAQ, /नियम पक्का है — जो सेल होगी और जो पेयर बनेगा, उसका पैसा प्लान के हिसाब से मिलता है/);
  assert.match(SHUBHORA_FAQ, /फ्री V-Card वाला ऑफर अब बंद हो गया है/);
  assert.match(SHUBHORA_FAQ, /वेबसाइट आपके Shubhora लिंक पर पहले दिन से चालू/);
  assert.doesNotMatch(SHUBHORA_FAQ, /डोमेन Shubhora नहीं देता/);
  for (const t of [SHUBHORA_KNOWLEDGE, SHUBHORA_FAQ, SHUBHORA_PERSONA]) {
    assert.doesNotMatch(t, /for ever|hamesha free|callback|call back/i);
  }
  assert.match(SHUBHORA_FAQ, /TDS और 5% एडमिन चार्ज कटकर/);
  assert.equal(ownPersona(TEMPLATE_PERSONA), "");
  assert.equal(ownPersona("Friendly and short, Haryanvi touch"), "Friendly and short, Haryanvi touch");
});

test("language: explicit requests, script, English sentences, memory", () => {
  assert.equal(languageRequest("English"), "en");
  assert.equal(languageRequest("english me baat karo"), "en");
  assert.equal(languageRequest("Can you speak English?"), "en");
  assert.equal(languageRequest("हिंदी में बात कीजिए"), "hi");
  assert.equal(languageRequest("Gujarati ma"), "gu");
  assert.equal(languageRequest("card Hindi me hai kya?"), null);
  assert.equal(scriptLanguage("કેમ છો"), "gu");
  assert.equal(scriptLanguage("मला कार्ड पाहिजे"), "mr");
  assert.equal(looksEnglish("Hello, I'd like to know about your digital card service."), true);
  assert.equal(looksEnglish("Mujhe card chahiye please"), false);
  assert.equal(replyLanguage("mujhe card banwana hai").code, "hi");
  // Always Hindi until they ask (owner, 27 Sep 2026) — an English sentence alone does not switch.
  assert.equal(replyLanguage("Hello, I'd like to know about your digital card service.").code, "hi");
  assert.equal(replyLanguage("કેમ છો").code, "hi");
  assert.equal(replyLanguage("ok", { lang: "en" }).code, "hi");
  assert.equal(replyLanguage("I don't understand Hindi").code, "en");
  assert.equal(replyLanguage("hindi nahi aati").code, "en");
  assert.equal(replyLanguage("price kya hai", { lang: "en", langExplicit: true }).code, "en");
});

test("quick reads: openers, social, acks, menu numbers, topics, calls", () => {
  for (const t of ["Hi", "Hello sir", "Namaste ji", "?", "Hello! Can I get more info on this?"]) assert.equal(quickRead(t).kind, "opener", t);
  for (const t of ["Good morning ji 🌹", "Happy Diwali", "🌹"]) assert.equal(quickRead(t).kind, "social", t);
  assert.notEqual(quickRead("happy to join").kind, "social");
  for (const t of ["ok", "👍", "thanks", "धन्यवाद"]) assert.equal(quickRead(t).kind, "ack", t);
  assert.equal(menuChoice("1"), 1);
  assert.equal(menuChoice("४"), 4);
  assert.equal(menuChoice("7️⃣"), 7);
  assert.equal(menuChoice("सात"), 7);
  assert.equal(menuChoice("पार्टनर प्रोग्राम"), 6, "a name from the old menu still finds its option");
  assert.equal(menuChoice("Direct Selling Plan"), 6);
  assert.equal(menuChoice("WhatsApp AI"), 4);
  assert.equal(menuChoice("अन्य जानकारी"), 0);
  assert.equal(menuChoice("Website + V-Card"), 1);
  assert.equal(menuChoice("8"), 8, "talk to a person, now the eighth option");
  assert.equal(menuChoice("Why Shubhora?"), 7);
  assert.equal(menuChoice("9"), 0);
  assert.equal(menuChoice("12"), 0);
  assert.ok(quickRead("pdf bhejo").topics.includes("pdf"));
  assert.ok(!quickRead("school app ki details").topics.includes("pdf"));
  for (const t of ["call me", "mujhe baat karni hai", "kisi insaan se baat karao", "Niteen ji se baat karwa do", "मुझे कॉल करो",
    "kya main aapse baat kar sakta hu?", "Niteen ji se baat ho sakti hai?", "phone pe baat karte hain", "Can I talk to someone?", "क्या आपसे बात हो सकती है?"]) {
    assert.ok(quickRead(t).topics.includes("call"), t);
  }
  for (const t of ["WhatsApp call button hota hai?", "kya AI customer se baat kar sakta hai?", "Can I talk about pricing?"]) assert.ok(!quickRead(t).topics.includes("call"), t);
});

test("menu: the owner's format, card link, language line", () => {
  const hi = menuText({ lang: "hi", seller: "Niteen", cardUrl: links.card });
  assert.equal(hi, [
    "नमस्ते जी! 🙏 मैं Niteen जी का AI असिस्टेंट हूँ।",
    "आप किस बारे में जानना चाहते हैं? (नंबर भेजें):",
    "",
    "1️⃣ वेबसाइट + डिजिटल V-Card",
    "2️⃣ Growth Plan (सब कुछ एक साथ)",
    "3️⃣ कस्टम सॉफ्टवेयर और ऑटोमेशन",
    "4️⃣ WhatsApp AI 24×7",
    "5️⃣ CRM",
    "6️⃣ Direct Selling Plan",
    "7️⃣ आपको Shubhora क्यों चाहिए?",
    "8️⃣ इंसान से बात करें",
    "",
    "🔗 Niteen जी का कार्ड: https://shubhora.com/c/niteen",
    "🌐 You can reply in any language (हिंदी, English, मराठी, Gujarati, etc.)",
  ].join("\n"));
  const en = menuText({ lang: "en", seller: "Niteen", cardUrl: links.card, offerLanguage: false });
  assert.match(en, /2️⃣ Growth Plan \(everything together\)\n3️⃣ Custom software & automation/);
  assert.doesNotMatch(en, /🌐/);
  assert.doesNotMatch(menuText({ lang: "hi", seller: "Niteen", cardUrl: links.card, web: true }), /🔗/);
});

test("menu options: each number answers its own option, with prices, links and the 0 = menu line", () => {
  const o1 = optionReply(1, { lang: "hi", seller: "Niteen", links });
  assert.match(o1, /^आपकी अपनी वेबसाइट और डिजिटल V-Card — दोनों एक लिंक पर, QR के साथ 🎉/);
  assert.match(o1, /Website Standard ₹2,999 साल \(GST सहित\)/);
  assert.match(o1, /यहाँ से शुरू कीजिए 👉 https:\/\/shubhora.com\/join\/Delhi\nस्टेप-बाय-स्टेप वीडियो/, "the joining link — no details asked");
  assert.match(o1, /मैं चेक करके बताऊँगा कि और अच्छा कैसे बने/);
  assert.match(o1, /\n\nकिसी और के बारे में जानने के लिए उसका नंबर भेजें · 0 = मेनू$/);
  assert.match(optionReply(1, { lang: "en", seller: "Niteen", links }), /Start here 👉 https:\/\/shubhora.com\/join\/Delhi[\s\S]*0 = menu$/);
  assert.match(optionReply(2, { lang: "hi", seller: "Niteen", links }), /₹2,999 महीना[\s\S]*अलग-अलग लें तो ₹4,696 महीना/);
  assert.match(optionReply(3, { lang: "hi", seller: "Niteen", links }), /कोई भी सॉफ्टवेयर[\s\S]*आपको क्या बनवाना है/);
  assert.match(optionReply(4, { lang: "hi", seller: "Niteen", links }), /अकेला ₹1,499 महीना — या Growth Plan \(₹2,999\)/);
  assert.match(optionReply(5, { lang: "hi", seller: "Niteen", links }), /अकेला ₹999 महीना[\s\S]*टीम के लॉगिन या अपना अलग CRM चाहिए तो 3 भेजिए/);
  const o6 = optionReply(6, { lang: "hi", seller: "Niteen", links });
  assert.match(o6, /^Shubhora Direct Selling Plan/);
  assert.match(o6, /फ्री रजिस्ट्रेशन यहाँ से 👉 https:\/\/shubhora.com\/join\/Delhi/);
  assert.match(o6, /रजिस्ट्रेशन में कोई दिक्कत आए तो बताइए — मैं मदद करता हूँ।/);
  assert.match(o6, /0 = मेनू\n\[MEDIA\] https:\/\/shubhora.com\/api\/stock\/demo\/shubhora-presentation-2026-11.pdf$/, "the PDF still goes last");
  const o7 = optionReply(7, { lang: "hi", seller: "Niteen", links });
  assert.match(o7, /Google पर अभी कहाँ खड़ा है/);
  assert.match(o7, /👉 https:\/\/shubhora\.com\/google-check\?by=niteen\n/, "the free Google check, opened from this partner's card");
  assert.match(optionReply(7, { lang: "en", seller: "Niteen", links }), /where your business stands on Google[\s\S]*google-check\?by=niteen/);
  assert.equal(optionReply(8, { lang: "hi", seller: "Niteen", links }), null, "talk to a person is not a fixed text");
  assert.equal(optionReply(9, { lang: "hi", seller: "Niteen", links }), null);
  assert.doesNotMatch(o1 + o6, /फ्री कार्ड|₹3,00,000/);
  for (let n = 1; n <= 6; n++) for (const lang of ["hi", "en"]) {
    const r = optionReply(n, { lang, seller: "Niteen", links });
    assert.doesNotMatch(r, /Niteen|कॉल पर|call with|for ever|हमेशा|\{\w+\}/, `option ${n} ${lang}`);
  }
});

test("card check: real data only, fixes in order of importance", () => {
  assert.deepEqual(cardLinkIn("haan bana liya https://shubhora.com/c/Ramesh-Kirana dekho", links), { username: "ramesh-kirana", url: "https://shubhora.com/c/Ramesh-Kirana" });
  assert.equal(cardLinkIn("shubhora.com/c/abc_1", links).url, "https://shubhora.com/c/abc_1");
  assert.equal(cardLinkIn("no link here", links), null);
  const c = cardCheck(rameshCard);
  assert.equal(c.name, "Ramesh Kirana Store");
  assert.ok(c.good.includes("photo / logo"));
  assert.ok(c.good.includes("Call and WhatsApp buttons"));
  assert.ok(c.good.includes("2 products"));
  assert.ok(c.good.includes("about text"));
  assert.match(c.fix[0], /you@example\.com/, "a sample leftover is fixed first");
  assert.ok(c.fix.some((f) => /1 product\(s\) without a price/.test(f)));
  assert.ok(c.fix.some((f) => /1 product\(s\) without their own photo/.test(f)));
  assert.ok(c.fix.some((f) => /no shop address/.test(f)));
  assert.ok(c.fix.some((f) => /no photo\(s\) of the shop/.test(f)), "a stock picture is not their own photo");
  assert.equal(cardCheck(null), null);
});

test("cleaning: our links only, everyday Hindi, Roman words, placeholders, repeated hello", () => {
  const t = cleanLinks("Video: https://www.youtube.com/watch?v=kQuN3OVBNl0.\nMade up: https://shubhora.com/c/niteen-rajput\nOther: https://example.com/x\n[MEDIA] https://youtu.be/RwVVwCRWxCQ", links);
  assert.match(t, /Video: https:\/\/youtu.be\/kQuN3OVBNl0\./);
  assert.match(t, /Made up: https:\/\/shubhora.com\/c\/niteen$/m);
  assert.doesNotMatch(t, /example\.com/);
  assert.match(cleanLinks("Nice: https://shubhora.com/c/ramesh-kirana", links, "https://shubhora.com/c/ramesh-kirana"), /ramesh-kirana/);
  assert.equal(everydayHindi("यह कार्ड निःशुल्क है, कृपया संपर्क करें।"), "यह कार्ड फ्री है, कॉल या मैसेज कीजिए।");
  assert.equal(fixRomanWords("hum इसे एक बार चेक कर रहे हैं।"), "हम इसे एक बार चेक कर रहे हैं।");
  assert.equal(fixRomanWords("PDF me पूरा प्लान है: https://shubhora.com/join/Delhi"), "PDF में पूरा प्लान है: https://shubhora.com/join/Delhi");
  assert.equal(fixRomanWords("Aap ka card free hai"), "Aap ka card free hai", "a Roman reply is left to the script check");
  assert.equal(dropPlaceholders("बढ़िया!\n👉 डेमो टेम्पलेट देखें: [यहाँ लिंक डालें]\nलिंक: https://shubhora.com/join/Delhi"), "बढ़िया!\nलिंक: https://shubhora.com/join/Delhi");
  assert.equal(dropRepeatGreeting("नमस्ते जी! 🙏 कार्ड बन गया?"), "कार्ड बन गया?");
  assert.equal(parseTags("You: बढ़िया! आपका कार्ड फ्री है।").text, "बढ़िया! आपका कार्ड फ्री है।");
  assert.equal(wrongScript("Aap ka card free hai, kya aap banana chahte hain?", "hi"), true);
  assert.equal(defersToSeller("कमाई की डिटेल Niteen जी आपको बताएँगे।"), true);
  assert.equal(defersToSeller("चाहें तो Niteen जी से कॉल पर बात करवा दूँ?"), true);
  assert.equal(defersToSeller("मैं Niteen जी से कन्फर्म करके बताता हूँ"), true);
  // the call line and the software quote line bring the partner in — right only when asked (then no check is made)
  assert.equal(defersToSeller(callReply("Niteen", "hi")), true);
  assert.equal(defersToSeller(callReply("Niteen", "en"), "Niteen"), true);
  assert.equal(defersToSeller("आपकी ज़रूरत मैंने नोट कर ली है — इसका कोटेशन Niteen जी भेजेंगे; जैसे ही वो फ्री होंगे, आपसे बात कर लेंगे।"), true);
  assert.equal(defersToSeller("इसके बारे में Niteen जी खुद बताएँगे।"), true);
  assert.equal(defersToSeller("Niteen will call you tomorrow.", "Niteen"), true);
  assert.equal(defersToSeller("The video will explain every step.", "Niteen"), false, "English needs a person");
  assert.equal(defersToSeller("रजिस्ट्रेशन में कोई दिक्कत आए तो बताइए — मैं मदद करता हूँ।"), false);
  assert.equal(dropDeferring("एक पेयर ₹500 का है। बाकी डिटेल Niteen जी आपको बताएँगे।\nफ्री रजिस्ट्रेशन यहाँ से 👉 https://shubhora.com/join/Delhi"),
    "एक पेयर ₹500 का है।\nफ्री रजिस्ट्रेशन यहाँ से 👉 https://shubhora.com/join/Delhi");
  assert.equal(dropDeferring("Here is the plan. Niteen will call you to explain it.", "Niteen"), "Here is the plan.");
});

test("prompt: answers itself, facts, links, examples, no template tone", () => {
  const s = buildAgentSystem({ channel: "whatsapp", seller: "Niteen", card, links, lang: "hi", chat: { fresh: true, shared: ["card"] }, now: T0 });
  for (const needle of ["YOU HANDLE IT YOURSELF", "NEVER offer on your own to connect them", "There is NO free card now", "A personal domain (.com / .in) only if they want one",
    "up to ₹10,000 a day on a Standard ID and ₹20,000 on a Premium ID", "HOW YOU SELL — like a senior salesman", "never say income is guaranteed", "नियम पक्का है जी — जो सेल होगी और जो पेयर बनेगा",
    "less than ₹100 a day", "less than ₹10 a day", "CARD CHECK", "यहाँ से शुरू कीजिए 👉",
    links.join, links.tutorial, links.planVideo, `[MEDIA] ${links.pdf}`, "templates/salon-spa", "PLAN FACTS", "DEVANAGARI",
    "ठीक है जी, मैं Niteen जी को बता देता हूँ — जैसे ही वो फ्री होंगे, आपसे बात कर लेंगे 🙏", "[[PERSONAL]]", "REPLY LANGUAGE"]) {
    assert.ok(s.includes(needle), needle);
  }
  assert.ok(!s.includes("Offers a live demo and a callback"), "the template's old tone is left out");
  assert.ok(!s.includes("PRODUCT: old copy") && !s.includes("offer a callback"), "old frozen notes dropped");
  assert.ok(s.includes("My office: Jaipur"));
  assert.doesNotMatch(s, /for ever/i);
  assert.doesNotMatch(s, /₹3,00,000 a month|फ्री कार्ड में न पैसा|Shubhora डोमेन नहीं देता।/);
  assert.ok(s.includes("numbered menu (1 वेबसाइट + डिजिटल V-Card · 2 Growth Plan (सब कुछ एक साथ) · 3 कस्टम सॉफ्टवेयर और ऑटोमेशन · 4 WhatsApp AI 24×7 · 5 CRM · 6 Direct Selling Plan · 7 आपको Shubhora क्यों चाहिए? · 8 इंसान से बात करें)"));
  assert.ok(s.includes("WhatsApp AI ₹1,499, CRM ₹999, daily posters + auto-post ₹1,499, Google reviews ₹699"));
  const web = buildAgentSystem({ channel: "web", seller: "Niteen", card, links, lang: "en", now: T0 });
  assert.ok(!web.includes("[[PERSONAL]]"));
});

test("capping add-ons go ('ये सिर्फ लिमिट है'); the plan's own 'income is not guaranteed' stays", () => {
  assert.equal(dropDisclaimers("Standard ID पर रोज़ ₹10,000 तक। ये सिर्फ लिमिट है, टारगेट नहीं।\nफ्री रजिस्ट्रेशन यहाँ से 👉 https://shubhora.com/join/Delhi"),
    "Standard ID पर रोज़ ₹10,000 तक।\nफ्री रजिस्ट्रेशन यहाँ से 👉 https://shubhora.com/join/Delhi");
  assert.equal(dropDisclaimers("Up to ₹10,000 a day. This is the cap, not a target."), "Up to ₹10,000 a day.");
  const honest = "नियम पक्का है — जो पेयर बनेगा उसका पैसा मिलता है। कमाई आपकी सेल पर है, तय रकम की कोई गारंटी नहीं।";
  assert.equal(dropDisclaimers(honest), honest, "the honest answer about a guarantee is the plan's own line");
  assert.equal(hasDisclaimer("हर सेल पर ₹250 Direct Bonus मिलता है"), false);
  assert.equal(hasDisclaimer("कमाई की कोई गारंटी नहीं है"), false);
  assert.equal(hasDisclaimer("ये सिर्फ लिमिट है"), true);
});

test("history → model messages: merged, gaps and the seller's own messages marked", () => {
  const msgs = modelMessages([
    { role: "assistant", content: "menu", at: T0 },
    { role: "user", content: "1", at: T0 + 60_000 },
    { role: "assistant", content: "option 1", at: T0 + 70_000 },
    { role: "assistant", content: "Kal milte hain", at: T0 + 80_000, by: "owner" },
  ], "haan bana liya", { now: T0 + 2 * D, seller: "Niteen" });
  assert.equal(msgs[0].content, "(earlier in this chat)");
  assert.match(msgs[3].content, /\[Niteen typed this personally\] Kal milte hain/);
  assert.match(msgs[4].content, /^\[2 days later\] haan bana liya/);
});

/* ---------------- whole conversations ---------------- */

async function say(convo, text, { dt = 60_000, answers = [], contact = {}, channel = "whatsapp", cardLookup } = {}) {
  convo.now += dt;
  const m = fakeModel(...(answers.length ? answers : ["(no ai expected)"]));
  const out = await agentTurn({ channel, text, history: convo.history, state: convo.state, contact, ctx, now: convo.now, complete: m.complete, cardLookup });
  convo.history.push({ role: "user", content: text, at: convo.now });
  if (out.reply) convo.history.push({ role: "assistant", content: out.reply, at: convo.now + 5000 });
  convo.state = out.state;
  return { out, calls: m.calls };
}
const newConvo = () => ({ history: [], state: {}, now: T0 });

test("new contact: Hi → menu → 1 → kirana → joining link → next-day nudge → the AI checks their card", async () => {
  const c = newConvo();
  let r = await say(c, "Hi");
  assert.equal(r.calls.length, 0);
  assert.match(r.out.reply, /मैं Niteen जी का AI असिस्टेंट हूँ/);
  r = await say(c, "1");
  assert.match(r.out.reply, /Website Standard ₹2,999 साल/);
  assert.match(r.out.reply, /यहाँ से शुरू कीजिए 👉 https:\/\/shubhora.com\/join\/Delhi/);
  assert.equal(c.state.stage, "self-card", "the joining link went out with option 1");
  r = await say(c, "kirana store hai", { answers: [`किराना के लिए कार्ड पर रेट लिस्ट और "WhatsApp पर ऑर्डर" बटन — ग्राहक घर बैठे ऑर्डर भेजेंगे। नमूना देखिए: ${links.card}\nऊपर वाला लिंक खोलकर शुरू कीजिए — कहीं अटकें तो बताइए।`] });
  assert.equal(c.state.stage, "self-card");
  assert.match(r.calls[0].system, /The numbered menu was already sent/);
  assert.match(r.calls[0].system, /Already shared in this chat[^\n]*the joining link/);
  assert.match(r.calls[0].system, /If the joining link is already in this chat, don't send it again/);
  const f = await agentFollowup({ history: c.history, state: c.state, ctx, step: 0, now: c.now + D, complete: fakeModel("x").complete });
  assert.equal(f, cardReadyNudge("hi"));
  assert.doesNotMatch(f, /Niteen/);
  const lookups = [];
  r = await say(c, "haan bana liya https://shubhora.com/c/ramesh-kirana", { dt: D, cardLookup: async (u) => { lookups.push(u); return rameshCard; },
    answers: ["वाह, बधाई हो! 🎉 कार्ड लाइव है — फोटो और WhatsApp बटन सही लगे हैं।\nदो चीज़ें जोड़ दीजिए:\n• सरसों के तेल का रेट (ऐप → \"Products\")\n• दुकान का पता और लोकेशन (ऐप → \"Your business\")"] });
  assert.deepEqual(lookups, ["ramesh-kirana"]);
  assert.match(r.calls[0].system, /CARD CHECK — https:\/\/shubhora.com\/c\/ramesh-kirana \(opened just now; this is their real card, "Ramesh Kirana Store"\)/);
  assert.match(r.calls[0].system, /Could be better: the sample email "you@example.com"/);
  assert.equal(r.out.alert, null, "a new card is not an alert for the partner");
  assert.equal(c.state.stage, "card-made");
  // a link that does not open
  r = await say(c, "ye dekho https://shubhora.com/c/galat-naam", { cardLookup: async () => null, answers: ["ये लिंक खुल नहीं रहा — ऐप में Publish दबाकर पूरा लिंक दोबारा भेजिए।"] });
  assert.match(r.calls[0].system, /does not open a live card/);
});

test("the AI answers itself: a draft that hands over to the partner is rewritten", async () => {
  const c = newConvo();
  const r = await say(c, "kitna kama sakte hain?", { answers: [
    "कमाई की पूरी डिटेल Niteen जी आपको बताएँगे। चाहें तो Niteen जी से कॉल पर बात करवा दूँ?",
    "हर पेयर पर 10% — Standard ID पर ₹250; रोज़ 2 क्लोज़िंग, यानी रोज़ ₹10,000 तक। ये सिर्फ लिमिट है, टारगेट नहीं।",
  ] });
  assert.equal(r.calls.length, 2);
  assert.match(r.calls[1].system, /handed the customer over to Niteen/);
  assert.match(r.out.reply, /₹10,000 तक/);
  assert.doesNotMatch(r.out.reply, /Niteen/);
  assert.doesNotMatch(r.out.reply, /लिमिट है/, "no nervous add-on about the capping");
  // both drafts hand over → only those sentences go
  const c2 = newConvo();
  const r2 = await say(c2, "red id kya hoti hai", { answers: [
    "रजिस्ट्रेशन फ्री है और ID लाल रहती है। बाकी Niteen जी आपको समझा देंगे।",
    "रजिस्ट्रेशन फ्री है और ID लाल रहती है; Standard चालू होते ही हरी हो जाती है। बाकी Niteen जी आपको बताएँगे।",
  ] });
  assert.equal(r2.out.reply, "रजिस्ट्रेशन फ्री है और ID लाल रहती है; Standard चालू होते ही हरी हो जाती है।");
  // the call line offered without being asked for a call
  const c4 = newConvo();
  const r4 = await say(c4, "joining kaise karni hai", { answers: [
    `फ्री रजिस्ट्रेशन यहाँ से 👉 ${links.join}\n${callReply("Niteen", "hi")}`,
    `फ्री रजिस्ट्रेशन यहाँ से 👉 ${links.join}\nमोबाइल नंबर से साइन-अप कीजिए — कहीं अटकें तो बताइए, मैं मदद करता हूँ।`,
  ] });
  assert.equal(r4.calls.length, 2);
  assert.doesNotMatch(r4.out.reply, /Niteen/);
  assert.equal(r4.out.alert, null);
  // a payment problem: the assistant gives the steps itself — "Niteen will check" is rewritten too
  const c3 = newConvo();
  const r3 = await say(c3, "payment kat gaya par plan active nahi hua", { answers: [
    "चिंता मत कीजिए, Niteen जी चेक करके बताएँगे।",
    "चिंता मत कीजिए 🙏 ऐप एक बार बंद करके दोबारा खोलिए। फिर भी न दिखे तो पेमेंट ID के साथ Shubhora सपोर्ट को WhatsApp कीजिए: +91 76656 69888\n[[ALERT: Payment done but plan not active]]",
  ] });
  assert.equal(r3.calls.length, 2);
  assert.match(r3.out.reply, /Shubhora सपोर्ट/);
  assert.match(r3.out.alert, /Payment done/);
});

test("call requests: the owner's line + an alert; longer asks keep the AI", async () => {
  let c = newConvo();
  let r = await say(c, "mujhe call karo");
  assert.equal(r.calls.length, 0);
  assert.equal(r.out.reply, "ठीक है जी, मैं Niteen जी को बता देता हूँ — जैसे ही वो फ्री होंगे, आपसे बात कर लेंगे 🙏");
  assert.match(r.out.alert, /Wants a call/);
  c = newConvo();
  r = await say(c, "Can someone call me? I want to talk to a real person", { answers: ["Sure 🙏 I'll let Niteen know — as soon as Niteen is free, you'll get a call."] });
  assert.equal(r.out.reply, "Sure 🙏 I'll let Niteen know — as soon as Niteen is free, you'll get a call.");
  c = newConvo();
  r = await say(c, "mujhe plan samajhna hai aur uske baad call chahiye, aap mujhe call karo shaam ko 6 baje", { answers: ["ठीक है जी, मैं Niteen जी को बता देता हूँ — जैसे ही वो फ्री होंगे, आपसे बात कर लेंगे 🙏 तब तक प्लान का वीडियो देख लीजिए: https://youtu.be/RwVVwCRWxCQ"] });
  assert.equal(r.calls.length, 1, "a longer message still goes to the AI — and handing over is allowed, no rewrite");
  assert.match(r.out.alert, /Wants a call/);
  c = newConvo();
  await say(c, "Niteen ji se baat karni hai");
  r = await say(c, "kab tak baat ho payegi?", { answers: ["मैंने Niteen जी को बता दिया है — वो आज ही कॉल कर लेंगे जैसे ही फ्री होंगे 🙏"] });
  assert.equal(r.calls.length, 1, "right after a call request the partner may be mentioned");
  c = newConvo();
  r = await say(c, "kya AI customer se baat kar sakta hai?", { answers: ["हाँ जी! Standard प्लान में AI आपके WhatsApp पर 24×7 कस्टमर को जवाब देता है।"] });
  assert.equal(r.calls.length, 1, "a product question is not a call request");
  assert.equal(r.out.alert, null);
});

test("PDF always goes out as the file; the right video goes with it", async () => {
  let c = newConvo();
  let r = await say(c, "pdf bhejo", { answers: ["ये रही पूरी डिटेल 👇"] });
  assert.match(r.calls[0].system, /They want the PDF .*the Shubhora video/);
  assert.match(r.out.reply, /\[MEDIA\] https:\/\/shubhora.com\/api\/stock\/demo\/shubhora-presentation-2026-11.pdf$/);
  c = newConvo();
  r = await say(c, "business plan ki pdf bhejo", { answers: ["ये रहा पूरा प्लान 👇"] });
  assert.match(r.calls[0].system, /They want the PDF .*the partner-plan video/);
  // the menu naming the Direct Selling Plan is not interest in it; option 6 is
  c = newConvo();
  await say(c, "Hi");
  r = await say(c, "pdf", { answers: ["ये रही पूरी डिटेल 👇"] });
  assert.match(r.calls[0].system, /They want the PDF .*the Shubhora video/);
  c = newConvo();
  await say(c, "Hi");
  await say(c, "6");
  r = await say(c, "pdf dobara bhejo", { answers: ["ये रही 👇"] });
  assert.match(r.calls[0].system, /They want the PDF .*the partner-plan video/);
});

test("language switch: 'English' on a new chat → English menu, remembered", async () => {
  const c = newConvo();
  await say(c, "Hello");
  let r = await say(c, "English");
  assert.match(r.out.reply, /1️⃣ Website \+ digital V-Card/);
  assert.doesNotMatch(r.out.reply, /🔗/, "the card link was already in the Hindi menu");
  assert.equal(c.state.langExplicit, true);
  r = await say(c, "6");
  assert.match(r.out.reply, /Register free here 👉 https:\/\/shubhora.com\/join\/Delhi/);
});

test("wrong script is retried once; placeholders and Roman words are cleaned", async () => {
  let c = newConvo();
  let r = await say(c, "card kaise banega", { answers: ["Aap ka card free me banega, bas 5 minute lagte hain.", "आपका कार्ड फ्री में बनेगा — बस 5 मिनट लगते हैं।"] });
  assert.equal(r.calls.length, 2);
  assert.match(r.calls[1].system, /wrong script/);
  c = newConvo();
  r = await say(c, "mobile shop hai", { answers: [`बढ़िया!\n👉 डेमो टेम्पलेट देखें: [यहाँ लिंक डालें]\nअपना फ्री कार्ड यहाँ से शुरू कीजिए 👉 ${links.join}\nhum आपकी मदद करेंगे।`] });
  assert.doesNotMatch(r.out.reply, /यहाँ लिंक डालें/);
  assert.match(r.out.reply, /^हम आपकी मदद करेंगे।$/m);
});

test("an essay is rewritten once into a short WhatsApp reply (links and [MEDIA] lines don't count)", async () => {
  const essay = [
    "Shubhora AI Business Assistant is a complete software suite designed for small and medium businesses in India who want to grow online without any technical knowledge.",
    "It gives you a professional digital V-Card and a full website on one link, so your customers can see your products, prices, photos and contact details anytime.",
    "The WhatsApp AI assistant replies to your customers 24x7 in their own language, answers questions about your products and saves every enquiry in your lead CRM.",
    "Every day you also get a ready poster and a status video with your name and number, and they can be posted automatically to your Facebook and Instagram pages.",
    "The Standard plan costs Rs 2,999 a month including GST, which is less than Rs 100 a day, and you can start today with a free V-Card that stays free for one full year.",
  ].join("\n\n");
  assert.ok(tooLong(essay));
  const short = `Standard = website + WhatsApp AI 24×7 + daily posters, ₹2,999 a month (less than ₹100 a day).\nStart with your free V-Card 👉 ${links.join}`;
  assert.equal(tooLong(short), false);
  assert.equal(tooLong(`${"Every pair is ₹500, paid every week. ".repeat(10)}\n[MEDIA] ${links.pdf}\n${links.planVideo}\n${links.join}`), false, "links and the PDF line are not words");
  const c = newConvo(); c.state = { lang: "en", langExplicit: true };
  const r = await say(c, "What do I get in the Standard plan?", { answers: [essay, short] });
  assert.equal(r.calls.length, 2);
  assert.match(r.calls[1].system, /far too long for WhatsApp/);
  assert.equal(r.out.lang, "en");
  assert.equal(r.out.reply, short);
  // A second long draft is kept (never a third call).
  const c2 = newConvo(); c2.state = { lang: "en", langExplicit: true };
  const r2 = await say(c2, "What do I get in the Standard plan?", { answers: [essay, essay] });
  assert.equal(r2.calls.length, 2);
  assert.ok(r2.out.reply.length > 300);
});

test("Facebook / Instagram leads: English first line → the Hindi menu; English only when asked", async () => {
  for (const t of ["I want to know more about Shubhora AI Business Assistant", "Hello! Can I get more info on this?", "Hi, I am interested in the digital card", "Can I get more details?"]) assert.equal(isAdOpener(t), true, t);
  assert.equal(isAdOpener("What is the price of the standard plan and how do I pay for it every month?"), false);
  let c = newConvo();
  let r = await say(c, "I want to know more about Shubhora AI Business Assistant");
  assert.equal(r.calls.length, 0, "no AI: the menu goes out");
  assert.equal(r.out.lang, "hi");
  assert.match(r.out.reply, /मैं Niteen जी का AI असिस्टेंट हूँ/);
  r = await say(c, "English please");
  assert.equal(r.out.lang, "en");
  // The bridge saw the ad on the message: the menu even for a real question, and even for someone known.
  c = newConvo();
  r = await say(c, "What is the price?", { contact: { fromAd: true, known: true } });
  assert.equal(r.calls.length, 0);
  assert.match(r.out.reply, /1️⃣/);
  assert.equal(r.out.lang, "hi");
  // A later English message in a running chat is still answered in Hindi.
  r = await say(c, "Tell me the price of Standard", { answers: ["Standard ₹2,999 महीना है — रोज़ ₹100 से भी कम।"] });
  assert.equal(r.out.lang, "hi");
});

test("personal messages: one polite line, then silence; business still answered", async () => {
  const c = newConvo();
  const friend = { known: true, saved: "Rahul Bhai" };
  let r = await say(c, "Bhai kal shaadi me aa raha hai na?", { answers: ["[[PERSONAL]]"], contact: friend });
  assert.equal(r.out.reply, personalLine("Niteen", "hi"));
  r = await say(c, "Aur ghar pe sab kaise hain", { contact: friend });
  assert.equal(r.calls.length, 0);
  assert.equal(r.out.action, "silent");
  r = await say(c, "Mujhe bhi V-Card chahiye apni dukaan ke liye", { contact: friend, answers: ["ज़रूर! आपकी दुकान किस चीज़ की है?"] });
  assert.equal(r.out.action, "reply");
});

test("known contacts: good-morning and forwards get no reply; a new number's good morning gets the menu", async () => {
  let c = newConvo();
  let r = await say(c, "Good morning ji 🌹", { contact: { known: true } });
  assert.equal(r.out.action, "silent");
  r = await say(c, "Aaj ka vichar: mehnat hi safalta ki kunji hai", { contact: { known: true, forwarded: true } });
  assert.equal(r.out.action, "silent");
  c = newConvo();
  r = await say(c, "Good morning sir");
  assert.match(r.out.reply, /1️⃣/);
});

test("ok / thanks: one closing line, then quiet; an answer to a question goes to the AI", async () => {
  const c = newConvo();
  c.history.push({ role: "assistant", content: "ये रही PDF 👇", at: T0 });
  let r = await say(c, "ok");
  assert.equal(r.out.reply, "ठीक है जी 🙏 कोई भी सवाल हो तो यहीं मैसेज कीजिए।");
  r = await say(c, "👍");
  assert.equal(r.out.action, "silent");
});

test("ok after the joining link / the plan: a closing line that fits, once", async () => {
  let c = newConvo();
  await say(c, "Hi");
  await say(c, "1");
  let r = await say(c, "ok");
  assert.equal(r.out.reply, "ठीक है जी 🙏 कहीं अटकें तो बताइए — कार्ड बन जाए तो लिंक यहाँ भेज दीजिए।");
  r = await say(c, "👍");
  assert.equal(r.out.action, "silent");
  c = newConvo();
  await say(c, "Hello");
  await say(c, "6");
  r = await say(c, "thanks");
  assert.equal(r.out.reply, "आपका भी धन्यवाद जी 🙏 PDF और वीडियो आराम से देख लीजिए — कोई भी सवाल हो तो यहीं पूछिए।");
});

test("returning next day: no menu, continues from history", async () => {
  const c = newConvo();
  await say(c, "Hello");
  await say(c, "4");
  const r = await say(c, "Hi", { dt: 26 * H, answers: ["नमस्ते जी! PDF देख ली? रजिस्ट्रेशन में कोई दिक्कत हो तो बताइए।"] });
  assert.match(r.calls[0].system, /Returning after 1 day/);
  assert.doesNotMatch(r.out.reply, /1️⃣/);
});

test("returning chat: Hi → AI, then a bare number still gets the fixed answer with the plan video and the PDF", async () => {
  const c = newConvo();
  await say(c, "Hello");
  await say(c, "Hi", { dt: 26 * H, answers: ["बढ़िया! बताइए, आज आपके बिज़नेस के लिए क्या मदद करूँ।"] });
  const r = await say(c, "6");
  assert.equal(r.calls.length, 0, "no AI: the fixed text goes out");
  assert.match(r.out.reply, /प्लान का वीडियो \(हिंदी\): https:\/\/drive\.google\.com\//);
  assert.match(r.out.reply, /\[MEDIA\] https:\/\/shubhora\.com\/api\/stock\/demo\/shubhora-presentation-2026-11\.pdf$/);
  // our own question answered with a number is an answer, not a menu choice
  const q = newConvo();
  await say(q, "Hello");
  await say(q, "kitni shops hain aapki", { dt: 26 * H, answers: ["अच्छा! आपकी कितनी दुकानें हैं?"] });
  const r2 = await say(q, "2", { answers: ["बढ़िया, दो दुकानों के लिए…"] });
  assert.equal(r2.calls.length, 1, "after our question, '2' goes to the AI");
});

test("custom software: no price, one quote line with an alert", async () => {
  const c = newConvo();
  const r = await say(c, "mujhe school ke liye app banwana hai", { answers: ["ज़रूर बन जाएगा! ऐप में क्या-क्या चाहिए — अटेंडेंस, फीस या रिज़ल्ट?"] });
  assert.match(r.calls[0].system, /NEVER a price, a range or a timeline/);
  const r2 = await say(c, "attendance aur fees ka, Sunrise Public School Jaipur", { answers: ["आपकी ज़रूरत मैंने नोट कर ली है — इसका कोटेशन Niteen जी भेजेंगे; जैसे ही वो फ्री होंगे, आपसे बात कर लेंगे।\n[[ALERT: Custom software — school app (attendance, fees) — Sunrise Public School, Jaipur]]"] });
  assert.equal(r2.calls.length, 1, "the quote line is allowed — no rewrite");
  assert.match(r2.out.alert, /Sunrise Public School/);
  // from the menu: "3" → fixed reply → two answers without the word "software"
  const m = newConvo();
  await say(m, "Hi");
  await say(m, "3");
  await say(m, "school ke liye", { answers: ["ज़रूर! क्या-क्या चाहिए — अटेंडेंस, फीस या रिज़ल्ट?"] });
  const r3 = await say(m, "attendance aur fees, 500 bachhe", { answers: ["आपकी ज़रूरत मैंने नोट कर ली है — इसका कोटेशन Niteen जी भेजेंगे; Niteen जी आपसे कॉल करके बात कर लेंगे।\n[[ALERT: Custom software — school: attendance + fees, 500 students]]"] });
  assert.equal(r3.calls.length, 1, "a software chat may bring the partner in");
  assert.match(r3.out.reply, /कोटेशन Niteen जी भेजेंगे/);
});

test("AI failure falls back: menu on a new chat, a holding line + alert later", async () => {
  const c = newConvo();
  let r = await say(c, "card kaise banega", { answers: [new Error("quota")] });
  assert.match(r.out.reply, /1️⃣/);
  r = await say(c, "standard me kya milta hai", { answers: [new Error("quota")] });
  assert.match(r.out.reply, /जल्दी ही जवाब देंगे/);
  assert.match(r.out.alert, /AI error/);
});

test("website chat: a call request asks for the number; the partner is told once it comes", async () => {
  assert.equal(phoneIn("mera number 98765 43210 hai"), "+919876543210");
  assert.equal(phoneIn("+91-98765-43210"), "+919876543210");
  assert.equal(phoneIn("09876543210"), "+919876543210");
  assert.equal(phoneIn("order 12345"), null);
  const c = newConvo();
  let r = await say(c, "Niteen ji se baat karni hai", { channel: "web" });
  assert.equal(r.out.reply, callAskNumber("Niteen", "hi"));
  assert.equal(r.out.alert, null, "nothing to call yet");
  r = await say(c, "9876543210", { channel: "web" });
  assert.equal(r.out.reply, callNoted("Niteen", "hi"));
  assert.equal(r.out.alert, "Wants a call — +919876543210");
  const w = newConvo();
  r = await say(w, "call me on 98290 12345", { channel: "web" });
  assert.equal(r.out.reply, callNoted("Niteen", "hi"));
  assert.match(r.out.alert, /\+919829012345/);
  const s1 = buildAgentSystem({ channel: "web", seller: "Niteen", card, links, lang: "hi", now: T0 });
  assert.ok(s1.includes(callAskNumber("Niteen", "hi")), "the web prompt's call line asks for the number");
});

test("website chat: chips work, always answers, no card link inside the card", async () => {
  const c = newConvo();
  let r = await say(c, "पार्टनर प्रोग्राम", { channel: "web" });
  assert.match(r.out.reply, /फ्री रजिस्ट्रेशन यहाँ से/);
  r = await say(c, "hmm", { channel: "web", answers: ["[[SKIP]]"] });
  assert.match(r.out.reply, /बताइए/);
  r = await say(newConvo(), "Hi", { channel: "web" });
  assert.doesNotMatch(r.out.reply, /🔗/);
});

test("follow-up: written by the AI in the contact's language, never a call; personal contacts get none", async () => {
  const m = fakeModel("नमस्ते जी 🙏 V-Card शुरू करने में कोई मदद चाहिए तो बताइए — 5 मिनट का काम है।");
  const f = await agentFollowup({ history: [{ role: "user", content: "card ke baare me batao", at: T0 }], state: { lang: "hi" }, ctx, step: 1, now: T0 + 3 * D, complete: m.complete });
  assert.match(f, /V-Card/);
  assert.match(m.calls[0].system, /never say Niteen will call, check or confirm anything/);
  assert.doesNotMatch(m.calls[0].system, /a call with/);
  assert.equal(await agentFollowup({ history: [], state: { personalAt: T0 }, ctx, step: 0, complete: m.complete }), null);
  const p = fakeModel("नमस्ते जी 🙏 प्लान की PDF देख ली? रजिस्ट्रेशन में कहीं अटके हों तो बताइए। Niteen जी आपको कॉल करेंगे।");
  const fp = await agentFollowup({ history: [], state: { lang: "hi", stage: "partner" }, ctx, step: 0, now: T0, complete: p.complete });
  assert.match(p.calls[0].system, /They got the partner plan/);
  assert.equal(fp, "नमस्ते जी 🙏 प्लान की PDF देख ली? रजिस्ट्रेशन में कहीं अटके हों तो बताइए।", "a follow-up never hands over");
  const k = fakeModel("आपका कार्ड बढ़िया लग रहा है! प्रोडक्ट के रेट जोड़ दिए?");
  await agentFollowup({ history: [], state: { lang: "hi", stage: "card-made" }, ctx, step: 0, now: T0, complete: k.complete });
  assert.match(k.calls[0].system, /Their V-Card is live/);
});

test("stage: option 6 marks the partner plan; another number is that option; after the AI's question it is an answer", async () => {
  const c = newConvo();
  await say(c, "Hi");
  await say(c, "6");
  assert.equal(c.state.stage, "partner");
  let r = await say(c, "1");
  assert.equal(r.calls.length, 0, "the last answer ended with '0 = मेनू', so 1 is the website option");
  assert.match(r.out.reply, /^आपकी अपनी वेबसाइट और डिजिटल V-Card/);
  await say(c, "kirana hai", { answers: ["किराना के लिए रेट लिस्ट और WhatsApp ऑर्डर बटन बढ़िया रहेगा।"] });
  r = await say(c, "2");
  assert.equal(r.calls.length, 0, "a bare number after a statement is the menu (owner, 29 Nov 2026)");
  assert.match(r.out.reply, /^Growth Plan/);
  await say(c, "kitne product daal sakte hain", { answers: ["जितने चाहें! शुरुआत कितने प्रोडक्ट से करेंगे?"] });
  r = await say(c, "2", { answers: ["जी, 2 प्रोडक्ट से भी शुरू कर सकते हैं।"] });
  assert.equal(r.calls.length, 1, "our last message asked a question, so '2' is its answer: the AI reads the chat");
});

test("0 brings the menu back; 8 tells the partner (WhatsApp) or asks for the number (website)", async () => {
  const c = newConvo();
  await say(c, "Hi");
  await say(c, "2");
  let r = await say(c, "0");
  assert.equal(r.calls.length, 0);
  assert.match(r.out.reply, /1️⃣ वेबसाइट \+ डिजिटल V-Card[\s\S]*8️⃣ इंसान से बात करें/);
  assert.doesNotMatch(r.out.reply, /🌐/);
  r = await say(c, "8");
  assert.equal(strip(r.out.reply), strip(callReply("Niteen", "hi")));
  assert.match(r.out.alert, /Wants to talk to you/);
  const w = newConvo();
  r = await say(w, "8", { channel: "web" });
  assert.equal(r.out.reply, callAskNumber("Niteen", "hi"));
  assert.equal(r.out.alert, null);
  r = await say(newConvo(), "0", { answers: ["जी, बताइए 🙂"] });
  assert.equal(r.calls.length, 1, "0 on a brand-new chat is not a menu request");
});

test("menu text and links: Super Admin's change reaches every partner; a partner's own change wins for that item only", async () => {
  const platform = { items: { growth: { reply: { hi: "ग्रोथ प्लान — {productVideo}" } }, whatsapp: { title: { hi: "WhatsApp बॉट" } } }, links: { productVideo: "https://youtu.be/NEWVIDEO" } };
  const own = { items: { growth: { reply: { hi: "मेरा अपना ग्रोथ टेक्स्ट 👉 {join}" } } }, links: { pdf: "https://example.com/my-plan.pdf" } };
  const sctx = { ...ctx, override: { menu: platform } };
  const pctx = { ...ctx, card: { ...card, botMenu: own }, override: { menu: platform } };
  const hist = (m) => [{ role: "user", content: "hi", at: T0 }, { role: "assistant", content: m, at: T0 }];
  const menuS = menuText({ lang: "hi", seller: "Niteen", cardUrl: links.card, menu: menuFor(sctx) });
  assert.match(menuS, /4️⃣ WhatsApp बॉट/);
  let r = await agentTurn({ channel: "whatsapp", text: "2", history: hist(menuS), state: {}, contact: {}, ctx: sctx, now: T0 + 60_000, complete: fakeModel("x").complete });
  assert.match(r.reply, /^ग्रोथ प्लान — https:\/\/youtu\.be\/NEWVIDEO\n\n.*0 = मेनू$/);
  r = await agentTurn({ channel: "whatsapp", text: "2", history: hist(menuS), state: {}, contact: {}, ctx: pctx, now: T0 + 60_000, complete: fakeModel("x").complete });
  assert.match(r.reply, /^मेरा अपना ग्रोथ टेक्स्ट 👉 https:\/\/shubhora.com\/join\/Delhi/);
  r = await agentTurn({ channel: "whatsapp", text: "6", history: hist(menuS), state: {}, contact: {}, ctx: pctx, now: T0 + 60_000, complete: fakeModel("x").complete });
  assert.match(r.reply, /\[MEDIA\] https:\/\/example\.com\/my-plan\.pdf$/, "the partner's own PDF goes instead of Shubhora's");
  // the AI may send the changed links (cleanLinks keeps them)
  const m = fakeModel("ये देखिए https://youtu.be/NEWVIDEO");
  r = await agentTurn({ channel: "whatsapp", text: "video bhejo", history: [], state: {}, contact: {}, ctx: sctx, now: T0, complete: m.complete });
  assert.match(r.reply, /https:\/\/youtu\.be\/NEWVIDEO/);
  assert.match(m.calls[0].system, /Shubhora explained \(Hindi video, 3½ min\): https:\/\/youtu\.be\/NEWVIDEO/);
});

test("a partner shapes the menu: renames, takes out, adds, reorders; links renamed, switched off, added", async () => {
  // Super Admin adds an option; the partner renames 1, takes 3, 4 and 5 out, adds their own, moves it first.
  let P = addItem({}, { hi: "ऑफ़र", en: "Offer" }, { hi: "आज का ऑफ़र 👉 {join}" }).layer;
  const sid = P.extra[0].id;
  let O = editItemText({}, "website", "title", "hi", "मेरी वेबसाइट", "वेबसाइट + डिजिटल V-Card");
  for (const id of ["software", "whatsapp", "crm"]) O = editItemHidden(O, id, true);
  const add = addItem(O, { hi: "मेरा कोर्स" }, { hi: "कोर्स की डिटेल: {xabc1}\n[MEDIA] {xabc1}" });
  O = add.layer;
  O = { ...O, extraLinks: [{ key: "xabc1", name: "Course PDF", url: "https://example.com/course.pdf" }] };
  let menu = resolveMenu(P, O);
  O = moveItem(O, menu.items.map((i) => i.id), add.id, -1);
  for (let k = 0; k < 8; k++) O = moveItem(O, resolveMenu(P, O).items.map((i) => i.id), add.id, -1);
  // the plan video switched off: its line leaves option 6's answer; the PDF renamed
  O = editLink(O, "planVideo", "off", true, false);
  O = editLink(O, "pdf", "name", "मेरी PDF", "Shubhora presentation PDF");
  menu = resolveMenu(P, O);
  const pctx = { ...ctx, card: { ...card, botMenu: O }, override: { menu: P } };
  const m = menuText({ lang: "hi", seller: "Niteen", cardUrl: links.card, menu: menuFor(pctx) });
  assert.match(m, /1️⃣ मेरा कोर्स\n2️⃣ मेरी वेबसाइट\n3️⃣ Growth Plan \(सब कुछ एक साथ\)\n4️⃣ Direct Selling Plan\n5️⃣ आपको Shubhora क्यों चाहिए\?\n6️⃣ ऑफ़र\n7️⃣ इंसान से बात करें\n/);
  assert.doesNotMatch(m, /CRM|कस्टम सॉफ्टवेयर|8️⃣/);
  const hist = [{ role: "user", content: "hi", at: T0 }, { role: "assistant", content: m, at: T0 }];
  const turn = (t) => agentTurn({ channel: "whatsapp", text: t, history: hist, state: {}, contact: {}, ctx: pctx, now: T0 + 60_000, complete: fakeModel("x").complete });
  let r = await turn("1");
  assert.match(r.reply, /^कोर्स की डिटेल: https:\/\/example\.com\/course\.pdf\n\n.*0 = मेनू\n\[MEDIA\] https:\/\/example\.com\/course\.pdf$/);
  r = await turn("4");
  assert.doesNotMatch(r.reply, /प्लान का वीडियो|drive\.google/, "the switched-off link's line is left out");
  assert.match(r.reply, /\[MEDIA\] https:\/\/shubhora\.com\/api\/stock\/demo\/shubhora-presentation-2026-11\.pdf$/);
  r = await turn("6");
  assert.match(r.reply, /^आज का ऑफ़र 👉 https:\/\/shubhora\.com\/join\/Delhi/, "Super Admin's added option");
  r = await turn("7");
  assert.match(r.alert, /Wants to talk to you/);
  assert.equal(menu.linkList.find((l) => l.key === "pdf").name, "मेरी PDF");
  // a partner's own option is deleted (not hidden); Super Admin's is hidden; bring a hidden one back
  O = editItemHidden(O, add.id, true);
  assert.ok(!(O.extra || []).some((e) => e.id === add.id));
  O = editItemHidden(O, sid, true);
  O = editItemHidden(O, "crm", false);
  const ids = visibleItems(resolveMenu(P, O)).map((i) => i.id);
  assert.equal(ids.at(-1), "human");
  assert.ok(ids.includes("crm") && !ids.includes(sid) && !ids.includes("software"));
  // nine at most
  let big = {};
  for (let k = 0; k < 6; k++) big = addItem(big, { hi: `ज़्यादा ${k}` }).layer;
  assert.equal(visibleItems(resolveMenu({}, big)).length, 9);
  // Super Admin's taken-out option can be brought back by a partner; a link removed is gone
  P = editItemHidden(P, "crm", true);
  assert.equal(resolveMenu(P, {}).items.find((i) => i.id === "crm").hidden, true);
  assert.equal(resolveMenu(P, { items: { crm: { hidden: false } } }).items.find((i) => i.id === "crm").hidden, false);
  assert.equal(removeLink({ extraLinks: [{ key: "xabc1", name: "a", url: "https://a.b" }] }, "xabc1").extraLinks, undefined);
});

test("welcome line and photo, the partner's own 'talk to a person' line, language, name and never-say", async () => {
  let O = editWelcome({}, "hi", "राधे राधे 🙏 {seller} की टीम में आपका स्वागत है।", "x");
  O = editWelcomeImage(O, "https://cdn.example.com/hello.jpg");
  O = editItemText(O, "human", "reply", "hi", "जी, {seller} जी 10 मिनट में कॉल करेंगे 🙏");
  const pctx = { ...ctx, card: { ...card, botMenu: O }, override: {} };
  let r = await agentTurn({ channel: "whatsapp", text: "Hi", history: [], state: {}, contact: {}, ctx: pctx, now: T0, complete: fakeModel("x").complete });
  assert.match(r.reply, /^राधे राधे 🙏 Niteen की टीम में आपका स्वागत है।\nआप किस बारे में जानना चाहते हैं\? \(नंबर भेजें\):\n\n1️⃣ /);
  assert.match(r.reply, /\n\[MEDIA\] https:\/\/cdn\.example\.com\/hello\.jpg$/, "the photo goes with the menu of a new chat");
  const hist = [{ role: "user", content: "Hi", at: T0 }, { role: "assistant", content: r.reply, at: T0 }];
  const again = await agentTurn({ channel: "whatsapp", text: "0", history: hist, state: {}, contact: {}, ctx: pctx, now: T0 + 60_000, complete: fakeModel("x").complete });
  assert.doesNotMatch(again.reply, /\[MEDIA\]/, "not again with '0'");
  assert.doesNotMatch(menuText({ lang: "hi", seller: "Niteen", web: true, menu: menuFor(pctx), pic: true }), /\[MEDIA\]/, "never on the website chat");
  r = await agentTurn({ channel: "whatsapp", text: "8", history: hist, state: {}, contact: {}, ctx: pctx, now: T0 + 60_000, complete: fakeModel("x").complete });
  assert.equal(strip(r.reply), "जी, Niteen जी 10 मिनट में कॉल करेंगे 🙏");
  assert.ok(r.alert);
  // "" takes the photo off even when Shubhora set one; null follows Shubhora again
  const P = { welcomeImage: "https://cdn.example.com/s.jpg" };
  assert.equal(resolveMenu(P, {}).welcomeImage, "https://cdn.example.com/s.jpg");
  assert.equal(resolveMenu(P, editWelcomeImage({}, "")).welcomeImage, "");
  assert.equal(cleanMenuConfig({ welcomeImage: "javascript:alert(1)" }).welcomeImage, undefined);
  // language: English for everyone / English to those who write English
  const en = await agentTurn({ channel: "whatsapp", text: "Hi", history: [], state: {}, contact: {}, ctx: { ...ctx, card: { ...card, botRules: { lang: "en" } } }, now: T0, complete: fakeModel("x").complete });
  assert.match(en.reply, /^Hello! 🙏 I'm Niteen's AI assistant\./);
  const mir = { ...ctx, card: { ...card, botRules: { lang: "mirror" } } };
  assert.match((await agentTurn({ channel: "whatsapp", text: "Hi", history: [], state: {}, contact: {}, ctx: mir, now: T0, complete: fakeModel("x").complete })).reply, /^नमस्ते जी/);
  assert.equal((await agentTurn({ channel: "whatsapp", text: "What is the price of the website plan please", history: [], state: {}, contact: {}, ctx: mir, now: T0, complete: fakeModel("The Website Standard plan is ₹2,999 a year.").complete })).lang, "en");
  // the customer's own language: Gujarati script → Gujarati, kept for a following "ok"; Roman Hindi → Hindi
  const gu = await agentTurn({ channel: "whatsapp", text: "વેબસાઇટ નો ભાવ શું છે?", history: [], state: {}, contact: {}, ctx: mir, now: T0, complete: fakeModel("વેબસાઇટ Standard ₹2,999 વર્ષે છે.").complete });
  assert.equal(gu.lang, "gu");
  const ok = await agentTurn({ channel: "whatsapp", text: "ok", history: [{ role: "user", content: "વેબસાઇટ નો ભાવ શું છે?", at: T0 }, { role: "assistant", content: "વેબસાઇટ Standard ₹2,999 વર્ષે છે.", at: T0 }], state: gu.state, contact: {}, ctx: mir, now: T0 + 60_000, complete: fakeModel("સારું 🙏").complete });
  assert.equal(ok.lang, "gu", "a short ok keeps the chat's language");
  assert.equal((await agentTurn({ channel: "whatsapp", text: "website kitne ki hai", history: [], state: {}, contact: {}, ctx: mir, now: T0, complete: fakeModel("Website Standard ₹2,999 साल का है।").complete })).lang, "hi");
  // without the choice, Gujarati still gets Hindi (the old way)
  assert.equal((await agentTurn({ channel: "whatsapp", text: "વેબસાઇટ નો ભાવ શું છે?", history: [], state: {}, contact: {}, ctx, now: T0, complete: fakeModel("वेबसाइट ₹2,999 साल।").complete })).lang, "hi");
  // name and never-say reach the AI, on top of the playbook
  const m = fakeModel("जी, बताइए।");
  await agentTurn({ channel: "whatsapp", text: "delivery kab tak", history: [], state: {}, contact: {}, ctx: { ...ctx, card: { ...card, botRules: { name: "Priya", never: "Never promise a refund." } } }, now: T0, complete: m.complete });
  assert.match(m.calls[0].system, /^Your own name is Priya[\s\S]*THE SELLER'S OWN RULE — never say or promise any of this[^\n]*Never promise a refund\./);
});

test("menu config is cleaned: unknown items and languages dropped, bad links refused, text capped", () => {
  const c = cleanMenuConfig({ items: { growth: { reply: { hi: "  x  ", fr: "non" } }, bogus: { reply: { hi: "y" } }, crm: { title: { hi: "" } } },
    links: { pdf: "javascript:alert(1)", productVideo: "https://ok.example/v", other: "https://x" } });
  assert.deepEqual(c, { items: { growth: { reply: { hi: "x" } } }, links: { productVideo: "https://ok.example/v" } });
  assert.deepEqual(cleanMenuConfig(null), {});
  assert.equal(cleanMenuConfig({ items: { growth: { reply: { hi: "a".repeat(5000) } } } }).items.growth.reply.hi.length, 1500);
  const r = resolveMenu({ items: { crm: { title: { hi: "S" } } } }, { items: { crm: { title: { hi: "O" } } } });
  assert.equal(r.items.find((i) => i.id === "crm").title.hi, "O");
  assert.equal(r.items.find((i) => i.id === "crm").src.title.hi, "own");
  assert.equal(r.items.find((i) => i.id === "crm").src.title.en, "built-in");
  assert.equal(r.links.pdf, "https://shubhora.com/api/stock/demo/shubhora-presentation-2026-11.pdf");
  assert.equal(fillTemplate("a {join}\nb {pdf}\nc", { join: "J", pdf: "" }), "a J\nc", "a line whose link is empty is dropped");
});

test("links used in replies are remembered", () => {
  assert.deepEqual(linkKeys(`x ${links.join} y ${links.tutorial} [document]`, links).sort(), ["join", "pdf", "tutorial"]);
  assert.equal(strip(callReply("Niteen", "en")), "Sure 🙏 I'll let Niteen know — as soon as Niteen is free, you'll get a call.");
});

/* ---- partner programme switched off (22 Nov 2026): a Shubhora number that sells software and websites only ---- */
test("partner off: seven-option menu without the Direct Selling Plan", () => {
  const m = menuText({ lang: "hi", seller: "JS", cardUrl: links.card, partner: false });
  assert.doesNotMatch(m, /पार्टनर|Direct Selling/);
  assert.match(m, /5️⃣ CRM\n6️⃣ आपको Shubhora क्यों चाहिए\?\n7️⃣ इंसान से बात करें/);
  assert.doesNotMatch(m, /8️⃣/);
  assert.match(menuText({ lang: "hi", seller: "JS", cardUrl: links.card }), /6️⃣ Direct Selling Plan/);
});

test("partner off: the prompt has no plan, a first rule, and the seller's own link", () => {
  const off = { ...card, partnerPlan: false, botFiles: [{ label: "MLM software live demo", url: "https://network.shubhora.com/", kind: "link" }] };
  const sys = buildAgentSystem({ channel: "whatsapp", seller: "JS", card: off, links: { ...links, own: ["https://network.shubhora.com/"] }, override: {}, lang: "hi" });
  assert.match(sys, /^=== FIRST RULE: NO PARTNER PROGRAMME/);
  assert.doesNotMatch(sys, /Matching Bonus|Rank Rewards|Sponsor Bonus/);
  assert.doesNotMatch(sys, new RegExp(links.planVideo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(sys, /network\.shubhora\.com/);
  assert.match(sys, /· 5 CRM · 6 आपको Shubhora क्यों चाहिए\? · 7 इंसान से बात करें\)/);
  assert.doesNotMatch(sys, /Direct Selling Plan\)/);
  // everyone else keeps the plan
  assert.match(buildAgentSystem({ channel: "whatsapp", seller: "Niteen", card, links, override: {}, lang: "hi" }), /PARTNER PROGRAMME/);
});

test("the seller's own link survives cleaning; an invented shubhora.com page still becomes the card", () => {
  const l = { ...links, own: ["https://network.shubhora.com/"] };
  assert.match(cleanLinks("देखिए https://network.shubhora.com/", l), /https:\/\/network\.shubhora\.com\//);
  assert.match(cleanLinks("देखिए https://shubhora.com/made-up", l), new RegExp(links.card));
});

test("partner off: 7 is talk to a person, 8 is nothing, the word 'partner' gets the no-programme answer", async () => {
  const off = { ...card, partnerPlan: false };
  const octx = { ...ctx, card: off };
  const menu = menuText({ lang: "hi", seller: "Niteen", cardUrl: links.card, partner: false });
  const history = [{ role: "user", content: "hi", at: T0 }, { role: "assistant", content: menu, at: T0 }];
  const six = await agentTurn({ channel: "whatsapp", text: "7", history, state: {}, contact: {}, ctx: octx, now: T0 + 60_000, complete: fakeModel("x").complete });
  assert.equal(strip(six.reply), strip(callReply("Niteen", "hi")));
  assert.ok(six.alert);
  const four = await agentTurn({ channel: "whatsapp", text: "4", history, state: {}, contact: {}, ctx: octx, now: T0 + 60_000, complete: fakeModel("x").complete });
  assert.equal(four.reply, optionReply(4, { lang: "hi", seller: "Niteen", links, partner: false }));
  const seven = fakeModel("जी, बताइए 🙂");
  await agentTurn({ channel: "whatsapp", text: "8", history, state: {}, contact: {}, ctx: octx, now: T0 + 60_000, complete: seven.complete });
  assert.equal(seven.calls.length, 1, "no 8th option on this menu");
  const m = fakeModel("ये नंबर सिर्फ़ सॉफ्टवेयर और वेबसाइट के लिए है जी।");
  const p = await agentTurn({ channel: "whatsapp", text: "पार्टनर प्रोग्राम", history, state: {}, contact: {}, ctx: octx, now: T0 + 60_000, complete: m.complete });
  assert.doesNotMatch(p.reply, /Bonus|बोनस/);
  assert.match(m.calls[0].system, /FIRST RULE: NO PARTNER PROGRAMME/);
});
