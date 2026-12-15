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
  assert.equal(cleanHeader({ menu: Array.from({ length: 70 }, (_, i) => ({ page: `p${i}` })) }).menu.length, 40);
  // a dropdown whose name was emptied keeps its place and its pages
  assert.deepEqual(cleanHeader({ menu: [{ id: "g1", group: "  ", items: [{ page: "a", label: "A1" }] }, { page: "b" }] }).menu, [{ id: "g1", group: "More", items: [{ page: "a", label: "A1" }] }, { page: "b" }]);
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

const { menuDraft, menuOps } = await jiti.import("./site-header.ts");
const shape = (m) => m.map((it) => ("group" in it ? `${it.group}[${it.items.map((c) => c.page).join(",")}]` : `${it.page}${it.off ? "!" : ""}`));
test("the editor's copy names every page, keeps hidden lines and empty dropdowns", () => {
  assert.deepEqual(shape(menuDraft(pages, null)), ["a", "b", "c", "d"]);
  const h = { menu: [{ page: "c", off: true }, { id: "g1", group: "G", items: [] }, { page: "gone" }] };
  assert.deepEqual(shape(menuDraft(pages, h)), ["c!", "G[]", "a", "b", "d"]);
});
test("the panel's changes: move, name, hide, dropdowns", () => {
  let m = menuDraft(pages, null);
  m = menuOps.move(m, 2, -1);
  assert.deepEqual(shape(m), ["a", "c", "b", "d"]);
  assert.equal(menuOps.move(m, 0, -1), m, "the first line cannot go higher");
  m = menuOps.addGroup(m, " Courses ");
  m = menuOps.place(m, "b", "g1"); m = menuOps.place(m, "d", "g1");
  assert.deepEqual(shape(m), ["a", "c", "Courses[b,d]"]);
  m = menuOps.moveChild(m, "g1", 1, -1);
  assert.deepEqual(shape(m), ["a", "c", "Courses[d,b]"]);
  m = menuOps.place(m, "d", "");
  assert.deepEqual(shape(m), ["a", "c", "Courses[b]", "d"]);
  m = menuOps.label(menuOps.label(m, "b", "Batches"), "a", "Shop");
  assert.equal(m[0].label, "Shop"); assert.equal(m[2].items[0].label, "Batches");
  assert.equal(menuOps.label(m, "a", "")[0].label, undefined);
  m = menuOps.off(m, "c", true);
  assert.deepEqual(shape(m), ["a", "c!", "Courses[b]", "d"]);
  m = menuOps.place(m, "c", "g1");
  assert.deepEqual(shape(m), ["a", "Courses[b,c]", "d"], "a hidden line put in a dropdown is shown there");
  m = menuOps.removeGroup(m, "g1");
  assert.deepEqual(shape(m), ["a", "b", "c", "d"]);
  // what the panel makes is what the cleaner keeps and the headers draw
  const kept = cleanHeader({ menu: menuOps.place(menuOps.addGroup(m, "X"), "d", "g1") });
  assert.deepEqual(ids(resolveMenu(pages, kept)), ["a", "b", "c", "X[d]"]);
});

const { newPageSlug, cleanNewPage, withNewPage } = await jiti.import("./site-header.ts");
test("a page made from the Header panel: its address, its check, its first line", () => {
  assert.equal(newPageSlug("Look 1", ["home"]), "look-1");
  assert.equal(newPageSlug("Look 1", ["look-1"]), "look-1-2");
  assert.equal(newPageSlug("गैलरी", []), "page");
  assert.equal(newPageSlug("Updates", []), "updates-2");
  assert.equal(cleanNewPage({ id: "a b", blockId: "x", label: "L" }), null);
  assert.equal(cleanNewPage({ id: "p9", blockId: "p9", label: "L" }), null);
  const np = cleanNewPage({ id: "p9", blockId: "b9", label: "  Look   1 ", body: "" });
  assert.deepEqual(np, { id: "p9", blockId: "b9", label: "Look 1", body: "" });
  const pages = [{ id: "h", slug: "home", label: "Home", blocks: [] }];
  const next = withNewPage(pages, np, "Details coming soon.");
  assert.deepEqual(next[1], { id: "p9", slug: "look-1", label: "Look 1", blocks: [{ id: "b9", kind: "about", title: "Look 1", body: "Details coming soon." }] });
  assert.equal(withNewPage(next, np, "x"), next, "the same page is not added twice");
});
