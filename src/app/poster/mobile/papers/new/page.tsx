"use client";
// A new paper: goods (proforma, order, challan, debit note) or money (receipt, voucher). ?from=paper|bill|quote|copy:<id> fills it from
// the paper before; ?name=&phone= from a customer; ?batch=<id> (a debit note from the Expiry view) fills one batch to send back.
// Totals are shown as the server will work them out (lib/papers.ts).
import { noLoad } from "@/lib/say";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, LoaderCircle, Search, Trash2 } from "lucide-react";
import { FieldTip } from "@/components/field-tip";
import { STATES } from "@/components/mobile/receipt";
import { useWorkspace } from "@/components/orders/orders-common";
import { inr, paiseOf } from "@/lib/jewellery";
import { EXPENSE_CATS, batchLabel, billTotals, buyerState, cleanCode, itemMatches, itemTitle, stateAfterGstin, storeName, type BatchRow, type BillRow, type ItemRow, type MsSetup } from "@/lib/mobile";
import { newClientId } from "@/lib/mobile-offline";
import type { MsAccess } from "@/lib/mobile-types";
import { PAY_MODES, PURPOSES, isPaperKind, paperDef, type Draft, type PaperKind, type PaperMeta, type PaperRow } from "@/lib/papers";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";

type Item = ItemRow & { stock: number };
type Loaded = { items: Item[]; setup: MsSetup; access: MsAccess; error?: string };
type Row = { key: string; itemId: string; name: string; qty: string; price: string; disc: string; gstBp: number; serial: boolean; imei: string; stock: number | null; hsn: string; ref?: number; batchId?: string; batchNo?: string; expiry?: string };
type Pur = { id: string; supplier_name: string; supplier_phone: string; supplier_gstin?: string; bill_no: string; total_paise: number; paid_paise: number; status?: string; created_at: string };
const MODES: Record<string, [string, string]> = { cash: ["Cash", "Cash"], upi: ["UPI", "UPI"], bank: ["Bank", "Bank"], cheque: ["Cheque", "Cheque"], card: ["Card", "Card"] };
const rup = (p: number) => (p ? String(p / 100) : "");
let seq = 0;

function NewPaper() {
  const router = useRouter(), sp = useSearchParams();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace(), asQ = ws.q ? `?${ws.q}` : "", amp = ws.q ? `?${ws.q}&` : "?";
  const k = sp.get("kind"), kind: PaperKind = isPaperKind(k) && k !== "po" && k !== "grn" ? k : "challan", def = paperDef(kind);
  const from = sp.get("from") ?? "", debit = kind === "debit", supplier = def.side === "supplier", batchQ = debit ? sp.get("batch") ?? "" : "";
  const [d, setD] = useState<Loaded | null>(null);
  const [err, setErr] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  const [p, setP] = useState(() => ({ name: (sp.get("name") ?? "").slice(0, 80), phone: (sp.get("phone") ?? "").replace(/\D/g, "").slice(-10), gstin: "", state: "", address: "", ship: "" }));
  const [m, setM] = useState<PaperMeta>(kind === "challan" ? { purpose: "sale" } : def.money ? { mode: "cash" } : {});
  const [disc, setDisc] = useState("");
  const [notes, setNotes] = useState("");
  const [store, setStore] = useState("");
  const [fromCode, setFromCode] = useState("");
  const [src, setSrc] = useState(from);
  const [amount, setAmount] = useState("");
  const [bills, setBills] = useState<BillRow[]>([]);
  const [billId, setBillId] = useState(sp.get("bill") ?? "");
  const [purs, setPurs] = useState<Pur[]>([]);
  const [purId, setPurId] = useState("");
  const [cat, setCat] = useState("other");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const cid = useRef(newClientId());

  useEffect(() => { (async () => {
    if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`); return; }
    try {
      const [a, b, c, bt] = await Promise.all([api<Loaded>(`/api/mobile/items${asQ}`, { fresh: true }), from ? api<{ draft?: Draft; error?: string }>(`/api/mobile/papers${amp}draft=${encodeURIComponent(from)}`, { fresh: true }) : null, supplier ? api<{ purchases?: Pur[] }>(`/api/mobile/purchases${asQ}`, { fresh: true }) : null, batchQ ? api<{ batch?: BatchRow; item?: ItemRow; error?: string }>(`/api/mobile/items${amp}batch=${encodeURIComponent(batchQ)}`, { fresh: true }).catch(() => null) : null]);
      if (!a.ok) { setErr(a.data?.error || noLoad()); return; }
      if (b && !b.ok) { setErr(b.data?.error || noLoad()); return; }
      setD(a.data); setPurs((c?.ok ? c.data.purchases ?? [] : []).filter((x) => !x.status || x.status === "received"));
      const f = b?.data.draft;
      if (f) {
        setP({ name: f.party_name, phone: f.party_phone.replace(/\D/g, "").slice(-10), gstin: f.party_gstin, state: f.party_state, address: f.party_address, ship: f.ship_to });
        setM((x) => ({ ...x, ...Object.fromEntries(Object.entries(f.meta).filter(([, v]) => v)) })); setNotes(f.notes); setDisc(rup(f.discount_paise)); setStore(f.store); setFromCode(f.from_code); setSrc(f.from);
        setRows(f.lines.map((l) => { const it = a.data.items.find((i) => i.id === l.itemId); return { key: `r${++seq}`, itemId: l.itemId, name: l.name, qty: String(l.qty), price: rup(l.price), disc: rup(l.discount), gstBp: l.gstBp, serial: !!it?.serial, imei: l.imei ?? "", stock: it && it.kind !== "service" ? it.stock : null, hsn: l.hsn, ref: l.ref, ...(l.batchId ? { batchId: l.batchId, batchNo: l.batchNo, expiry: l.expiry } : {}) }; }));
      }
      // One batch to send back (from the Expiry view): its pieces at its cost, and the purchase it came with, when known.
      const bb = bt?.ok ? bt.data.batch : undefined, bi = bt?.ok ? bt.data.item : undefined;
      if (bb && bi) {
        const it = a.data.items.find((i) => i.id === bi.id) ?? bi;
        setRows([{ key: `r${++seq}`, itemId: it.id, name: itemTitle(it), qty: String(Math.max(1, bb.qty)), price: rup(bb.cost || it.cost_paise), disc: "", gstBp: it.gst_bp, serial: false, imei: "", stock: "stock" in it ? (it as Item).stock : null, hsn: it.hsn, batchId: bb.id, batchNo: bb.batch_no, expiry: bb.expiry_date ?? "" }]);
        if (bb.purchase_id) { setPurId(bb.purchase_id); const pu = (c?.ok ? c.data.purchases ?? [] : []).find((y) => y.id === bb.purchase_id); if (pu) setP((x) => ({ ...x, name: pu.supplier_name, phone: pu.supplier_phone.replace(/\D/g, "").slice(-10), gstin: pu.supplier_gstin ?? "" })); }
      } else if (batchQ) setNote(T("That batch was not found. Add the item below.", "वो batch नहीं मिला। नीचे item जोड़ें।"));
    } catch { setErr(T("No internet.", "इंटरनेट नहीं है।")); }
  })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asQ, from, router, batchQ]);
  // A receipt: the bills this customer still owes on.
  const ten = p.phone.replace(/\D/g, "").slice(-10);
  useEffect(() => {
    if (kind !== "receipt" || ten.length !== 10) { setBills([]); return; }
    let on = true;
    const t = setTimeout(async () => { try { const r = await api<{ bills?: BillRow[] }>(`/api/mobile/bills${amp}view=due&q=${ten}`, { fresh: true }); if (on && r.ok) setBills((r.data.bills ?? []).filter((b) => b.kind === "sale" && b.balance_paise > 0)); } catch { /* offline */ } }, 300);
    return () => { on = false; clearTimeout(t); };
  }, [kind, ten, amp]);

  const found = useMemo(() => (d && q.trim() ? d.items.filter((i) => i.active && itemMatches(i, q)).slice(0, 30) : []), [d, q]);
  const lines = rows.map((r) => ({ itemId: r.itemId, name: r.name.trim(), hsn: r.hsn, qty: r.serial && kind !== "order" && kind !== "proforma" ? 1 : Math.max(1, Math.round(Number(r.qty)) || 1), price: paiseOf(r.price), discount: paiseOf(r.disc), gstBp: r.gstBp, imei: cleanCode(r.imei, 20), unitId: "", warrantyMonths: 0, cost: 0, ...(r.ref === undefined ? {} : { ref: r.ref }), ...(r.batchId ? { batchId: r.batchId, ...(r.batchNo ? { batchNo: r.batchNo } : {}), ...(r.expiry ? { expiry: r.expiry } : {}) } : {}) }));
  const totals = billTotals({ lines, payments: [], discountPaise: paiseOf(disc), customerState: buyerState(p.gstin, p.state) }, { gstOn: !!d?.setup.gstOn, stateCode: d?.setup.stateCode ?? "" });
  const goes = kind === "challan" || debit;
  const add = (i: Item) => {
    setRows((c) => { const at = i.serial ? -1 : c.findIndex((x) => x.itemId === i.id); return at >= 0 ? c.map((x, n) => (n === at ? { ...x, qty: String((Number(x.qty) || 0) + 1) } : x))
      : [...c, { key: `r${++seq}`, itemId: i.id, name: itemTitle(i), qty: "1", price: rup(debit ? i.cost_paise : i.price_paise), disc: "", gstBp: i.gst_bp, serial: i.serial, imei: "", stock: i.kind === "service" ? null : i.stock, hsn: i.hsn }]; });
    setQ("");
  };
  const change = (key: string, x: Partial<Row>) => setRows((c) => c.map((r) => (r.key === key ? { ...r, ...x } : r)));
  const bill = bills.find((b) => b.id === billId), pur = purs.find((x) => x.id === purId);

  async function save() {
    setNote("");
    if (p.phone.trim() && ten.length !== 10) { setNote(T("The mobile number needs 10 digits.", "मोबाइल नंबर 10 अंकों का चाहिए।")); return; }
    if (def.money ? !paiseOf(amount) : !rows.length) { setNote(def.money ? T("Type the amount.", "रक़म लिखें।") : T("Add at least one item.", "कम-से-कम एक item जोड़ें।")); return; }
    if (!def.money && lines.some((l) => !l.name)) { setNote(T("A line has no name.", "एक line में नाम नहीं है।")); return; }
    if (goes && rows.some((r) => r.serial && !cleanCode(r.imei, 20))) { setNote(T("Write the IMEI / serial number of each phone or machine that goes.", "जो भी IMEI / serial वाला सामान जा रहा है, उसका नंबर लिखें।")); return; }
    setBusy(true);
    try {
      const r = await api<{ paper?: PaperRow; error?: string }>("/api/mobile/papers", { method: "POST", json: {
        as: ws.as || undefined, kind, client_id: cid.current, from: src, store, party_name: p.name, party_phone: p.phone.trim() ? ten : "", party_gstin: p.gstin, party_state: p.state, party_address: p.address, ship_to: p.ship, meta: m, notes,
        ...(def.money ? { paise: paiseOf(amount), bill_id: bill ? billId : "", purchase_id: purId, category: cat } : { lines, discount_paise: paiseOf(disc), purchase_id: debit ? purId : "" }) } });
      if (r.ok && r.data.paper) { router.replace(`/poster/mobile/papers/${r.data.paper.id}${amp}new=1`); return; }
      setNote(r.data?.error || T("Could not save.", "Save नहीं हुआ।"));
    } catch { setNote(T("No internet. Nothing is lost: tap Save again when it is back.", "इंटरनेट नहीं है। कुछ नहीं मिटा: आने पर फिर Save दबाएँ।")); }
    setBusy(false);
  }

  const back = <Link href={`/poster/mobile/papers${amp}kind=${kind}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {T("Papers", "काग़ज़")}</Link>;
  if (err) return <div className="space-y-3">{back}<ErrNote err={err} /></div>;
  if (!d) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const inp = "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-normal text-ink", lab = "block text-[12px] font-semibold text-muted", small = "rounded-lg border border-border bg-surface px-2 py-1.5 text-sm";
  const box = "grid gap-3 rounded-2xl border border-border bg-surface p-3 sm:grid-cols-2", opt = <span className="font-normal">({T("optional", "optional")})</span>;
  const can = (r: string) => d.access.owner || d.access.rights.includes(r as never);
  const pickPur = (id: string) => { setPurId(id); const x = purs.find((y) => y.id === id); if (x) { setP({ ...p, name: x.supplier_name, phone: x.supplier_phone.replace(/\D/g, "").slice(-10), gstin: x.supplier_gstin ?? "" }); if (def.money) setAmount(rup(x.total_paise - x.paid_paise)); } };
  const purList = purs.filter((x) => debit || x.total_paise > x.paid_paise);
  return (
    <div className="space-y-3">
      {back}
      <div><h1 className="text-lg font-bold">{def.emoji} {T(def.en, def.hi)}</h1><p className="text-[13px] text-muted">{T(def.noteEn, def.noteHi)}</p></div>
      {fromCode && <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm font-semibold text-brand-ink">{T(`Filled from ${fromCode}. Check and save.`, `${fromCode} से भर दिया। जाँचकर Save करें।`)}</p>}
      {d.setup.stores.length > 0 && !d.access.store && <label className={lab}>{T("Which branch", "किस branch से")}<select className={inp} value={store} disabled={!!src} onChange={(e) => setStore(e.target.value)}><option value="">{storeName(d.setup, "", hi)}</option>{d.setup.stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}

      {supplier && purList.length > 0 && can("cost") && <label className={lab}>{debit ? T("Goods of which purchase", "किस ख़रीद का माल") : T("On which supplier bill", "सप्लायर के किस बिल का पैसा")} {opt}<FieldTip lang={lang} en={debit ? "Pick it and what you owe on that purchase goes down by itself." : "Pick it to pay a supplier. Leave it empty for an expense such as rent or repair."} hi={debit ? "चुनने पर उस ख़रीद की देनदारी अपने-आप घट जाती है।" : "सप्लायर को पैसा दिया हो तो चुनें। किराया, मरम्मत जैसे ख़र्चे के लिए खाली छोड़ें।"} />
        <select className={inp} value={purId} onChange={(e) => pickPur(e.target.value)}><option value="">{debit ? "—" : T("Not a supplier: an expense", "सप्लायर नहीं: कोई ख़र्चा")}</option>{purList.map((x) => <option key={x.id} value={x.id}>{x.supplier_name || "—"}{x.bill_no ? ` · ${x.bill_no}` : ""} · {T("to pay", "बाकी")} {inr(x.total_paise - x.paid_paise)}</option>)}</select></label>}

      <section className={box}>
        <label className={lab}>{supplier ? T("Name (paid / sent to)", "नाम (किसको)") : T("Customer name", "ग्राहक का नाम")}<input className={inp} value={p.name} maxLength={80} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
        <label className={lab}>{T("Mobile", "मोबाइल")} {opt}<input className={inp} inputMode="numeric" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></label>
        {!def.money && <>
          <label className={lab}>GSTIN {opt}<input className={`${inp} font-mono uppercase`} maxLength={15} value={p.gstin} onChange={(e) => { const v = e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""); setP({ ...p, gstin: v, state: stateAfterGstin(p, v) }); }} /></label>
          {d.setup.gstOn && <label className={lab}>{T("State", "राज्य")} {opt}<FieldTip lang={lang} en="Another state than yours means IGST in place of CGST and SGST. A GSTIN fills it by itself. For a room, a meal, a salon, a gym or a treatment choose your own state." hi="आपसे अलग राज्य हो तो CGST-SGST की जगह IGST लगता है। GSTIN लिखने पर अपने-आप भर जाता है। कमरा, खाना, salon, gym या इलाज के बिल में अपना राज्य चुनें।" /><select className={inp} value={buyerState(p.gstin, p.state)} onChange={(e) => setP({ ...p, state: e.target.value })}><option value="">—</option>{Object.entries(STATES).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>}
          <label className={`${lab} sm:col-span-2`}>{T("Address", "पता")} {opt}<textarea className={inp} rows={2} maxLength={300} value={p.address} onChange={(e) => setP({ ...p, address: e.target.value })} /></label>
        </>}
      </section>

      {def.money ? (
        <section className={box}>
          {kind === "receipt" && <label className={`${lab} sm:col-span-2`}>{T("Money for what", "पैसा किसका")}<select className={inp} value={bill ? billId : ""} onChange={(e) => { setBillId(e.target.value); const b = bills.find((x) => x.id === e.target.value); if (b) setAmount(rup(b.balance_paise)); }}><option value="">{T("Advance (no bill yet)", "Advance (अभी बिल नहीं)")}</option>{bills.map((b) => <option key={b.id} value={b.id}>{b.code} · {T("due", "बाकी")} {inr(b.balance_paise)}</option>)}</select>
            <span className="mt-1 block font-normal">{T("An advance goes on the customer's bill later. A bill is shown here once you type the mobile.", "Advance बाद में उसी ग्राहक के बिल में लग जाता है। बकाया बिल मोबाइल लिखने पर यहाँ दिखता है।")}</span></label>}
          <label className={lab}>{T("Amount ₹", "रक़म ₹")}<input className={`${inp} text-lg font-bold`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label className={lab}>{T("How", "कैसे")}<select className={inp} value={m.mode} onChange={(e) => setM({ ...m, mode: e.target.value as PaperMeta["mode"] })}>{PAY_MODES.map((x) => <option key={x} value={x}>{MODES[x][hi ? 1 : 0]}</option>)}</select></label>
          <label className={lab}>{T("UPI / cheque number", "UPI / cheque का नंबर")} {opt}<input className={inp} maxLength={60} value={m.ref ?? ""} onChange={(e) => setM({ ...m, ref: e.target.value })} /></label>
          {kind === "voucher" && !pur && <label className={lab}>{T("Which expense", "कौन सा ख़र्चा")}<select className={inp} value={cat} onChange={(e) => setCat(e.target.value)}>{EXPENSE_CATS.map((x) => <option key={x.key} value={x.key}>{T(x.en, x.hi)}</option>)}</select></label>}
          {!bill && <label className={`${lab} sm:col-span-2`}>{T("For", "किस बात का")} {opt}<input className={inp} maxLength={200} value={m.about ?? ""} onChange={(e) => setM({ ...m, about: e.target.value })} /></label>}
          {kind === "voucher" && <p className="text-[12px] text-muted sm:col-span-2">{pur ? T("What you owe on this purchase goes down by this much.", "इस ख़रीद की देनदारी इतनी घट जाएगी।") : T("It is written in Expenses by itself.", "यह अपने-आप ‘ख़र्चे’ में भी लिख जाएगा।")}</p>}
        </section>
      ) : <>
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" /><input className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-3 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T("Search an item to add", "जोड़ने के लिए item खोजें")} /></div>
        {q.trim() && <div className="max-h-64 space-y-1 overflow-y-auto rounded-2xl border border-border bg-surface p-1.5">
          {found.map((i) => <button key={i.id} type="button" onClick={() => add(i)} className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-bg"><span className="truncate font-semibold">{itemTitle(i)}</span><span className="shrink-0 text-[12px] text-muted">{i.kind === "service" ? "" : `${T("Stock", "स्टॉक")} ${i.stock}`}</span></button>)}
          {!debit && <button type="button" onClick={() => { setRows((c) => [...c, { key: `r${++seq}`, itemId: "", name: q.trim().slice(0, 120), qty: "1", price: "", disc: "", gstBp: 1800, serial: false, imei: "", stock: null, hsn: "" }]); setQ(""); }} className="min-h-10 w-full rounded-xl px-2.5 py-2 text-left text-sm font-semibold text-brand-ink">+ {T(`Write “${q.trim()}” as it is`, `“${q.trim()}” ऐसे ही लिखें`)}</button>}
          {debit && !found.length && <p className="px-2 py-2 text-sm text-muted">{T("Not in your items.", "आपके items में नहीं है।")}</p>}
        </div>}
        <section className="space-y-2">
          {rows.map((r, i) => (
            <div key={r.key} className="space-y-1.5 rounded-2xl border border-border bg-surface p-2.5">
              <div className="flex items-start justify-between gap-2">{r.itemId ? <p className="text-sm font-semibold">{r.name}{batchLabel(r) && <span className="block text-[12px] font-normal text-muted">{batchLabel(r)}</span>}</p> : <input className={`${small} min-w-0 flex-1`} aria-label={T("Item", "item")} value={r.name} onChange={(e) => change(r.key, { name: e.target.value })} />}
                <button type="button" aria-label={T("Remove", "हटाएँ")} onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))} className="grid h-10 w-10 shrink-0 place-items-center text-muted"><Trash2 className="h-4 w-4" /></button></div>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                {r.serial && goes ? <label className="flex items-center gap-1">IMEI / serial <input className={`${small} w-44 font-mono`} value={r.imei} onChange={(e) => change(r.key, { imei: e.target.value })} /></label>
                  : <label className="flex items-center gap-1">{T("Qty", "गिनती")} <input className={`${small} w-20`} inputMode="numeric" value={r.qty} onChange={(e) => change(r.key, { qty: e.target.value })} /></label>}
                {(!debit || can("cost")) && <label className="flex items-center gap-1">{T("Rate ₹", "एक का ₹")} <input className={`${small} w-24`} inputMode="decimal" value={r.price} onChange={(e) => change(r.key, { price: e.target.value })} /></label>}
                {!debit && <label className="flex items-center gap-1">{T("Disc ₹", "छूट ₹")} <input className={`${small} w-20`} inputMode="decimal" value={r.disc} onChange={(e) => change(r.key, { disc: e.target.value })} /></label>}
                {!r.itemId && d.setup.gstOn && <label className="flex items-center gap-1">GST <select className={small} value={r.gstBp} onChange={(e) => change(r.key, { gstBp: Number(e.target.value) })}>{[...new Set([0, 300, 500, 1200, 1800, 2800, r.gstBp])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{x / 100}%</option>)}</select></label>}
                <span className="ml-auto text-sm font-bold tabular-nums text-ink">{inr(Math.max(0, lines[i].qty * lines[i].price - lines[i].discount))}</span>
              </div>
              {goes && r.stock !== null && !r.serial && lines[i].qty > r.stock && <p className="text-[12px] font-semibold text-amber-700">{T(`Stock shows only ${r.stock}. It will still save.`, `स्टॉक में सिर्फ़ ${r.stock} दिख रहे हैं। फिर भी save हो जाएगा।`)}</p>}
            </div>))}
          {!rows.length && <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{T("Search to add items.", "item जोड़ने के लिए ऊपर खोजें।")}</p>}
        </section>
        <section className={box}>
          {kind === "challan" && <label className={lab}>{T("Why are the goods going", "माल क्यों जा रहा है")}<select className={inp} value={m.purpose} onChange={(e) => setM({ ...m, purpose: e.target.value as PaperMeta["purpose"] })}>{PURPOSES.map((x) => <option key={x.key} value={x.key}>{T(x.en, x.hi)}</option>)}</select></label>}
          {!debit && <label className={lab}>{T("Discount on the whole ₹", "पूरे पर छूट ₹")} {opt}<input className={inp} inputMode="decimal" value={disc} onChange={(e) => setDisc(e.target.value)} /></label>}
          {(kind === "order" || kind === "proforma") && <label className={lab}>{kind === "order" ? T("Deliver by", "कब तक देना है") : T("Valid till", "कब तक मान्य")} {opt}<input type="date" className={inp} value={m.day ?? ""} onChange={(e) => setM({ ...m, day: e.target.value })} /></label>}
          {(kind === "order" || kind === "challan") && <><label className={lab}>{T("Customer's PO number", "ग्राहक का PO नंबर")} {opt}<input className={inp} maxLength={40} value={m.their_no ?? ""} onChange={(e) => setM({ ...m, their_no: e.target.value })} /></label><label className={lab}>{T("PO date", "PO की तारीख़")} {opt}<input type="date" className={inp} value={m.their_date ?? ""} onChange={(e) => setM({ ...m, their_date: e.target.value })} /></label></>}
          {goes && <><label className={lab}>{T("Vehicle number", "गाड़ी नंबर")} {opt}<input className={`${inp} uppercase`} maxLength={20} value={m.vehicle ?? ""} onChange={(e) => setM({ ...m, vehicle: e.target.value })} /></label><label className={lab}>Transporter {opt}<input className={inp} maxLength={80} value={m.transporter ?? ""} onChange={(e) => setM({ ...m, transporter: e.target.value })} /></label><label className={lab}>LR / docket {T("number", "नंबर")} {opt}<input className={inp} maxLength={40} value={m.lr ?? ""} onChange={(e) => setM({ ...m, lr: e.target.value })} /></label></>}
          {!debit && <label className={`${lab} sm:col-span-2`}>{T("Deliver to another address", "किसी और पते पर भेजना है")} {opt}<textarea className={inp} rows={2} maxLength={300} value={p.ship} onChange={(e) => setP({ ...p, ship: e.target.value })} /></label>}
          <label className={`${lab} sm:col-span-2`}>{T("Terms", "शर्तें")} {opt}<textarea className={inp} rows={2} maxLength={800} value={m.terms ?? ""} onChange={(e) => setM({ ...m, terms: e.target.value })} /></label>
        </section>
      </>}
      <label className={lab}>{T("Note", "नोट")} {opt}<input className={inp} maxLength={400} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      {note && <p role="alert" className="text-sm font-semibold text-danger">{note}</p>}
      <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-brand/40 bg-surface p-3">
        <span className="text-sm">{def.money ? <b className="text-lg tabular-nums">{inr(paiseOf(amount))}</b> : <>{T("Total", "कुल")}: <b className="text-lg tabular-nums">{inr(totals.total)}</b>{d.setup.gstOn && totals.gst > 0 && <span className="block text-[12px] text-muted">{T("GST inside", "इसमें GST")} {inr(totals.gst)}</span>}</>}</span>
        <button type="button" disabled={busy} onClick={() => void save()} className="inline-flex min-h-11 items-center gap-2 rounded-xl grad-brand px-6 text-sm font-bold text-white disabled:opacity-50">{busy && <LoaderCircle className="h-4 w-4 animate-spin" />} Save</button>
      </div>
      {goes && <p className="text-[12px] text-muted">{T("On Save the stock goes down. Nothing is sent to anybody.", "Save पर स्टॉक घट जाएगा। किसी को कुछ नहीं भेजा जाता।")}</p>}
    </div>
  );
}

export default function NewPaperPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><NewPaper /></Suspense>;
}
