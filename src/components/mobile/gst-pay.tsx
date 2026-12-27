"use client";
// GST page, first tab: what is left to pay this month, the credit that comes off it, and the GSTR-3B summary with the portal's own
// table numbers (lib/gst.ts). Second tab: the GST of the sales, with the files the CA asks for.
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Download, LoaderCircle } from "lucide-react";
import { FieldTip } from "@/components/field-tip";
import { AskCa, HeadTable, card, chipOf, headsText, lab, mainBtn, money, plainBtn, saveFile, small, tile, type HeadRow, type TabProps } from "@/components/mobile/gst-parts";
import { stateName } from "@/components/mobile/receipt";
import { caCsv, cleanHeads, oneOr, taxOf, type Heads } from "@/lib/gst";
import { paiseOf, pct } from "@/lib/jewellery";
import { msGstr1Csv, msHsnCsv, type MsReport } from "@/lib/mobile-reports";

/** What to look at before these figures are used, each with where it is put right. */
function ToFix({ d, T, q, go }: TabProps) {
  const { sum } = d, { sales, credit } = sum, from2b = sum.basis === "2b", held = (d.match ?? []).filter((r) => r.state === "only2b" && r.doc && r.doc.itc && !r.doc.rcm && !r.doc.amend && r.doc.kind !== "credit").length;
  const rows: { t: string; go?: () => void; href?: string }[] = [];
  if (d.month === d.today.slice(0, 7)) rows.push({ t: T("This month is not over yet. The figures will still change.", "यह महीना अभी चल रहा है। आँकड़े अभी बदलेंगे।") });
  if (!d.file) rows.push({ t: T("Bring this month's GSTR-2B file. The portal gives the credit from it.", "इस महीने की GSTR-2B file लाएँ। Portal उसी से credit देता है।"), go: () => go("match") });
  if (credit.missing) rows.push({ t: from2b ? T(oneOr(credit.missing, "1 purchase has no GST details yet.", `${credit.missing} purchases have no GST details yet.`), `${credit.missing} ख़रीद में GST की जानकारी बाकी है।`) : T(oneOr(credit.missing, "1 purchase has no GST details yet, so its credit is not counted.", `${credit.missing} purchases have no GST details yet, so their credit is not counted.`), `${credit.missing} ख़रीद में GST की जानकारी बाकी है, इसलिए ${oneOr(credit.missing, "उसका", "उनका")} credit नहीं गिना।`), go: () => go("buy") });
  if (credit.noGstin) rows.push({ t: T(oneOr(credit.noGstin, "1 purchase has GST but no supplier GSTIN. No credit is counted on it.", `${credit.noGstin} purchases have GST but no supplier GSTIN. No credit is counted on them.`), `${credit.noGstin} ख़रीद में GST है पर सप्लायर का GSTIN नहीं। ${oneOr(credit.noGstin, "उसका", "उनका")} credit नहीं गिना।`), go: () => go("buy") });
  if (from2b && held) rows.push({ t: T(oneOr(held, `1 bill is in the 2B file but not in your purchases. Its credit (${money(taxOf(credit.b2))}) is kept back until you enter it.`, `${held} bills are in the 2B file but not in your purchases. Their credit (${money(taxOf(credit.b2))}) is kept back until you enter them.`), oneOr(held, `1 बिल 2B file में है पर आपकी ख़रीद में नहीं। जब तक आप उसे नहीं चढ़ाते, उसका credit (${money(taxOf(credit.b2))}) रोका हुआ है।`, `${held} बिल 2B file में हैं पर आपकी ख़रीद में नहीं। जब तक आप उन्हें नहीं चढ़ाते, उनका credit (${money(taxOf(credit.b2))}) रोका हुआ है।`)), go: () => go("match") });
  if (sales.off.count) rows.push({ t: T(oneOr(sales.off.count, `1 bill (${money(sales.off.value)}) was made with GST off. It is not in these totals.`, `${sales.off.count} bills (${money(sales.off.value)}) were made with GST off. They are not in these totals.`), oneOr(sales.off.count, `1 बिल (${money(sales.off.value)}) GST बंद रखकर बना है। वह इस जोड़ में नहीं है।`, `${sales.off.count} बिल (${money(sales.off.value)}) GST बंद रखकर बने हैं। वे इस जोड़ में नहीं हैं।`)), href: `/poster/mobile/bills${q}` });
  if (sales.long.length) rows.push({ t: T(`${sales.long.length} ${oneOr(sales.long.length, "bill number is", "bill numbers are")} longer than 16 characters (${sales.long[0]}). The GST rules allow 16. Make the prefix shorter in Settings.`, `${sales.long.length} बिल नंबर 16 अक्षरों से ${oneOr(sales.long.length, "लंबा है", "लंबे हैं")} (${sales.long[0]})। GST के नियम में 16 तक ही चलता है। Settings में prefix छोटा करें।`), href: `/poster/mobile/settings${q}` });
  if (!rows.length) return null;
  return (
    <section className={card}>
      <h2 className="text-sm font-bold">{T("Look at these first", "पहले ये देखें")}</h2>
      <ul className="divide-y divide-border">{rows.map((r, i) => {
        const cls = "flex min-h-11 w-full items-center justify-between gap-2 py-1.5 text-left text-[13px]", arrow = <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />;
        return <li key={i}>{r.go ? <button type="button" onClick={r.go} className={cls}>{r.t}{arrow}</button> : r.href ? <Link href={r.href} className={cls}>{r.t}{arrow}</Link> : <p className={cls}>{r.t}</p>}</li>;
      })}</ul>
    </section>
  );
}

export function GstPay(p: TabProps) {
  const { d, hi, T, save } = p, { sum } = d, { sales, credit, used } = sum;
  const [open, setOpen] = useState<Record<keyof Heads, string>>(() => ({ igst: d.opening.igst ? String(d.opening.igst / 100) : "", cgst: d.opening.cgst ? String(d.opening.cgst / 100) : "", sgst: d.opening.sgst ? String(d.opening.sgst / 100) : "" }));
  const [busy, setBusy] = useState(""), [note, setNote] = useState("");
  const opening = cleanHeads({ igst: paiseOf(open.igst), cgst: paiseOf(open.cgst), sgst: paiseOf(open.sgst) }), changed = (["igst", "cgst", "sgst"] as const).some((k) => opening[k] !== d.opening[k]);
  const send = async (what: string, body: Record<string, unknown>) => { setBusy(what); setNote(""); const bad = await save({ action: "month", month: d.month, ...body }); setBusy(""); if (bad) setNote(bad); };
  const from2b = sum.basis === "2b", closed = d.filed.gstr3b, dueAll = taxOf(sum.due), byCredit = dueAll - taxOf(used.cash), rcm = taxOf(sum.payRcm), left = taxOf(used.left);

  const rows3b: HeadRow[] = [
    { no: "3.1(a)", name: T("Sales with GST", "GST वाली बिक्री"), taxable: sales.tax.taxable, tax: sales.tax },
    { no: "3.1(c)", name: T("Sales at 0% or free of GST", "0% या बिना GST वाली बिक्री"), taxable: sales.nil },
    { no: "3.1(d)", name: T("Purchases where you pay the GST (reverse charge)", "ख़रीद जिसका GST आप भरते हैं (reverse charge)"), taxable: credit.rcm.taxable, tax: credit.rcm },
    ...sales.far.map((f): HeadRow => ({ no: "3.2", name: `${T("To customers without a GSTIN in", "बिना GSTIN वाले ग्राहक,")} ${stateName(f.pos) || f.pos}`, taxable: f.taxable, tax: { igst: f.igst, cgst: 0, sgst: 0 } })),
    { no: "4(A)(3)", name: T("Credit of reverse charge", "Reverse charge का credit"), tax: credit.a3 },
    { no: "4(A)(5)", name: <>{T("Credit on purchases", "ख़रीद का credit")} <span className="text-[12px] text-muted">({from2b ? T("from the 2B file", "2B file से") : T("from your purchases", "आपकी ख़रीद से")})</span></>, tax: credit.a5 },
    { no: "4(B)(1)", name: T("Less: no credit by law", "घटाएँ: जिस पर क़ानून credit नहीं देता"), tax: credit.b1 },
    { no: "4(B)(2)", name: T("Less: in the 2B file, not in your purchases", "घटाएँ: 2B file में है, आपकी ख़रीद में नहीं"), tax: credit.b2 },
    { no: "4(C)", name: T("Credit of this month", "इस महीने का credit"), tax: credit.net, strong: true },
    { no: "4(D)(2)", name: T("Credit not available, as per the 2B file", "2B file के हिसाब से जो credit नहीं मिलेगा"), tax: credit.d2 },
    { no: "5", name: T("Purchases without GST, from another state", "बिना GST की ख़रीद, दूसरे राज्य से"), taxable: credit.none.inter },
    { no: "5", name: T("Purchases without GST, from your state", "बिना GST की ख़रीद, अपने राज्य से"), taxable: credit.none.intra },
  ];
  const rows6: HeadRow[] = [
    { name: T("GST on sales, to be paid", "बिक्री का GST, जो भरना है"), tax: sum.due },
    { name: T("Paid by IGST credit", "IGST credit से"), tax: used.igst }, { name: T("Paid by CGST credit", "CGST credit से"), tax: { igst: used.cgst.igst, cgst: used.cgst.cgst, sgst: 0 } }, { name: T("Paid by SGST credit", "SGST credit से"), tax: { igst: used.sgst.igst, cgst: 0, sgst: used.sgst.sgst } },
    { name: T("To pay in money (whole rupees)", "पैसे से भरना है (पूरे रुपए)"), tax: sum.pay, strong: true }, { name: T("Reverse charge, only in money", "Reverse charge, सिर्फ़ पैसे से"), tax: sum.payRcm }, { name: T("Credit left for next month", "अगले महीने के लिए बचा credit"), tax: used.left },
  ];
  return (
    <div className="space-y-3">
      <section className="rounded-2xl border-2 border-brand/40 bg-surface p-3">
        <p className="text-[13px] text-muted">{T("GST to pay in money", "पैसे से भरना है")}<FieldTip lang={hi ? "hi" : "en"} en="GST on your sales, less the credit of GST you paid on purchases. Whole rupees, as on the portal." hi="आपकी बिक्री का GST, उसमें से ख़रीद पर दिया GST (credit) घटाकर। पूरे रुपए में, जैसे portal पर।" /></p>
        <p className="text-3xl font-bold tabular-nums">{money(sum.toPay)}</p>
        <div className="mt-2 space-y-1 text-sm">
          <p className="flex justify-between gap-3"><span>{T("GST on sales", "बिक्री का GST")}</span><b className="tabular-nums">{money(dueAll)}</b></p>
          <p className="flex justify-between gap-3"><span>{T("Less: paid by credit", "घटाएँ: credit से")}</span><b className="tabular-nums">{money(byCredit)}</b></p>
          {rcm > 0 && <p className="flex justify-between gap-3"><span>{T("Reverse charge, only in money", "Reverse charge, सिर्फ़ पैसे से")}</span><b className="tabular-nums">{money(rcm)}</b></p>}
          {left > 0 && <p className="flex justify-between gap-3 border-t border-border pt-1 text-good"><span>{T("Credit left for next month", "अगले महीने के लिए बचा credit")}</span><b className="tabular-nums">{money(left)}</b></p>}
        </div>
        {sum.toPay > 0 && <p className="mt-2 text-[13px] text-muted">{headsText({ igst: sum.pay.igst + sum.payRcm.igst, cgst: sum.pay.cgst + sum.payRcm.cgst, sgst: sum.pay.sgst + sum.payRcm.sgst })}</p>}
        {sum.minus < 0 && <p className="mt-2 text-[13px] text-amber-800">{T(`More came back than was sold: ${money(-sum.minus)} of GST is in minus. Nothing is paid on it; ask your CA how it goes into the return.`, `बिक्री से ज़्यादा वापसी हुई: ${money(-sum.minus)} GST minus में है। उस पर कुछ नहीं भरना; return में कैसे जाएगा, यह CA से पूछें।`)}</p>}
      </section>
      <ToFix {...p} />
      <section className={card}>
        <h2 className="text-sm font-bold">{T("Credit", "Credit")}</h2>
        {d.file && !closed && <div><p className={lab}>{T("Take this month's credit from", "इस महीने का credit कहाँ से लें")}</p><div className="mt-1 flex flex-wrap gap-2">
          <button type="button" aria-pressed={from2b} disabled={!!busy} onClick={() => { if (!from2b) void send("basis", { basis: "2b" }); }} className={chipOf(from2b)}>{T("GSTR-2B file (as the portal does)", "GSTR-2B file (portal भी यही करता है)")}</button>
          <button type="button" aria-pressed={!from2b} disabled={!!busy} onClick={() => { if (from2b) void send("basis", { basis: "books" }); }} className={chipOf(!from2b)}>{T("Your purchases", "आपकी ख़रीद")}</button></div></div>}
        <div>
          <p className={lab}>{T("Credit left from last month", "पिछले महीने का बचा credit")}<FieldTip lang={hi ? "hi" : "en"} en="Copy the three figures from the portal: Electronic Credit Ledger. If you leave them empty, only this month's credit is used." hi="Portal के Electronic Credit Ledger से तीनों आँकड़े यहाँ लिखें। ख़ाली छोड़ेंगे तो सिर्फ़ इस महीने का credit लगेगा।" /></p>
          <div className="mt-1 grid grid-cols-3 gap-2">{(["igst", "cgst", "sgst"] as const).map((k) => <label key={k} className={lab}>{k.toUpperCase()} ₹<input className={`${small} mt-0.5 w-full disabled:opacity-60`} inputMode="decimal" disabled={closed} value={open[k]} onChange={(e) => setOpen({ ...open, [k]: e.target.value })} /></label>)}</div>
          {changed && <button type="button" disabled={!!busy} onClick={() => void send("opening", { opening })} className={`${mainBtn} mt-2`}>{busy === "opening" && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Save this credit", "यह credit save करें")}</button>}
        </div>
        {note && <p className="text-sm font-semibold text-danger">{note}</p>}
      </section>
      <section className={card}>
        <h2 className="text-sm font-bold">GSTR-3B<FieldTip lang={hi ? "hi" : "en"} en="The numbers are the table numbers of the return on the GST portal." hi="ये नंबर GST portal की return वाली table के नंबर हैं।" /></h2>
        <HeadTable rows={rows3b} T={T} />
      </section>
      <section className={card}><h2 className="text-sm font-bold">{T("6.1 How it is paid", "6.1 कैसे भरा जाएगा")}</h2><HeadTable rows={rows6} T={T} taxable={false} /></section>
      <section className={card}>
        <button type="button" onClick={() => saveFile(`gst-${d.month}-for-CA.csv`, caCsv(d.shop, d.gstin, sum, d.books, d.match))} className={plainBtn}><Download className="h-4 w-4" /> {T("All of this month for the CA (CSV)", "पूरे महीने का हिसाब, CA के लिए (CSV)")}</button>
        <p className="text-[13px] text-muted">{T("Not worked out here: imports, credit shared by a head office (ISD), advances taken for services, interest, late fee, and rules 42 and 43 (things used partly for GST-free sale or for yourself).", "यहाँ नहीं निकाला जाता: विदेश से ख़रीद, head office से बँटा credit (ISD), service के लिए लिया advance, ब्याज, late fee, और नियम 42 व 43 (जो सामान कुछ हद तक बिना GST की बिक्री या अपने काम में लगा)।")}</p>
        <p className="text-[13px] text-muted">{T("Made for a business that files every month. If you file every three months, or are under the composition scheme, ask your CA.", "यह हर महीने return भरने वाले कारोबार के लिए है। तीन महीने में भरते हैं या composition scheme में हैं, तो CA से पूछें।")}</p>
      </section>
      <AskCa T={T} />
    </div>
  );
}

export function GstSales({ d, T, q }: TabProps) {
  const { sales } = d.sum, tax = taxOf(sales.tax), report = { gstr1: d.gstr1, hsn: d.hsn, range: d.range } as MsReport;
  const b2b = new Set(d.gstr1.b2b.map((r) => r.code)).size, b2c = d.gstr1.b2c.reduce((a, r) => a + r.taxable, 0), noHsn = d.hsn.filter((h) => !h.hsn && h.taxable).length;
  return (
    <div className="space-y-3">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className={tile}><p className="text-[12px] text-muted">{T("Sale before GST", "GST से पहले की बिक्री")}</p><p className="text-lg font-bold tabular-nums">{money(sales.tax.taxable + sales.nil)}</p><p className="text-[12px] text-muted">{sales.bills} {T("bills", "बिल")}{sales.returns ? ` · ${sales.returns} ${T("returns", "वापसी")}` : ""}</p></div>
        <div className={tile}><p className="text-[12px] text-muted">{T("GST on it", "उस पर GST")}</p><p className="text-lg font-bold tabular-nums">{money(tax)}</p><p className="text-[12px] text-muted">{headsText(sales.tax)}</p></div>
        <div className={tile}><p className="text-[12px] text-muted">{T("To customers with a GSTIN", "GSTIN वाले ग्राहकों को")}</p><p className="text-lg font-bold tabular-nums">{b2b}</p><p className="text-[12px] text-muted">{T("bills, listed one by one", "बिल, एक-एक करके जाते हैं")}</p></div>
        <div className={tile}><p className="text-[12px] text-muted">{T("To everybody else", "बाक़ी सबको")}</p><p className="text-lg font-bold tabular-nums">{money(b2c)}</p><p className="text-[12px] text-muted">{T("goes as one total for each rate", "हर rate का एक जोड़ जाता है")}</p></div>
      </section>
      {sales.off.count > 0 && <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">{T(oneOr(sales.off.count, `1 bill (${money(sales.off.value)}) was made with GST off. It is not counted here.`, `${sales.off.count} bills (${money(sales.off.value)}) were made with GST off. They are not counted here.`), oneOr(sales.off.count, `1 बिल (${money(sales.off.value)}) GST बंद रखकर बना है। वह यहाँ नहीं गिना।`, `${sales.off.count} बिल (${money(sales.off.value)}) GST बंद रखकर बने हैं। वे यहाँ नहीं गिने।`))}</p>}
      <section className={card}>
        <h2 className="text-sm font-bold">{T("By rate", "Rate के हिसाब से")}</h2>
        {sales.byRate.length ? <HeadTable T={T} rows={sales.byRate.map((r) => ({ name: pct(r.bp), taxable: r.taxable, tax: r }))} /> : <p className="text-sm text-muted">{T("No bill with GST in this month.", "इस महीने GST वाला कोई बिल नहीं।")}</p>}
      </section>
      <section className={card}>
        <h2 className="text-sm font-bold">{T("Files for the CA", "CA के लिए files")}</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => saveFile(`gstr1-${d.month}.csv`, msGstr1Csv(report))} className={plainBtn}><Download className="h-4 w-4" /> {T("GSTR-1 data", "GSTR-1 का data")}</button>
          <button type="button" onClick={() => saveFile(`hsn-${d.month}.csv`, msHsnCsv(report))} className={plainBtn}><Download className="h-4 w-4" /> {T("HSN summary", "HSN सार")}</button>
          <Link href={`/poster/mobile/bills${q}`} className={plainBtn}>{T("All bills", "सारे बिल")} <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {noHsn > 0 && <p className="text-[13px] text-amber-800">{T("Some goods sold have no HSN code. Write it on the item once; the next bills will carry it.", "कुछ बिके सामान का HSN code नहीं है। Item पर एक बार लिख दें, अगले बिलों में आ जाएगा।")}</p>}
      </section>
      <p className="text-[13px] text-muted">{T("Challans, orders and estimates are not a sale and are not counted.", "चालान, order और estimate बिक्री नहीं हैं, इसलिए नहीं गिने जाते।")}</p>
    </div>
  );
}
