// Run: node --test src/lib/site-header.test.mjs
// The website header's stored settings (lib/site-header.ts): what may be stored, and the menu every header draws from it.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { cleanHeader, resolveMenu, fitMenu, flatMenu, headerOf, HEADER_LAYOUTS, HEADER_PICKER, drawnLayout } = await jiti.import("./site-header.ts");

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
const shape = (m) => m.map((it) => `${it.page}${it.off ? "!" : ""}${it.items ? `[${it.items.map((c) => c.page).join(",")}]` : ""}`);
const named = [{ id: "a", label: "Shop" }, { id: "b", label: "Look 1" }, { id: "c", label: "Look 2" }, { id: "d", label: "FAQ" }];
test("the editor's copy names every page once and turns an old named dropdown into a page with pages under it", () => {
  assert.deepEqual(shape(menuDraft(pages, null)), ["a", "b", "c", "d"]);
  assert.deepEqual(shape(menuDraft(pages, { menu: [{ page: "c", off: true }, { id: "g1", group: "G", items: [] }, { page: "gone" }] })), ["c!", "a", "b", "d"]);
  // the dropdown's name is a page's name: that page carries the others
  const old = menuDraft(named, { menu: [{ id: "g1", group: "shop", items: [{ page: "b" }, { page: "a", label: "All" }, { page: "c" }] }] });
  assert.deepEqual(shape(old), ["a[b,c]", "d"]); assert.equal(old[0].label, "All");
  // a name of its own: the first page carries the rest under that name
  const own = menuDraft(named, { menu: [{ id: "g1", group: "More info", items: [{ page: "d" }, { page: "c" }] }] });
  assert.deepEqual(shape(own), ["d[c]", "a", "b"]); assert.equal(own[0].label, "More info");
});
test("the panel's changes: move, name, hide, a page under a page", () => {
  let m = menuDraft(pages, null);
  m = menuOps.move(m, 2, -1);
  assert.deepEqual(shape(m), ["a", "c", "b", "d"]);
  assert.equal(menuOps.move(m, 0, -1), m, "the first line cannot go higher");
  m = menuOps.under(m, "b", "a"); m = menuOps.under(m, "d", "a");
  assert.deepEqual(shape(m), ["a[b,d]", "c"]);
  assert.equal(menuOps.under(m, "a", "c"), m, "a page with pages under it stays a line of its own");
  m = menuOps.moveSub(m, "a", 1, -1);
  assert.deepEqual(shape(m), ["a[d,b]", "c"]);
  m = menuOps.under(m, "d", "c");
  assert.deepEqual(shape(m), ["a[b]", "c[d]"], "from under one page straight under another");
  m = menuOps.under(m, "b", "");
  assert.deepEqual(shape(m), ["a", "b", "c[d]"], "taken out, it stands right after");
  m = menuOps.label(menuOps.label(m, "d", "FAQ"), "a", "Shop");
  assert.equal(m[0].label, "Shop"); assert.equal(m[2].items[0].label, "FAQ");
  assert.equal(menuOps.label(m, "a", "")[0].label, undefined);
  m = menuOps.off(m, "b", true);
  assert.deepEqual(shape(m), ["a", "b!", "c[d]"]);
  m = menuOps.under(m, "b", "a");
  assert.deepEqual(shape(m), ["a[b]", "c[d]"], "a hidden line put under a page is shown there");
  // what the panel makes is what the cleaner keeps and the headers draw: the page itself opens, its pages hang under it
  const kept = cleanHeader({ menu: m });
  const drawn = resolveMenu(pages, kept);
  assert.deepEqual(drawn.map((n) => (n.kind === "page" ? n.entry.id : `${n.parent.entry.id}>[${n.items.map((c) => c.entry.id).join(",")}]`)), ["a>[b]", "c>[d]"]);
  assert.equal(drawn[0].parent.label, "Shop");
  assert.deepEqual(flatMenu(drawn).map((x) => x.entry.id), ["a", "b", "c", "d"]);
  assert.deepEqual(ids(fitMenu(drawn, 1, "More")), ["Shop[b]", "More[c,d]"], "a page carried into More brings its pages, flat");
  // a parent hidden from the menu: its pages stand as lines of their own, never lost
  assert.deepEqual(ids(resolveMenu(pages, { menu: [{ page: "a", off: true, items: [{ page: "b" }] }] })), ["b", "c", "d"]);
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

const { cleanPageOps, withPageOps, cleanHeader: ch2 } = await jiti.import("./site-header.ts");
test("a page renamed or removed from the panel; home, Updates and the design's pages never", () => {
  assert.equal(cleanPageOps({}), null);
  assert.deepEqual(cleanPageOps({ rename: [{ id: "a", label: "  New  name " }, { id: "bad id", label: "x" }], drop: ["b", 5] }), { rename: [{ id: "a", label: "New name" }], drop: ["b"] });
  const ps = [{ id: "h", slug: "home", label: "Home" }, { id: "a", slug: "a", label: "A" }, { id: "b", slug: "b", label: "B" }, { id: "adv-about", slug: "about", label: "About" }];
  const out = withPageOps(ps, { rename: [{ id: "a", label: "Shop" }, { id: "h", label: "X" }], drop: ["b", "h", "adv-about"] }, "home");
  assert.deepEqual(out.map((p) => `${p.id}:${p.label}`), ["h:Home", "a:Shop", "adv-about:About"]);
});
test("a new page's kind, the Directions button, logo size and the phone fold are kept; nothing else", () => {
  const ps = [{ id: "h", slug: "home", label: "Home", blocks: [] }];
  const kinds = (k) => withNewPage(ps, cleanNewPage({ id: "n1", blockId: "b1", label: "Look", body: "", kind: k }), "Soon")[1].blocks.map((b) => b.kind).join(",");
  assert.equal(kinds("photos"), "about,gallery"); assert.equal(kinds("products"), "about,product"); assert.equal(kinds("text"), "about"); assert.equal(kinds("junk"), "about");
  assert.deepEqual(ch2({ cta: { kind: "map" }, logo: "l", fold: true }), { cta: { kind: "map" }, logo: "l", fold: true });
  assert.equal(ch2({ logo: "xl", fold: "yes" }), null);
});
test("a page gone from the website: the panel keeps the pages under it where the website draws them", () => {
  const h = { menu: [{ page: "gone", items: [{ page: "b" }, { page: "c" }] }, { page: "a" }, { page: "d" }] };
  assert.deepEqual(shape(menuDraft(pages, h)), ["b", "c", "a", "d"]);
  assert.deepEqual(ids(resolveMenu(pages, h)), ["b", "c", "a", "d"]);
});

test("header layouts: old ids stay valid and keep their place, the four new ones are stored, unknown ones are not", () => {
  assert.deepEqual(HEADER_LAYOUTS.slice(0, 5), ["bar", "split", "center", "strip", "lean"]);
  for (const l of ["bar", "split", "center", "strip", "lean", "ink", "float", "name", "action"]) assert.equal(cleanHeader({ layout: l })?.layout, l);
  assert.equal(cleanHeader({ layout: "wobble" }), null);
});
test("retired layouts are drawn as their stand-in; the picker offers neither", () => {
  assert.equal(drawnLayout("split"), "name");
  assert.equal(drawnLayout("lean"), "bar");
  for (const l of ["bar", "center", "strip", "ink", "float", "name", "action"]) assert.equal(drawnLayout(l), l);
  assert.ok(!HEADER_PICKER.includes("split") && !HEADER_PICKER.includes("lean"));
  for (const l of HEADER_PICKER) assert.ok(HEADER_LAYOUTS.includes(l));
  assert.equal(HEADER_PICKER.length, 7);
});

const H = await jiti.import("./site-header.ts");

test("links and home parts: checked when stored, kept in their place, never a page's", () => {
  assert.equal(H.menuUrl("mysite.com/book"), "https://mysite.com/book");
  assert.equal(H.menuUrl(" https://youtube.com/@me "), "https://youtube.com/@me");
  for (const bad of ["", "javascript:alert(1)", "data:text/html,x", "hello", "a b.com", "https://", "mailto:a@b.com", "https://u:p@x.com", "//x"]) assert.equal(H.menuUrl(bad), "", bad);
  const menu = [{ page: "x-1", label: "Book now", url: "book.com" }, { page: "b", items: [{ page: "x-2", label: "Reviews", sec: "blk:r1" }, { page: "a" }] },
    { page: "x-3", label: "", url: "https://a.com" }, { page: "x-4", label: "Bad", url: "javascript:1" }, { page: "c", label: "C", url: "https://a.com" }, { page: "x-5", label: "S", sec: "<b>" }];
  const h = H.cleanHeader({ menu });
  assert.deepEqual(h.menu, [{ page: "x-1", label: "Book now", url: "https://book.com" }, { page: "b", items: [{ page: "x-2", label: "Reviews", sec: "blk:r1" }, { page: "a" }] }]);
  assert.deepEqual(H.cleanHeader(h), h, "cleaning twice changes nothing");
  const all = H.menuTargets(h, () => true), noPart = H.menuTargets(h, () => false);
  assert.deepEqual(all.map((l) => l.id), ["x-1", "x-2"]);
  assert.deepEqual(H.resolveMenu([...pages, ...all], h).map((n) => (n.kind === "page" ? n.entry.id : `${n.parent.entry.id}[${n.items.map((c) => c.entry.id)}]`)), ["x-1", "b[x-2,a]", "c", "d"]);
  assert.deepEqual(H.flatMenu(H.resolveMenu([...pages, ...noPart], h)).map((n) => n.entry.id), ["x-1", "b", "a", "c", "d"], "a part that is gone is not drawn");
  assert.equal(H.homePartLive({ pages: [{ blocks: [{ id: "r1" }] }] }, "blk:r1"), true);
  assert.equal(H.homePartLive({ pages: [{ blocks: [] }] }, "blk:r1"), false);
  assert.equal(H.homePartLive({ pages: [], site: { home: { hidden: ["faq"] } } }, "hk:faq"), false);
});
test("links and home parts in the panel: add, drag, change, put under, take out, remove", () => {
  let m = H.menuDraft(pages, null);
  m = H.menuOps.add(m, { page: "x-1", label: "Book", url: "https://b.com" }, "");
  assert.deepEqual(m.map((l) => l.page), ["a", "b", "c", "d", "x-1"]);
  assert.equal(H.menuOps.add(m, { page: "x-1", label: "Again", url: "https://b.com" }, ""), m);
  m = H.menuOps.drag(m, "", 4, 0);
  assert.deepEqual(m.map((l) => l.page), ["x-1", "a", "b", "c", "d"]);
  assert.equal(H.menuOps.drag(m, "", 0, 9), m);
  m = H.menuOps.under(m, "x-1", "b");
  assert.deepEqual(m.find((l) => l.page === "b").items, [{ page: "x-1", label: "Book", url: "https://b.com" }], "the address goes along");
  m = H.menuOps.add(m, { page: "x-2", label: "Reviews", sec: "blk:r1" }, "b");
  m = H.menuOps.drag(m, "b", 1, 0);
  assert.deepEqual(m.find((l) => l.page === "b").items.map((c) => c.page), ["x-2", "x-1"]);
  m = H.menuOps.retarget(m, "x-1", "Order", { url: "https://o.com" });
  assert.deepEqual(m.find((l) => l.page === "b").items[1], { page: "x-1", label: "Order", url: "https://o.com" });
  assert.deepEqual(H.menuDraft(pages, H.cleanHeader({ menu: m })), m, "stored and opened again: the same list");
  m = H.menuOps.under(m, "x-1", "");
  assert.deepEqual(m.map((l) => l.page), ["a", "b", "x-1", "c", "d"]);
  m = H.menuOps.drop(H.menuOps.drop(m, "x-1"), "x-2");
  assert.deepEqual(m, [{ page: "a" }, { page: "b" }, { page: "c" }, { page: "d" }]);
  assert.deepEqual(H.menuOps.drop(m, "a"), m, "a page is never removed here");
});

test("two buttons: a second one and a link are kept safely, and never drawn twice", () => {
  const c = H.cleanHeader({ cta: { kind: "link", url: "mysite.com/book", label: " Book  now " }, cta2: { kind: "call", label: "Ring us", url: "x" } });
  assert.deepEqual(c, { cta: { kind: "link", label: "Book now", url: "https://mysite.com/book" }, cta2: { kind: "call", label: "Ring us" } });
  assert.equal(H.cleanHeader({ cta: { kind: "link", url: "javascript:alert(1)" }, cta2: { kind: "none" } }), null);
  assert.equal(H.cleanHeader({ cta2: { kind: "page" } }), null);
  const yes = () => true, wa = { kind: "whatsapp" };
  assert.equal(H.secondCta(undefined, wa, yes), null);
  assert.equal(H.secondCta({ cta: wa }, wa, yes), null);
  assert.equal(H.secondCta({ cta2: wa }, wa, yes), null);
  assert.deepEqual(H.secondCta({ cta2: { kind: "call" } }, wa, yes), { kind: "call" });
  assert.equal(H.secondCta({ cta2: { kind: "call" } }, wa, () => false), null);
  assert.equal(H.secondCta({ cta: { kind: "none" }, cta2: { kind: "call" } }, wa, yes), null);
  const p = (page) => ({ kind: "page", page }), l = (url) => ({ kind: "link", url });
  assert.equal(H.secondCta({ cta2: p("a") }, p("a"), yes), null);
  assert.deepEqual(H.secondCta({ cta2: p("b") }, p("a"), yes), p("b"));
  assert.equal(H.secondCta({ cta2: l("a.com") }, l("https://a.com"), yes), null);
  assert.equal(H.secondCta({ cta2: l("typing") }, wa, yes), null);
});
