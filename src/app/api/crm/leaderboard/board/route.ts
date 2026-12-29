// GET (bearer) ?as=&by=day|week|month&days=7|30|90 → the staff leaderboard per period (lib/staff-board.ts). An agent sees only their own line.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { resolveScope } from "@/lib/crm-server";
import { staffBoard, type By } from "@/lib/staff-board";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const p = new URL(request.url).searchParams;
  const scope = await resolveScope(me, p.get("as"));
  if (!scope) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const by: By = (["day", "week", "month"] as const).find((k) => k === p.get("by")) ?? "day";
  const days = [7, 30, 90].includes(Number(p.get("days"))) ? Number(p.get("days")) : by === "day" ? 7 : by === "week" ? 30 : 90;
  return NextResponse.json(await staffBoard(scope, by, days));
}
