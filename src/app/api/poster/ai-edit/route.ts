// "AI से बदलें" (7 Dec 2026, after the competitor review): the owner types one change ("background blue kar do",
// "add a diya") and gets a NEW picture beside the day's poster; the poster itself changes only when they keep it.
// GET ?profile=<id>                         → { used, limit }  (this month's AI changes)
// POST { profile, date, instruction }       → { url, used, limit }  (the edited copy, not yet the day's poster)
// POST { action:"keep", profile, date, url } → { poster }  (the edited copy becomes the day's poster)
// Paid plans only; counted per profile per month (AI_EDITS_A_MONTH on the bridge, 15 by default).
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { userFromRequest, ownProfile, posterQuota, posterEngine, restAsService, OUT_URL, posterVersion } from "@/lib/poster-server";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const base = (url: string) => path.basename(String(url || "").split("?")[0]);
/** The day's poster and any AI copy of it share the name up to "-e<stamp>.jpg". */
const family = (name: string) => name.replace(/(-e[0-9a-z]+)?\.jpg$/, "");

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const profile = new URL(request.url).searchParams.get("profile") ?? "";
  if (!(await ownProfile(me.token, profile))) return NextResponse.json({ error: "profile not found" }, { status: 404 });
  const u = (await posterEngine()).aiUsage(profile);
  return NextResponse.json({ used: u.edit, limit: u.limits.edit });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const profile = String(b.profile ?? ""), date = String(b.date ?? "");
  if (!DATE.test(date)) return NextResponse.json({ error: "bad params" }, { status: 400 });
  if (!(await ownProfile(me.token, profile))) return NextResponse.json({ error: "profile not found" }, { status: 404 });
  const quota = await posterQuota(me.token, me.id, { posters: true });
  if (quota.plan === "free") return NextResponse.json({ error: "plan", message: "AI changes are part of the paid plan." }, { status: 402 });
  const row = (await restAsService<{ id: string; url: string; style: string }[]>(`posters?profile_id=eq.${profile}&for_date=eq.${date}&select=id,url,style`)).data?.[0];
  if (!row?.url) return NextResponse.json({ error: "Make the day's poster first." }, { status: 409 });
  const eng = await posterEngine();

  if (b.action === "keep") {
    const name = base(String(b.url ?? ""));
    // only an AI copy of THIS day's poster, and only one that is really on disk
    if (!/^[\w.-]+\.jpg$/.test(name) || family(name) !== family(base(row.url)) || !fs.existsSync(path.join(eng.OUT_DIR, name)))
      return NextResponse.json({ error: "This picture is not a change of the day's poster." }, { status: 400 });
    const url = OUT_URL(path.join(eng.OUT_DIR, name));
    const saved = await restAsService<{ id: string; url: string; style: string }[]>(`posters?id=eq.${row.id}`, {
      method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ url, video_url: "" }),
    });
    if (!saved.ok) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
    return NextResponse.json({ poster: { ...saved.data?.[0], v: await posterVersion(url) } });
  }

  const instruction = String(b.instruction ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (instruction.length < 3) return NextResponse.json({ error: "Write what should change." }, { status: 400 });
  if (rateLimited(`ai-edit:${me.id}`, 20, 3600_000)) return NextResponse.json({ error: "Too many changes in an hour. Please try again a little later." }, { status: 429 });
  const file = path.join(eng.OUT_DIR, base(row.url));
  try {
    const out = await eng.aiEditPoster(file, instruction, { profileId: profile });
    const u = eng.aiUsage(profile);
    const url = OUT_URL(out);
    return NextResponse.json({ url: `${url}?v=${await posterVersion(url)}`, used: u.edit, limit: u.limits.edit });
  } catch (e) {
    const err = e as Error & { code?: string };
    const u = eng.aiUsage(profile);
    if (err.code === "limit") return NextResponse.json({ error: "limit", message: err.message, used: u.edit, limit: u.limits.edit }, { status: 402 });
    return NextResponse.json({ error: "The AI could not make this change right now. Please try again, or say it differently.", detail: err.message.slice(0, 200) }, { status: 500 });
  }
}
