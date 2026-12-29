// POST (bearer) { lead_id, as? } → "Send my catalogue" from the CRM chat (lib/wa-catalogue.ts): the products as WhatsApp tap-lists on the
// official number, or as plain text through the QR-linked WhatsApp. Needs the shop's switch "Catalogue and orders on WhatsApp".
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { leadById, resolveScope, addEvent } from "@/lib/crm-server";
import { sendCatalogueTo } from "@/lib/wa-catalogue";

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { lead_id?: unknown; as?: unknown };
  const scope = await resolveScope(me, typeof b.as === "string" ? b.as : null);
  if (!scope) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const lead = await leadById(me.token, String(b.lead_id ?? ""), scope.ownerId);
  if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  if (!/^\+\d{10,15}$/.test(lead.phone) && !/^\d{10,25}$/.test(lead.phone)) return NextResponse.json({ error: "This contact has no WhatsApp number." }, { status: 400 });
  const r = await sendCatalogueTo(scope.ownerId, lead.phone, { staffId: scope.role === "owner" ? null : me.id });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  const label = `🛍️ Catalogue sent (${r.via === "cloud" ? `${r.count} list${r.count > 1 ? "s" : ""}` : "text"})`;
  await addEvent(me.token, scope.ownerId, lead.id, "sent", label).catch(() => undefined);
  if (lead.status === "new") await restAsService(`leads?id=eq.${lead.id}&owner_id=eq.${scope.ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "contacted" }) }).catch(() => undefined);
  return NextResponse.json({ ok: true, text: label, channel: r.via });
}
