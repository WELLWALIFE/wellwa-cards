// What a website for a given trade is made of — which sections, in what order, what the catalogue is called,
// what the button says — and the trade's own seeds for services, why-us, steps and FAQ (trade-data/*). One
// pure module; the AI brief, the composer and the audit all read it (owner's call, 1 Oct 2026: every card must
// come out complete and professional in one build, for all 78 trades, with or without a website).
//
// Isomorphic: no 'use client', no 'server-only'.
import { chosenParts } from "@/lib/trade-parts";
import { partData } from "@/lib/trade-data/parts";
import { categoryOf } from "@/lib/poster-categories";
import { TRADE_DATA, GROUP_DATA } from "@/lib/trade-data";
import type { TradeData } from "@/lib/trade-data/types";

/** What the business's things are called on the site. */
export type CatalogWord = "products" | "menu" | "services" | "treatments" | "courses" | "projects" | "plans" | "work";
/** The main button. */
export type Cta = "order" | "book" | "enquire" | "visit" | "join";
/** Home page sections, in the order a good page of this trade shows them. Each is shown only when it has
 *  enough in it (see card-compose.ts); the seeds fill the ones the AI left thin. */
export type HomeKind = "trust" | "catalog" | "services" | "whyUs" | "steps" | "about" | "offer" | "booking" | "photos" | "reviews";

export type Recipe = {
  catalog: CatalogWord;
  cta: Cta;
  home: HomeKind[];
  /** Minimum items for a section to appear (defaults: services 3, whyUs 3, steps 3, faq 3). */
  min?: Partial<Record<"services" | "whyUs" | "steps" | "faq", number>>;
};

/* ---- shapes a trade's home page takes ---- */
/** A shop: what it sells first, then why, then how to buy. */
const SHOP: Recipe = { catalog: "products", cta: "order", home: ["trust", "catalog", "offer", "about", "whyUs", "services", "steps", "reviews", "photos"] };
/** A place to eat: the menu leads. */
const EATERY: Recipe = { ...SHOP, catalog: "menu" };
/** A service done for the customer (electrician, cleaning, courier…): services first, then how it works. */
const SERVICE: Recipe = { catalog: "services", cta: "enquire", home: ["trust", "services", "whyUs", "steps", "about", "photos", "reviews", "offer"] };
/** A professional seen by appointment: who they are, what they treat / handle, how to book. */
const PROFESSIONAL: Recipe = { catalog: "services", cta: "book", home: ["trust", "about", "services", "whyUs", "steps", "booking", "reviews", "photos", "offer"] };
/** Treatment-based professional (doctor, dentist, ayurveda, salon, spa). */
const CLINIC: Recipe = { ...PROFESSIONAL, catalog: "treatments" };
/** Teaching: courses lead. */
const LEARNING: Recipe = { catalog: "courses", cta: "enquire", home: ["trust", "catalog", "services", "whyUs", "about", "steps", "reviews", "photos", "offer"] };
/** Builders, interiors, photographers, events: the work lead. */
const PORTFOLIO: Recipe = { catalog: "projects", cta: "enquire", home: ["trust", "photos", "services", "whyUs", "steps", "about", "reviews", "offer"] };
/** An agent / network partner: the plans or products they represent, then them. */
const AGENT: Recipe = { catalog: "plans", cta: "enquire", home: ["trust", "about", "services", "whyUs", "steps", "reviews", "offer"] };
/** A person, an organisation or a leader: about, what they do, photos. */
const PERSON: Recipe = { catalog: "work", cta: "visit", home: ["about", "trust", "whyUs", "services", "photos", "reviews"] };

const BY_GROUP: Record<string, Recipe> = {
  Retail: SHOP, Food: EATERY, Health: CLINIC, Services: SERVICE, Education: LEARNING,
  Sales: AGENT, Industry: SHOP, Community: PERSON, Personal: PERSON,
};
const BY_KEY: Record<string, Recipe> = {
  // food
  catering: { ...SERVICE, catalog: "menu", cta: "enquire" }, hotel: { ...PROFESSIONAL, catalog: "services", cta: "book" }, tiffin: { ...EATERY, cta: "order" },
  // health that is a shop / a gym
  medical: SHOP, water: SHOP, wellness: SHOP, pharma: AGENT,
  gym: { ...LEARNING, catalog: "plans", cta: "join", home: ["trust", "services", "whyUs", "photos", "steps", "about", "reviews", "offer"] },
  hospital: { ...CLINIC, cta: "book" },
  // services that are professionals or portfolios
  ca: PROFESSIONAL, lawyer: PROFESSIONAL, astro: PROFESSIONAL, insurance: AGENT, finance: AGENT,
  realestate: { ...PORTFOLIO, catalog: "projects", cta: "enquire" }, builder: PORTFOLIO, interior: PORTFOLIO, photography: PORTFOLIO, event: PORTFOLIO,
  travel: { ...SHOP, catalog: "plans", cta: "enquire" }, auto: SERVICE, printing: SHOP, it: { ...PORTFOLIO, catalog: "services" },
  tailor: { ...SERVICE, home: ["trust", "photos", "services", "whyUs", "steps", "about", "reviews", "offer"] }, mehndi: { ...PORTFOLIO, cta: "book" },
  // education
  school: { ...LEARNING, cta: "enquire" }, playschool: { ...LEARNING, cta: "enquire", home: ["trust", "services", "whyUs", "photos", "about", "steps", "reviews", "offer"] }, college: LEARNING, computer: LEARNING, coaching: LEARNING, teacher: { ...PROFESSIONAL, catalog: "courses" }, dance: LEARNING,
  student: PERSON,
  // sales
  mlm: AGENT, distributor: SHOP, sales: AGENT, agent: AGENT,
  // industry
  manufacturer: { ...SHOP, cta: "enquire" }, wholesale: { ...SHOP, cta: "enquire" }, cleanprod: { ...SHOP, cta: "enquire" }, agri: SHOP, dairy: SHOP, textile: SHOP,
  // personal
  influencer: { ...PERSON, catalog: "work", cta: "enquire" }, other: SERVICE,
  // a person who is a brand (20 Dec 2026): their work and proof first, bookings by enquiry
  honoured: { ...PERSON, catalog: "work", cta: "enquire" }, sports: { ...PERSON, catalog: "work", cta: "enquire" }, coach: { ...PERSON, catalog: "work", cta: "enquire" }, singer: { ...PERSON, catalog: "work", cta: "enquire" }, artist: { ...PERSON, catalog: "work", cta: "enquire" }, writer: { ...PERSON, catalog: "work", cta: "enquire" }, speaker: { ...PERSON, catalog: "work", cta: "enquire" }, guru: { ...PERSON, catalog: "work", cta: "enquire" }, craftartist: { ...PERSON, catalog: "work", cta: "enquire" }, anchor: { ...PERSON, catalog: "work", cta: "enquire" }, journalist: { ...PERSON, catalog: "work", cta: "enquire" }, freelancer: { ...PERSON, catalog: "work", cta: "enquire" },
  // a residents' society lists its facilities and charges, not "What I do" (15 Oct 2026 sweep)
  housing: { ...PERSON, catalog: "services" },
};

/** The recipe for a trade: by key, else by its group, else a plain service business. */
export function recipeFor(categoryKey: string): Recipe {
  const c = categoryOf(categoryKey);
  return BY_KEY[categoryKey] ?? (c ? BY_GROUP[c.group] : undefined) ?? SERVICE;
}

/** The trade's own seeds (services, why-us, steps, FAQ, what to explain): by key, else the group's. */
export function tradeDataFor(categoryKey: string, answers?: Record<string, string[]>): TradeData | null {
  const c = categoryOf(categoryKey);
  const base = TRADE_DATA[categoryKey] ?? (c ? GROUP_DATA[c.group] : undefined) ?? null;
  const only = chosenParts(categoryKey, answers);   // the owner ticked some, not all, of a combined trade's parts
  const own = only ? partData(categoryKey, only.map((p) => p.key), base) : null;
  return own ?? base;
}

/** Organisations speak as "we"; a person (an influencer, an agent, a leader) as "I". */
export const isOrgTrade = (categoryKey?: string): boolean => /^(ngo|temple|samaj|club|union)$/.test(categoryKey ?? "");

/** The catalogue word in the card's language, for section titles and the button. */
export function catalogLabel(word: CatalogWord, lang: "en" | "hi" | "hinglish", categoryKey?: string): string {
  const hi = lang === "hi";
  switch (word) {
    case "menu": return hi ? "मेन्यू" : "Menu";
    case "services": return hi ? "सेवाएँ" : "Services";
    case "treatments": return hi ? "उपचार" : "Treatments";
    case "courses": return hi ? "कोर्स" : "Courses";
    case "projects": return hi ? "हमारा काम" : "Our work";
    case "plans": return hi ? "प्लान" : "Plans";
    // A trust, a samaj, a club or an NGO says "we": "What I do" over a temple's page read as a mistake (QA pass, 16 Oct 2026).
    case "work": return isOrgTrade(categoryKey) ? (hi ? "हमारा काम" : "Our work") : hi ? "मेरा काम" : "What I do";
    default: return hi ? "प्रोडक्ट" : "Products";
  }
}

/** The small label over the list of a complete website (its title is the template's own: "Consultations and care", "Work on the ground"). */
export function listWord(categoryKey: string, hi: boolean): string {
  const say: Record<CatalogWord, [string, string]> = {
    products: ["Products", "प्रोडक्ट"], menu: ["What we make", "हम क्या बनाते हैं"], services: ["What we do", "हम क्या करते हैं"], treatments: ["What we treat", "हम किसका इलाज करते हैं"],
    courses: ["What you can learn", "यहाँ क्या सीखें"], projects: ["Our work", "हमारा काम"], plans: ["Choose what suits you", "अपने हिसाब से चुनें"],
    work: isOrgTrade(categoryKey) ? ["What we do", "हम क्या करते हैं"] : ["What I do", "मेरा काम"],
  };
  return say[recipeFor(categoryKey).catalog][hi ? 1 : 0];
}

export function ctaLabel(cta: Cta, lang: "en" | "hi" | "hinglish"): string {
  const hi = lang === "hi";
  switch (cta) {
    case "order": return hi ? "WhatsApp पर ऑर्डर करें" : lang === "hinglish" ? "WhatsApp par order karein" : "Order on WhatsApp";
    case "book": return hi ? "अपॉइंटमेंट बुक करें" : lang === "hinglish" ? "Appointment book karein" : "Book an appointment";
    case "join": return hi ? "अभी जुड़ें" : lang === "hinglish" ? "Abhi join karein" : "Join now";
    case "visit": return hi ? "संपर्क करें" : lang === "hinglish" ? "Sampark karein" : "Get in touch";
    default: return hi ? "WhatsApp पर पूछें" : lang === "hinglish" ? "WhatsApp par poochhein" : "Enquire on WhatsApp";
  }
}

/** The website look a trade wears when nothing else was chosen (owner's call, 1 Oct 2026: a jeweller, an
 *  ayurveda clinic, a gym and a CA must not all look the same). Fonts and corners from the category's own style
 *  key and group; a reference site or the owner's hand-picked style always wins over this. */
export function tradeStyle(categoryKey: string, lang: "en" | "hi" | "hinglish", seed = ""): { font: string; radius: "sharp" | "soft" | "round"; palette?: string } {
  const c = categoryOf(categoryKey);
  const key = c?.key ?? "";
  const style = c?.style ?? "classic";
  let font =
    /^(jewellery|hotel|spa|wedding)$/.test(key) ? "luxury"
    : /^(salon|interior|photography|mehndi|furniture|cafe|optical|garments|textile|event)$/.test(key) ? "elegant"
    : /^(ayurveda|astro|temple|lawyer|teacher|college|school|samaj|ngo)$/.test(key) ? "editorial"
    : /^(it|mobile|computer|water|security)$/.test(key) ? "tech"
    : /^(gym|builder|realestate|auto|hardware|transport|manufacturer|wholesale|cleanprod|mla|political|union|army)$/.test(key) ? "bold"
    : style === "festive" || style === "traditional" ? "friendly"
    : style === "minimal" ? "elegant"
    : style === "bold" ? "bold"
    : "modern";
  // A Hindi website reads best in a Devanagari pair.
  if (lang === "hi") font = "hindi";
  const radius: "sharp" | "soft" | "round" = font === "luxury" || font === "elegant" || font === "editorial" ? "sharp" : font === "friendly" || font === "hindi" ? "round" : "soft";
  // A palette where the trade has an obvious one; otherwise the card's own accent colour ("brand") already
  // differs by category.
  // The trade's obvious palette — and, with a seed (the business name), one of its two or three neighbours, so two
  // sweet shops or two clinics do not open in the same colours (owner, 14 Oct 2026: "dono same banengi?"). The first
  // of each list is the trade's own and is what a call without a seed gets.
  const SHORT: [RegExp, string[]][] = [
    [/^(jewellery)$/, ["gold", "royal", "noir"]],
    [/^(salon|spa|mehndi)$/, ["rose", "plum", "royal", "gold"]],
    [/^(ayurveda|agri|dairy|ngo)$/, ["emerald", "sage", "teal", "cocoa"]],
    [/^(hotel|furniture|cafe)$/, ["cocoa", "clay", "noir", "gold"]],
    [/^(sweets|catering|temple|restaurant)$/, ["saffron", "clay", "cocoa", "crimson"]],
    [/^(lawyer|photography)$/, ["noir", "midnight", "steel"]],
    [/^(gym)$/, ["crimson", "noir", "midnight"]],
    // A garage and a shoe shop were opening in washed-out grey (steel / noir, no palette at all): QA, 16 Oct 2026. Both get strong, warm colours now.
    [/^(auto)$/, ["crimson", "saffron", "midnight"]],
    [/^(footwear)$/, ["saffron", "crimson", "royal", "teal"]],
    [/^(realestate|builder|manufacturer|transport|security)$/, ["steel", "midnight", "cocoa"]],
    [/^(doctor|dentist|hospital|water)$/, ["ocean", "teal", "sage", "emerald"]],
  ];
  const opts = SHORT.find(([re]) => re.test(key))?.[1];
  let h = 2166136261;
  for (const ch of seed.toLowerCase()) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const palette = opts ? opts[seed ? h % opts.length : 0] : undefined;
  return { font, radius, ...(palette ? { palette } : {}) };
}

/** The schema.org type Google reads for this trade, so a sweet shop is indexed as a Bakery and a dentist as a
 *  Dentist — not every Indian business as a bare "LocalBusiness" (the generic type wins no rich result). Keys
 *  that have no exact schema.org type stay on LocalBusiness, which is always valid. */
const SCHEMA_TYPE: Record<string, string> = {
  // retail
  kirana: "GroceryStore", "grocery-online": "GroceryStore", garments: "ClothingStore", jewellery: "JewelryStore",
  mobile: "MobilePhoneStore", furniture: "FurnitureStore", hardware: "HardwareStore", medical: "Pharmacy",
  sweets: "Bakery", gift: "Store", optical: "Optician", footwear: "ShoeStore",
  // food
  restaurant: "Restaurant", cafe: "CafeOrCoffeeShop", tiffin: "FoodEstablishment", catering: "FoodEstablishment", hotel: "Hotel",
  // health
  doctor: "Physician", hospital: "Hospital", dentist: "Dentist", ayurveda: "MedicalClinic", pharma: "Pharmacy",
  gym: "HealthClub", salon: "BeautySalon", spa: "DaySpa", water: "Store", wellness: "HealthAndBeautyBusiness",
  // services
  ca: "AccountingService", lawyer: "LegalService", insurance: "InsuranceAgency", finance: "FinancialService",
  realestate: "RealEstateAgent", builder: "GeneralContractor", interior: "HomeAndConstructionBusiness",
  travel: "TravelAgency", transport: "MovingCompany", auto: "AutoRepair", electrician: "Electrician",
  photography: "ProfessionalService", event: "ProfessionalService", printing: "ProfessionalService",
  it: "ProfessionalService", security: "ProfessionalService", cleaning: "ProfessionalService",
  tailor: "ClothingStore", mehndi: "HealthAndBeautyBusiness", astro: "ProfessionalService", courier: "ProfessionalService",
  // education
  school: "School", playschool: "Preschool", coaching: "EducationalOrganization", college: "CollegeOrUniversity",
  computer: "EducationalOrganization", teacher: "EducationalOrganization", dance: "EducationalOrganization",
  // industry
  agri: "Store", dairy: "Store", manufacturer: "Organization", wholesale: "Store", cleanprod: "Store", textile: "Store",
  // community
  ngo: "NGO", temple: "PlaceOfWorship", samaj: "Organization", club: "Organization", union: "Organization", housing: "Organization",
};
export function schemaTypeFor(categoryKey: string): string {
  return SCHEMA_TYPE[categoryKey] ?? "LocalBusiness";
}

/** A phrase too generic to stand in a section (the trade's own list plus the ones every trade shares). */
const GENERIC_ALWAYS = ["connect with us", "explore options", "finalise your choice", "explore our options", "get in touch with us", "contact us today", "quality products", "best quality", "customer satisfaction", "we are committed", "one-stop", "wide range", "top-notch", "world-class", "state-of-the-art", "look no further"];
export function isGeneric(text: string, data: TradeData | null): boolean {
  const t = (text ?? "").toLowerCase().replace(/^\d+\.\s*/, "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
  if (!t) return true;
  return [...GENERIC_ALWAYS, ...(data?.generic ?? [])].some((g) => t === g || t.startsWith(g));
}
