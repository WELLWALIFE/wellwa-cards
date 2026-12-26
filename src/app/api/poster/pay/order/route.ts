// POST { plan } → the older poster plans (Personal ₹199 / Business ₹499 a month) are NO LONGER SOLD.
// No screen offers them (components/poster/plan-pay.tsx is imported nowhere), and by this route ₹199 bought unlimited posters
// below the price of the plans that are sold (review, 26 Dec 2026). The route stays, so an old app build gets a clear answer and
// not a 404; ../verify/route.ts still finishes an order that was made before this.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  return NextResponse.json({ error: "This plan is no longer sold. Please choose Standard or Premium.", code: "not_sold" }, { status: 400 });
}
