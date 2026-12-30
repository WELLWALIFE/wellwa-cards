"use client";
// GST of a month (owner, 28 Dec 2026; docs/business-360.md, part 2): the month on top, then what to pay, the GST of the sales, the
// credit on purchases, the match with the GSTR-2B file, and filing the return. The sums are in lib/gst.ts; the tabs in
// components/mobile/gst-*.tsx.
import { noLoad } from "@/lib/say";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, LoaderCircle } from "lucide-react";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { GstBuy } from "@/components/mobile/gst-buy";
import { GstFiling } from "@/components/mobile/gst-filing";
import { GstMatch } from "@/components/mobile/gst-match";
import { chipOf, plainBtn, type GstData, type GstHead, type GstSave, type GstTab, type TabProps } from "@/components/mobile/gst-parts";
import { GstPay, GstSales } from "@/components/mobile/gst-pay";
import { MsHelp } from "@/components/mobile/page-help";
import { useWorkspace } from "@/components/orders/orders-common";
import { addMonths, isMonth, monthName, workMonth } from "@/lib/gst";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";

const TABS: { key: GstTab; en: string; hi: string }[] = [
  { key: "pay", en: "To pay", hi: "कितना भरना है" }, { key: "sales", en: "Sales", hi: "बिक्री" }, { key: "buy", en: "Purchases", hi: "ख़रीद" }, { key: "match", en: "GSTR-2B match", hi: "GSTR-2B मिलान" }, { key: "return", en: "File return", hi: "Return भरें" },
];
const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

function Gst() {
  const router = useRouter(), sp = useSearchParams();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const g = useGeneral(), ws = useWorkspace(), asQ = ws.q ? `?${ws.q}` : "";
  const [today] = useState(todayIst), now = today.slice(0, 7);
  const [month, setMonth] = useState(() => { const m = sp.get("m"); return isMonth(m) && m <= now ? m : workMonth(today); });
  const [tab, setTab] = useState<GstTab>(() => TABS.find((t) => t.key === sp.get("tab"))?.key ?? "pay");
  const [d, setD] = useState<GstHead | GstData | null>(null), [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api<GstData>(`/api/mobile/gst?month=${month}${ws.q ? `&${ws.q}` : ""}`, { fresh: true });
      if (!r.ok) { setErr((hi && r.data?.hi) || r.data?.error || noLoad()); return; }
      setErr(""); setD(r.data);
    } catch { setErr(hi ? "इंटरनेट नहीं है।" : "No internet."); }
  }, [month, ws.q, hi]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); })(); }, [router]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const save: GstSave = async (body) => {
    try {
      const r = await api<{ error?: string; hi?: string }>("/api/mobile/gst", { method: "POST", json: { as: ws.as || undefined, ...body } });
      if (!r.ok) return (hi && r.data?.hi) || r.data?.error || T("Could not save.", "Save नहीं हुआ।");
      if (body.month === undefined || body.month === month) await load();
      return null;
    } catch { return T("No internet.", "इंटरनेट नहीं है।"); }
  };
  const go = (t: GstTab) => { setTab(t); window.scrollTo({ top: 0 }); };
  const wait = !err && d?.month !== month, full = !err && !wait && d && "sum" in d ? d : null;
  const p: TabProps | null = full && { d: full, hi, T, q: asQ, save, go };
  const older = Array.from({ length: 13 }, (_, i) => addMonths(now, -i)), quick = [addMonths(now, -1), now];
  const names = (sure: boolean) => (["gstr1", "gstr3b"] as const).filter((k) => p?.d.filed[k] && p.d.filed.unsure.includes(k) !== sure).map((k) => (k === "gstr1" ? "GSTR-1" : "GSTR-3B")).join(" + "), filed = names(true), asked = names(false);
  return (
    <div className="space-y-3">
      <Link href={`/poster/mobile${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {shopLabel(g, hi)}</Link>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold">GST <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[12px] font-bold text-amber-800">{T("NEW — check with your CA", "नया — CA से जँचवाएँ")}</span></h1>
        <Link href={`/poster/mobile/gst/gsp${asQ}`} className="min-h-10 inline-flex items-center text-[13px] font-semibold text-brand-ink">{T("E-invoice set-up →", "E-invoice set-up →")}</Link>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {quick.map((m) => <button key={m} type="button" aria-pressed={month === m} onClick={() => setMonth(m)} className={chipOf(month === m)}>{monthName(m, hi)}</button>)}
        <select aria-label={T("Another month", "कोई और महीना")} value={quick.includes(month) ? "" : month} onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} className="min-h-10 rounded-xl border border-border bg-surface px-3 text-[13px] font-semibold">
          <option value="">{T("Another month", "कोई और महीना")}</option>{[...new Set([...older.slice(2), ...(quick.includes(month) ? [] : [month])])].map((m) => <option key={m} value={m}>{monthName(m, hi)}</option>)}
        </select>
      </div>
      <MsHelp k="gst" />
      {err && <ErrNote err={err} again={() => void load()} tight />}
      {wait && <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}
      {!err && !wait && d && !full && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4 text-center">
          {d.ready ? <><p className="text-sm">{T("To use this page, turn GST on and write your GSTIN in the settings.", "यह page चलाने के लिए settings में GST चालू करें और अपना GSTIN लिखें।")}</p><Link href={`/poster/mobile/settings${asQ}`} className="inline-flex min-h-11 items-center rounded-xl grad-brand px-4 text-sm font-bold text-white">{T("Open settings", "Settings खोलें")}</Link></>
            : <p className="text-sm">{T("This page is being switched on. Your bills and purchases work as before.", "यह page चालू किया जा रहा है। आपके बिल और ख़रीद पहले की तरह चल रहे हैं।")}</p>}
        </section>
      )}
      {p && (
        <>
          {/* All five stay in sight on a phone too: "File return" is the last one. */}
          <div role="tablist" className="flex flex-wrap gap-1 rounded-2xl border border-border bg-surface p-1">{TABS.map((t) => <button key={t.key} role="tab" type="button" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={`min-h-11 flex-1 whitespace-nowrap rounded-xl px-3 text-sm font-semibold sm:flex-none sm:px-4 ${tab === t.key ? "bg-brand-soft text-brand-ink" : "text-muted"}`}>{hi ? t.hi : t.en}</button>)}</div>
          {filed && tab !== "return" && <p className="flex items-start gap-2 rounded-xl border border-good/40 bg-good/10 px-3 py-2 text-[13px]"><Check className="mt-0.5 h-4 w-4 shrink-0 text-good" aria-hidden /><span><b>{T(`${filed} of this month is filed.`, `इस महीने की ${filed} भरी जा चुकी है।`)}</b> {T("What is in it stays as it is.", "जो उसमें गया, वह यहाँ नहीं बदलता।")}</span></p>}
          {asked && tab !== "return" && <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">{T(`It is not known yet whether ${asked} of this month is filed.`, `अभी पता नहीं कि इस महीने की ${asked} भरी गई या नहीं।`)} <button type="button" onClick={() => go("return")} className="min-h-8 font-bold underline">{T("Look", "देखें")}</button></p>}
          {tab === "pay" && <GstPay key={`${month}${p.d.file_at ?? ""}`} {...p} />}
          {tab === "sales" && <GstSales {...p} />}
          {tab === "buy" && <GstBuy key={month} {...p} />}
          {tab === "match" && <GstMatch key={month} {...p} onMonth={setMonth} />}
          {tab === "return" && <GstFiling key={month} {...p} reload={load} />}
        </>
      )}
    </div>
  );
}

export default function GstPage() { return <Suspense><Gst /></Suspense>; }
