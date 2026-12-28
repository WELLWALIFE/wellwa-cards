// Mobile shop settings: the shop on the bill, GST, paper size, counter discount limit, staff rights. GET also lists the staff logins.
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { cleanMsSetup } from "@/lib/mobile";
import { keepInAccount } from "@/lib/account-facts";
import { stopState } from "@/lib/books-lock-server";
import { billRights } from "@/lib/staff";
import { accountCard, msCtx, msDenied, msHas, msSetup, msSetupForm, saveMsSetup } from "@/lib/mobile-server";

export async function GET(request: Request) {
  const c = await msCtx(request, new URL(request.url).searchParams.get("as"));
  if (!c.ok) return c.res;
  const staff = msHas(c.access, "setup")
    ? ((await restAsService<{ id: string; name: string; phone: string; role: string; tasks: string[] | null }[]>(`crm_agents?owner_id=eq.${c.scope.ownerId}&active=is.true&select=id,name,phone,role,tasks&order=created_at`)).data ?? []).filter((x) => !x.tasks || billRights(x.tasks).length).map(({ tasks, ...x }) => ({ ...x, ticked: !!tasks }))
    : [];
  // The account's own facts, for the form's empty boxes (the page fills them; nothing is saved until Save).
  const a = msHas(c.access, "setup") ? await accountCard(c.scope.ownerId) : null;
  return NextResponse.json({ setup: a ? await msSetupForm(c.scope.ownerId) : c.setup, access: c.access, staff, account: a ? { phone: a.phone, address: a.address, gstin: a.gstin, upi: a.upi } : null });
}

export async function PUT(request: Request) {
  const b = (await request.json().catch(() => null)) as { as?: string; setup?: unknown } | null;
  if (!b?.setup) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  const c = await msCtx(request, b.as ?? null);
  if (!c.ok) return c.res;
  if (!msHas(c.access, "setup")) return msDenied("change settings");
  const raw = (b.setup ?? {}) as { gstOn?: unknown; gstin?: unknown };
  const next = cleanMsSetup(b.setup);
  if (raw.gstOn === true && !next.gstOn) return NextResponse.json({ error: "To charge GST, type your 15-character GSTIN." }, { status: 400 });
  if (!c.access.owner) next.staff = c.setup.staff;   // only the owner gives staff rights
  const stop = await stopState(c.scope.ownerId, c.setup.stateCode, next.stateCode); if (stop) return stop;
  if (!(await saveMsSetup(c.scope.ownerId, next))) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
  await keepInAccount(c.scope.ownerId, { upi: next.upi, address: next.address, gstin: next.gstin });
  return NextResponse.json({ ok: true, setup: await msSetup(c.scope.ownerId).catch(() => next) });
}
