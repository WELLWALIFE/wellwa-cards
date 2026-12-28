// One lead's automatic follow-up (lib/crm-followup-server.ts) — the line on the lead page. Bearer; ?as= / body.as = the team's CRM.
//   GET  ?lead=<id>                                → { ready, on, total, row }   (ready false = migration 0116 not run)
//   POST { lead_id, action: "stop" | "restart" }   → { ok } | { error }
// An agent may act only on a lead assigned to them; the owner and a manager on any lead of that CRM.
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { resolveScope, type Scope } from "@/lib/crm-server";
import { isUuid } from "@/lib/crm-pro";
import { followupState, stopFollowup, restartFollowup, FU_TRY_AGAIN } from "@/lib/crm-followup-server";

const tryAgain = () => NextResponse.json({ error: FU_TRY_AGAIN }, { status: 503 });
/** The lead's id when the caller may see it; null = there is no such lead for them; undefined = the database gave no answer (that is
 *  not "Lead not found"). */
async function visible(scope: Scope, leadId: unknown): Promise<string | null | undefined> {
  if (!isUuid(leadId)) return null;
  const r = await restAsService<{ id: string }[]>(`leads?id=eq.${leadId}&owner_id=eq.${scope.ownerId}${scope.role === "agent" ? `&assigned_to=eq.${scope.userId}` : ""}&select=id&limit=1`).catch(() => null);
  if (!r?.ok || !Array.isArray(r.data)) return undefined;
  return r.data[0]?.id ?? null;
}

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const p = new URL(request.url).searchParams;
  const scope = await resolveScope(me, p.get("as"));
  if (!scope) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const id = await visible(scope, p.get("lead"));
  if (id === undefined) return tryAgain();
  if (!id) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  // Not read = no view: the page keeps what it shows (a follow-up that could not be read is not "not started").
  const view = await followupState(scope.ownerId, id);
  return view ? NextResponse.json(view) : tryAgain();
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const scope = await resolveScope(me, typeof b.as === "string" ? b.as : null);
  if (!scope) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const id = await visible(scope, b.lead_id);
  if (id === undefined) return tryAgain();
  if (!id) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  if (b.action === "stop") return (await stopFollowup(scope.ownerId, id)) ? NextResponse.json({ ok: true }) : tryAgain();
  if (b.action === "restart") {
    const r = await restartFollowup(scope.ownerId, id);
    return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 400 });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
