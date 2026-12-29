"use client";
// Create: everything that can be made, on one screen (owner, 27 Dec 2026: "Create me wo sab ho jisse user kuch bhi create kar paaye").
//   1. "What do you want to make?": one line, then Poster · Reel · Only text. Nothing is made or charged here; the next screen opens with it.
//   2. Every making tool in four small groups, each with one line and its price (lib/create-list.ts, tested).
// It used to be six doors, three of them not about making (Card & Website, AI Training, My products): those are in Home's set-up box,
// Card & Website and All tools. An old address with ?door= opens this same screen.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Camera, Clapperboard, FileText, Film, Images, Lock, Megaphone, MessageSquareQuote, MonitorPlay, Music, Newspaper, PenLine, Send, Sparkles, Sticker, Type, UploadCloud, Wand2 } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { usePlan } from "@/lib/plan";
import { CreditsPill } from "@/components/poster/credits-pill";
import { IDEA_CREDITS, MAKE_GROUPS, REEL_SECONDS, STARTS, ideaReady, makeHref, type Make } from "@/lib/create-list";
import { reelCredits } from "@/lib/media/ad-pricing";

const ICON: Record<string, typeof Sparkles> = {
  today: Sparkles, idea: PenLine, month: CalendarDays, review: MessageSquareQuote,
  reel: Film, product: Clapperboard, words: Type, pro: Wand2, long: MonitorPlay, own: UploadCloud,
  shoot: Camera, print: FileText, text: Send, blog: Newspaper, ad: Megaphone, stickers: Sticker, jingle: Music,
};
const TONE: Record<string, string> = {
  post: "from-[#ec4899] to-[#f472b6]", video: "from-[#7c3aed] to-[#a78bfa]", photo: "from-[#b45309] to-[#f59e0b]", write: "from-[#2f5bf5] to-[#5b7cff]",
};
const KEEP = "create.idea";   // the typed line, for this visit: Back from the poster or the reel finds it again

export default function CreateHub() {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const router = useRouter();
  const { plan, services } = usePlan();
  const locked = (x: Make) => plan === "free" && (x.plan === "plan" || (x.plan === "posters" && !services.posters));
  const box = useRef<HTMLTextAreaElement>(null);
  const start = useRef("");
  const [ask, setAsk] = useState(false);
  useEffect(() => { try { if (box.current && !box.current.value) box.current.value = sessionStorage.getItem(KEEP) ?? ""; } catch { /* private window */ } }, []);

  function begin(key: string, text: string) {
    const b = box.current; if (!b) return;
    start.current = key; b.value = text; setAsk(false);
    b.focus(); b.setSelectionRange(text.length, text.length);
  }
  function go(what: "poster" | "reel" | "text") {
    const t = box.current?.value ?? "";
    if (!ideaReady(t)) { setAsk(true); box.current?.focus(); return; }
    try { sessionStorage.setItem(KEEP, t); } catch { /* private window */ }
    router.push(makeHref(what, t, start.current));
  }
  const small = "block text-[11px] font-semibold opacity-80";

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{T("Create", "बनाएँ")}</h1>
        <CreditsPill hi={hi} />
      </div>

      <section aria-label={T("What do you want to make?", "क्या बनाना है?")} className="space-y-3 rounded-3xl border border-brand/40 bg-brand-soft/50 p-4">
        <label htmlFor="create-idea" className="block text-base font-bold">{T("What do you want to make?", "क्या बनाना है?")}</label>
        <textarea id="create-idea" ref={box} rows={2} maxLength={300} onChange={() => { if (ask) setAsk(false); }}
          placeholder={T("Write one line, e.g. 10% off on all sarees this Sunday", "एक line लिखें, जैसे: इस रविवार सभी साड़ियों पर 10% छूट")}
          className="w-full resize-none rounded-2xl border border-border bg-surface px-3.5 py-3 text-base outline-none focus:border-brand" />
        <div className="flex flex-wrap gap-2">
          {STARTS.map((s) => (
            <button key={s.key} type="button" onClick={() => begin(s.key, hi ? s.textHi : s.textEn)} className="min-h-9 rounded-full border border-border bg-surface px-3 text-xs font-semibold active:bg-surface2">{hi ? s.hi : s.en}</button>
          ))}
        </div>
        {ask && <p role="alert" className="text-sm font-semibold text-danger">{T("Write what it is about first.", "पहले लिखें कि किस बारे में है।")}</p>}
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={() => go("poster")} className="min-h-[52px] rounded-2xl grad-brand px-2 py-1.5 text-sm font-bold text-white">Poster<span className={small}>{plan === "free" && !services.posters ? "Growth Plan" : `${IDEA_CREDITS} credits`}</span></button>
          <button type="button" onClick={() => go("reel")} className="min-h-[52px] rounded-2xl grad-brand px-2 py-1.5 text-sm font-bold text-white">Reel<span className={small}>{reelCredits(REEL_SECONDS)} credits</span></button>
          <button type="button" onClick={() => go("text")} className="min-h-[52px] rounded-2xl border border-brand bg-surface px-2 py-1.5 text-sm font-bold text-brand-ink">{T("Only text", "सिर्फ़ text")}<span className={small}>free</span></button>
        </div>
      </section>

      {MAKE_GROUPS.map((g) => (
        <section key={g.key} aria-label={hi ? g.hi : g.en} className="space-y-2">
          <h2 className="px-1 text-sm font-bold">{hi ? g.hi : g.en}</h2>
          <div className={`grid grid-cols-2 gap-2.5 ${g.items.length === 4 ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
            {g.items.map((x) => {
              const I = ICON[x.key] ?? Sparkles, cost = hi ? x.costHi : x.costEn, lock = locked(x);
              return (
                <Link key={x.key} href={x.href} className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border bg-surface p-3 shadow-card transition hover:border-brand/50 active:scale-[.98]">
                  <span className="flex items-start justify-between gap-2">
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white ${TONE[g.key]}`}><I className="h-5 w-5" /></span>
                    {lock
                      ? <span className="inline-flex items-center gap-1 rounded-full bg-surface2 px-2 py-0.5 text-[11px] font-semibold text-muted"><Lock className="h-3 w-3" /> Growth</span>
                      : cost ? <span className="whitespace-nowrap rounded-full bg-surface2 px-2 py-0.5 text-[11px] font-semibold text-muted">{cost}</span> : null}
                  </span>
                  <span className="min-w-0"><span className="block text-sm font-bold leading-tight">{hi ? x.hi : x.en}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted">{hi ? x.noteHi : x.noteEn}</span></span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}

      <Link href="/poster/library" className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-border bg-surface px-4 text-sm font-bold text-brand-ink"><Images className="h-4 w-4" /> {T("All my work", "मेरा सारा काम")}</Link>
    </div>
  );
}
