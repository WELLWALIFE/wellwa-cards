"use client";
// "Set-up" as one line: how far it is, what comes next, one tap to the page with every setting (/poster/setup/all). It is the first line of
// Home's set-up box and of the same box on Settings (owner, 27 Dec 2026). The number is the Set-up page's own (lib/use-setup.ts).
import Link from "next/link";
import { ChevronRight, ListChecks } from "lucide-react";
import type { SetupData } from "@/lib/use-setup";

export function SetupRow({ hi, s }: { hi: boolean; s: SetupData }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const { view, ready, failed } = s;
  // Not all of it could be read: no number is better than a wrong one; the page itself says what is missing.
  const known = ready && !failed && view.total > 0;
  return (
    <Link href="/poster/setup/all" className="flex min-h-14 items-center gap-3 px-4 py-2">
      <ListChecks className={`h-5 w-5 shrink-0 ${known && view.allDone ? "text-good" : "text-brand"}`} />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold leading-tight">Set-up</span>
        <span className="block truncate text-xs text-muted">{known && view.next ? `${T("Next", "अगला")}: ${T(view.next.en, view.next.hi)}` : T("Every setting on one page", "हर setting एक page पर")}</span>
      </span>
      {known && <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${view.allDone ? "bg-good/10 text-good" : "bg-brand-soft text-brand-ink"}`}>{view.allDone ? T("All done", "सब तैयार") : T(`${view.done} of ${view.total}`, `${view.total} में से ${view.done}`)}</span>}
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
    </Link>
  );
}
