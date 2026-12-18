"use client";
// The free website preview on the owner's screens (Part 5, 18 Dec 2026 — lib/site-preview.ts): the order page and Card & Website.
//   being made → "about a minute"; failed → Try again; made → "Your preview is ready — open it", days left, copy / WhatsApp the private
//   link; ended → "pay and it goes live at once". Below it always the two Pay buttons: the payment makes THIS website live at once.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Copy, Eye, LoaderCircle, MessageCircle, ShieldCheck } from "lucide-react";
import { PayRequestButton } from "@/components/poster/pay-request";
import { api } from "@/lib/poster-client";
import { rupees } from "@/lib/billing";
import { SITE_PKG, type OrderState, type SitePkg } from "@/lib/site-order";
import { HelpTip } from "@/components/poster/field-help";
import { HELP_SITE } from "@/lib/help-texts";

export function SitePreviewBox({ o, hi, onChange }: { o: OrderState; hi: boolean; onChange: () => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const p = o.preview;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  if (!p) return null;
  const again = async () => {
    setBusy(true); setErr("");
    const r = await api<{ ok?: boolean; error?: string }>("/api/site/preview", { method: "POST", json: { op: "start", lang: hi ? "hi" : "en" } }).catch(() => null);
    setBusy(false);
    if (r?.ok && r.data.ok) onChange(); else setErr(r?.data?.error || T("Could not start. Please try again.", "शुरू नहीं हुआ। दोबारा try करें।"));
  };
  const codeFor = (pkg: SitePkg) => async () => {
    const r = await api<{ ok?: boolean; already?: boolean; code?: string; error?: string }>("/api/pay/mine", { method: "POST", json: { op: "package", pkg } }).catch(() => null);
    if (r?.ok && r.data.already) { onChange(); return null; }
    if (r?.ok && r.data.code) return r.data.code;
    setErr(r?.data?.error || T("Could not open the payment. Please try again.", "Payment नहीं खुला। दोबारा try करें।"));
    return null;
  };
  const copy = async () => { try { await navigator.clipboard.writeText(p.url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the link is shown */ } };
  const share = `https://wa.me/?text=${encodeURIComponent(T(`See the website preview: ${p.url}`, `Website का preview देखें: ${p.url}`))}`;
  // The preview's plan first; the other one under it.
  const plans: SitePkg[] = p.plan === "site_premium" ? ["site_premium", "site_standard"] : ["site_standard", "site_premium"];
  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-3xl grad-brand p-6 text-center text-white shadow-float">
        {!p.made ? (
          p.building ? (<>
            <LoaderCircle className="mx-auto h-9 w-9 animate-spin" />
            <h1 className="mt-3 text-2xl font-extrabold">{T("Your free preview is being made", "आपका free preview बन रहा है")}</h1>
            <p className="mt-1 text-sm text-white/90">{T("About a minute. It shows here the moment it is ready.", "लगभग एक मिनट। तैयार होते ही यहीं दिखेगा।")}</p>
          </>) : (<>
            <h1 className="text-2xl font-extrabold">{T("Your preview could not be made", "आपका preview नहीं बन पाया")}</h1>
            <button type="button" onClick={() => void again()} disabled={busy} className="mt-3 inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-base font-bold text-[#12144a] disabled:opacity-60">
              {busy && <LoaderCircle className="h-5 w-5 animate-spin" />} {T("Try again", "दोबारा try करें")}
            </button>
          </>)
        ) : p.ended ? (<>
          <h1 className="text-2xl font-extrabold">{T("Your preview has ended", "आपका preview खत्म हो गया")}</h1>
          <p className="mt-1 text-sm text-white/90">{T("Your website is kept for you. Pay and this same website goes live at once.", "आपकी website आपके लिए रखी है। Payment करते ही यही website तुरंत live हो जाएगी।")}</p>
        </>) : (<>
          <h1 className="text-2xl font-extrabold">{T("Your preview is ready", "आपका preview तैयार है")}<HelpTip e={HELP_SITE.preview} hi={hi} /></h1>
          <p className="mt-1 text-sm text-white/90">{T(`Only people with this link can see it. ${p.daysLeft} day${p.daysLeft === 1 ? "" : "s"} left — pay and it goes live at once.`, `ये सिर्फ़ इस link से दिखता है। ${p.daysLeft} दिन बाकी — payment करते ही तुरंत live।`)}</p>
          <a href={p.url} target="_blank" rel="noreferrer" className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-base font-bold text-[#12144a]"><Eye className="h-5 w-5" /> {T("Open my preview", "मेरा preview खोलें")}</a>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => void copy()} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/15 py-2.5 text-sm font-semibold"><Copy className="h-4 w-4" /> {copied ? T("Copied", "Copy हो गया") : T("Copy link", "Link copy करें")}</button>
            <a href={share} target="_blank" rel="noreferrer" className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/15 py-2.5 text-sm font-semibold"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
          </div>
        </>)}
      </section>
      <section className="space-y-3 rounded-3xl border border-border bg-surface p-4 shadow-card">
        <p className="text-sm font-bold">{T("Pay and go live now", "अभी payment करके live करें")}<HelpTip e={HELP_SITE.payLive} hi={hi} /></p>
        {plans.map((pkg) => (
          <PayRequestButton key={pkg} code="" getCode={codeFor(pkg)} amountPaise={SITE_PKG[pkg].amount} hi={hi} onPaid={onChange}
            label={pkg === "site_premium" ? T(`Premium — ${rupees(SITE_PKG.site_premium.amount)} / year`, `Premium — ${rupees(SITE_PKG.site_premium.amount)} / साल`) : T(`Standard — ${rupees(SITE_PKG.site_standard.amount)} / year`, `Standard — ${rupees(SITE_PKG.site_standard.amount)} / साल`)}
            buttonClass={`inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-base font-bold disabled:opacity-60 ${pkg === p.plan ? "grad-brand text-white" : "border-2 border-[#12144a] bg-surface text-ink"}`} />
        ))}
        <p className="text-xs text-muted">{T("Standard: up to 5 pages. Premium: a page for every product, its own design, installable as an app.", "Standard: 5 pages तक। Premium: हर product का अपना page, अलग design, app की तरह install।")}</p>
        {err && <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger">{err}</p>}
        <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-muted"><ShieldCheck className="h-3.5 w-3.5 shrink-0 text-good" /> {T("Secure payment by Razorpay · one payment for the year, no autopay", "Razorpay से सुरक्षित payment · साल का एक payment, autopay नहीं")}</p>
      </section>
    </div>
  );
}

/** Card & Website with no card yet: the preview, when there is one (nothing otherwise). */
export function SitePreviewSlot({ hi }: { hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [o, setO] = useState<OrderState | null>(null);
  useEffect(() => {
    let off = false;
    void api<OrderState>("/api/site/order").then((r) => { if (!off && r.ok) setO(r.data); }).catch(() => undefined);
    return () => { off = true; };
  }, []);
  const p = o?.stage === "preview" ? o.preview : null;
  if (!p) return null;
  return (
    <section className="space-y-2 rounded-2xl border-2 border-brand/40 bg-brand-soft/30 p-4">
      <p className="text-base font-bold">{p.made ? (p.ended ? T("Your preview has ended — pay to make it live", "आपका preview खत्म — live करने के लिए payment करें") : T("Your preview is ready — open it", "आपका preview तैयार है — खोलकर देखें")) : T("Your free preview is being made", "आपका free preview बन रहा है")}<HelpTip e={HELP_SITE.preview} hi={hi} /></p>
      {p.made && !p.ended && <p className="text-xs text-muted">{T(`${p.daysLeft} day${p.daysLeft === 1 ? "" : "s"} left. Pay and it goes live at once.`, `${p.daysLeft} दिन बाकी। Payment करते ही तुरंत live।`)}</p>}
      <div className="flex flex-wrap gap-2">
        {p.made && !p.ended && <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl bg-[#12144a] px-4 py-2.5 text-sm font-semibold text-white"><Eye className="h-4 w-4" /> {T("Open my preview", "मेरा preview खोलें")}</a>}
        <Link href="/poster/site/order" className="inline-flex items-center rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white">{T("Pay and go live", "Payment करके live करें")}</Link>
      </div>
    </section>
  );
}
