// The customer's own copy of a mobile-shop bill or estimate (the WhatsApp link): /mb/<id>?t=<token>. No login; the token in the
// link is the key, and a wrong one shows nothing. Cost and profit are stripped before it is drawn. Never indexed.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { restAsService } from "@/lib/poster-server";
import { BILL_COLS, publicBill, type BillRow } from "@/lib/mobile";
import { msSetup, shopOf } from "@/lib/mobile-server";
import { Receipt } from "@/components/mobile/receipt";
import { PaperSheet } from "@/components/mobile/paper-sheet";
import { PAPER_COLS, type PaperRow } from "@/lib/papers";
import { PrintButton } from "@/components/jewellery/print-button";
import { UpiQr } from "@/components/mobile/upi-qr";
import { validUpi } from "@/lib/mobile";
import { inr } from "@/lib/jewellery";
import { merchantPayState } from "@/lib/merchant-pay";
import { billNumbers } from "@/lib/gst-server";
import { PayOnline } from "@/components/mobile/pay-online";
import { AcceptEstimate } from "@/components/mobile/accept-estimate";

export const metadata: Metadata = { title: "Bill", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function CustomerBill({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string; paid?: string }> }) {
  const { id } = await params;
  const { t, paid } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !t || !/^[0-9a-f]{16,40}$/i.test(t)) notFound();
  const r = await restAsService<BillRow[]>(`ms_bills?id=eq.${id}&token=eq.${t}&select=${BILL_COLS}&limit=1`);
  const row = Array.isArray(r.data) ? r.data[0] : null;
  // Not a bill: a challan, proforma, order, receipt … (lib/papers.ts) is sent with the same kind of link.
  if (!row) {
    const p = await restAsService<PaperRow[]>(`ms_papers?id=eq.${id}&token=eq.${t}&select=${PAPER_COLS}&limit=1`), paper = Array.isArray(p.data) ? p.data[0] : null;
    if (!paper) notFound();
    const s = await msSetup(paper.owner_id);
    return (
      <main className="min-h-screen bg-neutral-100 py-6 print:bg-white print:py-0">
        <div className="mx-auto mb-3 flex max-w-[210mm] justify-end px-4 print:hidden"><PrintButton /></div>
        <div className="mx-auto max-w-[210mm] overflow-x-auto bg-white shadow print:shadow-none"><PaperSheet paper={paper} setup={s} shop={await shopOf(paper.owner_id, s)} /></div>
      </main>
    );
  }
  const bill = publicBill(row);
  const setup = await msSetup(row.owner_id);
  const [shop, gov] = await Promise.all([shopOf(row.owner_id, setup), billNumbers(row.owner_id, row.id)]);
  const due = bill.kind === "sale" && bill.status === "open" && bill.balance_paise >= 100;
  // The shop's own Razorpay (Settings → Online payment): only then is there a "Pay online" button.
  const online = due && (await merchantPayState(row.owner_id).catch(() => null))?.connected === true;
  // The customer's copy reads best as a sheet, whatever roll the shop prints on.
  return (
    <main className="min-h-screen bg-neutral-100 py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-3 flex max-w-[600px] justify-end px-4 print:hidden"><PrintButton /></div>
      {paid === "1" && <p className="mx-auto mb-3 max-w-[600px] rounded-xl bg-green-50 px-4 py-3 text-center text-sm font-bold text-green-800 print:hidden">✅ Payment received. Thank you!</p>}
      {paid === "0" && <p className="mx-auto mb-3 max-w-[600px] rounded-xl bg-amber-50 px-4 py-3 text-center text-sm font-semibold text-amber-900 print:hidden">The payment is not confirmed yet. If money left your account, the shop will update the bill shortly — please do not pay again.</p>}
      {bill.kind === "estimate" && bill.status === "open" && (
        <div className="mx-auto mb-3 max-w-[600px] rounded-xl bg-white px-4 py-4 text-center shadow print:hidden"><AcceptEstimate id={bill.id} t={t} amount={inr(bill.total_paise)} /></div>
      )}
      {online && paid !== "1" && (
        <div className="mx-auto mb-3 max-w-[600px] rounded-xl bg-white px-4 py-4 text-center shadow print:hidden"><PayOnline id={bill.id} t={t} amount={inr(bill.balance_paise)} /></div>
      )}
      {bill.kind === "sale" && bill.status === "open" && bill.balance_paise > 0 && validUpi(setup.upi) && (
        <div className="mx-auto mb-3 max-w-[600px] rounded-xl bg-white px-4 py-4 text-center shadow print:hidden"><p className="mb-2 text-sm font-semibold">Pay the balance by UPI</p><UpiQr upi={setup.upi} name={setup.shopName || shop} paise={bill.balance_paise} note={bill.code} size={170} button /></div>
      )}
      <div className="mx-auto max-w-[600px] px-2 print:px-0"><div className="overflow-hidden rounded-xl bg-white shadow print:rounded-none print:shadow-none"><Receipt bill={bill} setup={{ ...setup, paper: "a5" }} shop={shop} gov={gov} qr={!(bill.kind === "sale" && bill.status === "open" && bill.balance_paise > 0 && validUpi(setup.upi))} /></div></div>
    </main>
  );
}
