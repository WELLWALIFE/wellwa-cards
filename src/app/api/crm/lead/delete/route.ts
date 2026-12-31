// POST (bearer) { ids: [], as?, undo? } → { ok, deleted, ids, missing }: remove many leads in one go (owner or manager), at most 200
// a call. The same rule as DELETE /api/crm/lead for one: each lead must be seen with the caller's own login, inside this business;
// its tasks, calls and notes go with it; the number is not blocked.
// undo: true = "Undo this import": only leads made in the last two hours go, so the ids of an import can never take an old customer.
import { NextResponse } from "next/server";
import { userFromRequest, restAsUser, restAsService } from "@/lib/poster-server";
import { resolveScope } from "@/lib/crm-server";
import { pickIds, MANY_MAX } from "@/lib/crm-many";

const UNDO_MS = 2 * 60 * 60_000;
export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const scope = await resolveScope(me, typeof b.as === "string" ? b.as : null);
  if (!scope || scope.role === "agent") return NextResponse.json({ error: "Only the owner or a manager can delete a customer." }, { status: 403 });
  const { ids, over } = pickIds(b.ids, MANY_MAX);
  if (!ids.length) return NextResponse.json({ error: "Choose the customers first." }, { status: 400 });
  if (over) return NextResponse.json({ error: `At most ${MANY_MAX} at a time.` }, { status: 400 });
  const fresh = b.undo === true ? `&created_at=gte.${encodeURIComponent(new Date(Date.now() - UNDO_MS).toISOString())}` : "";
  const seen = await restAsUser<{ id: string }[]>(me.token, `leads?id=in.(${ids.join(",")})&owner_id=eq.${scope.ownerId}${fresh}&select=id&limit=${MANY_MAX}`);
  if (!seen.ok || !Array.isArray(seen.data)) return NextResponse.json({ error: "Could not delete. Please try again." }, { status: 502 });
  const mine = seen.data.map((l) => l.id).filter((id) => ids.includes(id));
  if (!mine.length) return NextResponse.json({ ok: true, deleted: 0, ids: [], missing: ids.length });
  const gone = await restAsService<{ id: string }[]>(`leads?id=in.(${mine.join(",")})&owner_id=eq.${scope.ownerId}${fresh}&select=id`, { method: "DELETE", headers: { Prefer: "return=representation" } });
  if (!gone.ok || !Array.isArray(gone.data)) return NextResponse.json({ error: "Could not delete. Please try again." }, { status: 502 });
  return NextResponse.json({ ok: true, deleted: gone.data.length, ids: gone.data.map((l) => l.id), missing: ids.length - gone.data.length });
}
