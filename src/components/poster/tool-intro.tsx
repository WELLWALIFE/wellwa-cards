"use client";
// The card a tool shows the first time it is opened (30 Dec 2026; the words: lib/tool-intro.ts): what it does, what is filled in, one
// worked example. Closed with one tap and not shown again for that tool on this phone, for this login; "don't show these" ends them
// for every tool. Help (the floating button) brings the open screen's card back. Draws nothing on Home, on a screen that is no tool's,
// inside another screen (data-chrome) and for a staff login (the layout's OwnerOnly).
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { ownKey } from "@/lib/local-reset";
import { introFor, isSeen, seenList, withSeen, SEEN_KEY, type Intro } from "@/lib/tool-intro";

/** Asked by Help: show the open screen's card again. */
export const TOOL_INTRO_EVENT = "tool-intro-show";
const read = (): string[] => { try { return seenList(localStorage.getItem(ownKey(SEEN_KEY))); } catch { return ["*"]; } };
const write = (list: string[]) => { try { localStorage.setItem(ownKey(SEEN_KEY), JSON.stringify(list)); } catch { /* storage off: it shows again */ } };

export function ToolIntro() {
  const path = usePathname() ?? "";
  const { lang } = useT();
  const hi = lang !== "en";
  const [card, setCard] = useState<Intro | null>(null);
  const [sheet, setSheet] = useState(false);
  const find = useCallback(() => introFor(path, window.location.search, hi), [path, hi]);
  useEffect(() => { const c = find(); setCard(c && !isSeen(read(), c.href) ? c : null); setSheet(false); }, [find]);
  useEffect(() => {
    const again = () => { const c = find(); if (c) { setCard(c); window.scrollTo({ top: 0, behavior: "smooth" }); } };
    window.addEventListener(TOOL_INTRO_EVENT, again);
    return () => window.removeEventListener(TOOL_INTRO_EVENT, again);
  }, [find]);
  if (!card) return null;
  const T = (en: string, h: string) => (hi ? h : en);
  const close = () => { write(withSeen(read(), card.href)); setCard(null); };
  const never = () => { write(["*"]); setCard(null); };
  return (
    <section aria-label={T("About this screen", "इस screen के बारे में")} className="mb-4 rounded-2xl border border-brand/30 bg-brand-soft/50 p-4">
      <div className="flex items-start gap-3">
        <span className="text-2xl leading-none" aria-hidden>{card.emoji}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold leading-snug">{card.name}</h2>
          <p className="mt-0.5 text-sm leading-snug text-ink">{card.note}</p>
        </div>
        <button type="button" onClick={close} aria-label={T("Close", "बंद करें")} className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted active:bg-surface2"><X className="h-5 w-5" /></button>
      </div>
      {card.fill.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-bold text-muted">{T("What you do here", "यहाँ क्या करना है")}</p>
          <ol className="mt-1 space-y-1">
            {card.fill.map((x, i) => (
              <li key={i} className="flex gap-2 text-sm leading-snug"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">{i + 1}</span><span className="min-w-0">{x}</span></li>
            ))}
          </ol>
        </div>
      )}
      {card.example && (
        <div className="mt-3 rounded-xl border border-dashed border-border bg-surface p-3">
          <p className="text-xs font-bold text-muted">{T("An example", "एक उदाहरण")}</p>
          <ul className="mt-1 space-y-0.5">{card.example.lines.map((x, i) => <li key={i} className="text-sm leading-snug">{x}</li>)}</ul>
          <p className="mt-2 text-sm font-semibold leading-snug text-brand-ink">{T("Then: ", "फिर: ")}{card.example.out}</p>
        </div>
      )}
      {card.sample && !sheet && <button type="button" onClick={() => setSheet(true)} className="mt-3 min-h-[44px] rounded-xl border border-brand px-4 text-sm font-bold text-brand">{T("See a filled sample", "भरा हुआ sample देखें")}</button>}
      {card.sample && sheet && (
        <div className="mt-3 overflow-hidden rounded-xl border border-border bg-surface">
          <p className="bg-surface2 px-3 py-1.5 text-xs font-bold text-muted">{T("Sample · only to look at, nothing is saved", "Sample · सिर्फ़ देखने के लिए, कुछ save नहीं होता")}</p>
          <div className="p-3">
            <p className="text-sm font-bold">{card.sample.title}</p>
            <dl className="mt-2 space-y-1">
              {card.sample.rows.map(([l, v], i) => <div key={i} className="flex items-baseline justify-between gap-3 text-sm"><dt className="min-w-0 text-ink">{l}</dt><dd className="shrink-0 font-semibold tabular-nums">{v}</dd></div>)}
              {card.sample.total && <div className="flex items-baseline justify-between gap-3 border-t border-border pt-1.5 text-sm font-bold"><dt>{card.sample.total[0]}</dt><dd className="tabular-nums">{card.sample.total[1]}</dd></div>}
            </dl>
            <p className="mt-3 text-xs font-bold text-muted">{T("What the app did then", "फिर app ने क्या किया")}</p>
            <ul className="mt-1 space-y-0.5">{card.sample.after.map((x, i) => <li key={i} className="flex gap-2 text-sm leading-snug"><span aria-hidden className="text-good">✓</span><span className="min-w-0">{x}</span></li>)}</ul>
          </div>
        </div>
      )}
      {card.why && <p className="mt-3 text-sm leading-snug text-muted"><b className="text-ink">{T("Why: ", "फ़ायदा: ")}</b>{card.why}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={close} className="min-h-[44px] rounded-xl grad-brand px-5 text-sm font-bold text-white">{T("Got it, let me start", "समझ गया, शुरू करता हूँ")}</button>
        <button type="button" onClick={never} className="min-h-[44px] text-sm text-muted underline underline-offset-2">{T("Don't show these cards", "ऐसे card आगे न दिखाएँ")}</button>
      </div>
    </section>
  );
}
