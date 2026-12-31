"use client";
// Items and stock: everything the shop sells, with price, the phones an accessory fits, and how many are left. A counted item
// (covers, glasses, parts) has a number; a phone is kept one IMEI at a time. An item that "tracks batch and expiry" keeps its
// pieces in batches (number, mfg, expiry); the Expiry view on top lists what expires in 30/60/90 days and what has expired.
import { noLoad, noNet } from "@/lib/say";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronDown, Hourglass, LoaderCircle, Pencil, Plus, Search, X } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { useWorkspace } from "@/components/orders/orders-common";
import { FieldTip } from "@/components/field-tip";
import { inr, paiseOf } from "@/lib/jewellery";
import { ITEM_UNITS, STOCK_REASONS, stockReasonWord, isLoose, qtyText, CATEGORIES, ITEM_KINDS, expiryWord, itemMatches, itemsFromCsv, itemTitle, storeName, type BatchRow, type ExpiryBuckets, type ItemKind, type ItemRow, type MsSetup, type UnitRow } from "@/lib/mobile";
import type { MsAccess } from "@/lib/mobile-types";
import { MsHelp } from "@/components/mobile/page-help";
import { foldOpen, itemMoreAuto, itemMoreFilled } from "@/lib/shop-easy";

type Item = ItemRow & { stock: number; places?: Record<string, number> };
/** With branches: the place this phone works at (picked on the bill screen; "" = main shop). */
const here = () => { try { return localStorage.getItem("shubhora.ms-store") ?? ""; } catch { return ""; } };
type Loaded = { items: Item[]; setup: MsSetup; access: MsAccess; error?: string };
type Form = { id: string; kind: ItemKind; category: string; name: string; brand: string; model: string; variant: string; price: string; mrp: string; cost: string; barcode: string; low: string; fits: string; warranty: string; gst: string; hsn: string; qty: string; serial: boolean; active: boolean; trackBatch: boolean; unit: string; price2: string };
const BLANK: Form = { id: "", kind: "accessory", category: "cover", name: "", brand: "", model: "", variant: "", price: "", mrp: "", cost: "", barcode: "", low: "", fits: "", warranty: "", gst: "18", hsn: "", qty: "", serial: false, active: true, trackBatch: false, unit: "", price2: "" };
const rs = (p: number) => (p ? String(p / 100) : "");
type ExpiryList = ExpiryBuckets<BatchRow & { item: string }> & { ready: boolean; today: string };
type BatchForm = { batch_no: string; mfg_date: string; expiry_date: string; qty: string; cost: string; mrp: string };
const BLANK_BATCH: BatchForm = { batch_no: "", mfg_date: "", expiry_date: "", qty: "", cost: "", mrp: "" };
/** The view asked for in the address (Home's expiry line opens /items?view=expiry). */
const startView = (): "all" | "low" | "expiry" => { try { return new URLSearchParams(window.location.search).get("view") === "expiry" ? "expiry" : "all"; } catch { return "all"; } };

export default function ItemsPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const g = useGeneral();
  const ws = useWorkspace();
  const asQ = ws.q ? `?${ws.q}` : "";
  const [d, setD] = useState<Loaded | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"all" | "low" | "expiry">(startView);
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [units, setUnits] = useState<UnitRow[] | null>(null);
  const [imeis, setImeis] = useState("");
  const [count, setCount] = useState("");
  const [why, setWhy] = useState("count");
  const [log, setLog] = useState<{ qty_was: number; qty_now: number; reason: string; by_name: string; created_at: string }[]>([]);
  const [batches, setBatches] = useState<{ ready: boolean; today: string; batches: BatchRow[] } | null>(null);
  const [bf, setBf] = useState<BatchForm>(BLANK_BATCH);
  const [exp, setExp] = useState<ExpiryList | null>(null);
  const [outQty, setOutQty] = useState<Record<string, string>>({});
  // "More" of the item form and "Bring in items" of the list: what the person chose (null = not touched). Only while the page is open.
  const [moreOpen, setMoreOpen] = useState<boolean | null>(null);
  const [bring, setBring] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<Loaded>(`/api/mobile/items?all=1${ws.q ? `&${ws.q}` : ""}`, { fresh: true });
      if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
      setErr(""); setD(r.data);
    } catch { setErr(noNet()); }
  }, [ws.q]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(); })(); }, [router, load]);
  const loadExpiry = useCallback(async () => {
    const r = await api<ExpiryList>(`/api/mobile/items?expiry=1${ws.q ? `&${ws.q}` : ""}`, { fresh: true }).catch(() => null);
    setExp(r?.ok ? r.data : { ready: false, today: "", expired: [], d30: [], d60: [], d90: [] });
  }, [ws.q]);
  useEffect(() => { if (only === "expiry" && !exp) void loadExpiry(); }, [only, exp, loadExpiry]);

  const shown = useMemo(() => (d?.items ?? []).filter((i) => itemMatches(i, q) && (only === "all" || (i.active && i.kind !== "service" && (i.low_qty > 0 ? i.stock <= i.low_qty : i.stock <= 0)))), [d, q, only]);

  async function loadUnits(id: string) {
    setUnits(null);
    const r = await api<{ units?: UnitRow[] }>(`/api/mobile/items?units=${id}${ws.q ? `&${ws.q}` : ""}`, { fresh: true }).catch(() => null);
    setUnits(r?.ok ? r.data.units ?? [] : []);
  }
  async function loadBatches(id: string) {
    setBatches(null);
    const r = await api<{ ready: boolean; today: string; batches: BatchRow[] }>(`/api/mobile/items?batches=${id}${ws.q ? `&${ws.q}` : ""}`, { fresh: true }).catch(() => null);
    setBatches(r?.ok ? r.data : { ready: false, today: "", batches: [] });
  }
  function edit(i: Item) {
    setNote(""); setMoreOpen(null); setImeis(""); setCount(String(i.places ? i.places[here()] ?? 0 : i.stock)); setBf(BLANK_BATCH); setBatches(null);
    setF({ id: i.id, kind: i.kind, category: i.category, name: i.name, brand: i.brand, model: i.model, variant: i.variant, price: rs(i.price_paise), mrp: rs(i.mrp_paise), cost: rs(i.cost_paise), barcode: i.barcode, low: i.low_qty ? String(i.low_qty) : "", fits: (i.fits ?? []).join(", "), warranty: i.warranty_months ? String(i.warranty_months) : "", gst: String(i.gst_bp / 100), hsn: i.hsn, qty: "", serial: i.serial, active: i.active, trackBatch: i.track_batch === true, unit: i.unit ?? "", price2: i.price2_paise ? rs(i.price2_paise) : "" });
    if (i.serial) void loadUnits(i.id);
    if (i.track_batch) void loadBatches(i.id);
    setLog([]); setWhy("count");
    if (!i.serial && i.kind !== "service") void api<{ log?: typeof log }>("/api/mobile/items", { method: "POST", json: { as: ws.as || undefined, action: "log", id: i.id } }).then((r) => { if (r.ok) setLog(r.data.log ?? []); }).catch(() => undefined);
  }
  async function post(json: Record<string, unknown>) {
    setBusy(true); setNote("");
    try {
      const r = await api<{ item?: Item; added?: number; already?: string[]; error?: string }>("/api/mobile/items", { method: "POST", json: { as: ws.as || undefined, ...json } });
      setBusy(false);
      if (!r.ok) { setNote(r.data?.error || T("Could not save.", "Save नहीं हुआ।")); return null; }
      return r.data;
    } catch { setBusy(false); setNote(T("No internet.", "इंटरनेट नहीं है।")); return null; }
  }
  /** An item typed by mistake goes; one that is on a bill or a purchase stays (the server says so). */
  async function removeItem() {
    if (!f?.id) return;
    if (!(await confirmSheet({ title: T("Delete this item?", "यह item हटाएँ?"), body: T("Only an item that was never sold or bought can be deleted. It cannot be brought back.", "सिर्फ़ वही item हटता है जो कभी बिका या ख़रीदा नहीं गया। यह वापस नहीं आएगा।"), ok: T("Delete", "हटाएँ"), hi }))) return;
    setBusy(true); setNote("");
    try {
      const r = await api<{ ok?: boolean; error?: string; hi?: string }>(`/api/mobile/items?id=${f.id}${ws.q ? `&${ws.q}` : ""}`, { method: "DELETE" });
      setBusy(false);
      if (!r.ok) { setNote((hi && r.data?.hi) || r.data?.error || T("Could not delete.", "हट नहीं पाया।")); return; }
      setF(null); void load();
    } catch { setBusy(false); setNote(T("No internet.", "इंटरनेट नहीं है।")); }
  }
  async function save() {
    if (!f) return;
    if (!f.name.trim()) { setNote(T("Type the item's name.", "item का नाम लिखें।")); return; }
    if (f.kind !== "service" && !paiseOf(f.price)) { setNote(T("Type the selling price.", "बेचने का दाम लिखें।")); return; }
    const r = await post({ id: f.id || undefined, kind: f.kind, category: g ? "other" : f.category, name: f.name, brand: f.brand, model: f.model, variant: f.variant, price_paise: paiseOf(f.price), price2_paise: paiseOf(f.price2), mrp_paise: paiseOf(f.mrp), cost_paise: paiseOf(f.cost), barcode: f.barcode, low_qty: Number(f.low) || 0, fits: f.fits, warranty_months: Number(f.warranty) || 0, gst_bp: Math.round((Number(f.gst) || 0) * 100), hsn: f.hsn, serial: f.kind === "phone", qty: Number(f.qty) || 0, active: f.active, unit: f.kind !== "service" && f.kind !== "phone" ? f.unit : "", track_batch: f.kind !== "service" && f.kind !== "phone" && f.trackBatch });
    if (r) { setF(null); void load(); }
  }
  /** A CSV of items: from the button above, or a file opened with the installed app on a computer (manifest file_handlers → launchQueue). */
  async function importCsv(file: File) {
    const got = itemsFromCsv(await file.text()); if (got.error) { setNote(got.error); return; }
    const r = await post({ action: "import_csv", rows: got.items }) as { added?: number; found?: number } | null;
    if (r) { setNote(r.added ? T(`${r.added} of ${r.found} items brought in. Check their stock and GST.`, `${r.found} में से ${r.added} item आ गए। इनका stock और GST जाँच लें।`) : T("Every item of this file is already here.", "इस file का हर item पहले से यहाँ है।")); if (r.added) void load(); }
  }
  const importRef = useRef(importCsv);
  useEffect(() => { importRef.current = importCsv; });
  useEffect(() => {
    // "Shubhora on the PC": a .csv dropped on the app's icon, or opened with Shubhora, lands here (window.launchQueue, Chrome / Edge only).
    type LaunchQueue = { setConsumer: (f: (p: { files?: { getFile: () => Promise<File> }[] }) => void) => void };
    const lq = (window as Window & { launchQueue?: LaunchQueue }).launchQueue;
    if (!lq || !d) return;
    lq.setConsumer((params) => { void (async () => { for (const h of params.files ?? []) { try { const f = await h.getFile(); if (/\.csv$/i.test(f.name) || /csv|text\/plain/.test(f.type)) await importRef.current(f); } catch { /* a file that would not open */ } } })(); });
  }, [d]);

  if (err) return <ErrNote err={err} />;
  if (!d) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const can = (r: string) => d.access.owner || d.access.rights.includes(r as never);
  const inp = "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";
  const lab = "block text-[12px] font-semibold text-muted";
  const tip = (en: string, h: string) => <FieldTip lang={lang} en={en} hi={h} />;

  if (f) {
    const cats = CATEGORIES.filter((c) => c.kind === f.kind || c.key === "other");
    const moreFilled = itemMoreFilled(f), moreShown = foldOpen(moreOpen, itemMoreAuto(f));
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between"><h1 className="text-lg font-bold">{f.id ? T("Change item", "item बदलें") : T("Add item", "item जोड़ें")}</h1><button type="button" aria-label="Close" onClick={() => setF(null)} className="grid h-10 w-10 shrink-0 place-items-center text-muted"><X className="h-5 w-5" /></button></div>
        <section className="grid gap-3 rounded-2xl border border-border bg-surface p-3 sm:grid-cols-2">
          {!f.id && <div className="sm:col-span-2"><span className={lab}>{T("What is it?", "ये क्या है?")}{g ? tip("Product = a thing you keep in stock, counted by number. Service = a charge for work; it has no stock.", "सामान = जो स्टॉक में रखते हैं, गिनती से। Service = काम का charge; इसका स्टॉक नहीं होता।") : tip("Accessory / part = counted by number. Phone = each piece has its own IMEI. Service = a charge, no stock.", "Accessory / part = गिनती से। फ़ोन = हर पीस का अपना IMEI। Service = सिर्फ़ charge, स्टॉक नहीं।")}</span>
            <div className="mt-1 flex flex-wrap gap-2">{ITEM_KINDS.filter((k) => !g || k.key === "accessory" || k.key === "service").map((k) => <button key={k.key} type="button" onClick={() => setF({ ...f, kind: k.key, category: CATEGORIES.find((c) => c.kind === k.key)?.key ?? "other" })} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${f.kind === k.key ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}>{g && k.key === "accessory" ? T("Product (kept in stock)", "सामान (स्टॉक में रखते हैं)") : g ? T("Service (a charge for work)", "Service (काम का charge)") : hi ? k.hi : k.en}</button>)}</div></div>}
          <label className={lab}>{T("Name", "नाम")}{tip("As you call it at the counter, e.g. 'Back cover silicone' or 'Redmi 13 5G'.", "जैसा आप counter पर बोलते हैं, जैसे 'Back cover silicone' या 'Redmi 13 5G'।")}<input className={inp} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className={lab}>{T("Selling price ₹", "बेचने का दाम ₹")}{tip("What the customer pays for one. You can still change it on the bill.", "एक पीस का ग्राहक से लेने वाला दाम। बिल पर बदल भी सकते हैं।")}<input className={inp} inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
          {!f.id && f.kind !== "service" && f.kind !== "phone" && <label className={lab}>{T("How many do you have now?", "अभी कितने हैं?")}{tip("Opening stock. Count once and type it. Later, new stock is added from Purchase.", "शुरुआती स्टॉक। एक बार गिनकर लिखें। बाद में नया माल ख़रीद से चढ़ेगा।")}<input className={inp} inputMode={isLoose(f.unit) ? "decimal" : "numeric"} value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></label>}
          {f.kind !== "service" && f.kind !== "phone" && <label className={lab}>{T("Sold by", "किसमें बिकता है")}{tip("Pieces for most things. Pick kg, metre or litre for what you sell loose: then the bill takes 1.5 or 0.25, and the price is of one kg, metre or litre.", "ज़्यादातर चीज़ों के लिए पीस। जो खुला बिकता है उसके लिए किलो, मीटर या लीटर चुनें: तब बिल में 1.5 या 0.25 लिख सकते हैं, और दाम एक किलो, मीटर या लीटर का होता है।")}<select className={inp} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value, ...(isLoose(e.target.value) ? { trackBatch: false } : {}) })}><option value="">{T("Pieces", "पीस")}</option>{ITEM_UNITS.map(([k, en, h]) => <option key={k} value={k}>{hi ? h : en}</option>)}</select></label>}
        </section>
        {/* Four boxes first (final review D3); what a shop fills once in a while is under "More". It opens by itself for a phone (brand and variant
            make the model) and for an item that already has one of these filled. A box that has the focus keeps it open. */}
        <button type="button" data-fold="item-more" aria-expanded={moreShown} aria-controls="item-more" onClick={() => setMoreOpen(!moreShown)} className="flex min-h-11 w-full items-center gap-2 rounded-2xl border border-border bg-surface px-3 py-2 text-left text-sm"><span className="min-w-0 flex-1"><span className="block font-semibold">{T("More", "और जानकारी")}{!moreShown && moreFilled ? ` · ${T("filled", "भरा है")}` : ""}</span><span className="block truncate text-[12px] text-muted">{f.kind === "service" ? T("Brand, GST", "Brand, GST") : T("Brand, colour, wholesale price, cost, low stock, barcode, warranty, MRP, GST", "Brand, रंग, थोक का दाम, लागत, कम स्टॉक, barcode, वारंटी, MRP, GST")}</span></span><ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${moreShown ? "rotate-180" : ""}`} aria-hidden /></button>
        {moreShown && <section id="item-more" onFocusCapture={() => setMoreOpen(true)} className="grid gap-3 rounded-2xl border border-border bg-surface p-3 sm:grid-cols-2">
          {f.kind !== "service" && !g && <label className={lab}>Category{tip("Pick the closest one. It sets the HSN code for GST bills and groups your items.", "सबसे मिलता-जुलता चुनें। इससे GST बिल का HSN code तय होता है और items group होते हैं।")}<select className={inp} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value, hsn: "" })}>{cats.map((c) => <option key={c.key} value={c.key}>{hi ? c.hi : c.en}</option>)}</select></label>}
          <label className={lab}>Brand <span className="font-normal">(optional)</span>{tip("The company, like Samsung or boAt. It helps the search.", "कंपनी, जैसे Samsung या boAt। खोजने में मदद करता है।")}<input className={inp} value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} /></label>
          <label className={lab}>{T("Variant / colour", "Variant / रंग")} <span className="font-normal">(optional)</span>{tip("What makes this one different: colour, size, RAM/storage. Make a separate item for each variant you stock.", "जो इसे अलग बनाता है: रंग, साइज़, RAM/storage। हर variant का अलग item बनाएँ।")}<input className={inp} value={f.variant} onChange={(e) => setF({ ...f, variant: e.target.value })} placeholder={f.kind === "phone" ? "8/128 Blue" : "Black"} /></label>
          {f.kind !== "service" && <label className={lab}>{T("Wholesale price ₹ (optional)", "थोक का दाम ₹ (ज़रूरी नहीं)")}{tip("A second price for shopkeepers who buy in bulk. On the bill, tick 'Wholesale rates' and this price comes instead.", "थोक में लेने वाले दुकानदारों के लिए दूसरा दाम। बिल पर 'थोक के दाम' चुनें तो यही दाम आता है।")}<input className={inp} inputMode="decimal" value={f.price2} onChange={(e) => setF({ ...f, price2: e.target.value })} /></label>}
          {can("cost") && f.kind !== "service" && <label className={lab}>{T("Cost ₹", "लागत ₹")}{tip("What one cost you. Only you (and staff you allow) see it. It is used to show profit.", "एक पीस आपको कितने में पड़ा। ये सिर्फ़ आपको (और जिसे आप हक़ दें) दिखता है। मुनाफ़ा इसी से निकलता है।")}<input className={inp} inputMode="decimal" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} /></label>}
          {f.kind !== "service" && f.kind !== "phone" && !g && <label className={`${lab} sm:col-span-2`}>{T("Fits which phones?", "किस-किस फ़ोन का है?")}{tip("Type phone models with commas: Redmi 13, Redmi Note 13 Pro. Then searching 'redmi 13' on the bill finds this item.", "फ़ोन model comma लगाकर लिखें: Redmi 13, Redmi Note 13 Pro। फिर बिल पर 'redmi 13' खोजने से ये item मिल जाएगा।")}<input className={inp} value={f.fits} onChange={(e) => setF({ ...f, fits: e.target.value })} placeholder="Redmi 13, Vivo Y28" /></label>}
          {f.kind !== "service" && <label className={lab}>{T("Low stock at", "कम स्टॉक कब माने")}{tip("When this many or fewer are left, the item shows in the Low stock list. Leave empty for none.", "इतने या कम बचें तो item 'कम स्टॉक' सूची में दिखेगा। खाली छोड़ें तो नहीं दिखेगा।")}<input className={inp} inputMode={isLoose(f.unit) ? "decimal" : "numeric"} value={f.low} onChange={(e) => setF({ ...f, low: e.target.value })} /></label>}
          {f.kind !== "service" && <label className={lab}>Barcode <span className="font-normal">(optional)</span>{tip("Click here and scan the pack's barcode. Then scanning on the bill adds this item.", "यहाँ click करके pack का barcode scan करें। फिर बिल पर scan करते ही ये item जुड़ेगा।")}<input className={inp} value={f.barcode} onChange={(e) => setF({ ...f, barcode: e.target.value })} /></label>}
          {f.kind !== "service" && <label className={lab}>{T("Warranty (months)", "वारंटी (महीने)")} <span className="font-normal">(optional)</span>{tip("If typed, 'Warranty N months' prints on the bill under this item.", "लिखेंगे तो बिल पर इस item के नीचे 'Warranty N months' छपेगा।")}<input className={inp} inputMode="numeric" value={f.warranty} onChange={(e) => setF({ ...f, warranty: e.target.value })} /></label>}
          {f.kind !== "service" && <label className={lab}>MRP ₹ <span className="font-normal">(optional)</span>{tip("The printed MRP on the pack, for your own record. The bill uses the selling price.", "pack पर छपा MRP, आपकी जानकारी के लिए। बिल बेचने के दाम से बनता है।")}<input className={inp} inputMode="decimal" value={f.mrp} onChange={(e) => setF({ ...f, mrp: e.target.value })} /></label>}
          {d.setup.gstOn && <>
            <label className={lab}>GST %{(g ? tip("The GST rate of this item, already inside the selling price: 0, 5, 12, 18 or 28. Ask your CA if you are not sure.", "इस item की GST दर, जो बेचने के दाम में शामिल है: 0, 5, 12, 18 या 28। पक्का न हो तो अपने CA से पूछें।") : tip("The tax inside the selling price. Most mobile items are 18%.", "बेचने के दाम में शामिल tax। ज़्यादातर mobile सामान पर 18%।"))}<input className={inp} inputMode="decimal" value={f.gst} onChange={(e) => setF({ ...f, gst: e.target.value })} /></label>
            <label className={lab}>HSN <span className="font-normal">({g ? T("from your CA or the product's box", "अपने CA या सामान के डिब्बे से") : T("empty = by category", "खाली = category से")})</span><input className={inp} inputMode="numeric" value={f.hsn} onChange={(e) => setF({ ...f, hsn: e.target.value })} /></label>
          </>}
          {f.kind !== "service" && f.kind !== "phone" && !isLoose(f.unit) && <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={f.trackBatch} onChange={(e) => setF({ ...f, trackBatch: e.target.checked })} /> {T("Track batch and expiry", "Batch और expiry रखें")}{tip("For medicines, food, cosmetics: each purchase goes in as a batch with its number and expiry. The bill takes the batch that expires first, and the Expiry view on top warns you in time.", "दवा, खाने-पीने, cosmetics के लिए: हर ख़रीद batch number और expiry के साथ चढ़ती है। बिल पहले वो batch लेता है जो पहले expire होगा, और ऊपर Expiry view समय रहते बताता है।")}</label>}
        </section>}
        {f.id && <section className="grid gap-3 rounded-2xl border border-border bg-surface p-3">
          {f.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> {T("Show on the bill screen (untick to stop selling it)", "बिल screen पर दिखाएँ (बेचना बंद हो तो हटाएँ)")}</label>}
          {f.id && <button type="button" disabled={busy} onClick={() => void removeItem()} className="justify-self-start text-[13px] font-semibold text-danger">{T("Typed by mistake? Delete this item", "ग़लती से बना? यह item हटाएँ")}</button>}
        </section>}
        {f.kind === "phone" && !f.id && <p className="rounded-xl bg-bg px-3 py-2 text-[12px] text-muted">{T("Save the phone model first. Then add its IMEIs from Purchase (or here, for stock you already have).", "पहले फ़ोन model save करें। फिर IMEI ख़रीद से चढ़ाएँ (या जो माल पहले से है, उसके यहीं से)।")}</p>}
        {note && <p className="text-sm font-semibold text-danger">{note}</p>}
        <button type="button" disabled={busy} onClick={() => void save()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl grad-brand px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy && <LoaderCircle className="h-4 w-4 animate-spin" />} Save</button>

        {f.id && !f.serial && f.kind !== "service" && (
          <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface p-3 text-sm">
            <span className="font-semibold">{T("Correct the count", "गिनती ठीक करें")}{d.setup.stores.length > 0 ? ` (${storeName(d.setup, d.access.store || here(), hi)})` : ""}{tip("Counted the shelf and the number is different? Type the real count here. For new stock use Purchase.", "shelf गिनी और संख्या अलग निकली? असली गिनती यहाँ लिखें। नए माल के लिए ख़रीद इस्तेमाल करें।")}</span>
            <input className="w-24 rounded-lg border border-border bg-surface px-2 py-1.5" inputMode={isLoose(f.unit) ? "decimal" : "numeric"} value={count} onChange={(e) => setCount(e.target.value)} />
            <select aria-label={T("Why", "क्यों")} className="rounded-lg border border-border bg-surface px-2 py-1.5" value={why} onChange={(e) => setWhy(e.target.value)}>{STOCK_REASONS.map(([k, en, h]) => <option key={k} value={k}>{hi ? h : en}</option>)}</select>
            <button type="button" disabled={busy || count.trim() === ""} onClick={async () => { const r = await post({ action: "adjust", id: f.id, qty: Number(count), reason: why, store: here() }); if (r) { setNote(T("✅ Count saved.", "✅ गिनती save हो गई।")); void load(); } }} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border px-3 py-1.5 font-semibold disabled:opacity-50">{T("Save count", "गिनती save")}</button>
            {log.length > 0 && <ul className="w-full text-[12px] text-muted">{log.map((x) => <li key={x.created_at}>{new Date(x.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}: {Number(x.qty_was)} → {Number(x.qty_now)}{x.reason ? ` · ${stockReasonWord(x.reason, hi)}` : ""}{x.by_name ? ` · ${x.by_name}` : ""}</li>)}</ul>}
          </section>
        )}
        {f.id && f.trackBatch && !f.serial && f.kind !== "service" && (
          <section className="space-y-2 rounded-2xl border border-border bg-surface p-3 text-sm">
            <p className="font-semibold">{T("Batches", "Batch")} ({(batches?.batches ?? []).filter((b) => b.qty > 0).length} {T("with pieces", "में माल है")}){tip("Every batch of this item with its pieces, expiry and cost. New stock comes in as a batch from Purchase; correcting the count above does not touch the batches.", "इस item का हर batch, उसके पीस, expiry और लागत के साथ। नया माल ख़रीद से batch बनकर आता है; ऊपर गिनती ठीक करने से batch नहीं बदलते।")}</p>
            {!batches ? <LoaderCircle className="h-4 w-4 animate-spin text-muted" /> : !batches.ready ? <p className="text-muted">{T("Batches are being switched on for this account. Try again in a while.", "इस account में batch अभी चालू हो रहे हैं। थोड़ी देर में फिर देखें।")}</p> : (
              <ul className="max-h-56 space-y-1 overflow-y-auto text-[12px]">
                {batches.batches.map((b) => <li key={b.id} className="flex items-center justify-between gap-2 rounded-lg bg-bg px-2 py-1.5"><span className="min-w-0"><span className="block font-semibold">{b.batch_no || T("(no number)", "(बिना नंबर)")}{b.expiry_date ? ` · ${expiryWord(b.expiry_date)}` : ""}</span><span className="block text-muted">{b.mfg_date ? `Mfg ${b.mfg_date.slice(5, 7)}/${b.mfg_date.slice(0, 4)} · ` : ""}{can("cost") && b.cost ? `${T("cost", "लागत")} ${inr(b.cost)}` : ""}{b.mrp ? ` · MRP ${inr(b.mrp)}` : ""}</span></span><span className={`shrink-0 font-bold tabular-nums ${b.qty > 0 ? "" : "text-muted"}`}>{b.qty} {T("pcs", "पीस")}</span></li>)}
                {batches.batches.length === 0 && <li className="text-muted">{T("No batch yet. The next purchase of this item makes one, or add the stock you already have below.", "अभी कोई batch नहीं। इस item की अगली ख़रीद से बनेगा, या जो माल पहले से है उसे नीचे जोड़ें।")}</li>}
              </ul>
            )}
            {batches?.ready && <div className="grid gap-2 border-t border-border pt-2 sm:grid-cols-3">
              <p className="text-[12px] font-semibold text-muted sm:col-span-3">{T("Add a batch you already have (its pieces are added to the stock)", "जो batch पहले से है उसे जोड़ें (पीस स्टॉक में जुड़ेंगे)")}</p>
              <label className={lab}>{T("Batch no.", "Batch नंबर")}<input className={inp} value={bf.batch_no} onChange={(e) => setBf({ ...bf, batch_no: e.target.value })} /></label>
              <label className={lab}>{T("Mfg date", "बनने की तारीख़")}<input className={inp} type="date" value={bf.mfg_date} onChange={(e) => setBf({ ...bf, mfg_date: e.target.value })} /></label>
              <label className={lab}>{T("Expiry date", "Expiry तारीख़")}<input className={inp} type="date" value={bf.expiry_date} onChange={(e) => setBf({ ...bf, expiry_date: e.target.value })} /></label>
              <label className={lab}>{T("Pieces", "पीस")}<input className={inp} inputMode="numeric" value={bf.qty} onChange={(e) => setBf({ ...bf, qty: e.target.value })} /></label>
              {can("cost") && <label className={lab}>{T("Cost ₹ (one)", "लागत ₹ (एक की)")}<input className={inp} inputMode="decimal" value={bf.cost} onChange={(e) => setBf({ ...bf, cost: e.target.value })} /></label>}
              <label className={lab}>MRP ₹<input className={inp} inputMode="decimal" value={bf.mrp} onChange={(e) => setBf({ ...bf, mrp: e.target.value })} /></label>
              <button type="button" disabled={busy || !(Number(bf.qty) > 0) || !(bf.batch_no.trim() || bf.expiry_date)} onClick={async () => { const r = await post({ action: "batch", id: f.id, batch_no: bf.batch_no, mfg_date: bf.mfg_date || null, expiry_date: bf.expiry_date || null, qty: Number(bf.qty), cost: paiseOf(bf.cost || f.cost), mrp: paiseOf(bf.mrp) }); if (r) { setBf(BLANK_BATCH); setNote(T("✅ Batch added.", "✅ Batch जुड़ गया।")); void loadBatches(f.id); void load(); } }} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border px-3 py-1.5 font-semibold disabled:opacity-50 sm:col-span-3">{T("Add batch", "Batch जोड़ें")}</button>
            </div>}
          </section>
        )}
        {f.id && f.serial && (
          <section className="space-y-2 rounded-2xl border border-border bg-surface p-3 text-sm">
            <p className="font-semibold">IMEI ({(units ?? []).filter((u) => u.status === "in_stock").length} {T("in stock", "स्टॉक में")}){tip("Every phone of this model, by its IMEI. 'In stock' ones can be sold; 'sold' ones are on a bill.", "इस model का हर फ़ोन, उसके IMEI से। 'स्टॉक में' वाले बिक सकते हैं; 'sold' वाले किसी बिल पर हैं।")}</p>
            {!units ? <LoaderCircle className="h-4 w-4 animate-spin text-muted" /> : <ul className="max-h-48 space-y-0.5 overflow-y-auto font-mono text-[12px]">{units.map((u) => <li key={u.id} className="flex justify-between"><span>{u.imei1}</span><span className={u.status === "in_stock" ? "text-good" : "text-muted"}>{u.status === "in_stock" ? T("in stock", "स्टॉक में") : u.status}</span></li>)}{units.length === 0 && <li className="font-sans text-muted">{T("No IMEI yet.", "अभी कोई IMEI नहीं।")}</li>}</ul>}
            <label className={lab}>{T("Add IMEIs you already have (one per line)", "जो फ़ोन पहले से हैं उनके IMEI जोड़ें (एक line में एक)")}<textarea className={`${inp} font-mono`} rows={3} value={imeis} onChange={(e) => setImeis(e.target.value)} /></label>
            <button type="button" disabled={busy || !imeis.trim()} onClick={async () => { const r = await post({ action: "units", id: f.id, imeis: imeis.split(/[\s,]+/).filter(Boolean), store: here() }); if (r) { setImeis(""); setNote(`✅ ${r.added ?? 0} ${T("added", "जुड़े")}${r.already?.length ? ` · ${r.already.length} ${T("were already there", "पहले से थे")}` : ""}`); void loadUnits(f.id); void load(); } }} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border px-3 py-1.5 font-semibold disabled:opacity-50">{T("Add IMEIs", "IMEI जोड़ें")}</button>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Link href={`/poster/mobile${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {shopLabel(g, hi)}</Link>
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-lg font-bold">{T("Items & stock", "Items और स्टॉक")}</h1>
        {can("stock") && <span className="flex flex-wrap items-center gap-2"><button type="button" data-fold="items-bring" aria-expanded={bring} aria-controls="items-bring" onClick={() => setBring(!bring)} className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold">{T("Bring in items", "Items लाएँ")}<ChevronDown className={`h-4 w-4 transition-transform ${bring ? "rotate-180" : ""}`} aria-hidden /></button><button type="button" onClick={() => { setNote(""); setMoreOpen(null); setF({ ...BLANK }); }} className="inline-flex items-center gap-1 rounded-xl grad-brand px-3 py-2 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> {T("Add item", "item जोड़ें")}</button></span>}</div>
      {can("stock") && bring && <section id="items-bring" className="space-y-2 rounded-2xl border border-border bg-surface p-2">
      {can("stock") && <label className="block w-full cursor-pointer rounded-xl border border-border bg-surface px-3 py-2 text-[13px] font-semibold">📄 {T("Bring in items from a CSV file", "CSV file से items लाएँ")}
        <span className="mt-0.5 block text-[12px] font-normal text-muted">{T("First row = column names: Name, Price, MRP, Cost, Stock, Barcode, Brand, GST, HSN. Save your Excel sheet as CSV. Items already here are skipped.", "पहली row = column के नाम: Name, Price, MRP, Cost, Stock, Barcode, Brand, GST, HSN। अपनी Excel sheet को CSV में save करें। जो item पहले से हैं वो छोड़ दिए जाते हैं।")}</span>
        <input type="file" accept=".csv,text/csv,text/plain" className="hidden" disabled={busy} onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) await importCsv(file); }} />
      </label>}
      {can("stock") && <button type="button" disabled={busy} onClick={async () => { const r = await post({ action: "import_products" }) as { added?: number; found?: number } | null; if (r) { setNote(r.added ? T(`${r.added} products of your website are items now. Set their stock and GST.`, `आपकी website के ${r.added} products अब items हैं। इनका stock और GST भर दें।`) : r.found ? T("Every product of your website is already here.", "आपकी website का हर product पहले से यहाँ है।") : T("No products on your website yet.", "आपकी website पर अभी कोई product नहीं है।")); if (r.added) void load(); } }} className="w-full rounded-xl border border-brand/40 bg-brand-soft px-3 py-2 text-left text-[13px] font-semibold text-brand-ink disabled:opacity-50">🛍️ {T("Bring in my website's products — no typing twice", "मेरी website के products यहाँ लाएँ — दोबारा लिखना नहीं")}</button>}
      </section>}
      {note && only !== "expiry" && <p role="status" className="rounded-xl bg-bg px-3 py-2 text-sm font-semibold">{note}</p>}
      <MsHelp k="items" />
      {can("stock") && d.items.length > 0 && <Link href={`/poster/mobile/labels${asQ}`} className="mr-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-ink">{T("Print barcode labels →", "Barcode label print करें →")}</Link>}
      {can("stock") && d.items.length > 0 && <Link href={`/poster/mobile/stocktake${asQ}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink">{T("Count the stock →", "स्टॉक गिनें (मिलान) →")}</Link>}
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" /><input className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-3 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T("Search name, brand, phone model, barcode", "नाम, brand, फ़ोन model, barcode खोजें")} /></div>
      <div className="flex gap-2 text-sm">
        <button type="button" onClick={() => setOnly("all")} className={`rounded-xl border px-3 py-1.5 font-semibold ${only === "all" ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}>{T("All", "सभी")} ({d.items.length})</button>
        <button type="button" onClick={() => setOnly("low")} className={`rounded-xl border px-3 py-1.5 font-semibold ${only === "low" ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}>{T("Low stock", "कम स्टॉक")}</button>
        <button type="button" onClick={() => setOnly("expiry")} className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 font-semibold ${only === "expiry" ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}><Hourglass className="h-3.5 w-3.5" /> Expiry</button>
      </div>
      {only === "expiry" && <ExpiryView exp={exp} hi={hi} can={can("stock")} cost={can("cost")} asQ={asQ} outQty={outQty} setOutQty={setOutQty} busy={busy} onOut={async (b, n, reason) => { const r = await post({ action: "batch_out", batch_id: b.id, qty: n, reason }); if (r) { setNote(T(`✅ ${n} pieces of ${b.item} taken out.`, `✅ ${b.item} के ${n} पीस निकाल दिए।`)); setOutQty((o) => ({ ...o, [b.id]: "" })); setExp(null); void load(); } }} note={note} />}
      {only === "low" && shown.length > 0 && <Link href={`/poster/mobile/purchase${asQ}`} className="inline-flex rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">📦 {T("Order these from a supplier → tap “Order”, then “Add all low-stock items”", "ये सप्लायर से मँगाएँ → “Order” दबाएँ, फिर “कम स्टॉक वाले सारे item जोड़ें”")}</Link>}
      {only !== "expiry" && shown.length === 0 && (d.items.length
        ? <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{only === "low" && !q.trim() ? T("No item is low on stock. Tap “All” to see every item.", "कोई item कम स्टॉक में नहीं है। सारे item देखने के लिए “सभी” दबाएँ।") : T("Nothing matches. Clear the search box, or tap “Add item” to add it.", "कुछ नहीं मिला। खोज का box ख़ाली करें, या “item जोड़ें” दबाकर इसे जोड़ें।")}</p>
        : (
          <div className="rounded-2xl border border-dashed border-border p-6 text-center">
            <p className="text-sm font-semibold text-ink">{T("No items yet", "अभी कोई item नहीं")}</p>
            <p className="mt-1 text-sm text-muted">{T("Keep everything you sell here with its price. Then a bill takes a few taps, and you always know what is left.", "जो भी बेचते हैं उसे दाम के साथ यहाँ रखें। फिर बिल कुछ ही tap में बनता है, और कितना माल बचा है यह हमेशा पता रहता है।")}</p>
            {can("stock") && <button type="button" onClick={() => { setNote(""); setMoreOpen(null); setF({ ...BLANK }); }} className="mt-4 inline-flex items-center gap-1.5 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> {T("Add your first item", "अपना पहला item जोड़ें")}</button>}
          </div>
        ))}
      {only !== "expiry" && <div className="space-y-2">
        {shown.map((i) => (
          <button key={i.id} type="button" disabled={!can("stock")} onClick={() => edit(i)} className={`flex w-full items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-3 py-2.5 text-left ${i.active ? "" : "opacity-50"}`}>
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{itemTitle(i)}{!i.active && ` (${T("off", "बंद")})`}</span>
              <span className="block truncate text-[12px] text-muted">{g ? (i.kind === "service" ? "Service" : i.brand) : (hi ? CATEGORIES.find((c) => c.key === i.category)?.hi : CATEGORIES.find((c) => c.key === i.category)?.en) ?? ""}{i.fits?.length ? ` · ${i.fits.slice(0, 3).join(", ")}${i.fits.length > 3 ? "…" : ""}` : ""}</span></span>
            <span className="flex shrink-0 items-center gap-3 text-right"><span><span className="block text-sm font-bold tabular-nums">{inr(i.price_paise)}</span>
              {i.kind !== "service" && <span className={`text-[12px] font-semibold ${i.stock <= i.low_qty && i.low_qty > 0 || i.stock <= 0 ? "text-danger" : "text-muted"}`}>{T("Stock", "स्टॉक")} {qtyText(i.stock, i.unit, hi)}</span>}{i.places && i.kind !== "service" && <span className="block text-[12px] text-muted">{Object.entries(i.places).map(([k, v]) => `${storeName(d.setup, k, hi)} ${v}`).join(" · ")}</span>}</span>{can("stock") && <Pencil className="h-3.5 w-3.5 text-muted" />}</span>
          </button>
        ))}
      </div>}
    </div>
  );
}

type ExpRow = BatchRow & { item: string };
/** The expiring list: expired, within 30, 60, 90 days. Each batch can go back to the supplier (a debit note, prefilled) or be taken
 *  out by hand with a reason. */
function ExpiryView({ exp, hi, can, cost, asQ, outQty, setOutQty, busy, onOut, note }: { exp: ExpiryList | null; hi: boolean; can: boolean; cost: boolean; asQ: string; outQty: Record<string, string>; setOutQty: (f: (o: Record<string, string>) => Record<string, string>) => void; busy: boolean; onOut: (b: ExpRow, n: number, reason: string) => Promise<void>; note: string }) {
  const T = (en: string, h: string) => (hi ? h : en);
  if (!exp) return <div className="grid place-items-center py-10"><LoaderCircle className="h-5 w-5 animate-spin text-muted" /></div>;
  if (!exp.ready) return <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{T("Batches are being switched on for this account. Try again in a while.", "इस account में batch अभी चालू हो रहे हैं। थोड़ी देर में फिर देखें।")}</p>;
  const groups: { key: keyof ExpiryBuckets<ExpRow>; en: string; hi: string; tone: string }[] = [
    { key: "expired", en: "Expired", hi: "Expiry निकल गई", tone: "text-danger" }, { key: "d30", en: "Within 30 days", hi: "30 दिन में", tone: "text-amber-700" },
    { key: "d60", en: "Within 60 days", hi: "60 दिन में", tone: "text-ink" }, { key: "d90", en: "Within 90 days", hi: "90 दिन में", tone: "text-ink" }];
  const total = groups.reduce((a, gr) => a + exp[gr.key].length, 0);
  return (
    <div className="space-y-3">
      <p className="text-[12px] text-muted">{T("Batches with pieces on the shelf, by expiry. Sell the ones that expire first; send expired ones back to the supplier or take them out.", "shelf पर रखे batch, expiry के हिसाब से। जो पहले expire हों उन्हें पहले बेचें; expired माल सप्लायर को वापस करें या निकाल दें।")}</p>
      {total === 0 && <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{T("Nothing expires in the next 90 days. 👍", "अगले 90 दिन में कुछ expire नहीं होता। 👍")}</p>}
      {note && <p className="text-sm font-semibold text-danger">{note}</p>}
      {groups.filter((gr) => exp[gr.key].length).map((gr) => (
        <section key={gr.key} className="space-y-1.5">
          <h2 className={`text-sm font-bold ${gr.tone}`}>{hi ? gr.hi : gr.en} ({exp[gr.key].length})</h2>
          {exp[gr.key].map((b) => (
            <div key={b.id} className="rounded-2xl border border-border bg-surface px-3 py-2.5 text-sm">
              <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate font-semibold">{b.item}</span><span className="block text-[12px] text-muted">{b.batch_no ? `Batch ${b.batch_no} · ` : ""}{expiryWord(b.expiry_date)} · {b.expiry_date}{cost && b.cost ? ` · ${T("cost", "लागत")} ${inr(b.cost)}` : ""}</span></span><span className="shrink-0 font-bold tabular-nums">{b.qty} {T("pcs", "पीस")}</span></div>
              {can && <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
                <Link href={`/poster/mobile/papers/new?kind=debit&batch=${b.id}${asQ ? `&${asQ.slice(1)}` : ""}`} className="inline-flex min-h-9 items-center rounded-lg border border-border px-2.5 font-semibold text-brand-ink">{T("Return to supplier (debit note) →", "सप्लायर को वापस (debit note) →")}</Link>
                <span className="inline-flex items-center gap-1"><input className="w-16 rounded-lg border border-border bg-surface px-2 py-1.5" inputMode="numeric" placeholder={String(b.qty)} value={outQty[b.id] ?? ""} onChange={(e) => setOutQty((o) => ({ ...o, [b.id]: e.target.value }))} />
                  <button type="button" disabled={busy} onClick={() => { const n = Number(outQty[b.id] || b.qty); if (n > 0 && n <= b.qty) void onOut(b, n, gr.key === "expired" ? "expired, thrown away" : "taken out"); }} className="inline-flex min-h-9 items-center rounded-lg border border-border px-2.5 font-semibold disabled:opacity-50">{T("Throw away", "फेंक दिया")}</button></span>
              </div>}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
