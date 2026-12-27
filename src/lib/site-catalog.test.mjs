// Run: node --test src/lib/site-catalog.test.mjs
// The Products / Services section's stored settings (lib/site-catalog.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { cleanCatalog, catalogOf, CATALOG_LIMITS } = await jiti.import("./site-catalog.ts");

test("nothing stored, or rubbish: no setting at all (the section as before)", () => {
  for (const v of [undefined, null, "", 3, [], {}, { kicker: "   ", line: 7 }, { other: "x" }]) assert.equal(cleanCatalog(v), null);
  assert.equal(catalogOf({}), null);
  assert.equal(catalogOf({ site: { enabled: true } }), null);
});
test("words are trimmed, spaces joined and capped; unknown fields are dropped", () => {
  assert.deepEqual(cleanCatalog({ kicker: "  Our   range ", line: " Hand-picked,  every week. ", evil: 1 }), { kicker: "Our range", line: "Hand-picked, every week." });
  assert.equal(cleanCatalog({ kicker: "k".repeat(90) }).kicker.length, CATALOG_LIMITS.kicker);
  assert.equal(cleanCatalog({ line: "l".repeat(900) }).line.length, CATALOG_LIMITS.line);
  assert.deepEqual(cleanCatalog({ line: "Only a line" }), { line: "Only a line" });
});
test("read from the card", () => {
  assert.deepEqual(catalogOf({ site: { enabled: true, catalog: { kicker: "Menu" } } }), { kicker: "Menu" });
});

const { shownCard, itemButtonLabel, catalogLook, catalogCount, homeItems } = await jiti.import("./site-catalog.ts");
const shop = (catalog) => ({ site: { enabled: true, ...(catalog ? { catalog } : {}) }, pages: [{ slug: "home", blocks: [
  { id: "a", kind: "product", title: "T", items: [{ name: "Saree", price: "₹900", mrp: "₹1,200", badge: "New", features: [], specs: [], variants: [{ name: "Red", price: "₹950", color: "#f00" }] }] },
  { id: "b", kind: "services", title: "S", items: [{ name: "Stitching", desc: "x" }] }] }] });

test("only listed values: count, look, the off switches, the button words", () => {
  assert.deepEqual(cleanCatalog({ price: "off", count: 6, look: "list", search: "off", sort: "off", cats: "off", btnLabel: "  Order   now " }),
    { price: "off", count: 6, btnLabel: "Order now", search: "off", sort: "off", cats: "off", look: "list" });
  assert.equal(cleanCatalog({ price: "on", count: 9, look: "fancy", search: true, sort: 1, cats: "no", btnLabel: "  " }), null);
  assert.equal(cleanCatalog({ count: "6" }), null);
  assert.equal(cleanCatalog({ btnLabel: "b".repeat(80) }).btnLabel.length, CATALOG_LIMITS.btnLabel);
});
test("the number that came with the template is marked, and only beside a number; the owner's own choice has no mark", () => {
  assert.deepEqual(cleanCatalog({ count: 8, auto: true }), { count: 8, auto: true });
  assert.equal(cleanCatalog({ auto: true }), null);
  assert.deepEqual(cleanCatalog({ count: 8, auto: "yes" }), { count: 8 });
  assert.deepEqual(cleanCatalog({ count: 9, auto: true, price: "off" }), { price: "off" });
});
test("how many on Home: 9 when nothing is set, as before", () => {
  assert.equal(catalogCount(null), 9); assert.equal(catalogCount({}), 9); assert.equal(catalogCount({ count: 4 }), 4);
});
test("prices on: the very same card; prices off: no price or MRP on any product, the rest untouched", () => {
  const a = shop(); assert.equal(shownCard(a), a);
  const b = shop({ kicker: "x" }); assert.equal(shownCard(b), b);
  const c = shop({ price: "off" }); const s = shownCard(c);
  assert.deepEqual(s.pages[0].blocks[0].items[0], { name: "Saree", badge: "New", features: [], specs: [], variants: [{ name: "Red", color: "#f00" }] });
  assert.equal(s.pages[0].blocks[1], c.pages[0].blocks[1]);
  assert.equal(c.pages[0].blocks[0].items[0].price, "₹900");   // the stored card is never changed
});
test("button words: the item's own, then the owner's for all, then the website's own", () => {
  assert.deepEqual(itemButtonLabel(shop(), undefined, "Ask"), { text: "Ask", own: false });
  assert.deepEqual(itemButtonLabel(shop({ btnLabel: "Order now" }), "", "Ask"), { text: "Order now", own: true });
  assert.deepEqual(itemButtonLabel(shop({ btnLabel: "Order now" }), "Book demo", "Ask"), { text: "Book demo", own: true });
});
test("the list page's look: the owner's pick, but a list without photos stays a plain list", () => {
  assert.equal(catalogLook(null, "cards", true), "cards");
  assert.equal(catalogLook({ look: "wide" }, "cards", true), "wide");
  assert.equal(catalogLook({ look: "wide" }, "list", true), "wide");
  assert.equal(catalogLook({ look: "wide" }, "list", false), "list");
});
test("the home section's items: all of them with no count, the first n with one", () => {
  const o = { items: [1, 2, 3, 4, 5], total: 5 };
  assert.equal(homeItems(o), o);
  assert.deepEqual(homeItems({ ...o, home: 3 }).items, [1, 2, 3]);
  const same = { ...o, home: 8 }; assert.equal(homeItems(same), same);
});

const { syncExtras } = await jiti.import("./card-personalize.ts");
test("Products list → website item: button words and colours only when the product has them; a colour keeps what it had", () => {
  assert.deepEqual(syncExtras({}, {}), {});
  assert.deepEqual(syncExtras({ cta_label: "", variants: [] }, { variants: [{ name: "Red", color: "#f00" }] }), {});
  assert.deepEqual(syncExtras({ cta_label: " Book a demo ", variants: ["red", "Blue", "red", ""] }, { variants: [{ name: "Red", color: "#f00" }] }),
    { ctaLabel: "Book a demo", variants: [{ name: "Red", color: "#f00" }, { name: "Blue" }] });
});

const { advancedItems, pageItems } = await jiti.import("./site-advanced.ts");
test("a list page whose products are all copies of Home's still lists them; a page with its own items is unchanged", () => {
  const p = (name) => ({ name, features: [], specs: [] });
  const card = { username: "t", site: { enabled: true }, pages: [
    { id: "h", slug: "home", label: "Home", blocks: [{ id: "a", kind: "product", title: "T", items: [p("Saree"), p("Lehenga")] }] },
    { id: "c", slug: "products", label: "Collection", blocks: [{ id: "b", kind: "product", title: "T", items: [p("Saree"), p("Lehenga")] }] }] };
  const items = advancedItems(card);
  assert.equal(items.filter((i) => i.page === "products" && !i.twin).length, 0);   // the case that drew "Nothing matches"
  assert.deepEqual(pageItems(items, card, "products").map((i) => i.item.name), ["Saree", "Lehenga"]);
  assert.deepEqual(pageItems(items, card, "home").map((i) => i.item.name), ["Saree", "Lehenga"]);
  assert.deepEqual(pageItems(items, card, "none"), []);
});
