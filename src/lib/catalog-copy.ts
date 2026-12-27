// Step 3 of the profile in the trade's own words (owner's call, 2 Oct 2026: "school ki site ke liye product ka
// kya kaam? category me kya-kya required hai wo poochhna chahiye"). A school lists classes and fees, a
// restaurant its menu, a clinic its treatments, an electrician its services — the same product rows feed the
// card, the website and the posters, so only the WORDS and the fields asked change here. Which word a trade
// uses comes from its site recipe (site-recipes.ts), so the form and the website always agree.
//
// Isomorphic: no 'use client', no 'server-only'.
import { recipeFor, tradeDataFor, type CatalogWord } from "@/lib/site-recipes";
import { categoryOf } from "@/lib/poster-categories";

export type CatalogCopy = {
  word: CatalogWord;
  /** Step title / tab label — "Classes & courses", "Menu", "Services". */
  title: string; titleHi: string;
  /** Short word for the step pill — "Courses". */
  short: string; shortHi: string;
  /** The "+ Add" button. */
  add: string; addHi: string;
  /** One item, lower case — "a class", "a dish". */
  one: string; oneHi: string;
  /** Name field placeholder. */
  name: string; nameHi: string;
  /** Price field label and example. */
  price: string; priceHi: string; priceEg: string; priceEgHi: string;
  /** Shops have an MRP and a brand; a school, a clinic or an electrician do not. */
  mrp: boolean; brand: boolean;
  /** Benefit lines placeholder. */
  lines: string; linesHi: string;
  /** The guide line on top of the step. */
  guide: string; guideHi: string;
  /** Empty state. */
  empty: string; emptyHi: string;
  /** The "What makes you special?" question, in the trade's words — "What makes your school special?". */
  specialQ: string; specialQHi: string;
  /** "What makes you special?" chips — true of a good business of this kind. */
  special: string[];
  /** The "Who buys from you?" question, in the trade's words — "Who studies with you?", "Who are your patients?". */
  customersQ: string; customersQHi: string;
  /** "Who buys from you?" chips. */
  customers: string[];
  /** The "your work in your words" question. */
  work: string; workHi: string; workEg: string; workEgHi: string;
  /** Short examples for the set-up's "About", the offer line and the "in your own words" special line. */
  aboutEg: string; aboutEgHi: string;
  offerEg: string; offerEgHi: string;
  specialEg: string; specialEgHi: string;
};

const PRODUCTS: CatalogCopy = {
  word: "products",
  title: "My products", titleHi: "मेरे प्रोडक्ट", short: "Products", shortHi: "Products", add: "Add product", addHi: "प्रोडक्ट जोड़ें", one: "a product", oneHi: "एक product",
  name: "Product name", nameHi: "प्रोडक्ट का नाम",
  price: "Offer price ₹", priceHi: "ऑफ़र दाम ₹", priceEg: "e.g. 900 per kg", priceEgHi: "जैसे 900 per kg",
  mrp: true, brand: true,
  lines: "Good points or offers (one per line, a different one each day)", linesHi: "खूबियाँ या ऑफ़र (हर लाइन अलग दिन के लिए)",
  guide: "Add a clear photo, name and price. It shows on your V-Card, website and daily posters.", guideHi: "साफ़ फ़ोटो, नाम और ₹ दाम डालें। यही आपके V-Card, website और रोज़ के poster पर दिखेगा।",
  empty: "No products yet. Add your first one — it shows on your V-Card, website and posters.", emptyHi: "अभी कोई product नहीं है। पहला जोड़ें — यह आपके V-Card, website और poster पर दिखेगा।",
  specialQ: "What makes you special?", specialQHi: "आपकी खास बात क्या है?",
  special: ["💰 Fair prices", "⭐ Best quality", "🚚 Fast delivery", "🧑‍🔧 Expert team", "✂️ Custom orders", "🤝 Trusted by many customers"],
  customersQ: "Who buys from you?", customersQHi: "आपसे कौन खरीदता है?",
  customers: ["👪 Families", "🏪 Shops", "🏢 Offices", "🎓 Students", "👵 Senior citizens", "🙋 Everyone"],
  work: "What do you sell, or what work do you do?", workHi: "आप क्या बेचते हैं, या क्या काम करते हैं?",
  workEg: "e.g. We make fresh sweets and namkeen every day, and take orders for weddings and parties.", workEgHi: "जैसे हम रोज़ ताज़ी मिठाई और नमकीन बनाते हैं, और शादी-party के order भी लेते हैं।",
  aboutEg: "sweets and namkeen, home delivery", aboutEgHi: "मिठाई और नमकीन, home delivery",
  offerEg: "Free delivery above ₹500", offerEgHi: "₹500 से ऊपर free delivery",
  specialEg: "pure desi ghee only", specialEgHi: "सिर्फ़ शुद्ध देसी घी",
};

const BY_WORD: Record<CatalogWord, CatalogCopy> = {
  products: PRODUCTS,
  menu: {
    ...PRODUCTS, word: "menu",
    aboutEg: "North Indian thali, family seating, home delivery", aboutEgHi: "नॉर्थ इंडियन थाली, family seating, home delivery", offerEg: "20% off on family dinner this month", offerEgHi: "इस महीने family dinner पर 20% off", specialEg: "everything cooked fresh in pure ghee", specialEgHi: "सब कुछ ताज़ा, शुद्ध घी में",
    specialQ: "What makes your food special?", specialQHi: "आपके खाने की खास बात क्या है?", customersQ: "Who eats with you?", customersQHi: "आपके यहाँ कौन खाता है?",
    title: "My menu", titleHi: "मेरा मेन्यू", short: "Menu", shortHi: "मेन्यू", add: "Add dish", addHi: "डिश जोड़ें", one: "a dish", oneHi: "एक डिश",
    name: "Dish / item name — e.g. Paneer Butter Masala, Thali, Chai", nameHi: "डिश का नाम — जैसे पनीर बटर मसाला, थाली, चाय",
    price: "Price ₹", priceHi: "दाम ₹", priceEg: "e.g. 180 per plate", priceEgHi: "जैसे 180 per plate",
    mrp: false, brand: false,
    lines: "What is special about it (one line each) — e.g. made in pure ghee", linesHi: "इसकी खास बात (हर लाइन अलग) — जैसे शुद्ध घी में बना",
    guide: "Add your popular dishes with a photo and price. They go on your card, website and daily posters.", guideHi: "अपनी popular डिश फ़ोटो और दाम के साथ डालें। यही card, website और रोज़ के poster पर जाएँगी।",
    empty: "No dishes yet. Add your popular ones — they show on your card, website and posters.", emptyHi: "अभी कोई डिश नहीं है। popular डिश जोड़ें — यही card, website और poster पर दिखेंगी।",
    special: ["🍽️ Fresh & hygienic", "🌿 Pure veg", "🏠 Home delivery", "👨‍🍳 Experienced cooks", "💰 Fair prices", "🎉 Party & bulk orders"],
    work: "What do you serve, and for whom?", workHi: "आप क्या खिलाते हैं, और किसके लिए?",
    workEg: "e.g. North Indian food and thalis, family seating, home delivery and party orders.", workEgHi: "जैसे नॉर्थ इंडियन खाना और थाली, family seating, home delivery और party order।",
  },
  services: {
    ...PRODUCTS, word: "services",
    aboutEg: "AC repair and wiring, same-day visit in Delhi", aboutEgHi: "AC repair और wiring, Delhi में same-day visit", offerEg: "10% off on your first service", offerEgHi: "पहली service पर 10% off", specialEg: "same-day visit, fixed rates told first", specialEgHi: "same-day visit, दाम पहले बताते हैं",
    specialQ: "What makes your service special?", specialQHi: "आपकी सेवा की खास बात क्या है?", customersQ: "Who are your customers?", customersQHi: "आपके ग्राहक कौन हैं?",
    title: "My services", titleHi: "मेरी सेवाएँ", short: "Services", shortHi: "सेवाएँ", add: "Add service", addHi: "सेवा जोड़ें", one: "a service", oneHi: "एक सेवा",
    name: "Service name — e.g. AC repair, GST filing, Wedding photography", nameHi: "सेवा का नाम — जैसे AC repair, GST filing, Wedding photography",
    price: "Charges ₹ (optional)", priceHi: "चार्ज ₹ (optional)", priceEg: "e.g. 500 per visit, or leave blank", priceEgHi: "जैसे 500 per visit, या खाली छोड़ें",
    mrp: false, brand: false,
    lines: "What the customer gets (one line each) — e.g. same-day service", linesHi: "ग्राहक को क्या मिलता है (हर लाइन अलग) — जैसे same-day service",
    guide: "List the services you do, with a photo of the work where you have one. They show on your card, website and posters.", guideHi: "जो सेवाएँ आप देते हैं वो लिखें, काम की फ़ोटो हो तो डालें। यही card, website और poster पर दिखेंगी।",
    empty: "No services yet. Add the ones you do most — they show on your card, website and posters.", emptyHi: "अभी कोई सेवा नहीं है। जो सबसे ज़्यादा करते हैं वो जोड़ें — card, website और poster पर दिखेंगी।",
    special: ["⏱️ On-time service", "🧑‍🔧 Expert team", "💰 Fair, fixed rates", "🏠 Service at your doorstep", "✅ Guaranteed work", "🤝 Trusted by many customers"],
    work: "What work do you do, and for whom?", workHi: "आप क्या काम करते हैं, और किसके लिए?",
    workEg: "e.g. All electrical work for homes and shops — wiring, fans, AC installation; same-day visits in the city.", workEgHi: "जैसे घर और दुकान का सारा electrical काम — wiring, fan, AC installation; शहर में same-day visit।",
  },
  treatments: {
    ...PRODUCTS, word: "treatments",
    aboutEg: "general physician, evening clinic, lab tests on site", aboutEgHi: "general physician, शाम का clinic, lab test यहीं", offerEg: "Free first consultation this month", offerEgHi: "इस महीने पहली consultation free", specialEg: "painless treatment, same-day appointment", specialEgHi: "दर्द-रहित इलाज, same-day appointment",
    specialQ: "What makes your clinic special?", specialQHi: "आपके clinic की खास बात क्या है?", customersQ: "Who are your patients?", customersQHi: "आपके मरीज़ कौन हैं?",
    title: "My treatments & services", titleHi: "मेरे उपचार और सेवाएँ", short: "Treatments", shortHi: "उपचार", add: "Add treatment", addHi: "उपचार जोड़ें", one: "a treatment", oneHi: "एक उपचार",
    name: "Treatment / service — e.g. Root canal, Full body check-up, Hair spa", nameHi: "उपचार / सेवा — जैसे Root canal, Full body check-up, Hair spa",
    price: "Fee ₹ (optional)", priceHi: "फ़ीस ₹ (optional)", priceEg: "e.g. 300 consultation, or leave blank", priceEgHi: "जैसे 300 consultation, या खाली छोड़ें",
    mrp: false, brand: false,
    lines: "What it covers (one line each) — e.g. painless, single sitting", linesHi: "इसमें क्या शामिल है (हर लाइन अलग) — जैसे दर्द-रहित, एक sitting",
    guide: "List what you treat or offer. Fees are optional. It shows on your card, website and posters.", guideHi: "आप क्या-क्या उपचार / सेवा देते हैं लिखें। फ़ीस optional है। यही card, website और poster पर दिखेगा।",
    empty: "Nothing listed yet. Add your main treatments or services — they show on your card and website.", emptyHi: "अभी कुछ नहीं है। मुख्य उपचार / सेवाएँ जोड़ें — card और website पर दिखेंगी।",
    special: ["🩺 Experienced & qualified", "🧼 Hygienic, modern set-up", "⏰ On-time appointments", "💬 Honest advice", "💰 Fair fees", "🤝 Trusted by families"],
    customers: ["👪 Families", "👶 Children", "👵 Senior citizens", "🧑‍💼 Working people", "👩 Women", "🙋 Everyone"],
    work: "What do you treat or offer, and for whom?", workHi: "आप क्या उपचार / सेवा देते हैं, और किसके लिए?",
    workEg: "e.g. General physician for the whole family — fever, BP, diabetes; evening clinic, lab tests on site.", workEgHi: "जैसे पूरे परिवार के लिए general physician — बुखार, BP, diabetes; शाम का clinic, lab test यहीं।",
  },
  courses: {
    ...PRODUCTS, word: "courses",
    aboutEg: "nursery to class 12, CBSE, smart classes, school bus", aboutEgHi: "नर्सरी से 12वीं, CBSE, smart class, school bus", offerEg: "Admission open — no admission fee this month", offerEgHi: "Admission open — इस महीने admission fee नहीं", specialEg: "small classes, attention to every child", specialEgHi: "छोटी class, हर बच्चे पर ध्यान",
    specialQ: "What makes your institution special?", specialQHi: "आपके संस्थान की खास बात क्या है?", customersQ: "Who studies with you?", customersQHi: "आपके यहाँ कौन पढ़ता है?",
    title: "Classes & courses", titleHi: "कक्षाएँ और कोर्स", short: "Courses", shortHi: "कोर्स", add: "Add class / course", addHi: "कक्षा / कोर्स जोड़ें", one: "a class or course", oneHi: "एक कक्षा / कोर्स",
    name: "Class / course — e.g. Nursery to UKG, Class 1–8, Class 11–12 Science, Spoken English", nameHi: "कक्षा / कोर्स — जैसे Nursery से UKG, कक्षा 1–8, 11–12 Science, Spoken English",
    price: "Fee ₹ (optional)", priceHi: "फ़ीस ₹ (optional)", priceEg: "e.g. 1,500 per month, or leave blank", priceEgHi: "जैसे 1,500 per month, या खाली छोड़ें",
    mrp: false, brand: false,
    lines: "What is included (one line each) — e.g. books & smart class, transport, weekly tests", linesHi: "क्या शामिल है (हर लाइन अलग) — जैसे किताबें और smart class, transport, weekly test",
    guide: "Add the classes or courses you offer, with the fee if you share it. Parents see these on your card and website.", guideHi: "जो कक्षाएँ / कोर्स आप चलाते हैं वो डालें, फ़ीस बताते हों तो वो भी। अभिभावक इन्हें card और website पर देखेंगे।",
    empty: "No classes added yet. Add the classes or courses you offer — they show on your card, website and posters.", emptyHi: "अभी कोई कक्षा नहीं है। जो कक्षाएँ / कोर्स चलाते हैं वो जोड़ें — card, website और poster पर दिखेंगे।",
    special: ["🧑‍🏫 Experienced teachers", "🏫 Safe, clean campus", "💻 Smart classes", "🚌 Transport", "🏅 Good results", "👧 Attention to every child"],
    customers: ["👶 Small children", "🎒 School students", "🎓 College students", "🧑‍💼 Working people", "👪 Parents", "🙋 Everyone"],
    work: "What do you teach, and for whom?", workHi: "आप क्या पढ़ाते हैं, और किसके लिए?",
    workEg: "e.g. English-medium school from nursery to class 12, CBSE board; sports, smart classes and bus on fixed routes.", workEgHi: "जैसे नर्सरी से 12वीं तक English-medium स्कूल, CBSE; खेल, smart class और तय रूट पर bus।",
  },
  projects: {
    ...PRODUCTS, word: "projects",
    aboutEg: "home interiors, modular kitchens, 10 years in Delhi", aboutEgHi: "home interior, modular kitchen, Delhi में 10 साल", offerEg: "Free site visit and quotation", offerEgHi: "Free site visit और quotation", specialEg: "designs to your taste, on-time delivery", specialEgHi: "आपकी पसंद के design, समय पर delivery",
    specialQ: "What makes your work special?", specialQHi: "आपके काम की खास बात क्या है?", customersQ: "Who are your clients?", customersQHi: "आपके client कौन हैं?",
    title: "My work & projects", titleHi: "मेरा काम और प्रोजेक्ट", short: "Work", shortHi: "काम", add: "Add work", addHi: "काम जोड़ें", one: "a project", oneHi: "एक प्रोजेक्ट",
    name: "Project / work — e.g. 3BHK interior, Wedding shoot, Shop front", nameHi: "प्रोजेक्ट / काम — जैसे 3BHK interior, Wedding shoot, Shop front",
    price: "Starting price ₹ (optional)", priceHi: "शुरुआती दाम ₹ (optional)", priceEg: "e.g. 25,000 onwards, or leave blank", priceEgHi: "जैसे 25,000 से, या खाली छोड़ें",
    mrp: false, brand: false,
    lines: "What was done / what is included (one line each)", linesHi: "क्या किया / क्या शामिल है (हर लाइन अलग)",
    guide: "Add photos of your best work with a name. Customers judge you by these on your card and website.", guideHi: "अपने सबसे अच्छे काम की फ़ोटो नाम के साथ डालें। ग्राहक card और website पर इन्हीं से आपको आँकते हैं।",
    empty: "No work added yet. Add your best projects with photos — they show on your card, website and posters.", emptyHi: "अभी कोई काम नहीं है। अपने सबसे अच्छे प्रोजेक्ट फ़ोटो के साथ जोड़ें — card, website और poster पर दिखेंगे।",
    special: ["🎯 Designs to your taste", "⏱️ On-time delivery", "💰 Clear quotation", "🧑‍🔧 Skilled team", "📐 Quality material & finish", "🤝 Trusted by many clients"],
    work: "What work do you do, and for whom?", workHi: "आप क्या काम करते हैं, और किसके लिए?",
    workEg: "e.g. Complete home interiors — modular kitchens, wardrobes, false ceilings — for flats and villas in the city.", workEgHi: "जैसे पूरा home interior — modular kitchen, wardrobe, false ceiling — शहर के flat और villa के लिए।",
  },
  plans: {
    ...PRODUCTS, word: "plans",
    aboutEg: "term and child plans, claims help, 12 years", aboutEgHi: "term और child plan, claim में मदद, 12 साल", offerEg: "Free policy review this month", offerEgHi: "इस महीने free policy review", specialEg: "help with every claim, honest advice", specialEgHi: "हर claim में मदद, सही सलाह",
    specialQ: "What makes your plans special?", specialQHi: "आपके प्लान की खास बात क्या है?", customersQ: "Who takes your plans?", customersQHi: "आपके प्लान कौन लेता है?",
    title: "My plans & packages", titleHi: "मेरे प्लान और पैकेज", short: "Plans", shortHi: "प्लान", add: "Add plan", addHi: "प्लान जोड़ें", one: "a plan", oneHi: "एक प्लान",
    name: "Plan / package — e.g. Term plan, Monthly gym, Goa 4N/5D", nameHi: "प्लान / पैकेज — जैसे Term plan, Monthly gym, Goa 4N/5D",
    price: "Price ₹", priceHi: "दाम ₹", priceEg: "e.g. 1,200 per month", priceEgHi: "जैसे 1,200 per month",
    mrp: true, brand: true,
    lines: "What is included (one line each)", linesHi: "क्या शामिल है (हर लाइन अलग)",
    guide: "Add the plans or packages you offer with the price. They show on your card, website and daily posters.", guideHi: "जो प्लान / पैकेज आप देते हैं वो दाम के साथ डालें। यही card, website और रोज़ के poster पर दिखेंगे।",
    empty: "No plans yet. Add the ones you offer — they show on your card, website and posters.", emptyHi: "अभी कोई प्लान नहीं है। जो देते हैं वो जोड़ें — card, website और poster पर दिखेंगे।",
    special: ["💰 Best value", "📞 Help after the sale", "✅ Trusted company", "📄 Clear terms, no surprises", "⏱️ Quick processing", "🤝 Trusted by many customers"],
    work: "What do you offer, and for whom?", workHi: "आप क्या देते हैं, और किसके लिए?",
    workEg: "e.g. LIC advisor for 12 years — term, child and pension plans for families; claims help included.", workEgHi: "जैसे 12 साल से LIC advisor — परिवारों के लिए term, child और pension plan; claim में मदद भी।",
  },
  work: {
    ...PRODUCTS, word: "work",
    aboutEg: "health camps, education for children, 10 years in Delhi", aboutEgHi: "स्वास्थ्य शिविर, बच्चों की शिक्षा, Delhi में 10 साल", offerEg: "Free health camp on Sunday", offerEgHi: "रविवार को free health camp", specialEg: "always available, work for the community", specialEgHi: "हमेशा उपलब्ध, समाज के लिए काम",
    specialQ: "What makes you special?", specialQHi: "आपकी खास बात क्या है?", customersQ: "Who do you work for?", customersQHi: "आप किनके लिए काम करते हैं?",
    title: "What I do", titleHi: "मेरा काम", short: "Work", shortHi: "काम", add: "Add", addHi: "जोड़ें", one: "an item", oneHi: "एक चीज़",
    name: "Name — e.g. Blood donation camp, Annual function, Photo album", nameHi: "नाम — जैसे रक्तदान शिविर, वार्षिक उत्सव, फ़ोटो एल्बम",
    price: "Price ₹ (optional)", priceHi: "दाम ₹ (optional)", priceEg: "leave blank if not for sale", priceEgHi: "बिकता न हो तो खाली छोड़ें",
    mrp: false, brand: false,
    lines: "A line or two about it", linesHi: "इसके बारे में एक-दो लाइन",
    guide: "Add photos of your work, events or activities with a name. They show on your card and website.", guideHi: "अपने काम, कार्यक्रम या गतिविधियों की फ़ोटो नाम के साथ डालें। card और website पर दिखेंगी।",
    empty: "Nothing added yet. Add photos of your work or events — they show on your card and website.", emptyHi: "अभी कुछ नहीं है। अपने काम या कार्यक्रम की फ़ोटो जोड़ें — card और website पर दिखेंगी।",
    special: ["🤝 Always available", "❤️ Work for the community", "📣 Clear, honest communication", "🏅 Years of experience", "👥 Strong team", "🙏 Trusted by people"],
    work: "What do you do, and for whom?", workHi: "आप क्या करते हैं, और किसके लिए?",
    workEg: "e.g. Social work in the city for 10 years — health camps, education for children, help in emergencies.", workEgHi: "जैसे शहर में 10 साल से समाजसेवा — स्वास्थ्य शिविर, बच्चों की शिक्षा, आपदा में मदद।",
  },
};

/** Step 3's words for a trade. Nothing chosen yet → a shop's words. */
/** A person who is a brand by themselves (owner, 20 Dec 2026: "har category me uski requirement ke hisaab se poochho, sales wala
 *  pattern mat lagao"): a singer is asked about shows, a player about wins, a kathavachak about kathas — never the interior
 *  designer's "designs to your taste, on-time delivery, clear quotation". Built on the "work" words (no MRP, no brand). */
type PersonCopy = Pick<CatalogCopy, "title" | "titleHi" | "short" | "shortHi" | "add" | "addHi" | "one" | "oneHi" | "name" | "nameHi" | "special" | "customers"
  | "specialEg" | "specialEgHi" | "aboutEg" | "aboutEgHi" | "offerEg" | "offerEgHi" | "workEg" | "workEgHi"> & Partial<CatalogCopy>;
const PERSON_BASE: Partial<CatalogCopy> = {
  specialQ: "What are you known for?", specialQHi: "आप किस बात के लिए जाने जाते हैं?",
  customersQ: "Who invites or books you?", customersQHi: "आपको कौन बुलाता है?",
  work: "What do you do, and for whom?", workHi: "आप क्या करते हैं, और किसके लिए?",
  price: "Fee ₹ (optional)", priceHi: "फ़ीस ₹ (optional)", priceEg: "Leave blank to share on WhatsApp", priceEgHi: "खाली छोड़ें — WhatsApp पर बताएँगे",
  lines: "Details (one per line)", linesHi: "जानकारी (हर लाइन अलग)",
  guide: "Add photos with a name. People see these on your card, website and posters.", guideHi: "फ़ोटो नाम के साथ डालें। लोग इन्हें आपके card, website और poster पर देखेंगे।",
  empty: "Nothing added yet. Add the first one with a photo — it shows on your card, website and posters.", emptyHi: "अभी कुछ नहीं जोड़ा। पहला फ़ोटो के साथ जोड़ें — card, website और poster पर दिखेगा।",
};
const EVENTS = ["💒 Weddings & family functions", "🏫 Schools & colleges", "🏢 Companies", "🏛️ Government programmes", "🛕 Temples & samaj", "🎪 Event organisers"];
const PERSON_COPY: Record<string, PersonCopy> = {
  honoured: {
    title: "Honours & achievements", titleHi: "सम्मान और उपलब्धियाँ", short: "Honours", shortHi: "सम्मान", add: "Add an honour", addHi: "सम्मान जोड़ें", one: "an honour", oneHi: "एक सम्मान",
    name: "Honour / achievement — e.g. Padma Shri 2024, State award", nameHi: "सम्मान / उपलब्धि — जैसे पद्म श्री 2024, राज्य पुरस्कार",
    price: "", priceHi: "", priceEg: "", priceEgHi: "", lines: "Year, given by, for what (one per line)", linesHi: "साल, किसने दिया, किस काम के लिए (हर लाइन अलग)",
    special: ["🏅 A lifetime of work", "🙏 Work for society", "🇮🇳 National recognition", "🌱 Inspires the young", "🤝 Simple and approachable", "🎤 Comes to programmes"],
    customers: EVENTS, specialEg: "folk music kept alive for 40 years", specialEgHi: "40 साल से लोक संगीत को ज़िंदा रखा",
    aboutEg: "Padma Shri, folk music, Rohtak", aboutEgHi: "पद्म श्री, लोक संगीत, रोहतक", offerEg: "Available for school programmes this month", offerEgHi: "इस महीने स्कूल कार्यक्रमों के लिए उपलब्ध",
    workEg: "e.g. I have worked for folk music for 40 years and now teach young singers.", workEgHi: "जैसे 40 साल से लोक संगीत के लिए काम किया, अब युवा गायकों को सिखाता हूँ।",
  },
  sports: {
    title: "Achievements & matches", titleHi: "उपलब्धियाँ और मुकाबले", short: "Wins", shortHi: "उपलब्धि", add: "Add an achievement", addHi: "उपलब्धि जोड़ें", one: "an achievement", oneHi: "एक उपलब्धि",
    name: "Competition / medal — e.g. Gold, State wrestling 2025", nameHi: "प्रतियोगिता / पदक — जैसे Gold, राज्य कुश्ती 2025",
    price: "", priceHi: "", priceEg: "", priceEgHi: "", lines: "Where, which year, which category (one per line)", linesHi: "कहाँ, किस साल, किस वर्ग में (हर लाइन अलग)",
    special: ["🥇 Medals & wins", "🏆 National / state level", "💪 Fitness & discipline", "🌱 Inspires the young", "🤝 Works with brands", "🎤 Comes to events"],
    customers: ["🏫 Schools & colleges", "🏢 Brands & companies", "🎪 Tournament organisers", "🏛️ Government programmes", "🏘️ Village & city events", "📺 Media"],
    specialEg: "national medal, trains every day at the akhada", specialEgHi: "राष्ट्रीय पदक, रोज़ अखाड़े में अभ्यास",
    aboutEg: "wrestler, state gold, Sonipat", aboutEgHi: "पहलवान, राज्य gold, सोनीपत", offerEg: "Available for sports-day appearances", offerEgHi: "खेल दिवस के कार्यक्रमों के लिए उपलब्ध",
    workEg: "e.g. I wrestle in the 74 kg category and have played state and national championships.", workEgHi: "जैसे मैं 74 kg में कुश्ती लड़ता हूँ, राज्य और राष्ट्रीय प्रतियोगिता खेल चुका हूँ।",
  },
  coach: {
    title: "Batches & training", titleHi: "Batches और ट्रेनिंग", short: "Batches", shortHi: "Batch", add: "Add a batch", addHi: "Batch जोड़ें", one: "a batch", oneHi: "एक batch",
    name: "Batch — e.g. Morning wrestling (kids), Evening cricket", nameHi: "Batch — जैसे सुबह कुश्ती (बच्चे), शाम क्रिकेट",
    price: "Monthly fee ₹ (optional)", priceHi: "महीने की फ़ीस ₹ (optional)", priceEg: "e.g. 1,500 a month, or leave blank", priceEgHi: "जैसे 1,500 महीना, या खाली छोड़ें",
    lines: "Timings, age, what is taught (one per line)", linesHi: "समय, उम्र, क्या सिखाते हैं (हर लाइन अलग)",
    special: ["🧑‍🏫 Experienced coach", "🏅 Players selected", "👧 Batch for girls", "⏰ Morning & evening batches", "🥗 Diet & fitness guidance", "🏋️ Proper equipment"],
    customers: ["👦 Children", "🧑 Youth", "👧 Girls", "🧑‍💼 Adults", "🏆 Competitive players", "🏫 Schools"],
    specialEg: "players selected for state teams", specialEgHi: "खिलाड़ी राज्य टीम में चुने गए",
    aboutEg: "wrestling akhada, kids and youth, Jhajjar", aboutEgHi: "कुश्ती अखाड़ा, बच्चे और युवा, झज्जर", offerEg: "First week's training free", offerEgHi: "पहले हफ़्ते की ट्रेनिंग free",
    workEg: "e.g. I run a wrestling akhada with morning and evening batches for boys and girls.", workEgHi: "जैसे मैं कुश्ती अखाड़ा चलाता हूँ, लड़के-लड़कियों के सुबह-शाम batch।",
  },
  singer: {
    title: "Shows & songs", titleHi: "Shows और गीत", short: "Shows", shortHi: "Shows", add: "Add a show / song", addHi: "Show / गीत जोड़ें", one: "a show", oneHi: "एक show",
    name: "Show / song — e.g. Jagran night, Wedding sangeet, New bhajan", nameHi: "Show / गीत — जैसे जागरण, शादी संगीत, नया भजन",
    lines: "What is included, video / audio link (one per line)", linesHi: "क्या शामिल है, video / audio link (हर लाइन अलग)",
    special: ["🎤 A sweet voice", "🎸 Own band / team", "🎶 Songs in many languages", "🔊 Sound system with us", "⏰ On time, every show", "✨ A memorable evening"],
    customers: ["💒 Weddings", "🪔 Jagran & bhajan sandhya", "🎪 Stage shows", "🏢 Corporate events", "🎙️ Recording studios", "🏛️ Government programmes"],
    specialEg: "bhajan and folk songs with a full band", specialEgHi: "पूरी band के साथ भजन और लोक गीत",
    aboutEg: "bhajan and folk singer, own band, Panipat", aboutEgHi: "भजन और लोक गायक, अपनी band, पानीपत", offerEg: "Booking open for the wedding season", offerEgHi: "शादी के सीज़न की booking खुली है",
    workEg: "e.g. I sing bhajans and folk songs with my band at jagrans, weddings and stage shows.", workEgHi: "जैसे मैं अपनी band के साथ जागरण, शादी और stage show में भजन व लोक गीत गाता हूँ।",
  },
  artist: {
    title: "My work & roles", titleHi: "मेरा काम और किरदार", short: "Work", shortHi: "काम", add: "Add a work", addHi: "काम जोड़ें", one: "a work", oneHi: "एक काम",
    name: "Film / play / show — e.g. Haryanvi film, Street play", nameHi: "फ़िल्म / नाटक / show — जैसे हरियाणवी फ़िल्म, नुक्कड़ नाटक",
    lines: "Role, year, video link (one per line)", linesHi: "किरदार, साल, video link (हर लाइन अलग)",
    special: ["🎭 Experienced artist", "🎬 Stage and screen", "🪘 Folk art", "🎨 Fits every role", "⏰ Always on time", "👏 Loved by audiences"],
    customers: ["🎬 Film & web producers", "🎪 Stage shows", "💒 Weddings & functions", "🏢 Brands & ads", "🏫 Schools & colleges", "🏛️ Cultural programmes"],
    specialEg: "folk theatre and Haryanvi films", specialEgHi: "लोक रंगमंच और हरियाणवी फ़िल्में",
    aboutEg: "actor, theatre and films, Hisar", aboutEgHi: "अभिनेता, रंगमंच और फ़िल्में, हिसार", offerEg: "Available for shoots this month", offerEgHi: "इस महीने shoot के लिए उपलब्ध",
    workEg: "e.g. I act in Haryanvi films and stage plays, and perform folk dance at events.", workEgHi: "जैसे मैं हरियाणवी फ़िल्मों और नाटकों में काम करता हूँ, कार्यक्रमों में लोक नृत्य भी।",
  },
  writer: {
    title: "Books & writing", titleHi: "किताबें और रचनाएँ", short: "Books", shortHi: "रचनाएँ", add: "Add a book / work", addHi: "किताब / रचना जोड़ें", one: "a book", oneHi: "एक किताब",
    name: "Book / poem — e.g. Mitti ki Khushboo (poems)", nameHi: "किताब / कविता — जैसे मिट्टी की ख़ुशबू (कविताएँ)",
    price: "Price ₹ (optional)", priceHi: "दाम ₹ (optional)", priceEg: "e.g. 250, or leave blank", priceEgHi: "जैसे 250, या खाली छोड़ें",
    lines: "Where to buy or read, year (one per line)", linesHi: "कहाँ मिलेगी / पढ़ें, साल (हर लाइन अलग)",
    special: ["✍️ Words that touch the heart", "🎤 Kavi sammelan", "📚 Published books", "🎙️ Hosts stage too", "🪶 Hindi / Urdu", "❤️ Loved by readers"],
    customers: ["🎤 Kavi sammelan organisers", "🏫 Schools & colleges", "📚 Readers", "📰 Magazines & papers", "🏛️ Cultural programmes", "🏢 Companies"],
    specialEg: "veer ras poems, kavi sammelans across India", specialEgHi: "वीर रस की कविताएँ, देश भर के कवि सम्मेलन",
    aboutEg: "poet, two books, Bhiwani", aboutEgHi: "कवि, दो किताबें, भिवानी", offerEg: "Signed copies of my new book", offerEgHi: "नई किताब की signed copy",
    workEg: "e.g. I write poems and ghazals and recite at kavi sammelans.", workEgHi: "जैसे मैं कविता और ग़ज़ल लिखता हूँ और कवि सम्मेलनों में सुनाता हूँ।",
  },
  speaker: {
    title: "Talks & topics", titleHi: "सत्र और विषय", short: "Talks", shortHi: "सत्र", add: "Add a talk", addHi: "सत्र जोड़ें", one: "a talk", oneHi: "एक सत्र",
    name: "Talk / session — e.g. Exam without fear, Leadership for teams", nameHi: "सत्र — जैसे बिना डर के परीक्षा, टीम लीडरशिप",
    lines: "For whom, how long, what they take away (one per line)", linesHi: "किसके लिए, कितनी देर, क्या सीखेंगे (हर लाइन अलग)",
    special: ["🎙️ Talks that move people", "🌱 Real life experience", "🏫 School & college sessions", "🏢 Company training", "💻 Online sessions", "🗣️ Hindi / English"],
    customers: ["🏫 Schools & colleges", "🏢 Companies", "🏛️ Government departments", "🎪 Events & conferences", "👥 Groups & clubs", "💻 Online audiences"],
    specialEg: "student motivation in simple Hindi", specialEgHi: "सरल हिंदी में छात्रों को प्रेरणा",
    aboutEg: "motivational speaker, schools and companies", aboutEgHi: "motivational speaker, स्कूल और company", offerEg: "One free session for schools this month", offerEgHi: "इस महीने स्कूलों के लिए एक सत्र free",
    workEg: "e.g. I take motivation and exam-stress sessions in schools and leadership sessions in companies.", workEgHi: "जैसे मैं स्कूलों में motivation और परीक्षा के डर पर, company में leadership पर सत्र लेता हूँ।",
  },
  guru: {
    title: "Kathas & programmes", titleHi: "कथा और कार्यक्रम", short: "Kathas", shortHi: "कथा", add: "Add a katha / programme", addHi: "कथा / कार्यक्रम जोड़ें", one: "a katha", oneHi: "एक कथा",
    name: "Katha / programme — e.g. Shrimad Bhagwat Katha, Kurukshetra", nameHi: "कथा / कार्यक्रम — जैसे श्रीमद् भागवत कथा, कुरुक्षेत्र",
    price: "", priceHi: "", priceEg: "", priceEgHi: "", lines: "Place, dates, timings (one per line)", linesHi: "जगह, तारीख़, समय (हर लाइन अलग)",
    special: ["🙏 Bhagwat / Ram katha", "📿 Pravachan in simple words", "🎶 Katha with bhajans", "🌏 Kathas in India and abroad", "🧘 Dhyan / satsang", "👥 Full mandali with us"],
    customers: ["🛕 Temples & trusts", "🏘️ Samaj & committees", "👪 Families", "🏛️ Religious events", "🌏 Devotees abroad", "📺 Channels"],
    specialEg: "Bhagwat katha with bhajans in simple Hindi", specialEgHi: "सरल हिंदी में भजनों के साथ भागवत कथा",
    aboutEg: "Bhagwat kathavachak, Vrindavan", aboutEgHi: "भागवत कथावाचक, वृंदावन", offerEg: "Katha dates open for the coming months", offerEgHi: "आने वाले महीनों की कथा की तारीख़ें खुली हैं",
    workEg: "e.g. I do Shrimad Bhagwat and Ram katha with my mandali for temples and families.", workEgHi: "जैसे मैं अपनी मंडली के साथ मंदिरों और परिवारों के लिए भागवत व राम कथा करता हूँ।",
  },
  craftartist: {
    title: "My artworks", titleHi: "मेरी कलाकृतियाँ", short: "Art", shortHi: "कला", add: "Add an artwork", addHi: "कलाकृति जोड़ें", one: "an artwork", oneHi: "एक कलाकृति",
    name: "Artwork — e.g. Radha Krishna oil painting, Marble Ganesh", nameHi: "कलाकृति — जैसे राधा कृष्ण oil painting, संगमरमर के गणेश",
    price: "Price ₹ (optional)", priceHi: "दाम ₹ (optional)", priceEg: "e.g. 8,000, or leave blank", priceEgHi: "जैसे 8,000, या खाली छोड़ें",
    lines: "Size, material, made to order? (one per line)", linesHi: "साइज़, material, ऑर्डर पर? (हर लाइन अलग)",
    special: ["🖐️ Made by hand", "✂️ Made to order", "🛕 For temples & homes", "🏺 Traditional art", "🖼️ Shown at exhibitions", "🎁 Made for gifting"],
    customers: ["🏠 Homes", "🛕 Temples", "🏢 Offices & hotels", "🎁 Gift buyers", "🖼️ Galleries & exhibitions", "🌏 Buyers abroad"],
    specialEg: "marble idols made by hand to order", specialEgHi: "ऑर्डर पर हाथ से बनी संगमरमर की मूर्तियाँ",
    aboutEg: "oil paintings and murals, Jaipur", aboutEgHi: "oil painting और murals, जयपुर", offerEg: "Custom portrait orders open", offerEgHi: "Portrait के ऑर्डर लिए जा रहे हैं",
    workEg: "e.g. I make oil paintings and wall murals for homes, temples and hotels.", workEgHi: "जैसे मैं घरों, मंदिरों और होटलों के लिए oil painting और murals बनाता हूँ।",
  },
  anchor: {
    title: "Events I have hosted", titleHi: "कार्यक्रम जो किए", short: "Events", shortHi: "कार्यक्रम", add: "Add an event", addHi: "कार्यक्रम जोड़ें", one: "an event", oneHi: "एक कार्यक्रम",
    name: "Event — e.g. Wedding sangeet, College fest, Stand-up show", nameHi: "कार्यक्रम — जैसे शादी संगीत, कॉलेज फ़ेस्ट, stand-up show",
    lines: "Where, for how many people, video link (one per line)", linesHi: "कहाँ, कितने लोग, video link (हर लाइन अलग)",
    special: ["🎤 Hosts every kind of event", "😂 Laughter and energy", "🗣️ Hindi / English / Haryanvi", "⏰ Always on time", "📝 Well prepared", "💒 Weddings and corporate"],
    customers: ["💒 Weddings", "🏢 Companies", "🎓 College fests", "🎪 Event organisers", "🏛️ Government programmes", "🎭 Comedy clubs"],
    specialEg: "weddings and corporate shows in three languages", specialEgHi: "तीन भाषाओं में शादी और corporate show",
    aboutEg: "anchor and comedian, weddings and corporate, Gurugram", aboutEgHi: "anchor और comedian, शादी और corporate, गुरुग्राम", offerEg: "Wedding season dates open", offerEgHi: "शादी सीज़न की तारीख़ें खुली हैं",
    workEg: "e.g. I host weddings, corporate events and college fests, and do stand-up shows.", workEgHi: "जैसे मैं शादी, corporate event और कॉलेज फ़ेस्ट होस्ट करता हूँ, stand-up show भी।",
  },
  journalist: {
    title: "Stories & reports", titleHi: "ख़बरें और रिपोर्ट", short: "Stories", shortHi: "ख़बरें", add: "Add a story", addHi: "ख़बर जोड़ें", one: "a story", oneHi: "एक ख़बर",
    name: "Story / report — headline", nameHi: "ख़बर / रिपोर्ट — शीर्षक",
    price: "", priceHi: "", priceEg: "", priceEgHi: "", lines: "Where it came out, date, link (one per line)", linesHi: "कहाँ छपी / चली, तारीख़, link (हर लाइन अलग)",
    special: ["📰 News from the ground", "⚖️ Fair reporting", "🏘️ District news", "🎙️ Interviews", "⚡ Fast updates", "📺 Own channel / page"],
    customers: ["👥 Readers & viewers", "🏛️ Government offices", "🏢 Businesses with news", "🏫 Schools & colleges", "🎪 Event organisers", "📺 Channels & papers"],
    specialEg: "district news first, fair and on the ground", specialEgHi: "ज़िले की ख़बर सबसे पहले, ज़मीन से और निष्पक्ष",
    aboutEg: "reporter, district news, Karnal", aboutEgHi: "reporter, ज़िले की ख़बरें, करनाल", offerEg: "Send your event news on WhatsApp", offerEgHi: "अपने कार्यक्रम की ख़बर WhatsApp पर भेजें",
    workEg: "e.g. I report district news for a Hindi daily and run my own YouTube news channel.", workEgHi: "जैसे मैं एक हिंदी अख़बार के लिए ज़िले की ख़बरें लिखता हूँ और अपना YouTube news channel चलाता हूँ।",
  },
  freelancer: {
    title: "Services & projects", titleHi: "Services और projects", short: "Services", shortHi: "Services", add: "Add a service", addHi: "Service जोड़ें", one: "a service", oneHi: "एक service",
    name: "Service / project — e.g. GST filing, Logo design", nameHi: "Service / project — जैसे GST filing, Logo design",
    price: "Starting price ₹ (optional)", priceHi: "शुरुआती दाम ₹ (optional)", priceEg: "e.g. 2,000 onwards, or leave blank", priceEgHi: "जैसे 2,000 से, या खाली छोड़ें",
    lines: "What is included (one per line)", linesHi: "क्या शामिल है (हर लाइन अलग)",
    specialQ: "What makes your work special?", specialQHi: "आपके काम की खास बात क्या है?", customersQ: "Who are your clients?", customersQHi: "आपके client कौन हैं?",
    special: ["🎯 Expert in my field", "💰 Clear quotation", "💻 Online too", "⏱️ Work on time", "😊 Happy past clients", "📞 Talk to me directly"],
    customers: ["🏪 Small businesses", "🏢 Companies", "🚀 Startups", "🧑 Individuals", "🌏 Clients abroad", "🏛️ Institutions"],
    specialEg: "GST and accounts for small shops, online", specialEgHi: "छोटी दुकानों के GST और हिसाब, online",
    aboutEg: "freelance designer, logos and social posts", aboutEgHi: "freelance designer, logo और social posts", offerEg: "First consultation free", offerEgHi: "पहली सलाह free",
    workEg: "e.g. I design logos, menus and social media posts for shops and startups.", workEgHi: "जैसे मैं दुकानों और startups के लिए logo, menu और social media posts बनाता हूँ।",
  },
};
/** True for the categories above: a person who is the brand (the form's hours box asks "when to reach you", not shop timings). */
export const isPersonBrand = (categoryKey: string | null | undefined): boolean => !!categoryKey && categoryKey in PERSON_COPY;

export function catalogCopyFor(categoryKey: string | null | undefined): CatalogCopy {
  const own = categoryKey ? PERSON_COPY[categoryKey] : undefined;
  if (own) return { ...BY_WORD.work, ...PERSON_BASE, ...own, word: BY_WORD.work?.word ?? "work" } as CatalogCopy;
  const word = categoryKey ? recipeFor(categoryKey).catalog : "products";
  return BY_WORD[word] ?? PRODUCTS;
}

/** The 2-4 things a website of this trade must say (from the trade data) — the step's "what to add" list,
 *  so a school is asked about classes, board and admission and a sweet shop about freshness and bulk orders. */
export function tradeNeeds(categoryKey: string | null | undefined): { trade: string; tradeHi: string; items: string[] } | null {
  if (!categoryKey) return null;
  const c = categoryOf(categoryKey);
  const d = tradeDataFor(categoryKey);
  if (!c || !d?.explain?.length) return null;
  // "classes offered (play school / nursery to which class), the board and the medium of instruction" → first letter up
  const items = d.explain.slice(0, 4).map((s) => s.trim().replace(/^./, (ch) => ch.toUpperCase()));
  return { trade: c.en, tradeHi: c.hi, items };
}

/** The noun for the place or body behind the card, in the trade's own words — "school", "clinic", "restaurant",
 *  "company" — so a form never asks a school for its "company details" (owner's call, 4 Oct 2026). */
export type OrgWord = { en: string; hi: string; /** Capitalised, for a label's start: "School". */ En: string };
const ORG_BY_KEY: Record<string, [string, string]> = {
  school: ["school", "स्कूल"], playschool: ["play school", "प्ले स्कूल"], college: ["college", "कॉलेज"], coaching: ["institute", "इंस्टीट्यूट"], computer: ["institute", "इंस्टीट्यूट"],
  doctor: ["clinic", "clinic"], dentist: ["clinic", "clinic"], hospital: ["hospital", "अस्पताल"], physio: ["clinic", "clinic"], ayurveda: ["clinic", "clinic"], vet: ["clinic", "clinic"], lab: ["lab", "lab"],
  restaurant: ["restaurant", "रेस्टोरेंट"], hotel: ["hotel", "होटल"], sweets: ["shop", "दुकान"], kirana: ["shop", "दुकान"], medical: ["store", "store"], garments: ["showroom", "शोरूम"], furniture: ["showroom", "शोरूम"], jewellery: ["showroom", "शोरूम"], mobile: ["shop", "दुकान"], hardware: ["shop", "दुकान"], footwear: ["shop", "दुकान"], optical: ["shop", "दुकान"], gift: ["shop", "दुकान"], textile: ["shop", "दुकान"],
  salon: ["salon", "सैलून"], gym: ["gym", "जिम"], tiffin: ["kitchen", "किचन"], catering: ["kitchen", "किचन"], bakery: ["bakery", "बेकरी"],
  ngo: ["organisation", "संस्था"], temple: ["temple", "मंदिर"], society: ["society", "सोसायटी"], community: ["organisation", "संस्था"], samaj: ["organisation", "संस्था"], club: ["club", "club"], union: ["union", "union"], housing: ["society", "सोसायटी"],
  builder: ["company", "company"], realestate: ["office", "office"], ca: ["office", "office"], lawyer: ["office", "office"], insurance: ["office", "office"], finance: ["office", "office"],
  manufacturer: ["factory", "फ़ैक्टरी"], wholesale: ["firm", "firm"], cleanprod: ["company", "company"], transport: ["company", "company"], courier: ["company", "company"],
};
export function orgWordFor(categoryKey: string | null | undefined): OrgWord {
  const hit = categoryKey ? ORG_BY_KEY[categoryKey] : undefined;
  let en = hit?.[0], hi = hit?.[1];
  if (!en) {
    const word = categoryKey ? recipeFor(categoryKey).catalog : "products";
    [en, hi] = word === "courses" ? ["institute", "इंस्टीट्यूट"] : word === "treatments" ? ["clinic", "clinic"] : word === "menu" ? ["restaurant", "रेस्टोरेंट"] : word === "products" ? ["business", "business"] : ["business", "business"];
  }
  return { en, hi: hi ?? en, En: en.replace(/^./, (c) => c.toUpperCase()) };
}

/** An example name for the name box, in the trade's own kind — never a real brand (owner's call, 4 Oct 2026):
 *  "Sunrise Public School", "City Care Clinic", "Sharma Sweets". Unknown trade → "Sunrise <org>". */
const EXAMPLE_NAME: Record<string, string> = {
  school: "Sunrise Public School", playschool: "Little Stars Play School", college: "City Degree College", coaching: "Bright Minds Coaching", computer: "Digital Computer Institute",
  doctor: "City Care Clinic", dentist: "Smile Dental Clinic", hospital: "City Care Hospital", physio: "Active Physio Clinic", ayurveda: "Arogya Ayurveda Clinic", vet: "Pet Care Clinic", lab: "City Diagnostic Lab", medical: "City Medical Store",
  restaurant: "Spice Garden Restaurant", hotel: "Hotel Green View", sweets: "Sharma Sweets", bakery: "Golden Crust Bakery", catering: "Annapurna Caterers", tiffin: "Ghar Ka Khana Tiffin", dairy: "Fresh Dairy",
  kirana: "Gupta General Store", garments: "Fashion Point", textile: "Saree Palace", jewellery: "Shree Jewellers", mobile: "Mobile Point", furniture: "Home Style Furniture", hardware: "Verma Hardware", footwear: "Step In Footwear", optical: "Clear Vision Opticals", gift: "Gift Gallery",
  salon: "Glamour Beauty Salon", gym: "Fit Zone Gym", wellness: "Wellness Hub", water: "Pure Water Solutions",
  electrician: "Raj Electricals", auto: "City Motors", tailor: "Perfect Fit Tailors", printing: "Quick Print", cleaning: "Spark Cleaning Services", photography: "Pixel Studio", event: "Royal Events", travel: "Sky Tours & Travels", transport: "Fast Track Transport", courier: "Speed Courier",
  realestate: "Prime Properties", builder: "Shree Builders", interior: "Dream Interiors", it: "Tech Solutions", ca: "Sharma & Associates", lawyer: "Verma Law Chambers", insurance: "Secure Life Advisor", finance: "Smart Finance",
  manufacturer: "Shree Industries", wholesale: "Gupta Traders", cleanprod: "Shine Clean Products", agri: "Kisan Agro Centre", ngo: "Seva Foundation", astro: "Jyotish Kendra",
};
export function exampleNameFor(categoryKey: string | null | undefined): string {
  if (categoryKey && EXAMPLE_NAME[categoryKey]) return EXAMPLE_NAME[categoryKey];
  const org = orgWordFor(categoryKey);
  return org.en === "business" ? "Sharma Sweets" : `Sunrise ${org.En}`;
}
/** The same name as a website address: "sunrisepublicschool.com". */
export function exampleSiteFor(categoryKey: string | null | undefined): string {
  return `${exampleNameFor(categoryKey).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "")}.com`;
}

/** What a product's "category" box suggests, in the trade's own words (owner, 14 Oct 2026: a hardware site was shown
 *  "Sweets, Namkeen, Gifts"). The same words feed the category tabs on the website. Keyed by the trade (poster-categories.ts). */
const CATEGORY_EXAMPLES: Record<string, string> = {
  kirana: "Atta & rice, Dal & pulses, Oil & ghee, Snacks", garments: "Men, Women, Kids, Ethnic wear", jewellery: "Gold, Silver, Diamond, Bridal sets",
  mobile: "Smartphones, Accessories, TVs, Repair", furniture: "Sofas, Beds, Dining sets, Wardrobes", hardware: "Paints, Taps & sanitary, Tools, Electricals",
  medical: "Medicines, Baby care, Health devices, Supplements", sweets: "Mithai, Namkeen, Gift boxes, Cakes", "grocery-online": "Fruits & veg, Staples, Dairy, Snacks",
  gift: "Gifts, Stationery, Toys, Greeting cards", optical: "Eyeglasses, Sunglasses, Lenses, Frames", footwear: "Men, Women, Kids, Sports shoes",
  restaurant: "Starters, Main course, Breads, Desserts", cafe: "Hot drinks, Cold drinks, Snacks, Desserts", tiffin: "Veg thali, Non-veg thali, Monthly plans, Snacks",
  catering: "Wedding menu, Party menu, Live counters, Desserts", hotel: "Rooms, Suites, Banquet, Dining",
  doctor: "Consultation, Tests, Treatments, Packages", hospital: "Departments, Tests, Surgeries, Packages", dentist: "Check-up, Braces, Implants, Cosmetic",
  ayurveda: "Medicines, Therapies, Diet plans, Panchakarma", pharma: "Tablets, Syrups, Injections, Devices", gym: "Memberships, Personal training, Yoga, Diet plans",
  salon: "Hair, Skin, Makeup, Bridal", spa: "Massage, Facial, Body care, Packages", water: "Purifiers, Ionizers, Filters, Service plans", wellness: "Supplements, Herbal, Oils, Kits",
  ca: "Tax filing, GST, Audit, Company setup", lawyer: "Civil, Criminal, Property, Family", insurance: "Life, Health, Motor, Term plans", finance: "Home loan, Business loan, Mutual funds, Personal loan",
  realestate: "Flats, Plots, Shops, Rentals", builder: "Residential, Commercial, Renovation, Contracts", interior: "Living room, Kitchen, Bedroom, Office",
  travel: "Domestic tours, International tours, Hotels, Tickets", transport: "Full load, Part load, Local, Packers & movers", auto: "Cars, Bikes, Service, Spare parts",
  electrician: "Wiring, AC repair, Plumbing, Appliances", photography: "Wedding, Portrait, Product, Events", event: "Weddings, Birthdays, Corporate, Decoration",
  printing: "Visiting cards, Banners, Brochures, Packaging", it: "Websites, Apps, Software, Digital marketing", security: "Guards, Housekeeping, CCTV, Facility",
  cleaning: "Home cleaning, Pest control, Sofa cleaning, Office cleaning", tailor: "Suits, Blouses, Alterations, Uniforms", mehndi: "Bridal, Party, Arabic, Makeup",
  astro: "Kundli, Vastu, Pooja, Gemstones", courier: "Courier, Bill payment, Online forms, Printing",
  school: "Nursery, Primary, Middle, Senior", playschool: "Playgroup, Nursery, Daycare, Activities", coaching: "Class 10, Class 12, JEE & NEET, Languages",
  college: "Undergraduate, Postgraduate, Diploma, Short courses", computer: "Basic computer, Tally, Programming, Typing", teacher: "Maths, Science, English, Languages",
  dance: "Classical, Western, Music, Art", mlm: "Health, Beauty, Home care, Kits", distributor: "Brands, Products, Bulk orders, Schemes", sales: "Products, Plans, Offers, Services",
  agent: "Services, Plans, Listings, Offers", agri: "Seeds, Fertilizers, Tools, Pesticides", dairy: "Milk, Paneer, Ghee, Curd", manufacturer: "Products, Custom orders, Bulk, Spares",
  wholesale: "Categories, Brands, Bulk packs, Schemes", cleanprod: "Floor cleaners, Detergents, Hand wash, Bulk packs", textile: "Sarees, Suits, Fabrics, Bridal",
  political: "Work done, Schemes, Events, Appeals", mla: "Projects, Schemes, Events, Help desk", ngo: "Programs, Donations, Events, Volunteers", samaj: "Events, Services, Members, Donations",
  temple: "Pooja, Events, Donations, Prasad", club: "Events, Membership, Projects, Services", union: "Services, Events, Membership, Notices", housing: "Notices, Services, Events, Facilities",
};
export function categoryExampleFor(categoryKey: string | null | undefined): string {
  return (categoryKey && CATEGORY_EXAMPLES[categoryKey]) || "Popular, New, Offers, Best sellers";
}
