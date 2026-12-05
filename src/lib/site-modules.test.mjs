// Run: node --test src/lib/site-modules.test.mjs
// Modules B (round 7): what an owner switches on is cleaned before it is stored; packages, team and quote read only the card's own words.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const m = await jiti.import("./site-modules.ts");

test("cleanModules: nothing / junk → null (an existing site stays as it was)", () => {
  for (const v of [undefined, null, "x", [], {}, { cart: { on: false } }, { other: { on: true } }, { cart: true }]) assert.equal(m.cleanModules(v), null, JSON.stringify(v));
});

test("cleanModules: switches, lists kept while off, limits, safe photos only", () => {
  const people = Array.from({ length: 15 }, (_, i) => ({ name: ` Person ${i} `, role: "Doctor", photo: i === 0 ? "javascript:alert(1)" : i === 1 ? "data:image/png;base64,xx" : i === 2 ? "https://x.supabase.co/a.jpg" : i === 3 ? "//evil.com/a.jpg" : "/art/tpl/doctor/a.jpg", line: "x".repeat(400), junk: 1 }));
  const out = m.cleanModules({ cart: { on: true }, quote: { on: true, x: 1 }, packages: { on: false, items: ["A", "A", " B ", "", 5, "C", "D", "E", "F", "G"] }, team: { on: true, people: [{ name: "" }, ...people] } });
  assert.deepEqual(out.cart, { on: true });
  assert.deepEqual(out.quote, { on: true });
  assert.deepEqual(out.packages, { on: false, items: ["A", "B", "C", "D", "E", "F"] });
  assert.equal(out.team.on, true);
  assert.equal(out.team.people.length, 12);
  assert.equal(out.team.people[0].name, "Person 0");
  assert.equal(out.team.people[0].photo, undefined);
  assert.equal(out.team.people[1].photo, undefined);
  assert.equal(out.team.people[2].photo, "https://x.supabase.co/a.jpg");
  assert.equal(out.team.people[3].photo, undefined);
  assert.equal(out.team.people[4].photo, "/art/tpl/doctor/a.jpg");
  assert.equal(out.team.people[0].line.length, 160);
  assert.equal("junk" in out.team.people[0], false);
});

test("moduleLive: on AND something to draw", () => {
  assert.equal(m.moduleLive({}, "cart"), false);
  assert.equal(m.moduleLive({ cart: { on: true } }, "cart"), true);
  assert.equal(m.moduleLive({ team: { on: true, people: [] } }, "team"), false);
  assert.equal(m.moduleLive({ team: { on: false, people: [{ name: "A" }] } }, "team"), false);
  assert.equal(m.moduleLive({ packages: { on: true, items: ["A"] } }, "packages"), true);
  assert.deepEqual(m.modulesOf({ site: { modules: { quote: { on: true } } } }), { quote: { on: true } });
  assert.deepEqual(m.modulesOf({}), {});
});

test("packagesOf: the picked items, their own included lines, price and duration — nothing made up", () => {
  const items = [
    { name: "Goa 3N/4D", price: "₹18,999", mrp: "₹22,000", features: ["Hotel", " Breakfast ", ""], specs: [] },
    { name: "Bridal makeup", price: "", mrp: "₹15,000", features: [], specs: [{ label: "Duration", value: "4 hours" }], desc: "HD makeup" },
    { name: "Monthly membership", price: "₹1,200", features: ["Gym floor"], specs: [] },
    { name: "Plain", features: [], specs: [] },
  ];
  const out = m.packagesOf(items, ["Bridal makeup", "Goa 3N/4D", "Gone item", "Goa 3N/4D", "Plain"]);
  assert.deepEqual(out.map((p) => p.name), ["Bridal makeup", "Goa 3N/4D", "Plain"]);
  assert.deepEqual(out[0], { name: "Bridal makeup", price: "₹15,000", mrp: "", duration: "4 hours", included: [], desc: "HD makeup", badge: "" });
  assert.equal(out[1].price, "₹18,999");
  assert.equal(out[1].mrp, "₹22,000");
  assert.equal(out[1].duration, "3N/4D");
  assert.deepEqual(out[1].included, ["Hotel", "Breakfast"]);
  assert.equal(out[2].price, "");
  assert.equal(out[2].duration, "");
});

test("quote: what is missing, the WhatsApp text and the lead text", () => {
  const f = { what: "Modular kitchen", where: "Sector 4, Rewari", when: "", budget: "₹1 lakh +", name: "Asha", phone: "+91 98765 43210" };
  assert.deepEqual(m.quoteMissing(f), []);
  assert.deepEqual(m.quoteMissing({ ...f, what: " ", phone: "12345" }), ["what", "phone"]);
  assert.equal(m.mobileOf("098765 43210"), "9876543210");
  assert.equal(m.mobileOf("5876543210"), "");
  assert.equal(m.quoteText(f, "TEST Interiors", false), [
    "Hi TEST Interiors, I'd like a quote (from your website):",
    "Need: Modular kitchen", "Where: Sector 4, Rewari", "Budget: ₹1 lakh +", "Name: Asha", "Phone: 9876543210",
  ].join("\n"));
  assert.equal(m.quoteText(f, "TEST Interiors", false, true), ["🧾 Quote request", "Need: Modular kitchen", "Where: Sector 4, Rewari", "Budget: ₹1 lakh +"].join("\n"));
  assert.match(m.quoteText(f, "TEST", true), /^नमस्ते TEST, मुझे कोटेशन चाहिए/);
  assert.equal(m.budgetChips("realestate", false)[0], "Under ₹10 lakh");
  assert.equal(m.budgetChips("electrician", true).at(-1), "अभी तय नहीं");
});
