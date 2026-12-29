// POST (bearer) { lead_id, purpose, as? } → "AI calls this customer" (lib/phone-ai.ts): the shop's own number rings the customer and
// the AI speaks the purpose (payment reminder, appointment confirmation, follow-up, feedback), then listens. OFF unless the shop's phone
// AI is switched on (409 "off"), never outside the shop's hours (409 "hours"), at most max_attempts (3) for one purpose in 7 days
// (409 "attempts"). The row in crm_calls is made first, so its id travels in the provider's URL; the webhooks fill in the rest.
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { resolveScope, addEvent } from "@/lib/crm-server";
import { isUuid } from "@/lib/crm-pro";
import { SITE_URL } from "@/lib/site-url";
import { attemptsSoFar, mayAnswer, placeCall, purposeOf, readSettings, setSid, startCallRow } from "@/lib/phone-ai";

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const scope = await resolveScope(me, typeof b.as === "string" ? b.as : null);
  if (!scope || !isUuid(b.lead_id)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const purpose = purposeOf(b.purpose);
  if (!purpose || purpose.key === "test") return NextResponse.json({ error: "Pick why the AI should call." }, { status: 400 });
  const { ready, settings } = await readSettings(scope.ownerId);
  if (!ready) return NextResponse.json({ error: "being switched on" }, { status: 503 });
  const may = mayAnswer(settings);
  if (!settings || !may.ok) return NextResponse.json({ error: may.why || "off" }, { status: 409 });
  const lead = (await restAsService<{ id: string; phone: string; name: string; opted_out: boolean | null; tags: string[] | null }[]>(`leads?id=eq.${b.lead_id}&owner_id=eq.${scope.ownerId}${scope.role === "agent" ? `&assigned_to=eq.${scope.userId}` : ""}&select=id,phone,name,opted_out,tags&limit=1`)).data?.[0];
  if (!lead?.phone) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  if (lead.opted_out || (lead.tags ?? []).includes("not-interested")) return NextResponse.json({ error: "stopped" }, { status: 409 });
  const tries = await attemptsSoFar(lead.id, purpose.key);
  if (tries >= settings.max_attempts) return NextResponse.json({ error: "attempts", attempts: tries }, { status: 409 });
  const row = await startCallRow({ ownerId: scope.ownerId, direction: "out", leadId: lead.id, agentId: scope.userId, phone: lead.phone, purpose: purpose.key, attempt: tries + 1 });
  if (!row) return NextResponse.json({ error: "Could not start the call. Please try again." }, { status: 502 });
  const base = `${SITE_URL}/api/phone/ai`;
  const r = await placeCall(settings, {
    to: lead.phone, callId: row.id, record: settings.record_calls,
    answerUrl: `${base}/twilio?o=${scope.ownerId}&step=voice&call=${row.id}`,
    statusUrl: settings.provider === "twilio" ? `${base}/twilio?o=${scope.ownerId}&step=status&call=${row.id}` : `${base}/exotel?o=${scope.ownerId}&t=${settings.webhook_token}&step=status`,
    recordingUrl: `${base}/twilio?o=${scope.ownerId}&step=recording`,
  });
  if (!r.ok) {
    await restAsService(`crm_calls?id=eq.${row.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "failed", note: r.error.slice(0, 200) }) }).catch(() => null);
    return NextResponse.json({ error: r.error }, { status: 502 });
  }
  await setSid(row.id, r.sid);
  await addEvent(scope.token, scope.ownerId, lead.id, "call", `📞 AI is calling — ${purpose.en} (try ${tries + 1} of ${settings.max_attempts})`).catch(() => null);
  return NextResponse.json({ call: { ...row, provider_sid: r.sid }, attempt: tries + 1 });
}
