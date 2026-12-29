// What the AI Manager knows about the app ITSELF (owner, 29 Dec 2026: "AI Manager ko fully trained kijiye sabhi cheezon ke liye, jitne
// bhi applications hain: kya fill-up karna hai, kahan, kis purpose se … main naya hoon to bataye sabse pehle kya fill-up karna hai").
// The list of tools is the app's own (src/lib/tool-catalog.ts: the same 81 the "All tools" screen counts), so a new screen is known here
// the day it is added. For the tools where "what do I fill in" is not plain from the name, FILLS says what is filled, and why it matters.
// The new owner's first steps come from the Set-up page's own thinking (src/lib/setup-all.ts), never guessed. Pure: no reads, no AI.
// Tested in gm-guide.test.mjs. Used by src/lib/gm-tell-server.ts ("guide" and "start").
import { TOOL_GROUPS, type Tool, type ToolGroup } from "@/lib/tool-catalog";
import { setupSay, type SetupLine, type SetupView } from "@/lib/setup-all";

type Say = [en: string, hi: string];
/** For a tool: what is filled in there (each line one thing), and the one reason it is worth filling. Keyed by the tool's href. */
export const FILLS: Record<string, { fill: Say[]; why: Say }> = {
  "/poster": { fill: [["Nothing: it is made every morning from your business details and products", "कुछ नहीं: यह रोज़ सुबह आपकी कारोबार की जानकारी और products से बन जाता है"], ["Tap Share, or let Auto-post send it", "Share दबाएँ, या Auto-post से अपने-आप जाने दें"]],
    why: ["A fresh post every day keeps your shop in front of customers without you making anything", "रोज़ नया post ग्राहकों के सामने रखता है, बिना आपके कुछ बनाये"] },
  "/poster/brand/setup": { fill: [["Your logo (a photo of the signboard will do)", "आपका logo (बोर्ड की photo भी चलेगी)"], ["Two colours and the tone: plain, premium or fun", "दो रंग और अंदाज़: सादा, premium या मज़ेदार"], ["The language of your posters", "posters की भाषा"]],
    why: ["Every poster, bill and website page then carries your own look", "हर poster, बिल और website आपके अपने रूप में दिखती है"] },
  "/poster/calendar": { fill: [["Pick the festivals and days that matter to your trade", "अपने काम के त्योहार और ख़ास दिन चुनें"], ["Change a day's line if you want something else said", "किसी दिन की बात बदलनी हो तो बदल दें"]],
    why: ["The month's posts are written ahead; you only correct", "महीने के post पहले से तैयार रहते हैं; आप सिर्फ़ सुधारते हैं"] },
  "/poster/social": { fill: [["Connect Facebook, Instagram and Google once (login on their page)", "Facebook, Instagram और Google एक बार जोड़ें (उनके page पर login)"], ["Switch Auto-post on, pick the morning time", "Auto-post चालू करें, सुबह का समय चुनें"]],
    why: ["The daily poster then goes to all three by itself", "रोज़ का poster तीनों जगह अपने-आप जाता है"] },
  "/poster/ads": { fill: [["Which poster or product to show", "कौन-सा poster या product दिखाना है"], ["Your city or area and the people (age, interest)", "शहर या इलाक़ा और लोग (उम्र, रुचि)"], ["Rupees a day and for how many days", "रोज़ के रुपये और कितने दिन"], ["A connected Facebook Page with a payment method on it", "जुड़ा Facebook Page, जिस पर payment लगा हो"]],
    why: ["New customers from your area see you on Facebook and Instagram", "आपके इलाक़े के नये ग्राहक आपको Facebook और Instagram पर देखते हैं"] },
  "/poster/crm": { fill: [["Each enquiry: name, mobile, what they want", "हर पूछताछ: नाम, mobile, क्या चाहिये"], ["Its stage (new, talked, interested, won, lost) and the next follow-up date", "उसकी stage (नया, बात हुई, interested, मिला, गया) और अगली follow-up की तारीख़"], ["Who in your team looks after it", "team में कौन देखेगा"]],
    why: ["No enquiry is forgotten; the manager reminds you and the team on the day", "कोई पूछताछ भूलती नहीं; manager उस दिन आपको और team को याद दिलाता है"] },
  "/poster/crm/phone-ai": { fill: [["Your own phone number for the AI (bought through the app) and when it should answer", "AI का अपना नंबर (app से लिया) और वह कब उठाये"], ["What it may say: your timings, prices, address", "वह क्या बोले: आपका समय, दाम, पता"]],
    why: ["Calls you miss are answered, and each caller lands in the CRM", "छूटी हुई calls उठती हैं, और हर caller CRM में आता है"] },
  "/poster/crm/leaderboard": { fill: [["Nothing: it counts calls, minutes, customers won and bills per person", "कुछ नहीं: हर व्यक्ति की calls, मिनट, जीते ग्राहक और बिल यह खुद गिनता है"]],
    why: ["You see who works and who needs help, by day, week and month", "दिखता है कौन काम करता है और किसे मदद चाहिये: दिन, हफ़्ता, महीना"] },
  "/poster/leads?tab=wa": { fill: [["Scan the QR with the WhatsApp of your business number", "अपने business नंबर के WhatsApp से QR scan करें"], ["Choose: the AI answers, you answer, or the AI first and then you", "चुनें: AI जवाब दे, आप दें, या पहले AI फिर आप"]],
    why: ["Customers get an answer day and night, in their language, from your own number", "ग्राहकों को दिन-रात, उनकी भाषा में, आपके ही नंबर से जवाब मिलता है"] },
  "/poster/ai": { fill: [["About your business in your own words: what you sell, timings, delivery, payment", "अपने शब्दों में कारोबार: क्या बेचते हैं, समय, delivery, payment"], ["Your price list or catalogue (a photo or PDF will do)", "दाम की list या catalogue (photo या PDF चलेगी)"], ["The questions customers ask most, with your answers", "ग्राहकों के आम सवाल और आपके जवाब"]],
    why: ["The AI then answers like you would, not in general", "AI फिर आपकी तरह जवाब देता है, हवा में नहीं"] },
  "/poster/leads?tab=bookings": { fill: [["Your working days and hours, and how long one booking takes", "काम के दिन और समय, और एक booking कितनी देर की"], ["Switch booking on for the website", "website पर booking चालू करें"]],
    why: ["Customers book themselves; a reminder goes to them before the time", "ग्राहक खुद booking करते हैं; समय से पहले उन्हें याद जाती है"] },
  "/poster/learn": { fill: [["Read what the AI could not answer and type the right answer once", "जो AI नहीं बता पाया, उसका सही जवाब एक बार लिखें"]],
    why: ["The AI uses your answer the next time, so the same question is never asked of you twice", "अगली बार AI आपका जवाब देता है; एक सवाल आपसे दो बार नहीं पूछा जाता"] },
  "/poster/automations": { fill: [["Switch on: follow-up when a customer goes quiet, birthday and festival wishes, review request after a bill", "चालू करें: चुप ग्राहक को follow-up, जन्मदिन और त्योहार की बधाई, बिल के बाद review की विनती"], ["The words of each, if you want your own", "हर एक के शब्द, अगर अपने चाहिये"]],
    why: ["Customers hear from you without you remembering anyone", "ग्राहकों तक आपकी बात पहुँचती है, बिना आपके किसी को याद रखे"] },
  "/poster/mobile/bill": { fill: [["Customer's name and mobile", "ग्राहक का नाम और mobile"], ["Items, quantity, price; GST if you charge it", "सामान, मात्रा, दाम; GST लेते हों तो वह"], ["Paid now, or how much is left (udhaar)", "अभी कितना मिला, कितना बाकी (उधार)"]],
    why: ["The bill goes on WhatsApp, stock goes down, the customer's account is written, all from one screen", "बिल WhatsApp पर जाता है, stock घटता है, ग्राहक का खाता लिखा जाता है: एक ही screen से"] },
  "/poster/mobile/items": { fill: [["Each item: name, selling price, buying price, how many you have", "हर सामान: नाम, बेचने का दाम, ख़रीद का दाम, कितना है"], ["The level at which it is called low", "किस गिनती पर 'कम' कहा जाये"], ["GST rate and expiry, where they apply", "GST की दर और expiry, जहाँ लागू हो"]],
    why: ["Bills are made in a tap, and you are told before anything runs out", "बिल एक tap में बनते हैं, और ख़त्म होने से पहले आपको पता चलता है"] },
  "/poster/mobile/settings": { fill: [["Shop name, address and GST number as they should print on the bill", "दुकान का नाम, पता और GST नंबर, जैसा बिल पर छपे"], ["Your UPI ID, or connect online payment (Razorpay) so customers pay by link", "आपकी UPI ID, या online payment (Razorpay) जोड़ें ताकि ग्राहक link से दें"], ["Bill design and the words at its foot", "बिल का design और नीचे की लाइन"]],
    why: ["Every bill then carries your name and a way to pay you", "हर बिल पर आपका नाम और पैसा देने का रास्ता होता है"] },
  "/poster/mobile/collect": { fill: [["Nothing: it lists who owes you today", "कुछ नहीं: आज किसका बाकी है, यह खुद बताता है"], ["Tap to send a gentle reminder with a pay link, or let the manager send them at your hour", "tap करके नरम याद और pay link भेजें, या manager को अपने समय पर भेजने दें"]],
    why: ["Udhaar comes back without awkward calls", "उधार बिना बेचैन calls के वापस आता है"] },
  "/poster/mobile/recurring": { fill: [["The customer, the amount and the day of the month", "ग्राहक, रक़म और महीने का दिन"]],
    why: ["Fees and rent bills are made and sent by themselves on their day", "fees और किराये के बिल उनके दिन अपने-आप बनते और जाते हैं"] },
  "/poster/mobile/gst": { fill: [["Your GSTIN and the state", "आपका GSTIN और राज्य"], ["Purchases with GST (so the credit is counted)", "GST वाली ख़रीद (ताकि credit गिना जाये)"], ["Which months to file", "कौन-से महीने भरने हैं"]],
    why: ["What to pay, what credit you have and the files for your CA, with no spreadsheet", "कितना भरना है, कितना credit है और CA की files, बिना spreadsheet के"] },
  "/poster/mobile/gst/gsp": { fill: [["Your own GSP account's login (the government's e-invoice partner)", "अपने GSP account का login (सरकार का e-invoice partner)"]],
    why: ["IRN, QR and e-way bill from any bill in one tap", "किसी भी बिल से IRN, QR और e-way bill एक tap में"] },
  "/poster/mobile/books": { fill: [["Your opening cash and bank balance once", "शुरू का नक़द और bank balance एक बार"], ["Bank statement upload each month (a PDF or CSV)", "हर महीने bank statement (PDF या CSV)"], ["Which business form you are: proprietor, partnership, company", "आप क्या हैं: proprietor, partnership, company"]],
    why: ["Your CA gets ready books, so the yearly work is hours, not weeks", "CA को तैयार बही मिलती है; साल का काम हफ़्तों की जगह घंटों में"] },
  "/poster/mobile/loan": { fill: [["Nothing: it reads your bills, GST and bank", "कुछ नहीं: यह आपके बिल, GST और bank पढ़ता है"]],
    why: ["One report to carry to a bank for a loan", "loan के लिये bank को देने की एक report"] },
  "/poster/website/edit": { fill: [["Your business name, what you do, city, phone", "कारोबार का नाम, काम, शहर, phone"], ["Products with prices and photos", "products, दाम और photos"], ["Timings, address and map; UPI and social links", "समय, पता और map; UPI और social links"], ["Words, photos, colours and sections of each page — or tell the manager the change in one line", "हर page के शब्द, photos, रंग और हिस्से — या manager को एक line में बदलाव बोलें"]],
    why: ["One link that shows everything, takes orders and payments, and is found on Google; the card and the website are edited in the same place", "एक link जो सब दिखाये, order और payment ले, और Google पर मिले; card और website एक ही जगह बदलते हैं"] },
  "/poster/products": { fill: [["Each product: name, price, a photo, one line about it", "हर product: नाम, दाम, photo, एक line"], ["Or a photo of your price list: the AI reads it", "या दाम की list की photo: AI पढ़ लेता है"]],
    why: ["They show on the website, in posters and in the AI's answers; a price changed here changes everywhere", "website, poster और AI के जवाब में दिखते हैं; दाम यहाँ बदला तो हर जगह बदला"] },
  "/poster/seo": { fill: [["Your city and the areas you serve", "शहर और जिन इलाक़ों में काम करते हैं"], ["What customers would search for", "ग्राहक क्या खोजेंगे"]],
    why: ["Google shows your site to people near you who search for your work", "Google आपकी site पास के उन लोगों को दिखाता है जो आपका काम खोजते हैं"] },
  "/poster/site/link": { fill: [["A short name for your link, or your own www domain", "अपने link का छोटा नाम, या अपना www domain"]],
    why: ["Easy to say on the phone and to print on the board", "phone पर बोलने और बोर्ड पर छापने में आसान"] },
  "/poster/testimonials": { fill: [["Connect Google; the AI answers new reviews, you change any reply before it goes", "Google जोड़ें; AI नये reviews का जवाब देता है, जाने से पहले आप बदल सकते हैं"]],
    why: ["Answered reviews bring more customers and a better rating", "जवाब वाले reviews ज़्यादा ग्राहक और अच्छी rating लाते हैं"] },
  "/poster/staff": { fill: [["Each person's name, mobile and what they may open", "हर व्यक्ति का नाम, mobile और वह क्या खोल सके"]],
    why: ["They log in with their own number and see only their work; bills and leads carry their name", "वे अपने नंबर से login करते हैं और सिर्फ़ अपना काम देखते हैं; बिल और lead पर उनका नाम रहता है"] },
  "/poster/manager": { fill: [["Its name and voice", "इसका नाम और आवाज़"], ["How much it speaks to you, and the quiet hours", "आपसे कितना बोले, और चुप रहने के घंटे"], ["Its own WhatsApp number for the team (a second SIM)", "team के लिये इसका अपना WhatsApp नंबर (दूसरी SIM)"], ["Which small work it may do by itself", "कौन-सा छोटा काम खुद कर दे"]],
    why: ["It then runs the day the way you like", "फिर यह दिन आपके ढंग से चलाता है"] },
  "/poster/biz/salary": { fill: [["Each person's monthly pay, paid leaves, and the attendance rule", "हर व्यक्ति की महीने की तनख़्वाह, छुट्टियाँ और हाज़िरी का नियम"]],
    why: ["Salary slips come out on their own at month end", "महीने के अंत में salary slip अपने-आप बनती है"] },
  "/poster/biz/shift": { fill: [["Who works which day and shift", "कौन किस दिन, किस shift में"]],
    why: ["Everyone sees their roster on their phone", "हर कोई अपना roster अपने phone पर देखता है"] },
  "/poster/biz/job": { fill: [["The job: work, pay, place; one line each", "नौकरी: काम, तनख़्वाह, जगह; एक-एक line"]],
    why: ["Share the link; people apply themselves and you see them in one list", "link भेजें; लोग खुद apply करते हैं और आप एक list में देखते हैं"] },
  "/poster/setup/all": { fill: [["Every setting of the app on one page, in the order a shop sets up; each line opens its own screen", "app की हर setting एक page पर, उसी क्रम में जिसमें दुकान set होती है; हर line अपनी screen खोलती है"]],
    why: ["You see what is done and what is next", "दिखता है क्या हो गया और आगे क्या"] },
  "/poster/connect": { fill: [["WhatsApp, Facebook, Instagram, Google: connect each once", "WhatsApp, Facebook, Instagram, Google: हर एक को एक बार जोड़ें"]],
    why: ["Posts, replies and messages then go by themselves", "फिर post, जवाब और message अपने-आप जाते हैं"] },
  "/poster/biz/ticket": { fill: [["A complaint: who, what, how urgent; give it to someone", "शिकायत: किसकी, क्या, कितनी ज़रूरी; किसी को सौंपें"]],
    why: ["Nothing is lost, the customer is told when it is closed", "कुछ खोता नहीं; बंद होने पर ग्राहक को बताया जाता है"] },
  "/poster/biz/course": { fill: [["Course name, fee, batches and students", "course का नाम, fees, batch और students"]],
    why: ["Fees, attendance and reminders run from one place", "fees, हाज़िरी और याद एक जगह से चलती हैं"] },
};

/** One tool as the manager tells it: its name, what it does, what is filled there and why, and where it is. */
export type Guide = { href: string; emoji: string; name: string; note: string; fill: string[]; why: string; group: string };

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const WORDS_HI: Record<string, string> = {
  // what owners say → the English word in the catalogue
  "पोस्टर": "poster", "बिल": "bill", "बिलिंग": "bill", "उधार": "udhaar", "खाता": "account", "स्टॉक": "stock", "सामान": "items", "माल": "stock",
  "वेबसाइट": "website", "साइट": "website", "कार्ड": "card", "दुकान": "shop", "ग्राहक": "customer", "कस्टमर": "customer", "स्टाफ": "staff", "स्टाफ़": "staff",
  "तनख्वाह": "salary", "तनख़्वाह": "salary", "सैलरी": "salary", "छुट्टी": "leave", "हाजिरी": "attendance", "हाज़िरी": "attendance", "वीडियो": "video", "रील": "reel",
  "विज्ञापन": "ad", "ऐड": "ad", "फोन": "phone", "फ़ोन": "phone", "कॉल": "phone", "बुकिंग": "booking", "शिकायत": "complaint", "कोर्स": "course", "फीस": "fees",
  "जीएसटी": "gst", "रिटर्न": "gst", "किराया": "rent", "ख़र्च": "expense", "खर्च": "expense", "ख़रीद": "purchase", "खरीद": "purchase", "लोन": "loan",
  "रिव्यू": "review", "समीक्षा": "review", "ब्लॉग": "blog", "लोगो": "logo", "ब्रांड": "brand", "गूगल": "google", "फेसबुक": "facebook", "इंस्टाग्राम": "instagram",
  "व्हाट्सएप": "whatsapp", "व्हाट्सऐप": "whatsapp", "वॉट्सऐप": "whatsapp", "मैनेजर": "manager", "सेटअप": "set-up", "सेटिंग": "set-up", "जोड़": "connect",
  "कनेक्शन": "connection", "ऑटो": "auto", "ऑटोमेशन": "automation", "फॉलोअप": "follow-up", "रिमाइंडर": "reminder", "याद": "reminder", "ज्वेलरी": "jewellery",
  "गहने": "jewellery", "सोना": "jewellery", "ऑर्डर": "order", "टेलर": "orders", "सिलाई": "orders", "रिपेयर": "repair", "मरम्मत": "repair", "दस्तावेज़": "documents",
  "कागज": "papers", "काग़ज़": "papers", "चालान": "challan", "क्यूआर": "qr", "लिंक": "link", "डोमेन": "web address", "पता": "address", "समय": "hours", "फोटो": "photo",
  "फ़ोटो": "photo", "जिंगल": "jingle", "स्टिकर": "sticker", "कैलेंडर": "month plan", "महीना": "month plan", "रिपोर्ट": "report", "पेमेंट": "payment", "यूपीआई": "payment",
  "ऑनलाइन": "online", "हिसाब": "reports", "मुनाफ़ा": "profit", "मुनाफा": "profit", "टैली": "reports", "सीए": "ca", "बही": "books", "किताब": "books", "भर्ती": "hiring", "नौकरी": "hiring",
  "रोस्टर": "roster", "ड्यूटी": "roster", "मशीन": "machines", "गाड़ी": "vehicles", "टास्क": "tasks", "काम": "tasks", "नोट": "notes", "मंज़ूरी": "approvals", "मंजूरी": "approvals",
  "सर्वे": "feedback", "फीडबैक": "feedback", "इवेंट": "events", "किराये": "rentals", "रेफर": "refer", "टेबल": "tables", "रसोई": "kitchen", "मेनू": "tables",
};
const HINGLISH: Record<string, string> = { wasool: "collect", vasool: "collect", wasooli: "collect", udhar: "udhaar", udhaar: "udhaar", jode: "add", jodo: "add", jodna: "add", banaye: "make", banao: "make", banana: "make", banani: "make",
  nikale: "slip", nikalo: "slip", bheje: "send", bhejo: "send", dukaan: "shop", dukan: "shop", grahak: "customer", saman: "items", samaan: "items", daam: "price", dam: "price", kharcha: "expense", kharche: "expenses",
  tankhwah: "salary", tankhaah: "salary", chhutti: "leave", hajri: "attendance", haziri: "attendance", kagaz: "papers", kaagaz: "papers", mahina: "month plan", tasveer: "photo", awaaz: "voice", awaz: "voice" };
/** What the owner wants DONE, not the thing: never the word that picks the tool. */
const VERBS = new Set(["make", "add", "send", "slip", "collect", "connect", "open", "change", "see", "check", "show", "start", "set"]);
const STOP = new Set(["the", "a", "an", "my", "me", "i", "to", "of", "for", "in", "on", "is", "it", "how", "what", "where", "which", "do", "does", "can", "kaise", "kahan", "kya", "kaun", "hai", "hain", "ho", "ka", "ki", "ke", "ko", "se", "me", "mein", "aur", "ye", "yeh", "wo", "woh", "bata", "batao", "bataiye", "karu", "karun", "kare", "karein", "karna", "chahiye", "use", "tool", "screen", "page", "app", "shubhora",
  "कैसे", "कहाँ", "क्या", "कौन", "है", "हैं", "हो", "का", "की", "के", "को", "से", "में", "और", "ये", "यह", "वो", "वह", "बताओ", "बताइए", "बताइये", "करूँ", "करूं", "करें", "करना", "चाहिए", "चाहिये", "मुझे", "मैं", "हम", "अपना", "अपनी", "अपने", "वाला", "वाली", "वाले"]);
/** The words of a question that could name a tool: Hindi nouns translated, small words dropped, Hinglish spellings evened. */
export function askWords(q: string): string[] {
  const out = new Set<string>();
  for (const w of plain(q).split(" ")) {
    if (!w || STOP.has(w)) continue;
    const hit = Object.entries(WORDS_HI).find(([k]) => w === k || w.startsWith(k));
    out.add(hit ? hit[1] : HINGLISH[w] ?? w.replace(/s$/, ""));
  }
  return [...out];
}
const toolText = (t: Tool, g: ToolGroup) => plain(`${t.en} ${t.hi} ${t.noteEn} ${t.href.replace(/[/?=&-]/g, " ")} ${g.en}`);
/** The tool the owner means, by the words of their question: the best match, or null when nothing fits well enough. */
export function findTool(q: string): { tool: Tool; group: ToolGroup } | null {
  const words = askWords(q);
  if (!words.length) return null;
  let best: { tool: Tool; group: ToolGroup; score: number } | null = null;
  const asked = plain(q), one = (s: string) => s.replace(/s\b/g, "");
  const last = [...words].reverse().find((w) => !VERBS.has(w)) ?? "";          // "products" and "product" are one word
  for (const group of TOOL_GROUPS) for (const tool of group.tools) {
    const en = one(plain(tool.en)), hiName = plain(tool.hi), name = `${en} ${hiName}`, text = one(toolText(tool, group));
    let score = 0;
    for (const w of words) {
      // The thing asked about comes last in Hindi ("website me PRODUCT kaise jode"): the last noun weighs more.
      const k = w === last ? 1.5 : 1;
      if (en === w || hiName === w) score += 10 * k;
      else if (name.split(" ").includes(w)) score += 5 * k;
      else if (name.includes(w)) score += 3 * k;
      else if (text.split(" ").includes(w)) score += (w.length >= 5 ? 1.5 : 1) * k;
      else if (w.length >= 5 && text.includes(w)) score += 1 * k;
    }
    // The whole question is one tool's name ("Phone AI", "Books for your CA"): that tool, whatever else.
    if (one(asked) === en || asked === hiName) score += 50;
    // Among equals the shorter name is the more exact one ("GST" before "Reports, GST & profit").
    score -= en.split(" ").length * 0.01;
    if (!best || score > best.score) best = { tool, group, score };
  }
  return best && best.score >= 3 ? { tool: best.tool, group: best.group } : null;
}
/** The tool with exactly this screen (href), for a question the AI already placed. */
export const toolAt = (href: string): { tool: Tool; group: ToolGroup } | null => {
  for (const group of TOOL_GROUPS) { const tool = group.tools.find((t) => t.href === href); if (tool) return { tool, group }; }
  return null;
};
/** One tool told in the owner's language. */
export function guideOf(hit: { tool: Tool; group: ToolGroup }, hi: boolean): Guide {
  const { tool, group } = hit, f = FILLS[tool.href];
  return { href: tool.href, emoji: tool.emoji, name: hi ? tool.hi : tool.en, note: hi ? tool.noteHi : tool.noteEn, group: hi ? group.hi : group.en,
    fill: (f?.fill ?? []).map((s) => (hi ? s[1] : s[0])), why: f ? (hi ? f.why[1] : f.why[0]) : "" };
}
/** The manager's words for one tool: what it is, what to fill, why; the link opens it. */
export function guideText(g: Guide, hi: boolean): string {
  const lines = [`${g.emoji} ${g.name}: ${g.note}${/[.।!]$/.test(g.note) ? "" : hi ? "।" : "."}`];
  if (g.fill.length) lines.push("", hi ? "क्या भरना है:" : "What to fill in:", ...g.fill.map((x) => `• ${x}`));
  if (g.why) lines.push("", `${hi ? "क्यों" : "Why"}: ${g.why}${/[.।!]$/.test(g.why) ? "" : hi ? "।" : "."}`);
  lines.push("", hi ? `यह ${g.group} में है। नीचे के बटन से खुलेगा।` : `It is under ${g.group}. The button below opens it.`);
  return lines.join("\n");
}
/** All the tools' names, for the AI that reads the owner's sentence: it copies one of these into "about". */
export const toolNames = (): string => TOOL_GROUPS.map((g) => `${g.en}: ${g.tools.map((t) => t.en).join(", ")}`).join(" | ");
/** The tools of one group, for "what is in Bills" / "what can you do for customers": name and one line each. */
export function groupText(key: string, hi: boolean): { text: string; href: string } | null {
  const g = TOOL_GROUPS.find((x) => x.key === key || plain(x.en) === plain(key) || plain(x.hi) === plain(key));
  if (!g) return null;
  return { text: [`${g.emoji} ${hi ? g.hi : g.en} — ${g.tools.length} ${hi ? "tools" : "tools"}:`, ...g.tools.map((t) => `• ${t.emoji} ${hi ? t.hi : t.en}: ${hi ? t.noteHi : t.noteEn}`)].join("\n"), href: g.home ?? "/poster/tools" };
}

/** The sentences the Set-up page and the buttons under an answer send. They are known here, so no AI has to read them. */
export const SETUP_SAY = {
  go: { hi: "मेरा set-up पूरा करवाओ", en: "Take me through my set-up" },
  next: { hi: "अगला कदम बताओ", en: "Tell me the next step" },
  skip: { hi: "अभी नहीं", en: "Not now" },
} as const;
/** Is it one of those sentences? skip = the name of the line to put aside. null = no: the AI reads it as any other sentence. */
export function setupSaid(said: string): { skip: string } | null {
  const q = plain(said);
  if ([SETUP_SAY.go, SETUP_SAY.next].some((x) => q === plain(x.hi) || q === plain(x.en))) return { skip: "" };
  const m = said.trim().match(/^(?:अभी नहीं|not now)\s*:\s*(.+)$/i);
  return m ? { skip: m[1].trim() } : null;
}
/** The line a name means ("पता", "Address"); "" = the one that is on now. Only a line that is still open can be put aside. */
export const lineToSkip = (view: SetupView, name: string): SetupLine | null =>
  (name ? view.lines.find((l) => l.open && [l.en, l.hi].some((x) => plain(x) === plain(name))) : view.next) ?? null;

/** A button under an answer: `say` sends the sentence, `fill` puts the beginning of one into the box. */
export type SayNext = { label: string; say?: string; fill?: string };
/** Where the owner is in the set-up and the ONE thing to do now, from the Set-up page's own list and order, never guessed: why, what to
 *  keep at hand, and how: what is typed in one line (`field`) is told right here, the rest opens on its own screen. */
export function startText(view: SetupView, hi: boolean, name: string): { text: string; href: string; label: string; next: SayNext[] } {
  const T = (en: string, h: string) => (hi ? h : en), all = "/poster/setup/all", l = view.next;
  if (!l) {
    const dark = view.lines.filter((x) => x.counted && x.state === "unknown");
    return view.allDone
      ? { text: `${setupSay(view, hi)}. ${T("Nothing is left to do. Now tell me the day's work: bills, posters, customers, reminders.", "अब कुछ करना बाक़ी नहीं है। रोज़ का काम मुझसे बोलिए: बिल, poster, ग्राहक, याद।")}`, href: all, label: "Set-up", next: [] }
      : { text: `${setupSay(view, hi)}. ${T("These I could not check just now:", "ये मैं अभी देख नहीं पाया:")} ${dark.map((x) => `${x.emoji} ${hi ? x.hi : x.en}`).join(", ")}.`, href: all, label: "Set-up", next: [] };
  }
  const g = view.groups.find((x) => x.key === l.group), say = l.field && l.ask ? (hi ? l.ask.hi : l.ask.en) : "";
  const more = l.field ? view.lines.filter((x) => x.open && x.field && x.key !== l.key).map((x) => (hi ? x.hi : x.en)) : [];
  const how = l.field && say
    ? [T(`Tell me like this: “${say}…” and I, ${name}, fill it in.`, `मुझे ऐसे बोलिए: “${say}…” और मैं, ${name}, भर दूँगा।`), ...(more.length ? [T(`You can tell me these in the same go: ${more.join(", ")}.`, `साथ में ये भी बोल सकते हैं: ${more.join(", ")}।`)] : [])]
    : [T("The button below opens the screen. Fill it in there, then come back for the next step.", "नीचे के बटन से screen खुलेगी। वहाँ भर दीजिए, फिर अगले कदम के लिए लौट आइए।")];
  const text = [setupSay(view, hi), "", `${T("Do this now", "अभी यह करें")}${g?.no ? ` (${g.no}. ${hi ? g.hi : g.en})` : ""}:`, `${l.emoji} ${hi ? l.hi : l.en}`,
    ...(l.why ? [hi ? l.why.hi : l.why.en] : []), ...(l.have ? [`${T("Keep ready:", "पास रखें:")} ${hi ? l.have.hi : l.have.en}`] : []), ...(l.note ? [hi ? l.note.hi : l.note.en] : []), "", ...how].join("\n");
  const skip = { label: T("Not now", "अभी नहीं"), say: `${T(SETUP_SAY.skip.en, SETUP_SAY.skip.hi)}: ${hi ? l.hi : l.en}` };
  return { text, href: l.field ? `${all}?go=${l.key}` : l.href, label: `${hi ? l.hi : l.en}`,
    next: [l.field && say ? { label: T("Tell it now", "अभी बताएँ"), fill: say } : { label: T("Done, next step", "हो गया, अगला कदम"), say: T(SETUP_SAY.next.en, SETUP_SAY.next.hi) }, skip] };
}
