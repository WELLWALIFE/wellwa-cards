// POST (bearer) { lead_id, as?, text?, imageUrl?, fileUrl?, fileName?, template_id? } → send from the
// owner's WhatsApp via their bridge worker (agents send through the owner's number). Bot mutes 15 min.
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { leadById, waPlanExpiry, ownerPlanExpiry, bridge, addEvent, fillTemplate, cardLink, resolveScope } from "@/lib/crm-server";
import { businessContext } from "@/lib/reviews-server";
import { cloudAccount, sendCloud, logCloud, friendlyGraphError } from "@/lib/wa-cloud";
import { isBsuid } from "@/lib/wa-api-calc";
import { wayFor } from "@/lib/wa-way";
import { serviceExpiry } from "@/lib/single-services-server";
import { checkLinkFor, CHECK_TASK } from "@/lib/check-link";

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const scope = await resolveScope(me, typeof b.as === "string" ? b.as : null);
  if (!scope) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const lead = await leadById(me.token, String(b.lead_id ?? ""), scope.ownerId);
  if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  const cloud = await cloudAccount(scope.ownerId);
  // A person who hides the number behind a username can still be answered over the official API (by Meta's own id for them).
  if (!/^\+\d{10,15}$/.test(lead.phone) && !(cloud?.enabled && isBsuid(lead.phone))) return NextResponse.json({ error: "This contact's number is hidden by WhatsApp — reply from your phone." }, { status: 400 });
  let text = typeof b.text === "string" ? b.text.trim().slice(0, 3000) : "";
  const https = (v: unknown) => (typeof v === "string" && /^https:\/\//.test(v) ? v.slice(0, 500) : undefined);
  // A sticker of the shop's own pack (lib/stickers.ts): a real sticker over the official API, a picture over a linked phone.
  const stickerUrl = https(b.stickerUrl) && /\/media\/poster\/[^/]+\/stickers\/sticker-\d+\.webp(\?|$)/.test(String(b.stickerUrl)) && String(b.stickerUrl).includes(`/poster/${scope.ownerId}/`) ? https(b.stickerUrl) : undefined;
  const imageUrl = https(b.imageUrl) ?? stickerUrl, documentUrl = https(b.fileUrl), videoUrl = https(b.videoUrl);
  const fileName = typeof b.fileName === "string" ? b.fileName.slice(0, 80) : undefined;
  if (!text && !imageUrl && !documentUrl && !videoUrl) return NextResponse.json({ error: "Type a message first." }, { status: 400 });
  // The lead's own Google check link (lib/check-link.ts): filled in here, and a call task an hour on — closed by itself when the
  // customer runs the check, so a task still open means "call and do it with them".
  const checkLink = /\{checklink\}/i.test(text);
  if (checkLink) text = text.replace(/\{checklink\}/gi, checkLinkFor(lead.id));
  if (text.includes("{")) {
    const ctx = await businessContext(scope.ownerId);
    text = fillTemplate(text, lead, { name: ctx.name, phone: ctx.phone, card: await cardLink(scope.ownerId) });
  }
  // Official Cloud API connected → send through it (no bridge needed). When a number is linked by QR as well, the customer is
  // answered on the line they wrote to (lib/wa-way.ts).
  if (cloud?.enabled && (isBsuid(lead.phone) || (await wayFor(scope.ownerId, lead.phone, true)) === "cloud")) {
    try {
      const id = stickerUrl ? await sendCloud(cloud, lead.phone, { stickerUrl }) : imageUrl ? await sendCloud(cloud, lead.phone, { imageUrl, caption: text }) : videoUrl ? await sendCloud(cloud, lead.phone, { videoUrl, caption: text }) : documentUrl ? await sendCloud(cloud, lead.phone, { documentUrl, fileName, caption: text }) : await sendCloud(cloud, lead.phone, { text });
      const label = stickerUrl ? "🏷️ Sticker" : imageUrl ? `📷 ${text || "Photo"}` : videoUrl ? `🎬 ${text || "Video"}` : documentUrl ? `📄 ${fileName || "Document"}${text ? ` — ${text}` : ""}` : text;
      if (id) await logCloud({ ownerId: scope.ownerId, cardId: lead.card_id, phone: lead.phone, waId: id, direction: "out", sender: "owner", text: label, sentBy: scope.role === "owner" ? null : me.id });
      if (typeof b.template_id === "string" && /^[0-9a-f-]{36}$/i.test(b.template_id)) await restAsService(`rpc/wa_template_used`, { method: "POST", body: JSON.stringify({ p_id: b.template_id, p_owner: scope.ownerId }) }).catch(() => {});
      await addEvent(me.token, scope.ownerId, lead.id, "sent", label);
      if (checkLink) await checkTask(lead, me.id);
      if (lead.status === "new") await restAsService(`leads?id=eq.${lead.id}&owner_id=eq.${scope.ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "contacted" }) });
      return NextResponse.json({ ok: true, text: label, channel: "cloud" });
    } catch (e) { return NextResponse.json({ error: friendlyGraphError(e) }, { status: 502 }); }
  }
  // A plan, or the CRM bought alone (single service, 28 Nov 2026).
  const exp = (scope.role === "owner" ? await waPlanExpiry(me.token) : await ownerPlanExpiry(scope.ownerId)) ?? (await serviceExpiry(scope.ownerId, "crm"));
  if (!exp) return NextResponse.json({ error: "Sending from the app opens with the Growth Plan, or with the CRM alone. See My plan.", code: "plan_expired" }, { status: 402 });
  const r = await bridge(scope.ownerId, exp, "send", { to: lead.phone, text, imageUrl, videoUrl, documentUrl, fileName, asOwner: true, sentBy: scope.role === "owner" ? undefined : me.id });
  if (!r.ok) {
    const msg = r.data.error === "not connected" ? "WhatsApp is not connected: open Connections → WhatsApp and link it." : r.data.error === "bridge_offline" ? "WhatsApp service is offline right now." : String(r.data.error ?? "Send failed.");
    return NextResponse.json({ error: msg }, { status: r.status === 409 ? 409 : 502 });
  }
  if (typeof b.template_id === "string" && /^[0-9a-f-]{36}$/i.test(b.template_id)) {
    await restAsService(`rpc/wa_template_used`, { method: "POST", body: JSON.stringify({ p_id: b.template_id, p_owner: scope.ownerId }) }).catch(() => {});
  }
  await addEvent(me.token, scope.ownerId, lead.id, "sent", imageUrl ? `📷 ${text || "Photo"}` : videoUrl ? `🎬 ${text || "Video"}` : documentUrl ? `📄 ${fileName || "Document"}` : text);
  if (checkLink) await checkTask(lead, me.id);
  if (lead.status === "new") await restAsService(`leads?id=eq.${lead.id}&owner_id=eq.${scope.ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "contacted" }) });
  return NextResponse.json({ ok: true, text: imageUrl ? `📷 ${text || "Photo"}` : videoUrl ? `🎬 ${text || "Video"}` : documentUrl ? `📄 ${fileName || "Document"}${text ? ` — ${text}` : ""}` : text });
}

/** "Call if the Google check is not done" an hour after the link went — for the agent the lead is assigned to (else whoever sent it). */
async function checkTask(lead: { id: string; owner_id: string; assigned_to: string | null; name: string }, sender: string) {
  const open = await restAsService<{ id: string }[]>(`crm_tasks?lead_id=eq.${lead.id}&title=eq.${encodeURIComponent(CHECK_TASK)}&done_at=is.null&select=id&limit=1`).catch(() => null);
  if (open?.data?.length) return;
  await restAsService("crm_tasks", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
    owner_id: lead.owner_id, lead_id: lead.id, assigned_to: lead.assigned_to ?? sender, created_by: sender, kind: "call", source: "auto",
    title: CHECK_TASK, text: `Google check link sent to ${lead.name || "the customer"}. Not checked yet: call and do the check with them on the phone.`,
    due_at: new Date(Date.now() + 3600_000).toISOString() }) }).catch(() => null);
}
