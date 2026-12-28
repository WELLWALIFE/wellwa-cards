// Run: node --test src/lib/site-legal.test.mjs
// The business's own Privacy / Terms / Refund pages say only what the card says: no invented time limit, no invented contact.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const L = await jiti.import("./site-legal.ts");

const card = (over = {}) => ({
  id: "1", username: "test-sharma", name: "Ramesh Sharma", company: "TEST Sharma Sweets", jobTitle: "Sweet shop", tagline: "", about: "",
  avatarColor: "#000", themeColor: "#aa3300", template: "classic", verified: false, plan: "free", active: true, views: 0, createdAt: "",
  links: [
    { id: "a", type: "phone", label: "", value: "98765 43210" },
    { id: "b", type: "whatsapp", label: "", value: "9876543210" },
    { id: "c", type: "email", label: "", value: "hello@example.com" },
  ],
  pages: [{ id: "p", slug: "home", label: "Home", blocks: [
    { id: "x", kind: "product", title: "Sweets", items: [{ name: "Kaju Katli", price: "₹325", features: [], specs: [] }, { name: "Rasgulla", features: [], specs: [] }] },
    { id: "y", kind: "location", title: "Visit", address: "12 Main Bazaar, Rewari" },
  ] }],
  seo: { city: "Rewari" },
  gstin: "06abcde1234f1z5",
  ...over,
});
const text = (doc) => [doc.title, doc.lede, ...doc.sections.flatMap((s) => [s.h, ...s.p]), ...doc.contact].join("\n");

test("facts come from the card only", () => {
  const f = L.legalFacts(card());
  assert.equal(f.business, "TEST Sharma Sweets");
  assert.equal(f.address, "12 Main Bazaar, Rewari");
  assert.equal(f.phone, "9876543210");
  assert.equal(f.gstin, "06ABCDE1234F1Z5");
  assert.equal(f.sells, "products");
  assert.deepEqual(f.items, ["Kaju Katli", "Rasgulla"]);
  assert.equal(f.bookings, false);
  assert.equal(f.upi, false);
  assert.equal(f.tracking, false);
  assert.equal(f.host, "Shubhora");
});

test("every page names the business and its contact, in English and Hindi", () => {
  const f = L.legalFacts(card());
  for (const kind of L.LEGAL_KINDS) for (const lang of ["en", "hi"]) {
    const t = text(L.legalDoc(kind, f, lang));
    assert.match(t, /TEST Sharma Sweets/);
    assert.match(t, /9876543210/);
    assert.match(t, /GSTIN: 06ABCDE1234F1Z5/);
    if (lang === "hi") assert.match(t, /[ऀ-ॿ]/, `${kind} in Hindi has Devanagari`);
  }
});

test("the refund page invents no time limit or number", () => {
  const f = L.legalFacts(card());
  for (const lang of ["en", "hi"]) {
    const t = text(L.legalDoc("refund", f, lang));
    assert.doesNotMatch(t.replace(/9876543210|06ABCDE1234F1Z5|12 Main Bazaar/g, ""), /\d/, "no number but the card's own");
  }
});

test("bookings, UPI and tracking appear only when the card has them", () => {
  const plain = text(L.legalDoc("terms", L.legalFacts(card()), "en"));
  assert.doesNotMatch(plain, /Bookings|UPI/);
  const withAll = card({
    links: [...card().links, { id: "u", type: "upi", label: "", value: "shop@upi" }],
    pages: [{ id: "p", slug: "home", label: "Home", blocks: [{ id: "z", kind: "appointment", title: "Book", url: "", note: "" }] }],
    fbPixelId: "123",
  });
  const f = L.legalFacts(withAll);
  assert.equal(f.bookings, true); assert.equal(f.upi, true); assert.equal(f.tracking, true); assert.equal(f.sells, "none");
  assert.match(text(L.legalDoc("terms", f, "en")), /Bookings[\s\S]*UPI/);
  assert.match(text(L.legalDoc("privacy", f, "en")), /cookies/);
  assert.match(text(L.legalDoc("refund", f, "hi")), /UPI/);
});

test("online payment in the cart: said on all three pages, and only where the owner switched it on", () => {
  const on = card({ site: { enabled: true, cartPay: true } }), off = card({ site: { enabled: true, cartPay: false } }), none = card();
  for (const kind of L.LEGAL_KINDS) for (const lang of ["en", "hi"]) {
    const t = (c) => text(L.legalDoc(kind, L.legalFacts(c), lang));
    assert.equal(t(off), t(none)); assert.doesNotMatch(t(none), /Razorpay|online/i);
    assert.match(t(on), kind === "refund" ? /UPI/ : /Razorpay/, `${kind} ${lang}`);
    assert.doesNotMatch(t(on).replace(/9876543210|06ABCDE1234F1Z5|12 Main Bazaar/g, ""), /\d/, "no number, no time limit of ours");
  }
  // Beside a UPI id both are said, each once.
  const both = L.legalDoc("terms", L.legalFacts(card({ site: { enabled: true, cartPay: true }, links: [...card().links, { id: "u", type: "upi", label: "", value: "shop@upi" }] })), "en").sections.filter((s) => s.h === "Payments");
  assert.equal(both.length, 1); assert.equal(both[0].p.length, 2);
});

test("no contact on the card: the form is the way, nothing made up", () => {
  const f = L.legalFacts(card({ links: [], gstin: "", pages: [] }));
  const t = text(L.legalDoc("privacy", f, "en"));
  assert.match(t, /contact form on this website/);
  assert.doesNotMatch(t, /Phone:|Email:|GSTIN/);
});

test("a white-label host is named instead of Shubhora", () => {
  const t = text(L.legalDoc("terms", L.legalFacts(card(), { host: "TEST Brand" }), "en"));
  assert.match(t, /runs on TEST Brand/);
  assert.doesNotMatch(t, /Shubhora/);
});

test("the switch is off unless SITE_LEGAL=1", () => {
  assert.equal(L.legalPagesOn({}), false);
  assert.equal(L.legalPagesOn({ SITE_LEGAL: "0" }), false);
  assert.equal(L.legalPagesOn({ SITE_LEGAL: "1" }), true);
  assert.equal(L.isLegalKind("refund"), true);
  assert.equal(L.isLegalKind("about"), false);
});
