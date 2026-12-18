// Admin v2 → Sales funnel (owner, 18 Dec 2026): leads → called → visit fixed → visit done → paid, per member of a team.
//   GET ?franchise=<id>&range=today|week|month → { setup, range, rows[], total, crm_owner }
// Counted in the team's sales CRM, for leads that came in during the period. Same access rule as the team page.
import { NextResponse } from "next/server";
import { teamAccess } from "@/lib/sales-team-access";
import { emptyFunnel, rangeStart } from "@/lib/sales-team";
import { SETUP_ERROR, crmOwnerFor, membersOf, teamFunnel, teamOf } from "@/lib/sales-team-server";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const a = await teamAccess(request, q.get("franchise")); if (!a.ok) return a.res;
  const { range, since } = rangeStart(q.get("range") ?? "today");
  const team = await teamOf(a.franchiseId);
  const members = team === "setup" ? "setup" : await membersOf(a.franchiseId, true);
  if (team === "setup" || members === "setup") return NextResponse.json({ setup: false, notice: SETUP_ERROR, range, rows: [], total: emptyFunnel(), crm_owner: null, franchise: a.franchise });
  const owner = await crmOwnerFor(a.franchiseId, team, a.write ? a.me.id : "");
  if (!owner || !team) return NextResponse.json({ setup: true, range, rows: [], total: emptyFunnel(), crm_owner: null, franchise: a.franchise });
  const f = await teamFunnel(owner.id, members, since);
  return NextResponse.json({ setup: true, range, since, ...f, crm_owner: owner, franchise: a.franchise });
}
