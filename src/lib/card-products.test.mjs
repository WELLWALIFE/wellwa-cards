// Run: node --test src/lib/card-products.test.mjs
// The owner's list of products and the products on the website, kept in step (lib/card-products.ts): one test per fault found on 28 Dec 2026.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const { applyProducts, productEdits, siteOnly, takeOff, takenOver, sameProducts, rowOfItem, evenOut, listMark, withoutMarks, productName, DETAIL, detailLine } = await jiti.import("./card-products.ts");
const { currentNotes } = await import("../../bridge/card-digest.mjs");

const A = "00000000-1111-4000-8000-0001aaaaaaaa", B = "00000000-1111-4000-8000-0002bbbbbbbb", C = "00000000-1111-4000-8000-0003cccccccc";
const row = (id, name, more = {}) => ({ id, name, brand: null, price: null, mrp: null, photo_url: null, photos: null, benefits: [], offer: null, active: true, category: null, cta_label: null, variants: null, ...more });
const item = (name, more = {}) => ({ name, features: [], specs: [], ...more });
const list = (items, more = {}) => ({ id: "p1", kind: "product", title: "Our products", items, ...more });
const card = (blocks, more = {}) => ({ id: "c", name: "Asha", company: "Asha Silk", active: true, language: "en", site: { enabled: true }, links: [], pages: [{ id: "h", slug: "home", label: "Home", blocks: [{ id: "a", kind: "about", title: "About", body: "x" }] }, { id: "p", slug: "products", label: "Products", blocks }], ...more });
const items = (c, slug = "products") => c.pages.find((p) => p.slug === slug)?.blocks.filter((b) => b.kind === "product").flatMap((b) => b.items) ?? [];
const plain = (it) => { const { from, ...rest } = it; void from; return rest; };

test("the first time the two meet: what the list has filled in goes on, words of the website stay, and the second time nothing changes", () => {
  const c = card([list([item("Silk Saree", { price: "₹2,000", mrp: "₹2,500", desc: "Woven by hand", features: ["Soft"], badge: "New" })])]);
  const rows = [row(A, "Silk Saree", { price: "2400", benefits: ["Pure silk", "Size: 5.5 metre"], photos: [{ url: "https://x.in/a.jpg" }] })];
  const one = applyProducts(c, rows), it = items(one)[0];
  assert.deepEqual(plain(it), { name: "Silk Saree", price: "₹2400", mrp: "₹2,500", desc: "Woven by hand", badge: "New", features: ["Pure silk"], specs: [{ label: "Size", value: "5.5 metre" }], images: ["https://x.in/a.jpg"], imageUrl: "https://x.in/a.jpg" });
  assert.ok(it.from.startsWith("aaaaaaaa."));
  assert.equal(applyProducts(one, rows), one);   // the very same card: nothing to publish
});
test("the same price written another way is not a change", () => {
  const c = card([list([item("Silk Saree", { price: "₹2,400" })])]);
  assert.equal(items(applyProducts(c, [row(A, "Silk Saree", { price: "2400" })]))[0].price, "₹2,400");
});
test("a) a new name in the list renames the product on the website, with its words", () => {
  const c = card([list([item("Silk Saree", { price: "₹2400", desc: "Woven by hand" }), item("Shawl")])]);
  // …before the website carried any mark: the row as it stood says which one it was
  const was = row(A, "Silk Saree", { price: "2400" }), now = row(A, "Banarasi Silk Saree", { price: "2400" });
  assert.deepEqual(items(applyProducts(c, [now, row(B, "Shawl")], was)).map((x) => [x.name, x.desc]), [["Banarasi Silk Saree", "Woven by hand"], ["Shawl", undefined]]);
  // …and with the mark, also when the change came from somewhere else and is only seen later
  const marked = applyProducts(c, [was, row(B, "Shawl")]);
  assert.deepEqual(items(applyProducts(marked, [now, row(B, "Shawl")])).map((x) => x.name), ["Banarasi Silk Saree", "Shawl"]);
  // only the capitals
  assert.deepEqual(items(applyProducts(marked, [row(A, "SILK Saree", { price: "2400" }), row(B, "Shawl")])).map((x) => x.name), ["SILK Saree", "Shawl"]);
});
test("b) what is emptied in the list goes from the website: price, MRP, offer, photo, button words, colours", () => {
  const full = row(A, "Silk Saree", { price: "2400", mrp: "3000", offer: "10% off", photos: [{ url: "https://x.in/a.jpg" }], cta_label: "Order now", variants: ["Red", "Blue"], benefits: ["Pure silk", "Size: 5 m"] });
  const c = applyProducts(card([list([item("Silk Saree")])]), [full]);
  assert.deepEqual(plain(items(c)[0]), { name: "Silk Saree", price: "₹2400", mrp: "₹3000", badge: "10% off", images: ["https://x.in/a.jpg"], imageUrl: "https://x.in/a.jpg", ctaLabel: "Order now", variants: [{ name: "Red" }, { name: "Blue" }], features: ["Pure silk"], specs: [{ label: "Size", value: "5 m" }] });
  const bare = row(A, "Silk Saree", { price: "2400" });
  assert.deepEqual(plain(items(applyProducts(c, [bare], full))[0]), { name: "Silk Saree", price: "₹2400", features: [], specs: [] });
  // the very first save after the update, when the website carries no mark yet
  const old = card([list([item("Silk Saree", { price: "₹2400", mrp: "₹3000", badge: "10% off" })])]);
  assert.deepEqual(plain(items(applyProducts(old, [bare], full))[0]), { name: "Silk Saree", price: "₹2400", features: [], specs: [] });
});
test("c) what was changed only on the website stays, until the list itself changes that field", () => {
  const r = row(A, "Silk Saree", { price: "2400", benefits: ["Pure silk"], photos: [{ url: "https://x.in/a.jpg" }] });
  const c = structuredClone(applyProducts(card([list([item("Silk Saree")])]), [r]));
  Object.assign(items(c)[0], { price: "₹1999", features: ["My own words"], images: ["https://x.in/own.jpg"], imageUrl: "https://x.in/own.jpg" });
  assert.equal(applyProducts(c, [r]), c);
  const next = applyProducts(c, [{ ...r, benefits: ["Pure silk", "Soft"] }]);
  assert.deepEqual([items(next)[0].price, items(next)[0].features, items(next)[0].imageUrl], ["₹1999", ["Pure silk", "Soft"], "https://x.in/own.jpg"]);
  // Saved on the Products page: the price standing there is the price.
  assert.equal(items(applyProducts(c, [r], r))[0].price, "₹2400");
});
test("d) a product with a brand stands once; the plain one an earlier sync put beside it goes", () => {
  const r = row(A, "OKHI-90", { brand: "OKINAWA", price: "90000" });
  assert.equal(productName(r), "OKINAWA OKHI-90");
  const c = card([list([item("OKINAWA OKHI-90", { price: "₹85000", desc: "Fast" }), item("OKHI-90", { price: "₹90000" })])]);
  assert.deepEqual(items(applyProducts(c, [r])).map((x) => [x.name, x.price]), [["OKINAWA OKHI-90", "₹90000"]]);
  // a plain one alone keeps its name
  assert.deepEqual(items(applyProducts(card([list([item("OKHI-90")])]), [r])).map((x) => x.name), ["OKHI-90"]);
  // one with words of its own is not thrown away
  assert.equal(items(applyProducts(card([list([item("OKINAWA OKHI-90"), item("OKHI-90", { desc: "Second-hand, one owner" })])]), [r])).length, 2);
});
test("e) forty products added at once all reach the website", () => {
  const rows = Array.from({ length: 40 }, (_, i) => row(`${String(i).padStart(8, "0")}-0000-4000-8000-000000000000`, `Saree ${i}`, { price: String(500 + i) }));
  const c = applyProducts(card([list([])]), rows);
  assert.equal(items(c).length, 40);
  assert.equal(applyProducts(c, rows), c);
});
test("f) details go to the product's table; lines an earlier sync wrote among the points leave them; a table the list does not know stays", () => {
  const r = row(A, "RO", { benefits: ["Clean water", "Capacity: 20 litre"] });
  assert.deepEqual(plain(items(applyProducts(card([list([item("RO", { features: ["Clean water", "Capacity: 20 litre"], specs: [{ label: "Power", value: "60 W" }] })])]), [r]))[0]), { name: "RO", features: ["Clean water"], specs: [{ label: "Capacity", value: "20 litre" }] });
  assert.deepEqual(items(applyProducts(card([list([item("RO", { features: ["Clean water"], specs: [{ label: "Power", value: "60 W" }] })])]), [r]))[0].specs, [{ label: "Power", value: "60 W" }]);
});
test("a detail's name can be 32 characters; a longer one is a point. A line never passes the list's 80 characters", () => {
  const r = row(A, "Aura", { benefits: ["Dissolved hydrogen estimate: Up to 1,500 ppb", "Good for a family that is as large as this: six people"] });
  const it = items(applyProducts(card([list([item("Aura", { features: ["Dissolved hydrogen estimate: Up to 1,500 ppb", "Good for a family that is as large as this: six people"] })])]), [r]))[0];
  assert.deepEqual([it.specs, it.features], [[{ label: "Dissolved hydrogen estimate", value: "Up to 1,500 ppb" }], ["Good for a family that is as large as this: six people"]]);
  for (const [label, value] of [["Size", "20 litre"], ["L".repeat(32), "v".repeat(90)], ["L".repeat(50), "x"], [" Dissolved hydrogen estimate ", " Up to 1,500 ppb "]]) {
    const line = detailLine(label, value);
    assert.ok(line.length <= 80 && DETAIL.test(line), line);
  }
  assert.equal(detailLine("Size", "v".repeat(90)).length, "Size: ".length + 54);
  assert.equal(detailLine(" Dissolved hydrogen estimate ", " Up to 1,500 ppb "), "Dissolved hydrogen estimate: Up to 1,500 ppb");
  assert.deepEqual(rowOfItem(item("Aura", { specs: [{ label: "Dissolved hydrogen estimate", value: "Up to 1,500 ppb" }] })).benefits, ["Dissolved hydrogen estimate: Up to 1,500 ppb"]);
});
test("a mark written when a detail's name was at most 24 characters: at the next look the line moves into the details, the rest stays", () => {
  const benefits = ["Clean water", "Capacity: 20 litre", "Dissolved hydrogen estimate: Up to 1,500 ppb"], r = row(A, "Aura", { price: "80000", benefits });
  // As it stood on the owner's website on 28 Dec 2026, with the mark that version wrote.
  const old = item("Aura", { price: "₹80000", features: ["Clean water", benefits[2]], specs: [{ label: "Capacity", value: "20 litre" }], desc: "Own words", from: "aaaaaaaa.tkce.uzvb.ntfp.ntfp.ntfp.o3m.z7rz.ntfp.ntfp.ntfp" });
  const c = card([list([old])]), out = applyProducts(c, [r]), it = items(out)[0];
  assert.deepEqual([it.features, it.specs, it.desc], [["Clean water"], [{ label: "Capacity", value: "20 litre" }, { label: "Dissolved hydrogen estimate", value: "Up to 1,500 ppb" }], "Own words"]);
  assert.equal(applyProducts(out, [r]), out);
});
test("g) the kinds the website is sorted by follow the list, by the same rule as the build", () => {
  const rows = [row(A, "Kurta", { category: "Men" }), row(B, "Shirt", { category: "Men" }), row(C, "Saree", { category: "Women" }), row("dddddddd-1", "Suit", { category: "Women" })];
  const c = applyProducts(card([list([])]), rows);
  assert.deepEqual(items(c).map((x) => x.category), ["Men", "Men", "Women", "Women"]);
  // one group left with two or more: no tabs any more, as in the build
  assert.deepEqual(items(applyProducts(c, rows.map((r) => (r.name === "Shirt" ? { ...r, category: "Women" } : r)))).map((x) => x.category), [undefined, undefined, undefined, undefined]);
  assert.deepEqual(items(applyProducts(c, rows.map((r) => (r.name === "Shirt" ? { ...r, category: "Boys" } : r.name === "Suit" ? { ...r, category: "Boys" } : r)).concat(row("eeeeeeee-1", "Coat", { category: "Men" }), row("ffffffff-1", "Lehenga", { category: "Women" })))).map((x) => x.category), ["Men", "Boys", "Women", "Boys", "Men", "Women"]);
  assert.deepEqual(items(applyProducts(card([list([])]), rows.slice(0, 3))).map((x) => x.category), [undefined, undefined, undefined]);
});
test("j) a ready website whose products stand on its Services page keeps them there; a list on Home moves to a page of its own", () => {
  const site = (blocks) => ({ ...card([]), pages: [{ id: "h", slug: "home", label: "Home", blocks: [] }, { id: "s", slug: "services", label: "Services", blocks }] });
  const c = applyProducts(site([list([item("Fever check"), item("Heart check")])]), [row(A, "Skin check")]);
  assert.deepEqual(c.pages.map((p) => p.slug), ["home", "services"]);
  assert.deepEqual(items(c, "services").map((x) => x.name), ["Fever check", "Heart check", "Skin check"]);
  const two = applyProducts(site([{ id: "s1", kind: "services", title: "What we do", items: [{ name: "Repair", desc: "" }] }, list([item("Pipe")])]), [row(A, "Tap")]);
  assert.deepEqual(two.pages.map((p) => p.slug), ["home", "products", "services"]);
  const home = applyProducts({ ...card([]), pages: [{ id: "h", slug: "home", label: "Home", blocks: [list([item("Pipe")])] }] }, [row(A, "Tap")]);
  assert.deepEqual([home.pages.map((p) => p.slug), items(home).map((x) => x.name)], [["home", "products"], ["Pipe", "Tap"]]);
  // a website with no list at all gets one
  const none = applyProducts({ ...card([]), pages: [{ id: "h", slug: "home", label: "Home", blocks: [] }] }, [row(A, "Tap")]);
  assert.deepEqual(items(none).map((x) => x.name), ["Tap"]);
});
test("k) a product renamed on the website is not added a second time", () => {
  const r = row(A, "Silk Saree", { price: "2400" }), c = structuredClone(applyProducts(card([list([item("Silk Saree")])]), [r]));
  items(c)[0].name = "Kanchipuram Saree";
  assert.equal(applyProducts(c, [r]), c);
  assert.deepEqual(items(applyProducts(c, [{ ...r, price: "2600" }])).map((x) => [x.name, x.price]), [["Kanchipuram Saree", "₹2600"]]);
  // a copy of a product given another name on the website is a product of its own
  const two = structuredClone(applyProducts(card([list([item("Silk Saree")])]), [r]));
  two.pages[1].blocks[0].items.push({ ...items(two)[0], name: "Cotton Saree", price: "₹900" });
  assert.deepEqual(items(applyProducts(two, [{ ...r, price: "2600" }])).map((x) => [x.name, x.price]), [["Silk Saree", "₹2600"], ["Cotton Saree", "₹900"]]);
  assert.deepEqual(siteOnly(two, [r]).map((x) => x.name), ["Cotton Saree"]);
});
test("l, m) a save of the website tells the list: a price typed there, a product taken off it, or put back", () => {
  const rows = [row(A, "Silk Saree", { price: "2400", mrp: "3000" }), row(B, "Shawl", { price: "900" })];
  const c = applyProducts(card([list([item("Silk Saree"), item("Shawl")])]), rows), next = structuredClone(c);
  assert.deepEqual(productEdits(c, next, rows), []);
  items(next)[0].price = "₹2,199"; next.pages[1].blocks[0].items.pop();
  assert.deepEqual(productEdits(c, next, rows), [{ id: A, price: "₹2,199" }, { id: B, active: false }]);
  // undo: both go back
  assert.deepEqual(productEdits(next, c, [{ ...rows[0], price: "2199" }, { ...rows[1], active: false }]), [{ id: A, price: "₹2400" }, { id: B, active: true }]);
  // a page that went, or another name for a product, takes nothing out of the list
  assert.deepEqual(productEdits(c, { ...c, pages: c.pages.slice(0, 1) }, rows), []);
  const other = structuredClone(c); items(other)[1].name = "Warm shawl";
  assert.deepEqual(productEdits(c, other, rows), []);
  // …also on a website without marks
  const old = card([list([item("Silk Saree", { price: "₹2400" }), item("Shawl")])]), named = structuredClone(old); items(named)[1].name = "Warm shawl";
  assert.deepEqual(productEdits(old, named, rows), []);
  assert.deepEqual(productEdits(old, card([list([item("Silk Saree", { price: "₹2400" })])]), rows), [{ id: B, active: false }]);
  // a price the list already has is no news
  assert.deepEqual(productEdits(c, next, [{ ...rows[0], price: "2199" }, { ...rows[1], active: false }]), []);
});
test("n) a sample with the name of the owner's own product becomes that product; other samples go", () => {
  const c = applyProducts(card([list([item("Silk Saree", { sample: true }), item("Lehenga", { sample: true })])]), [row(A, "Silk Saree", { price: "2400" })]);
  assert.deepEqual(items(c).map((x) => [x.name, x.sample]), [["Silk Saree", undefined]]);
});
test("o) what came with the design is found, each once, and can become a row of the list", () => {
  const c = card([list([item("Silk Saree"), item("Linen Saree", { imageUrl: "/art/tpl/linen.jpg", features: ["Light"], specs: [{ label: "Length", value: "6 m" }], badge: "New", price: "₹1,800" })]), list([item("Linen Saree")], { id: "p2" })]);
  const only = siteOnly(c, [row(A, "Silk Saree")]);
  assert.deepEqual(only.map((x) => x.name), ["Linen Saree"]);
  assert.deepEqual(rowOfItem(only[0]), { name: "Linen Saree", price: "1,800", mrp: "", offer: "New", category: "", photos: ["/art/tpl/linen.jpg"], benefits: ["Light", "Length: 6 m"] });
  // added to the list under another name: the same product, renamed in its place
  const added = applyProducts(c, [row(A, "Silk Saree"), row(B, "Pure Linen Saree", { price: "1900" })], { id: B, name: "Linen Saree" });
  assert.deepEqual(items(added).map((x) => [x.name, x.price]), [["Silk Saree", undefined], ["Pure Linen Saree", "₹1900"], ["Pure Linen Saree", "₹1900"]]);
  assert.deepEqual(siteOnly(added, [row(A, "Silk Saree"), row(B, "Pure Linen Saree")]), []);
  // …or go from the website, everywhere it stands
  assert.deepEqual(items(takeOff(c, only)).map((x) => x.name), ["Silk Saree"]);
  assert.equal(takeOff(c, []), c);
  assert.ok(sameProducts(c, { ...c, tagline: "New" }) && !sameProducts(c, takeOff(c, only)));
});
test("q) ₹ stands before a number, not before words", () => {
  const c = applyProducts(card([list([])]), [row(A, "Saree", { price: "On request" }), row(B, "Rice", { price: "90/kg" }), row(C, "Oil", { price: "₹ 200" })]);
  assert.deepEqual(items(c).map((x) => x.price), ["On request", "₹90/kg", "₹ 200"]);
});
test("r) one of two products with the same name deleted: the other stays on the website", () => {
  const c = applyProducts(card([list([item("Saree", { price: "₹500" })])]), [row(A, "Saree", { price: "500" })]);
  const next = applyProducts(c, [row(B, "Saree", { price: "700" }), row(A, "Saree", { price: "500", active: false, gone: true })]);
  assert.deepEqual(items(next).map((x) => [x.name, x.price]), [["Saree", "₹700"]]);
});
test("switched off and on again: the product comes back in its place, with the words the website had for it", () => {
  const on = [row(A, "Saree", { price: "500" }), row(B, "Shawl", { price: "900" }), row(C, "Suit", { price: "700" })], off = on.map((r) => (r.id === B ? { ...r, active: false } : r));
  const c = structuredClone(applyProducts(card([list([])]), on));
  items(c)[1].desc = "Warm, from Kashmir";
  const without = applyProducts(c, off);
  assert.deepEqual(items(without).map((x) => x.name), ["Saree", "Suit"]);
  assert.equal(applyProducts(without, off), without);
  const back = applyProducts(without, on.map((r) => (r.id === B ? { ...r, price: "950" } : r)));
  assert.deepEqual(items(back).map((x) => [x.name, x.price, x.desc]), [["Saree", "₹500", undefined], ["Shawl", "₹950", "Warm, from Kashmir"], ["Suit", "₹700", undefined]]);
  assert.equal(back.site.shelved, undefined);
  // deleted: nothing of it is kept
  assert.equal(applyProducts(c, off.map((r) => (r.id === B ? { ...r, gone: true } : r))).site.shelved, undefined);
  assert.equal(applyProducts(without, off.map((r) => (r.id === B ? { ...r, gone: true } : r))).site.shelved, undefined);
});
test("a list that could not be read, or a row that is not there, takes nothing off the website", () => {
  const c = applyProducts(card([list([item("Saree"), item("Shawl")])]), [row(A, "Saree"), row(B, "Shawl")]);
  assert.equal(applyProducts(c, []), c);
  assert.deepEqual(items(applyProducts(c, [row(A, "Saree")])).map((x) => x.name), ["Saree", "Shawl"]);
});
test("Shubhora's own plans in a partner's list never reach the website, nor the hidden Shubhora page", () => {
  const c = card([list([item("Saree")])]);
  c.pages.push({ id: "s", slug: "shubhora", label: "Shubhora", hidden: true, blocks: [list([item("Premium"), item("Saree")], { id: "sp" })] });
  const next = applyProducts(c, [row(A, "Saree"), row(B, "Shubhora Premium"), row(C, "Plan", { category: "Shubhora" })]);
  assert.deepEqual([items(next).map((x) => x.name), items(next, "shubhora").map((x) => x.name)], [["Saree"], ["Premium"]]);
});

/* ---- the other places that repeat a product ---- */
const shop = () => ({ ...card([list([item("Aura 5", { price: "₹90000", imageUrl: "a5.jpg", features: ["Five plates", "Quiet"], desc: "Priced at ₹90,000, for a home." }), item("Aura 7", { price: "₹125000", imageUrl: "a7.jpg" })]),
  { id: "t", kind: "table", title: "Price list", columns: ["Item", "Price", "Includes"], rows: [["Aura 5", "₹90000", "Five plates, Quiet"], ["Aura 7", "₹125000", ""]], highlight: 1, note: "Prices may change; message us to confirm." }]),
  seoDescription: "Aura 5 water ionizer at ₹90,000 in Rewari.", botKnowledge: "Asha — Shop.\nProducts: Aura 5 — ₹90000 — (Five plates) | Aura 7 — ₹125000\nTimings: 10 to 7" });
const shopWith = () => { const c = shop(); c.pages[0].blocks.push({ id: "cr", kind: "carousel", title: "Our products", images: [{ url: "a5.jpg", caption: "Aura 5 — ₹90000" }, { url: "a7.jpg", caption: "Aura 7 — ₹125000" }] }, { id: "o", kind: "offer", title: "Offer", text: "Aura 5: 10% off this week", code: "", expires: "" }, { id: "f", kind: "faq", title: "FAQ", items: [{ q: "What does the Aura 5 cost?", a: "₹90,000 with installation." }, { q: "Aura 7?", a: "₹1,25,000." }] }); return c; };
const at = (c, id) => c.pages.flatMap((p) => p.blocks).find((b) => b.id === id);
test("a new price goes everywhere the website says it: price list, photo strip, sentences, search text, the assistant's notes", () => {
  const rows = [row(A, "Aura 5", { price: "90000", benefits: ["Five plates", "Quiet"] }), row(B, "Aura 7", { price: "125000" })], c = applyProducts(shopWith(), rows);
  const next = applyProducts(c, [{ ...rows[0], price: "80000" }, rows[1]], rows[0]);
  assert.deepEqual(at(next, "t").rows, [["Aura 5", "₹80000", "Five plates, Quiet"], ["Aura 7", "₹125000", ""]]);
  assert.deepEqual(at(next, "cr").images.map((i) => i.caption), ["Aura 5 — ₹80000", "Aura 7 — ₹125000"]);
  assert.deepEqual(at(next, "f").items.map((x) => x.a), ["₹80,000 with installation.", "₹1,25,000."]);
  assert.equal(items(next)[0].desc, "Priced at ₹80,000, for a home.");
  assert.equal(next.seoDescription, "Aura 5 water ionizer at ₹80,000 in Rewari.");
  assert.equal(next.botKnowledge, "Asha — Shop.\nProducts: Aura 5 — ₹80000 — (Five plates) | Aura 7 — ₹125000\nTimings: 10 to 7");
});
test("a price list left behind by an earlier change is put right when the list and the website next meet (the owner's own website)", () => {
  const c = shopWith(); items(c)[0].price = "₹80000";
  const next = applyProducts(c, [row(A, "Aura 5", { price: "80000" }), row(B, "Aura 7", { price: "125000" })]);
  assert.equal(at(next, "t").rows[0][1], "₹80000"); assert.equal(at(next, "cr").images[0].caption, "Aura 5 — ₹80000");
  // a table of the owner's own, where the same words head another figure, is left alone
  const own = shopWith(); items(own)[0].price = "₹80000"; at(own, "t").note = "For two or more pieces";
  assert.equal(at(applyProducts(own, [row(A, "Aura 5", { price: "80000" })]), "t").rows[0][1], "₹90000");
});
test("a product renamed, switched off or added: the price list, the photo strip and its offer line follow", () => {
  const rows = [row(A, "Aura 5", { price: "90000", photo_url: "a5.jpg", offer: "10% off this week" }), row(B, "Aura 7", { price: "125000", photo_url: "a7.jpg" })], c = applyProducts(shopWith(), rows);
  const named = applyProducts(c, [{ ...rows[0], name: "Aura Five", photo_url: "new.jpg" }, rows[1]]);
  assert.ok(named.botKnowledge.includes("Products: Aura Five — ₹90000 — offer: 10% off this week — (Five plates) | Aura 7"));
  assert.equal(at(named, "t").rows[0][0], "Aura Five"); assert.deepEqual(at(named, "cr").images[0], { url: "new.jpg", caption: "Aura Five — ₹90000" }); assert.equal(at(named, "o").text, "Aura Five: 10% off this week");
  assert.equal(at(applyProducts(c, [{ ...rows[0], offer: "Free installation till Sunday, for every home" }, rows[1]]), "o").text, "Aura 5: Free installation till Sunday, for every home");
  assert.equal(at(applyProducts(c, [{ ...rows[0], offer: "" }, rows[1]]), "o"), undefined);
  const off = applyProducts(c, [{ ...rows[0], active: false }, rows[1]]);
  assert.deepEqual([at(off, "t").rows.length, at(off, "cr").images.length, at(off, "o"), /Aura 5/.test(off.botKnowledge)], [1, 1, undefined, false]);
  const more = applyProducts(c, [...rows, row(C, "Aura 9", { price: "150000", photo_url: "a9.jpg", benefits: ["Nine plates"] })]);
  assert.deepEqual(at(more, "t").rows[2], ["Aura 9", "₹150000", "Nine plates"]); assert.deepEqual(at(more, "cr").images[2], { url: "a9.jpg", caption: "Aura 9 — ₹150000" });
  assert.ok(more.botKnowledge.includes(" | Aura 9 — ₹150000 — (Nine plates)\n"));
  // the owner's own words under a photo stay
  const words = shopWith(); at(words, "cr").images[0].caption = "Aura 5 — our best seller";
  assert.equal(at(applyProducts(words, [{ ...rows[0], price: "80000" }, rows[1]], rows[0]), "cr").images[0].caption, "Aura 5 — our best seller");
});
test("switched off and on again: the row of the price list, the picture in the strip and the offer line come back too, also for the only product", () => {
  const rows = [row(A, "Aura 5", { price: "90000", photo_url: "a5.jpg", offer: "10% off this week", benefits: ["Five plates", "Quiet"] }), row(B, "Aura 7", { price: "125000", photo_url: "a7.jpg" })], c = applyProducts(shopWith(), rows);
  const off = (ids) => rows.map((r) => (ids.includes(r.id) ? { ...r, active: false } : r));
  for (const ids of [[A], [B], [A, B]]) {
    const without = applyProducts(c, off(ids));
    assert.equal(items(without).length, 2 - ids.length); assert.equal(at(without, "t").rows.length, 2 - ids.length); assert.equal(at(without, "cr").images.length, 2 - ids.length);
    // (In the assistant's notes the one that came back stands last; with every product off their line goes, and the assistant reads them from the card.)
    const same = (x) => {
      assert.deepEqual({ ...x, botKnowledge: "" }, { ...c, botKnowledge: "" });
      if (ids.length === 1) assert.ok(x.botKnowledge.includes("Aura 5 — ₹90000 — offer: 10% off this week") && x.botKnowledge.includes("Aura 7 — ₹125000"), x.botKnowledge);
    };
    same(applyProducts(without, rows));
    // one after the other
    if (ids.length === 2) same(applyProducts(applyProducts(without, off([A])), rows));
  }
  // what the list changed meanwhile is told to them as well; the owner's own table gets its whole row back
  const own = structuredClone(c); own.pages[1].blocks.push({ id: "t2", kind: "table", title: "Stock", columns: ["Item", "Price", "Warranty"], rows: [["Aura 5", "₹90,000", "5 years"], ["Filter", "₹2,000", ""]], highlight: 1 });
  const again = applyProducts(applyProducts(own, off([A])), [{ ...rows[0], price: "80000", name: "Aura Five" }, rows[1]]);
  assert.deepEqual([at(again, "t").rows[0], at(again, "t2").rows], [["Aura Five", "₹80000", "Five plates, Quiet"], [["Aura Five", "₹80000", "5 years"], ["Filter", "₹2,000", ""]]]);
  assert.deepEqual([at(again, "cr").images[0].caption, at(again, "o").text, again.site.shelved], ["Aura Five — ₹80000", "Aura Five: 10% off this week", undefined]);
  // an offer line written meanwhile stays the only one
  const other = applyProducts(c, off([A])); other.pages[0].blocks.push({ id: "o2", kind: "offer", title: "Offer", text: "Free water test", code: "", expires: "" });
  assert.deepEqual(applyProducts(other, rows).pages[0].blocks.filter((b) => b.kind === "offer").map((b) => b.text), ["Free water test"]);
  // deleted for good: nothing waits
  assert.equal(applyProducts(c, off([A]).map((r) => (r.id === A ? { ...r, gone: true } : r))).site.shelved, undefined);
});
test("a product that gets its first price joins the price list; its first photo, the strip", () => {
  const rows = [row(A, "Aura 5", { price: "90000", photo_url: "a5.jpg" }), row(B, "Aura 7", { price: "125000", photo_url: "a7.jpg" }), row(C, "Aura 9")], c = applyProducts(shopWith(), rows);
  assert.deepEqual([at(c, "t").rows.length, at(c, "cr").images.length], [2, 2]);
  const priced = applyProducts(c, [rows[0], rows[1], { ...rows[2], price: "150000" }], rows[2]);
  assert.deepEqual([at(priced, "t").rows[2], at(priced, "cr").images.length], [["Aura 9", "₹150000", ""], 2]);
  const shown = applyProducts(priced, [rows[0], rows[1], { ...rows[2], price: "150000", photo_url: "a9.jpg" }]);
  assert.deepEqual([at(shown, "t").rows.length, at(shown, "cr").images[2]], [3, { url: "a9.jpg", caption: "Aura 9 — ₹150000" }]);
});
test("a save of the website itself: a price typed on the product goes to its copies; one typed into the price list goes onto the product", () => {
  const made = shopWith(); made.pages[0].blocks.push(list([item("Aura 5", { price: "₹90000" })], { id: "p0" }));
  const c = made;
  assert.equal(evenOut(c, c), c);
  const typed = structuredClone(c); items(typed)[0].price = "₹75000";
  const next = evenOut(c, typed);
  assert.deepEqual([items(next, "home")[0].price, at(next, "t").rows[0][1], at(next, "cr").images[0].caption, at(next, "f").items[0].a], ["₹75000", "₹75000", "Aura 5 — ₹75000", "₹75,000 with installation."]);
  const inList = structuredClone(c); at(inList, "t").rows[0][1] = "72000";
  assert.deepEqual([items(evenOut(c, inList))[0].price, at(evenOut(c, inList), "t").rows[0][1], at(evenOut(c, inList), "cr").images[0].caption], ["₹72000", "72000", "Aura 5 — ₹72000"]);
  // a sentence typed in the same save is the owner's: "it was ₹90,000" stays
  const both = structuredClone(typed); at(both, "f").items[0].a = "It was ₹90,000, now ₹75,000.";
  assert.equal(at(evenOut(c, both), "f").items[0].a, "It was ₹90,000, now ₹75,000.");
  // taken off, renamed
  const less = structuredClone(c); for (const p of less.pages) for (const b of p.blocks) if (b.kind === "product") b.items = b.items.filter((x) => x.name !== "Aura 5");
  assert.deepEqual([at(evenOut(c, less), "t").rows.length, at(evenOut(c, less), "cr").images.length], [1, 1]);
  const named = structuredClone(c); items(named)[0].name = "Aura Five";
  assert.equal(at(evenOut(c, named), "t").rows[0][0], "Aura 5");   // its copy on Home still has the old name: which one is meant is not guessed
});
test("a product of the design taken into the list: the website keeps what was left as it stood, and takes what was typed", () => {
  const long = "Hand-woven by families who have been weaving for generations, with a border that is made on the same loom as the saree";
  const stock = item("Banarasi Katan Silk Saree with Zari Border and Matching Blouse Piece, Wedding", { features: [long, "Soft"], specs: [{ label: "Fabric", value: "Silk" }], images: ["/art/tpl/s.webp", "https://else.in/x.jpg"], imageUrl: "/art/tpl/s.webp", desc: "For the day.", badge: "New", category: "Silk" });
  const c = card([list([stock, item("Linen Saree", { category: "Linen" })])]), f = rowOfItem(stock);
  const filled = { name: f.name, price: f.price, mrp: f.mrp, offer: f.offer, benefits: f.benefits, photos: f.photos.map((url) => ({ url })) };
  // The server cut the lines, and kept only the picture that is ours.
  const saved = (x) => row(A, f.name, { price: "", mrp: "", offer: f.offer, benefits: f.benefits, category: "Silk", photos: [{ url: "/art/tpl/s.webp" }], photo_url: "/art/tpl/s.webp", ...x });
  const same = applyProducts(c, [saved()], takenOver(stock, filled, filled, A)), it = items(same)[0];
  assert.deepEqual({ ...it, from: undefined }, { ...stock, from: undefined }); assert.ok(it.from.startsWith("aaaaaaaa."));
  assert.equal(items(same).length, 2); assert.equal(items(same)[1].category, "Linen");
  assert.equal(applyProducts(same, [saved()]), same);
  // A price typed and the offer cleared in the form go over; the name, the words and the photos stay.
  const typed = { ...filled, price: "4500", offer: "" }, sold = items(applyProducts(c, [saved({ price: "4500", offer: "" })], takenOver(stock, filled, typed, A)))[0];
  assert.deepEqual([sold.name, sold.price, sold.badge, sold.features, sold.images.length], [stock.name, "₹4500", undefined, [long, "Soft"], 2]);
  // Given another name in the form: that name goes over, and no second product joins.
  const named = applyProducts(c, [saved({ name: "Katan Silk" })], takenOver(stock, filled, { ...filled, name: "Katan Silk" }, A));
  assert.deepEqual(items(named).map((x) => x.name), ["Katan Silk", "Linen Saree"]);
});

test("the assistant's notes: in the line the build wrote, each product has the price of today; the owner's own words stay", () => {
  const c = shop(); assert.equal(currentNotes(c), c.botKnowledge);
  items(c)[0].price = "₹80000";
  assert.equal(currentNotes(c), "Asha — Shop.\nProducts: Aura 5 — ₹80000 — (Five plates) | Aura 7 — ₹125000\nTimings: 10 to 7");
  assert.equal(currentNotes({ ...c, botKnowledge: "Products: Aura 5 — ₹90,000 (dealers ₹70,000) — call for a demo | Aura 7 — ₹1,25,000 | we also repair | Old one — ₹50" }), "Products: Aura 5 — ₹80000 (dealers ₹70,000) — call for a demo | Aura 7 — ₹1,25,000 | we also repair");
  items(c)[1].badge = "Best"; c.pages[1].blocks[0].items.push(item("Aura 9", { price: "On request" }), item("Try me", { sample: true }));
  assert.equal(currentNotes({ ...c, botKnowledge: "Products: Aura 5 — ₹90000 | Aura 7 — ₹125000 — offer: Best of the year — (Seven plates)" }), "Products: Aura 5 — ₹80000 | Aura 7 — ₹125000 — offer: Best of the year — (Seven plates) | Aura 9 — On request");
  assert.equal(currentNotes({ ...c, botKnowledge: "Products: RO and softeners, ask for the price" }), "Products: RO and softeners, ask for the price");
  assert.equal(currentNotes({ ...c, botKnowledge: "--- From my website: x.in\nProducts: Old — ₹5 | Two" }), "--- From my website: x.in\nProducts: Old — ₹5 | Two");
  assert.equal(currentNotes({ pages: [], botKnowledge: "A\nProducts: Old — ₹5 | Older — (Soft)" }), "A");
  // one without a price or points is a plain word there: it goes when the list says so
  const two = { ...card([list([item("Aura 5"), item("Aura 7")])]), botKnowledge: "Products: Aura 5 | Aura 7 | we also repair" };
  assert.equal(applyProducts(two, [row(A, "Aura 5"), row(B, "Aura 7", { active: false })]).botKnowledge, "Products: Aura 5 | we also repair");
  assert.equal(currentNotes(null), "");
});

test("the mark is made by the build, stays out of a visitor's page, and is not needed for any of it", () => {
  const r = row(A, "Kent Grand", { brand: "Kent", price: "15000", benefits: ["Clean", "Quiet"] }), from = listMark(r);
  assert.ok(from.startsWith("aaaaaaaa.") && from.length < 70);
  assert.equal(listMark({ name: "x" }), undefined);
  // The new website's words, changed there before the Products page was ever opened, stay (they went back to the list's before).
  const c = card([list([item("Kent Grand", { price: "₹14,500", badge: "Best", features: ["My words"], from })])]), first = applyProducts(c, [r]);
  assert.deepEqual([items(first)[0].price, items(first)[0].badge, items(first)[0].features], ["₹14,500", "Best", ["My words"]]);
  assert.deepEqual(items(applyProducts(c, [{ ...r, price: "16000" }])).map((x) => [x.price, x.features]), [["₹16000", ["My words"]]]);
  // …and what the build does not write by itself still comes: the product's own button words, its colours, the photos after the third.
  const full = { ...r, cta_label: "Book a demo", variants: ["Red"], photos: ["1", "2", "3", "4"].map((n) => ({ url: `https://x.in/${n}.jpg` })) };
  const more = items(applyProducts(card([list([item("Kent Grand", { from: listMark(full), ctaLabel: "Order", images: ["https://x.in/1.jpg"], imageUrl: "https://x.in/1.jpg" })])]), [full]))[0];
  assert.deepEqual([more.ctaLabel, more.variants, more.images.length], ["Book a demo", [{ name: "Red" }], 4]);
  assert.deepEqual(items(withoutMarks(c))[0], item("Kent Grand", { price: "₹14,500", badge: "Best", features: ["My words"] }));
  const clean = card([list([item("x")])]); assert.equal(withoutMarks(clean), clean);
});

test("a price list whose third column stopped in the middle of a word is put right, the owner's own words there stay", () => {
  const desc = "Compact countertop smart ionizer engineered for everyday water control in standard residential kitchens.";
  const prices = { id: "t", kind: "table", title: "Price list", columns: ["Item", "Price", "Includes"], highlight: 1, note: "Prices may change; message us to confirm.",
    rows: [["Aura 5", "₹80000", desc.slice(0, 60)], ["Aura 7", "₹125000", "With installation in Gurgaon"]] };
  const c = card([list([item("Aura 5", { price: "₹80000", desc }), item("Aura 7", { price: "₹125000", desc: "Seven plates." })]), prices]);
  const next = applyProducts(c, [row(A, "Aura 5", { price: "80000" }), row(B, "Aura 7", { price: "125000" })]);
  const rows = next.pages.flatMap((p) => p.blocks).find((b) => b.kind === "table").rows;
  assert.deepEqual(rows.map((r) => r[2]), ["Compact countertop smart ionizer engineered for everyday…", "With installation in Gurgaon"]);
});
