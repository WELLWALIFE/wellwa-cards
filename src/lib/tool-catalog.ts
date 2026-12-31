// Every tool of the app in ONE list (owner, 23 Dec 2026: "jitne features hain sab user ko dikhein… kitne tools hain, woh number
// bhi dikhe… saath mein thoda likha ho ki usse kya hota hai"). The "All tools" screen (/poster/tools), the count on Home and in the
// sidebar all read this, so the number is never typed by hand: add a screen here (or a tool to BIZ_APPS) and it goes up by itself.
// One entry = one job a business owner gets done. Pure; tested in tool-catalog.test.mjs.
import { BIZ_APPS, type BizApp } from "@/lib/biz";

export type Tool = { href: string; emoji: string; en: string; hi: string; noteEn: string; noteHi: string };
export type ToolGroup = { key: string; emoji: string; en: string; hi: string; tools: Tool[]; /** the group's own home screen, where it has one */ home?: string };
const t = (href: string, emoji: string, en: string, hi: string, noteEn: string, noteHi: string): Tool => ({ href, emoji, en, hi, noteEn, noteHi });
const first = (s: string) => s.split(/[:.।]/)[0].trim();
/** A small tool's line is the first sentence of its own note; where that runs long, the short line here. */
const SHORT: Record<string, [string, string]> = {
  asset: ["Machines and vehicles: warranty, insurance and next service dates", "मशीन और गाड़ी: warranty, बीमा और अगली service की तारीख़"],
  refer: ["Customers bring new customers; you see who brought whom", "ग्राहक नए ग्राहक लाएँ; आप देखें कौन किसे लाया"],
  blog: ["Articles on your own website that bring people from Google", "अपनी website पर लेख, जो Google से लोग लाएँ"],
  timesheet: ["Hours each person gave to each job or customer, day by day", "किसने किस काम या ग्राहक को रोज़ कितने घंटे दिए"],
  job: ["Write the job once, share its link, people apply themselves", "नौकरी एक बार लिखें, लिंक भेजें, लोग खुद apply करें"],
  doc: ["Licence, agreement, insurance — where each is kept and when it expires", "Licence, agreement, बीमा — कहाँ रखा है और कब ख़त्म होगा"],
};
const bizTool = (a: BizApp): Tool => t(`/poster/biz/${a.kind}`, a.emoji, a.en, a.hi, SHORT[a.kind]?.[0] ?? first(a.noteEn), SHORT[a.kind]?.[1] ?? first(a.noteHi));

// One small tool by its kind; a kind that is hidden or gone gives nothing.
const B = (kind: string): Tool[] => BIZ_APPS.filter((a) => a.kind === kind && !a.hidden).map(bizTool);
// The small tools given a place below. A NEW small tool that has no place yet shows under Office & set-up by itself, so it is
// always counted; give it its right heading here when it is added.
const PLACED = new Set(["refer", "ticket", "survey", "blog", "table", "course", "event", "rental", "staff", "shift", "timesheet", "leave", "salary", "job", "task", "approval", "note", "doc", "asset"]);
const REST: Tool[] = BIZ_APPS.filter((a) => !a.hidden && !PLACED.has(a.kind)).map(bizTool);

// TWELVE HEADINGS, each holding only its own tools (owner, 29 Dec 2026: "कई सारे टूल्स मिक्स अप हो रखे हैं… जो हेडर है उसी से रिलेटेड
// टूल्स उसमें होने चाहिए… पहले कौन सा, दूसरा कौन सा"). Before this there were seven and a tool sat where its screen was built:
// the logo and the ad under Posters, the staff leaderboard and the restaurant tables under WhatsApp, stock and GST under Bills, the
// AI Manager under Staff. The order of the headings is a shop's day: make and send (brand, posters, videos, marketing), talk to
// customers (CRM, the AI helpers), money (bills, stock, accounts), then what is set up once (website, the trade's own screens,
// staff, office). Inside a heading: what is set up first, then what is used daily, then the lists and reports.
export const TOOL_GROUPS: ToolGroup[] = [
  { key: "make", emoji: "🎨", en: "Brand, posters & photos", hi: "Brand, poster और photo", tools: [
    t("/poster/brand/setup", "🎯", "Logo and brand", "Logo और brand", "Your logo, colours, tone and language on every poster", "आपका logo, रंग, अंदाज़ और भाषा हर poster पर"),
    t("/poster/brand", "🅰️", "Logo and tagline maker", "Logo और tagline बनाएँ", "The AI draws logo choices and writes your tagline", "AI कुछ logo और tagline बनाकर देता है"),
    t("/poster", "✨", "Today's poster", "आज का poster", "A new poster for your business every day, made by itself", "हर दिन आपके कारोबार का नया poster, अपने-आप"),
    t("/poster/idea", "💡", "Post from my idea", "अपने idea से post", "Write one line — the AI makes the poster and caption", "एक line लिखें — AI poster और caption बना देता है"),
    t("/poster/calendar", "📅", "Month plan", "महीने का plan", "The whole month's posts written ahead; you only change", "पूरे महीने के posts पहले से लिखे; आप बस बदलें"),
    t("/poster/write", "✍️", "AI writer", "AI से लिखवाएँ", "A caption, WhatsApp message, notice or reply, written for you", "Caption, WhatsApp message, सूचना या जवाब, AI लिख दे"),
    t("/poster/photoshoot", "📸", "Product photoshoot", "Product photoshoot", "One plain photo becomes four good photos", "एक सादी photo से चार अच्छी photos"),
    t("/poster/stickers", "🏷️", "WhatsApp stickers", "WhatsApp stickers", "Your logo and colour on the lines you send every day — free", "रोज़ की बातें आपके logo और रंग में sticker बनकर — free"),
    t("/poster/library", "🗂️", "All my work", "मेरा सारा काम", "Every poster, photo and video you made, in one place", "आपका बनाया हर poster, photo और video एक जगह"),
  ] },
  { key: "video", emoji: "🎬", en: "Videos & sound", hi: "Video और धुन", tools: [
    t("/poster/reel", "🎬", "Reel / Status video", "Reel / Status video", "One tap: words, clips, voice and music all done", "एक tap में: शब्द, clips, आवाज़ और music सब तैयार"),
    t("/poster/video", "📹", "Product video", "Product video", "Your product photo becomes a video in an AI-made room", "आपके product की photo से AI वाले कमरे में video"),
    t("/poster/video/real", "🎥", "Pro video", "Pro video", "A real video: the AI films every scene with your product", "असली video: AI हर scene आपके product के साथ film करता है"),
    t("/poster/text-video", "🗣️", "Video from your words", "अपने शब्दों से video", "A short ad that speaks your own words, over your photos", "छोटा ad जो आपके अपने शब्द बोले, आपकी photos पर"),
    t("/poster/explainer", "🎞️", "Long video", "लंबा video", "A 1–10 minute video that explains your product or course", "1–10 मिनट का video जो आपका product या course समझाए"),
    t("/poster/jingle", "🎵", "Brand jingle", "Brand jingle", "A 10–20 second tune of your shop: for reels, ringtone, caller tune", "आपकी दुकान की 10–20 सेकंड की धुन: reels, ringtone, caller tune"),
  ] },
  { key: "marketing", emoji: "📣", en: "Marketing & ads", hi: "Marketing और ads", tools: [
    t("/poster/social", "📣", "Auto-post", "अपने-आप post", "Facebook, Instagram and Google get your post every morning", "Facebook, Instagram और Google पर रोज़ सुबह अपने-आप post"),
    // Two doors into Auto-post (final review, Dec 2026): these were tabs 4 and 5 there, and nobody found them.
    t("/poster/social?tab=reviews", "🙋", "Review replies", "Reviews के जवाब", "Answer your Google reviews, by hand or by AI", "Google reviews के जवाब दें, ख़ुद या AI से"),
    t("/poster/social?tab=google", "📍", "Google profile", "Google प्रोफ़ाइल", "Connect your shop on Google: posts, reviews, timings", "Google पर अपनी दुकान जोड़ें: post, reviews, समय"),
    t("/poster/ads", "🚀", "Run an ad", "Ad चलाएँ", "Run a Facebook / Instagram ad in five easy steps", "Facebook / Instagram पर ad, पाँच आसान कदम में"),
    t("/poster/share", "🔗", "Share links & QR", "Share links और QR", "Your links and QR codes, one tap to WhatsApp", "आपके लिंक और QR code, एक tap में WhatsApp पर"),
    t("/poster/testimonials", "⭐", "Customer reviews", "ग्राहकों के reviews", "Ask for reviews and turn them into posters", "Reviews माँगें और उनसे poster बनाएँ"),
    ...B("refer"),
    t("/poster/report", "🗞️", "Marketing report", "Marketing report", "What went out and what it brought, week by week", "क्या-क्या post हुआ और उससे क्या मिला, हफ़्ते के हिसाब से"),
  ] },
  { key: "customers", emoji: "🤝", en: "Customers & CRM", hi: "ग्राहक और CRM", tools: [
    t("/poster/crm", "👥", "CRM (customers)", "CRM (ग्राहक)", "Every enquiry in one list, with follow-up dates and a call list", "हर पूछताछ एक list में — follow-up की तारीख़ और call list के साथ"),
    t("/poster/leads?tab=bookings", "🛎️", "Bookings", "Booking", "Appointments from your website and WhatsApp, day by day", "Website और WhatsApp से आई booking, दिन के हिसाब से"),
    t("/poster/automations", "⚡", "Automations", "Automations (अपने-आप काम)", "Follow-ups, birthday and festival wishes sent by themselves", "Follow-up, जन्मदिन और त्योहार की बधाई अपने-आप जाती है"),
    ...B("ticket"),
    ...B("survey"),
  ] },
  { key: "ai", emoji: "🤖", en: "AI helpers", hi: "AI के सहायक", tools: [
    t("/poster/manager", "📋", "AI Manager", "AI Manager", "Gives work to your staff on WhatsApp and checks it got done", "Staff को WhatsApp पर काम देता है और देखता है कि हुआ या नहीं"),
    t("/poster/leads?tab=wa", "💬", "WhatsApp AI assistant", "WhatsApp AI assistant", "Answers your customers on WhatsApp day and night", "WhatsApp पर आपके ग्राहकों को दिन-रात जवाब देता है"),
    t("/poster/crm/phone-ai", "☎️", "Phone AI", "Phone AI", "The AI answers your number and calls customers; your own line, recorded", "AI आपके number पर call उठाता और ग्राहकों को call करता है; आपकी अपनी line, recording के साथ"),
    t("/poster/ai", "🤖", "AI Training", "AI Training (AI को सिखाएँ)", "Teach the AI about your business so it answers like you", "AI को अपना कारोबार सिखाएँ ताकि वो आपकी तरह जवाब दे"),
    t("/poster/learn", "🧠", "Answers to approve", "मंज़ूर करने वाले जवाब", "Approve the answers you typed, the bot uses them next time", "आपके लिखे जवाब मंज़ूर करें, bot अगली बार वही देगा"),
    t("/poster/manager/setup#browser", "🌐", "Live browser", "Live browser", "The AI works on JustDial or any site while you watch; passwords stay yours","AI आपके देखते हुए IndiaMART, JustDial या किसी भी site पर काम करे; password आपके पास"),
  ] },
  { key: "bills", emoji: "🧮", en: "Bills & payments", hi: "बिल और payment", home: "/poster/mobile", tools: [
    t("/poster/mobile/bill", "🧾", "New bill", "नया बिल", "A GST or plain bill in a minute, sent on WhatsApp", "एक मिनट में GST या सादा बिल, WhatsApp पर भेजें"),
    t("/poster/mobile/bill?kind=estimate", "📄", "Estimate / quotation", "Estimate / quotation (भाव)", "Send a quotation; the customer accepts it on the link", "Quotation भेजें; ग्राहक लिंक पर ही मंज़ूर कर देता है"),
    t("/poster/mobile/papers", "🚚", "Challan, order & other papers", "चालान, order और बाक़ी काग़ज़", "Proforma, order, challan, PO, receipt, voucher, debit note", "Proforma, order, चालान, PO, रसीद, voucher, debit note"),
    t("/poster/mobile/recurring", "🔁", "Repeat bills", "बार-बार वाले बिल", "Fees and rent bills made and sent by themselves on their day", "Fees और किराये के बिल अपने दिन पर खुद बनकर चले जाते हैं"),
    t("/poster/mobile/bills", "💰", "All bills & udhaar", "सारे बिल और उधार", "Who has to pay how much, with one-tap reminders", "किसे कितना देना है, एक tap में याद दिलाएँ"),
    t("/poster/mobile/ledger", "📔", "Customer account (khaata)", "ग्राहक का खाता", "Every bill and payment of one customer, with the balance", "एक ग्राहक का हर बिल और जमा, बाक़ी के साथ"),
    t("/poster/mobile/collect", "🤲", "Collect today", "आज किससे लेना है", "Today's udhaar list: one-tap WhatsApp reminder with a pay link", "आज की उधार लिस्ट: एक tap में WhatsApp याद, भुगतान लिंक के साथ"),
    t("/poster/mobile/sound", "🔔", "Payment sound", "Payment की आवाज़", "The phone says it aloud when a payment comes in; today's total", "पैसा आते ही फ़ोन बोलकर बताता है; आज का जोड़"),
    t("/poster/mobile/settings", "⚙️", "Bill design & online payment", "बिल का design और online payment", "Four bill designs; customers pay online into your own account", "बिल के चार design; ग्राहक online सीधे आपके खाते में पैसा दें"),
  ] },
  { key: "stock", emoji: "📦", en: "Stock & purchases", hi: "Stock और ख़रीद", tools: [
    t("/poster/mobile/items", "📦", "Items & stock", "Items और stock", "What you have, what is running low", "क्या माल है, क्या ख़त्म होने वाला है"),
    t("/poster/mobile/items?view=expiry", "⏳", "Expiry alerts", "Expiry alerts", "Batches that expire in 30/60/90 days, or have expired", "कौन सा batch 30/60/90 दिन में expire होगा, कौन सा हो चुका"),
    t("/poster/mobile/purchase", "🛒", "Purchases", "ख़रीद", "What you bought from whom, and what you still owe", "किससे क्या ख़रीदा, और कितना देना बाक़ी है"),
  ] },
  { key: "accounts", emoji: "📚", en: "Accounts, GST & CA", hi: "हिसाब, GST और CA", tools: [
    t("/poster/mobile/expenses", "💸", "Expenses", "ख़र्चे", "Rent, electricity, salary, tea — written in seconds", "किराया, बिजली, तनख़्वाह, चाय — सेकंडों में लिखें"),
    t("/poster/mobile/close", "🔒", "Day close", "दिन का हिसाब", "Count the cash at night and see what is short", "रात को cash गिनें और देखें क्या कम है"),
    t("/poster/mobile/reports", "📈", "Reports, GST & profit", "Reports, GST और मुनाफ़ा", "Sale, profit, GST and files for your CA and Tally", "बिक्री, मुनाफ़ा, GST और CA / Tally के लिए files"),
    t("/poster/mobile/gst", "🏛️", "GST", "GST", "What to pay, credit on purchases, GSTR-2B match, returns and files for your CA", "कितना भरना है, ख़रीद का credit, GSTR-2B मिलान, return और CA की files"),
    t("/poster/mobile/gst/gsp", "🔏", "E-invoice & e-way bill", "E-invoice और e-way bill", "IRN, QR and e-way bill from any bill in one tap, through your own GSP", "किसी भी बिल से एक tap में IRN, QR और e-way bill, आपके अपने GSP से"),
    t("/poster/mobile/books", "📚", "Books for your CA", "बही-खाता (CA के लिए)", "Cash, bank, dues, TDS, balance sheet and what your CA needs for the income tax", "नक़द, bank, लेना-देना, TDS, balance sheet और income tax के लिए CA को जो चाहिए"),
    t("/poster/mobile/loan", "🏦", "Loan readiness", "Loan की तैयारी", "Your turnover, GST and bank in one report to carry to a bank", "Turnover, GST और bank की एक report, bank को ले जाने के लिए"),
  ] },
  { key: "site", emoji: "🌐", en: "Card & Website", hi: "Card और Website", tools: [
    t("/poster/site/advanced", "👑", "Premium website", "Premium website", "A design made by AI for your trade — get found on Google, look premium", "आपके काम के लिए AI का बनाया design — Google पर दिखें, premium दिखें"),
    t("/poster/website/edit", "🖌️", "Website editor", "Website editor", "Change your website yourself: banner, products, colours", "अपनी website खुद बदलें: banner, products, रंग"),
    t("/poster/site/link", "🌍", "Web address", "Web address", "Change your link, or use your own www name", "अपना link बदलें, या अपना www नाम लगाएँ"),
    t("/poster/products", "🛍️", "My products", "मेरे products", "What you sell, with price and photo, on your website and posters", "आप क्या बेचते हैं — दाम और photo के साथ, website और poster पर"),
    t("/poster/photos", "🖼️", "Website photos", "Website की photos", "The photos your website needs, in the right place", "आपकी website को जो photos चाहिए, सही जगह पर"),
    t("/poster/crm?tag=order", "🛒", "Website orders", "Website के order", "Everyone who ordered from your website's cart, in one list", "आपकी website के cart से जिसने भी order किया — एक list में"),
    ...B("blog"),
    t("/poster/seo", "🔎", "Show up on Google", "Google पर दिखें", "What to do so your business shows up on Google", "क्या करें कि आपका कारोबार Google पर दिखे"),
    t("/poster/numbers", "📊", "My numbers", "मेरे नंबर", "How many people came, from where, and what they tapped", "कितने लोग आए, कहाँ से, और क्या दबाया"),
  ] },
  { key: "trade", emoji: "🏪", en: "For your trade", hi: "आपके काम के लिए", tools: [
    t("/poster/jewellery", "💍", "Jewellery shop", "Jewellery की दुकान", "Today's rate, making charge, girvi, schemes and karigars", "आज का भाव, making, गिरवी, scheme और कारीगर"),
    t("/poster/orders", "🧵", "Orders & job cards", "Orders और job card", "Stitching and repair orders, karigars and delivery dates", "सिलाई और repair के order, कारीगर और delivery की तारीख़"),
    t("/poster/mobile/repairs", "🔧", "Repair jobs", "Repair के काम", "What came for repair, what is ready, what is late", "क्या repair के लिए आया, क्या तैयार है, क्या देर से है"),
    ...B("table"),
    ...B("course"),
    ...B("event"),
    ...B("rental"),
  ] },
  { key: "team", emoji: "🧑‍🤝‍🧑", en: "Staff & salary", hi: "Staff और salary", tools: [
    t("/poster/staff", "👷", "Add staff", "Staff जोड़ें", "Add your staff, tick their work, give each one a login", "Staff जोड़ें, काम पर tick करें, हर एक को login दें"),
    ...B("staff"),
    ...B("shift"),
    ...B("timesheet"),
    ...B("leave"),
    ...B("salary"),
    ...B("job"),
    t("/poster/crm/leaderboard", "🏆", "Staff leaderboard", "Staff leaderboard", "Calls, minutes, customers won and bills per person, by day, week, month", "हर व्यक्ति की calls, मिनट, जीते ग्राहक और बिल — दिन, हफ़्ता, महीना"),
  ] },
  { key: "office", emoji: "🗄️", en: "Office & set-up", hi: "दफ़्तर और set-up", tools: [
    ...B("task"),
    ...B("approval"),
    ...B("note"),
    ...B("doc"),
    ...B("asset"),
    ...REST,
    t("/poster/connect", "🔌", "Connections", "Connections", "WhatsApp, Facebook, Instagram and Google linked in one place", "WhatsApp, Facebook, Instagram और Google एक जगह जोड़ें"),
    t("/poster/setup/all", "🧰", "Set-up", "Set-up — सब एक जगह", "First this, then that: every step in one place, till nothing is left", "पहले क्या, फिर क्या: हर कदम एक जगह, जब तक कुछ बाक़ी न रहे"),
  ] },
];
export const ALL_TOOLS: Tool[] = TOOL_GROUPS.flatMap((g) => g.tools);
export const TOOL_COUNT = ALL_TOOLS.length;
/** Tools that open only with a running plan (lib/mobile-server.ts shopOpen): Bills & accounts and the small tools. The All tools
 *  screen shows these with a lock to an account that has no plan. */
export const needsPlan = (href: string) => /^\/poster\/(mobile|biz)(\/|\?|$)/.test(href);
/** The tool of the open screen: the longest tool address the path sits under ("" when none; Home is never one). */
export function toolAt(path: string): string {
  let best = "";
  for (const x of ALL_TOOLS) { if (x.href === "/poster" || x.href.includes("?")) continue; if ((path === x.href || path.startsWith(`${x.href}/`)) && x.href.length > best.length) best = x.href; }
  return best;
}
/** Search by any word of the name or the line under it, in either language. */
export function findTools(q: string): ToolGroup[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return TOOL_GROUPS;
  return TOOL_GROUPS.map((g) => ({ ...g, tools: g.tools.filter((x) => { const hay = `${x.en} ${x.hi} ${x.noteEn} ${x.noteHi} ${g.en} ${g.hi}`.toLowerCase(); return words.every((w) => hay.includes(w)); }) })).filter((g) => g.tools.length);
}
