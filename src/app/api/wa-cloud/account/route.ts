// WhatsApp Cloud API account (bearer, owner only).
// GET → account (secrets masked) + webhook URL. PUT { phone_number_id, waba_id, access_token?, app_secret?, pin?, enabled?, ai_enabled? } →
// checked with Meta, saved, our webhook set, the number switched on (src/lib/wa-connect.ts). PATCH { enabled?, ai_enabled?, refresh?, register?, pin? }.
// POST { to, text } → test send. DELETE → disconnect.
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { cloudAccount, cloudAccountsByWaba, publicAccount, phoneInfo, sendCloud, friendlyGraphError, graph, logCloud, cardForOwner } from "@/lib/wa-cloud";
import { isOurToken } from "@/lib/wa-app";
import { connectNumber, currencyNote, phoneColumns, switchOn } from "@/lib/wa-connect";
import { PLATFORM_SECRET } from "@/lib/wa-api-calc";
import { qrHasIt } from "@/lib/wa-way";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://shubhora.com";
const S = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const a = await cloudAccount(me.id);
  return NextResponse.json({ account: a ? publicAccount(a) : null, webhook_url: `${SITE}/api/whatsapp/webhook`, verify_token: a?.verify_token ?? "" });
}

export async function PUT(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const cur = await cloudAccount(me.id);
  const phone_number_id = S(b.phone_number_id, 40) || cur?.phone_number_id || "";
  const waba_id = S(b.waba_id, 40) || cur?.waba_id || "";
  const access_token = S(b.access_token, 600) || cur?.access_token || "";
  const app_secret = "app_secret" in b ? S(b.app_secret, 120) : (cur?.app_secret ?? "");
  if (!/^\d{6,25}$/.test(phone_number_id)) return NextResponse.json({ error: "Phone number ID looks wrong (digits only, from Meta → WhatsApp → API setup)." }, { status: 400 });
  if (!access_token) return NextResponse.json({ error: "Access token is required." }, { status: 400 });
  if (waba_id && !/^\d{6,25}$/.test(waba_id)) return NextResponse.json({ error: "WhatsApp Business Account ID looks wrong (digits only, from Meta → WhatsApp → API setup)." }, { status: 400 });
  const pin = S(b.pin, 6);
  if (pin && !/^\d{6}$/.test(pin)) return NextResponse.json({ error: "The two-step PIN has 6 digits." }, { status: 400 });
  // A token of Shubhora's own app (the owner's number, before the one button is open): our webhook and our secret are used.
  const platform = await isOurToken(access_token);
  const c = await connectNumber({ ownerId: me.id, phoneId: phone_number_id, wabaId: waba_id, accessToken: access_token, platform, appSecret: app_secret, pin: pin || undefined,
    enabled: typeof b.enabled === "boolean" ? b.enabled : undefined, ai: typeof b.ai_enabled === "boolean" ? b.ai_enabled : undefined });
  if (!c.ok) return NextResponse.json({ error: c.error }, { status: c.status });
  const a = await cloudAccount(me.id);
  return NextResponse.json({ ok: true, account: a ? publicAccount(a) : null, webhook_url: `${SITE}/api/whatsapp/webhook`, verify_token: a?.verify_token ?? "", onPhone: c.onPhone, hooked: c.hooked, warn: c.warn ?? "", needPin: !!c.needPin });
}

export async function PATCH(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof b.enabled === "boolean") patch.enabled = b.enabled;
  if (typeof b.ai_enabled === "boolean") patch.ai_enabled = b.ai_enabled;
  if (b.ai_enabled === true) {
    const a = await cloudAccount(me.id);
    if (a && (await qrHasIt(me.id, a.display_phone, true).catch(() => false))) return NextResponse.json({ error: "This number is linked by QR too, and that link answers it. Unlink the QR first (WhatsApp → Linked device), then turn this on." }, { status: 409 });
  }
  if (b.register === true) {
    const a = await cloudAccount(me.id), pin = S(b.pin, 6);
    if (!a) return NextResponse.json({ error: "Connect your number first." }, { status: 400 });
    if (pin && !/^\d{6}$/.test(pin)) return NextResponse.json({ error: "The two-step PIN has 6 digits.", needPin: true }, { status: 400 });
    let r: Awaited<ReturnType<typeof switchOn>>;
    try { r = await switchOn(a, await phoneInfo(a.access_token, a.phone_number_id), pin || undefined); } catch (e) { r = { ok: false, error: friendlyGraphError(e) }; }
    if (!r.ok) return NextResponse.json({ error: r.error, needPin: !!r.needPin }, { status: 502 });
    b.refresh = true;
  }
  if (b.refresh === true) {
    const a = await cloudAccount(me.id);
    if (a) { try { const i = await phoneInfo(a.access_token, a.phone_number_id); Object.assign(patch, { ...phoneColumns(i), last_error: await currencyNote(a.access_token, a.waba_id, i) }); } catch (e) { patch.last_error = friendlyGraphError(e); } }
  }
  await restAsService(`wa_cloud_accounts?owner_id=eq.${me.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch) });
  const a = await cloudAccount(me.id);
  return NextResponse.json({ ok: true, account: a ? publicAccount(a) : null });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const a = await cloudAccount(me.id);
  if (!a) return NextResponse.json({ error: "Connect your Cloud API account first." }, { status: 400 });
  const b = await request.json().catch(() => ({}));
  const to = String(b.to ?? "").replace(/[^0-9]/g, ""); const text = S(b.text, 1000) || "✅ Shubhora WhatsApp API is connected. (test message)";
  if (to.length < 10) return NextResponse.json({ error: "Enter a valid number with country code, e.g. 919876543210." }, { status: 400 });
  try {
    const id = b.template ? await sendCloud(a, to, { template: S(b.template, 512), lang: S(b.lang, 10) || "en_US" }) : await sendCloud(a, to, { text });
    const card = await cardForOwner(me.id);
    if (id) await logCloud({ ownerId: me.id, cardId: card?.id ?? null, phone: "+" + (to.length === 10 ? "91" + to : to), waId: id, direction: "out", sender: "owner", text: b.template ? `[template ${b.template}]` : text });
    return NextResponse.json({ ok: true, id });
  } catch (e) { return NextResponse.json({ error: friendlyGraphError(e) }, { status: 502 }); }
}

export async function DELETE(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const a = await cloudAccount(me.id);
  await restAsService(`wa_cloud_accounts?owner_id=eq.${me.id}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  // Our app stops hearing this account at Meta too — unless another login here still has a number of the same account.
  if (a?.waba_id && a.app_secret === PLATFORM_SECRET && !(await cloudAccountsByWaba(a.waba_id)).length) await graph(a.access_token, `${a.waba_id}/subscribed_apps`, { method: "DELETE" }).catch(() => null);
  return NextResponse.json({ ok: true });
}
