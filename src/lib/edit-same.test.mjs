// Run: node --test src/lib/edit-same.test.mjs
// Editing is the same in every design (owner, 27 Dec 2026: "एडिट का ऑप्शन सभी का सिमिलर रहना चाहिए। डिजाइन कोई भी हो, एडिट कर पाए"): the
// same list of sections with the same buttons, whichever of the twelve designs of whichever work is on the website.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { jsx: true, alias: { "@": new URL("..", import.meta.url).pathname } });
const { cardDesigns, fullTemplate, putOn } = await jiti.import("./card-designs.ts");
const { homeKeyRows, hiddenAfter, movedKeys, ownName, rowOfForm } = await jiti.import("./home-rows.ts");
const { formOf, headPartOf, homeKeys, isMainList, keyNow, keyOfBlock, leftOut, partOnShow, placeOwn, standsAlone } = await jiti.import("./home-parts.ts");
const { isOwnPart } = await jiti.import("./site-heads.ts");
const { slotPart } = await jiti.import("./edit-status.ts");
const { SLOTS } = await jiti.import("./site-slots.ts");
const { CATEGORIES } = await jiti.import("./poster-categories.ts");
const { isWorkshop, sellsMotors } = await jiti.import("./motor-trade.ts");
const { picUrl } = await jiti.import("./pic-url.ts");

/** The editor's own forms (app/poster/website/edit/page.tsx openTab). */
const FORMS = new Set(["you", "header", "hero", "photos", "about", "products", "gallery", "reviews", "where", "buttons", "text", "home", "details", "pages"]);
/** A website that came complete from the template of its work (lib/template-fill.ts takes the sample prices off). */
const site = (key, extra = {}) => { const t = fullTemplate(key), d = structuredClone(t.data); for (const b of d.pages.flatMap((p) => p.blocks)) if (b.kind === "product") b.items = b.items.map((i) => ({ ...i, price: "", mrp: "" })); return { ...d, id: "c1", username: "rao", name: "Asha Rao", company: "Rao House", seo: { ...d.seo, categoryKey: key }, site: { ...d.site, templateKey: t.key, advancedOn: true, ...extra } }; };
const withParts = (c, parts) => ({ ...c, site: { ...c.site, advanced: { ...c.site.advanced, parts: { ...(c.site.advanced.parts ?? {}), ...parts } } } });
/** Every design of every work: 92 × 12, and the twelve of a clothes shop that said wedding wear. */
const each = (fn) => { for (const base of [...CATEGORIES.map((c) => site(c.key)), site("garments", { wedding: true })]) for (const d of cardDesigns(base)) fn(putOn(base, d.spec), `${base.seo.categoryKey} ${d.n} ${d.en}`, /\|fix:bridal-(couture|lookbook)/.test(d.spec.seed)); };

test("every design of every work has the list, and every row opens a form", () => {
  each((c, at) => {
    const rows = homeKeyRows(c, false), hi = homeKeyRows(c, true);
    assert.ok(rows.length >= 7, `${at}: ${rows.length} rows`); assert.equal(new Set(rows.map((r) => r.id)).size, rows.length, at);
    for (const [i, r] of rows.entries()) { assert.ok(r.name.trim() && hi[i].name.trim(), `${at}: ${r.key}`); assert.ok(FORMS.has(formOf(c, r.key).tab), `${at}: ${r.key} → ${formOf(c, r.key).tab}`); assert.ok(headPartOf(c, r.key) === "" || headPartOf(c, r.key) === "services" || isOwnPart(headPartOf(c, r.key)), `${at}: ${r.key}`); }
  });
});

test("the list of what is offered, the photos, the address and the questions have a row in every design", () => {
  each((c, at, bridal) => {
    const rows = homeKeyRows(c, false);
    assert.ok(rowOfForm(c, rows, "products"), `${at}: products`); assert.ok(isMainList(rowOfForm(c, rows, "products").key), `${at}: ${rowOfForm(c, rows, "products").key} is not the list itself`);
    if (bridal) return;   // (the two stores for wedding wear keep the address, the questions and some photos on their own pages)
    assert.ok(rowOfForm(c, rows, "gallery") ?? rowOfForm(c, rows, "photos"), `${at}: photos`); assert.ok(rowOfForm(c, rows, "where"), `${at}: address`); assert.ok(rows.some((r) => r.key === "faq"), `${at}: questions`);
  });
});

test("up, down, off and on again work on every row of every design", () => {
  each((c, at) => {
    const rows = homeKeyRows(c, false);
    assert.equal(movedKeys(rows, rows[0].key, -1), null); assert.equal(movedKeys(rows, rows.at(-1).key, 1), null);
    for (const r of rows.slice(1)) {
      const up = movedKeys(rows, r.key, -1); assert.deepEqual([...up].sort(), rows.map((x) => x.key).sort(), `${at}: ${r.key} lost a section`);
      const now = homeKeyRows(withParts(c, { order: up }), false).map((x) => x.key); assert.equal(now.indexOf(r.key), rows.indexOf(r) - 1, `${at}: ${r.key} did not move`);
    }
    const mid = rows[2], off = hiddenAfter(c, mid.key, true); assert.deepEqual(off, { parts: [...(c.site.advanced.parts?.hide ?? []), mid.key] });
    const c2 = withParts(c, { hide: off.parts }); assert.ok(homeKeyRows(c2, false).find((r) => r.key === mid.key).hidden, at);
    assert.ok(!(hiddenAfter(c2, mid.key, false).parts).includes(mid.key));
  });
});

test("a section the owner adds stands where they put it, in every design, and goes with the website into the next one", () => {
  each((c, at) => {
    const v = { id: "mine", kind: "video", title: "Our film", url: "https://youtu.be/abc" }, home = c.pages[0];
    const list = homeKeys(c).find((k) => isMainList(k)), placed = placeOwn({ ...c, pages: [{ ...home, blocks: [...home.blocks, v] }, ...c.pages.slice(1)] }, "mine", list);
    const keys = homeKeys(placed); assert.equal(keys.indexOf("own-mine"), keys.indexOf(list) + 1, at);
    const row = homeKeyRows(placed, false).find((r) => r.blockId === "mine"); assert.equal(row.name, "Our film"); assert.deepEqual(hiddenAfter(placed, "own-mine", true), { home: ["mine"] });
    for (const d of [cardDesigns(placed)[0], cardDesigns(placed)[1]]) { const on = putOn(placed, d.spec), k = homeKeys(on); assert.equal(k.indexOf("own-mine"), k.indexOf(k.find((x) => isMainList(x))) + 1, `${at} → ${d.en}`); }
  });
});

test("a menu line to a part of Home leads to the same part in every design", () => {
  each((c, at) => {
    const list = homeKeys(c).find((k) => isMainList(k));
    for (const said of ["home-list", "menu", "care-treat", "campus-courses", "estate-listings"]) { assert.equal(keyNow(c, said), list, `${at}: ${said}`); assert.equal(partOnShow(c, `sec:${said}`), `sec:${list}`, at); }
    assert.equal(partOnShow(withParts(c, { hide: [list] }), "sec:home-list"), "", `${at}: a hidden part has no line in the menu`);
  });
  const c = site("sweets"), about = c.pages.flatMap((p) => p.blocks).find((b) => b.kind === "faq");
  assert.equal(keyOfBlock(c, about.id), "faq"); assert.equal(partOnShow(c, "blk:gone"), ""); assert.equal(keyNow(c, "own-gone"), "");
});

test("words that are not typed on the page open a form; only a page's name in the footer has none", () => {
  for (const [name, d] of Object.entries(SLOTS)) { const f = slotPart(name); if (name === "footer.link") assert.equal(f, ""); else assert.ok(FORMS.has(f), `${name} (${d.kind}) → "${f}"`); }
  assert.equal(slotPart("item.3.price"), "products"); assert.equal(slotPart("contact.phone"), "you"); assert.equal(slotPart("visit.hours"), "where"); assert.equal(slotPart("header.cta"), "header");
});

test("a section the owner adds from the page's own list: by itself on a website from a template, first into the design's own place on an older one", () => {
  const c = site("sweets"); assert.equal(standsAlone(c, { id: "n", kind: "gallery", images: [{ url: "/a.jpg" }] }), true);
  const older = { ...c, site: { ...c.site, templateKey: undefined }, pages: [{ id: "h", slug: "home", label: "Home", blocks: [] }] };
  assert.equal(standsAlone(older, { id: "n", kind: "gallery", images: [{ url: "/a.jpg" }] }), false); assert.equal(standsAlone(older, { id: "n", kind: "video", url: "https://y/x" }), true);
  const film = { id: "v", kind: "video", title: "", url: "https://y/x" }; assert.deepEqual(leftOut({ ...older, pages: [{ ...older.pages[0], blocks: [film] }] }).map((b) => b.id), ["v"]);
  assert.equal(ownName(film, false), "Video"); assert.equal(ownName(film, true), "वीडियो");
});

test("who sells vehicles, and which picture addresses are taken", () => {
  assert.ok(sellsMotors("auto", ["Activa 6G", "Pulsar 150"])); assert.ok(!sellsMotors("auto", ["Full service", "Denting", "Oil change"])); assert.ok(!sellsMotors("event", ["Stage"])); assert.ok(isWorkshop(["Puncture repair"])); assert.ok(!isWorkshop([]));
  for (const ok of ["https://x.co/a.jpg", "/art/tpl/sweets/hero.jpg", "/api/monogram/RH-b04a28-round.svg"]) assert.equal(picUrl(ok), ok);
  for (const no of ["//evil.co/a.jpg", "javascript:alert(1)", "data:image/png;base64,xx", "http://x.co/a.jpg", "https://x.co/a b.jpg", 'https://x.co/"onerror', "", null, 5]) assert.equal(picUrl(no), "", String(no));
});
