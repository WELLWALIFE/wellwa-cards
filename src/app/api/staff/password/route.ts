// POST { password } (a staff login) → their own new password. Their other phones are signed out; this one gets a fresh session.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { passwordProblem } from "@/lib/staff";
import { forgetStaff, setLoginPassword, usedElsewhere } from "@/lib/staff-server";

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me?.staff) return NextResponse.json({ error: "off" }, { status: 401 });
  const s = me.staff;
  if (rateLimited(`staff-pw:${s.userId}`, 10, 60 * 60_000)) return NextResponse.json({ error: "wait" }, { status: 429 });
  const password = String(((await request.json().catch(() => ({}))) as { password?: unknown }).password ?? "").trim();
  const bad = passwordProblem(password, s.phone);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  if (await usedElsewhere(s.phone, password, s.rowId)) return NextResponse.json({ error: "easy" }, { status: 400 });
  const r = await setLoginPassword(s.rowId, s.userId, s.ownerId, password, true);
  if (!r.ok || !r.session) return NextResponse.json({ error: "failed" }, { status: 502 });
  await restAsService(`crm_agents?id=eq.${s.rowId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ must_change: false }) });
  forgetStaff(s.userId);
  return NextResponse.json(r.session);
}
