"use client";
// Purchase: stock that came in from a supplier. Counted items go up by their number and take the new cost; a phone gets one
// unit for every IMEI scanned. An item that tracks batches takes the batch number, mfg and expiry of what came (migration 0147).
import { noLoad } from "@/lib/say";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileText, LoaderCircle, MessageCircle, PackageCheck, Search, Trash2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { useWorkspace } from "@/components/orders/orders-common";
import { FieldTip } from "@/components/field-tip";
import { inr, paiseOf } from "@/lib/jewellery";
import { toCsv } from "@/lib/jewellery-reports";
import { isLoose, qtyFor, unitWord, itemMatches, itemTitle, lowToOrder, type ItemRow, type MsSetup, type PurchaseLine } from "@/lib/mobile";
import type { MsAccess } from "@/lib/mobile-types";
import { billTotalOf, cleanGstin, draftGst, gstinLooksWrong, newTax, type TaxDraft } from "@/lib/gst";
import { PurchaseTax, farOf } from "@/components/mobile/purchase-tax";
import { MsHelp } from "@/components/mobile/page-help";
import { EntryPapers, usePapers } from "@/components/mobile/books-papers";

type Item = ItemRow & { stock: number };
type Loaded = { items: Item[]; setup: MsSetup; access: MsAccess; error?: string };
type PL = { key: string; itemId: string; name: string; serial: boolean; qty: string; cost: string; imeis: string; batch?: boolean; batch_no?: string; mfg_date?: string; expiry_date?: string; mrp?: string; unit?: string };
type Past = { id: string; supplier_name: string; supplier_phone: string; supplier_gstin?: string; bill_no: string; bill_date: string | null; lines: PurchaseLine[]; total_paise: number; paid_paise: number; created_at: string; status?: string; notes?: string; has_gst?: boolean };
/** The order as the supplier reads it on WhatsApp. */
const poText = (shop: string, p: Pick<Past, "lines">, hi: boolean) => [hi ? `नमस्ते 🙏 ${shop} का order:` : `Hello 🙏 Order from ${shop}:`, ...(p.lines ?? []).map((l) => `• ${l.name} × ${l.qty}`), hi ? "कृपया उपलब्धता और रेट बताएँ। धन्यवाद।" : "Please confirm availability and rates. Thank you."].join("\n");
const waTo = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
let seq = 0;
const imeiList = (s: string) => s.split(/[\s,]+/).filter(Boolean);

export default function PurchasePage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const g = useGeneral();
  const ws = useWorkspace();
  const asQ = ws.q ? `?${ws.q}` : "";
  const [d, setD] = useState<Loaded | null>(null);
  const [past, setPast] = useState<Past[]>([]);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [lines, setLines] = useState<PL[]>([]);
  const [sup, setSup] = useState({ name: "", phone: "", bill_no: "", bill_date: "", paid: "" });
  // How the supplier was paid: cash leaves the day's drawer (Day close), the rest does not.
  const [paidMode, setPaidMode] = useState("cash");
  const [supGstin, setSupGstin] = useState("");
  // GST of this bill (lib/gst.ts): offered only when GST is on in Settings and the place for it exists (migration 0143).
  const [tax, setTax] = useState<TaxDraft>(newTax);
  const [gstReady, setGstReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; t: string } | null>(null);
  const [pay, setPay] = useState<{ id: string; amount: string }>({ id: "", amount: "" });
  const [order, setOrder] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("order") === "1");
  const [poId, setPoId] = useState("");
  const papers = usePapers("kind=purchase", ws);
  const [sendPo, setSendPo] = useState<{ phone: string; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([api<Loaded>(`/api/mobile/items${asQ}`, { fresh: true }), api<{ purchases?: Past[]; gst_ready?: boolean }>(`/api/mobile/purchases${asQ}`, { fresh: true })]);
      if (!a.ok) { setErr(a.data?.error || noLoad()); return; }
      setErr(""); setD(a.data); setPast(b.ok ? b.data.purchases ?? [] : []); setGstReady(b.ok && b.data.gst_ready === true);
    } catch { setErr("No internet. Purchases need the network."); }
  }, [asQ]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(); })(); }, [router, load]);

  const found = useMemo(() => (d && q.trim() ? d.items.filter((i) => i.active && i.kind !== "service" && itemMatches(i, q)).slice(0, 20) : []), [d, q]);

  const change = (key: string, p: Partial<PL>) => setLines((c) => c.map((x) => (x.key === key ? { ...x, ...p } : x)));
  function add(i: Item) {
    setNote(null); setQ("");
    setLines((c) => (c.some((x) => x.itemId === i.id) ? c : [...c, { key: `p${++seq}`, itemId: i.id, name: itemTitle(i), serial: i.serial, qty: "", cost: i.cost_paise ? String(i.cost_paise / 100) : "", imeis: "", batch: i.track_batch === true && !i.serial, ...(i.unit && !i.serial ? { unit: i.unit } : {}) }]));
  }
  /** A supplier typed before is known: the GSTIN need not be typed again. */
  const gstinFor = (name: string) => { const n = name.trim().toLowerCase(); return n ? cleanGstin(past.find((p) => p.supplier_gstin && p.supplier_name.trim().toLowerCase() === n)?.supplier_gstin) : ""; };
  async function save() {
    setNote(null);
    const body = lines.map((l) => ({ itemId: l.itemId, name: l.name, qty: Math.max(0, qtyFor(l.unit, Number(l.qty) || 0)), ...(l.unit ? { unit: l.unit } : {}), cost: paiseOf(l.cost), imeis: l.serial ? imeiList(l.imeis) : [], ...(l.batch && !order && (l.batch_no?.trim() || l.mfg_date || l.expiry_date || paiseOf(l.mrp ?? "")) ? { batch: { batch_no: (l.batch_no ?? "").trim(), mfg_date: l.mfg_date || "", expiry_date: l.expiry_date || "", mrp: paiseOf(l.mrp ?? "") } } : {}) }));
    const empty = lines.find((l, n) => !(l.serial && !order ? body[n].imeis.length : body[n].qty));
    if (withGst && tax.kind === "tax" && !gst) { setNote({ ok: false, t: T("Fill the value before GST on this bill, or choose “Fill later”.", "GST से पहले की रकम भरें, या “बाद में भरेंगे” चुनें।") }); return; }
    if (empty) { setNote({ ok: false, t: empty.serial && !order ? T(`Scan the IMEIs of ${empty.name}.`, `${empty.name} के IMEI scan करें।`) : order ? T(`Type how many to order: ${empty.name}.`, `कितने मँगाने हैं लिखें: ${empty.name}।`) : T(`Type how many came: ${empty.name}.`, `कितने आए लिखें: ${empty.name}।`) }); return; }
    setBusy(true);
    let store = "";
    try { store = localStorage.getItem("shubhora.ms-store") ?? ""; } catch { /* ignore */ }
    try {
      const r = await api<{ ok?: boolean; error?: string; gst_saved?: boolean }>("/api/mobile/purchases", { method: "POST", json: { as: ws.as || undefined, supplier_name: sup.name, supplier_phone: sup.phone, supplier_gstin: supGstin || undefined, bill_no: sup.bill_no, bill_date: sup.bill_date || undefined, paid_paise: order ? 0 : paiseOf(sup.paid), paid_mode: paidMode, lines: body.map((l) => (order ? { ...l, imeis: [] } : l)), order, po_id: poId || undefined, store, gst: gst ?? undefined } });
      setBusy(false);
      if (!r.ok) { setNote({ ok: false, t: r.data?.error || T("Could not save.", "Save नहीं हुआ।") }); return; }
      const phone = sup.phone.replace(/\D/g, "").slice(-10);
      setSendPo(order && phone.length === 10 ? { phone: `91${phone}`, text: poText(d?.setup.shopName || "", { lines: body }, hi) } : null);
      setLines([]); setSup({ name: "", phone: "", bill_no: "", bill_date: "", paid: "" }); setSupGstin(""); setTax(newTax()); setPoId("");
      if (r.data.gst_saved === false) { setNote({ ok: false, t: T("The purchase is saved, but its GST details are not. Fill them once more on the GST page.", "ख़रीद save हो गई, पर उसका GST नहीं। GST वाले page पर एक बार और भरें।") }); void load(); return; }
      setNote({ ok: true, t: order ? T("✅ Order saved. Send it to the supplier; when the goods come, tap 'Goods came' on it.", "✅ Order save हो गया। सप्लायर को भेजें; माल आने पर उस पर 'माल आ गया' दबाएँ।") : T("✅ Saved. The stock has gone up.", "✅ Save हो गया। स्टॉक बढ़ गया।") }); void load();
    } catch { setBusy(false); setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
  }

  async function paySupplier() {
    setBusy(true); setNote(null);
    try {
      // `had` = what this list shows as paid: the same tap again, after its answer was lost on the way, writes nothing a second time.
      const r = await api<{ ok?: boolean; error?: string; hi?: string }>("/api/mobile/purchases", { method: "PATCH", json: { as: ws.as || undefined, id: pay.id, paise: paiseOf(pay.amount), mode: paidMode, had: past.find((p) => p.id === pay.id)?.paid_paise } });
      setBusy(false);
      if (!r.ok) { setNote({ ok: false, t: (hi && r.data?.hi) || r.data?.error || T("Could not save.", "Save नहीं हुआ।") }); if (r.status === 409) { setPay({ id: "", amount: "" }); void load(); } return; }
      setPay({ id: "", amount: "" }); setNote({ ok: true, t: T("✅ Payment noted.", "✅ पेमेंट दर्ज हो गया।") }); void load();
    } catch { setBusy(false); setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
  }
  // A purchase typed wrong: taken back whole (its stock goes out again), to be typed again the right way.
  async function cancelPurchase(p: Past) {
    const paid = p.paid_paise > 0 ? T(` ${inr(p.paid_paise)} is noted as paid to the supplier: that note goes with it.`, ` सप्लायर को ${inr(p.paid_paise)} दिया हुआ दर्ज है: वह भी इसके साथ हट जाएगा।`) : "";
    if (!(await confirmSheet({ title: T("Cancel this purchase?", "यह ख़रीद cancel करें?"), body: T("Use this for a purchase typed wrong. The stock it added goes out again and it leaves the supplier's dues and your reports. It cannot be opened again: type it once more the right way.", "यह ग़लत चढ़ी ख़रीद के लिए है। इससे जो stock बढ़ा था वह वापस घट जाएगा, और यह सप्लायर के बाकी और reports से हट जाएगी। दोबारा नहीं खुलेगी: सही करके फिर से चढ़ाएँ।") + paid, ok: T("Cancel the purchase", "ख़रीद cancel करें"), cancel: T("Keep it", "रहने दें"), danger: true }))) return;
    setBusy(true); setNote(null);
    try {
      const r = await api<{ ok?: boolean; error?: string; hi?: string }>("/api/mobile/purchases", { method: "PATCH", json: { as: ws.as || undefined, action: "cancel_received", id: p.id, reason: "typed wrong" } });
      setBusy(false);
      if (!r.ok) { setNote({ ok: false, t: (hi && r.data?.hi) || r.data?.error || T("Could not cancel.", "Cancel नहीं हुआ।") }); return; }
      setNote({ ok: true, t: T("✅ Purchase cancelled. Its stock is taken back.", "✅ ख़रीद cancel हो गई। उसका stock वापस घट गया।") }); void load();
    } catch { setBusy(false); setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
  }
  async function cancelPo(id: string) {
    if (!(await confirmSheet({ title: T("Cancel this order?", "यह order रद्द करें?"), body: T("A cancelled order cannot be opened again. You can make a new one.", "रद्द किया हुआ order दोबारा नहीं खुलेगा। आप नया बना सकते हैं।"), ok: T("Cancel order", "Order रद्द करें"), cancel: T("Keep it", "रहने दें"), danger: true, hi }))) return;
    setBusy(true);
    try { const r = await api<{ error?: string }>("/api/mobile/purchases", { method: "PATCH", json: { as: ws.as || undefined, action: "cancel", id } }); if (!r.ok) setNote({ ok: false, t: r.data?.error || "" }); else void load(); } catch { /* offline */ }
    setBusy(false);
  }
  // The order, or the goods received note, as a paper to print or send (lib/papers.ts): made once, then opened.
  async function paper(id: string, kind: "po" | "grn") {
    setBusy(true); setNote(null);
    try {
      const r = await api<{ paper?: { id: string }; error?: string }>("/api/mobile/papers", { method: "POST", json: { as: ws.as || undefined, kind, purchase_id: id } });
      if (r.ok && r.data.paper) { router.push(`/poster/mobile/papers/${r.data.paper.id}${asQ}`); return; }
      setNote({ ok: false, t: r.data?.error || T("Could not make the paper.", "काग़ज़ नहीं बना।") });
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy(false);
  }
  function receive(p: Past) {
    if (!d) return;
    setOrder(false); setPoId(p.id); setSendPo(null); setNote(null);
    setSup({ name: p.supplier_name, phone: p.supplier_phone.replace(/^\+91/, ""), bill_no: "", bill_date: "", paid: "" }); setSupGstin(cleanGstin(p.supplier_gstin) || gstinFor(p.supplier_name)); setTax(newTax());
    setLines((p.lines ?? []).map((l) => { const it = d.items.find((i) => i.id === l.itemId); return { key: `p${++seq}`, itemId: l.itemId, name: it ? itemTitle(it) : l.name, serial: !!it?.serial, qty: String(l.qty), cost: l.cost ? String(l.cost / 100) : it?.cost_paise ? String(it.cost_paise / 100) : "", imeis: "", batch: it?.track_batch === true && !it.serial, ...(it?.unit && !it.serial ? { unit: it.unit } : {}) }; }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  const amount = (l: PL) => Math.round((l.serial && !order ? imeiList(l.imeis).length : Math.max(0, qtyFor(l.unit, Number(l.qty) || 0))) * paiseOf(l.cost));
  const withGst = !order && gstReady && !!d?.setup.gstOn && (d.access.owner || d.access.rights.includes("cost"));
  const costs = lines.map((l) => { const it = d?.items.find((i) => i.id === l.itemId); return { name: l.name, hsn: it?.hsn, bp: it?.gst_bp, amount: amount(l) }; });
  const own = d?.setup.stateCode ?? "", gst = withGst ? draftGst(tax, costs, farOf(tax, supGstin, own)) : null;
  const total = billTotalOf(lines.reduce((a, l) => a + amount(l), 0), gst);
  const orders = past.filter((p) => p.status === "ordered");
  const done = past.filter((p) => !p.status || p.status === "received");
  // What the shop owes, supplier by supplier.
  const owed = new Map<string, number>();
  for (const p of done) { const due = p.total_paise - p.paid_paise; if (due > 0) owed.set(p.supplier_name || "—", (owed.get(p.supplier_name || "—") ?? 0) + due); }

  // What was bought, supplier by supplier (the purchases loaded here).
  const modeSelect = (cls: string) => <select aria-label={T("Paid by", "कैसे दिया")} className={cls} value={paidMode} onChange={(e) => setPaidMode(e.target.value)}><option value="cash">{T("Cash", "नक़द")}</option><option value="upi">UPI</option><option value="bank">{T("Bank", "बैंक")}</option><option value="card">{T("Card", "कार्ड")}</option></select>;
  const bySup = new Map<string, { n: number; total: number; paid: number }>();
  for (const p of done) { const k = p.supplier_name || "—", x = bySup.get(k) ?? { n: 0, total: 0, paid: 0 }; x.n += 1; x.total += p.total_paise; x.paid += p.paid_paise; bySup.set(k, x); }

  if (err) return <ErrNote err={err} />;
  if (!d) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const can = (r: string) => d.access.owner || d.access.rights.includes(r as never);
  const inp = "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";
  const small = "rounded-lg border border-border bg-surface px-2 py-1.5 text-sm";
  const lab = "block text-[12px] font-semibold text-muted";
  return (
    <div className="space-y-3">
      <Link href={`/poster/mobile${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {shopLabel(g, hi)}</Link>
      <h1 className="text-lg font-bold">{T("Purchase (stock in)", "ख़रीद (माल आया)")}</h1>
      {can("cost") && done.length > 0 && <button type="button" onClick={() => { const u = URL.createObjectURL(new Blob(["\ufeff", toCsv([["Date", "Supplier", "Supplier GSTIN", "Bill no", "Bill date", "Items", "Total", "Paid", "Still to pay"], ...done.map((x) => [new Date(Date.parse(x.created_at) + 5.5 * 3600_000).toISOString().slice(0, 10), x.supplier_name, x.supplier_gstin ?? "", x.bill_no, x.bill_date ?? "", (x.lines ?? []).map((l) => `${l.name} x ${l.qty}`).join("; "), x.total_paise / 100, x.paid_paise / 100, Math.max(0, x.total_paise - x.paid_paise) / 100])])], { type: "text/csv;charset=utf-8" })); const el = document.createElement("a"); el.href = u; el.download = "purchases.csv"; el.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); }} className="rounded-full border border-border px-3 py-1 text-[13px] font-semibold">{T("Download purchases (CSV)", "ख़रीद की list download (CSV)")}</button>}
      <MsHelp k="purchase" />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => { setOrder(false); setSendPo(null); }} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${!order ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}>{T("Stock came in", "माल आया")}</button>
        <button type="button" onClick={() => { setOrder(true); setPoId(""); setSendPo(null); }} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${order ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}>{T("Order to supplier (PO)", "सप्लायर को order (PO)")}</button>
        {order && !poId && d && lowToOrder(d.items).some((x) => !lines.some((l) => l.itemId === x.item.id)) && <button type="button" onClick={() => setLines((c) => [...c, ...lowToOrder(d.items).filter((x) => !c.some((l) => l.itemId === x.item.id)).map((x) => ({ key: `p${++seq}`, itemId: x.item.id, name: itemTitle(x.item), serial: x.item.serial, qty: String(x.qty), cost: x.item.cost_paise ? String(x.item.cost_paise / 100) : "", imeis: "" }))])} className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">📦 {T(`Add all ${lowToOrder(d.items).length} low-stock items`, `कम स्टॉक वाले सारे ${lowToOrder(d.items).length} item जोड़ें`)}</button>}
        <FieldTip lang={lang} en="Order = a list of what you want from a supplier, sent on WhatsApp. Stock does not change until the goods come — then tap 'Goods came' on the order." hi="Order = सप्लायर से जो चाहिए उसकी list, WhatsApp पर भेजी जाती है। माल आने तक स्टॉक नहीं बदलता — तब order पर 'माल आ गया' दबाएँ।" />
      </div>
      {poId && <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm font-semibold text-brand-ink">{T(g ? "Receiving an order: check the numbers, then Save." : "Receiving an order: check the numbers, scan phone IMEIs, then Save.", "Order का माल चढ़ा रहे हैं: गिनती जाँचें, फ़ोन के IMEI scan करें, फिर Save करें।")} <button type="button" onClick={() => { setPoId(""); setLines([]); }} className="ml-1 text-xs underline">{T("Stop", "छोड़ें")}</button></p>}
      {sendPo && <a href={waTo(sendPo.phone, sendPo.text)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-[#25D366] bg-surface px-3 py-2 text-sm font-semibold text-[#128C7E]"><MessageCircle className="h-4 w-4" /> {T("Send the order to the supplier on WhatsApp", "Order सप्लायर को WhatsApp पर भेजें")}</a>}
      {orders.length > 0 && !poId && (
        <section className="space-y-2 rounded-2xl border border-brand/40 bg-surface p-3">
          <h2 className="text-sm font-bold">{T("Open orders", "खुले order")} ({orders.length})</h2>
          {orders.map((p) => (
            <div key={p.id} className="rounded-xl border border-border px-3 py-2 text-sm">
              <p className="flex justify-between gap-2"><span className="truncate font-semibold">{p.supplier_name || T("Supplier", "सप्लायर")}</span><span className="shrink-0 text-[12px] text-muted">{new Date(p.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span></p>
              <p className="truncate text-[12px] text-muted">{(p.lines ?? []).map((l) => `${l.name} ×${l.qty}`).join(", ")}</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <button type="button" onClick={() => receive(p)} className="min-h-10 inline-flex items-center gap-1 rounded-lg grad-brand px-3 py-1.5 text-xs font-semibold text-white"><PackageCheck className="h-3.5 w-3.5" /> {T("Goods came", "माल आ गया")}</button>
                {p.supplier_phone && <a href={waTo(p.supplier_phone, poText(d.setup.shopName || "", p, hi))} target="_blank" rel="noreferrer" className="min-h-10 inline-flex items-center gap-1 rounded-lg border border-[#25D366] px-3 py-1.5 text-xs font-semibold text-[#128C7E]"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>}
                <button type="button" disabled={busy} onClick={() => void paper(p.id, "po")} className="min-h-10 inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold"><FileText className="h-3.5 w-3.5" /> PO / PDF</button>
                <button type="button" disabled={busy} onClick={() => void cancelPo(p.id)} className="text-xs font-semibold text-muted">{T("Cancel order", "Order रद्द")}</button>
              </div>
            </div>
          ))}
        </section>
      )}
      <section className="grid gap-3 rounded-2xl border border-border bg-surface p-3 sm:grid-cols-2">
        <label className={lab}>{T("Supplier", "सप्लायर")} <span className="font-normal">(optional)</span><input className={inp} value={sup.name} onChange={(e) => setSup({ ...sup, name: e.target.value })} onBlur={() => { if (!order && !supGstin) setSupGstin(gstinFor(sup.name)); }} /></label>
        {!order && <label className={lab}>{T("Supplier's GSTIN", "सप्लायर का GSTIN")} <span className="font-normal">(optional)</span><input className={`${inp} font-mono uppercase`} maxLength={15} value={supGstin} onChange={(e) => setSupGstin(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""))} />{supGstin.length === 15 && gstinLooksWrong(supGstin) && <span className="mt-1 block font-normal text-amber-700">{T("Look at this number once more: it has 15 letters and digits, and one looks wrong.", "यह नंबर एक बार फिर देखें: इसमें 15 अक्षर और अंक होते हैं, कोई एक ग़लत लगता है।")}</span>}</label>}
        <label className={lab}>{T("Supplier's mobile", "सप्लायर का मोबाइल")} <span className="font-normal">({order ? T("to send the order", "order भेजने के लिए") : "optional"})</span><input className={inp} inputMode="numeric" value={sup.phone} onChange={(e) => setSup({ ...sup, phone: e.target.value })} /></label>
        {!order && <label className={lab}>{T("Supplier's bill no.", "सप्लायर का बिल नंबर")} <span className="font-normal">(optional)</span><FieldTip lang={lang} en="The number on the supplier's own bill, so you can match it later." hi="सप्लायर के अपने बिल का नंबर, ताकि बाद में मिला सकें।" /><input className={inp} value={sup.bill_no} onChange={(e) => setSup({ ...sup, bill_no: e.target.value })} /></label>}
        {!order && <label className={lab}>{T("Bill date", "बिल की तारीख")} <span className="font-normal">(optional)</span><input type="date" className={inp} value={sup.bill_date} onChange={(e) => setSup({ ...sup, bill_date: e.target.value })} /></label>}
        {!order && <label className={lab}>{T("Paid to supplier ₹", "सप्लायर को दिया ₹")}<FieldTip lang={lang} en="How much of this bill you have paid. It is kept as a note for you; the rest is what you owe." hi="इस बिल में से कितना चुका दिया। ये आपकी जानकारी के लिए है; बाकी आपकी देनदारी है।" /><input className={inp} inputMode="decimal" value={sup.paid} onChange={(e) => setSup({ ...sup, paid: e.target.value })} /></label>}
        {!order && paiseOf(sup.paid) > 0 && <label className={lab}>{T("Paid by", "कैसे दिया")}{modeSelect(inp)}</label>}
      </section>

      <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" /><input className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-3 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T("Search the item that came", "जो item आया वो खोजें")} /></div>
      {q.trim() && (
        <div className="max-h-64 space-y-1 overflow-y-auto rounded-2xl border border-border bg-surface p-1.5">
          {found.map((i) => <button key={i.id} type="button" onClick={() => add(i)} className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-bg"><span className="truncate font-semibold">{itemTitle(i)}</span><span className="shrink-0 text-[12px] text-muted">{T("Stock", "स्टॉक")} {i.stock}</span></button>)}
          {!found.length && <p className="px-2 py-2 text-sm text-muted">{T("Not found. Add it in Items first.", "नहीं मिला। पहले Items में जोड़ें।")} <Link href={`/poster/mobile/items${asQ}`} className="font-semibold text-brand-ink">Items →</Link></p>}
        </div>
      )}

      <section className="space-y-2">
        {lines.map((l) => (
          <div key={l.key} className="space-y-1.5 rounded-2xl border border-border bg-surface p-2.5">
            <div className="flex items-start justify-between gap-2"><p className="text-sm font-semibold">{l.name}</p><button type="button" aria-label="Remove" onClick={() => setLines((x) => x.filter((y) => y.key !== l.key))} className="grid h-10 w-10 shrink-0 place-items-center text-muted"><Trash2 className="h-4 w-4" /></button></div>
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
              {(!l.serial || order) && <label className="flex items-center gap-1">{T("Qty", "गिनती")}<FieldTip lang={lang} en="How many pieces came now. This number is added to the stock." hi="अभी कितने पीस आए। ये संख्या स्टॉक में जुड़ जाती है।" /> <input className={`${small} w-20`} inputMode={isLoose(l.unit) ? "decimal" : "numeric"} value={l.qty} onChange={(e) => change(l.key, { qty: e.target.value })} />{l.unit ? <span className="text-muted">{unitWord(l.unit, lang !== "en")}</span> : null}</label>}
              {can("cost") && <label className="flex items-center gap-1">{l.unit ? T(`Cost of one ${unitWord(l.unit)} ₹`, `एक ${unitWord(l.unit, true)} की लागत ₹`) : T("Cost of one ₹", "एक की लागत ₹")}<FieldTip lang={lang} en="What you paid for one piece this time. It becomes the item's cost, and profit is worked out from it." hi="इस बार एक पीस कितने में पड़ा। यही item की लागत बन जाती है, और मुनाफ़ा इसी से निकलता है।" /> <input className={`${small} w-24`} inputMode="decimal" value={l.cost} onChange={(e) => change(l.key, { cost: e.target.value })} /></label>}
            </div>
            {l.batch && !order && <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
              <label className="flex items-center gap-1">Batch<FieldTip lang={lang} en="The batch number printed on the pack, and its expiry. The bill sells the batch that expires first; the Expiry view on Items warns you in time." hi="pack पर छपा batch नंबर और उसकी expiry। बिल पहले वो batch बेचता है जो पहले expire होगा; Items के Expiry view में समय रहते पता चलता है।" /> <input className={`${small} w-28`} value={l.batch_no ?? ""} onChange={(e) => change(l.key, { batch_no: e.target.value })} placeholder="B-123" /></label>
              <label className="flex items-center gap-1">Mfg <input className={small} type="date" value={l.mfg_date ?? ""} onChange={(e) => change(l.key, { mfg_date: e.target.value })} /></label>
              <label className="flex items-center gap-1">Expiry <input className={small} type="date" value={l.expiry_date ?? ""} onChange={(e) => change(l.key, { expiry_date: e.target.value })} /></label>
              <label className="flex items-center gap-1">MRP ₹ <input className={`${small} w-20`} inputMode="decimal" value={l.mrp ?? ""} onChange={(e) => change(l.key, { mrp: e.target.value })} /></label>
            </div>}
            {l.serial && !order && <label className={lab}>IMEI ({imeiList(l.imeis).length}) — {T("scan each, one per line", "हर एक scan करें, एक line में एक")}<textarea className={`${inp} font-mono`} rows={3} value={l.imeis} onChange={(e) => change(l.key, { imeis: e.target.value })} /></label>}
          </div>
        ))}
      </section>
      {withGst && lines.length > 0 && <PurchaseTax value={tax} onChange={setTax} lines={costs} gstin={supGstin} own={own} />}
      {withGst && lines.length > 0 && tax.kind === "tax" && !tax.rcm && supGstin.length !== 15 && <p className="text-[13px] font-semibold text-amber-700">{T("Write the supplier's GSTIN above too. Without it the credit of this GST cannot be counted.", "ऊपर सप्लायर का GSTIN भी लिखें। उसके बिना इस GST का credit नहीं गिना जा सकता।")}</p>}
      {note && <p className={`text-sm font-semibold ${note.ok ? "text-good" : "text-danger"}`}>{note.t}</p>}
      {lines.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-brand/40 bg-surface p-3">
          <span className="text-sm font-semibold">{can("cost") ? <>{T("Total", "कुल")}: <b className="tabular-nums">{inr(total)}</b></> : `${lines.length} items`}</span>
          <button type="button" disabled={busy} onClick={() => void save()} className="inline-flex items-center gap-2 rounded-xl grad-brand px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy && <LoaderCircle className="h-4 w-4 animate-spin" />} {order ? T("Save order", "Order save करें") : "Save"}</button>
        </div>
      )}

      {can("cost") && bySup.size > 1 && (
        <details className="rounded-2xl border border-border bg-surface p-3">
          <summary className="cursor-pointer text-sm font-bold">{T("Bought from each supplier", "किस सप्लायर से कितना ख़रीदा")} <span className="font-normal text-muted">· {bySup.size}</span></summary>
          <ul className="mt-2 text-[13px]">{[...bySup.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 40).map(([n, v]) => <li key={n} className="flex justify-between gap-2 py-0.5"><span className="min-w-0 truncate">{n === "—" ? T("No name", "बिना नाम") : n} <span className="text-muted">· {v.n} {T(v.n === 1 ? "purchase" : "purchases", "ख़रीद")}</span></span><span className="shrink-0 tabular-nums"><b>{inr(v.total)}</b>{v.total - v.paid > 0 ? <span className="text-danger"> · {T("to pay", "देना")} {inr(v.total - v.paid)}</span> : null}</span></li>)}</ul>
        </details>
      )}
      {can("cost") && owed.size > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50/60 p-3">
          <p className="text-sm font-bold text-amber-900">{T("To pay suppliers", "सप्लायर को देना बाकी")}: {inr([...owed.values()].reduce((a, b) => a + b, 0))}<FieldTip lang={lang} en="Purchases you have not fully paid for. When you pay, tap 'Note a payment to the supplier' on that purchase below." hi="जिन ख़रीद का पूरा पैसा नहीं दिया। पैसा दें तो नीचे उसी ख़रीद पर 'सप्लायर को दिया पैसा दर्ज करें' दबाएँ।" /></p>
          <ul className="mt-1 text-[13px]">{[...owed.entries()].sort((a, b) => b[1] - a[1]).map(([n, v]) => <li key={n} className="flex justify-between"><span>{n === "—" ? T("No name", "बिना नाम") : n}</span><b className="tabular-nums">{inr(v)}</b></li>)}</ul>
          {(d.access.owner || can("reports")) && <Link href={`/poster/mobile/books/dues${asQ}`} className="mt-1 inline-flex min-h-10 items-center text-[13px] font-semibold text-brand-ink">{T("Pay a supplier for many bills at once, with the date, the bank and the cheque or UTR number: Still to pay →", "एक सप्लायर के कई बिल एक साथ चुकाएँ, तारीख़, bank और cheque / UTR नंबर के साथ: देना बाक़ी →")}</Link>}
        </section>
      )}
      {done.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-bold">{T("Past purchases", "पिछली ख़रीद")}</h2>
          {done.slice(0, 30).map((p) => (
            <div key={p.id} className="rounded-2xl border border-border bg-surface px-3 py-2 text-sm">
              <p className="flex justify-between gap-2"><span className="truncate font-semibold">{p.supplier_name || T("Supplier", "सप्लायर")}{p.bill_no ? ` · ${p.bill_no}` : ""}</span>{can("cost") && <b className="shrink-0 tabular-nums">{inr(p.total_paise)}</b>}</p>
              <p className="truncate text-[12px] text-muted">{new Date(p.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · {(p.lines ?? []).map((l) => `${l.name} ×${l.qty}`).join(", ")}{can("cost") && p.total_paise > p.paid_paise ? ` · ${T("to pay", "देना बाकी")} ${inr(p.total_paise - p.paid_paise)}` : ""}</p>
              <button type="button" disabled={busy} onClick={() => void paper(p.id, "grn")} className="mr-3 mt-1 inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-brand-ink"><FileText className="h-3.5 w-3.5" /> {T("Goods received note", "माल मिलने की पर्ची")}</button>
              {can("cost") && <button type="button" disabled={busy} onClick={() => void cancelPurchase(p)} className="mr-3 mt-1 inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-danger"><Trash2 className="h-3.5 w-3.5" /> {T("Typed wrong? Cancel it", "ग़लत चढ़ गई? Cancel करें")}</button>}
              <EntryPapers p={papers} entry={`purchase:${p.id}`} hi={hi} add={{ en: "Add a photo of the supplier's bill", hi: "सप्लायर के बिल की photo जोड़ें" }} />
              {gstReady && d.setup.gstOn && can("cost") && can("reports") && !p.has_gst && <Link href={`/poster/mobile/gst?${ws.q ? `${ws.q}&` : ""}m=${(p.bill_date || new Date(Date.parse(p.created_at) + 5.5 * 3600_000).toISOString()).slice(0, 7)}&tab=buy`} className="mr-3 mt-1 inline-flex min-h-10 items-center text-xs font-semibold text-amber-700">{T("GST details missing: fill →", "GST की जानकारी बाकी: भरें →")}</Link>}
              {can("cost") && p.total_paise > p.paid_paise && (pay.id === p.id
                ? <span className="mt-1 flex flex-wrap items-center gap-1.5"><input autoFocus className={`${small} w-28`} inputMode="decimal" placeholder="₹" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />{modeSelect(`${small} w-24`)}<button type="button" disabled={busy || !paiseOf(pay.amount)} onClick={() => void paySupplier()} className="inline-flex min-h-10 items-center justify-center rounded-lg grad-brand px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{T("Paid", "दे दिया")}</button><button type="button" onClick={() => setPay({ id: "", amount: "" })} className="text-xs text-muted">{T("Close", "बंद")}</button></span>
                : <button type="button" onClick={() => setPay({ id: p.id, amount: String((p.total_paise - p.paid_paise) / 100) })} className="mt-1 text-xs font-semibold text-brand-ink">{T("Note a payment to the supplier →", "सप्लायर को दिया पैसा दर्ज करें →")}</button>)}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
