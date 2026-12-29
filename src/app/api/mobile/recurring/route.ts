// Recurring bills of a shop (lib/recurring.ts): GET → { plans, gstOn }; POST { plan } adds one or changes it (by id);
// DELETE ?id= removes it. Needs the "bill" right.
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { istDay } from "@/lib/jewellery-server";
import { msCtx, msDenied, msHas } from "@/lib/mobile-server";
import { RECUR_MAX, cleanPlan, firstDue, nextDue } from "@/lib/recurring";
import { changePlans, plansOf, recurSendOn, setRecurSend } from "@/lib/recurring-server";
import { NOT_READ } from "@/lib/shop-settings";

export async function GET(request: Request) {
  const c = await msCtx(request, new URL(request.url).searchParams.get("as"));
  if (!c.ok) return c.res;
  if (!msHas(c.access, "bill")) return msDenied("see recurring bills");
  const plans = await plansOf(c.scope.ownerId);
  if (!plans) return NextResponse.json({ error: NOT_READ }, { status: 503 });
  return NextResponse.json({ plans, gstOn: c.setup.gstOn, today: istDay(), send: (await recurSendOn(c.scope.ownerId)) === true });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { as?: string; plan?: Record<string, unknown>; send?: unknown } | null;
  if (!b?.plan && typeof b?.send !== "boolean") return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  const c = await msCtx(request, b.as ?? null);
  if (!c.ok) return c.res;
  if (!msHas(c.access, "bill")) return msDenied("make recurring bills");
  // The shop-wide switch: the bills go to the customers by themselves (off until the owner says so).
  if (typeof b.send === "boolean") {
    if (!c.access.owner) return msDenied("switch automatic sending");
    if (!(await setRecurSend(c.scope.ownerId, b.send))) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
    return NextResponse.json({ ok: true, send: b.send });
  }
  if (!b.plan) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  const today = istDay();
  const plans = await plansOf(c.scope.ownerId);
  if (!plans) return NextResponse.json({ error: NOT_READ }, { status: 503 });
  const old = plans.find((p) => p.id === b.plan!.id);
  const p = cleanPlan({ ...b.plan, id: old?.id ?? crypto.randomBytes(6).toString("hex"), lastCode: old?.lastCode, lastAt: old?.lastAt, next: undefined }, today);
  if (!p) return NextResponse.json({ error: "Fill the customer's name, a 10-digit mobile, what the bill is for, and the amount." }, { status: 400 });
  // The bill day: kept when the day of the month did not change; else the coming such day — but never a second bill in a month
  // that already got one.
  if (old && old.day === p.day) p.next = old.next;
  else { p.next = firstDue(today, p.day); if (old?.lastAt && old.lastAt.slice(0, 7) === p.next.slice(0, 7)) p.next = nextDue(old.lastAt, p.day, p.every); }
  if (!old && plans.length >= RECUR_MAX) return NextResponse.json({ error: `At most ${RECUR_MAX} recurring bills.` }, { status: 400 });
  const next = await changePlans(c.scope.ownerId, (now) => (now.some((x) => x.id === p.id) ? now.map((x) => (x.id === p.id ? p : x)) : [...now, p]));
  if (!next) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
  return NextResponse.json({ ok: true, plans: next });
}

export async function DELETE(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await msCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  if (!msHas(c.access, "bill")) return msDenied("remove recurring bills");
  const next = await changePlans(c.scope.ownerId, (now) => now.filter((p) => p.id !== sp.get("id")));
  if (!next) return NextResponse.json({ error: "Could not remove. Please try again." }, { status: 500 });
  return NextResponse.json({ ok: true, plans: next });
}
