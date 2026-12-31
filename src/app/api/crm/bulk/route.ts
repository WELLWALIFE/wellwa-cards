// POST (bearer) { ids: [], action: assign|stage|tag|untag|send, value, as? } → { done, failed, skipped } (docs/crm-pro.md 3.2).
// "send" goes from the owner's own linked WhatsApp, paced, skipping opted-out customers; {name} = first name.
// Before a send (final review B15), two actions that send nothing to any customer:
//   action "check" → { chosen, send, saidNo, noNumber, notFound, over, firstName, stopAll }: who would get it and who is left out, why.
//   action "test"  → the same message, once, to the linked WhatsApp's own chat ("Message yourself"), filled with the first customer's name.
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { resolveScope, bridge } from "@/lib/crm-server";
import { scopeFilter } from "@/lib/crm-pro";
import { bulk, type BulkAction } from "@/lib/crm-pro2";
import { stopAllOn } from "@/lib/customer-send";
import { serviceExpiry } from "@/lib/single-services-server";
import { pickIds, sendCount, fillMany, MANY_MAX, type ManyRow } from "@/lib/crm-many";

export const maxDuration = 300;
export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const scope = await resolveScope(me, typeof b.as === "string" ? b.as : null);
  if (!scope) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  if ((b.action === "check" || b.action === "test") && Array.isArray(b.ids)) {
    if (scope.role === "agent") return NextResponse.json({ error: "Only the owner or a manager can do this." }, { status: 403 });
    const { ids } = pickIds(b.ids, MANY_MAX);
    const got = ids.length ? await restAsService<ManyRow[]>(`leads?${scopeFilter(scope)}&id=in.(${ids.join(",")})&select=id,phone,name,tags,opted_out&limit=${MANY_MAX}`) : null;
    if (got && (!got.ok || !Array.isArray(got.data))) return NextResponse.json({ error: "Could not count. Please try again." }, { status: 502 });
    const count = sendCount(b.ids, got?.data ?? [], MANY_MAX);
    if (b.action === "check") return NextResponse.json({ ...count, stopAll: await stopAllOn(scope.ownerId) });
    const text = typeof b.value === "string" ? b.value.trim().slice(0, 900) : "";
    if (!text) return NextResponse.json({ error: "Type the message first." }, { status: 400 });
    if (rateLimited(`crm-test-self:${scope.ownerId}`, 20, 60 * 60_000)) return NextResponse.json({ error: "Too many tests in an hour. Try again a little later." }, { status: 429 });
    // The same door the real send goes through (lib/customer-send.ts sendCustomer): the CRM's own right to send, then the bridge.
    const exp = await serviceExpiry(scope.ownerId, "crm");
    if (!exp) return NextResponse.json({ error: "Sending from the app opens with the Growth Plan, or with the CRM alone. See My plan.", code: "plan_expired" }, { status: 402 });
    const r = await bridge(scope.ownerId, exp, "self-note", { text: fillMany(text, count.firstName) });
    if (!r.ok) return NextResponse.json({ error: r.data.error === "not connected" ? "WhatsApp is not connected: open Connections → WhatsApp and link it." : r.data.error === "bridge_offline" ? "WhatsApp service is offline right now." : "The test could not be sent." }, { status: r.status === 409 ? 409 : 502 });
    return NextResponse.json({ ok: true, firstName: count.firstName });
  }
  const action = b.action as BulkAction;
  if (!["assign", "stage", "tag", "untag", "send"].includes(action) || !Array.isArray(b.ids)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  if (scope.role === "agent" && action !== "tag" && action !== "untag") return NextResponse.json({ error: "Only the owner or a manager can do this." }, { status: 403 });
  return NextResponse.json(await bulk(scope, b.ids.map(String), action, typeof b.value === "string" ? b.value : null));
}
