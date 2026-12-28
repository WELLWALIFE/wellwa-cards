// A girvi customer's own receipt (the WhatsApp link): /jg/<id>?t=<token>, with what is due today. No login; a wrong token shows
// nothing. Never indexed.
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { restAsService } from "@/lib/poster-server";
import { istDay, jwSetup } from "@/lib/jewellery-server";
import { shopName } from "@/lib/jobs-server";
import { GIRVI_COLS, girviState, type GirviRow } from "@/lib/jewellery-finance";
import { GirviReceipt } from "@/components/jewellery/finance-docs";
import { PrintButton } from "@/components/jewellery/print-button";
import { NO_PAPER, paperPreview } from "@/lib/share-preview";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> };

const find = cache(async (id: string, t?: string): Promise<GirviRow | null> => {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !t || !/^[0-9a-f]{16,40}$/i.test(t)) return null;
  const r = await restAsService<GirviRow[]>(`jw_girvi?id=eq.${id}&token=eq.${t}&select=${GIRVI_COLS}&limit=1`);
  return Array.isArray(r.data) ? r.data[0] ?? null : null;
});

// Only "Receipt" in the preview: that somebody has pledged gold is nobody else's business.
export async function generateMetadata({ params, searchParams }: P): Promise<Metadata> {
  const g = await find((await params).id, (await searchParams).t);
  return g ? paperPreview(g.owner_id, `Receipt ${g.code}`, await shopName(g.owner_id)) : NO_PAPER;
}

export default async function CustomerGirvi({ params, searchParams }: P) {
  const g = await find((await params).id, (await searchParams).t);
  if (!g) notFound();
  const [setup, shop] = await Promise.all([jwSetup(g.owner_id), shopName(g.owner_id)]);
  return (
    <main className="min-h-screen bg-neutral-100 py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-3 flex max-w-[800px] justify-end px-4 print:hidden"><PrintButton /></div>
      <div className="mx-auto max-w-[800px] px-2 print:px-0"><div className="rounded-xl shadow print:rounded-none print:shadow-none"><GirviReceipt g={g} st={girviState(g, istDay())} setup={setup} shop={shop} licence={setup.girviLicence} /></div></div>
    </main>
  );
}
