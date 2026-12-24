// GET (a staff login) → who they are, which business, what is ticked, and whether the business has a running plan.
import { NextResponse } from "next/server";
import { list, businessOf } from "@/lib/staff-biz";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { ownerPlanExpiry } from "@/lib/crm-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me?.staff) return NextResponse.json({ error: "off" }, { status: 401 });
  const s = me.staff;
  const [business, plan, credits] = await Promise.all([
    businessOf(s.ownerId), ownerPlanExpiry(s.ownerId).catch(() => null),
    s.tasks.includes("poster") || s.tasks.includes("website") ? restAsService<{ balance: number }[]>(`user_credits?user_id=eq.${s.ownerId}&select=balance&limit=1`) : null,
  ]);
  return NextResponse.json({ userId: s.userId, ownerId: s.ownerId, name: s.name, designation: s.designation, phone: s.phone, tasks: s.tasks, mustChange: s.mustChange, business, paid: !!plan, credits: credits ? list(credits)[0]?.balance ?? 0 : 0 });
}
