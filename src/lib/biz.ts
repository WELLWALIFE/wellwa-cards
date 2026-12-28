// "More tools" — the list of small business tools and the rules of their records (owner, 23 Dec 2026: the Odoo apps we did not
// have). Every tool is the same thing: a list of records with a few fields and a status. So ONE table (biz_records, migration
// 0121), ONE API (api/biz), ONE screen (poster/biz/[kind]) and ONE public form (/f/<username>/<kind>) serve all of them, and a new
// tool is a new entry in BIZ below — nothing else. Pure; tested in biz.test.mjs.
export type BizCol = "title" | "person" | "phone" | "amount" | "day";
export type BizType = "text" | "long" | "phone" | "money" | "date" | "number" | "select" | "link";
export type BizField = {
  key: string; en: string; hi: string; type: BizType;
  /** kept in a column of its own (searched / shown in the list); else inside `data` */
  col?: BizCol; opts?: [string, string, string][]; req?: boolean;
  /** asked from the customer on the public form */
  pub?: boolean;
  /** shown to the customer on the public page of the parent (an event's place, a course's fee) */
  show?: boolean; ph?: string;
  /** the most letters a long box keeps (3000 when not said) */
  max?: number;
};
export type BizApp = {
  kind: string; emoji: string; group: "customers" | "team" | "office";
  en: string; hi: string; oneEn: string; oneHi: string; noteEn: string; noteHi: string;
  /** [value, English, Hindi]; the first is what a new record starts with */
  statuses: [string, string, string][];
  fields: BizField[];
  /** the kind of the answers customers send to one record of this tool (event → registrations) */
  child?: string;
  /** this kind is itself sent by customers from /f/<username>/<kind> (a complaint) */
  ownPublic?: boolean;
  /** the public form's heading and button */
  pubEn?: string; pubHi?: string;
  /** a small slip of the record can be printed (a kitchen order) */
  print?: boolean;
  /** answers are not on the menu: they show under their parent */
  hidden?: boolean;
};
export type BizRecord = {
  id: string; owner_id: string; kind: string; parent_id: string | null; title: string; person: string; phone: string;
  amount_paise: number; day: string | null; status: string; data: Record<string, string | number>; created_at: string; updated_at: string;
};
export type BizInput = Pick<BizRecord, "title" | "person" | "phone" | "amount_paise" | "day" | "status" | "data">;

const F = (key: string, en: string, hi: string, type: BizType, more: Partial<BizField> = {}): BizField => ({ key, en, hi, type, ...more });
const NAME = (more: Partial<BizField> = {}) => F("person", "Name", "नाम", "text", { col: "person", req: true, ...more });
const PHONE = (more: Partial<BizField> = {}) => F("phone", "Mobile", "मोबाइल", "phone", { col: "phone", ...more });
const ASK: [string, string, string][] = [["pending", "Waiting", "रुका है"], ["approved", "Approved", "मंज़ूर"], ["rejected", "Rejected", "नामंज़ूर"]];

export const BIZ_APPS: BizApp[] = [
  // ── Customers ──
  { kind: "ticket", emoji: "🛠️", group: "customers", en: "Complaints", hi: "शिकायतें", oneEn: "complaint", oneHi: "शिकायत", ownPublic: true,
    noteEn: "Every customer complaint or service request in one list: who, what, who is on it, and when it closed. Share your complaint link and customers can write it themselves.",
    noteHi: "हर ग्राहक की शिकायत या service की माँग एक list में: किसकी, क्या, कौन देख रहा है, कब बंद हुई। अपना शिकायत लिंक दें तो ग्राहक खुद लिख सकता है।",
    pubEn: "Tell us your problem", pubHi: "अपनी समस्या बताएँ",
    statuses: [["open", "New", "नई"], ["working", "Being fixed", "काम चल रहा है"], ["done", "Solved", "हल हो गई"], ["waiting", "Waiting for a part", "सामान का इंतज़ार"]],
    fields: [NAME({ pub: true }), PHONE({ pub: true, req: true }), F("title", "Problem", "समस्या", "text", { col: "title", req: true, pub: true, ph: "AC not cooling" }),
      F("detail", "Details", "पूरी बात", "long", { pub: true }), F("priority", "How urgent", "कितनी जल्दी", "select", { opts: [["normal", "Normal", "सामान्य"], ["urgent", "Urgent", "जल्दी"]] }),
      F("staff", "Given to", "किसे दिया", "text"), F("day", "Fix by", "कब तक", "date", { col: "day" }), F("fix", "What was done", "क्या किया गया", "long"), F("type", "Type", "किस तरह की", "select", { opts: [["complaint", "Complaint", "शिकायत"], ["service", "Service", "Service"], ["return", "Return", "वापसी"], ["warranty", "Warranty", "Warranty"]] }), F("item", "Product / bill no", "कौन सा सामान / बिल नंबर", "text", { pub: true }), F("address", "Address for the visit", "घर का पता", "long", { pub: true }), F("visit", "Visit time", "कब आएँगे", "text"), F("parts", "Parts used", "लगा हुआ सामान", "long"), F("charge", "Service charge ₹", "Service का पैसा ₹", "money", { col: "amount" }), F("rating", "Customer's rating", "ग्राहक ने कितने नंबर दिए", "select", { opts: [["5", "5 — very happy", "5 — बहुत ख़ुश"], ["4", "4", "4"], ["3", "3", "3"], ["2", "2", "2"], ["1", "1 — unhappy", "1 — नाख़ुश"]] })] },
  { kind: "event", emoji: "🎟️", group: "customers", en: "Events", hi: "Events", oneEn: "event", oneHi: "event", child: "event_reg",
    noteEn: "A camp, workshop, sale day or function: make it once, share its link, and people register themselves. Each one also lands in Customers.",
    noteHi: "शिविर, workshop, sale का दिन या कोई कार्यक्रम: एक बार बनाएँ, लिंक भेजें, लोग खुद नाम लिखवाएँ। हर नाम ग्राहकों में भी आ जाता है।",
    pubEn: "Register", pubHi: "नाम लिखवाएँ", statuses: [["open", "Taking names", "नाम लिए जा रहे हैं"], ["closed", "Closed", "बंद"]],
    fields: [F("title", "Event name", "Event का नाम", "text", { col: "title", req: true }), F("day", "Date", "तारीख़", "date", { col: "day", req: true, show: true }),
      F("time", "Time", "समय", "text", { show: true, ph: "10 am – 1 pm" }), F("place", "Place", "जगह", "text", { show: true }),
      F("fee", "Fee ₹ (0 = free)", "Fees ₹ (0 = मुफ़्त)", "money", { col: "amount", show: true }), F("seats", "Seats (0 = no limit)", "सीटें (0 = कोई सीमा नहीं)", "number"),
      F("detail", "About it", "इसके बारे में", "long", { show: true })] },
  { kind: "event_reg", emoji: "🎟️", group: "customers", hidden: true, en: "Registrations", hi: "नाम", oneEn: "registration", oneHi: "नाम",
    noteEn: "", noteHi: "", statuses: [["new", "Registered", "नाम लिखा"], ["paid", "Paid", "पैसा आया"], ["came", "Came", "आए"]],
    fields: [NAME({ pub: true }), PHONE({ pub: true, req: true }), F("count", "How many people", "कितने लोग", "number", { pub: true }), F("note", "Note", "नोट", "text", { pub: true })] },
  { kind: "survey", emoji: "📝", group: "customers", en: "Feedback forms", hi: "Feedback form", oneEn: "form", oneHi: "form", child: "survey_ans",
    noteEn: "Ask your customers a few questions — service feedback, what they want next. Write one question on each line, share the link, read the answers here.",
    noteHi: "ग्राहकों से कुछ सवाल पूछें — service कैसी लगी, आगे क्या चाहिए। हर line में एक सवाल लिखें, लिंक भेजें, जवाब यहीं पढ़ें।",
    pubEn: "Send", pubHi: "भेजें", statuses: [["open", "Open", "चालू"], ["closed", "Closed", "बंद"]],
    fields: [F("title", "Form name", "Form का नाम", "text", { col: "title", req: true, ph: "How was our service?" }),
      F("questions", "Questions (one on each line). End a line with (1-5) for stars, or [Yes / No] for choices", "सवाल (हर line में एक)। Line के अंत में (1-5) लिखें तो सितारे, [हाँ / नहीं] लिखें तो विकल्प", "long", { req: true })] },
  { kind: "survey_ans", emoji: "📝", group: "customers", hidden: true, en: "Answers", hi: "जवाब", oneEn: "answer", oneHi: "जवाब",
    noteEn: "", noteHi: "", statuses: [["new", "New", "नया"], ["seen", "Seen", "देख लिया"]],
    fields: [NAME({ pub: true, req: false }), PHONE({ pub: true }), F("answers", "Answers", "जवाब", "long", { pub: true, req: true })] },
  { kind: "course", emoji: "🎓", group: "customers", en: "Courses", hi: "Courses", oneEn: "course", oneHi: "course", child: "course_enrol",
    noteEn: "A class, batch or course you teach: its fee, when it starts, and a link for people to join. Each joining name lands here and in Customers.",
    noteHi: "आपकी class, batch या course: fees, कब शुरू, और join करने का लिंक। हर नाम यहाँ और ग्राहकों में आ जाता है।",
    pubEn: "Join this course", pubHi: "इस course में जुड़ें", statuses: [["open", "Admissions open", "दाखिले चालू"], ["closed", "Closed", "बंद"]],
    fields: [F("title", "Course name", "Course का नाम", "text", { col: "title", req: true }), F("fee", "Fee ₹", "Fees ₹", "money", { col: "amount", show: true }),
      F("day", "Starts on", "कब से", "date", { col: "day", show: true }), F("length", "How long", "कितना लंबा", "text", { show: true, ph: "3 months, Sat–Sun" }),
      F("detail", "What they will learn", "क्या सिखाया जाएगा", "long", { show: true }), F("material", "Class / material link (for students only)", "Class / material का लिंक (सिर्फ़ students के लिए)", "link")] },
  { kind: "course_enrol", emoji: "🎓", group: "customers", hidden: true, en: "Students", hi: "Students", oneEn: "student", oneHi: "student",
    noteEn: "", noteHi: "", statuses: [["new", "Asked to join", "जुड़ना चाहते हैं"], ["paid", "Fee paid", "Fees आ गई"], ["left", "Left", "छोड़ दिया"]],
    fields: [NAME({ pub: true }), PHONE({ pub: true, req: true }), F("note", "Anything to tell us", "कुछ बताना हो", "text", { pub: true })] },
  { kind: "rental", emoji: "🔑", group: "customers", en: "Rentals", hi: "किराये पर", oneEn: "rental", oneHi: "किराया",
    noteEn: "Things you give on rent — tent, camera, machine, room: who has it, from when to when, the rent and the deposit. Mark it returned when it comes back.",
    noteHi: "जो चीज़ें आप किराये पर देते हैं — tent, camera, मशीन, कमरा: किसके पास है, कब से कब तक, किराया और जमा राशि। वापस आने पर 'वापस आया' करें।",
    statuses: [["out", "With customer", "ग्राहक के पास"], ["returned", "Returned", "वापस आया"], ["closed", "Deposit returned", "जमा राशि लौटा दी"]],
    fields: [F("title", "What is on rent", "क्या किराये पर है", "text", { col: "title", req: true }), NAME(), PHONE(),
      F("day", "From", "कब से", "date", { col: "day", req: true }), F("until", "Until", "कब तक", "date"), F("rent", "Rent ₹", "किराया ₹", "money", { col: "amount" }),
      F("deposit", "Deposit ₹", "जमा राशि ₹", "money"), F("note", "Note", "नोट", "text"), F("qty", "Quantity", "कितने", "number"), F("per", "Rent is per", "किराया किस हिसाब से", "select", { opts: [["day", "Day", "दिन"], ["hour", "Hour", "घंटा"], ["month", "Month", "महीना"]] }), F("idproof", "ID taken", "कौन सी ID ली", "text", { ph: "Aadhaar copy" }), F("back", "Returned on", "कब वापस आया", "date"), F("late", "Late fee ₹", "देरी का पैसा ₹", "money")] },
  // ── Team ──
  { kind: "refer", emoji: "🎁", group: "customers", en: "Refer & earn", hi: "ग्राहक लाओ, इनाम पाओ", oneEn: "referral offer", oneHi: "offer", child: "refer_join",
    noteEn: "Your customers bring you new customers. Make an offer once and share its link: every customer who joins gets a link of their own, and you see who brought whom — and who is owed a reward.",
    noteHi: "आपके ग्राहक आपके लिए नए ग्राहक लाएँ। एक बार offer बनाएँ और लिंक भेजें: जुड़ने वाले हर ग्राहक को अपना लिंक मिलता है, और आप देखते हैं कि कौन किसे लाया — और किसे इनाम देना है।",
    pubEn: "Join and get my link", pubHi: "जुड़ें और अपना लिंक पाएँ", statuses: [["open", "Running", "चालू"], ["closed", "Closed", "बंद"]],
    fields: [F("title", "Offer name", "Offer का नाम", "text", { col: "title", req: true, ph: "Bring a friend, both get ₹100 off" }),
      F("give", "Reward for bringing", "लाने वाले को", "text", { req: true, show: true, ph: "₹100 off on the next bill" }), F("get", "Reward for the friend", "नए ग्राहक को", "text", { show: true, ph: "10% off on the first bill" }),
      F("detail", "Rules", "नियम", "long", { show: true })] },
  { kind: "refer_join", emoji: "🎁", group: "customers", hidden: true, en: "People", hi: "लोग", oneEn: "person", oneHi: "व्यक्ति",
    noteEn: "", noteHi: "", statuses: [["new", "Joined", "जुड़े"], ["bought", "Bought", "ख़रीदा"], ["given", "Reward given", "इनाम दे दिया"]],
    fields: [NAME({ pub: true }), PHONE({ pub: true, req: true }), F("byName", "Brought by", "किसने भेजा", "text")] },
  { kind: "blog", emoji: "✍️", group: "customers", en: "Blog", hi: "Blog (लेख)", oneEn: "article", oneHi: "लेख",
    noteEn: "Articles on your own website bring people from Google. Write a tip, an answer to a common question, or news of your shop; mark it Published and it is on your blog. Leave an empty line between paragraphs; start a line with ## for a heading.",
    noteHi: "अपनी website पर लेख Google से लोग लाते हैं। कोई सुझाव, किसी आम सवाल का जवाब, या दुकान की ख़बर लिखें; «छप गया» करते ही वो आपके blog पर आ जाता है। दो paragraph के बीच एक ख़ाली line छोड़ें; heading के लिए line को ## से शुरू करें।",
    statuses: [["draft", "Draft", "कच्चा"], ["live", "Published", "छप गया"]],
    fields: [F("title", "Title", "शीर्षक", "text", { col: "title", req: true, ph: "5 things to check before buying a second-hand phone" }), F("body", "Article", "लेख", "long", { req: true, max: 12000 }),
      F("photo", "Photo (link)", "Photo (लिंक)", "link"), F("day", "Date", "तारीख़", "date", { col: "day" })] },
  { kind: "table", emoji: "🍽️", group: "customers", en: "Tables & kitchen orders", hi: "Table और kitchen order", oneEn: "table order", oneHi: "table order", print: true, ownPublic: true, pubEn: "Send my order", pubHi: "मेरा order भेजें",
    noteEn: "For a restaurant, dhaba or café: write what a table ordered, print the kitchen slip (KOT), mark it served, then paid. For the final GST bill use New bill in Bills & accounts.",
    noteHi: "Restaurant, ढाबा या café के लिए: table ने क्या मँगाया लिखें, kitchen slip (KOT) छापें, परोसने पर निशान लगाएँ, फिर पैसा आने पर। पक्के GST बिल के लिए «बिल और हिसाब» में New bill बनाएँ।",
    statuses: [["new", "Ordered", "Order आया"], ["kitchen", "In the kitchen", "Kitchen में"], ["served", "Served", "परोस दिया"], ["paid", "Paid", "पैसा आया"]],
    fields: [F("title", "Table no / name", "Table नंबर / नाम", "text", { col: "title", req: true, pub: true, ph: "Table 4" }), F("items", "Order (one item on each line)", "Order (हर line में एक चीज़)", "long", { req: true, pub: true, ph: "2 Paneer butter masala\n4 Butter naan" }),
      F("people", "People", "कितने लोग", "number"), F("waiter", "Waiter", "Waiter", "text"), F("amount", "Amount ₹", "रक़म ₹", "money", { col: "amount" }),
      NAME({ en: "Customer name", hi: "ग्राहक का नाम", req: false }), PHONE(), F("note", "Note for the kitchen", "Kitchen के लिए नोट", "text", { pub: true, ph: "Less spicy" }), F("type", "Order type", "Order कैसा", "select", { opts: [["dine", "Dine-in", "यहीं खाना"], ["parcel", "Parcel", "Parcel"], ["delivery", "Delivery", "Delivery"]] })] },
  { kind: "staff", emoji: "👤", group: "team", en: "Staff records", hi: "Staff का record", oneEn: "staff member", oneHi: "staff",
    noteEn: "One record for each person who works for you: work, salary, joining date, address, ID and bank details, and who to call in an emergency.",
    noteHi: "आपके यहाँ काम करने वाले हर व्यक्ति का एक record: काम, तनख़्वाह, कब से, पता, ID और bank की जानकारी, और मुसीबत में किसे फ़ोन करें।",
    statuses: [["working", "Working", "काम पर"], ["left", "Left", "छोड़ गए"]],
    fields: [NAME(), PHONE(), F("title", "Work / post", "काम / पद", "text", { col: "title", ph: "Sales, tailor, driver" }), F("salary", "Monthly salary ₹", "महीने की तनख़्वाह ₹", "money", { col: "amount" }),
      F("day", "Joined on", "कब से काम पर", "date", { col: "day" }), F("address", "Address", "पता", "long"), F("idno", "ID (Aadhaar / PAN) number", "ID (Aadhaar / PAN) नंबर", "text"),
      F("bank", "Bank account / UPI", "Bank खाता / UPI", "text"), F("sos", "Emergency contact", "मुसीबत में किसे फ़ोन करें", "text"), F("paper", "Papers (link)", "काग़ज़ (लिंक)", "link"), F("note", "Note", "नोट", "long"), F("dob", "Birthday", "जन्मदिन", "date"), F("jobtype", "Job type", "काम का तरीक़ा", "select", { opts: [["full", "Full time", "पूरा दिन"], ["part", "Part time", "आधा दिन"], ["daily", "Daily wage", "दिहाड़ी"]] }), F("timing", "Timing", "समय", "text", { ph: "10 am – 8 pm" }), F("weekoff", "Weekly off", "हफ़्ते की छुट्टी", "text", { ph: "Monday" }), F("leaves", "Paid leave a year", "साल में तनख़्वाह वाली छुट्टी", "number"), F("given", "Things given", "Staff को दी हुई चीज़ें", "long", { ph: "Uniform, shop key, phone" }), F("left", "Left on", "कब छोड़ा", "date")] },
  { kind: "timesheet", emoji: "⏱️", group: "team", en: "Work hours", hi: "काम के घंटे", oneEn: "entry", oneHi: "entry",
    noteEn: "Hours each person gave to each job or customer, day by day — to pay by the hour or to bill a customer for the time.",
    noteHi: "किस व्यक्ति ने किस काम या ग्राहक को रोज़ कितने घंटे दिए — घंटे के हिसाब से पैसा देने या ग्राहक से समय का बिल लेने के लिए।",
    statuses: [["open", "Not billed", "बिल नहीं बना"], ["billed", "Billed / paid", "बिल बन गया / दे दिया"]],
    fields: [NAME({ en: "Staff name", hi: "Staff का नाम" }), F("day", "Date", "तारीख़", "date", { col: "day", req: true }), F("title", "Job / customer", "काम / ग्राहक", "text", { col: "title", req: true }),
      F("hours", "Hours", "घंटे", "number", { req: true }), F("rate", "Rate per hour ₹", "एक घंटे का rate ₹", "money"), F("note", "What was done", "क्या किया", "long")] },
  { kind: "leave", emoji: "🏖️", group: "team", en: "Leave", hi: "छुट्टी", oneEn: "leave", oneHi: "छुट्टी", ownPublic: true, pubEn: "Ask for leave", pubHi: "छुट्टी माँगें",
    noteEn: "Who asked for leave, for which days, and whether you said yes. One list, so nobody's leave is forgotten at salary time.",
    noteHi: "किसने छुट्टी माँगी, कौन से दिन, और आपने हाँ कहा या नहीं। एक list, ताकि तनख़्वाह के समय किसी की छुट्टी न भूलें।", statuses: ASK,
    fields: [NAME({ en: "Staff name", hi: "Staff का नाम", pub: true }), F("day", "From", "कब से", "date", { col: "day", req: true, pub: true }), F("until", "Until", "कब तक", "date", { pub: true }),
      F("days", "How many days", "कितने दिन", "number", { pub: true }), F("type", "Type", "किस तरह की", "select", { pub: true, opts: [["paid", "Paid leave", "तनख़्वाह वाली"], ["unpaid", "Without pay", "बिना तनख़्वाह"], ["sick", "Sick", "बीमारी"], ["half", "Half day", "आधा दिन"], ["casual", "Casual", "Casual"], ["festival", "Festival", "त्योहार"]] }),
      F("title", "Reason", "कारण", "text", { col: "title", pub: true })] },
  { kind: "shift", emoji: "🗓️", group: "team", en: "Duty roster", hi: "Duty roster", oneEn: "duty", oneHi: "duty",
    noteEn: "Who works on which day and at what time. Write it once for the week and send it to the staff.",
    noteHi: "कौन किस दिन, किस समय काम पर है। हफ़्ते का एक बार लिखें और staff को भेज दें।", statuses: [["planned", "Planned", "तय"], ["done", "Came", "आए"], ["missed", "Did not come", "नहीं आए"]],
    fields: [NAME({ en: "Staff name", hi: "Staff का नाम" }), PHONE(), F("day", "Date", "तारीख़", "date", { col: "day", req: true }), F("time", "Time", "समय", "text", { ph: "9 am – 6 pm" }),
      F("title", "Work / place", "काम / जगह", "text", { col: "title" })] },
  { kind: "salary", emoji: "💵", group: "team", en: "Salary slips", hi: "Salary slip", oneEn: "salary slip", oneHi: "salary slip",
    noteEn: "One slip for each person each month: salary, overtime, what was cut, advance taken — and the amount to pay. Print it or send it. (A simple slip: PF / ESI are not worked out here.)",
    noteHi: "हर व्यक्ति की हर महीने की एक slip: तनख़्वाह, overtime, कटौती, लिया हुआ advance — और देने की रक़म। छापें या भेजें। (सादी slip: PF / ESI यहाँ नहीं निकलता।)",
    statuses: [["due", "To pay", "देना है"], ["paid", "Paid", "दे दिया"]],
    fields: [NAME({ en: "Staff name", hi: "Staff का नाम" }), PHONE(), F("title", "Month", "महीना", "text", { col: "title", req: true, ph: "December 2026" }),
      F("basic", "Salary ₹", "तनख़्वाह ₹", "money", { req: true }), F("allow", "Allowance / bonus ₹", "भत्ता / bonus ₹", "money"), F("overtime", "Overtime ₹", "Overtime ₹", "money"),
      F("cut", "Cut (leave, fine) ₹", "कटौती (छुट्टी, fine) ₹", "money"), F("advance", "Advance taken ₹", "लिया हुआ advance ₹", "money"),
      F("day", "Paid on", "कब दिया", "date", { col: "day" }), F("mode", "Paid by", "कैसे दिया", "select", { opts: [["cash", "Cash", "Cash"], ["upi", "UPI", "UPI"], ["bank", "Bank", "Bank"]] }), F("days", "Days worked", "कितने दिन काम किया", "number"), F("pf", "PF / ESI cut ₹", "PF / ESI कटौती ₹", "money"), F("tds", "TDS (income tax) cut ₹", "TDS (income tax) कटौती ₹", "money")] },
  { kind: "job", emoji: "🧑‍💼", group: "team", en: "Hiring", hi: "भर्ती", oneEn: "job opening", oneHi: "नौकरी", child: "candidate",
    noteEn: "Need a new person? Write the job once and share its link; people apply with their name and number, and you mark who you called and who you chose.",
    noteHi: "नया व्यक्ति चाहिए? नौकरी एक बार लिखें, लिंक भेजें; लोग नाम और नंबर से apply करें, और आप निशान लगाएँ किसे call किया, किसे चुना।",
    pubEn: "Apply for this job", pubHi: "इस नौकरी के लिए apply करें", statuses: [["open", "Hiring", "भर्ती चालू"], ["closed", "Filled", "भर गई"]],
    fields: [F("title", "Job", "नौकरी", "text", { col: "title", req: true, ph: "Shop helper" }), F("pay", "Salary", "तनख़्वाह", "text", { show: true, ph: "₹12,000 a month" }),
      F("time", "Timing", "समय", "text", { show: true }), F("detail", "About the work", "काम के बारे में", "long", { show: true }), F("count", "People needed", "कितने लोग चाहिए", "number"), F("place", "Place", "जगह", "text", { show: true }), F("last", "Apply by", "कब तक apply करें", "date", { show: true })] },
  { kind: "candidate", emoji: "🧑‍💼", group: "team", hidden: true, en: "Applicants", hi: "Applicants", oneEn: "applicant", oneHi: "applicant",
    noteEn: "", noteHi: "", statuses: [["new", "Applied", "Apply किया"], ["called", "Called", "Call किया"], ["chosen", "Chosen", "चुना"], ["no", "Not chosen", "नहीं चुना"], ["interview", "Interview", "Interview"], ["joined", "Joined", "काम पर आ गए"]],
    fields: [NAME({ pub: true }), PHONE({ pub: true, req: true }), F("exp", "Experience", "अनुभव", "text", { pub: true }), F("lives", "Where do you live", "कहाँ रहते हैं", "text", { pub: true }), F("resume", "Resume / photo link", "Resume / photo का लिंक", "link", { pub: true }), F("pay", "Salary expected", "कितनी तनख़्वाह चाहिए", "text", { pub: true }), F("day", "Interview on", "Interview कब", "date", { col: "day" }), F("note", "My note", "मेरा नोट", "long")] },
  // ── Office ──
  { kind: "task", emoji: "✅", group: "office", en: "Projects & tasks", hi: "Project और काम", oneEn: "task", oneHi: "काम",
    noteEn: "Bigger work broken into small tasks: what, for which project, who does it, by when. Tick it off when done.",
    noteHi: "बड़ा काम छोटे कामों में: क्या, किस project का, कौन करेगा, कब तक। पूरा होने पर निशान लगाएँ।",
    statuses: [["todo", "To do", "करना है"], ["doing", "Being done", "चल रहा है"], ["done", "Done", "पूरा"], ["hold", "On hold", "रुका है"]],
    fields: [F("title", "Task", "काम", "text", { col: "title", req: true }), F("project", "Project", "Project", "text"), F("person", "Who does it", "कौन करेगा", "text", { col: "person" }),
      F("day", "By when", "कब तक", "date", { col: "day" }), F("detail", "Details", "पूरी बात", "long"), F("priority", "How urgent", "कितनी जल्दी", "select", { opts: [["normal", "Normal", "सामान्य"], ["urgent", "Urgent", "जल्दी"]] }), F("customer", "Customer", "ग्राहक", "text"), F("steps", "Steps (one on each line)", "छोटे काम (हर line में एक)", "long")] },
  { kind: "approval", emoji: "👍", group: "office", en: "Approvals", hi: "मंज़ूरी", oneEn: "request", oneHi: "माँग",
    noteEn: "What your staff asks you to allow — a purchase, a discount, an advance: who asked, how much, and your yes or no, kept on record.",
    noteHi: "Staff आपसे जो मंज़ूरी माँगता है — ख़रीद, छूट, advance: किसने माँगा, कितना, और आपकी हाँ या ना, record में।", statuses: ASK,
    fields: [F("title", "What is asked", "क्या माँगा", "text", { col: "title", req: true }), NAME({ en: "Asked by", hi: "किसने माँगा" }), F("amount", "Amount ₹", "रक़म ₹", "money", { col: "amount" }),
      F("day", "Needed by", "कब तक चाहिए", "date", { col: "day" }), F("detail", "Why", "क्यों", "long"), F("reply", "Your reply", "आपका जवाब", "text"), F("type", "Type", "किस चीज़ की", "select", { opts: [["buy", "Purchase", "ख़रीद"], ["discount", "Discount", "छूट"], ["advance", "Advance", "Advance"], ["other", "Other", "कुछ और"]] }), F("paper", "Bill / photo link", "बिल / photo का लिंक", "link")] },
  { kind: "note", emoji: "📒", group: "office", en: "Notes & how-to", hi: "Notes और तरीक़े", oneEn: "note", oneHi: "note",
    noteEn: "Your business's own notebook: how a job is done, supplier rates, rules for staff — written once, found by search.",
    noteHi: "आपके business की अपनी diary: कोई काम कैसे होता है, supplier के rate, staff के नियम — एक बार लिखें, search से मिल जाए।", statuses: [["kept", "Saved", "रखा है"], ["pin", "Important", "ज़रूरी"]],
    fields: [F("title", "Heading", "शीर्षक", "text", { col: "title", req: true }), F("tag", "Topic", "विषय", "text"), F("detail", "The note", "Note", "long", { req: true }), F("link", "Photo / video link", "Photo / video का लिंक", "link")] },
  { kind: "doc", emoji: "📁", group: "office", en: "Documents", hi: "काग़ज़ात", oneEn: "document", oneHi: "काग़ज़",
    noteEn: "Your important papers — licence, rent agreement, insurance, GST certificate — each with its expiry date. Add one from a photo or PDF: it is kept privately and read for you. Or paste the link where it is kept.",
    noteHi: "आपके ज़रूरी काग़ज़ — licence, किरायानामा, बीमा, GST certificate — हर एक की ख़त्म होने की तारीख़ के साथ। फ़ोटो या PDF से जोड़ें: वह private रखा जाता है और पढ़कर भर दिया जाता है। या जहाँ रखा है वहाँ का लिंक डालें।", statuses: [["ok", "Valid", "चालू"], ["renew", "To renew", "नया कराना है"]],
    fields: [F("title", "Document", "काग़ज़", "text", { col: "title", req: true }), F("link", "Link (Google Drive…)", "लिंक (Google Drive…)", "link"), F("tag", "Type", "किस तरह का", "text"),
      F("day", "Valid until", "कब तक चालू", "date", { col: "day" }), F("detail", "Note", "नोट", "text"), F("number", "Document number", "काग़ज़ का नंबर", "text"), F("owner", "Belongs to", "किसका है", "text")] },
  { kind: "asset", emoji: "🚚", group: "office", en: "Machines & vehicles", hi: "मशीन और गाड़ी", oneEn: "machine / vehicle", oneHi: "मशीन / गाड़ी",
    noteEn: "Your AC, fridge, machines and delivery vehicle in one list: when each was bought, its warranty and insurance dates, and when the next service is due — so a breakdown or a lapsed insurance never surprises you.",
    noteHi: "आपका AC, fridge, मशीनें और delivery की गाड़ी एक list में: कब ख़रीदा, warranty और बीमा कब तक, और अगली service कब — ताकि ख़राबी या ख़त्म हुआ बीमा अचानक न पता चले।",
    statuses: [["ok", "Working", "चालू"], ["due", "Service due", "Service करानी है"], ["broken", "Broken", "ख़राब"], ["sold", "Sold", "बेच दिया"]],
    fields: [F("title", "Name", "नाम", "text", { col: "title", req: true, ph: "Delivery scooter" }), F("tag", "Type", "किस तरह की", "text", { ph: "Vehicle, AC, machine" }), F("serial", "Serial / vehicle number", "Serial / गाड़ी नंबर", "text"),
      F("bought", "Bought on", "कब ख़रीदा", "date"), F("cost", "Cost ₹", "क़ीमत ₹", "money", { col: "amount" }), F("warranty", "Warranty until", "Warranty कब तक", "date"), F("insurance", "Insurance until", "बीमा कब तक", "date"),
      F("day", "Next service on", "अगली service कब", "date", { col: "day" }), F("person", "Mechanic / used by", "मिस्त्री / कौन चलाता है", "text", { col: "person" }), PHONE(), F("note", "Service history", "Service का record", "long")] },
];
export const BIZ: Record<string, BizApp> = Object.fromEntries(BIZ_APPS.map((a) => [a.kind, a]));
/** What a public link asks of the person who gets it: "Apply for this job". (A feedback form's own button only says "Send".) */
export const asks = (app: BizApp, hi: boolean): string => (app.kind === "survey" ? (hi ? "अपनी राय बताएँ" : "Tell us what you think") : (hi ? app.pubHi : app.pubEn) ?? "");
export const BIZ_GROUPS: { key: BizApp["group"]; en: string; hi: string }[] = [
  { key: "customers", en: "For your customers", hi: "ग्राहकों के लिए" }, { key: "team", en: "For your team", hi: "Team के लिए" }, { key: "office", en: "For your office", hi: "दफ़्तर के लिए" },
];

const one = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
/** "+91-98765 43210" → "+919876543210"; "" when it is not a 10-digit Indian mobile. */
export function bizPhone(v: unknown): string {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return d.length === 10 && /^[6-9]/.test(d) ? `+91${d}` : "";
}

/** A box's name without its explanation: "Questions (one on each line). End a line with…" → "Questions". */
const bare = (s: string) => s.replace(/\s*\([\s\S]*$/, "").trim() || s;
/** What stands in a link box → a link that opens; "" when it is none. Nobody has to type the https:// of "drive.google.com/x". */
const asLink = (v: string) => (/^https?:\/\/\S+$/i.test(v) ? v : /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(v) ? `https://${v}` : "").slice(0, 500);
/** May a kept value be opened? Only a real web link: what a visitor typed into a public form never becomes any other kind of link. */
export const opens = (v: string) => /^https?:\/\/\S+$/i.test(v);

/** What was typed (every value a string, money in rupees) → the record to keep, or what is wrong in plain words.
 *  pub: a customer's form — only the fields marked `pub` are read, and the status is the tool's first one. */
export function cleanRecord(app: BizApp, v: unknown, opts: { pub?: boolean } = {}): { ok: true; rec: BizInput } | { ok: false; error: string; /** the same in Hindi */ hi: string } {
  const bad = (error: string, hi: string) => ({ ok: false as const, error, hi });
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const rec: BizInput = { title: "", person: "", phone: "", amount_paise: 0, day: null, status: app.statuses[0][0], data: {} };
  for (const f of app.fields) {
    if (opts.pub && !f.pub) continue;
    const raw = String(x[f.key] ?? "").trim();
    const en = bare(f.en), hi = bare(f.hi);
    if (!raw) { if (f.req) return bad(`Fill "${en}".`, `«${hi}» भरें।`); continue; }
    let val: string | number;
    if (f.type === "phone") { val = bizPhone(raw); if (!val) return bad("Type a 10-digit mobile number.", "10 अंकों का मोबाइल नंबर लिखें।"); }
    else if (f.type === "money") { const n = Math.round(Number(raw.replace(/[₹,\s]/g, "")) * 100); if (!Number.isFinite(n) || n < 0 || n > 1e12) return bad(`"${en}" is not an amount.`, `«${hi}» में सिर्फ़ रक़म लिखें, जैसे 500।`); val = n; }
    else if (f.type === "number") { const n = Math.round(Number(raw)); if (!Number.isFinite(n) || n < 0 || n > 1e6) return bad(`"${en}" is not a number.`, `«${hi}» में सिर्फ़ गिनती लिखें, जैसे 2।`); val = n; }
    else if (f.type === "date") { if (!isDay(raw)) return bad(`"${en}" is not a date.`, `«${hi}» में तारीख़ चुनें।`); val = raw; }
    else if (f.type === "select") { if (!f.opts?.some((o) => o[0] === raw)) continue; val = raw; }
    else if (f.type === "link") {
      val = asLink(raw);
      // A customer or an applicant who writes "I will send it on WhatsApp" there is not sent away for it: the words are kept as words.
      if (!val) { if (!opts.pub) return bad(`"${en}" must be a link, like https://…`, `«${hi}» में link डालें, जैसे https://…`); val = one(raw, 200); }
    }
    else if (f.type === "long") val = String(x[f.key] ?? "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, f.max ?? 3000);
    else val = one(raw, 200);
    if (f.col === "title") rec.title = String(val);
    else if (f.col === "person") rec.person = String(val);
    else if (f.col === "phone") rec.phone = String(val);
    else if (f.col === "amount") rec.amount_paise = Number(val);
    else if (f.col === "day") rec.day = String(val);
    else rec.data[f.key] = val;
  }
  if (!opts.pub && app.statuses.some((s) => s[0] === x.status)) rec.status = String(x.status);
  // A tool whose first box may stay empty has another box that must be filled (a feedback form: the answers), and that one was asked for above.
  if (!rec.title && !rec.person && !app.fields.some((f) => f.req)) return bad("Fill the first box.", "पहला खाना भरें।");
  return { ok: true, rec };
}

/** A saved record back into what the form shows (every value a string, money in rupees). */
export function formOf(app: BizApp, r: Pick<BizRecord, "title" | "person" | "phone" | "amount_paise" | "day" | "status" | "data"> | null): Record<string, string> {
  const out: Record<string, string> = { status: r?.status || app.statuses[0][0] };
  for (const f of app.fields) {
    const v = !r ? "" : f.col === "title" ? r.title : f.col === "person" ? r.person : f.col === "phone" ? r.phone.replace(/^\+91/, "") : f.col === "amount" ? r.amount_paise : f.col === "day" ? r.day ?? "" : r.data?.[f.key] ?? "";
    out[f.key] = f.type === "money" ? (Number(v) ? String(Number(v) / 100) : "") : v === 0 && f.type !== "number" ? "" : String(v ?? "");
  }
  return out;
}
/** A salary slip's amount to pay: salary + allowance + overtime − cut − advance − PF / ESI − TDS (paise). */
export function salaryNet(data: Record<string, string | number>): number {
  const n = (k: string) => Number(data?.[k]) || 0;
  return Math.max(0, n("basic") + n("allow") + n("overtime") - n("cut") - n("advance") - n("pf") - n("tds"));
}
/** "Add to my calendar" for an event (Google Calendar opens with it filled in): an all-day entry on the event's day. */
export function calendarLink(title: string, day: string, place = "", detail = ""): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const next = new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const q = new URLSearchParams({ action: "TEMPLATE", text: title.slice(0, 120), dates: `${day.replace(/-/g, "")}/${next.replace(/-/g, "")}` });
  if (place.trim()) q.set("location", place.trim().slice(0, 200));
  if (detail.trim()) q.set("details", detail.trim().slice(0, 500));
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
/** One question of a feedback form (owner, 24 Dec 2026 — the Odoo comparison: every answer was free text, so nothing could be
 *  counted). A line ending "(1-5)" is answered with stars; a line ending "[Yes / No / Maybe]" with one tap on a choice. */
export type Ask = { text: string; kind: "text" | "stars" | "pick"; opts: string[] };
export function askOf(q: string): Ask {
  const stars = /^(.*?)\s*\(\s*1\s*[-–]\s*5\s*\)\s*$/.exec(q);
  if (stars && stars[1].trim()) return { text: stars[1].trim(), kind: "stars", opts: ["1", "2", "3", "4", "5"] };
  const pick = /^(.*?)\s*\[([^\]]+)\]\s*$/.exec(q);
  const opts = pick ? pick[2].split(/[\/,]/).map((o) => o.trim()).filter(Boolean).slice(0, 8) : [];
  if (pick && pick[1].trim() && opts.length >= 2) return { text: pick[1].trim(), kind: "pick", opts };
  return { text: q, kind: "text", opts: [] };
}
/** What the answers add up to, for the questions that can be counted: the average of the stars, and how many chose each choice. */
export function surveySummary(questions: string[], answers: string[]): { text: string; kind: "stars" | "pick"; n: number; avg: number; counts: [string, number][] }[] {
  const out: { text: string; kind: "stars" | "pick"; n: number; avg: number; counts: [string, number][] }[] = [];
  for (const q of questions) {
    const a = askOf(q); if (a.kind === "text") continue;
    const tally = new Map<string, number>(a.opts.map((o) => [o, 0]));
    for (const all of answers) {
      const at = all.indexOf(`${q}\n→ `); if (at < 0) continue;
      const rest = all.slice(at + q.length + 3); const end = rest.indexOf("\n\n"); const v = (end < 0 ? rest : rest.slice(0, end)).trim();
      if (tally.has(v)) tally.set(v, (tally.get(v) ?? 0) + 1);
    }
    const counts = [...tally.entries()]; const n = counts.reduce((s, c) => s + c[1], 0);
    out.push({ text: a.text, kind: a.kind, n, avg: a.kind === "stars" && n ? Math.round((counts.reduce((s, c) => s + Number(c[0]) * c[1], 0) / n) * 10) / 10 : 0, counts });
  }
  return out;
}
/** Leave at a glance: who is off today, and for each person with "Paid leave a year" in Staff records, the approved days taken
 *  this year and what is left. Leave without pay is not counted; a half day with no number of days counts as half. */
export function leaveSummary(leaves: Pick<BizRecord, "person" | "day" | "status" | "data">[], staff: Pick<BizRecord, "person" | "status" | "data">[], today: string): { off: string[]; rows: { name: string; allowed: number; used: number; left: number }[] } {
  const ok = leaves.filter((l) => l.status === "approved" && l.day && l.person.trim());
  const off = [...new Set(ok.filter((l) => l.day! <= today && today <= (String(l.data?.until ?? "") || l.day!)).map((l) => l.person.trim()))];
  const used = new Map<string, number>();
  for (const l of ok) {
    if (!l.day!.startsWith(today.slice(0, 4)) || l.data?.type === "unpaid") continue;
    const n = Number(l.data?.days) > 0 ? Number(l.data?.days) : l.data?.type === "half" ? 0.5 : 1;
    used.set(l.person.trim().toLowerCase(), (used.get(l.person.trim().toLowerCase()) ?? 0) + n);
  }
  const rows = staff.filter((p) => p.status === "working" && Number(p.data?.leaves) > 0 && p.person.trim()).map((p) => { const allowed = Number(p.data?.leaves), u = used.get(p.person.trim().toLowerCase()) ?? 0; return { name: p.person.trim(), allowed, used: u, left: allowed - u }; });
  return { off, rows };
}
/** Dates the owner must not miss (owner, 24 Dec 2026 — the Odoo comparison had no reminder for any date): what falls due in the
 *  next `days` days, and what is already up to 30 days late. A record that is finished (returned, done, sold…) is left out. */
const SOON: Record<string, { at: (r: Pick<BizRecord, "day" | "data">) => [string, string, string][]; live?: string[]; future?: boolean }> = {
  doc: { at: (r) => [[r.day ?? "", "valid until", "कब तक चालू"]] },
  asset: { at: (r) => [[r.day ?? "", "service due", "service करानी है"], [String(r.data?.warranty ?? ""), "warranty ends", "warranty ख़त्म"], [String(r.data?.insurance ?? ""), "insurance ends", "बीमा ख़त्म"]], live: ["ok", "due", "broken"] },
  rental: { at: (r) => [[String(r.data?.until ?? ""), "due back", "वापस आना है"]], live: ["out"] },
  task: { at: (r) => [[r.day ?? "", "to be done", "करना है"]], live: ["todo", "doing"] },
  ticket: { at: (r) => [[r.day ?? "", "to be fixed", "ठीक करनी है"]], live: ["open", "working", "waiting"] },
  event: { at: (r) => [[r.day ?? "", "event", "event"]], live: ["open"], future: true },
  candidate: { at: (r) => [[r.day ?? "", "interview", "interview"]], live: ["new", "called", "interview", "chosen"], future: true },
};
export const SOON_KINDS = Object.keys(SOON);
export type SoonRow = { kind: string; id: string; title: string; day: string; en: string; hi: string; late: boolean };
export function comingUp(rows: Pick<BizRecord, "id" | "kind" | "title" | "person" | "day" | "status" | "data">[], today: string, days = 7): SoonRow[] {
  const shift = (n: number) => new Date(Date.parse(`${today}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const from = shift(-30), to = shift(days); const out: SoonRow[] = [];
  for (const r of rows) {
    const rule = SOON[r.kind]; if (!rule || (rule.live && !rule.live.includes(r.status))) continue;
    for (const [day, en, hi] of rule.at(r)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > to || day < (rule.future ? today : from)) continue;
      out.push({ kind: r.kind, id: r.id, title: r.title || r.person || "—", day, en, hi, late: day < today });
    }
  }
  return out.sort((a, b) => a.day.localeCompare(b.day)).slice(0, 12);
}
/** Salary slips for a month, one for each person working who has none yet for it: the form values to save (money in rupees, as
 *  the form types it). Made from Staff records, so nobody's name or salary is typed again. */
export function slipsToMake(staff: Pick<BizRecord, "person" | "phone" | "amount_paise" | "status">[], have: Pick<BizRecord, "person" | "title">[], month: string): Record<string, string>[] {
  const done = new Set(have.filter((h) => h.title.trim().toLowerCase() === month.trim().toLowerCase()).map((h) => h.person.trim().toLowerCase()));
  const out: Record<string, string>[] = [];
  for (const p of staff) {
    const name = p.person.trim(); if (!name || p.status !== "working" || done.has(name.toLowerCase())) continue;
    done.add(name.toLowerCase());
    out.push({ person: name, phone: p.phone.replace(/^\+91/, ""), title: month.trim(), basic: p.amount_paise > 0 ? String(p.amount_paise / 100) : "" });
  }
  return out;
}
/** Last week's duties moved to this week: every duty of the seven days before `from` (a yyyy-mm-dd), seven days later, unless that
 *  person already has a duty on that new day. */
export function copyWeek(rows: Pick<BizRecord, "person" | "phone" | "day" | "data">[], from: string): Record<string, string>[] {
  const add = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const start = add(from, -7); const has = new Set(rows.map((r) => `${r.person.trim().toLowerCase()}|${r.day}`));
  const out: Record<string, string>[] = [];
  for (const r of rows) {
    if (!r.day || r.day < start || r.day >= from) continue;
    const day = add(r.day, 7); const k = `${r.person.trim().toLowerCase()}|${day}`;
    if (has.has(k)) continue; has.add(k);
    out.push({ person: r.person, phone: r.phone.replace(/^\+91/, ""), day, time: String(r.data?.time ?? ""), note: String(r.data?.note ?? "") });
  }
  return out;
}
/** The list of one tool, summed for the bar above it (owner, 23 Dec 2026 — the Odoo comparison: no tool showed a total): how many,
 *  the money in them, and how many are late — a date that has passed while the record is still at its first status. */
export function listTotals(app: BizApp, rows: Pick<BizRecord, "amount_paise" | "day" | "status" | "data">[], today: string): { count: number; paise: number; late: number } {
  const first = app.statuses[0]?.[0]; let paise = 0, late = 0;
  for (const r of rows) {
    paise += app.kind === "salary" ? salaryNet(r.data as Record<string, string | number>) : app.kind === "timesheet" ? timesheetWorth(r.data as Record<string, string | number>) : Number(r.amount_paise) || 0;
    const due = app.kind === "rental" ? String(r.data?.until ?? "") : app.kind === "timesheet" || app.kind === "leave" || app.kind === "shift" || app.kind === "salary" || app.kind === "blog" ? "" : r.day ?? "";
    if (due && due < today && r.status === first && app.statuses.length > 1) late++;
  }
  return { count: rows.length, paise, late };
}
/** One tool's list as a CSV file: the tool's own boxes, then the status. A cell that starts like a formula is made plain text. */
export function listCsv(app: BizApp, rows: BizRecord[]): string {
  const cell = (v: string) => { const t = /^[=+\-@]/.test(v) ? `'${v}` : v; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const head = [...app.fields.map((f) => f.en), "Status", "Added on"];
  const body = rows.map((r) => { const v = formOf(app, r); return [...app.fields.map((f) => (f.type === "select" ? f.opts?.find((o) => o[0] === v[f.key])?.[1] ?? v[f.key] ?? "" : v[f.key] ?? "")), app.statuses.find((x) => x[0] === r.status)?.[1] ?? r.status, r.created_at.slice(0, 10)]; });
  return [head, ...body].map((row) => row.map((c) => cell(String(c))).join(",")).join("\r\n");
}
/** The words that go with a WhatsApp tap on a record ("" = just open the chat). `of`: the name of the record it stands under (the job). */
export function waWords(app: BizApp, r: Pick<BizRecord, "title" | "status" | "data" | "day"> & { person?: string }, hi: boolean, of = ""): string {
  const st = app.statuses.find((x) => x[0] === r.status); const status = st ? (hi ? st[2] : st[1]) : "";
  if (app.kind === "salary") { const net = `₹${Math.round(salaryNet(r.data as Record<string, string | number>) / 100).toLocaleString("en-IN")}`; return hi ? `Salary slip — ${r.title}: देने की रक़म ${net}` : `Salary slip — ${r.title}: amount to pay ${net}`; }
  if (app.kind === "ticket") return hi ? `आपकी शिकायत «${r.title}» — अभी: ${status}` : `Your complaint "${r.title}" — now: ${status}`;
  if (app.kind === "rental") { const u = String(r.data?.until ?? ""); return hi ? `याद दिला दें: «${r.title}»${u ? ` ${u} तक` : ""} वापस करना है।` : `A reminder: "${r.title}" is due back${u ? ` by ${u}` : ""}.`; }
  if (app.kind === "shift") return hi ? `आपकी duty: ${r.day ?? ""} ${String(r.data?.time ?? "")}`.trim() : `Your duty: ${r.day ?? ""} ${String(r.data?.time ?? "")}`.trim();
  if (app.kind === "candidate" && of) {
    const on = r.day && ["new", "called", "interview"].includes(r.status) ? new Date(`${r.day}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
    return hi ? `नमस्ते${r.person ? ` ${r.person} जी` : ""}, आपने «${of}» के लिए apply किया था।${on ? ` आपका interview ${on} को है।` : ""}`
      : `Hello${r.person ? ` ${r.person}` : ""}, you applied for "${of}".${on ? ` Your interview is on ${on}.` : ""}`;
  }
  return "";
}
/** A salary slip marked "Paid" is an expense of the shop (owner, 23 Dec 2026: "baaki badi kamiyan bhi bana do" — the profit report
 *  did not see salaries). The row for Bills & accounts → Expenses, or null when there is nothing to pay. */
export function salaryExpense(rec: Pick<BizRecord, "person" | "title" | "data">, day: string): { day: string; amount_paise: number; category: "salary"; mode: "cash"; note: string } | null {
  const amount = salaryNet(rec.data as Record<string, string | number>);
  if (!(amount > 0)) return null;
  return { day, amount_paise: amount, category: "salary", mode: "cash", note: `Salary: ${[rec.person, rec.title].filter(Boolean).join(" — ")}`.slice(0, 200) };
}
/** A product of the website → an item for Bills & accounts. The price is the first number in what the owner typed ("₹1,499 only"). */
export function productAsItem(p: { name?: string | null; price?: string | number | null; mrp?: string | number | null; brand?: string | null }): { name: string; brand: string; price_paise: number; mrp_paise: number } | null {
  const name = String(p.name ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  if (!name) return null;
  const paise = (v: unknown) => { const m = /\d[\d,]*(?:\.\d{1,2})?/.exec(String(v ?? "")); const n = m ? Math.round(Number(m[0].replace(/,/g, "")) * 100) : 0; return Number.isFinite(n) && n > 0 && n < 1e11 ? n : 0; };
  return { name, brand: String(p.brand ?? "").trim().slice(0, 40), price_paise: paise(p.price), mrp_paise: paise(p.mrp) };
}
/** People for a staff name box, from every list the account keeps (staff records, team logins): one line per person. */
export function mergePeople(...lists: { name?: string | null; phone?: string | null }[][]): { name: string; phone: string }[] {
  const out = new Map<string, { name: string; phone: string }>();
  for (const l of lists) for (const x of l) {
    const name = String(x.name ?? "").replace(/\s+/g, " ").trim(); if (!name) continue;
    const phone = String(x.phone ?? "").replace(/\D/g, "").slice(-10); const k = name.toLowerCase();
    const had = out.get(k); if (!had) out.set(k, { name, phone }); else if (!had.phone && phone) had.phone = phone;
  }
  return [...out.values()];
}
/** A business's OWN domain: the address of its blog there → the app's page for it ("" = not a blog address). */
export function ownBlogPath(path: string, username: string): string {
  const m = /^\/blog(?:\/([0-9a-f-]{36}))?\/?$/i.exec(path);
  return m ? `/blog/${username}${m[1] ? `/${m[1].toLowerCase()}` : ""}` : "";
}
/** What "/blog" on a business's own domain shows: the tool's blog once an article is published; until then exactly what it
 *  showed before the blog tool existed — the website's own page of that name, or the card (a site may have its own "blog" page). */
export const ownBlogShows = (livePosts: number): "blog" | "card" => (livePosts > 0 ? "blog" : "card");
/** A blog article's text → its blocks: an empty line ends a paragraph, a line starting with "## " is a heading. */
export function blogBlocks(body: string): { h: boolean; text: string }[] {
  return body.replace(/\r/g, "").split(/\n\s*\n/).flatMap((blk) => {
    const out: { h: boolean; text: string }[] = []; let para: string[] = [];
    const flush = () => { if (para.length) { out.push({ h: false, text: para.join("\n") }); para = []; } };
    for (const line of blk.split("\n")) { const m = /^#{1,3}\s+(.+)$/.exec(line.trim()); if (m) { flush(); out.push({ h: true, text: m[1].trim() }); } else if (line.trim()) para.push(line.trim()); }
    flush(); return out;
  });
}
/** The first words of an article, for the list and for search engines (headings left out). */
export function blogSummary(body: string, max = 160): string {
  const text = blogBlocks(body).filter((b) => !b.h).map((b) => b.text.replace(/\s+/g, " ")).join(" ");
  return text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, "")}…`;
}
/** A timesheet entry's worth: hours × rate (paise). */
export const timesheetWorth = (data: Record<string, string | number>): number => Math.max(0, Math.round((Number(data?.hours) || 0) * (Number(data?.rate) || 0)));
/** The lines of a survey's question box. */
export const questionsOf = (r: Pick<BizRecord, "data">): string[] => String(r.data?.questions ?? "").split("\n").map((q) => q.trim()).filter(Boolean).slice(0, 20);
