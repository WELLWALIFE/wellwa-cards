// Sales guide in English (owner, 18 Dec 2026): the English twin of every word in sales-guide.ts, and sgGuide(lang) which
// gives the whole guide in one language. Ids (trade ids, step numbers) are the same in both. Prices are NOT typed here —
// they come from SG_PLANS (sales-guide.ts) and single-services.ts, the same as the Hindi guide.
import { SINGLE_SERVICES, SERVICE_KEYS, SERVICES_TOTAL_PAISE } from "@/lib/single-services";
import {
  SG_PLANS, SG_STEPS, SG_TRADES, SG_NEEDS, SG_OBJECTIONS, SG_MESSAGES, SG_DONTS, SG_DOS, SG_AFTER, sgPrices, sgGrowthLine,
  type SgStep, type SgTrade, type SgNeed, type SgObjection, type SgMessage,
} from "@/lib/sales-guide";

export type SgLang = "en" | "hi";

const rs = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
/** "₹2,999" → 2999, so figures said aloud (per day, the Premium difference) follow the plan prices. */
const num = (price: string) => Number(price.replace(/[^\d]/g, ""));
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

const PER_EN = { standard: "year", premium: "year", growth: "month" } as const;

const STD = SG_PLANS.standard.price;
const PREM = SG_PLANS.premium.price;
const GROWTH = SG_PLANS.growth.price;
const stdPerDay = inr(num(STD) / 365);
const growthPerDay = inr(num(GROWTH) / 30);
const premDiff = inr(num(PREM) - num(STD));

export const SG_STEPS_EN: SgStep[] = [
  {
    n: 1, title: "Before you go", time: "5 min", goal: "Don't go empty-handed. Carry a report on their business.",
    say: [],
    tips: [
      "First log in to your Shubhora account, then run the free check of their business at shubhora.com/google-check. When you are logged in, \"checking for a customer\" stays ticked on its own; if not, tick it yourself and enter your name and number.",
      "Note 2 weak points from the report (for example: few photos, reviews not answered, no website).",
      "Keep a ready website of a similar business open on your phone (find it at shubhora.com/in by city and business).",
      "Keep your own Shubhora card and website ready. What you use yourself is the best sample.",
      "Keep your join link ready: shubhora.com/join/your-username. If you are a franchise: shubhora.com/start?f=your-code (shown in Admin → Dashboard).",
      "Phone charged, internet on.",
    ],
  },
  {
    n: 2, title: "Opening", time: "1 min", goal: "Come across as a helper, not a seller.",
    say: [
      "Namaste ji, I am from Shubhora. I did a free Google check of your shop. Can I show you in 2 minutes?",
      "You don't have to buy anything. Just see how customers find you online.",
    ],
    tips: [
      "Show the report by putting the phone in their hand.",
      "After showing it, tap \"Send to customer\" on the same page and enter the customer's name and WhatsApp number. The report PDF, your join link and your number go from your own WhatsApp, and the customer becomes a lead in your CRM.",
      "If a customer is standing at the counter, wait. Let them finish their work first.",
    ],
  },
  {
    n: 3, title: "Ask 4 questions, then listen quietly", time: "3 min", goal: "Find their one biggest pain.",
    say: [
      "Where do most of your new customers come from?",
      "Who replies to the enquiries on WhatsApp? Do some get missed at night or when the shop is busy?",
      "What do you do now to bring old customers back?",
      "Who handles posters, Facebook and Instagram? How much money and time goes into it every month?",
    ],
    tips: ["Don't speak while they are answering.", "Whatever they say twice is their pain. Talk only about that from here on."],
  },
  {
    n: 4, title: "Show, don't tell", time: "5 min", goal: "One pain, one solution, right there on the phone.",
    say: [
      "You said that … (their pain, in their own words). Look, this is how it happens on its own.",
      "It will run from your own number, in your own name.",
    ],
    tips: [
      "Show 3 things at most. Reading out the full list tires the customer.",
      "What to show for their business is in the \"By business\" section.",
      "Open today's poster in your account and show it: name, photo and number are added on their own. Say: \"Yours will be made like this every day.\"",
    ],
  },
  {
    n: 5, title: "Tell the price", time: "2 min", goal: "Link the price to a daily cost and to what they spend now.",
    say: [
      `Website and digital card: ${STD} a year, that is about ${stdPerDay} a day. GST included.`,
      `Daily posters, AI replies on WhatsApp, CRM, Google, all together in the Growth Plan for ${GROWTH} a month, that is ${growthPerDay} a day. Far less than keeping a boy for it.`,
      "There is no lock-in. Stop whenever you want, your website and card will keep running.",
    ],
    tips: ["Say the price and stay quiet. Let the customer speak first.", "Don't give a discount on your own. Only a running company offer."],
  },
  {
    n: 6, title: "Close the deal", time: "2 min", goal: "One small step today itself.",
    say: [
      "Shall we start? Let's make your account on your phone right now and fill the questions in 5 minutes. Your website and card will be ready 24 to 48 hours after payment.",
      "Would you like to start with the Standard website or Premium? Premium comes with the first month of the Growth Plan free.",
      "Please make the payment yourself, from your phone, inside the app.",
    ],
    tips: [
      "Keep this order: (1) The customer opens your link on their phone (\"Start here\" in the report message). (2) Makes an account with their mobile number. (3) Fill the app's simple questions together; the Google details come filled in. (4) Picks Standard or Premium. (5) Pays in the app themselves.",
      "If the account is not made from your link, the customer will not be linked to you.",
      "The customer takes the Growth Plan or a single service from \"My plan\" in the app. For a different amount or an advance, make a link for that customer in Admin → Payment links (admin / franchise login).",
      "Payment only in the app or through a company link. Never cash, never into your own account.",
      "Never ask for the customer's password or OTP, and never enter it yourself.",
      "On \"I'll think and tell you\": fix the date and time of the next talk right there.",
    ],
  },
  {
    n: 7, title: "After the visit", time: "Same day", goal: "Don't let the customer forget.",
    say: [],
    tips: [
      "Send a thank-you on WhatsApp the same day (ready in \"Messages\"). The report has already gone through \"Send to customer\".",
      "Call after 2 days: the reminder comes on its own in \"Today\" in your CRM. Remind one last time after 7 days, not more.",
      "For whoever buys, finish their first 2 days of setup (see \"After the sale\").",
    ],
  },
];

export const SG_TRADES_EN: SgTrade[] = [
  { id: "shop", name: "Kirana / general store", emoji: "🛒",
    pain: ["Customers go to the next shop or online", "No way to tell people about offers", "Hard to remember credit (udhaar) and old customers"],
    show: ["A daily poster on WhatsApp Status", "Orders on WhatsApp from the catalogue", "Festival wishes and offers to old customers"],
    plan: "Website Standard + daily posters (single service) or Growth Plan",
    line: "Your customers look at Status every day. What if your shop's offer showed there every day?" },
  { id: "jewel", name: "Jeweller / gold shop", emoji: "💍",
    pain: ["The daily rate doesn't reach customers", "Bills, old gold, girvi and karigar accounts on paper", "Scheme instalments need reminders"],
    show: ["Today's rate poster in one tap", "Jewellery software: bills, old gold, girvi, karigar, schemes", "A showroom-style website"],
    plan: "Website Premium + Jewellery software (price from the company)",
    line: "What if today's gold rate poster, with your name, was made in one tap and put on your Status?" },
  { id: "mobile", name: "Mobile / accessory shop", emoji: "📱",
    pain: ["IMEI and stock records get mixed up", "Repair phones and the day's cash-UPI kept in a notebook", "No way to promote new models"],
    show: ["Mobile shop software: bills, stock, IMEI", "Repair job cards and the day's account: cash, UPI, profit, credit", "Posters and reels for new phones"],
    plan: "Website Premium + Mobile shop software (price from the company)",
    line: "If a sold or wrong IMEI can't go into a bill and stock goes down on its own, how much confusion would that save?" },
  { id: "tailor", name: "Tailor / boutique / saree", emoji: "🧵",
    pain: ["The measurement notebook gets lost", "No idea which cloth is with which karigar", "Fights over the delivery date"],
    show: ["Orders · Silai: measurements saved, no need to take them again", "Cutting → stitching → ready, each step with the right person", "WhatsApp to the customer as soon as it's ready"],
    plan: "Website Premium + Orders · Silai (price from the company)",
    line: "Take a customer's measurements once and they are saved for ever. Next time they only bring the cloth." },
  { id: "clinic", name: "Clinic / doctor / lab", emoji: "🩺",
    pain: ["Staff stay busy with appointments on the phone", "Patients don't come on time", "Few reviews on Google"],
    show: ["Booking from the website, free slots shown on their own", "Reminder to the patient a day before and 2 hours before", "Replies to reviews and asking for new reviews"],
    plan: "Website Premium + Growth Plan",
    line: "What if a patient could book at 11 at night and you got the list in the morning?" },
  { id: "coaching", name: "Coaching / school / institute", emoji: "🎓",
    pain: ["Admission enquiries come but there is no follow-up", "Results and batches are not promoted enough", "Parents ask the same questions again and again"],
    show: ["CRM: every enquiry and its follow-up", "WhatsApp AI: answers on fees, batches and timings, day and night", "Posters for results and new batches"],
    plan: "Website Standard / Premium + Growth Plan",
    line: "Of all the enquiries in admission season, how many get a second call?" },
  { id: "salon", name: "Salon / parlour / gym", emoji: "💇",
    pain: ["Chairs empty in slow hours, customers leave in rush hours", "Old customers don't come back", "No way to tell people about offers"],
    show: ["Booking and reminders", "Offer messages to old customers", "Daily posters and reels"],
    plan: "Website Standard + Growth Plan",
    line: "What if a customer who hasn't come in 2 months got an offer message in one tap?" },
  { id: "food", name: "Restaurant / sweets / bakery", emoji: "🍽️",
    pain: ["Online apps take a big commission", "The menu has to be sent again and again", "Festival orders are hard to manage"],
    show: ["Menu on your own website, orders straight to your WhatsApp", "A poster for today's special", "Photos and review replies on Google"],
    plan: "Website Standard + Growth Plan",
    line: "Your own menu link, orders straight to your WhatsApp, and no commission in between." },
  { id: "showroom", name: "Showroom / dealer (bike, EV, electronics)", emoji: "🏍️",
    pain: ["Enquiries come, the salesman doesn't follow up", "Your showroom doesn't show on the company website", "The same questions on EMI and test rides"],
    show: ["Showroom website: models, colours, EMI, test ride booking", "CRM: which salesman has each lead, and what happened", "WhatsApp AI: answers on price and EMI"],
    plan: "Website Premium + Growth Plan",
    line: "Of the people who asked the price and left last month, how many got a second call?" },
  { id: "service", name: "Service / repair / RO / AC", emoji: "🔧",
    pain: ["Complaints come on the phone and get forgotten", "AMC and service dates are not remembered", "No idea where the technician is or whether the job is done"],
    show: ["Every customer in the CRM, with a reminder for the next service", "AI Manager: jobs to technicians on WhatsApp, a report in the evening", "Google profile: photos, posts and review replies"],
    plan: "Website Standard + Growth Plan; with a team, AI Manager (price from the company)",
    line: "What if you got a reminder on its own for the customer whose service is due in 6 months?" },
  { id: "factory", name: "Factory / wholesale / distributor", emoji: "🏭",
    pain: ["You have to ask the team every day whether the work is done", "Attendance, credit and stock in separate notebooks", "The owner is stuck in every small thing"],
    show: ["AI Manager: work to the team on WhatsApp, one report in the evening", "Attendance, salary, credit and stock in one place", "A catalogue website for dealers"],
    plan: "AI Manager (price from the company) + Website Standard",
    line: "What if one WhatsApp in the evening told you who did what today and what is left?" },
  { id: "property", name: "Property / insurance / agent", emoji: "🏠",
    pain: ["Lots of leads, no one remembers them", "The same details have to be sent to every customer again and again", "No card or website to build a name"],
    show: ["Digital card: one link and a QR", "CRM: leads, follow-ups, next date", "A daily poster with your name and photo"],
    plan: "Website Standard + CRM (single service) or Growth Plan",
    line: "Your visiting card as one link that never runs out and brings leads straight to you." },
];

export const SG_NEEDS_EN: SgNeed[] = [
  { says: "Fewer customers are coming", show: "The Google check report, then the Google profile and daily posters", plan: "Growth Plan" },
  { says: "WhatsApp replies get missed", show: "WhatsApp AI: ask it one question in front of them and show the reply", plan: "WhatsApp AI or Growth Plan" },
  { says: "No time to make posters", show: "Today's poster in your own account", plan: "Daily posters or Growth Plan" },
  { says: "Follow-up doesn't happen", show: "The CRM's \"Today\" page", plan: "CRM or Growth Plan" },
  { says: "No website / the website is old", show: "A ready website of a similar business (shubhora.com/in)", plan: "Website Standard / Premium" },
  { says: "Few reviews", show: "Review replies and the link to ask for reviews", plan: "Google reviews or Growth Plan" },
  { says: "Managing the team is hard", show: "The AI Manager's evening report", plan: "AI Manager (price from the company)" },
  { says: "Bills and stock are on paper", show: "The software for their business (jeweller, mobile, tailor)", plan: "Premium + business software" },
];

function sgPricesEn(): { name: string; price: string; note: string }[] {
  return [
    { name: SG_PLANS.standard.name, price: `${STD} / ${PER_EN.standard}`, note: "Dynamic website (up to 5 pages) + digital card, 12 designs, catalogue and WhatsApp orders, basic SEO. Ready 24 to 48 hours after payment." },
    { name: SG_PLANS.premium.name, price: `${PREM} / ${PER_EN.premium}`, note: "Everything in Standard + a page for every product, full SEO, ChatGPT/Gemini search, AI chat on the website, works like an app on the phone. First month of the Growth Plan free." },
    { name: SG_PLANS.growth.name, price: `${GROWTH} / ${PER_EN.growth}`, note: "Daily posters, Facebook/Instagram auto-post, WhatsApp AI 24×7, CRM, Google, broadcast, monthly report. Needs a website plan." },
    ...SERVICE_KEYS.map((k) => ({ name: `Single service: ${SINGLE_SERVICES[k].en}`, price: `${rs(SINGLE_SERVICES[k].paise)} / month`, note: SINGLE_SERVICES[k].what[0] })),
    { name: "Business software (jeweller · mobile shop · tailor)", price: "Ask the company", note: "With Premium, switched on separately for that business." },
    { name: "AI Manager (team on WhatsApp)", price: "Ask the company", note: "The price is not fixed yet. Don't quote any price on your own." },
    { name: "Custom Solutions", price: "As per need", note: "Their own software, app or automation. First write down the need and send it to the company." },
  ];
}

const sgGrowthLineEn = () =>
  `Taken one by one, the four services cost ${rs(SERVICES_TOTAL_PAISE)} a month. The Growth Plan gives all of that plus broadcast and reports, for ${GROWTH}.`;

export const SG_OBJECTIONS_EN: SgObjection[] = [
  { q: "It's expensive.", a: `I understand. Compare it with the time, or the boy's salary, that goes into posters, Facebook and WhatsApp replies now. The Growth Plan is ${growthPerDay} a day. If you like, start with just the website, ${STD} a year.` },
  { q: "I'll think and tell you.", a: "Of course. Just tell me what you want to think about: the price, whether it will work, or asking at home? (Answer whatever they say, and fix the date of the next talk.)" },
  { q: "I already have a website.", a: "Very good. Can you change photos and prices in it yourself from your phone? Does it bring orders and leads on WhatsApp? If your website is fine, keep it. Let's talk about the rest: posters, WhatsApp, CRM." },
  { q: "My nephew / my son does Facebook-Instagram.", a: "That's good. Does he do it every day, or when he remembers? Here the daily poster is made and posted on its own, and his time can go into the shop's work." },
  { q: "My customers are not online.", a: "Everyone has WhatsApp. Most of our work is on WhatsApp itself: Status, replies, reminders." },
  { q: "Give me a guarantee of results.", a: "I won't lie: no one can say how many more customers will come. The guarantee is that the work will happen every day: posters, replies, follow-up. And there is no lock-in, if it doesn't work for you, stop it." },
  { q: "I paid a company before, nothing happened.", a: "That's why I am showing you first, not selling. Your website will be in front of you 24 to 48 hours after payment, and every month a report on your WhatsApp will show what work was done." },
  { q: "I won't know how to use it.", a: "If you can use WhatsApp, you can use this. I will sit with you for the first setup, and changes can also be made just by speaking." },
  { q: "What if the AI gives a wrong reply on WhatsApp?", a: "The AI replies from the details and prices you give it. You can reply yourself whenever you want, and you can also switch the AI off." },
  { q: "Will you give a discount?", a: "The price is the same for everyone and GST is included. If the company has an offer running, you will get that. I can't change the price on my own." },
  { q: "It's not the season now, later.", a: "Those who start before the season gain in the season, because reaching Google and customers takes time. Get the website made now, and the Growth Plan one month before the season." },
];

/** Follow-up messages. [Name], [Business], [Your name], [link] are filled by the sales person. */
export const SG_MESSAGES_EN: SgMessage[] = [
  { when: "After the visit, same day", text: "Namaste [Name] ji 🙏\nThank you for your time today. I have sent the Google report of [Business] above; it also has the link to get started.\nIf you have any question, tell me on this number.\n— [Your name], Shubhora" },
  { when: "After 2 days", text: "Namaste [Name] ji,\nSending you a sample website of a business like yours: [link]\nYours can be ready like this in 24 to 48 hours. When can we talk?\n— [Your name], Shubhora" },
  { when: "After 7 days (last time)", text: "Namaste [Name] ji,\nThis is my last reminder, I won't disturb you after this. Whenever you want to start, just send a \"Yes\" on this number.\n— [Your name], Shubhora" },
  { when: "When sending the payment link", text: "[Name] ji, this is Shubhora's payment link: [link]\nPlease pay yourself from your phone. Your work starts as soon as the payment is done." },
  { when: "When the website is ready", text: "Namaste [Name] ji,\nYour website is ready: [link]\nPlease have a look and tell me. If anything needs changing, we will do it today.\n— [Your name], Shubhora" },
];

export const SG_DONTS_EN: string[] = [
  "No promises like \"We'll make you number 1 on Google\" or \"This many customers for sure\".",
  "Not even a word about fake reviews, fake leads or fake followers.",
  "Don't ask for the customer's password, OTP or card number, and never enter them yourself.",
  "No cash and no money into your own account. Only through the company's payment link.",
  "No discount, free month or new price on your own.",
  "Don't say \"it can be done\" for a feature that isn't built. Say: \"I'll check with the company and tell you.\"",
  "Don't speak badly of other companies. Only show your own work.",
  "If the customer says no, stop messaging after the third time.",
];

export const SG_DOS_EN: string[] = [
  "Listen first, then speak. In 15 minutes, let the customer speak for 5.",
  "One pain and one solution per visit.",
  "Put the phone in the customer's hand so they try it themselves.",
  "After every visit, fix the next step and a date.",
  "Write every visit in the CRM: who, what they said, next date.",
];

export const SG_AFTER_EN: string[] = [
  "The account is made from your link, on their own mobile number; they keep the password themselves.",
  "Fill the website questions together: name, photos, products, prices, timings.",
  "With the Growth Plan, connect WhatsApp (Connections → WhatsApp, scan the QR from their phone).",
  "Connect Facebook, Instagram and the Google profile. They log in themselves.",
  "Make the first poster in front of them and get it put on their Status.",
  "As soon as the website is ready (24 to 48 hours), send the link and get them to make one change themselves.",
  "On the 7th day ask: is anything stuck? This is the customer who sends you others.",
];

export type SgGuide = {
  plans: Record<keyof typeof SG_PLANS, { name: string; price: string; per: string }>;
  steps: SgStep[];
  trades: SgTrade[];
  needs: SgNeed[];
  objections: SgObjection[];
  messages: SgMessage[];
  dos: string[];
  donts: string[];
  after: string[];
  prices: { name: string; price: string; note: string }[];
  growthLine: string;
  /** Lines for "When telling the price" — they use the plan prices too. */
  priceSay: string[];
  priceTips: string[];
};

/** The whole guide in one language. */
export function sgGuide(lang: SgLang): SgGuide {
  if (lang === "hi") {
    return {
      plans: SG_PLANS, steps: SG_STEPS, trades: SG_TRADES, needs: SG_NEEDS, objections: SG_OBJECTIONS, messages: SG_MESSAGES,
      dos: SG_DOS, donts: SG_DONTS, after: SG_AFTER, prices: sgPrices(), growthLine: sgGrowthLine(),
      priceSay: [sgGrowthLine(), `Standard से Premium कभी भी, सिर्फ़ ${premDiff} का फ़र्क़ देकर।`],
      priceTips: [
        `${PREM} साल का दाम है। इसे महीने का दाम कभी न बोलें।`,
        "AI video और AI फ़ोटो credit पर चलते हैं (1 credit = ₹10)। बाकी सब plan में शामिल है।",
        "जिस दाम पर “कंपनी से पूछें” लिखा है, वह अपनी तरफ़ से न बताएँ।",
      ],
    };
  }
  return {
    plans: {
      standard: { ...SG_PLANS.standard, per: PER_EN.standard },
      premium: { ...SG_PLANS.premium, per: PER_EN.premium },
      growth: { ...SG_PLANS.growth, per: PER_EN.growth },
    },
    steps: SG_STEPS_EN, trades: SG_TRADES_EN, needs: SG_NEEDS_EN, objections: SG_OBJECTIONS_EN, messages: SG_MESSAGES_EN,
    dos: SG_DOS_EN, donts: SG_DONTS_EN, after: SG_AFTER_EN, prices: sgPricesEn(), growthLine: sgGrowthLineEn(),
    priceSay: [sgGrowthLineEn(), `Standard to Premium any time, by paying just the ${premDiff} difference.`],
    priceTips: [
      `${PREM} is the price for a year. Never say it as a monthly price.`,
      "AI videos and AI photos run on credits (1 credit = ₹10). Everything else is included in the plan.",
      "Where a price says “Ask the company”, don't quote it on your own.",
    ],
  };
}
