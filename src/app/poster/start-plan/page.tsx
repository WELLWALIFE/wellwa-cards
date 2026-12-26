"use client";
// Where "Start with Standard / Premium" lands after sign-up or login (owner, 16 Oct 2026). The page shows the plan and its price, and
// the payment opens only when the person taps "Pay ₹…" (26 Dec 2026: it used to open by itself the moment the page loaded, before
// anybody had read what they were paying for). When the payment goes through the card set-up opens.
import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { SubscribeButton } from "@/components/subscribe-button";
import { PREMIUM_FIRST_PAISE, SAAS_PLANS, rupees, NO_LOCK_IN } from "@/lib/billing";
import { useT } from "@/lib/poster-i18n";

function StartPlan() {
  const router = useRouter();
  const premium = useSearchParams().get("plan") === "premium";
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const month = rupees(SAAS_PLANS.growth.amount), first = rupees(premium ? PREMIUM_FIRST_PAISE : SAAS_PLANS.growth.amount);
  return (
    <div className="mx-auto max-w-md space-y-5 py-12 text-center">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted">{T("You chose", "आपने चुना")}</p>
      {/* "Standard plan", a month: never to be read as the Standard WEBSITE, which is the same amount for a year (lib/site-order.ts). */}
      <h1 className="text-2xl font-bold">{premium ? T("Premium plan", "Premium plan") : T("Standard plan", "Standard plan")}</h1>
      <div className="rounded-2xl border border-border bg-surface p-4 text-left text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-muted">{premium ? T("First month", "पहला महीना") : T("Every month", "हर महीने")}</span>
          <span className="text-xl font-extrabold">{first}</span>
        </div>
        {premium && <div className="mt-1.5 flex items-baseline justify-between gap-3"><span className="text-muted">{T("From the 2nd month, every month", "दूसरे महीने से, हर महीने")}</span><span className="font-bold">{month}</span></div>}
        <p className="mt-2 text-xs text-muted">{T("GST included. Paid by autopay every month: you approve it once in your UPI app or with your card.", "GST शामिल। हर महीने autopay से: एक बार अपने UPI app या card से मंज़ूरी देनी होती है।")}</p>
        <p className="mt-1 text-xs text-muted">{hi ? NO_LOCK_IN.shortHi : NO_LOCK_IN.short}.</p>
      </div>
      <SubscribeButton tier="growth" premium={premium} onDone={() => router.replace("/poster/onboard")} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl grad-brand py-4 text-base font-semibold text-white disabled:opacity-60">
        {T(`Pay ${first}`, `${first} का payment करें`)}
      </SubscribeButton>
      <p className="text-xs text-muted">{T("Nothing is charged until you tap Pay and approve it.", "Pay दबाकर मंज़ूरी देने तक कोई पैसा नहीं कटता।")}</p>
      <Link href="/poster/welcome" className="block text-sm font-semibold text-muted underline underline-offset-2">{T("Not now", "अभी नहीं")}</Link>
    </div>
  );
}

export default function StartPlanPage() {
  return <Suspense fallback={null}><StartPlan /></Suspense>;
}
