// The brand jingle of the signed-in shop (a paid step: JINGLE_CREDITS, said before).
//   GET  (bearer) [?write=1] → { credits, have, brand, lines, voices, music, jingles: [{ url, at, id }] }
//                                lines = the AI's two lines (write=1, cheap text) else the built-in two.
//   POST (bearer) { lines: [a, b], voice, music } → charge → ffmpeg here (bridge/jingle-job.mjs, 60 s) → the mp3 in the media bucket
//        → { url, seconds, id, cost }; no ffmpeg on this machine → a queued media_jobs row → { waiting: true, id }.
//        Any failure gives the credits back (lib/jingle-server.ts).
import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { geminiComplete } from "@/lib/gemini";
import { musicList } from "@/lib/media/music";
import { JINGLE_CREDITS, JINGLE_PREFIX, JINGLE_VOICES, JINGLE_VOICE_KEYS, MUSIC_KEY, cleanJingleText, fallbackJingle, jinglePrompt, parseJingle } from "@/lib/jingle";
import { makeJingle, type JingleOrder } from "@/lib/jingle-server";
import { listMedia, mediaUrl, myCredits, shopBrand, uploadMedia, type ShopBrand } from "@/lib/shop-brand-server";

type JingleMod = {
  findFfmpeg: () => Promise<string>;
  renderJingle: (o: { lines: string[]; voice: string; lang: string; music: string }, deps: { ffmpeg: string; geminiKey: string }) => Promise<{ file: string; seconds: number; by: string; dir: string }>;
};
let mod: Promise<JingleMod> | null = null;
/** bridge/jingle-job.mjs, loaded once; webpack must not bundle it (same as posterEngine in lib/poster-server.ts). */
function jingleMod(): Promise<JingleMod> {
  if (!mod) mod = (new Function("f", "return import(f)") as (f: string) => Promise<JingleMod>)(`file://${path.join(process.cwd(), "bridge", "jingle-job.mjs")}`);
  return mod;
}

/** The shop's finished jingles, newest first (files jingle-<id>.mp3 of its folder). */
async function myJingles(uid: string) {
  const files = await listMedia(`poster/${uid}`, 200);
  return files.filter((f) => f.name.startsWith(JINGLE_PREFIX) && f.name.endsWith(".mp3")).slice(0, 12)
    .map((f) => ({ id: f.name.slice(JINGLE_PREFIX.length, -4), url: mediaUrl(`poster/${uid}/${f.name}`), at: f.created_at }));
}
async function aiLines(b: ShopBrand, uid: string): Promise<string[] | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key || rateLimited(`jingle-ai:${uid}`, 12, 24 * 3600_000)) return null;
  try {
    const { text, blocked } = await geminiComplete({ apiKey: key, contents: [{ role: "user", parts: [{ text: jinglePrompt({ name: b.name, category: b.categoryName || b.category, city: b.city, lang: b.lang, tagline: b.tagline, usps: b.usps }) }] }], maxOutputTokens: 300, temperature: 0.9, json: true, tag: "jingle", owner: uid });
    return blocked ? null : parseJingle(text);
  } catch { return null; }
}

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const brand = await shopBrand(me.token, me.id);
  if (!brand) return NextResponse.json({ error: "Make your business profile first (Logo and brand).", code: "no_profile" }, { status: 404 });
  const write = new URL(request.url).searchParams.get("write") === "1";
  const words = { name: brand.name, category: brand.categoryName || brand.category, city: brand.city, lang: brand.lang };
  const [have, jingles, lines] = await Promise.all([myCredits(me.token), myJingles(me.id), write ? aiLines(brand, me.id) : null]);
  return NextResponse.json({
    credits: JINGLE_CREDITS, have, brand: { name: brand.name, lang: brand.lang, category: brand.categoryName },
    lines: lines ?? fallbackJingle(words), aiWrote: !!lines,
    voices: JINGLE_VOICES, music: musicList().filter((m) => !/\(short/.test(m.name)), jingles,
  });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`jingle-make:${me.id}`, 6, 3600_000)) return NextResponse.json({ error: "Six jingles in an hour is the limit. Please wait a while." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as { lines?: unknown; voice?: unknown; music?: unknown };
  const lines = cleanJingleText(b.lines);
  if (!lines) return NextResponse.json({ error: "Write two short lines (up to 70 letters each)." }, { status: 400 });
  const brand = await shopBrand(me.token, me.id);
  if (!brand) return NextResponse.json({ error: "Make your business profile first (Logo and brand)." }, { status: 404 });
  const voice = JINGLE_VOICE_KEYS.includes(String(b.voice)) ? String(b.voice) : "el-anika";
  const music = MUSIC_KEY.test(String(b.music ?? "")) ? String(b.music ?? "") : "";
  const order: JingleOrder = { ownerId: me.id, lines, voice, lang: brand.lang, music, title: `${brand.name || "My"} jingle` };
  const key = process.env.GEMINI_API_KEY || "";
  const r = await makeJingle(order, {
    newId: () => crypto.randomUUID(),
    spend: async (uid, amount, ref) => { const s = await restAsService("rpc/spend_credits", { method: "POST", body: JSON.stringify({ p_user: uid, p_amount: amount, p_reason: "jingle", p_ref: ref }) }); return s.ok ? "" : /INSUFFICIENT_CREDITS/.test(s.text) ? "short" : s.text.slice(0, 200) || "spend failed"; },
    refund: async (uid, amount, ref) => { const g = await restAsService("rpc/grant_credits", { method: "POST", body: JSON.stringify({ p_user: uid, p_amount: amount, p_reason: "jingle-refund", p_ref: ref }) }); if (!g.ok) throw new Error(g.text.slice(0, 200)); },
    ffmpeg: async () => (await jingleMod()).findFfmpeg(),
    render: async (o, ffmpeg) => {
      const out = await (await jingleMod()).renderJingle({ lines: o.lines, voice: o.voice, lang: o.lang, music: o.music }, { ffmpeg, geminiKey: key });
      const bytes = fs.readFileSync(out.file);
      try { fs.rmSync(out.dir, { recursive: true, force: true }); } catch { /* temp */ }
      return { bytes, seconds: out.seconds, by: out.by };
    },
    upload: (k, bytes) => uploadMedia(k, bytes, "audio/mpeg"),
    insertJob: async (row) => { const i = await restAsService("media_jobs", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(row) }); return i.ok ? "" : i.text.slice(0, 300) || `insert ${i.status}`; },
  });
  if (!r.ok) return NextResponse.json({ error: r.error, cost: r.cost }, { status: r.status });
  return NextResponse.json(r);
}
