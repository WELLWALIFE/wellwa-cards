// Run: node --test src/lib/site-quality-gate.test.mjs
// Phase 3 of docs/website-engine-roadmap.md: the quality gate's pure parts — the score, what is kept on the card, the pages it opens,
// the card it draws, and the save that changes nothing but site.quality.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const g = await jiti.import("./site-quality-gate.ts");
const c = await jiti.import("./site-checks.ts");

const card = (over = {}) => ({
  id: "c1", username: "ram-sweets", name: "Ram", company: "Ram Sweets", links: [],
  pages: [
    { slug: "home", label: "Home", blocks: [] },
    { slug: "products", label: "Products", blocks: [{ kind: "product", id: "b1", items: [{ name: "Kaju Katli" }, { name: "Rasgulla" }] }] },
    { slug: "about", label: "About", blocks: [] },
    { slug: "secret", label: "Hidden", hidden: true, blocks: [] },
    { slug: "gallery", label: "Gallery", blocks: [] },
    { slug: "visit", label: "Visit", blocks: [] },
  ],
  site: { enabled: true, hero: { headline: "Best sweets in town", sub: "Fresh every day" } },
  ...over,
});

test("score: phone weighs 60%, as on the bench; each rule is capped", () => {
  const runs = [
    { page: "home", width: 390, issues: [{ rule: "overflow", where: "page" }] },           // 75
    { page: "home", width: 1280, issues: [] },                                              // 100
    { page: "products", width: 390, issues: Array.from({ length: 20 }, () => ({ rule: "tiny-text", where: "footer" })) }, // capped at 8 → 92
    { page: "products", width: 1280, issues: [] },
  ];
  const q = g.summarizeQuality(runs, "2026-11-30T10:00:00.000Z");
  assert.equal(q.phone, Math.round((75 + 92) / 2));
  assert.equal(q.computer, 100);
  assert.equal(q.score, Math.round(q.phone * 0.6 + 100 * 0.4));
  assert.equal(q.at, "2026-11-30T10:00:00.000Z");
  assert.equal(q.pages, 2);
  assert.equal(c.pageScore(runs[2].issues), 92, "the same cap as the bench's pageScore");
});

test("score: only one width checked still gives a score, never NaN or a free 40", () => {
  assert.equal(g.summarizeQuality([{ page: "home", width: 390, issues: [{ rule: "no-h1", where: "page" }] }]).score, 97);
  assert.equal(g.summarizeQuality([{ page: "home", width: 1280, issues: [{ rule: "no-h1", where: "page" }] }]).score, 97);
});

test("issues kept on the card: at most 10, costliest first, one line for the same issue on both widths", () => {
  const many = Array.from({ length: 15 }, (_, i) => ({ rule: "no-alt", where: `about ${i}` }));
  const runs = [
    { page: "home", width: 390, issues: [...many, { rule: "broken-img", where: "hero", detail: "x.jpg" }, { rule: "no-contact", where: "page" }] },
    { page: "home", width: 1280, issues: [{ rule: "broken-img", where: "hero", detail: "x.jpg" }, { rule: "no-contact", where: "page" }] },
  ];
  const q = g.summarizeQuality(runs);
  assert.equal(q.issues.length, g.KEEP_ISSUES);
  assert.equal(q.issues[0].rule, "no-contact", "cost 15 before cost 10");
  assert.equal(q.issues[1].rule, "broken-img");
  assert.deepEqual([q.issues[1].phone, q.issues[1].computer, q.issues[1].n], [true, true, 2]);
  assert.ok(q.issues.slice(2).every((i) => i.rule === "no-alt"));
  assert.ok(JSON.stringify(q).length < 3000, "small: the card is read on every visit");
});

test("pages: home and the first three menu pages, hidden ones left out", () => {
  assert.deepEqual(g.qualityPages(card()), ["", "products", "about", "gallery"]);
  assert.deepEqual(g.qualityPages(card({ site: { enabled: true, hidden: ["about"] } })), ["", "products", "gallery", "visit"]);
  assert.deepEqual(g.qualityPages(card({ pages: [{ slug: "home", label: "Home", blocks: [] }] })), [""]);
});

test("the card drawn: the 24-hour wait, Pause and an old score are left out, so the website the engine made is what is checked", () => {
  const waiting = card({ site: { enabled: true, readyAt: "2099-01-01T00:00:00Z", advancedReadyAt: "2099-01-01T00:00:00Z", paused: true, quality: { score: 50, at: "x" } } });
  const shown = g.cardForCheck(waiting);
  assert.equal(shown.site.enabled, true);
  assert.equal(shown.site.readyAt, undefined);
  assert.equal(shown.site.paused, undefined);
  assert.equal(shown.site.quality, undefined);
  assert.equal(shown.site.advancedOn, undefined, "a Premium design waiting is drawn too");
  assert.equal(waiting.site.readyAt, "2099-01-01T00:00:00Z", "the card itself is not changed");
});

test("the card drawn: sample reviews never reach the check (visitors never see them)", () => {
  const withSample = card({ pages: [{ slug: "home", label: "Home", blocks: [{ kind: "testimonials", id: "t", items: [{ name: "A", text: "Great", sample: true }] }] }] });
  assert.equal(g.cardForCheck(withSample).pages[0].blocks.length, 0);
});

test("language and the owner's own words", () => {
  assert.equal(g.cardLang(card()), "en");
  assert.equal(g.cardLang(card({ site: { enabled: true, hero: { headline: "शहर की सबसे अच्छी मिठाई", sub: "रोज़ ताज़ा" } } })), "hi");
  assert.equal(g.cardLang(card({ language: "hi" })), "hi");
  const own = g.ownWords(card());
  assert.ok(own.includes("ram sweets") && own.includes("kaju katli"));
});

test("save: only site.quality changes on the card as it is now; a website switched off meanwhile is left alone", () => {
  const q = g.summarizeQuality([{ page: "home", width: 390, issues: [] }]);
  const fresh = card({ name: "Edited by the owner meanwhile", site: { enabled: true, hero: { headline: "New line" }, photoKinds: { a: "photo" } } });
  const out = g.mergeQuality(fresh, q);
  assert.equal(out.name, "Edited by the owner meanwhile");
  assert.equal(out.site.hero.headline, "New line");
  assert.deepEqual(out.site.photoKinds, { a: "photo" });
  assert.deepEqual(out.site.quality, q);
  assert.equal(g.mergeQuality(card({ site: undefined }), q), null);
});

test("stored value read back: junk is dropped, numbers are clamped", () => {
  assert.equal(g.readQuality(null), null);
  assert.equal(g.readQuality({ score: "90", at: "x" }), null);
  const r = g.readQuality({ score: 140, phone: -3, at: "2026-11-30", issues: [{ rule: "no-h1", page: "home", where: "page", n: 1 }, { rule: "made-up-rule" }, null] });
  assert.equal(r.score, 100);
  assert.equal(r.phone, 0);
  assert.equal(r.computer, 100);
  assert.equal(r.issues.length, 1);
});

test("Super Admin list: worst first, unchecked last", () => {
  const q = (score, at = "2026-11-30") => ({ score, phone: score, computer: score, at, pages: 1, issues: [] });
  const rows = [{ id: "a", quality: q(95) }, { id: "b", quality: null }, { id: "c", quality: q(60) }, { id: "d", quality: q(60, "2026-11-01") }];
  assert.deepEqual(g.worstFirst(rows).map((r) => r.id), ["d", "c", "a", "b"]);
});

test("the checks are sent to the browser as source: they run in an empty sandbox with nothing from outside", async () => {
  const vm = await import("node:vm");
  const win = { innerWidth: 390, innerHeight: 844, document: { querySelector: () => null, scrollingElement: { scrollHeight: 900 }, body: { innerText: "Loading" } } };
  const opts = { width: 390, home: true };
  const res = vm.runInNewContext(`(${c.runSiteChecks.toString()})(win, ${JSON.stringify(opts)})`, { win });
  assert.equal(res.issues[0].rule, "blank");
});
