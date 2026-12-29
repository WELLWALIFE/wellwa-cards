"use client";
// "Set-up" as one line: how far it is, what comes next, one tap to the page with every setting (/poster/setup/all). It is the first line of
// Home's set-up box (owner, 27 Dec 2026). The number is the Set-up page's own (lib/use-setup.ts).
import Link from "next/link";
import { ChevronRight, ListChecks, Sparkles } from "lucide-react";
import { openManager } from "@/components/poster/manager-dock";
import { rememberFrom } from "@/components/poster/setup-next-bar";
import { SETUP_SAY } from "@/lib/gm-guide";
import { setupSay } from "@/lib/setup-all";
import type { SetupData } from "@/lib/use-setup";

export function SetupRow({ hi, s: d }: { hi: boolean; s: SetupData }) {
  const s = { ...d, failed: d.failed || showsNow(d) };   // the card above says how far it is and what is next: not twice
  const T = (en: string, h: string) => (hi ? h : en);
  const { view, ready, failed } = s;
  // Not all of it could be read: no number is better than a wrong one; the page itself says what is missing.
  const known = ready && !failed && view.total > 0;
  return (
    <Link href="/poster/setup/all" className="flex min-h-14 items-center gap-3 px-4 py-2">
      <ListChecks className={`h-5 w-5 shrink-0 ${known && view.allDone ? "text-good" : "text-brand"}`} />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold leading-tight">Set-up</span>
        <span className="block truncate text-xs text-muted">{known && view.next ? `${T("Next", "अगला")}: ${T(view.next.en, view.next.hi)}` : known && view.allDone ? T("See or change any part", "कोई भी हिस्सा देखें या बदलें") : T("Everything in one place, in order", "सब एक जगह, क्रम से")}</span>
      </span>
      {known && <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${view.allDone ? "bg-good/10 text-good" : "bg-brand-soft text-brand-ink"}`}>{view.allDone ? T("Complete", "पूरा") : T(`${view.done} of ${view.total}`, `${view.total} में से ${view.done}`)}</span>}
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
    </Link>
  );
}

/** A new account (its first thirty days) sees the next step on Home as a card, until nothing is left. */
export const showsNow = (s: SetupData) => s.ready && !s.failed && s.isNew && !!s.view.next;
/** The one next step of the set-up, on Home (30 Dec 2026, in the place of the seven steps of 25 Dec): the same list, order and count as the
 *  Set-up page. `tell`: the AI Manager is there to be asked. */
export function SetupNow({ hi, s, tell }: { hi: boolean; s: SetupData; tell: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en), l = s.view.next;
  if (!showsNow(s) || !l) return null;
  return (
    <section aria-label={T("Your set-up", "आपका set-up")} className="rounded-3xl border border-brand/40 bg-surface p-4 shadow-card">
      <div className="flex items-center justify-between gap-2 text-xs font-bold"><span className="text-brand-ink">{T("Your set-up", "आपका set-up")}</span><Link href="/poster/setup/all" className="inline-flex min-h-9 items-center text-muted">{setupSay(s.view, hi)} <ChevronRight className="h-4 w-4" /></Link></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface2"><div className="h-full rounded-full grad-brand" style={{ width: `${Math.round(((s.view.done + s.view.skipped) / Math.max(1, s.view.total)) * 100)}%` }} /></div>
      <h2 className="mt-3 text-lg font-bold leading-snug"><span aria-hidden>{l.emoji}</span> {T(l.en, l.hi)}</h2>
      {l.why && <p className="mt-0.5 text-sm text-muted">{T(l.why.en, l.why.hi)}</p>}
      <div className="mt-3 flex gap-2">
        {/* What is typed in one line is typed on the Set-up page; the rest opens its own screen at once. */}
        <Link href={l.field ? "/poster/setup/all" : l.href} onClick={() => { if (!l.field) rememberFrom(l.key); }} className="inline-flex min-h-12 flex-1 items-center justify-center gap-1 rounded-xl grad-brand px-4 text-base font-bold text-white">{T(l.button.en, l.button.hi)} <ChevronRight className="h-5 w-5" /></Link>
        {tell && <button type="button" onClick={() => openManager(hi ? SETUP_SAY.go.hi : SETUP_SAY.go.en, true)} className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"><Sparkles className="h-4 w-4 text-brand" /> {T("By talking", "बोलकर")}</button>}
      </div>
    </section>
  );
}
