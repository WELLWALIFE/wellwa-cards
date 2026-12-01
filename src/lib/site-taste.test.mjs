// Run: node --test src/lib/site-taste.test.mjs
// The first-time two questions (style, tone): what a card may store, the one prompt line, and the order of the designs offered.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const t = await jiti.import("./site-taste.ts");
const d = await jiti.import("./design-pick.ts");
const u = await jiti.import("./kit-usage.ts");
const sa = await jiti.import("./slot-ai.ts");

const NOW = new Date("2026-12-01T06:00:00Z");
const ids = (xs) => xs.map((x) => x.id);

/* ---- the cleaner (the whitelisted save) ---- */

test("cleanTaste keeps only the listed answers and stamps the server's time", () => {
  assert.deepEqual(t.cleanTaste({ style: "bold", tone: "festive" }, undefined, NOW), { style: "bold", tone: "festive", at: NOW.toISOString() });
  // unknown values, extra keys and the browser's own clock are dropped
  assert.deepEqual(t.cleanTaste({ style: "neon", tone: "<script>", at: "1999-01-01", html: "<b>x</b>", __proto__: { x: 1 } }, undefined, NOW), { at: NOW.toISOString() });
  assert.deepEqual(t.cleanTaste({ style: 7, tone: ["friendly"] }, undefined, NOW), { at: NOW.toISOString() });
});

test("cleanTaste: not an object is not an answer; an empty object is a skip that is remembered", () => {
  for (const bad of [null, undefined, "bold", 3, true, ["bold"]]) assert.equal(t.cleanTaste(bad, undefined, NOW), null);
  assert.deepEqual(t.cleanTaste({}, undefined, NOW), { at: NOW.toISOString() });
});

test("cleanTaste: a question not named keeps its earlier answer; null takes it back", () => {
  const prev = { style: "classic", tone: "friendly", at: "2026-11-01T00:00:00.000Z" };
  assert.deepEqual(t.cleanTaste({ tone: "professional" }, prev, NOW), { style: "classic", tone: "professional", at: NOW.toISOString() });
  assert.deepEqual(t.cleanTaste({ style: null }, prev, NOW), { tone: "friendly", at: NOW.toISOString() });
  assert.deepEqual(t.cleanTaste({ style: "", tone: "" }, prev, NOW), { at: NOW.toISOString() });
  // a broken earlier row never leaks through
  assert.deepEqual(t.cleanTaste({}, { style: "neon", tone: 4 }, NOW), { at: NOW.toISOString() });
});

test("tasteOf / tasteAsked read a card safely", () => {
  assert.deepEqual(t.tasteOf(undefined), {});
  assert.deepEqual(t.tasteOf({ taste: "bold" }), {});
  assert.deepEqual(t.tasteOf({ taste: { style: "bold", tone: "loud", at: "2026-12-01T06:00:00.000Z" } }), { style: "bold", at: "2026-12-01T06:00:00.000Z" });
  assert.equal(t.tasteAsked({ taste: { at: "2026-12-01T06:00:00.000Z" } }), true);
  assert.equal(t.tasteAsked({ taste: { style: "bold" } }), false);
  assert.equal(t.tasteAsked({}), false);
});

test("every chip has both languages, and Hindi labels are in Hindi", () => {
  assert.deepEqual(t.STYLE_CHOICES.map((c) => c.key), [...t.TASTE_STYLES]);
  assert.deepEqual(t.TONE_CHOICES.map((c) => c.key), [...t.TASTE_TONES]);
  for (const c of [...t.STYLE_CHOICES, ...t.TONE_CHOICES]) {
    assert.ok(c.en && c.hintEn && /^[\x20-\x7e]+$/.test(c.en), c.key);
    assert.match(c.hi, /[ऀ-ॿ]/); assert.match(c.hintHi, /[ऀ-ॿ]/);
    assert.ok(c.en.length <= 20 && c.hi.length <= 22, `${c.key}: a chip stays one line at 390 px`);
  }
});

/* ---- the tone: one line where the AI writes ---- */

test("toneLine: one line per tone, nothing for a skipped question", () => {
  for (const k of t.TASTE_TONES) { const l = t.toneLine(k); assert.ok(l && !l.includes("\n") && l.length < 220, k); }
  assert.equal(new Set(t.TASTE_TONES.map((k) => t.toneLine(k))).size, 3);
  for (const no of [undefined, null, "", "loud", 5]) assert.equal(t.toneLine(no), "");
});

test("the one-line AI prompt carries the tone as one line, and is unchanged without one", () => {
  const ask = { slot: "hero.title", words: "Fresh sweets every morning", ask: "Make it shorter and clearer.", lang: "en", company: "TEST Sharma Sweets" };
  const plain = sa.slotAiPrompt(ask);
  assert.deepEqual(sa.slotAiPrompt({ ...ask, tone: undefined }), plain);
  assert.deepEqual(sa.slotAiPrompt({ ...ask, tone: "loud" }), plain);
  const p = sa.slotAiPrompt({ ...ask, tone: "festive" });
  assert.equal(p.system, plain.system, "the rules do not move");
  assert.equal(p.max, plain.max);
  assert.equal(p.user, `${plain.user}\n${t.toneLine("festive")}`);
});

/* ---- the style: the order of the designs offered ---- */

const sp = (id, tone, heading, density = "airy", key = "slate", extra = {}) => ({ spec: { seed: `x|${id}`, archetype: id, palette: { key, tone }, fonts: { heading, body: "Inter" }, density, shape: "soft", ...extra }, id });
const fixed = { spec: { seed: "x|fix:motors-showroom", archetype: "the showroom", palette: { key: "slate", tone: "light" }, fonts: { heading: "Space Grotesk", body: "DM Sans" }, density: "airy", shape: "soft", hero: "h1", sections: { services: "feature" } }, id: "fixed" };
// A library of six: two plain light ones, a dark compact sans one, a light serif one, a dark serif one, a near-copy.
const LIB = () => [
  sp("lightSans", "light", "Inter", "airy", "slate"),
  sp("lightSans2", "light", "Manrope", "airy", "slate"),
  sp("darkSans", "dark", "Space Grotesk", "compact", "crimson", { shape: "pill" }),
  sp("lightSerif", "light", "Playfair Display", "airy", "gold", { shape: "sharp" }),
  sp("darkSerif", "dark", "Lora", "compact", "midnight"),
  sp("lightSerif2", "light", "Fraunces", "compact", "forest"),
];

test("styleFit: tone and heading face weigh most; no style scores nothing", () => {
  assert.equal(t.styleFit({ tone: "light", face: "sans", density: "airy", shape: "soft" }, "simple"), 6);
  assert.equal(t.styleFit({ tone: "dark", face: "sans", density: "compact", shape: "pill" }, "bold"), 6);
  assert.equal(t.styleFit({ tone: "light", face: "serif", density: "airy", shape: "sharp" }, "classic"), 6);
  assert.equal(t.styleFit({ tone: "dark", face: "serif", density: "compact", shape: "pill" }, "simple"), 0);
  assert.equal(t.styleFit({ tone: "light", face: "sans" }, undefined), 0);
  assert.equal(t.styleFit({ tone: "light", face: "sans" }, "neon"), 0);
  assert.deepEqual(d.designTraits(LIB()[2].spec), { tone: "dark", face: "sans", density: "compact", shape: "pill" });
  assert.deepEqual(d.designTraits(null), { tone: "light", face: "sans", density: "airy", shape: "soft" });
});

test("a skipped question changes nothing: exactly the order without it", () => {
  const items = [fixed, ...LIB()];
  const s = u.scoreLooks([]);
  for (const none of [undefined, null, "", "neon", 3]) {
    assert.deepEqual(ids(d.stylePick(items, none)), ids(d.distinctTrio(items)));
    assert.deepEqual(ids(d.stylePick(items, none, s, "shop")), ids(d.usagePick(items, s, "shop")));
  }
});

test("the best-fitting design leads, for each style; nothing is lost or changed", () => {
  const items = LIB();
  assert.equal(ids(d.stylePick(items, "simple"))[0], "lightSans");
  assert.equal(ids(d.stylePick(items, "bold"))[0], "darkSans");
  assert.equal(ids(d.stylePick(items, "classic"))[0], "lightSerif");
  for (const st of t.TASTE_STYLES) {
    const out = d.stylePick(items, st);
    assert.equal(out.length, items.length);
    assert.deepEqual(new Set(out), new Set(items), "the very same objects, only their order");
  }
  assert.deepEqual(ids(items), ids(LIB()), "the list handed in is not reordered in place");
});

test("the first three stay clearly different, whatever the style", () => {
  const diff = (a, b) => { const x = d.designTraits(a.spec), y = d.designTraits(b.spec); return (x.tone !== y.tone) + (x.face !== y.face) + (x.density !== y.density) + (a.spec.palette.key !== b.spec.palette.key); };
  for (const st of t.TASTE_STYLES) {
    const [a, b, c] = d.stylePick(LIB(), st);
    assert.ok(diff(a, b) >= 2 && diff(a, c) >= 2 && diff(b, c) >= 2, `${st}: ${a.id}, ${b.id}, ${c.id}`);
    // never the near-copy of the lead beside it
    assert.ok(!(ids([a, b, c]).includes("lightSans") && ids([a, b, c]).includes("lightSans2")), st);
  }
});

test("the rest follow by fit, equals in the order they came", () => {
  const out = ids(d.stylePick(LIB(), "simple"));
  const rest = out.slice(3);
  const fitOf = (id) => t.styleFit(d.designTraits(LIB().find((x) => x.id === id).spec), "simple");
  for (let i = 1; i < rest.length; i++) assert.ok(fitOf(rest[i - 1]) >= fitOf(rest[i]), rest.join(", "));
});

test("finished designs stay first as they are, wherever they were and whatever the style", () => {
  const items = [LIB()[0], fixed, ...LIB().slice(1)];
  for (const st of t.TASTE_STYLES) {
    const out = ids(d.stylePick(items, st));
    assert.equal(out[0], "fixed", st);
    assert.equal(out.length, items.length);
  }
  // the finished one is light and sans: "bold" still leads the library with its dark sans design right after it
  assert.equal(ids(d.stylePick(items, "bold"))[1], "darkSans");
});

test("never the look a neighbour wears: firstFree on the styled order takes the best fit that is free", () => {
  const out = d.stylePick(LIB(), "bold");
  assert.equal(d.firstFree(out, new Set()).id, "darkSans");
  const taken = new Set([d.lookSig(out[0].spec)]);
  const next = d.firstFree(out, taken);
  assert.notEqual(next.id, "darkSans");
  assert.equal(next.id, out[1].id);
});

test("usage still applies: among equal fits the kept look comes first, and a design owners take back is not among the three", () => {
  const evs = (kind, variant, n) => Array.from({ length: n }, () => ({ kind, section: "services", variant }));
  const s = u.scoreLooks([...evs("kept", "good", 30), ...evs("undone", "bad", 30)]);
  const lib = (id, services, tone = "light", heading = "Inter", density = "airy", key = "slate") => sp(id, tone, heading, density, key, { hero: "h1", sections: { services, faq: "fold" } });
  // four equal fits for "simple" (n1, bad1, good1, n2), told apart only by usage; two others to make a different three
  const items = [lib("n1", "plain"), lib("bad1", "bad"), lib("good1", "good"), lib("n2", "plain2"), lib("dk", "plain3", "dark", "Playfair Display", "compact", "crimson"), lib("sf", "plain4", "light", "Lora", "airy", "gold")];
  assert.ok(d.designUsageScore(items[1].spec, s) < d.WEAK_DESIGN);
  const out = ids(d.stylePick(items, "simple", s));
  assert.equal(out[0], "good1", "the kept one leads its equals");
  assert.ok(!out.slice(0, 3).includes("bad1"), out.join(", "));
  assert.equal(out[out.length - 1], "bad1", "the one owners take back comes last, though it fits the style");
  assert.deepEqual(new Set(out), new Set(ids(items)));
  // without scores the same list keeps the order it came in among equals
  assert.equal(ids(d.stylePick(items, "simple"))[0], "n1");
  // a weak design is still offered among the three when nothing else is left
  assert.deepEqual(new Set(ids(d.stylePick([lib("bad1", "bad"), lib("bad2", "bad", "dark", "Lora")], "simple", s))), new Set(["bad1", "bad2"]));
});
