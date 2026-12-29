// "आज किससे लेना है": GET → today's collection list and the shop's choices per customer (lib/udhaar.ts); POST { action: "remind", phone }
// sends one reminder now (in that customer's tone; a shop without WhatsApp gets a wa.me link back); POST { action: "pref", pref } saves the
// customer's collection day, tone, promise date and automatic schedule (off until switched on here). Needs the "reports" right.
import { NextResponse } from "next/server";
import { msCtx, msDenied, msHas } from "@/lib/mobile-server";
import { udhaarPhone } from "@/lib/udhaar";
import { collectToday, remindCustomer, savePref } from "@/lib/udhaar-server";
import { istDay } from "@/lib/jewellery-server";

const NOT_YET = "Per-customer settings open after the next update (migration 0153). The list and the reminders work already.";

export async function GET(request: Request) {
  const c = await msCtx(request, new URL(request.url).searchParams.get("as"));
  if (!c.ok) return c.res;
  if (!msHas(c.access, "reports")) return msDenied("see udhaar");
  try {
    const d = await collectToday(c.scope.ownerId);
    return NextResponse.json({ ...d, today_day: istDay(), hour: c.setup.collectHour, upi: c.setup.upi, access: c.access });
  } catch { return NextResponse.json({ error: "Could not read the udhaar list just now. Please try again." }, { status: 503 }); }
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { as?: string; action?: string; phone?: unknown; pref?: unknown; hi?: boolean } | null;
  if (!b) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const c = await msCtx(request, b.as ?? null);
  if (!c.ok) return c.res;
  if (!msHas(c.access, "reports")) return msDenied("remind about udhaar");
  if (b.action === "pref") {
    const saved = await savePref(c.scope.ownerId, b.pref).catch(() => null);
    if (saved === "missing") return NextResponse.json({ error: NOT_YET, code: "not_yet" }, { status: 409 });
    if (!saved) return NextResponse.json({ error: "Could not save. Check the mobile number and try again." }, { status: 400 });
    return NextResponse.json({ ok: true, pref: saved });
  }
  if (b.action === "remind") {
    const phone = udhaarPhone(b.phone);
    if (!phone) return NextResponse.json({ error: "Which customer? A 10-digit mobile is needed." }, { status: 400 });
    const d = await collectToday(c.scope.ownerId).catch(() => null);
    const cust = d && [...d.today, ...d.later].find((x) => x.phone === phone);
    if (!cust) return NextResponse.json({ error: "This customer owes nothing now." }, { status: 404 });
    const r = await remindCustomer(c.scope, c.setup, cust, { hi: b.hi !== false });
    return NextResponse.json({ ok: true, sent: r.sent, link: r.link, error: r.sent ? undefined : "The shop's WhatsApp is not linked — send it with the button." });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
