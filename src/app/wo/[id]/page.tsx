// The customer's receipt of an order paid online in a website's cart: /wo/<id>?t=<token>. No login; the token in the link is the key, and a
// wrong one shows nothing. Never indexed. It can be opened again any time. While the order is not paid it says so in plain words and goes on
// asking (lib/shop-pay-server.ts orderNow asks Razorpay, never the address of this page). Drawn in the language the customer shopped in.
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { orderNow, receiptLink, shopOfOrder } from "@/lib/shop-pay-server";
import { atTime, rs } from "@/lib/shop-pay";
import { NO_PAPER, sharePreview } from "@/lib/share-preview";
import { PrintButton } from "@/components/jewellery/print-button";
import { OrderWait } from "@/components/shop/order-wait";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string | string[] }> };

const find = cache(async (id: string, t?: string | string[]) => {
  const order = typeof t === "string" ? await orderNow(id, t).catch(() => "silent" as const) : null;
  return !order || order === "silent" ? order : { order, shop: await shopOfOrder(order).catch(() => ({ username: "", home: "", wa: "" })) };
});

export async function generateMetadata({ params, searchParams }: P): Promise<Metadata> {
  const got = await find((await params).id, (await searchParams).t);
  if (!got) return NO_PAPER;
  if (got === "silent") return { ...NO_PAPER, title: "Order" };
  const { order, shop } = got, hi = order.lang === "hi", what = order.status === "paid" ? (hi ? "रसीद" : "Receipt") : hi ? "ऑर्डर" : "Order";
  return sharePreview([`${what} ${order.code}`, order.shop].filter(Boolean).join(" — "), hi ? "खोलकर देखें या PDF save करें।" : "Open it to see it or save it as a PDF.", order.shop, shop.username);
}

export default async function WebsiteOrder({ params, searchParams }: P) {
  const { id } = await params, { t } = await searchParams, got = await find(id, t);
  if (!got) notFound();
  if (got === "silent") return <NoAnswer id={id} t={String(t)} />;
  const { order: o, shop } = got, hi = o.lang === "hi", T = (en: string, h: string) => (hi ? h : en);
  // The time of this visit: is the payment page still open?
  const now = new Date().getTime(), paid = o.status === "paid", open = !paid && o.status === "open" && !!o.link_url && Date.parse(o.link_until ?? "") > now;
  const seller = o.shop || T("the shop", "दुकान"), sum = rs(o.total_paise);
  const wa = shop.wa ? `https://wa.me/${shop.wa}?text=${encodeURIComponent(paid
    ? T(`Hi ${seller}, I paid ${sum} online for order ${o.code}. Receipt: ${receiptLink(o)}`, `नमस्ते ${seller}, मैंने ऑर्डर ${o.code} के ${sum} online दे दिए हैं। रसीद: ${receiptLink(o)}`)
    : T(`Hi ${seller}, a question about my order ${o.code} (${sum}): ${receiptLink(o)}`, `नमस्ते ${seller}, मेरे ऑर्डर ${o.code} (${sum}) के बारे में पूछना है: ${receiptLink(o)}`))}` : "";
  const facts: [string, string][] = ([
    [T("Order", "ऑर्डर"), o.code],
    [paid ? T("Paid on", "कब दिया") : T("Date", "तारीख"), atTime(o.paid_at ?? o.created_at, hi)],
    ...(paid ? [[T("Payment id", "Payment id"), o.payment_id], [T("Paid by", "कैसे दिया"), o.method === "upi" ? "UPI" : o.method ? o.method.charAt(0).toUpperCase() + o.method.slice(1) : ""]] : []),
    [T("Name", "नाम"), o.name], [T("Mobile", "मोबाइल"), o.phone], [T("Address", "पता"), o.address], [T("Note", "नोट"), o.note],
  ] as [string, string][]).filter(([, v]) => v);
  const big = "flex min-h-[52px] w-full items-center justify-center rounded-xl px-4 text-center text-base font-bold";
  return (
    <main lang={hi ? "hi" : "en"} className="min-h-screen bg-neutral-100 px-3 py-6 text-neutral-900 print:bg-white print:p-0">
      <div className="mx-auto max-w-[520px]">
        {o.test && <p className="mb-3 rounded-xl bg-amber-100 px-4 py-3 text-center text-[15px] font-bold text-amber-900">{T("TEST: no real money was paid.", "TEST: असली पैसा नहीं दिया गया।")}</p>}
        <section className="overflow-hidden rounded-2xl bg-white shadow print:rounded-none print:shadow-none">
          <header className={`px-5 py-6 text-center ${paid ? "bg-green-50" : "bg-amber-50"}`}>
            <p className="text-[15px] font-semibold text-neutral-600">{seller}</p>
            <h1 className={`mt-1 text-2xl font-extrabold ${paid ? "text-green-800" : "text-amber-900"}`}>{paid ? T("✓ Paid", "✓ पैसा मिल गया") : open ? T("Not paid yet", "पैसा अभी नहीं मिला") : T("Not paid", "पैसा नहीं मिला")}</h1>
            <p className="mt-1 text-3xl font-extrabold tabular-nums">{sum}</p>
            <p className="mt-2 text-[15px] leading-snug text-neutral-700">
              {paid ? T(`Thank you! ${seller} has your order.`, `धन्यवाद! आपका ऑर्डर ${seller} के पास पहुँच गया है।`)
                : T("If money left your account, do not pay again. This page shows it by itself, mostly within a few minutes.", "अगर पैसा कट गया है तो दोबारा न दें। यह पेज अपने आप बता देगा, ज़्यादातर कुछ ही मिनट में।")}
            </p>
          </header>
          <ul className="divide-y divide-neutral-200 px-5">
            {o.lines.map((l) => (
              <li key={l.name} className="flex items-baseline justify-between gap-4 py-3 text-[15px]">
                <span className="min-w-0 break-words"><b className="font-semibold">{l.name}</b><span className="block text-neutral-600">{l.qty} × {l.price}</span></span>
                <b className="flex-none tabular-nums">{rs(l.paise)}</b>
              </li>
            ))}
            <li className="flex items-baseline justify-between gap-4 py-3 text-lg font-extrabold"><span>{T("Total", "कुल")}</span><span className="tabular-nums">{sum}</span></li>
          </ul>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-neutral-200 px-5 py-4 text-[15px]">
            {facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-neutral-600">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>)}
          </dl>
          {paid && <p className="border-t border-neutral-200 px-5 py-3 text-sm leading-snug text-neutral-600">{T(`The money went straight to ${seller}. This is a payment receipt; ask the shop for the bill.`, `पैसा सीधे ${seller} के खाते में गया है। यह payment की रसीद है; बिल दुकान से माँग लें।`)}</p>}
        </section>
        <div className="mt-4 space-y-3 print:hidden">
          {!paid && <OrderWait id={o.id} t={o.token} state={open ? "open" : "off"} hi={hi} />}
          {open && <a href={o.link_url} className={`${big} bg-[#0b5cff] text-white`}>{T(`Pay ${sum}`, `${sum} दें`)}</a>}
          {wa && <a href={wa} target="_blank" rel="noreferrer" className={`${big} ${open ? "border border-neutral-300 bg-white" : "bg-[#1fa855] text-white"}`}>{T("Message the shop on WhatsApp", "दुकान को WhatsApp करें")}</a>}
          {shop.home && <a href={shop.home} className={`${big} border border-neutral-300 bg-white`}>{T("Back to the website", "Website पर वापस")}</a>}
          {paid && <div className="flex justify-center pt-1"><PrintButton label={T("Print / Save PDF", "Print / PDF save करें")} /></div>}
        </div>
      </div>
    </main>
  );
}

/** The database has no answer at this moment. The customer may have paid a minute ago: never "there is no such order". The language they shopped
 *  in stands in the order, so both are here. It goes on asking, and the receipt takes this page's place. */
function NoAnswer({ id, t }: { id: string; t: string }) {
  return (
    <main className="min-h-screen bg-neutral-100 px-3 py-6 text-neutral-900">
      <section className="mx-auto max-w-[520px] space-y-4 rounded-2xl bg-white px-5 py-8 text-center shadow">
        <h1 lang="hi" className="text-2xl font-extrabold text-amber-900">ऑर्डर अभी खुल नहीं रहा</h1>
        <p lang="hi" className="text-[15px] leading-snug text-neutral-700">अगर पैसा कट गया है तो दोबारा न दें। यह पेज थोड़ी देर में अपने आप खुल जाएगा।</p>
        <p lang="en" className="text-[15px] leading-snug text-neutral-700">The order does not open just now. If money left your account, do not pay again. This page opens by itself in a little while.</p>
        <OrderWait id={id} t={t} state="silent" hi />
      </section>
    </main>
  );
}
