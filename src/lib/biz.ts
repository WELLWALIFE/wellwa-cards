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
    statuses: [["open", "New", "नई"], ["working", "Being fixed", "काम चल रहा है"], ["done", "Solved", "हल हो गई"]],
    fields: [NAME({ pub: true }), PHONE({ pub: true, req: true }), F("title", "Problem", "समस्या", "text", { col: "title", req: true, pub: true, ph: "AC not cooling" }),
      F("detail", "Details", "पूरी बात", "long", { pub: true }), F("priority", "How urgent", "कितनी जल्दी", "select", { opts: [["normal", "Normal", "सामान्य"], ["urgent", "Urgent", "जल्दी"]] }),
      F("staff", "Given to", "किसे दिया", "text"), F("day", "Fix by", "कब तक", "date", { col: "day" }), F("fix", "What was done", "क्या किया गया", "long")] },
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
      F("questions", "Questions (one on each line)", "सवाल (हर line में एक)", "long", { req: true })] },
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
    statuses: [["out", "With customer", "ग्राहक के पास"], ["returned", "Returned", "वापस आया"]],
    fields: [F("title", "What is on rent", "क्या किराये पर है", "text", { col: "title", req: true }), NAME(), PHONE(),
      F("day", "From", "कब से", "date", { col: "day", req: true }), F("until", "Until", "कब तक", "date"), F("rent", "Rent ₹", "किराया ₹", "money", { col: "amount" }),
      F("deposit", "Deposit ₹", "जमा राशि ₹", "money"), F("note", "Note", "नोट", "text")] },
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
  { kind: "table", emoji: "🍽️", group: "customers", en: "Tables & kitchen orders", hi: "Table और kitchen order", oneEn: "table order", oneHi: "table order", print: true,
    noteEn: "For a restaurant, dhaba or café: write what a table ordered, print the kitchen slip (KOT), mark it served, then paid. For the final GST bill use New bill in Bills & accounts.",
    noteHi: "Restaurant, ढाबा या café के लिए: table ने क्या मँगाया लिखें, kitchen slip (KOT) छापें, परोसने पर निशान लगाएँ, फिर पैसा आने पर। पक्के GST बिल के लिए «बिल और हिसाब» में New bill बनाएँ।",
    statuses: [["new", "Ordered", "Order आया"], ["kitchen", "In the kitchen", "Kitchen में"], ["served", "Served", "परोस दिया"], ["paid", "Paid", "पैसा आया"]],
    fields: [F("title", "Table no / name", "Table नंबर / नाम", "text", { col: "title", req: true, ph: "Table 4" }), F("items", "Order (one item on each line)", "Order (हर line में एक चीज़)", "long", { req: true, ph: "2 Paneer butter masala\n4 Butter naan" }),
      F("people", "People", "कितने लोग", "number"), F("waiter", "Waiter", "Waiter", "text"), F("amount", "Amount ₹", "रक़म ₹", "money", { col: "amount" }),
      NAME({ en: "Customer name", hi: "ग्राहक का नाम", req: false }), PHONE(), F("note", "Note for the kitchen", "Kitchen के लिए नोट", "text", { ph: "Less spicy" })] },
  { kind: "staff", emoji: "🪪", group: "team", en: "Staff records", hi: "Staff का record", oneEn: "staff member", oneHi: "staff",
    noteEn: "One record for each person who works for you: work, salary, joining date, address, ID and bank details, and who to call in an emergency.",
    noteHi: "आपके यहाँ काम करने वाले हर व्यक्ति का एक record: काम, तनख़्वाह, कब से, पता, ID और bank की जानकारी, और मुसीबत में किसे फ़ोन करें।",
    statuses: [["working", "Working", "काम पर"], ["left", "Left", "छोड़ गए"]],
    fields: [NAME(), PHONE(), F("title", "Work / post", "काम / पद", "text", { col: "title", ph: "Sales, tailor, driver" }), F("salary", "Monthly salary ₹", "महीने की तनख़्वाह ₹", "money", { col: "amount" }),
      F("day", "Joined on", "कब से काम पर", "date", { col: "day" }), F("address", "Address", "पता", "long"), F("idno", "ID (Aadhaar / PAN) number", "ID (Aadhaar / PAN) नंबर", "text"),
      F("bank", "Bank account / UPI", "Bank खाता / UPI", "text"), F("sos", "Emergency contact", "मुसीबत में किसे फ़ोन करें", "text"), F("paper", "Papers (link)", "काग़ज़ (लिंक)", "link"), F("note", "Note", "नोट", "long")] },
  { kind: "timesheet", emoji: "⏱️", group: "team", en: "Work hours", hi: "काम के घंटे", oneEn: "entry", oneHi: "entry",
    noteEn: "Hours each person gave to each job or customer, day by day — to pay by the hour or to bill a customer for the time.",
    noteHi: "किस व्यक्ति ने किस काम या ग्राहक को रोज़ कितने घंटे दिए — घंटे के हिसाब से पैसा देने या ग्राहक से समय का बिल लेने के लिए।",
    statuses: [["open", "Not billed", "बिल नहीं बना"], ["billed", "Billed / paid", "बिल बन गया / दे दिया"]],
    fields: [NAME({ en: "Staff name", hi: "Staff का नाम" }), F("day", "Date", "तारीख़", "date", { col: "day", req: true }), F("title", "Job / customer", "काम / ग्राहक", "text", { col: "title", req: true }),
      F("hours", "Hours", "घंटे", "number", { req: true }), F("rate", "Rate per hour ₹", "एक घंटे का rate ₹", "money"), F("note", "What was done", "क्या किया", "long")] },
  { kind: "leave", emoji: "🏖️", group: "team", en: "Leave", hi: "छुट्टी", oneEn: "leave", oneHi: "छुट्टी",
    noteEn: "Who asked for leave, for which days, and whether you said yes. One list, so nobody's leave is forgotten at salary time.",
    noteHi: "किसने छुट्टी माँगी, कौन से दिन, और आपने हाँ कहा या नहीं। एक list, ताकि तनख़्वाह के समय किसी की छुट्टी न भूलें।", statuses: ASK,
    fields: [NAME({ en: "Staff name", hi: "Staff का नाम" }), F("day", "From", "कब से", "date", { col: "day", req: true }), F("until", "Until", "कब तक", "date"),
      F("days", "How many days", "कितने दिन", "number"), F("type", "Type", "किस तरह की", "select", { opts: [["paid", "Paid leave", "तनख़्वाह वाली"], ["unpaid", "Without pay", "बिना तनख़्वाह"], ["sick", "Sick", "बीमारी"]] }),
      F("title", "Reason", "कारण", "text", { col: "title" })] },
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
      F("day", "Paid on", "कब दिया", "date", { col: "day" }), F("mode", "Paid by", "कैसे दिया", "select", { opts: [["cash", "Cash", "Cash"], ["upi", "UPI", "UPI"], ["bank", "Bank", "Bank"]] })] },
  { kind: "job", emoji: "🧑‍💼", group: "team", en: "Hiring", hi: "भर्ती", oneEn: "job opening", oneHi: "नौकरी", child: "candidate",
    noteEn: "Need a new person? Write the job once and share its link; people apply with their name and number, and you mark who you called and who you chose.",
    noteHi: "नया व्यक्ति चाहिए? नौकरी एक बार लिखें, लिंक भेजें; लोग नाम और नंबर से apply करें, और आप निशान लगाएँ किसे call किया, किसे चुना।",
    pubEn: "Apply for this job", pubHi: "इस नौकरी के लिए apply करें", statuses: [["open", "Hiring", "भर्ती चालू"], ["closed", "Filled", "भर गई"]],
    fields: [F("title", "Job", "नौकरी", "text", { col: "title", req: true, ph: "Shop helper" }), F("pay", "Salary", "तनख़्वाह", "text", { show: true, ph: "₹12,000 a month" }),
      F("time", "Timing", "समय", "text", { show: true }), F("detail", "About the work", "काम के बारे में", "long", { show: true })] },
  { kind: "candidate", emoji: "🧑‍💼", group: "team", hidden: true, en: "Applicants", hi: "Applicants", oneEn: "applicant", oneHi: "applicant",
    noteEn: "", noteHi: "", statuses: [["new", "Applied", "Apply किया"], ["called", "Called", "Call किया"], ["chosen", "Chosen", "चुना"], ["no", "Not chosen", "नहीं चुना"]],
    fields: [NAME({ pub: true }), PHONE({ pub: true, req: true }), F("exp", "Experience", "अनुभव", "text", { pub: true }), F("lives", "Where do you live", "कहाँ रहते हैं", "text", { pub: true })] },
  // ── Office ──
  { kind: "task", emoji: "✅", group: "office", en: "Projects & tasks", hi: "Project और काम", oneEn: "task", oneHi: "काम",
    noteEn: "Bigger work broken into small tasks: what, for which project, who does it, by when. Tick it off when done.",
    noteHi: "बड़ा काम छोटे कामों में: क्या, किस project का, कौन करेगा, कब तक। पूरा होने पर निशान लगाएँ।",
    statuses: [["todo", "To do", "करना है"], ["doing", "Being done", "चल रहा है"], ["done", "Done", "पूरा"]],
    fields: [F("title", "Task", "काम", "text", { col: "title", req: true }), F("project", "Project", "Project", "text"), F("person", "Who does it", "कौन करेगा", "text", { col: "person" }),
      F("day", "By when", "कब तक", "date", { col: "day" }), F("detail", "Details", "पूरी बात", "long")] },
  { kind: "approval", emoji: "👍", group: "office", en: "Approvals", hi: "मंज़ूरी", oneEn: "request", oneHi: "माँग",
    noteEn: "What your staff asks you to allow — a purchase, a discount, an advance: who asked, how much, and your yes or no, kept on record.",
    noteHi: "Staff आपसे जो मंज़ूरी माँगता है — ख़रीद, छूट, advance: किसने माँगा, कितना, और आपकी हाँ या ना, record में।", statuses: ASK,
    fields: [F("title", "What is asked", "क्या माँगा", "text", { col: "title", req: true }), NAME({ en: "Asked by", hi: "किसने माँगा" }), F("amount", "Amount ₹", "रक़म ₹", "money", { col: "amount" }),
      F("day", "Needed by", "कब तक चाहिए", "date", { col: "day" }), F("detail", "Why", "क्यों", "long"), F("reply", "Your reply", "आपका जवाब", "text")] },
  { kind: "note", emoji: "📒", group: "office", en: "Notes & how-to", hi: "Notes और तरीक़े", oneEn: "note", oneHi: "note",
    noteEn: "Your business's own notebook: how a job is done, supplier rates, rules for staff — written once, found by search.",
    noteHi: "आपके business की अपनी diary: कोई काम कैसे होता है, supplier के rate, staff के नियम — एक बार लिखें, search से मिल जाए।", statuses: [["kept", "Saved", "रखा है"]],
    fields: [F("title", "Heading", "शीर्षक", "text", { col: "title", req: true }), F("tag", "Topic", "विषय", "text"), F("detail", "The note", "Note", "long", { req: true })] },
  { kind: "doc", emoji: "📁", group: "office", en: "Documents", hi: "काग़ज़ात", oneEn: "document", oneHi: "काग़ज़",
    noteEn: "A list of your important papers — licence, rent agreement, insurance, GST certificate — with the link where each is kept (Google Drive) and its expiry date.",
    noteHi: "ज़रूरी काग़ज़ों की list — licence, किरायानामा, बीमा, GST certificate — हर एक का लिंक जहाँ वो रखा है (Google Drive) और ख़त्म होने की तारीख़।", statuses: [["ok", "Valid", "चालू"], ["renew", "To renew", "नया कराना है"]],
    fields: [F("title", "Document", "काग़ज़", "text", { col: "title", req: true }), F("link", "Link (Google Drive…)", "लिंक (Google Drive…)", "link"), F("tag", "Type", "किस तरह का", "text"),
      F("day", "Valid until", "कब तक चालू", "date", { col: "day" }), F("detail", "Note", "नोट", "text")] },
];
export const BIZ: Record<string, BizApp> = Object.fromEntries(BIZ_APPS.map((a) => [a.kind, a]));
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

/** What was typed (every value a string, money in rupees) → the record to keep, or what is wrong in plain words.
 *  pub: a customer's form — only the fields marked `pub` are read, and the status is the tool's first one. */
export function cleanRecord(app: BizApp, v: unknown, opts: { pub?: boolean } = {}): { ok: true; rec: BizInput } | { ok: false; error: string } {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const rec: BizInput = { title: "", person: "", phone: "", amount_paise: 0, day: null, status: app.statuses[0][0], data: {} };
  for (const f of app.fields) {
    if (opts.pub && !f.pub) continue;
    const raw = String(x[f.key] ?? "").trim();
    if (!raw) { if (f.req) return { ok: false, error: `Fill "${f.en}".` }; continue; }
    let val: string | number;
    if (f.type === "phone") { val = bizPhone(raw); if (!val) return { ok: false, error: "Type a 10-digit mobile number." }; }
    else if (f.type === "money") { const n = Math.round(Number(raw.replace(/[₹,\s]/g, "")) * 100); if (!Number.isFinite(n) || n < 0 || n > 1e12) return { ok: false, error: `"${f.en}" is not an amount.` }; val = n; }
    else if (f.type === "number") { const n = Math.round(Number(raw)); if (!Number.isFinite(n) || n < 0 || n > 1e6) return { ok: false, error: `"${f.en}" is not a number.` }; val = n; }
    else if (f.type === "date") { if (!isDay(raw)) return { ok: false, error: `"${f.en}" is not a date.` }; val = raw; }
    else if (f.type === "select") { if (!f.opts?.some((o) => o[0] === raw)) continue; val = raw; }
    else if (f.type === "link") { if (!/^https?:\/\/\S+$/i.test(raw)) return { ok: false, error: `"${f.en}" must start with https://` }; val = raw.slice(0, 500); }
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
  if (!rec.title && !rec.person) return { ok: false, error: "Fill the first box." };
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
/** A salary slip's amount to pay: salary + allowance + overtime − cut − advance (paise). */
export function salaryNet(data: Record<string, string | number>): number {
  const n = (k: string) => Number(data?.[k]) || 0;
  return Math.max(0, n("basic") + n("allow") + n("overtime") - n("cut") - n("advance"));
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
