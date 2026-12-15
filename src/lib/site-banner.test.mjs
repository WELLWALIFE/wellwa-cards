// Run: node --test src/lib/site-banner.test.mjs
// The home banner's stored settings (lib/site-banner.ts): what may be stored, the two buttons, and what each design can draw.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { cleanBanner, bannerOf, bannerButtons, bannerCan, bannerAttrs, slideMs, bannerWarnings } = await jiti.import("./site-banner.ts");

const facts = {
  hi: false,
  whatsapp: { label: "Order on WhatsApp", href: "https://wa.me/911" },
  call: { label: "Call 98765 43210", href: "tel:9876543210" },
  map: "https://maps.example/x",
  pages: [{ id: "p1", slug: "collection", label: "Collection" }],
};
const auto = { primary: { label: "Order on WhatsApp", href: "https://wa.me/911", kind: "whatsapp" }, secondary: { label: "Call 98765 43210", href: "tel:9876543210", kind: "call" } };

test("nothing stored, or rubbish: no setting at all", () => {
  for (const v of [undefined, null, "", 3, [], {}, { side: "up", size: "m", height: "x", ink: "light", shade: "medium", speed: "4", phone: "http://x" }]) assert.equal(cleanBanner(v), null);
  assert.equal(bannerOf({ site: { enabled: true } }), null);
  assert.equal(bannerOf({}), null);
});

test("only listed values are kept; words are trimmed and capped", () => {
  const b = cleanBanner({ side: "right", place: "top", size: "l", height: "s", ink: "dark", shade: "deep", kicker: "  Since   1998 ", badge: "x".repeat(90), speed: 6.4, phone: "https://a.b/p.jpg", evil: "<script>" });
  assert.deepEqual(b, { side: "right", place: "top", size: "l", height: "s", ink: "dark", shade: "deep", kicker: "Since 1998", badge: "x".repeat(40), speed: 6, phone: "https://a.b/p.jpg" });
});

test("speed: 3–12 seconds, or 0 = no automatic change; anything else is no setting", () => {
  assert.equal(cleanBanner({ speed: 0 }).speed, 0);
  assert.equal(cleanBanner({ speed: 12 }).speed, 12);
  assert.equal(cleanBanner({ speed: 2 }), null);
  assert.equal(cleanBanner({ speed: 40 }), null);
  assert.equal(slideMs(null, 5500), 5500);
  assert.equal(slideMs({ speed: 8 }, 5500), 8000);
  assert.equal(slideMs({ speed: 0 }, 5500), 0);
});

test("a button that would open nothing is no setting", () => {
  assert.equal(cleanBanner({ btn1: { kind: "page" } }), null);
  assert.equal(cleanBanner({ btn1: { kind: "link", url: "javascript:alert(1)" } }), null);
  assert.equal(cleanBanner({ btn1: { kind: "bogus" } }), null);
  assert.deepEqual(cleanBanner({ btn1: { kind: "none", label: "x" } }), { btn1: { kind: "none" } });
  assert.deepEqual(cleanBanner({ btn2: { kind: "link", url: "https://shop.example/a", label: "Shop", page: "p1" } }), { btn2: { kind: "link", url: "https://shop.example/a", label: "Shop" } });
  assert.deepEqual(cleanBanner({ btn1: { label: "  Book   now " } }), { btn1: { label: "Book now" } });
});

test("no button stored: the website's own two buttons, the very same objects", () => {
  assert.equal(bannerButtons(null, facts, auto), auto);
  assert.equal(bannerButtons({ side: "left" }, facts, auto), auto);
});

test("the owner's words on the button the website picked", () => {
  const r = bannerButtons({ btn1: { label: "Book now" } }, facts, auto);
  assert.deepEqual(r.primary, { ...auto.primary, label: "Book now" });
  assert.deepEqual(r.secondary, auto.secondary);
});

test("each kind of button", () => {
  const r = bannerButtons({ btn1: { kind: "page", page: "p1" }, btn2: { kind: "map", label: "Find us" } }, facts, auto);
  assert.deepEqual(r.primary, { label: "Collection", href: "#collection", kind: "book" });
  assert.deepEqual(r.secondary, { label: "Find us", href: "https://maps.example/x", kind: "map" });
  const l = bannerButtons({ btn1: { kind: "call" }, btn2: { kind: "link", url: "https://shop.example/a", label: "Shop" } }, facts, auto);
  assert.equal(l.primary.kind, "call");
  assert.deepEqual(l.secondary, { label: "Shop", href: "https://shop.example/a", kind: "link" });
});

test("a button the card cannot back keeps the website's own (no number, page gone, no address)", () => {
  const bare = { hi: false, map: "", pages: [] };
  const r = bannerButtons({ btn1: { kind: "page", page: "gone" }, btn2: { kind: "map" } }, bare, auto);
  assert.deepEqual(r.primary, auto.primary);
  assert.deepEqual(r.secondary, auto.secondary);
  assert.deepEqual(bannerButtons({ btn1: { kind: "whatsapp" } }, bare, auto).primary, auto.primary);
});

test("removing: the second moves up; both removed = none; the same button twice is drawn once", () => {
  const up = bannerButtons({ btn1: { kind: "none" } }, facts, auto);
  assert.deepEqual(up.primary, auto.secondary);
  assert.equal(up.secondary, undefined);
  assert.equal(bannerButtons({ btn2: { kind: "none" } }, facts, auto).secondary, undefined);
  assert.equal(bannerButtons({ btn1: { kind: "none" }, btn2: { kind: "none" } }, facts, auto).none, true);
  const twice = bannerButtons({ btn1: { kind: "call" } }, facts, auto);
  assert.equal(twice.primary.kind, "call");
  assert.equal(twice.secondary, undefined);
});

test("what each design can draw", () => {
  assert.deepEqual(bannerCan("adv", "full-bleed").side, ["left", "center", "right"]);
  assert.equal(bannerCan("adv", "full-bleed").place, true);
  assert.deepEqual(bannerCan("adv", "split-frame").side, ["left", "right"]);
  assert.equal(bannerCan("adv", "split-frame").place, false);
  assert.deepEqual(bannerCan("adv", "glass-card").side, []);
  assert.equal(bannerCan("adv", "glass-card").size, true);
  assert.equal(bannerCan("adv", "storefront").buttons, false);
  assert.equal(bannerCan("whole").size, false);
  assert.equal(bannerCan("basic").buttons, true);
  assert.equal(bannerCan("basic").badge, false);
});

test("only what the design can draw reaches the page", () => {
  const b = { side: "center", place: "top", size: "l", height: "s", ink: "dark", shade: "deep" };
  assert.deepEqual(bannerAttrs(b, bannerCan("adv", "full-bleed")), { "data-side": "center", "data-place": "top", "data-size": "l", "data-h": "s", "data-ink": "dark", "data-shade": "deep" });
  assert.deepEqual(bannerAttrs(b, bannerCan("adv", "split-frame")), { "data-size": "l" });
  assert.deepEqual(bannerAttrs({ side: "right" }, bannerCan("adv", "split-frame")), { "data-side": "right" });
  assert.equal(bannerAttrs(b, bannerCan("whole")), null);
  assert.equal(bannerAttrs(null, bannerCan("adv", "full-bleed")), null);
  assert.equal(bannerAttrs({ badge: "Sale" }, bannerCan("adv", "full-bleed")), null);
});

test("long lines are named", () => {
  assert.deepEqual(bannerWarnings({ headline: "Short", sub: "Fine" }), {});
  assert.deepEqual(bannerWarnings({ headline: "x".repeat(60), sub: "y".repeat(200) }), { headline: "long", sub: "long" });
});
