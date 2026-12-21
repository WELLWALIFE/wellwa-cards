// Run: node --test src/lib/editor-search.test.mjs
// The website editor's search box (lib/editor-search.ts): what an owner types opens the right part.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { editorSearch, EDITOR_WORDS } = await jiti.import("./editor-search.ts");

const parts = [
  ["hero", "Home banner", "The big heading and banner photos at the top of your home page"],
  ["header", "Header & menu", "The strip on top: its design, logo, menu, dropdowns and button"],
  ["look", "Colours & fonts", "Colour, font, background and corners"],
  ["text", "All pages & text", "Every page's text; add, rename or remove a page"],
  ["photos", "Banners & photos", "Banner photos and the About picture"],
  ["gallery", "Gallery: photos & videos", "Albums for each program or event — place, state, date — and YouTube videos"],
  ["products", "Courses", "Items, prices and their photos"],
  ["reviews", "Reviews & Google link", "Customer reviews and your Google review link"],
  ["you", "Phone, WhatsApp & photo", "Also shown on your posters"],
  ["where", "Address & hours", "Address, map pin and opening hours"],
  ["links", "Payments & social", "UPI and social media links"],
  ["offer", "Announcement bar", "A line on top or a pop-up, e.g. “Diwali 20% off”"],
  ["seo", "Google search (SEO)", "Be found on Google in your city"],
  ["domain", "Custom domain", "Your own address, like www.yourshop.com"],
].map(([key, label, sub]) => ({ key, label, sub }));
const first = (q) => editorSearch(q, parts)[0]?.key;

test("the everyday word opens the right part, in English, Hinglish and Hindi", () => {
  assert.equal(first("logo"), "header");
  assert.equal(first("menu"), "header");
  assert.equal(first("colour"), "look");
  assert.equal(first("color"), "look");
  assert.equal(first("rang"), "look");
  assert.equal(first("रंग"), "look");
  assert.equal(first("banner"), "hero");
  assert.equal(first("popup"), "offer");
  assert.equal(first("pop-up"), "offer");
  assert.equal(first("phone"), "you");
  assert.equal(first("whatsapp"), "you");
  assert.equal(first("address"), "where");
  assert.equal(first("upi"), "links");
  assert.equal(first("instagram"), "links");
  assert.equal(first("testimonials"), "reviews");
  assert.equal(first("youtube video"), "gallery");
  assert.equal(first("add page"), "text");
  assert.equal(first("course"), "products");
  assert.equal(first("domain"), "domain");
  assert.equal(first("seo"), "seo");
});

test("a few letters are enough, every word must fit, nothing typed finds nothing", () => {
  assert.equal(first("col"), "look");
  assert.equal(first("gal"), "gallery");
  assert.deepEqual(editorSearch("", parts), []);
  assert.deepEqual(editorSearch("   ", parts), []);
  assert.deepEqual(editorSearch("zzzz", parts), []);
  assert.deepEqual(editorSearch("logo zzzz", parts), []);
  assert.ok(editorSearch("photo", parts).length >= 2, "a word several parts share lists them all");
  assert.ok(editorSearch("a", parts, 3).length <= 3);
});

test("every part of the editor has its words, and the box is on the editor", () => {
  const page = readFileSync(new URL("../app/poster/website/edit/page.tsx", import.meta.url), "utf8");
  const tabs = page.match(/^type Tab = ([^;]+);/m)?.[1].match(/"([a-z]+)"/g)?.map((s) => s.slice(1, -1)) ?? [];
  assert.ok(tabs.length >= 20, "the editor's parts were read");
  for (const k of tabs) assert.ok((EDITOR_WORDS[k] ?? "").length > 10, `editor-search.ts has no words for the part "${k}"`);
  assert.match(page, /<EditorFind hi=\{hi\} parts=\{findParts\}/, "the search box is drawn");
});
