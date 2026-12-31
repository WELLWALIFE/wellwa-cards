// Day close: GET the cash of a day (?day=YYYY-MM-DD, today or up to 7 days back) with what should be in the drawer and the last
// closes; POST { day, opening_paise, bank_paise, counted_paise, note } writes the day (again = corrects it). Needs "reports".
// Whole shop: a login tied to one branch does not close the day.
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { istDay } from "@/lib/jewellery-server";
import { msCtx, msDenied, msHas } from "@/lib/mobile-server";
import { CLOSE_COLS, cleanClose, dayCash, openingFor, type CloseRow } from "@/lib/day-close";
import { closeReady, closesOf, dayFacts } from "@/lib/day-close-server";

const dayOf = (v: unknown, today: string) => {
  const d = typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : today;
  const first = new Date(Date.parse(`${today}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10);
  return d > today || d < first ? today : d;
};

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await msCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  if (!msHas(c.access, "reports") || c.access.store) return msDenied("close the day");
  const today = istDay(), day = dayOf(sp.get("day"), today);
  if (!(await closeReady())) return NextResponse.json({ ready: false, today, day, access: c.access });
  const [facts, rows] = await Promise.all([dayFacts(c.scope.ownerId, day), closesOf(c.scope.ownerId)]);
  const row = rows.find((r) => r.day === day) ?? null;
  const opening = row ? row.opening_paise : openingFor(day, rows);
  return NextResponse.json({ ready: true, today, day, row, facts, cash: dayCash({ opening, ...facts, bank: row?.bank_paise ?? 0, counted: row?.counted_paise ?? null }), past: rows.filter((r) => r.counted_paise !== null).slice(0, 30), access: c.access });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const c = await msCtx(request, typeof b.as === "string" ? b.as : null);
  if (!c.ok) return c.res;
  if (!msHas(c.access, "reports") || c.access.store) return msDenied("close the day");
  if (!(await closeReady())) return NextResponse.json({ error: "Day close is not switched on yet.", hi: "दिन का हिसाब अभी चालू नहीं है।" }, { status: 503 });
  const today = istDay(), day = dayOf(b.day, today), f = cleanClose(b);
  if (typeof b.day === "string" && b.day !== day) return NextResponse.json({ error: "A day can be closed up to 7 days back.", hi: "दिन का हिसाब 7 दिन पीछे तक बंद हो सकता है।" }, { status: 400 });
  if (f.counted === null) return NextResponse.json({ error: "Type the cash you counted.", hi: "गिना हुआ cash लिखें।" }, { status: 400 });
  const facts = await dayFacts(c.scope.ownerId, day);
  const cash = dayCash({ opening: f.opening, ...facts, bank: f.bank, counted: f.counted });
  if (f.bank > f.opening + facts.cashIn) return NextResponse.json({ error: "More cash went to the bank than the drawer had.", hi: "बैंक में जमा cash दराज़ के cash से ज़्यादा है।" }, { status: 400 });
  const now = new Date().toISOString();
  const r = await restAsService<CloseRow[]>(`ms_day_close?on_conflict=owner_id,day&select=${CLOSE_COLS}`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({ owner_id: c.scope.ownerId, day, opening_paise: f.opening, bank_paise: f.bank, counted_paise: f.counted, expected_paise: cash.expected, note: f.note, closed_by: c.scope.userId, closed_by_name: c.access.name, closed_at: now, updated_at: now }) });
  const row = (Array.isArray(r.data) ? r.data : [])[0];
  return row ? NextResponse.json({ ok: true, row, cash }) : NextResponse.json({ error: "Could not save. Please try again.", hi: "Save नहीं हुआ। दोबारा कोशिश करें।" }, { status: 500 });
}
