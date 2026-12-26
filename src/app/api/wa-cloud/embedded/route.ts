// WhatsApp Cloud API by Embedded Signup (phase 3, owner's call 8 Oct 2026; brought to Meta's version 5 on 26 Dec 2026): the
// seller presses one button, logs in to Facebook, picks or creates their WhatsApp Business account and number inside Meta's own
// window, and comes back connected — no tokens to copy, their own number, Meta's official API. A number that is on the WhatsApp
// Business app stays on the app too.
//   GET  (bearer) → { ready, appId, configId, version }  — what the button needs (Shubhora's WhatsApp app, src/lib/wa-app.ts)
//   POST (bearer) { code, phone_number_id?, waba_id? } → the code becomes the business token; ids the window did not hand over are
//        read from Meta; then the same steps as the hand-filled form (src/lib/wa-connect.ts).
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { cloudAccount, friendlyGraphError, graph, GRAPH, publicAccount } from "@/lib/wa-cloud";
import { debugToken, waConnectReady } from "@/lib/wa-app";
import { connectNumber } from "@/lib/wa-connect";
import { newestPhone, wabaOfToken, WA_GRAPH_VERSION, type PhoneInfo } from "@/lib/wa-api-calc";

const S = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const ID = /^\d{6,25}$/;

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const a = await waConnectReady(me);
  return NextResponse.json({ ready: !!a, appId: a?.appId ?? "", configId: a?.configId ?? "", version: WA_GRAPH_VERSION });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const app = await waConnectReady(me);
  if (!app) return NextResponse.json({ error: "Connecting with Facebook is not open yet." }, { status: 503 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const code = S(b.code, 2000);
  let phoneId = ID.test(S(b.phone_number_id, 40)) ? S(b.phone_number_id, 40) : "", wabaId = ID.test(S(b.waba_id, 40)) ? S(b.waba_id, 40) : "";
  if (!code) return NextResponse.json({ error: "Meta did not hand back the connection — please press the button again." }, { status: 400 });
  try {
    // The code lives five minutes and works once.
    const q = new URLSearchParams({ client_id: app.appId, client_secret: app.secret, code });
    const r = await fetch(`${GRAPH}/oauth/access_token?${q}`, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
    const tok = (await r.json().catch(() => ({}))) as { access_token?: string; error?: { message?: string } };
    if (!tok.access_token) { console.error("[wa-embedded] code", tok.error?.message ?? r.status); return NextResponse.json({ error: "Meta's five minutes for this step passed. Please press the button again." }, { status: 502 }); }
    if (!wabaId) wabaId = wabaOfToken(await debugToken(app, tok.access_token));
    if (!phoneId && wabaId) phoneId = newestPhone((await graph<{ data?: PhoneInfo[] }>(tok.access_token, `${wabaId}/phone_numbers`, { query: { fields: "id,display_phone_number,last_onboarded_time" } })).data ?? [])?.id ?? "";
    if (!phoneId || !wabaId) return NextResponse.json({ error: "Meta did not say which number was chosen — please press the button again and go to the last screen." }, { status: 400 });
    const c = await connectNumber({ ownerId: me.id, phoneId, wabaId, accessToken: tok.access_token, platform: true, appSecret: "", enabled: true });
    if (!c.ok) return NextResponse.json({ error: c.error }, { status: c.status });
    const a = await cloudAccount(me.id);
    return NextResponse.json({ ok: true, account: a ? publicAccount(a) : null, onPhone: c.onPhone, warn: c.warn ?? "", needPin: !!c.needPin });
  } catch (e) {
    console.error("[wa-embedded]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: `Meta did not complete the connection: ${friendlyGraphError(e)}` }, { status: 502 });
  }
}
