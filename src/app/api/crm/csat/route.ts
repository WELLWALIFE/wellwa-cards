// GET ?days=30&as= (bearer, owner/manager) → the one-tap ratings customers gave after a chat was closed (lib/wa-csat.ts, migration 0154).
//   { ready, days, summary: { asked, answered, good, ok, bad, avg, pct }, recent: [{ phone, score, asked_at }] }
// ready = false until migration 0154 has run (the screen says so instead of showing zeros).
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { resolveScope } from "@/lib/crm-server";
import { csatRows, csatSummary } from "@/lib/wa-csat";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const u = new URL(request.url);
  const scope = await resolveScope(me, u.searchParams.get("as"));
  if (!scope || scope.role === "agent") return NextResponse.json({ error: "Owner or manager only." }, { status: 403 });
  const days = [7, 30, 90].includes(Number(u.searchParams.get("days"))) ? Number(u.searchParams.get("days")) : 30;
  const rows = await csatRows(scope.ownerId, days);
  if (!rows) return NextResponse.json({ ready: false, days, summary: csatSummary([]), recent: [] });
  return NextResponse.json({ ready: true, days, summary: csatSummary(rows), recent: rows.slice(0, 20).map((r) => ({ phone: r.phone.replace(/^(\+91)(\d{5})(\d{5})$/, "$1 $2 $3"), score: r.score, asked_at: r.asked_at })) });
}
