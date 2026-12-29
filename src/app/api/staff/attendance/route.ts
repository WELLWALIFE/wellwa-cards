// A staff login's attendance by a tap (29 Dec 2026): POST { lat?, lng?, out?: true } → "I am in" (or "leaving") for today, with the place
// when the phone gave it; GET → today's row. Written into the AI Manager's own table (mgr_attendance, person by phone in mgr_people), so
// the owner's attendance screen, salary and the evening report see one record. in_at / out_at need migration 0154; without them the
// day is still marked present (the columns are left out when the write refuses them).
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { istToday } from "@/lib/bookings";
import { distM, FAR_M } from "@/lib/ai-manager-calc";

const list = <T,>(r: { ok?: boolean; data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
type Person = { id: string; unit_id: string | null; name: string };
type Att = { id?: string; status: string; source: string; in_at?: string | null; out_at?: string | null; dist_m?: number | null };

async function personOf(ownerId: string, phone: string): Promise<Person | null> {
  const tail = phone.replace(/\D/g, "").slice(-10);
  return list(await restAsService<Person[]>(`mgr_people?owner_id=eq.${ownerId}&active=is.true&phone=like.${encodeURIComponent(`*${tail}`)}&select=id,unit_id,name&limit=1`))[0] ?? null;
}
export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me?.staff) return NextResponse.json({ error: "For staff accounts only." }, { status: 401 });
  const p = await personOf(me.staff.ownerId, me.staff.phone);
  if (!p) return NextResponse.json({ ready: false, today: null });
  const day = istToday();
  const r = await restAsService<Att[]>(`mgr_attendance?owner_id=eq.${me.staff.ownerId}&person_id=eq.${p.id}&day=eq.${day}&select=id,status,source,in_at,out_at,dist_m&limit=1`);
  // Without 0154 the select of in_at refuses: ask again for the old columns, so the button still knows the day is marked.
  const row = r.ok ? list(r)[0] : list(await restAsService<Att[]>(`mgr_attendance?owner_id=eq.${me.staff.ownerId}&person_id=eq.${p.id}&day=eq.${day}&select=id,status,source&limit=1`))[0];
  return NextResponse.json({ ready: true, day, today: row ?? null });
}
export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me?.staff) return NextResponse.json({ error: "For staff accounts only." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const owner = me.staff.ownerId, p = await personOf(owner, me.staff.phone);
  if (!p) return NextResponse.json({ error: "You are not in the owner's people list yet. Ask the owner to add you under Staff with the 'Work' tick." }, { status: 404 });
  const lat = Number(b.lat), lng = Number(b.lng), here = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
  // How far from the workplace (mgr_units.lat/lng, when the owner set it); the owner is told when it is far, nothing is refused.
  let dist: number | null = null;
  if (here) {
    const u = list(await restAsService<{ lat: number | null; lng: number | null }[]>(`mgr_units?owner_id=eq.${owner}${p.unit_id ? `&id=eq.${p.unit_id}` : ""}&lat=not.is.null&select=lat,lng&limit=1`))[0];
    if (u?.lat != null && u.lng != null) dist = Math.round(distM(here, { lat: u.lat, lng: u.lng }));
  }
  const day = istToday(), now = new Date().toISOString(), out = b.out === true;
  const base = { owner_id: owner, person_id: p.id, day, status: "present", source: "self", ...(here ? { lat: here.lat, lng: here.lng, dist_m: dist } : {}) };
  const withTime = { ...base, ...(out ? { out_at: now } : { in_at: now }) };
  let r = await restAsService("mgr_attendance?on_conflict=person_id,day", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(withTime) });
  if (!r.ok && /in_at|out_at/.test(r.text)) r = await restAsService("mgr_attendance?on_conflict=person_id,day", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(base) });
  if (!r.ok) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 502 });
  return NextResponse.json({ ok: true, day, at: now, out, dist_m: dist, far: dist !== null && dist > FAR_M });
}
