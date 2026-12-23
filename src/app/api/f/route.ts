// A customer's form of "More tools" (/f/<username>/<kind>[/<id>]): a complaint, a name for an event, feedback answers, joining a
// course, applying for a job. POST { username, kind, id?, values, website (honeypot) } → { ok }. Public: same-origin, rate-limited.
// The record is kept for the owner's tool, the person also lands in Customers (one lead per mobile number), and the owner is told.
import { NextResponse } from "next/server";
import { clientKey, rateLimited, sameOrigin } from "@/lib/api-security";
import { restAsService } from "@/lib/poster-server";
import { shopOpen } from "@/lib/mobile-server";
import { mergeIntoLead } from "@/lib/lead-in";
import { notify } from "@/lib/notify";
import { BIZ, cleanRecord, type BizRecord } from "@/lib/biz";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  if (rateLimited(clientKey(request, "biz-form"), 6, 10 * 60_000)) return NextResponse.json({ error: "Please try again in a few minutes." }, { status: 429 });
  if (Number(request.headers.get("content-length") ?? 0) > 20_000) return NextResponse.json({ error: "Too long." }, { status: 413 });
  const b = (await request.json().catch(() => null)) as { username?: unknown; kind?: unknown; id?: unknown; values?: unknown; website?: unknown; by?: unknown } | null;
  if (!b || b.website) return NextResponse.json({ ok: true });   // honeypot
  const username = String(b.username ?? "").trim().toLowerCase().slice(0, 40);
  const top = BIZ[String(b.kind ?? "")];
  if (!username || !top || (!top.ownPublic && !top.child)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const card = (await restAsService<{ id: string; owner_id: string; active: boolean }[]>(`cards?username=eq.${encodeURIComponent(username)}&select=id,owner_id,active&limit=1`)).data?.[0];
  if (!card?.active || !(await shopOpen(card.owner_id))) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const o = card.owner_id;
  let parent: BizRecord | null = null;
  if (top.child) {
    const id = String(b.id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
    parent = (await restAsService<BizRecord[]>(`biz_records?id=eq.${id}&owner_id=eq.${o}&kind=eq.${top.kind}&select=*&limit=1`)).data?.[0] ?? null;
    if (!parent) return NextResponse.json({ error: "Not found." }, { status: 404 });
    if (parent.status !== top.statuses[0][0]) return NextResponse.json({ error: "This is closed now. Please contact us directly." }, { status: 409 });
    const seats = Number(parent.data?.seats) || 0;
    if (seats > 0) {
      const taken = (await restAsService<{ id: string }[]>(`biz_records?owner_id=eq.${o}&parent_id=eq.${parent.id}&select=id&limit=${seats + 1}`)).data?.length ?? 0;
      if (taken >= seats) return NextResponse.json({ error: "Sorry, all the seats are taken." }, { status: 409 });
    }
  }
  const app = top.child ? BIZ[top.child] : top;
  const c = cleanRecord(app, b.values, { pub: true });
  if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 });
  // A referral: the link carried the person who sent it (?by=<their record>) — kept only when that record is of this same offer.
  let byName = "";
  if (app.kind === "refer_join" && parent && /^[0-9a-f-]{36}$/i.test(String(b.by ?? ""))) {
    const from = (await restAsService<BizRecord[]>(`biz_records?id=eq.${String(b.by)}&owner_id=eq.${o}&kind=eq.refer_join&parent_id=eq.${parent.id}&select=id,person,phone&limit=1`)).data?.[0];
    if (from && from.phone !== c.rec.phone) { byName = from.person || from.phone; c.rec.data.by = from.id; c.rec.data.byName = byName; }
  }
  const r = await restAsService<{ id: string }[]>("biz_records?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...c.rec, owner_id: o, kind: app.kind, parent_id: parent?.id ?? null }) });
  if (!r.ok) return NextResponse.json({ error: "Could not send just now. Please try again." }, { status: 500 });
  const newId = Array.isArray(r.data) ? r.data[0]?.id : undefined;
  const what = parent ? `${top.oneEn}: ${parent.title}` : `${top.oneEn}: ${c.rec.title}`;
  const text = `${top.emoji} ${what}${byName ? ` — brought by ${byName}` : ""}`.slice(0, 300);
  if (c.rec.phone && !(await mergeIntoLead(o, c.rec.phone, text, { tag: top.kind }))) {
    await restAsService("leads", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ card_id: card.id, owner_id: o, name: c.rec.person || "Website visitor", phone: c.rec.phone, email: "", message: text, source: "form", src: `tool-${top.kind}`, tags: [top.kind] }) }).catch(() => undefined);
  }
  await notify(o, "new_lead", { title: `${top.emoji} New ${app.oneEn}: ${c.rec.person || c.rec.phone || "someone"}`, body: `${what}${byName ? ` — brought by ${byName}` : ""}`.slice(0, 160), path: `/poster/biz/${top.kind}`, channels: ["push"] }).catch(() => undefined);
  // Only a referral gives the id back: it is the new person's own link (?by=<id>).
  return NextResponse.json({ ok: true, ...(app.kind === "refer_join" && newId ? { id: newId } : {}) });
}
