"use client";
// Barcode labels for the shelf: pick items and how many stickers of each; an item with no barcode gets one of ours. The sticker sizes a
// shop has (lib/label-sheet.ts): a 2-inch roll printer's 50×25 / 38×25 / 50×30, or A4 sticker sheets of 65 / 40 / 24 with a start position
// for a part-used sheet; price, MRP, code and shop name on or off. The choice is remembered on this phone. Only the labels go to paper.
import { noLoad, noNet } from "@/lib/say";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LoaderCircle, Printer, Search, Trash2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { useWorkspace } from "@/components/orders/orders-common";
import { inr } from "@/lib/jewellery";
import { itemMatches, itemTitle, type ItemRow, type MsSetup } from "@/lib/mobile";
import { Barcode } from "@/components/jewellery/barcode";
import { MsHelp } from "@/components/mobile/page-help";
import { FieldTip } from "@/components/field-tip";
import { LABEL_CHOICE_KEY, LABEL_SIZES, cleanLabelChoice, labelFit, labelPlan, labelSize, sheetCss, type LabelChoice } from "@/lib/label-sheet";

type Item = ItemRow & { stock: number };
type Row = { id: string; n: string };

export default function LabelsPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const g = useGeneral();
  const ws = useWorkspace();
  const asQ = ws.q ? `?${ws.q}` : "";
  const [items, setItems] = useState<Item[] | null>(null);
  const [setup, setSetup] = useState<MsSetup | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [choice, setChoice] = useState<LabelChoice>(() => cleanLabelChoice(null));
  useEffect(() => { try { setChoice(cleanLabelChoice(JSON.parse(localStorage.getItem(LABEL_CHOICE_KEY) || "null"))); } catch { /* the default */ } }, []);
  const pick = (c: Partial<LabelChoice>) => setChoice((x) => { const n = cleanLabelChoice({ ...x, ...c, fields: { ...x.fields, ...(c.fields ?? {}) } }); try { localStorage.setItem(LABEL_CHOICE_KEY, JSON.stringify(n)); } catch { /* not kept */ } return n; });
  const size = labelSize(choice.size), fit = labelFit(size, choice.fields);

  const load = useCallback(async () => {
    try {
      const r = await api<{ items?: Item[]; setup?: MsSetup; error?: string }>(`/api/mobile/items${asQ}`, { fresh: true });
      if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
      setItems(r.data.items ?? []); setSetup(r.data.setup ?? null);
    } catch { setErr(noNet()); }
  }, [asQ]);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(); })(); }, [router, load]);

  const found = useMemo(() => (items && q.trim() ? items.filter((i) => !i.serial && i.kind !== "service" && itemMatches(i, q)).slice(0, 15) : []), [items, q]);
  const picked = rows.map((r) => ({ r, it: items?.find((i) => i.id === r.id) })).filter((x): x is { r: Row; it: Item } => !!x.it);
  const missing = picked.filter((x) => !x.it.barcode);
  const labels = labelPlan(picked.filter((x) => x.it.barcode).map((x) => ({ it: x.it, n: Math.min(200, Math.round(Number(x.r.n)) || 0) })), size, choice.skip);
  const count = labels.filter(Boolean).length;

  async function giveCodes() {
    setBusy(true); setNote("");
    try {
      const r = await api<{ barcodes?: Record<string, string>; error?: string }>("/api/mobile/items", { method: "POST", json: { as: ws.as || undefined, action: "barcode", ids: missing.map((x) => x.it.id) } });
      if (!r.ok) setNote(r.data?.error || T("Could not save.", "Save नहीं हुआ।")); else await load();
    } catch { setNote(T("No internet.", "इंटरनेट नहीं है।")); }
    setBusy(false);
  }

  if (err) return <ErrNote err={err} />;
  if (!items) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const small = "rounded-lg border border-border bg-surface px-2 py-1.5 text-sm";
  return (
    <div className="space-y-3">
      <style>{`@media print { body * { visibility: hidden !important; } .ms-labels, .ms-labels * { visibility: visible !important; } .ms-labels { position: absolute; left: 0; top: 0; } ${sheetCss(size)} }`}</style>
      <div className="space-y-3 print:hidden">
        <Link href={`/poster/mobile/items${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {T("Items & stock", "Items और स्टॉक")}</Link>
        <h1 className="text-lg font-bold">{T("Barcode labels", "Barcode label")}</h1>
        <MsHelp k="labels" />
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" /><input className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-3 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T("Search the item to label", "जिस item का label चाहिए वो खोजें")} /></div>
        {q.trim() && <div className="max-h-56 space-y-1 overflow-y-auto rounded-2xl border border-border bg-surface p-1.5">
          {found.map((i) => <button key={i.id} type="button" onClick={() => { setRows((x) => (x.some((y) => y.id === i.id) ? x : [...x, { id: i.id, n: String(Math.max(1, Math.min(50, i.stock))) }])); setQ(""); }} className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-bg"><span className="truncate font-semibold">{itemTitle(i)}</span><span className="shrink-0 text-[12px] text-muted">{T("Stock", "स्टॉक")} {i.stock}</span></button>)}
          {!found.length && <p className="px-2 py-2 text-sm text-muted">{g ? T("Nothing found.", "कुछ नहीं मिला।") : T("Nothing found. (Phones are labelled by their own IMEI.)", "कुछ नहीं मिला। (फ़ोन का label उसका अपना IMEI है।)")}</p>}
        </div>}
        {picked.length > 0 && <p className="text-[12px] text-muted">{T("The number is how many stickers to print.", "संख्या = कितने sticker छापने हैं।")}<FieldTip lang={lang} en="One sticker per piece on the shelf is usual. It starts at your stock count; change it as you like." hi="आम तौर पर shelf के हर पीस पर एक sticker। ये आपके स्टॉक जितना भरा आता है; जैसा चाहें बदलें।" /></p>}
        {picked.map(({ r, it }) => (
          <div key={it.id} className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-3 py-2 text-sm">
            <span className="min-w-0"><span className="block truncate font-semibold">{itemTitle(it)}</span><span className="block text-[12px] text-muted">{it.barcode || T("no barcode yet", "अभी barcode नहीं")} · {inr(it.price_paise)}</span></span>
            <span className="flex shrink-0 items-center gap-2"><input className={`${small} w-16 text-center`} inputMode="numeric" value={r.n} onChange={(e) => setRows((x) => x.map((y) => (y.id === it.id ? { ...y, n: e.target.value } : y)))} /><button type="button" aria-label="Remove" onClick={() => setRows((x) => x.filter((y) => y.id !== it.id))} className="grid h-10 w-10 shrink-0 place-items-center text-muted"><Trash2 className="h-4 w-4" /></button></span>
          </div>
        ))}
        {missing.length > 0 && <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{T(`${missing.length} item(s) have no barcode.`, `${missing.length} item का barcode नहीं है।`)} <button type="button" disabled={busy} onClick={() => void giveCodes()} className="ml-1 rounded-lg border border-amber-400 bg-white px-2 py-1 text-xs font-semibold">{busy ? "…" : T("Give them a barcode", "इन्हें barcode दें")}</button></div>}
        {note && <p className="text-sm font-semibold text-danger">{note}</p>}
        {picked.length > 0 && (
          <div className="space-y-2 rounded-2xl border border-border bg-surface p-3 text-sm">
            <label className="block text-[12px] font-semibold text-muted">{T("Sticker size", "Sticker का size")}<select className={`${small} mt-1 w-full`} value={choice.size} onChange={(e) => pick({ size: e.target.value })}>{LABEL_SIZES.map((z) => <option key={z.key} value={z.key}>{hi ? z.hi : z.en}</option>)}</select></label>
            {!size.roll && <label className="block text-[12px] font-semibold text-muted">{T("Start from sticker no.", "किस sticker से शुरू करें")}<FieldTip lang={lang} en="A part-used sheet: how many stickers are already gone from it (counted left to right, top to bottom)." hi="आधी इस्तेमाल हुई sheet: उसके कितने sticker पहले ही निकल चुके हैं (बाएँ से दाएँ, ऊपर से नीचे गिनकर)।" /><input className={`${small} mt-1 w-24 text-center`} inputMode="numeric" value={choice.skip ? choice.skip + 1 : 1} onChange={(e) => pick({ skip: (Math.round(Number(e.target.value)) || 1) - 1 })} /></label>}
            <div className="flex flex-wrap gap-3 text-[13px]">
              {([["price", T("Price", "दाम")], ["mrp", "MRP"], ["code", T("Code under the bars", "bars के नीचे code")], ["shop", T("Shop name", "दुकान का नाम")]] as const).map(([k, l]) => <label key={k} className="inline-flex items-center gap-1.5"><input type="checkbox" checked={choice.fields[k]} onChange={(e) => pick({ fields: { ...choice.fields, [k]: e.target.checked } })} /> {l}</label>)}
            </div>
            <p className="text-[12px] text-muted">{size.roll ? T("One sticker per page: set the printer's paper to this size.", "हर page पर एक sticker: printer का paper इसी size पर रखें।") : T("Print on A4, scale 100% (no \"fit to page\"), margins none.", "A4 पर print करें, scale 100% (\"fit to page\" नहीं), margin none।")}</p>
          </div>
        )}
        {count > 0 && <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl grad-brand px-4 py-3 text-sm font-bold text-white"><Printer className="h-4 w-4" /> {T(`Print ${count} labels`, `${count} label print करें`)}</button>}
      </div>
      <div className="ms-labels flex flex-wrap gap-[2mm] print:gap-0" style={{ background: "#fff" }}>
        {labels.map((it, i) => it === null ? <div key={i} className="ms-label" aria-hidden="true" /> : (
          <div key={i} className="ms-label flex flex-col items-center justify-between overflow-hidden border border-dashed border-neutral-300 bg-white text-black print:border-0" style={{ width: `${size.w}mm`, height: `${size.h}mm`, padding: "1.2mm", fontFamily: "Arial, sans-serif", breakInside: "avoid" }}>
            <p className="w-full truncate text-center font-bold" style={{ fontSize: `${fit.title}pt`, lineHeight: 1.1 }}>{itemTitle(it)}</p>
            <Barcode value={it.barcode} height={30} className="w-[88%]" style={{ height: `${fit.bar}mm` }} />
            {(choice.fields.code || choice.fields.price || choice.fields.mrp) && <p className="flex w-full items-baseline justify-between gap-1" style={{ fontSize: `${fit.small}pt`, lineHeight: 1 }}>
              <span className="font-mono">{choice.fields.code ? it.barcode : ""}</span>
              <span className="whitespace-nowrap">{choice.fields.mrp && it.mrp_paise > 0 && <span className={choice.fields.price && it.price_paise < it.mrp_paise ? "mr-1 line-through" : "mr-1"}>MRP {inr(it.mrp_paise)}</span>}{choice.fields.price && <span className="font-bold" style={{ fontSize: `${fit.price}pt` }}>{inr(it.price_paise)}</span>}</span></p>}
            {fit.shopRoom && setup?.shopName ? <p className="w-full truncate text-center" style={{ fontSize: "5.5pt", lineHeight: 1 }}>{setup.shopName}</p> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
