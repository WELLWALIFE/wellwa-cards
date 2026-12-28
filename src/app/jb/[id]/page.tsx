// The customer's own copy of a jewellery bill or estimate (the WhatsApp link): /jb/<id>?t=<token>. No login; the token in the link
// is the key, and a wrong one shows nothing. Never indexed.
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { restAsService } from "@/lib/poster-server";
import { BILL_COLS, type BillRow } from "@/lib/jewellery";
import { jwSetup } from "@/lib/jewellery-server";
import { shopName } from "@/lib/jobs-server";
import { Invoice } from "@/components/jewellery/invoice";
import { PrintButton } from "@/components/jewellery/print-button";
import { NO_PAPER, paperPreview } from "@/lib/share-preview";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> };

const find = cache(async (id: string, t?: string): Promise<BillRow | null> => {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !t || !/^[0-9a-f]{16,40}$/i.test(t)) return null;
  const r = await restAsService<BillRow[]>(`jw_bills?id=eq.${id}&token=eq.${t}&select=${BILL_COLS}&limit=1`);
  return Array.isArray(r.data) ? r.data[0] ?? null : null;
});

export async function generateMetadata({ params, searchParams }: P): Promise<Metadata> {
  const bill = await find((await params).id, (await searchParams).t);
  return bill ? paperPreview(bill.owner_id, `${bill.kind === "estimate" ? "Estimate" : "Bill"} ${bill.code}`, await shopName(bill.owner_id)) : NO_PAPER;
}

export default async function CustomerBill({ params, searchParams }: P) {
  const bill = await find((await params).id, (await searchParams).t);
  if (!bill) notFound();
  const [setup, shop] = await Promise.all([jwSetup(bill.owner_id), shopName(bill.owner_id)]);
  return (
    <main className="min-h-screen bg-neutral-100 py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-3 flex max-w-[800px] justify-end px-4 print:hidden"><PrintButton /></div>
      <div className="mx-auto max-w-[800px] px-2 print:px-0"><div className="rounded-xl shadow print:rounded-none print:shadow-none"><Invoice bill={bill} setup={setup} shop={shop} /></div></div>
    </main>
  );
}
