// Run: node --test src/lib/gm-tell-calc.test.mjs
// "Tell the manager, it does it": the rules. What the AI may answer with and how its answer is checked, how a name the owner said is
// matched to a real record, and the words on a card. Nothing here needs a database or an AI.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./gm-tell-calc.ts");

test("an amount is a plain number of rupees, or nothing", () => {
  assert.equal(C.amount(950), 950);
  assert.equal(C.amount("₹1,250"), 1250);
  assert.equal(C.amount("12.5"), 12.5);
  assert.equal(C.amount("about 900"), null);
  assert.equal(C.amount(-5), null);
  assert.equal(C.amount(1e10), null);
  assert.equal(C.amount(null), null);
  assert.equal(C.amount(NaN), null);
});

test("the AI's answer: unknown actions are dropped, at most three are kept", () => {
  const r = C.cleanRouted({ kind: "do", actions: [{ do: "price", name: "Fan", price: 950 }, { do: "delete_everything" }, { do: "stock", name: "Fan", mode: "add", qty: "10" }, "junk", null] });
  assert.equal(r.kind, "do");
  assert.deepEqual(r.wants.map((w) => w.do), ["price", "stock"]);
  assert.deepEqual(r.wants[0], { do: "price", name: "Fan", alt: "", price: 950, mrp: null, where: "" });
  assert.equal(r.wants[1].qty, 10);
  const five = C.cleanRouted({ kind: "do", actions: Array.from({ length: 5 }, (_, i) => ({ do: "remind", title: `Work ${i}` })) });
  assert.equal(five.wants.length, 3);
});

test("the AI's answer: a value it should not have made up becomes empty, never a guess", () => {
  const w = (a) => C.cleanRouted({ kind: "do", actions: [a] }).wants?.[0];
  assert.equal(w({ do: "price", name: "Fan", price: "cheap" }).price, null);
  assert.equal(w({ do: "price", name: "Fan", price: 0 }).price, null);
  assert.equal(w({ do: "stock", name: "Fan", mode: "double", qty: 2.5 }).mode, "set");
  assert.equal(w({ do: "stock", name: "Fan", mode: "less", qty: 2.5 }).qty, null);
  assert.equal(w({ do: "lead_stage", who: "Ravi", stage: "sold" }).stage, "");
  assert.equal(w({ do: "lead_stage", who: "Ravi", stage: "converted" }).stage, "converted");
  assert.equal(w({ do: "lead_task", who: "Ravi", type: "fax", at: "tomorrow" }).type, "call");
  assert.equal(w({ do: "lead_task", who: "Ravi", at: "tomorrow" }).at, "");
  assert.equal(w({ do: "lead_task", who: "Ravi", at: "2026-12-25T11:00" }).at, "2026-12-25T11:00");
  assert.equal(w({ do: "bill_pay", who: "Ravi", amount: 500, mode: "paytm" }).mode, "");
  assert.equal(w({ do: "bill_pay", who: "Ravi", amount: 500, mode: "upi" }).mode, "upi");
  assert.equal(w({ do: "price", name: "x".repeat(300), price: 5 }).name.length, 100);
});

test("the AI's answer: a bill's lines", () => {
  const b = C.cleanRouted({ kind: "do", actions: [{ do: "bill", type: "quote", customer: "Asha", lines: [{ name: "Fan", qty: 0 }, { name: "", qty: 2 }, { name: "Bulb", qty: "3", price: "40" }], paid: "cash", discount: -50 }] }).wants[0];
  assert.equal(b.type, "sale");
  assert.equal(b.paid, "cash");
  assert.equal(b.discount, 0);
  assert.deepEqual(b.lines, [{ name: "Fan", alt: "", qty: 1, price: null }, { name: "Bulb", alt: "", qty: 3, price: 40 }]);
  assert.equal(C.cleanRouted({ kind: "do", actions: [{ do: "bill", lines: [] }] }).kind, "none");
  const many = C.cleanRouted({ kind: "do", actions: [{ do: "bill", type: "estimate", lines: Array.from({ length: 30 }, (_, i) => ({ name: `Item ${i}` })) }] }).wants[0];
  assert.equal(many.type, "estimate");
  assert.equal(many.lines.length, 12);
});

test("the AI's answer: everything that is not understood is 'none'", () => {
  for (const raw of [null, undefined, "do it", [], {}, { kind: "run" }, { kind: "do" }, { kind: "do", actions: [] }, { kind: "do", actions: [{ do: "site_edit", words: "a" }] }, { kind: "ask", question: "  " }])
    assert.equal(C.cleanRouted(raw).kind, "none", JSON.stringify(raw));
  assert.deepEqual(C.cleanRouted({ kind: "ask", question: "Which  fan?" }), { kind: "ask", question: "Which fan?", fields: [] });
  assert.deepEqual(C.cleanRouted({ kind: "answer", text: "I think ₹5,000" }), { kind: "answer" });     // its own words are never passed on
  assert.deepEqual(C.cleanRouted({ kind: "hello" }), { kind: "hello" });
});

test("only a screen is wanted: that screen, or the list of all tools", () => {
  assert.deepEqual(C.cleanRouted({ kind: "open", screen: "website" }), { kind: "open", screen: "website" });
  assert.deepEqual(C.cleanRouted({ kind: "open", screen: "my shop" }), { kind: "open", screen: "tools" });
  assert.equal(C.SCREENS.manager_setup.href, "/poster/manager/setup");
});
test("what it cannot do: a screen that exists, or the list of all tools", () => {
  assert.deepEqual(C.cleanRouted({ kind: "cannot", screen: "setup" }), { kind: "cannot", screen: "setup" });
  assert.deepEqual(C.cleanRouted({ kind: "cannot", screen: "nowhere" }), { kind: "cannot", screen: "tools" });
  assert.deepEqual(C.cleanRouted({ kind: "cannot", screen: "constructor" }), { kind: "cannot", screen: "tools" });
  assert.deepEqual(C.screenLink("setup", true), { href: "/poster/setup/all", label: "सेटअप" });
  assert.equal(C.screenLink("nowhere", false).href, "/poster/tools");
  for (const s of Object.values(C.SCREENS)) assert.match(s.href, /^\/poster/);
});

test("a name the owner said: the same name wins, then the words, and two that fit are never picked for them", () => {
  const list = [{ id: "1", name: "Ceiling Fan 48" }, { id: "2", name: "Table Fan" }, { id: "3", name: "Fan" }, { id: "4", name: "iPhone 13 cover" }];
  assert.equal(C.pick(list, "fan").one.id, "3");
  assert.equal(C.pick(list, "FAN ").one.id, "3");
  assert.equal(C.pick(list, "ceiling").one.id, "1");
  assert.equal(C.pick(list, "fan table").one.id, "2");
  assert.deepEqual(C.pick(list, "fa").many.map((x) => x.id), ["1", "2", "3"]);
  assert.deepEqual(C.pick(list, "cooler"), { none: true });
  assert.deepEqual(C.pick(list, ""), { none: true });
  assert.equal(C.pick(list, "phone cover").one.id, "4");          // four letters or more may sit inside a word
  assert.deepEqual(C.pick(list, "one"), { none: true });         // three letters may not
});

test("a name in Hindi letters, and the same name in the other script", () => {
  const list = [{ id: "1", name: "पंखा" }, { id: "2", name: "पंखा बड़ा" }, { id: "3", name: "Mixer" }];
  assert.equal(C.pick(list, "पंखा").one.id, "1");
  assert.equal(C.pick(list, "बड़ा पंखा").one.id, "2");
  assert.equal(C.pick(list, "pankha", "पंखा").one.id, "1");
  assert.equal(C.pick(list, "मिक्सर", "mixer").one.id, "3");
  assert.equal(C.norm("पंखा-बड़ा!"), "पंखा बड़ा");
});

test("a person is also found by what stands beside the name", () => {
  const list = [{ id: "1", name: "Ravi", more: "98765 43210, Hisar" }, { id: "2", name: "Ravi", more: "90000 11111, Rohtak" }];
  assert.equal(C.pick(list, "ravi").many.length, 2);
  assert.equal(C.pick(list, "ravi hisar").one.id, "1");
  assert.equal(C.pick(list, "90000").one.id, "2");
});

test("money, phones and a website price that keeps its tail", () => {
  assert.equal(C.rs(125000), "₹1,250");
  assert.equal(C.rs(99950), "₹999.5");
  assert.equal(C.paiseOf(12.34), 1234);
  assert.equal(C.cleanPhone("98765 43210"), "+919876543210");
  assert.equal(C.cleanPhone("09876543210"), "+919876543210");
  assert.equal(C.cleanPhone("+91 98765-43210"), "+919876543210");
  assert.equal(C.cleanPhone("12345"), "");
  assert.equal(C.billPhone("98765 43210"), "+919876543210");
  assert.equal(C.billPhone("+91 98765 43210"), "+919876543210");
  assert.equal(C.billPhone("12345 67890"), "");                    // the bill book takes Indian mobiles only
  assert.equal(C.showPhone("+919876543210"), "98765 43210");
  assert.equal(C.priceText("900/kg", 950), "950/kg");
  assert.equal(C.priceText("₹1,200 per plate", 1300), "1300 per plate");
  assert.equal(C.priceText("1200", 1300), "1300");
  assert.equal(C.priceText("", 500), "500");
  assert.equal(C.priceText("₹450 onwards", 500), "500");
  assert.equal(C.withRupee("950/kg"), "₹950/kg");
  assert.equal(C.withRupee("₹950"), "₹950");
  assert.equal(C.withRupee(""), "");
});

test("time: India time in, the database's time out", () => {
  assert.equal(C.atIso("2026-12-25T11:00"), "2026-12-25T05:30:00.000Z");
  assert.match(C.whenSay("2026-12-25T05:30:00.000Z", false), /25 Dec.*11:00/);
  assert.equal(C.whenSay("not a date", false), "");
  assert.equal(C.nowLine(Date.UTC(2026, 11, 24, 17, 20)), "2026-12-24 (Thursday) 22:50");
  assert.equal(C.istDay(Date.UTC(2026, 11, 24, 19, 0)), "2026-12-25");
});

test("a line is cut at a word", () => {
  assert.equal(C.clip("Free home delivery in the whole city", 20), "Free home delivery");
  assert.equal(C.clip("Short", 20), "Short");
  assert.equal(C.clip("Supercalifragilisticexpialidocious", 10), "Supercalif");
});

test("money received is laid on the oldest bill first, and never more than is due", () => {
  const bills = [{ id: "a", code: "S-1", balance: 30000 }, { id: "b", code: "S-2", balance: 50000 }];
  assert.deepEqual(C.splitPay(bills, 60000), [{ id: "a", code: "S-1", paise: 30000, left: 0 }, { id: "b", code: "S-2", paise: 30000, left: 20000 }]);
  assert.deepEqual(C.splitPay(bills, 20000), [{ id: "a", code: "S-1", paise: 20000, left: 10000 }]);
  assert.deepEqual(C.splitPay(bills, 80000).map((p) => p.left), [0, 0]);
  assert.equal(C.splitPay(bills, 80001), null);
});

test("the website's traps are said on the card", () => {
  const none = C.siteWarnings([{ op: "set_notice", text: "Closed on Sunday" }], { slides: 3, premium: true }, false);
  assert.deepEqual(none, []);
  assert.match(C.siteWarnings([{ op: "set_hero", headline: "Best shop" }], { slides: 2, premium: false }, false)[0], /sliding banners/);
  assert.match(C.siteWarnings([{ op: "set_hero", headline: "The best and the biggest shop of the whole town" }], { slides: 0, premium: false }, false)[0], /longer than 6 words/);
  assert.deepEqual(C.siteWarnings([{ op: "set_hero", headline: "Best shop in town" }], { slides: 1, premium: false }, false), []);
  assert.match(C.siteWarnings([{ op: "set_style", palette: "rose" }], { slides: 0, premium: true }, true)[0], /Premium/);
  assert.deepEqual(C.siteWarnings([{ op: "set_style", palette: "rose" }], { slides: 0, premium: false }, true), []);
});

test("what the AI reads: the clock, the names it may copy, and the sentence", () => {
  const facts = { now: "2026-12-24 (Thursday) 22:50", business: "Asha Store", products: ["Face wash", "Soap; rose"], items: Array.from({ length: 150 }, (_, i) => `Item ${i}`), itemsLeft: 12, team: ["Sunil"], stages: { converted: "Sold" } };
  const a = C.routerInput(facts, "Fan ka daam 950 kar do");
  assert.match(a, /NOW: 2026-12-24 \(Thursday\) 22:50/);
  assert.match(a, /PRODUCTS \(website\): Face wash; Soap rose/);
  assert.match(a, /and 12 more/);
  assert.match(a, /converted = Sold/);
  assert.match(a, /new = New/);
  assert.match(a, /OWNER: "Fan ka daam 950 kar do"/);
  assert.doesNotMatch(a, /EARLIER/);
  const b = C.routerInput(facts, "ceiling wala", { said: "Fan ka daam 950 kar do", asked: "Which one?" });
  assert.match(b, /EARLIER the owner said: "Fan ka daam 950 kar do"/);
  assert.match(b, /You asked: "Which one\?"/);
  assert.ok(C.routerInput({ ...facts, products: [], items: [], itemsLeft: 0, team: [] }, "x".repeat(900)).length < 6000);
  // Every action the app can carry out is described to the AI, and nothing else.
  for (const k of ["site_edit", "price", "product_add", "product_off", "item_add", "stock", "poster_make", "poster_words", "lead_add", "lead_note", "lead_stage", "lead_task", "bill", "bill_pay", "work", "remind"]) assert.ok(C.ROUTER_SYSTEM.includes(`{"do":"${k}"`), k);
});

test("the words: a stage by the owner's own name, and 'which one?'", () => {
  assert.equal(C.stageName("converted", { converted: "Sold" }, true), "Sold");
  assert.equal(C.stageName("converted", {}, true), "सौदा पक्का");
  assert.equal(C.stageName("converted", {}, false), "Won");
  assert.equal(C.stageName("something", {}, false), "something");
  assert.match(C.sayWhich("fan", [{ name: "Ceiling Fan", more: "₹2,400" }, { name: "Table Fan" }], false), /"fan" fits 2 — which one\? 1\) Ceiling Fan \(₹2,400\)  2\) Table Fan/);
  assert.equal(C.billLine({ name: "Ceiling Fan", qty: 2, price: 240000 }), "2 × Ceiling Fan @ ₹2,400 = ₹4,800");
  assert.equal(C.modeName("cash", true), "नकद");
  assert.equal(C.taskName("visit", false), "Visit");
});

/* ---------------- phase 3: a business detail ---------------- */
test("a business detail: the value as it is kept, or nothing when it cannot be that thing", () => {
  const v = (f, raw) => C.bizValue(f, raw, 2026);
  assert.equal(v("gstin", "06abcde1234f1z5"), "06ABCDE1234F1Z5");
  assert.equal(v("gstin", "06 ABCDE 1234 F1Z5"), "06ABCDE1234F1Z5");
  assert.equal(v("gstin", "ABCDE1234F"), "");
  assert.equal(v("upi", " Shop@OkHDFCBank "), "shop@okhdfcbank");
  assert.equal(v("upi", "9876543210"), "");
  assert.equal(v("whatsapp", "+91 98765 43210"), "9876543210");
  assert.equal(v("whatsapp", "098765 43210"), "9876543210");
  assert.equal(v("whatsapp", "12345"), "");
  assert.equal(v("map", "https://maps.app.goo.gl/AbC123"), "https://maps.app.goo.gl/AbC123");
  assert.equal(v("map", "https://www.google.com/maps/place/X/@28.4,77.0,17z"), "https://www.google.com/maps/place/X/@28.4,77.0,17z");
  assert.equal(v("map", "https://evil.example/maps"), "");
  assert.equal(v("map", "near the bus stand"), "");
  assert.equal(v("instagram", "@my.shop"), "my.shop");
  assert.equal(v("instagram", "https://www.instagram.com/my.shop/"), "https://www.instagram.com/my.shop/");
  assert.equal(v("instagram", "https://facebook.com/my.shop"), "");
  assert.equal(v("youtube", "https://youtu.be/abc"), "https://youtu.be/abc");
  assert.equal(v("since", "since 2012"), "2012");
  assert.equal(v("since", "2031"), "");
  assert.equal(v("since", "long ago"), "");
  assert.equal(v("hours", "Mon-Sat 10 am - 8 pm"), "Mon-Sat 10 am - 8 pm");
  assert.equal(v("hours", "सुबह दस बजे से"), "सुबह दस बजे से");
  assert.equal(v("hours", "daily"), "");
  assert.equal(v("address", "Shop 12, Main Bazaar"), "Shop 12, Main Bazaar");
  assert.equal(v("address", "Delhi"), "");
  assert.equal(v("about", "We sell sweets."), "");
  assert.equal(v("about", "We make fresh sweets every morning and deliver in the city."), "We make fresh sweets every morning and deliver in the city.");
});

test("a business detail from the AI: only a known field with a value is kept; the business name and the city are not its to change", () => {
  const got = (a) => C.cleanRouted({ kind: "do", actions: [a] });
  assert.deepEqual(got({ do: "biz_set", field: "hours", value: "  10 to 8  " }), { kind: "do", wants: [{ do: "biz_set", field: "hours", value: "10 to 8" }] });
  assert.deepEqual(got({ do: "biz_set", field: "since", value: 2012 }), { kind: "do", wants: [{ do: "biz_set", field: "since", value: "2012" }] });
  assert.equal(got({ do: "biz_set", field: "name", value: "New Name" }).kind, "none");
  assert.equal(got({ do: "biz_set", field: "city", value: "Rewari" }).kind, "none");
  assert.equal(got({ do: "biz_set", field: "hours", value: "" }).kind, "none");
  assert.match(C.ROUTER_SYSTEM, /"do":"biz_set"/);
  assert.doesNotMatch(C.SCREENS.setup.about, /address|timings/);
});

/* ---------------- phase 5: its own channels ---------------- */
test("its own channels from the AI: only known places, a real text, a real topic", () => {
  const got = (a) => C.cleanRouted({ kind: "do", actions: [a] });
  assert.deepEqual(got({ do: "post_today", where: ["instagram", "tiktok", "instagram", "google"] }).wants[0], { do: "post_today", where: ["instagram", "google"] });
  assert.deepEqual(got({ do: "post_today" }).wants[0], { do: "post_today", where: [] });
  assert.deepEqual(got({ do: "review_reply", who: "Sunita", only: "reviews" }).wants[0], { do: "review_reply", who: "Sunita", alt: "", text: "", only: "" });
  assert.equal(got({ do: "google_post", text: "closed" }).kind, "none");
  assert.equal(got({ do: "google_post", text: "We are closed this Sunday." }).wants[0].text, "We are closed this Sunday.");
  assert.equal(got({ do: "blog_write", topic: "" }).kind, "none");
  assert.equal(C.stars(4), "★★★★☆"); assert.equal(C.stars(null), "");
  for (const k of ["post_today", "review_reply", "google_post", "blog_write"]) assert.match(C.ROUTER_SYSTEM, new RegExp(`"do":"${k}"`));
  assert.equal(C.screenLink("reviews", false).href, "/poster/social?tab=reviews");
});

/* ---------------- phase 6: on the owner's yes ---------------- */
test("ads, offers, reminders and orders from the AI: only what makes sense is kept", () => {
  const got = (a) => C.cleanRouted({ kind: "do", actions: [a] });
  assert.deepEqual(got({ do: "ad_set", which: "Diwali", act: "budget", rupees: 500 }).wants[0], { do: "ad_set", which: "Diwali", alt: "", act: "budget", rupees: 500 });
  assert.equal(got({ do: "ad_set", act: "pause", rupees: 500 }).wants[0].rupees, null);
  assert.equal(got({ do: "ad_set", act: "create" }).kind, "none");
  assert.deepEqual(got({ do: "offer", text: "10% off", from: "tomorrow", till: "2027-01-05" }).wants[0], { do: "offer", text: "10% off", from: "", till: "2027-01-05" });
  assert.equal(got({ do: "offer", text: "", till: "2027-01-05" }).kind, "none");
  assert.deepEqual(got({ do: "dues_remind", who: "Ramesh" }).wants[0], { do: "dues_remind", who: "Ramesh", alt: "" });
  assert.deepEqual(got({ do: "po", supplier: "Gupta", low: true, lines: [{ name: "Sugar", qty: 5 }, { qty: 2 }] }).wants[0], { do: "po", supplier: "Gupta", alt: "", low: false, lines: [{ name: "Sugar", alt: "", qty: 5 }] });
  assert.equal(got({ do: "po", supplier: "Gupta", lines: [] }).kind, "none");
  assert.equal(got({ do: "po", low: true }).wants[0].low, true);
  assert.equal(C.daysBetween("2026-12-25", "2027-01-05"), 11);
  assert.equal(C.daySay("2027-01-05", false), "5 Jan");
  for (const k of ["ad_set", "offer", "dues_remind", "po"]) assert.match(C.ROUTER_SYSTEM, new RegExp(`"do":"${k}"`));
});

test("the website for Google and the catalogue: two kinds that carry nothing", () => {
  const got = (a) => C.cleanRouted({ kind: "do", actions: [a] });
  assert.deepEqual(got({ do: "seo_fix", x: 1 }).wants[0], { do: "seo_fix" });
  assert.deepEqual(got({ do: "catalogue", text: "anything" }).wants[0], { do: "catalogue" });
  for (const k of ["seo_fix", "catalogue"]) assert.match(C.ROUTER_SYSTEM, new RegExp(`"do":"${k}"`));
});

test("the AI is told that talk (a greeting, feelings, thanks) is 'hello', not work and not a question about the business", () => {
  assert.match(C.ROUTER_SYSTEM, /\{"kind":"hello"\}\s+talk, not work: a greeting, thanks, how the owner feels/);
  assert.deepEqual(C.cleanRouted({ kind: "hello", actions: [{ do: "price" }] }), { kind: "hello" });
});

/* ---------------- the caring partner: a reminder that repeats keeps its times (launch list A1) ---------------- */
test("a reminder from the AI: once as before; one that repeats keeps every time, the weekdays, the last day and the kind", () => {
  const got = (a) => C.cleanRouted({ kind: "do", actions: [{ do: "remind", ...a }] }).wants[0];
  assert.deepEqual(got({ title: "Go to the bank", at: "2026-12-25T10:00" }), { do: "remind", title: "Go to the bank", at: "2026-12-25T10:00" });
  assert.deepEqual(got({ title: "दवा", repeat: "daily", times: ["9:00"], kind: "medicine" }), { do: "remind", title: "दवा", at: "", repeat: "daily", times: ["09:00"], days: [], until: "", kind: "medicine" });
  assert.deepEqual(got({ title: "दवा", repeat: "daily", times: ["21:00", "08:00", "14:00", "x"], kind: "pills" }).times, ["08:00", "14:00", "21:00"]);
  assert.equal(got({ title: "दवा", repeat: "daily", times: ["08:00"], kind: "pills" }).kind, "");
  // Weekdays alone make it daily on those days.
  assert.deepEqual(got({ title: "Gym", days: [4, 1, 9], times: ["07:00"], until: "2027-01-31" }), { do: "remind", title: "Gym", at: "", repeat: "daily", times: ["07:00"], days: [1, 4], until: "2027-01-31", kind: "" });
  assert.equal(got({ title: "Gym", repeat: "weekly", until: "soon" }).until, "");
  assert.equal(got({ title: "Rent", repeat: "yearly", at: "2026-12-25T10:00" }).repeat, undefined);
  assert.match(C.ROUTER_SYSTEM, /"do":"remind","title":"","at":"","repeat":"","times":\[\],"days":\[\],"until":"","kind":""/);
});

test("the AI's answer: guide, start, and a question with the fields of a small form", () => {
  assert.deepEqual(C.cleanRouted({ kind: "guide", about: "New bill" }), { kind: "guide", about: "New bill" });
  assert.deepEqual(C.cleanRouted({ kind: "start" }), { kind: "start" }); assert.deepEqual(C.cleanRouted({ kind: "start", skip: "yes" }), { kind: "start" });
  assert.deepEqual(C.cleanRouted({ kind: "start", skip: true }), { kind: "start", skip: true });
  // everything about the business in one breath: each detail is kept; any other work stays at three
  const five = [["address", "12 Main Road"], ["hours", "10 to 8"], ["upi", "a@b"], ["instagram", "shop"], ["since", "1990"]].map(([field, value]) => ({ do: "biz_set", field, value }));
  assert.equal(C.cleanRouted({ kind: "do", actions: five }).wants.length, 5);
  assert.equal(C.cleanRouted({ kind: "do", actions: [...five, { do: "remind", title: "Bank", at: "2026-12-31T10:00" }] }).wants.length, 3);
  assert.deepEqual(C.cleanRouted({ kind: "ask", question: "Kiska bill?", fields: ["ग्राहक का नाम", "mobile", "", 7, "रक़म", "a", "b"] }), { kind: "ask", question: "Kiska bill?", fields: ["ग्राहक का नाम", "mobile", "रक़म", "a"] });
  assert.deepEqual(C.cleanRouted({ kind: "ask", question: "Kitne ka?" }), { kind: "ask", question: "Kitne ka?", fields: [] });
  // the rules name both new kinds, the browser line is there with the switch off too, and the tools are listed for the AI
  const off = C.routerSystem(false), on = C.routerSystem(true);
  assert.match(off, /"kind":"guide"/); assert.match(off, /"kind":"start"/); assert.match(off, /"kind":"browse"/); assert.match(off, /switched OFF/);
  assert.match(on, /"kind":"browse","job"/); assert.doesNotMatch(on, /switched OFF/);
  const input = C.routerInput({ now: "x", business: "B", products: [], items: [], itemsLeft: 0, team: [], stages: {} }, "hi");
  assert.match(input, /TOOLS \(the app's screens, by group\): Brand, posters & photos: Logo and brand/);
});
