// Run: node --test src/lib/setup-all.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const S = await jiti.import("./setup-all.ts");

/** A new paid account: everything read, nothing set up. */
const NEW = {
  billsOpen: true, card: { id: "", real: false, site: false, hours: false, taught: false }, products: 0, staff: 0, followups: false,
  social: { facebook: "none", instagram: "none", autoPost: false }, google: { conn: "none", autoPost: false }, bills: { shop: false, pay: false },
  manager: { name: "AI Manager", named: false, speak: "less", line: false },
  apps: { orders: false, jewellery: false, ordersSet: false, jewelSet: false, items: 0, payOn: false, repeat: 0, booking: false, links: false },
  aiPlan: true, postsPlan: true, business: { name: false, kind: false }, mobile: false, wa: { linked: false, broken: false }, aiOn: null, who: null, push: "off",
};
/** The same account with every line done. */
const FULL = {
  ...NEW, card: { id: "c1", real: true, site: true, hours: true, taught: true }, products: 4, staff: 2, followups: true,
  social: { facebook: "ok", instagram: "ok", autoPost: true }, google: { conn: "ok", autoPost: true }, bills: { shop: true, pay: true },
  manager: { name: "Munim ji", named: true, speak: "normal", line: true },
  apps: { orders: true, jewellery: true, ordersSet: true, jewelSet: true, items: 1, payOn: true, repeat: 2, booking: true, links: true },
  business: { name: true, kind: true }, mobile: true, wa: { linked: true, broken: false }, aiOn: true, who: "ai", push: "on",
};
const line = (v, key) => v.lines.find((l) => l.key === key);

test("every line has its words in both languages, a group, and a place to open", () => {
  const v = S.setupView(FULL);
  assert.deepEqual(v.lines.map((l) => l.key), S.SETUP_KEYS);
  assert.equal(new Set(S.SETUP_KEYS).size, S.SETUP_KEYS.length);
  for (const l of v.lines) {
    for (const k of ["emoji", "en", "hi", "subEn", "subHi"]) assert.ok(l[k].trim(), `${l.key}.${k}`);
    assert.ok(l.button.en && l.button.hi);
    if (l.key !== "language" && l.key !== "push") assert.match(l.href, /^\/poster\//, l.key);
    for (const w of [l.en, l.subEn, l.note?.en ?? ""]) assert.doesNotMatch(w, /\b(API|webhook|config|token)\b/i, `${l.key}: ${w}`);
  }
  assert.ok(v.groups.length >= 4 && v.groups.length <= 8);
  assert.equal(v.groups.reduce((n, g) => n + g.lines.length, 0), v.lines.length);
  assert.deepEqual(v.groups.map((g) => g.key), S.SETUP_GROUPS.map((g) => g.key));
});

test("a new account: nothing ready, ten lines counted, the first step is the business details", () => {
  const v = S.setupView(NEW);
  assert.equal(v.done, 0); assert.equal(v.total, 10); assert.equal(v.allDone, false);
  assert.equal(v.next.key, "business"); assert.equal(v.next.href, "/poster/onboard?step=site");
  assert.equal(line(v, "business").pill.en, "Not done"); assert.equal(line(v, "business").button.en, "Set up");
  assert.equal(line(v, "followups").pill.en, "Off");
});

test("the next step follows the order a shop sets up (the page order): details, mobile, WhatsApp, who answers, training, hours, website, bills, Google, posts", () => {
  const order = [];
  let f = { ...NEW };
  const fill = {
    business: { business: { name: true, kind: true } }, mobile: { mobile: true },
    whatsapp: { wa: { linked: true, broken: false }, aiOn: false }, who: { who: "me" }, training: { card: { id: "c1", real: true, site: false, hours: false, taught: true }, products: 2 },
    hours: { card: { id: "c1", real: true, site: false, hours: true, taught: true } }, website: { card: { id: "c1", real: true, site: true, hours: true, taught: true } }, google: { google: { conn: "ok", autoPost: false } },
    posts: { google: { conn: "ok", autoPost: true } }, bills: { bills: { shop: true, pay: true } },
  };
  for (let i = 0; i < 10; i++) { const v = S.setupView(f); assert.equal(v.done, i); order.push(v.next.key); f = { ...f, ...fill[v.next.key] }; }
  assert.deepEqual(order, ["business", "mobile", "whatsapp", "who", "training", "hours", "website", "bills", "google", "posts"]);
  const end = S.setupView(f);
  assert.equal(end.done, 10); assert.equal(end.next, null); assert.equal(end.allDone, true);
});

test("everything done: 10 of 10, green pills, every button says Change", () => {
  const v = S.setupView(FULL);
  assert.equal(`${v.done} of ${v.total}`, "10 of 10"); assert.equal(v.next, null); assert.ok(v.allDone);
  for (const k of ["business", "website", "hours", "bills", "mobile", "whatsapp", "line", "who", "training", "followups", "staff", "manager", "posts", "google", "facebook", "instagram", "push"]) {
    assert.equal(line(v, k).state, "on", k); assert.equal(line(v, k).pill.tone, "good", k); assert.equal(line(v, k).button.en, "Change", k);
  }
  assert.equal(line(v, "who").pill.en, "On"); assert.equal(line(v, "business").pill.en, "Done");
  assert.equal(line(v, "hours").href, "/poster/onboard?step=where&back=/poster/setup/all");
  assert.match(line(v, "manager").note.en, /Munim ji.*Normal/);
  for (const k of ["language", "password", "delete"]) { assert.equal(line(v, k).state, "none"); assert.equal(line(v, k).pill, null); assert.equal(line(v, k).counted, false); }
});

test("a line the plan does not have is not a wall: it says which plan, opens the plans, and is not counted", () => {
  const v = S.setupView({ ...NEW, aiPlan: false, postsPlan: false, billsOpen: false });
  for (const k of ["who", "training", "posts", "bills"]) {
    const l = line(v, k);
    assert.equal(l.state, "plan", k); assert.equal(l.href, "/poster/plan", k); assert.equal(l.pill.en, "In the Growth Plan"); assert.equal(l.button.en, "See plans");
    assert.equal(l.counted, false); assert.equal(l.note, null);
  }
  assert.equal(v.total, 6);
  const full = S.setupView({ ...FULL, aiPlan: false, postsPlan: false, billsOpen: false });
  assert.equal(`${full.done} of ${full.total}`, "6 of 6"); assert.ok(full.allDone);
  // The plan lines are never the next step.
  const almost = S.setupView({ ...FULL, aiPlan: false, postsPlan: false, billsOpen: false, google: { conn: "none", autoPost: false } });
  assert.equal(almost.next.key, "google");
});

test("what could not be read is never ticked and never pushed", () => {
  const v = S.setupView(S.NO_FACTS);
  assert.equal(v.done, 0); assert.equal(v.next, null); assert.equal(v.allDone, false); assert.equal(v.total, 10);
  for (const l of v.lines.filter((x) => x.state !== "none")) { assert.equal(l.state, "unknown", l.key); assert.equal(l.pill.en, "Could not check"); assert.equal(l.button.en, "Open"); }
  // One part missing: the rest still stands, and the next step skips the unknown line.
  const one = S.setupView({ ...NEW, business: null });
  assert.equal(line(one, "business").state, "unknown"); assert.equal(one.next.key, "mobile");
  const done = S.setupView({ ...FULL, card: null });
  assert.equal(done.done, 7); assert.equal(done.next, null); assert.equal(done.allDone, false);
});

test("half-done lines say Not finished in amber, with what is missing", () => {
  const v = S.setupView({ ...FULL, business: { name: true, kind: false }, card: { id: "c1", real: true, site: false, hours: true, taught: true }, products: 0,
    wa: { linked: true, broken: true }, bills: { shop: true, pay: false }, google: { conn: "reconnect", autoPost: false }, social: { facebook: "reconnect", instagram: "ok", autoPost: true }, push: "blocked" });
  for (const k of ["business", "website", "training", "whatsapp", "bills", "google", "facebook", "push"]) {
    const l = line(v, k);
    assert.equal(l.state, "unfinished", k); assert.equal(l.pill.tone, "amber", k); assert.equal(l.pill.en, "Not finished"); assert.equal(l.button.en, "Finish");
  }
  assert.match(line(v, "whatsapp").note.en, /again/); assert.match(line(v, "bills").note.en, /UPI/);
  assert.equal(line(v, "training").href, "/poster/products");   // taught, no prices yet: the button opens the products
  assert.equal(v.next.key, "business");
});

test("who answers: a choice made is finished, whichever it is; with no choice the AI's own switch tells", () => {
  const me = S.setupView({ ...FULL, who: "me", aiOn: false });
  assert.equal(line(me, "who").state, "off"); assert.equal(line(me, "who").done, true); assert.equal(me.done, 10); assert.match(line(me, "who").note.en, /yourself/);
  assert.equal(line(S.setupView({ ...FULL, who: "ai_then_me" }), "who").state, "on");
  const none = S.setupView({ ...FULL, who: null, aiOn: false });
  assert.equal(line(none, "who").state, "off"); assert.equal(line(none, "who").done, false); assert.equal(none.next.key, "who");
  assert.equal(line(S.setupView({ ...FULL, who: null, aiOn: true }), "who").state, "on");
  assert.equal(line(S.setupView({ ...FULL, who: null, aiOn: null }), "who").state, "unknown");
  const unlinked = S.setupView({ ...FULL, who: null, aiOn: null, wa: { linked: false, broken: false } });
  assert.equal(line(unlinked, "who").state, "off"); assert.match(line(unlinked, "who").note.en, /Link your WhatsApp/); assert.equal(unlinked.next.key, "whatsapp");
});

test("daily posts: on only when something really posts by itself", () => {
  assert.equal(line(S.setupView({ ...FULL, social: { facebook: "ok", instagram: "none", autoPost: false }, google: { conn: "ok", autoPost: false } }), "posts").state, "off");
  assert.equal(line(S.setupView({ ...FULL, social: null, google: { conn: "ok", autoPost: true } }), "posts").state, "on");
  assert.equal(line(S.setupView({ ...FULL, social: null, google: { conn: "ok", autoPost: false } }), "posts").state, "unknown");
  assert.match(line(S.setupView(NEW), "posts").note.en, /Connect/);
});

test("the AI Manager line: off only when it speaks nothing; a staff login sees only this phone's lines", () => {
  assert.equal(line(S.setupView({ ...FULL, manager: { ...FULL.manager, speak: "off" } }), "manager").state, "off");
  assert.deepEqual(S.SPEAK_KEYS, ["off", "less", "normal", "more"]);
  assert.equal(S.speakWord("more", false), "More"); assert.equal(S.speakWord("less", true), "कम");
  const v = S.setupView(FULL, { staff: true });
  assert.deepEqual(v.lines.map((l) => l.key), ["push", "language"]);
  assert.equal(v.total, 0); assert.equal(v.next, null); assert.equal(v.allDone, false); assert.equal(v.groups.length, 1);
});

test("the pills: green On / Done, grey Off / Not done, amber Not finished", () => {
  assert.deepEqual(S.pillOf("on"), { tone: "good", en: "On", hi: "चालू" });
  assert.deepEqual(S.pillOf("off"), { tone: "grey", en: "Off", hi: "बंद" });
  assert.equal(S.pillOf("on", "task").en, "Done"); assert.equal(S.pillOf("off", "task").en, "Not done");
  assert.deepEqual(S.pillOf("unfinished", "task"), { tone: "amber", en: "Not finished", hi: "अधूरा" });
  assert.equal(S.pillOf("none"), null);
});

test("every app's settings: a shop sees jewellery and orders only where they are switched on; done ones are green; a small thing never holds up Ready", () => {
  const none = S.setupView(NEW), all = S.setupView(FULL);
  for (const k of ["orders", "jewel", "rate"]) { assert.equal(line(none, k), undefined, k); assert.ok(line(all, k), k); }
  for (const k of ["items", "pay", "repeat", "links", "booking", "orders", "jewel"]) { assert.equal(line(all, k).state, "on", k); assert.equal(line(all, k).counted, false, k); }
  for (const k of ["items", "pay", "repeat", "links", "booking"]) assert.equal(line(none, k).state, "off", k);
  const free = S.setupView({ ...NEW, billsOpen: false });
  for (const k of ["items", "pay", "repeat"]) assert.equal(line(free, k).href, "/poster/plan", k);
  const blind = S.setupView({ ...NEW, apps: null });
  for (const k of ["items", "pay", "repeat", "links", "booking"]) assert.equal(line(blind, k).state, "unknown", k);
  assert.match(line(S.setupView({ ...NEW, products: 3 }), "items").note.en, /one tap/);
});
