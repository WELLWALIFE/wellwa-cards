// Photos and files that are no longer in the storage are not shown and not offered.   node --test bridge/gone-files.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { fileState, goneFilter, uploadsIn, withoutGone } from "./gone-files.mjs";

const HOST = "abc.supabase.co";
const up = (n) => `https://${HOST}/storage/v1/object/public/media/poster/u1/${n}`;
const A = up("a.jpg"), B = up("b.jpg"), C = up("c.jpg"), PDF = up("plan.pdf");
const card = () => ({
  username: "shop", avatarUrl: A, coverUrl: C, name: "Shop",
  botFiles: [{ label: "Brochure", url: PDF, kind: "pdf" }, { label: "Demo", url: "https://youtu.be/x", kind: "link" }],
  links: [{ type: "call", value: "9000000000" }],
  site: { logoUrl: B, hero: { slides: [{ headline: "One", imageUrl: A }, { headline: "Two", imageUrl: C }] }, pics: { "hero.inset": A } },
  pages: [{ slug: "home", blocks: [
    { id: "g", kind: "gallery", title: "Photos", images: [{ url: A, label: "" }, { url: B, label: "Shop front" }, { url: C, label: "" }, { url: "https://i.ytimg.com/vi/y/hqdefault.jpg", label: "Tour", video: "https://youtu.be/y" }] },
    { id: "p", kind: "product", items: [{ name: "Saree", imageUrl: A, images: [A, B, C], variants: [{ name: "Red", photo: 0 }, { name: "Blue", photo: 2 }, { name: "Any" }] }, { name: "Kurta", imageUrl: B }] },
    { id: "d", kind: "pdf", title: "Price list", fileLabel: "Prices", fileUrl: PDF },
    { id: "v", kind: "video", title: "Our film", url: B, caption: "" },
  ] }],
});

test("the uploaded files of a card, each once; nothing of another host", () => {
  assert.deepEqual(uploadsIn(card(), HOST).sort(), [A, B, C, PDF].sort());
  assert.deepEqual(uploadsIn({ a: "https://evil.example/storage/v1/object/public/media/x.jpg", b: `https://${HOST}.evil.example/storage/v1/object/public/media/x.jpg`, c: `see ${A}` }, HOST), []);
  assert.deepEqual(uploadsIn(card(), ""), []);
  assert.deepEqual(uploadsIn([`${A}?t=1`, A], HOST), [A]);
  assert.equal(uploadsIn(Array.from({ length: 900 }, (_, i) => up(`${i}.jpg`)), HOST).length, 400);
});

test("nothing gone: the very same card", () => {
  const c = card();
  assert.equal(withoutGone(c, new Set()), c);
  assert.equal(withoutGone(c, new Set([up("other.jpg")])), c);
  assert.equal(withoutGone(null, new Set([A])), null);
});

test("a gone photo leaves the gallery and the products, a single one becomes empty; the card itself is not changed", () => {
  const c = card(), before = JSON.stringify(c), out = withoutGone(c, new Set([A]));
  assert.equal(JSON.stringify(c), before);
  assert.equal(out.avatarUrl, "");
  assert.equal(out.coverUrl, C);
  assert.deepEqual(out.site.hero.slides.map((s) => s.imageUrl), ["", C]);
  assert.equal(out.site.pics["hero.inset"], "");
  const [g, p] = out.pages[0].blocks;
  assert.deepEqual(g.images.map((x) => x.label), ["Shop front", "", "Tour"]);
  assert.deepEqual(p.items[0], { name: "Saree", imageUrl: B, images: [B, C], variants: [{ name: "Red" }, { name: "Blue", photo: 1 }, { name: "Any" }] });
  // What names no gone file is the same object as before.
  assert.equal(p.items[1], c.pages[0].blocks[1].items[1]);
  assert.equal(out.pages[0].blocks[2], c.pages[0].blocks[2]);
  assert.equal(out.links, c.links);
});

test("a gone PDF or film takes its section and the assistant's file along", () => {
  const out = withoutGone(card(), new Set([PDF, B]));
  assert.deepEqual(out.pages[0].blocks.map((b) => b.id), ["g", "p"]);
  assert.deepEqual(out.botFiles.map((f) => f.label), ["Demo"]);
  assert.equal(out.site.logoUrl, "");
  assert.equal(out.pages[0].blocks[1].items[1].imageUrl, "");
});

test("every photo of a product gone: none is left, no colour points at one", () => {
  const out = withoutGone(card(), new Set([A, B, C]));
  assert.deepEqual(out.pages[0].blocks[1].items[0], { name: "Saree", imageUrl: "", images: [], variants: [{ name: "Red" }, { name: "Blue" }, { name: "Any" }] });
});

const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };

test("asked in the background: the first look shows all, the next leaves out what is gone", async () => {
  const calls = [];
  let at = 1_000_000, state = { [A]: "gone", [B]: "there", [C]: "unknown", [PDF]: "gone" };
  const filter = goneFilter(HOST, { ask: async (u) => { calls.push(u); return state[u]; }, now: () => at });
  const c = card();
  assert.equal(filter(c), c);
  await settle();
  assert.deepEqual([...calls].sort(), [A, B, C, PDF].sort());
  assert.deepEqual(filter(c).pages[0].blocks[0].images.map((x) => x.url), [B, C, c.pages[0].blocks[0].images[3].url]);
  assert.deepEqual(filter(c).botFiles.map((f) => f.label), ["Demo"]);
  await settle();
  assert.equal(calls.length, 4);                                    // known: not asked again
  at += 6 * 60_000; filter(c); await settle();
  assert.deepEqual(calls.slice(4), [C]);                            // no answer: after five minutes
  at += 5 * 60_000; calls.length = 0; state = { [A]: "there", [B]: "there", [C]: "there", [PDF]: "unknown" };
  assert.equal(filter(c).avatarUrl, "");                            // still gone until the answer is there
  await settle();
  assert.deepEqual([...calls].sort(), [A, C, PDF].sort());
  assert.equal(filter(c).avatarUrl, A);                             // put back: shown again
  assert.deepEqual(filter(c).botFiles.map((f) => f.label), ["Demo"]); // no answer changes nothing that was known
  at += 25 * 60 * 60_000; calls.length = 0; filter(c); await settle();
  assert.equal(calls.length, 4);                                    // a file that is there: once a day
});

test("a failed question is no answer; at most three at once, the memory stays small", async () => {
  let open = 0, most = 0;
  const filter = goneFilter(HOST, { ask: async () => { open++; most = Math.max(most, open); await new Promise((r) => setTimeout(r, 1)); open--; throw new Error("net"); }, remember: 5 });
  const list = Array.from({ length: 30 }, (_, i) => up(`${i}.jpg`));
  assert.equal(filter(list), list);
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(filter(list), list);
  assert.equal(most, 3);
});

test("the storage's answers", async () => {
  const answers = {
    "/there": [206, "x"], "/whole": [200, "x".repeat(5000)], "/busy": [503, "not_found"], "/refused": [400, "bad range"],
    "/gone": [400, '{"statusCode":"404","error":"not_found","message":"Object not found","code":"NoSuchKey"}'], "/gone404": [404, '{"error":"not_found"}'],
  };
  const seen = [];
  const server = createServer((q, r) => { seen.push(q.headers.range); if (q.url === "/slow") return; const [code, body] = answers[q.url]; r.writeHead(code); r.end(body); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const at = `http://127.0.0.1:${server.address().port}`;
  const got = {};
  for (const p of [...Object.keys(answers), "/slow"]) got[p] = await fileState(at + p, 300);
  assert.deepEqual(got, { "/there": "there", "/whole": "there", "/busy": "unknown", "/refused": "unknown", "/gone": "gone", "/gone404": "gone", "/slow": "unknown" });
  assert.equal(await fileState("http://127.0.0.1:9/nobody", 300), "unknown");
  assert.ok(seen.every((x) => x === "bytes=0-0"));
  server.closeAllConnections(); server.close();
});
