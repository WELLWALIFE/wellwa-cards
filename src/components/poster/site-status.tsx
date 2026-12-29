"use client";
// The website's state, said plainly on top of the editor (moved here from the old Card & Website page, 29 Dec 2026): paused by
// Shubhora, being made (with "it is live now"), or its Premium design being prepared. Nothing when the website is simply on.
import { Pause } from "lucide-react";
import { LiveNowButton } from "@/components/poster/site-making";
import { advancedPending, readyText, sitePaused, sitePending } from "@/lib/site-ready";

export function SiteStatusStrip({ site, hi, className = "" }: { site: unknown; hi: boolean; className?: string }) {
  const T = (en: string, h: string) => (hi ? h : en);
  if (sitePaused(site)) return (
    <section className={`flex items-start gap-3 rounded-2xl border border-amber/50 bg-amber/10 p-3.5 ${className}`} id="site-paused">
      <Pause className="mt-0.5 h-5 w-5 shrink-0 text-amber" />
      <span className="min-w-0"><b className="block text-sm">{T("Your website is paused", "आपकी website अभी रुकी हुई है")}</b>
        <span className="block text-xs text-muted">{T("Shubhora has put it on hold for now — visitors see your card. It comes back as soon as it is resumed; for help, write to support.", "Shubhora ने इसे अभी रोका है — आने वाले आपका card देखते हैं। चालू होते ही लौट आएगी; मदद के लिए support को लिखें।")}</span></span>
    </section>
  );
  const making = sitePending(site), makingAdv = making ? null : advancedPending(site);
  if (!making && !makingAdv) return null;
  return (
    <section className={`flex items-start gap-3 rounded-2xl border border-amber/40 bg-amber/10 p-3.5 ${className}`}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber/20 text-xl" aria-hidden="true">🛠️</span>
      <span className="min-w-0 flex-1">
        <b className="block text-sm">{making ? T("Your website is being made", "आपकी website बन रही है") : T("Your Premium website is being prepared", "आपकी Premium website तैयार हो रही है")}</b>
        <span className="block text-xs text-muted">{T("Ready within 24–48 hours", "24–48 घंटे में तैयार")} · {readyText((making ?? makingAdv)!, hi)}. {T("We will WhatsApp you the moment it is live.", "Live होते ही WhatsApp पर बताएँगे।")}</span>
        {making && <LiveNowButton hi={hi} className="mt-3" onLive={() => window.location.reload()} />}
      </span>
    </section>
  );
}
