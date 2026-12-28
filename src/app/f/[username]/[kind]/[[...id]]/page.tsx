// The customer's page of a "More tools" record or form: /f/<name>/ticket (a complaint), /f/<name>/event/<id>, /f/<name>/survey/<id>,
// /f/<name>/course/<id>, /f/<name>/job/<id>. No login. Shows what the owner marked to show and the public boxes of that tool; the form posts to
// api/f. Never indexed. The link is made to be sent on WhatsApp, so its preview there says what it is and whose (it said "Shubhora — Software
// that runs your business online" until 28 Dec 2026).
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { restAsService } from "@/lib/poster-server";
import { shopOpen } from "@/lib/mobile-server";
import { publicCard } from "@/lib/public-name";
import { NO_PAPER, sharePreview } from "@/lib/share-preview";
import { BIZ, asks, calendarLink, questionsOf, type BizRecord } from "@/lib/biz";
import { cut } from "@/lib/cut";
import { BizPublicForm } from "@/components/biz/public-form";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ username: string; kind: string; id?: string[] }>; searchParams: Promise<{ by?: string | string[] }> };

const nice = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "long", year: "numeric" });

/** What the link is about: the business, the tool, its record, and the lines the owner shows. null = not found. */
const look = cache(async (name: string, kind: string, id: string) => {
  const top = BIZ[kind];
  if (!top || (!top.ownPublic && !top.child)) return null;
  const card = await publicCard(name);
  if (!card || !(await shopOpen(card.owner_id))) return null;
  const hi = card.data?.language !== "en";
  let rec: BizRecord | null = null;
  if (top.child) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    rec = (await restAsService<BizRecord[]>(`biz_records?id=eq.${id}&owner_id=eq.${card.owner_id}&kind=eq.${top.kind}&select=*&limit=1`)).data?.[0] ?? null;
    if (!rec) return null;
  }
  const shown = rec ? top.fields.filter((f) => f.show).map((f) => {
    const v = f.col === "amount" ? rec!.amount_paise : f.col === "day" ? rec!.day : rec!.data?.[f.key];
    if (v === null || v === undefined || v === "") return null;
    const text = f.type === "money" ? (Number(v) > 0 ? `₹${(Number(v) / 100).toLocaleString("en-IN")}` : hi ? "मुफ़्त" : "Free") : f.type === "date" ? nice(String(v)) : String(v);
    return { label: (hi ? f.hi : f.en).replace(/\s*₹.*$/, ""), text, long: f.type === "long" };
  }).filter((x): x is { label: string; text: string; long: boolean } => !!x) : [];
  return { card, top, rec, hi, shown, biz: (card.data?.company || card.data?.name || "").trim() };
});

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await params;
  const x = await look(p.username, p.kind, p.id?.[0] ?? "");
  if (!x) return NO_PAPER;
  const does = asks(x.top, x.hi);
  const title = [x.rec?.title || does, x.biz].filter(Boolean).join(" — ");
  const description = cut([x.rec ? does : "", ...x.shown.map((s) => (s.long ? s.text : `${s.label}: ${s.text}`))].filter(Boolean).join(" · ").replace(/\s+/g, " ") || x.biz || title, 180);
  return sharePreview(title, description, x.biz, x.card.username);
}

export default async function BizPublic({ params, searchParams }: P) {
  const p = await params;
  const byRaw = (await searchParams).by; const by = typeof byRaw === "string" && /^[0-9a-f-]{36}$/i.test(byRaw) ? byRaw : "";
  const x = await look(p.username, p.kind, p.id?.[0] ?? "");
  if (!x) notFound();
  const { card, top, rec, hi, shown, biz } = x;
  const app = top.child ? BIZ[top.child] : top;
  // A referral link: who sent it (their name only), when that person is of this same offer.
  const sender = by && rec && top.kind === "refer" ? (await restAsService<{ person: string }[]>(`biz_records?id=eq.${by}&owner_id=eq.${card.owner_id}&kind=eq.refer_join&parent_id=eq.${rec.id}&select=person&limit=1`)).data?.[0]?.person ?? "" : "";
  const open = !rec || rec.status === top.statuses[0][0];
  return (
    <main className="min-h-screen bg-neutral-100 px-3 py-6">
      <div className="mx-auto max-w-[520px] space-y-3">
        <div className="rounded-2xl bg-white p-5 shadow">
          {biz && <p className="text-sm font-semibold text-neutral-500">{biz}</p>}
          <h1 className="mt-0.5 text-2xl font-bold leading-tight text-black">{rec ? rec.title : hi ? top.pubHi : top.pubEn}</h1>
          {sender && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[15px] font-semibold text-amber-900">🎁 {hi ? `${sender} ने आपको ये offer भेजा है` : `${sender} sent you this offer`}</p>}
          {shown.length > 0 && <dl className="mt-3 space-y-1.5 text-[15px] text-black">
            {shown.map((s) => s.long ? <p key={s.label} className="whitespace-pre-line pt-1 text-neutral-700">{s.text}</p> : <div key={s.label} className="flex gap-2"><dt className="w-28 shrink-0 text-neutral-500">{s.label}</dt><dd className="font-semibold">{s.text}</dd></div>)}
          </dl>}
          {top.kind === "event" && rec?.day && <div className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
            <a href={calendarLink(rec.title, rec.day, String(rec.data?.place ?? ""), String(rec.data?.time ?? ""))} target="_blank" rel="noreferrer" className="rounded-full border border-neutral-300 px-3 py-1.5 text-black">📅 {hi ? "Calendar में जोड़ें" : "Add to my calendar"}</a>
            {String(rec.data?.place ?? "").trim() && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(rec.data?.place))}`} target="_blank" rel="noreferrer" className="rounded-full border border-neutral-300 px-3 py-1.5 text-black">📍 {hi ? "रास्ता देखें" : "See it on the map"}</a>}
          </div>}
        </div>
        <div className="rounded-2xl bg-white p-5 shadow">
          {open
            ? <BizPublicForm username={card.username} kind={top.kind} id={rec?.id} by={sender ? by : undefined} fields={app.fields.filter((f) => f.pub)} questions={top.kind === "survey" && rec ? questionsOf(rec) : undefined} button={(hi ? top.pubHi : top.pubEn) ?? "Send"} hi={hi} />
            : <p className="py-4 text-center font-semibold text-neutral-600">{hi ? "ये अब बंद है। कृपया सीधे संपर्क करें।" : "This is closed now. Please contact us directly."}</p>}
        </div>
        <p className="text-center text-[11px] text-neutral-400">Made with Shubhora · shubhora.com</p>
      </div>
    </main>
  );
}
