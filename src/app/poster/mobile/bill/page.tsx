"use client";
// New bill / estimate — the counter screen. The item list sits on the phone, so the search is instant ("cover redmi 13" finds the
// cover that fits it) and a barcode scanner (it types the code and presses Enter) adds the item by itself. A phone is added by
// scanning its IMEI. With no internet the bill is kept on the phone and sent later (lib/mobile-offline.ts). An item that tracks
// batches takes the batch that expires first by itself (FEFO); the counter can pick another one on the line.
import { noLoad } from "@/lib/say";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronDown, LoaderCircle, MessageCircle, Minus, Plus, Printer, ScanLine, Search, Trash2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { useWorkspace } from "@/components/orders/orders-common";
import { FieldTip } from "@/components/field-tip";
import { inr, paiseOf, type Payment } from "@/lib/jewellery";
import { isLoose, priceFor, q3, qtyText, unitWord, buyerState, holdBill, overLimit, readHeld, stateAfterGstin, type HeldBill, billTotals, cleanCode, comboOff, expiryWord, fefoOrder, itemMatches, itemTitle, storeName, validUpi, type BatchRow, type BillLine, type BillRow, type ItemRow, type MsSetup, type UnitRow, autoPoints } from "@/lib/mobile";
import { UpiQr } from "@/components/mobile/upi-qr";
import type { MsAccess } from "@/lib/mobile-types";
import { MsHelp } from "@/components/mobile/page-help";
import { billMoreFilled, foldOpen } from "@/lib/shop-easy";
import { OfflineBar } from "@/components/mobile/offline-bar";
import { Receipt, STATES } from "@/components/mobile/receipt";
import { gstinLooksWrong } from "@/lib/gst";
import { enqueue, keepItems, keptItems, newClientId } from "@/lib/mobile-offline";
import { shopKey } from "@/lib/local-reset";
import { printCss } from "@/lib/print-page";
import { printDoc } from "@/lib/pc";
import { ShortcutsHint, useBillShortcuts } from "@/components/pc/shortcuts";

type Item = ItemRow & { stock: number };
type Loaded = { items: Item[]; setup: MsSetup; access: MsAccess; store?: string | null; error?: string };
type Cust = { name: string; bills: number; due: { count: number; paise: number }; points: { balance: number; worth: number; min: number; auto?: boolean } | null };
const STORE_KEY = "shubhora.ms-store";
const keptStore = () => { try { return localStorage.getItem(STORE_KEY) ?? ""; } catch { return ""; } };
type CL = { key: string; itemId: string; name: string; qty: number; price: string; disc: string; imei: string; serial: boolean; gstBp: number; stock: number | null; batch?: boolean; batchId?: string;
  /** the item's unit, when it has one; `qs` is the quantity as it is being typed ("1.", "0.25") for an item sold in parts */
  unit?: string; qs?: string };
type PayMode = "cash" | "upi" | "card" | "emi" | "part";

const HOLD_KEY = "ms_hold_v1";
const AGAIN = "ms_again_v1";   // lib/mobile-again.ts
/** What a business buyer's bill needs besides the name: the GSTIN, the state the goods go to (GST), and the day udhaar is to be paid by. */
const NO_MORE = { gstin: "", state: "", due: "", day: "" };
let seq = 0;
const lineOf = (c: CL): BillLine => ({ itemId: c.itemId, name: c.name.trim(), hsn: "", qty: isLoose(c.unit) ? Math.max(0.001, q3(c.qty)) : Math.max(1, Math.round(c.qty)), ...(c.unit ? { unit: c.unit } : {}), price: paiseOf(c.price), discount: paiseOf(c.disc), gstBp: c.gstBp, imei: cleanCode(c.imei, 20), unitId: "", warrantyMonths: 0, cost: 0, ...(c.batchId ? { batchId: c.batchId } : {}) });

function NewBill() {
  const router = useRouter();
  const sp = useSearchParams();
  const kind = sp.get("kind") === "estimate" ? "estimate" : "sale";
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const g = useGeneral();
  const ws = useWorkspace();
  const asQ = ws.q ? `?${ws.q}` : "";
  const [d, setD] = useState<Loaded | null>(null);
  const [stale, setStale] = useState(false);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<CL[]>([]);
  // Bills kept aside while the next customer is served (this phone only, and this shop's: another business on the phone has its own).
  type Kept = { cart: CL[]; cust: { name: string; phone: string }; disc: string; notes: string; more?: typeof NO_MORE };
  const [held, setHeld] = useState<HeldBill<Kept>[]>([]);
  useEffect(() => { try { setHeld(readHeld<Kept>(localStorage.getItem(shopKey(HOLD_KEY, ws.as)))); } catch { /* storage off */ } }, [ws.as]);
  const keepHeld = (next: HeldBill<Kept>[]) => { setHeld(next); try { localStorage.setItem(shopKey(HOLD_KEY, ws.as), JSON.stringify(next)); } catch { /* storage off */ } };
  // Opened from a customer or from a small tool's record (?name=&phone=): the customer is already filled.
  const [cust, setCust] = useState(() => ({ name: (sp.get("name") ?? "").slice(0, 80), phone: (sp.get("phone") ?? "").replace(/\D/g, "").slice(-10) }));
  // Of this customer only: emptied with the bill (held, or kept without internet), or the next customer's bill carried the last one's GSTIN.
  const [more, setMore] = useState(NO_MORE);
  const toState = buyerState(more.gstin, more.state);
  // The "More" fold of the bill: what the counter chose (null = not touched, then it is open when one of its boxes has a value).
  const [moreOpen, setMoreOpen] = useState<boolean | null>(null);
  const [mode, setMode] = useState<PayMode>("cash");
  const [part, setPart] = useState({ amount: "", mode: "cash" as Payment["mode"], amount2: "", mode2: "upi" as Payment["mode"], two: false });
  const [disc, setDisc] = useState("");
  const [emi, setEmi] = useState("");
  const [ex, setEx] = useState({ open: false, model: "", imei: "", value: "" });
  const [notes, setNotes] = useState("");
  // Wholesale rates: every line takes the item's second price, where it has one.
  const [whole, setWhole] = useState(false);
  // A bill that is being made again after "Change": its customer and lines are filled in, once.
  const [again, setAgain] = useState(false);
  useEffect(() => { try { const raw = sessionStorage.getItem(AGAIN); if (!raw) return; sessionStorage.removeItem(AGAIN); const k = JSON.parse(raw) as Kept; if (!Array.isArray(k.cart) || !k.cart.length) return; setCart(k.cart); setCust(k.cust); setMore({ ...NO_MORE, ...k.more }); setNotes(k.notes ?? ""); setAgain(true); } catch { /* storage off or a broken note: an empty bill */ } }, []);
  const [custom, setCustom] = useState({ open: false, name: "", price: "", gst: "18" });
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [offlineBill, setOfflineBill] = useState<BillRow | null>(null);
  const [tick, setTick] = useState(0);
  const [store, setStore] = useState<string>(() => (typeof window === "undefined" ? "" : keptStore()));
  const [known, setKnown] = useState<Cust | null>(null);
  const [usePts, setUsePts] = useState("");
  // Settings → points → "put them on the bill by themselves": the number is filled in until the counter types one (lib/mobile.ts autoPoints).
  const [ptsAuto, setPtsAuto] = useState(true);
  const clientId = useRef(newClientId());
  const box = useRef<HTMLInputElement>(null);
  // The one mobile box of the bill: a save that needs the number brings the counter back to it and does not ask a second time.
  const phoneBox = useRef<HTMLInputElement>(null);
  // The batches of the tracked items in the cart, loaded once per item (null = loading). "" on a line = auto, FEFO.
  const [batches, setBatches] = useState<Record<string, { today: string; list: BatchRow[] } | null>>({});
  useEffect(() => {
    for (const c of cart) {
      if (!c.batch || !c.itemId || c.itemId in batches) continue;
      setBatches((b) => ({ ...b, [c.itemId]: null }));
      api<{ ready: boolean; today: string; batches: BatchRow[] }>(`/api/mobile/items${asQ ? `${asQ}&` : "?"}batches=${c.itemId}`, { fresh: true })
        .then((r) => setBatches((b) => ({ ...b, [c.itemId]: { today: r.ok ? r.data.today : "", list: r.ok && r.data.ready ? r.data.batches : [] } })))
        .catch(() => setBatches((b) => ({ ...b, [c.itemId]: { today: "", list: [] } })));
    }
  }, [cart, batches, asQ]);

  const load = useCallback(async () => {
    try {
      const r = await api<Loaded>(`/api/mobile/items${asQ ? `${asQ}&` : "?"}store=${encodeURIComponent(store)}`, { fresh: true });
      if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
      keepItems(ws.as, r.data); setStale(false); setD(r.data);
    } catch {
      const kept = keptItems<Loaded>(ws.as);
      if (kept) { setD(kept.data); setStale(true); } else setErr(T("No internet, and this phone has not loaded your items yet. Open this page once with internet.", "इंटरनेट नहीं है, और इस फ़ोन में अभी items नहीं आए हैं। एक बार इंटरनेट के साथ ये पेज खोलिए।"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asQ, ws.as, store]);
  // The customer, once 10 digits are typed: name from the last bill, old udhaar, and points.
  const ten = cust.phone.replace(/\D/g, "").slice(-10);
  useEffect(() => {
    setKnown(null); setUsePts(""); setPtsAuto(true);
    if (ten.length !== 10 || kind !== "sale") return;
    let on = true;
    const t = setTimeout(async () => {
      try {
        const r = await api<Cust>(`/api/mobile/customer${asQ ? `${asQ}&` : "?"}phone=${ten}`, { fresh: true });
        if (!on || !r.ok) return;
        setKnown(r.data);
        if (r.data.name) setCust((c) => (c.name.trim() ? c : { ...c, name: r.data.name }));
      } catch { /* offline: billing goes on without it */ }
    }, 300);
    return () => { on = false; clearTimeout(t); };
  }, [ten, asQ, kind]);
  useEffect(() => { (async () => {
    if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; }
    void load();
  })(); }, [router, load]);

  const setup = d?.setup;
  const found = useMemo(() => (d && q.trim() ? d.items.filter((i) => i.active && itemMatches(i, q)).slice(0, 30) : []), [d, q]);
  // Combo offers are worked out the same way the server does, so the screen shows the real total.
  const combo = useMemo(() => comboOff(cart.map(lineOf), setup?.combos ?? []), [cart, setup]);
  // The bill discount: rupees, or a percent of the bill when it ends with "%" (kept as typed, so a held bill keeps it).
  const discPaise = useMemo(() => { if (!disc.trim().endsWith("%")) return paiseOf(disc); const pct = Math.min(100, Math.max(0, Number(disc.replace("%", "")) || 0)); const before = billTotals({ lines: cart.map(lineOf), payments: [], discountPaise: combo.off, customerState: toState }, { gstOn: !!setup?.gstOn, stateCode: setup?.stateCode ?? "" }).total; return Math.round((before * pct) / 10000) * 100; }, [disc, cart, combo, toState, setup]);
  const totals = useMemo(() => billTotals({ lines: cart.map(lineOf), payments: [], discountPaise: discPaise + combo.off, customerState: toState }, { gstOn: !!setup?.gstOn, stateCode: setup?.stateCode ?? "" }), [cart, discPaise, setup, combo, toState]);
  const autoPts = known?.points?.auto && ptsAuto && kind === "sale" ? autoPoints(known.points.balance, totals.total, { on: true, auto: true, per100: 1, worth: known.points.worth, min: known.points.min }) : -1;
  useEffect(() => { if (autoPts >= 0) setUsePts(autoPts ? String(autoPts) : ""); }, [autoPts]);
  const pts = known?.points && kind === "sale" ? Math.max(0, Math.min(known.points.balance, Math.round(Number(usePts) || 0))) : 0;
  const ptsPaise = known?.points ? pts * known.points.worth : 0;

  function add(i: Item, imei = "") {
    setNote("");
    setCart((c) => {
      if (!i.serial) {
        const at = c.findIndex((x) => x.itemId === i.id);
        if (at >= 0) return c.map((x, n) => (n === at ? { ...x, qty: q3(x.qty + 1), qs: undefined } : x));
      } else if (imei && c.some((x) => x.imei === imei)) return c;
      return [...c, { key: `l${++seq}`, itemId: i.id, name: itemTitle(i), qty: 1, price: String(priceFor(i, whole) / 100), disc: "", imei, serial: i.serial, gstBp: i.gst_bp, stock: i.serial ? null : i.stock, batch: !i.serial && i.kind !== "service" && i.track_batch === true, ...(i.unit && !i.serial ? { unit: i.unit } : {}) }];
    });
    setQ(""); box.current?.focus();
  }
  const change = (key: string, p: Partial<CL>) => setCart((c) => c.map((x) => (x.key === key ? { ...x, ...p } : x)));

  /** Enter in the search box: a scanner's barcode, an IMEI, or the only item found. */
  async function onEnter() {
    if (!d) return;
    const code = cleanCode(q);
    const byCode = code ? d.items.find((i) => i.active && i.barcode && i.barcode === code) : undefined;
    if (byCode) { add(byCode); return; }
    if (found.length === 1 && !found[0].serial) { add(found[0]); return; }
    if (/^[A-Z0-9-]{8,20}$/.test(code)) {
      setBusy("scan");
      try {
        const r = await api<{ unit?: UnitRow; item?: Item | null; error?: string }>(`/api/mobile/items${asQ ? `${asQ}&` : "?"}imei=${encodeURIComponent(code)}`, { fresh: true });
        if (r.ok && r.data.unit && r.data.item) {
          if (r.data.unit.status !== "in_stock" && kind === "sale") setNote(T(`IMEI ${code} is already ${r.data.unit.status}.`, `IMEI ${code} पहले ही ${r.data.unit.status === "sold" ? "बिक चुका" : r.data.unit.status} है।`));
          else add({ ...r.data.item, stock: 1 }, r.data.unit.imei1);
        } else if (!found.length) setNote(r.data?.error || T("Nothing found for this code.", "इस code से कुछ नहीं मिला।"));
      } catch { setNote(T("IMEI lookup needs internet. Tap the phone's name and type the IMEI on the line.", "IMEI खोजने के लिए इंटरनेट चाहिए। फ़ोन का नाम दबाकर line में IMEI लिखें।")); }
      setBusy("");
    }
  }

  async function save(send: boolean) {
    if (!d || !setup || !cart.length) return;
    setNote("");
    const lines = cart.map(lineOf);
    const noName = lines.find((l) => !l.name); if (noName) { setNote(T("A line has no name.", "एक line में नाम नहीं है।")); return; }
    const noImei = cart.find((c) => c.serial && !cleanCode(c.imei, 20)); if (noImei) { setNote(T(`Scan or type the IMEI of ${noImei.name}.`, `${noImei.name} का IMEI scan करें या लिखें।`)); return; }
    const phone = cust.phone.replace(/\D/g, "").slice(-10);
    if (cust.phone.trim() && phone.length !== 10) { setNote(T("The mobile number needs 10 digits.", "मोबाइल नंबर 10 अंकों का चाहिए।")); phoneBox.current?.focus(); return; }
    if (more.gstin && more.gstin.length !== 15) { setNote(T("The customer's GSTIN needs 15 letters and digits. Correct it or leave it empty.", "ग्राहक का GSTIN 15 अक्षर-अंकों का होता है। ठीक करें या ख़ाली छोड़ें।")); return; }
    const exPaise = kind === "sale" && ex.open ? paiseOf(ex.value) : 0;
    if (kind === "sale" && ex.open && (!ex.model.trim() || !exPaise)) { setNote(T("For the exchange, type the old phone's model and its value (or close the exchange box).", "Exchange के लिए पुराने फ़ोन का model और उसकी क़ीमत लिखें (या exchange box बंद करें)।")); return; }
    if (exPaise > totals.total) { setNote(T("The old phone's value is more than the bill.", "पुराने फ़ोन की क़ीमत बिल से ज़्यादा है।")); return; }
    if (pts && known?.points && pts < known.points.min) { setNote(T(`Use at least ${known.points.min} points.`, `कम-से-कम ${known.points.min} points इस्तेमाल करें।`)); return; }
    if (exPaise + ptsPaise > totals.total) { setNote(T("The points (and old phone) are worth more than the bill — use fewer points.", "points (और पुराने फ़ोन) की क़ीमत बिल से ज़्यादा है — कम points लगाएँ।")); return; }
    const toPay = totals.total - exPaise - ptsPaise;
    const payments = kind === "estimate" ? [] : mode === "part" ? [...(paiseOf(part.amount) ? [{ mode: part.mode, paise: paiseOf(part.amount), ref: "" }] : []), ...(part.two && paiseOf(part.amount2) ? [{ mode: part.mode2, paise: paiseOf(part.amount2), ref: "" }] : [])] : mode === "emi" ? (toPay ? [{ mode: "other" as const, paise: toPay, ref: `EMI ${emi.trim()}`.trim().slice(0, 40) }] : []) : toPay ? [{ mode, paise: toPay, ref: "" }] : [];
    const paid = payments.reduce((a, p) => a + p.paise, 0);
    if (paid > toPay) { setNote(T("The money received is more than the bill.", "मिले पैसे बिल से ज़्यादा हैं।")); return; }
    // Udhaar needs somebody to ask: a mobile, or at least a name (the khaata page lists udhaar without a number by name).
    if (kind === "sale" && paid < toPay && phone.length !== 10 && !cust.name.trim()) { setNote(T("For udhaar (money left), type the customer's name or mobile.", "उधार (बाकी पैसे) के लिए ग्राहक का नाम या मोबाइल लिखें।")); return; }
    if (send && phone.length !== 10) { setNote(T("To send on WhatsApp, type the customer's mobile.", "WhatsApp पर भेजने के लिए ग्राहक का मोबाइल लिखें।")); phoneBox.current?.focus(); return; }
    const body = { as: ws.as || undefined, kind, client_id: clientId.current, lines, payments, customer_name: cust.name.trim(), customer_phone: phone, customer_gstin: more.gstin.trim().toUpperCase() || undefined, customer_state: toState || undefined, due_date: more.due || undefined, bill_day: more.day || undefined, discount_paise: discPaise, notes: notes.trim(), send, store: setup.stores.length ? (d.access.store || store) : undefined, points: pts || undefined, exchange: exPaise ? { model: ex.model.trim(), imei: ex.imei.trim(), paise: exPaise } : undefined };
    setBusy(send ? "send" : "save");
    try {
      const r = await api<{ bill?: BillRow; sent?: { sent?: boolean; error?: string } | null; error?: string }>("/api/mobile/bills", { method: "POST", json: body });
      setBusy("");
      // The server is down (5xx, no bill): the same as no network — the bill waits on the phone and goes up with the same client_id.
      if (r.status >= 500 && !r.data?.bill) throw new Error("server down");
      if (!r.ok || !r.data.bill) { setNote(r.data?.error || T("Could not save.", "Save नहीं हुआ।")); return; }
      router.push(`/poster/mobile/bill/${r.data.bill.id}${asQ ? `${asQ}&` : "?"}new=${send ? (r.data.sent?.sent ? "sent" : "notsent") : "1"}`);
    } catch {
      // No network: keep the bill on the phone. It goes to the server, with the same client_id, when the network is back.
      setBusy("");
      const now = new Date().toISOString();
      if (!enqueue({ client_id: clientId.current, at: now, body: { ...body, send: false }, total: totals.total, name: cust.name.trim() })) { setNote(T("No internet, and this phone could not keep the bill (storage is full or blocked). Write it on paper.", "इंटरनेट नहीं है, और ये फ़ोन बिल नहीं रख पाया (storage भरा या बंद है)। काग़ज़ पर लिख लें।")); return; }
      // The phone's own list shows the stock that just went out.
      const next = { ...d, items: d.items.map((i) => { const n = cart.filter((c) => c.itemId === i.id).reduce((a, c) => a + c.qty, 0); return n && kind === "sale" ? { ...i, stock: q3(i.stock - n), qty: i.serial ? i.qty : q3(i.qty - n) } : i; }) };
      keepItems(ws.as, next); setD(next);
      setOfflineBill({ id: clientId.current, owner_id: "", kind, number: 0, fin_year: "", code: T("No internet (bill number comes when the internet is back)", "Internet नहीं है (बिल नंबर internet आने पर मिलेगा)"), status: "open", customer_name: body.customer_name, customer_phone: phone, customer_gstin: more.gstin, customer_state: toState,
        lines, payments: [...(exPaise ? [{ mode: "other" as const, paise: exPaise, ref: `Exchange ${ex.model.trim()}`.slice(0, 40), at: now }] : []), ...(pts ? [{ mode: "other" as const, paise: ptsPaise, ref: `Points ${pts}`, at: now }] : []), ...payments.map((p) => ({ ...p, at: now }))], discount_paise: body.discount_paise + combo.off, total_paise: totals.total, gst_paise: totals.gst, balance_paise: toPay - paid, profit_paise: 0, gst_on: setup.gstOn, notes: body.notes, due_date: null, token: "", client_id: clientId.current, ref_bill_id: null, created_by: null, created_by_name: "", cancel_reason: "", created_at: now, updated_at: now, store: body.store ?? "", reminded_at: null });
      setTick((t) => t + 1);
    }
  }
  // A computer's keyboard (components/pc/shortcuts.tsx): F2 = the search box, Ctrl+S = Save, Ctrl+P = print the bill just kept without
  // internet, Ctrl+N (Alt+N in Chrome / Edge) = the next bill. With lines on the screen, the next bill asks first — one key must not lose a sale.
  useBillShortcuts({
    search: () => { box.current?.focus(); box.current?.select(); },
    save: () => { if (!busy && cart.length) void save(false); },
    print: () => { if (offlineBill) void printDoc(setup?.paper); },
    new: () => {
      if (offlineBill) { fresh(); return; }
      if (!cart.length) { fresh(); box.current?.focus(); return; }
      void confirmSheet({ title: T("Start a new bill?", "नया बिल शुरू करें?"), body: T("The lines on this screen go away. To keep them, use “Hold this bill” instead.", "इस screen की lines हट जाएँगी। रखनी हों तो “ये बिल रोकें” दबाएँ।"), ok: T("New bill", "नया बिल"), hi }).then((yes) => { if (yes) { fresh(); box.current?.focus(); } });
    },
  }, !!d && !!setup);
  function fresh() {
    clientId.current = newClientId();
    setCart([]); setCust({ name: "", phone: "" }); setMore(NO_MORE); setMoreOpen(null); setKnown(null); setUsePts(""); setMode("cash"); setEmi(""); setEx({ open: false, model: "", imei: "", value: "" }); setPart({ amount: "", mode: "cash", amount2: "", mode2: "upi", two: false }); setDisc(""); setNotes(""); setNote(""); setOfflineBill(null);
  }

  if (err) return <div className="py-6 text-center"><ErrNote err={err} tight /><Link href={`/poster/mobile${asQ}`} className="text-sm font-semibold text-brand-ink">← {shopLabel(g, hi)}</Link></div>;
  if (!d || !setup) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const inp = "w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";
  const small = "rounded-lg border border-border bg-surface px-2 py-1.5 text-sm";
  const chip = (on: boolean) => `rounded-xl border px-3 py-2 text-sm font-semibold ${on ? "border-brand bg-brand text-white" : "border-border bg-surface"}`;

  const hasMore = billMoreFilled(more, notes), moreShown = foldOpen(moreOpen, hasMore);

  if (offlineBill) return (
    <div className="space-y-3">
      <style>{printCss(setup.paper)}</style>
      <OfflineBar as={ws.as} tick={tick} />
      <p className="rounded-2xl border border-good/40 bg-good/10 px-3 py-2 text-sm font-semibold text-good print:hidden">{T("✅ Kept on this phone. It will be saved to your account when the internet is back — keep the app open then.", "✅ इस फ़ोन में रख लिया। इंटरनेट आते ही आपके खाते में save हो जाएगा — तब app खुला रखें।")}</p>
      <div className="flex flex-wrap gap-2 print:hidden">
        <button type="button" onClick={() => void printDoc(setup.paper)} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold"><Printer className="h-4 w-4" /> Print</button>
        <ShortcutsHint only={["print", "new"]} />
        <button type="button" onClick={fresh} className="inline-flex items-center gap-1.5 rounded-xl grad-brand px-4 py-2 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> {T("Next bill", "अगला बिल")}</button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border py-3 shadow-card print:border-0 print:shadow-none"><Receipt bill={offlineBill} setup={setup} shop={setup.shopName} /></div>
    </div>
  );

  return (
    <div className="space-y-3">
      <Link href={`/poster/mobile${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {shopLabel(g, hi)}</Link>
      <div className="flex items-center justify-between gap-2"><h1 className="text-lg font-bold">{kind === "estimate" ? "Estimate" : T("New bill", "नया बिल")}</h1><ShortcutsHint /></div>
      {kind === "sale" && (cart.length > 0 || held.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          {cart.length > 0 && <button type="button" onClick={() => { keepHeld(holdBill(held, { cart, cust, disc, notes, more }, cust.name || cust.phone || `${cart.length} item`, Date.now())); setCart([]); setCust({ name: "", phone: "" }); setMore(NO_MORE); setMoreOpen(null); setDisc(""); setNotes(""); }} className="rounded-full border border-border bg-surface px-3 py-1.5 font-semibold">⏸ {T("Hold this bill, serve the next customer", "ये बिल रोकें, अगला ग्राहक देखें")}</button>}
          {held.map((h) => <span key={h.id} className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 py-1 pl-3 pr-1 font-semibold text-amber-900">
            <button type="button" disabled={cart.length > 0} title={cart.length > 0 ? T("Finish or hold the open bill first", "पहले खुला बिल पूरा करें या रोकें") : undefined} onClick={() => { setCart(h.data.cart); setCust(h.data.cust); setMore({ ...NO_MORE, ...h.data.more }); setMoreOpen(null); setDisc(h.data.disc); setNotes(h.data.notes); keepHeld(held.filter((x) => x.id !== h.id)); }} className="disabled:opacity-50">▶ {h.label} · {new Date(h.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</button>
            <button type="button" aria-label={T("Remove", "हटाएँ")} onClick={() => { void confirmSheet({ title: T("Throw away this held bill?", "ये रोका हुआ बिल हटा दें?"), body: T("Its items are kept only here. It cannot be brought back.", "इसके item सिर्फ़ यहीं रखे हैं। यह वापस नहीं आएगा।"), ok: T("Throw away", "हटाएँ"), danger: true, hi }).then((yes) => { if (yes) keepHeld(held.filter((x) => x.id !== h.id)); }); }} className="rounded-full px-1.5 text-amber-700">✕</button>
          </span>)}
        </div>
      )}
      <MsHelp k="bill" />
      <OfflineBar as={ws.as} tick={tick} onSynced={() => void load()} />
      {stale && <p className="text-[12px] text-muted">{T("Showing the item list saved on this phone.", "इस फ़ोन में रखी item list दिख रही है।")}</p>}
      {setup.stores.length > 0 && (d.access.store
        ? <p className="text-[12px] font-semibold text-muted">🏪 {storeName(setup, d.access.store, hi)}</p>
        : <label className="flex items-center gap-2 text-[12px] font-semibold text-muted">🏪 {T("Billing at", "बिल कहाँ से")}<FieldTip lang={lang} en="Which shop this bill is from. Its stock goes out of that place, and the bill prints that branch's address." hi="ये बिल किस दुकान से है। स्टॉक उसी जगह से घटेगा, और बिल पर उसी ब्रांच का पता छपेगा।" />
          <select className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm" value={store} onChange={(e) => { setStore(e.target.value); try { localStorage.setItem(STORE_KEY, e.target.value); } catch { /* ignore */ } setCart([]); }}>
            <option value="">{storeName(setup, "", hi)}</option>{setup.stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>)}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
        <input ref={box} autoFocus className={`${inp} pl-9 pr-10`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void onEnter(); } }}
          placeholder={(g ? T("Search item, or scan its barcode", "item खोजें, या उसका barcode scan करें") : T("Search item / phone model, or scan barcode / IMEI", "item / फ़ोन model खोजें, या barcode / IMEI scan करें"))} />
        <span className="absolute right-3 top-2.5 text-muted">{busy === "scan" ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <ScanLine className="h-5 w-5" />}</span>
      </div>
      {d && kind !== "estimate" && d.items.some((i) => (i.price2_paise ?? 0) > 0) && <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={whole} onChange={(e) => { const on = e.target.checked; setWhole(on);
        // Lines already on the bill move to the other rate, unless their price was changed by hand.
        setCart((c) => c.map((x) => { const it = d.items.find((i) => i.id === x.itemId); return it && paiseOf(x.price) === priceFor(it, !on) ? { ...x, price: String(priceFor(it, on) / 100) } : x; })); }} /> {T("Wholesale rates", "थोक के दाम")}</label>}
      <p className="text-[12px] text-muted">{T("How to search", "कैसे खोजें")}<FieldTip lang={lang} en={g ? "Type part of the item's name or its brand. With a barcode scanner: click this box and scan; the item is added by itself." : "Type part of the name, the brand, or the phone it fits — like 'cover redmi 13'. With a scanner: click this box and scan; the item is added by itself. For a phone, scan its IMEI."} hi={g ? "item के नाम का हिस्सा या brand लिखें। Barcode scanner हो तो: इस box पर click करके scan करें; item अपने-आप जुड़ जाता है।" : "नाम का हिस्सा, brand, या किस फ़ोन का है लिखें — जैसे 'cover redmi 13'। Scanner हो तो: इस box पर click करके scan करें; item अपने-आप जुड़ जाता है। फ़ोन के लिए उसका IMEI scan करें।"} /></p>
      {q.trim() && (
        <div className="max-h-72 space-y-1 overflow-y-auto rounded-2xl border border-border bg-surface p-1.5">
          {found.map((i) => (
            <button key={i.id} type="button" onClick={() => add(i)} className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left hover:bg-bg">
              <span className="min-w-0"><span className="block truncate text-sm font-semibold">{itemTitle(i)}</span><span className="block truncate text-[12px] text-muted">{i.serial ? "IMEI" : ""}{i.fits?.length ? ` ${T("Fits", "फ़िट")}: ${i.fits.slice(0, 4).join(", ")}` : ""}</span></span>
              <span className="shrink-0 text-right"><span className="block text-sm font-bold tabular-nums">{inr(i.price_paise)}</span><span className={`text-[12px] ${i.kind !== "service" && i.stock <= 0 ? "font-semibold text-danger" : "text-muted"}`}>{i.kind === "service" ? "" : `${T("Stock", "स्टॉक")} ${qtyText(i.stock, i.unit, lang !== "en")}`}</span></span>
            </button>
          ))}
          {!found.length && <p className="px-2 py-2 text-sm text-muted">{(g ? T("Not in your items. Add it as a custom line below, or add it once in Items.", "आपके items में नहीं है। नीचे custom line से जोड़ें, या Items में एक बार जोड़ लें।") : T("Not in your items. Press Enter if it is a barcode / IMEI, or add it as a custom line below.", "आपके items में नहीं है। barcode / IMEI हो तो Enter दबाएँ, या नीचे custom line से जोड़ें।"))}</p>}
        </div>
      )}

      <section className="space-y-2">
        {cart.length === 0 && <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{T("Search or scan to add items.", "item जोड़ने के लिए खोजें या scan करें।")}</p>}
        {cart.map((c) => (
          <div key={c.key} className="relative flex flex-col gap-1.5 rounded-2xl border border-border bg-surface p-2.5">
            {/* Tab goes box to box: the bin is the last thing of the line (on the screen it keeps its corner), and − / + are for a finger or a mouse. */}
            <div className="flex min-h-8 items-start pr-10">
              {c.itemId ? <p className="text-sm font-semibold">{c.name}</p> : <input className={`${small} flex-1`} value={c.name} onChange={(e) => change(c.key, { name: e.target.value })} placeholder={T("Item / work", "item / काम")} />}
            </div>
            {c.serial && <label className="block text-[12px] text-muted">IMEI<FieldTip lang={lang} en="The IMEI of the exact phone you are handing over. Scan it from the box, or dial *#06# on the phone. It must be one that is in your stock." hi="जो फ़ोन आप दे रहे हैं ठीक उसी का IMEI। डिब्बे से scan करें, या फ़ोन पर *#06# दबाएँ। ये आपके स्टॉक में होना चाहिए।" /><input className={`${small} mt-0.5 w-full font-mono`} value={c.imei} onChange={(e) => change(c.key, { imei: e.target.value })} placeholder="IMEI" inputMode="numeric" /></label>}
            <div className="flex flex-wrap items-center gap-2">
              {!c.serial && <span className="inline-flex items-center rounded-lg border border-border">
                <button type="button" tabIndex={-1} aria-label="Less" onClick={() => change(c.key, { qty: c.qty > 1 ? q3(c.qty - 1) : c.qty, qs: undefined })} className="grid h-10 w-10 shrink-0 place-items-center"><Minus className="h-3.5 w-3.5" /></button>
                {isLoose(c.unit)
                  ? <input className="w-14 bg-transparent text-center text-sm font-bold" inputMode="decimal" aria-label={T("Quantity", "मात्रा")} value={c.qs ?? String(c.qty)} onChange={(e) => { const s = e.target.value.replace(/[^0-9.]/g, "").slice(0, 9), n = q3(Number(s)); change(c.key, { qs: s, qty: n > 0 ? Math.min(99999, n) : c.qty }); }} onBlur={() => change(c.key, { qs: undefined })} />
                  : <input className="w-10 bg-transparent text-center text-sm font-bold" inputMode="numeric" value={c.qty} onChange={(e) => change(c.key, { qty: Math.max(1, Math.min(9999, Math.round(Number(e.target.value)) || 1)) })} />}
                <button type="button" tabIndex={-1} aria-label="More" onClick={() => change(c.key, { qty: q3(c.qty + 1), qs: undefined })} className="grid h-10 w-10 shrink-0 place-items-center"><Plus className="h-3.5 w-3.5" /></button>
              </span>}
              {c.unit && <span className="text-[12px] font-semibold text-muted">{unitWord(c.unit, lang !== "en")}</span>}
              <label className="flex items-center gap-1 text-[12px] text-muted">₹{c.unit ? ` / ${unitWord(c.unit, lang !== "en")}` : ""} <input className={`${small} w-24`} inputMode="decimal" value={c.price} onChange={(e) => change(c.key, { price: e.target.value })} /></label>
              <label className="flex items-center gap-1 text-[12px] text-muted">{T("Disc ₹", "छूट ₹")}<FieldTip lang={lang} en="Rupees off this one line (for all its pieces together). For a discount on the whole bill, use the box below." hi="सिर्फ़ इस line पर रुपयों की छूट (सारे पीस मिलाकर)। पूरे बिल पर छूट के लिए नीचे का box इस्तेमाल करें।" /> <input className={`${small} w-20`} inputMode="decimal" value={c.disc} onChange={(e) => change(c.key, { disc: e.target.value })} /></label>
              <span className="ml-auto text-sm font-bold tabular-nums">{inr(Math.max(0, Math.round(c.qty * paiseOf(c.price)) - paiseOf(c.disc)))}</span>
            </div>
            {kind === "sale" && c.stock !== null && c.qty > c.stock && <p className="text-[12px] font-semibold text-amber-700">{T(`Stock shows only ${c.stock}. The bill will still save.`, `स्टॉक में सिर्फ़ ${c.stock} दिख रहे हैं। बिल फिर भी बन जाएगा।`)}</p>}
            {kind === "sale" && c.batch && (() => {
              const got = batches[c.itemId]; if (got === undefined || got === null) return <p className="text-[12px] text-muted">Batch…</p>;
              if (!got.list.length) return null;
              const order = fefoOrder(got.list, got.today), first = order[0], picked = got.list.find((b) => b.id === c.batchId);
              const label = (b: BatchRow) => `${b.batch_no || T("(no number)", "(बिना नंबर)")}${b.expiry_date ? ` · ${expiryWord(b.expiry_date)}` : ""} · ${b.qty} ${T("pcs", "पीस")}`;
              return <div className="space-y-0.5 text-[12px] text-muted">
                <label className="flex flex-wrap items-center gap-1">Batch<FieldTip lang={lang} en="Auto = the batch that expires first goes out first. Pick a batch yourself if the customer wants another one." hi="Auto = जो batch पहले expire होगा वो पहले जाता है। ग्राहक दूसरा चाहे तो ख़ुद चुनें।" />
                  <select className={`${small} min-w-0 flex-1`} value={c.batchId ?? ""} onChange={(e) => change(c.key, { batchId: e.target.value })}>
                    <option value="">{T("Auto (first expiry first)", "Auto (पहले expiry वाला पहले)")}{first ? ` — ${first.batch_no || ""}${first.expiry_date ? ` ${expiryWord(first.expiry_date)}` : ""}` : ""}</option>
                    {got.list.map((b) => <option key={b.id} value={b.id}>{label(b)}{(fefoOrder([b], got.today).length === 0 && b.qty > 0) ? ` — ${T("expired", "expired")}` : ""}</option>)}
                  </select></label>
                {picked && c.qty > picked.qty && <p className="font-semibold text-amber-700">{T(`This batch has only ${picked.qty}. The rest goes out without a batch.`, `इस batch में सिर्फ़ ${picked.qty} हैं। बाकी बिना batch के जाएँगे।`)}</p>}
                {picked && picked.expiry_date && fefoOrder([picked], got.today).length === 0 && <p className="font-semibold text-danger">{T("This batch has expired.", "इस batch की expiry निकल चुकी है।")}</p>}
              </div>;
            })()}
            <button type="button" aria-label="Remove" onClick={() => setCart((x) => x.filter((y) => y.key !== c.key))} className="absolute right-1 top-1 grid h-10 w-10 place-items-center text-muted"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
        {again && cart.length > 0 && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">{T("The old bill is cancelled. Correct this one and save it: it gets the next bill number.", "पुराना बिल रद्द हो गया। इसे ठीक करके save करें: इसे अगला बिल नंबर मिलेगा।")}</p>}
        {custom.open ? (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface p-2.5">
            <input autoFocus className={`${small} min-w-0 flex-1`} value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder={T("Name (e.g. glass fitting)", "नाम (जैसे glass लगाई)")} />
            <input className={`${small} w-24`} inputMode="decimal" value={custom.price} onChange={(e) => setCustom({ ...custom, price: e.target.value })} placeholder="₹" />
            {setup?.gstOn && <select aria-label="GST %" className={small} value={custom.gst} onChange={(e) => setCustom({ ...custom, gst: e.target.value })}>{["0", "5", "12", "18", "28"].map((r) => <option key={r} value={r}>GST {r}%</option>)}</select>}
            <button type="button" disabled={!custom.name.trim() || !paiseOf(custom.price)} onClick={() => { setCart((c) => [...c, { key: `l${++seq}`, itemId: "", name: custom.name.trim(), qty: 1, price: custom.price, disc: "", imei: "", serial: false, gstBp: Number(custom.gst) * 100, stock: null }]); setCustom({ open: false, name: "", price: "", gst: custom.gst }); }} className="inline-flex min-h-10 items-center justify-center rounded-lg grad-brand px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50">{T("Add", "जोड़ें")}</button>
          </div>
        ) : <p className="text-sm font-semibold text-brand-ink"><button type="button" onClick={() => setCustom({ ...custom, open: true })}>+ {T("Custom line (not in items)", "Custom line (items में नहीं)")}</button><FieldTip lang={lang} en="For something you sell or do once and have not added to Items — like a fitting charge. It does not change stock." hi="जो चीज़ या काम एक बार का है और Items में नहीं जोड़ा — जैसे fitting charge। इससे स्टॉक नहीं बदलता।" /></p>}
      </section>

      {cart.length > 0 && (
        <>
          {/* The order of the counter (final review D2): what is sold, how it is paid, the total, who the customer is. What a bill needs only
              now and then stands under "More"; it opens by itself when one of its boxes is filled (a held bill, a bill made again). */}
          {kind === "sale" && (ex.open ? (
            <section className="space-y-2 rounded-2xl border border-border bg-surface p-3">
              <p className="flex items-center justify-between text-[12px] font-semibold text-muted"><span>{T("Old phone taken in exchange", "Exchange में लिया पुराना फ़ोन")}<FieldTip lang={lang} en="Its value comes off what the customer pays. The old phone goes into your stock as 'Used <model>' at this value — sell it later like any phone." hi="इसकी क़ीमत ग्राहक के देने वाले पैसों से घटती है। पुराना फ़ोन इसी क़ीमत पर 'Used <model>' नाम से आपके स्टॉक में आ जाता है — बाद में किसी भी फ़ोन की तरह बेचें।" /></span><button type="button" onClick={() => setEx({ open: false, model: "", imei: "", value: "" })} className="text-xs font-semibold text-muted">{T("Remove", "हटाएँ")}</button></p>
              <div className="flex flex-wrap gap-2">
                <input className={`${small} min-w-0 flex-1`} value={ex.model} onChange={(e) => setEx({ ...ex, model: e.target.value })} placeholder={T("Model (e.g. Redmi 9 blue)", "Model (जैसे Redmi 9 blue)")} />
                <input className={`${small} w-40 font-mono`} inputMode="numeric" value={ex.imei} onChange={(e) => setEx({ ...ex, imei: e.target.value })} placeholder="IMEI" />
                <input className={`${small} w-28`} inputMode="decimal" value={ex.value} onChange={(e) => setEx({ ...ex, value: e.target.value })} placeholder={T("Value ₹", "क़ीमत ₹")} />
              </div>
            </section>
          ) : g ? null : <button type="button" onClick={() => setEx({ ...ex, open: true })} className="text-sm font-semibold text-brand-ink">+ {T("Old phone in exchange", "पुराना फ़ोन exchange में")}</button>)}

          {kind === "sale" && (
            <section className="space-y-2 rounded-2xl border border-border bg-surface p-3">
              <p className="text-[12px] font-semibold text-muted">{T("Payment", "पेमेंट")}<FieldTip lang={lang} en="Cash, UPI or Card = the full bill is paid that way. Part / udhaar = type what came now; the rest shows as udhaar." hi="Cash, UPI या Card = पूरा बिल उसी से चुका। कुछ / उधार = अभी जो मिला वो लिखें; बाकी उधार में दिखेगा।" /></p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setMode("cash")} className={chip(mode === "cash")}>Cash</button>
                <button type="button" onClick={() => setMode("upi")} className={chip(mode === "upi")}>UPI</button>
                <button type="button" onClick={() => setMode("card")} className={chip(mode === "card")}>Card</button>
                <button type="button" onClick={() => setMode("emi")} className={chip(mode === "emi")}>EMI</button>
                <button type="button" onClick={() => setMode("part")} className={chip(mode === "part")}>{T("Two ways / udhaar", "दो तरीक़े / उधार")}</button>
              </div>
              {mode === "emi" && <label className="flex flex-wrap items-center gap-2 text-sm">{T("Finance company", "Finance कंपनी")}<FieldTip lang={lang} en="The whole bill is paid by the finance company (Bajaj, HDB, TVS…). It shows as EMI in your day's money, apart from cash and UPI. A down payment in cash? Use Part / udhaar and take the rest when the finance money comes." hi="पूरा बिल finance कंपनी (Bajaj, HDB, TVS…) से चुकता है। दिन के पैसों में ये EMI में अलग दिखता है, cash और UPI से अलग। Down payment cash में हो? कुछ / उधार चुनें और finance का पैसा आने पर बाकी लें।" /><input className={`${small} w-40`} value={emi} onChange={(e) => setEmi(e.target.value)} placeholder="Bajaj Finserv" /></label>}
              {mode === "part" && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span>{T("Received now ₹", "अभी मिला ₹")}</span>
                  <input aria-label="Received now" className={`${small} w-28`} inputMode="decimal" value={part.amount} onChange={(e) => setPart({ ...part, amount: e.target.value })} placeholder="0" />
                  <select aria-label="Received by" className={small} value={part.mode} onChange={(e) => setPart({ ...part, mode: e.target.value as Payment["mode"] })}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option></select>
                  {part.two
                    ? <><span>+ ₹</span><input aria-label="Received the second way" className={`${small} w-28`} inputMode="decimal" value={part.amount2} onChange={(e) => setPart({ ...part, amount2: e.target.value })} placeholder="0" /><select aria-label="Second way" className={small} value={part.mode2} onChange={(e) => setPart({ ...part, mode2: e.target.value as Payment["mode"] })}><option value="upi">UPI</option><option value="cash">Cash</option><option value="card">Card</option></select><button type="button" onClick={() => setPart({ ...part, amount2: String(Math.max(0, totals.total - (ex.open ? paiseOf(ex.value) : 0) - ptsPaise - paiseOf(part.amount)) / 100) })} className="text-xs font-semibold text-brand-ink">{T("the rest", "बाकी सब")}</button></>
                    : <button type="button" onClick={() => setPart({ ...part, two: true })} className="text-xs font-semibold text-brand-ink">+ {T("a second way (e.g. the rest by UPI)", "दूसरा तरीक़ा (जैसे बाकी UPI से)")}</button>}
                  {(() => { const left = Math.max(0, totals.total - (ex.open ? paiseOf(ex.value) : 0) - ptsPaise - paiseOf(part.amount) - (part.two ? paiseOf(part.amount2) : 0)); return left > 0 ? <span className="font-semibold text-danger">{T("Udhaar", "उधार")}: {inr(left)}</span> : <span className="font-semibold text-good">✓ {T("Fully paid", "पूरा चुकता")}</span>; })()}
                </div>
              )}
              {validUpi(setup.upi) && (mode === "upi" || (mode === "part" && ((part.mode === "upi" && paiseOf(part.amount) > 0) || (part.two && part.mode2 === "upi" && paiseOf(part.amount2) > 0)))) && (
                <div className="rounded-xl border border-border bg-white p-2 text-black"><UpiQr upi={setup.upi} name={setup.shopName} paise={mode === "upi" ? Math.max(0, totals.total - (ex.open ? paiseOf(ex.value) : 0) - ptsPaise) : (part.mode === "upi" ? paiseOf(part.amount) : 0) + (part.two && part.mode2 === "upi" ? paiseOf(part.amount2) : 0)} size={150} /></div>
              )}
              {mode === "upi" && !validUpi(setup.upi) && <p className="text-[12px] text-muted">{T("Add your UPI ID in Settings to show a QR for the exact amount here.", "यहाँ सही रक़म का QR दिखाने के लिए Settings में अपनी UPI ID डालें।")}</p>}
            </section>
          )}

          <section className="space-y-2 rounded-2xl border-2 border-brand/40 bg-surface p-3">
            {combo.off > 0 && <p className="flex justify-between text-sm font-semibold text-good"><span>🎁 {T("Combo offer", "Combo offer")}: {combo.names.join(", ")}</span><span>− {inr(combo.off)}</span></p>}
            {(totals.lineDiscount + totals.billDiscount > 0) && <p className="flex justify-between text-sm text-muted"><span>{T("Discount", "छूट")}{combo.off > 0 ? ` (${T("with combo", "combo मिलाकर")})` : ""}</span><span>− {inr(totals.lineDiscount + totals.billDiscount)}</span></p>}
            {setup.gstOn && <p className="flex justify-between text-[12px] text-muted"><span>{T("GST inside the price", "दाम में शामिल GST")}{totals.igst > 0 ? " (IGST)" : ""}</span><span>{inr(totals.gst, true)}</span></p>}
            <label className="block text-[12px] font-semibold text-muted">{T("Discount on the bill ₹", "पूरे बिल पर छूट ₹")}<FieldTip lang={lang} en="A round-off or bargain on the whole bill. Staff can give up to the limit set in Settings." hi="पूरे बिल पर मोल-भाव या round-off की छूट। Staff Settings में तय limit तक ही दे सकता है।" /><span className="mt-1 flex gap-1.5"><input className={`${inp} min-w-0 flex-1`} inputMode="decimal" value={disc.replace("%", "")} onChange={(e) => setDisc(e.target.value.replace("%", "") + (disc.endsWith("%") ? "%" : ""))} /><button type="button" aria-label={T("Rupees or percent", "रुपये या प्रतिशत")} onClick={() => setDisc(disc.endsWith("%") ? disc.replace("%", "") : `${disc}%`)} className="shrink-0 rounded-xl border border-border bg-surface px-3 text-sm font-bold">{disc.endsWith("%") ? "%" : "₹"}</button></span>{disc.endsWith("%") && discPaise > 0 && <span className="mt-0.5 block text-[11px] font-normal">= {inr(discPaise)}</span>}</label>
            <p className="flex items-baseline justify-between"><span className="text-sm font-semibold">{T("Total", "कुल")} · {cart.some((c) => c.unit) ? `${cart.length} ${T(cart.length === 1 ? "item" : "items", "item")}` : `${totals.qty} ${T("pcs", "पीस")}`}</span><span className="text-2xl font-bold tabular-nums">{inr(totals.total)}</span></p>
            {kind === "sale" && ((ex.open && paiseOf(ex.value) > 0) || pts > 0) && <p className="flex justify-between text-sm"><span>{ex.open && paiseOf(ex.value) > 0 ? `${T("Old phone", "पुराना फ़ोन")} − ${inr(paiseOf(ex.value))} ` : ""}{pts > 0 ? `· Points − ${inr(ptsPaise)}` : ""}</span><span className="font-bold">{T("Customer pays", "ग्राहक देगा")} {inr(Math.max(0, totals.total - (ex.open ? paiseOf(ex.value) : 0) - ptsPaise))}</span></p>}
          </section>

          <section className="grid gap-2 rounded-2xl border border-border bg-surface p-3 sm:grid-cols-2">
            <label className="text-[12px] font-semibold text-muted">{T("Customer name", "ग्राहक का नाम")} <span className="font-normal">(optional)</span><input className={`${inp} mt-1`} value={cust.name} onChange={(e) => setCust({ ...cust, name: e.target.value })} /></label>
            <label className="text-[12px] font-semibold text-muted">{T("Mobile", "मोबाइल")}<FieldTip lang={lang} en="Needed for udhaar and to send the bill on WhatsApp. The customer is also saved in your Customers list." hi="उधार और WhatsApp पर बिल भेजने के लिए ज़रूरी। ग्राहक आपकी Customers list में भी जुड़ जाता है।" /><input ref={phoneBox} className={`${inp} mt-1`} inputMode="numeric" value={cust.phone} onChange={(e) => setCust({ ...cust, phone: e.target.value })} placeholder="10 digits" /></label>
            {known && overLimit(setup.creditLimit, known.due.paise) && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-[13px] font-bold text-red-800 sm:col-span-2">⚠ {T(`This customer already owes ${inr(known.due.paise)} — over your udhaar limit of ${inr(setup.creditLimit)}. Take payment before giving more on udhaar.`, `इस ग्राहक पर पहले से ${inr(known.due.paise)} उधार है — आपकी उधार की सीमा ${inr(setup.creditLimit)} से ज़्यादा। और उधार देने से पहले पैसा ले लें।`)}</p>}
            {known && (known.due.paise > 0 || known.points) && (
              <div className="space-y-1.5 rounded-xl bg-bg px-3 py-2 text-[13px] sm:col-span-2">
                {known.due.paise > 0 && <p className="font-semibold text-danger">{T(`Old udhaar: ${inr(known.due.paise)} on ${known.due.count} bill(s)`, `पुराना उधार: ${inr(known.due.paise)} (${known.due.count} बिल)`)}</p>}
                {known.points && kind === "sale" && <div className="flex flex-wrap items-center gap-2"><span>⭐ {T("Points", "Points")}: <b>{known.points.balance}</b> <span className="text-muted">({T("worth", "क़ीमत")} {inr(known.points.balance * known.points.worth)})</span></span>
                  {known.points.balance >= known.points.min && known.points.balance > 0 ? <>
                    <input className="w-20 rounded-lg border border-border bg-surface px-2 py-1 text-sm" inputMode="numeric" value={usePts} onChange={(e) => { setPtsAuto(false); setUsePts(e.target.value); }} placeholder="0" />
                    <button type="button" onClick={() => { setPtsAuto(false); setUsePts(String(Math.min(known.points!.balance, Math.floor(totals.total / known.points!.worth)))); }} className="text-xs font-semibold text-brand-ink">{T("Use all", "सारे लगाएँ")}</button>
                    {pts > 0 && <span className="font-semibold text-good">− {inr(ptsPaise)}</span>}</>
                    : <span className="text-[12px] text-muted">{T(`Can be used from ${known.points.min} points.`, `${known.points.min} points होने पर इस्तेमाल होंगे।`)}</span>}</div>}
              </div>
            )}
          </section>

          <button type="button" data-fold="bill-more" aria-expanded={moreShown} aria-controls="bill-more" onClick={() => setMoreOpen(!moreShown)} className="flex min-h-11 w-full items-center gap-2 rounded-2xl border border-border bg-surface px-3 py-2 text-left text-sm"><span className="min-w-0 flex-1"><span className="block font-semibold">{T("More", "और जानकारी")}{!moreShown && hasMore ? ` · ${T("filled", "भरा है")}` : ""}</span><span className="block truncate text-[12px] text-muted">{[T("Customer's GSTIN", "ग्राहक का GSTIN"), ...(setup.gstOn ? [T("state", "राज्य")] : []), T("bill date", "बिल की तारीख़"), ...(kind === "sale" ? [T("udhaar by", "उधार कब तक")] : []), T("note", "नोट")].join(", ")}</span></span><ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${moreShown ? "rotate-180" : ""}`} aria-hidden /></button>
          {moreShown && <section id="bill-more" onFocusCapture={() => setMoreOpen(true)} className="grid gap-2 rounded-2xl border border-border bg-surface p-3 sm:grid-cols-2">
            <label className="text-[12px] font-semibold text-muted">{T("Customer's GSTIN", "ग्राहक का GSTIN")} <span className="font-normal">({T("only for a business buyer", "सिर्फ़ कारोबारी ग्राहक के लिए")})</span><input className={`${inp} font-mono uppercase`} maxLength={15} value={more.gstin} onChange={(e) => { const v = e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""); setMore({ ...more, gstin: v, state: stateAfterGstin(more, v) }); }} />
              {more.gstin.length === 15 && gstinLooksWrong(more.gstin) && <span role="alert" className="mt-1 block text-danger">{T("A letter or digit in this GSTIN looks wrong. Check it.", "इस GSTIN का कोई अक्षर या अंक ग़लत लगता है। जाँच लें।")}</span>}</label>
            {setup.gstOn && <label className="text-[12px] font-semibold text-muted">{T("State", "राज्य")} <span className="font-normal">({T("if the goods go to another state", "माल दूसरे राज्य में जाए तो")})</span><FieldTip lang={lang} en="Another state than yours means IGST in place of CGST and SGST. A GSTIN fills it by itself. For a room, a meal, a salon, a gym or a treatment choose your own state." hi="आपसे अलग राज्य हो तो CGST-SGST की जगह IGST लगता है। GSTIN लिखने पर अपने-आप भर जाता है। कमरा, खाना, salon, gym या इलाज के बिल में अपना राज्य चुनें।" /><select className={inp} value={toState} onChange={(e) => setMore({ ...more, state: e.target.value })}><option value="">—</option>{Object.entries(STATES).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>}
            <label className="text-[12px] font-semibold text-muted">{T("Bill date", "बिल की तारीख़")} <span className="font-normal">({T("empty = today", "खाली = आज")})</span><FieldTip lang={lang} en="For a bill of an earlier day, like yesterday's paper bill. Up to 60 days back. The bill number is still the next one, and the money is counted on that day." hi="पहले के दिन के बिल के लिए, जैसे कल का काग़ज़ वाला बिल। 60 दिन पीछे तक। बिल नंबर फिर भी अगला ही आएगा, और पैसा उसी दिन में गिना जाएगा।" /><input type="date" className={inp} value={more.day} onChange={(e) => setMore({ ...more, day: e.target.value })} /></label>
            {kind === "sale" && <label className="text-[12px] font-semibold text-muted">{T("Udhaar to be paid by", "उधार कब तक देना है")} <span className="font-normal">(optional)</span><input type="date" className={inp} value={more.due} onChange={(e) => setMore({ ...more, due: e.target.value })} /></label>}
            <label className="text-[12px] font-semibold text-muted">{T("Note on the bill", "बिल पर नोट")} <span className="font-normal">(optional)</span><input className={`${inp} mt-1`} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          </section>}

          <section className="space-y-2 rounded-2xl border-2 border-brand/40 bg-surface p-3">
            {note && <p className="text-sm font-semibold text-danger">{note}</p>}
            <p className="text-[12px] text-muted">{T("Save or Save & WhatsApp?", "Save या Save & WhatsApp?")}<FieldTip lang={lang} en="Save = the bill is made; print it on the next screen. Save & WhatsApp = it is also sent to the customer's mobile (type the mobile above). The stock reduces either way." hi="Save = बिल बन जाता है; अगली screen पर print करें। Save & WhatsApp = साथ में ग्राहक के मोबाइल पर भी जाता है (ऊपर मोबाइल लिखें)। दोनों में स्टॉक घटता है।" /></p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={!!busy} onClick={() => void save(false)} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-3 text-sm font-bold disabled:opacity-50">{busy === "save" && <LoaderCircle className="h-4 w-4 animate-spin" />} Save</button>
              <button type="button" disabled={!!busy} onClick={() => void save(true)} className="inline-flex items-center justify-center gap-1.5 rounded-xl grad-brand px-3 py-3 text-sm font-bold text-white disabled:opacity-50">{busy === "send" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />} Save &amp; WhatsApp</button>
            </div>
          </section>
        </>
      )}
      {note && cart.length === 0 && <p className="text-sm font-semibold text-danger">{note}</p>}
    </div>
  );
}

export default function NewBillPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><NewBill /></Suspense>;
}
