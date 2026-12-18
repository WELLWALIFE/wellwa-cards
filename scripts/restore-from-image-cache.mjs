// One-off rescue (18 Dec 2026): until today scripts/cleanup-30d.mjs deleted EVERY object in the "media" bucket older than
// 30 days — card logos, website photos, products. The files are gone from Supabase, but the site's image optimiser still
// holds resized copies in .next/cache/images. This script finds every media file the database still points at that no
// longer exists, asks the local optimiser for the biggest cached copy, keeps a copy on disk, and uploads it back under the
// SAME key (never overwrites: only keys that are missing). Run on the server from the app folder:
//     node scripts/restore-from-image-cache.mjs            (dry run: what is missing, what can be recovered)
//     node scripts/restore-from-image-cache.mjs --apply    (also saves to ./restore-backup and uploads)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const APP = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const env = { ...process.env };
try { for (const l of fs.readFileSync(path.join(APP, ".env.local"), "utf8").split("\n")) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !(m[1] in process.env)) env[m[1]] = m[2].replace(/^"|"$/g, ""); } } catch { /* env from the process */ }
const SUPA = env.NEXT_PUBLIC_SUPABASE_URL, KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPA || !KEY) { console.log("no Supabase env"); process.exit(1); }
const APPLY = process.argv.includes("--apply");
const LOCAL = env.RESTORE_LOCAL || "http://127.0.0.1:3001";
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const sharp = createRequire(path.join(APP, "package.json"))("sharp");
const TABLES = ["cards", "poster_products", "poster_profiles", "card_versions"];
const PUB = `${SUPA}/storage/v1/object/public/media/`;
const RE = /storage\/v1\/object\/public\/media\/([A-Za-z0-9][A-Za-z0-9._\/-]*\.(?:jpe?g|png|webp|gif))/gi;

const keys = new Set();
for (const t of TABLES) {
  for (let from = 0; ; from += 500) {
    const r = await fetch(`${SUPA}/rest/v1/${t}?select=*`, { headers: { ...H, Range: `${from}-${from + 499}` } });
    if (!r.ok) { console.log(`[restore] ${t}: ${r.status}`); break; }
    const rows = await r.json();
    for (const row of rows) for (const m of JSON.stringify(row).matchAll(RE)) keys.add(m[1]);
    if (rows.length < 500) break;
  }
}
console.log(`[restore] media keys referenced: ${keys.size}`);

const missing = [];
for (const k of keys) {
  const r = await fetch(PUB + k, { method: "HEAD" });
  if (r.status === 400 || r.status === 404) missing.push(k);
}
console.log(`[restore] missing in storage: ${missing.length}`);

// Next's default sizes, biggest first; browsers ask with webp in Accept and q=75 (no quality= anywhere in src).
const WIDTHS = [3840, 2048, 1920, 1200, 1080, 828, 750, 640, 384, 256, 128, 96, 64, 48, 32, 16];
async function fromCache(k) {
  const url = encodeURIComponent(PUB + k);
  for (const w of WIDTHS) {
    const r = await fetch(`${LOCAL}/_next/image?url=${url}&w=${w}&q=75`, { headers: { Accept: "image/avif,image/webp,image/apng,*/*" }, signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (r && r.ok) return { buf: Buffer.from(await r.arrayBuffer()), w, q: 75 };
  }
  return null;
}

const BACK = path.join(APP, "restore-backup");
let ok = 0, none = 0, done = 0;
const lost = [];
const queue = [...missing];
async function worker() { for (let k = queue.shift(); k; k = queue.shift()) { await one(k); if (++done % 25 === 0) console.log(`[restore] ${done}/${missing.length} checked, ${ok} ok`); } }
await Promise.all(Array.from({ length: 8 }, worker));
console.log(`[restore] ${APPLY ? "restored" : "recoverable"}: ${ok}, not in cache: ${none}`);
if (lost.length) console.log(`[restore] not recoverable:\n${lost.join("\n")}`);

async function one(k) {
  const got = await fromCache(k);
  if (!got) { none++; lost.push(k); return; }
  const ext = path.extname(k).toLowerCase();
  const img = sharp(got.buf);
  const out = ext === ".png" ? await img.png().toBuffer() : ext === ".webp" ? await img.webp({ quality: 90 }).toBuffer() : await img.jpeg({ quality: 90 }).toBuffer();
  const type = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/jpeg";
  console.log(`[restore] ${APPLY ? "restoring" : "can restore"} ${k} (cached w=${got.w} q=${got.q}, ${out.length} bytes)`);
  if (APPLY) {
    const f = path.join(BACK, k); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, out);
    const up = await fetch(`${SUPA}/storage/v1/object/media/${k}`, { method: "POST", headers: { ...H, "Content-Type": type, "x-upsert": "false", "Cache-Control": "max-age=3600" }, body: out });
    if (!up.ok) { console.log(`[restore]   upload failed ${up.status} ${await up.text().catch(() => "")}`); return; }
  }
  ok++;
}
