// Run: node --test src/lib/create-list.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname.replace(/\/$/, "") } });
const C = await jiti.import("./create-list.ts");
const T = await jiti.import("./tool-catalog.ts");
const app = (p) => new URL(`../app${p}/page.tsx`, import.meta.url);

test("Create holds only things that make something: not the website, the card, products, training or connections", () => {
  const all = C.MAKES.map((x) => x.href);
  assert.equal(new Set(C.MAKES.map((x) => x.key)).size, all.length); assert.equal(new Set(all).size, all.length);
  for (const h of all) assert.doesNotMatch(h, /^\/poster\/(website|site|card|products|photos|ai|connect|automations|setup|brand|crm|leads|mobile)(\/|\?|$)/, h);
  const page = fs.readFileSync(app("/poster/create"), "utf8").replace(/^\s*\/\/.*$/gm, "");
  for (const h of ["/poster/website", "/poster/site", "/poster/ai", "/poster/connect", "/poster/products"]) assert.ok(!page.includes(`"${h}`), h);
});
test("every line opens a real screen, in both languages, short enough for a phone", () => {
  for (const x of C.MAKES) {
    const path = x.href.split(/[?#]/)[0];
    assert.ok(fs.existsSync(app(path.replace(/^\/poster\/biz\/.+$/, "/poster/biz/[kind]"))), x.href);
    for (const k of ["en", "hi", "noteEn", "noteHi"]) assert.ok(x[k].trim(), `${x.key} ${k}`);
    assert.ok(x.noteEn.length <= 42 && x.noteHi.length <= 42 && x.en.length <= 24 && x.hi.length <= 26, x.key);
  }
});
test("what left Create is still in All tools", () => {
  // /poster/site is only a door to the editor since 29 Dec 2026 (its own page says so): the editor is the tool.
  for (const h of ["/poster/website/edit", "/poster/products", "/poster/ai", "/poster/connect", "/poster/brand/setup", "/poster/social"]) assert.ok(T.ALL_TOOLS.some((x) => x.href === h), h);
});
test("the prices said here are the prices taken", () => {
  assert.match(fs.readFileSync(new URL("../app/api/poster/idea/route.ts", import.meta.url), "utf8"), new RegExp(`IDEA_PRICE = ${C.IDEA_CREDITS};`));
  assert.match(fs.readFileSync(app("/poster/photoshoot"), "utf8"), new RegExp(`PER_PHOTO = ${C.PHOTO_CREDITS};`));
  const by = Object.fromEntries(C.MAKES.map((x) => [x.key, x.costEn]));
  assert.equal(by.reel, "15 credits"); assert.equal(by.product, "from 20 credits"); assert.equal(by.pro, "from 50 credits"); assert.equal(by.long, "10 credits/min");
});
test("a bare beginning is not an idea yet; with the owner's words it is", () => {
  for (const s of C.STARTS) for (const t of [s.textEn, s.textHi]) assert.equal(C.ideaReady(t), s.key === "thanks", t);
  assert.ok(C.ideaReady("Special offer: 10% on sarees")); assert.ok(C.ideaReady("ख़ास offer: साड़ी")); assert.ok(!C.ideaReady("  ")); assert.ok(!C.ideaReady("ab"));
});
test("the typed line goes along whole, whatever signs it has", () => {
  const t = "10% off & free gift #1? हाँ";
  const q = (h, k) => new URL(h, "https://x.test").searchParams.get(k);
  assert.equal(q(C.makeHref("poster", t), "idea"), t); assert.equal(q(C.makeHref("text", t), "about"), t); assert.equal(q(C.makeHref("reel", t), "about"), t);
  assert.equal(q(C.makeHref("reel", t, "offer"), "kind"), "offer"); assert.equal(q(C.makeHref("reel", t, "job"), "kind"), null);
  assert.equal(q(C.makeHref("poster", "x".repeat(900)), "idea").length, 300);
});
