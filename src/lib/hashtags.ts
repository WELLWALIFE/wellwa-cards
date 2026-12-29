// Hashtag sets for a work kind, and the best hour to post on each platform (29 Dec 2026; Scalio's and Postly's best, "Poster अपने आप लगे").
// The sets are written by hand per trade (lib/poster-categories.ts keys) with the group as the fallback, plus the city and the day's
// occasion: the same tags every time make a page findable, random AI tags do not. The best hour comes from the shop's OWN past posts
// when there are enough of them (the hours it posted at that brought the most reach/likes, read from social_posts), else from what the
// platforms publish about Indian audiences. Pure. Tested in hashtags.test.mjs. Isomorphic: no 'use client', no 'server-only'.
import { categoryOf } from "@/lib/poster-categories";

const TRADE: Record<string, string[]> = {
  kirana: ["kiranastore", "generalstore", "dailyneeds", "groceryshop", "homedelivery"],
  garments: ["fashion", "ethnicwear", "newcollection", "garments", "ootd", "clothingstore"],
  jewellery: ["jewellery", "goldjewellery", "bridaljewellery", "jewellers", "hallmarkgold", "silverjewellery"],
  mobile: ["mobileshop", "smartphone", "electronics", "mobileaccessories", "newlaunch"],
  furniture: ["furniture", "homedecor", "interiordesign", "sofa", "furniturestore"],
  hardware: ["hardwarestore", "paint", "sanitaryware", "homeimprovement", "tiles"],
  medical: ["medicalstore", "pharmacy", "healthcare", "medicines", "wellness"],
  sweets: ["sweets", "mithai", "bakery", "cake", "indiansweets", "freshlybaked"],
  gift: ["gifts", "giftshop", "stationery", "giftideas", "handmadegifts"],
  optical: ["optical", "eyewear", "sunglasses", "spectacles", "eyecare"],
  footwear: ["footwear", "shoes", "sneakers", "sandals", "shoestore"],
  restaurant: ["foodie", "restaurant", "dhaba", "indianfood", "foodlover", "familydining"],
  cafe: ["cafe", "coffee", "chai", "cafelife", "coffeelover"],
  tiffin: ["tiffinservice", "homemadefood", "healthyfood", "lunchbox", "gharkakhana"],
  catering: ["catering", "weddingcatering", "partyfood", "cateringservices", "eventcatering"],
  hotel: ["hotel", "resort", "staycation", "travel", "hotellife"],
  doctor: ["doctor", "clinic", "healthtips", "healthcare", "stayhealthy"],
  hospital: ["hospital", "healthcare", "emergency", "doctors", "patientcare"],
  dentist: ["dentist", "dentalcare", "smile", "teethwhitening", "oralhealth"],
  ayurveda: ["ayurveda", "homeopathy", "naturalhealing", "herbal", "wellness"],
  gym: ["gym", "fitness", "yoga", "workout", "fitnessmotivation", "healthylifestyle"],
  salon: ["salon", "beautyparlour", "haircut", "makeup", "bridalmakeup", "hairstyle"],
  spa: ["spa", "massage", "relax", "wellness", "selfcare"],
  ca: ["charteredaccountant", "gst", "incometax", "taxfiling", "accounting", "itr"],
  lawyer: ["lawyer", "advocate", "legaladvice", "law", "court"],
  insurance: ["insurance", "lic", "lifeinsurance", "healthinsurance", "financialplanning"],
  finance: ["loans", "homeloan", "mutualfunds", "finance", "investment", "sip"],
  realestate: ["realestate", "property", "flatforsale", "plots", "realtor", "dreamhome"],
  builder: ["construction", "builder", "newproject", "realestate", "homeconstruction"],
  interior: ["interiordesign", "architecture", "homedecor", "interiors", "modularkitchen"],
  travel: ["travel", "tourpackage", "holiday", "travelagency", "wanderlust", "vacation"],
  transport: ["transport", "logistics", "packersandmovers", "trucking", "delivery"],
  auto: ["carservice", "garage", "automobile", "bike", "carcare", "showroom"],
  electrician: ["electrician", "plumber", "acrepair", "acservice", "homeservice"],
  photography: ["photography", "photographer", "weddingphotography", "prewedding", "photoshoot", "candid"],
  event: ["eventplanner", "decoration", "dj", "weddingdecor", "birthdayparty", "events"],
  printing: ["printing", "graphicdesign", "visitingcards", "flexprinting", "branding"],
  it: ["software", "webdevelopment", "digitalmarketing", "itservices", "app", "technology"],
  tailor: ["tailor", "boutique", "designerwear", "stitching", "blousedesign", "custommade"],
  mehndi: ["mehndi", "makeupartist", "bridalmakeup", "mehndidesign", "henna"],
  astro: ["astrology", "vastu", "jyotish", "horoscope", "pandit"],
  school: ["school", "admissionsopen", "education", "students", "learning"],
  playschool: ["playschool", "preschool", "kids", "earlylearning", "admissionsopen"],
  coaching: ["coaching", "tuition", "neet", "jee", "boardexams", "education"],
  computer: ["computerclasses", "skilldevelopment", "tally", "digitalskills", "learning"],
  dance: ["dance", "music", "artclass", "danceclass", "classicaldance"],
  agri: ["agriculture", "farming", "kisan", "seeds", "organicfarming"],
  dairy: ["dairy", "freshmilk", "paneer", "ghee", "farmfresh"],
  manufacturer: ["manufacturer", "madeinindia", "factory", "wholesale", "b2b"],
  wholesale: ["wholesale", "wholesaler", "trading", "bulkorder", "b2b"],
  textile: ["saree", "lehenga", "textile", "ethnicwear", "sareelove", "bridalwear"],
  mlm: ["networkmarketing", "entrepreneur", "businessopportunity", "success", "teamwork"],
  political: ["politics", "leader", "karyakarta", "janseva", "vikas"],
  ngo: ["ngo", "socialwork", "charity", "volunteer", "community"],
  temple: ["temple", "mandir", "bhakti", "darshan", "spiritual"],
};
const GROUP: Record<string, string[]> = {
  Retail: ["shoplocal", "newarrivals", "bestprice", "offer", "sale"],
  Food: ["foodie", "tasty", "freshfood", "orderonline", "yummy"],
  Health: ["health", "wellness", "healthylife", "care", "stayhealthy"],
  Services: ["service", "trusted", "professional", "bestservice", "quality"],
  Education: ["education", "learning", "students", "success", "knowledge"],
  Sales: ["business", "sales", "growth", "opportunity", "success"],
  Industry: ["madeinindia", "quality", "manufacturing", "wholesale", "supplier"],
  Community: ["community", "together", "seva", "samaj", "unity"],
  Personal: ["life", "motivation", "inspiration", "journey", "gratitude"],
};
/** Tags that every small business in India gains from, after the trade's own. */
const ALWAYS = ["smallbusiness", "vocalforlocal", "supportlocal", "india"];

const tag = (s: string) => `#${s.toLowerCase().replace(/[^a-z0-9\u0900-\u097F]/g, "")}`;
const uniq = (xs: string[]) => [...new Set(xs.filter((x) => x.length > 1))];

export type HashtagSets = { /** the trade's set with the city: for Instagram and Facebook */ main: string[]; /** a short set of five: for Google and a reel's first comment */ short: string[]; /** the day's occasion, when there is one */ occasion: string[] };

/** The sets for a poster: the trade's tags, the city, the occasion, the always-tags — 15 at the most in `main` (Instagram counts past 30
 *  as spam; 10–15 is what works), 5 in `short`. Unknown trade → its group's tags → the always-tags. */
export function hashtagSets(categoryKey: string, city = "", occasion = ""): HashtagSets {
  const cat = categoryOf(categoryKey), trade = TRADE[categoryKey] ?? [], group = GROUP[cat?.group ?? ""] ?? [];
  const c = city.replace(/[^A-Za-z\u0900-\u097F ]/g, "").trim().split(/\s+/)[0] ?? "";
  const cityTags = c ? [c, ...(trade[0] ? [`${trade[0]}${c}`] : [])] : [];
  const occ = occasion.replace(/\s+/g, " ").trim();
  const occTags = occ ? uniq([occ.replace(/\s+/g, ""), `happy${occ.replace(/\s+/g, "")}`, "festival", "celebration"]) : [];
  const main = uniq([...trade, ...cityTags, ...group, ...ALWAYS].map(tag)).slice(0, 15);
  return { main, short: uniq([...trade.slice(0, 3), ...(c ? [c] : []), "shoplocal", ...ALWAYS].map(tag)).slice(0, 5), occasion: occTags.map(tag) };
}

/* ---------------- when to post ---------------- */

export type Platform = "facebook" | "instagram" | "whatsapp" | "google";
/** What the platforms publish about Indian audiences (IST), when a shop has no history of its own: morning tea, lunch, after work. */
export const DEFAULT_HOURS: Record<Platform, number[]> = { facebook: [9, 13, 20], instagram: [11, 19, 21], whatsapp: [9, 20], google: [10, 18] };
/** A post, as social_posts keeps it, with whatever reach or likes were read back for it (0 or missing = unknown). */
export type PastPost = { provider: string; created_at: string; reach?: number | null };
export type BestTime = { platform: Platform; hours: number[]; /** "own" when counted from the shop's posts, "default" from the platforms */ from: "own" | "default"; posts: number };

const istHour = (iso: string) => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t + 5.5 * 3600_000).getUTCHours() : -1; };
/** 20 → "8 pm", 9 → "9 am", 13 → "1 pm". */
export const hourSay = (h: number) => (h === 0 ? "12 am" : h === 12 ? "12 pm" : h < 12 ? `${h} am` : `${h - 12} pm`);

/** The best three hours per platform. With eight or more posts of the shop on a platform that have a reach, the hours whose posts
 *  reached the most people on average (ties by count); fewer posts, or no reach read back yet → the platform's defaults. */
export function bestTimes(posts: PastPost[], platforms: Platform[] = ["facebook", "instagram", "whatsapp", "google"]): BestTime[] {
  return platforms.map((platform) => {
    const mine = posts.filter((p) => p.provider === platform && istHour(p.created_at) >= 0), known = mine.filter((p) => typeof p.reach === "number" && p.reach > 0);
    if (known.length < 8) return { platform, hours: DEFAULT_HOURS[platform], from: "default", posts: mine.length };
    const by = new Map<number, { sum: number; n: number }>();
    for (const p of known) { const h = istHour(p.created_at), v = by.get(h) ?? { sum: 0, n: 0 }; v.sum += p.reach as number; v.n += 1; by.set(h, v); }
    const hours = [...by.entries()].sort((a, b) => b[1].sum / b[1].n - a[1].sum / a[1].n || b[1].n - a[1].n || a[0] - b[0]).slice(0, 3).map(([h]) => h);
    return { platform, hours, from: "own", posts: mine.length };
  });
}

/** One line for the owner: "Facebook: 9 am, 1 pm, 8 pm · Instagram: 11 am, 7 pm, 9 pm (from your own posts)". */
export function bestTimesLine(times: BestTime[], hi: boolean): string {
  const name: Record<Platform, string> = { facebook: "Facebook", instagram: "Instagram", whatsapp: "WhatsApp", google: "Google" };
  const own = times.some((t) => t.from === "own");
  return `${times.map((t) => `${name[t.platform]}: ${t.hours.map(hourSay).join(", ")}`).join(" · ")}${own ? (hi ? " (आपकी अपनी posts से)" : " (from your own posts)") : hi ? " (भारत के आम समय)" : " (usual Indian hours)"}`;
}
