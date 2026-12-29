// GET (bearer) ?as= → this month's sales against the monthly target, per person, and what is in the pipeline
// (owner, 23 Oct 2026: "professional CRM" — sales target + expected sales).
// The bills of Bills & accounts are in it too, a sale that is in both only once (lib/crm-billed.ts, 27 Dec 2026); billed_paise = their part.
//   { month: "2026-10", target_paise, sold_paise, billed_paise, sales, byAgent: [{ id, sold_paise, sales }], pipeline: { paise, leads } }
// An agent sees their own numbers only.
import { likelyPaise, closingThisMonth } from "@/lib/crm-forecast";
import { forecastByMonth } from "@/lib/crm-ahead";
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { resolveScope } from "@/lib/crm-server";
import { prefsOf, scopeFilter } from "@/lib/crm-pro";
import { soldSince } from "@/lib/crm-pro3";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const scope = await resolveScope(me, new URL(request.url).searchParams.get("as"));
  if (!scope) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  // The month in IST.
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  const startIst = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1);
  const since = new Date(startIst - 5.5 * 3600_000).toISOString();
  const [sales, open, prefs, dated] = await Promise.all([
    soldSince(scope.ownerId, since),
    // Expected: customers who are interested or in follow-up, at their deal value (else their budget).
    restAsService<{ status: string; value_paise: number | null; budget_paise: number | null }[]>(`leads?${scopeFilter(scope)}&status=in.(interested,follow_up,visit_fixed,visit_done)&tags=not.cs.%7Bpersonal%7D&select=status,value_paise,budget_paise&limit=5000`),
    prefsOf(scope.ownerId),
    // Deals with a "should close by" day (migration 0122; an empty list until it is run).
    restAsService<{ status: string; value_paise: number | null; budget_paise: number | null; close_on: string | null }[]>(`leads?${scopeFilter(scope)}&status=in.(interested,follow_up,visit_fixed,visit_done)&close_on=not.is.null&tags=not.cs.%7Bpersonal%7D&select=status,value_paise,budget_paise,close_on&limit=5000`),
  ]);
  const rows = scope.role === "agent" ? sales.filter((r) => r.agent_id === scope.userId) : sales;
  const by = new Map<string, { id: string; sold_paise: number; sales: number }>();
  for (const r of rows) { const id = r.agent_id ?? scope.ownerId; const x = by.get(id) ?? { id, sold_paise: 0, sales: 0 }; x.sold_paise += r.paise; x.sales += r.count; by.set(id, x); }
  const pipe = Array.isArray(open.data) ? open.data : [];
  return NextResponse.json({
    month: `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, "0")}`,
    target_paise: scope.role === "agent" ? 0 : (prefs.sales_target_k || 0) * 100_000,
    sold_paise: rows.reduce((n, r) => n + r.paise, 0),
    billed_paise: rows.reduce((n, r) => n + (r.billed ? r.paise : 0), 0),
    sales: rows.reduce((n, r) => n + r.count, 0),
    byAgent: [...by.values()].sort((a, b) => b.sold_paise - a.sold_paise),
    pipeline: { paise: pipe.reduce((n, l) => n + (Number(l.value_paise) || Number(l.budget_paise) || 0), 0), leads: pipe.length, likely_paise: likelyPaise(pipe) },
    closing: closingThisMonth(Array.isArray(dated.data) ? dated.data : [], `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, "0")}`, ist.toISOString().slice(0, 10)),
    // This month and the next two, from the deals' "should close by" day (lib/crm-ahead.ts).
    months: forecastByMonth(Array.isArray(dated.data) ? dated.data : [], ist.toISOString().slice(0, 10)),
  }, { headers: { "Cache-Control": "no-store" } });
}
