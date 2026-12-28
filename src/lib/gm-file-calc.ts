// The AI Manager's file on the business: what it knows, and "what is still missing" (owner, 24 Dec 2026, phase 3 of
// docs/ai-manager-gm.md). The rules and the words only: which facts a business app needs, why each matters, and how the owner
// gives it — by telling the manager (the box fills with the start of the sentence) or on the screen that keeps it. Nothing here
// reads or writes; the server part is src/lib/gm-file-server.ts. No 'use client', no 'server-only'.

/** What the records hold about one account. A count is the number found; `null` = that part could not be read (then it is left
 *  out of the list: an item is never called missing on a guess). */
export type FileFacts = {
  person: string; business: string; trade: string; phone: string; city: string; address: string; map: string; hours: string;
  about: string; /** the About was written by the app from the name alone: nobody's own words */ aboutGuessed: boolean;
  logo: string; photo: string; gstin: string; upi: string; since: string; areas: string; instagram: string; facebook: string;
  photos: number; reviews: number | null; products: number | null;
  /** a website that is built and on */ site: boolean | null; domain: boolean | null;
  /** the bill book is in the plan */ shop: boolean; items: number | null; bills: number | null;
  google: "ok" | "reconnect" | "none" | null; social: "ok" | "reconnect" | "none" | null; onlinePay: boolean | null;
  team: number | null; goals: number | null; docs: number | null; /** papers whose date ends within 30 days, or has passed */ docsDue: { title: string; day: string }[];
};
export type FileArea = "who" | "find" | "trust" | "sell" | "reach" | "run";
export const FILE_AREAS: Record<FileArea, { en: string; hi: string }> = {
  who: { en: "Who you are", hi: "आप कौन हैं" }, find: { en: "How customers find you", hi: "ग्राहक आप तक कैसे पहुँचें" }, trust: { en: "Why customers trust you", hi: "ग्राहक भरोसा क्यों करें" },
  sell: { en: "What you sell, and getting paid", hi: "क्या बेचते हैं, और पैसा लेना" }, reach: { en: "Where you are seen", hi: "आप कहाँ दिखते हैं" }, run: { en: "Running the business", hi: "बिज़नेस चलाना" },
};
export type FileItem = {
  key: string; area: FileArea; have: boolean; /** what is known, cut short, for the "known" list */ value: string;
  en: string; hi: string; /** why it matters: one line */ whyEn: string; whyHi: string;
  /** How it is given. say: the start of a sentence for the manager's box. href: the screen that keeps it. */
  say?: { en: string; hi: string }; href?: string; /** must = the app works badly without it; good = it makes things better */ need: "must" | "good";
};
const cut = (v: string, n = 60) => { const s = (v ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1).trim()}…` : s; };
const SETUP = (step: string) => `/poster/onboard?step=${step}&back=${encodeURIComponent("/poster/manager/desk")}`;

/** The whole list, in the order the owner reads it. An item whose records could not be read is not in it. */
export function fileItems(f: FileFacts): FileItem[] {
  const out: FileItem[] = [];
  const add = (i: Omit<FileItem, "value"> & { value?: string }) => out.push({ ...i, value: cut(i.value ?? "") });
  const n = (c: number, one: string, many: string) => `${c} ${c === 1 ? one : many}`;

  add({ key: "business", area: "who", need: "must", have: !!f.business || !!f.person, value: f.business || f.person, en: "Business name", hi: "बिज़नेस का नाम", whyEn: "It stands on the website, the posters and every bill.", whyHi: "यह वेबसाइट, पोस्टर और हर बिल पर लिखा जाता है।", href: SETUP("trade") });
  add({ key: "trade", area: "who", need: "must", have: !!f.trade, value: f.trade, en: "What kind of business", hi: "काम किस तरह का है", whyEn: "Everything I write and suggest is fitted to your kind of work.", whyHi: "मैं जो भी लिखता और सुझाता हूँ, वह आपके काम के हिसाब से होता है।", href: SETUP("trade") });
  add({ key: "phone", area: "who", need: "must", have: !!f.phone, value: f.phone, en: "Mobile number", hi: "मोबाइल नंबर", whyEn: "Customers call and WhatsApp this number.", whyHi: "ग्राहक इसी नंबर पर कॉल और WhatsApp करते हैं।", href: SETUP("you") });
  add({ key: "logo", area: "who", need: "good", have: !!f.logo, value: f.logo ? "✓" : "", en: "Logo", hi: "Logo", whyEn: "Posters, the website and bills look like one business.", whyHi: "पोस्टर, वेबसाइट और बिल एक ही बिज़नेस के लगते हैं।", href: SETUP("trade") });
  add({ key: "photo", area: "who", need: "good", have: !!f.photo, value: f.photo ? "✓" : "", en: "Your photo", hi: "आपकी फ़ोटो", whyEn: "People buy from a face they know.", whyHi: "लोग जाने-पहचाने चेहरे से ख़रीदते हैं।", href: SETUP("you") });

  add({ key: "city", area: "find", need: "must", have: !!f.city, value: f.city, en: "City", hi: "शहर", whyEn: "So people near you find you on Google.", whyHi: "ताकि आस-पास के लोग आपको Google पर पाएँ।", href: SETUP("trade") });
  add({ key: "address", area: "find", need: "must", have: !!f.address, value: f.address, en: "Address", hi: "पता", whyEn: "Customers must know where to come.", whyHi: "ग्राहक को पता होना चाहिए कि आना कहाँ है।", say: { en: "Our address is: ", hi: "हमारा पता है: " } });
  add({ key: "map", area: "find", need: "good", have: !!f.map, value: f.map, en: "Google Maps link", hi: "Google Maps का लिंक", whyEn: "One tap and the customer's phone shows the way.", whyHi: "एक टैप में ग्राहक के फ़ोन पर रास्ता खुल जाता है।", say: { en: "Our Google Maps link is: ", hi: "हमारा Google Maps लिंक है: " } });
  add({ key: "hours", area: "find", need: "must", have: !!f.hours, value: f.hours, en: "Timings", hi: "खुलने का समय", whyEn: "Nobody should come to a closed door; I also answer \"are you open?\" from this.", whyHi: "कोई बंद दरवाज़े पर न आए; “अभी खुले हैं?” का जवाब भी मैं इसी से देता हूँ।", say: { en: "Our timings are: ", hi: "हमारा समय है: " } });

  add({ key: "about", area: "trust", need: "must", have: !!f.about && !f.aboutGuessed, value: f.aboutGuessed ? "" : f.about, en: "About the business, in your words", hi: "बिज़नेस के बारे में, आपके शब्दों में",
    whyEn: f.about && f.aboutGuessed ? "What stands now was written by the app from your name alone. Two sentences from you make the website, posters and replies true to you." : "The website, posters and replies are written from this.",
    whyHi: f.about && f.aboutGuessed ? "अभी जो लिखा है वह ऐप ने सिर्फ़ आपके नाम से लिखा था। आपके दो वाक्य वेबसाइट, पोस्टर और जवाबों को सच्चा बनाते हैं।" : "वेबसाइट, पोस्टर और जवाब इसी से लिखे जाते हैं।", say: { en: "About our business: ", hi: "हमारे काम के बारे में: " } });
  add({ key: "since", area: "trust", need: "good", have: !!f.since, value: f.since, en: "In business since", hi: "कब से काम कर रहे हैं", whyEn: "\"Since 2009\" is a reason to trust you.", whyHi: "“2009 से” भरोसे की एक वजह है।", say: { en: "We are in business since the year ", hi: "हम इस साल से काम कर रहे हैं: " } });
  add({ key: "areas", area: "trust", need: "good", have: !!f.areas, value: f.areas, en: "Areas you serve", hi: "किन इलाक़ों में काम", whyEn: "People search with the name of their area.", whyHi: "लोग अपने इलाक़े का नाम लिखकर खोजते हैं।", say: { en: "We serve these areas: ", hi: "हम इन इलाक़ों में काम करते हैं: " } });
  if (f.reviews !== null) add({ key: "reviews", area: "trust", need: "good", have: f.reviews >= 3, value: f.reviews ? n(f.reviews, "review", "reviews") : "", en: "Three customer reviews", hi: "ग्राहकों के तीन review", whyEn: "A new customer reads what the old ones said.", whyHi: "नया ग्राहक पढ़ता है कि पुराने ग्राहकों ने क्या कहा।", href: "/poster/testimonials" });
  add({ key: "photos", area: "trust", need: "good", have: f.photos >= 3, value: f.photos ? n(f.photos, "photo", "photos") : "", en: "Three photos of your work or shop", hi: "काम या दुकान की तीन फ़ोटो", whyEn: "Real photos sell more than words.", whyHi: "असली फ़ोटो शब्दों से ज़्यादा बेचती हैं।", href: "/poster/website/edit" });
  add({ key: "gstin", area: "trust", need: "good", have: !!f.gstin, value: f.gstin, en: "GST number (if you have one)", hi: "GST नंबर (अगर है)", whyEn: "It goes on the website's footer; business buyers ask for it.", whyHi: "यह वेबसाइट के नीचे दिखता है; कारोबारी ग्राहक इसे माँगते हैं।", say: { en: "Our GST number is: ", hi: "हमारा GST नंबर है: " } });

  if (f.products !== null) add({ key: "products", area: "sell", need: "must", have: f.products >= 1, value: f.products ? n(f.products, "product", "products") : "", en: "Your products or services", hi: "आपके प्रोडक्ट या सेवाएँ", whyEn: "Without them the website has nothing to sell and I cannot tell what sells.", whyHi: "इनके बिना वेबसाइट पर बेचने को कुछ नहीं है, और मैं बता नहीं सकता कि क्या बिकता है।", say: { en: "Add a product: ", hi: "एक प्रोडक्ट जोड़ो: " }, href: "/poster/products" });
  if (f.site !== null) add({ key: "site", area: "sell", need: "must", have: f.site, value: f.site ? "✓" : "", en: "Your website, built and on", hi: "आपकी वेबसाइट, बनी हुई और चालू", whyEn: "It is your shop that stays open all night.", whyHi: "यह आपकी वह दुकान है जो रात भर खुली रहती है।", href: "/poster/card" });
  add({ key: "upi", area: "sell", need: "good", have: !!f.upi, value: f.upi, en: "UPI ID", hi: "UPI ID", whyEn: "The customer pays from the website or the card in one tap.", whyHi: "ग्राहक वेबसाइट या कार्ड से एक टैप में पैसा दे देता है।", say: { en: "Our UPI ID is: ", hi: "हमारी UPI ID है: " } });
  if (f.onlinePay !== null && f.products) add({ key: "pay", area: "sell", need: "good", have: f.onlinePay, value: f.onlinePay ? "✓" : "", en: "Online payment on the website", hi: "वेबसाइट पर ऑनलाइन पेमेंट", whyEn: "Orders are paid for when they are placed, into your own account.", whyHi: "ऑर्डर आते ही पैसा आपके अपने खाते में आ जाता है।", href: "/poster/mobile/settings#online-pay" });
  if (f.shop && f.items !== null) add({ key: "items", area: "sell", need: "good", have: f.items >= 1, value: f.items ? n(f.items, "item", "items") : "", en: "Items in the bill book", hi: "बिल बुक में सामान", whyEn: "Then a bill takes ten seconds and the stock counts itself.", whyHi: "फिर बिल दस सेकंड में बनता है और स्टॉक अपने आप गिना जाता है।", say: { en: "Add an item to the bill book: ", hi: "बिल बुक में सामान जोड़ो: " }, href: "/poster/mobile/items" });

  if (f.google !== null) add({ key: "google", area: "reach", need: "good", have: f.google === "ok", value: f.google === "ok" ? "✓" : "", en: f.google === "reconnect" ? "Google profile: connect it again" : "Google profile connected", hi: f.google === "reconnect" ? "Google प्रोफ़ाइल: दोबारा जोड़ें" : "Google प्रोफ़ाइल जुड़ी हुई",
    whyEn: f.google === "reconnect" ? "The login has run out: posts and review replies have stopped." : "I can then see your rating and reviews, and how people find you.", whyHi: f.google === "reconnect" ? "लॉगिन ख़त्म हो गया है: पोस्ट और review के जवाब रुक गए हैं।" : "तब मैं आपकी रेटिंग, review और लोग आपको कैसे खोजते हैं, यह देख पाता हूँ।", href: "/poster/social?tab=google" });
  if (f.social !== null) add({ key: "social", area: "reach", need: "good", have: f.social === "ok", value: f.social === "ok" ? "✓" : "", en: f.social === "reconnect" ? "Facebook / Instagram: connect again" : "Facebook or Instagram connected", hi: f.social === "reconnect" ? "Facebook / Instagram: दोबारा जोड़ें" : "Facebook या Instagram जुड़ा हुआ",
    whyEn: f.social === "reconnect" ? "The login has run out: the daily poster is not going out." : "The daily poster goes out by itself.", whyHi: f.social === "reconnect" ? "लॉगिन ख़त्म हो गया है: रोज़ का पोस्टर नहीं जा रहा।" : "रोज़ का पोस्टर अपने आप चला जाता है।", href: "/poster/social" });
  add({ key: "instagram", area: "reach", need: "good", have: !!f.instagram || !!f.facebook, value: f.instagram || f.facebook, en: "Instagram or Facebook link", hi: "Instagram या Facebook का लिंक", whyEn: "The website and the card show a button to it.", whyHi: "वेबसाइट और कार्ड पर उसका बटन दिखता है।", say: { en: "Our Instagram is: ", hi: "हमारा Instagram है: " } });
  if (f.domain !== null && f.site) add({ key: "domain", area: "reach", need: "good", have: f.domain, value: f.domain ? "✓" : "", en: "Your own .com / .in address", hi: "आपका अपना .com / .in पता", whyEn: "An address of your own is easier to remember and to trust.", whyHi: "अपना पता याद रखना और उस पर भरोसा करना आसान होता है।", href: "/poster/card" });

  if (f.goals !== null) add({ key: "goal", area: "run", need: "must", have: f.goals >= 1, value: f.goals ? n(f.goals, "goal", "goals") : "", en: "One goal for this month", hi: "इस महीने का एक लक्ष्य", whyEn: "Without a goal I can only report; with one I can say every day what is short.", whyHi: "लक्ष्य के बिना मैं सिर्फ़ रिपोर्ट दे सकता हूँ; लक्ष्य हो तो रोज़ बता सकता हूँ कि क्या कम है।", href: "#gm-goals" });
  if (f.team !== null) add({ key: "team", area: "run", need: "good", have: f.team >= 1, value: f.team ? n(f.team, "person", "people") : "", en: "Your team (if you have one)", hi: "आपकी टीम (अगर है)", whyEn: "Then I give the work and follow it up; with nobody, it comes to you.", whyHi: "तब काम मैं बाँटता और पूछता हूँ; कोई न हो तो काम आपके पास आता है।", href: "#people" });
  if (f.docs !== null) add({ key: "docs", area: "run", need: "good", have: f.docs >= 1, value: f.docs ? n(f.docs, "paper", "papers") : "", en: "Papers with their dates (licence, insurance, rent)", hi: "काग़ज़ और उनकी तारीख़ें (लाइसेंस, बीमा, किराया)", whyEn: "I remind you before a date runs out.", whyHi: "तारीख़ निकलने से पहले मैं याद दिला देता हूँ।", href: "/poster/biz/doc" });
  return out;
}

export type FileView = { known: number; total: number; mustLeft: number; /** what to give next: the "must" ones first, then the rest */ next: FileItem[]; items: FileItem[]; due: { title: string; day: string; late: boolean }[] };
/** The file as the screen shows it. `today`: YYYY-MM-DD, India time. */
export function fileView(f: FileFacts, today: string): FileView {
  const items = fileItems(f), missing = items.filter((i) => !i.have);
  const next = [...missing.filter((i) => i.need === "must"), ...missing.filter((i) => i.need === "good")];
  return { known: items.length - missing.length, total: items.length, mustLeft: missing.filter((i) => i.need === "must").length, next, items,
    due: f.docsDue.slice().sort((a, b) => a.day.localeCompare(b.day)).slice(0, 5).map((d) => ({ ...d, late: d.day < today })) };
}
/** What the manager knows is missing, in words, for the AI that answers the owner's questions ("what do you still need from me?"). */
export function fileFactsLine(v: FileView): string {
  const names = v.next.slice(0, 8).map((i) => i.en).join("; ");
  return `Business file: ${v.known} of ${v.total} things known.${names ? ` Still missing: ${names}.` : " Nothing is missing."}${v.due.length ? ` Papers running out: ${v.due.map((d) => `${d.title} (${d.day})`).join("; ")}.` : ""}`;
}
