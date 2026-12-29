// "Find anything" (owner, 27 Dec 2026: "user ko kuch andar jaake dhoondhna na pade, Home se sab kuch mil jaana chahiye"): one search over
// every tool (lib/tool-catalog.ts) and every setting and page that is not a tool: password, logo, web address, wallet… A person types
// the word they know, in English, Hindi or Hindi in English letters ("udhaar", "logo badalna"), so each line also carries such words.
// Pure; tested in find-anything.test.mjs. A new screen that is not a tool goes into PAGES below.
import { ALL_TOOLS, type Tool } from "@/lib/tool-catalog";

export type Found = Tool & { words?: string; /** only an account with the partner side has this page */ partner?: boolean };
const p = (href: string, emoji: string, en: string, hi: string, noteEn: string, noteHi: string, words = "", partner = false): Found => ({ href, emoji, en, hi, noteEn, noteHi, words, partner });

export const PAGES: Found[] = [
  p("/poster/onboard?step=you&back=/poster/more", "👤", "Name, mobile and photo", "नाम, mobile और photo", "Change them once, everywhere", "एक जगह बदलें, हर जगह बदल जाए", "profile naam number phone change badalna edit"),
  p("/poster/onboard?step=site", "🏪", "Business details", "कारोबार की जानकारी", "Name, kind of work and city", "नाम, काम और शहर", "dukaan shop company address pata city category naam"),
  p("/poster/profiles", "🧾", "Profiles on posters", "Poster वाली profile", "Name, photo, number and language on your posters", "Poster पर नाम, photo, नंबर और भाषा", "profile poster naam language bhasha"),
  p("/poster/setup/all?go=hours", "🕘", "Opening hours", "खुलने का समय", "When your shop is open", "दुकान कब खुली रहती है", "time timing samay band khula hours"),
  p("/poster/setup/all?go=push", "🔔", "Notifications", "Notification", "Ring on this phone for a new customer or payment", "नया ग्राहक या payment आते ही इस phone पर घंटी", "alert ghanti sound notification band chalu"),
  p("/poster/setup/all?go=language", "🌐", "Language", "भाषा", "Hindi or English in the whole app", "पूरा app हिंदी या English में", "hindi english bhasha language change"),
  p("/poster/setup/all?go=who", "🙋", "Who answers customers", "ग्राहकों को जवाब कौन दे", "The AI, or you yourself", "AI, या आप खुद", "ai on off band chalu whatsapp jawab reply stop"),
  p("/poster/manager/desk", "🗂️", "Work and team", "काम और टीम", "Work given, attendance, salary, leave, your reminders", "दिए हुए काम, हाज़िरी, salary, छुट्टी, आपकी याद", "business health score sehat ai manager task reminder yaad dawa hajri haziri tankhwah chhutti staff report"),
  p("/poster/manager/desk?rules=1", "🔁", "My rules", "मेरे नियम", "What the AI Manager tells you by itself, on its days", "AI Manager अपने आप क्या बताए, और किस दिन", "rule niyam har roz somvar apne aap automatic list"),
  p("/poster/google/forms", "📝", "Make a Google Form", "Google Form बनाएँ", "AI writes the questions; answers come into the CRM", "सवाल AI लिखेगा, जवाब CRM में आएँगे", "google form sheet survey feedback enquiry booking banana sawal jawab"),
  p("/poster/connect/apps", "🤖", "Shubhora in ChatGPT and Claude", "ChatGPT और Claude में Shubhora", "Ask about your business from there", "अपने business की बात वहीं से पूछें", "chatgpt claude mcp connector ai app jodna"),
  p("/poster/google/new", "📍", "Make a Google profile", "Google profile बनाएँ", "Your shop on Google and Google Maps", "आपकी दुकान Google और Google Maps पर", "google business profile map gmb dukaan banana naya new"),
  p("/poster/outside", "🏛️", "Registrations and listings", "Registration और listing", "Udyam, GST, FSSAI, JustDial, IndiaMART, Amazon: papers and steps", "Udyam, GST, FSSAI, JustDial, IndiaMART, Amazon: कागज़ और steps", "udyam msme gst fssai license trademark gem justdial indiamart tradeindia amazon flipkart meesho zomato swiggy shop act registration listing"),
  p("/poster/manager/setup", "🛠️", "AI Manager set-up", "AI Manager का setup", "Its name, its number, its times", "उसका नाम, number और समय", "manager number name naam speak bolna time samay on off chalu band"),
  p("/poster/crm?s=settings", "⚙️", "CRM settings", "CRM की settings", "Follow-ups, lead sources, stages, your own fields", "Follow-up, lead कहाँ से आएँ, stage, अपने field", "customer ग्राहक lead source facebook indiamart justdial follow up reminder grahak team"),
  p("/poster/crm?s=settings&open=sources", "📥", "Where leads come from", "Lead कहाँ से आएँ", "Website, Google Forms, IndiaMART, JustDial, Facebook, Excel", "Website, Google Forms, IndiaMART, JustDial, Facebook, Excel", "google form indiamart justdial tradeindia sulekha 99acres lead source enquiry csv import"),
  p("/poster/crm?s=settings&open=integrations", "🔌", "Integrations", "Integrations", "Google Sheets, Zapier, webhook", "Google Sheets, Zapier, webhook", "integration google sheet zapier make webhook api jodna"),
  p("/poster/website/edit?open=booking", "📅", "Booking hours", "Booking का समय", "Days and times customers may book", "ग्राहक किस दिन और समय book कर सकें", "booking appointment slot samay din chutti holiday"),
  p("/poster/mobile/settings#online-pay", "💳", "Online payment: bills and website", "Online payment: बिल और website", "Your own Razorpay account", "आपका अपना Razorpay account", "razorpay gateway card upi payment link cart website order checkout pay online"),
  p("/poster/leads?tab=phone", "📞", "AI phone calls", "AI phone calls", "Calls the AI answered and what was said", "AI ने कौन से call उठाए और क्या बात हुई", "call phone receptionist"),
  p("/poster/plan", "💎", "My plan", "मेरा plan", "What is running, till when, and the prices", "क्या चालू है, कब तक, और दाम", "price daam renew recharge upgrade subscription payment paisa autopay"),
  p("/poster/plan?go=credits", "💳", "Add credits", "Credits जोड़ें", "How many are left, and buy more", "कितने बचे हैं, और ख़रीदें", "credit buy kharide balance recharge jodna"),
  p("/poster/credits", "🧮", "Where my credits went", "मेरे credits कहाँ लगे", "Every credit spent, returned or bought", "हर credit: कहाँ लगा, वापस आया या ख़रीदा", "credit history hisab"),
  p("/poster/history", "🖼️", "Past posters", "पुराने poster", "The daily posters, day by day", "रोज़ के poster, दिन के हिसाब से", "purane old history"),
  p("/poster/videos", "🎬", "All kinds of video", "सब तरह के video", "Reel, product video, long video: time and credits", "Reel, product video, लंबा video: समय और credits", "video reel banana"),
  p("/poster/guide", "❓", "Help", "मदद", "How to do it, talk to support, install the app", "कैसे करें, support से बात, app install", "help madad guide kaise karen sikhe support install download"),
  p("/poster/setup", "✅", "First steps", "पहले steps", "The 7 steps of a new account", "नए account के 7 steps", "start shuru setup checklist"),
  p("/poster/more", "👤", "My profile", "मेरी profile", "Your details, plan, password, language and log out", "आपकी जानकारी, plan, password, भाषा और log out", "me mera profile account logout log out sign out email address pata details"),
  p("/poster/account/password", "🔑", "Change password", "Password बदलें", "The password you log in with", "Login का password", "password bhul gaya forgot login"),
  p("/poster/account/delete", "🗑️", "Delete my account", "मेरा account delete करें", "Remove the account and everything in it", "Account और उसका सब कुछ हटाएँ", "delete hatana band close remove"),
  p("/poster/business", "🤝", "Earn", "कमाई", "Your team, income and what is due", "आपकी team, कमाई और क्या बाक़ी है", "business partner kamai income refer earning", true),
  p("/poster/business/team", "🌳", "My team", "मेरी team", "Left and right, who joined", "Left और right, कौन जुड़ा", "team tree downline left right partner", true),
  p("/poster/business/wallet", "👛", "Wallet and withdraw", "Wallet और पैसे निकालना", "What you earned and taking it out", "कितना कमाया और निकालना", "wallet batua paisa withdraw nikalna payout bank", true),
  p("/poster/business/income", "💹", "Income", "कमाई का हिसाब", "Every closing, line by line", "हर closing, एक-एक line", "income kamai closing commission", true),
  p("/poster/business/kyc", "🛂", "KYC", "KYC", "PAN, bank and papers for your payouts", "PAN, bank और कागज़, पैसे पाने के लिए", "kyc pan aadhaar bank document", true),
  p("/poster/business/rank", "🏆", "My rank", "मेरी rank", "Where you are and what is next", "आप कहाँ हैं और आगे क्या", "rank level reward", true),
  p("/poster/business/welcome-letter", "💌", "Welcome letter", "Welcome letter", "Your partner letter to print or share", "आपका partner letter, print या share के लिए", "letter certificate", true),
];

/** The words people type for a tool that its own name and line do not have. */
export const WORDS: Record<string, string> = {
  "/poster/mobile/bill": "bill invoice gst banana bikri", "/poster/mobile/papers": "challan chalan delivery proforma order po purchase order grn receipt raseed rasid voucher debit note packing slip advance kagaz maal bhejna transporter gaadi", "/poster/mobile/bills": "udhaar udhar baki baaki payment due paisa lena bill", "/poster/mobile/ledger": "khata khaata hisab hisaab udhaar customer", "/poster/mobile/collect": "udhaar vasooli vasuli collect aaj kisse lena hai baki yaad reminder",
  "/poster/mobile/items": "stock maal saman item barcode", "/poster/mobile/purchase": "kharid supplier purchase maal", "/poster/mobile/expenses": "kharcha kharche expense",
  "/poster/mobile/books": "bahi khata khaata ledger accounts accountant balance sheet trial balance day book cash book tally closing stock bank statement passbook milan reconciliation journal ca loan emi machine furniture depreciation partner capital punji tds tcs tan pan challan 26q deduct katna kata income tax itr advance tax computation audit 3cd saal year end march udyam msme pvt ltd company roc mca agm board meeting minutes notice resolution director din shareholder dividend aoc-4 mgt-7 opc", "/poster/mobile/reports": "gst profit munafa report tax", "/poster/mobile/settings": "upi qr payment gateway gst number bill logo signature razorpay online paisa bank printer print size", "/poster/mobile/bill?kind=estimate": "quotation estimate rate daam",
  "/poster/brand/setup": "logo brand colour color rang style", "/poster/brand": "logo banana design tagline", "/poster/site/link": "domain web address www link badalna username url",
  "/poster/website/edit": "website edit badalna design photo banner colour rang", "/poster/site": "card vcard website edit badalna", "/poster/products": "product price daam rate saman",
  "/poster/photos": "photo tasveer gallery upload", "/poster/seo": "google search seo rank", "/poster/testimonials": "review rating star tareef testimonial", "/poster/share": "qr link share bhejna join left right",
  "/poster/numbers": "visitor kitne log view report", "/poster/crm": "graahak grahak ग्राहक customer customers lead client crm", "/poster/leads?tab=wa": "whatsapp jodna link qr number connect scan bot", "/poster/leads?tab=bookings": "booking appointment samay slot",
  "/poster/learn": "bot train sikhana sawal jawab teach", "/poster/ai": "ai training sikhana bot jawab", "/poster/automations": "auto apne aap on off band chalu birthday janamdin festival tyohar reply comment", "/poster/connect": "facebook instagram google whatsapp jodna connect login",
  "/poster/social": "facebook instagram status google post time samay auto", "/poster/staff": "staff karmchari naukar login add employee team", "/poster/manager": "ai manager voice mic bolna bolkar awaaz pucho kaam task",
  "/poster/setup/all": "setting settings setup set up", "/poster/library": "purana kaam poster video photo download", "/poster/ads": "ad vigyapan facebook boost prachar", "/poster/calendar": "month mahina plan post calendar",
  "/poster/idea": "poster banana likhna idea", "/poster/write": "text caption message likhna likhwana likho whatsapp sandesh notice suchna reply jawab vacancy naukri", "/poster/reel": "reel video status banana", "/poster/orders": "silai order darzi tailor job", "/poster/jewellery": "sona gold rate bhav girvi jewellery", "/poster/mobile/repairs": "repair mobile theek job",
  "/poster/biz/salary": "salary tankhwah vetan", "/poster/biz/timesheet": "hajri haziri attendance present ghante", "/poster/biz/leave": "chhutti chutti leave holiday", "/poster/report": "report marketing week hafta",
};

export const FIND_ALL: Found[] = [...ALL_TOOLS.map((x) => ({ ...x, words: WORDS[x.href] ?? "" })), ...PAGES.filter((x) => !ALL_TOOLS.some((t) => t.href === x.href))];
/** Shown before anything is typed: what people look for and do not find by themselves. */
export const OFTEN = ["/poster/brand/setup", "/poster/onboard?step=you&back=/poster/more", "/poster/site/link", "/poster/mobile/settings", "/poster/setup/all?go=hours", "/poster/staff", "/poster/account/password", "/poster/setup/all"];

const flat = (s: string) => s.toLowerCase().replace(/[-–—]/g, "").replace(/[:,.()/&·|]+/g, " ");
/** Small words people type around the one that matters ("logo lagana", "how to change my name"). */
const SMALL = new Set("a an and or the my to for of in on by with this is how do i me we our own kaise kese kahan karna karo kare badalna badle badlo change karen karein kar lagana lagao lagaye dekhna dekhe chahiye mera meri mere ka ki ke ko se me mein par per hai hain और का की के को से में पर है हैं मेरा मेरी मेरे कैसे कहाँ करना करें लगाना".split(" "));
/** Every word typed must be in the line (a word in the name counts most, at the start of a word more); best first, the list's own order after
 *  that. When no line has them all, the lines that have the most of them: a long question still finds something. */
export function findAnything(q: string, opts: { partner?: boolean } = {}): Found[] {
  const typed = flat(q).split(/\s+/).filter(Boolean), real = typed.filter((w) => !SMALL.has(w)), words = real.length ? real : typed;
  const list = FIND_ALL.filter((x) => opts.partner !== false || !x.partner);
  if (!words.length) return OFTEN.map((h) => list.find((x) => x.href === h)).filter((x): x is Found => !!x);
  const rows = list.map((x, i) => {
    const name = flat(`${x.en} ${x.hi}`), known = flat(x.words ?? ""), note = flat(`${x.noteEn} ${x.noteHi}`);
    let sum = 0, hit = 0;
    for (const w of words) {
      const at = (hay: string, start: number, inside: number) => (hay.split(" ").some((k) => k.startsWith(w)) ? start : w.length > 2 && hay.includes(w) ? inside : 0);
      const best = Math.max(at(name, 6, 3), at(known, 4, 2), at(note, 2, 1));
      if (best) { hit++; sum += best; }
    }
    return { x, i, hit, sum };
  });
  const most = Math.max(...rows.map((r) => r.hit));
  return most ? rows.filter((r) => r.hit === most).sort((a, b) => b.sum - a.sum || a.i - b.i).map((r) => r.x) : [];
}
