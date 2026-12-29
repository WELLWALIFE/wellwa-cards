// Run: node --test src/lib/shop-pay.test.mjs
// Online payment in a website's cart, the part that only thinks: which price counts, what cannot be paid for, what is finished in the bill book,
// the words the shop and the visitor read, and when Razorpay is asked again. The way through the server is in shop-pay-server.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname.replace(/\/$/, "") } });
const P = await jiti.import("./shop-pay.ts");
const { cleanCart, addToCart, orderText } = await jiti.import("./cart.ts");
const { specFromSeed } = await jiti.import("./site-advanced-archetypes.ts");

/** A shop as it stands in the database: a products page, the home page's copy of the first few, services without a price. */
const item = (name, price, more = {}) => ({ name, desc: "", price, features: [], specs: [], ...more });
const shop = (items, { home = [], site = {}, services = [], links = [{ id: "l1", type: "whatsapp", label: "WhatsApp", value: "+91 98765 43210" }] } = {}) => ({
  id: "c1", username: "mithai", name: "Asha", company: "Asha Sweets", lead: "business", language: "hi", links,
  site: { enabled: true, modules: { cart: { on: true } }, ...site },
  pages: [
    { id: "p1", slug: "home", label: "Home", blocks: home.length ? [{ id: "b1", kind: "product", title: "Our best", items: home }] : [] },
    { id: "p2", slug: "products", label: "Products", blocks: [{ id: "b2", kind: "product", title: "Products", items }, { id: "b3", kind: "services", title: "Services", items: services }] },
  ],
});
const line = (name, qty, price = "") => ({ name, qty, price });
const ADV = specFromSeed(shop([item("Tea", "₹120")]));

test("the amount is the shop's own price times the quantity, to the paisa", () => {
  const card = shop([item("Kaju Katli", "₹1,099 / kg"), item("Laddu", "549.50"), item("Gift box", "", { mrp: "₹2,499" }), item("Samosa", "Rs. 15/-")]);
  const r = P.priceCart(card, [line("Kaju Katli", 2, "₹1,099 / kg"), line("Laddu", 3, "₹549.50"), line("Gift box", 1, "₹2,499"), line("Samosa", 10, "Rs. 15/-")]);
  assert.deepEqual(r.lines.map((l) => [l.name, l.qty, l.paise]), [["Kaju Katli", 2, 219800], ["Laddu", 3, 164850], ["Gift box", 1, 249900], ["Samosa", 10, 15000]]);
  assert.equal(r.total, 219800 + 164850 + 249900 + 15000);
  assert.deepEqual([r.changed, r.refused], [[], []]);
});

test("a price the browser made up is never the amount: the shop's price is, and the visitor is shown it first", () => {
  const card = shop([item("Silk saree", "₹8,500")]);
  for (const lie of ["₹1", "₹8", "", "₹8,500 / 100", "0", "-8500", "₹8,499.99"]) {
    const r = P.priceCart(card, [line("Silk saree", 1, lie)]);
    assert.equal(r.total, 850000, lie);
    assert.deepEqual(r.changed, [{ name: "Silk saree", price: "₹8,500" }], lie);
  }
  // The same price written another way is the same price.
  for (const same of ["₹8,500", "8500", "Rs. 8,500", "₹8500.00", " ₹ 8,500 /-"]) assert.deepEqual(P.priceCart(card, [line("Silk saree", 1, same)]).changed, [], same);
  // …but per kilo and per half kilo are not.
  assert.equal(P.priceCart(shop([item("Barfi", "₹500 / kg")]), [line("Barfi", 1, "₹500 / piece")]).changed.length, 1);
});

test("what has no fixed price, is not sold here, or is finished cannot be paid for", () => {
  const card = shop([item("Lehenga", "₹12,000 onwards"), item("Fridge", "₹18,000–24,000"), item("Repair", ""), item("Sofa", "Price on request"), item("Kurti", "₹799", { badge: "Sold out" }), item("Dupatta (out of stock)", "₹299"),
    item("Starter", "₹100", { sample: true }), item("Bangles", "₹250", { badge: "स्टॉक खत्म" }), item("Offer saree", "₹999", { badge: "स्टॉक खत्म होने से पहले लें" })], { services: [{ name: "Fall and pico", desc: "", price: "₹150" }] });
  const why = (n) => P.priceCart(card, [line(n, 1)]).refused[0]?.why ?? "ok";
  assert.deepEqual(["Lehenga", "Fridge", "Repair", "Sofa", "Kurti", "Dupatta (out of stock)", "Starter", "Bangles", "Offer saree", "Fall and pico", "Never heard of", "constructor", "__proto__"].map(why),
    ["noprice", "noprice", "noprice", "noprice", "sold", "sold", "gone", "sold", "ok", "gone", "gone", "gone", "gone"]);
  for (const w of ["SOLD OUT", "sold-out", "Out of Stock", "Not available", "उपलब्ध नहीं", "स्टॉक में नहीं", "बिक गया", "जल्द आ रहा है", "Coming soon"]) assert.ok(P.saysSoldOut(w), w);
  for (const w of ["In stock", "Best seller", "New", "Limited stock", "नया", "खत्म होने से पहले", "Soldier green", "", undefined]) assert.ok(!P.saysSoldOut(w), String(w));
});

test("a colour or size has its own price; one nobody can pick on the page cannot be paid for", () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ name: `S${i}`, price: `₹${100 + i}` }));
  const card = shop([item("Shirt", "₹500", { variants: [{ name: "Red", price: "₹550" }, { name: "Blue" }, { name: "Green", price: "Sold out" }] }), item("Ring", "₹90", { variants: many })]);
  const r = P.priceCart(card, [line("Shirt (Red)", 2, "₹550"), line("Shirt (Blue)", 1, "₹500"), line("Shirt", 1, "₹500"), line("Ring (S7)", 1, "₹107")]);
  assert.deepEqual(r.lines.map((l) => l.paise), [110000, 50000, 50000, 10700]);
  assert.deepEqual(P.priceCart(card, [line("Shirt (Green)", 1), line("Shirt (Pink)", 1), line("Ring (S9)", 1)]).refused.map((x) => x.why), ["sold", "gone", "gone"]);
});

test("a home page copy that still carries another price: the price shown there may be paid, a made-up one gets the product's own", () => {
  const card = shop([item("Tea", "₹120"), item("Coffee", "₹200")], { home: [item("Tea", "₹110")] });
  assert.equal(P.priceCart(card, [line("Tea", 1, "₹110")]).total, 11000);
  const r = P.priceCart(card, [line("Tea", 1, "₹1")]);
  assert.deepEqual([r.total, r.changed], [12000, [{ name: "Tea", price: "₹120" }]]);
});

test("sold out on the product itself, while the home page's copy with an old price does not say so: it cannot be paid for at either price", () => {
  const why = (card, price) => P.priceCart(card, [line("Tea", 1, price)]).refused[0]?.why ?? "ok";
  const own = shop([item("Tea", "₹120", { badge: "Sold out" }), item("Coffee", "₹200")], { home: [item("Tea", "₹110")] });
  assert.deepEqual(["₹120", "₹110", "₹1"].map((p) => why(own, p)), ["sold", "sold", "sold"]);
  const red = shop([item("Tea", "₹120", { variants: [{ name: "250 g", price: "Sold out" }] }), item("Coffee", "₹200")], { home: [item("Tea", "₹110", { variants: [{ name: "250 g", price: "₹60" }] })] });
  assert.equal(P.priceCart(red, [line("Tea (250 g)", 1, "₹60")]).refused[0]?.why, "sold");
  // The other way round: what was put into the cart from the copy that says "sold out" is refused, the product itself can be paid for.
  const copy = shop([item("Tea", "₹120"), item("Coffee", "₹200")], { home: [item("Tea", "₹110", { badge: "Sold out" })] });
  assert.deepEqual(["₹120", "₹110", "₹1"].map((p) => why(copy, p)), ["ok", "sold", "ok"]);
});

test("prices switched off, a paused website, one still in its wait, no cart or no WhatsApp: nothing to pay for", () => {
  assert.equal(P.priceCart(shop([item("Tea", "₹120")], { site: { catalog: { price: "off" } } }), [line("Tea", 1, "₹120")]).refused[0].why, "noprice");
  const open = (site, more) => P.cartOpen(shop([item("Tea", "₹120")], { site: { advanced: ADV, ...site }, ...more }));
  assert.equal(open({}), true);
  assert.equal(open({ paused: true }), false);
  assert.equal(open({ enabled: false }), false);
  assert.equal(open({ readyAt: new Date(Date.now() + 3600_000).toISOString() }), false);
  assert.equal(open({ modules: { cart: { on: false } } }), false);
  assert.equal(open({ modules: undefined }), false);
  assert.equal(open({ advancedOn: false }), false, "the cart is a part of the Premium website");
  assert.equal(open({}, { links: [{ id: "l", type: "phone", label: "", value: "98765" }] }), false);
});

test("how many products can be paid for, for the shopkeeper's settings", () => {
  assert.deepEqual(P.payable(shop([item("Tea", "₹120", { variants: [{ name: "250 g" }, { name: "1 kg", price: "₹400" }] }), item("Repair", ""), item("Kurti (sample)", "₹799", { badge: "Sold out" })])), { can: 1, cannot: ["Repair", "Kurti (sample)"] });
});

test("the bill book: finished only where somebody counted", () => {
  const no = { units: 0, left: 0, bought: false, billed: false }, i = (qty, low_qty = 0, serial = false) => ({ qty, low_qty, serial });
  assert.equal(P.bookOut(i(0), no), false, "brought in from the website with a count nobody made");
  assert.equal(P.bookOut(i(-3), { ...no, billed: true }), false, "a shop that does not count goes below zero with its first bill");
  assert.equal(P.bookOut(i(0), { ...no, billed: true }), true, "sold down to nothing");
  assert.equal(P.bookOut(i(0), { ...no, bought: true }), true);
  assert.equal(P.bookOut(i(0, 5), no), true, "a warning level is set");
  assert.equal(P.bookOut(i(2, 5), { ...no, bought: true }), false);
  assert.equal(P.bookOut(i(0, 0, true), { ...no, units: 4, left: 1 }), false);
  assert.equal(P.bookOut(i(0, 0, true), { ...no, units: 4, left: 0 }), true);
  assert.equal(P.bookOut(i(0, 0, true), no), false, "a serial item nobody ever wrote a piece of");
  const rows = [{ name: "Shirt", variant: "Red" }, { name: "Shirt", variant: "" }, { name: "Shirt (Blue)", variant: "" }];
  assert.deepEqual(P.bookRows("Shirt (Red)", rows), [rows[0]]);
  assert.deepEqual(P.bookRows("Shirt (Blue)", rows), [rows[2]]);
  assert.deepEqual(P.bookRows("Shirt (Green)", rows), [rows[1]]);
  assert.deepEqual(P.bookRows("Belt", rows), []);
});

test("Razorpay is asked often while the page is open, then twice more, then never again", () => {
  const from = Date.parse("2026-12-28T10:00:00Z"), min = 60_000, o = { created_at: new Date(from).toISOString(), link_until: new Date(from + 30 * min).toISOString() };
  const at = []; let t = from + 2 * min;
  for (let n = P.nextLook(o, t); n !== null; n = P.nextLook(o, t)) { assert.ok(n > t); at.push(Math.round((n - from) / min)); t = n; }
  assert.deepEqual(at, [4, 6, 8, 10, 15, 20, 25, 30, 32, 60, 750]);
  assert.ok(at.length < 15);
});

test("the shop reads first that it is paid, and by which payment; the visitor reads what to do", () => {
  const lines = [{ name: "काजू कतली", qty: 2, price: "₹1,099 / kg", paise: 219800 }];
  const o = { code: "W-7K2M9Q", shop: "Asha Sweets", lines, total_paise: 219800, payment_id: "pay_ABC123", test: false, lang: "hi", name: "Ravi", address: "", note: "शाम को" };
  const text = P.paidText(o);
  assert.match(text.split("\n")[0], /^PAID ONLINE: पैसा आ गया ₹2,198 · W-7K2M9Q · Razorpay pay_ABC123$/);
  assert.deepEqual(text.split("\n").slice(1, 3), ["नाम: Ravi", "नोट: शाम को"], "who gets it stands before the things: a long order is cut at its end");
  assert.ok(text.endsWith(`\n${orderText([{ name: "काजू कतली", qty: 2, price: "₹1,099 / kg" }], "Asha Sweets", true)}`));
  assert.match(P.paidText({ ...o, test: true, lang: "en" }).split("\n")[0], /^TEST: no real money/);
  assert.match(P.paidText(o, ["pay_ZZZ"]), /दो बार.*pay_ZZZ/);
  const codes = ["off", "busy", "wait", "gone", "noprice", "sold", "changed", "twice", "phone", "empty", "small", "many"];
  for (const c of codes) for (const hi of [true, false]) {
    const s = P.say(c, hi, { name: "Tea", price: "₹120" });
    assert.ok(s.length > 10 && s.length < 220, `${c}: ${s.length}`); assert.equal(/[\u0900-\u097F]/.test(s), hi, c);
    assert.ok(!/undefined|null|error|link_id|gateway/i.test(s), s);
  }
  // Nobody is told "no money was taken" while an earlier payment may be on its way.
  assert.match(P.say("wait", false), /do not pay again/); assert.match(P.say("wait", true), /दोबारा न दें/);
  assert.match(P.say("changed", false, { name: "Tea", price: "₹120", count: 3 }), /and 2 more/);
});

test("the code can be read out on the phone, and two orders are the same only when every line is", () => {
  assert.match(P.orderCode(Uint8Array.from([0, 1, 2, 30, 31, 255])), /^W-[2-9A-HJ-NP-Z]{6}$/);
  const a = [{ name: "A", qty: 1, price: "₹1", paise: 100 }, { name: "B", qty: 2, price: "₹2", paise: 400 }];
  assert.ok(P.sameLines(a, [a[1], a[0]])); assert.ok(!P.sameLines(a, [a[0]])); assert.ok(!P.sameLines(a, [a[0], { ...a[1], qty: 1, paise: 200 }]));
});

test("a cart as the browser sends it is cleaned before anything is priced", () => {
  assert.deepEqual(cleanCart([{ name: "Tea", qty: 1e9, price: "₹1" }, { name: "Tea", qty: 5 }, { name: "X", qty: -2 }, { name: "Y", qty: 0.2 }, null, "x", { qty: 3 }]), [{ name: "Tea", qty: 99, price: "₹1" }]);
  assert.equal(P.priceCart(shop([item("A  B", "₹10")]), addToCart([], " A   B ", "₹10")).total, 1000, "spaces in a name do not lose the product");
});

test("the shop's coupon and delivery charge become two more lines of the order; nothing without rules, a bad code is simply not applied", () => {
  const priced = [{ name: "Tea", qty: 2, price: "₹120", paise: 24000 }];
  const rules = { coupons: [{ code: "SAVE10", kind: "pct", value: 10, min: 0, cap: 0, until: "" }], delivery: { charge: 40, free: 500, pincodes: [] } };
  assert.deepEqual(P.ruleLines(null, priced, "SAVE10", false, "2026-12-29"), []);
  assert.deepEqual(P.ruleLines(rules, [], "SAVE10", false, "2026-12-29"), []);
  const two = P.ruleLines(rules, priced, "save-10", true, "2026-12-29");
  assert.deepEqual(two.map((l) => [l.name, l.paise]), [["कूपन SAVE10", -2400], ["डिलीवरी", 4000]]);
  assert.equal(priced[0].paise + two[0].paise + two[1].paise, 25600, "₹240 − ₹24 + ₹40");
  // a code nobody knows: no coupon line, the delivery line stays; a cart that reaches `free` pays no delivery
  assert.deepEqual(P.ruleLines(rules, priced, "NOPE", false, "2026-12-29").map((l) => l.name), ["Delivery"]);
  assert.deepEqual(P.ruleLines(rules, [{ name: "Box", qty: 1, price: "₹600", paise: 60000 }], "", false, "2026-12-29"), []);
});
