// Staff login: mobile + the password the business gave. POST { phone, password } → { access_token, refresh_token }.
// Every wrong answer is the same (no such mobile, wrong password, switched off), so nothing can be probed. The password decides which
// business opens when one mobile works in two.
import { NextResponse } from "next/server";
import { clientIp, rateLimited } from "@/lib/api-security";
import { toE164 } from "@/lib/phone";
import { restAsService } from "@/lib/poster-server";
import { rowsOfPhone, tryLogin } from "@/lib/staff-server";

const WRONG = "wrong";
export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { phone?: unknown; password?: unknown };
  const phone = toE164(String(b.phone ?? "")), password = String(b.password ?? "").trim().slice(0, 100);
  if (!phone || !password) return NextResponse.json({ error: WRONG }, { status: 400 });
  if (rateLimited(`staff-login:${clientIp(request)}|${phone}`, 10, 15 * 60_000) || rateLimited(`staff-login:${phone}`, 40, 60 * 60_000)) return NextResponse.json({ error: "wait" }, { status: 429 });
  let busy = false;
  for (const row of await rowsOfPhone(phone)) {
    const s = await tryLogin(row.id, password, () => { busy = true; });
    if (!s) continue;
    void restAsService(`crm_agents?id=eq.${row.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ last_login: new Date().toISOString() }) }).catch(() => null);
    return NextResponse.json(s);
  }
  return busy ? NextResponse.json({ error: "busy" }, { status: 503 }) : NextResponse.json({ error: WRONG }, { status: 401 });
}
