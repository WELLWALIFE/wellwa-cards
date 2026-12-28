// A customer's form of "More tools" (/f/<name>/<kind>[/<id>]): a complaint, a name for an event, feedback answers, joining a
// course, applying for a job. POST { username, kind, id?, values, hi, website (honeypot) } → { ok }. Public: same-origin, rate-limited.
// The record is kept for the owner's tool and the owner is told. A customer also lands in Customers (one lead per mobile number); somebody
// who applies for a job or asks for leave does not: they are not customers, and offers and festival wishes go to that list.
import { NextResponse } from "next/server";
import { clientKey, rateLimited, sameOrigin } from "@/lib/api-security";
import { restAsService } from "@/lib/poster-server";
import { shopOpen } from "@/lib/mobile-server";
import { publicCard } from "@/lib/public-name";
import { mergeIntoLead } from "@/lib/lead-in";
import { notify } from "@/lib/notify";
import { BIZ, cleanRecord, type BizRecord } from "@/lib/biz";

/** A name can bring others along ("How many people"): each of them takes a seat. */
const people = (v: unknown) => Math.max(1, Math.round(Number(v) || 1));

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 20_000) return NextResponse.json({ error: "Too long." }, { status: 413 });
  const b = (await request.json().catch(() => null)) as { username?: unknown; kind?: unknown; id?: unknown; values?: unknown; website?: unknown; by?: unknown; hi?: unknown } | null;
  if (!b || b.website) return NextResponse.json({ ok: true });   // honeypot
  const no = (status: number, en: string, hi: string) => NextResponse.json({ error: b.hi === true ? hi : en }, { status });
  const name = String(b.username ?? "").trim().toLowerCase().slice(0, 60), kind = String(b.kind ?? "").slice(0, 20);
  // One address can stand for many people: the guests of a restaurant on its Wi-Fi, nearly everybody on mobile data. With six forms in ten
  // minutes (until 28 Dec 2026) the seventh guest's order was refused.
  if (rateLimited(clientKey(request, "biz-form"), 150, 10 * 60_000) || rateLimited(clientKey(request, `biz-form:${name}:${kind}`), kind === "table" ? 90 : 30, 10 * 60_000))
    return no(429, "Please try again in a few minutes.", "कुछ मिनट बाद दोबारा कोशिश करें।");
  const gone = () => no(404, "Not found.", "यह page नहीं मिला।");
  const top = BIZ[kind];
  if (!name || !top || (!top.ownPublic && !top.child)) return gone();
  const card = await publicCard(name);
  if (!card || !(await shopOpen(card.owner_id))) return gone();
  const o = card.owner_id;
  let parent: BizRecord | null = null;
  if (top.child) {
    const id = String(b.id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return gone();
    parent = (await restAsService<BizRecord[]>(`biz_records?id=eq.${id}&owner_id=eq.${o}&kind=eq.${top.kind}&select=*&limit=1`)).data?.[0] ?? null;
    if (!parent) return gone();
    if (parent.status !== top.statuses[0][0]) return no(409, "This is closed now. Please contact us directly.", "ये अब बंद है। कृपया सीधे संपर्क करें।");
  }
  const app = top.child ? BIZ[top.child] : top;
  const c = cleanRecord(app, b.values, { pub: true });
  if (!c.ok) return no(400, c.error, c.hi);
  const seats = Number(parent?.data?.seats) || 0;
  if (parent && seats > 0) {
    const names = (await restAsService<{ data: { count?: number } | null }[]>(`biz_records?owner_id=eq.${o}&parent_id=eq.${parent.id}&select=data&limit=1000`)).data ?? [];
    const left = seats - names.reduce((n, x) => n + people(x.data?.count), 0);
    if (left <= 0) return no(409, "Sorry, all the seats are taken.", "माफ़ करें, सारी सीटें भर गई हैं।");
    if (people(c.rec.data.count) > left) return no(409, `Only ${left} ${left === 1 ? "seat is" : "seats are"} left.`, `सिर्फ़ ${left} ${left === 1 ? "सीट बची है" : "सीटें बची हैं"}।`);
  }
  // A referral: the link carried the person who sent it (?by=<their record>) — kept only when that record is of this same offer.
  let byName = "";
  if (app.kind === "refer_join" && parent && /^[0-9a-f-]{36}$/i.test(String(b.by ?? ""))) {
    const from = (await restAsService<BizRecord[]>(`biz_records?id=eq.${String(b.by)}&owner_id=eq.${o}&kind=eq.refer_join&parent_id=eq.${parent.id}&select=id,person,phone&limit=1`)).data?.[0];
    if (from && from.phone !== c.rec.phone) { byName = from.person || from.phone; c.rec.data.by = from.id; c.rec.data.byName = byName; }
  }
  const r = await restAsService<{ id: string }[]>("biz_records?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...c.rec, owner_id: o, kind: app.kind, parent_id: parent?.id ?? null }) });
  if (!r.ok) return no(500, "Could not send just now. Please try again.", "अभी नहीं गया। दोबारा कोशिश करें।");
  const newId = Array.isArray(r.data) ? r.data[0]?.id : undefined;
  const what = parent ? `${top.oneEn}: ${parent.title}` : `${top.oneEn}: ${c.rec.title}`;
  const text = `${top.emoji} ${what}${byName ? ` — brought by ${byName}` : ""}`.slice(0, 300);
  if (top.group === "customers" && c.rec.phone && !(await mergeIntoLead(o, c.rec.phone, text, { name: c.rec.person, tag: top.kind }))) {
    await restAsService("leads", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ card_id: card.id, owner_id: o, name: c.rec.person || "Website visitor", phone: c.rec.phone, email: "", message: text, source: "form", src: `tool-${top.kind}`, tags: [top.kind] }) }).catch(() => undefined);
  }
  await notify(o, "new_lead", { title: `${top.emoji} New ${app.oneEn}: ${c.rec.person || c.rec.phone || "someone"}`, body: `${what}${byName ? ` — brought by ${byName}` : ""}`.slice(0, 160), path: `/poster/biz/${top.kind}`, channels: ["push"] }).catch(() => undefined);
  // Only a referral gives the id back: it is the new person's own link (?by=<id>).
  return NextResponse.json({ ok: true, ...(app.kind === "refer_join" && newId ? { id: newId } : {}) });
}
