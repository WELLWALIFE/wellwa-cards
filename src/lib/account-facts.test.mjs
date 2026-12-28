// Run: node --test src/lib/account-facts.test.mjs
// One thing typed once: which of the account's facts fills a form, which may be printed without asking, and what follows a changed profile.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const F = await jiti.import("./account-facts-calc.ts");
const { applyProfile, applySetup } = await jiti.import("./card-personalize.ts");
const { bookingFromHours } = await jiti.import("./site-booking.ts");
const { fillJwSetup, DEFAULT_JW_SETUP } = await jiti.import("./jewellery.ts");
const M = await jiti.import("./mobile.ts");
const card = (more = {}) => ({ id: "c1", company: "Asha Silk", name: "Asha", gstin: "06ABCDE1234F1Z5", avatarUrl: "https://x.in/logo.png", site: { enabled: true, logoUrl: "https://x.in/logo.png" },
  links: [{ type: "phone", value: "+919812234567" }, { type: "whatsapp", value: "+919800000001" }, { type: "email", value: "asha@x.in" }, { type: "upi", value: "asha@okaxis" }],
  pages: [{ blocks: [{ kind: "location", address: "12 MG Road, Rewari" }] }], ...more });

test("the card's links and address are read; a form also gets what only the account knows", () => {
  const { all, pub } = F.factsOf({ cards: [{ id: "c1", data: card() }], business: { address: "Old address", gstin: "06ABCDE1234F1Z5" }, profile: { phone: "+919999999999", card_facts: { upi: "old@ybl" } } });
  assert.deepEqual(pub, { phone: "9812234567", address: "12 MG Road, Rewari", gstin: "06ABCDE1234F1Z5", upi: "asha@okaxis", email: "asha@x.in" });
  assert.deepEqual(all, pub);
});
test("what does not stand on the public card is offered in a form, never printed by itself", () => {
  const { all, pub } = F.factsOf({ cards: [{ id: "c1", data: { links: [], pages: [{ hidden: true, blocks: [{ kind: "location", address: "Home 5" }] }] } }], business: { address: "Home 5, Rewari", gstin: "bad" }, contactEmail: "a@b.in", profile: { phone: "09812234567", card_facts: { upi: "me@ybl" } } });
  assert.deepEqual(pub, { phone: "", address: "", gstin: "", upi: "", email: "" });
  assert.deepEqual(all, { phone: "9812234567", address: "Home 5, Rewari", gstin: "", upi: "me@ybl", email: "a@b.in" });
  assert.deepEqual(F.factsOf({ cards: [] }).all, { phone: "", address: "", gstin: "", upi: "", email: "" });
});
test("of several cards the owner's main one speaks, else the oldest", () => {
  const cards = [{ id: "a", data: card({ links: [{ type: "phone", value: "9800000011" }] }) }, { id: "b", data: card({ links: [{ type: "phone", value: "9800000022" }] }) }];
  assert.equal(F.factsOf({ cards }).pub.phone, "9800000011");
  assert.equal(F.factsOf({ cards, profile: { card_facts: { primaryCardId: "b" } } }).pub.phone, "9800000022");
});
test("numbers, UPI and GSTIN are cleaned; rubbish is empty", () => {
  assert.deepEqual(["+91 98122 34567", "0731-222333", "abc", ""].map(F.plainPhone), ["9812234567", "0731-222333", "", ""]);
  assert.deepEqual(["ab@okaxis", "upi://pay?pa=shop%40ybl&pn=X", "a@b.com", "x"].map(F.plainUpi), ["ab@okaxis", "shop@ybl", "", ""]);
  assert.deepEqual(["06abcde1234f1z5", "ABC"].map(F.plainGstin), ["06ABCDE1234F1Z5", ""]);
});
test("a new name and logo go where the old ones stood; what is different there on purpose stays; other profiles touch nothing", () => {
  const was = { name: "Asha Silk", logo_url: "https://x.in/logo.png", city: "Rewari", persona: "business", is_default: true }, now = { ...was, name: "Asha Silk House", logo_url: "https://x.in/new.png" };
  const c = card(), n = applyProfile(c, was, now);
  assert.equal(n.company, "Asha Silk House"); assert.equal(n.site.logoUrl, "https://x.in/new.png"); assert.equal(n.avatarUrl, "https://x.in/new.png"); assert.equal(n.site.enabled, true);
  assert.equal(c.company, "Asha Silk");
  const own = applyProfile(card({ company: "Asha Silk Pvt Ltd", avatarUrl: "https://x.in/face.jpg" }), was, now);
  assert.equal(own.company, "Asha Silk Pvt Ltd"); assert.equal(own.avatarUrl, "https://x.in/face.jpg");
  assert.equal(applyProfile(c, { ...was, is_default: false }, now), c);
  assert.equal(applyProfile(c, was, { ...was }), c);
  assert.equal(applyProfile(c, { ...was, persona: "personal" }, { ...was, persona: "personal", name: "Asha D" }), c);
  assert.deepEqual(F.followers(was, { ...was, city: "Gurgaon" }, { city: "" }), { city: "Gurgaon" });
  assert.deepEqual(F.followers(was, { ...was, city: "" }, { city: "Rewari" }), {});            // emptied there: not emptied here
});
test("the GST number of the set-up reaches the card; without one the card keeps its own", () => {
  const s = { name: "", business: "", photo: null, logo: null, phone: "" };
  assert.equal(applySetup(card(), { ...s, gstin: "07ABCDE1234F1Z5" }).gstin, "07ABCDE1234F1Z5");
  assert.equal(applySetup(card(), s).gstin, "06ABCDE1234F1Z5");
});
// Live test, 28 Dec 2026: one full stop in "About us" of the website editor, and Save also laid the account's name, logo, address and
// GST number over the website's own.
{
  const site = () => card({ company: "Asha Silk", name: "Asha", gstin: undefined, about: "Silk since 1990", site: { enabled: true, logoUrl: "https://x.in/site.png" }, avatarUrl: "https://x.in/site.png",
    pages: [{ slug: "home", blocks: [{ id: "a", kind: "about", title: "About", body: "Silk since 1990" }] }, { slug: "contact", blocks: [{ id: "c", kind: "contact", title: "Contact" }] }] });
  const was = { name: "Asha Devi", business: "Asha Silk Private Limited", gstin: "06ABCDE1234F1Z5", phone: "9000000001", whatsapp: "", phone2: "", email: "", map: "", upi: "asha@okaxis", instagram: "", facebook: "", youtube: "", photo: null, logo: "https://x.in/site.png", screen: "about" };
  const facts = { about: "Silk since 1990", oldAbout: "Silk since 1990", hours: "Mon–Sat 10 AM – 8 PM", oldHours: "Mon–Sat 10 AM – 8 PM", address: "704 Palm Court, Gurgaon", oldAddress: "704 Palm Court, Gurgaon", map: "", banner: "", oldBanner: "", photos: [], oldPhotos: [], designation: "", oldDesignation: "" };
  const form = (more = {}) => ({ name: was.name, business: was.business, gstin: was.gstin, photo: null, logo: was.logo, phone: was.phone, whatsapp: "", phone2: "", oldPhoto: null, oldLogo: "https://x.in/account.png", was, facts, ...more });
  const kinds = (c) => c.pages.flatMap((p) => p.blocks).map((b) => b.kind);

  test("a focused edit writes only what was changed in it", () => {
    const n = applySetup(site(), form({ facts: { ...facts, about: "Silk since 1990." } }));
    const want = site(); want.about = "Silk since 1990."; want.pages[0].blocks[0].body = "Silk since 1990.";
    assert.deepEqual(n, want);
  });
  test("a changed name, number, logo or GST number reaches the website, each alone", () => {
    const one = (more, w = {}) => applySetup(site(), form({ ...more, was: { ...was, ...w } }));
    assert.equal(one({ business: "Asha Silk House" }).company, "Asha Silk House");
    assert.equal(one({ business: "Asha Silk House" }).name, "Asha");
    assert.equal(one({ gstin: "07ABCDE1234F1Z5" }).gstin, "07ABCDE1234F1Z5");
    assert.equal("gstin" in applySetup(card(), form({ gstin: "" })), false);                        // the box was emptied
    const logo = one({ logo: "https://x.in/new.png" });
    assert.equal(logo.site.logoUrl, "https://x.in/new.png"); assert.equal(logo.avatarUrl, "https://x.in/new.png"); assert.equal(logo.gstin, undefined);
    const tel = one({ phone: "9000000002" }, { screen: "you" }).links;
    assert.deepEqual(tel.map((l) => l.value), ["+919000000002", "+919000000002", "asha@x.in", "asha@okaxis"]);
    assert.deepEqual(one({ whatsapp: "9000000009" }, { screen: "you" }).links.map((l) => l.value), ["+919812234567", "+919000000009", "asha@x.in", "asha@okaxis"]);
    assert.deepEqual(one({ phone2: "9000000007" }, { screen: "you" }).links.map((l) => l.value), ["+919812234567", "+919000000007", "+919800000001", "asha@x.in", "asha@okaxis"]);
    assert.deepEqual(one({ whatsapp: undefined, phone2: undefined }, { whatsapp: "9000000009", screen: "you" }).links, site().links);   // the facts were not read
  });
  test("a new photo of the owner does not take the place of the shop's logo", () => {
    assert.equal(applySetup(site(), form({ photo: "https://x.in/me.jpg", was: { ...was, photo: "https://x.in/me.jpg" } })).avatarUrl, "https://x.in/site.png");
    assert.equal(applySetup({ ...site(), lead: "business" }, form({ photo: "https://x.in/me2.jpg" })).avatarUrl, "https://x.in/site.png");
  });
  test("a section taken off the website does not come back from another screen; Map & timings adds it", () => {
    assert.deepEqual(kinds(applySetup(site(), form({ facts: { ...facts, about: "New words" } }))), ["about", "contact"]);
    const w = { ...was, screen: "where" };
    const stand = applySetup(site(), form({ was: w }));
    assert.deepEqual(kinds(stand), ["about", "hours", "location", "contact"]);
    assert.equal(stand.pages[1].blocks[1].address, "704 Palm Court, Gurgaon"); assert.equal(stand.company, "Asha Silk"); assert.equal(stand.gstin, undefined);
    assert.deepEqual(kinds(applySetup(site(), form({ was: w, facts: { ...facts, hours: "Mon–Sat 9 AM – 6 PM" } }))), ["about", "hours", "contact"]);
    assert.deepEqual(kinds(applySetup(site(), form({ was: w, facts: { ...facts, address: "12 MG Road, Rewari" } }))), ["about", "location", "contact"]);
    assert.deepEqual(kinds(applySetup(site(), form({ was: { ...was, screen: "trade" }, facts: { ...facts, address: "704 Palm Court, Delhi" } }))), ["about", "contact"]);
  });
  test("saved without any change, the About screen adds the GST number and logo the website has none of", () => {
    const bare = { ...site(), site: { enabled: true } };
    const n = applySetup(bare, form({ logo: "https://x.in/account.png", was: { ...was, logo: "https://x.in/account.png" } }));
    assert.equal(n.gstin, "06ABCDE1234F1Z5"); assert.equal(n.site.logoUrl, "https://x.in/account.png"); assert.equal(n.company, "Asha Silk");
    assert.equal(applySetup(site(), form()).site.logoUrl, "https://x.in/site.png");
  });
  test("UPI and social: the changed one goes on or off, the website's others stay", () => {
    const c = card({ links: [...card().links, { type: "instagram", value: "https://instagram.com/ownpage" }] }), w = { ...was, screen: "extras" };
    const pay = { upi: "asha@okaxis", instagram: "", facebook: "", youtube: "" };
    const val = (x, t) => x.links.find((l) => l.type === t)?.value;
    const fb = applySetup(c, form({ was: w, facts: { ...facts, ...pay, facebook: "ashasilk" } }));
    assert.equal(val(fb, "facebook"), "https://facebook.com/ashasilk"); assert.equal(val(fb, "instagram"), "https://instagram.com/ownpage"); assert.equal(val(fb, "upi"), "asha@okaxis");
    assert.equal(val(applySetup(c, form({ was: w, facts: { ...facts, ...pay, upi: "" } })), "upi"), undefined);
    assert.deepEqual(applySetup(c, form({ was: w, facts: { ...facts, ...pay } })).links, c.links);
    const none = applySetup({ ...c, links: [] }, form({ was: { ...w, instagram: "ashasilk" }, facts: { ...facts, ...pay, instagram: "ashasilk" } }));
    assert.deepEqual(none.links.map((l) => l.value), ["asha@okaxis", "https://instagram.com/ashasilk"]);
  });
  test("a new address changes the main one, never another branch's", () => {
    const two = (a) => ({ ...site(), pages: [{ slug: "contact", blocks: [{ id: "1", kind: "location", title: "Shop", address: a }, { id: "2", kind: "location", title: "Branch", address: "Sector 5, Rohtak", mapUrl: "https://maps.app.goo.gl/b" }] }] });
    const at = (x) => x.pages[0].blocks.map((b) => [b.address, b.mapUrl]);
    const w = { ...was, screen: "where" }, f = { ...facts, address: "12 MG Road, Rewari", map: "https://maps.app.goo.gl/new" };
    assert.deepEqual(at(applySetup(two("704 Palm Court, Gurgaon"), form({ was: w, facts: f }))), [["12 MG Road, Rewari", "https://maps.app.goo.gl/new"], ["Sector 5, Rohtak", "https://maps.app.goo.gl/b"]]);
    assert.deepEqual(at(applySetup(two("Gurgaon"), form({ was: w, facts: f }))), [["12 MG Road, Rewari", "https://maps.app.goo.gl/new"], ["Sector 5, Rohtak", "https://maps.app.goo.gl/b"]]);
    // The city changed on "Kind of work": it follows where the website shows the old address, not over other words.
    const t = { ...was, screen: "trade" }, g = { ...facts, address: "704 Palm Court, Delhi" };
    assert.equal(at(applySetup(two("704 Palm Court, Gurgaon"), form({ was: t, facts: g })))[0][0], "704 Palm Court, Delhi");
    assert.equal(at(applySetup(two("Near Metro, Gurgaon"), form({ was: t, facts: g })))[0][0], "Near Metro, Gurgaon");
  });
  test("the About the AI wrote again for a new name keeps off words the website has of its own", () => {
    const t = { ...was, screen: "trade" };
    assert.equal(applySetup(site(), form({ was: t, facts: { ...facts, about: "AI words", oldAbout: "Older words" } })).about, "Silk since 1990");
    assert.equal(applySetup(site(), form({ was: t, facts: { ...facts, about: "AI words" } })).about, "AI words");
  });
}
test("jewellery settings take the account's facts into empty boxes, with the GSTIN's state", () => {
  const f = fillJwSetup(DEFAULT_JW_SETUP, { phone: "9812234567", address: "12 MG Road", gstin: "06ABCDE1234F1Z5", upi: "a@okaxis" });
  assert.deepEqual(f.filled, ["phone", "address", "gstin", "bank"]); assert.equal(f.setup.stateCode, "06"); assert.equal(f.setup.bank, "UPI: a@okaxis");
  assert.deepEqual(fillJwSetup({ ...f.setup, phone: "1" }, { phone: "2" }).filled, []); assert.deepEqual(fillJwSetup(DEFAULT_JW_SETUP, null).filled, []);
});
test("a corrected GSTIN brings its own state; a half-typed one leaves it", () => {
  assert.equal(M.cleanMsSetup({ gstin: "27ABCDE1234F1Z5", stateCode: "06" }).stateCode, "27");
  assert.equal(M.cleanMsSetup({ gstin: "27ABC", stateCode: "06" }).stateCode, "06");
  assert.equal(M.cleanMsSetup({ stateCode: "06" }).stateCode, "06");
});
test("the shop's hours as booking hours, only when they are plain", () => {
  const all = [0, 1, 2, 3, 4, 5, 6];
  assert.deepEqual(bookingFromHours([{ day: "Mon–Sat", time: "10 AM – 8 PM" }, { day: "Sunday", time: "Closed" }]), { days: [1, 2, 3, 4, 5, 6], from: 10, to: 19 });
  assert.deepEqual(bookingFromHours([{ day: "10 AM – 8 PM", time: "" }]), { days: all, from: 10, to: 19 });
  assert.deepEqual(bookingFromHours([{ day: "सोम से शनि", time: "9:30 am - 7 pm" }]), { days: [1, 2, 3, 4, 5, 6], from: 10, to: 18 });
  assert.deepEqual(bookingFromHours([{ day: "Sat - Mon", time: "9am-5pm" }]), { days: [0, 1, 6], from: 9, to: 16 });
  for (const bad of [[], undefined, [{ day: "Mon–Sat", time: "10 AM – 1 PM, 4 PM – 8 PM" }], [{ day: "Mon", time: "10 AM – 8 PM" }, { day: "Tue", time: "11 AM – 8 PM" }], [{ day: "On call", time: "" }], [{ day: "Festival days", time: "10 AM – 8 PM" }]]) assert.equal(bookingFromHours(bad), null);
});
