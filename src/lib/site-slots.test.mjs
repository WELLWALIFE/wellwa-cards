// Run: node --test src/lib/site-slots.test.mjs
// Phase 2 of docs/website-engine-roadmap.md: the slot vocabulary every design names its words and photos with.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const s = await jiti.import("./site-slots.ts");

test("slotKey drops the numbers of list entries, at any depth", () => {
  assert.equal(s.slotKey("hero.title"), "hero.title");
  assert.equal(s.slotKey("item.3.price"), "item.price");
  assert.equal(s.slotKey("item.2.3.spec"), "item.spec");
  assert.equal(s.slotKey("faq.12.q"), "faq.q");
  assert.equal(s.slotKey("block.4.2.item"), "block.item");
});

test("every part has its heading slots, and the common names exist", () => {
  for (const p of Object.keys(s.PARTS)) for (const f of ["kicker", "title", "lede"]) assert.ok(s.SLOTS[`${p}.${f}`], `${p}.${f}`);
  for (const k of ["hero.photo", "hero.cta", "about.text", "item.name", "item.price", "item.photo", "faq.q", "faq.a", "review.text", "visit.address", "contact.phone", "contact.whatsapp", "block.title", "block.item", "page.title"]) assert.ok(s.slotDef(k), k);
  assert.equal(s.slotDef("item.7.price").kind, "data", "a price is the shop's data, never typed on the page");
  assert.equal(s.slotDef("nothing.here"), null);
});

test("every slot is well formed", () => {
  for (const [k, d] of Object.entries(s.SLOTS)) {
    assert.match(k, /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/, `name ${k}`);
    assert.ok(["text", "photo", "data", "action"].includes(d.kind), `kind of ${k}`);
    assert.ok(d.en && d.hi, `labels of ${k}`);
    if (d.max !== undefined) assert.ok(d.max > 0, `max of ${k}`);
  }
});

test("slot() builds names; fitSlot keeps words within a slot's limit at a word boundary", () => {
  assert.equal(s.slot("faq", 2, "q"), "faq.2.q");
  assert.equal(s.slot("hero", "title"), "hero.title");
  const long = "Electric scooters, loaders and e-bikes with easy EMI and free test rides at our Rewari showroom";
  const fit = s.fitSlot("hero.title", long);
  assert.ok(Array.from(fit).length <= s.SLOTS["hero.title"].max, fit);
  assert.ok(fit.endsWith("…"));
  assert.ok(!/\s…$/.test(fit), "no space before the ellipsis");
  assert.equal(s.fitSlot("hero.title", "Short and sweet"), "Short and sweet");
  assert.equal(s.fitSlot("item.3.price", "₹84,999"), "₹84,999", "a slot without a limit is left as it is");
});
