// "A post from my idea" (learned from Scalio's Post Maker, 19 Dec 2026): the owner writes one line ("weekend offer, new stock"),
// the AI writes the poster's words and caption, and the AI editorial poster is drawn with the business's own strip (logo, name,
// phone) — the same engine as the daily poster. Saved to storage poster/<uid>/idea-*.jpg, so "All my work" lists it.
// POST { profile, idea, photo? } → { url, caption, hashtags, credits, charged }
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { isOwnMedia } from "@/lib/card-inputs";
import { geminiComplete } from "@/lib/gemini";
import { langName } from "@/lib/content-plan";
import { userFromRequest, ownProfile, posterQuota, posterEngine, restAsService, remakeToken, istDate } from "@/lib/poster-server";
import { GET as todayGET } from "../today/route";

const IDEA_PRICE = 2;
const SUPA_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const clip = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");

async function balance(userId: string): Promise<number> {
  const r = await restAsService<{ balance: number }[]>(`user_credits?user_id=eq.${userId}&select=balance`).catch(() => null);
  return Number(r?.data?.[0]?.balance ?? 0);
}

/** The idea → the poster's words and the caption, in the business's language. */
async function writeWords(idea: string, p: { name: string; category?: string | null; city?: string | null; lang?: string | null }) {
  const lang = langName(p.lang || "hi");
  const { text } = await geminiComplete({
    apiKey: process.env.GEMINI_API_KEY ?? "", json: true, temperature: 0.6, tag: "idea-post",
    contents: [{ role: "user", parts: [{ text: [
      `A small business in India: "${p.name}"${p.category ? `, ${p.category}` : ""}${p.city ? `, ${p.city}` : ""}. The owner wants one social-media poster about: "${idea}".`,
      `Write in ${lang}. Answer JSON only: {"title":"","sub":"","custom":"","caption":"","hashtags":[]}`,
      "title: the poster's big headline, at most 30 characters, no emoji, no business name. sub: one short line under it, at most 40 characters.",
      "custom: ONLY if the idea has an offer, discount or price, that offer in at most 40 characters exactly as the owner said it (never invent a number); otherwise \"\".",
      "caption: 2–3 short warm lines for Instagram / Facebook / WhatsApp, at most 2 emoji, no phone number, no link, no hashtags. hashtags: 5, without spaces.",
    ].join("\n") }] }],
  });
  const o = JSON.parse(text.replace(/^```(json)?|```$/g, "").trim() || "{}") as Record<string, unknown>;
  const tags = (Array.isArray(o.hashtags) ? o.hashtags : []).map((t) => `#${String(t).replace(/^#/, "").replace(/\s+/g, "")}`).filter((t) => t.length > 1).slice(0, 6);
  return { title: clip(o.title, 34) || clip(idea, 34), sub: clip(o.sub, 44), custom: clip(o.custom, 50), caption: String(o.caption ?? "").trim().slice(0, 600), hashtags: tags };
}

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  return NextResponse.json({ price: IDEA_PRICE, credits: await balance(me.id) });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const idea = clip(b.idea, 300);
  if (idea.length < 3) return NextResponse.json({ error: "Write your idea in a few words." }, { status: 400 });
  const prof = await ownProfile(me.token, String(b.profile ?? ""));
  if (!prof) return NextResponse.json({ error: "profile not found" }, { status: 404 });
  const quota = await posterQuota(me.token, me.id, { posters: true });
  if (quota.plan === "free") return NextResponse.json({ error: "plan", message: "A post from your own idea is part of the paid plan." }, { status: 402 });
  if (rateLimited(`idea-post:${me.id}`, 15, 3600_000)) return NextResponse.json({ error: "Too many posts in an hour. Please try again a little later." }, { status: 429 });
  const photo = typeof b.photo === "string" && isOwnMedia(b.photo, me.id) ? b.photo : "";

  const admin = getAdminSupabase();
  if (!admin) return NextResponse.json({ error: "service unavailable" }, { status: 503 });
  const ref = crypto.randomUUID();
  const { error } = await admin.rpc("spend_credits", { p_user: me.id, p_amount: IDEA_PRICE, p_reason: "idea-post", p_ref: ref });
  if (error) return NextResponse.json(error.message.includes("INSUFFICIENT_CREDITS")
    ? { error: "credits", message: "Not enough credits.", credits: await balance(me.id) }
    : { error: "Could not charge credits." }, { status: 402 });
  const refund = () => admin.rpc("grant_credits", { p_user: me.id, p_amount: IDEA_PRICE, p_reason: "idea-post-refund", p_ref: ref })
    .then(() => undefined, (e) => console.error("[idea] refund failed", me.id, e));
  const sorry = "The post could not be made right now. Your credits are returned.";

  try {
    const p = prof as unknown as { id: string; name: string; category?: string | null; city?: string | null; lang?: string | null };
    const words = await writeWords(idea, p);
    const ov = { title: words.title, sub: words.sub, custom: words.custom, ...(photo ? { photo } : {}) };
    const u = new URL(request.url);
    let j: { candidate?: string; ai?: boolean } = {};
    // today, or tomorrow when today is marked "no post" in the calendar
    for (const date of [istDate(), istDate(1)]) {
      const q = new URLSearchParams({ profile: p.id, date, cand: "1", ov: JSON.stringify(ov), design: "signature-ai", note: idea });
      const res = await todayGET(new Request(`${u.origin}/api/poster/today?${q}`, { headers: { authorization: request.headers.get("authorization") ?? "", cookie: request.headers.get("cookie") ?? "", "x-remake": remakeToken() } }));
      if (res.status === 409) continue;
      j = (await res.json()) as typeof j;
      break;
    }
    if (!j.candidate || !j.ai) { await refund(); return NextResponse.json({ error: sorry }, { status: 500 }); }
    const eng = await posterEngine();
    const file = path.join(eng.OUT_DIR, path.basename(j.candidate.split("?")[0]));
    const key = `poster/${me.id}/idea-${Date.now()}.jpg`;
    const up = await fetch(`${SUPA_URL}/storage/v1/object/media/${key}`, {
      method: "POST", headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}`, "Content-Type": "image/jpeg", "x-upsert": "true" },
      body: new Uint8Array(fs.readFileSync(file)),
    }).catch(() => null);
    const url = up?.ok ? `${SUPA_URL}/storage/v1/object/public/media/${key}` : j.candidate;
    return NextResponse.json({ url, caption: words.caption, hashtags: words.hashtags, charged: IDEA_PRICE, credits: await balance(me.id) });
  } catch (e) {
    await refund();
    console.error("[idea] failed", me.id, (e as Error).message);
    return NextResponse.json({ error: sorry }, { status: 500 });
  }
}
