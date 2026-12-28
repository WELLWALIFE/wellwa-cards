// Ready message templates for the official WhatsApp number (Templates tab of src/components/wa-cloud-panel.tsx). Meta approves a
// template before it may be sent after 24 h of silence or in a broadcast; typing one from nothing stops most shops. These are written
// the way Meta passes them: one {{n}} per variable with an example each, a short footer, a plain quick reply. Pure data + two helpers;
// the Templates tab fills its form from one of these and the owner presses "Submit for approval" as before.
export type LibKind = "festival" | "offer" | "restock" | "payment" | "booking" | "thanks";
export type LibLang = "hi" | "en";
export type LibTemplate = {
  key: string;                 // "festival_diwali_hi": unique, and the template's name in Meta (lowercase, _)
  kind: LibKind;
  lang: LibLang;
  title: string;               // what the owner sees in the picker, in that language
  category: "MARKETING" | "UTILITY";
  body: string;                // {{1}} = customer's first name, the rest as `vars` says
  vars: string[];              // what each {{n}} is, in order, for the picker and the broadcast's param mapping (name | city | custom:<label>)
  examples: string[];          // one per {{n}}, for Meta's review
  footer?: string;
  buttons?: { type: "QUICK_REPLY"; text: string }[];
  works?: string[];            // shop kinds this fits best (words of the work list); none = every shop
};

export const KIND_WORDS: Record<LibKind, { en: string; hi: string }> = {
  festival: { en: "Festival wishes", hi: "त्योहार की शुभकामना" },
  offer: { en: "Offer / sale", hi: "ऑफ़र / सेल" },
  restock: { en: "New stock arrived", hi: "नया माल आया" },
  payment: { en: "Payment reminder", hi: "पेमेंट याद दिलाना" },
  booking: { en: "Booking reminder", hi: "बुकिंग याद दिलाना" },
  thanks: { en: "Thank you after a purchase", hi: "खरीद के बाद धन्यवाद" },
};

const STOP_EN = "Reply STOP to opt out", STOP_HI = "बंद करने के लिए STOP लिखें";
const T = (key: string, kind: LibKind, lang: LibLang, title: string, category: LibTemplate["category"], body: string, vars: string[], examples: string[], more: Partial<LibTemplate> = {}): LibTemplate =>
  ({ key, kind, lang, title, category, body, vars, examples, footer: lang === "hi" ? STOP_HI : STOP_EN, ...more });

export const LIBRARY: LibTemplate[] = [
  // festivals: {{1}} name, {{2}} festival, {{3}} shop
  T("festival_wish_hi", "festival", "hi", "त्योहार की शुभकामना + ऑफ़र", "MARKETING",
    "नमस्ते {{1}} जी! {{2}} की हार्दिक शुभकामनाएँ 🪔\n{{3}} की तरफ़ से इस त्योहार पर ख़ास ऑफ़र है। आज ही आइए या इसी नंबर पर जवाब दें।",
    ["name", "custom:त्योहार", "custom:दुकान का नाम"], ["राजेश", "दीपावली", "शुभ ज्वेलर्स"], { buttons: [{ type: "QUICK_REPLY", text: "ऑफ़र बताइए" }] }),
  T("festival_wish_en", "festival", "en", "Festival wishes + offer", "MARKETING",
    "Namaste {{1}} ji! Warm wishes for {{2}} 🪔\n{{3}} has a special festive offer for you. Visit us or reply here to know more.",
    ["name", "custom:festival", "custom:shop name"], ["Rajesh", "Diwali", "Shubh Jewellers"], { buttons: [{ type: "QUICK_REPLY", text: "Tell me the offer" }] }),
  // offers: {{1}} name, {{2}} offer line, {{3}} last date
  T("offer_sale_hi", "offer", "hi", "सेल / छूट की ख़बर", "MARKETING",
    "नमस्ते {{1}} जी! हमारे यहाँ {{2}} 🎉\nऑफ़र {{3}} तक ही है। जवाब दें या दुकान पर आइए।",
    ["name", "custom:ऑफ़र (जैसे 'साड़ियों पर 20% छूट')", "custom:आख़िरी तारीख़"], ["सीमा", "साड़ियों पर 20% छूट", "15 जनवरी"], { buttons: [{ type: "QUICK_REPLY", text: "मुझे चाहिए" }, { type: "QUICK_REPLY", text: "और बताइए" }] }),
  T("offer_sale_en", "offer", "en", "Sale / discount news", "MARKETING",
    "Hi {{1}}! {{2}} at our store 🎉\nOffer valid till {{3}}. Reply here or visit us.",
    ["name", "custom:offer (e.g. '20% off on sarees')", "custom:last date"], ["Seema", "20% off on sarees", "15 January"], { buttons: [{ type: "QUICK_REPLY", text: "I want this" }, { type: "QUICK_REPLY", text: "Tell me more" }] }),
  // restock: {{1}} name, {{2}} what came
  T("restock_new_hi", "restock", "hi", "नया माल आ गया", "MARKETING",
    "नमस्ते {{1}} जी! {{2}} का नया स्टॉक आ गया है ✨\nसबसे पहले देखने के लिए आज ही आइए, या फ़ोटो के लिए जवाब दें।",
    ["name", "custom:क्या आया"], ["अमित", "सर्दी के सूट"], { buttons: [{ type: "QUICK_REPLY", text: "फ़ोटो भेजिए" }] }),
  T("restock_new_en", "restock", "en", "New stock arrived", "MARKETING",
    "Hi {{1}}! Fresh stock of {{2}} just arrived ✨\nCome see it first, or reply for photos.",
    ["name", "custom:what arrived"], ["Amit", "winter suits"], { buttons: [{ type: "QUICK_REPLY", text: "Send photos" }] }),
  // payment: UTILITY (a reminder about the customer's own bill is not marketing). {{1}} name, {{2}} amount, {{3}} bill no.
  T("payment_due_hi", "payment", "hi", "बाक़ी पेमेंट की याद", "UTILITY",
    "नमस्ते {{1}} जी, आपके बिल {{3}} पर ₹{{2}} बाक़ी है। कृपया सुविधा से भुगतान करें या जवाब दें — धन्यवाद 🙏",
    ["name", "custom:रक़म", "custom:बिल नंबर"], ["रवि", "2,500", "S-104"], { footer: undefined, buttons: [{ type: "QUICK_REPLY", text: "भुगतान कर दिया" }, { type: "QUICK_REPLY", text: "बात करनी है" }] }),
  T("payment_due_en", "payment", "en", "Pending payment reminder", "UTILITY",
    "Hi {{1}}, ₹{{2}} is pending on your bill {{3}}. Please pay at your convenience or reply here — thank you 🙏",
    ["name", "custom:amount", "custom:bill number"], ["Ravi", "2,500", "S-104"], { footer: undefined, buttons: [{ type: "QUICK_REPLY", text: "Paid" }, { type: "QUICK_REPLY", text: "Need to talk" }] }),
  // booking: UTILITY. {{1}} name, {{2}} day/time, {{3}} shop
  T("booking_remind_hi", "booking", "hi", "अपॉइंटमेंट / बुकिंग की याद", "UTILITY",
    "नमस्ते {{1}} जी, {{3}} में आपकी बुकिंग {{2}} को है। समय बदलना हो तो जवाब दें।",
    ["name", "custom:दिन और समय", "custom:दुकान का नाम"], ["प्रिया", "कल शाम 5 बजे", "ग्लो सैलून"], { footer: undefined, buttons: [{ type: "QUICK_REPLY", text: "ठीक है" }, { type: "QUICK_REPLY", text: "समय बदलें" }], works: ["salon", "clinic", "doctor", "coaching", "services"] }),
  T("booking_remind_en", "booking", "en", "Appointment / booking reminder", "UTILITY",
    "Hi {{1}}, your booking at {{3}} is on {{2}}. Reply if you need another time.",
    ["name", "custom:day and time", "custom:shop name"], ["Priya", "tomorrow 5 pm", "Glow Salon"], { footer: undefined, buttons: [{ type: "QUICK_REPLY", text: "Confirmed" }, { type: "QUICK_REPLY", text: "Change time" }], works: ["salon", "clinic", "doctor", "coaching", "services"] }),
  // thanks: {{1}} name, {{2}} shop
  T("thanks_purchase_hi", "thanks", "hi", "खरीद के बाद धन्यवाद", "MARKETING",
    "धन्यवाद {{1}} जी! {{2}} से खरीदारी के लिए शुक्रिया 🙏 कोई भी बात हो तो इसी नंबर पर लिखें। फिर मिलते हैं!",
    ["name", "custom:दुकान का नाम"], ["नेहा", "शुभ स्टोर"]),
  T("thanks_purchase_en", "thanks", "en", "Thank you after a purchase", "MARKETING",
    "Thank you {{1}}! We're glad you shopped at {{2}} 🙏 Write here any time you need us. See you again!",
    ["name", "custom:shop name"], ["Neha", "Shubh Store"]),
];

/** Templates for a shop: the language first, then the ones that fit its work on top (none excluded: a shop may want any). */
export function libraryFor(lang: LibLang, work = ""): LibTemplate[] {
  const w = work.toLowerCase();
  // 2 = written for this work, 1 = for every shop, 0 = for another kind of shop (still offered, last)
  const rank = (t: LibTemplate) => (!t.works ? 1 : t.works.some((x) => w.includes(x)) ? 2 : 0);
  return LIBRARY.filter((t) => t.lang === lang).sort((a, b) => rank(b) - rank(a));
}
/** The Templates form (and the POST body of /api/wa-cloud/templates) from a library entry: the owner may still edit every field. */
export function libraryForm(t: LibTemplate) {
  return { name: t.key, category: t.category, language: t.lang, header_text: "", body: t.body, footer: t.footer ?? "", buttons: (t.buttons ?? []).map((b) => ({ ...b })), examples: t.examples.join(" | ") };
}
/** The variable count of a body equals its vars and examples: Meta refuses a template whose examples do not match. */
export function libraryOk(t: LibTemplate): boolean {
  const n = new Set((t.body.match(/\{\{(\d+)\}\}/g) ?? []).map((x) => x.replace(/\D/g, ""))).size;
  return n === t.vars.length && n === t.examples.length && t.body.length <= 1024 && (t.footer ?? "").length <= 60 && (t.buttons ?? []).every((b) => b.text.length <= 25) && /^[a-z0-9_]{1,60}$/.test(t.key);
}
