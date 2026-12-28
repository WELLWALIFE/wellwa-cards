// GET  → my poster profiles       POST → create / update one (lib/poster-profile-save.ts)
import { NextResponse } from "next/server";
import { userFromRequest, restAsUser, type PosterProfile } from "@/lib/poster-server";
import { saveProfile } from "@/lib/poster-profile-save";
import { DETAILS_NOT_READ } from "@/lib/card-inputs";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const r = await restAsUser<PosterProfile[]>(me.token, "poster_profiles?select=*&order=is_default.desc,created_at.asc").catch(() => null);
  // Never an empty list for "not read": the set-up makes a profile where there is none, the new one becomes the main one, and the details
  // of the website, which stand on the first, are gone from every screen.
  if (!r?.ok || !Array.isArray(r.data)) return NextResponse.json({ error: DETAILS_NOT_READ }, { status: 503 });
  return NextResponse.json({ profiles: r.data });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const r = await saveProfile(me, await request.json().catch(() => ({})));
  return r.ok ? NextResponse.json({ profile: r.profile }) : NextResponse.json({ error: r.error, ...(r.detail !== undefined ? { detail: r.detail } : {}) }, { status: 400 });
}

export async function DELETE(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Bad id." }, { status: 400 });
  await restAsUser(me.token, `poster_profiles?id=eq.${id}&user_id=eq.${me.id}`, { method: "DELETE" });
  return NextResponse.json({ ok: true });
}
