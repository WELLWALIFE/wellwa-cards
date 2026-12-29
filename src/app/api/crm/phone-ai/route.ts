// The shop's phone AI settings (bearer; the OWNER only — the keys are the shop's own account). lib/phone-ai.ts.
//   GET  ?as=                       → { ready, settings | null, webhooks, now: { ok, why } }   (never a secret: only has_sid / has_key / has_token)
//   POST { as?, ...patch }          → { ready, settings }    a secret sent as "" keeps the saved one; enabled:true needs number + keys
//   POST { as?, test: true }        → { ok, call }           a test call to the owner's own mobile — only when the AI is switched on
// Before migration 0157: ready:false and the screen says "being switched on".
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { resolveScope } from "@/lib/crm-server";
import { accountFacts } from "@/lib/account-facts";
import { SITE_URL } from "@/lib/site-url";
import { DEFAULTS, cleanPatch, mayAnswer, placeCall, publicView, readSettings, saveSettings, setSid, startCallRow, type Settings } from "@/lib/phone-ai";

const webhooks = (ownerId: string, token: string) => ({
  twilio: { voice: `${SITE_URL}/api/phone/ai/twilio?o=${ownerId}&step=voice`, status: `${SITE_URL}/api/phone/ai/twilio?o=${ownerId}&step=status` },
  exotel: { passthru: `${SITE_URL}/api/phone/ai/exotel?o=${ownerId}&t=${token}&step=passthru`, turn: `${SITE_URL}/api/phone/ai/exotel?o=${ownerId}&t=${token}&step=turn`, status: `${SITE_URL}/api/phone/ai/exotel?o=${ownerId}&t=${token}&step=status` },
});
const view = (ownerId: string, s: Settings | null) => ({ settings: s ? publicView(s) : null, defaults: DEFAULTS, webhooks: webhooks(ownerId, s?.webhook_token ?? ""), now: mayAnswer(s) });

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const scope = await resolveScope(me, new URL(request.url).searchParams.get("as"));
  if (!scope || scope.role !== "owner") return NextResponse.json({ error: "Only the owner sets up the phone AI." }, { status: 403 });
  const { ready, settings } = await readSettings(scope.ownerId);
  return NextResponse.json({ ready, ...view(scope.ownerId, settings) });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const scope = await resolveScope(me, typeof b.as === "string" ? b.as : null);
  if (!scope || scope.role !== "owner") return NextResponse.json({ error: "Only the owner sets up the phone AI." }, { status: 403 });
  if (b.test === true) {
    const { ready, settings } = await readSettings(scope.ownerId);
    if (!ready) return NextResponse.json({ error: "being switched on" }, { status: 503 });
    const may = mayAnswer(settings);
    if (!settings || !may.ok) return NextResponse.json({ error: may.why || "off" }, { status: 409 });
    const { phone } = (await accountFacts(scope.ownerId)).all;
    if (!phone) return NextResponse.json({ error: "Add your own mobile number on your card first." }, { status: 400 });
    const row = await startCallRow({ ownerId: scope.ownerId, direction: "out", leadId: null, agentId: scope.userId, phone, purpose: "test" });
    if (!row) return NextResponse.json({ error: "Could not start the call. Please try again." }, { status: 502 });
    const base = `${SITE_URL}/api/phone/ai`;
    const r = await placeCall(settings, { to: phone, callId: row.id, record: false, answerUrl: `${base}/twilio?o=${scope.ownerId}&step=voice&call=${row.id}`, statusUrl: settings.provider === "twilio" ? `${base}/twilio?o=${scope.ownerId}&step=status&call=${row.id}` : `${base}/exotel?o=${scope.ownerId}&t=${settings.webhook_token}&step=status`, recordingUrl: `${base}/twilio?o=${scope.ownerId}&step=recording` });
    if (!r.ok) { await restAsService(`crm_calls?id=eq.${row.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "failed", note: r.error.slice(0, 200) }) }).catch(() => null); return NextResponse.json({ error: r.error }, { status: 502 }); }
    await setSid(row.id, r.sid);
    return NextResponse.json({ ok: true, call: row.id, to: phone.replace(/\d(?=\d{4})/g, "•") });
  }
  const saved = await saveSettings(scope.ownerId, cleanPatch(b));
  if (!saved.ok) return NextResponse.json({ ready: saved.ready, error: saved.error }, { status: saved.ready ? 400 : 503 });
  return NextResponse.json({ ready: true, ...view(scope.ownerId, saved.settings) });
}
