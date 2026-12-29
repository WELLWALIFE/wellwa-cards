// One customer, looked up by mobile while billing: their name from the last bill, what they owe, and their loyalty points.
import { NextResponse } from "next/server";
import { cleanPhone } from "@/lib/jobs";
import { pointsBalance } from "@/lib/mobile";
import { customerBills, msCtx, msDenied, msHas } from "@/lib/mobile-server";
import { restAsService } from "@/lib/poster-server";

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await msCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  if (!msHas(c.access, "bill")) return msDenied("make bills");
  const phone = cleanPhone(sp.get("phone"));
  if (!phone) return NextResponse.json({ error: "Type a 10-digit mobile." }, { status: 400 });
  const bills = await customerBills(c.scope.ownerId, phone);
  const live = bills.filter((b) => b.status !== "cancelled");
  const due = live.filter((b) => b.kind === "sale" && b.status === "open" && b.balance_paise > 0);
  const p = c.setup.points;
  // Never billed before: the name from Customers, when this number is already there (an enquiry, a form, a website order).
  let name = live.find((b) => b.customer_name)?.customer_name ?? "";
  if (!name) name = ((await restAsService<{ name: string | null }[]>(`leads?owner_id=eq.${c.scope.ownerId}&phone=ilike.*${phone.slice(-10)}&select=name&order=created_at.desc&limit=1`)).data?.[0]?.name ?? "").trim().slice(0, 80);
  if (/^website visitor$/i.test(name)) name = "";
  return NextResponse.json({
    name,
    bills: live.filter((b) => b.kind === "sale").length,
    due: { count: due.length, paise: due.reduce((a, b) => a + b.balance_paise, 0) },
    points: p.on ? { ...pointsBalance(bills, p), worth: p.worth, min: p.min, auto: p.auto === true } : null,
  });
}
