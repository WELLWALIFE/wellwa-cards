// Exotel status callback for click-to-call (docs/crm-pro.md 3.7). Exotel POSTs JSON or a form when a call ends;
// the URL carries ?ck=<a key made for this one call> and ?call=<its id> (set when the call was placed) so nobody else can mark
// calls. By Sid → crm_calls row.
import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { applyCallStatus } from "@/lib/crm-pro2";

/* The address given to Exotel no longer carries CRON_KEY (26 Dec 2026): a key that opens every cron route must not sit in another
 * company's logs. The callback gets its own key, made from CRON_KEY and THIS call's id, good for this one route and this one call. */
const callbackKey = (secret: string, callId: string) => createHmac("sha256", secret).update(`exotel-status-callback:v1:${callId}`).digest("hex");
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
// Calls placed before this change carry the old ?k=<CRON_KEY>. A call lasts minutes, Exotel retries a callback for a short time:
// the old form is accepted until this moment and never after. (Remove these two lines at the next clean-up.)
const OLD_KEY_UNTIL = Date.parse("2026-12-30T00:00:00+05:30");

export async function POST(request: Request) {
  const u = new URL(request.url);
  const key = process.env.CRON_KEY || process.env.INTERNAL_KEY || "";
  const callId = u.searchParams.get("call") ?? "", ck = u.searchParams.get("ck") ?? "", old = u.searchParams.get("k") ?? "";
  const proven = !!key && ((/^[0-9a-f-]{36}$/i.test(callId) && !!ck && same(ck, callbackKey(key, callId))) || (Date.now() < OLD_KEY_UNTIL && !!old && same(old, key)));
  if (!proven) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  let b: Record<string, unknown> = {};
  const ct = request.headers.get("content-type") ?? "";
  if (ct.includes("json")) b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  else { const f = await request.formData().catch(() => null); if (f) for (const [k, v] of f.entries()) b[k] = typeof v === "string" ? v : ""; }
  const ok = await applyCallStatus(b, u.searchParams.get("call"));
  return NextResponse.json({ ok });
}
export async function GET() { return NextResponse.json({ ok: true }); }
