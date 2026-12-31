// "Set-up" (owner, 30 Dec 2026: "set-up is complete when I have nothing left to do … first what, then what … one place"): ONE list of
// everything a business fills in, links or switches on, in the order it is done, each line with why, what to keep at hand and how long.
// Home's line, /poster/setup/all, the "Next" bar and the AI Manager all read this file, so they always say the same number.
//   · Every line of the numbered headings counts. "Complete" = nothing is left: each line is done (seen in the records, never by a tap
//     alone) or was put aside by the owner ("Not now", kept with the account, opened again any time).
//   · A line the plan does not have, or this account has no use for, is shown or hidden but never held against the owner.
//   · The last heading ("you") is not set-up: settings that are changed any time. Nothing there is counted.
// Only the thinking: it changes nothing and knows no screen. A fact that could not be read is null: its line says "could not check", is
// never counted as done and is never pushed as the next step. Pure; tested in setup-all.test.mjs. The facts come from /api/setup/state
// (the account's records) and from the phone itself. The plan behind it: docs/SETUP-PLAN.md.
import type { BizField } from "@/lib/gm-tell-calc";

export type SetupKey =
  | "business" | "mobile" | "where" | "map" | "hours"
  | "logo" | "about" | "buyers"
  | "products" | "reviews"
  | "website" | "links" | "booking"
  | "address" | "seo" | "gsc"
  | "whatsapp" | "who" | "training" | "waapi"
  | "google" | "facebook" | "instagram" | "ads"
  | "bills" | "upi" | "pay" | "items" | "repeat"
  | "gst" | "einvoice" | "books" | "ca" | "papers"
  | "staff" | "manager" | "line" | "calls"
  | "sources" | "followups"
  | "orders" | "jewel"
  | "posts" | "push"
  | "bizplan"
  | "profiles" | "auto" | "crm" | "integrations" | "rate" | "language" | "plan" | "password" | "delete";
export type GroupKey = "identity" | "brand" | "sell" | "site" | "domain" | "wa" | "social" | "bills" | "gst" | "team" | "crm" | "trade" | "start" | "grow" | "you";
/** on / off / unfinished are the three pills. unknown = could not be read. plan = not in this account's plan. none = a line with no state. */
export type SetupState = "on" | "off" | "unfinished" | "unknown" | "plan" | "none";
export type Speak = "off" | "less" | "normal" | "more";
export type Conn = "ok" | "reconnect" | "none";
export type Who = "ai" | "me" | "ai_then_me";

/** What /api/setup/state answers: the account's own records. Every part is null when it could not be read. */
export type ServerFacts = {
  /** Bills & accounts is open for this account (a running plan, or the bills add-on). */
  billsOpen: boolean | null;
  card: { id: string; real: boolean; site: boolean; hours: boolean; taught: boolean } | null;
  products: number | null;
  staff: number | null;
  followups: boolean | null;
  social: { facebook: Conn; instagram: Conn; autoPost: boolean } | null;
  google: { conn: Conn; autoPost: boolean } | null;
  bills: { shop: boolean; pay: boolean } | null;
  manager: { name: string; named: boolean; speak: Speak; line: boolean } | null;
  /** The apps with a set-up of their own; orders and jewellery only where the add-on is switched on. */
  apps: { orders: boolean; jewellery: boolean; ordersSet: boolean; jewelSet: boolean; items: number | null; payOn: boolean | null; repeat: number; booking: boolean; links: boolean } | null;
  /** What the owner may type right on the Set-up page, as it is kept now ("" = nothing yet). */
  values: Partial<Record<BizField, string>> | null;
  /** The rest, each on its own: null = that one could not be read. */
  more: { domain: boolean | null; seo: boolean | null; gsc: boolean | null; reviews: boolean | null; buyers: boolean | null; waApi: boolean | null; adAccount: boolean | null;
    /** number = the GST number is known, GST is not switched on in the bills */ gst: "on" | "number" | "off" | null; /** half = the name and address are saved, the e-invoice login is not */ einvoice: "on" | "half" | "off" | null;
    books: boolean | null; ca: boolean | null; calls: boolean | null; sources: boolean | null;
    /** the business plan is made (lib/gm-plan.ts); may be absent in an older answer = could not be read */ bizplan?: boolean | null } | null;
  /** The lines the owner put aside ("Not now"). null = could not be read: then nothing is called skipped. */
  skip: SetupKey[] | null;
  /** The parts the owner said they need ("What do you need?"). null or absent = never asked, or not read. */
  need?: GroupKey[] | null;
  /** When the account was made (ISO); "" = not known. */
  since: string;
};
export const NO_SERVER_FACTS: ServerFacts = { billsOpen: null, card: null, products: null, staff: null, followups: null, social: null, google: null, bills: null, manager: null, apps: null, values: null, more: null, skip: null, since: "" };

/** Everything the page knows: the records above and what the phone itself can tell. */
export type SetupFacts = ServerFacts & {
  /** A running plan, or the WhatsApp AI bought alone: the AI may answer customers. */
  aiPlan: boolean | null;
  /** A running plan, or daily posters bought alone. */
  postsPlan: boolean | null;
  business: { name: boolean; kind: boolean } | null;
  /** The logo is on the profile that posters, bills and the website read. */
  logo: boolean | null;
  /** A mobile number is saved for the login. */
  mobile: boolean | null;
  wa: { linked: boolean; broken: boolean } | null;
  /** The AI's own switch on the WhatsApp number (asked only when the number is linked). */
  aiOn: boolean | null;
  /** The owner's choice "who answers customers"; null = never chosen, or could not be asked. */
  who: Who | null;
  push: "on" | "off" | "blocked" | "unsupported" | null;
};
export const NO_FACTS: SetupFacts = { ...NO_SERVER_FACTS, aiPlan: null, postsPlan: null, business: null, logo: null, mobile: null, wa: null, aiOn: null, who: null, push: null };

type Words = { en: string; hi: string };
type Def = {
  key: SetupKey; emoji: string; en: string; hi: string;
  /** What it is, in a few words (the list). */
  subEn: string; subHi: string;
  /** Why it is worth doing: what starts working. One short line. */
  whyEn?: string; whyHi?: string;
  /** What to keep at hand before opening it. */
  haveEn?: string; haveHi?: string;
  /** About how many minutes. */
  min?: number;
  /** The app works without it: it makes something better, or is only for some. */
  opt?: boolean;
  /** Typed right on the Set-up page; kept where the AI Manager keeps the same thing (lib/setup-fill-server.ts). */
  field?: BizField;
  /** The sentence the AI Manager's box opens with: the start of the answer for a `field`, else a question about how it is done. */
  askEn?: string; askHi?: string;
  /** A switch says On / Off; a thing to fill in says Done / Not done. */
  kind: "switch" | "task" | "plain";
  /** The business's own: a staff login never sees it. */
  owner: boolean;
  /** false = this account does not have the app: no line at all. */
  show?: (f: SetupFacts) => boolean;
  href: (f: SetupFacts) => string;
  state: (f: SetupFacts) => SetupState;
  /** One more line under the name, from the facts (which name, who answers). */
  note?: (f: SetupFacts) => Words | null;
};

type Group = { key: GroupKey; emoji: string; en: string; hi: string; /** what this heading is for */ subEn: string; subHi: string; keys: SetupKey[] };
/** The headings and the order of the lines in each: the page reads top to bottom in the order a new business really sets up (owner, 29 and
 *  30 Dec 2026: "first what is needed first"; "a heading for the website, for WhatsApp, for the domain"). The next step follows this order.
 *  The last one is not set-up but settings, and has no number. */
export const SETUP_GROUPS: Group[] = [
  { key: "identity", emoji: "🏪", en: "You and your business", hi: "आप और आपका business", subEn: "Everything else is made from this", subHi: "बाक़ी सब इसी से बनता है", keys: ["business", "mobile", "where", "map", "hours"] },
  { key: "brand", emoji: "🎨", en: "Brand", hi: "Brand", subEn: "Your look on posters, bills and the website", subHi: "Poster, बिल और website पर आपकी पहचान", keys: ["logo", "about", "buyers"] },
  { key: "sell", emoji: "🛍️", en: "Products or services", hi: "Products या services", subEn: "What you sell, and what customers say", subHi: "आप क्या बेचते हैं, और ग्राहक क्या कहते हैं", keys: ["products", "reviews"] },
  { key: "site", emoji: "🌐", en: "Website and card", hi: "Website और card", subEn: "Your business on one link", subHi: "आपका business एक link पर", keys: ["website", "links", "booking"] },
  { key: "domain", emoji: "🌍", en: "Domain and Google search", hi: "Domain और Google search", subEn: "Your own www name, found on Google", subHi: "अपना www नाम, और Google पर मिलना", keys: ["address", "seo", "gsc"] },
  { key: "wa", emoji: "💬", en: "WhatsApp", hi: "WhatsApp", subEn: "Customers are answered, day and night", subHi: "ग्राहकों को दिन-रात जवाब", keys: ["whatsapp", "who", "training", "waapi"] },
  { key: "social", emoji: "📣", en: "Google, Facebook, Instagram", hi: "Google, Facebook, Instagram", subEn: "Where your posts and ads go", subHi: "जहाँ आपके post और विज्ञापन जाते हैं", keys: ["google", "facebook", "instagram", "ads"] },
  { key: "bills", emoji: "🧾", en: "Bills and payment", hi: "बिल और payment", subEn: "Make a bill, get paid", subHi: "बिल बनाना और पैसा लेना", keys: ["bills", "upi", "pay", "items", "repeat"] },
  { key: "gst", emoji: "🏛️", en: "GST, accounts and CA", hi: "GST, हिसाब और CA", subEn: "Only if you have a GST number or a CA", subHi: "जिनके पास GST नंबर या CA है, उनके लिए", keys: ["gst", "einvoice", "books", "ca", "papers"] },
  { key: "team", emoji: "👷", en: "Staff and AI Manager", hi: "Staff और AI Manager", subEn: "Who does the work, and who watches it", subHi: "काम कौन करे, और नज़र कौन रखे", keys: ["staff", "manager", "line", "calls"] },
  { key: "crm", emoji: "🧲", en: "Leads (CRM)", hi: "Leads (CRM)", subEn: "Every enquiry in one place", subHi: "हर पूछताछ एक जगह", keys: ["sources", "followups"] },
  { key: "trade", emoji: "🧵", en: "For your trade", hi: "आपके काम के लिए", subEn: "The settings of your own trade", subHi: "आपके ख़ास काम की settings", keys: ["orders", "jewel"] },
  { key: "start", emoji: "🚀", en: "Start it", hi: "चालू करें", subEn: "The last step: it runs by itself", subHi: "आख़िरी कदम: अब यह अपने-आप चले", keys: ["posts", "push"] },
  { key: "grow", emoji: "🎯", en: "Plan to grow", hi: "बढ़ने की योजना", subEn: "The target of the year, and each day's work", subHi: "साल का लक्ष्य, और रोज़ का काम", keys: ["bizplan"] },
  { key: "you", emoji: "⚙️", en: "Settings you change any time", hi: "Settings, जो कभी भी बदलें", subEn: "Not part of the set-up", subHi: "ये set-up का हिस्सा नहीं हैं", keys: ["profiles", "auto", "crm", "integrations", "rate", "language", "plan", "password", "delete"] },
];
const GROUP_OF: Partial<Record<SetupKey, GroupKey>> = Object.fromEntries(SETUP_GROUPS.flatMap((g) => g.keys.map((k) => [k, g.key])));
const PLACE: Partial<Record<SetupKey, number>> = Object.fromEntries(SETUP_GROUPS.flatMap((g) => g.keys).map((k, i) => [k, i]));

const PLAN_HREF = "/poster/plan";
const HERE = "/poster/setup/all";
const yes = (v: boolean | null | undefined): SetupState => (v == null ? "unknown" : v ? "on" : "off");
/** A detail typed on the page itself: there or not. */
const typed = (f: SetupFacts, k: BizField): SetupState => (!f.values ? "unknown" : (f.values[k] ?? "").trim() ? "on" : "off");
const conn = (c: Conn | undefined | null): SetupState => (c == null ? "unknown" : c === "ok" ? "on" : c === "reconnect" ? "unfinished" : "off");
const SPEAK_WORD: Record<Speak, Words> = { off: { en: "Off", hi: "बंद" }, less: { en: "Less", hi: "कम" }, normal: { en: "Normal", hi: "ठीक" }, more: { en: "More", hi: "ज़्यादा" } };
export const SPEAK_KEYS: Speak[] = ["off", "less", "normal", "more"];
export const speakWord = (s: Speak, hi: boolean) => SPEAK_WORD[s][hi ? "hi" : "en"];

const DEFS: Def[] = [
  /* ---- your business ---- */
  { key: "business", emoji: "🏪", en: "Business details", hi: "कारोबार की जानकारी", subEn: "Name, kind of work and city", subHi: "नाम, काम और शहर", 
    whyEn: "Your website, posters, bills and the AI all use this name and work.", whyHi: "Website, poster, बिल और AI, सब इसी नाम और काम से चलते हैं।", askEn: "How do I fill in my business details?", askHi: "अपने business की जानकारी कैसे भरूँ?", min: 2,
    kind: "task", owner: true,
    href: (f) => (f.card?.real ? `/poster/onboard?step=trade&back=${HERE}` : "/poster/onboard?step=kind"),
    state: (f) => (!f.business ? "unknown" : f.business.name && f.business.kind ? "on" : f.business.name || f.business.kind ? "unfinished" : "off") },
  { key: "logo", emoji: "🎯", en: "Logo and brand", hi: "Logo और brand", subEn: "On your posters, bills and website", subHi: "Poster, बिल और website पर", 
    whyEn: "Posters, bills and the website look like one business.", whyHi: "Poster, बिल और website एक ही business के लगते हैं।", haveEn: "A photo of your logo or signboard. None? The Logo and tagline maker makes one.", haveHi: "Logo या बोर्ड की photo। नहीं है तो Logo और tagline maker बना देगा।", askEn: "How do I add my logo?", askHi: "अपना logo कैसे लगाऊँ?", min: 2,
    kind: "task", owner: true,
    href: () => "/poster/brand/setup",
    state: (f) => (f.logo === null ? "unknown" : f.logo ? "on" : "off") },
  { key: "profiles", emoji: "🖼️", en: "Name and photo on posters", hi: "Poster पर नाम और photo", subEn: "Name, photo, number and language of each profile", subHi: "हर profile का नाम, photo, नंबर और भाषा", kind: "plain", owner: true,
    href: () => "/poster/profiles", state: () => "none" },
  { key: "website", emoji: "🌐", en: "Website and card", hi: "Website और card", subEn: "Your business on one link", subHi: "आपका कारोबार एक link पर", 
    whyEn: "Customers see you on Google and WhatsApp, even at night.", whyHi: "ग्राहक आपको Google और WhatsApp पर रात में भी देख पाते हैं।", askEn: "How do I make my website?", askHi: "मेरी website कैसे बनेगी?", min: 5,
    kind: "task", owner: true,
    href: (f) => (f.card && !f.card.real ? "/poster/card/build?make=1" : "/poster/website/edit"),
    state: (f) => (!f.card ? "unknown" : f.card.real && f.card.site ? "on" : f.card.real ? "unfinished" : "off"),
    note: (f) => (f.card?.real && !f.card.site ? { en: "The card is made. The website is not on yet.", hi: "Card बन गया है। Website अभी चालू नहीं है।" } : null) },
  { key: "address", emoji: "🌍", en: "Your own web address (domain)", hi: "अपना web address (domain)", subEn: "Your own www name, or a shorter link", subHi: "अपना www नाम, या छोटा link", 
    whyEn: "yourshop.com is easier to remember and to trust.", whyHi: "yourshop.com जैसा नाम याद रहता है और भरोसा देता है।", haveEn: "A domain you have bought, and the login of the site you bought it from.", haveHi: "ख़रीदा हुआ domain, और जहाँ से लिया उसका login।", askEn: "How do I put my own domain?", askHi: "अपना domain कैसे लगाऊँ?", min: 10, opt: true,
    kind: "task", owner: true,
    href: () => "/poster/site/link", state: (f) => yes(f.more?.domain) },
  { key: "products", emoji: "🛍️", en: "Products and prices", hi: "Products और दाम", subEn: "What you sell: on your website, posters and in the AI's answers", subHi: "आप क्या बेचते हैं: website, poster और AI के जवाब में", 
    whyEn: "Your website has something to sell, and the AI can tell the price.", whyHi: "Website पर बेचने को कुछ होगा, और AI दाम बता पाएगा।", haveEn: "A photo and the price of each. One is enough to begin.", haveHi: "हर एक की photo और दाम। शुरू करने के लिए एक काफ़ी है।", askEn: "How do I add a product?", askHi: "Product कैसे जोड़ूँ?", min: 3,
    kind: "task", owner: true,
    href: () => "/poster/products",
    state: (f) => (f.products === null ? "unknown" : f.products > 0 ? "on" : "off") },
  { key: "hours", emoji: "🕘", en: "Opening hours", hi: "खुलने का समय", subEn: "With your address and map, shown to customers", subHi: "पता और map के साथ, ग्राहकों को दिखता है", 
    whyEn: "Nobody comes to a closed door. The AI answers “are you open?” from this.", whyHi: "कोई बंद दुकान पर न आए। “अभी खुले हैं?” का जवाब भी AI इसी से देता है।", askEn: "Our timings are: ", askHi: "हमारा समय है: ", min: 1, field: "hours",
    kind: "task", owner: true,
    // Typed here it stays with the account AND goes on the website (lib/setup-fill-client.ts); hours written on the website alone count too.
    href: () => `/poster/onboard?step=where&back=${HERE}`,
    state: (f) => (f.card?.hours ? "on" : f.values ? typed(f, "hours") : "unknown") },
  { key: "bills", emoji: "🧾", en: "Your shop on the bill", hi: "बिल पर आपकी दुकान", subEn: "Name, address and phone on every bill", subHi: "हर बिल पर नाम, पता और phone", 
    whyEn: "The first bill can be made right after this.", whyHi: "इसके बाद पहला बिल तुरंत बन सकता है।", min: 2, askEn: "How do I set up my bills?", askHi: "बिल की settings कैसे भरूँ?",
    kind: "task", owner: true,
    href: () => "/poster/mobile/settings",
    state: (f) => (f.billsOpen === false ? "plan" : f.billsOpen === null || !f.bills ? "unknown" : f.bills.shop ? "on" : "off") },
  { key: "upi", emoji: "💸", en: "UPI ID", hi: "UPI ID", subEn: "Customers scan and pay you", subHi: "ग्राहक scan करके पैसा देते हैं", 
    whyEn: "A payment QR comes on your bills, card and website.", whyHi: "बिल, card और website पर payment का QR आ जाता है।", haveEn: "It looks like name@okhdfcbank, in your UPI app.", haveHi: "यह name@okhdfcbank जैसी होती है, आपके UPI app में।", min: 1, field: "upi", askEn: "Our UPI ID is: ", askHi: "हमारी UPI ID है: ",
    kind: "task", owner: true,
    href: (f) => (f.billsOpen ? "/poster/mobile/settings" : `/poster/onboard?step=extras&part=links&back=${HERE}`),
    state: (f) => (f.bills?.pay || (f.values?.upi ?? "") ? "on" : f.bills || f.values ? "off" : "unknown") },

  /* ---- your numbers ---- */
  { key: "mobile", emoji: "📱", en: "Login mobile number", hi: "Login का mobile नंबर", subEn: "The number you log in with", subHi: "जिस नंबर से आप login करते हैं", 
    whyEn: "You log in with it, and customers call it.", whyHi: "इसी से login होता है, और ग्राहक इसी पर call करते हैं।", askEn: "Where do I put my mobile number?", askHi: "अपना mobile नंबर कहाँ डालूँ?", min: 1,
    kind: "task", owner: true,
    href: () => `/poster/onboard?step=you&back=${HERE}`,
    state: (f) => (f.mobile === null ? "unknown" : f.mobile ? "on" : "off") },
  { key: "whatsapp", emoji: "💬", en: "WhatsApp number for customers", hi: "ग्राहकों वाला WhatsApp नंबर", subEn: "Linked by scanning a code. Customers write to it.", subHi: "Code scan करके जुड़ता है। ग्राहक इसी पर लिखते हैं।", 
    whyEn: "Every customer message is saved, and the AI can answer it.", whyHi: "हर ग्राहक का message सँभलता है, और AI जवाब दे पाता है।", haveEn: "The phone that has your business WhatsApp.", haveHi: "वह phone जिसमें आपका business WhatsApp है।", askEn: "How do I link my WhatsApp number?", askHi: "WhatsApp नंबर कैसे जोड़ूँ?", min: 2,
    kind: "task", owner: true,
    href: () => "/poster/leads?tab=wa",
    state: (f) => (!f.wa ? "unknown" : f.wa.linked && !f.wa.broken ? "on" : f.wa.linked ? "unfinished" : "off"),
    note: (f) => (f.wa?.linked && f.wa.broken ? { en: "Messages are not coming in. Link the number again.", hi: "Message नहीं आ रहे। नंबर फिर से जोड़ें।" } : null) },
  { key: "line", emoji: "📞", en: "AI Manager's own number", hi: "AI Manager का अपना नंबर", subEn: "A second WhatsApp number your team hears from", subHi: "दूसरा WhatsApp नंबर, जिससे आपकी team को message जाते हैं", 
    whyEn: "Your team gets its work and reminders on WhatsApp.", whyHi: "आपकी team को काम और याद WhatsApp पर मिलती है।", haveEn: "A second mobile number with WhatsApp on it.", haveHi: "एक दूसरा mobile नंबर, जिस पर WhatsApp हो।", askEn: "How do I give you your own WhatsApp number?", askHi: "आपको अपना WhatsApp नंबर कैसे दूँ?", min: 5, opt: true,
    kind: "task", owner: true,
    href: () => "/poster/manager/setup",
    state: (f) => (!f.manager ? "unknown" : f.manager.line ? "on" : "off") },

  /* ---- customers and team ---- */
  { key: "who", emoji: "🙋", en: "Who answers customers", hi: "ग्राहकों को जवाब कौन देता है", subEn: "The AI, or you yourself", subHi: "AI, या आप खुद", 
    whyEn: "You decide: the AI answers, you answer, or the AI first and then you.", whyHi: "आप तय करें: AI जवाब दे, आप दें, या पहले AI फिर आप।", askEn: "Who answers my customers on WhatsApp?", askHi: "WhatsApp पर ग्राहकों को जवाब कौन देगा?", min: 1,
    kind: "switch", owner: true,
    href: () => "/poster/ai",
    // A choice made is a finished line, whichever it is. With no choice on record the AI's own switch tells: on = the AI answers.
    state: (f) => (f.aiPlan === false ? "plan" : f.who === "ai" || f.who === "ai_then_me" ? "on" : f.who === "me" ? "off" : f.wa && !f.wa.linked ? "off" : f.aiOn === null ? "unknown" : f.aiOn ? "on" : "off"),
    note: (f) => (f.aiPlan === false ? null
      : f.who === "ai" ? { en: "The AI answers.", hi: "AI जवाब देता है।" }
      : f.who === "ai_then_me" ? { en: "The AI answers first, then you.", hi: "पहले AI जवाब देता है, फिर आप।" }
      : f.who === "me" ? { en: "You answer yourself.", hi: "आप खुद जवाब देते हैं।" }
      : f.wa && !f.wa.linked ? { en: "Link your WhatsApp number first.", hi: "पहले अपना WhatsApp नंबर जोड़ें।" }
      : f.aiOn ? { en: "The AI answers.", hi: "AI जवाब देता है।" } : f.aiOn === false ? { en: "The AI is off. You answer yourself.", hi: "AI बंद है। आप खुद जवाब देते हैं।" } : null) },
  { key: "training", emoji: "🤖", en: "AI training and prices", hi: "AI की training और दाम", subEn: "What the AI knows about your business and your prices", subHi: "AI आपके कारोबार और दाम के बारे में क्या जानता है", 
    whyEn: "The AI gives the right answers and the right prices.", whyHi: "AI सही जवाब और सही दाम बताता है।", askEn: "How do I train the AI for my customers?", askHi: "ग्राहकों के लिए AI को कैसे सिखाऊँ?", min: 5,
    kind: "task", owner: true,
    href: (f) => (f.card?.real && f.card.taught && f.products === 0 ? "/poster/products" : "/poster/ai"),
    state: (f) => {
      if (f.aiPlan === false) return "plan";
      if (!f.card) return "unknown";
      if (!f.card.real) return "off";
      if (f.card.taught && (f.products ?? 0) > 0) return "on";
      if (f.products === null && !f.card.taught) return "unknown";
      return f.card.taught || (f.products ?? 0) > 0 ? "unfinished" : "off";
    },
    note: (f) => (f.aiPlan === false || !f.card?.real ? null
      : f.card.taught && f.products === 0 ? { en: "Add your products with prices.", hi: "अपने products दाम के साथ जोड़ें।" }
      : !f.card.taught && (f.products ?? 0) > 0 ? { en: "Prices are there. Tell the AI more about your business.", hi: "दाम हैं। AI को अपने कारोबार के बारे में और बताएँ।" } : null) },
  { key: "sources", emoji: "📥", en: "Where leads come from", hi: "Lead कहाँ से आएँ", subEn: "Your website, Google Forms, IndiaMART, JustDial, Facebook, Excel", subHi: "आपकी website, Google Forms, IndiaMART, JustDial, Facebook, Excel", 
    whyEn: "Enquiries from everywhere come into one list by themselves.", whyHi: "हर जगह की पूछताछ अपने-आप एक list में आती है।", askEn: "How do leads from IndiaMART or JustDial come here?", askHi: "IndiaMART और JustDial के lead यहाँ कैसे आएँ?", min: 5, opt: true,
    kind: "task", owner: true,
    href: () => "/poster/crm?s=settings&open=sources", state: (f) => yes(f.more?.sources) },
  { key: "integrations", emoji: "🔌", en: "Integrations", hi: "Integrations", subEn: "Google Sheets, Zapier and other apps", subHi: "Google Sheets, Zapier और दूसरे app", kind: "plain", owner: true,
    href: () => "/poster/crm?s=settings&open=integrations", state: () => "none" },
  { key: "followups", emoji: "🔔", en: "Follow-ups", hi: "Follow-up", subEn: "Customers who went quiet are reminded by themselves", subHi: "जो ग्राहक चुप हो गए, उन्हें अपने-आप याद दिलाया जाता है", 
    whyEn: "A customer who went quiet gets a message by itself. Sent only after you switch it on.", whyHi: "जो ग्राहक चुप हो गया, उसे message अपने-आप जाता है। आपके चालू करने के बाद ही।", askEn: "How do follow-ups work?", askHi: "Follow-up कैसे काम करता है?", min: 2, opt: true,
    kind: "switch", owner: true,
    href: () => "/poster/crm?s=settings",
    state: (f) => (f.followups === null ? "unknown" : f.followups ? "on" : "off") },
  { key: "crm", emoji: "⚙️", en: "Customer list", hi: "ग्राहकों की list", subEn: "Stages, your own fields, who gets a new lead", subHi: "Stage, अपने field, नया lead किसे मिले", kind: "plain", owner: true,
    href: () => "/poster/crm?s=settings", state: () => "none" },
  { key: "staff", emoji: "👷", en: "Staff", hi: "Staff", subEn: "Your people, their work and their login", subHi: "आपके लोग, उनका काम और उनका login", 
    whyEn: "Each person sees only their own work, with their own login.", whyHi: "हर व्यक्ति को अपने login से सिर्फ़ अपना काम दिखता है।", haveEn: "Name and mobile number of each person.", haveHi: "हर व्यक्ति का नाम और mobile नंबर।", askEn: "How do I add my staff?", askHi: "Staff कैसे जोड़ूँ?", min: 2, opt: true,
    kind: "task", owner: true,
    href: () => "/poster/staff",
    state: (f) => (f.staff === null ? "unknown" : f.staff > 0 ? "on" : "off"),
    note: (f) => (f.staff ? { en: f.staff === 1 ? "1 person added." : `${f.staff} people added.`, hi: `${f.staff} लोग जुड़े हैं।` } : null) },
  { key: "manager", emoji: "📋", en: "AI Manager: its name and how much it speaks", hi: "AI Manager: उसका नाम और वह कितना बोले", subEn: "How much it writes to you", subHi: "वह आपको कितना लिखे", 
    whyEn: "It reminds you, reports to you and does the work you tell it.", whyHi: "यह याद दिलाता है, report देता है और बोला हुआ काम करता है।", askEn: "What can you do for me?", askHi: "आप मेरे लिए क्या-क्या कर सकते हो?", min: 3,
    kind: "switch", owner: true,
    href: () => "/poster/manager/setup",
    state: (f) => (!f.manager ? "unknown" : f.manager.speak === "off" ? "off" : "on"),
    note: (f) => (f.manager ? { en: `Name: ${f.manager.name}. Speaks: ${SPEAK_WORD[f.manager.speak].en}.`, hi: `नाम: ${f.manager.name}। बोलना: ${SPEAK_WORD[f.manager.speak].hi}।` } : null) },

  /* ---- the plan (owner, 30 Dec 2026: "the 14th step") ---- */
  { key: "bizplan", emoji: "🎯", en: "Business plan", hi: "Business की योजना", subEn: "The AI Manager asks a few questions and makes the plan", subHi: "AI Manager कुछ सवाल पूछकर योजना बनाता है",
    whyEn: "You get a target for the year, the quarter and the month, and the work of each day.", whyHi: "साल, तिमाही और महीने का लक्ष्य मिलता है, और हर दिन का काम।",
    haveEn: "A rough idea of how much you want to sell this year. If you have none, the AI Manager works it out.", haveHi: "इस साल कितनी बिक्री चाहिए, इसका मोटा अंदाज़ा। न हो तो AI Manager ख़ुद निकाल लेता है।",
    askEn: "Will you make my business plan?", askHi: "क्या आप मेरा business plan बनाओगे?", min: 5,
    kind: "task", owner: true,
    href: () => "/poster/manager/plan", state: (f) => yes(f.more?.bizplan) },

  /* ---- posts and connections ---- */
  { key: "google", emoji: "🔎", en: "Google", hi: "Google", subEn: "Your shop on Google Search and Maps", subHi: "Google Search और Maps पर आपकी दुकान", 
    whyEn: "People near you find you on Google Maps; reviews are answered from here.", whyHi: "आस-पास के लोग Google Maps पर आपको पाते हैं; review के जवाब यहीं से।", haveEn: "The Google login that has your shop's profile.", haveHi: "वह Google login जिसमें आपकी दुकान की profile है।", askEn: "How do I connect my Google profile?", askHi: "Google profile कैसे जोड़ूँ?", min: 3,
    kind: "task", owner: true,
    href: () => "/poster/social?tab=google", state: (f) => conn(f.google?.conn),
    note: (f) => (f.google?.conn === "reconnect" ? { en: "It stopped working. Connect it again.", hi: "यह रुक गया है। फिर से जोड़ें।" } : null) },
  { key: "facebook", emoji: "📘", en: "Facebook", hi: "Facebook", subEn: "Your Facebook Page", subHi: "आपका Facebook Page", 
    whyEn: "The daily poster goes to your Page by itself.", whyHi: "रोज़ का poster अपने-आप आपके Page पर जाता है।", haveEn: "The Facebook login that runs your Page.", haveHi: "वह Facebook login जो आपका Page चलाता है।", askEn: "How do I connect my Facebook Page?", askHi: "Facebook Page कैसे जोड़ूँ?", min: 3,
    kind: "task", owner: true,
    href: () => "/poster/social?tab=facebook", state: (f) => conn(f.social?.facebook),
    note: (f) => (f.social?.facebook === "reconnect" ? { en: "It stopped working. Connect it again.", hi: "यह रुक गया है। फिर से जोड़ें।" } : null) },
  { key: "instagram", emoji: "📸", en: "Instagram", hi: "Instagram", subEn: "Your Instagram account", subHi: "आपका Instagram account", 
    whyEn: "Posts and reels go to Instagram too.", whyHi: "Post और reel Instagram पर भी जाते हैं।", haveEn: "A professional Instagram account that is linked to your Facebook Page.", haveHi: "Professional Instagram account, जो आपके Facebook Page से जुड़ा हो।", askEn: "How do I connect Instagram?", askHi: "Instagram कैसे जोड़ूँ?", min: 3,
    kind: "task", owner: true,
    href: () => "/poster/social?tab=instagram", state: (f) => conn(f.social?.instagram),
    note: (f) => (f.social?.instagram === "reconnect" ? { en: "It stopped working. Connect it again.", hi: "यह रुक गया है। फिर से जोड़ें।" } : null) },
  { key: "posts", emoji: "📣", en: "Daily posts by themselves", hi: "रोज़ के post अपने-आप", subEn: "A new post goes out every morning", subHi: "हर सुबह नया post अपने-आप जाता है", 
    whyEn: "A new post goes out every morning, even on your day off.", whyHi: "हर सुबह नया post जाता है, छुट्टी के दिन भी।", askEn: "How do I switch on daily posts?", askHi: "रोज़ के post अपने-आप कैसे चालू करूँ?", min: 1,
    kind: "switch", owner: true,
    href: () => "/poster/automations",
    state: (f) => {
      if (f.postsPlan === false) return "plan";
      if (!f.social && !f.google) return "unknown";
      if (f.social?.autoPost || f.google?.autoPost) return "on";
      return !f.social || !f.google ? "unknown" : "off";
    },
    note: (f) => (f.postsPlan !== false && f.social && f.google && !f.social.autoPost && !f.google.autoPost && f.social.facebook === "none" && f.social.instagram === "none" && f.google.conn === "none"
      ? { en: "Connect Google, Facebook or Instagram first.", hi: "पहले Google, Facebook या Instagram जोड़ें।" } : null) },

  { key: "auto", emoji: "⚡", en: "Automations", hi: "Automations", subEn: "Everything the app does by itself: posts, replies, reviews, festival wishes", subHi: "App अपने-आप क्या-क्या करे: post, जवाब, review, त्योहार की शुभकामना", kind: "plain", owner: true,
    href: () => "/poster/automations", state: () => "none" },

  /* ---- every app that has settings of its own (owner, 27 Dec 2026: "sabhi app ke set-up ka link") ---- */
  { key: "items", emoji: "📦", en: "Items and stock", hi: "सामान और स्टॉक", subEn: "What you bill: price, GST and how many are left", subHi: "जिसका बिल बनता है: दाम, GST और कितना बचा", 
    whyEn: "A bill takes ten seconds, and the stock counts itself.", whyHi: "बिल दस सेकंड में बनता है, और स्टॉक ख़ुद गिनता है।", haveEn: "Your list of goods with prices. An Excel list also works.", haveHi: "सामान की list दाम के साथ। Excel की list भी चलेगी।", askEn: "How do I add my items and stock?", askHi: "सामान और स्टॉक कैसे डालूँ?", min: 10,
    kind: "task", owner: true,
    href: () => "/poster/mobile/items",
    state: (f) => (f.billsOpen === false ? "plan" : !f.apps || f.apps.items === null ? "unknown" : f.apps.items > 0 ? "on" : "off"),
    note: (f) => (f.billsOpen && f.apps?.items === 0 && (f.products ?? 0) > 0 ? { en: "Your website's products can be brought in with one tap.", hi: "Website के products एक tap में यहाँ आ सकते हैं।" } : null) },
  { key: "pay", emoji: "💳", en: "Online payment", hi: "Online payment", subEn: "Card and UPI payment on bills and in your website's cart, into your own account", subHi: "बिल पर और website के cart में card और UPI से payment, सीधे आपके खाते में", 
    whyEn: "Customers pay by card or UPI from the bill, straight into your account.", whyHi: "ग्राहक बिल से ही card या UPI से पैसा देते हैं, सीधे आपके खाते में।", haveEn: "Your own Razorpay account, activated, with its Key ID and Secret.", haveHi: "आपका अपना Razorpay account, चालू किया हुआ, उसकी Key ID और Secret।", askEn: "How do I take online payment?", askHi: "Online payment कैसे चालू करूँ?", min: 10, opt: true,
    kind: "task", owner: true,
    href: () => "/poster/mobile/settings#online-pay",
    state: (f) => (f.billsOpen === false ? "plan" : !f.apps || f.apps.payOn === null ? "unknown" : f.apps.payOn ? "on" : "off") },
  { key: "repeat", emoji: "🔁", en: "Monthly bills", hi: "हर महीने के बिल", subEn: "Bills that are made again every month", subHi: "जो बिल हर महीने अपने-आप बनें", 
    whyEn: "Fees, rent and monthly service bills are made by themselves.", whyHi: "Fees, किराया और महीने की service के बिल अपने-आप बनते हैं।", askEn: "How do I make a bill repeat every month?", askHi: "हर महीने का बिल अपने-आप कैसे बने?", min: 3, opt: true,
    kind: "switch", owner: true,
    href: () => "/poster/mobile/recurring",
    state: (f) => (f.billsOpen === false ? "plan" : !f.apps ? "unknown" : f.apps.repeat > 0 ? "on" : "off") },
  { key: "links", emoji: "🔗", en: "Social links", hi: "Social links", subEn: "Instagram, Facebook and YouTube on your website", subHi: "Website पर Instagram, Facebook और YouTube", 
    whyEn: "Buttons to your Instagram, Facebook and YouTube on the website.", whyHi: "Website पर आपके Instagram, Facebook और YouTube के बटन।", askEn: "Our Instagram is: ", askHi: "हमारा Instagram है: ", min: 2, opt: true,
    kind: "task", owner: true,
    href: () => `/poster/onboard?step=extras&part=links&back=${HERE}`,
    state: (f) => (!f.apps ? "unknown" : f.apps.links ? "on" : "off") },
  { key: "booking", emoji: "📅", en: "Booking hours", hi: "Booking का समय", subEn: "Which days and times customers may book on your website", subHi: "Website पर ग्राहक किस दिन और समय book कर सकें", 
    whyEn: "Customers book a time themselves, only when you are free.", whyHi: "ग्राहक ख़ुद समय book करते हैं, सिर्फ़ जब आप ख़ाली हों।", askEn: "How do I set my booking hours?", askHi: "Booking का समय कैसे set करूँ?", min: 2, opt: true,
    kind: "task", owner: true,
    href: () => "/poster/website/edit?open=booking",
    state: (f) => (!f.apps ? "unknown" : f.apps.booking ? "on" : "off") },
  { key: "orders", emoji: "🧵", en: "Orders and job cards", hi: "Order और job card", subEn: "The steps of the work, items and measurements", subHi: "काम के step, सामान और नाप", 
    whyEn: "Each order moves step by step, and you see where it stands.", whyHi: "हर order कदम-दर-कदम चलता है, और दिखता है कि कहाँ पहुँचा।", askEn: "How do I set up orders and job cards?", askHi: "Order और job card कैसे set करूँ?", min: 5,
    kind: "task", owner: true, show: (f) => f.apps?.orders === true,
    href: () => "/poster/orders/setup", state: (f) => (f.apps?.ordersSet ? "on" : "off") },
  { key: "jewel", emoji: "💍", en: "Jewellery settings", hi: "ज्वेलरी की settings", subEn: "The shop on the bill, making, purities and GST", subHi: "बिल पर दुकान, मेकिंग, purity और GST", 
    whyEn: "Making, purity and GST come right on every jewellery bill.", whyHi: "मेकिंग, purity और GST हर ज्वेलरी बिल पर सही आते हैं।", askEn: "How do I set up jewellery bills?", askHi: "ज्वेलरी के बिल कैसे set करूँ?", min: 5,
    kind: "task", owner: true, show: (f) => f.apps?.jewellery === true,
    href: () => "/poster/jewellery/settings", state: (f) => (f.apps?.jewelSet ? "on" : "off") },
  { key: "rate", emoji: "🪙", en: "Gold and silver rate", hi: "सोने-चाँदी का rate", subEn: "Today's rate, used in every jewellery bill", subHi: "आज का rate, जो हर ज्वेलरी बिल में लगता है", kind: "plain", owner: true, show: (f) => f.apps?.jewellery === true,
    href: () => "/poster/jewellery/rate", state: () => "none" },
  { key: "calls", emoji: "☎️", en: "AI phone calls", hi: "AI phone calls", subEn: "The AI that answers your phone", subHi: "AI जो आपका phone उठाता है", 
    whyEn: "Calls you miss are answered, and the caller is saved as a lead.", whyHi: "छूटी हुई call उठ जाती है, और caller lead में जुड़ता है।", haveEn: "Your own Twilio or Exotel account and a number from it.", haveHi: "आपका अपना Twilio या Exotel account और उसका एक नंबर।", askEn: "How do I set up AI phone calls?", askHi: "AI phone calls कैसे चालू करूँ?", min: 20, opt: true,
    kind: "task", owner: true, href: () => "/poster/crm/phone-ai", state: (f) => yes(f.more?.calls) },
  { key: "ads", emoji: "📢", en: "Ad account", hi: "विज्ञापन का account", subEn: "To run ads on Facebook and Instagram", subHi: "Facebook और Instagram पर विज्ञापन चलाने के लिए", 
    whyEn: "New people of your area see you. Money is spent only when you start an ad.", whyHi: "आपके इलाक़े के नए लोग आपको देखते हैं। पैसा तभी लगता है जब आप विज्ञापन चलाएँ।", haveEn: "A Meta ad account with a UPI or card on it.", haveHi: "Meta का ad account, जिसमें UPI या card जुड़ा हो।", askEn: "How do I set up ads?", askHi: "विज्ञापन कैसे शुरू करूँ?", min: 10, opt: true,
    kind: "task", owner: true, href: () => "/poster/ads", state: (f) => (!f.social && !f.more ? "unknown" : f.social?.facebook === "none" ? "off" : yes(f.more?.adAccount)),
    note: (f) => (f.social?.facebook === "none" ? { en: "Connect Facebook first.", hi: "पहले Facebook जोड़ें।" } : null) },
  { key: "seo", emoji: "🔍", en: "Google search (SEO)", hi: "Google search (SEO)", subEn: "Your city, areas and kind of work on the website", subHi: "Website पर आपका शहर, इलाक़े और काम", 
    whyEn: "Google understands what you do and in which area.", whyHi: "Google समझता है कि आप क्या करते हैं और किस इलाक़े में।", askEn: "How do I come up on Google search?", askHi: "Google search में ऊपर कैसे आऊँ?", min: 3, opt: true,
    kind: "task", owner: true, href: () => "/poster/site/seo", state: (f) => yes(f.more?.seo) },

  /* ---- this phone and your account ---- */
  { key: "push", emoji: "🔔", en: "Notifications on this phone", hi: "इस phone पर notification", subEn: "A new customer or payment rings here", subHi: "नया ग्राहक या payment आते ही यहाँ घंटी बजती है", 
    whyEn: "You know of a new customer or payment at once.", whyHi: "नया ग्राहक या payment आते ही आपको पता चलता है।", min: 1,
    kind: "switch", owner: false,
    href: () => "",   // turned on right on the page: it is this phone's own switch
    state: (f) => (f.push === null ? "unknown" : f.push === "unsupported" ? "none" : f.push === "on" ? "on" : f.push === "blocked" ? "unfinished" : "off"),
    note: (f) => (f.push === "blocked" ? { en: "They are blocked. Allow them in this phone's settings for the app.", hi: "ये रोके हुए हैं। Phone की settings में इस app के लिए चालू करें।" }
      : f.push === "unsupported" ? { en: "This phone or browser cannot show them.", hi: "यह phone या browser इन्हें नहीं दिखा सकता।" } : null) },
  { key: "language", emoji: "🌐", en: "Language", hi: "भाषा", subEn: "Hindi or English on every screen", subHi: "हर screen पर हिंदी या English", kind: "plain", owner: false, href: () => "", state: () => "none" },
  { key: "plan", emoji: "💎", en: "Plan and credits", hi: "Plan और credits", subEn: "What is running, till when, and buying more", subHi: "क्या चालू है, कब तक, और ख़रीदना", kind: "plain", owner: true, href: () => "/poster/plan", state: () => "none" },
  { key: "password", emoji: "🔑", en: "Password", hi: "Password", subEn: "Change the password you log in with", subHi: "Login का password बदलें", kind: "plain", owner: true, href: () => "/poster/account/password", state: () => "none" },
  { key: "delete", emoji: "🗑️", en: "Delete account", hi: "Account delete करें", subEn: "Remove your account and everything in it", subHi: "अपना account और उसका सब कुछ हटाएँ", kind: "plain", owner: true, href: () => "/poster/account/delete", state: () => "none" },
  /* ---- typed right on the page (30 Dec 2026) ---- */
  { key: "where", emoji: "📍", en: "Address", hi: "पता", subEn: "Where customers come", subHi: "ग्राहक कहाँ आएँ", 
    whyEn: "It goes on your website and bills, and the AI tells it to customers.", whyHi: "यह website और बिल पर जाता है, और AI ग्राहकों को बताता है।", min: 1, field: "address", askEn: "Our address is: ", askHi: "हमारा पता है: ",
    kind: "task", owner: true, href: () => `/poster/onboard?step=where&back=${HERE}`, state: (f) => typed(f, "address") },
  { key: "map", emoji: "🗺️", en: "Location on Google Maps", hi: "Google Maps पर जगह", subEn: "The way to your door", subHi: "आप तक का रास्ता", 
    whyEn: "One tap, and the customer's phone shows the way.", whyHi: "एक tap में ग्राहक के phone पर रास्ता खुल जाता है।", haveEn: "Be at your shop to pin it with one tap. Or: Google Maps, open your place, tap Share, copy the link.", haveHi: "दुकान पर हों तो एक tap में जगह लग जाएगी। या: Google Maps में अपनी जगह खोलें, Share दबाएँ, link copy करें।", min: 1, opt: true, field: "map", askEn: "Our Google Maps link is: ", askHi: "हमारा Google Maps link है: ",
    kind: "task", owner: true, href: () => `/poster/onboard?step=where&back=${HERE}`, state: (f) => typed(f, "map") },
  { key: "about", emoji: "✍️", en: "About your business", hi: "आपके business के बारे में", subEn: "Two or three sentences in your own words", subHi: "अपने शब्दों में दो-तीन वाक्य", 
    whyEn: "The website, posters and the AI's answers are written from this.", whyHi: "Website, poster और AI के जवाब इसी से लिखे जाते हैं।", min: 2, field: "about", askEn: "About our business: ", askHi: "हमारे business के बारे में: ",
    kind: "task", owner: true, href: () => `/poster/onboard?step=about&back=${HERE}`, state: (f) => typed(f, "about") },

  /* ---- what the tools need and no list named before (30 Dec 2026, docs/SETUP-PLAN.md) ---- */
  { key: "buyers", emoji: "👥", en: "Your customers, and why they pick you", hi: "आपके ग्राहक, और वे आपको क्यों चुनते हैं", subEn: "On the Logo and brand screen", subHi: "Logo और brand की screen पर", 
    whyEn: "Posters and the month's plan speak to the right people.", whyHi: "Poster और महीने का plan सही लोगों से बात करते हैं।", min: 2, askEn: "What do I write about my customers?", askHi: "अपने ग्राहकों के बारे में क्या लिखूँ?",
    kind: "task", owner: true, href: () => "/poster/brand/setup", state: (f) => yes(f.more?.buyers) },
  { key: "reviews", emoji: "⭐", en: "Customer reviews", hi: "ग्राहकों के review", subEn: "At least one, from a real customer", subHi: "कम से कम एक, असली ग्राहक का", 
    whyEn: "A new customer reads what the old ones said.", whyHi: "नया ग्राहक पढ़ता है कि पुराने ग्राहकों ने क्या कहा।", min: 3, opt: true, askEn: "How do I get reviews from my customers?", askHi: "ग्राहकों से review कैसे लूँ?",
    kind: "task", owner: true, href: () => "/poster/testimonials", state: (f) => yes(f.more?.reviews) },
  { key: "gsc", emoji: "🔎", en: "Google Search Console", hi: "Google Search Console", subEn: "Google's own tool that shows your searches", subHi: "Google का अपना tool, जो आपकी searches दिखाता है", 
    whyEn: "You see which words bring people to your website.", whyHi: "दिखता है कि लोग किन शब्दों से आपकी website पर आते हैं।", haveEn: "Your Google login. The code from Search Console goes into the website's settings.", haveHi: "आपका Google login। Search Console का code website की settings में लगता है।", min: 10, opt: true, askEn: "How do I add my website to Google Search Console?", askHi: "Google Search Console में website कैसे जोड़ूँ?",
    kind: "task", owner: true, href: () => "/poster/site/seo", state: (f) => yes(f.more?.gsc) },
  { key: "waapi", emoji: "✅", en: "Official WhatsApp number (Meta)", hi: "Official WhatsApp नंबर (Meta)", subEn: "Only for messages to many customers at once", subHi: "सिर्फ़ एक साथ बहुत ग्राहकों को message के लिए", 
    whyEn: "Offers go to hundreds of customers without your number being blocked.", whyHi: "सैकड़ों ग्राहकों को offer जाता है, और नंबर बंद होने का डर नहीं रहता।", haveEn: "A number that is not on WhatsApp now, and your Facebook login. Meta charges per message.", haveHi: "ऐसा नंबर जो अभी WhatsApp पर न हो, और आपका Facebook login। हर message का पैसा Meta लेता है।", min: 15, opt: true, askEn: "What is the official WhatsApp number for?", askHi: "Official WhatsApp नंबर किस काम का है?",
    kind: "task", owner: true, href: () => "/poster/leads?tab=wa", state: (f) => yes(f.more?.waApi) },
  { key: "gst", emoji: "🏛️", en: "GST number on bills", hi: "बिल पर GST नंबर", subEn: "Tax bills, HSN and the GST return", subHi: "Tax बिल, HSN और GST return", 
    whyEn: "Bills carry GST, and the return's figures are ready every month.", whyHi: "बिल पर GST लगता है, और हर महीने return के आँकड़े तैयार मिलते हैं।", haveEn: "Your 15-character GST number. No GST? Tap Not now.", haveHi: "आपका 15 अक्षर का GST नंबर। GST नहीं है तो “अभी नहीं” दबाएँ।", min: 2, askEn: "How do I put GST on my bills?", askHi: "बिल पर GST कैसे लगाऊँ?",
    kind: "task", owner: true, href: () => "/poster/mobile/settings",
    state: (f) => (f.billsOpen === false ? "plan" : f.more?.gst == null ? "unknown" : f.more.gst === "on" ? "on" : f.more.gst === "number" ? "unfinished" : "off"),
    note: (f) => (f.billsOpen && f.more?.gst === "number" ? { en: "The number is there. Switch GST on in the bill settings.", hi: "नंबर है। बिल की settings में GST चालू करें।" } : null) },
  { key: "einvoice", emoji: "📄", en: "E-invoice and e-way bill", hi: "E-invoice और e-way bill", subEn: "Only if the GST rules ask it of you", subHi: "सिर्फ़ अगर GST के नियम आपसे माँगते हैं", 
    whyEn: "The number comes from the government site without typing the bill again.", whyHi: "बिल दोबारा लिखे बिना सरकारी site से नंबर आ जाता है।", haveEn: "Legal name, address and PIN, and the login your GSP gave you. Ask your CA whether you need it.", haveHi: "Legal नाम, पता, PIN और आपके GSP का दिया login। ज़रूरत है या नहीं, CA से पूछ लें।", min: 15, opt: true, askEn: "How do I set up e-invoice?", askHi: "E-invoice कैसे चालू करूँ?",
    kind: "task", owner: true, href: (f) => (f.more?.einvoice === "off" ? "/poster/mobile/gst/file" : "/poster/mobile/gst/gsp"),
    state: (f) => (f.billsOpen === false ? "plan" : f.more?.einvoice == null ? "unknown" : f.more.einvoice === "on" ? "on" : f.more.einvoice === "half" ? "unfinished" : "off"),
    note: (f) => (f.billsOpen && f.more?.einvoice === "half" ? { en: "Your name and address are saved. The GSP login is left.", hi: "नाम और पता save है। GSP का login बाक़ी है।" } : null) },
  { key: "books", emoji: "📚", en: "Accounts: the first day", hi: "हिसाब: पहला दिन", subEn: "Cash, bank, dues and stock on the day you begin", subHi: "जिस दिन शुरू करें, उस दिन का cash, bank, उधार और stock", 
    whyEn: "Profit, balance sheet and the CA's papers are made from this.", whyHi: "मुनाफ़ा, balance sheet और CA के काग़ज़ इसी से बनते हैं।", haveEn: "Cash in hand, bank balance, who owes whom, and your PAN.", haveHi: "हाथ का cash, bank का balance, किससे लेना और किसे देना, और PAN।", min: 10, opt: true, askEn: "How do I start my accounts here?", askHi: "यहाँ हिसाब कैसे शुरू करूँ?",
    kind: "task", owner: true, href: () => "/poster/mobile/books/setup", state: (f) => (f.billsOpen === false ? "plan" : yes(f.more?.books)) },
  { key: "ca", emoji: "🧑‍💼", en: "A login for your CA", hi: "आपके CA का login", subEn: "They see the accounts and nothing else", subHi: "उन्हें सिर्फ़ हिसाब दिखता है, और कुछ नहीं", 
    whyEn: "Your CA takes the papers from here; you stop sending files.", whyHi: "CA काग़ज़ यहीं से ले लेते हैं; आपको file भेजनी नहीं पड़ती।", haveEn: "Your CA's name and mobile number.", haveHi: "आपके CA का नाम और mobile नंबर।", min: 2, opt: true, askEn: "How do I give my CA a login?", askHi: "CA को login कैसे दूँ?",
    kind: "task", owner: true, href: () => "/poster/staff?add=ca", state: (f) => (f.billsOpen === false ? "plan" : yes(f.more?.ca)) },
  { key: "papers", emoji: "🏢", en: "Government papers: how to get them", hi: "सरकारी काग़ज़: कैसे बनवाएँ", subEn: "Udyam, GST, FSSAI, Shop Act, trademark", subHi: "Udyam, GST, FSSAI, Shop Act, trademark", 
    whyEn: "The real site, the fees, the papers and the steps, with your details ready to copy.", whyHi: "असली site, fees, काग़ज़ और steps, आपकी जानकारी copy के लिए तैयार।", opt: true, askEn: "Which registrations does my business need?", askHi: "मेरे काम के लिए कौन-से registration चाहिए?",
    kind: "plain", owner: true, href: () => "/poster/outside", state: () => "none" },
];
export const SETUP_KEYS: SetupKey[] = SETUP_GROUPS.flatMap((g) => g.keys);
if (SETUP_KEYS.length !== DEFS.length || DEFS.some((d) => PLACE[d.key] === undefined)) throw new Error("setup-all: every line must be in exactly one group");

/** Words on a line that was put aside. */
export const SKIPPED: Pill = { tone: "grey", en: "Not now", hi: "अभी नहीं" };
export type Pill = { tone: "good" | "grey" | "amber"; en: string; hi: string };
/** The small pill of a line. A switch says On / Off, a thing to fill in says Done / Not done; no pill for a line with no state. */
export function pillOf(state: SetupState, kind: Def["kind"] = "switch"): Pill | null {
  switch (state) {
    case "on": return kind === "task" ? { tone: "good", en: "Done", hi: "हो गया" } : { tone: "good", en: "On", hi: "चालू" };
    case "off": return kind === "task" ? { tone: "grey", en: "Not done", hi: "बाक़ी" } : { tone: "grey", en: "Off", hi: "बंद" };
    case "unfinished": return { tone: "amber", en: "Not finished", hi: "अधूरा" };
    case "plan": return { tone: "amber", en: "In the Growth Plan", hi: "Growth Plan में" };
    case "unknown": return { tone: "grey", en: "Could not check", hi: "पता नहीं चला" };
    default: return null;
  }
}
/** The words on the line's one button. */
export function buttonOf(state: SetupState): Words {
  switch (state) {
    case "on": return { en: "Change", hi: "बदलें" };
    case "off": return { en: "Set up", hi: "Set करें" };
    case "unfinished": return { en: "Finish", hi: "पूरा करें" };
    case "plan": return { en: "See plans", hi: "Plans देखें" };
    default: return { en: "Open", hi: "खोलें" };
  }
}

export type SetupLine = {
  key: SetupKey; group: GroupKey; emoji: string; en: string; hi: string; subEn: string; subHi: string;
  why: Words | null; have: Words | null; min: number; opt: boolean; field: BizField | null; /** what stands there now, for a line typed on the page */ value: string; ask: Words | null;
  state: SetupState; pill: Pill | null; button: Words; href: string; note: Words | null;
  /** counted for this account: a line its plan does not have, or a mere setting, is not */
  counted: boolean; done: boolean;
  /** put aside by the owner; a line that is done is never "skipped" */ skipped: boolean;
  /** still to do: known to be open and not put aside */ open: boolean;
};
export type GroupView = Omit<Group, "keys"> & { /** its place among the numbered headings; 0 = the settings at the end */ no: number; lines: SetupLine[]; done: number; skipped: number; open: number; total: number };
export type SetupView = { groups: GroupView[]; lines: SetupLine[]; done: number; skipped: number; total: number; /** minutes the open lines take */ minutes: number; next: SetupLine | null; /** nothing is left: done, or put aside */ allDone: boolean };

/** "Who answers customers" is finished once a choice is on record, whichever it is; every other line when it is on. */
const isDone = (d: Def, state: SetupState, f: SetupFacts) => state === "on" || (d.key === "who" && state === "off" && f.who === "me");
const two = (en?: string, hi?: string): Words | null => (en && hi ? { en, hi } : null);

/** The whole page from the facts. `staff`: a staff login sees only what is its own (this phone), never the business's lines. */
export function setupView(f: SetupFacts, opts: { staff?: boolean } = {}): SetupView {
  const lines: SetupLine[] = DEFS.filter((d) => (!opts.staff || !d.owner) && (!d.show || d.show(f))).map((d) => {
    const state = d.state(f), group = GROUP_OF[d.key] ?? "you", done = isDone(d, state, f);
    const counted = !opts.staff && group !== "you" && state !== "plan" && state !== "none", skipped = counted && !done && !!f.skip?.includes(d.key);
    return {
      key: d.key, group, emoji: d.emoji, en: d.en, hi: d.hi, subEn: d.subEn, subHi: d.subHi,
      why: two(d.whyEn, d.whyHi), have: two(d.haveEn, d.haveHi), min: d.min ?? 0, opt: !!d.opt, field: d.field ?? null, value: d.field ? f.values?.[d.field] ?? "" : "", ask: two(d.askEn, d.askHi),
      state, pill: skipped ? SKIPPED : pillOf(state, d.kind), button: buttonOf(state), href: state === "plan" ? PLAN_HREF : d.href(f), note: d.note?.(f) ?? null,
      counted, done, skipped, open: counted && !done && !skipped && (state === "off" || state === "unfinished"),
    };
  }).sort((a, b) => (PLACE[a.key] ?? 99) - (PLACE[b.key] ?? 99));
  const counted = lines.filter((l) => l.counted), done = counted.filter((l) => l.done).length, skipped = counted.filter((l) => l.skipped).length;
  let no = 0;
  const groups = SETUP_GROUPS.map(({ keys, ...g }): GroupView => {
    void keys;
    const mine = lines.filter((l) => l.group === g.key), c = mine.filter((l) => l.counted);
    return { ...g, no: 0, lines: mine, done: c.filter((l) => l.done).length, skipped: c.filter((l) => l.skipped).length, open: c.filter((l) => l.open).length, total: c.length };
  }).filter((g) => g.lines.length).map((g) => ({ ...g, no: g.key === "you" || opts.staff ? 0 : ++no }));
  return {
    groups, lines, done, skipped, total: counted.length, minutes: counted.filter((l) => l.open).reduce((n, l) => n + l.min, 0),
    // The first line, in the page's own order, that is known to be open. What could not be read waits; what was put aside is not pushed.
    next: counted.find((l) => l.open) ?? null, allDone: counted.length > 0 && done + skipped === counted.length,
  };
}

/** What the owner puts aside or takes up again: only lines that exist and can be left out. */
export const cleanSkip = (v: unknown): SetupKey[] => (Array.isArray(v) ? SETUP_KEYS.filter((k) => GROUP_OF[k] !== "you" && v.includes(k)) : []);
/** "What do you need?" (owner, 31 Dec 2026): the parts a person may leave out whole. "You and your business" is always needed; the settings are not set-up. */
export const NEED_GROUPS: GroupKey[] = SETUP_GROUPS.map((g) => g.key).filter((k) => k !== "identity" && k !== "you");
export const cleanNeed = (v: unknown): GroupKey[] => (Array.isArray(v) ? NEED_GROUPS.filter((k) => v.includes(k)) : []);
/** The put-aside list after the choice: every line of a part not picked is put aside, every line of a picked part is taken up again; the rest stays. */
export function skipForNeed(had: SetupKey[], picked: GroupKey[]): SetupKey[] {
  const pick = cleanNeed(picked), inNeed = (k: SetupKey) => NEED_GROUPS.includes(GROUP_OF[k] as GroupKey);
  return cleanSkip([...had.filter((k) => !inNeed(k)), ...SETUP_KEYS.filter((k) => inNeed(k) && !pick.includes(GROUP_OF[k] as GroupKey))]);
}
export const withSkip = (had: SetupKey[], keys: SetupKey[], on: boolean): SetupKey[] => cleanSkip(on ? [...had, ...keys] : had.filter((k) => !keys.includes(k)));
/** "12 of 31", with what was put aside said apart: never a plain "complete" while something was left out. */
export const setupSay = (v: Pick<SetupView, "done" | "skipped" | "total" | "allDone">, hi: boolean): string => {
  const aside = v.skipped ? (hi ? ` · ${v.skipped} अभी नहीं` : ` · ${v.skipped} not now`) : "";
  return v.allDone ? (hi ? `Set-up पूरा${aside}` : `Set-up complete${aside}`) : (hi ? `${v.total} में से ${v.done} हो गए${aside}` : `${v.done} of ${v.total} done${aside}`);
};
