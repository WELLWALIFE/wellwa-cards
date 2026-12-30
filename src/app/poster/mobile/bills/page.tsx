"use client";
// All bills: bills, estimates, or only the udhaar ones; search by name, mobile or bill number.
import { noLoad, noNet } from "@/lib/say";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, LoaderCircle, MessageCircle, Search, Smartphone } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { useWorkspace } from "@/components/orders/orders-common";
import { inr } from "@/lib/jewellery";
import type { BillRow } from "@/lib/mobile";
import { billsCsvRows, dueAgeing } from "@/lib/mobile";
import { toCsv } from "@/lib/jewellery-reports";
const saveCsv = (name: string, text: string) => { const u = URL.createObjectURL(new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" })); const a = document.createElement("a"); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
import { BillLink } from "@/components/mobile/bill-link";
import { MsHelp } from "@/components/mobile/page-help";
import { OfflineBar } from "@/components/mobile/offline-bar";

type View = "sale" | "estimates" | "due" | "returns";
type ImeiStory = { code: string; item: string; status: string; store: string; in: string; purchase: { supplier: string; bill_no: string; day: string } | null; jobs: { id: string; code: string; status: string; device: string; at: string }[] };
type Remind = { sent: number; skipped: number; manual: { phone: string; name: string; paise: number; link: string }[]; error?: string };
const dt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function Bills() {
  const router = useRouter();
  const sp = useSearchParams();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const g = useGeneral();
  const ws = useWorkspace();
  const asQ = ws.q ? `?${ws.q}` : "";
  const [view, setView] = useState<View>(sp.get("view") === "due" ? "due" : sp.get("view") === "estimates" ? "estimates" : sp.get("view") === "returns" ? "returns" : "sale");
  const [q, setQ] = useState("");
  const [span, setSpan] = useState({ from: "", to: "" });
  const [bills, setBills] = useState<BillRow[] | null>(null);
  const [err, setErr] = useState("");
  const [imei, setImei] = useState<ImeiStory | null>(null);
  const [rem, setRem] = useState<Remind | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (v: View, text: string, from = "", to = "") => {
    try {
      const r = await api<{ bills?: BillRow[]; imei?: ImeiStory | null; error?: string }>(`/api/mobile/bills?view=${v}&limit=${from || to ? 200 : 100}${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}${text.trim() ? `&q=${encodeURIComponent(text.trim())}` : ""}${ws.q ? `&${ws.q}` : ""}`, { fresh: true });
      if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
      setErr(""); setBills(r.data.bills ?? []); setImei(r.data.imei ?? null);
    } catch { setErr(noNet()); }
  }, [ws.q]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } })(); }, [router]);
  useEffect(() => { const t = setTimeout(() => void load(view, q, span.from, span.to), q ? 350 : 0); return () => clearTimeout(t); }, [view, q, span.from, span.to, load]);

  const tab = (v: View, label: string) => <button type="button" onClick={() => { setBills(null); setView(v); }} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${view === v ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}>{label}</button>;
  const [now] = useState(() => Date.now());
  const due = (bills ?? []).reduce((a, b) => a + Math.max(0, b.balance_paise), 0);
  async function remindAll() {
    if (!(await confirmSheet({ title: T("Remind everyone who owes you?", "जिन-जिन का उधार बाक़ी है, सबको याद दिलाएँ?"), body: T("A WhatsApp message with the amount and a link to pay goes from your number to every customer with udhaar. It cannot be taken back.", "आपके नंबर से हर उधार वाले ग्राहक को रक़म और pay link के साथ WhatsApp जाएगा। भेजा हुआ वापस नहीं आता।"), ok: T("Yes, send", "हाँ, भेजें") }))) return;
    setBusy(true); setRem(null);
    try {
      const r = await api<Remind>("/api/mobile/bills/remind", { method: "POST", json: { as: ws.as || undefined } });
      setRem(r.ok ? r.data : { sent: 0, skipped: 0, manual: [], error: r.data?.error || T("Could not send.", "नहीं भेज पाए।") });
      if (r.ok) void load(view, q);
    } catch { setRem({ sent: 0, skipped: 0, manual: [], error: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy(false);
  }
  return (
    <div className="space-y-3">
      <Link href={`/poster/mobile${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {shopLabel(g, hi)}</Link>
      <h1 className="text-lg font-bold">{T("Bills", "बिल")}</h1>
      <MsHelp k="bills" />
      <OfflineBar as={ws.as} onSynced={() => void load(view, q, span.from, span.to)} />
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <label className="font-semibold text-muted">{T("From", "कब से")} <input type="date" value={span.from} onChange={(e) => { setBills(null); setSpan({ ...span, from: e.target.value }); }} className="rounded-lg border border-border bg-surface px-2 py-1" /></label>
        <label className="font-semibold text-muted">{T("To", "कब तक")} <input type="date" value={span.to} onChange={(e) => { setBills(null); setSpan({ ...span, to: e.target.value }); }} className="rounded-lg border border-border bg-surface px-2 py-1" /></label>
        {(span.from || span.to) && <button type="button" onClick={() => { setBills(null); setSpan({ from: "", to: "" }); }} className="font-semibold text-brand-ink">{T("All dates", "सारी तारीख़ें")}</button>}
        {bills && bills.length > 0 && <button type="button" onClick={() => saveCsv(`bills-${view}${span.from ? `-${span.from}` : ""}.csv`, toCsv(billsCsvRows(bills)))} className="ml-auto rounded-full border border-border px-3 py-1 font-semibold">{T("Download (CSV)", "Download (CSV)")}</button>}
      </div>
      {bills && bills.length >= 200 && <p className="text-[12px] text-muted">{T("Showing the newest 200 bills of these dates. Pick fewer days to see the rest.", "इन तारीख़ों के सबसे नए 200 बिल दिख रहे हैं। बाक़ी के लिए कम दिन चुनें।")}</p>}
      <div className="flex flex-wrap gap-2">{tab("sale", T("Bills", "बिल"))}{tab("due", T("Udhaar", "उधार"))}{tab("estimates", "Estimates")}{tab("returns", T("Returns", "वापसी"))}</div>
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" /><input className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-3 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T("Name, mobile, bill number or IMEI", "नाम, मोबाइल, बिल नंबर या IMEI")} /></div>
      {imei && (
        <section className="space-y-1 rounded-2xl border border-brand/40 bg-brand-soft/40 p-3 text-sm">
          <p className="flex items-center gap-1.5 font-bold"><Smartphone className="h-4 w-4" /> IMEI {imei.code}{imei.item ? ` · ${imei.item}` : ""}</p>
          {imei.status && <p>{T("Now", "अभी")}: <b>{imei.status === "in_stock" ? T("in stock", "स्टॉक में") : imei.status === "sold" ? T("sold", "बिक चुका") : imei.status}</b>{imei.in ? ` · ${T("came in", "आया")} ${dt(imei.in)}` : ""}</p>}
          {imei.purchase && <p>{T("Bought from", "किससे ख़रीदा")}: <b>{imei.purchase.supplier || "—"}</b>{imei.purchase.bill_no ? ` · ${T("bill", "बिल")} ${imei.purchase.bill_no}` : ""} · {dt(imei.purchase.day)}</p>}
          {imei.jobs.length > 0 && <p>{T("Repairs", "रिपेयर")}: {imei.jobs.map((j) => <Link key={j.id} href={`/poster/mobile/repair/${j.id}${asQ}`} className="mr-2 font-semibold text-brand-ink">{j.code} ({dt(j.at)}) →</Link>)}</p>}
          {!imei.status && !imei.jobs.length && <p className="text-muted">{T("Only on the bills below.", "सिर्फ़ नीचे के बिलों पर है।")}</p>}
        </section>
      )}
      {view === "due" && bills && bills.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{T("Total udhaar", "कुल उधार")}: <span className="text-danger">{inr(due)}</span> · {bills.length} {T("bills", "बिल")}</p>
        <button type="button" disabled={busy} onClick={() => void remindAll()} className="inline-flex items-center gap-1.5 rounded-xl border border-[#25D366] bg-surface px-3 py-2 text-sm font-semibold text-[#128C7E] disabled:opacity-50">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />} {T("Remind everyone on WhatsApp", "सबको WhatsApp पर याद दिलाएँ")}</button></div>}
      {view === "due" && bills && bills.length > 0 && (() => { const g = dueAgeing(bills, now); return (
        <div className="grid grid-cols-3 gap-2 text-center text-[12px]">
          <p className="rounded-xl border border-border bg-surface px-2 py-2"><span className="block text-muted">{T("Up to 30 days", "30 दिन तक")}</span><b className="text-sm text-ink">{inr(g.d30)}</b></p>
          <p className="rounded-xl border border-amber-300 bg-amber-50 px-2 py-2"><span className="block text-amber-800">{T("31–60 days", "31–60 दिन")}</span><b className="text-sm text-amber-900">{inr(g.d60)}</b></p>
          <p className="rounded-xl border border-red-300 bg-red-50 px-2 py-2"><span className="block text-red-700">{T("Older than 60", "60 दिन से पुराना")}</span><b className="text-sm text-red-800">{inr(g.older)}</b></p>
        </div>
      ); })()}
      {view === "due" && <p className="text-[12px] text-muted">{T("Each customer gets one message with all their bills and a UPI QR link. Anyone reminded (or billed) in the last 3 days is skipped. To send by itself every few days: Settings → Udhaar reminders.", "हर ग्राहक को एक message जाता है जिसमें उनके सारे बिल और UPI QR का लिंक होता है। पिछले 3 दिन में जिन्हें याद दिलाया (या बिल बना), वो छूट जाते हैं। हर कुछ दिन में अपने-आप भेजने के लिए: Settings → उधार की याद-दिलाई।")}</p>}
      {rem && (
        <div className="space-y-1 rounded-2xl border border-border bg-surface p-3 text-sm">
          {rem.error ? <p className="font-semibold text-danger">{rem.error}</p> : <p className="font-semibold text-good">✅ {T(`Sent to ${rem.sent} customer(s).`, `${rem.sent} ग्राहकों को भेजा।`)}{rem.skipped ? ` ${T(`${rem.skipped} skipped (reminded recently).`, `${rem.skipped} छोड़े (हाल में याद दिलाया था)।`)}` : ""}</p>}
          {rem.manual.length > 0 && <><p className="text-[12px] text-muted">{T("Your WhatsApp is not linked, so send these yourself (tap each):", "आपका WhatsApp जुड़ा नहीं है, इसलिए ये खुद भेजें (हर एक पर दबाएँ):")}</p>
            {rem.manual.map((m) => <a key={m.phone} href={m.link} target="_blank" rel="noreferrer" className="flex justify-between rounded-lg border border-border px-2 py-1.5"><span>{m.name || m.phone}</span><b className="text-[#128C7E]">{inr(m.paise)} →</b></a>)}</>}
        </div>
      )}
      {err && <ErrNote err={err} tight />}
      {!err && !bills && <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}
      {!err && bills && bills.length === 0 && (q.trim() || span.from || span.to
        ? <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{T("Nothing matches. Change the search or the dates.", "कुछ नहीं मिला। Search या तारीख़ बदलकर देखें।")}</p>
        : (
          <div className="rounded-2xl border border-dashed border-border p-6 text-center">
            <p className="text-sm font-semibold text-ink">{view === "due" ? T("No udhaar is pending", "कोई उधार बाकी नहीं है") : view === "estimates" ? T("No estimates yet", "अभी कोई estimate नहीं") : view === "returns" ? T("No returns yet", "अभी कोई वापसी नहीं") : T("No bills yet", "अभी कोई बिल नहीं")}</p>
            <p className="mt-1 text-sm text-muted">{view === "due" ? T("Bills that are not fully paid show here, so you can remind the customer.", "जिन बिलों का पूरा पैसा नहीं आया वे यहाँ दिखते हैं, ताकि आप ग्राहक को याद दिला सकें।") : view === "estimates" ? T("Estimates you give a customer before the sale show here.", "बिक्री से पहले ग्राहक को दिए estimate यहाँ दिखते हैं।") : view === "returns" ? T("Goods a customer gave back show here.", "ग्राहक का वापस किया सामान यहाँ दिखता है।") : T("Every bill you make is kept here: open it, print it or send it on WhatsApp any time.", "आपका बनाया हर बिल यहाँ रहता है: कभी भी खोलें, print करें या WhatsApp पर भेजें।")}</p>
            {view === "sale" && <Link href={`/poster/mobile/bill${asQ}`} className="mt-4 inline-flex items-center gap-1.5 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white">{T("Make your first bill", "अपना पहला बिल बनाएँ")}</Link>}
          </div>
        ))}
      <div className="space-y-2">{(bills ?? []).map((b) => <BillLink key={b.id} b={b} hi={hi} q={asQ} />)}</div>
    </div>
  );
}

export default function BillsPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><Bills /></Suspense>;
}
