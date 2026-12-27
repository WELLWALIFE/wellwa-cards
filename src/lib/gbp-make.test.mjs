// Run: node --test src/lib/gbp-make.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import * as G from "./gbp-make.ts";
const F = (o = {}) => ({ title: "Asha Store", category: "categories/gcid:grocery_store", categoryName: "Grocery store", phone: "+91 98122 34567", place: "shop", address: "Shop 4, Main Bazaar, Near Bus Stand", city: "Hisar", state: "Haryana", pin: "125001", website: "asha.in", about: "Daily groceries.", days: [0, 1, 2, 3, 4, 5], open: "09:00", close: "21:30", ...o });

test("the address of a card falls into Google's boxes", () => {
  const a = "Shop 4, Main Bazaar, Hisar, Haryana - 125 001, India";
  assert.equal(G.pinOf(a), "125001"); assert.equal(G.stateOf(a), "Haryana"); assert.equal(G.streetOf(a, "Hisar", "Haryana", "125001"), "Shop 4, Main Bazaar");
  assert.equal(G.pinOf("Main road, call 9812234567"), ""); assert.equal(G.stateOf("Main road", "09ABCDE1234F1Z5"), "Uttar Pradesh"); assert.equal(G.stateOf("Sector 5, New Delhi 110001"), "Delhi"); assert.equal(G.stateOf("Main road"), "");
  assert.equal(G.streetOf("Delhi Gate Road, Hisar", "Hisar", "Haryana", ""), "Delhi Gate Road");
});
test("the card's hours when they are one time for all days, else empty", () => {
  assert.deepEqual(G.simpleHours([{ dayOfWeek: ["Monday", "Tuesday"], opens: "10:00", closes: "20:00" }]), { days: [0, 1], open: "10:00", close: "20:00" });
  assert.deepEqual(G.simpleHours([{ dayOfWeek: ["Monday"], opens: "10:00", closes: "20:00" }, { dayOfWeek: ["Sunday"], opens: "11:00", closes: "14:00" }]).days, []);
  assert.deepEqual(G.simpleHours([]).days, []);
});
test("a good form becomes Google's location", () => {
  const r = G.checkForm(F(), false); assert.ok("form" in r, JSON.stringify(r));
  assert.deepEqual(G.locationBody(r.form), {
    title: "Asha Store", languageCode: "en", phoneNumbers: { primaryPhone: "+919812234567" }, categories: { primaryCategory: { name: "categories/gcid:grocery_store" } },
    storefrontAddress: { regionCode: "IN", postalCode: "125001", administrativeArea: "Haryana", locality: "Hisar", addressLines: ["Shop 4, Main Bazaar, Near Bus Stand"] },
    websiteUri: "https://asha.in", profile: { description: "Daily groceries." },
    regularHours: { periods: [0, 1, 2, 3, 4, 5].map((d) => ({ openDay: G.WEEK[d], openTime: { hours: 9 }, closeDay: G.WEEK[d], closeTime: { hours: 21, minutes: 30 } })) }, openInfo: { status: "OPEN" },
  });
});
test("a business that goes to its customers shows no address; closing after midnight is the next day", () => {
  const r = G.checkForm(F({ place: "visit", address: "", pin: "", days: [6], open: "18:00", close: "02:00", website: "", about: "" }), true); assert.ok("form" in r);
  const area = { placeId: "p1", placeName: "Hisar, Haryana, India" }, b = G.locationBody(r.form, area); assert.equal("storefrontAddress" in b, false); assert.deepEqual(b.serviceArea, { businessType: "CUSTOMER_LOCATION_ONLY", places: { placeInfos: [area] }, regionCode: "IN" });
  assert.deepEqual(b.regularHours.periods, [{ openDay: "SUNDAY", openTime: { hours: 18 }, closeDay: "MONDAY", closeTime: { hours: 2 } }]);
  const both = G.locationBody(G.checkForm(F({ place: "both" }), true).form, area); assert.deepEqual(both.serviceArea, { businessType: "CUSTOMER_AND_BUSINESS_LOCATION", places: { placeInfos: [area] } });
  assert.deepEqual([{ place: "visit", city: "" }, { place: "visit", state: "" }].map((o) => G.checkForm(F({ address: "", pin: "", ...o }), true).field), ["city", "state"]); assert.ok(both.storefrontAddress);
});
test("what Google would refuse is said first, at its own box", () => {
  const field = (o) => { const r = G.checkForm(F(o), false); return "no" in r ? r.field : ""; };
  assert.deepEqual([{ title: "" }, { title: "Asha 9812234567" }, { title: "asha.com" }, { category: "Grocery" }, { phone: "123" }, { address: "" }, { pin: "12" }, { state: "Hariana" }, { website: "nope" }, { about: "Call 98122 34567" }, { open: "" }].map(field), ["title", "title", "title", "category", "phone", "address", "pin", "state", "website", "about", "open"]);
  assert.equal(field({ days: [], open: "", close: "" }), ""); assert.equal(G.checkForm(null, true).field, "title");
});
test("the kinds of business that hold more of the words come first", () => {
  const l = ["Animal watering hole", "Water park", "Water Purification Company", "Water Filter Supplier"].map((displayName) => ({ displayName }));
  assert.deepEqual(G.rankCategories(l, "Water ionizer / purifier").map((c) => c.displayName), ["Water Purification Company", "Animal watering hole", "Water park", "Water Filter Supplier"]);
  assert.equal(G.rankCategories(l, "water")[0].displayName, "Animal watering hole"); // one word alone cannot tell: the page sends all the words as "whole"
  assert.deepEqual(G.rankCategories(l, "पानी"), l); assert.match(G.makeError("service_area.places Field is required", false), /city/);
});
test("a long address keeps to five lines", () => {
  const r = G.checkForm(F({ address: Array.from({ length: 12 }, (_, i) => `Building number ${i}`).join(", ") }), false);
  const l = G.locationBody(r.form).storefrontAddress.addressLines; assert.ok(l.length <= 5); assert.match(l.join(", "), /Building number 11$/);
});
test("Google's ways to verify: codes here, the video on Google", () => {
  assert.deepEqual(G.verifyWays({ options: [{ verificationMethod: "SMS", phoneNumber: "+91981" }, { verificationMethod: "EMAIL", emailData: { user: "info", domain: "asha.in" } }, { verificationMethod: "VIDEO" }] }), [{ method: "SMS", to: "+91981" }, { method: "EMAIL", to: "info@asha.in" }]);
  assert.deepEqual(G.verifyWays(null), []);
  assert.match(G.makeError("Request contains an invalid argument: storefrontAddress.postal_code", false), /address/); assert.match(G.makeError("My Business API has not been used in project 1", true), /चालू नहीं/);
});
