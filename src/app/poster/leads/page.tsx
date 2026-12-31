"use client";
// Bookings, AI phone calls and the WhatsApp link inside the phone shell (the dashboard's WhatsApp screen runs as-is: cookie
// session, PlanProvider from the app layout). The two other tabs this page had are gone (31 Dec 2026): Customers is the CRM
// (/poster/crm) and "Teach bot" is a part of AI Training (/poster/ai#ai-learn). The plain address and ?tab=leads / ?tab=learn
// still open: alerts and old messages carry them.
import { ConnectConsent } from "@/components/poster/connect-consent";
import { Suspense, useEffect, useState, type MouseEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import WhatsappPage from "@/app/(dashboard)/whatsapp/page";
import { isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { canGoBackInApp } from "@/lib/nav-back";
import { BackPill } from "@/components/poster/back-bar";
import { Bookings } from "@/components/poster/bookings";
import { PhoneCalls } from "@/components/poster/phone-calls";

import { appPath } from "@/lib/poster-sections";

const TABS = ["bookings", "phone", "wa"] as const;
type Tab = (typeof TABS)[number];
const isTab = (q: string | null): q is Tab => (TABS as readonly string[]).includes(q ?? "");
/** A tab that moved: where it lives today. No tab at all = Customers, as before. */
const movedTo = (q: string | null) => (q === "learn" ? "/poster/ai#ai-learn" : "/poster/crm");

function LeadsTab() {
  const router = useRouter();
  const { t } = useT();
  // The tab in the address (Connections → WhatsApp opens ?tab=wa) must win, also after hydration and when only the
  // query changes on an already open page (seen live, 2 Oct 2026: ?tab=wa showed the CRM).
  const wantedTab = useSearchParams().get("tab");
  const [tab, setTab] = useState<Tab | null>(() => {
    try { const q = new URLSearchParams(window.location.search).get("tab"); return isTab(q) ? q : null; } catch { return null; }
  });
  const [ready, setReady] = useState(false);
  useEffect(() => { setTab(isTab(wantedTab) ? wantedTab : null); }, [wantedTab]);
  // This page has no Back row of its own. But Connections → WhatsApp opens it at ?tab=wa from another screen: then Back must be there
  // (the phone app has no browser Back). A push-notification link opens it fresh (no earlier screen): no Back row.
  const [cameFrom, setCameFrom] = useState(false);
  useEffect(() => { setCameFrom(!!wantedTab && canGoBackInApp()); }, [wantedTab]);
  // replace, not push: Back from the login screen must not land here and bounce straight back to it.
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(`/poster/leads${window.location.search}`)}`); return; } setReady(true); })(); }, [router]);
  useEffect(() => { if (ready && !isTab(wantedTab)) router.replace(movedTo(wantedTab)); }, [ready, wantedTab, router]);
  if (!ready || !tab) return <div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const hi = t.tabMore === "मेरा";
  return (
    <div className="space-y-3">
      {cameFrom && <BackPill fallback="/poster/connect" className="-ml-1" />}
      <div className="inline-flex rounded-full border border-border bg-surface p-0.5 text-sm font-semibold">
        {TABS.map((k) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-full px-3 py-1.5 ${tab === k ? "grad-brand text-white" : "text-muted"}`}>{k === "bookings" ? (hi ? "बुकिंग" : "Bookings") : k === "phone" ? (hi ? "फ़ोन" : "Phone") : t.waTab}</button>
        ))}
      </div>
      {tab === "wa" && <Link href="/poster/connect" className="block text-xs font-semibold text-brand-ink">🔗 {hi ? "सारे connections (Facebook, Instagram, Google) →" : "All connections (Facebook, Instagram, Google) →"}</Link>}
      {tab === "wa" && <ConnectConsent kind="whatsapp" />}
      {/* The how-to sits next to the QR / code itself now (owner, 22 Nov 2026: too much text above it pushed the code off screen). */}
      <div className="poster-embed" onClickCapture={(e: MouseEvent<HTMLDivElement>) => { const a = (e.target as HTMLElement).closest("a"); const to = a && a.target !== "_blank" ? appPath(a.getAttribute("href") ?? "") : null; if (to) { e.preventDefault(); router.push(to); } }}>{tab === "wa" ? <WhatsappPage /> : null}</div>
      {tab === "bookings" && <Bookings />}
      {tab === "phone" && <PhoneCalls />}
    </div>
  );
}

export default function LeadsPage() {
  return <Suspense fallback={<div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><LeadsTab /></Suspense>;
}
