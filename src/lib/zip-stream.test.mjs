// The ZIP that is written while it is sent (lib/zip-stream.ts): read back by its own list, as a computer does.
// Run: node --test src/lib/zip-stream.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { crc32 as check, inflateRawSync } from "node:zlib";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } }), Z = await jiti.import("./zip-stream.ts");
const all = async (s) => Buffer.from(await new Response(s).arrayBuffer());
function read(buf) {
  const end = buf.length - 22; assert.equal(buf.readUInt32LE(end), 0x06054b50); const n = buf.readUInt16LE(end + 10); let at = buf.readUInt32LE(end + 16); assert.equal(at + buf.readUInt32LE(end + 12), end, "the list ends where the end stands"); const out = [];
  for (let i = 0; i < n; i++) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50); const way = buf.readUInt16LE(at + 10), crc = buf.readUInt32LE(at + 16), size = buf.readUInt32LE(at + 20), full = buf.readUInt32LE(at + 24), len = buf.readUInt16LE(at + 28), pos = buf.readUInt32LE(at + 42), name = buf.subarray(at + 46, at + 46 + len).toString("utf8");
    assert.equal(buf.readUInt32LE(pos), 0x04034b50); assert.deepEqual(buf.subarray(pos + 6, pos + 30), buf.subarray(at + 8, at + 32), "both headers say the same"); const from = pos + 30 + buf.readUInt16LE(pos + 26), raw = buf.subarray(from, from + size), data = way ? inflateRawSync(raw) : raw;
    assert.equal(data.length, full); assert.equal(check(data), crc, name); out.push({ name, way, data, date: buf.readUInt16LE(at + 14), time: buf.readUInt16LE(at + 12) }); at += 46 + len;
  }
  return out;
}

test("every file comes out as it went in, words packed, photos as they are", async () => {
  const photo = Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 7919) % 251)), files = [{ name: "READ ME.txt", data: "नमस्ते ".repeat(500) }, { name: "9 Papers/बिल 12.jpg", data: photo, plain: true }, { name: "empty.txt", data: "" }, { name: "part.bin", data: new Uint8Array(photo.buffer, photo.byteOffset + 10, 20) }];
  const got = read(await all(Z.zipStream((async function* () { yield* files; })(), new Date("2026-12-28T20:00:00Z")))); assert.deepEqual(got.map((f) => f.name), files.map((f) => f.name)); assert.equal(got[0].data.toString("utf8"), files[0].data); assert.deepEqual([got[0].way, got[1].way], [8, 0]); assert.deepEqual(got[1].data, photo); assert.equal(got[2].data.length, 0); assert.deepEqual(got[3].data, photo.subarray(10, 30));
  // 20:00 in London is 01:30 of the next day in India.
  assert.deepEqual([(got[0].date >> 9) + 1980, (got[0].date >> 5) & 15, got[0].date & 31, got[0].time >> 11, (got[0].time >> 5) & 63], [2026, 12, 29, 1, 30]); assert.equal(read(await all(Z.zipStream([]))).length, 0, "nothing in it is a file too");
});

test("names every computer takes, and none twice", async () => {
  const name = Z.nameKeeper(); assert.deepEqual(["a/b.pdf", "A/B.pdf", "a/b.pdf", "x: y?.jpg", "dots...", "../../etc/passwd", "a/.hidden", "no end", "no end"].map(name), ["a/b.pdf", "A/B (2).pdf", "a/b (3).pdf", "x y .jpg", "dots", "file/file/etc/passwd", "a/.hidden", "no end", "no end (2)"]); assert.ok(name("x".repeat(400)).length <= 110);
});

test("what no longer fits is left out, and a reader who leaves stops the work", async () => {
  const big = (n) => ({ name: `${n}.bin`, data: Buffer.alloc(1000, n), plain: true }); assert.deepEqual(read(await all(Z.zipStream([big(1), big(2), { name: "small", data: "x" }], new Date(), 1500))).map((f) => f.name), ["1.bin", "small"]);
  let made = 0, closed = false; const s = Z.zipStream((async function* () { try { for (;;) { made++; yield big(made % 200); } } finally { closed = true; } })()).getReader(); await s.read(); await s.cancel(); assert.ok(closed); assert.ok(made < 5, "one file at a time");
  await assert.rejects(all(Z.zipStream((async function* () { yield big(1); throw new Error("TEST"); })())));
});
