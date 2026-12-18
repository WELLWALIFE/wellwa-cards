"use client";
// "AI asks how to make it" (owner, 18 Dec 2026, after the Scalio review): two quick questions with buttons, then the right
// maker opens already set. A reel for Status / Instagram is visual (cheapest, no presenter); an ad can have a person talking.
import { useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { reelCredits } from "@/lib/media/ad-pricing";

type Goal = "" | "social" | "ad";
export function VideoGuide({ hi }: { hi: boolean }) {
  const [goal, setGoal] = useState<Goal>("");
  const chip = "rounded-xl border-2 border-border bg-surface px-3 py-2.5 text-left text-sm font-semibold hover:border-brand";
  return (
    <div className="rounded-2xl border border-ai/30 bg-ai-soft/30 p-3.5 space-y-2.5">
      <p className="flex items-center gap-1.5 text-sm font-bold text-ai"><Sparkles className="h-4 w-4" /> {hi ? "समझ नहीं आ रहा? AI से पूछिए" : "Not sure? Let the AI ask"}</p>
      <p className="text-sm font-semibold">{hi ? "Video किसलिए चाहिए?" : "What is the video for?"}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setGoal("social")} className={`${chip} ${goal === "social" ? "border-brand bg-brand-soft" : ""}`}>📱 {hi ? "Status / Instagram पर डालने" : "For Status / Instagram"}</button>
        <button type="button" onClick={() => setGoal("ad")} className={`${chip} ${goal === "ad" ? "border-brand bg-brand-soft" : ""}`}>📣 {hi ? "Ad — ग्राहक लाने / बेचने" : "An ad — to get customers"}</button>
      </div>
      {goal === "social" && <div className="space-y-2">
        <p className="text-xs text-muted">{hi ? "Social के लिए visual reel सबसे अच्छी चलती है — तस्वीरें, आवाज़ और music। सबसे सस्ती भी।" : "For social, a visual reel works best — pictures, voice and music. It is also the cheapest."}</p>
        <Link href="/poster/reel" className="block rounded-xl grad-brand px-4 py-3 text-center text-sm font-bold text-white">{hi ? `Visual reel बनाओ · ${reelCredits(15)} credits` : `Make a visual reel · ${reelCredits(15)} credits`}</Link>
      </div>}
      {goal === "ad" && <div className="space-y-2">
        <p className="text-sm font-semibold">{hi ? "Ad में कोई इंसान बोलता दिखे?" : "Should a person talk in the ad?"}</p>
        <div className="grid grid-cols-2 gap-2">
          <Link href="/poster/reel?kind=offer&presenter=1" className={chip}>🧑 {hi ? "हाँ, बोलने वाला चाहिए" : "Yes, someone talking"}<span className="block text-[11px] font-normal text-muted">{hi ? "भरोसा ज़्यादा · थोड़े ज़्यादा credits" : "More trust · a few more credits"}</span></Link>
          <Link href="/poster/video" className={chip}>📦 {hi ? "नहीं, सिर्फ़ product" : "No, just the product"}<span className="block text-[11px] font-normal text-muted">{hi ? "Product की photo से video" : "A video from your product photo"}</span></Link>
        </div>
      </div>}
    </div>
  );
}
