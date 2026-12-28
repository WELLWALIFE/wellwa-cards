// A gold scheme member's own passbook (the WhatsApp link): /js/<id>?t=<token>. No login; a wrong token shows nothing. Never indexed.
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { restAsService } from "@/lib/poster-server";
import { istDay, jwSetup } from "@/lib/jewellery-server";
import { shopName } from "@/lib/jobs-server";
import { SCHEME_COLS, schemeState, type SchemeRow } from "@/lib/jewellery-finance";
import { SchemePassbook } from "@/components/jewellery/finance-docs";
import { PrintButton } from "@/components/jewellery/print-button";
import { NO_PAPER, paperPreview } from "@/lib/share-preview";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> };

const find = cache(async (id: string, t?: string): Promise<SchemeRow | null> => {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !t || !/^[0-9a-f]{16,40}$/i.test(t)) return null;
  const r = await restAsService<SchemeRow[]>(`jw_schemes?id=eq.${id}&token=eq.${t}&select=${SCHEME_COLS}&limit=1`);
  return Array.isArray(r.data) ? r.data[0] ?? null : null;
});

export async function generateMetadata({ params, searchParams }: P): Promise<Metadata> {
  const s = await find((await params).id, (await searchParams).t);
  return s ? paperPreview(s.owner_id, `Passbook ${s.code}`, await shopName(s.owner_id)) : NO_PAPER;
}

export default async function MemberPassbook({ params, searchParams }: P) {
  const s = await find((await params).id, (await searchParams).t);
  if (!s) notFound();
  const [setup, shop] = await Promise.all([jwSetup(s.owner_id), shopName(s.owner_id)]);
  return (
    <main className="min-h-screen bg-neutral-100 py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-3 flex max-w-[800px] justify-end px-4 print:hidden"><PrintButton /></div>
      <div className="mx-auto max-w-[800px] px-2 print:px-0"><div className="rounded-xl shadow print:rounded-none print:shadow-none"><SchemePassbook s={s} st={schemeState(s, istDay())} setup={setup} shop={shop} /></div></div>
    </main>
  );
}
