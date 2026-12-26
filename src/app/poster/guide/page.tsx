"use client";
// "How to" guides, the list (final review, 26 Dec 2026: /poster/guide itself opened the bare "404" page; only /poster/guide/<topic>
// existed). One row per guide of guide/[topic]/page.tsx: keep the two in step (guide-list.test.mjs fails when a topic is missing here).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { SupportLine } from "@/components/support-line";
import { InstallAppButton } from "@/components/install-app";

const TOPICS = [
  { key: "facebook", emoji: "📘", en: "How to create a Facebook Page", hi: "Facebook Page कैसे बनाएँ", enLine: "For a shop that has no Facebook Page yet. Five small steps.", hiLine: "जिस दुकान का अभी Facebook Page नहीं है, उसके लिए। पाँच छोटे step।" },
  { key: "instagram", emoji: "📸", en: "Make Instagram professional & link it to your Page", hi: "Instagram को Professional बनाएँ और Page से जोड़ें", enLine: "Needed once, so your posters can go to Instagram too.", hiLine: "एक बार करना है, ताकि आपके poster Instagram पर भी जा सकें।" },
  { key: "whatsapp", emoji: "💬", en: "How to link WhatsApp and turn on the AI", hi: "WhatsApp कैसे जोड़ें और AI कैसे चालू करें", enLine: "So customers on WhatsApp get an answer even when you are busy.", hiLine: "ताकि आप busy हों तब भी WhatsApp पर ग्राहक को जवाब मिले।" },
] as const;

export default function GuideListPage() {
  const { lang } = useT(); const hi = lang !== "en";
  const router = useRouter();
  const T = (en: string, h: string) => (hi ? h : en);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster")} className="text-muted" aria-label={T("Back", "पीछे")}><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="text-lg font-bold">{T("Help", "मदद")}</h1>
      </div>
      <p className="text-sm text-muted">{T("Step by step, in simple words. Tap the one you need.", "एक-एक step, आसान शब्दों में। जो चाहिए उस पर tap करें।")}</p>
      <div className="space-y-2">
        {TOPICS.map((t) => (
          <Link key={t.key} href={`/poster/guide/${t.key}`} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5">
            <span className="text-2xl" aria-hidden>{t.emoji}</span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink">{hi ? t.hi : t.en}</span><span className="mt-0.5 block text-xs text-muted">{hi ? t.hiLine : t.enLine}</span></span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
          </Link>
        ))}
      </div>
      {/* Where to ask, and when the answer comes (launch plan E8). */}
      <SupportLine hi={hi} />
      {/* Draws nothing once the app is installed. */}
      <div className="overflow-hidden rounded-2xl border border-border bg-surface empty:hidden"><InstallAppButton variant="row" hi={hi} /></div>
    </div>
  );
}
