"use client";
// "What exactly is this video?" — one box at the top of every video screen (owner, 29 Dec 2026: "इतने वीडियो के ऑप्शंस…
// कहीं क्लियर लिखे हो कि एग्जैक्टली वो क्या है… ऐड वीडियो और प्रो वीडियो में क्या डिफरेंस है"). The six kinds are described
// in ONE list here, so the same words stand on each screen and in the comparison that opens under the box.
import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Info } from "lucide-react";
import { adCredits, proCredits, reelCredits, EXPLAINER_CREDITS_PER_MIN, EXPLAINER_MAX_MIN } from "@/lib/media/ad-pricing";

export type VideoKind = "reel" | "product" | "pro" | "words" | "long" | "jingle";
type About = { href: string; emoji: string; en: string; hi: string; whatEn: string; whatHi: string; forEn: string; forHi: string; factsEn: string; factsHi: string };

export const VIDEO_ABOUT: Record<VideoKind, About> = {
  reel: { href: "/poster/reel", emoji: "🎬", en: "Reel / Status video", hi: "Reel / Status video",
    whatEn: "A short tall video about your business: ready-made clips or your own photos, with a voice, music and words on screen. Nothing is filmed by AI.",
    whatHi: "आपके कारोबार की छोटी खड़ी video: तैयार clips या आपकी photos, साथ में आवाज़, music और screen पर शब्द। AI कुछ film नहीं करता।",
    forEn: "Posting every day on WhatsApp Status, Instagram and Facebook.", forHi: "रोज़ WhatsApp Status, Instagram और Facebook पर डालने के लिए।",
    factsEn: `10–30 seconds · ${reelCredits(15)} credits for 15 seconds · ready in about 2 minutes`, factsHi: `10–30 सेकंड · 15 सेकंड के ${reelCredits(15)} credits · क़रीब 2 मिनट में तैयार` },
  product: { href: "/poster/video", emoji: "📹", en: "Product video", hi: "Product video",
    whatEn: "An ad for ONE product, made from its photo. The photo is placed in AI-made rooms and moves (zoom, slide); words, a voice and your phone number are added. The product is your real photo, not filmed.",
    whatHi: "एक product का ad, उसकी photo से। Photo को AI के बनाए कमरों में रखा जाता है और वह हिलती है (zoom, slide); शब्द, आवाज़ और आपका phone number जुड़ते हैं। Product आपकी असली photo है, film नहीं होता।",
    forEn: "Selling one product quickly and cheaply, and running it as an ad (Boost).", forHi: "एक product जल्दी और सस्ते में बेचने, और ad (Boost) चलाने के लिए।",
    factsEn: `10–60 seconds · ${adCredits(10)} credits for 10 seconds · ready in about 2 minutes`, factsHi: `10–60 सेकंड · 10 सेकंड के ${adCredits(10)} credits · क़रीब 2 मिनट में तैयार` },
  pro: { href: "/poster/video/real", emoji: "🎥", en: "Pro video", hi: "Pro video",
    whatEn: "A filmed-looking ad, like one on TV. The AI makes real moving video of every scene: people, a home, your product being used. It costs more and takes longer than a Product video.",
    whatHi: "TV जैसा film किया हुआ ad। AI हर scene की असली हिलती video बनाता है: लोग, घर, आपका product इस्तेमाल होते हुए। Product video से महँगा है और ज़्यादा समय लेता है।",
    forEn: "A premium ad for a costly product, where the look matters most.", forHi: "महँगे product का premium ad, जहाँ दिखावट सबसे ज़रूरी है।",
    factsEn: `10–30 seconds · ${proCredits(10)} credits for 10 seconds · ready in 5–12 minutes`, factsHi: `10–30 सेकंड · 10 सेकंड के ${proCredits(10)} credits · 5–12 मिनट में तैयार` },
  words: { href: "/poster/text-video", emoji: "🗣️", en: "Video from your words", hi: "अपने शब्दों से video",
    whatEn: "A short ad that speaks YOUR words. You type them; the voice says them word for word over your own photos, with the words on screen and music.",
    whatHi: "छोटा ad जो आपके अपने शब्द बोलता है। आप लिखते हैं; आवाज़ उन्हें शब्द-ब-शब्द बोलती है, आपकी photos पर, screen पर शब्द और music के साथ।",
    forEn: "When you already know exactly what to say. No product needed.", forHi: "जब आपको ठीक पता है क्या कहना है। Product ज़रूरी नहीं।",
    factsEn: `10–60 seconds · ${adCredits(10)}–${adCredits(60)} credits · ready in about 2 minutes`, factsHi: `10–60 सेकंड · ${adCredits(10)}–${adCredits(60)} credits · क़रीब 2 मिनट में तैयार` },
  long: { href: "/poster/explainer", emoji: "🎞️", en: "Long video", hi: "लंबा video",
    whatEn: "A video of 1 to 10 minutes that explains something. You write the script; the voice reads it word for word over AI pictures that change with what is said, with subtitles, music, your logo and an ending card.",
    whatHi: "1 से 10 मिनट का समझाने वाला video। Script आप लिखते हैं; आवाज़ उसे शब्द-ब-शब्द पढ़ती है, ऊपर AI की pictures जो बात के साथ बदलती हैं, साथ में subtitles, music, आपका logo और ending card।",
    forEn: "Explaining a product, a course or your whole business; YouTube and your website.", forHi: "Product, course या पूरा कारोबार समझाने के लिए; YouTube और website पर।",
    factsEn: `Up to ${EXPLAINER_MAX_MIN} minutes · ${EXPLAINER_CREDITS_PER_MIN} credits a minute (at least 20) · a 3-minute video takes about 15 minutes`, factsHi: `${EXPLAINER_MAX_MIN} मिनट तक · ${EXPLAINER_CREDITS_PER_MIN} credits प्रति मिनट (कम से कम 20) · 3 मिनट का video क़रीब 15 मिनट में` },
  jingle: { href: "/poster/jingle", emoji: "🎵", en: "Brand jingle", hi: "Brand jingle",
    whatEn: "Not a video: a short tune of your shop with its name sung or spoken. It can be the music of your reels.", whatHi: "यह video नहीं है: आपकी दुकान की छोटी धुन, जिसमें नाम गाया या बोला जाता है। यह आपकी reels का music बन सकती है।",
    forEn: "Reels, ringtone and caller tune.", forHi: "Reels, ringtone और caller tune के लिए।",
    factsEn: "10–20 seconds", factsHi: "10–20 सेकंड" },
};
export const VIDEO_ORDER: VideoKind[] = ["reel", "product", "pro", "long", "jingle"];   // "words" left the lists on 31 Dec 2026: the Reel does that job

export function VideoAbout({ kind, hi = false }: { kind: VideoKind; hi?: boolean }) {
  const [open, setOpen] = useState(false);
  const a = VIDEO_ABOUT[kind];
  const row = (label: string, text: string) => <p className="text-xs leading-relaxed"><b className="text-brand-ink">{label}</b> <span className="text-muted">{text}</span></p>;
  return (
    <div className="rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_10px_26px_-14px_rgba(24,40,110,0.3)]">
      <div className="flex items-start gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><Info className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1 space-y-1">
          {row(hi ? "यह क्या है:" : "What this is:", hi ? a.whatHi : a.whatEn)}
          {row(hi ? "किसके लिए:" : "Best for:", hi ? a.forHi : a.forEn)}
          {row(hi ? "लंबाई और दाम:" : "Length and cost:", hi ? a.factsHi : a.factsEn)}
          {(kind === "product" || kind === "pro") && row(hi ? "फ़र्क़:" : "The difference:", hi
            ? "Product video = आपकी photo हिलती है, सस्ता और तेज़। Pro video = AI असली scenes film करता है, महँगा और धीमा, पर TV ad जैसा।"
            : "Product video = your photo with motion, cheap and fast. Pro video = the AI films real scenes, costly and slow, but looks like a TV ad.")}
        </div>
      </div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-ink">
        {hi ? "बाक़ी videos से तुलना" : "Compare with the other videos"} <ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul className="mt-2 space-y-1.5 border-t border-border pt-2">
          {VIDEO_ORDER.map((k) => { const x = VIDEO_ABOUT[k]; return (
            <li key={k} className={`rounded-xl px-2.5 py-2 text-xs ${k === kind ? "bg-brand-soft" : "bg-surface2"}`}>
              <p className="font-semibold">{x.emoji} {hi ? x.hi : x.en}{k === kind ? <span className="ml-1 font-normal text-brand-ink">{hi ? "· आप यहाँ हैं" : "· you are here"}</span> : <Link href={x.href} className="ml-2 font-semibold text-brand-ink underline">{hi ? "खोलें" : "Open"}</Link>}</p>
              <p className="text-muted">{hi ? x.whatHi : x.whatEn}</p>
              <p className="text-[11px] text-muted">{hi ? x.factsHi : x.factsEn}</p>
            </li>
          ); })}
        </ul>
      )}
    </div>
  );
}
