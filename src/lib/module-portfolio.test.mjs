// Run: node --test src/lib/module-portfolio.test.mjs
// Modules C — Portfolio: the gallery's albums are the projects; only the owner's words per album are stored, cleaned before they are.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const m = await jiti.import("./module-portfolio.ts");
const sm = await jiti.import("./site-modules.ts");

const img = (url, group, extra = {}) => ({ url, color: "#eee", label: "", ...(group !== undefined ? { group } : {}), ...extra });
const card = (images, more = {}) => ({
  pages: [
    { slug: "home", label: "Home", blocks: [{ id: "g1", kind: "gallery", title: "Gallery", images }] },
    ...(more.pages ?? []),
  ],
  site: { modules: more.modules, hidden: more.hidden },
});

test("cleanPortfolio: junk → null; words cleaned, each album once, empty entries dropped, kept while off", () => {
  for (const v of [undefined, null, "x", [], {}, { on: false }, { on: "yes", projects: [] }]) assert.equal(m.cleanPortfolio(v), null, JSON.stringify(v));
  assert.deepEqual(m.cleanPortfolio({ on: true }), { on: true, projects: [] });
  const out = m.cleanPortfolio({ on: false, projects: [
    { group: "  Sharma   wedding ", client: " Sharma family ", place: "Jaipur", year: "2025", line: "x".repeat(300), junk: 1 },
    { group: "Sharma wedding", client: "again" },
    { group: "Empty album" },
    { client: "no album" },
    { group: "g".repeat(80), year: "2024–25 and more text" },
    "nonsense",
  ] });
  assert.equal(out.on, false);
  assert.equal(out.projects.length, 2);
  assert.deepEqual(Object.keys(out.projects[0]).sort(), ["client", "group", "line", "place", "year"]);
  assert.equal(out.projects[0].group, "Sharma wedding");
  assert.equal(out.projects[0].client, "Sharma family");
  assert.equal(out.projects[0].line.length, 160);
  assert.equal(out.projects[1].group.length, 40);
  assert.equal(out.projects[1].year.length, 12);
  const many = m.cleanPortfolio({ on: true, projects: Array.from({ length: 40 }, (_, i) => ({ group: `A${i}`, line: "l" })) });
  assert.equal(many.projects.length, m.PORTFOLIO_MAX);
});

test("cleanModules carries the portfolio; moduleLive reads its switch", () => {
  const out = sm.cleanModules({ portfolio: { on: true, projects: [{ group: "Villa", place: "Rewari" }] } });
  assert.deepEqual(out, { portfolio: { on: true, projects: [{ group: "Villa", place: "Rewari" }] } });
  assert.equal(sm.moduleLive(out, "portfolio"), true);
  assert.equal(sm.moduleLive({ portfolio: { on: false, projects: [] } }, "portfolio"), false);
  assert.equal(sm.cleanModules({ portfolio: { on: false } }), null);
});

test("projectsOf: one project per album with 2+ photos, cover = first photo, videos / hidden pages / repeats left out", () => {
  const c = card([
    img("https://x/a1.jpg", "Sharma wedding"), img("https://x/l1.jpg"), img("https://x/a2.jpg", " Sharma  wedding "),
    img("https://x/b1.jpg", "Solo"), img("https://x/v.jpg", "Solo", { video: "https://youtu.be/x" }),
    img("https://x/c1.jpg", "Villa"), img("https://x/c2.jpg", "Villa"), img("https://x/c1.jpg", "Villa"), img(undefined, "Villa"),
  ], { pages: [{ slug: "old", label: "Old", hidden: true, blocks: [{ id: "g2", kind: "gallery", title: "", images: [img("https://x/h1.jpg", "Hidden"), img("https://x/h2.jpg", "Hidden")] }] }] });
  assert.deepEqual(m.albumsOf(c).map((a) => [a.group, a.photos.length]), [["Sharma wedding", 2], ["Solo", 1], ["Villa", 2]]);
  const ps = m.projectsOf(c, { on: true, projects: [{ group: "Villa", client: "Mr Rao", year: "2024" }] });
  assert.deepEqual(ps.map((p) => p.group), ["Sharma wedding", "Villa"]);
  assert.equal(ps[0].cover, "https://x/a1.jpg");
  assert.equal(ps[0].client, "");
  assert.deepEqual(m.factsOf(ps[1]), ["Mr Rao", "2024"]);
  // The banner's own photo is not also a cover: the album's next photo is.
  assert.equal(m.projectsOf({ ...c, coverUrl: "https://x/a1.jpg" }, undefined)[0].cover, "https://x/a2.jpg");
});

test("portfolioPhotos: what the home gallery leaves out — only when on, only qualifying albums", () => {
  const images = [img("https://x/a1.jpg", "A"), img("https://x/a2.jpg", "A"), img("https://x/s1.jpg", "Solo"), img("https://x/l.jpg")];
  assert.equal(m.portfolioPhotos(card(images)).size, 0);
  assert.equal(m.portfolioPhotos(card(images, { modules: { portfolio: { on: false, projects: [{ group: "A", line: "x" }] } } })).size, 0);
  assert.deepEqual([...m.portfolioPhotos(card(images, { modules: { portfolio: { on: true, projects: [] } } }))], ["https://x/a1.jpg"], "only the cover is on the page");
});

test("askText and shootTrade: a shoot for photographers, a project for the rest", () => {
  assert.equal(m.shootTrade("photography"), true);
  assert.equal(m.shootTrade("interior"), false);
  assert.equal(m.askText("TEST Studio", "Sharma wedding", true, false), 'Hi TEST Studio, I saw "Sharma wedding" on your website and would like to ask about a shoot like this.');
  assert.match(m.askText("TEST", "विला", false, true), /ऐसे प्रोजेक्ट के बारे में पूछना है/);
});
