// The step-by-step poster editor (owner, 11 Dec 2026): the day's poster is free and final; every new AI picture after it costs
// 1 credit, made ONCE with all the owner's changes together (words → photo → design → a note), shown beside the old one.
// One free remake a day when the AI got something wrong. A change to Colourful / Gold costs nothing (no AI picture).
// GET  ?profile=&date=                                       → { credits, freeFix, price }
// POST { action:"make", profile, date, overrides, design, note, fix } → { candidate, credits }  (nothing saved yet)
// POST { action:"keep", profile, date, url, design }                  → { poster }  (the candidate becomes the day's poster)
// The day's words / photo are saved by the client through /api/poster/calendar ("day") when it keeps the candidate.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { isOwnMedia } from "@/lib/card-inputs";
import { userFromRequest, ownProfile, posterQuota, posterEngine, restAsService, OUT_URL, posterVersion, remakeToken } from "@/lib/poster-server";
import { GET as todayGET } from "../today/route";

const PRICE = 1;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DESIGNS = ["signature", "signature-classic", "signature-ai"];
const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : undefined);

async function balance(userId: string): Promise<number> {
  const r = await restAsService<{ balance: number }[]>(`user_credits?user_id=eq.${userId}&select=balance`).catch(() => null);
  return Number(r?.data?.[0]?.balance ?? 0);
}

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const q = new URL(request.url).searchParams;
  const profile = q.get("profile") ?? "", date = q.get("date") ?? "";
  if (!DATE.test(date) || !(await ownProfile(me.token, profile))) return NextResponse.json({ error: "profile not found" }, { status: 404 });
  const eng = await posterEngine();
  return NextResponse.json({ credits: await balance(me.id), freeFix: eng.freeFix(profile, date), price: PRICE });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const profile = String(b.profile ?? ""), date = String(b.date ?? "");
  if (!DATE.test(date)) return NextResponse.json({ error: "bad params" }, { status: 400 });
  const prof = await ownProfile(me.token, profile);
  if (!prof) return NextResponse.json({ error: "profile not found" }, { status: 404 });
  const quota = await posterQuota(me.token, me.id, { posters: true });
  if (quota.plan === "free") return NextResponse.json({ error: "plan", message: "Editing posters is part of the paid plan." }, { status: 402 });
  const row = (await restAsService<{ id: string; url: string; style: string }[]>(`posters?profile_id=eq.${profile}&for_date=eq.${date}&select=id,url,style`)).data?.[0];
  if (!row?.url) return NextResponse.json({ error: "Make the day's poster first." }, { status: 409 });
  const eng = await posterEngine();
  const design = DESIGNS.includes(String(b.design)) ? String(b.design) : "";

  // Version history (owner, 20 Dec 2026): every picture made for this profile and day is still on disk — list them,
  // newest first; tapping one sends it back through "keep" below.
  if (b.action === "versions") {
    const pre = `${profile}-${date}`;
    const files = fs.readdirSync(eng.OUT_DIR).filter((f) => f.startsWith(pre) && /\.jpg$/.test(f) && !/(\.raw|-11)\.jpg$/.test(f))
      .map((f) => ({ f, t: fs.statSync(path.join(eng.OUT_DIR, f)).mtimeMs })).sort((x, y) => y.t - x.t).slice(0, 12);
    const current = path.basename(String(row.url ?? "").split("?")[0]);
    return NextResponse.json({ versions: files.map(({ f, t }) => ({ url: OUT_URL(path.join(eng.OUT_DIR, f)), at: new Date(t).toISOString(), current: f === current })) });
  }
  if (b.action === "keep") {
    const name = path.basename(String(b.url ?? "").split("?")[0]);
    // only a candidate of THIS profile and day, really on disk
    if (!/^[\w.-]+\.jpg$/.test(name) || !name.startsWith(`${profile}-${date}`) || !fs.existsSync(path.join(eng.OUT_DIR, name)))
      return NextResponse.json({ error: "This picture is not a change of the day's poster." }, { status: 400 });
    eng.markKept(path.join(eng.OUT_DIR, name));   // chosen by the owner: never swapped for an AI picture later
    const url = OUT_URL(path.join(eng.OUT_DIR, name));
    const style = design || row.style;
    const saved = await restAsService<{ id: string; url: string; style: string }[]>(`posters?id=eq.${row.id}`, {
      method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ url, style, video_url: "" }),
    });
    if (!saved.ok) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
    return NextResponse.json({ poster: { ...saved.data?.[0], v: await posterVersion(url) } });
  }

  if (b.action !== "make") return NextResponse.json({ error: "bad action" }, { status: 400 });
  if (rateLimited(`remake:${me.id}`, 20, 3600_000)) return NextResponse.json({ error: "Too many posters in an hour. Please try again a little later." }, { status: 429 });
  const given = (b.overrides && typeof b.overrides === "object" ? b.overrides : {}) as Record<string, unknown>;
  const ov: Record<string, string> = {};
  for (const [k, n] of [["title", 40], ["sub", 48], ["custom", 60]] as const) { const v = str(given[k], n); if (v !== undefined) ov[k] = v; }
  if (given.photo === "") ov.photo = "";
  else if (typeof given.photo === "string" && isOwnMedia(given.photo, me.id)) ov.photo = given.photo;
  const note = str(b.note, 300) ?? "";
  // A new AI picture is paid for; Colourful / Gold are drawn by code and cost nothing.
  const effDesign = design || row.style;
  const isAi = effDesign === "signature-ai";
  const wantFix = b.fix === true && isAi && eng.freeFix(profile, date);
  const charge = isAi && !wantFix ? PRICE : 0;
  const admin = getAdminSupabase();
  const ref = crypto.randomUUID();
  if (charge) {
    if (!admin) return NextResponse.json({ error: "service unavailable" }, { status: 503 });
    const { error } = await admin.rpc("spend_credits", { p_user: me.id, p_amount: charge, p_reason: "poster-remake", p_ref: ref });
    if (error) return NextResponse.json(error.message.includes("INSUFFICIENT_CREDITS")
      ? { error: "credits", message: "Not enough credits.", credits: await balance(me.id) }
      : { error: "Could not charge credits." }, { status: 402 });
  }
  const refund = async () => {
    if (!charge || !admin) return;
    await admin.rpc("grant_credits", { p_user: me.id, p_amount: charge, p_reason: "poster-remake-refund", p_ref: ref }).then(() => undefined, (e) => console.error("[remake] refund failed", me.id, e));
  };
  try {
    const u = new URL(request.url);
    const q = new URLSearchParams({ profile, date, cand: "1", ov: JSON.stringify(ov), design: effDesign, note });
    const res = await todayGET(new Request(`${u.origin}/api/poster/today?${q}`, { headers: { authorization: request.headers.get("authorization") ?? "", cookie: request.headers.get("cookie") ?? "", "x-remake": remakeToken() } }));
    const j = (await res.json()) as { candidate?: string; v?: number; ai?: boolean; error?: string };
    if (!res.ok || !j.candidate) { await refund(); return NextResponse.json({ error: "The poster could not be made right now. Your credit is returned." }, { status: 500 }); }
    // asked for an AI picture but the AI could not make it (the Colourful design came instead): nothing to pay for
    if (isAi && !j.ai) await refund();
    else if (wantFix) eng.freeFix(profile, date, { take: true });
    return NextResponse.json({ candidate: `${j.candidate}?v=${j.v ?? Date.now()}`, ai: !!j.ai, charged: isAi && j.ai ? charge : 0, credits: await balance(me.id) });
  } catch (e) {
    await refund();
    console.error("[remake] failed", me.id, (e as Error).message);
    return NextResponse.json({ error: "The poster could not be made right now. Your credit is returned." }, { status: 500 });
  }
}
