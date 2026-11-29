// The Shubhora partner assistant's numbered menu (owner, 28 Nov 2026): a hello gets the menu, a number gets that option's
// fixed answer, and the AI answers only what falls outside it.
//
// Three layers, the first one that has a value wins, per item and per link (and, since 29 Nov 2026, per name, per "taken out
// of the menu", per added option / link and for the order — owner: "koi 3 menu bhejna chahta hai, koi ek aur add karna chahta
// hai, koi naam change karna chahta hai"):
//   1. the partner's own change (card.botMenu — AI Training → "मेरा मेनू"),
//   2. Shubhora's text set in Super Admin → Shubhora AI → Menu (platform_settings.shubhora_menu),
//   3. the built-in text below.
// An empty value always falls through, so a deploy that improves the built-in text still reaches everyone who did not
// change that item. Nothing is copied into the card: a change in Super Admin reaches every partner within 5 minutes.
//
// Plain JS on purpose: the WhatsApp bridge is not compiled; the app imports the same file (card chat, admin, AI Training).

/** Placeholders a reply may use. A line whose placeholder has no value (e.g. no PDF on this number) is left out. */
// {check} = the free Google check (shubhora.com/google-check) with the partner's card on it, so the lead is theirs.
export const MENU_PLACEHOLDERS = ["join", "tutorial", "productVideo", "planVideo", "pdf", "card", "seller", "check"];

/** The Shubhora links every partner's assistant may send (built-in values; Super Admin and the partner may change each). */
export const MENU_LINKS = [
  { key: "pdf", hi: "Shubhora presentation PDF", en: "Shubhora presentation PDF", def: "/api/stock/demo/shubhora-presentation-2026-11.pdf" },
  { key: "productVideo", hi: "Shubhora वीडियो (3½ मिनट)", en: "Shubhora video (3½ min)", def: "https://youtu.be/kQuN3OVBNl0" },
  { key: "planVideo", hi: "Direct Selling Plan वीडियो", en: "Direct Selling Plan video", def: "https://drive.google.com/file/d/13Ab-g716FSCNmj4UkYk7jClcgM8eo07w/view" },
  { key: "tutorial", hi: "स्टेप-बाय-स्टेप वीडियो", en: "Step-by-step video", def: "https://www.facebook.com/reel/1078388548446035/" },
];

/** The options, in menu order. `partner: true` = left out when the seller switched the partner programme off.
 *  `call: true` = not a fixed text: the partner is told and the customer gets the call line. */
export const MENU_ITEMS = [
  {
    id: "website",
    title: { hi: "वेबसाइट + डिजिटल V-Card", en: "Website + digital V-Card" },
    chip: { hi: "वेबसाइट + V-Card", en: "Website + V-Card" },
    reply: {
      hi: [
        "आपकी अपनी वेबसाइट और डिजिटल V-Card — दोनों एक लिंक पर, QR के साथ 🎉",
        "• 12 डिज़ाइन में से अपनी पसंद का — 24 से 48 घंटे में तैयार",
        "• फोटो, रेट, प्रोडक्ट खुद बदलिए · WhatsApp पर ऑर्डर",
        "• Website Standard ₹2,999 साल (GST सहित) — रोज़ ₹10 से भी कम",
        "• Website Premium ₹5,999 साल — पूरा SEO, वेबसाइट पर AI चैट, फोन में ऐप जैसी, और Growth Plan का पहला महीना फ्री",
        "",
        "यहाँ से शुरू कीजिए 👉 {join}",
        "स्टेप-बाय-स्टेप वीडियो: {tutorial}",
        "बन जाए तो लिंक यहाँ भेजिए — मैं चेक करके बताऊँगा कि और अच्छा कैसे बने।",
      ].join("\n"),
      en: [
        "Your own website and digital V-Card — both on one link, with a QR 🎉",
        "• Pick any of 12 designs — ready within 24 to 48 hours",
        "• Change photos, prices and products yourself · orders on WhatsApp",
        "• Website Standard ₹2,999 a year (GST included) — less than ₹10 a day",
        "• Website Premium ₹5,999 a year — complete SEO, AI chat on the website, installs like an app, and the Growth Plan's 1st month free",
        "",
        "Start here 👉 {join}",
        "Step-by-step video: {tutorial}",
        "Once it's ready, send me the link — I'll check it and tell you how to make it even better.",
      ].join("\n"),
    },
  },
  {
    id: "growth",
    title: { hi: "Growth Plan (सब कुछ एक साथ)", en: "Growth Plan (everything together)" },
    chip: { hi: "Growth Plan", en: "Growth Plan" },
    reply: {
      hi: [
        "Growth Plan — आपकी पूरी ऑनलाइन मार्केटिंग, ₹2,999 महीना (GST सहित) 🚀",
        "• रोज़ नया पोस्टर — Facebook / Instagram पर अपने-आप पोस्ट",
        "• WhatsApp पर 24×7 AI जवाब",
        "• CRM — हर लीड और फॉलो-अप एक जगह",
        "• Google रिव्यू के जवाब और पोस्ट",
        "• WhatsApp ब्रॉडकास्ट + महीने की रिपोर्ट",
        "अलग-अलग लें तो ₹4,696 महीना — Growth Plan में सब ₹2,999 में। Website Premium के साथ पहला महीना फ्री।",
        "",
        "3½ मिनट में पूरा देखिए: {productVideo}",
        "शुरू कीजिए 👉 {join}",
      ].join("\n"),
      en: [
        "Growth Plan — your whole online marketing for ₹2,999 a month (GST included) 🚀",
        "• A new poster every day — auto-posted to Facebook / Instagram",
        "• 24×7 AI replies on WhatsApp",
        "• CRM — every lead and follow-up in one place",
        "• Google review replies and posts",
        "• WhatsApp broadcasts + a monthly report",
        "Taken one by one it is ₹4,696 a month — the Growth Plan gives it all for ₹2,999. 1st month free with Website Premium.",
        "",
        "See it all in 3½ minutes: {productVideo}",
        "Start here 👉 {join}",
      ].join("\n"),
    },
  },
  {
    id: "software",
    title: { hi: "कस्टम सॉफ्टवेयर और ऑटोमेशन", en: "Custom software & automation" },
    chip: { hi: "कस्टम सॉफ्टवेयर", en: "Custom software" },
    reply: {
      hi: [
        "आपके काम के हिसाब से कोई भी सॉफ्टवेयर — Shubhora बनाकर देता है:",
        "• मोबाइल ऐप या वेबसाइट",
        "• CRM / ERP, बिलिंग, डैशबोर्ड",
        "• WhatsApp, लीड और फॉलो-अप का ऑटोमेशन",
        "• AI चैटबॉट, Tally / पेमेंट / Google Sheets इंटीग्रेशन",
        "साथ में एक डेडिकेटेड अकाउंट मैनेजर।",
        "",
        "आपको क्या बनवाना है — थोड़ा बताइए, तो आपके लिए सही सॉल्यूशन बताता हूँ।",
      ].join("\n"),
      en: [
        "Any software your work needs — Shubhora builds it for you:",
        "• A mobile app or website",
        "• CRM / ERP, billing, dashboards",
        "• Automation for WhatsApp, leads and follow-ups",
        "• AI chatbots, Tally / payment / Google Sheets integrations",
        "With a dedicated account manager.",
        "",
        "What would you like built? Tell me a little and I'll suggest the right solution.",
      ].join("\n"),
    },
  },
  {
    id: "whatsapp",
    title: { hi: "WhatsApp AI 24×7", en: "WhatsApp AI 24×7" },
    chip: { hi: "WhatsApp AI", en: "WhatsApp AI" },
    reply: {
      hi: [
        "WhatsApp AI असिस्टेंट — आपके अपने नंबर से 24×7 जवाब 🤖",
        "• रेट, टाइमिंग, लोकेशन, बुकिंग — सिर्फ आपकी दी हुई जानकारी से",
        "• हर चैट लीड बनती है; कोई कॉल माँगे तो आपको तुरंत अलर्ट",
        "• हिंदी, English और दूसरी भारतीय भाषाओं में",
        "• आप खुद भी उसी नंबर पर नॉर्मल चैट करते रहिए",
        "अकेला ₹1,499 महीना — या Growth Plan (₹2,999) में ये + रोज़ पोस्टर + CRM + Google + ब्रॉडकास्ट, सब साथ।",
        "",
        "शुरू कीजिए 👉 {join}",
      ].join("\n"),
      en: [
        "WhatsApp AI assistant — 24×7 replies from your own number 🤖",
        "• Prices, timings, location, bookings — only from what you have told it",
        "• Every chat becomes a lead; you get an alert the moment someone wants a call",
        "• In Hindi, English and other Indian languages",
        "• You keep chatting normally on the same number",
        "₹1,499 a month on its own — or the Growth Plan (₹2,999) gives this + daily posters + CRM + Google + broadcasts, all together.",
        "",
        "Start here 👉 {join}",
      ].join("\n"),
    },
  },
  {
    id: "crm",
    title: { hi: "CRM", en: "CRM" },
    chip: { hi: "CRM", en: "CRM" },
    reply: {
      hi: [
        "CRM — हर कस्टमर और लीड एक जगह 📋",
        "• कॉल, WhatsApp, कार्ड, फॉर्म — हर लीड अपने-आप सेव",
        "• फॉलो-अप रिमाइंडर, एक टैप में कॉल या WhatsApp",
        "• पाइपलाइन, टास्क और रिपोर्ट",
        "अकेला ₹999 महीना — या Growth Plan (₹2,999) में ये + WhatsApp AI + रोज़ पोस्टर + Google, सब साथ।",
        "टीम के लॉगिन या अपना अलग CRM चाहिए तो 3 भेजिए।",
        "",
        "शुरू कीजिए 👉 {join}",
      ].join("\n"),
      en: [
        "CRM — every customer and lead in one place 📋",
        "• Calls, WhatsApp, card, forms — every lead saved by itself",
        "• Follow-up reminders, call or WhatsApp in one tap",
        "• Pipeline, tasks and reports",
        "₹999 a month on its own — or the Growth Plan (₹2,999) gives this + WhatsApp AI + daily posters + Google, all together.",
        "Need logins for your team or a CRM of your own? Send 3.",
        "",
        "Start here 👉 {join}",
      ].join("\n"),
    },
  },
  {
    id: "direct",
    partner: true,
    title: { hi: "Direct Selling Plan", en: "Direct Selling Plan" },
    chip: { hi: "Direct Selling Plan", en: "Direct Selling Plan" },
    reply: {
      hi: [
        "Shubhora Direct Selling Plan — अपने फोन से, अपने शहर में, अपना बिज़नेस 💼",
        "आज हर दुकान, डॉक्टर और कोचिंग को ऑनलाइन दिखना है — आप उन्हें Shubhora दिलाते हैं। कोई स्टॉक नहीं, रजिस्ट्रेशन फ्री; अपना Website प्लान चालू करते ही ID ग्रीन।",
        "कमाई के 5 तरीके: Direct Bonus 10% · Matching Bonus 10% · Sponsor Bonus (5 लेवल) · Renewal Income · 17 Rank Rewards। रोज़ 2 क्लोज़िंग, पेमेंट हर बुधवार।",
        "",
        "प्लान का वीडियो (हिंदी): {planVideo}",
        "पूरी डिटेल नीचे PDF में है 👇",
        "",
        "फ्री रजिस्ट्रेशन यहाँ से 👉 {join}",
        "रजिस्ट्रेशन में कोई दिक्कत आए तो बताइए — मैं मदद करता हूँ।",
        "[MEDIA] {pdf}",
      ].join("\n"),
      en: [
        "Shubhora Direct Selling Plan — your own business, from your phone, in your own city 💼",
        "Every shop, clinic and coaching centre needs to be online today — you help them get Shubhora. No stock, free registration; turn your own Website plan on and your ID goes Green.",
        "5 ways to earn: Direct Bonus 10% · Matching Bonus 10% · Sponsor Bonus (5 levels) · Renewal Income · 17 Rank Rewards. Two closings a day, payout every Wednesday.",
        "",
        "Plan video (Hindi): {planVideo}",
        "Full details in the PDF below 👇",
        "",
        "Register free here 👉 {join}",
        "If anything gets stuck while registering, tell me — I'll help.",
        "[MEDIA] {pdf}",
      ].join("\n"),
    },
  },
  {
    // Owner, 29 Nov 2026: "menu me ek point aur — why you need Shubhora? Reply achha likho, Google par test karne wala link ho,
    // taaki user ko pata chale wo market me kahan stand karta hai."
    id: "why",
    title: { hi: "आपको Shubhora क्यों चाहिए?", en: "Why do you need Shubhora?" },
    chip: { hi: "Shubhora क्यों?", en: "Why Shubhora?" },
    reply: {
      hi: [
        "आज ग्राहक दुकान पर आने से पहले Google पर ढूँढता है 🔍",
        "• जो Google पर ऊपर दिखता है, कॉल और ग्राहक उसी के पास जाते हैं",
        "• लोग rating और reviews देखकर ही भरोसा करते हैं",
        "• अपनी वेबसाइट, WhatsApp पर तुरंत जवाब और रोज़ की पोस्ट — फर्क यहीं से पड़ता है",
        "Shubhora यह सब एक जगह से सँभालता है, ताकि आपका बिज़नेस ऑनलाइन आगे दिखे।",
        "",
        "पहले खुद देखिए कि आपका बिज़नेस Google पर अभी कहाँ खड़ा है — 1 मिनट का फ्री टेस्ट (rating, reviews, Maps पर नंबर, आस-पास के competitors और 100 में से score):",
        "👉 {check}",
        "",
        "Score आ जाए तो यहाँ भेजिए — मैं बताऊँगा कि उसे कैसे बढ़ाएँ।",
      ].join("\n"),
      en: [
        "Today a customer looks on Google before walking into a shop 🔍",
        "• Whoever shows up higher on Google gets the calls and the customers",
        "• People trust a business by its rating and reviews",
        "• Your own website, instant replies on WhatsApp and a post every day — that is where the difference comes from",
        "Shubhora takes care of all of it from one place, so your business shows up ahead online.",
        "",
        "First see for yourself where your business stands on Google right now — a free 1-minute test (rating, reviews, Maps rank, nearby competitors and a score out of 100):",
        "👉 {check}",
        "",
        "Send me your score once you have it — I'll tell you how to raise it.",
      ].join("\n"),
    },
  },
  {
    id: "human",
    call: true,
    title: { hi: "इंसान से बात करें", en: "Talk to a person" },
    chip: { hi: "बात करें", en: "Talk to a person" },
    reply: { hi: "", en: "" },
  },
];

/** The first line of the menu a new chat gets ({seller} = the partner's first name). A partner or Super Admin may write their
 *  own (owner, 29 Nov 2026: "welcome message ko edit karna hai to kahan option hai"); the question line and the options follow it. */
export const MENU_WELCOME = {
  hi: "नमस्ते जी! 🙏 मैं {seller} जी का AI असिस्टेंट हूँ।",
  en: "Hello! 🙏 I'm {seller}'s AI assistant.",
};
const MAX_WELCOME = 400;
const okPhoto = (u) => /^https:\/\/\S+$/i.test(u);

const ITEM_IDS = new Set(MENU_ITEMS.map((i) => i.id));
const LINK_KEYS = new Set(MENU_LINKS.map((l) => l.key));
const MAX_TITLE = 60;
const MAX_REPLY = 1500;
const MAX_LINK_NAME = 60;
/** The most options a customer sees (the menu numbers run 1️⃣–9️⃣). */
export const MAX_MENU_ITEMS = 9;
/** Per layer (Super Admin / a partner): own options and own links that can be added. */
export const MAX_EXTRA_ITEMS = 6;
export const MAX_EXTRA_LINKS = 8;
/** An added option's id ("c" + 3–8 letters/digits) and an added link's key ("x" + 3–8): the key is also its placeholder, {xab12}. */
export const CUSTOM_ITEM_RE = /^c[a-z0-9]{3,8}$/;
export const CUSTOM_LINK_RE = /^x[a-z0-9]{3,8}$/;

const str = (v, max) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim().slice(0, max) : "");
const okUrl = (u) => /^https?:\/\/\S+$/i.test(u) || /^\/[^\s]*$/.test(u);
const text2 = (src, max) => {
  const o = {};
  if (!src || typeof src !== "object") return o;
  for (const lang of ["hi", "en"]) { const t = str(src[lang], max); if (t) o[lang] = t; }
  return o;
};

/**
 * A stored menu (Super Admin's or a partner's) made safe. Every part is optional; whatever is unusable is dropped:
 *   items      { [id]: { title?, reply?, hidden? } }  — a change to an option (built-in, or one added by a layer below)
 *   extra      [{ id, title, reply }]                 — options this layer added (id "c…")
 *   order      [id, …]                                — the order this layer wants (unknown ids dropped later)
 *   links      { [key]: url }                         — a link's address (built-in keys or added "x…" keys)
 *   linkNames  { [key]: name }                        — a link's name as shown in the editor
 *   linkOff    { [key]: true | false }                — true = this link is not sent (its lines are left out of answers)
 *   extraLinks [{ key, name, url }]                   — links / PDFs this layer added (key "x…", used as {xab12})
 * `hidden: false` / `linkOff: false` are kept: they bring back what the layer below took out.
 * @param {any} raw
 */
export function cleanMenuConfig(raw) {
  /** @type {any} */
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  const extra = [];
  for (const e of Array.isArray(raw.extra) ? raw.extra : []) {
    if (!e || typeof e !== "object" || !CUSTOM_ITEM_RE.test(String(e.id)) || extra.some((x) => x.id === e.id)) continue;
    const title = text2(e.title, MAX_TITLE);
    if (!title.hi && !title.en) continue;
    extra.push({ id: e.id, title, reply: text2(e.reply, MAX_REPLY) });
    if (extra.length >= MAX_EXTRA_ITEMS) break;
  }
  if (extra.length) out.extra = extra;
  const items = {};
  for (const [id, v] of Object.entries(raw.items && typeof raw.items === "object" ? raw.items : {})) {
    if (!(ITEM_IDS.has(id) || CUSTOM_ITEM_RE.test(id)) || !v || typeof v !== "object") continue;
    const it = {};
    for (const part of ["title", "reply"]) { const o = text2(v[part], part === "title" ? MAX_TITLE : MAX_REPLY); if (Object.keys(o).length) it[part] = o; }
    if (typeof v.hidden === "boolean") it.hidden = v.hidden;
    if (Object.keys(it).length) items[id] = it;
  }
  if (Object.keys(items).length) out.items = items;
  if (Array.isArray(raw.order)) {
    const order = [...new Set(raw.order.filter((id) => typeof id === "string" && (ITEM_IDS.has(id) || CUSTOM_ITEM_RE.test(id))))].slice(0, 30);
    if (order.length) out.order = order;
  }
  const extraLinks = [];
  for (const l of Array.isArray(raw.extraLinks) ? raw.extraLinks : []) {
    if (!l || typeof l !== "object" || !CUSTOM_LINK_RE.test(String(l.key)) || extraLinks.some((x) => x.key === l.key)) continue;
    const url = str(l.url, 500), name = str(l.name, MAX_LINK_NAME);
    if (!url || !okUrl(url) || !name) continue;
    extraLinks.push({ key: l.key, name, url });
    if (extraLinks.length >= MAX_EXTRA_LINKS) break;
  }
  if (extraLinks.length) out.extraLinks = extraLinks;
  const linkKey = (k) => LINK_KEYS.has(k) || CUSTOM_LINK_RE.test(k);
  const links = {};
  for (const [k, v] of Object.entries(raw.links && typeof raw.links === "object" ? raw.links : {})) {
    const u = str(v, 500);
    if (linkKey(k) && u && okUrl(u)) links[k] = u;
  }
  if (Object.keys(links).length) out.links = links;
  const linkNames = {};
  for (const [k, v] of Object.entries(raw.linkNames && typeof raw.linkNames === "object" ? raw.linkNames : {})) {
    const n = str(v, MAX_LINK_NAME);
    if (linkKey(k) && n) linkNames[k] = n;
  }
  if (Object.keys(linkNames).length) out.linkNames = linkNames;
  const linkOff = {};
  for (const [k, v] of Object.entries(raw.linkOff && typeof raw.linkOff === "object" ? raw.linkOff : {})) if (linkKey(k) && typeof v === "boolean") linkOff[k] = v;
  if (Object.keys(linkOff).length) out.linkOff = linkOff;
  // The welcome line (per language) and the photo that goes with the menu ("" = no photo, even if the layer below has one).
  const welcome = text2(raw.welcome, MAX_WELCOME);
  if (Object.keys(welcome).length) out.welcome = welcome;
  if (typeof raw.welcomeImage === "string") { const u = raw.welcomeImage.trim().slice(0, 500); if (u === "" || okPhoto(u)) out.welcomeImage = u; }
  return out;
}

/**
 * @typedef {{ hi: string, en: string }} Text2
 * @typedef {"built-in" | "shubhora" | "own"} Src
 * @typedef {{ id: string, custom: boolean, origin: Src, partner: boolean, call: boolean, hidden: boolean, hiddenSrc: Src,
 *   chip: Text2, title: Text2, reply: Text2, src: { title: Record<string, Src>, reply: Record<string, Src> } }} MenuItem
 * @typedef {{ key: string, custom: boolean, origin: Src, name: string, nameSrc: Src, url: string, urlSrc: Src, off: boolean,
 *   offSrc: Src, partner: boolean }} MenuLink
 * @typedef {{ items: MenuItem[], links: Record<string, string>, linkSrc: Record<string, string>, linkList: MenuLink[],
 *   welcome: Text2, welcomeSrc: Record<string, Src>, welcomeImage: string, welcomeImageSrc: Src }} Menu
 */

/**
 * The menu in force for one card. `platform` = Super Admin's layer, `own` = the card's botMenu; for each value the first
 * layer that has one wins (own → Super Admin → built-in). Items come in the order asked (own order → Super Admin's →
 * built-in, with "talk to a person" last and anything new before it), hidden ones included (flagged `hidden`).
 * `links` holds each link's full URL ("" when it is switched off); `linkSrc` where it came from ("off" when switched off).
 * @param {any} [platform] @param {any} [own] @param {string} [site]
 * @returns {Menu}
 */
export function resolveMenu(platform = {}, own = {}, site = "https://shubhora.com") {
  const P = cleanMenuConfig(platform), O = cleanMenuConfig(own);
  const base = String(site || "https://shubhora.com").replace(/\/$/, "");
  const abs = (u) => (u.startsWith("/") ? base + u : u);
  /** @type {{ def: any, origin: Src }[]} */
  const defs = MENU_ITEMS.filter((i) => !i.call).map((def) => ({ def, origin: "built-in" }));
  for (const e of P.extra || []) defs.push({ def: e, origin: "shubhora" });
  for (const e of O.extra || []) { const at = defs.findIndex((d) => d.def.id === e.id); if (at >= 0) defs.splice(at, 1); defs.push({ def: e, origin: "own" }); }
  for (const def of MENU_ITEMS.filter((i) => i.call)) defs.push({ def, origin: "built-in" });
  // An added option written in one language only answers in that language for both (a built-in one keeps its own two).
  const pickText = (id, def, part, lang) => {
    const o = O.items?.[id]?.[part]?.[lang], p = P.items?.[id]?.[part]?.[lang];
    const b = def[part]?.[lang] || (part === "title" || !ITEM_IDS.has(id) ? def[part]?.[lang === "hi" ? "en" : "hi"] : "") || "";
    return o ? { v: o, src: "own" } : p ? { v: p, src: "shubhora" } : { v: b, src: "built-in" };
  };
  let items = defs.map(({ def, origin }) => {
    const t = { hi: pickText(def.id, def, "title", "hi"), en: pickText(def.id, def, "title", "en") };
    const r = { hi: pickText(def.id, def, "reply", "hi"), en: pickText(def.id, def, "reply", "en") };
    const oh = O.items?.[def.id]?.hidden, ph = P.items?.[def.id]?.hidden;
    const named = origin !== "built-in" || t.hi.src !== "built-in" || t.en.src !== "built-in";
    return {
      id: def.id, custom: origin !== "built-in", origin, partner: !!def.partner, call: !!def.call,
      hidden: typeof oh === "boolean" ? oh : typeof ph === "boolean" ? ph : false,
      hiddenSrc: /** @type {Src} */ (typeof oh === "boolean" ? "own" : typeof ph === "boolean" ? "shubhora" : "built-in"),
      chip: named ? { hi: t.hi.v, en: t.en.v } : def.chip,
      title: { hi: t.hi.v, en: t.en.v }, reply: { hi: r.hi.v, en: r.en.v },
      src: { title: { hi: t.hi.src, en: t.en.src }, reply: { hi: r.hi.src, en: r.en.src } },
    };
  });
  const order = O.order || P.order;
  if (order) {
    const rank = new Map(order.map((id, n) => [id, n]));
    // An id the order names takes its place; one it does not name (added later) goes in just before "talk to a person".
    const pos = (i, n) => (rank.has(i.id) ? rank.get(i.id) : i.call ? 1000 : 500 + n);
    items = items.map((i, n) => ({ i, k: pos(i, n), n })).sort((a, b) => a.k - b.k || a.n - b.n).map((x) => x.i);
  }
  /** @type {Record<string, string>} */ const links = {};
  /** @type {Record<string, string>} */ const linkSrc = {};
  /** @type {MenuLink[]} */ const linkList = [];
  const ldefs = [
    ...MENU_LINKS.map((l) => ({ key: l.key, name: { hi: l.hi, en: l.en }, url: l.def, origin: "built-in", partner: l.key === "pdf" || l.key === "planVideo" })),
    ...(P.extraLinks || []).map((l) => ({ key: l.key, name: { hi: l.name, en: l.name }, url: l.url, origin: "shubhora", partner: false })),
  ];
  for (const l of O.extraLinks || []) { const at = ldefs.findIndex((d) => d.key === l.key); if (at >= 0) ldefs.splice(at, 1); ldefs.push({ key: l.key, name: { hi: l.name, en: l.name }, url: l.url, origin: "own", partner: false }); }
  for (const d of ldefs) {
    const ou = O.links?.[d.key], pu = P.links?.[d.key];
    const on = O.linkNames?.[d.key], pn = P.linkNames?.[d.key];
    const oo = O.linkOff?.[d.key], po = P.linkOff?.[d.key];
    const url = abs(ou || pu || d.url);
    const off = typeof oo === "boolean" ? oo : typeof po === "boolean" ? po : false;
    const urlSrc = ou ? "own" : pu ? "shubhora" : d.origin;
    links[d.key] = off ? "" : url;
    linkSrc[d.key] = off ? "off" : urlSrc;
    linkList.push({
      key: d.key, custom: d.origin !== "built-in", origin: /** @type {Src} */ (d.origin), partner: d.partner,
      name: on || pn || d.name.hi, nameSrc: on ? "own" : pn ? "shubhora" : /** @type {Src} */ (d.origin),
      url, urlSrc: /** @type {Src} */ (urlSrc), off, offSrc: typeof oo === "boolean" ? "own" : typeof po === "boolean" ? "shubhora" : "built-in",
    });
  }
  const w = (lang) => { const o = O.welcome?.[lang], p = P.welcome?.[lang]; return o ? { v: o, src: "own" } : p ? { v: p, src: "shubhora" } : { v: MENU_WELCOME[lang], src: "built-in" }; };
  const wh = w("hi"), we = w("en");
  const oi = O.welcomeImage, pi = P.welcomeImage;
  return {
    items, links, linkSrc, linkList,
    welcome: { hi: wh.v, en: we.v }, welcomeSrc: { hi: /** @type {Src} */ (wh.src), en: /** @type {Src} */ (we.src) },
    welcomeImage: typeof oi === "string" ? oi : typeof pi === "string" ? pi : "",
    welcomeImageSrc: /** @type {Src} */ (typeof oi === "string" ? "own" : typeof pi === "string" ? "shubhora" : "built-in"),
  };
}

/** The options shown to this card's customers, in order: hidden ones and (with the partner programme off) the Direct Selling
 *  Plan left out, at most nine.
 *  @param {Menu | undefined | null} menu @param {boolean} [partner] @returns {MenuItem[]} */
export function visibleItems(menu, partner = true) {
  return (menu?.items || resolveMenu().items).filter((i) => !i.hidden && (partner || !i.partner)).slice(0, MAX_MENU_ITEMS);
}

/** Is `k` a placeholder an answer may use: a built-in one, or an added link's key. */
const isPlaceholder = (k) => MENU_PLACEHOLDERS.includes(k) || CUSTOM_LINK_RE.test(k);

/** A reply template with its placeholders filled; a line whose placeholder has no value (a link switched off, no PDF on
 *  this number) is dropped. */
export function fillTemplate(text, values = {}) {
  return String(text || "").split("\n").filter((line) => {
    const keys = [...line.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter(isPlaceholder);
    return keys.every((k) => String(values[k] ?? "").trim());
  }).map((line) => line.replace(/\{(\w+)\}/g, (m, k) => (isPlaceholder(k) ? String(values[k]).trim() : m)))
    .join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/* ================= edits (the editors in AI Training and Super Admin build the next layer with these) ================= */

const clone = (x) => JSON.parse(JSON.stringify(x || {}));
const tidy = (c) => cleanMenuConfig(c);

/** One option's name or answer in one language; `value` null (or equal to the layer below, `below`) takes the change out. */
export function editItemText(layer, id, part, lang, value, below = "") {
  const c = clone(layer);
  const v = value == null ? "" : String(value).trim();
  const ex = (c.extra || []).find((e) => e.id === id);
  if (ex) { ex[part] = { ...(ex[part] || {}), [lang]: v }; return tidy(c); }
  c.items = c.items || {};
  const it = c.items[id] = c.items[id] || {};
  it[part] = { ...(it[part] || {}) };
  if (!v || v === String(below || "").trim()) delete it[part][lang]; else it[part][lang] = v;
  return tidy(c);
}
/** Take an option out of the menu (true), bring it back (false), or follow the layer below again (null). An option this layer
 *  added is deleted instead of hidden. */
export function editItemHidden(layer, id, hidden) {
  const c = clone(layer);
  if (hidden === true && (c.extra || []).some((e) => e.id === id)) {
    c.extra = c.extra.filter((e) => e.id !== id);
    if (c.items) delete c.items[id];
    if (c.order) c.order = c.order.filter((x) => x !== id);
    return tidy(c);
  }
  c.items = c.items || {};
  const it = c.items[id] = c.items[id] || {};
  if (hidden === null) delete it.hidden; else it.hidden = hidden;
  return tidy(c);
}
/** The welcome line in one language; `value` null (or equal to the layer below) takes the change out. */
export function editWelcome(layer, lang, value, below = "") {
  const c = clone(layer);
  const v = value == null ? "" : String(value).trim();
  c.welcome = { ...(c.welcome || {}) };
  if (!v || v === String(below || "").trim()) delete c.welcome[lang]; else c.welcome[lang] = v;
  return tidy(c);
}
/** The photo sent with the menu: a URL, "" = no photo here even if the layer below has one, null = follow the layer below. */
export function editWelcomeImage(layer, url) {
  const c = clone(layer);
  if (url == null) delete c.welcomeImage; else c.welcomeImage = String(url).trim();
  return tidy(c);
}
/** A new option of this layer, placed just before "talk to a person". Returns { layer, id }. */
export function addItem(layer, title, reply = { hi: "", en: "" }, ids = []) {
  const c = clone(layer);
  let id = "";
  do id = "c" + Math.random().toString(36).slice(2, 7).padEnd(5, "0"); while (ids.includes(id) || (c.extra || []).some((e) => e.id === id));
  c.extra = [...(c.extra || []), { id, title, reply }];
  if (c.order) { const h = c.order.indexOf("human"); if (h >= 0) c.order.splice(h, 0, id); else c.order.push(id); }
  return { layer: tidy(c), id };
}
/** Move an option one place up (-1) or down (+1) in the order `ids` (every option, hidden ones too, as shown). */
export function moveItem(layer, ids, id, dir) {
  const c = clone(layer);
  const list = [...ids];
  const a = list.indexOf(id), b = a + dir;
  if (a < 0 || b < 0 || b >= list.length) return tidy(c);
  [list[a], list[b]] = [list[b], list[a]];
  c.order = list;
  return tidy(c);
}
/** One link's address, name or on/off; `value` null (or equal to the layer below) takes the change out. A link this layer
 *  added is changed in place. */
export function editLink(layer, key, field, value, below) {
  const c = clone(layer);
  const ex = (c.extraLinks || []).find((l) => l.key === key);
  if (ex && field !== "off") { ex[field === "name" ? "name" : "url"] = String(value ?? "").trim(); return tidy(c); }
  const bag = field === "url" ? "links" : field === "name" ? "linkNames" : "linkOff";
  c[bag] = c[bag] || {};
  if (value == null || value === below || (typeof value === "string" && (!value.trim() || value.trim() === String(below ?? "").trim()))) delete c[bag][key];
  else c[bag][key] = typeof value === "string" ? value.trim() : value;
  return tidy(c);
}
/** A link / PDF this layer adds. Returns { layer, key } (key is its placeholder: {key}). */
export function addLink(layer, name, url, keys = []) {
  const c = clone(layer);
  let key = "";
  do key = "x" + Math.random().toString(36).slice(2, 7).padEnd(5, "0"); while (keys.includes(key) || (c.extraLinks || []).some((l) => l.key === key));
  c.extraLinks = [...(c.extraLinks || []), { key, name, url }];
  return { layer: tidy(c), key };
}
/** Delete a link this layer added. */
export function removeLink(layer, key) {
  const c = clone(layer);
  c.extraLinks = (c.extraLinks || []).filter((l) => l.key !== key);
  for (const bag of ["links", "linkNames", "linkOff"]) if (c[bag]) delete c[bag][key];
  return tidy(c);
}
