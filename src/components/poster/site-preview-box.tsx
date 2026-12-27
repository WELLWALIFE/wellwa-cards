"use client";
// The free website preview on the owner's screens (Part 5, 18 Dec 2026 — lib/site-preview.ts): the order page and Card & Website.
//   made → "Your preview is ready": open it, copy / WhatsApp the private link, "I like it, confirm" or "See another design" (the next template
//   of the same work: no AI). Only after the confirm the payment shows (owner, 27 Dec 2026), Premium and nothing else; the website goes live 24-48 hours later.
//   Ended → pay; failed → Try again.
import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Copy, Eye, LoaderCircle, MessageCircle, Palette, ShieldCheck } from "lucide-react";
import { PayRequestButton } from "@/components/poster/pay-request";
import { api } from "@/lib/poster-client";
import { rupees } from "@/lib/billing";
import { PREVIEW_PKG, SITE_PKG, type OrderState, type SitePkg } from "@/lib/site-order";
import { HelpTip } from "@/components/poster/field-help";
import { HELP_SITE } from "@/lib/help-texts";

export function SitePreviewBox({ o, hi, onChange }: { o: OrderState; hi: boolean; onChange: () => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const p = o.preview;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const [next, setNext] = useState(false);
  // Confirmed on this phone, for THIS design (another design asks again).
  const okKey = p ? `${p.url}#${p.design?.n ?? 0}` : "";
  const [ok, setOk] = useState(() => { try { return localStorage.getItem("shubhora.preview-ok") ?? ""; } catch { return ""; } });
  if (!p) return null;
  const confirmed = ok === okKey || p.ended || !p.made;
  const confirmIt = () => { try { localStorage.setItem("shubhora.preview-ok", okKey); } catch { /* asked again next time */ } setOk(okKey); };
  const another = async () => {
    setNext(true); setErr("");
    const r = await api<{ ok?: boolean; error?: string }>("/api/site/preview", { method: "POST", json: { op: "next", lang: hi ? "hi" : "en" } }).catch(() => null);
    setNext(false);
    if (r?.ok && r.data.ok) onChange(); else setErr(r?.data?.error || T("Could not change it now. Please try again.", "अभी नहीं बदला। दोबारा try करें।"));
  };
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
  const price = rupees(SITE_PKG[PREVIEW_PKG].amount);
  const gives = hi
    ? ["हर product या काम का अपना page", "Google और AI search पर", "App की तरह install होती है", "AI chat, जो visitors को जवाब देता है", "Digital card और QR साथ में"]
    : ["A page of its own for every product or service", "On Google and AI search", "Installs like an app", "An AI chat that answers visitors", "Digital card and QR with it"];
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
          <p className="mt-1 text-sm text-white/90">{T("Your website is kept for you. Pay and this same website goes live in 24 to 48 hours.", "आपकी website आपके लिए रखी है। Payment के बाद यही website 24 से 48 घंटे में live हो जाएगी।")}</p>
        </>) : (<>
          <h1 className="text-2xl font-extrabold">{T("Your preview is ready", "आपका preview तैयार है")}<HelpTip e={HELP_SITE.preview} hi={hi} /></h1>
          <p className="mt-1 text-sm text-white/90">{T(`Only people with this link can see it. ${p.daysLeft} day${p.daysLeft === 1 ? "" : "s"} left.`, `ये सिर्फ़ इस link से दिखता है। ${p.daysLeft} दिन बाकी।`)}</p>
          <a href={p.url} target="_blank" rel="noreferrer" className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-base font-bold text-[#12144a]"><Eye className="h-5 w-5" /> {T("Open my preview", "मेरा preview खोलें")}</a>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => void copy()} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/15 py-2.5 text-sm font-semibold"><Copy className="h-4 w-4" /> {copied ? T("Copied", "Copy हो गया") : T("Copy link", "Link copy करें")}</button>
            <a href={share} target="_blank" rel="noreferrer" className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/15 py-2.5 text-sm font-semibold"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
          </div>
        </>)}
      </section>
      {p.made && !p.ended && (
        <section className="space-y-2.5 rounded-3xl border border-border bg-surface p-4 shadow-card">
          {confirmed ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-good"><CheckCircle2 className="h-5 w-5 shrink-0" /> {T("You confirmed this design", "आपने ये design confirm किया है")}</p>
          ) : (<>
            <p className="text-sm font-bold">{T("Do you like it?", "कैसा लगा?")}{p.design && p.design.of > 1 && <span className="font-normal text-muted"> · {T(`design ${p.design.n + 1} of ${p.design.of}`, `design ${p.design.n + 1} / ${p.design.of}`)}</span>}</p>
            <button type="button" onClick={confirmIt} disabled={next} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-good py-3.5 text-base font-bold text-white disabled:opacity-60"><CheckCircle2 className="h-5 w-5" /> {T("I like it, confirm", "पसंद है, confirm करें")}</button>
          </>)}
          {(!p.design || p.design.of > 1) && (
            <button type="button" onClick={() => void another()} disabled={next} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-border bg-surface py-3 text-sm font-semibold disabled:opacity-60">
              {next ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Palette className="h-4 w-4" />} {T("See another design", "दूसरा design देखें")}
            </button>
          )}
          <Link href={`/poster/onboard?step=trade&back=${encodeURIComponent("/poster/site/order?again=1")}`} className="block text-center text-sm font-semibold text-brand-ink underline underline-offset-2">{T("Change my details", "मेरी details बदलें")}</Link>
          <p className="text-center text-xs text-muted">{p.design && p.design.of > 1 ? T("After the payment you get all 12 designs of your work. The design, every word, photo and price can be changed any time.", "Payment के बाद आपके काम के पूरे 12 design मिलते हैं। Design, हर शब्द, photo और दाम कभी भी बदल सकते हैं।") : T("Every word, photo and price can be changed later.", "हर शब्द, photo और दाम बाद में बदल सकते हैं।")}</p>
          {err && <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger">{err}</p>}
        </section>
      )}
      {confirmed && <section className="space-y-3 rounded-3xl border border-border bg-surface p-4 shadow-card">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-base font-bold">Website Premium<HelpTip e={HELP_SITE.payLive} hi={hi} /></p>
          <p className="shrink-0 text-xl font-extrabold">{price}<span className="text-xs font-semibold text-muted"> {T("/ year", "/ साल")}</span></p>
        </div>
        <ul className="space-y-1.5">{gives.map((g) => <li key={g} className="flex items-start gap-2 text-sm"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-good" /> {g}</li>)}</ul>
        <PayRequestButton code="" getCode={codeFor(PREVIEW_PKG)} amountPaise={SITE_PKG[PREVIEW_PKG].amount} hi={hi} onPaid={onChange}
          label={T(`Pay ${price} and go live`, `${price} देकर live करें`)}
          buttonClass="inline-flex w-full items-center justify-center gap-2 rounded-2xl grad-brand px-4 py-3.5 text-base font-bold text-white disabled:opacity-60" />
        {err && <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger">{err}</p>}
        <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-muted"><ShieldCheck className="h-3.5 w-3.5 shrink-0 text-good" /> {T("Secure payment by Razorpay · one payment for the year, no autopay", "Razorpay से सुरक्षित payment · साल का एक payment, autopay नहीं")}</p>
        <p className="text-center text-xs text-muted">{T("Your website goes live in 24 to 48 hours after the payment.", "Payment के बाद website 24 से 48 घंटे में live।")}</p>
      </section>}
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
      {p.made && !p.ended && <p className="text-xs text-muted">{T(`${p.daysLeft} day${p.daysLeft === 1 ? "" : "s"} left. Like it? Confirm it and pay.`, `${p.daysLeft} दिन बाकी। पसंद आए तो confirm करके payment करें।`)}</p>}
      <div className="flex flex-wrap gap-2">
        {p.made && !p.ended && <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl bg-[#12144a] px-4 py-2.5 text-sm font-semibold text-white"><Eye className="h-4 w-4" /> {T("Open my preview", "मेरा preview खोलें")}</a>}
        <Link href="/poster/site/order" className="inline-flex items-center rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white">{p.made && !p.ended ? T("Confirm or change it", "Confirm करें या बदलें") : T("Pay and go live", "Payment करके live करें")}</Link>
      </div>
    </section>
  );
}
