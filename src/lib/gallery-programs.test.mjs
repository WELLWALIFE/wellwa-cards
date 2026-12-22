// Run: node --test src/lib/gallery-programs.test.mjs   (deploy.sh runs it before every build)
// The gallery as albums / programs (owner, 21 Dec 2026: "program wise, state wise… search… video YouTube link se — aisa karo ki dobara
// miss na ho, hide na ho"). The first tests pin the rules; the last ones fail when a website design, the phone card or an editor stops
// using THE gallery (components/gallery-browser.tsx) — the way the search was lost once when the Premium designs were made.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const g = await jiti.import("./gallery-programs.ts");
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("stateOf: any way a state is written, else nothing", () => {
  assert.equal(g.stateOf("J&K"), "Jammu & Kashmir");
  assert.equal(g.stateOf("jammu and kashmir"), "Jammu & Kashmir");
  assert.equal(g.stateOf("हरियाणा"), "Haryana");
  assert.equal(g.stateOf("New Delhi"), "Delhi");
  assert.equal(g.stateOf("Orissa"), "Odisha");
  assert.equal(g.stateOf("Rewari"), "");
  assert.equal(g.stateOf(""), "");
  assert.equal(g.stateName("Haryana", true), "हरियाणा");
  assert.equal(g.stateName("Haryana", false), "Haryana");
});

test("dates: real days only, shown in the visitor's language", () => {
  assert.equal(g.cleanDate("2026-03-12"), "2026-03-12");
  assert.equal(g.cleanDate("2026-02-30"), "");
  assert.equal(g.cleanDate("2026-13"), "");
  assert.equal(g.cleanDate("12/03/2026"), "");
  assert.equal(g.dateText("2026-03-12", false), "12 Mar 2026");
  assert.equal(g.dateText("2026-03-02", true), "2 मार्च 2026");
  assert.equal(g.dateText("2026-03", false), "Mar 2026");
  assert.equal(g.dateText("", false), "");
  assert.equal(g.yearOf("2025-07-01"), "2025");
});

test("cleanAlbum: a full name up to 100 letters, a known state, a safe cover", () => {
  const long = "Digital India Launching On July 1 in New Delhi by Hon'ble PM Sh Narendra Modi";
  assert.equal(g.cleanAlbum({ name: `  ${long}  ` }).name, long);   // 79 letters: no longer cut at 40
  assert.equal(g.cleanAlbum({ name: "x".repeat(150) }).name.length, g.ALBUM_NAME_MAX);
  assert.deepEqual(g.cleanAlbum({ name: "Rally", place: " Jammu ", state: "J&K", date: "2026-03-12", note: "", cover: "javascript:alert(1)" }), { name: "Rally", place: "Jammu", state: "Jammu & Kashmir", date: "2026-03-12" });
  assert.equal(g.cleanAlbum({ name: "  " }), null);
  assert.equal(g.cleanAlbum({ name: "A", state: "Narnia" }).state, undefined);
});

const items = [
  { url: "/a1.jpg", group: "Jan Sabha Rewari" },
  { url: "/b1.jpg", group: "Seminar" },
  { url: "/a2.jpg", group: "Jan Sabha Rewari", label: "Crowd at the ground" },
  { url: "/c1.jpg", group: "EBIOTORIUM Launching at Jammu" },
  { url: "/v1.jpg", group: "EBIOTORIUM Launching at Jammu", video: "https://www.youtube.com/watch?v=abcdefghijk" },
  { url: "/loose.jpg" },
  { url: "/h1.jpg", group: "उद्घाटन समारोह" },
];
const albums = [
  { name: "Jan Sabha Rewari", place: "Rewari", state: "Haryana", date: "2025-11-02" },
  { name: "ebiotorium launching at jammu", place: "Jammu", state: "Jammu & Kashmir", date: "2026-03-12", cover: "/v1.jpg" },
  { name: "Empty one", state: "Delhi" },
];

test("programsOf: dated albums newest first, then the owner's order, loose photos last; counts, covers, slugs", () => {
  const ps = g.programsOf(items, albums, true);
  assert.deepEqual(ps.map((p) => p.key), ["EBIOTORIUM Launching at Jammu", "Jan Sabha Rewari", "Seminar", "उद्घाटन समारोह", ""]);
  const jammu = ps[0];
  assert.equal(jammu.state, "Jammu & Kashmir");   // details found whatever the case of the name
  assert.equal(jammu.photos, 1); assert.equal(jammu.videos, 1);
  assert.equal(jammu.cover, "/v1.jpg");           // the chosen cover
  assert.equal(ps[1].cover, "/a1.jpg");           // else the first photo
  assert.equal(ps.some((p) => p.key === "Empty one"), false);   // an album with no photo is not on the website
  assert.equal(ps[3].slug, "उद्घाटन-समारोह");      // Hindi names keep their vowel signs
  assert.equal(ps[4].slug, "more");
  assert.equal(new Set(ps.map((p) => p.slug)).size, ps.length);
});

test("programMatches: every word typed, in names, places, states (either language), dates, captions and translations", () => {
  const ps = g.programsOf(items, albums, true);
  const find = (f, tr) => ps.filter((p) => g.programMatches(p, f, tr)).map((p) => p.key);
  assert.deepEqual(find({ q: "rewari" }), ["Jan Sabha Rewari"]);
  assert.deepEqual(find({ q: "जम्मू और कश्मीर" }), ["EBIOTORIUM Launching at Jammu"]);
  assert.deepEqual(find({ q: "haryana 2025" }), ["Jan Sabha Rewari"]);
  assert.deepEqual(find({ q: "nov 2025" }), ["Jan Sabha Rewari"]);
  assert.deepEqual(find({ q: "crowd" }), ["Jan Sabha Rewari"]);              // a photo's caption
  assert.deepEqual(find({ q: "haryana seminar" }), []);                       // all the words, not any
  assert.deepEqual(find({ q: "सेमिनार" }, (s) => (s === "Seminar" ? "सेमिनार" : s)), ["Seminar"]);
  assert.deepEqual(find({ state: "Haryana" }), ["Jan Sabha Rewari"]);
  assert.deepEqual(find({ year: "2026" }), ["EBIOTORIUM Launching at Jammu"]);
  assert.deepEqual(find({ kind: "video" }), ["EBIOTORIUM Launching at Jammu"]);
  assert.equal(find({}).length, ps.length);
});

test("programFacets: a chip row only when there is a choice", () => {
  const f = g.programFacets(g.programsOf(items, albums).filter((p) => p.key));
  assert.deepEqual(f.states.map(([s]) => s).sort(), ["Haryana", "Jammu & Kashmir"]);
  assert.deepEqual(f.years.map(([y]) => y), ["2026", "2025"]);
  assert.equal(f.both, true);
  const one = g.programFacets(g.programsOf([{ url: "/x", group: "A" }], [{ name: "A", state: "Goa", date: "2026-01-01" }]));
  assert.deepEqual(one, { states: [], years: [], both: false });
});

test("galleryInput: albums from the photos, details merged; two galleries with no album names are albums by title", () => {
  const one = g.galleryInput([{ kind: "gallery", title: "Gallery", images: [{ url: "/1", group: "A" }, { url: "/1", group: "A" }, { url: "" }], albums: [{ name: "A", place: "X" }] }, { kind: "about" }]);
  assert.equal(one.items.length, 1);
  assert.deepEqual(one.albums, [{ name: "A", place: "X" }]);
  const two = g.galleryInput([{ kind: "gallery", title: "Shop", images: [{ url: "/s" }] }, { kind: "gallery", title: "Events", images: [{ url: "/e" }] }]);
  assert.deepEqual(two.items.map((i) => i.group), ["Shop", "Events"]);
  assert.equal(g.asPrograms([{ url: "/x" }, { url: "/y" }]), false);                       // a few loose photos keep the design's wall
  assert.equal(g.asPrograms([{ url: "/x", group: "A" }]), true);
  assert.equal(g.asPrograms([{ url: "/x", video: "https://youtu.be/abcdefghijk" }]), true);
});

// ---- the guard: nobody draws a gallery of their own again ----
test("every website design and the phone card draw THE gallery", () => {
  const pm = src("components/site-adv/page-more.tsx");
  assert.ok((pm.match(/<GalleryBrowser /g) ?? []).length >= 2, "Premium: the Gallery page and a stored gallery page both use GalleryBrowser");
  assert.match(src("components/site-view.tsx"), /<GalleryBrowser /, "Standard website uses GalleryBrowser");
  assert.match(src("components/card-view.tsx"), /<GalleryBrowser /, "Phone card uses GalleryBrowser");
  for (const p of ["components/site-adv/page-more.tsx", "components/site-view.tsx", "components/card-view.tsx"]) {
    assert.match(src(p), /asPrograms\(/, `${p}: albums and videos go to GalleryBrowser (asPrograms)`);
    assert.doesNotMatch(src(p), /Search a heading/, `${p}: no gallery search of its own`);
  }
});

test("THE gallery keeps its search, its filters, its videos and its full names", () => {
  const gb = src("components/gallery-browser.tsx");
  for (const [what, re] of [["a search box", /type="search"/], ["state chips", /facets\.states/], ["year chips", /facets\.years/], ["a videos chip", /kind === "video"/],
    ["the play mark", /gbx-play/], ["the design's viewer (plays YouTube)", /onOpen\(/], ["album links to share", /#p-/], ["show more", /Show more/], ["nothing found", /Nothing found/],
    ["the full name (no cut)", /gbx-name/]]) assert.match(gb, re, `gallery-browser.tsx lost ${what}`);
  assert.doesNotMatch(gb, /slice\(0,\s*40\)/, "an album name is never cut at 40 letters");
});

test("the editors keep the Gallery entry and the album details; the API keeps videos and albums", () => {
  const we = src("app/poster/website/edit/page.tsx");
  assert.match(we, /tab === "gallery"/, "website editor: its own Gallery entry");
  assert.match(we, /part="gallery"/, "website editor: the Gallery entry shows the gallery");
  const ce = src("app/poster/card/edit/page.tsx");
  assert.match(ce, /part="gallery"/, "card editor: its own Gallery entry");
  const sp = src("components/poster/site-photos.tsx");
  for (const re of [/action: "video"/, /action: "album"/, /action: "cover"/, /INDIAN_STATES/, /type="date"/, /ALBUM_NAME_MAX/]) assert.match(sp, re, `site-photos.tsx lost ${re}`);
  const api = src("app/api/card/photos/route.ts");
  for (const re of [/action === "video"/, /action === "album"/, /action === "album-remove"/, /action === "cover"/, /MAX_GALLERY_VIDEOS/, /albumName\(b\.group\)/]) assert.match(api, re, `api/card/photos lost ${re}`);
  assert.match(src("app/api/translate/[username]/route.ts"), /b\.albums/, "album names and places are translated");
});

test("the Gallery page keeps its photo banner, its long heading across the page and no empty band (owner, 21 Dec 2026)", () => {
  assert.match(src("components/site-adv/page-more.tsx"), /<Masthead [^\n]*photoPage/, "the Gallery page's top is a photo page");
  assert.match(src("components/site-adv/pages.tsx"), /photoPage=\{opensWithPhotos\(page\.blocks\)\}/, "a page that opens with its gallery shows its photo");
  assert.match(src("components/site-adv/page-parts.tsx"), /headKindDrawn\(head, chrome\.mast, !!image, photoPage\)/, "the masthead passes photoPage on");
  assert.match(src("components/site-adv/page-parts.tsx"), /\.mh\.mh\[data-kind=type\]\{padding-bottom:0\}/, "no empty band under the moving line");
  assert.match(src("components/site-adv/shared.tsx"), /\.adv-head\.is-long\{/, "a long heading reads across the page");
});

test("programsOf: the newest album and photo first by default; a dated album keeps its place by date; oldFirst keeps the order added", () => {
  const its = [
    { url: "/a1", group: "First made" }, { url: "/a2", group: "First made" },
    { url: "/d1", group: "Dated" },
    { url: "/b1", group: "Made later" }, { url: "/b2", group: "Made later" },
    { url: "/x1" }, { url: "/x2" },
  ];
  const al = [{ name: "Dated", date: "2026-05-01" }];
  const now = g.programsOf(its, al);
  assert.deepEqual(now.map((p) => p.name), ["Dated", "Made later", "First made", ""]);
  assert.deepEqual(now[1].items.map((i) => i.url), ["/b2", "/b1"]);
  assert.equal(now[1].cover, "/b2");
  assert.deepEqual(now[3].items.map((i) => i.url), ["/x2", "/x1"]);
  const old = g.programsOf(its, al, true);
  assert.deepEqual(old.map((p) => p.name), ["Dated", "First made", "Made later", ""]);
  assert.deepEqual(old[1].items.map((i) => i.url), ["/a1", "/a2"]);
  assert.equal(g.galleryOldFirst([{ kind: "gallery", order: "old" }]), true);
  assert.equal(g.galleryOldFirst([{ kind: "gallery" }, { kind: "about" }]), false);
});
