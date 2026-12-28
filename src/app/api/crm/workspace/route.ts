// GET (bearer) ?as=<ownerId> → who the caller is in this workspace and what is connected: role, team roster, WhatsApp
// state, UPI for payment links. The same facts /api/crm/inbox sends with the 500 leads — here without the leads, for the
// CRM Pro screens that page their own lists.
import { shopUpi } from "@/lib/mobile-server";
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { waPlanExpiry, ownerPlanExpiry, bridge, resolveScope, memberships, agentsFor } from "@/lib/crm-server";
import { cloudAccount } from "@/lib/wa-cloud";
import { serviceExpiry } from "@/lib/single-services-server";
import { DEFAULT_PREFS, readPrefs } from "@/lib/crm-pro";
import { NOT_READ } from "@/lib/shop-settings";
import { outboundLine, exotelReady } from "@/lib/crm-pro2";
import { notePendingAccount } from "@/lib/sales-team-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  // Sales team (owner, 18 Dec 2026): a franchise that added this mobile to its team is shown "Account found" to confirm. The
  // number alone gives no access (sign-up has no OTP). One small write for a mobile login; nothing before migration 0115.
  await notePendingAccount(me.id, me.email);
  const scope = await resolveScope(me, new URL(request.url).searchParams.get("as"));
  if (!scope) return NextResponse.json({ error: "You are not a member of that team." }, { status: 403 });
  const [exp, teams, agents, cloud, card, prefs, line] = await Promise.all([
    // A plan, or the CRM / WhatsApp AI bought alone (single services, 28 Nov 2026): the WhatsApp state is shown either way.
    (scope.role === "owner" ? waPlanExpiry(me.token) : ownerPlanExpiry(scope.ownerId))
      .then(async (e) => e ?? (await serviceExpiry(scope.ownerId, "crm")) ?? (await serviceExpiry(scope.ownerId, "wa_ai"))),
    me.staff ? [] : memberships(me.token, me.id),   // a staff login has only its own business
    agentsFor(me.token, scope.ownerId, scope.role),
    cloudAccount(scope.ownerId),
    restAsService<{ data: { links?: { type: string; value: string }[]; company?: string; name?: string } }[]>(`cards?owner_id=eq.${scope.ownerId}&order=created_at.desc&limit=1&select=data`),
    readPrefs(scope.ownerId),
    outboundLine(scope.ownerId),
  ]);
  // The owner's settings screen is filled from this answer and saved as a whole: without the real settings there is no CRM to open just now.
  if (!prefs && scope.role === "owner") return NextResponse.json({ error: NOT_READ }, { status: 503 });
  const st = cloud?.enabled ? null : exp ? await bridge(scope.ownerId, exp, "status") : null;
  const c = card.data?.[0]?.data;
  const upi = c?.links?.find((l) => l.type === "upi" && /@/.test(l.value))?.value || await shopUpi(scope.ownerId);
  const wa = cloud?.enabled ? "connected" : !exp ? "plan" : !st?.ok ? "offline" : st.data.state === "connected" ? "connected" : "disconnected";
  return NextResponse.json({ wa, channel: cloud?.enabled ? "cloud" : "qr", role: scope.role, ownerId: scope.ownerId, me: me.id, teams, upi, payee: c?.company || c?.name || "", business: c?.company || c?.name || "", prefs: prefs ?? DEFAULT_PREFS, line: line && exotelReady() ? { number: line.number, caller_id: line.caller_id || line.number, label: line.label } : null,
    agents: agents.filter((a) => !a.tasks || a.tasks.includes("crm")).map((a) => ({ id: a.agent_user_id, name: a.name || a.phone, role: a.role, joined: !!a.agent_user_id })).filter((a) => a.id) });
}
