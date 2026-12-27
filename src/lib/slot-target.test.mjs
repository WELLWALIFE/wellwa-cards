// Run: node --test src/lib/slot-target.test.mjs
// On-page editor round 2: a tapped word's slot finds its card field and writes the owner's new words back (lib/slot-target.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { textSlotTarget, withPhotos, withTyped } = await jiti.import("./slot-target.ts");

const card = () => ({
  id: "c", username: "test", name: "Test", company: "TEST Clinic", about: "Card about", links: [],
  site: { enabled: true, hero: { headline: "Old headline", sub: "Old line", kicker: "Clinic" } },
  pages: [
    { id: "h", slug: "home", label: "Home", blocks: [
      { id: "ab", kind: "about", title: "Our story", body: "First.\n\nSecond." },
      { id: "st", kind: "services", title: "How it works", items: [{ name: "1. Call us", desc: "We pick up" }, { name: "2. Visit", desc: "Come in" }] },
      { id: "fq0", kind: "faq", title: "Questions", items: [{ q: "Empty?", a: "" }, { q: "Open Sunday?", a: "No." }] },
    ] },
    { id: "p2", slug: "more", label: "More", blocks: [
      { id: "fq1", kind: "faq", title: "More questions", items: [{ q: "Parking?", a: "Yes." }] },
      { id: "of", kind: "offer", title: "Diwali offer", text: "10% off" },
    ] },
    { id: "p3", slug: "old", label: "Old", hidden: true, blocks: [{ id: "fqh", kind: "faq", title: "Hidden", items: [{ q: "Hidden q", a: "Hidden a" }] }] },
  ],
});

test("banner words: read and written into site.hero, kept within the limit", () => {
  const c = card();
  const t = textSlotTarget(c, "hero.title");
  assert.equal(t.value, "Old headline");
  const out = t.write(c, "  New   headline  ");
  assert.equal(out.site.hero.headline, "New headline");
  assert.equal(out.site.hero.sub, "Old line", "the other banner words stay");
  const long = textSlotTarget(c, "hero.title").write(c, "x".repeat(200)).site.hero.headline;
  assert.equal(Array.from(long).length, 70, "hero.title stops at its 70 characters");
  assert.equal(c.site.hero.headline, "Old headline", "the card given is not changed");
});

test("About: the first About block's title and text (paragraphs kept)", () => {
  const c = card();
  assert.equal(textSlotTarget(c, "about.title").value, "Our story");
  const out = textSlotTarget(c, "about.text").write(c, "One.\n\n\nTwo.");
  assert.equal(out.pages[0].blocks[0].body, "One.\n\nTwo.");
});

test("questions are numbered across visible pages, answered ones only", () => {
  const c = card();
  // faq.1 = "Open Sunday?" (the empty-answer one is not drawn), faq.2 = "Parking?" on the second page; the hidden page is skipped.
  assert.equal(textSlotTarget(c, "faq.1.q").value, "Open Sunday?");
  assert.equal(textSlotTarget(c, "faq.2.a").value, "Yes.");
  assert.equal(textSlotTarget(c, "faq.3.q"), null);
  const out = textSlotTarget(c, "faq.2.q").write(c, "Is there parking?");
  assert.equal(out.pages[1].blocks[0].items[0].q, "Is there parking?");
});

test("steps keep their number prefix", () => {
  const c = card();
  const t = textSlotTarget(c, "step.2.name");
  assert.equal(t.value, "Visit");
  assert.equal(t.write(c, "Walk in").pages[0].blocks[1].items[1].name, "2. Walk in");
  assert.equal(textSlotTarget(c, "step.1.text").write(c, "We answer").pages[0].blocks[1].items[0].desc, "We answer");
});

test("an owner's block by its id, else by its place on the page", () => {
  const c = card();
  assert.equal(textSlotTarget(c, "block.2.title", "more", "of").value, "Diwali offer");
  assert.equal(textSlotTarget(c, "block.2.text", "more").value, "10% off");
  assert.equal(textSlotTarget(c, "block.2.text", "more").write(c, "15% off").pages[1].blocks[1].text, "15% off");
});

test("shop data and unknown slots are not written from the page", () => {
  const c = card();
  assert.equal(textSlotTarget(c, "item.1.price"), null, "a price opens its own field");
  assert.equal(textSlotTarget(c, "visit.address"), null);
  assert.equal(textSlotTarget(c, "nothing.title"), null);
});

const { photoSlotTarget } = await jiti.import("./slot-target.ts");

test("photo slots: banner, logo, About, gallery n-th, an own block's photo; a product photo is not replaced from here", () => {
  const c = card();
  c.site.hero.imageUrl = "/old-banner.jpg";
  c.pages[0].blocks.push({ id: "gl", kind: "gallery", title: "Photos", images: [{ url: "/g1.jpg" }, { url: "/g2.jpg" }] });
  c.pages[1].blocks.push({ id: "im", kind: "image", title: "Shop", images: [{ url: "/i1.jpg" }] });
  assert.equal(photoSlotTarget(c, "hero.photo").value, "/old-banner.jpg");
  assert.equal(photoSlotTarget(c, "hero.photo").write(c, "/new.jpg").site.hero.imageUrl, "/new.jpg");
  assert.equal(photoSlotTarget(c, "header.logo").write(c, "/logo.png").site.logoUrl, "/logo.png");
  assert.equal(photoSlotTarget(c, "about.photo").write(c, "/about.jpg").pages[0].blocks[0].imageUrl, "/about.jpg");
  const g = photoSlotTarget(c, "gallery.2.photo");
  assert.equal(g.value, "/g2.jpg");
  assert.equal(g.write(c, "/g2-new.jpg").pages[0].blocks[3].images[1].url, "/g2-new.jpg");
  assert.equal(photoSlotTarget(c, "block.3.1.photo", "more", "im").write(c, "/i1-new.jpg").pages[1].blocks[2].images[0].url, "/i1-new.jpg");
  assert.equal(photoSlotTarget(c, "page.photo", "more").write(c, "/head.jpg").pages[1].head.photo, "/head.jpg");
  assert.equal(photoSlotTarget(c, "item.1.photo"), null);
});

test("a picture a design borrows keeps the owner's pick under its own place; the phone's banner photo and the owner's photo too", () => {
  const c = card();
  const inset = photoSlotTarget(c, "hero.inset");
  assert.equal(inset.value, "", "nothing picked: the design borrows one, as before");
  const one = inset.write(c, "https://a.b/one.jpg");
  assert.deepEqual(one.site.pics, { "hero.inset": "https://a.b/one.jpg" });
  const two = photoSlotTarget(one, "about.3.photo").write(one, "https://a.b/two.jpg");
  assert.deepEqual(two.site.pics, { "hero.inset": "https://a.b/one.jpg", "about.3.photo": "https://a.b/two.jpg" });
  assert.equal(photoSlotTarget(two, "hero.inset").write(two, "").site.pics["hero.inset"], undefined, "taken away = borrowed again");
  assert.equal(photoSlotTarget(c, "hero.phone").write(c, "https://a.b/p.jpg").site.banner.phone, "https://a.b/p.jpg");
  assert.equal(photoSlotTarget(c, "owner.photo").write(c, "https://a.b/me.jpg").avatarUrl, "https://a.b/me.jpg");
});

test("the small line over the banner and the offer tag are the Banner panel's own fields; emptied, the design's own line is back", () => {
  const c = card();
  const k = textSlotTarget(c, "hero.kicker");
  assert.equal(k.value, "", "nothing of the owner's yet");
  const typed = k.write(c, " Fresh  every day ");
  assert.equal(typed.site.banner.kicker, "Fresh every day");
  assert.equal(typed.site.hero.kicker, "Clinic", "the word the build wrote stays under it");
  assert.equal(textSlotTarget(typed, "hero.kicker").write(typed, "").site.banner, undefined);
  const both = textSlotTarget(typed, "hero.badge").write(typed, "20% off");
  assert.deepEqual(both.site.banner, { kicker: "Fresh every day", badge: "20% off" });
  assert.deepEqual(textSlotTarget(both, "hero.badge").write(both, " ").site.banner, { kicker: "Fresh every day" });
});

test("the top of another page: its name and the line under it; Home's top is the banner", () => {
  const c = card();
  const t = textSlotTarget(c, "page.title", "more");
  assert.equal(t.value, "More");
  assert.equal(t.write(c, "Our price list").pages[1].label, "Our price list");
  assert.equal(t.write(c, "  ").pages[1].label, "More", "a page is never left without a name");
  const l = textSlotTarget(c, "page.lede", "more");
  const out = l.write(c, "Every price, in one place");
  assert.equal(out.pages[1].head.line, "Every price, in one place");
  assert.deepEqual(textSlotTarget(out, "page.lede", "more").write(out, "").pages[1].head, {});
  assert.equal(textSlotTarget(c, "page.title", "home"), null);
  assert.equal(textSlotTarget(c, "page.title"), null);
});

test("inside the n-th sliding banner the words and the photo are that banner's own", async () => {
  const { slideSlot } = await jiti.import("./site-slots.ts");
  assert.equal(slideSlot("hero.title", 2), "hero.2.title");
  assert.equal(slideSlot("hero.photo", 3), "hero.3.photo");
  assert.equal(slideSlot("hero.title", 0), "hero.title");
  assert.equal(slideSlot("hero.kicker", 2), "hero.kicker", "the small line is one for all banners");
  assert.equal(slideSlot("hero.2.title", 2), "hero.2.title");
  assert.equal(slideSlot("about.title", 2), "about.title");
});

test("a point of the owner's list is found as the website shows it: filler and near repeats are not counted, its mark stays", () => {
  const c = card();
  c.pages[0].blocks.push({ id: "hp", kind: "highlights", title: "Good to know", items: ["", "🎓 Ten years of teaching", "Notes in Hindi and English"] });
  const one = textSlotTarget(c, "about.1.point");
  assert.equal(one.value, "Ten years of teaching");
  assert.equal(one.write(c, "Twelve years of teaching").pages[0].blocks[3].items[1], "🎓 Twelve years of teaching");
  assert.equal(textSlotTarget(c, "about.2.point").value, "Notes in Hindi and English");
  assert.equal(textSlotTarget(c, "about.3.point"), null);
});

test("one paragraph of the About by itself; emptied, only that paragraph goes", () => {
  const c = card();
  const t = textSlotTarget(c, "about.2.text");
  assert.equal(t.value, "Second.");
  assert.equal(t.write(c, "The second one.").pages[0].blocks[0].body, "First.\n\nThe second one.");
  assert.equal(t.write(c, "").pages[0].blocks[0].body, "First.");
  assert.equal(textSlotTarget(c, "about.3.text"), null);
});

test("every other heading of Home is the owner's own words for that section; emptied, the design's words are back", () => {
  const c = card();
  const t = textSlotTarget(c, "quick.title");
  assert.equal(t.value, "");
  const out = t.write(c, "Reach us fast");
  assert.deepEqual(out.site.heads, { quick: { title: "Reach us fast" } });
  assert.equal(textSlotTarget(out, "quick.title").write(out, "").site.heads, undefined);
  assert.deepEqual(textSlotTarget(c, "faq.lede").write(c, "Ask us anything").site.heads, { faq: { line: "Ask us anything" } });
  assert.equal(textSlotTarget(c, "quick.title", "more"), null, "another page keeps the design's words");
  assert.deepEqual(textSlotTarget(c, "services.kicker").write(c, "Our work").site.catalog, { kicker: "Our work" });
});

test("the owner's own banners: hero.<n>.title / .sub / .photo write that banner; a design-made banner has no place", () => {
  const c = card();
  assert.equal(textSlotTarget(c, "hero.2.title"), null, "no own banners yet");
  c.site.hero.slides = [{ headline: "One", sub: "a", imageUrl: "/1.jpg" }, { headline: "Two", sub: "b", imageUrl: "/2.jpg" }];
  assert.equal(textSlotTarget(c, "hero.2.title").value, "Two");
  const out = textSlotTarget(c, "hero.2.sub").write(c, "New line");
  assert.equal(out.site.hero.slides[1].sub, "New line");
  assert.equal(out.site.hero.slides[0].sub, "a");
  assert.equal(photoSlotTarget(c, "hero.1.photo").write(c, "/n.jpg").site.hero.slides[0].imageUrl, "/n.jpg");
  // The part to keep in view was chosen on the photo that goes; the other banner's stays.
  c.site.hero.slides = c.site.hero.slides.map((s) => ({ ...s, focus: "80% 10%", focusOwn: true }));
  const two = photoSlotTarget(c, "hero.1.photo").write(c, "/n.jpg").site.hero.slides;
  assert.deepEqual([two[0].focus, two[0].focusOwn, two[1].focus, two[1].focusOwn], [undefined, undefined, "80% 10%", true]);
});

// 15 Dec 2026: a service's name and line, the offerings heading and a list's lines are typed in place too.
const courseCard = () => ({
  id: "c2", username: "t2", name: "T", company: "T Gurukul", about: "", links: [],
  site: { enabled: true, hero: { headline: "", sub: "" } },
  pages: [{ id: "p1", slug: "home", label: "Home", blocks: [
    { id: "sv", kind: "services", title: "Tuition & courses", items: [{ name: "Astrology Classes", desc: "Charts" }, { name: "Vastu Classes", desc: "Homes" }] },
    { id: "st", kind: "services", title: "How to start", items: [{ name: "1. Call us", desc: "" }] },
    { id: "hl", kind: "highlights", title: "Why us", items: ["✅ Small batches", "✅ Notes given"] },
  ] }],
});
test("a service's name and line are typed in place; the steps list is not an offering", () => {
  const c = courseCard();
  const n = textSlotTarget(c, "item.2.name");
  assert.equal(n?.value, "Vastu Classes");
  const out = n.write(c, "  Vastu   Shastra ");
  assert.equal(out.pages[0].blocks[0].items[1].name, "Vastu Shastra");
  assert.equal(n.write(c, "   ").pages[0].blocks[0].items[1].name, "Vastu Classes", "an emptied name is not kept");
  const l = textSlotTarget(c, "item.1.line");
  assert.equal(l.write(c, "Birth charts").pages[0].blocks[0].items[0].desc, "Birth charts");
});
test("the offerings heading writes the services block's title", () => {
  const c = courseCard();
  const t = textSlotTarget(c, "services.title");
  assert.equal(t?.value, "Tuition & courses");
  assert.equal(t.write(c, "Courses").pages[0].blocks[0].title, "Courses");
  assert.equal(t.write(c, "Courses").pages[0].blocks[1].title, "How to start");
});
test("a highlights line keeps its mark", () => {
  const c = courseCard();
  const t = textSlotTarget(c, "block.3.2.item", "home", "hl");
  assert.equal(t?.value, "Notes given");
  assert.equal(t.write(c, "Printed notes").pages[0].blocks[2].items[1], "✅ Printed notes");
});
test("the business name, the footer line and the About's opening line are typed in place", () => {
  const c = { ...courseCard(), about: "First line. Second line.", tagline: "" };
  assert.equal(textSlotTarget(c, "header.name").write(c, " New  Name ").company, "New Name");
  assert.equal(textSlotTarget(c, "header.name").write(c, "  ").company, "T Gurukul");
  assert.equal(textSlotTarget(c, "footer.lede").write(c, "Our line").tagline, "Our line");
  const a = textSlotTarget(c, "about.lede");
  assert.equal(a?.value, textSlotTarget(c, "about.text")?.value);
});
test("a design that shows the banner's line in its footer: typing there gives the footer a line of its own, the banner keeps its words", () => {
  const c = card(), t = textSlotTarget(c, "footer.line"); assert.equal(t.value, "Old line");
  const n = t.write(c, " Since   1990 "); assert.equal(n.site.heads.footer.line, "Since 1990"); assert.equal(n.site.hero.sub, "Old line"); assert.equal(n.tagline, c.tagline); assert.equal(textSlotTarget(n, "footer.line").value, "Since 1990");
  assert.equal(textSlotTarget(textSlotTarget(n, "footer.line").write(n, ""), "footer.line").value, "Old line", "emptied: the design's own again");
});

const shots = (...urls) => ({ ...card(), pages: [{ id: "h", slug: "home", label: "Home", blocks: [{ id: "g1", kind: "gallery", images: urls.map((url) => ({ url })) }, { id: "ab", kind: "about", title: "Us", body: "First.", imageUrl: "https://m/about.jpg" }] }] });
const list = (c) => c.pages[0].blocks.find((b) => b.id === "g1").images.map((i) => i.url);
test("a photo of the gallery changed by a tap: the one that stood there is the one that goes, also when the photos changed places since", () => {
  const c = shots("https://m/1.jpg", "https://m/2.jpg", "https://m/3.jpg"), tap = [{ slot: "gallery.2.photo", url: "https://m/new.jpg", was: "https://m/2.jpg" }];
  assert.deepEqual(list(withPhotos(c, tap)), ["https://m/1.jpg", "https://m/new.jpg", "https://m/3.jpg"]);
  assert.deepEqual(list(withPhotos(shots("https://m/2.jpg", "https://m/1.jpg", "https://m/3.jpg"), tap)), ["https://m/new.jpg", "https://m/1.jpg", "https://m/3.jpg"]);
  assert.deepEqual(list(withPhotos(shots("https://m/1.jpg", "https://m/3.jpg"), tap)), ["https://m/1.jpg", "https://m/3.jpg"], "taken away meanwhile: nothing else is changed for it");
  assert.deepEqual(withPhotos(withPhotos(c, tap), tap), withPhotos(c, tap), "twice is the same as once");
});
test("words and photos not saved yet stay on a card that came back from another screen's Save; what that screen changed is newer", () => {
  const c = shots("https://m/1.jpg", "https://m/2.jpg", "https://m/3.jpg");
  const words = [{ slot: "header.name", text: "New Clinic", was: "TEST Clinic" }], photos = [{ slot: "about.photo", url: "https://m/mine.jpg", was: "https://m/about.jpg" }];
  const back = withTyped(c, words, photos); assert.equal(back.company, "New Clinic"); assert.equal(photoSlotTarget(back, "about.photo").value, "https://m/mine.jpg");
  const theirs = structuredClone(c); theirs.company = "Changed There"; theirs.pages[0].blocks[1].imageUrl = "https://m/theirs.jpg";
  const kept = withTyped(theirs, words, photos); assert.equal(kept.company, "Changed There"); assert.equal(photoSlotTarget(kept, "about.photo").value, "https://m/theirs.jpg");
});
