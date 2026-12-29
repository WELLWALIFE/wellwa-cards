// The languages a CUSTOMER may meet a shop in (29 Dec 2026): the public card / website, the WhatsApp AI, bills and receipts, follow-ups,
// booking and enquiry confirmations. Pure: no imports, shared by the server, the browser, the bridge-facing code and the tests
// (src/lib/langs.test.mjs). The OWNER's app stays English / Hindi (T(en, hi), poster-i18n.tsx) — this file is not about that.
//
//   LANGS / LANG_CODES     the twelve languages, with the native name for a switcher and the name a prompt uses
//   detectLang(text)       which of them a message is written in, by its script (Latin: Hinglish words → hi, else en)
//   tOf(lang)              a SMALL dictionary of customer-facing words (bill words, form labels, buttons, greetings) in every language
//   langInstruction(lang)  the one line every customer-facing AI prompt appends so the answer comes in that language
//   customerLangOf(card)   the shop's setting: one pinned language, or "auto" (the customer's own)
//   publicLangs(card)      which languages the public pages offer (one when pinned, all otherwise)

export type LangCode = "hi" | "en" | "mr" | "gu" | "ta" | "te" | "kn" | "ml" | "bn" | "pa" | "or" | "as";
export type CustomerLang = "auto" | LangCode;

export type LangInfo = {
  code: LangCode;
  /** In its own script, for a switcher. */
  native: string;
  /** In English, for the owner's settings. */
  english: string;
  /** How a prompt names it (script included, so the model does not answer Marathi in Roman letters). */
  ai: string;
  /** The script's Unicode block; null = Latin (Hindi / English are told apart by words, Marathi cannot be told from Hindi). */
  script: RegExp | null;
};

export const LANGS: readonly LangInfo[] = [
  { code: "hi", native: "हिन्दी", english: "Hindi", ai: "Hindi (Devanagari script)", script: /[\u0900-\u097F]/ },
  { code: "en", native: "English", english: "English", ai: "English", script: null },
  { code: "mr", native: "मराठी", english: "Marathi", ai: "Marathi (Devanagari script)", script: null },
  { code: "gu", native: "ગુજરાતી", english: "Gujarati", ai: "Gujarati (Gujarati script)", script: /[\u0A80-\u0AFF]/ },
  { code: "ta", native: "தமிழ்", english: "Tamil", ai: "Tamil (Tamil script)", script: /[\u0B80-\u0BFF]/ },
  { code: "te", native: "తెలుగు", english: "Telugu", ai: "Telugu (Telugu script)", script: /[\u0C00-\u0C7F]/ },
  { code: "kn", native: "ಕನ್ನಡ", english: "Kannada", ai: "Kannada (Kannada script)", script: /[\u0C80-\u0CFF]/ },
  { code: "ml", native: "മലയാളം", english: "Malayalam", ai: "Malayalam (Malayalam script)", script: /[\u0D00-\u0D7F]/ },
  { code: "bn", native: "বাংলা", english: "Bengali", ai: "Bengali (Bengali script)", script: /[\u0980-\u09FF]/ },
  { code: "pa", native: "ਪੰਜਾਬੀ", english: "Punjabi", ai: "Punjabi (Gurmukhi script)", script: /[\u0A00-\u0A7F]/ },
  { code: "or", native: "ଓଡ଼ିଆ", english: "Odia", ai: "Odia (Odia script)", script: /[\u0B00-\u0B7F]/ },
  { code: "as", native: "অসমীয়া", english: "Assamese", ai: "Assamese (Bengali-Assamese script)", script: null },
];
export const LANG_CODES: readonly LangCode[] = LANGS.map((l) => l.code);
const BY_CODE = Object.fromEntries(LANGS.map((l) => [l.code, l])) as Record<LangCode, LangInfo>;

export const isLangCode = (v: unknown): v is LangCode => typeof v === "string" && Object.prototype.hasOwnProperty.call(BY_CODE, v);
export const langInfo = (code: LangCode): LangInfo => BY_CODE[code];
/** A `?lang=` / cookie / body value, or null when it is not one of ours. */
export const langParam = (v: unknown): LangCode | null => (isLangCode(v) ? v : null);

// Only words that are NEVER English (the same list the WhatsApp assistant uses, src/lib/ai-training.ts): "to", "me", "par" once made
// "Do I need TO add…" Hinglish. A false Hinglish match is the costly direction, so the list stays conservative.
const HINGLISH = /\b(kya|kyu|kyun|kyo|hai|hain|haan|nahi|nahin|kaise|kaisa|kaisi|kaun|kaunsa|kitna|kitne|kitni|aap|aapka|aapko|aapke|mujhe|mera|meri|mere|hamara|humara|apna|apni|apne|chahiye|karna|karo|kijiye|kijiyega|batao|bataye|bataiye|hoga|hogi|hota|hoti|sakta|sakti|sakte|zyada|jyada|thoda|accha|acha|theek|thik|bahut|bohot|kimat|daam|sasta|mehnga|wala|wali|milega|milegi|dijiye|chalega|lagega|krna|kro|bhejo|bhej|bhejiye|bhejna|dikhao|dikhaiye|dikhana|dekho|dekhna|dekhiye|suniye|sunao|batana|lena|leni|dena|deni|lunga|lungi|dunga|dungi|milta|milti|chahta|chahti|chahte|jaldi|sirf|saath|sath|paisa|paise|rupaye|rupay|mahina|mahine|hafta|hafte|parso|shaam|subah|dopahar|kharcha|kharida|kharidna|khareed|leke|deke|karke|hokar|wahan|yahan|idhar|udhar|andar|bahar|upar|neeche|pehle|pehale|baad|turant|dhanyawad|shukriya|namaste|namaskar|bhaiya|bhai|didi|ji)\b/i;

/**
 * The language a customer wrote in. By script first: Devanagari → hi (Marathi shares it; the WhatsApp AI still mirrors the customer's
 * words because the prompt gets the message itself), Urdu letters → hi (spoken Hindustani, our customers read Devanagari), the Bengali
 * block → as when it holds an Assamese-only letter (ৰ, ৱ), else bn. Latin letters: Hinglish words → hi, else en. Empty → en.
 */
export function detectLang(text: string | null | undefined): LangCode {
  const t = String(text ?? "").trim();
  if (!t) return "en";
  // The danda । ॥ (U+0964, U+0965) sits in the Devanagari block but ends sentences in Bengali, Odia, Assamese and Punjabi too: left out.
  if (/[\u0900-\u0963\u0966-\u097F\u0600-\u06FF]/.test(t)) return "hi";
  if (/[\u0980-\u09FF]/.test(t)) return /[\u09F0\u09F1]/.test(t) ? "as" : "bn";
  for (const l of LANGS) if (l.script && l.code !== "hi" && l.code !== "bn" && l.script.test(t)) return l.code;
  return HINGLISH.test(t) ? "hi" : "en";
}

/** The customer wrote Hindi in Roman letters ("aap", "kya"): the AI answers the same way when the shop says "mirror". */
export const isHinglish = (text: string | null | undefined): boolean => { const t = String(text ?? "").trim(); return !!t && !/[^\u0000-\u024F\u2000-\u206F\u20B9\uFE0F\u{1F000}-\u{1FFFF}]/u.test(t) && HINGLISH.test(t); };

/**
 * A code for the language names the older helpers return ("Hindi (Devanagari script)", "Gujarati", "Hinglish — Hindi words written in
 * Roman…", "Punjabi (Gurmukhi)"): null when it is none of ours (Urdu, Nepali).
 */
export function langFromName(name: string | null | undefined): LangCode | null {
  const n = String(name ?? "").toLowerCase();
  if (!n) return null;
  if (/^hinglish|^hindi/.test(n)) return "hi";
  if (/^english/.test(n)) return "en";
  if (/^marathi/.test(n)) return "mr";
  if (/^gujarati/.test(n)) return "gu";
  if (/^tamil/.test(n)) return "ta";
  if (/^telugu/.test(n)) return "te";
  if (/^kannada/.test(n)) return "kn";
  if (/^malayalam/.test(n)) return "ml";
  if (/^bengali|^bangla/.test(n)) return "bn";
  if (/^punjabi/.test(n)) return "pa";
  if (/^odia|^oriya/.test(n)) return "or";
  if (/^assamese/.test(n)) return "as";
  return null;
}

/* ---------------- the small dictionary ---------------- */

export type Words = {
  hello: string; thankYou: string;
  /** {shop} */ thanksShopping: string;
  bill: string; estimate: string; returnWord: string; receipt: string;
  date: string; item: string; qty: string; rate: string; amount: string; total: string; discount: string;
  paid: string; balanceDue: string; fullyPaid: string; seeBill: string;
  name: string; phone: string; message: string; send: string; sending: string; sent: string;
  book: string; enquire: string; orderOnWhatsApp: string; call: string; whatsapp: string; address: string; timings: string;
  yourName: string; yourMessage: string; required: string;
  /** {shop} */ gotMessage: string;
  /** {shop} {what} {when} */ bookingGot: string;
  changeReply: string; language: string;
  /** {n} */ points: string;
  free: string;
  /** After a customer's first name ("राम जी"); "" where the language puts nothing there. */
  ji: string;
  stopLine: string;
};

const DICT: Record<LangCode, Words> = {
  hi: {
    hello: "नमस्ते", thankYou: "धन्यवाद", thanksShopping: "{shop} से खरीदारी के लिए धन्यवाद।",
    bill: "बिल", estimate: "एस्टीमेट", returnWord: "वापसी", receipt: "रसीद",
    date: "तारीख", item: "सामान", qty: "मात्रा", rate: "दर", amount: "रकम", total: "कुल", discount: "छूट",
    paid: "भुगतान हुआ", balanceDue: "बाकी", fullyPaid: "पूरा भुगतान मिल गया ✅", seeBill: "बिल देखें",
    name: "नाम", phone: "मोबाइल नंबर", message: "संदेश", send: "भेजें", sending: "भेज रहे हैं…", sent: "भेज दिया ✅",
    book: "बुक करें", enquire: "पूछें", orderOnWhatsApp: "WhatsApp पर ऑर्डर करें", call: "कॉल करें", whatsapp: "WhatsApp करें", address: "पता", timings: "समय",
    yourName: "आपका नाम", yourMessage: "आपका संदेश", required: "ज़रूरी",
    gotMessage: "{shop} को आपका संदेश मिल गया है। हम जल्द जवाब देंगे।",
    bookingGot: "{shop} को आपकी बुकिंग मिल गई है: {what}, {when}।",
    changeReply: "कुछ बदलना हो तो इसी चैट में लिख दें।", language: "भाषा", points: "{n} पॉइंट", free: "मुफ़्त", ji: " जी",
    stopLine: "(message बंद करने के लिए STOP लिखें)",
  },
  en: {
    hello: "Hello", thankYou: "Thank you", thanksShopping: "Thank you for shopping at {shop}.",
    bill: "Bill", estimate: "Estimate", returnWord: "Return", receipt: "Receipt",
    date: "Date", item: "Item", qty: "Qty", rate: "Rate", amount: "Amount", total: "Total", discount: "Discount",
    paid: "Paid", balanceDue: "Balance due", fullyPaid: "Fully paid ✅", seeBill: "See the bill",
    name: "Name", phone: "Mobile number", message: "Message", send: "Send", sending: "Sending…", sent: "Sent ✅",
    book: "Book", enquire: "Enquire", orderOnWhatsApp: "Order on WhatsApp", call: "Call", whatsapp: "WhatsApp", address: "Address", timings: "Timings",
    yourName: "Your name", yourMessage: "Your message", required: "Required",
    gotMessage: "{shop} got your message and will reply soon.",
    bookingGot: "{shop} got your booking: {what}, {when}.",
    changeReply: "To change anything, just reply in this chat.", language: "Language", points: "{n} points", free: "Free", ji: "",
    stopLine: "(Reply STOP to stop these messages)",
  },
  mr: {
    hello: "नमस्कार", thankYou: "धन्यवाद", thanksShopping: "{shop} येथून खरेदी केल्याबद्दल धन्यवाद.",
    bill: "बिल", estimate: "अंदाजपत्रक", returnWord: "परतावा", receipt: "पावती",
    date: "दिनांक", item: "वस्तू", qty: "नग", rate: "दर", amount: "रक्कम", total: "एकूण", discount: "सूट",
    paid: "दिले", balanceDue: "शिल्लक", fullyPaid: "पूर्ण रक्कम मिळाली ✅", seeBill: "बिल पहा",
    name: "नाव", phone: "मोबाइल नंबर", message: "संदेश", send: "पाठवा", sending: "पाठवत आहे…", sent: "पाठवले ✅",
    book: "बुक करा", enquire: "विचारा", orderOnWhatsApp: "WhatsApp वर ऑर्डर करा", call: "कॉल करा", whatsapp: "WhatsApp करा", address: "पत्ता", timings: "वेळ",
    yourName: "तुमचे नाव", yourMessage: "तुमचा संदेश", required: "आवश्यक",
    gotMessage: "{shop} ला तुमचा संदेश मिळाला आहे. आम्ही लवकरच उत्तर देऊ.",
    bookingGot: "{shop} ला तुमचे बुकिंग मिळाले आहे: {what}, {when}.",
    changeReply: "काही बदलायचे असल्यास याच चॅटमध्ये लिहा.", language: "भाषा", points: "{n} पॉइंट", free: "मोफत", ji: " जी",
    stopLine: "(मेसेज बंद करण्यासाठी STOP लिहा)",
  },
  gu: {
    hello: "નમસ્તે", thankYou: "આભાર", thanksShopping: "{shop} પરથી ખરીદી કરવા બદલ આભાર.",
    bill: "બિલ", estimate: "અંદાજ", returnWord: "પરત", receipt: "રસીદ",
    date: "તારીખ", item: "વસ્તુ", qty: "જથ્થો", rate: "દર", amount: "રકમ", total: "કુલ", discount: "ડિસ્કાઉન્ટ",
    paid: "ચૂકવેલ", balanceDue: "બાકી", fullyPaid: "પૂરી ચુકવણી મળી ગઈ ✅", seeBill: "બિલ જુઓ",
    name: "નામ", phone: "મોબાઇલ નંબર", message: "સંદેશ", send: "મોકલો", sending: "મોકલી રહ્યા છીએ…", sent: "મોકલાઈ ગયું ✅",
    book: "બુક કરો", enquire: "પૂછો", orderOnWhatsApp: "WhatsApp પર ઓર્ડર કરો", call: "કૉલ કરો", whatsapp: "WhatsApp કરો", address: "સરનામું", timings: "સમય",
    yourName: "તમારું નામ", yourMessage: "તમારો સંદેશ", required: "જરૂરી",
    gotMessage: "{shop} ને તમારો સંદેશ મળી ગયો છે. અમે જલદી જવાબ આપીશું.",
    bookingGot: "{shop} ને તમારું બુકિંગ મળી ગયું છે: {what}, {when}.",
    changeReply: "કંઈ બદલવું હોય તો આ જ ચેટમાં લખો.", language: "ભાષા", points: "{n} પોઇન્ટ", free: "મફત", ji: " જી",
    stopLine: "(મેસેજ બંધ કરવા STOP લખો)",
  },
  ta: {
    hello: "வணக்கம்", thankYou: "நன்றி", thanksShopping: "{shop}-இல் வாங்கியதற்கு நன்றி.",
    bill: "பில்", estimate: "மதிப்பீடு", returnWord: "திரும்பப் பெறுதல்", receipt: "ரசீது",
    date: "தேதி", item: "பொருள்", qty: "அளவு", rate: "விலை", amount: "தொகை", total: "மொத்தம்", discount: "தள்ளுபடி",
    paid: "செலுத்தியது", balanceDue: "நிலுவை", fullyPaid: "முழுத் தொகையும் பெறப்பட்டது ✅", seeBill: "பில்லைப் பார்க்க",
    name: "பெயர்", phone: "மொபைல் எண்", message: "செய்தி", send: "அனுப்பு", sending: "அனுப்புகிறது…", sent: "அனுப்பப்பட்டது ✅",
    book: "முன்பதிவு செய்க", enquire: "கேளுங்கள்", orderOnWhatsApp: "WhatsApp-இல் ஆர்டர் செய்க", call: "அழைக்க", whatsapp: "WhatsApp செய்க", address: "முகவரி", timings: "நேரம்",
    yourName: "உங்கள் பெயர்", yourMessage: "உங்கள் செய்தி", required: "அவசியம்",
    gotMessage: "{shop} உங்கள் செய்தியைப் பெற்றது. விரைவில் பதிலளிக்கிறோம்.",
    bookingGot: "{shop} உங்கள் முன்பதிவைப் பெற்றது: {what}, {when}.",
    changeReply: "ஏதேனும் மாற்ற வேண்டுமெனில் இதே அரட்டையில் எழுதுங்கள்.", language: "மொழி", points: "{n} புள்ளிகள்", free: "இலவசம்", ji: "",
    stopLine: "(செய்திகளை நிறுத்த STOP என எழுதுங்கள்)",
  },
  te: {
    hello: "నమస్కారం", thankYou: "ధన్యవాదాలు", thanksShopping: "{shop}లో కొనుగోలు చేసినందుకు ధన్యవాదాలు.",
    bill: "బిల్లు", estimate: "అంచనా", returnWord: "వాపసు", receipt: "రసీదు",
    date: "తేదీ", item: "వస్తువు", qty: "పరిమాణం", rate: "ధర", amount: "మొత్తం", total: "మొత్తం", discount: "తగ్గింపు",
    paid: "చెల్లించారు", balanceDue: "బాకీ", fullyPaid: "పూర్తిగా చెల్లించారు ✅", seeBill: "బిల్లు చూడండి",
    name: "పేరు", phone: "మొబైల్ నంబర్", message: "సందేశం", send: "పంపండి", sending: "పంపుతున్నాం…", sent: "పంపబడింది ✅",
    book: "బుక్ చేయండి", enquire: "అడగండి", orderOnWhatsApp: "WhatsAppలో ఆర్డర్ చేయండి", call: "కాల్ చేయండి", whatsapp: "WhatsApp చేయండి", address: "చిరునామా", timings: "సమయం",
    yourName: "మీ పేరు", yourMessage: "మీ సందేశం", required: "తప్పనిసరి",
    gotMessage: "{shop}కి మీ సందేశం అందింది. త్వరలో సమాధానం ఇస్తాము.",
    bookingGot: "{shop}కి మీ బుకింగ్ అందింది: {what}, {when}.",
    changeReply: "ఏదైనా మార్చాలంటే ఇదే చాట్‌లో రాయండి.", language: "భాష", points: "{n} పాయింట్లు", free: "ఉచితం", ji: " గారు",
    stopLine: "(సందేశాలు ఆపడానికి STOP అని రాయండి)",
  },
  kn: {
    hello: "ನಮಸ್ಕಾರ", thankYou: "ಧನ್ಯವಾದಗಳು", thanksShopping: "{shop} ನಲ್ಲಿ ಖರೀದಿಸಿದ್ದಕ್ಕಾಗಿ ಧನ್ಯವಾದಗಳು.",
    bill: "ಬಿಲ್", estimate: "ಅಂದಾಜು", returnWord: "ಹಿಂತಿರುಗಿಸುವಿಕೆ", receipt: "ರಸೀದಿ",
    date: "ದಿನಾಂಕ", item: "ವಸ್ತು", qty: "ಪ್ರಮಾಣ", rate: "ದರ", amount: "ಮೊತ್ತ", total: "ಒಟ್ಟು", discount: "ರಿಯಾಯಿತಿ",
    paid: "ಪಾವತಿಸಲಾಗಿದೆ", balanceDue: "ಬಾಕಿ", fullyPaid: "ಪೂರ್ಣ ಪಾವತಿ ಆಗಿದೆ ✅", seeBill: "ಬಿಲ್ ನೋಡಿ",
    name: "ಹೆಸರು", phone: "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ", message: "ಸಂದೇಶ", send: "ಕಳುಹಿಸಿ", sending: "ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ…", sent: "ಕಳುಹಿಸಲಾಗಿದೆ ✅",
    book: "ಬುಕ್ ಮಾಡಿ", enquire: "ಕೇಳಿ", orderOnWhatsApp: "WhatsApp ನಲ್ಲಿ ಆರ್ಡರ್ ಮಾಡಿ", call: "ಕರೆ ಮಾಡಿ", whatsapp: "WhatsApp ಮಾಡಿ", address: "ವಿಳಾಸ", timings: "ಸಮಯ",
    yourName: "ನಿಮ್ಮ ಹೆಸರು", yourMessage: "ನಿಮ್ಮ ಸಂದೇಶ", required: "ಅಗತ್ಯ",
    gotMessage: "{shop} ಗೆ ನಿಮ್ಮ ಸಂದೇಶ ತಲುಪಿದೆ. ಶೀಘ್ರದಲ್ಲೇ ಉತ್ತರಿಸುತ್ತೇವೆ.",
    bookingGot: "{shop} ಗೆ ನಿಮ್ಮ ಬುಕಿಂಗ್ ತಲುಪಿದೆ: {what}, {when}.",
    changeReply: "ಏನಾದರೂ ಬದಲಾಯಿಸಬೇಕಾದರೆ ಇದೇ ಚಾಟ್‌ನಲ್ಲಿ ಬರೆಯಿರಿ.", language: "ಭಾಷೆ", points: "{n} ಪಾಯಿಂಟ್‌ಗಳು", free: "ಉಚಿತ", ji: " ಅವರೇ",
    stopLine: "(ಸಂದೇಶ ನಿಲ್ಲಿಸಲು STOP ಎಂದು ಬರೆಯಿರಿ)",
  },
  ml: {
    hello: "നമസ്കാരം", thankYou: "നന്ദി", thanksShopping: "{shop}-ൽ നിന്ന് വാങ്ങിയതിന് നന്ദി.",
    bill: "ബിൽ", estimate: "എസ്റ്റിമേറ്റ്", returnWord: "മടക്കം", receipt: "രസീത്",
    date: "തീയതി", item: "ഇനം", qty: "എണ്ണം", rate: "നിരക്ക്", amount: "തുക", total: "ആകെ", discount: "കിഴിവ്",
    paid: "അടച്ചു", balanceDue: "ബാക്കി", fullyPaid: "മുഴുവൻ തുകയും ലഭിച്ചു ✅", seeBill: "ബിൽ കാണുക",
    name: "പേര്", phone: "മൊബൈൽ നമ്പർ", message: "സന്ദേശം", send: "അയയ്ക്കുക", sending: "അയയ്ക്കുന്നു…", sent: "അയച്ചു ✅",
    book: "ബുക്ക് ചെയ്യുക", enquire: "അന്വേഷിക്കുക", orderOnWhatsApp: "WhatsApp-ൽ ഓർഡർ ചെയ്യുക", call: "വിളിക്കുക", whatsapp: "WhatsApp ചെയ്യുക", address: "വിലാസം", timings: "സമയം",
    yourName: "നിങ്ങളുടെ പേര്", yourMessage: "നിങ്ങളുടെ സന്ദേശം", required: "നിർബന്ധം",
    gotMessage: "{shop}-ന് നിങ്ങളുടെ സന്ദേശം ലഭിച്ചു. ഉടൻ മറുപടി നൽകാം.",
    bookingGot: "{shop}-ന് നിങ്ങളുടെ ബുക്കിംഗ് ലഭിച്ചു: {what}, {when}.",
    changeReply: "എന്തെങ്കിലും മാറ്റണമെങ്കിൽ ഇതേ ചാറ്റിൽ എഴുതുക.", language: "ഭാഷ", points: "{n} പോയിന്റ്", free: "സൗജന്യം", ji: "",
    stopLine: "(സന്ദേശങ്ങൾ നിർത്താൻ STOP എന്ന് എഴുതുക)",
  },
  bn: {
    hello: "নমস্কার", thankYou: "ধন্যবাদ", thanksShopping: "{shop} থেকে কেনাকাটার জন্য ধন্যবাদ।",
    bill: "বিল", estimate: "আনুমানিক হিসাব", returnWord: "ফেরত", receipt: "রসিদ",
    date: "তারিখ", item: "পণ্য", qty: "পরিমাণ", rate: "দর", amount: "টাকা", total: "মোট", discount: "ছাড়",
    paid: "পরিশোধিত", balanceDue: "বাকি", fullyPaid: "সম্পূর্ণ পরিশোধিত ✅", seeBill: "বিল দেখুন",
    name: "নাম", phone: "মোবাইল নম্বর", message: "বার্তা", send: "পাঠান", sending: "পাঠানো হচ্ছে…", sent: "পাঠানো হয়েছে ✅",
    book: "বুক করুন", enquire: "জিজ্ঞাসা করুন", orderOnWhatsApp: "WhatsApp-এ অর্ডার করুন", call: "কল করুন", whatsapp: "WhatsApp করুন", address: "ঠিকানা", timings: "সময়",
    yourName: "আপনার নাম", yourMessage: "আপনার বার্তা", required: "আবশ্যক",
    gotMessage: "{shop} আপনার বার্তা পেয়েছে। শীঘ্রই উত্তর দেব।",
    bookingGot: "{shop} আপনার বুকিং পেয়েছে: {what}, {when}।",
    changeReply: "কিছু বদলাতে হলে এই চ্যাটেই লিখুন।", language: "ভাষা", points: "{n} পয়েন্ট", free: "বিনামূল্যে", ji: "",
    stopLine: "(বার্তা বন্ধ করতে STOP লিখুন)",
  },
  pa: {
    hello: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", thankYou: "ਧੰਨਵਾਦ", thanksShopping: "{shop} ਤੋਂ ਖਰੀਦਦਾਰੀ ਲਈ ਧੰਨਵਾਦ।",
    bill: "ਬਿੱਲ", estimate: "ਅੰਦਾਜ਼ਾ", returnWord: "ਵਾਪਸੀ", receipt: "ਰਸੀਦ",
    date: "ਤਾਰੀਖ", item: "ਵਸਤੂ", qty: "ਮਾਤਰਾ", rate: "ਰੇਟ", amount: "ਰਕਮ", total: "ਕੁੱਲ", discount: "ਛੋਟ",
    paid: "ਭੁਗਤਾਨ ਹੋਇਆ", balanceDue: "ਬਾਕੀ", fullyPaid: "ਪੂਰਾ ਭੁਗਤਾਨ ਮਿਲ ਗਿਆ ✅", seeBill: "ਬਿੱਲ ਵੇਖੋ",
    name: "ਨਾਮ", phone: "ਮੋਬਾਈਲ ਨੰਬਰ", message: "ਸੁਨੇਹਾ", send: "ਭੇਜੋ", sending: "ਭੇਜ ਰਹੇ ਹਾਂ…", sent: "ਭੇਜ ਦਿੱਤਾ ✅",
    book: "ਬੁੱਕ ਕਰੋ", enquire: "ਪੁੱਛੋ", orderOnWhatsApp: "WhatsApp 'ਤੇ ਆਰਡਰ ਕਰੋ", call: "ਕਾਲ ਕਰੋ", whatsapp: "WhatsApp ਕਰੋ", address: "ਪਤਾ", timings: "ਸਮਾਂ",
    yourName: "ਤੁਹਾਡਾ ਨਾਮ", yourMessage: "ਤੁਹਾਡਾ ਸੁਨੇਹਾ", required: "ਜ਼ਰੂਰੀ",
    gotMessage: "{shop} ਨੂੰ ਤੁਹਾਡਾ ਸੁਨੇਹਾ ਮਿਲ ਗਿਆ ਹੈ। ਅਸੀਂ ਜਲਦੀ ਜਵਾਬ ਦੇਵਾਂਗੇ।",
    bookingGot: "{shop} ਨੂੰ ਤੁਹਾਡੀ ਬੁਕਿੰਗ ਮਿਲ ਗਈ ਹੈ: {what}, {when}।",
    changeReply: "ਕੁਝ ਬਦਲਣਾ ਹੋਵੇ ਤਾਂ ਇਸੇ ਚੈਟ ਵਿੱਚ ਲਿਖੋ।", language: "ਭਾਸ਼ਾ", points: "{n} ਪੁਆਇੰਟ", free: "ਮੁਫ਼ਤ", ji: " ਜੀ",
    stopLine: "(ਸੁਨੇਹੇ ਬੰਦ ਕਰਨ ਲਈ STOP ਲਿਖੋ)",
  },
  or: {
    hello: "ନମସ୍କାର", thankYou: "ଧନ୍ୟବାଦ", thanksShopping: "{shop} ରୁ କିଣିବା ପାଇଁ ଧନ୍ୟବାଦ।",
    bill: "ବିଲ୍", estimate: "ଆକଳନ", returnWord: "ଫେରସ୍ତ", receipt: "ରସିଦ",
    date: "ତାରିଖ", item: "ଜିନିଷ", qty: "ପରିମାଣ", rate: "ଦର", amount: "ରାଶି", total: "ମୋଟ", discount: "ରିହାତି",
    paid: "ପ୍ରଦତ୍ତ", balanceDue: "ବାକି", fullyPaid: "ସମ୍ପୂର୍ଣ୍ଣ ଦେୟ ମିଳିଲା ✅", seeBill: "ବିଲ୍ ଦେଖନ୍ତୁ",
    name: "ନାମ", phone: "ମୋବାଇଲ୍ ନମ୍ବର", message: "ବାର୍ତ୍ତା", send: "ପଠାନ୍ତୁ", sending: "ପଠାଯାଉଛି…", sent: "ପଠାଗଲା ✅",
    book: "ବୁକ୍ କରନ୍ତୁ", enquire: "ପଚାରନ୍ତୁ", orderOnWhatsApp: "WhatsApp ରେ ଅର୍ଡର କରନ୍ତୁ", call: "କଲ୍ କରନ୍ତୁ", whatsapp: "WhatsApp କରନ୍ତୁ", address: "ଠିକଣା", timings: "ସମୟ",
    yourName: "ଆପଣଙ୍କ ନାମ", yourMessage: "ଆପଣଙ୍କ ବାର୍ତ୍ତା", required: "ଆବଶ୍ୟକ",
    gotMessage: "{shop} ଆପଣଙ୍କ ବାର୍ତ୍ତା ପାଇଛି। ଶୀଘ୍ର ଉତ୍ତର ଦେବୁ।",
    bookingGot: "{shop} ଆପଣଙ୍କ ବୁକିଂ ପାଇଛି: {what}, {when}।",
    changeReply: "କିଛି ବଦଳାଇବାକୁ ହେଲେ ଏହି ଚାଟ୍‌ରେ ଲେଖନ୍ତୁ।", language: "ଭାଷା", points: "{n} ପଏଣ୍ଟ", free: "ମାଗଣା", ji: "",
    stopLine: "(ମେସେଜ୍ ବନ୍ଦ କରିବାକୁ STOP ଲେଖନ୍ତୁ)",
  },
  as: {
    hello: "নমস্কাৰ", thankYou: "ধন্যবাদ", thanksShopping: "{shop}ৰ পৰা কিনাৰ বাবে ধন্যবাদ।",
    bill: "বিল", estimate: "আনুমানিক হিচাপ", returnWord: "ঘূৰাই দিয়া", receipt: "ৰচিদ",
    date: "তাৰিখ", item: "বস্তু", qty: "পৰিমাণ", rate: "দৰ", amount: "টকা", total: "মুঠ", discount: "ৰেহাই",
    paid: "পৰিশোধিত", balanceDue: "বাকী", fullyPaid: "সম্পূৰ্ণ পৰিশোধ হ'ল ✅", seeBill: "বিল চাওক",
    name: "নাম", phone: "ম'বাইল নম্বৰ", message: "বাৰ্তা", send: "পঠিয়াওক", sending: "পঠিওৱা হৈছে…", sent: "পঠিওৱা হ'ল ✅",
    book: "বুক কৰক", enquire: "সোধক", orderOnWhatsApp: "WhatsAppত অৰ্ডাৰ কৰক", call: "কল কৰক", whatsapp: "WhatsApp কৰক", address: "ঠিকনা", timings: "সময়",
    yourName: "আপোনাৰ নাম", yourMessage: "আপোনাৰ বাৰ্তা", required: "প্ৰয়োজনীয়",
    gotMessage: "{shop}এ আপোনাৰ বাৰ্তা পাইছে। সোনকালে উত্তৰ দিম।",
    bookingGot: "{shop}এ আপোনাৰ বুকিং পাইছে: {what}, {when}।",
    changeReply: "কিবা সলনি কৰিব লাগিলে এই চেটতে লিখক।", language: "ভাষা", points: "{n} পইণ্ট", free: "বিনামূলীয়া", ji: "",
    stopLine: "(বাৰ্তা বন্ধ কৰিবলৈ STOP লিখক)",
  },
};
export const WORD_KEYS = Object.keys(DICT.en) as (keyof Words)[];

/** The customer-facing words in one language (English for anything that is not one of ours). */
export const tOf = (lang: string | null | undefined): Words => DICT[isLangCode(lang) ? lang : "en"];

/** "{shop} got your message" with its values in; a placeholder with no value is left blank. */
export const fill = (template: string, v: Record<string, string | number | null | undefined>): string =>
  template.replace(/\{(\w+)\}/g, (_m, k: string) => String(v[k] ?? "")).replace(/[ \t]{2,}/g, " ").trim();

/** "नमस्ते राम जी 🙏" / "Hello Ram 🙏" / "வணக்கம் Ram 🙏": the greeting line that opens a message to a customer. */
export function greeting(lang: string | null | undefined, name?: string | null): string {
  const w = tOf(lang), first = String(name ?? "").trim().split(/\s+/)[0] || "";
  return `${w.hello}${first ? ` ${first}${w.ji}` : ""} 🙏`;
}

/* ---------------- prompts ---------------- */

const HINDI_WAY = "Devanagari script, but the words people actually SPEAK (Hinglish), never textbook Hindi: प्राइस (not मूल्य), डिलीवरी, ऑर्डर, टाइम, बुकिंग, फ़ोटो, लिंक, कॉल. Never Hindi in Roman letters.";

/**
 * The one line a customer-facing prompt appends (website intro, product lines, WhatsApp replies, follow-ups) so the text comes in
 * this language. Not for the owner's own screens.
 */
export function langInstruction(lang: string | null | undefined): string {
  const l = isLangCode(lang) ? lang : "en";
  const name = BY_CODE[l].ai;
  if (l === "en") return "Write in simple Indian English: short sentences, everyday words.";
  const how = l === "hi" ? HINDI_WAY : `Natural, everyday ${BY_CODE[l].english} as people speak it in India, not textbook language; common English words people use anyway (WhatsApp, booking, offer, photo) may stay in English letters.`;
  return `Write in ${name}. ${how} Brand names, model names, app names, links, numbers and prices stay exactly as they are. Never answer in another language or script.`;
}

/* ---------------- the shop's setting ---------------- */

/** The shop's "customers' language": one pinned language, or "auto" (the customer's own language — the website's switcher, the
 *  script of a WhatsApp message). Unset = auto, which is how every shop worked before this setting. */
export function customerLangOf(card: { customerLang?: string | null } | null | undefined): CustomerLang {
  const v = card?.customerLang;
  return isLangCode(v) ? v : "auto";
}
/** The pinned language, or null for auto. */
export const pinnedLang = (card: { customerLang?: string | null } | null | undefined): LangCode | null => { const v = customerLangOf(card); return v === "auto" ? null : v; };

/** Which languages the public card / website offers: the pinned one alone (no switcher), else every one (the switcher). */
export function publicLangs(card: { customerLang?: string | null } | null | undefined): LangCode[] {
  const pin = pinnedLang(card);
  return pin ? [pin] : [...LANG_CODES];
}

/** The language a message to THIS customer goes in: what the shop pinned; else the customer's own (leads.lang, or the script of what
 *  they wrote); else the shop's card language (Hindi unless the card is English). */
export function customerLang(o: { card?: { customerLang?: string | null; language?: string | null } | null; leadLang?: string | null; wrote?: string | null }): LangCode {
  const pin = pinnedLang(o.card);
  if (pin) return pin;
  if (isLangCode(o.leadLang)) return o.leadLang;
  if (o.wrote?.trim()) { const d = detectLang(o.wrote); if (d !== "en") return d; }
  return o.card?.language === "en" ? "en" : "hi";
}
