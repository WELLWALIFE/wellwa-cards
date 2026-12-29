// WhatsApp sticker pack of the signed-in shop (free).
//   GET  (bearer) [?write=1] → { brand, lines, pack }  lines = the saved ones, else the AI's (write=1, cheap text), else the built-in;
//                                pack = { stickers: [{ url, line, emojis }], tray, zip, contents, at } when one was made.
//   POST (bearer) { lines, save?: true } → save=true keeps the lines only (half-made work); otherwise renders every sticker (sharp),
//        the tray and contents.json, zips them, writes all to poster/<uid>/stickers/ in the media bucket → { pack }.
// No AI picture and no credits: the shop's own logo, colours and words.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { geminiComplete } from "@/lib/gemini";
import { ADD_STEPS, CONTENTS_FILE, LINES_FILE, MIN_LINES, PACK_FILE, TRAY_FILE, cleanLines, fallbackLines, linesPrompt, packContents, packProblem, parseAiLines, splitEmoji, stickerColour, stickerFile } from "@/lib/stickers";
import { logoBitmap, renderSticker, renderTray } from "@/lib/stickers-render";
import { zipStore } from "@/lib/zip-store";
import { listMedia, mediaUrl, readOwnMedia, shopBrand, uploadMedia, type ShopBrand } from "@/lib/shop-brand-server";

const dir = (uid: string) => `poster/${uid}/stickers`;
type Pack = { stickers: { url: string; line: string; emojis: string[]; file: string }[]; tray: string; zip: string; contents: string; at: string };

async function readJson<T>(url: string): Promise<T | null> {
  const r = await fetch(`${url}?v=${Date.now()}`, { cache: "no-store" }).catch(() => null);
  return r?.ok ? ((await r.json().catch(() => null)) as T | null) : null;
}
/** The pack as it stands in the bucket (from its own contents.json), or null. */
async function readPack(uid: string): Promise<{ pack: Pack | null; lines: string[] | null }> {
  const files = await listMedia(dir(uid), 60);
  const has = (n: string) => files.find((f) => f.name === n);
  const saved = has(LINES_FILE) ? await readJson<{ lines?: string[] }>(mediaUrl(`${dir(uid)}/${LINES_FILE}`)) : null;
  const lines = saved?.lines ? cleanLines(saved.lines) : null;
  if (!has(CONTENTS_FILE) || !has(PACK_FILE)) return { pack: null, lines };
  const c = await readJson<{ sticker_packs?: { stickers?: { image_file: string; emojis: string[] }[] }[]; _lines?: string[] }>(mediaUrl(`${dir(uid)}/${CONTENTS_FILE}`));
  const st = c?.sticker_packs?.[0]?.stickers ?? [];
  if (!st.length) return { pack: null, lines };
  const at = has(CONTENTS_FILE)?.updated_at ?? "", v = `?v=${encodeURIComponent(at || "1")}`;
  const packLines = c?._lines ?? [];
  return { lines, pack: { stickers: st.map((s, i) => ({ url: mediaUrl(`${dir(uid)}/${s.image_file}`) + v, line: packLines[i] ?? "", emojis: s.emojis, file: s.image_file })), tray: mediaUrl(`${dir(uid)}/${TRAY_FILE}`) + v, zip: mediaUrl(`${dir(uid)}/${PACK_FILE}`) + v, contents: mediaUrl(`${dir(uid)}/${CONTENTS_FILE}`) + v, at } };
}

async function aiLines(b: ShopBrand, uid: string): Promise<string[] | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key || rateLimited(`stickers-ai:${uid}`, 12, 24 * 3600_000)) return null;
  try {
    const { text, blocked } = await geminiComplete({ apiKey: key, contents: [{ role: "user", parts: [{ text: linesPrompt({ name: b.name, category: b.categoryName || b.category, city: b.city, lang: b.lang }) }] }], maxOutputTokens: 600, temperature: 0.8, json: true, tag: "stickers", owner: uid });
    return blocked ? null : parseAiLines(text);
  } catch { return null; }
}

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const brand = await shopBrand(me.token, me.id);
  if (!brand) return NextResponse.json({ error: "Make your business profile first (Logo and brand).", code: "no_profile" }, { status: 404 });
  const { pack, lines: saved } = await readPack(me.id);
  const write = new URL(request.url).searchParams.get("write") === "1";
  const lines = (!write && saved) || (write ? await aiLines(brand, me.id) : null) || saved || fallbackLines(brand.group, undefined, brand.lang);
  return NextResponse.json({ brand: { name: brand.name, logo_url: brand.logo_url, colour: stickerColour(brand.accent), category: brand.categoryName }, lines, pack, steps: ADD_STEPS, aiWrote: write && !saved });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { lines?: unknown; save?: boolean };
  const lines = cleanLines(b.lines);
  if (lines.length < MIN_LINES) return NextResponse.json({ error: `Write at least ${MIN_LINES} lines.` }, { status: 400 });
  const brand = await shopBrand(me.token, me.id);
  if (!brand) return NextResponse.json({ error: "Make your business profile first (Logo and brand)." }, { status: 404 });
  const linesOk = await uploadMedia(`${dir(me.id)}/${LINES_FILE}`, Buffer.from(JSON.stringify({ lines, at: new Date().toISOString() })), "application/json", "no-cache");
  if (b.save) return linesOk ? NextResponse.json({ ok: true, lines }) : NextResponse.json({ error: "Could not save. Please try again." }, { status: 503 });
  if (rateLimited(`stickers-make:${me.id}`, 10, 3600_000)) return NextResponse.json({ error: "Too many packs in an hour. Please wait a while." }, { status: 429 });

  const colour = stickerColour(brand.accent);
  const logo = await logoBitmap(await readOwnMedia(brand.logo_url, me.id));
  const look = { colour, name: brand.name, withLogo: !!logo };
  const files: { name: string; data: Uint8Array; type: string }[] = [];
  try {
    for (let i = 0; i < lines.length; i++) files.push({ name: stickerFile(i), data: await renderSticker(splitEmoji(lines[i]).text, look, logo), type: "image/webp" });
    files.push({ name: TRAY_FILE, data: await renderTray(look, logo), type: "image/png" });
  } catch (e) {
    console.error("[stickers] render failed", me.id, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "The stickers could not be drawn. Please try again." }, { status: 500 });
  }
  const version = Math.floor(Date.now() / 1000) % 1_000_000;
  const contents = { ...packContents({ ownerId: me.id, name: brand.name, lines, version }), _lines: lines };
  const sizes = Object.fromEntries(files.map((f) => [f.name, f.data.length]));
  const bad = packProblem(contents, sizes);
  if (bad) { console.error("[stickers] pack refused:", bad); return NextResponse.json({ error: `The pack does not pass WhatsApp's check (${bad}).` }, { status: 500 }); }
  const contentsBytes = Buffer.from(JSON.stringify(contents, null, 2));
  const zip = zipStore([...files.map((f) => ({ name: f.name, data: f.data })), { name: CONTENTS_FILE, data: contentsBytes }]);
  // Every file to the bucket; a failed upload is said, never half-shown as a finished pack.
  const results = await Promise.all([
    ...files.map((f) => uploadMedia(`${dir(me.id)}/${f.name}`, f.data, f.type, "no-cache")),
    uploadMedia(`${dir(me.id)}/${PACK_FILE}`, zip, "application/zip", "no-cache"),
    uploadMedia(`${dir(me.id)}/${CONTENTS_FILE}`, contentsBytes, "application/json", "no-cache"),
  ]);
  if (results.some((u) => !u)) return NextResponse.json({ error: "The pack could not be saved. Please try again." }, { status: 503 });
  const { pack } = await readPack(me.id);
  return NextResponse.json({ ok: true, pack, lines });
}
