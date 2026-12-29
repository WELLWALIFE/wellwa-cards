// Twilio Programmable Voice webhooks of a shop's OWN number (lib/phone-ai.ts). The shop pastes these two addresses in its Twilio
// console, on the number:
//   voice:  POST /api/phone/ai/twilio?o=<owner id>&step=voice     — every turn of the call (first: the call begins; then SpeechResult)
//   status: POST /api/phone/ai/twilio?o=<owner id>&step=status    — the call ended (CallStatus, CallDuration)
// and this server adds for itself:
//   recording: ...&step=recording                                  — the recording is ready (RecordingUrl)
//   &call=<crm_calls id>                                           — an outgoing call the CRM placed (lib placeCall put it in the Url)
//   &silent=1&n=<k>                                                — <Gather> heard nothing, k times so far
// Every request is checked against the shop's Auth Token (X-Twilio-Signature). The answer is TwiML: the AI speaks (<Say>), listens
// (<Gather input="speech">), hands over (<Dial>) or ends (<Hangup>). Until migration 0157 has run, or while the shop's AI is off, the
// caller hears one polite line and the call ends — never a 500.
import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site-url";
import { isUuid } from "@/lib/crm-pro";
import { restAsService } from "@/lib/poster-server";
import { FIELD, SPEECH, callById, callBySid, conversationStep, dial, finishCall, gather, greetingOf, hangup, leadForCaller, mayAnswer, phoneAnswer, purposeOf, readSettings, saveTurns, setSid, shopOf, startCallRow, startTwilioRecording, twiml, verifyTwilio, type Lang, type Turn } from "@/lib/phone-ai";

const F = FIELD.twilio;
const xml = (body: string) => new Response(twiml(body), { status: 200, headers: { "content-type": "text/xml; charset=utf-8" } });
const HANDED = "→ handed over";

export async function POST(request: Request) {
  const u = new URL(request.url);
  const ownerId = u.searchParams.get("o") ?? "", step = u.searchParams.get("step") ?? "voice";
  const params = Object.fromEntries(new URLSearchParams(await request.text().catch(() => "")));
  const { settings } = isUuid(ownerId) ? await readSettings(ownerId) : { settings: null };
  const lang: Lang = settings?.language ?? "hi";
  // No shop, no key: there is nothing to check the request against, so nothing is saved — one line and the end.
  if (!settings?.api_key || settings.provider !== "twilio") return xml(hangup(SPEECH[lang].off, lang));
  const url = `${SITE_URL}${u.pathname}${u.search}`;
  if (!verifyTwilio(settings.api_key, url, params, request.headers.get(F.signature))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const sid = params[F.callSid] ?? "";
  const callParam = u.searchParams.get("call");
  const findCall = async () => (await callBySid(sid)) ?? (isUuid(callParam) ? await callById(callParam) : null);

  if (step === "status") {
    const call = await findCall();
    if (call && call.status !== "done") {
      const { business } = await shopOf(ownerId);
      await finishCall(call, { status: params[F.status] ?? "completed", seconds: Number(params[F.duration]) || 0, business, handedOver: call.note.includes(HANDED) });
    }
    return NextResponse.json({ ok: true });
  }
  if (step === "recording") {
    const rec = params[F.recording];
    if (sid && rec && settings.record_calls) await restAsService(`crm_calls?provider_sid=eq.${encodeURIComponent(sid)}&channel=eq.ai`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ recording_url: `${rec}.mp3` }) }).catch(() => null);
    return NextResponse.json({ ok: true });
  }

  // ---- the call itself ----
  const { card, business } = await shopOf(ownerId);
  const L = SPEECH[lang];
  const base = `${SITE_URL}/api/phone/ai/twilio?o=${ownerId}`;
  const action = (n: number) => `${base}&step=voice${n ? `&n=${n}` : ""}`;
  let call = await findCall();
  if (call && !call.provider_sid && sid) { await setSid(call.id, sid); call = { ...call, provider_sid: sid }; }
  if (!call) {
    // A new incoming call on the shop's number.
    const may = mayAnswer(settings);
    if (!may.ok) {
      if (may.why === "hours") {
        // Closed: the caller hears when to call again; the call is still written down and the owner told (a missed call is a lead).
        const lead = await leadForCaller(ownerId, params[F.from] ?? "", card);
        const row = await startCallRow({ ownerId, sid, direction: "in", leadId: lead?.id ?? null, phone: params[F.from] ?? "" });
        if (row) await restAsService(`crm_calls?id=eq.${row.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "done", outcome: "call_back", note: "Called outside hours — the AI told them when to call again" }) }).catch(() => null);
        if (row?.lead_id) await restAsService("lead_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: ownerId, lead_id: row.lead_id, kind: "call", text: "📲 Called outside hours — call them back" }) }).catch(() => null);
        return xml(hangup(L.closed(business, settings.hours_from), lang));
      }
      return xml(hangup(L.off, lang));
    }
    const lead = await leadForCaller(ownerId, params[F.from] ?? "", card);
    const row = await startCallRow({ ownerId, sid, direction: "in", leadId: lead?.id ?? null, phone: params[F.from] ?? "" });
    if (!row) return xml(hangup(L.off, lang));
    const greeting = greetingOf(settings, business);
    await saveTurns(row.id, [{ role: "ai", text: greeting }]);
    void startTwilioRecording(settings, sid, `${base}&step=recording`);
    return xml(gather(greeting, action(0), lang));
  }

  const heard = params[F.speech] ?? "", silent = u.searchParams.get("silent") === "1";
  const silences = Math.max(0, Number(u.searchParams.get("n")) || 0);
  const turns: Turn[] = call.transcript ?? [];
  const purpose = purposeOf(call.purpose);
  // An outgoing call just answered: the AI says who it is and why it called.
  if (call.direction === "out" && !turns.length && !heard && !silent) {
    if (purpose?.key === "test") { await saveTurns(call.id, [{ role: "ai", text: L.test }]); return xml(hangup(L.test, lang)); }
    const name = call.lead_id ? (await restAsService<{ name: string }[]>(`leads?id=eq.${call.lead_id}&select=name&limit=1`)).data?.[0]?.name ?? "" : "";
    const greeting = greetingOf(settings, business, { name: /^(caller|customer)$/i.test(name) ? "" : name, text: purpose?.say(lang, business) ?? call.purpose });
    await saveTurns(call.id, [{ role: "ai", text: greeting }]);
    return xml(gather(greeting, action(0), lang));
  }
  const purposeText = purpose && purpose.key !== "test" ? `${purpose.en}: ${purpose.say("en", business)}` : call.purpose;
  const out = await conversationStep({ turns, heard, silent, silences, lang, handover: settings.handover_number, business }, (t) => (card ? phoneAnswer(card, ownerId, t, { lang, purpose: purposeText || undefined }) : Promise.resolve("")));
  await saveTurns(call.id, out.turns, out.action === "handover" ? { note: HANDED } : {});
  if (out.action === "handover") return xml(dial(settings.handover_number, out.text, lang, settings.record_calls));
  if (out.action === "end") return xml(hangup(out.text, lang));
  return xml(gather(out.text, action(out.silences), lang));
}

export async function GET() { return NextResponse.json({ ok: true, provider: "twilio" }); }
