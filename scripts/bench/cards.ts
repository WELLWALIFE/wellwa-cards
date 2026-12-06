// `npm run bench:cards` — the engine test bench's TEST shops (docs/website-engine-roadmap.md, Phase 0).
// Twenty-four businesses, three per design family, each built EXACTLY as /api/card/build composes and audits a card, but with the AI's
// copy left empty (so the engine's own seeds carry the words — the floor a site never falls below), then given the design a real
// build would give it: a Premium design from the trade's library (specFromSeed, the no-AI pick), a finished whole-page design
// (fixedSpecs: the Showroom, the bridal store), or the basic site. Several are hard on purpose: Hindi only, no photos, no prices,
// a very long name, a flyer as the banner, almost nothing filled in.
// Written to work/bench/cards/ (never uploaded: deploy.sh skips /work) and read by /preview/bench through GET /api/bench.
// Sample text and photos only — nothing here is a real business, a real review or a real number.
import { mkdirSync, writeFileSync } from "node:fs";
import { CATEGORIES } from "@/lib/poster-categories";
import { composeCard, type ComposeInput, type ComposeReview } from "@/lib/card-compose";
import { auditCard } from "@/lib/card-audit";
import { textAudit, applyThinText } from "@/lib/card-text";
import { tradeDataFor } from "@/lib/site-recipes";
import { EMPTY_FACTS, type SavedProduct, type SetupInfo } from "@/lib/card-facts";
import { fixedSpecs, specFromSeed } from "@/lib/site-advanced-archetypes";
import { activeAdvanced } from "@/lib/site-advanced";
import { siteDepth } from "@/lib/site-quality";
import type { CardCopy } from "@/lib/card-ai";
import type { Card } from "@/lib/types";
import tplData from "@/lib/trade-templates/data.json";
import { EXAMPLE_RECIPES } from "@/lib/kit-recipe";
import { cardItems, cleanModules } from "@/lib/site-modules";
import { listingsOf } from "@/lib/module-property";
import { projectsOf } from "@/lib/module-portfolio";

const OUT = "work/bench/cards";

type Design = "premium" | "basic" | `fix:${string}`;
type Shop = {
  id: string; name: string; trade: string; family: string; lang: "en" | "hi"; design: Design; hard: string[];
  /** How many of the trade's sample products (0 = none); "custom" uses `items`. */
  products?: number; items?: { name: string; price: string; mrp?: string; benefits?: string[] }[];
  prices?: "all" | "none" | "mrp-only"; photos?: number; banner?: "own" | "flyer" | "none"; about?: boolean; reviews?: number;
  /** Phase 7: the card carries drafted sections (site.drafts, the kit's example recipes), so the bench checks the generic renderer —
   *  on a Premium page, in a whole-page design's own tokens and on the basic site (draft-host.tsx). */
  drafts?: boolean;
  longNames?: boolean; person?: string;
  /** A whole-page design's own looks (lib/design-parts.ts), set after the spec is chosen: the shop wears looks other than the first,
   *  so the bench draws them too. */
  looks?: Record<string, string>;
  /** Modules B (round 7, lib/site-modules.ts) switched on as the owner would in the editor: the order cart, the quote form, the first
   *  `packages` items as packages, a team of `team` TEST people (the first with a trade photo, the rest initials). */
  modules?: { cart?: boolean; quote?: boolean; packages?: number; team?: number; property?: boolean;
    /** Modules C: the gallery's photos put into these albums in order (`n` photos each), the portfolio on, the words as typed. */
    portfolio?: { group: string; n: number; client?: string; place?: string; year?: string; line?: string }[] };
  /** Modules C — batches / timetable (lib/module-batches.ts): the TEST batches of the shop's language, typed as an owner would. */
  batches?: boolean;
};

const SHOPS: Shop[] = [
  // Showroom / dealer
  { id: "ev-showroom", name: "TEST EV Scooters Rewari", trade: "auto", family: "Showroom", lang: "en", design: "fix:motors-showroom", hard: [],
    items: [{ name: "TEST Volt S1 Electric Scooter", price: "84,999", mrp: "92,000" }, { name: "TEST Volt S1 Pro", price: "1,09,999", mrp: "1,19,000" }, { name: "TEST City Lite (no licence needed)", price: "59,999" }, { name: "TEST Cargo EV Loader", price: "1,45,000" }, { name: "TEST Volt X Long Range", price: "1,29,999", mrp: "1,39,999" }, { name: "TEST Kids E-Bike", price: "24,999" }], reviews: 3 },
  { id: "mobile-store", name: "TEST Mobile Point", trade: "mobile", family: "Showroom", lang: "en", design: "premium", hard: ["12 products", "long product names"], products: 12, longNames: true, reviews: 3 },
  { id: "furniture", name: "TEST Furniture House", trade: "furniture", family: "Showroom", lang: "en", design: "premium", hard: ["no prices", "2 photos only"], products: 6, prices: "none", photos: 2, reviews: 2 },
  // Store
  { id: "bridal-house", name: "TEST Bridal Couture House", trade: "textile", family: "Store", lang: "en", design: "fix:bridal-couture-house", hard: [], products: 8, reviews: 3 },
  { id: "bridal-studio", name: "TEST लहंगा Bridal Studio", trade: "textile", family: "Store", lang: "hi", design: "fix:bridal-lookbook", hard: ["Hindi"], products: 8, reviews: 3 },
  // A long name on a finished design: its "|fix:" mark rides at the end of the seed, which the spec cuts to 80 characters.
  { id: "bridal-longname", name: "TEST Shri Laxmi Narayan Bridal Collection & Lehenga House Rewari", trade: "textile", family: "Store", lang: "en", design: "fix:bridal-couture-house", hard: ["very long name", "finished design"], products: 6, reviews: 2 },
  { id: "kirana", name: "TEST किराना स्टोर", trade: "kirana", family: "Store", lang: "hi", design: "basic", hard: ["Hindi", "no photos"], products: 8, photos: 0, banner: "none", reviews: 2 },
  { id: "jewellery", name: "TEST Shri Laxmi Narayan Gold & Diamond Jewellers Private Limited", trade: "jewellery", family: "Store", lang: "en", design: "premium", hard: ["very long name", "MRP only"], products: 6, prices: "mrp-only", reviews: 3 },
  // Food
  { id: "dhaba", name: "TEST Highway Dhaba", trade: "restaurant", family: "Food", lang: "en", design: "premium", hard: ["12 dishes"], products: 12, reviews: 3 },
  { id: "sweets", name: "TEST मिठाई भंडार", trade: "sweets", family: "Food", lang: "hi", design: "premium", hard: ["Hindi"], products: 8, reviews: 3 },
  { id: "draft-gym", name: "TEST Power Gym (drafted sections)", trade: "gym", family: "Learning", lang: "en", design: "premium", hard: ["drafted sections"], products: 5, reviews: 3, drafts: true },
  { id: "draft-kirana", name: "TEST जनरल स्टोर (ड्राफ़्ट)", trade: "kirana", family: "Store", lang: "hi", design: "premium", hard: ["drafted sections", "Hindi"], products: 6, reviews: 2, drafts: true },
  // Round 2: every design draws drafts — one whole-page design (the Kitchen) and one basic site carry them too.
  { id: "draft-kitchen", name: "TEST Mithai Kitchen (drafted sections)", trade: "sweets", family: "Food", lang: "en", design: "fix:sweets-kitchen", hard: ["finished design", "drafted sections"], products: 8, reviews: 3, drafts: true },
  { id: "draft-salon", name: "TEST Shine Beauty Parlour (drafted sections)", trade: "salon", family: "Clinic & care", lang: "en", design: "basic", hard: ["drafted sections"], products: 6, reviews: 3, drafts: true },
  { id: "cafe", name: "TEST Chai Cafe", trade: "cafe", family: "Food", lang: "en", design: "premium", hard: ["flyer as banner"], products: 6, banner: "flyer", reviews: 2 },
  { id: "kitchen-dhaba", name: "TEST Highway Kitchen", trade: "restaurant", family: "Food", lang: "en", design: "fix:dining-kitchen", hard: ["finished design", "12 dishes"], products: 12, reviews: 3 },
  { id: "kitchen-sweets", name: "TEST हलवाई मिठाई घर", trade: "sweets", family: "Food", lang: "hi", design: "fix:sweets-kitchen", hard: ["finished design", "Hindi"], products: 8, reviews: 3 },
  // Clinic & care
  { id: "clinic", name: "TEST Family Clinic", trade: "doctor", family: "Clinic & care", lang: "en", design: "premium", hard: [], products: 4, reviews: 3, person: "Dr. Test Kumar" },
  { id: "dental", name: "TEST दाँतों का क्लिनिक", trade: "dentist", family: "Clinic & care", lang: "hi", design: "premium", hard: ["Hindi"], products: 5, reviews: 3, person: "डॉ. टेस्ट शर्मा" },
  { id: "salon", name: "TEST Glow Beauty Parlour", trade: "salon", family: "Clinic & care", lang: "en", design: "basic", hard: [], products: 8, reviews: 3 },
  { id: "care-clinic", name: "TEST Care Clinic", trade: "doctor", family: "Clinic & care", lang: "en", design: "fix:clinic-care", hard: ["finished design"], products: 5, reviews: 3, person: "Dr. Test Verma" },
  { id: "care-salon", name: "TEST रूप ब्यूटी सैलून", trade: "salon", family: "Clinic & care", lang: "hi", design: "fix:beauty-care", hard: ["finished design", "Hindi"], products: 8, reviews: 3 },
  // Learning
  { id: "coaching", name: "TEST Bright Coaching Centre", trade: "coaching", family: "Learning", lang: "en", design: "premium", hard: [], products: 5, reviews: 3 },
  { id: "school", name: "TEST पब्लिक स्कूल", trade: "school", family: "Learning", lang: "hi", design: "premium", hard: ["Hindi", "no reviews"], products: 4, reviews: 0 },
  { id: "gym", name: "TEST Iron Fitness Gym", trade: "gym", family: "Learning", lang: "en", design: "premium", hard: [], products: 5, reviews: 3 },
  { id: "campus-coaching", name: "TEST Bright Minds Coaching", trade: "coaching", family: "Learning", lang: "en", design: "fix:coaching-campus", hard: ["finished design", "6 courses"], products: 6, reviews: 3 },
  { id: "campus-school", name: "TEST आदर्श विद्या मंदिर", trade: "school", family: "Learning", lang: "hi", design: "fix:school-campus", hard: ["finished design", "Hindi", "no reviews"], products: 5, reviews: 0 },
  // Services
  { id: "ac-repair", name: "TEST Cool AC & Electric Repair", trade: "electrician", family: "Services", lang: "en", design: "premium", hard: ["no photos"], products: 6, photos: 0, banner: "none", reviews: 3 },
  { id: "interior", name: "TEST Space Interiors", trade: "interior", family: "Services", lang: "en", design: "premium", hard: [], products: 5, photos: 10, reviews: 3 },
  { id: "ca", name: "TEST टैक्स कंसल्टेंट्स", trade: "ca", family: "Services", lang: "hi", design: "premium", hard: ["Hindi"], products: 5, reviews: 2, person: "सीए टेस्ट गुप्ता" },
  { id: "desk-repair", name: "TEST Spark Electric Works", trade: "electrician", family: "Services", lang: "en", design: "fix:homeservice-desk", hard: ["finished design", "no photos"], products: 6, photos: 0, banner: "none", reviews: 3 },
  { id: "desk-ca", name: "TEST गुप्ता टैक्स डेस्क", trade: "ca", family: "Services", lang: "hi", design: "fix:advisory-desk", hard: ["finished design", "Hindi"], products: 5, reviews: 2, person: "सीए टेस्ट गुप्ता" },
  // Property & stay
  { id: "property", name: "TEST City Properties", trade: "realestate", family: "Property & stay", lang: "en", design: "premium", hard: [], products: 6, reviews: 2 },
  { id: "hotel", name: "TEST Hotel Green Park", trade: "hotel", family: "Property & stay", lang: "en", design: "basic", hard: [], products: 5, reviews: 3 },
  { id: "builder", name: "TEST Builders", trade: "builder", family: "Property & stay", lang: "en", design: "premium", hard: ["almost nothing filled in"], products: 0, photos: 0, banner: "none", about: false, reviews: 0 },
  { id: "estate-property", name: "TEST City Estates", trade: "realestate", family: "Property & stay", lang: "en", design: "fix:property-estate", hard: ["finished design"], products: 8, reviews: 3 },
  { id: "estate-hotel", name: "TEST होटल शांति निवास", trade: "hotel", family: "Property & stay", lang: "hi", design: "fix:stay-estate", hard: ["finished design", "Hindi"], products: 6, reviews: 3 },
  // Personal brand
  { id: "leader", name: "TEST सरपंच जी", trade: "political", family: "Personal brand", lang: "hi", design: "premium", hard: ["Hindi"], products: 0, reviews: 0, person: "टेस्ट सिंह" },
  { id: "yoga-trainer", name: "TEST Yoga with Asha", trade: "teacher", family: "Personal brand", lang: "en", design: "premium", hard: [], products: 4, reviews: 2, person: "Asha (TEST)" },
  { id: "profile-leader", name: "TEST ग्राम पंचायत सरपंच", trade: "political", family: "Personal brand", lang: "hi", design: "fix:leader-profile", hard: ["finished design", "Hindi", "no products", "no reviews"], products: 0, reviews: 0, person: "टेस्ट सिंह" },
  { id: "profile-ngo", name: "TEST Seva Foundation", trade: "ngo", family: "Personal brand", lang: "en", design: "fix:community-profile", hard: ["finished design"], products: 0, reviews: 2 },
  // The six whole-page designs in looks other than their first (lib/design-parts.ts): one shop each, a banner look and a list look.
  { id: "looks-kitchen", name: "TEST Tandoor Kitchen (other looks)", trade: "restaurant", family: "Food", lang: "en", design: "fix:dining-kitchen", hard: ["finished design", "other looks"], products: 10, reviews: 3, looks: { hero: "split", menu: "tiles" } },
  { id: "looks-care", name: "TEST Smile Dental Care (other looks)", trade: "dentist", family: "Clinic & care", lang: "en", design: "fix:clinic-care", hard: ["finished design", "other looks"], products: 6, reviews: 3, person: "Dr. Test Mehra", looks: { hero: "cover", "care-treat": "cards" } },
  { id: "looks-campus", name: "TEST ज्ञान कोचिंग (दूसरे रूप)", trade: "coaching", family: "Learning", lang: "hi", design: "fix:coaching-campus", hard: ["finished design", "other looks", "Hindi"], products: 5, reviews: 3, looks: { hero: "type", "campus-courses": "rows" } },
  { id: "looks-desk", name: "TEST Volt Electric Desk (other looks)", trade: "electrician", family: "Services", lang: "en", design: "fix:homeservice-desk", hard: ["finished design", "other looks"], products: 7, reviews: 3, looks: { hero: "light", "desk-services": "rail" } },
  { id: "looks-estate", name: "TEST Green Acres Estates (other looks)", trade: "realestate", family: "Property & stay", lang: "en", design: "fix:property-estate", hard: ["finished design", "other looks"], products: 6, reviews: 3, looks: { hero: "split", "estate-listings": "rows" } },
  { id: "looks-profile", name: "TEST Jan Seva Samiti (other looks)", trade: "ngo", family: "Personal brand", lang: "en", design: "fix:community-profile", hard: ["finished design", "other looks"], products: 4, reviews: 2, looks: { hero: "type", "profile-work": "rail" } },
  // Modules B (round 7): the order cart, the quote form, packages and the team, on a Premium page, whole-page designs and in Hindi.
  { id: "mod-cart-kitchen", name: "TEST Mithai Kitchen (order cart)", trade: "sweets", family: "Food", lang: "en", design: "fix:sweets-kitchen", hard: ["finished design", "order cart"], products: 8, reviews: 3, modules: { cart: true } },
  { id: "mod-cart-kirana", name: "TEST किराना (ऑर्डर कार्ट)", trade: "kirana", family: "Store", lang: "hi", design: "premium", hard: ["Hindi", "order cart"], products: 8, reviews: 2, modules: { cart: true } },
  { id: "mod-quote-interior", name: "TEST Space Interiors (quote, packages)", trade: "interior", family: "Services", lang: "en", design: "premium", hard: ["quote", "packages"], products: 5, reviews: 3, modules: { quote: true, packages: 3 } },
  { id: "mod-travel", name: "TEST Yatra Tours (packages, quote)", trade: "travel", family: "Services", lang: "en", design: "fix:travel-desk", hard: ["finished design", "packages", "quote"], products: 5, reviews: 2, modules: { packages: 4, quote: true } },
  { id: "mod-team-clinic", name: "TEST Care Clinic (team, packages)", trade: "doctor", family: "Clinic & care", lang: "en", design: "fix:clinic-care", hard: ["finished design", "team", "packages"], products: 5, reviews: 3, person: "Dr. Test Verma", modules: { team: 4, packages: 2 } },
  { id: "mod-team-coaching", name: "TEST ज्ञान कोचिंग (टीम, कोटेशन)", trade: "coaching", family: "Learning", lang: "hi", design: "premium", hard: ["Hindi", "team", "quote"], products: 5, reviews: 3, modules: { team: 3, quote: true } },
  // Modules C — batches / timetable: a coaching on a whole-page design (English), a yoga centre on a Premium page (Hindi days and times).
  { id: "mod-batches-coaching", name: "TEST Bright Minds Academy (batches)", trade: "coaching", family: "Learning", lang: "en", design: "fix:coaching-campus", hard: ["finished design", "batches"], products: 5, reviews: 3, batches: true },
  { id: "mod-batches-yoga", name: "TEST शांति योग केंद्र (बैच)", trade: "gym", family: "Learning", lang: "hi", design: "premium", hard: ["Hindi", "batches"], products: 4, reviews: 2, batches: true },
  // Modules C — property listing (lib/module-property.ts): the listings are the owner's items with Type / BHK / Area / Locality /
  // Status Details; one item without them (not a listing), a price on request, a rent. A builder on the Address design (the module
  // takes the design's listings section) and a Hindi dealer on a Premium page.
  { id: "mod-property-builder", name: "TEST Green Valley Builders (property listing)", trade: "builder", family: "Property & stay", lang: "en", design: "fix:property-estate", hard: ["finished design", "property listing"], reviews: 2, modules: { property: true },
    items: [
      { name: "TEST Green Valley 2 BHK, Tower A", price: "42 lakh", benefits: ["Type: Flat", "BHK: 2", "Carpet area: 920 sq ft", "Locality: Sector 4, Rewari", "Status: Ready to move"] },
      { name: "TEST Green Valley 3 BHK, Tower B", price: "68 lakh", benefits: ["Type: Apartment", "BHK: 3", "Carpet area: 1,450 sq ft", "Locality: Sector 4, Rewari", "Status: Under construction (Dec 2027)"] },
      { name: "TEST Green Valley 4 BHK Penthouse", price: "1.35 crore", benefits: ["Type: Flat", "BHK: 4", "Super area: 2,600 sq ft", "Locality: Sector 4, Rewari", "Status: Under construction"] },
      { name: "TEST Valley Villas 4 BHK", price: "2.4 crore", benefits: ["Type: Villa", "BHK: 4", "Area: 300 sq yd", "Locality: Dharuhera Road", "Status: Ready to move"] },
      { name: "TEST Valley Plaza Shop G-12", price: "", benefits: ["Type: Shop", "Area: 240 sq ft", "Locality: Sector 4 market", "Status: Ready"] },
      { name: "TEST Valley Plaza Office, 3rd floor", price: "18,000 / month", benefits: ["Type: Office", "Area: 650 sq ft", "Locality: Sector 4 market", "Status: Ready"] },
      { name: "TEST Interior fit-out package", price: "4,50,000", benefits: ["Modular kitchen and wardrobes", "Painting and false ceiling"] },
    ] },
  { id: "mod-property-dealer", name: "TEST शर्मा प्रॉपर्टी डीलर (लिस्टिंग)", trade: "realestate", family: "Property & stay", lang: "hi", design: "premium", hard: ["Hindi", "property listing"], reviews: 2, modules: { property: true },
    items: [
      { name: "TEST 2 BHK फ़्लैट, शांति नगर", price: "38.5 लाख", benefits: ["प्रकार: फ़्लैट", "BHK: 2", "क्षेत्रफल: 860 sq ft", "इलाका: शांति नगर, रेवाड़ी", "स्थिति: रेडी टू मूव"] },
      { name: "TEST 3 BHK मकान, मॉडल टाउन", price: "85 लाख", benefits: ["प्रकार: मकान", "BHK: 3", "क्षेत्रफल: 150 गज", "इलाका: मॉडल टाउन", "स्थिति: रेडी टू मूव"] },
      { name: "TEST प्लॉट 200 गज, धारूहेड़ा रोड", price: "45 लाख", benefits: ["प्रकार: प्लॉट", "क्षेत्रफल: 200 गज", "इलाका: धारूहेड़ा रोड"] },
      { name: "TEST प्लॉट 100 गज, बावल", price: "22 लाख", benefits: ["प्रकार: प्लॉट", "क्षेत्रफल: 100 गज", "इलाका: बावल"] },
      { name: "TEST दुकान, मेन बाज़ार", price: "", benefits: ["प्रकार: दुकान", "क्षेत्रफल: 180 sq ft", "इलाका: मेन बाज़ार", "स्थिति: रेडी"] },
      { name: "TEST 1 BHK फ़्लैट किराए पर", price: "9,000 / महीना", benefits: ["प्रकार: फ़्लैट", "BHK: 1", "क्षेत्रफल: 550 sq ft", "इलाका: सेक्टर 3", "स्थिति: रेडी"] },
    ] },
  // Modules C — Portfolio: the gallery's photos grouped into albums (the last album has one photo, so it is left out).
  { id: "mod-portfolio-photo", name: "TEST Frame Studio (portfolio)", trade: "photography", family: "Services", lang: "en", design: "premium", hard: ["portfolio", "album of 1 left out"], products: 4, reviews: 2, photos: 8,
    modules: { portfolio: [
      { group: "TEST Sharma wedding", n: 3, client: "TEST Sharma family", place: "Rewari", year: "2025", line: "TEST: a sample line — three days, candid and family portraits." },
      { group: "TEST Baby shoot", n: 2, year: "2024" },
      { group: "TEST Product shoot", n: 2, client: "TEST Bakery", line: "TEST: a sample line, not a real client." },
      { group: "TEST One-photo album", n: 1 },
    ] } },
  { id: "mod-portfolio-arch", name: "TEST रूप आर्किटेक्ट्स (पोर्टफ़ोलियो)", trade: "interior", family: "Services", lang: "hi", design: "premium", hard: ["Hindi", "portfolio", "quote"], products: 4, reviews: 2, photos: 8,
    modules: { quote: true, portfolio: [
      { group: "TEST गुप्ता निवास", n: 3, client: "TEST गुप्ता परिवार", place: "रेवाड़ी", year: "2024", line: "TEST: यह एक नमूना लाइन है — 3 BHK घर का पूरा इंटीरियर।" },
      { group: "TEST ऑफ़िस इंटीरियर", n: 3, place: "धारूहेड़ा" },
      { group: "TEST किचन", n: 2 },
    ] } },
];

/** Modules C: TEST batches as an owner would type them — days as free text (ranges, lists, Hindi), times as said, seats only on some. */
const BENCH_BATCHES: Record<"en" | "hi", Record<string, unknown>[]> = {
  en: [
    { name: "TEST Class 10 Maths", days: "Mon, Wed, Fri", time: "4:00 – 5:30 pm", seats: "6", fee: "₹1,800 / month" },
    { name: "TEST JEE Morning", days: "Mon–Sat", time: "6:30 – 8:30 am", seats: "0", fee: "₹4,500 / month" },
    { name: "TEST Class 12 Physics", days: "Tue, Thu, Sat", time: "5:30 – 7:00 pm", fee: "₹2,200 / month" },
    { name: "TEST Sunday Test Series", days: "Sunday", time: "10 am – 1 pm", seats: "12", fee: "₹500 / month" },
    { name: "TEST Spoken English", days: "", time: "", fee: "₹1,200 / month" },
  ],
  hi: [
    { name: "TEST सुबह का योग", days: "सोम-शनि", time: "सुबह 6 – 7 बजे", seats: "८", fee: "₹1,000 / महीना" },
    { name: "TEST पावर योग", days: "मंगल, गुरु, शनि", time: "शाम 6:30 बजे", fee: "₹1,500 / महीना" },
    { name: "TEST महिलाओं का बैच", days: "सोमवार से शुक्रवार तक", time: "दोपहर 11 बजे", seats: "0", fee: "₹1,200 / महीना" },
    { name: "TEST वीकेंड ध्यान", days: "शनिवार, रविवार", time: "सुबह 7:30 बजे" },
  ],
};

type Sample = { products?: { name: string; price?: string; mrp?: string; features?: string[]; photo?: string; category?: string }[] };
const data = tplData as unknown as { photos: Record<string, string[]>; samples: Record<string, Sample> };
const tradeImgs = (k: string): string[] => (data.photos[k] ?? []).map((slug) => `/art/tpl/${k}/${slug}.jpg`);
const cover = (k: string): string => { const all = tradeImgs(k); return all.find((u) => /(shopfront|exterior|storefront|hero|cover)/.test(u)) ?? all[0] ?? ""; };
/** A printed flyer, as owners often upload one as their banner (round 3 of the framework: posters kept out of the banner). */
const FLYER = "/demo/shubhora-plan-growth.jpg";

const emptyCopy = (): CardCopy => ({ jobTitle: "", tagline: "", about: "", color: "", highlights: [], services: [], offer: null, hours: [], faq: [], contactNote: "", promise: [], steps: [], more: "", titles: {}, cta: "", hero: { sub: "" }, productLines: {}, productGroups: {}, seoTitle: "", seoDescription: "" });

const REVIEWS: Record<"en" | "hi", ComposeReview[]> = {
  en: [
    { name: "Test Customer A", city: "Rewari", text: "TEST review: good service, the price was told first and the work was done on time.", rating: 5 },
    { name: "Test Customer B", city: "Dharuhera", text: "TEST review: quick reply on WhatsApp, polite staff, fair price.", rating: 5 },
    { name: "Test Customer C", city: "Bawal", text: "TEST review: came on a friend's advice, will come again.", rating: 4 },
  ],
  hi: [
    { name: "टेस्ट ग्राहक A", city: "रेवाड़ी", text: "TEST समीक्षा: अच्छी सेवा, दाम पहले बताए और काम समय पर हुआ।", rating: 5 },
    { name: "टेस्ट ग्राहक B", city: "धारूहेड़ा", text: "TEST समीक्षा: WhatsApp पर जल्दी जवाब, अच्छा व्यवहार।", rating: 5 },
    { name: "टेस्ट ग्राहक C", city: "बावल", text: "TEST समीक्षा: दोस्त के कहने पर आए, फिर आएँगे।", rating: 4 },
  ],
};

/** A saved product carries its photos as a list, the first also as `photo` (card-inputs.ts toSavedProduct): the composer reads the list. */
const pics = (u: string) => ({ photo: u, images: u ? [u] : [] });

function productsOf(s: Shop, imgs: string[]): SavedProduct[] {
  const priced = (price: string, mrp: string) => (s.prices === "none" ? { price: "", mrp: "" } : s.prices === "mrp-only" ? { price: "", mrp: mrp || price } : { price, mrp });
  // Items with their own lines (the property listings, Modules C) carry them as typed ("Type: Flat" becomes a Details row) and two photos.
  if (s.items) return s.items.map((it, i) => ({ id: `p${i}`, name: it.name, brand: "", ...priced(it.price, it.mrp ?? ""), ...pics(imgs[i % Math.max(1, imgs.length)] ?? ""), ...(it.benefits && imgs[i + s.items!.length] && i + s.items!.length < imgs.length - 6 ? { images: [imgs[i], imgs[i + s.items!.length]] } : {}), offer: "", benefits: it.benefits ?? ["Free test ride", "Easy EMI", "2-year warranty"] }));
  const base = data.samples[s.trade]?.products ?? [];
  const n = s.products ?? 0;
  return Array.from({ length: Math.min(n, 12) }, (_, i) => {
    const p = base[i % Math.max(1, base.length)] ?? { name: `Item ${i + 1}`, price: "499" };
    const long = s.longNames ? " — 8 GB RAM, 256 GB Storage, 50 MP Triple Camera, 5000 mAh Battery, Midnight Blue (TEST)" : "";
    const name = `${p.name}${i >= base.length ? ` ${Math.floor(i / Math.max(1, base.length)) + 1}` : ""}${long}`;
    const photo = imgs.length ? imgs[i % imgs.length] : "";
    return { id: `p${i}`, name, brand: "", ...priced(String(p.price ?? "").replace(/^₹\s*/, ""), String(p.mrp ?? "").replace(/^₹\s*/, "")), ...pics(photo), offer: "", benefits: (p.features ?? []).slice(0, 3), ...(p.category ? { category: p.category } : {}) };
  });
}

function build(s: Shop): Card {
  const cat = CATEGORIES.find((c) => c.key === s.trade);
  if (!cat) throw new Error(`unknown trade ${s.trade}`);
  const lang = s.lang;
  const all = tradeImgs(s.trade);
  const photos = s.photos === 0 ? [] : all.slice(0, s.photos ?? 6);
  const role: SetupInfo["role"] = cat.persona === "professional" ? "professional" : cat.persona === "personal" ? "personal" : "business";
  const setup: SetupInfo = { kind: role === "business" ? "business" : "person", role, reach: "local", business: s.name, person: s.person ?? (lang === "hi" ? "टेस्ट कुमार" : "Test Kumar"), category: s.trade, categoryLabel: cat.en, persona: cat.persona, city: lang === "hi" ? "रेवाड़ी" : "Rewari", address: lang === "hi" ? "मेन बाज़ार, रेवाड़ी (TEST पता)" : "Main Market, Rewari (TEST address)", website: "", gstin: "", about: "", map: "", logo: "", photo: "", phone: "9876543210", email: "" };
  const banner = s.banner === "none" ? "" : s.banner === "flyer" ? FLYER : cover(s.trade);
  const empty = s.about === false;
  const facts = empty
    ? { ...EMPTY_FACTS, lang }
    : { ...EMPTY_FACTS, lang, social: { ...EMPTY_FACTS.social, instagram: "shubhora" }, since: "2015", areas: lang === "hi" ? "रेवाड़ी, धारूहेड़ा, बावल" : "Rewari, Dharuhera, Bawal", hours: lang === "hi" ? "सोम–शनि सुबह 10 – रात 8" : "Mon–Sat 10am–8pm", special: lang === "hi" ? ["होम डिलीवरी", "GST बिल"] : ["Home delivery", "GST billing"], customers: lang === "hi" ? ["परिवार", "दुकानें"] : ["Families", "Shops"], photos, bannerUrl: banner };
  const copy: CardCopy = empty ? emptyCopy() : { ...emptyCopy(), about: lang === "hi"
    ? `${s.name} — रेवाड़ी में 2015 से (TEST)। हम हर ग्राहक को पूरा समय देते हैं, दाम पहले बताते हैं और काम समय पर पूरा करते हैं।\n\nयह एक TEST दुकान है: इंजन की परीक्षा के लिए बनाई गई, असली नहीं।`
    : `${s.name} in Rewari since 2015 (TEST). We give every customer our full time, tell the price before we start and finish on the day we promise.\n\nThis is a TEST shop made to test the website engine, not a real business.`,
    hero: { sub: lang === "hi" ? "रेवाड़ी में भरोसे का नाम (TEST)" : "Trusted in Rewari (TEST)" } };
  // An owner's product photos are not the photos of the shop (the gallery takes the first six of the trade's set): a product starts
  // after them, so a photo seen twice on a page is the engine's doing, not the test data's.
  const input: ComposeInput = { setup, facts, products: productsOf(s, all.length > 8 ? [...all.slice(6), ...all.slice(0, 6)] : all), brandProducts: false, reviews: REVIEWS[lang].slice(0, s.reviews ?? 0), copy, info: new Map(), siteUrl: null };
  const trade = tradeDataFor(s.trade);
  const a0 = auditCard(composeCard(input).card, { stockPhotos: [], city: setup.city, trade, lang }).card;
  const tctx = { trade, lang, business: setup.business, tradeLabel: cat.en, city: setup.city, since: empty ? "" : "2015" };
  const t0 = textAudit(a0, tctx);
  const built = textAudit(applyThinText(t0.card, {}, t0.thin, tctx), tctx).card;
  const card = { ...built, id: `bench-${s.id}`, username: `bench-${s.id}`, plan: "pro", active: true, views: 0, createdAt: "2026-11-30", site: { ...(built.site ?? {}), enabled: true } } as unknown as Card;
  if (s.design === "premium") {
    card.site = { ...card.site!, advanced: specFromSeed(card), advancedOn: true } as Card["site"];
  } else if (s.design.startsWith("fix:")) {
    const want = s.design.slice(4);
    // By its mark, else by its place in the list (a mark cut off the seed is what the engine check below reports).
    const all = fixedSpecs(card);
    const spec = all.find((x) => x.seed.includes(`|fix:${want}`)) ?? all.find((x) => x.archetype === want) ?? (want === "bridal-couture-house" || want === "motors-showroom" ? all[0] : want === "bridal-lookbook" ? all[1] : undefined);
    if (!spec) throw new Error(`${s.id}: no finished design ${want} for this card (group?)`);
    // The owner's looks ride on the spec as `parts`, the way the editor saves them.
    card.site = { ...card.site!, advanced: s.looks ? { ...spec, parts: { ...(spec.parts ?? {}), ...s.looks } } : spec, advancedOn: true } as Card["site"];
  }
  // Drafted sections ride on any design: the Premium page, a whole-page design, the basic site.
  if (s.drafts) card.site = { ...card.site!, drafts: EXAMPLE_RECIPES.slice(0, 3).map((recipe) => ({ recipe })) } as Card["site"];
  // Modules B, as the editor saves them (through cleanModules, as api/site/status does).
  if (s.modules) {
    const m = s.modules, hi = lang === "hi";
    const roles = hi ? ["संचालक", "शिक्षक", "सहायक", "काउंटर"] : ["Founder", "Senior specialist", "Assistant", "Front desk"];
    const modules = cleanModules({
      ...(m.cart ? { cart: { on: true } } : {}),
      ...(m.quote ? { quote: { on: true } } : {}),
      ...(m.property ? { property: { on: true } } : {}),
      ...(m.packages ? { packages: { on: true, items: cardItems(card).slice(0, m.packages).map((i) => i.name) } } : {}),
      ...(m.team ? { team: { on: true, people: Array.from({ length: m.team }, (_, i) => ({ name: hi ? `टेस्ट व्यक्ति ${i + 1}` : `Test Person ${i + 1}`, role: roles[i % roles.length], ...(i === 0 && all[0] ? { photo: all[0] } : {}), ...(i < 2 ? { line: hi ? "TEST: यह एक नमूना लाइन है, असली व्यक्ति नहीं।" : "TEST: a sample line, not a real person." } : {}) })) } } : {}),
      ...(m.portfolio ? { portfolio: { on: true, projects: m.portfolio.map((p) => ({ group: p.group, client: p.client, place: p.place, year: p.year, line: p.line })) } } : {}),
    });
    if (m.portfolio) {
      // Modules C: the owner's albums — the gallery's photos, in order, under these headings (as the editor's Photos stores them).
      const heads = m.portfolio.flatMap((p) => Array.from({ length: p.n }, () => p.group));
      // The build puts at most five photos in the gallery; the owner adds more later in Photos — here the trade's photos after the
      // products' own (products take all[6…]), so no photo is in a product and the gallery both.
      const gal = card.pages.flatMap((pg) => pg.blocks).find((b) => b.kind === "gallery");
      // A trade with few photos repeats them for its products, so skip any photo an item already wears (seen: office.jpg 3× on the
      // Hindi architect).
      const worn = new Set(cardItems(card).flatMap((i) => [i.imageUrl, ...(i.images ?? [])]).filter(Boolean));
      if (gal?.kind === "gallery") for (const u of all.slice(10)) if (gal.images.filter((i) => i.url).length < heads.length && !worn.has(u) && !gal.images.some((i) => i.url === u)) gal.images.push({ url: u, color: card.themeColor, label: "" });
      let k = 0;
      for (const pg of card.pages) for (const b of pg.blocks) if (b.kind === "gallery") for (const im of b.images) if (im.url && k < heads.length) im.group = heads[k++];
      if (k < heads.length) throw new Error(`${s.id}: only ${k} gallery photos for ${heads.length} album places`);
    }
    if (!modules) throw new Error(`${s.id}: modules came out empty`);
    if (m.portfolio && !projectsOf(card, modules.portfolio).length) throw new Error(`${s.id}: no album of 2+ photos for the portfolio`);
    if (m.packages && !modules.packages?.items.length) throw new Error(`${s.id}: no item of the card to show as a package`);
    if (m.property && !listingsOf(cardItems(card)).length) throw new Error(`${s.id}: no item of the card is read as a listing`);
    card.site = { ...card.site!, modules } as Card["site"];
  }
  // Modules C — batches, through cleanModules as api/site/status does (beside any modules B the shop has).
  if (s.batches) {
    const modules = cleanModules({ ...(card.site?.modules ?? {}), batches: { on: true, rows: BENCH_BATCHES[lang] } });
    if (modules?.batches?.rows.length !== BENCH_BATCHES[lang].length) throw new Error(`${s.id}: a TEST batch was lost in cleaning`);
    card.site = { ...card.site!, modules } as Card["site"];
  }
  return card;
}

mkdirSync(OUT, { recursive: true });
type Row = { id: string; name: string; trade: string; family: string; lang: "en" | "hi"; design: string; hard: string[];
  /** What the engine got wrong before anything is drawn (a finished design lost, …). */
  engine: string[];
  /** How full the site is (siteDepth: address, prices, reviews, photos, hours, about) — 100 minus 15 a missing thing. */
  fullness: number; missing: string[] };
const index: Row[] = [];
let failed = 0;
for (const s of SHOPS) {
  try {
    const card = build(s);
    writeFileSync(`${OUT}/${s.id}.json`, JSON.stringify(card));
    const adv = (card.site as { advanced?: { archetype?: string } } | undefined)?.advanced;
    const design = s.design === "basic" ? "Basic site" : s.design.startsWith("fix:") ? `Whole-page: ${s.design.slice(4)}` : `Premium: ${adv?.archetype ?? "?"}`;
    const engine: string[] = [];
    // What the renderer will really draw: the spec read back the way the page reads it (activeAdvanced → validateSpec).
    if (s.design.startsWith("fix:") && !activeAdvanced(card.site, card.username)?.seed.includes(`|fix:${s.design.slice(4)}`)) engine.push(`finished design "${s.design.slice(4)}" lost — the page falls back to the library design`);
    if (s.design !== "basic" && !activeAdvanced(card.site, card.username)) engine.push("Premium design not active");
    // A chosen look must reach the page: read back through validateSpec → cleanParts, which keeps only the looks this design has.
    for (const [k, v] of Object.entries(s.looks ?? {})) if ((activeAdvanced(card.site, card.username)?.parts as Record<string, unknown> | undefined)?.[k] !== v) engine.push(`look ${k}=${v} lost — the page draws the first look`);
    const notes = siteDepth(card);
    index.push({ id: s.id, name: s.name, trade: s.trade, family: s.family, lang: s.lang, design, hard: s.hard, engine, fullness: Math.max(0, 100 - 15 * notes.length), missing: notes.map((n) => n.en) });
    console.log(`ok   ${s.id.padEnd(16)} ${design}${engine.length ? `   ENGINE: ${engine.join("; ")}` : ""}   fullness ${Math.max(0, 100 - 15 * notes.length)}`);
  } catch (e) { failed++; console.log(`FAIL ${s.id.padEnd(16)} ${(e as Error).message?.slice(0, 160)}`); }
}
writeFileSync(`${OUT}/index.json`, JSON.stringify(index, null, 1));
console.log(`\n${index.length} TEST shops written to ${OUT}${failed ? ` — ${failed} failed` : ""}`);
