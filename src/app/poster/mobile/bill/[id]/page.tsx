"use client";
// One bill or estimate: the slip itself, and what the counter does next — print, WhatsApp, take the udhaar payment, turn an
// estimate into a bill, or cancel it with a reason (its stock comes back; a bill is never deleted).
import { noLoad } from "@/lib/say";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Ban, Check, Pencil, Undo2, FileBadge2, FileCheck2, Link2, LoaderCircle, MessageCircle, Plus, Printer, Star, Truck, Users, Wallet } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { AGAIN_KEY } from "@/lib/mobile-again";
import { useWorkspace } from "@/components/orders/orders-common";
import { Receipt } from "@/components/mobile/receipt";
import { MsHelp } from "@/components/mobile/page-help";
import { FieldTip } from "@/components/field-tip";
import { inr, paiseOf, type Payment } from "@/lib/jewellery";
import { isLoose, unitWord, validUpi, type BillRow, type MsSetup } from "@/lib/mobile";
import { newClientId } from "@/lib/mobile-offline";
import { UpiQr } from "@/components/mobile/upi-qr";
import type { MsAccess } from "@/lib/mobile-types";
import type { GovNum } from "@/lib/gst-files";
import { printCss } from "@/lib/print-page";
import { printDoc } from "@/lib/pc";
import { ShortcutsHint, useBillShortcuts } from "@/components/pc/shortcuts";

/** A payment that can have a receipt of its own: money that came, not a return, exchange or points set against the bill. */
const hasReceipt = (p: Payment) => p.paise > 0 && !!p.at && !/^(Return|Exchange|Points|TDS|Advance) /.test(p.ref || "");

type Ans = { gov?: GovNum | null; advance?: number; review?: boolean; lead?: string | null; bill: BillRow; setup: MsSetup; access: MsAccess; shop: string; link: string; returned?: number[]; returns?: { id: string; code: string; total_paise: number }[]; from?: { id: string; code: string } | null; error?: string };

function BillView() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const g = useGeneral();
  const ws = useWorkspace();
  const made = sp.get("new");
  const [d, setD] = useState<Ans | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState<{ ok: boolean; t: string; link?: string; open?: string } | null>(
    made === "sent" ? { ok: true, t: T("✅ Saved and sent on WhatsApp.", "✅ Save हुआ और WhatsApp पर भेज दिया।") }
      : made === "notsent" ? { ok: false, t: T("Saved. But it did not go on WhatsApp — use the button below.", "Save हो गया। पर WhatsApp पर नहीं गया — नीचे के बटन से भेजें।") }
      : made ? { ok: true, t: T("✅ Saved.", "✅ Save हो गया।") } : null);
  const [busy, setBusy] = useState("");
  const [pay, setPay] = useState({ mode: "cash" as Payment["mode"], amount: "" });
  /** The name of this payment: tapped again when no answer came, it is written once. */
  const payKey = useRef(newClientId());
  const [cancelling, setCancelling] = useState(false);
  const [paid, setPaid] = useState(false);       // the udhaar was cleared on this screen just now
  const [asked, setAsked] = useState(false);     // the review was asked from this screen: the button does not ask twice
  const [reason, setReason] = useState("");
  const [ret, setRet] = useState<{ open: boolean; qty: Record<number, string>; mode: Payment["mode"]; why: string }>({ open: false, qty: {}, mode: "cash", why: "" });
  const asQ = ws.q ? `?${ws.q}` : "";
  /** Print: silent to the default printer in the Electron shell (desktop/), the browser's print box elsewhere. */
  const print = useCallback(async () => {
    const paper = d?.setup.paper;
    const how = await printDoc(paper === "58" || paper === "80" || paper === "a5" || paper === "a4" ? paper : undefined);
    if (how === "silent") setNote({ ok: true, t: hi ? "🖨️ Printer पर भेज दिया।" : "🖨️ Sent to the printer." });
  }, [d?.setup.paper, hi]);
  // A computer's keyboard: Ctrl+P prints this bill, Ctrl+N (Alt+N in Chrome / Edge) starts the next one (components/pc/shortcuts.tsx).
  useBillShortcuts({ print: () => void print(), new: () => { if (d?.access.owner || d?.access.rights.includes("bill" as never)) router.push(`/poster/mobile/bill${asQ}`); } }, !!d);

  const load = useCallback(async () => {
    try {
      const r = await api<Ans>(`/api/mobile/bills/${id}${asQ}`, { fresh: true });
      if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
      setD(r.data);
    } catch { setErr("No internet. Saved bills open when the network is back."); }
  }, [id, asQ]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(); })(); }, [router, load]);

  // "Change": a saved bill is never edited (its number, stock and tax are written). It is cancelled, and a new bill opens with the
  // same customer and lines filled in, to be corrected and saved under the next number.
  async function change(b: BillRow) {
    const got = b.total_paise - b.balance_paise;
    if (!(await confirmSheet({ title: T(`Change bill ${b.code}?`, `बिल ${b.code} बदलें?`), body: T("This bill is cancelled and a new one opens with the same customer and items filled in. Correct it and save: it gets the next bill number.", "यह बिल रद्द होगा और वही ग्राहक और items भरा हुआ नया बिल खुलेगा। उसे ठीक करके save करें: उसे अगला बिल नंबर मिलेगा।") + (got > 0 ? T(` ${inr(got)} was received on this bill: enter it again on the new one.`, ` इस बिल पर ${inr(got)} मिले थे: नए बिल पर उन्हें दोबारा भरें।`) : ""), ok: T("Cancel and make again", "रद्द करके दोबारा बनाएँ"), cancel: T("Keep it", "रहने दें"), danger: true }))) return;
    setBusy("change"); setNote(null);
    try {
      const r = await api<{ error?: string; hi?: string }>(`/api/mobile/bills/${id}`, { method: "PATCH", json: { as: ws.as || undefined, action: "cancel", reason: "Changed: made again" } });
      if (!r.ok) { setBusy(""); setNote({ ok: false, t: (hi && r.data.hi) || r.data.error || T("Could not cancel the bill.", "बिल रद्द नहीं हुआ।") }); return; }
      try {
        sessionStorage.setItem(AGAIN_KEY, JSON.stringify({
          cust: { name: b.customer_name ?? "", phone: (b.customer_phone ?? "").replace(/\D/g, "").slice(-10) },
          more: { gstin: b.customer_gstin ?? "", state: "", due: b.due_date ?? "", day: "" }, notes: b.notes ?? "",
          cart: (b.lines ?? []).map((l, i) => ({ key: `a${i}`, itemId: l.itemId ?? "", name: l.name, qty: l.qty, price: String(l.price / 100), disc: l.discount ? String(l.discount / 100) : "", imei: l.imei ?? "", serial: !!l.imei, gstBp: l.gstBp, stock: null, ...(l.batchId ? { batch: true, batchId: l.batchId } : {}), ...(l.unit ? { unit: l.unit } : {}) })),
        }));
      } catch { /* storage off: the new bill opens empty */ }
      router.push(`/poster/mobile/bill${asQ}`);
    } catch { setBusy(""); setNote({ ok: false, t: T("No internet. Try again when the network is back.", "इंटरनेट नहीं है। नेटवर्क आने पर फिर करें।") }); }
  }
  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(action); setNote(null);
    let r: { ok: boolean; data: { bill?: BillRow; paper?: string; sent?: boolean; link?: string; error?: string; hi?: string; note?: { en: string; hi: string } } };
    try { r = await api(`/api/mobile/bills/${id}`, { method: "PATCH", json: { as: ws.as || undefined, action, ...extra } }); }
    catch { setBusy(""); setNote({ ok: false, t: T("No internet. Try again when the network is back.", "इंटरनेट नहीं है। नेटवर्क आने पर फिर करें।") }); return; }
    setBusy("");
    if (action === "send" || action === "remind") {
      setNote(r.data.sent ? { ok: true, t: action === "remind" ? T("✅ Reminder sent on WhatsApp.", "✅ याद-दिलाई WhatsApp पर भेज दी।") : T("✅ Sent on WhatsApp.", "✅ WhatsApp पर भेज दिया।") } : { ok: false, t: r.data.error || T("Not sent.", "नहीं गया।"), link: r.data.link });
      return;
    }
    if (!r.ok) { setNote({ ok: false, t: (hi && r.data.hi) || r.data.error || T("Could not save.", "Save नहीं हुआ।") }); return; }
    if (action === "review") { setAsked(true); setNote({ ok: true, t: T("✅ Review asked. If your WhatsApp is not linked here, the ready message comes to you to send.", "✅ Review माँग लिया। अगर आपका WhatsApp यहाँ जुड़ा नहीं है, तो तैयार message आपके पास आएगा, आप भेज दें।") }); return; }
    if (action === "pay" && r.data.bill && r.data.bill.balance_paise <= 0) setPaid(true);
    if (action === "return" && r.data.bill) { setRet({ open: false, qty: {}, mode: "cash", why: "" }); router.push(`/poster/mobile/bill/${r.data.bill.id}${asQ ? `${asQ}&` : "?"}new=1`); return; }
    if (action === "receipt" && r.data.paper) { router.push(`/poster/mobile/papers/${r.data.paper}${asQ}`); return; }
    if (action === "advance") void load();
    if (action === "convert" && r.data.bill) { router.push(`/poster/mobile/bill/${r.data.bill.id}${asQ ? `${asQ}&` : "?"}new=1`); return; }
    if (r.data.bill) setD((x) => (x ? { ...x, bill: r.data.bill! } : x));
    setNote({ ok: true, t: r.data.note ? `✅ ${T(r.data.note.en, r.data.note.hi)}` : T("✅ Saved.", "✅ Save हो गया।") });
    if (action === "pay") payKey.current = newClientId();
    setPay({ mode: "cash", amount: "" }); setCancelling(false);
  }

  if (err) return <ErrNote err={err} />;
  if (!d) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const { bill, setup, access } = d;
  const can = (r: string) => access.owner || access.rights.includes(r as never);
  const open = bill.status === "open";
  const btn = "inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold disabled:opacity-50";
  const inp = "rounded-lg border border-border bg-surface px-2 py-2 text-sm";

  return (
    <div className="space-y-3">
      {/* Only the slip goes to paper, at the paper's size (lib/print-page.ts). */}
      <style>{printCss(setup.paper)}</style>
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link href={`/poster/mobile${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {shopLabel(g, hi)}</Link>
        <span className="ml-auto"><ShortcutsHint only={["print", "new"]} /></span>
        {can("bill") && <Link href={`/poster/mobile/bill${asQ}`} className="inline-flex items-center gap-1 rounded-xl grad-brand px-3 py-2 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> {T("Next bill", "अगला बिल")}</Link>}
        {/* Exchange: the item came back, the customer takes another one. The new bill opens with the same customer. */}
        {can("bill") && bill.kind === "return" && <Link href={`/poster/mobile/bill${asQ ? `${asQ}&` : "?"}name=${encodeURIComponent(bill.customer_name ?? "")}&phone=${(bill.customer_phone ?? "").replace(/\D/g, "").slice(-10)}`} className="inline-flex items-center gap-1 rounded-xl border border-brand px-3 py-2 text-sm font-semibold text-brand-ink"><Plus className="h-4 w-4" /> {T("Give another item (new bill, same customer)", "बदले में दूसरा item दें (नया बिल, वही ग्राहक)")}</Link>}
      </div>
      <MsHelp k="billView" />

      <div className="flex flex-wrap gap-2 print:hidden">
        <button type="button" onClick={() => void print()} className={btn}><Printer className="h-4 w-4" /> Print</button>
        <button type="button" disabled={!!busy || !bill.customer_phone} onClick={() => void act("send")} className={`${btn} !border-[#25D366] !text-[#128C7E]`}>{busy === "send" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />} {T("Send on WhatsApp", "WhatsApp पर भेजें")}</button>
        <button type="button" onClick={() => { void navigator.clipboard?.writeText(d.link).catch(() => {}); setNote({ ok: true, t: T("✅ Customer link copied.", "✅ ग्राहक का लिंक कॉपी हो गया।"), open: d.link }); }} className={btn}><Link2 className="h-4 w-4" /> {T("Copy link", "लिंक कॉपी")}</button>
        {bill.kind === "estimate" && open && can("bill") && <button type="button" disabled={!!busy} onClick={() => void act("convert")} className={`${btn} grad-brand !border-transparent text-white`}><FileCheck2 className="h-4 w-4" /> {T("Make the bill", "बिल बनाएँ")}</button>}
        {bill.kind === "estimate" && open && can("bill") && ([["order", T("Order", "Order")], ["challan", T("Challan", "चालान")], ["proforma", "Proforma"]] as const).map(([k, w]) => <Link key={k} href={`/poster/mobile/papers/new${asQ ? `${asQ}&` : "?"}kind=${k}&from=bill:${bill.id}`} className={btn}>→ {w}</Link>)}
        {/* Only a GST-registered shop sees these two; each opens its own tab of the e-way / e-invoice page (file, or straight through the shop's GSP). */}
        {setup.gstOn && setup.gstin && bill.gst_on && (bill.kind === "sale" || bill.kind === "return") && !!bill.customer_gstin && bill.status !== "cancelled" && can("bill") && <Link href={`/poster/mobile/gst/file${asQ ? `${asQ}&` : "?"}bill=${bill.id}&kind=irn`} className={btn}><FileBadge2 className="h-4 w-4" /> E-invoice{d.gov?.irn ? <Check className="h-4 w-4 text-good" /> : null}</Link>}
        {setup.gstOn && setup.gstin && bill.gst_on && bill.kind === "sale" && bill.status !== "cancelled" && can("bill") && <Link href={`/poster/mobile/gst/file${asQ ? `${asQ}&` : "?"}bill=${bill.id}&kind=ewb`} className={btn}><Truck className="h-4 w-4" /> E-way bill{d.gov?.ewb ? <Check className="h-4 w-4 text-good" /> : null}</Link>}
        {bill.kind === "sale" && bill.status !== "cancelled" && can("cancel") && <button type="button" onClick={() => setRet({ ...ret, open: !ret.open })} className={btn}><Undo2 className="h-4 w-4" /> {T("Return items", "सामान वापसी")}</button>}
        {bill.kind === "sale" && bill.status !== "cancelled" && bill.status !== "converted" && can("cancel") && <button type="button" disabled={!!busy} onClick={() => void change(bill)} className={btn}><Pencil className="h-4 w-4" /> {T("Change", "बदलें")}</button>}
        {bill.kind !== "return" && bill.status !== "cancelled" && bill.status !== "converted" && can("cancel") && <button type="button" onClick={() => setCancelling(!cancelling)} className={`${btn} text-danger`}><Ban className="h-4 w-4" /> {T("Cancel", "रद्द करें")}</button>}
      </div>
      {!bill.customer_phone && <p className="text-[12px] text-muted print:hidden">{T("No mobile on this bill, so WhatsApp is off. Copy link still works.", "इस बिल पर मोबाइल नहीं है, इसलिए WhatsApp बंद है। लिंक कॉपी चलेगा।")}</p>}
      {note && <p className={`text-sm font-semibold print:hidden ${note.ok ? "text-good" : "text-danger"}`}>{note.t} {note.link && <a href={note.link} target="_blank" rel="noreferrer" className="underline">{T("Send it yourself →", "खुद भेजें →")}</a>}{note.open && <a href={note.open} target="_blank" rel="noreferrer" className="underline">{T("Open →", "खोलें →")}</a>}</p>}

      {/* After the bill, the next thing (launch plan F3): shown when the bill was just saved, or its udhaar was just cleared. */}
      {(made || paid) && bill.kind === "sale" && bill.status !== "cancelled" && ((d.review && !!bill.customer_phone) || !!d.lead) && (
        <div className="space-y-2 rounded-2xl border border-brand/30 bg-brand-soft/60 p-3 print:hidden">
          <p className="text-[12px] font-bold text-muted">{T("What next?", "अब आगे?")}</p>
          {d.review && bill.customer_phone && (
            <button type="button" disabled={!!busy || asked} onClick={() => void act("review")} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left text-sm font-semibold disabled:opacity-60">
              {busy === "review" ? <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" /> : asked ? <Check className="h-4 w-4 shrink-0 text-good" /> : <Star className="h-4 w-4 shrink-0 text-amber-500" />}
              <span className="min-w-0 flex-1">{asked ? T("Review asked", "Review माँग लिया") : T("Ask this customer for a review", "इस ग्राहक से review माँगें")}<span className="block text-[12px] font-normal text-muted">{T("One thank-you message with your review link goes on WhatsApp.", "धन्यवाद और आपके review link का एक message WhatsApp पर जाएगा।")}</span></span>
            </button>
          )}
          {d.lead && (
            <Link href={`/poster/crm?lead=${d.lead}${ws.as ? `&team=${ws.as}` : ""}`} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold">
              <Users className="h-4 w-4 shrink-0 text-brand" /><span className="min-w-0 flex-1">{T("Open the customer", "ग्राहक खोलें")}</span><ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
            </Link>
          )}
        </div>
      )}

      {cancelling && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-danger/40 bg-danger/5 p-3 print:hidden">
          <p className="w-full text-[12px] text-muted">{T("Cancel is for a bill made by mistake.", "रद्द करना गलती से बने बिल के लिए है।")}<FieldTip lang={lang} en="The whole bill is cancelled, all its stock comes back, and it leaves today's sale. The bill stays in the list marked Cancelled, with your reason and name. An old phone taken in exchange on it leaves your stock again: give it back to the customer." hi="पूरा बिल रद्द होता है, उसका सारा स्टॉक वापस आता है, और वो आज की बिक्री से हट जाता है। बिल list में 'रद्द' लिखा रहता है, आपकी वजह और नाम के साथ। इस पर exchange में लिया पुराना फ़ोन आपके stock से हट जाता है: उसे ग्राहक को लौटा दें।" /></p>
          <input className={`${inp} flex-1`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={T("Why is it cancelled?", "क्यों रद्द कर रहे हैं?")} />
          <button type="button" disabled={!reason.trim() || !!busy} onClick={() => void act("cancel", { reason })} className="rounded-lg bg-danger px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{T("Cancel this bill", "ये बिल रद्द करें")}</button>
        </div>
      )}

      {d.from && <p className="text-sm print:hidden">{T("Return against bill", "इस बिल की वापसी")}: <Link href={`/poster/mobile/bill/${d.from.id}${asQ}`} className="font-semibold text-brand-ink">{d.from.code} →</Link></p>}
      {(d.returns ?? []).length > 0 && <p className="text-sm print:hidden">{T("Returned", "वापस आया")}: {d.returns!.map((x) => <Link key={x.id} href={`/poster/mobile/bill/${x.id}${asQ}`} className="mr-2 font-semibold text-brand-ink">{x.code} ({inr(x.total_paise)}) →</Link>)}</p>}
      {ret.open && bill.kind === "sale" && (
        <section className="space-y-2 rounded-xl border border-border bg-surface p-3 print:hidden">
          <p className="text-sm font-bold">{T("What came back?", "क्या वापस आया?")}<FieldTip lang={lang} en="Use this when the customer brings back some items of a correct bill. If the whole bill was made by mistake, use Cancel instead." hi="ये तब इस्तेमाल करें जब सही बने बिल का कुछ सामान ग्राहक वापस लाए। पूरा बिल ही गलती से बना हो तो 'रद्द करें' इस्तेमाल करें।" /></p>
          <p className="text-[12px] text-muted">{T("Type how many pieces of each. The stock goes back in. If this bill has udhaar, the return first clears it; the rest is given back to the customer.", "हर item के कितने पीस वापस आए लिखें। स्टॉक वापस चढ़ जाएगा। इस बिल पर उधार हो तो वापसी पहले उधार घटाती है; बाकी ग्राहक को लौटाना है।")}</p>
          {(bill.lines ?? []).map((l, i) => { const left = Math.round((l.qty - (d.returned?.[i] ?? 0)) * 1000) / 1000; return (
            <label key={i} className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate">{l.name}{l.imei ? ` · ${l.imei}` : ""} <span className="text-muted">({T("can return", "वापस हो सकते हैं")} {left}{l.unit ? ` ${unitWord(l.unit, hi)}` : ""})</span></span>
              <input className={`${inp} w-16 text-center`} inputMode={isLoose(l.unit) ? "decimal" : "numeric"} disabled={left <= 0} value={ret.qty[i] ?? ""} onChange={(e) => setRet({ ...ret, qty: { ...ret.qty, [i]: e.target.value } })} placeholder="0" /></label>); })}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>{T("Give money back by", "पैसा कैसे लौटाएँ")}</span>
            <select className={inp} value={ret.mode} onChange={(e) => setRet({ ...ret, mode: e.target.value as Payment["mode"] })}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option></select>
            <input className={`${inp} min-w-0 flex-1`} value={ret.why} onChange={(e) => setRet({ ...ret, why: e.target.value })} placeholder={T("Why? (optional)", "क्यों? (optional)")} />
            <button type="button" disabled={!!busy || !(bill.lines ?? []).some((_, i) => Number(ret.qty[i]) > 0)} onClick={() => void act("return", { qty: (bill.lines ?? []).map((_, i) => Number(ret.qty[i]) || 0), mode: ret.mode, reason: ret.why })} className="rounded-lg grad-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{T("Take the return", "वापसी लें")}</button>
          </div>
        </section>
      )}
      {bill.kind === "return" && (bill.payments ?? []).length === 0 && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 print:hidden">{T("No money was given back: this return was set against the bill's udhaar.", "पैसा नहीं लौटाया गया: ये वापसी बिल के उधार में से घटा दी गई।")}</p>}

      {bill.kind === "sale" && open && bill.balance_paise > 0 && (
        <section className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50/60 p-3 print:hidden">
          <p className="flex items-center gap-1.5 text-sm font-bold"><Wallet className="h-4 w-4" /> {T("Udhaar left", "उधार बाकी")}: <span className="text-danger">{inr(bill.balance_paise)}</span><FieldTip lang={lang} en="When the customer pays: pick how (Cash / UPI…), type the amount (or tap Full) and tap Take payment. Part payments are fine." hi="ग्राहक पैसा दे तब: कैसे दिया (Cash / UPI…) चुनें, रक़म लिखें (या 'पूरा' दबाएँ) और Take payment दबाएँ। थोड़ा-थोड़ा भी ले सकते हैं।" /></p>
          <div className="flex flex-wrap items-center gap-1.5">
            <select className={inp} value={pay.mode} onChange={(e) => setPay({ ...pay, mode: e.target.value as Payment["mode"] })}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank</option></select>
            <input className={`${inp} w-32`} inputMode="decimal" placeholder="₹" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
            <button type="button" onClick={() => setPay({ ...pay, amount: String(bill.balance_paise / 100) })} className="text-xs font-semibold text-brand-ink">{T("Full", "पूरा")}</button>
            <button type="button" disabled={!paiseOf(pay.amount) || !!busy} onClick={() => void act("pay", { payment: { mode: pay.mode, paise: paiseOf(pay.amount), ref: "", key: payKey.current } })} className="inline-flex items-center gap-1 rounded-lg grad-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Check className="h-4 w-4" /> {T("Take payment", "पेमेंट लें")}</button>
          </div>
          {bill.customer_phone && <p className="flex flex-wrap items-center gap-2 text-[12px]"><button type="button" disabled={!!busy} onClick={() => void act("remind")} className="min-h-10 inline-flex items-center gap-1 rounded-lg border border-[#25D366] bg-surface px-3 py-1.5 text-sm font-semibold text-[#128C7E] disabled:opacity-50">{busy === "remind" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />} {T("Remind on WhatsApp", "WhatsApp पर याद दिलाएँ")}</button>
            <FieldTip lang={lang} en="Sends the customer one polite message with everything they owe you (all their bills) and the bill link, which has a UPI QR to pay." hi="ग्राहक को एक विनम्र message जाता है जिसमें उनका सारा बाकी (सारे बिल) और बिल का लिंक होता है, जिस पर पेमेंट के लिए UPI QR है।" />
            {bill.reminded_at && <span className="text-muted">{T("Last reminded", "पिछली याद-दिलाई")}: {new Date(bill.reminded_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>}</p>}
          {validUpi(setup.upi) && pay.mode === "upi" && <div className="w-fit rounded-xl bg-white p-2 text-black"><UpiQr upi={setup.upi} name={setup.shopName || d.shop} paise={paiseOf(pay.amount) || bill.balance_paise} note={bill.code} size={130} /></div>}
        </section>
      )}
      {(d.advance ?? 0) > 0 && open && bill.kind === "sale" && can("bill") && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-brand/30 bg-brand-soft/60 p-3 text-sm print:hidden"><span><b>{inr(d.advance!)}</b> {T("advance of this customer is waiting.", "इस ग्राहक का advance रखा है।")}</span>
          <button type="button" disabled={!!busy} onClick={() => void act("advance")} className="min-h-10 rounded-lg grad-brand px-3 text-sm font-semibold text-white disabled:opacity-50">{T("Put it on this bill", "इस बिल में लगाएँ")}</button></div>
      )}
      {bill.kind === "sale" && bill.status !== "cancelled" && can("bill") && (bill.payments ?? []).some(hasReceipt) && (
        <p className="flex flex-wrap items-center gap-2 text-[13px] print:hidden"><span className="text-muted">{T("Receipt of money:", "पैसे की रसीद:")}</span>{(bill.payments ?? []).filter(hasReceipt).map((p) => <button key={p.at} type="button" disabled={!!busy} onClick={() => void act("receipt", { at: p.at })} className="min-h-10 rounded-lg border border-border bg-surface px-3 font-semibold">🧾 {inr(p.paise)}</button>)}</p>
      )}
      {bill.status === "cancelled" && bill.cancel_reason && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 print:hidden">{T("Cancelled", "रद्द")}: {bill.cancel_reason}</p>}
      {can("cost") && bill.kind === "sale" && bill.status !== "cancelled" && <p className="text-[12px] text-muted print:hidden">{T("Profit on this bill", "इस बिल का मुनाफ़ा")}: <b>{inr(bill.profit_paise)}</b> <span>({T("only you see this", "ये सिर्फ़ आपको दिखता है")})</span></p>}

      <div className="overflow-x-auto rounded-2xl border border-border bg-neutral-100 py-3 shadow-card print:border-0 print:bg-white print:py-0 print:shadow-none"><Receipt bill={bill} setup={setup} shop={d.shop} gov={d.gov} /></div>
    </div>
  );
}

export default function BillPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><BillView /></Suspense>;
}
