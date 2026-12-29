// Run: node --test src/lib/stickers.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname.replace(/\/$/, "") } });
const S = await jiti.import("./stickers.ts");
const Z = await jiti.import("./zip-store.ts");

test("a typed line splits into the words drawn and the emoji WhatsApp searches by", () => {
  assert.deepEqual(S.splitEmoji("Order ready ✅"), { text: "Order ready", emojis: ["✅"] });
  assert.deepEqual(S.splitEmoji("शुभ दीपावली 🪔🪔"), { text: "शुभ दीपावली", emojis: ["🪔"] });
  assert.deepEqual(S.splitEmoji("Thank you 🙏🏽 ❤️ 🎉 🔥"), { text: "Thank you", emojis: ["🙏🏽", "❤️", "🎉"] });
  assert.deepEqual(S.splitEmoji("🎉"), { text: "", emojis: ["🎉"] });
});

test("lines are cleaned: no empties, no repeats, 3 to 30, each cut to a sticker's width; the fallback fits the trade", () => {
  assert.deepEqual(S.cleanLines(["  Order ready ✅ ", "order READY ✅", "", "🎉", "Thank you 🙏"]), ["Order ready ✅", "Thank you 🙏"]);
  assert.equal(S.cleanLines("a\nb\nc").length, 3);
  assert.equal(S.cleanLines(Array.from({ length: 40 }, (_, i) => `line ${i}`)).length, S.MAX_LINES);
  assert.ok(S.cleanLines(["x".repeat(80)])[0].length <= S.MAX_LINE_CHARS + 4);
  const food = S.fallbackLines("Food"), none = S.fallbackLines("Nowhere");
  assert.equal(food.length, S.DEFAULT_LINES); assert.match(food[0], /special|गरमा|Order on the way/); assert.ok(none.length >= 8);
  assert.ok(S.fallbackLines("Retail").some((l) => /दीपावली/.test(l)), "a festival wish is in every pack");
  for (const l of [...food, ...none]) assert.ok(l.length <= S.MAX_LINE_CHARS, l);
});

test("the AI's answer is taken only as a usable list", () => {
  assert.deepEqual(S.parseAiLines('Here: ["Order ready ✅", "Thank you 🙏", "Open now 🟢"]'), ["Order ready ✅", "Thank you 🙏", "Open now 🟢"]);
  assert.equal(S.parseAiLines('["one"]'), null); assert.equal(S.parseAiLines("no list here"), null); assert.equal(S.parseAiLines("[broken"), null);
  assert.match(S.linesPrompt({ name: "Sharma Sweets", category: "Sweets", city: "Jaipur", lang: "hi" }), /Sharma Sweets.*Jaipur.*JSON array/s);
});

test("the sticker's picture: a dark enough colour, words in one or two rows, a size that fits, see-through outside the bubble", () => {
  assert.equal(S.stickerColour("#1d4ed8"), "#1d4ed8"); assert.equal(S.stickerColour("#ffff00"), "#8c8c00"); assert.equal(S.stickerColour(""), "#b45309"); assert.equal(S.stickerColour("red"), "#b45309");
  assert.deepEqual(S.wrapRows("Order ready"), ["Order ready"]); assert.deepEqual(S.wrapRows("Payment मिल गया"), ["Payment", "मिल गया"]); assert.deepEqual(S.wrapRows("Supercalifragilistic"), ["Supercalifragilistic"]);
  assert.ok(S.fontSize(["Hi"]) > S.fontSize(["A much longer line here"])); assert.ok(S.fontSize(["शुभ दीपावली"]) <= S.fontSize(["Diwali wish"]));
  // Never wider than the bubble: "Appointment" and "Thank you" ran out of both sides (owner, 30 Dec 2026).
  for (const row of ["Appointment", "Thank you", "Open now", "Order ready", "Supercalifragilistic"]) assert.ok(S.fontSize([row]) * row.length * 0.6 <= 336, row);
  assert.equal(S.footName("Wellwa Life India Private Limited"), "Wellwa Life India"); assert.equal(S.footName("Sharma Sweets Pvt. Ltd."), "Sharma Sweets"); assert.equal(S.footName("Limited"), "Limited");
  assert.ok(S.footName("A very long shop name that goes on and on and on").length <= 30);
  assert.match(S.stickerSvg("Hi", { colour: "#1d4ed8", name: "Wellwa Life India Private Limited", withLogo: false }), /y="412"[^>]*>Wellwa Life India</, "the name is inside the bubble, short");
  assert.ok(S.fallbackLines("Health", 10, "en").every((l) => !/[\u0900-\u097F]/.test(l)), "an English brand gets English lines");
  const svg = S.stickerSvg("Order ready", { colour: "#1d4ed8", name: "Sharma <Sweets> & Co", withLogo: true });
  assert.match(svg, /^<svg[^>]*width="512" height="512"/); assert.ok(!/<rect[^>]*width="512"/.test(svg), "no full square behind the bubble");
  assert.ok(svg.includes("Order ready") && svg.includes("Sharma &lt;Sweets&gt; &amp; Co") && svg.includes("#1d4ed8"));
});

test("contents.json is WhatsApp's shape and passes its checks; the checks catch what WhatsApp refuses", () => {
  const lines = ["Order ready ✅", "Thank you 🙏", "Open now", "शुभ दीपावली 🪔"];
  const c = S.packContents({ ownerId: "3f2a9b1c-aaaa-bbbb-cccc-000000000000", name: "Sharma Sweets", lines, version: 7 });
  assert.equal(c.android_play_store_link, S.PACK_PLAY_LINK);
  const p = c.sticker_packs[0];
  assert.equal(p.identifier, "shubhora-3f2a9b1caaaa"); assert.equal(p.name, "Sharma Sweets"); assert.equal(p.tray_image_file, "tray.png"); assert.equal(p.image_data_version, "7");
  assert.deepEqual(p.stickers.map((s) => s.image_file), ["sticker-01.webp", "sticker-02.webp", "sticker-03.webp", "sticker-04.webp"]);
  assert.deepEqual(p.stickers[2].emojis, ["💬"], "a line without an emoji still has one for the search");
  const sizes = { "sticker-01.webp": 20_000, "sticker-02.webp": 20_000, "sticker-03.webp": 20_000, "sticker-04.webp": 99_000, "tray.png": 4000 };
  assert.equal(S.packProblem(c, sizes), "");
  assert.match(S.packProblem(c, { ...sizes, "sticker-04.webp": 120_000 }), /over 100 KB/);
  assert.match(S.packProblem(c, { ...sizes, "tray.png": 60_000 }), /tray/);
  assert.match(S.packProblem(S.packContents({ ownerId: "u", name: "x", lines: ["a", "b"] })), /stickers: 2/);
  assert.match(S.packProblem({ ...c, sticker_packs: [{ ...p, stickers: [...p.stickers, { image_file: "sticker-01.webp", emojis: ["x"] }] }] }), /same file twice/);
  assert.match(S.packProblem({ ...c, sticker_packs: [{ ...p, identifier: "has space" }] }), /identifier/);
});

test("the zip is read back: every file, its size and CRC; a reader finds the end record", () => {
  const files = [{ name: "sticker-01.webp", data: new Uint8Array([1, 2, 3, 4, 5]) }, { name: "contents.json", data: Buffer.from('{"a":1}') }, { name: "शुभ.txt", data: Buffer.from("नमस्ते") }];
  const zip = Z.zipStore(files, new Date("2026-12-29T10:00:00Z"));
  assert.deepEqual(Z.zipList(zip).map((f) => [f.name, f.size]), [["sticker-01.webp", 5], ["contents.json", 7], ["शुभ.txt", Buffer.byteLength("नमस्ते")]]);
  assert.equal(Z.zipList(zip)[1].crc, Z.crc32(Buffer.from('{"a":1}')));
  assert.equal(Z.crc32(Buffer.from("123456789")).toString(16), "cbf43926", "the standard check value");
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50); assert.equal(zip.readUInt16LE(zip.length - 12), 3);
  assert.equal(Z.zipStore([]).length, 22);
});

test("the steps say how a shopkeeper adds the pack, in both languages", () => {
  assert.ok(S.ADD_STEPS.length >= 3); for (const s of S.ADD_STEPS) { assert.ok(s.hi.length > 10 && s.en.length > 10); }
});

// The pixels: sharp is in node_modules, so one real sticker is drawn (no network). Skipped only where sharp cannot load.
test("one real sticker: 512×512 WebP with a see-through corner, under 100 KB; the tray 96×96 PNG", async (t) => {
  let R, sharp;
  try { R = await jiti.import("./stickers-render.ts"); sharp = (await import("sharp")).default; } catch (e) { t.skip(`sharp not loadable here: ${e.message}`); return; }
  const look = { colour: "#1d4ed8", name: "Sharma Sweets", withLogo: false };
  const webp = await R.renderSticker("Order ready", look, null);
  const meta = await sharp(webp).metadata();
  assert.equal(meta.format, "webp"); assert.equal(meta.width, 512); assert.equal(meta.height, 512); assert.ok(meta.hasAlpha);
  assert.ok(webp.length <= S.STICKER_MAX_BYTES, `size ${webp.length}`);
  const { data, info } = await sharp(webp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(data[3], 0, "top-left pixel is transparent"); // outside the bubble
  const mid = ((256 * info.width) + 256) * 4; assert.ok(data[mid + 3] > 200, "the middle is painted");
  const logo = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#ff0000" } }).png().toBuffer();
  const withLogo = await R.renderSticker("शुभ दीपावली", { ...look, withLogo: true }, await R.logoBitmap(logo));
  assert.equal((await sharp(withLogo).metadata()).width, 512);
  const tray = await R.renderTray(look, null), tm = await sharp(tray).metadata();
  assert.equal(tm.format, "png"); assert.equal(tm.width, 96); assert.equal(tm.height, 96); assert.ok(tray.length <= S.TRAY_MAX_BYTES);
});
