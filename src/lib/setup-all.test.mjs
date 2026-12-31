// Run: node --test src/lib/setup-all.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const S = await jiti.import("./setup-all.ts");
const C = await jiti.import("./gm-tell-calc.ts");

const NOTHING = { address: "", about: "", map: "", gstin: "", hours: "", upi: "" };
/** A new paid account: everything read, nothing set up. */
const NEW = {
  billsOpen: true, card: { id: "", real: false, site: false, hours: false, taught: false }, products: 0, staff: 0, followups: false,
  social: { facebook: "none", instagram: "none", autoPost: false }, google: { conn: "none", autoPost: false }, bills: { shop: false, pay: false },
  manager: { name: "AI Manager", named: false, speak: "less", line: false },
  apps: { orders: false, jewellery: false, ordersSet: false, jewelSet: false, items: 0, payOn: false, repeat: 0, booking: false, links: false },
  values: NOTHING, more: { domain: false, seo: false, gsc: false, reviews: false, buyers: false, waApi: false, adAccount: false, gst: "off", einvoice: "off", books: false, ca: false, calls: false, sources: false, bizplan: false },
  skip: [], since: "2026-12-29T00:00:00Z",
  aiPlan: true, postsPlan: true, business: { name: false, kind: false }, logo: false, mobile: false, wa: { linked: false, broken: false }, aiOn: null, who: null, push: "off",
};
/** The same account with every line done. */
const FULL = {
  ...NEW, card: { id: "c1", real: true, site: true, hours: true, taught: true }, products: 4, staff: 2, followups: true,
  social: { facebook: "ok", instagram: "ok", autoPost: true }, google: { conn: "ok", autoPost: true }, bills: { shop: true, pay: true },
  manager: { name: "Munim ji", named: true, speak: "normal", line: true },
  apps: { orders: true, jewellery: true, ordersSet: true, jewelSet: true, items: 1, payOn: true, repeat: 2, booking: true, links: true },
  values: { address: "12 Main Road", about: "We make sweets. Since 1990.", map: "https://maps.app.goo.gl/x", gstin: "06AAAAA0000A1Z5", hours: "10 to 8", upi: "shop@okaxis" },
  more: { domain: true, seo: true, gsc: true, reviews: true, buyers: true, waApi: true, adAccount: true, gst: "on", einvoice: "on", books: true, ca: true, calls: true, sources: true, bizplan: true },
  business: { name: true, kind: true }, logo: true, mobile: true, wa: { linked: true, broken: false }, aiOn: true, who: "ai", push: "on",
};
const line = (v, key) => v.lines.find((l) => l.key === key);
const open = (v) => v.lines.filter((l) => l.open).map((l) => l.key);

test("every line has its words in both languages, one heading, and a place to open", () => {
  const v = S.setupView(FULL);
  assert.equal(new Set(S.SETUP_KEYS).size, S.SETUP_KEYS.length);
  assert.deepEqual(v.lines.map((l) => l.key), S.SETUP_GROUPS.flatMap((g) => g.keys));                       // the page's own order
  assert.deepEqual([...S.SETUP_KEYS].sort(), S.SETUP_GROUPS.flatMap((g) => g.keys).sort());                 // each line under exactly one heading
  for (const l of v.lines) {
    for (const k of ["emoji", "en", "hi", "subEn", "subHi"]) assert.ok(l[k].trim(), `${l.key}.${k}`);
    assert.ok(l.button.en && l.button.hi);
    if (l.key !== "language" && l.key !== "push") assert.match(l.href, /^\/poster\//, l.key);
    for (const w of [l.en, l.subEn, l.why?.en ?? "", l.note?.en ?? ""]) assert.doesNotMatch(w, /\b(API|webhook|config|token)\b/i, `${l.key}: ${w}`);
    for (const w of [l.why?.hi, l.have?.hi, l.ask?.hi].filter(Boolean)) assert.match(w, /[\u0900-\u097F]/, `${l.key}: ${w}`);
    for (const w of [l.why?.en, l.have?.en, l.ask?.en].filter(Boolean)) assert.doesNotMatch(w, /[\u0900-\u097F]/, `${l.key}: ${w}`);
  }
});

test("every line of the set-up says why, and (but for what is only reading) how long; the settings at the end have no number", () => {
  const v = S.setupView(FULL);
  for (const l of v.lines.filter((x) => x.group !== "you")) { assert.ok(l.why, l.key); assert.ok(l.why.en.length < 125 && l.why.hi.length < 125, `${l.key}: too long`); if (l.counted) assert.ok(l.min > 0, l.key); }
  assert.deepEqual(v.groups.map((g) => g.no), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0]);
  assert.deepEqual(v.groups.map((g) => g.key), S.SETUP_GROUPS.map((g) => g.key));
  assert.equal(v.groups.at(-1).total, 0);
  // Without the two trade add-ons their heading is not there, and the numbers have no gap.
  assert.deepEqual(S.setupView(NEW).groups.map((g) => g.no), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 0]);
});

test("a line typed on the page is one of the business details the AI Manager keeps, and its sentence is the start of telling it", () => {
  const typed = S.setupView(FULL).lines.filter((l) => l.field);
  assert.deepEqual(typed.map((l) => l.key), ["where", "map", "hours", "about", "upi"]);
  for (const l of typed) { assert.ok(C.BIZ_FIELDS.includes(l.field), l.key); assert.match(l.ask.en, /: $/); assert.match(l.ask.hi, /: $/); assert.ok(l.value, l.key); }
  for (const l of S.setupView(FULL).lines.filter((x) => x.ask && !x.field && x.key !== "links")) { assert.match(l.ask.en, /\?$/, l.key); assert.match(l.ask.hi, /\?$/, l.key); }
});

test("a new account: nothing done, every line counts, the first step is the business", () => {
  const v = S.setupView(NEW);
  assert.equal(v.done, 1); assert.ok(line(v, "manager").done); assert.equal(v.skipped, 0); assert.equal(v.allDone, false);   // the AI Manager speaks from the first day
  assert.equal(v.total, open(v).length + 1);
  assert.equal(v.total, S.SETUP_GROUPS.filter((g) => g.key !== "you").flatMap((g) => g.keys).length - 3);   // less orders, jewel (no add-on) and the government papers (only reading)
  assert.equal(v.next.key, "business"); assert.equal(v.next.href, "/poster/onboard?step=kind");
  assert.equal(line(v, "business").pill.en, "Not done"); assert.equal(line(v, "business").button.en, "Set up");
  assert.ok(v.minutes > 60);
  assert.equal(S.setupSay(v, false), `1 of ${v.total} done`); assert.equal(S.setupSay(v, true), `${v.total} में से 1 हो गए`);
});

test("the next step walks the page from top to bottom, and at the end everything is complete", () => {
  const order = [];
  let skip = [];
  for (let i = 0; i < 60; i++) { const v = S.setupView({ ...NEW, skip }); if (!v.next) break; order.push(v.next.key); skip = S.withSkip(skip, [v.next.key], true); }
  assert.deepEqual(order, S.SETUP_GROUPS.flatMap((g) => g.keys).filter((k) => open(S.setupView(NEW)).includes(k)));
  assert.deepEqual(order.slice(0, 5), ["business", "mobile", "where", "map", "hours"]);
  assert.deepEqual(order.slice(-3), ["posts", "push", "bizplan"]);                                                        // switching on comes last
  const v = S.setupView(FULL);
  assert.equal(v.done, v.total); assert.equal(v.next, null); assert.ok(v.allDone); assert.equal(v.minutes, 0);
  assert.equal(S.setupSay(v, false), "Set-up complete"); assert.equal(S.setupSay(v, true), "Set-up पूरा");
  for (const l of v.lines.filter((x) => x.counted)) { assert.equal(l.pill.tone, "good", l.key); assert.equal(l.button.en, "Change", l.key); }
});

test("not now: the line is not pushed, moves the bar, is said apart from what is done, and can be taken up again", () => {
  const f = { ...FULL, more: { ...FULL.more, gst: "off", einvoice: "off" } };
  assert.equal(S.setupView(f).next.key, "gst");
  const some = S.setupView({ ...f, skip: ["gst"] });
  assert.equal(some.next.key, "einvoice"); assert.equal(line(some, "gst").skipped, true); assert.equal(line(some, "gst").pill.en, "Not now"); assert.equal(some.allDone, false);
  const all = S.setupView({ ...f, skip: ["gst", "einvoice"] });
  assert.equal(all.next, null); assert.ok(all.allDone); assert.equal(all.done, all.total - 2);
  assert.equal(S.setupSay(all, false), "Set-up complete · 2 not now"); assert.equal(S.setupSay(all, true), "Set-up पूरा · 2 अभी नहीं");
  // Done after all: it is done, not skipped, though the mark is still kept.
  assert.equal(S.setupView({ ...FULL, skip: ["gst"] }).skipped, 0);
  assert.deepEqual(S.withSkip(["gst"], ["ca"], true), ["gst", "ca"]); assert.deepEqual(S.withSkip(["gst", "ca"], ["gst"], false), ["ca"]);
  // Only real lines of the set-up can be put aside; the settings at the end cannot.
  assert.deepEqual(S.cleanSkip(["gst", "nonsense", "password", 4]), ["gst"]); assert.deepEqual(S.cleanSkip("gst"), []);
});

test("a line the plan does not have is not a wall: it says which plan, opens the plans, and is not counted", () => {
  const v = S.setupView({ ...NEW, aiPlan: false, postsPlan: false, billsOpen: false });
  for (const k of ["who", "training", "posts", "bills", "gst", "einvoice", "books", "ca", "items"]) {
    const l = line(v, k);
    assert.equal(l.state, "plan", k); assert.equal(l.href, "/poster/plan", k); assert.equal(l.button.en, "See plans", k);
    assert.equal(l.counted, false, k); assert.equal(l.open, false, k);
  }
  const full = S.setupView({ ...FULL, aiPlan: false, postsPlan: false, billsOpen: false });
  assert.ok(full.allDone); assert.equal(full.done, full.total);
  assert.equal(S.setupView({ ...FULL, aiPlan: false, postsPlan: false, billsOpen: false, google: { conn: "none", autoPost: false } }).next.key, "google");
});

test("what could not be read is never ticked, never pushed and never called complete", () => {
  const v = S.setupView(S.NO_FACTS);
  assert.equal(v.done, 0); assert.equal(v.next, null); assert.equal(v.allDone, false); assert.ok(v.total > 25);
  for (const l of v.lines.filter((x) => x.counted)) { assert.equal(l.state, "unknown", l.key); assert.equal(l.pill.en, "Could not check"); assert.equal(l.button.en, "Open"); }
  const one = S.setupView({ ...NEW, business: null });
  assert.equal(line(one, "business").state, "unknown"); assert.equal(one.next.key, "mobile");
  const part = S.setupView({ ...FULL, more: { ...FULL.more, calls: null } });
  assert.equal(part.next, null); assert.equal(part.allDone, false); assert.equal(part.done, part.total - 1);
});

test("half-done lines say Not finished in amber, with what is missing", () => {
  const v = S.setupView({ ...FULL, business: { name: true, kind: false }, card: { id: "c1", real: true, site: false, hours: true, taught: true }, products: 0,
    wa: { linked: true, broken: true }, google: { conn: "reconnect", autoPost: false }, social: { facebook: "reconnect", instagram: "ok", autoPost: true }, push: "blocked", more: { ...FULL.more, gst: "number", einvoice: "half" } });
  for (const k of ["business", "website", "training", "whatsapp", "google", "facebook", "push", "gst", "einvoice"]) {
    const l = line(v, k);
    assert.equal(l.state, "unfinished", k); assert.equal(l.pill.tone, "amber", k); assert.equal(l.button.en, "Finish"); assert.ok(l.open, k);
  }
  assert.match(line(v, "whatsapp").note.en, /again/); assert.match(line(v, "gst").note.en, /Switch GST on/);
  assert.equal(line(v, "training").href, "/poster/products");   // taught, no prices yet: the button opens the products
  assert.equal(v.next.key, "business");
});

test("who answers: a choice made is finished, whichever it is; with no choice the AI's own switch tells", () => {
  const me = S.setupView({ ...FULL, who: "me", aiOn: false });
  assert.equal(line(me, "who").state, "off"); assert.equal(line(me, "who").done, true); assert.ok(me.allDone); assert.match(line(me, "who").note.en, /yourself/);
  assert.equal(line(S.setupView({ ...FULL, who: "ai_then_me" }), "who").state, "on");
  const none = S.setupView({ ...FULL, who: null, aiOn: false });
  assert.equal(line(none, "who").done, false); assert.equal(none.next.key, "who");
  assert.equal(line(S.setupView({ ...FULL, who: null, aiOn: true }), "who").state, "on");
  assert.equal(line(S.setupView({ ...FULL, who: null, aiOn: null }), "who").state, "unknown");
  const unlinked = S.setupView({ ...FULL, who: null, aiOn: null, wa: { linked: false, broken: false } });
  assert.match(line(unlinked, "who").note.en, /Link your WhatsApp/); assert.equal(unlinked.next.key, "whatsapp");
});

test("daily posts: on only when something really posts by itself", () => {
  assert.equal(line(S.setupView({ ...FULL, social: { facebook: "ok", instagram: "none", autoPost: false }, google: { conn: "ok", autoPost: false } }), "posts").state, "off");
  assert.equal(line(S.setupView({ ...FULL, social: null, google: { conn: "ok", autoPost: true } }), "posts").state, "on");
  assert.equal(line(S.setupView({ ...FULL, social: null, google: { conn: "ok", autoPost: false } }), "posts").state, "unknown");
  assert.match(line(S.setupView(NEW), "posts").note.en, /Connect/);
});

test("hours, UPI and the ad account are read from every place they may stand", () => {
  assert.equal(line(S.setupView({ ...FULL, values: NOTHING }), "hours").state, "on");                                            // written on the website alone
  assert.equal(line(S.setupView({ ...FULL, card: { ...FULL.card, hours: false } }), "hours").state, "on");                        // typed in the set-up alone
  assert.equal(line(S.setupView({ ...FULL, bills: { shop: true, pay: false } }), "upi").state, "on");
  assert.equal(line(S.setupView({ ...FULL, bills: { shop: true, pay: false }, values: NOTHING }), "upi").state, "off");
  const noFb = S.setupView({ ...FULL, social: { facebook: "none", instagram: "ok", autoPost: true } });
  assert.equal(line(noFb, "ads").state, "off"); assert.match(line(noFb, "ads").note.en, /Facebook first/);
});

test("the AI Manager line; a staff login sees only this phone's lines; a phone that cannot show notifications has nothing left to do", () => {
  assert.equal(line(S.setupView({ ...FULL, manager: { ...FULL.manager, speak: "off" } }), "manager").state, "off");
  assert.deepEqual(S.SPEAK_KEYS, ["off", "less", "normal", "more"]);
  assert.equal(S.speakWord("more", false), "More"); assert.equal(S.speakWord("less", true), "कम");
  const v = S.setupView(FULL, { staff: true });
  assert.deepEqual(v.lines.map((l) => l.key), ["push", "language"]);
  assert.equal(v.total, 0); assert.equal(v.next, null); assert.equal(v.allDone, false);
  const dumb = S.setupView({ ...FULL, push: "unsupported" });
  assert.equal(line(dumb, "push").counted, false); assert.ok(dumb.allDone);
});

test("the pills: green On / Done, grey Off / Not done, amber Not finished", () => {
  assert.deepEqual(S.pillOf("on"), { tone: "good", en: "On", hi: "चालू" });
  assert.deepEqual(S.pillOf("off"), { tone: "grey", en: "Off", hi: "बंद" });
  assert.equal(S.pillOf("on", "task").en, "Done"); assert.equal(S.pillOf("off", "task").en, "Not done");
  assert.deepEqual(S.pillOf("unfinished", "task"), { tone: "amber", en: "Not finished", hi: "अधूरा" });
  assert.equal(S.pillOf("none"), null);
});

test("the trade's own settings are there only where the add-on is; with items missing the note offers the products", () => {
  const none = S.setupView(NEW), all = S.setupView(FULL);
  for (const k of ["orders", "jewel", "rate"]) { assert.equal(line(none, k), undefined, k); assert.ok(line(all, k), k); }
  const blind = S.setupView({ ...NEW, apps: null });
  for (const k of ["items", "pay", "repeat", "links", "booking"]) assert.equal(line(blind, k).state, "unknown", k);
  assert.match(line(S.setupView({ ...NEW, products: 3 }), "items").note.en, /one tap/);
});

test("What do you need: the parts not picked are put aside, the picked ones are taken up again", () => {
  assert.ok(!S.NEED_GROUPS.includes("identity") && !S.NEED_GROUPS.includes("you") && S.NEED_GROUPS.includes("gst"));
  assert.deepEqual(S.cleanNeed(["gst", "identity", "nonsense", "bills"]), ["bills", "gst"]);
  const skip = S.skipForNeed(["gst", "business"], ["bills"]);
  for (const k of ["bills", "upi", "items"]) assert.ok(!skip.includes(k), k);
  for (const k of ["gst", "ca", "website", "whatsapp", "staff"]) assert.ok(skip.includes(k), k);
  assert.ok(skip.includes("business"), "a line of the always-needed part that was put aside by hand stays put aside");
  assert.ok(!S.skipForNeed([], S.NEED_GROUPS).length, "everything picked: nothing is put aside");
  assert.ok(!S.skipForNeed(skip, S.NEED_GROUPS).some((k) => k !== "business"));
});
