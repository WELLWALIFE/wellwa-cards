// Run: node --test src/lib/site-header.test.mjs
// The website header's stored settings (lib/site-header.ts): what may be stored, and the menu every header draws from it.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { cleanHeader, resolveMenu, fitMenu, flatMenu, headerOf } = await jiti.import("./site-header.ts");

const pages = [{ id: "h", home: true }, { id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
const ids = (nodes) => nodes.map((n) => (n.kind === "page" ? n.entry.id : `${n.label}[${n.items.map((c) => c.entry.id).join(",")}]`));

test("nothing stored: the pages in their own order, home left out — what was drawn before", () => {
  assert.deepEqual(ids(resolveMenu(pages, null)), ["a", "b", "c", "d"]);
  assert.deepEqual(ids(resolveMenu(pages, {})), ["a", "b", "c", "d"]);
  assert.deepEqual(ids(resolveMenu(pages, { layout: "split" })), ["a", "b", "c", "d"]);
});
test("a stored menu gives its order, names, dropdowns and hidden lines", () => {
  const h = { menu: [{ page: "c", label: "Shop" }, { id: "g1", group: "More info", items: [{ page: "a" }, { page: "d", label: "Find us" }] }, { page: "b", off: true }] };
  const m = resolveMenu(pages, h);
  assert.deepEqual(ids(m), ["c", "More info[a,d]"]);
  assert.equal(m[0].label, "Shop");
  assert.equal(m[1].items[1].label, "Find us");
});
test("a page added after the menu was saved follows at the end; a page that is gone is dropped", () => {
  const h = { menu: [{ page: "gone" }, { page: "b" }, { id: "g", group: "Old", items: [{ page: "gone2" }] }] };
  assert.deepEqual(ids(resolveMenu(pages, h)), ["b", "a", "c", "d"]);
});
test("home can never be moved into the menu or a dropdown", () => {
  const h = { menu: [{ id: "g", group: "G", items: [{ page: "h" }, { page: "a" }] }, { page: "h" }] };
  assert.deepEqual(ids(resolveMenu(pages, h)), ["G[a]", "b", "c", "d"]);
});
test("cleanHeader keeps only listed values, caps sizes, and a page sits in one place", () => {
  assert.equal(cleanHeader(null), null);
  assert.equal(cleanHeader({ layout: "weird", sticky: true, cta: { kind: "page" } }), null);
  const c = cleanHeader({
    layout: "center", sticky: false, extra: 1,
    cta: { kind: "page", page: "p1", label: "  Book   a visit now please thanks  " },
    menu: [{ page: "a", label: "x".repeat(80) }, { page: "a" }, { page: "bad id!" }, { id: "g", group: " Courses ", items: [{ page: "b" }, { page: "a" }, { id: "n", group: "Nested", items: [] }] }, { id: "g", group: "Twice", items: [] }, { group: "No id", items: [] }, { page: "z", off: true }],
  });
  assert.equal(c.layout, "center");
  assert.equal(c.sticky, false);
  assert.deepEqual(c.cta, { kind: "page", page: "p1", label: "Book a visit now please" });
  assert.equal(c.menu[0].label.length, 30);
  assert.deepEqual(c.menu.slice(1), [{ id: "g", group: "Courses", items: [{ page: "b" }] }, { page: "z", off: true }]);
  assert.equal(cleanHeader({ menu: Array.from({ length: 30 }, (_, i) => ({ page: `p${i}` })) }).menu.length, 14);
});
test("a long menu keeps its first lines and puts the rest under More, dropdowns opened flat", () => {
  const m = resolveMenu([...pages, { id: "e" }, { id: "f" }], { menu: [{ page: "a" }, { page: "b" }, { page: "c" }, { id: "g", group: "G", items: [{ page: "d" }, { page: "e" }] }, { page: "f" }] });
  assert.deepEqual(ids(fitMenu(m, 5, "More")), ["a", "b", "c", "G[d,e]", "f"]);
  assert.deepEqual(ids(fitMenu(m, 3, "More")), ["a", "b", "More[c,d,e,f]"]);
  assert.deepEqual(flatMenu(m).map((x) => x.entry.id), ["a", "b", "c", "d", "e", "f"]);
});
test("headerOf reads a card's header through the cleaner", () => {
  assert.equal(headerOf({ site: {} }), null);
  assert.deepEqual(headerOf({ site: { header: { layout: "lean", junk: true } } }), { layout: "lean" });
});
