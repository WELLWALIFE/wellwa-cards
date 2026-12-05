// Run: node --test src/lib/area-pages.test.mjs
// Area landing pages (round 6, Google): only the owner's own places, clean addresses, a unique title, and noindex when the card has too little.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const a = await jiti.import("./area-pages.ts");

const card = (over = {}) => ({
  username: "test-rao-motors", name: "Vikas Rao", company: "TEST Rao Motors", jobTitle: "Electric scooter dealer", tagline: "", about: "", language: "en",
  links: [{ type: "phone", value: "+91 98100 00000" }, { type: "whatsapp", value: "9810000000" }],
  seo: { city: "Rewari", areas: ["Gurgaon", "Dharuhera", "Rewari", "Sector 14, Gurgaon", "gurgaon"], category: "Electric scooter dealer / showroom" },
  pages: [{ id: "h", slug: "home", label: "Home", blocks: [
    { id: "l", kind: "location", title: "Visit", address: "Shop 4, Circular Road, Rewari, Haryana 123401", mapUrl: "https://maps.google.com/?q=28.19,76.62" },
    { id: "s", kind: "services", title: "Services", items: [{ name: "Test rides", desc: "" }, { name: "Battery service", desc: "" }] },
    { id: "p", kind: "product", title: "Scooters", items: [{ name: "Sample scooter", price: "", desc: "", sample: true }] },
  ] }],
  ...over,
});

test("slugs: clean Latin, Hindi keeps its letters, never empty for a real name", () => {
  assert.equal(a.areaSlug("Sector 14, Gurgaon"), "sector-14-gurgaon");
  assert.equal(a.areaSlug("  DLF Phase-3 "), "dlf-phase-3");
  assert.equal(a.areaSlug("Gurgaon"), "gurgaon");
  assert.equal(a.areaSlug("सोहना रोड"), "सोहना-रोड");
  assert.equal(a.areaSlug("Café Lane"), "cafe-lane");
  assert.equal(a.areaSlug(""), "");
});

test("page list: the city first, then the owner's areas once each, the city never twice", () => {
  const l = a.areaList(card());
  assert.deepEqual(l.map((x) => x.slug), ["rewari", "gurgaon", "dharuhera", "sector-14-gurgaon"]);
  assert.equal(l[0].city, true);
  assert.equal(l.filter((x) => x.city).length, 1);
});

test("page list: no areas beyond the city → no area pages at all", () => {
  assert.deepEqual(a.areaList(card({ seo: { city: "Rewari", areas: ["Rewari"] } })), []);
  assert.deepEqual(a.areaList(card({ seo: { city: "Rewari" } })), []);
});

test("page list: reach words are never areas (seen live: 'IT in Online', 'Sarees in All India')", () => {
  assert.deepEqual(a.areaList(card({ seo: { city: "Ajmer", areas: ["All India"] } })), []);
  assert.deepEqual(a.areaList(card({ seo: { city: "Gurgaon", areas: ["Online", "Worldwide", "Pan India"] } })), []);
  assert.deepEqual(a.areaList(card({ seo: { city: "All India", areas: ["Online"] } })), []);
  assert.deepEqual(a.areaList(card({ seo: { city: "Rewari", areas: ["All India", "Dharuhera"] } })).map((x) => x.slug), ["rewari", "dharuhera"]);
  assert.equal(a.isRealPlace("पूरा भारत"), false);
  assert.equal(a.isRealPlace("Sohna Road"), true);
});

test("page list: at most 10 areas plus the city", () => {
  const areas = Array.from({ length: 14 }, (_, i) => `Area ${i + 1}`);
  const l = a.areaList(card({ seo: { city: "Rewari", areas } }));
  assert.equal(l.length, 11);
});

test("findArea: only a listed place; percent-encoded Hindi works", () => {
  const c = card({ seo: { city: "रेवाड़ी", areas: ["सोहना रोड"] } });
  assert.equal(a.findArea(card(), "gurgaon")?.name, "Gurgaon");
  assert.equal(a.findArea(card(), "jaipur"), null);
  assert.equal(a.findArea(c, encodeURIComponent("सोहना-रोड"))?.name, "सोहना रोड");
});

test("title, heading and description name the trade, the place and the business", () => {
  const c = card();
  const g = a.findArea(c, "gurgaon");
  assert.equal(a.areaTitle(c, g), "Electric scooter dealer in Gurgaon — TEST Rao Motors");
  assert.ok(a.areaTitle(c, g).length <= 70);
  const d = a.areaDescription(c, g);
  assert.match(d, /serves customers in Gurgaon from Rewari/);
  assert.match(d, /Test rides/);
  assert.doesNotMatch(d, /Sample scooter/);
  assert.ok(d.length <= 160);
  // Each place its own title.
  const titles = a.areaList(c).map((x) => a.areaTitle(c, x));
  assert.equal(new Set(titles).size, titles.length);
});

test("a Hindi site speaks Hindi", () => {
  const c = card({ language: "hi" });
  const g = a.findArea(c, "gurgaon");
  assert.equal(a.areaTitle(c, g), "Gurgaon में Electric scooter dealer — TEST Rao Motors");
  assert.match(a.areaServesLine(c, g), /में सेवा देता है/);
});

test("enough to index: address, phone and 2 real offers; each missing one named", () => {
  assert.deepEqual(a.areaEnough(card()), { ok: true, missing: [] });
  const thin = card({ links: [], pages: [{ id: "h", slug: "home", label: "Home", blocks: [{ id: "s", kind: "services", title: "S", items: [{ name: "One", desc: "" }] }] }] });
  assert.deepEqual(a.areaEnough(thin).missing.sort(), ["address", "offers", "phone"]);
  // Sample products are not offers.
  const samples = card({ pages: [{ ...card().pages[0], blocks: card().pages[0].blocks.filter((b) => b.kind !== "services") }] });
  assert.ok(a.areaEnough(samples).missing.includes("offers"));
  assert.deepEqual(a.areaUrls("https://x.in", thin), []);
});

test("urls and directions", () => {
  const c = card();
  assert.deepEqual(a.areaUrls("https://raomotors.in", c).slice(0, 2), ["https://raomotors.in/in/rewari", "https://raomotors.in/in/gurgaon"]);
  assert.equal(a.directionsHref(c), "https://www.google.com/maps/dir/?api=1&destination=28.19,76.62");
  const noPin = card({ pages: [{ ...card().pages[0], blocks: [{ id: "l", kind: "location", title: "", address: "Shop 4, Rewari" }] }] });
  assert.equal(a.directionsHref(noPin), "https://www.google.com/maps/dir/?api=1&destination=Shop%204%2C%20Rewari");
});

test("switch is off by default", () => {
  const was = process.env.AREA_PAGES;
  delete process.env.AREA_PAGES;
  assert.equal(a.areaPagesOn(), false);
  process.env.AREA_PAGES = "1";
  assert.equal(a.areaPagesOn(), true);
  if (was === undefined) delete process.env.AREA_PAGES; else process.env.AREA_PAGES = was;
});
