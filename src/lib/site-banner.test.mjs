// Run: node --test src/lib/site-banner.test.mjs
// The home banner's stored settings (lib/site-banner.ts): what may be stored, the two buttons, and what each design can draw.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { cleanBanner, bannerOf, bannerButtons, ownButtons, bannerCan, bannerAttrs, slideMs, bannerWarnings } = await jiti.import("./site-banner.ts");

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
  assert.equal(bannerCan("adv", "storefront").buttons, true);
  // a whole-page design places its words itself; the rest of its banner is the owner's, as in every other design (28 Dec 2026)
  const whole = bannerCan("whole");
  for (const k of ["size", "buttons", "kicker", "badge", "speed", "phone"]) assert.equal(whole[k], true, k);
  for (const k of ["place", "height", "ink", "shade"]) assert.equal(whole[k], false, k);
  assert.deepEqual(whole.side, []);
  assert.equal(bannerCan("basic").buttons, true);
  assert.equal(bannerCan("basic").badge, false);
});

test("only what the design can draw reaches the page", () => {
  const b = { side: "center", place: "top", size: "l", height: "s", ink: "dark", shade: "deep" };
  assert.deepEqual(bannerAttrs(b, bannerCan("adv", "full-bleed")), { "data-side": "center", "data-place": "top", "data-size": "l", "data-h": "s", "data-ink": "dark", "data-shade": "deep" });
  assert.deepEqual(bannerAttrs(b, bannerCan("adv", "split-frame")), { "data-size": "l" });
  assert.deepEqual(bannerAttrs({ side: "right" }, bannerCan("adv", "split-frame")), { "data-side": "right" });
  assert.deepEqual(bannerAttrs(b, bannerCan("whole")), { "data-size": "l" });
  assert.equal(bannerAttrs({ side: "center", height: "s" }, bannerCan("whole")), null);
  assert.equal(bannerAttrs(null, bannerCan("adv", "full-bleed")), null);
  assert.equal(bannerAttrs({ badge: "Sale" }, bannerCan("adv", "full-bleed")), null);
});

test("a design that draws its own two buttons changes only the one the owner set", () => {
  assert.equal(ownButtons(null, facts), null);
  assert.equal(ownButtons({ badge: "Sale" }, facts), null);
  assert.deepEqual(ownButtons({ btn1: { label: "Book now" } }, facts), { one: { label: "Book now" } });
  assert.deepEqual(ownButtons({ btn2: { kind: "page", page: "p1" } }, facts), { two: { cta: { label: "Collection", href: "#collection", kind: "book" } } });
  assert.deepEqual(ownButtons({ btn1: { kind: "none" }, btn2: { kind: "call", label: "Ring us" } }, facts), { one: { none: true }, two: { cta: { label: "Ring us", href: "tel:9876543210", kind: "call" } } });
  // the card cannot back it (the page is gone, no number): the design keeps its own button
  assert.equal(ownButtons({ btn1: { kind: "page", page: "gone" } }, facts), null);
});

test("long lines are named", () => {
  assert.deepEqual(bannerWarnings({ headline: "Short", sub: "Fine" }), {});
  assert.deepEqual(bannerWarnings({ headline: "x".repeat(60), sub: "y".repeat(200) }), { headline: "long", sub: "long" });
});

test("where a design puts the words by itself (the choice shown as picked)", () => {
  assert.deepEqual(bannerCan("adv", "full-bleed").home, { side: "left", place: "bottom" });
  assert.deepEqual(bannerCan("adv", "storefront").home, { side: "center", place: "bottom" });
  assert.deepEqual(bannerCan("adv", "split-frame").home, { side: "left", place: "bottom" });
  assert.deepEqual(bannerCan("whole").home, { side: "left", place: "bottom" });
});

test("a retired design reads the rules of the design it is drawn as (never its old ones)", () => {
  assert.deepEqual(bannerCan("adv", "parallax-collage"), bannerCan("adv", "mosaic"));
  assert.equal(bannerCan("adv", "parallax-collage").height, false);
  assert.deepEqual(bannerCan("adv", "pinned-story"), bannerCan("adv", "full-bleed"));
  assert.deepEqual(bannerCan("adv", "kinetic-type"), bannerCan("adv", "editorial-marquee"));
  assert.deepEqual(bannerCan("adv", "video-first"), bannerCan("adv", "editorial-marquee"));
  // already resolved: the same answer
  assert.deepEqual(bannerCan("adv", "mosaic"), bannerCan("adv", "mosaic"));
  assert.equal(bannerAttrs({ height: "l" }, bannerCan("adv", "parallax-collage")), null);
});

/* ---------- one sliding banner's own place for its words ---------- */
test("a sliding banner: its own side / place win over the one set for all; nothing set anywhere = no attribute", async () => {
  const { cleanSlideSpot, slideAttrs } = await jiti.import("./site-banner.ts");
  const can = bannerCan("adv", "full-bleed");
  assert.deepEqual(cleanSlideSpot({ side: "right", place: "top", headline: "x" }), { side: "right", place: "top" });
  assert.deepEqual(cleanSlideSpot({ side: "up", place: 3 }), {});
  assert.deepEqual(cleanSlideSpot(null), {});
  assert.equal(slideAttrs(null, { headline: "x" }, can), null);
  assert.deepEqual(slideAttrs(null, { side: "right" }, can), { "data-side": "right" });
  assert.deepEqual(slideAttrs({ side: "left", place: "bottom", size: "l" }, { side: "right" }, can), { "data-side": "right", "data-place": "bottom", "data-size": "l" });
  assert.deepEqual(slideAttrs({ side: "left", size: "l" }, {}, can), bannerAttrs({ side: "left", size: "l" }, can));
  // a design that cannot move its words draws none of it
  assert.equal(slideAttrs(null, { side: "right", place: "top" }, bannerCan("adv", "kinetic-type")), null);
  assert.deepEqual(slideAttrs(null, { side: "center" }, bannerCan("adv", "split-frame")), null);
});

/* ---------- the banner of the other pages (CardPage.head) ---------- */
const { cleanPageHead, pageHeadAttrs, pageHeadBtn, spreadHeadLook, headLookDiffers, headKindDrawn } = await jiti.import("./site-banner.ts");

test("page head: old fields are kept as they were; junk is dropped", () => {
  assert.deepEqual(cleanPageHead({ photo: "/a.jpg", noPhoto: true, line: "  Hello  ", kind: "split", focus: "50% 12%" }), { focus: "50% 12%", photo: "/a.jpg", noPhoto: true, line: "Hello", kind: "split" });
  assert.equal(cleanPageHead({ photo: "javascript:x", kind: "zzz", focus: "top", noPhoto: false, line: "" }), null);
  assert.equal(cleanPageHead(null), null);
  assert.deepEqual(cleanPageHead({ side: "right", size: "l", height: "m", extra: 1 }), { side: "right", size: "l", height: "m" });
  assert.equal(cleanPageHead({ side: "up", size: "m", height: "xl" }), null);
});

test("page head: a button is kept only when it does something", () => {
  assert.deepEqual(cleanPageHead({ btn: { kind: "whatsapp", label: " Ask us " } }).btn, { kind: "whatsapp", label: "Ask us" });
  assert.deepEqual(cleanPageHead({ btn: { kind: "none", label: "x" } }), { btn: { kind: "none" } });
  assert.equal(cleanPageHead({ btn: { label: "Hi" } }), null);
  assert.equal(cleanPageHead({ btn: { kind: "link", url: "nope" } }), null);
  assert.equal(cleanPageHead({ btn: { kind: "page" } }), null);
});

test("page head: nothing set writes no attribute; a photo card swaps instead of moving the words", () => {
  assert.equal(pageHeadAttrs(null, "ink"), null);
  assert.equal(pageHeadAttrs({ photo: "/a.jpg", line: "x", kind: "ink" }, "ink"), null);
  assert.deepEqual(pageHeadAttrs({ side: "center", size: "s", height: "l" }, "ink"), { "data-side": "center", "data-size": "s", "data-h": "l" });
  assert.deepEqual(pageHeadAttrs({ side: "right" }, "split"), { "data-swap": "1" });
  assert.equal(pageHeadAttrs({ side: "left" }, "split"), null);
  assert.equal(pageHeadAttrs({ side: "center" }, "split"), null);
});

test("page head: the shape drawn — the owner's pick, his photo over a letters-only design, letters when a photo card has no picture", () => {
  assert.equal(headKindDrawn(undefined, "poster", true), "poster");
  assert.equal(headKindDrawn({ photo: "/a.jpg" }, "type", true), "ink");
  assert.equal(headKindDrawn({ photo: "/a.jpg", noPhoto: true }, "type", false), "type");
  assert.equal(headKindDrawn({ kind: "split" }, "ink", false), "type");
  assert.equal(headKindDrawn({}, "split", true), "split");
  assert.equal(headKindDrawn({ kind: "poster" }, "split", true), "poster");
  // A photo page (the Gallery, a page that opens with its gallery) shows its photo on a letters-only design; the owner's "no photo" and own shape win.
  assert.equal(headKindDrawn(undefined, "type", true, true), "ink");
  assert.equal(headKindDrawn(undefined, "poster", true, true), "ink");
  assert.equal(headKindDrawn(undefined, "type", false, true), "type");
  assert.equal(headKindDrawn({ noPhoto: true }, "type", false, true), "type");
  assert.equal(headKindDrawn({ kind: "type" }, "type", true, true), "type");
  assert.equal(headKindDrawn(undefined, "split", true, true), "split");
  assert.equal(headKindDrawn(undefined, "type", true), "type");
});

test("page head: the button is drawn only when the card can back it, and never opens its own page", () => {
  const f = { hi: false, whatsapp: { label: "Chat on WhatsApp", href: "https://wa.me/1" }, map: "", pages: [{ id: "p1", slug: "about", label: "About" }, { id: "p2", slug: "shop", label: "Shop" }] };
  assert.equal(pageHeadBtn(null, f), null);
  assert.equal(pageHeadBtn({ line: "x" }, f), null);
  assert.deepEqual(pageHeadBtn({ btn: { kind: "whatsapp", label: "Ask" } }, f), { label: "Ask", href: "https://wa.me/1", kind: "whatsapp" });
  assert.equal(pageHeadBtn({ btn: { kind: "call" } }, f), null);
  assert.equal(pageHeadBtn({ btn: { kind: "none" } }, f), null);
  assert.equal(pageHeadBtn({ btn: { kind: "map" } }, f), null);
  assert.deepEqual(pageHeadBtn({ btn: { kind: "page", page: "p2" } }, f, "about"), { label: "Shop", href: "#shop", kind: "book" });
  assert.equal(pageHeadBtn({ btn: { kind: "page", page: "p1" } }, f, "about"), null);
  assert.equal(pageHeadBtn({ btn: { kind: "page", page: "gone" } }, f, "about"), null);
});

test("use this look on all pages: the look is copied, words / photo / button stay, Home is never touched", () => {
  const pages = [
    { slug: "home", head: undefined },
    { slug: "about", head: { kind: "ink", side: "center", size: "l", line: "About us", photo: "/a.jpg" } },
    { slug: "shop", head: { kind: "type", height: "s", line: "Shop", btn: { kind: "whatsapp" } } },
    { slug: "contact" },
  ];
  assert.equal(headLookDiffers(pages, "about", "home"), true);
  const out = spreadHeadLook(pages, "about", "home");
  assert.equal(out[0], pages[0]); assert.equal(out[1], pages[1]);
  assert.deepEqual(out[2].head, { kind: "ink", line: "Shop", btn: { kind: "whatsapp" }, side: "center", size: "l" });
  assert.deepEqual(out[3].head, { kind: "ink", side: "center", size: "l" });
  assert.equal(headLookDiffers(out, "about", "home"), false);
  // a page with no look of its own takes every other page back to the design's own
  const back = spreadHeadLook(out, "contact2", "home");
  assert.equal("head" in back[3], false);
  assert.deepEqual(back[2].head, { line: "Shop", btn: { kind: "whatsapp" } });
});

test("opensWithPhotos: the first section with anything in it is a gallery", async () => {
  const { opensWithPhotos } = await jiti.import("./site-banner.ts");
  const gal = { kind: "gallery", title: "", images: [{ url: "/a.jpg", color: "", label: "" }] };
  assert.equal(opensWithPhotos([gal, { kind: "story", title: "x", items: [{ title: "y" }] }]), true);
  assert.equal(opensWithPhotos([{ kind: "gallery", title: "", images: [] }, gal]), true);
  assert.equal(opensWithPhotos([{ kind: "about", title: "", body: "We make…" }, gal]), false);
  assert.equal(opensWithPhotos([]), false);
});

test("a printed poster in the banner is drawn whole, never cropped (owner, 21 Dec 2026: astroauragurukul.com top line under the menu)", async () => {
  const { heroModel } = await jiti.import("./site-hero.ts");
  const poster = "https://x.supabase.co/storage/v1/object/public/m/wide-1.jpg";
  const base = { id: "c", username: "u", name: "Astroaura", pages: [{ id: "p", slug: "home", label: "Home", blocks: [] }], links: [], coverUrl: poster };
  assert.equal(heroModel({ ...base, site: { enabled: true, photoKinds: { [poster]: "poster" } } }, "en").photo?.whole, true);
  assert.equal(heroModel({ ...base, site: { enabled: true, photoKinds: { [poster]: "photo" } } }, "en").photo?.whole, undefined);
  assert.equal(heroModel({ ...base, site: { enabled: true } }, "en").photo?.whole, undefined);
  const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const smart = src("components/site-smart.tsx");
  assert.match(smart, /const whole = !!photo\?\.whole && !clip;/, "HeroPhoto reads photo.whole");
  assert.match(smart, /\.hero-ph-wrap\[data-whole\] \.hero-ph\.hero-ph-whole\{object-fit:contain!important/, "a whole poster is contained, not covered");
  assert.match(src("components/site-adv/hero-slides.tsx"), /contentFor\(p\.c, s, p\.x\.card\.site\?\.photoKinds\)/, "each sliding banner knows which photos are posters");
});

test("the editor's page strip marks a page that is not on the website (owner, 21 Dec 2026: Testimonials page not in the menu)", () => {
  const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const pv = src("app/preview/site/view.tsx");
  assert.match(pv, /const live = new Set\(livePages\(card\)\.map\(\(p\) => p\.slug\)\);/, "the strip reads which pages are on the website");
  assert.match(pv, /· \$\{state === "hidden" \? "hidden" : "empty"\}/, "an empty or hidden page says so in the strip");
  assert.match(src("app/poster/website/edit/page.tsx"), /offPage: \(slug: string, state: "empty" \| "hidden"\)/, "a tap on it opens what fills it");
});

test("banner words dropped in the editor's window snap to a place the design can draw (owner, 21 Dec 2026: drag and drop)", async () => {
  const { bannerSpotAt, bannerCan } = await jiti.import("./site-banner.ts");
  const over = bannerCan("adv", "storefront");
  assert.deepEqual(bannerSpotAt(10, 10, 1200, 600, over), { side: "left", place: "top" });
  assert.deepEqual(bannerSpotAt(600, 300, 1200, 600, over), { side: "center", place: "middle" });
  assert.deepEqual(bannerSpotAt(1190, 590, 1200, 600, over), { side: "right", place: "bottom" });
  // past the edge still lands on the nearest place; a banner with no size yet = the middle
  assert.deepEqual(bannerSpotAt(-50, 9999, 1200, 600, over), { side: "left", place: "bottom" });
  assert.deepEqual(bannerSpotAt(5, 5, 0, 0, over), { side: "center", place: "middle" });
  // photo one side, words the other: the two halves swap, nothing top to bottom
  const swap = bannerCan("adv", "split-frame");
  assert.deepEqual(bannerSpotAt(100, 50, 1200, 600, swap), { side: "left" });
  assert.deepEqual(bannerSpotAt(900, 550, 1200, 600, swap), { side: "right" });
  // a design that places its own words takes nothing
  assert.deepEqual(bannerSpotAt(100, 50, 1200, 600, bannerCan("whole")), {});
  const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  assert.match(src("app/preview/site/view.tsx"), /placeBannerMove\(key\)/, "the editor's window carries the drag handle");
  assert.match(src("app/poster/website/edit/page.tsx"), /d\.type === "preview-banner-spot"/, "the editor keeps the drop");
});

test("a website banner keeps its own shape between 16:9 and 21:9, and the editor says the size that fills a computer (owner, 21 Dec 2026)", async () => {
  const { siteBannerRatio, SITE_BANNER_SIZE } = await jiti.import("./site-banner.ts");
  assert.equal(siteBannerRatio(1600, 900), 16 / 9);
  assert.equal(siteBannerRatio(1600, 686), 1600 / 686);
  assert.equal(siteBannerRatio(3000, 800), 21 / 9, "wider than 21:9 is cut to 21:9");
  assert.equal(siteBannerRatio(900, 1200), 16 / 9, "an upright photo is cut to 16:9 as before");
  assert.equal(siteBannerRatio(0, 0), 16 / 9);
  assert.match(SITE_BANNER_SIZE, /21:9/);
  const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const api = src("app/api/card/photos/route.ts");
  assert.match(api, /id: `slide:\$\{i\}`, kind: "banner"[^\n]*size: SITE_BANNER_SIZE/, "each sliding banner states the website banner size");
  assert.match(src("components/poster/site-photos.tsx"), /fitTo\(list\[n\], kind, isSiteBanner\(slot\)\)/, "a website banner is not cut to 16:9 on upload");
});
