// Run: node --test src/lib/slot-target.test.mjs
// On-page editor round 2: a tapped word's slot finds its card field and writes the owner's new words back (lib/slot-target.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { textSlotTarget } = await jiti.import("./slot-target.ts");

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
  assert.equal(photoSlotTarget(c, "hero.inset"), null, "a borrowed picture has no place of its own");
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
