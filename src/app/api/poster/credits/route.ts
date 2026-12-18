// "My credits" (learned from Scalio's Billing, 19 Dec 2026): the balance and where every credit went or came back
// (credit_ledger, the user's own rows only, RLS "own ledger"). GET → { balance, rows: [{ delta, reason, at }] }
import { NextResponse } from "next/server";
import { userFromRequest, restAsUser } from "@/lib/poster-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const [bal, led] = await Promise.all([
    restAsUser<{ balance: number }[]>(me.token, `user_credits?user_id=eq.${me.id}&select=balance`),
    restAsUser<{ delta: number; reason: string; created_at: string }[]>(me.token, `credit_ledger?user_id=eq.${me.id}&select=delta,reason,created_at&order=created_at.desc&limit=100`),
  ]);
  const rows = (Array.isArray(led.data) ? led.data : []).map((r) => ({ delta: r.delta, reason: r.reason, at: r.created_at }));
  return NextResponse.json({ balance: Number(bal.data?.[0]?.balance ?? 0), rows });
}
