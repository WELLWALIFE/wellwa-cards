// Broadcast campaigns (approved template → many leads). GET → list; ?preview=1 → count of the audience; ?report=<id> → the campaign's
// report (delivered, read, replied, who failed and why). POST → create (+ queue items). PATCH { id, action: "cancel" | "retry" }.
// "retry" queues the failed numbers again for tomorrow 10:00 IST (only Meta's moment errors; never a customer who said no) — nothing is
// retried on its own: the owner presses it, per campaign. Delivery happens in bridge/wa-broadcast.mjs (pm2 cron, every minute) so the API
// stays fast and Meta rate limits are respected.
import { NextResponse } from "next/server";
import { userFromRequest, restAsService, restAsUser } from "@/lib/poster-server";
import { cloudAccount } from "@/lib/wa-cloud";
import { cleanAudience, segmentLeads, needsFacts, lastBuyMap, last10, campaignReport, retryable, nextMorningIST, type Audience, type Facts, type SegLead, type Item } from "@/lib/wa-segment";

const S = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);

/** The shop's books, read only when the audience asks for purchases or udhaar (two more reads; a stage/tag campaign pays nothing). */
async function factsFor(ownerId: string, aud: Audience, leads: SegLead[]): Promise<Facts> {
  if (!needsFacts(aud)) return { lastBuy: new Map(), due: new Set() };
  const [bills, sales, due] = await Promise.all([
    restAsService<{ customer_phone: string; created_at: string }[]>(`ms_bills?owner_id=eq.${ownerId}&kind=eq.sale&status=neq.cancelled&customer_phone=neq.&select=customer_phone,created_at&order=created_at.desc&limit=5000`),
    restAsService<{ lead_id: string; sold_at: string }[]>(`crm_sales?owner_id=eq.${ownerId}&select=lead_id,sold_at&order=sold_at.desc&limit=5000`),
    restAsService<{ customer_phone: string }[]>(`ms_bills?owner_id=eq.${ownerId}&kind=eq.sale&status=eq.open&balance_paise=gt.0&customer_phone=neq.&select=customer_phone&limit=5000`),
  ]);
  return { lastBuy: lastBuyMap(list(bills), list(sales), leads), due: new Set(list(due).map((r) => last10(r.customer_phone))) };
}
const LEADS_Q = "leads?select=id,name,phone,city,status,tags,opted_out&limit=5000";
async function targetsOf(me: { id: string; token: string }, aud: Audience) {
  const leads = list(await restAsUser<SegLead[]>(me.token, LEADS_Q));
  return segmentLeads(leads, aud, await factsFor(me.id, aud, leads));
}

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const u = new URL(request.url), p = u.searchParams;
  if (p.get("preview") === "1") {
    const aud = cleanAudience({ all: p.get("all"), stages: (p.get("stages") ?? "").split(",").filter(Boolean), tags: (p.get("tags") ?? "").split(",").filter(Boolean), city: p.get("city") ?? "", bought: p.get("bought") ?? "", udhaar: p.get("udhaar") });
    return NextResponse.json({ count: (await targetsOf(me, aud)).length });
  }
  const rep = p.get("report");
  if (rep) {
    if (!/^[0-9a-f-]{36}$/i.test(rep)) return NextResponse.json({ error: "Bad id." }, { status: 400 });
    const b = list(await restAsUser<{ id: string; created_at: string }[]>(me.token, `wa_broadcasts?id=eq.${rep}&select=id,created_at`))[0];
    if (!b) return NextResponse.json({ error: "No such campaign." }, { status: 404 });
    const items = list(await restAsService<Item[]>(`wa_broadcast_items?broadcast_id=eq.${rep}&owner_id=eq.${me.id}&select=phone,name,status,error&limit=20000`));
    // Who wrote back: any message in from one of these numbers after the campaign began (the official number's chats are in wa_messages).
    const since = encodeURIComponent(b.created_at);
    const replies = items.length ? list(await restAsService<{ phone: string }[]>(`wa_messages?owner_id=eq.${me.id}&direction=eq.in&sent_at=gte.${since}&select=phone&limit=20000`)).map((r) => r.phone) : [];
    return NextResponse.json({ report: campaignReport(items, replies) });
  }
  const r = await restAsUser<Record<string, unknown>[]>(me.token, "wa_broadcasts?select=*&order=created_at.desc&limit=50");
  return NextResponse.json({ broadcasts: list(r) });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const a = await cloudAccount(me.id);
  if (!a || !a.enabled) return NextResponse.json({ error: "Broadcasts need the official WhatsApp API — connect it in WhatsApp → Business API." }, { status: 400 });
  const b = await request.json().catch(() => ({}));
  const name = S(b.name, 80), template_name = S(b.template_name, 512), template_lang = S(b.template_lang, 10) || "en";
  if (!name || !template_name) return NextResponse.json({ error: "Campaign name and template are required." }, { status: 400 });
  const params = (Array.isArray(b.params) ? b.params : []).slice(0, 10).map((p: Record<string, unknown>) => ({ source: ["name", "city", "phone", "custom"].includes(String(p.source)) ? String(p.source) : "custom", value: S(p.value, 200) }));
  const aud = cleanAudience(b.audience);
  const targets = await targetsOf(me, aud);
  if (!targets.length) return NextResponse.json({ error: "No leads match this audience (or none have a valid number)." }, { status: 400 });
  const scheduled_at = typeof b.scheduled_at === "string" && !Number.isNaN(Date.parse(b.scheduled_at)) && Date.parse(b.scheduled_at) > Date.now() ? new Date(b.scheduled_at).toISOString() : null;
  const header_image = typeof b.header_image === "string" && /^https:\/\//.test(b.header_image) ? b.header_image.slice(0, 500) : "";
  const created = await restAsService<{ id: string }[]>("wa_broadcasts?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: me.id, name, template_name, template_lang, header_image, params, audience: aud, status: scheduled_at ? "scheduled" : "sending", scheduled_at, total: targets.length }) });
  const id = Array.isArray(created.data) ? created.data[0]?.id : null;
  if (!id) return NextResponse.json({ error: created.text.slice(0, 200) || "Could not create (run migration 0039?)." }, { status: 502 });
  let queued = 0;
  for (let i = 0; i < targets.length; i += 500) {
    const part = targets.slice(i, i + 500);
    const r = await restAsService("wa_broadcast_items", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(part.map((l) => ({ broadcast_id: id, owner_id: me.id, lead_id: l.id, phone: l.phone, name: l.name || "" }))) });
    if (r.ok) queued += part.length;
  }
  // The campaign says how many are really queued (an insert the database refused is not "sent later", it is not there).
  if (queued !== targets.length) await restAsService(`wa_broadcasts?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ total: queued }) });
  return NextResponse.json({ ok: true, id, total: queued, scheduled_at });
}

export async function PATCH(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/i.test(String(b.id))) return NextResponse.json({ error: "Bad id." }, { status: 400 });
  if (b.action === "cancel") {
    await restAsUser(me.token, `wa_broadcasts?id=eq.${b.id}&status=in.(scheduled,sending,draft)`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "cancelled", finished_at: new Date().toISOString() }) });
    await restAsService(`wa_broadcast_items?broadcast_id=eq.${b.id}&owner_id=eq.${me.id}&status=eq.queued`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "failed", error: "cancelled" }) });
  }
  if (b.action === "retry") {
    const own = list(await restAsUser<{ id: string; status: string }[]>(me.token, `wa_broadcasts?id=eq.${b.id}&select=id,status`))[0];
    if (!own) return NextResponse.json({ error: "No such campaign." }, { status: 404 });
    if (!["done", "failed", "cancelled"].includes(own.status)) return NextResponse.json({ error: "This campaign is still going — retry when it is done." }, { status: 400 });
    const failed = list(await restAsService<{ id: string; error: string | null }[]>(`wa_broadcast_items?broadcast_id=eq.${b.id}&owner_id=eq.${me.id}&status=eq.failed&select=id,error&limit=20000`));
    const again = failed.filter((i) => retryable(i.error)).map((i) => i.id);
    if (!again.length) return NextResponse.json({ error: "Nothing to retry: these failures were the customer's no, the owner's stop, or a number not on WhatsApp." }, { status: 400 });
    const when = nextMorningIST();
    for (let i = 0; i < again.length; i += 300) await restAsService(`wa_broadcast_items?owner_id=eq.${me.id}&id=in.(${again.slice(i, i + 300).join(",")})`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "queued", error: null, wa_msg_id: null, updated_at: new Date().toISOString() }) });
    await restAsService(`wa_broadcasts?id=eq.${b.id}&owner_id=eq.${me.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "scheduled", scheduled_at: when, finished_at: null, failed: failed.length - again.length }) });
    return NextResponse.json({ ok: true, retry: again.length, scheduled_at: when });
  }
  return NextResponse.json({ ok: true });
}
