// Exotel call-backs of a shop's OWN Exotel number (lib/phone-ai.ts, FIELD.exotel for the parameter names). Exotel signs nothing, so
// the shop's webhook token travels in every address (?t=<token>, shown on the Phone AI screen). GET and POST are both accepted
// (Exotel's Passthru applet uses GET; its status call-back POSTs JSON or a form).
//   ?o=<owner id>&t=<token>&step=passthru   — the flow (App Bazaar) reached the Passthru applet as the call began: the call and the
//                                             caller are written down. 200 = go on with the flow (the AI may answer now);
//                                             403 = the flow's failure branch (switched off, or outside the shop's hours — the
//                                             failure branch should play the shop's "closed" line). The answer also carries the
//                                             greeting the AI would speak, for a flow that can read it.
//   ?o=&t=&step=turn                        — one speech turn, a JSON exchange for Exotel's Voicebot applet or an adapter in front
//                                             of it: { CallSid, SpeechResult } in → { text, action: "ask"|"handover"|"end",
//                                             handover: <number> } out. Where Exotel's exact shape differs, FIELD.exotel is the one
//                                             place to change.
//   ?o=&t=&step=status                      — the call ended (Status, ConversationDuration, RecordingUrl; CustomField = our call id
//                                             on an outgoing call the CRM placed).
// Until migration 0157 has run, or while the shop's AI is off, every step answers politely with ok:false — never a 500.
import { NextResponse } from "next/server";
import { isUuid } from "@/lib/crm-pro";
import { restAsService } from "@/lib/poster-server";
import { FIELD, SPEECH, callById, callBySid, conversationStep, finishCall, greetingOf, leadForCaller, mayAnswer, phoneAnswer, purposeOf, readSettings, saveTurns, setSid, shopOf, startCallRow, verifyExotel, type Turn } from "@/lib/phone-ai";

const F = FIELD.exotel;

async function paramsOf(request: Request): Promise<Record<string, string>> {
  const out: Record<string, string> = Object.fromEntries(new URL(request.url).searchParams);
  if (request.method === "GET") return out;
  const ct = request.headers.get("content-type") ?? "";
  if (ct.includes("json")) { const j = (await request.json().catch(() => ({}))) as Record<string, unknown>; for (const [k, v] of Object.entries(j)) out[k] = typeof v === "string" ? v : v == null ? "" : String(typeof v === "object" ? JSON.stringify(v) : v); return out; }
  for (const [k, v] of new URLSearchParams(await request.text().catch(() => ""))) out[k] = v;
  return out;
}

async function handle(request: Request) {
  const u = new URL(request.url);
  const ownerId = u.searchParams.get("o") ?? "", step = u.searchParams.get("step") ?? "passthru";
  const { ready, settings } = isUuid(ownerId) ? await readSettings(ownerId) : { ready: true, settings: null };
  if (!ready) return NextResponse.json({ ok: false, why: "being switched on" }, { status: 403 });
  if (!settings || settings.provider !== "exotel") return NextResponse.json({ ok: false, why: "off" }, { status: 403 });
  if (!verifyExotel(settings.webhook_token, u.searchParams.get("t"))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const p = await paramsOf(request);
  const lang = settings.language, L = SPEECH[lang];
  const sid = p[F.callSid] ?? "", customId = p[F.customField] ?? "";
  const { card, business } = await shopOf(ownerId);
  const findCall = async () => (await callBySid(sid)) ?? (isUuid(customId) ? await callById(customId) : null);

  if (step === "status") {
    const call = await findCall();
    if (call && call.status !== "done") await finishCall(call, { status: p[F.status] ?? "completed", seconds: Number(p[F.duration]) || 0, recordingUrl: p[F.recording] && settings.record_calls ? p[F.recording] : null, business, handedOver: call.note.includes("handed over") });
    return NextResponse.json({ ok: true });
  }
  if (step === "turn") {
    let call = await findCall();
    if (call && !call.provider_sid && sid) { await setSid(call.id, sid); call = { ...call, provider_sid: sid }; }
    if (!call) return NextResponse.json({ ok: false, why: "no such call", text: L.off, action: "end" }, { status: 404 });
    const turns: Turn[] = call.transcript ?? [];
    const purpose = purposeOf(call.purpose);
    const heard = p[F.speech] ?? p.text ?? "";
    if (!turns.length && !heard) {
      // The first turn: the greeting (an outgoing call says why it called).
      const name = call.direction === "out" && call.lead_id ? (await restAsService<{ name: string }[]>(`leads?id=eq.${call.lead_id}&select=name&limit=1`)).data?.[0]?.name ?? "" : "";
      const text = call.direction === "out" ? greetingOf(settings, business, { name: /^(caller|customer)$/i.test(name) ? "" : name, text: purpose?.say(lang, business) ?? call.purpose }) : greetingOf(settings, business);
      await saveTurns(call.id, [{ role: "ai", text }]);
      return NextResponse.json({ ok: true, text, action: purpose?.key === "test" ? "end" : "ask", call: call.id });
    }
    const purposeText = purpose && purpose.key !== "test" ? `${purpose.en}: ${purpose.say("en", business)}` : call.purpose;
    const out = await conversationStep({ turns, heard, silent: !heard, silences: Number(p.silences) || 0, lang, handover: settings.handover_number, business }, (t) => (card ? phoneAnswer(card, ownerId, t, { lang, purpose: purposeText || undefined }) : Promise.resolve("")));
    await saveTurns(call.id, out.turns, out.action === "handover" ? { note: "→ handed over" } : {});
    return NextResponse.json({ ok: true, text: out.text, action: out.action, silences: out.silences, handover: out.action === "handover" ? settings.handover_number : undefined, call: call.id });
  }

  // passthru: the call begins
  const may = mayAnswer(settings);
  const from = p[F.from] ?? p.From ?? "";
  if (!may.ok) {
    if (may.why === "hours" && settings.enabled) {
      const lead = await leadForCaller(ownerId, from, card);
      const row = await startCallRow({ ownerId, sid, direction: "in", leadId: lead?.id ?? null, phone: from });
      if (row) await restAsService(`crm_calls?id=eq.${row.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "done", outcome: "call_back", note: "Called outside hours — the flow played the closed line" }) }).catch(() => null);
      return NextResponse.json({ ok: false, why: "hours", text: L.closed(business, settings.hours_from) }, { status: 403 });
    }
    return NextResponse.json({ ok: false, why: "off", text: L.off }, { status: 403 });
  }
  const have = await findCall();
  if (have) return NextResponse.json({ ok: true, call: have.id, text: have.transcript?.[0]?.text ?? greetingOf(settings, business) });
  const lead = await leadForCaller(ownerId, from, card);
  const row = await startCallRow({ ownerId, sid, direction: "in", leadId: lead?.id ?? null, phone: from });
  if (!row) return NextResponse.json({ ok: false, why: "not saved", text: L.off }, { status: 503 });
  const greeting = greetingOf(settings, business);
  await saveTurns(row.id, [{ role: "ai", text: greeting }]);
  return NextResponse.json({ ok: true, call: row.id, text: greeting, action: "ask" });
}

export async function GET(request: Request) { return handle(request); }
export async function POST(request: Request) { return handle(request); }
