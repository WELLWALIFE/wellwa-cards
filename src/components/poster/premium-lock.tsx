"use client";
// A paid feature on a free account: shown where it lives, with a small 🔒 Standard tag; a tap opens one sheet
// that says what the Standard plan gives and takes the person to the plan (owner's call, 3 Oct 2026: locks on the item,
// never on the whole page, never in the middle of the set-up).
import { useState } from "react";
import { GROWTH_ITEMS, GROWTH_ITEMS_HI, NO_LOCK_IN } from "@/lib/billing";
import Link from "next/link";
import { Lock, Sparkles, X } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { usePlan } from "@/lib/plan";
import { SubscribeButton } from "@/components/subscribe-button";

export const PREMIUM_LINES = { en: GROWTH_ITEMS, hi: GROWTH_ITEMS_HI };

/** The sheet: what the Standard plan gives, and the way to it. */
export function PremiumSheet({ feature, onClose }: { feature?: string; onClose: () => void }) {
  const { lang } = useT();
  const hi = lang === "hi";
  // Razorpay opens right here (owner's call, 4 Oct 2026: "jahan bhi subscription hai, Razorpay se"): the mandate is
  // approved in the person's UPI app, the plan is re-read and the lock opens without leaving the screen.
  const { refresh } = usePlan();
  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl bg-surface p-4 shadow-float sm:max-h-[90dvh] sm:rounded-2xl">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl grad-brand text-white"><Sparkles className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold">{feature ? (hi ? `${feature} — Growth Plan में` : `${feature} — with the Growth Plan`) : "Growth Plan"}</p>
            <p className="text-xs text-muted">{hi ? `₹2,999 / महीना (GST सहित) · ${NO_LOCK_IN.shortHi}` : `₹2,999 a month, GST included · ${NO_LOCK_IN.short}`}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface2"><X className="h-5 w-5" /></button>
        </div>
        <ul className="mt-3 space-y-1.5 text-sm">
          {(hi ? PREMIUM_LINES.hi : PREMIUM_LINES.en).map((l) => <li key={l} className="flex gap-2"><span className="text-good">✓</span><span>{l}</span></li>)}
        </ul>
        <div className="mt-4">
          <SubscribeButton tier="growth" className="inline-flex w-full items-center justify-center gap-2 rounded-2xl grad-brand py-3.5 text-base font-semibold text-white disabled:opacity-60" onDone={() => { void refresh(); onClose(); }}>{hi ? "Growth Plan लें — UPI / card से" : "Get the Growth Plan — pay by UPI / card"}</SubscribeButton>
        </div>
        <p className="mt-2 text-center text-[11px] text-muted">{hi ? "आपका card वैसे ही चलता रहेगा।" : "Your card keeps running as it is."} · <Link href="/poster/plan" className="font-semibold text-brand-ink underline">{hi ? "सभी plans" : "All plans"}</Link></p>
      </div>
    </div>
  );
}

/** A row that needs the Standard plan: on a free account it carries the tag and opens the sheet; on a paid one `children` runs as is. */
export function PremiumGate({ locked, feature, children, className = "" }: { locked: boolean; feature: string; children: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!locked) return <>{children}</>;
  return (
    <>
      <div className={`relative ${className}`} onClickCapture={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}>
        <div className="pointer-events-none opacity-80">{children}</div>
        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#12144a] px-2 py-0.5 text-[10px] font-bold text-[#ffd54a]"><Lock className="h-3 w-3" /> Growth Plan</span>
      </div>
      {open && <PremiumSheet feature={feature} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The upgrade card for Home and Card & Website: sells Standard (Starter is no longer sold). */
export function PremiumCard({ compact = false }: { compact?: boolean }) {
  const { lang } = useT();
  const hi = lang === "hi";
  const { refresh } = usePlan();
  return (
    <div className="rounded-2xl bg-[#12144a] p-4 text-white">
      <p className="flex items-center gap-2 text-base font-bold"><Sparkles className="h-4 w-4 text-[#ffd54a]" /> {hi ? "Growth Plan — रोज़ के poster, WhatsApp AI और CRM" : "Growth Plan — daily posters, WhatsApp AI and CRM"}</p>
      {!compact && <p className="mt-1 text-xs text-white/80">{hi ? "₹2,999 / महीना: रोज़ का poster, Facebook-Instagram पर अपने-आप post, WhatsApp AI, CRM और Google review के जवाब।" : "₹2,999 a month: daily posters, Facebook and Instagram auto-post, WhatsApp AI, CRM and Google review replies."}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <SubscribeButton tier="growth" className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-[#12144a] disabled:opacity-60" onDone={() => { void refresh(); }}>{hi ? "₹2,999 / महीना · Growth Plan लें" : "₹2,999 a month · get the Growth Plan"}</SubscribeButton>
        <Link href="/poster/plan" className="text-xs font-semibold text-white/80 underline">{hi ? "सभी plans" : "All plans"}</Link>
      </div>
      {/* The website is a plan of its own, by the year (owner, 26 Dec 2026: the same plans as the Pricing page). */}
      <div className="mt-3 border-t border-white/15 pt-3">
        <p className="text-sm font-bold">{hi ? "Website चाहिए?" : "Need a website?"}</p>
        <p className="mt-1 text-xs text-white/80">{hi ? "Website Standard ₹2,999 / साल · Website Premium ₹5,999 / साल। Digital card साथ में।" : "Website Standard ₹2,999 a year · Website Premium ₹5,999 a year. The digital card comes with it."}</p>
        <Link href="/poster/site/plans" className="mt-2 inline-flex items-center rounded-full bg-[#ffd54a] px-3.5 py-1.5 text-sm font-semibold text-[#12144a]">{hi ? "Website के plan देखें" : "See website plans"}</Link>
      </div>
    </div>
  );
}
