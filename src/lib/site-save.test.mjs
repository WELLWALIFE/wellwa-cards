// Run: node --test src/lib/site-save.test.mjs
// The editor's Save (PATCH /api/site/status), the real route against a small stand-in for the database. Two promises (owner, 27 Dec 2026:
// "डिजाइन कोई भी हो, एडिट कर पाए"): a Save with nothing changed changes nothing on the website, whichever of its twelve designs it wears;
// and what the owner did change — words, photos, logo, colours, corners, order — is there afterwards.
import test from "node:test";
import assert from "node:assert/strict";
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://db.test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" });
const { createJiti } = await import("jiti");
const { default: sharp } = await import("sharp");
const jiti = createJiti(import.meta.url, { jsx: true, alias: { "@": new URL("..", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });

const ME = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"; let row = null, sent = null; const other = [];
const PIC = await sharp({ create: { width: 64, height: 40, channels: 3, background: "#a0522d" } }).jpeg().toBuffer();
// A photo whose subject stands on the left: a bright, busy patch on a plain ground.
const MARK = Buffer.from(`<svg width="90" height="150" xmlns="http://www.w3.org/2000/svg">${Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 37) % 90}" cy="${(i * 53) % 150}" r="9" fill="${["#ff3b1f", "#ffd21f", "#111", "#e8a07a"][i % 4]}"/>`).join("")}</svg>`);
const LEFT = await sharp({ create: { width: 800, height: 450, channels: 3, background: "#d9dde2" } }).composite([{ input: MARK, left: 90, top: 150 }]).jpeg().toBuffer();
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), out = (s, b) => new Response(JSON.stringify(b), { status: s });
  if (u.pathname === "/auth/v1/user") return out(200, { id: ME, email: "test@example.com" });
  if (u.pathname === "/rest/v1/cards" && (init.method ?? "GET") === "PATCH") { assert.ok(u.search.includes(`owner_id=eq.${ME}`), "only the owner's own card"); sent = JSON.parse(init.body); row = { ...row, data: sent.data }; return out(200, []); }
  if (u.pathname === "/rest/v1/cards") return out(200, [row]);
  if (u.host === "db.test") return out(200, []);
  if (/\/me\.jpg$/.test(u.pathname)) return new Response(LEFT, { status: 200, headers: { "content-type": "image/jpeg" } });
  if (/\.jpg$/.test(u.pathname)) return new Response(PIC, { status: 200, headers: { "content-type": "image/jpeg" } });
  other.push(String(url)); return out(404, {});
};
const { PATCH } = await jiti.import("../app/api/site/status/route.ts");
const { cardDesigns, fullTemplate, putOn } = await jiti.import("./card-designs.ts");
const { homeKeys } = await jiti.import("./home-parts.ts");
const { textSlotTarget, photoSlotTarget } = await jiti.import("./slot-target.ts");

const site = (key) => { const t = fullTemplate(key), d = structuredClone(t.data); return { ...d, id: "c1", username: "rao", name: "Asha Rao", company: "Rao House", seo: { ...d.seo, categoryKey: key }, site: { ...d.site, enabled: true, templateKey: t.key, advancedOn: true, logoUrl: "/api/monogram/RH-b04a28-round.svg" } }; };
/** What the editor sends (app/poster/website/edit/page.tsx save()): the whole look every time, the rest only when it differs. */
function payload(card, before, extra = {}) {
  const s = card.site, b = before.site, adv = s.advancedOn !== false ? s.advanced : null, pal = adv?.palette ?? {};
  const diff = (k) => (JSON.stringify(s[k] ?? null) !== JSON.stringify(b[k] ?? null) ? { [k]: s[k] ?? null } : {});
  return {
    card_id: "c1", style: s.style ?? {}, home: { order: s.home?.order ?? [], hidden: s.home?.hidden ?? [], ...(s.home?.stats ? { stats: s.home.stats } : {}) },
    hero: { headline: s.hero?.headline ?? "", sub: s.hero?.sub ?? "", ctaLabel: s.hero?.ctaLabel ?? "", ...(s.hero?.imageUrl !== undefined ? { imageUrl: s.hero.imageUrl } : {}), ...(s.hero?.slides ? { slides: s.hero.slides.filter((x) => x.headline.trim()) } : {}) },
    hideProfile: !!s.hideProfile, showcase: s.showcase === true, logoUrl: s.logoUrl ?? "", hidden: s.hidden ?? [], bar: null, float: s.float ?? "whatsapp",
    ...diff("header"), ...diff("banner"), ...diff("catalog"), ...diff("heads"), ...diff("pics"),
    ...(pal.key ? { advancedPalette: { key: pal.key, ...(pal.color ? { color: pal.color } : {}), own: pal.own === true, paint: pal.paint === true } } : {}),
    ...(adv ? { advancedLook: { heading: adv.fonts?.heading, hero: adv.hero, shape: adv.shape, tone: pal.tone, ...(pal.corners ? { corners: true } : {}), ...(Array.isArray(adv.order) ? { order: adv.order } : {}), sections: adv.sections, ...(adv.parts ? { parts: adv.parts } : {}) } } : {}),
    ...extra,
  };
}
async function save(card, before = card, extra) {
  row = { id: "c1", username: "rao", owner_id: ME, data: structuredClone(before) }; sent = null;
  const r = await PATCH(new Request("https://x.test/api/site/status", { method: "PATCH", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify(payload(card, before, extra)) }));
  assert.equal(r.status, 200, JSON.stringify(await r.clone().json())); return row.data;
}
/** Two cards compared, "not set" counted the same as an empty setting. */
const bare = (x) => (Array.isArray(x) ? x.map(bare) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, bare(v)]).filter(([, v]) => v !== undefined && v !== "" && v !== false && !(Array.isArray(v) && !v.length) && !(v && typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length)).sort(([a], [b]) => (a < b ? -1 : 1))) : x);
const same = (a, b, at) => { const x = bare(a), y = bare(b); if (x.site?.float === "whatsapp" && !y.site.float) delete x.site.float; assert.deepEqual(x, y, at); };

test("Save with nothing changed: the website is what it was, in every design of eight different works", async () => {
  for (const key of ["sweets", "doctor", "coaching", "electrician", "realestate", "political", "furniture", "garments"]) {
    const base = site(key);
    for (const d of cardDesigns(base)) { const c = putOn(base, d.spec); same(await save(c), c, `${key} ${d.n} ${d.en}`); }
  }
});

test("a design in its three looks before the payment, saved twice: still the same design, its logo and its photos there", async () => {
  const base = site("sweets"), c = putOn(base, cardDesigns(base)[2].spec), one = await save(c), two = await save(one);
  assert.equal(two.site.advanced.seed, c.site.advanced.seed); assert.equal(two.site.logoUrl, "/api/monogram/RH-b04a28-round.svg"); assert.equal(two.site.hero.imageUrl, c.site.hero.imageUrl); assert.deepEqual(two.site.worn, c.site.worn);
});

test("colour, corners, letters and tone the owner picked are kept, and taken back when they go back", async () => {
  const base = site("doctor"), on = structuredClone(base); on.site.advanced.palette = { ...on.site.advanced.palette, key: "emerald", own: true, paint: true, corners: true }; delete on.site.advanced.palette.color; on.site.advanced.shape = "sharp"; on.site.advanced.fonts.heading = "Space Grotesk";
  const got = (await save(on, base)).site.advanced; assert.deepEqual(got.palette, on.site.advanced.palette); assert.equal(got.shape, "sharp"); assert.equal(got.fonts.heading, "Space Grotesk");
  const off = structuredClone(on); off.site.advanced.palette = { ...base.site.advanced.palette }; const back = (await save(off, on)).site.advanced.palette; assert.ok(!back.paint && !back.own, JSON.stringify(back)); assert.equal(back.key, base.site.advanced.palette.key);
});

test("sections moved and taken off Home are kept, in a whole-page design and in one made of sections", async () => {
  for (const n of [0, 1]) {
    const base = site("coaching"), c0 = putOn(base, cardDesigns(base)[n].spec), keys = homeKeys(c0), order = [keys[2], keys[0], keys[1], ...keys.slice(3)], c = structuredClone(c0);
    c.site.advanced.parts = { ...(c.site.advanced.parts ?? {}), order, hide: [keys.at(-2)] };
    const got = await save(c, c0); assert.deepEqual(homeKeys(got), order, String(n)); assert.deepEqual(got.site.advanced.parts.hide, [keys.at(-2)]);
    const again = structuredClone(got); again.site.advanced.parts.hide = []; assert.deepEqual((await save(again, got)).site.advanced.parts.hide ?? [], [], "shown again");
  }
});

test("words typed on the page: the name, the footer's line, the About; the name also in the lists' own column", async () => {
  const c = site("sweets"), words = [{ slot: "header.name", text: "Rao Sweets" }, { slot: "footer.line", text: "Since 1990" }, { slot: "about.1.text", text: "We make sweets every morning." }];
  const got = await save(c, c, { words }); assert.equal(got.company, "Rao Sweets"); assert.equal(sent.company, "Rao Sweets"); assert.equal(got.site.heads.footer.line, "Since 1990"); assert.equal(got.site.hero.sub, c.site.hero.sub, "the banner's line is its own");
  assert.equal(textSlotTarget(got, "about.1.text").value, "We make sweets every morning."); assert.equal(textSlotTarget(got, "footer.line").value, "Since 1990");
});

test("photos changed by a tap: the About's and one of the gallery are the new ones after Save; a script or another site's file is refused", async () => {
  const c = site("sweets"), A = "https://media.example/a.jpg", G = "https://media.example/g.jpg";
  const got = await save(c, c, { photos: [{ slot: "about.photo", url: A }, { slot: "gallery.2.photo", url: G }, { slot: "gallery.3.photo", url: "javascript:alert(1)" }, { slot: "item.1.name", url: A }] });
  const text = JSON.stringify(got); assert.ok(text.includes(A) && text.includes(G) && !text.includes("javascript:"));
  assert.equal(photoSlotTarget(got, "about.photo").value, A); assert.equal(photoSlotTarget(got, "gallery.2.photo").value, G); assert.notEqual(photoSlotTarget(got, "gallery.1.photo").value, G);
});

test("a new banner photo by a tap: the part to keep in view of the old photo is gone, the new one's own is read; with the same photo nothing moves", async () => {
  const base = site("speaker"), old = base.site.hero; assert.ok(old.focusOwn && old.focus, "the template's photo has its own point");
  const u = "https://x.supabase.co/storage/v1/object/public/uploads/me.jpg", c = photoSlotTarget(base, "hero.photo").write(base, u);
  assert.equal(c.site.hero.focus, undefined); assert.equal(c.site.hero.focusOwn, undefined);
  const h = (await save(c, base)).site.hero; assert.equal(h.imageUrl, u); assert.ok(!h.focusOwn); assert.notEqual(h.focus, old.focus);
  assert.match(h.focus, /^\d+% \d+%$/); assert.ok(parseInt(h.focus, 10) < 35, `the person on the left stays in view: ${h.focus}`); assert.equal((await save(base)).site.hero.focus, old.focus); assert.equal((await save(base)).site.hero.focusOwn, true);
  // The owner's pick on the new photo, in the same Save, is the owner's.
  const picked = { ...c, site: { ...c.site, hero: { ...c.site.hero, focus: "20% 50%", focusOwn: true } } };
  const p = (await save(picked, base, { hero: { headline: "Hi", sub: "", ctaLabel: "", imageUrl: u, focus: "20% 50%", focusOwn: true } })).site.hero; assert.equal(p.focus, "20% 50%"); assert.equal(p.focusOwn, true);
});

test("a design put on, then a Save from a window that was open before: the colours sent are the window's own design's, never half of each", async () => {
  const base = site("gym"), c = putOn(base, cardDesigns(base)[4].spec), got = await save(c); assert.equal(got.site.advanced.hero, c.site.advanced.hero); assert.deepEqual(got.site.advanced.sections, c.site.advanced.sections);
});

test("nobody signed in: nothing is saved", async () => {
  row = { id: "c1", username: "rao", owner_id: ME, data: site("sweets") }; sent = null;
  const r = await PATCH(new Request("https://x.test/api/site/status", { method: "PATCH", body: "{}" })); assert.equal(r.status, 401); assert.equal(sent, null);
});
