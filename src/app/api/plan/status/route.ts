// The signed-in owner's own plan dates (lib/plan-status.ts): the strip on every screen, Home, and the plan page.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { accountStatus } from "@/lib/plan-status-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const status = await accountStatus(me.id).catch(() => null);
  if (!status) return NextResponse.json({ error: "Could not read the plan." }, { status: 503 });
  return NextResponse.json({ status });
}
