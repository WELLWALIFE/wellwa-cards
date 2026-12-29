// "One set-up page" (docs/LAUNCH-PLAN.md, D): every set-up of the app on one page, each line with its state and ONE button that
// opens the place where it is really set. This file is only the thinking: which lines there are, what each one's state is from the
// facts that were read, "Ready for customers: N of M", and which single step comes next. It changes nothing and knows no screen.
// A fact that could not be read is null: its line says "could not check", is never counted as done and is never pushed as the next step.
// Pure; tested in setup-all.test.mjs. The facts come from /api/setup/state (the account's records) and from the phone itself.

export type SetupKey =
  | "business" | "logo" | "profiles" | "hours" | "website" | "address" | "products" | "bills"
  | "mobile" | "whatsapp" | "line"
  | "who" | "training" | "sources" | "integrations" | "followups" | "crm" | "staff" | "manager"
  | "posts" | "google" | "facebook" | "instagram" | "auto"
  | "items" | "pay" | "repeat" | "links" | "booking" | "calls" | "ads" | "seo" | "orders" | "jewel" | "rate"
  | "push" | "language" | "plan" | "password" | "delete";
export type GroupKey = "identity" | "reach" | "site" | "bills" | "marketing" | "team" | "crm" | "you";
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
};
export const NO_SERVER_FACTS: ServerFacts = { billsOpen: null, card: null, products: null, staff: null, followups: null, social: null, google: null, bills: null, manager: null, apps: null };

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
  key: SetupKey; emoji: string; en: string; hi: string; subEn: string; subHi: string;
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

/** The groups and the order of the lines in each: the page reads top to bottom in the order a new shop really sets up (owner, 29 Dec 2026:
 *  "first what is needed first; a heading holds only what belongs to it"). The counted lines (STEP) follow the same order. */
export const SETUP_GROUPS: { key: GroupKey; en: string; hi: string; keys: SetupKey[] }[] = [
  { key: "identity", en: "1. Who you are", hi: "1. आपकी पहचान", keys: ["business", "logo", "mobile"] },
  { key: "reach", en: "2. How customers reach you", hi: "2. ग्राहक आप तक कैसे पहुँचें", keys: ["whatsapp", "who", "training", "products", "hours"] },
  { key: "site", en: "3. Website and card", hi: "3. Website और card", keys: ["website", "address", "links", "booking", "seo"] },
  { key: "bills", en: "4. Bills and payment", hi: "4. बिल और payment", keys: ["bills", "pay", "items", "repeat"] },
  { key: "marketing", en: "5. Marketing", hi: "5. Marketing", keys: ["google", "facebook", "instagram", "posts", "ads", "auto", "profiles"] },
  { key: "team", en: "6. Team and AI Manager", hi: "6. Team और AI Manager", keys: ["staff", "manager", "line", "calls"] },
  { key: "crm", en: "7. CRM: advanced settings", hi: "7. CRM की advanced settings", keys: ["sources", "integrations", "followups", "crm", "orders", "jewel", "rate"] },
  { key: "you", en: "8. This phone and your account", hi: "8. यह phone और आपका account", keys: ["push", "language", "plan", "password", "delete"] },
];
/** The ten lines "Ready for customers" counts, in the order the next step is pushed (the page's own order). */
const STEP: Partial<Record<SetupKey, number>> = { business: 1, mobile: 2, whatsapp: 3, who: 4, training: 5, hours: 6, website: 7, bills: 8, google: 9, posts: 10 };
const GROUP_OF: Partial<Record<SetupKey, GroupKey>> = Object.fromEntries(SETUP_GROUPS.flatMap((g) => g.keys.map((k) => [k, g.key])));
const PLACE: Partial<Record<SetupKey, number>> = Object.fromEntries(SETUP_GROUPS.flatMap((g) => g.keys).map((k, i) => [k, i]));

const PLAN_HREF = "/poster/plan";
const HERE = "/poster/setup/all";
const conn = (c: Conn | undefined | null): SetupState => (c == null ? "unknown" : c === "ok" ? "on" : c === "reconnect" ? "unfinished" : "off");
const SPEAK_WORD: Record<Speak, Words> = { off: { en: "Off", hi: "बंद" }, less: { en: "Less", hi: "कम" }, normal: { en: "Normal", hi: "ठीक" }, more: { en: "More", hi: "ज़्यादा" } };
export const SPEAK_KEYS: Speak[] = ["off", "less", "normal", "more"];
export const speakWord = (s: Speak, hi: boolean) => SPEAK_WORD[s][hi ? "hi" : "en"];

const DEFS: Def[] = [
  /* ---- your business ---- */
  { key: "business", emoji: "🏪", en: "Business details", hi: "कारोबार की जानकारी", subEn: "Name, kind of work and city", subHi: "नाम, काम और शहर", kind: "task", owner: true,
    href: () => "/poster/onboard?step=site",
    state: (f) => (!f.business ? "unknown" : f.business.name && f.business.kind ? "on" : f.business.name || f.business.kind ? "unfinished" : "off") },
  { key: "logo", emoji: "🎯", en: "Logo and brand", hi: "Logo और brand", subEn: "On your posters, bills and website", subHi: "Poster, बिल और website पर", kind: "task", owner: true,
    href: () => "/poster/brand/setup",
    state: (f) => (f.logo === null ? "unknown" : f.logo ? "on" : "off") },
  { key: "profiles", emoji: "🖼️", en: "Name and photo on posters", hi: "Poster पर नाम और photo", subEn: "Name, photo, number and language of each profile", subHi: "हर profile का नाम, photo, नंबर और भाषा", kind: "plain", owner: true,
    href: () => "/poster/profiles", state: () => "none" },
  { key: "website", emoji: "🌐", en: "Website and card", hi: "Website और card", subEn: "Your business on one link", subHi: "आपका कारोबार एक link पर", kind: "task", owner: true,
    href: () => "/poster/website/edit",
    state: (f) => (!f.card ? "unknown" : f.card.real && f.card.site ? "on" : f.card.real ? "unfinished" : "off"),
    note: (f) => (f.card?.real && !f.card.site ? { en: "The card is made. The website is not on yet.", hi: "Card बन गया है। Website अभी चालू नहीं है।" } : null) },
  { key: "address", emoji: "🌍", en: "Web address", hi: "Web address", subEn: "Change your link, or use your own www name", subHi: "अपना link बदलें, या अपना www नाम लगाएँ", kind: "plain", owner: true,
    href: () => "/poster/site/link", state: () => "none" },
  { key: "products", emoji: "🛍️", en: "Products and prices", hi: "Products और दाम", subEn: "What you sell: on your website, posters and in the AI's answers", subHi: "आप क्या बेचते हैं: website, poster और AI के जवाब में", kind: "task", owner: true,
    href: () => "/poster/products",
    state: (f) => (f.products === null ? "unknown" : f.products > 0 ? "on" : "off") },
  { key: "hours", emoji: "🕘", en: "Opening hours", hi: "खुलने का समय", subEn: "With your address and map, shown to customers", subHi: "पता और map के साथ, ग्राहकों को दिखता है", kind: "task", owner: true,
    // The set-up's own screen: it keeps the hours with the account AND on the website; the card editor changed only that one card.
    href: (f) => (f.card?.real ? `/poster/onboard?step=where&back=${HERE}` : "/poster/website/edit"),
    state: (f) => (!f.card ? "unknown" : f.card.hours ? "on" : "off"),
    note: (f) => (f.card && !f.card.real ? { en: "Make your card first. The hours go on it.", hi: "पहले card बनाएँ। समय उसी पर लिखा जाता है।" } : null) },
  { key: "bills", emoji: "🧾", en: "Bills and payments", hi: "बिल और payment", subEn: "Shop name on the bill and how customers pay you", subHi: "बिल पर दुकान का नाम और ग्राहक पैसा कैसे दें", kind: "task", owner: true,
    href: () => "/poster/mobile/settings",
    state: (f) => (f.billsOpen === false ? "plan" : f.billsOpen === null || !f.bills ? "unknown" : f.bills.shop && f.bills.pay ? "on" : f.bills.shop || f.bills.pay ? "unfinished" : "off"),
    note: (f) => (f.billsOpen && f.bills && f.bills.shop !== f.bills.pay ? (f.bills.shop ? { en: "Add your UPI or online payment so customers can pay.", hi: "UPI या online payment जोड़ें ताकि ग्राहक पैसा दे सकें।" } : { en: "Write your shop's name for the bill.", hi: "बिल के लिए दुकान का नाम लिखें।" }) : null) },

  /* ---- your numbers ---- */
  { key: "mobile", emoji: "📱", en: "Login mobile number", hi: "Login का mobile नंबर", subEn: "The number you log in with", subHi: "जिस नंबर से आप login करते हैं", kind: "task", owner: true,
    href: () => `/poster/onboard?step=you&back=${HERE}`,
    state: (f) => (f.mobile === null ? "unknown" : f.mobile ? "on" : "off") },
  { key: "whatsapp", emoji: "💬", en: "WhatsApp number for customers", hi: "ग्राहकों वाला WhatsApp नंबर", subEn: "Linked by scanning a code. Customers write to it.", subHi: "Code scan करके जुड़ता है। ग्राहक इसी पर लिखते हैं।", kind: "task", owner: true,
    href: () => "/poster/leads?tab=wa",
    state: (f) => (!f.wa ? "unknown" : f.wa.linked && !f.wa.broken ? "on" : f.wa.linked ? "unfinished" : "off"),
    note: (f) => (f.wa?.linked && f.wa.broken ? { en: "Messages are not coming in. Link the number again.", hi: "Message नहीं आ रहे। नंबर फिर से जोड़ें।" } : null) },
  { key: "line", emoji: "📞", en: "AI Manager's own number", hi: "AI Manager का अपना नंबर", subEn: "A second WhatsApp number your team hears from", subHi: "दूसरा WhatsApp नंबर, जिससे आपकी team को message जाते हैं", kind: "task", owner: true,
    href: () => "/poster/manager/setup",
    state: (f) => (!f.manager ? "unknown" : f.manager.line ? "on" : "off") },

  /* ---- customers and team ---- */
  { key: "who", emoji: "🙋", en: "Who answers customers", hi: "ग्राहकों को जवाब कौन देता है", subEn: "The AI, or you yourself", subHi: "AI, या आप खुद", kind: "switch", owner: true,
    href: () => "/poster/ai",
    // A choice made is a finished line, whichever it is. With no choice on record the AI's own switch tells: on = the AI answers.
    state: (f) => (f.aiPlan === false ? "plan" : f.who === "ai" || f.who === "ai_then_me" ? "on" : f.who === "me" ? "off" : f.wa && !f.wa.linked ? "off" : f.aiOn === null ? "unknown" : f.aiOn ? "on" : "off"),
    note: (f) => (f.aiPlan === false ? null
      : f.who === "ai" ? { en: "The AI answers.", hi: "AI जवाब देता है।" }
      : f.who === "ai_then_me" ? { en: "The AI answers first, then you.", hi: "पहले AI जवाब देता है, फिर आप।" }
      : f.who === "me" ? { en: "You answer yourself.", hi: "आप खुद जवाब देते हैं।" }
      : f.wa && !f.wa.linked ? { en: "Link your WhatsApp number first.", hi: "पहले अपना WhatsApp नंबर जोड़ें।" }
      : f.aiOn ? { en: "The AI answers.", hi: "AI जवाब देता है।" } : f.aiOn === false ? { en: "The AI is off. You answer yourself.", hi: "AI बंद है। आप खुद जवाब देते हैं।" } : null) },
  { key: "training", emoji: "🤖", en: "AI training and prices", hi: "AI की training और दाम", subEn: "What the AI knows about your business and your prices", subHi: "AI आपके कारोबार और दाम के बारे में क्या जानता है", kind: "task", owner: true,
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
  { key: "sources", emoji: "📥", en: "Where leads come from", hi: "Lead कहाँ से आएँ", subEn: "Your website, Google Forms, IndiaMART, JustDial, Facebook, Excel", subHi: "आपकी website, Google Forms, IndiaMART, JustDial, Facebook, Excel", kind: "plain", owner: true,
    href: () => "/poster/crm?s=settings&open=sources", state: () => "none" },
  { key: "integrations", emoji: "🔌", en: "Integrations", hi: "Integrations", subEn: "Google Sheets, Zapier and other apps", subHi: "Google Sheets, Zapier और दूसरे app", kind: "plain", owner: true,
    href: () => "/poster/crm?s=settings&open=integrations", state: () => "none" },
  { key: "followups", emoji: "🔔", en: "Follow-ups", hi: "Follow-up", subEn: "Customers who went quiet are reminded by themselves", subHi: "जो ग्राहक चुप हो गए, उन्हें अपने-आप याद दिलाया जाता है", kind: "switch", owner: true,
    href: () => "/poster/crm?s=settings",
    state: (f) => (f.followups === null ? "unknown" : f.followups ? "on" : "off") },
  { key: "crm", emoji: "⚙️", en: "Customer list", hi: "ग्राहकों की list", subEn: "Stages, your own fields, who gets a new lead", subHi: "Stage, अपने field, नया lead किसे मिले", kind: "plain", owner: true,
    href: () => "/poster/crm?s=settings", state: () => "none" },
  { key: "staff", emoji: "👷", en: "Staff", hi: "Staff", subEn: "Your people, their work and their login", subHi: "आपके लोग, उनका काम और उनका login", kind: "task", owner: true,
    href: () => "/poster/staff",
    state: (f) => (f.staff === null ? "unknown" : f.staff > 0 ? "on" : "off"),
    note: (f) => (f.staff ? { en: f.staff === 1 ? "1 person added." : `${f.staff} people added.`, hi: `${f.staff} लोग जुड़े हैं।` } : null) },
  { key: "manager", emoji: "📋", en: "AI Manager: its name and how much it speaks", hi: "AI Manager: उसका नाम और वह कितना बोले", subEn: "How much it writes to you", subHi: "वह आपको कितना लिखे", kind: "switch", owner: true,
    href: () => "/poster/manager/setup",
    state: (f) => (!f.manager ? "unknown" : f.manager.speak === "off" ? "off" : "on"),
    note: (f) => (f.manager ? { en: `Name: ${f.manager.name}. Speaks: ${SPEAK_WORD[f.manager.speak].en}.`, hi: `नाम: ${f.manager.name}। बोलना: ${SPEAK_WORD[f.manager.speak].hi}।` } : null) },

  /* ---- posts and connections ---- */
  { key: "google", emoji: "🔎", en: "Google", hi: "Google", subEn: "Your shop on Google Search and Maps", subHi: "Google Search और Maps पर आपकी दुकान", kind: "task", owner: true,
    href: () => "/poster/social?tab=google", state: (f) => conn(f.google?.conn),
    note: (f) => (f.google?.conn === "reconnect" ? { en: "It stopped working. Connect it again.", hi: "यह रुक गया है। फिर से जोड़ें।" } : null) },
  { key: "facebook", emoji: "📘", en: "Facebook", hi: "Facebook", subEn: "Your Facebook Page", subHi: "आपका Facebook Page", kind: "task", owner: true,
    href: () => "/poster/social?tab=facebook", state: (f) => conn(f.social?.facebook),
    note: (f) => (f.social?.facebook === "reconnect" ? { en: "It stopped working. Connect it again.", hi: "यह रुक गया है। फिर से जोड़ें।" } : null) },
  { key: "instagram", emoji: "📸", en: "Instagram", hi: "Instagram", subEn: "Your Instagram account", subHi: "आपका Instagram account", kind: "task", owner: true,
    href: () => "/poster/social?tab=instagram", state: (f) => conn(f.social?.instagram),
    note: (f) => (f.social?.instagram === "reconnect" ? { en: "It stopped working. Connect it again.", hi: "यह रुक गया है। फिर से जोड़ें।" } : null) },
  { key: "posts", emoji: "📣", en: "Daily posts by themselves", hi: "रोज़ के post अपने-आप", subEn: "A new post goes out every morning", subHi: "हर सुबह नया post अपने-आप जाता है", kind: "switch", owner: true,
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
  { key: "items", emoji: "📦", en: "Items and stock", hi: "सामान और स्टॉक", subEn: "What you bill: price, GST and how many are left", subHi: "जिसका बिल बनता है: दाम, GST और कितना बचा", kind: "task", owner: true,
    href: () => "/poster/mobile/items",
    state: (f) => (f.billsOpen === false ? "plan" : !f.apps || f.apps.items === null ? "unknown" : f.apps.items > 0 ? "on" : "off"),
    note: (f) => (f.billsOpen && f.apps?.items === 0 && (f.products ?? 0) > 0 ? { en: "Your website's products can be brought in with one tap.", hi: "Website के products एक tap में यहाँ आ सकते हैं।" } : null) },
  { key: "pay", emoji: "💳", en: "Online payment", hi: "Online payment", subEn: "Card and UPI payment on bills and in your website's cart, into your own account", subHi: "बिल पर और website के cart में card और UPI से payment, सीधे आपके खाते में", kind: "task", owner: true,
    href: () => "/poster/mobile/settings#online-pay",
    state: (f) => (f.billsOpen === false ? "plan" : !f.apps || f.apps.payOn === null ? "unknown" : f.apps.payOn ? "on" : "off") },
  { key: "repeat", emoji: "🔁", en: "Monthly bills", hi: "हर महीने के बिल", subEn: "Bills that are made again every month", subHi: "जो बिल हर महीने अपने-आप बनें", kind: "switch", owner: true,
    href: () => "/poster/mobile/recurring",
    state: (f) => (f.billsOpen === false ? "plan" : !f.apps ? "unknown" : f.apps.repeat > 0 ? "on" : "off") },
  { key: "links", emoji: "🔗", en: "UPI and social links", hi: "UPI और social links", subEn: "Your UPI ID, Instagram, Facebook and YouTube on the website", subHi: "Website पर आपकी UPI ID, Instagram, Facebook और YouTube", kind: "task", owner: true,
    href: () => `/poster/onboard?step=extras&part=links&back=${HERE}`,
    state: (f) => (!f.apps ? "unknown" : f.apps.links ? "on" : "off") },
  { key: "booking", emoji: "📅", en: "Booking hours", hi: "Booking का समय", subEn: "Which days and times customers may book on your website", subHi: "Website पर ग्राहक किस दिन और समय book कर सकें", kind: "task", owner: true,
    href: () => "/poster/website/edit?open=booking",
    state: (f) => (!f.apps ? "unknown" : f.apps.booking ? "on" : "off") },
  { key: "orders", emoji: "🧵", en: "Orders and job cards", hi: "Order और job card", subEn: "The steps of the work, items and measurements", subHi: "काम के step, सामान और नाप", kind: "task", owner: true, show: (f) => f.apps?.orders === true,
    href: () => "/poster/orders/setup", state: (f) => (f.apps?.ordersSet ? "on" : "off") },
  { key: "jewel", emoji: "💍", en: "Jewellery settings", hi: "ज्वेलरी की settings", subEn: "The shop on the bill, making, purities and GST", subHi: "बिल पर दुकान, मेकिंग, purity और GST", kind: "task", owner: true, show: (f) => f.apps?.jewellery === true,
    href: () => "/poster/jewellery/settings", state: (f) => (f.apps?.jewelSet ? "on" : "off") },
  { key: "rate", emoji: "🪙", en: "Gold and silver rate", hi: "सोने-चाँदी का rate", subEn: "Today's rate, used in every jewellery bill", subHi: "आज का rate, जो हर ज्वेलरी बिल में लगता है", kind: "plain", owner: true, show: (f) => f.apps?.jewellery === true,
    href: () => "/poster/jewellery/rate", state: () => "none" },
  { key: "calls", emoji: "☎️", en: "AI phone calls", hi: "AI phone calls", subEn: "The AI that answers your phone", subHi: "AI जो आपका phone उठाता है", kind: "plain", owner: true, href: () => "/poster/leads?tab=phone", state: () => "none" },
  { key: "ads", emoji: "📢", en: "Ads", hi: "विज्ञापन", subEn: "Your ad account, budget and running ads", subHi: "आपका ad account, budget और चल रहे विज्ञापन", kind: "plain", owner: true, href: () => "/poster/ads", state: () => "none" },
  { key: "seo", emoji: "🔍", en: "Google search words (SEO)", hi: "Google search के शब्द (SEO)", subEn: "The words your website is found by", subHi: "किन शब्दों से आपकी website मिले", kind: "plain", owner: true, href: () => "/poster/seo", state: () => "none" },

  /* ---- this phone and your account ---- */
  { key: "push", emoji: "🔔", en: "Notifications on this phone", hi: "इस phone पर notification", subEn: "A new customer or payment rings here", subHi: "नया ग्राहक या payment आते ही यहाँ घंटी बजती है", kind: "switch", owner: false,
    href: () => "",   // turned on right on the page: it is this phone's own switch
    state: (f) => (f.push === null || f.push === "unsupported" ? "unknown" : f.push === "on" ? "on" : f.push === "blocked" ? "unfinished" : "off"),
    note: (f) => (f.push === "blocked" ? { en: "They are blocked. Allow them in this phone's settings for the app.", hi: "ये रोके हुए हैं। Phone की settings में इस app के लिए चालू करें।" }
      : f.push === "unsupported" ? { en: "This phone or browser cannot show them.", hi: "यह phone या browser इन्हें नहीं दिखा सकता।" } : null) },
  { key: "language", emoji: "🌐", en: "Language", hi: "भाषा", subEn: "Hindi or English on every screen", subHi: "हर screen पर हिंदी या English", kind: "plain", owner: false, href: () => "", state: () => "none" },
  { key: "plan", emoji: "💎", en: "Plan and credits", hi: "Plan और credits", subEn: "What is running, till when, and buying more", subHi: "क्या चालू है, कब तक, और ख़रीदना", kind: "plain", owner: true, href: () => "/poster/plan", state: () => "none" },
  { key: "password", emoji: "🔑", en: "Password", hi: "Password", subEn: "Change the password you log in with", subHi: "Login का password बदलें", kind: "plain", owner: true, href: () => "/poster/account/password", state: () => "none" },
  { key: "delete", emoji: "🗑️", en: "Delete account", hi: "Account delete करें", subEn: "Remove your account and everything in it", subHi: "अपना account और उसका सब कुछ हटाएँ", kind: "plain", owner: true, href: () => "/poster/account/delete", state: () => "none" },
];
export const SETUP_KEYS: SetupKey[] = SETUP_GROUPS.flatMap((g) => g.keys);
if (SETUP_KEYS.length !== DEFS.length || DEFS.some((d) => PLACE[d.key] === undefined)) throw new Error("setup-all: every line must be in exactly one group");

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
  state: SetupState; pill: Pill | null; button: Words; href: string; note: Words | null;
  /** counted in "Ready for customers" for this account (a line its plan does not have is not counted) */
  counted: boolean; done: boolean;
};
export type SetupView = { groups: { key: GroupKey; en: string; hi: string; lines: SetupLine[] }[]; lines: SetupLine[]; done: number; total: number; next: SetupLine | null; allDone: boolean };

/** "Who answers customers" is finished once a choice is on record, whichever it is; every other line when it is on. */
const isDone = (d: Def, state: SetupState, f: SetupFacts) => state === "on" || (d.key === "who" && state === "off" && f.who === "me");

/** The whole page from the facts. `staff`: a staff login sees only what is its own (this phone), never the business's lines. */
export function setupView(f: SetupFacts, opts: { staff?: boolean } = {}): SetupView {
  const lines: SetupLine[] = DEFS.filter((d) => (!opts.staff || !d.owner) && (!d.show || d.show(f))).map((d) => {
    const state = d.state(f);
    return {
      key: d.key, group: GROUP_OF[d.key] ?? "you", emoji: d.emoji, en: d.en, hi: d.hi, subEn: d.subEn, subHi: d.subHi,
      state, pill: pillOf(state, d.kind), button: buttonOf(state), href: state === "plan" ? PLAN_HREF : d.href(f), note: d.note?.(f) ?? null,
      counted: STEP[d.key] !== undefined && state !== "plan", done: isDone(d, state, f),
    };
  }).sort((a, b) => (PLACE[a.key] ?? 99) - (PLACE[b.key] ?? 99));
  const counted = lines.filter((l) => l.counted);
  const step = (l: SetupLine) => STEP[l.key] ?? 99;
  // The next step: the first counted line, in the order a shop really sets up, that is known to be open. What could not be read waits.
  const next = [...counted].sort((a, b) => step(a) - step(b)).find((l) => !l.done && (l.state === "off" || l.state === "unfinished")) ?? null;
  const done = counted.filter((l) => l.done).length;
  return {
    groups: SETUP_GROUPS.map((g) => ({ ...g, lines: lines.filter((l) => l.group === g.key) })).filter((g) => g.lines.length),
    lines, done, total: counted.length, next, allDone: counted.length > 0 && done === counted.length,
  };
}
