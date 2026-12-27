// Run: node --test src/lib/site-ready.test.mjs
// What a visitor's page is given of a card (publicCard): not the designs worn before, not the sample reviews.
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const src = fileURLToPath(new URL("..", import.meta.url));
const { publicCard } = await createJiti(import.meta.url, { alias: { "@/": src } }).import("./site-ready.ts");

const spec = (seed) => ({ v: 1, seed, sections: {}, order: [] });
const card = (site) => ({ id: "c1", name: "Sample Shop", pages: [], site: { enabled: true, ...site } });

test("the designs a website wore before stay with its owner", () => {
  const mine = card({ advancedOn: true, advanced: spec("set-gift-02|fix:shop-showroom"), worn: [spec("set-gift|fix:set-gift-05")] }), seen = publicCard(mine);
  assert.equal(JSON.stringify(seen).includes("set-gift-05"), false); assert.equal(seen.site.advanced.seed, "set-gift-02|fix:shop-showroom"); assert.equal(seen.site.advancedOn, true);
  assert.equal(mine.site.worn.length, 1, "the stored card is not touched");
  const plain = card({}); assert.deepEqual(publicCard(plain), plain);
});

test("sample reviews are never shown to a visitor", () => {
  const c = { ...card({ worn: [spec("a")] }), pages: [{ id: "p", slug: "home", blocks: [{ id: "t", kind: "testimonials", title: "", items: [{ name: "Example", text: "x", sample: true }] }] }] };
  assert.deepEqual(publicCard(c).pages[0].blocks, []);
});
