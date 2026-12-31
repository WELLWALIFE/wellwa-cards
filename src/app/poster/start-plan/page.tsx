"use client";
// Where "Start with …" lands after sign-up or login (owner, 16 Oct 2026). The page shows the plan and its price, and
// the payment opens only when the person taps "Pay ₹…" (26 Dec 2026: it used to open by itself the moment the page loaded, before
// anybody had read what they were paying for). When the payment goes through the card set-up opens.
import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { SubscribeButton } from "@/components/subscribe-button";
import { SAAS_PLANS, rupees, NO_LOCK_IN } from "@/lib/billing";
import { useT } from "@/lib/poster-i18n";

function StartPlan() {
  const router = useRouter();
  const premium = useSearchParams().get("plan") === "premium";
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const month = rupees(SAAS_PLANS.growth.amount);
  // An old "Start with Premium" link: Premium is a website plan by the year now (owner, 26 Dec 2026).
  useEffect(() => { if (premium) router.replace("/poster/site/plans"); }, [premium, router]);
  if (premium) return null;
  return (
    <div className="mx-auto max-w-md space-y-5 py-12 text-center">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted">{T("You chose", "आपने चुना")}</p>
      <h1 className="text-2xl font-bold">{T("Growth Plan", "Growth Plan")}</h1>
      <div className="rounded-2xl border border-border bg-surface p-4 text-left text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-muted">{T("Every month", "हर महीने")}</span>
          <span className="text-xl font-extrabold">{month}</span>
        </div>
        <p className="mt-2 text-xs text-muted">{T("GST included. Paid by autopay every month: you approve it once in your UPI app or with your card.", "GST शामिल। हर महीने autopay से: एक बार अपने UPI app या card से मंज़ूरी देनी होती है।")}</p>
        <p className="mt-1 text-xs text-muted">{hi ? NO_LOCK_IN.shortHi : NO_LOCK_IN.short}.</p>
      </div>
      <SubscribeButton tier="growth" onDone={() => router.replace("/poster/setup/all")} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl grad-brand py-4 text-base font-semibold text-white disabled:opacity-60">
        {T(`Pay ${month}`, `${month} का payment करें`)}
      </SubscribeButton>
      <p className="text-xs text-muted">{T("Nothing is charged until you tap Pay and approve it.", "Pay दबाकर मंज़ूरी देने तक कोई पैसा नहीं कटता।")}</p>
      <Link href="/poster/welcome" className="block text-sm font-semibold text-muted underline underline-offset-2">{T("Not now", "अभी नहीं")}</Link>
    </div>
  );
}

export default function StartPlanPage() {
  return <Suspense fallback={null}><StartPlan /></Suspense>;
}
