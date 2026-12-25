// POST multipart { file, kind: photo|logo|product|wide|doc|video } → resized image in the media bucket
//   photo   → 600×600 face crop (JPEG)
//   logo    → up to 600×300 (PNG, keeps transparency)
//   product → up to 1400×1400 (PNG)
//   wide    → a shop / work photo, up to 1600×1600, never cropped (JPEG)
//   video   → the owner's own MP4 / MOV (up to 60 MB), stored as it is — for a Facebook / Instagram post or an ad
//   video_thumb (+ video=<stamp>) → one frame of that video as video-<stamp>.jpg, so the list below can pair them
// GET ?kind=video → the owner's uploaded videos, newest first: { videos: [{ url, thumbUrl, name, at }] }
import { NextResponse } from "next/server";
import sharp from "sharp";
import type { Sharp } from "sharp";
import { userFromRequest } from "@/lib/poster-server";
import { serviceHeaders, SUPA_URL } from "@/lib/admin-guard";

type Kind = "photo" | "logo" | "product" | "wide" | "banner" | "doc" | "video" | "video_thumb";
const KINDS: readonly Kind[] = ["photo", "logo", "product", "wide", "banner", "doc", "video", "video_thumb"];

/** A logo with empty margins (a 150×150 square with the name small in the middle) looks tiny in the header whatever size is
 *  picked (editor test, 20 Dec 2026): the plain edge around it is cut off, a thin margin kept. Anything odd = the logo as sent. */
async function logoTrim(src: Buffer): Promise<Buffer> {
  try {
    const turned = await sharp(src).rotate().png().toBuffer();
    const meta = await sharp(turned).metadata();
    const { data, info } = await sharp(turned).trim({ threshold: 18 }).png().toBuffer({ resolveWithObject: true });
    const W = meta.width ?? 0, H = meta.height ?? 0;
    if (!W || !H || info.width < 24 || info.height < 12) return turned;          // nearly nothing left: a plain picture
    if (info.width * info.height > W * H * 0.85) return turned;                   // hardly any margin: leave it
    const pad = Math.round(Math.max(info.width, info.height) * 0.04);
    return await sharp(data).extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  } catch { return src; }
}
const VIDEO_MAX = 60 * 1024 * 1024;

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const asked = form?.get("kind");
  const kind: Kind = KINDS.includes(asked as Kind) ? (asked as Kind) : "photo";
  if (!(file instanceof Blob)) return NextResponse.json({ error: "No file." }, { status: 400 });
  // video → "apni video" (owner, 21 Oct 2026): MP4 / MOV kept as it is; Facebook, Instagram and the ad creative fetch it by URL.
  if (kind === "video_thumb") {
    const stamp = String(form?.get("video") ?? "").replace(/\D/g, "").slice(0, 16);
    if (!stamp) return NextResponse.json({ error: "video stamp required" }, { status: 400 });
    let out: Buffer;
    try { out = await sharp(Buffer.from(await file.arrayBuffer())).rotate().resize({ width: 1080, height: 1080, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 84, mozjpeg: true }).toBuffer(); }
    catch { return NextResponse.json({ error: "That file is not an image." }, { status: 400 }); }
    const key = `poster/${me.id}/video-${stamp}.jpg`;
    const r = await fetch(`${SUPA_URL}/storage/v1/object/media/${key}`, { method: "POST", headers: { ...serviceHeaders(), "Content-Type": "image/jpeg", "x-upsert": "true" }, body: new Uint8Array(out) });
    if (!r.ok) return NextResponse.json({ error: "Upload failed.", detail: (await r.text()).slice(0, 200) }, { status: 500 });
    return NextResponse.json({ url: `${SUPA_URL}/storage/v1/object/public/media/${key}` });
  }
  if (kind === "video") {
    if (file.size > VIDEO_MAX) return NextResponse.json({ error: "Video too large (max 60 MB)." }, { status: 400 });
    const src = Buffer.from(await file.arrayBuffer());
    const isMp4 = src.length > 12 && src.subarray(4, 8).toString() === "ftyp"; // MP4 / MOV / M4V all start with an ftyp box
    if (!isMp4) return NextResponse.json({ error: "Only MP4 or MOV videos work here." }, { status: 400 });
    const mov = /\.mov$/i.test(String((file as File).name ?? "")) || file.type === "video/quicktime";
    const key = `poster/${me.id}/video-${Date.now()}.${mov ? "mov" : "mp4"}`;
    const r = await fetch(`${SUPA_URL}/storage/v1/object/media/${key}`, { method: "POST", headers: { ...serviceHeaders(), "Content-Type": mov ? "video/quicktime" : "video/mp4", "x-upsert": "true" }, body: new Uint8Array(src) });
    if (!r.ok) return NextResponse.json({ error: "Upload failed.", detail: (await r.text()).slice(0, 200) }, { status: 500 });
    return NextResponse.json({ url: `${SUPA_URL}/storage/v1/object/public/media/${key}` });
  }
  if (file.size > 12 * 1024 * 1024) return NextResponse.json({ error: "Image too large (max 12 MB)." }, { status: 400 });
  // doc → a PDF the bot can send as a WhatsApp document (brochure, price list), stored as it is.
  if (kind === "doc") {
    const src = Buffer.from(await file.arrayBuffer());
    if (src.subarray(0, 5).toString() !== "%PDF-") return NextResponse.json({ error: "Only PDF files here." }, { status: 400 });
    const name = (form?.get("name") ? String(form.get("name")) : "document").replace(/[^a-z0-9._-]+/gi, "-").replace(/-+/g, "-").slice(0, 60).replace(/\.pdf$/i, "");
    const key = `poster/${me.id}/doc-${Date.now()}-${name || "document"}.pdf`;
    const r = await fetch(`${SUPA_URL}/storage/v1/object/media/${key}`, { method: "POST", headers: { ...serviceHeaders(), "Content-Type": "application/pdf", "x-upsert": "true" }, body: new Uint8Array(src) });
    if (!r.ok) return NextResponse.json({ error: "Upload failed.", detail: (await r.text()).slice(0, 200) }, { status: 500 });
    return NextResponse.json({ url: `${SUPA_URL}/storage/v1/object/public/media/${key}` });
  }
  let out: Buffer;
  try {
    const src = Buffer.from(await file.arrayBuffer());
    // A phone photo made presentable (owner's call, 3 Oct 2026: "phone ki photo bhi professional lage"): levels
    // evened out, a touch more life, a little sharpness. Gentle on purpose — a face must stay a face. Logos are
    // left exactly as drawn.
    const polish = (img: Sharp) => img.normalise({ lower: 1, upper: 99 }).modulate({ brightness: 1.02, saturation: 1.06 }).sharpen({ sigma: 0.8, m1: 0.5, m2: 1.2 });
    out = kind === "product"
      ? await polish(sharp(src).rotate().resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true })).png().toBuffer()
      : kind === "logo"
      ? await sharp(await logoTrim(src)).resize({ width: 600, height: 300, fit: "inside", withoutEnlargement: true }).png().toBuffer()
      // A banner picture that may be see-through (a PNG / WebP cut-out or a logo): kept wide, as PNG, exactly as drawn.
      : kind === "banner"
      ? await sharp(src).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).png().toBuffer()
      : kind === "wide"
      ? await polish(sharp(src).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" })).jpeg({ quality: 84, mozjpeg: true }).toBuffer()
      : await polish(sharp(src).rotate().resize(600, 600, { fit: "cover", position: "attention" }).flatten({ background: "#ffffff" })).jpeg({ quality: 88 }).toBuffer();
  } catch { return NextResponse.json({ error: "That file is not an image." }, { status: 400 }); }
  const jpeg = kind === "photo" || kind === "wide";
  const key = `poster/${me.id}/${kind}-${Date.now()}.${jpeg ? "jpg" : "png"}`;
  const r = await fetch(`${SUPA_URL}/storage/v1/object/media/${key}`, {
    method: "POST", headers: { ...serviceHeaders(), "Content-Type": jpeg ? "image/jpeg" : "image/png", "x-upsert": "true" }, body: new Uint8Array(out),
  });
  if (!r.ok) return NextResponse.json({ error: "Upload failed.", detail: (await r.text()).slice(0, 200) }, { status: 500 });
  return NextResponse.json({ url: `${SUPA_URL}/storage/v1/object/public/media/${key}` });
}

/** The owner's own uploaded videos (newest first), each with its cover frame when one was saved. */
export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (new URL(request.url).searchParams.get("kind") !== "video") return NextResponse.json({ error: "kind=video" }, { status: 400 });
  const r = await fetch(`${SUPA_URL}/storage/v1/object/list/media`, {
    method: "POST", headers: { ...serviceHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ prefix: `poster/${me.id}/`, limit: 500, offset: 0, sortBy: { column: "name", order: "desc" } }), cache: "no-store",
  });
  const items = (r.ok ? await r.json().catch(() => []) : []) as { name: string; created_at?: string }[];
  const pub = (name: string) => `${SUPA_URL}/storage/v1/object/public/media/poster/${me.id}/${name}`;
  const thumbs = new Set(items.map((x) => x.name).filter((n) => /^video-\d+\.jpg$/.test(n)));
  const videos = items.filter((x) => /^video-\d+\.(mp4|mov)$/i.test(x.name)).slice(0, 24).map((x) => {
    const stamp = x.name.replace(/^video-(\d+)\..*$/, "$1");
    return { url: pub(x.name), thumbUrl: thumbs.has(`video-${stamp}.jpg`) ? pub(`video-${stamp}.jpg`) : null, name: x.name, at: new Date(Number(stamp)).toISOString() };
  });
  return NextResponse.json({ videos });
}
