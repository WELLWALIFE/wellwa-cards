// A ZIP that is written while it is sent: one file at a time is in memory, so a year with a thousand photos does not fill the server.
// Same format as lib/sheet-write.ts (sizes stand before every file, no ZIP64), so the whole must stay under 4 GB and 65,000 files; what no
// longer fits is left out (the caller says so in a list of its own). Server only (node:zlib). Tested in zip-stream.test.mjs.
import { deflateRawSync } from "node:zlib";
import { crc32, type ZipFile } from "@/lib/sheet-write";

export const ZIP_MOST = 3_500_000_000;
/** Names of files that every computer takes, none twice, folders kept. */
export function nameKeeper() {
  const seen = new Set<string>(); return (name: string) => {
    const clean = name.normalize("NFC").split("/").map((p) => p.replace(/[\x00-\x1f<>:"\\|?*]+/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 110) || "file").join("/"), dot = clean.lastIndexOf("."), cut = dot > clean.lastIndexOf("/") + 1 ? dot : clean.length; let n = clean;
    for (let k = 2; seen.has(n.toLowerCase()); k++) n = `${clean.slice(0, cut)} (${k})${clean.slice(cut)}`; seen.add(n.toLowerCase()); return n;
  };
}
export function zipStream(files: AsyncIterable<ZipFile> | Iterable<ZipFile>, at = new Date(), most = ZIP_MOST): ReadableStream<Uint8Array> {
  const it = (files as AsyncIterable<ZipFile>)[Symbol.asyncIterator]?.() ?? (files as Iterable<ZipFile>)[Symbol.iterator](), dir: Buffer[] = [], name = nameKeeper(); let pos = 0, n = 0;
  // The time as India reads it, wherever the server stands.
  const t = new Date(at.getTime() + 330 * 60_000), time = (t.getUTCHours() << 11) | (t.getUTCMinutes() << 5) | (t.getUTCSeconds() >> 1), day = ((Math.max(1980, t.getUTCFullYear()) - 1980) << 9) | ((t.getUTCMonth() + 1) << 5) | t.getUTCDate();
  return new ReadableStream<Uint8Array>({
    async pull(c) {
      try {
        for (;;) {
          const r = await it.next();
          if (r.done) { const all = Buffer.concat(dir), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(n, 8); end.writeUInt16LE(n, 10); end.writeUInt32LE(all.length, 12); end.writeUInt32LE(pos, 16); c.enqueue(new Uint8Array(all)); c.enqueue(new Uint8Array(end)); c.close(); return; }
          const f = r.value, raw = typeof f.data === "string" ? Buffer.from(f.data, "utf8") : Buffer.from(f.data.buffer, f.data.byteOffset, f.data.byteLength); if (n >= 65_000 || pos + raw.length > most) continue;
          const file = Buffer.from(name(f.name), "utf8"), small = f.plain ? null : deflateRawSync(raw), way = small && small.length < raw.length ? 8 : 0, body = way ? (small as Buffer) : raw, h = Buffer.alloc(30);
          h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(way, 8); h.writeUInt16LE(time, 10); h.writeUInt16LE(day, 12); h.writeUInt32LE(crc32(raw), 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(file.length, 26);
          const d = Buffer.alloc(46); d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(20, 4); d.writeUInt16LE(20, 6); h.copy(d, 8, 6, 30); d.writeUInt32LE(pos, 42); dir.push(d, file); pos += h.length + file.length + body.length; n++;
          c.enqueue(new Uint8Array(Buffer.concat([h, file]))); c.enqueue(new Uint8Array(body)); return;
        }
      } catch (e) { console.error("[zip]", e); c.error(e); }
    },
    async cancel() { await (it as AsyncIterator<ZipFile>).return?.(); },
  });
}
