"use client";
// New bill / estimate (?kind=estimate). Built for the counter: pick the item type and purity, type the weights, and everything else
// — today's rate, making, wastage, GST, old gold, balance — is filled and worked out at once (the same billTotals the server and
// the printed bill use). Save, and the bill goes to the customer's WhatsApp.
import { noLoad } from "@/lib/say";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, LoaderCircle, Plus, ScanBarcode, Send, Trash2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { useWorkspace } from "@/components/orders/orders-common";
import { orderPaid, type OrderRow } from "@/lib/jewellery-orders";
import { lineFromStock, type StockRow } from "@/lib/jewellery-stock";
import type { SchemeRow, SchemeState } from "@/lib/jewellery-finance";
import { JwTip } from "@/components/jewellery/jw-tip";
import { CustomerLookup } from "@/components/jewellery/customer-lookup";
import { lookupPhone } from "@/lib/jewellery-customer";
import { ownFineMg, ownGoldIn } from "@/lib/jewellery-own-gold";
import { PageHelp } from "@/components/jewellery/page-help";
import { lineHasMore } from "@/lib/jewellery-easy";
import {
  billTotals, fineBuyRate, grams, inr, mgOf, paiseOf, sellRate,
  type BillLine, type BillRow, type MakingKind, type Metal, type OldGoldLine, type Payment, type JwSetup, type RateBook,
} from "@/lib/jewellery";

type Home = { setup: JwSetup; rate: RateBook | null; today: string; error?: string };
/** A line as typed: weights in grams, money in rupees, percentages as numbers — turned into paise / mg for the maths. */
type LineDraft = { itemType: string; desc: string; purity: string; pieces: string; gross: string; stone: string; net: string; rate: string; wastage: string; making: MakingKind; makingValue: string; stoneRs: string; otherRs: string; huid: string; tag: string;
  /** Screen only, never saved: the counter opened "More" on this line. A hidden box with a value opens it by itself (lineHasMore). */
  more?: boolean };
type OldDraft = { desc: string; metal: Metal; gross: string; less: string; touch: string; rate: string };
type PayDraft = { mode: Payment["mode"]; amount: string; ref: string };

const num = (s: string) => Number(String(s).replace(/,/g, "")) || 0;

function toLine(l: LineDraft, setup: JwSetup): BillLine {
  return {
    desc: l.desc, itemType: l.itemType, purity: l.purity, pieces: Math.max(1, Math.round(num(l.pieces)) || 1),
    grossMg: mgOf(l.gross), stoneMg: mgOf(l.stone), netMg: mgOf(l.net), rate: Math.round(paiseOf(l.rate) / 10),
    wastageBp: Math.round(num(l.wastage) * 100), making: l.making,
    makingValue: l.making === "pct" ? Math.round(num(l.makingValue) * 100) : paiseOf(l.makingValue),
    stonePaise: paiseOf(l.stoneRs), otherPaise: paiseOf(l.otherRs), huid: l.huid.toUpperCase().replace(/[^A-Z0-9]/g, ""),
    hsn: setup.items.find((i) => i.key === l.itemType)?.hsn ?? "7113", tag: l.tag,
  };
}
const toOld = (o: OldDraft): OldGoldLine => ({ desc: o.desc, metal: o.metal, grossMg: mgOf(o.gross), lessMg: mgOf(o.less), touchBp: Math.round(num(o.touch) * 100), rate: Math.round(paiseOf(o.rate) / 10) });

function BillBuilder() {
  const router = useRouter();
  const sp = useSearchParams();
  const kind = sp.get("kind") === "estimate" ? "estimate" : "sale";
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace();
  const [h, setH] = useState<Home | null>(null);
  const [err, setErr] = useState("");
  const [cust, setCust] = useState({ name: "", phone: "", pan: "", gstin: "", state: "", address: "" });
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [olds, setOlds] = useState<OldDraft[]>([]);
  const [pays, setPays] = useState<PayDraft[]>([{ mode: "cash", amount: "", ref: "" }]);
  const [disc, setDisc] = useState({ amount: "", on: "making" as "making" | "total" });
  const [advance, setAdvance] = useState("");
  const [due, setDue] = useState("");
  const [validTill, setValidTill] = useState("");
  const [notes, setNotes] = useState("");
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState("");

  const load = useCallback(async () => {
    const r = await api<Home>(`/api/jewellery${ws.q ? `?${ws.q}` : ""}`);
    if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
    setH(r.data);
  }, [ws.q]);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`); return; } void load(); })(); }, [router, load]);

  const setup = h?.setup;
  const rate = h?.rate ?? null;
  const purities = useMemo(() => (setup?.purities ?? []).filter((p) => p.on), [setup]);
  // A new line: the first item type and the most common gold purity, at today's rate.
  const blankLine = useCallback((itemType?: string): LineDraft => {
    const it = setup?.items.find((i) => i.key === itemType) ?? setup?.items[0];
    const pur = purities.find((p) => p.key === "g22") ?? purities[0];
    const r = setup && pur ? sellRate(rate, setup, pur.key) : 0;
    return {
      itemType: it?.key ?? "", desc: "", purity: pur?.key ?? "", pieces: "1", gross: "", stone: "", net: "", rate: r ? String(Math.round((r * 10) / 100)) : "",
      wastage: it ? String(it.wastageBp / 100) : "0", making: it?.making ?? "per_g", makingValue: it ? String(it.making === "pct" ? it.makingValue / 100 : it.makingValue / 100) : "0",
      stoneRs: "", otherRs: "", huid: "", tag: "",
    };
  }, [setup, rate, purities]);
  // ?order=<id>: the bill that delivers an order — the customer, the pieces (at the locked rate if there is one) and the advance.
  const orderId = kind === "sale" ? sp.get("order") ?? "" : "";
  const [order, setOrder] = useState<OrderRow | null>(null);
  useEffect(() => {
    if (!orderId || !setup || order) return;
    void (async () => {
      const r = await api<{ order: OrderRow }>(`/api/jewellery/orders/${orderId}${ws.q ? `?${ws.q}` : ""}`);
      if (!r.ok || !r.data.order) return;
      const o = r.data.order;
      setOrder(o);
      setCust((c) => ({ ...c, name: o.customer_name, phone: o.customer_phone }));
      setLines(o.items.map((it) => {
        const l = blankLine(it.itemType);
        const pur = it.purity || l.purity;
        const rr = o.rate_lock && o.rate_lock.purity === pur ? o.rate_lock.rate : sellRate(rate, setup, pur);
        return { ...l, desc: it.desc, purity: pur, pieces: String(it.pieces || 1), gross: it.weightMg ? String(it.weightMg / 1000) : "", rate: rr ? String(Math.round((rr * 10) / 100)) : l.rate };
      }));
      setAdvance(String(orderPaid(o) / 100));
    })();
  }, [orderId, setup, order, rate, ws.q, blankLine]);
  useEffect(() => { if (setup && !lines.length && !orderId) setLines([blankLine()]); }, [setup, lines.length, blankLine, orderId]);
  // ?scheme=<id>: a gold scheme member's bill — their deposits count as paid before, the shop's bonus (a full, matured scheme) as a discount.
  const schemeId = kind === "sale" && !orderId ? sp.get("scheme") ?? "" : "";
  const [scheme, setScheme] = useState<{ row: SchemeRow; state: SchemeState } | null>(null);
  useEffect(() => {
    if (!schemeId || scheme) return;
    void (async () => {
      const r = await api<{ scheme: SchemeRow; state: SchemeState }>(`/api/jewellery/schemes/${schemeId}${ws.q ? `?${ws.q}` : ""}`);
      if (!r.ok || !r.data.scheme) return;
      setScheme({ row: r.data.scheme, state: r.data.state });
      setCust((c) => ({ ...c, name: r.data.scheme.customer_name, phone: r.data.scheme.customer_phone }));
      setAdvance(String(r.data.state.paid / 100));
    })();
  }, [schemeId, scheme, ws.q]);
  const bonus = scheme?.state.bonus ?? 0;
  // The customer's own gold written on the order (its note): offered as old-gold lines, added only when the counter taps.
  const ownGold = useMemo(() => (order ? ownGoldIn(order.notes) : []), [order]);
  const [ownAdded, setOwnAdded] = useState(false);
  const blankOld = useCallback((): OldDraft => ({ desc: hi ? "पुराना सोना" : "Old gold", metal: "gold", gross: "", less: "", touch: "91.6", rate: setup ? String(Math.round((fineBuyRate(rate, setup, "gold") * 10) / 100)) : "" }), [setup, rate, hi]);

  const input = useMemo(() => setup ? {
    lines: lines.map((l) => toLine(l, setup)), old: olds.map(toOld),
    payments: kind === "sale" ? pays.filter((p) => paiseOf(p.amount) > 0).map((p) => ({ mode: p.mode, paise: paiseOf(p.amount), ref: p.ref, at: new Date().toISOString() })) : [],
    discountPaise: paiseOf(disc.amount) + bonus, discountOn: bonus > 0 ? "total" as const : disc.on, customerState: cust.state, advancePaise: paiseOf(advance),
  } : null, [setup, lines, olds, pays, disc, cust.state, advance, kind, bonus]);
  const t = useMemo(() => (input && setup ? billTotals(input, setup) : null), [input, setup]);

  async function save(send: boolean) {
    if (!input || !setup) return;
    setBusy(true); setErr("");
    const r = await api<{ bill?: BillRow; error?: string; sent?: { sent: boolean; link: string } | null }>("/api/jewellery/bills", {
      method: "POST",
      json: {
        as: ws.as || undefined, kind, send, customer_name: cust.name, customer_phone: cust.phone, customer_pan: cust.pan, customer_gstin: cust.gstin, customer_state: cust.state, customer_address: cust.address,
        lines: input.lines, old_gold: input.old, payments: input.payments, discount_paise: paiseOf(disc.amount), discount_on: disc.on, advance_paise: input.advancePaise,
        due_date: due || undefined, valid_till: validTill || undefined, notes, order_id: order?.id, scheme_id: scheme?.row.id,
      },
    });
    setBusy(false);
    if (!r.ok || !r.data.bill) { setErr(r.data.error || T("Could not save.", "Save नहीं हुआ।")); if (r.data && "code" in r.data && (r.data as { code?: string }).code === "pan") setMore(true); return; }
    router.replace(`/poster/jewellery/bill/${r.data.bill.id}${ws.q ? `?${ws.q}&` : "?"}new=1${r.data.sent && !r.data.sent.sent ? "&wa=1" : ""}`);
  }

  if (err && !h) return <ErrNote err={err} />;
  if (!h || !setup || !t) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const q = ws.q ? `?${ws.q}` : "";
  const inp = "w-full rounded-lg border border-border bg-surface px-2 py-2 text-sm outline-none focus:border-brand";
  const lab = "mb-0.5 block text-[11px] font-semibold text-muted";
  async function addTag() {
    const tag = scan.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!tag || !setup) return;
    if (lines.some((l) => l.tag === tag)) { setScanMsg(T(`${tag} is already on this bill.`, `${tag} पहले से इस बिल में है।`)); return; }
    setScanning(true); setScanMsg("");
    const p = new URLSearchParams(ws.q); p.set("tag", tag);
    const r = await api<{ item?: StockRow; error?: string }>(`/api/jewellery/stock?${p}`, { fresh: true });
    setScanning(false);
    if (!r.ok || !r.data.item) { setScanMsg(r.data.error || T("Not found.", "नहीं मिला।")); return; }
    const s = r.data.item;
    if (s.status !== "in_stock" && s.status !== "approval") { setScanMsg(T(`${s.tag} is ${s.status === "sold" ? "already sold" : s.status}.`, `${s.tag} ${s.status === "sold" ? "पहले ही बिक चुका है" : "स्टॉक में नहीं है"}।`)); return; }
    const bl = lineFromStock(s, setup, sellRate(rate, setup, s.purity));
    const g = (mg: number) => (mg ? String(mg / 1000) : "");
    const draft: LineDraft = {
      itemType: bl.itemType, desc: bl.desc, purity: bl.purity, pieces: String(bl.pieces), gross: g(bl.grossMg), stone: g(bl.stoneMg),
      net: bl.netMg !== bl.grossMg - bl.stoneMg ? g(bl.netMg) : "", rate: bl.rate ? String(Math.round((bl.rate * 10) / 100)) : "",
      wastage: String(bl.wastageBp / 100), making: bl.making, makingValue: String(bl.makingValue / 100),
      stoneRs: bl.stonePaise ? String(bl.stonePaise / 100) : "", otherRs: "", huid: bl.huid, tag: s.tag,
    };
    // The empty first line is replaced; otherwise the piece is added below.
    setLines((ls) => (ls.length === 1 && !ls[0].gross && !ls[0].tag ? [draft] : [...ls, draft]));
    setScan("");
  }
  const setL = (i: number, p: Partial<LineDraft>) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...p } : l)));
  // A box under "More": typing in it keeps "More" open, so emptying the box to type again does not fold it away.
  const setM = (i: number, p: Partial<LineDraft>) => setL(i, { ...p, more: true });
  const setO = (i: number, p: Partial<OldDraft>) => setOlds((ls) => ls.map((l, k) => (k === i ? { ...l, ...p } : l)));
  const noRate = !rate || rate.day !== h.today;

  return (
    <div className="space-y-4">
      <Link href={`/poster/jewellery${q}`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {T("Jewellery", "ज्वेलरी")}</Link>
      <h1 className="text-lg font-bold">{kind === "estimate" ? T("New estimate", "नया estimate") : T("New bill", "नया बिल")}</h1>
      <PageHelp k="bill" />
      {!setup.gstin && (setup.gstBp > 0 || setup.gstMakingBp > 0) && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">{T("GST is added to bills but your GSTIN is not set. Add it, or set GST to 0 if your shop is not GST-registered. ", "बिल में GST जुड़ रहा है पर आपका GSTIN नहीं डला। GSTIN डालें, या दुकान GST में registered नहीं है तो GST 0 करें। ")}<Link href={`/poster/jewellery/settings${q}`} className="underline">{T("Settings", "सेटिंग")}</Link></p>}
      {scheme && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">{T(`Gold scheme ${scheme.row.code} (${scheme.row.customer_name}): deposits ${inr(scheme.state.paid)} are counted as paid${bonus ? `, and the shop's bonus ${inr(bonus)} comes off as a discount` : scheme.state.complete ? "" : " — not complete, so no bonus"}. Saving the bill uses the scheme.`, `गोल्ड स्कीम ${scheme.row.code} (${scheme.row.customer_name}): जमा ${inr(scheme.state.paid)} पहले से मिला गिना गया${bonus ? `, दुकान का बोनस ${inr(bonus)} छूट में` : scheme.state.complete ? "" : " — स्कीम पूरी नहीं, इसलिए बोनस नहीं"}। बिल Save होते ही स्कीम इस्तेमाल हो जाएगी।`)}</p>}
      {order && <p className="rounded-xl bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-800">{T(`Bill for order ${order.code}: type the actual weight. The advance ${inr(orderPaid(order))} is counted${order.rate_lock ? ", and the locked rate is filled in" : ""}; saving delivers the order.`, `ऑर्डर ${order.code} का बिल: असली वज़न डालें। एडवांस ${inr(orderPaid(order))} जुड़ गया${order.rate_lock ? ", lock किया रेट भरा है" : ""}; save करते ही ऑर्डर डिलीवर हो जाएगा।`)}</p>}
      {order && ownGold.length > 0 && !ownAdded && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-800">
          <span>{T(`The customer gave own gold with this order: ${ownGold.map((g) => `${grams(g.grossMg)} ${g.metal} (${grams(ownFineMg(g))} fine)`).join(", ")}.`, `ग्राहक ने इस ऑर्डर के साथ अपना सोना दिया था: ${ownGold.map((g) => `${grams(g.grossMg)} ${g.metal} (${grams(ownFineMg(g))} शुद्ध)`).join(", ")}।`)}</span>
          <button type="button" onClick={() => { setOlds((ls) => [...ls, ...ownGold.map((g) => ({ desc: `${hi ? "ग्राहक का सोना" : "Customer's gold"} (${order.code})`, metal: g.metal, gross: String(g.grossMg / 1000), less: g.lessMg ? String(g.lessMg / 1000) : "", touch: String(g.touchBp / 100), rate: String(Math.round((fineBuyRate(rate, setup, g.metal) * 10) / 100)) }))]); setOwnAdded(true); }} className="rounded-lg border border-violet-300 bg-white px-3 py-1.5">{T("Add as old gold, then check the rate", "पुराने सोने में जोड़ें, फिर रेट जाँचें")}</button>
        </div>
      )}
      {noRate && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">{T("Today's rate is not set — the rate box of each item is filled from the last rate. ", "आज का रेट नहीं डला — हर item में पिछला रेट भरा है। ")}<Link href={`/poster/jewellery/rate${q}`} className="underline">{T("Set it", "डालें")}</Link></p>}

      {/* Customer */}
      <section className="space-y-2 rounded-2xl border border-border bg-surface p-3 shadow-card">
        <div className="grid grid-cols-2 gap-2">
          <label><span className={lab}>{T("Customer name", "ग्राहक का नाम")}<JwTip k="Customer name" /></span><input className={inp} value={cust.name} onChange={(e) => setCust({ ...cust, name: e.target.value })} /></label>
          <label><span className={lab}>{T("Mobile (WhatsApp)", "मोबाइल (WhatsApp)")}<JwTip k="Mobile (WhatsApp)" /></span><input className={inp} inputMode="tel" value={cust.phone} onChange={(e) => setCust({ ...cust, phone: e.target.value })} placeholder="98765 43210" /></label>
        </div>
        {/* A mobile the shop has billed before: the name, PAN and address fill the empty boxes; old udhaar shows. GSTIN and state are only shown (they change the tax split), never filled unasked. */}
        <CustomerLookup phone={cust.phone} q={ws.q} hi={hi} onFound={(c) => setCust((x) => (lookupPhone(x.phone) !== c.phone ? x : { ...x, name: x.name || c.name, pan: x.pan || c.pan, address: x.address || c.address }))} />
        <button type="button" onClick={() => setMore(!more)} className="text-xs font-semibold text-brand-ink">{more ? "−" : "+"} {T("PAN, GSTIN, state, address", "PAN, GSTIN, state, पता")}</button>
        {more && (
          <div className="grid grid-cols-2 gap-2">
            <label><span className={lab}>PAN<JwTip k="PAN" /></span><input className={inp} value={cust.pan} maxLength={10} onChange={(e) => setCust({ ...cust, pan: e.target.value.toUpperCase() })} /></label>
            <label><span className={lab}>GSTIN<JwTip k="GSTIN" /></span><input className={inp} value={cust.gstin} maxLength={15} onChange={(e) => setCust({ ...cust, gstin: e.target.value.toUpperCase(), state: /^\d{2}/.test(e.target.value) ? e.target.value.slice(0, 2) : cust.state })} /></label>
            <label><span className={lab}>{T("State code (other state → IGST)", "State code (दूसरा state → IGST)")}<JwTip k="State code (other state → IGST)" /></span><input className={inp} inputMode="numeric" maxLength={2} value={cust.state} placeholder={setup.stateCode || "06"} onChange={(e) => setCust({ ...cust, state: e.target.value.replace(/\D/g, "") })} /></label>
            <label><span className={lab}>{T("Address", "पता")}<JwTip k="Address" /></span><input className={inp} value={cust.address} onChange={(e) => setCust({ ...cust, address: e.target.value })} /></label>
          </div>
        )}
      </section>

      {/* A tagged piece: scan its barcode (a USB scanner types the tag and Enter) or type the tag — the line fills from the stock. */}
      <form onSubmit={(e) => { e.preventDefault(); void addTag(); }} className="flex gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-xl border-2 border-dashed border-brand/40 bg-surface px-3"><ScanBarcode className="h-4 w-4 text-brand" /><input value={scan} onChange={(e) => setScan(e.target.value.toUpperCase())} placeholder={T("Scan or type the tag (e.g. RI00017)", "टैग scan करें या लिखें (जैसे RI00017)")} className="w-full bg-transparent py-2.5 text-sm font-semibold uppercase outline-none" /></label>
        <button type="submit" disabled={!scan.trim() || scanning} className="rounded-xl grad-brand px-4 text-sm font-semibold text-white disabled:opacity-50">{scanning ? <LoaderCircle className="h-4 w-4 animate-spin" /> : T("Add", "जोड़ें")}</button>
      </form>
      {scanMsg && <p className="text-xs font-semibold text-danger">{scanMsg}</p>}

      {/* Items */}
      {lines.map((l, i) => {
        const a = t.lines[i];
        // "More" is open when the counter opened it, or when a box inside it already has something (a tagged piece, an order's piece).
        const open = l.more ?? lineHasMore(l);
        return (
          <section key={i} className="space-y-2 rounded-2xl border border-border bg-surface p-3 shadow-card">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold">{T("Item", "Item")} {i + 1}{l.tag && <span className="ml-2 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand-ink">{T("Tag", "टैग")} {l.tag} <button type="button" onClick={() => setL(i, { tag: "" })} aria-label="Remove tag" className="-my-3 -ml-3.5 -mr-2 inline-grid h-9 w-8 place-items-center align-middle">×</button></span>}</p>
              {lines.length > 1 && <button type="button" onClick={() => setLines(lines.filter((_, k) => k !== i))} className="-my-2.5 -mr-3 grid h-10 w-10 shrink-0 place-items-center text-danger" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {setup.items.map((it) => (
                <button key={it.key} type="button" onClick={() => setL(i, { itemType: it.key, making: it.making, makingValue: String(it.making === "pct" ? it.makingValue / 100 : it.makingValue / 100), wastage: String(it.wastageBp / 100) })}
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${l.itemType === it.key ? "border-brand bg-brand-soft text-brand-ink" : "border-border"}`}>{hi ? it.hi : it.en}</button>
              ))}
            </div>
            {/* The five boxes a counter fills on every piece; the rest is under "More" (D4). */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
              <label><span className={lab}>{T("Purity", "शुद्धता")}<JwTip k="Purity" /></span>
                <select className={inp} value={l.purity} onChange={(e) => { const r = sellRate(rate, setup, e.target.value); setL(i, { purity: e.target.value, rate: r ? String(Math.round((r * 10) / 100)) : l.rate }); }}>
                  {purities.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                </select></label>
              <label><span className={lab}>{T("Rate ₹ / 10 g", "रेट ₹ / 10 ग्राम")}<JwTip k="Rate ₹ / 10 g" /></span><input className={inp} inputMode="decimal" value={l.rate} onChange={(e) => setL(i, { rate: e.target.value })} /></label>
              <label><span className={lab}>{T("Gross wt (g)", "कुल वज़न (g)")}<JwTip k="Gross wt (g)" /></span><input className={`${inp} font-bold`} inputMode="decimal" value={l.gross} onChange={(e) => setL(i, { gross: e.target.value })} placeholder="0.000" /></label>
              <label><span className={lab}>{T("Wastage / VA %", "वेस्टेज / VA %")}<JwTip k="Wastage / VA %" /></span><input className={inp} inputMode="decimal" value={l.wastage} onChange={(e) => setL(i, { wastage: e.target.value })} /></label>
              <label className="col-span-2"><span className={lab}>{T("Making", "मेकिंग")}<JwTip k="Making" /></span>
                <span className="flex gap-1">
                  <select className={`${inp} !w-auto`} value={l.making} onChange={(e) => setL(i, { making: e.target.value as MakingKind })}>
                    <option value="per_g">₹/g</option><option value="pct">%</option><option value="piece">₹/pc</option>
                  </select>
                  <input className={inp} inputMode="decimal" value={l.makingValue} onChange={(e) => setL(i, { makingValue: e.target.value })} />
                </span></label>
            </div>
            <button type="button" aria-expanded={open} onClick={() => setL(i, { more: !open })} className="text-xs font-semibold text-brand-ink">{open ? "−" : "+"} {T("More: stone, net weight, HUID, pieces, description", "और: नग, शुद्ध वज़न, HUID, नग संख्या, विवरण")}</button>
            {open && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label><span className={lab}>{T("Stone wt (g)", "नग वज़न (g)")}<JwTip k="Stone wt (g)" /></span><input className={inp} inputMode="decimal" value={l.stone} onChange={(e) => setM(i, { stone: e.target.value })} placeholder="0.000" /></label>
                <label><span className={lab}>{T("Net wt (g)", "शुद्ध वज़न (g)")}<JwTip k="Net wt (g)" /></span><input className={inp} inputMode="decimal" value={l.net} onChange={(e) => setM(i, { net: e.target.value })} placeholder={(a.netMg / 1000).toFixed(3)} /></label>
                <label><span className={lab}>{T("Stone ₹", "नग ₹")}<JwTip k="Stone ₹" /></span><input className={inp} inputMode="decimal" value={l.stoneRs} onChange={(e) => setM(i, { stoneRs: e.target.value })} /></label>
                <label><span className={lab}>{T("Other charges ₹", "दूसरे चार्ज ₹")}</span><input className={inp} inputMode="decimal" placeholder={T("e.g. hallmarking", "जैसे hallmarking")} value={l.otherRs} onChange={(e) => setM(i, { otherRs: e.target.value })} /></label>
                <label><span className={lab}>HUID<JwTip k="HUID" /></span><input className={inp} maxLength={6} value={l.huid} onChange={(e) => setM(i, { huid: e.target.value.toUpperCase() })} placeholder="AB12CD" /></label>
                <label><span className={lab}>{T("Pieces", "नग")}<JwTip k="Pieces" /></span><input className={inp} inputMode="numeric" value={l.pieces} onChange={(e) => setM(i, { pieces: e.target.value })} /></label>
                <label className="col-span-2"><span className={lab}>{T("Description (optional)", "विवरण (चाहें तो)")}<JwTip k="Description (optional)" /></span><input className={inp} value={l.desc} onChange={(e) => setM(i, { desc: e.target.value })} placeholder={T("e.g. Ladies ring with stone", "जैसे लेडीज़ अंगूठी नग वाली")} /></label>
              </div>
            )}
            <p className="rounded-lg bg-surface2/70 px-2 py-1.5 text-xs tabular-nums">
              {grams(a.netMg)} × {inr(Math.round(paiseOf(l.rate) / 10), true)}/g = <b>{inr(a.metal)}</b>{a.wastage ? ` + VA ${inr(a.wastage)}` : ""} + {T("making", "मेकिंग")} <b>{inr(a.making)}</b>{a.stone ? ` + ${T("stone", "नग")} ${inr(a.stone)}` : ""} = <b>{inr(a.total)}</b>
            </p>
          </section>
        );
      })}
      <button type="button" onClick={() => setLines([...lines, blankLine(lines[lines.length - 1]?.itemType)])} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-border py-2.5 text-sm font-semibold"><Plus className="h-4 w-4" /> {T("Add item", "Item जोड़ें")}</button>

      {/* Old gold */}
      <section className="space-y-2 rounded-2xl border border-border bg-surface p-3 shadow-card">
        <div className="flex items-center justify-between"><p className="text-sm font-bold">{T("Old gold / silver (exchange)", "पुराना सोना / चाँदी (exchange)")}</p><button type="button" onClick={() => setOlds([...olds, blankOld()])} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink"><Plus className="h-3.5 w-3.5" /> {T("Add", "जोड़ें")}</button></div>
        {olds.map((o, i) => (
          <div key={i} className="space-y-1.5 rounded-xl bg-surface2/50 p-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
              <label className="col-span-2"><span className={lab}>{T("What", "क्या")}<JwTip k="What" /></span><input className={inp} value={o.desc} onChange={(e) => setO(i, { desc: e.target.value })} /></label>
              <label><span className={lab}>{T("Metal", "धातु")}<JwTip k="Metal" /></span><select className={inp} value={o.metal} onChange={(e) => { const m = e.target.value as Metal; setO(i, { metal: m, touch: m === "silver" ? "80" : "91.6", rate: String(Math.round((fineBuyRate(rate, setup, m) * 10) / 100)) }); }}><option value="gold">{T("Gold", "सोना")}</option><option value="silver">{T("Silver", "चाँदी")}</option></select></label>
              <label><span className={lab}>{T("Gross (g)", "कुल (g)")}<JwTip k="Gross (g)" /></span><input className={inp} inputMode="decimal" value={o.gross} onChange={(e) => setO(i, { gross: e.target.value })} /></label>
              <label><span className={lab}>{T("Less (g)", "कम (g)")}<JwTip k="Less (g)" /></span><input className={inp} inputMode="decimal" value={o.less} onChange={(e) => setO(i, { less: e.target.value })} /></label>
              <label><span className={lab}>{T("Touch %", "टच %")}<JwTip k="Touch %" /></span><input className={inp} inputMode="decimal" value={o.touch} onChange={(e) => setO(i, { touch: e.target.value })} /></label>
              <label className="col-span-2"><span className={lab}>{T("Fine rate ₹ / 10 g", "शुद्ध रेट ₹ / 10 g")}<JwTip k="Fine rate ₹ / 10 g" /></span><input className={inp} inputMode="decimal" value={o.rate} onChange={(e) => setO(i, { rate: e.target.value })} /></label>
            </div>
            <div className="flex items-center justify-between text-xs tabular-nums"><span>{grams(t.old[i]?.fineMg ?? 0)} {T("fine", "शुद्ध")} = <b>{inr(t.old[i]?.value ?? 0)}</b></span><button type="button" onClick={() => setOlds(olds.filter((_, k) => k !== i))} aria-label="Remove" className="-my-3 -mr-3 grid h-10 w-10 shrink-0 place-items-center text-danger"><Trash2 className="h-4 w-4" /></button></div>
          </div>
        ))}
      </section>

      {/* Discount, advance, payment */}
      <section className="space-y-2 rounded-2xl border border-border bg-surface p-3 shadow-card">
        <div className="grid grid-cols-2 gap-2">
          <label><span className={lab}>{T("Discount ₹", "छूट ₹")}<JwTip k="Discount ₹" /></span><input className={inp} inputMode="decimal" value={disc.amount} onChange={(e) => setDisc({ ...disc, amount: e.target.value })} /></label>
          <label><span className={lab}>{T("Discount on", "छूट किस पर")}<JwTip k="Discount on" /></span><select className={inp} value={disc.on} onChange={(e) => setDisc({ ...disc, on: e.target.value as "making" | "total" })}><option value="making">{T("Making only", "सिर्फ़ मेकिंग")}</option><option value="total">{T("Whole bill", "पूरा बिल")}</option></select></label>
          <label><span className={lab}>{T("Advance already paid ₹", "पहले दिया advance ₹")}<JwTip k="Advance already paid ₹" /></span><input className={inp} inputMode="decimal" value={advance} disabled={!!order} onChange={(e) => setAdvance(e.target.value)} /></label>
          {kind === "estimate"
            ? <label><span className={lab}>{T("Valid till", "कब तक मान्य")}<JwTip k="Valid till" /></span><input type="date" className={inp} value={validTill} onChange={(e) => setValidTill(e.target.value)} /></label>
            : <label><span className={lab}>{T("Balance due date (udhaar)", "बाकी कब तक (उधार)")}<JwTip k="Balance due date (udhaar)" /></span><input type="date" className={inp} value={due} onChange={(e) => setDue(e.target.value)} /></label>}
        </div>
        {kind === "sale" && (
          <div className="space-y-1.5">
            <p className="text-xs font-bold">{T("Payment received", "मिला पेमेंट")}</p>
            {pays.map((p, i) => (
              <div key={i} className="grid grid-cols-[6.5rem_1fr_1fr_auto] gap-1.5">
                <select className={inp} value={p.mode} onChange={(e) => setPays(pays.map((x, k) => (k === i ? { ...x, mode: e.target.value as Payment["mode"] } : x)))}>
                  <option value="cash">{T("Cash", "नकद")}</option><option value="upi">UPI</option><option value="card">{T("Card", "कार्ड")}</option><option value="bank">{T("Bank", "बैंक")}</option><option value="cheque">{T("Cheque", "चेक")}</option>
                </select>
                <input className={inp} inputMode="decimal" placeholder="₹" value={p.amount} onChange={(e) => setPays(pays.map((x, k) => (k === i ? { ...x, amount: e.target.value } : x)))} />
                <input className={inp} placeholder={T("Ref / UTR", "Ref / UTR")} value={p.ref} onChange={(e) => setPays(pays.map((x, k) => (k === i ? { ...x, ref: e.target.value } : x)))} />
                <button type="button" onClick={() => setPays(pays.length > 1 ? pays.filter((_, k) => k !== i) : [{ mode: "cash", amount: "", ref: "" }])} aria-label="Remove" className="-mx-2.5 grid h-9 w-9 place-items-center self-center text-danger"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <div className="flex gap-3 text-xs font-semibold">
              <button type="button" onClick={() => setPays([...pays, { mode: "upi", amount: "", ref: "" }])} className="text-brand-ink">+ {T("Another mode", "दूसरा तरीका")}</button>
              <button type="button" onClick={() => { const left = t.total - t.oldValue - t.advance - pays.slice(0, -1).reduce((a, p) => a + paiseOf(p.amount), 0); setPays(pays.map((x, k) => (k === pays.length - 1 ? { ...x, amount: String(Math.max(0, left) / 100) } : x))); }} className="text-brand-ink">{T("Fill the full amount", "पूरी रकम भरें")}</button>
            </div>
          </div>
        )}
        <label><span className={lab}>{T("Note on the bill", "बिल पर नोट")}<JwTip k="Note on the bill" /></span><input className={inp} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      </section>

      {/* Totals, always in view */}
      <div className="app-bar-lift-2 sticky bottom-20 z-[31] -mx-4 border-t border-border bg-surface/95 px-4 py-3 shadow-[0_-6px_20px_-12px_rgba(0,0,0,.3)] backdrop-blur pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:bottom-0">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3">
          <div className="min-w-0 basis-full text-xs tabular-nums sm:basis-0 sm:flex-1">
            <p>{T("Taxable", "टैक्स योग्य")} {inr(t.taxable)} · GST {inr(t.gst)}{t.discount ? ` · ${T("disc", "छूट")} ${inr(t.discount)}` : ""}{t.oldValue ? ` · ${T("old gold", "पुराना सोना")} −${inr(t.oldValue)}` : ""}</p>
            <p className="text-lg font-bold">{inr(t.total)} {kind === "sale" && <span className={`text-sm font-semibold ${t.balance > 0 ? "text-danger" : "text-good"}`}>· {t.balance > 0 ? `${T("due", "बाकी")} ${inr(t.balance)}` : t.balance < 0 ? `${T("give back", "वापस दें")} ${inr(-t.balance)}` : T("paid", "पूरा")}</span>}</p>
            {err && <p className="font-semibold text-danger">{err}</p>}
          </div>
          <button type="button" disabled={busy} onClick={() => void save(false)} className="flex-1 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold disabled:opacity-50 sm:flex-none">{T("Save", "Save")}</button>
          <button type="button" disabled={busy || !cust.phone} onClick={() => void save(true)} title={cust.phone ? "" : T("Add the customer's mobile to send", "भेजने के लिए मोबाइल डालें")} className="inline-flex flex-[2] items-center justify-center gap-1.5 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 sm:flex-none">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {T("Save & WhatsApp", "Save और WhatsApp")}</button>
        </div>
      </div>
    </div>
  );
}

export default function NewBillPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><BillBuilder /></Suspense>;
}
