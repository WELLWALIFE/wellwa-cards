"use client";
// Video — the one door (owner, 20 Oct 2026: "video wala part bahut mushkil hai; bilkul simple, jo koi bhi bana sake"; 29 Dec 2026:
// "बंदे को क्लियरली समझ आना चाहिए कि यहाँ करो या वहाँ करो"). Every kind of video stands here ONCE, each with what it is, who it
// is for, length and cost — the same words as the box on its own screen (components/poster/video-about.tsx). The second list
// that lived on /poster/videos/all is gone.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Coins } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { VideoGuide } from "@/components/poster/video-guide";
import { VIDEO_ABOUT, VIDEO_ORDER, type VideoKind } from "@/components/poster/video-about";

const RAISED = "rounded-2xl border bg-surface shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_14px_34px_-14px_rgba(24,40,110,0.35)] transition hover:-translate-y-0.5 hover:shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_18px_38px_-14px_rgba(24,40,110,0.45)]";
// One short line that tells the kinds apart at a glance.
const PICK: Record<VideoKind, [string, string]> = {
  reel: ["For posting every day", "रोज़ डालने के लिए"],
  product: ["To sell one product", "एक product बेचने के लिए"],
  pro: ["A TV-style ad, filmed by AI", "TV जैसा ad, AI का film किया"],
  words: ["Your own words, spoken", "आपके अपने शब्द, बोले हुए"],
  long: ["To explain, 1–10 minutes", "समझाने के लिए, 1–10 मिनट"],
  jingle: ["A tune, not a video", "धुन, video नहीं"],
};

export default function VideoDoor() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const [credits, setCredits] = useState<number | null>(null);
  useEffect(() => { fetch("/api/media/jobs", { cache: "no-store" }).then((x) => x.json()).then((r) => { if (typeof r.credits === "number") setCredits(r.credits); }).catch(() => {}); }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster/create")} aria-label={hi ? "पीछे" : "Back"} className="text-muted"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="flex-1 text-lg font-bold">Video</h1>
        {credits !== null && <Link href="/poster/plan?go=credits" className="inline-flex items-center gap-1.5 rounded-full bg-surface2 px-3 py-1.5 text-xs font-semibold"><Coins className="h-3.5 w-3.5 text-brand" /> {credits} credits</Link>}
      </div>
      <p className="text-sm text-muted">{hi ? "पाँच तरह के video और एक धुन। हर एक के नीचे लिखा है कि वह क्या है और कब चुनें।" : "Five kinds of video and one tune. Under each: what it is and when to pick it."}</p>

      <VideoGuide hi={hi} />

      <div className="grid gap-3 sm:grid-cols-2">
        {VIDEO_ORDER.map((k, i) => { const a = VIDEO_ABOUT[k]; return (
          <Link key={k} href={a.href} className={`${RAISED} flex flex-col gap-2 p-4 ${i === 0 ? "border-brand" : "border-border"}`}>
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-2xl">{a.emoji}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold leading-tight">{hi ? a.hi : a.en}</p>
                <p className="text-xs font-semibold text-brand-ink">{PICK[k][hi ? 1 : 0]}</p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
            </div>
            <p className="text-xs leading-relaxed text-muted">{hi ? a.whatHi : a.whatEn}</p>
            <p className="mt-auto rounded-lg bg-surface2 px-2.5 py-1.5 text-[11px] font-medium">{hi ? a.factsHi : a.factsEn}</p>
          </Link>
        ); })}
      </div>
      <p className="text-[11px] text-muted">{hi ? "Credits बनाने से पहले दिखते हैं। जो video न बने, उसके पूरे credits वापस।" : "Credits are shown before you make it. A video that fails is refunded in full."}</p>
    </div>
  );
}
