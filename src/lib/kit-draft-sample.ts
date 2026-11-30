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
