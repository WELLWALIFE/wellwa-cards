// The customer's page for a quotation (the link in the WhatsApp message): /q/<id>?k=<key> — what was quoted, the total, the PDF,
// and "Accept" / "No, thank you". No login; the key is a signature of the id (lib/quote-link.ts). Not indexed.
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { restAsService } from "@/lib/poster-server";
import { QUOTE_COLS, type QuoteRow } from "@/lib/crm-pro3";
import { istToday, quoteKeyOk } from "@/lib/quote-link";
import { quoteAnswerOf, quoteOpen } from "@/lib/crm-forecast";
import { QuoteAnswer } from "@/components/crm/quote-answer";
import { shopName } from "@/lib/jobs-server";
import { NO_PAPER, paperPreview } from "@/lib/share-preview";

export const dynamic = "force-dynamic";
const rs = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
type P = { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> };

const find = cache(async (id: string, k?: string): Promise<QuoteRow | null> => {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !k || !quoteKeyOk(id, k)) return null;
  return (await restAsService<QuoteRow[]>(`crm_quotes?id=eq.${id}&select=${QUOTE_COLS}&limit=1`)).data?.[0] ?? null;
});

export async function generateMetadata({ params, searchParams }: P): Promise<Metadata> {
  const q = await find((await params).id, (await searchParams).k);
  if (!q) return NO_PAPER;
  return paperPreview(q.owner_id, `Quotation ${q.number}`, await shopName(q.owner_id), { en: "See it and say yes or no.", hi: "देखें और हाँ या ना बताएँ।" });
}

export default async function CustomerQuote({ params, searchParams }: P) {
  const { id } = await params;
  const { k = "" } = await searchParams;
  const q = await find(id, k);
  if (!q) notFound();
  const [card, events] = await Promise.all([
    restAsService<{ data: { company?: string; name?: string } | null }[]>(`cards?owner_id=eq.${q.owner_id}&select=data&limit=1`),
    restAsService<{ text: string }[]>(`lead_events?lead_id=eq.${q.lead_id}&kind=eq.quote&select=text&order=created_at.desc&limit=40`),
  ]);
  const shop = (card.data?.[0]?.data?.company || card.data?.[0]?.data?.name || "").trim();
  const today = istToday();
  const answer = quoteAnswerOf((events.data ?? []).map((e) => e.text), q.number);
  const gst = Math.max(0, q.total_paise - (q.subtotal_paise - q.discount_paise));
  const line = (a: string, b: string, bold = false) => <p className={`flex justify-between gap-3 border-b border-neutral-100 py-1.5 text-sm ${bold ? "font-bold" : ""}`}><span className={bold ? "" : "text-neutral-500"}>{a}</span><span className="text-right font-semibold">{b}</span></p>;
  return (
    <main className="min-h-screen bg-neutral-100 px-3 py-6 text-neutral-900">
      <div className="mx-auto max-w-md space-y-3">
        <header className="rounded-2xl bg-white p-4 text-center shadow">
          {shop && <h1 className="text-lg font-bold">{shop}</h1>}
          <p className="mt-1 text-sm text-neutral-500">कोटेशन / Quotation</p>
          <p className="text-xl font-black">{q.number}</p>
          {q.valid_till && <p className="text-xs text-neutral-500">{q.valid_till} तक / Valid till {q.valid_till}</p>}
        </header>
        <section className="rounded-2xl bg-white p-4 shadow">
          {(q.items ?? []).map((it, i) => <p key={i} className="flex justify-between gap-3 border-b border-neutral-100 py-1.5 text-sm"><span className="min-w-0">{it.name} <span className="text-neutral-500">× {it.qty}</span></span><span className="shrink-0 font-semibold">{rs(Math.round(it.qty * it.rate_paise * (1 - (Number(it.discount_pct) || 0) / 100)))}</span></p>)}
          {q.discount_paise > 0 && line("छूट / Discount", `− ${rs(q.discount_paise)}`)}
          {gst > 0 && line(`GST ${Number(q.gst_pct)}%`, rs(gst))}
          {line("कुल / Total", rs(q.total_paise), true)}
          {q.note && <p className="mt-2 whitespace-pre-line text-[13px] text-neutral-600">{q.note}</p>}
          {q.pdf_url && <a href={q.pdf_url} target="_blank" rel="noreferrer" className="mt-3 block rounded-xl border border-neutral-300 px-3 py-2 text-center text-sm font-semibold text-neutral-800">PDF देखें / Open the PDF</a>}
        </section>
        {q.status === "accepted" && !answer && <p className="rounded-2xl bg-white p-4 text-center text-sm font-semibold text-emerald-800 shadow">✅ ये कोटेशन मंज़ूर हो चुका है। / This quotation is accepted.</p>}
        <QuoteAnswer id={q.id} k={k} amount={rs(q.total_paise)} answer={answer} open={quoteOpen(q, today)} />
        <p className="text-center text-[11px] text-neutral-400">Made with Shubhora · shubhora.com</p>
      </div>
    </main>
  );
}
