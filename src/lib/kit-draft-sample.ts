// The sample shop Super Admin → Kit inbox draws every drafted section on (Phase 7, docs/kit-grows.md): a TEST sweet shop with every
// list a recipe can read filled in, so a recipe shows all it can do. Not a real business, never stored, never on a customer's site.
// Its "photos" are flat colour tiles made here (data: URIs) — no file, no request.
import type { RecipeContent } from "./kit-recipe";

const tile = (a: string, b: string, word: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="800" height="800" fill="url(#g)"/><text x="400" y="420" text-anchor="middle" font-family="sans-serif" font-size="44" fill="rgba(255,255,255,.82)">${word}</text></svg>`)}`;

const P = {
  cover: tile("#b23a17", "#e9a13b", "TEST photo · shop"),
  about: tile("#7a4a2b", "#d9a066", "TEST photo · kitchen"),
  g1: tile("#8c2f39", "#f2a65a", "TEST photo · counter"),
  g2: tile("#40513b", "#9dc08b", "TEST photo · sweets"),
  g3: tile("#35477d", "#a5b4e0", "TEST photo · boxes"),
  i1: tile("#c58940", "#f7e1ae", "TEST · Kaju Katli"),
  i2: tile("#d2691e", "#ffd08a", "TEST · Laddu"),
  i3: tile("#a0522d", "#eec9a3", "TEST · Samosa"),
};

export const SAMPLE_SHOP: RecipeContent = {
  name: "TEST Sharma Sweets",
  hm: { headline: "Fresh every morning", sub: "Sweets and namkeen made in our own kitchen, the way the family has always made them.", photo: { src: P.cover } },
  facts: [{ value: "1987", label: "Serving since" }, { value: "60+", label: "Sweets and snacks" }, { value: "4.8 ★", label: "Customer rating" }, { value: "7 days", label: "Open all week" }],
  highlights: ["Pure desi ghee", "Made fresh every morning", "Home delivery in the city", "Bulk orders for weddings", "Sugar-free options"],
  about: { title: "Three generations, one kitchen", paras: ["What began as a small counter in the main bazaar is today the sweet shop families come back to for every festival. The recipes have not changed; only the queue has grown."], image: P.about },
  offerings: {
    title: "Our sweets",
    items: [
      { name: "Kaju Katli", desc: "Thin, soft and finished with silver leaf", price: "₹980 / kg", images: [P.i1], no: 1 },
      { name: "Motichoor Laddu", desc: "Fine boondi, roasted in ghee", price: "₹520 / kg", images: [P.i2], no: 2 },
      { name: "Punjabi Samosa", desc: "Hot from eight in the morning", price: "₹18", images: [P.i3], no: 3 },
      { name: "Festival gift box", desc: "Packed to order, any mix of sweets", images: [], no: 4 },
    ],
  },
  steps: [{ name: "Send your list", desc: "On WhatsApp or at the counter" }, { name: "We pack it fresh", desc: "The same morning" }, { name: "Pick up or delivery", desc: "Anywhere in the city" }],
  gallery: [{ url: P.g1, label: "The counter" }, { url: P.g2, label: "This morning's trays" }, { url: P.g3, label: "Gift boxes" }],
  reviews: { items: [{ name: "Asha Verma", text: "The laddus taste exactly as they did when I was a child." }, { name: "Ravi Kumar", text: "Ordered for my sister's wedding — everything on time and fresh." }] },
  faq: [
    { q: "Do you deliver?", a: "Yes, anywhere in the city. Send your list on WhatsApp." },
    { q: "Can I order for a wedding?", a: "Yes. Tell us two days before and we make it fresh." },
    { q: "Are there sugar-free sweets?", a: "Yes, a small range is made every day." },
    { q: "Is the shop open on Sunday?", a: "Yes, until two in the afternoon." },
  ],
  visit: { address: "Main Bazaar, TEST City", mapUrl: "https://maps.google.com/?q=Main+Bazaar", hours: [{ day: "Mon – Sat", time: "8 am – 9 pm" }, { day: "Sunday", time: "8 am – 2 pm" }] },
};

/** The same kind of shop written by a Hindi owner: long Devanagari words, matras above and below the line, Hindi item names. The
 *  bench draws every draft on it in Hindi, so a recipe whose own words have no Hindi shows up as "English heading on a Hindi page". */
export const SAMPLE_SHOP_HI: RecipeContent = {
  name: "TEST शर्मा मिष्ठान्न भंडार",
  hm: { headline: "हर सुबह ताज़ा", sub: "मिठाई और नमकीन अपनी ही रसोई में, वैसे ही जैसे परिवार हमेशा से बनाता आया है।", photo: { src: P.cover } },
  facts: [{ value: "1987", label: "से सेवा में" }, { value: "60+", label: "मिठाइयाँ और नमकीन" }, { value: "4.8 ★", label: "ग्राहकों की रेटिंग" }, { value: "7 दिन", label: "पूरे हफ़्ते खुला" }],
  highlights: ["शुद्ध देसी घी", "हर सुबह ताज़ा बनता है", "शहर में होम डिलीवरी", "शादी-ब्याह के थोक ऑर्डर", "बिना चीनी की मिठाइयाँ भी"],
  about: { title: "तीन पीढ़ियाँ, एक रसोई", paras: ["मेन बाज़ार के एक छोटे काउंटर से शुरू हुई यह दुकान आज हर त्योहार पर परिवारों की पहली पसंद है। रेसिपी वही हैं; बस कतार लंबी हो गई है।"], image: P.about },
  offerings: {
    title: "हमारी मिठाइयाँ",
    items: [
      { name: "काजू कतली", desc: "पतली, नरम और चाँदी के वर्क के साथ", price: "₹980 / किलो", images: [P.i1], no: 1 },
      { name: "मोतीचूर के लड्डू", desc: "बारीक बूंदी, घी में भुनी हुई", price: "₹520 / किलो", images: [P.i2], no: 2 },
      { name: "पंजाबी समोसा", desc: "सुबह आठ बजे से गरमागरम", price: "₹18", images: [P.i3], no: 3 },
      { name: "त्योहार का उपहार डिब्बा", desc: "आपकी पसंद की मिठाइयों से ऑर्डर पर पैक", images: [], no: 4 },
    ],
  },
  steps: [{ name: "अपनी लिस्ट भेजिए", desc: "WhatsApp पर या काउंटर पर" }, { name: "हम ताज़ा पैक करते हैं", desc: "उसी सुबह" }, { name: "खुद ले जाइए या डिलीवरी", desc: "शहर में कहीं भी" }],
  gallery: [{ url: P.g1, label: "काउंटर" }, { url: P.g2, label: "आज सुबह की थालियाँ" }, { url: P.g3, label: "उपहार के डिब्बे" }],
  reviews: { items: [{ name: "आशा वर्मा", text: "लड्डू का स्वाद बिल्कुल वैसा ही है जैसा बचपन में था।" }, { name: "रवि कुमार", text: "बहन की शादी के लिए ऑर्डर किया — सब कुछ समय पर और ताज़ा।" }] },
  faq: [
    { q: "क्या आप डिलीवरी करते हैं?", a: "हाँ, शहर में कहीं भी। अपनी लिस्ट WhatsApp पर भेजिए।" },
    { q: "क्या शादी के लिए ऑर्डर दे सकते हैं?", a: "हाँ। दो दिन पहले बता दीजिए, हम ताज़ा बनाते हैं।" },
    { q: "क्या बिना चीनी की मिठाई मिलती है?", a: "हाँ, रोज़ थोड़ी मात्रा में बनती है।" },
    { q: "क्या रविवार को दुकान खुली रहती है?", a: "हाँ, दोपहर दो बजे तक।" },
  ],
  visit: { address: "मेन बाज़ार, TEST शहर", mapUrl: "https://maps.google.com/?q=Main+Bazaar", hours: [{ day: "सोम – शनि", time: "सुबह 8 – रात 9" }, { day: "रविवार", time: "सुबह 8 – दोपहर 2" }] },
};

/** A shop that has filled in almost nothing: three services with no photo and no price, two good-to-know lines, one fact, no
 *  gallery, no reviews, no questions, no timings. Most recipes draw little or nothing here — the bench checks that what IS drawn
 *  still stands (no empty band, no heading over nothing), and that "nothing" is a clean nothing. */
export const SAMPLE_SHOP_SPARSE: RecipeContent = {
  name: "TEST Gupta Electric Works",
  hm: { headline: "Wiring and repairs, done the same day", sub: "House wiring, fans, inverters and motor repair." },
  facts: [{ value: "2015", label: "Working since" }],
  highlights: ["Home visits", "Bill with every job"],
  about: { title: "About us", paras: ["A small electric shop that answers the phone and comes on time."] },
  offerings: {
    title: "What we do",
    items: [
      { name: "House wiring", images: [], no: 1 },
      { name: "Fan and cooler repair", desc: "At your home or at the shop", images: [], no: 2 },
      { name: "Inverter and battery service", images: [], no: 3 },
    ],
  },
  steps: [],
  gallery: [],
  reviews: { items: [] },
  faq: [],
  visit: { address: "Station Road, TEST City", mapUrl: "", hours: [] },
};

/** The shops the bench draws a draft on, in this order. `must`: a draft that draws nothing on this shop fails (the full shops have
 *  every list, so a recipe that is empty there is empty everywhere); on the sparse one "nothing drawn" is right and is not scored. */
export type BenchShop = { key: "full" | "hindi" | "sparse"; label: string; hi: boolean; must: boolean; c: RecipeContent; own: string[] };
const ownOf = (c: RecipeContent) => [c.name, ...(c.offerings?.items.map((i) => i.name) ?? []), c.about?.title ?? "", c.offerings?.title ?? "", c.hm.headline].map((s) => s.trim().toLowerCase()).filter(Boolean);
export const BENCH_SHOPS: BenchShop[] = [
  { key: "full", label: "Full shop (English)", hi: false, must: true, c: SAMPLE_SHOP, own: ownOf(SAMPLE_SHOP) },
  { key: "hindi", label: "Full shop (Hindi)", hi: true, must: true, c: SAMPLE_SHOP_HI, own: ownOf(SAMPLE_SHOP_HI) },
  { key: "sparse", label: "Sparse shop (few items, no photos)", hi: false, must: false, c: SAMPLE_SHOP_SPARSE, own: ownOf(SAMPLE_SHOP_SPARSE) },
];
