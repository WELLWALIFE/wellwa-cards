// Run: node --test src/lib/print-kit.test.mjs
// The brochure and the standee print the card's own facts — six items at most, prices only where the card has one, text escaped.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const P = await jiti.import("./print-kit.ts");

const items = Array.from({ length: 8 }, (_, i) => ({ name: `Sweet ${i + 1}`, price: i === 1 ? "" : `₹${100 + i}`, images: i === 0 ? ["https://example.com/a.jpg"] : [], features: [], specs: [] }));
const card = (over = {}) => ({
  id: "1", username: "test-sweets", name: "Ramesh", company: "TEST <Sharma> Sweets", jobTitle: "Sweet shop", tagline: "Fresh daily", about: "Since our family began.",
  avatarColor: "#000", themeColor: "#aa3300", template: "classic", verified: false, plan: "free", active: true, views: 0, createdAt: "",
  links: [{ id: "w", type: "whatsapp", label: "", value: "9876543210" }],
  pages: [{ id: "p", slug: "home", label: "Home", blocks: [
    { id: "x", kind: "product", title: "Sweets", items },
    { id: "h", kind: "hours", title: "Hours", rows: [{ day: "Mon–Sun", time: "9 am – 9 pm" }] },
  ] }],
  seo: { city: "Rewari", categoryKey: "sweets" },
  coverUrl: "http://insecure.example.com/cover.jpg",
  site: { hero: { headline: "", sub: "", imageUrl: "https://example.com/banner.jpg" } },
  ...over,
});
const URL_ = "https://shubhora.com/c/test-sweets";

test("facts: six items, the card's prices, the banner, a food trade is a menu", () => {
  const f = P.printFacts(card(), URL_);
  assert.equal(f.items.length, 6);
  assert.equal(f.items[0].price, "₹100");
  assert.equal(f.items[1].price, "", "no price invented");
  assert.equal(f.banner, "https://example.com/banner.jpg");
  assert.equal(f.what, "menu");
  assert.equal(f.hindi, false);
});

test("only https or small raster pictures are printed", () => {
  assert.equal(P.printablePic("http://x.com/a.jpg"), "");
  assert.equal(P.printablePic("https://x.com/a.svg"), "");
  assert.equal(P.printablePic("data:image/svg+xml;base64,AAA"), "");
  assert.equal(P.printablePic("data:image/png;base64,AAA"), "data:image/png;base64,AAA");
  const f = P.printFacts(card({ site: {} }), URL_);
  assert.equal(f.banner, "https://example.com/a.jpg", "the http cover is skipped for the first product photo");
});

test("brochure: two pages, escaped text, QR and the site address", () => {
  const html = P.brochureHtml(P.printFacts(card(), URL_), "data:image/png;base64,QR");
  assert.equal((html.match(/<section class="pg">/g) ?? []).length, 2);
  assert.match(html, /TEST &lt;Sharma&gt; Sweets/);
  assert.doesNotMatch(html, /TEST <Sharma>/);
  assert.match(html, /data:image\/png;base64,QR/);
  assert.match(html, /shubhora\.com\/c\/test-sweets/);
  assert.match(html, /Our menu/);
  assert.match(html, /9 am – 9 pm/);
  assert.doesNotMatch(html, /Sweet 7/, "the seventh item is left out");
});

test("standee: the scan line follows the trade and the card's language, the WhatsApp number shown", () => {
  const en = P.standeeHtml(P.printFacts(card(), URL_), "data:image/png;base64,QR", "a5");
  assert.match(en, /Scan to see our menu/);
  assert.match(en, /size:A5/);
  assert.match(en, /WhatsApp \+91 98765 43210/);
  const services = card({ language: "hi", seo: { city: "Rewari", categoryKey: "salon" }, pages: [{ id: "p", slug: "home", label: "Home", blocks: [{ id: "s", kind: "services", title: "S", items: [{ name: "Haircut", desc: "" }] }] }] });
  const hi = P.standeeHtml(P.printFacts(services, URL_), "q", "a4");
  assert.match(hi, /हमारी सेवाएँ देखने के लिए स्कैन करें/);
  assert.match(hi, /size:A4/);
  const none = P.standeeHtml(P.printFacts(card({ links: [] }), URL_), "q");
  assert.doesNotMatch(none, /WhatsApp/);
});

test("steps and sample products are not printed as offers (seen live: '1. Explore the collection')", () => {
  const f = P.printFacts(card({ pages: [{ id: "p", slug: "home", label: "Home", blocks: [
    { id: "x", kind: "product", title: "Sarees", items: [{ name: "Silk saree", price: "₹2499" }, { name: "Sample saree", price: "", sample: true }] },
    { id: "s", kind: "services", title: "Services", items: [{ name: "Tailoring", desc: "" }, { name: "1. Explore the collection", desc: "" }, { name: "2) Pick", desc: "" }] },
    { id: "w", kind: "services", title: "How we work", items: [{ name: "Visit the shop", desc: "" }] },
    { id: "o", kind: "services", title: "How to shop", items: [{ name: "Message us", desc: "" }] },
  ] }] }), URL_);
  assert.deepEqual(f.items.map((i) => i.name), ["Silk saree", "Tailoring"]);
});
