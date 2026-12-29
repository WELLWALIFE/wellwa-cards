"use client";
// The way on from a Set-up line (owner, 29 Dec 2026: "after one is filled in, the next should already be there below").
// When a line of /poster/setup/all is opened, the page remembers which (sessionStorage "setup-from"); on the screen it opened this
// bar sits above the bottom tabs: "Back to Set-up" and "Next: <the first line still open>", read from the same facts as the page
// (lib/use-setup.ts). It knows nothing about saving: the owner taps Next when done here. Closing it, or going back to Set-up, ends it;
// so does two hours, so a tab left open does not carry it into tomorrow. Nothing here writes to the account.
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useSetup } from "@/lib/use-setup";
import { useT } from "@/lib/poster-i18n";
import type { SetupKey } from "@/lib/setup-all";

export const SETUP_FROM = "setup-from";
const HERE = "/poster/setup/all";
const HOURS_2 = 2 * 3600_000;

type From = { key: SetupKey; at: number };
export function readFrom(): From | null {
  try { const v = JSON.parse(sessionStorage.getItem(SETUP_FROM) ?? "null") as From | null; return v && typeof v.key === "string" && Date.now() - v.at < HOURS_2 ? v : null; } catch { return null; }
}
/** Called by the Set-up page when a line is opened. */
export function rememberFrom(key: SetupKey) { try { sessionStorage.setItem(SETUP_FROM, JSON.stringify({ key, at: Date.now() })); } catch { /* private mode */ } }
function forget() { try { sessionStorage.removeItem(SETUP_FROM); } catch { /* private mode */ } }

export function SetupNextBar() {
  const path = usePathname();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [from, setFrom] = useState<From | null>(null);
  // Read on every screen change: the Set-up page itself ends it; any other screen shows it while it is remembered.
  useEffect(() => { if (path === HERE) { forget(); setFrom(null); return; } setFrom(readFrom()); }, [path]);
  const { ready, view } = useSetup({ skip: !from, later: 400 });
  if (!from || path === HERE) return null;
  // The next open line after the one opened, in the page's order; failing that, the first open one anywhere.
  const lines = view.lines, at = lines.findIndex((l) => l.key === from.key);
  const open = (l: typeof lines[number]) => l.state === "off" || l.state === "unfinished";
  const next = ready ? (lines.slice(at + 1).find(open) ?? lines.find((l) => l.key !== from.key && open(l)) ?? null) : null;
  const here = lines.find((l) => l.key === from.key);
  return (
    <>
      <div className="h-20" aria-hidden />
      {/* pr-16 leaves the bottom-right corner to the floating button (components/poster/float-dock.tsx). */}
      <div data-chrome className="app-bar app-bar-up fixed left-1/2 z-30 w-full max-w-md -translate-x-1/2 pl-3 pr-16" style={{ bottom: "calc(64px + env(safe-area-inset-bottom))" }}>
        <div className="rounded-2xl border border-brand/30 bg-surface p-2 shadow-float">
          <div className="flex items-center gap-2">
            <Link href={HERE} onClick={forget} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-border bg-surface px-3 text-sm font-semibold"><ChevronLeft className="h-4 w-4" /> {T("Set-up", "Set-up")}</Link>
            {next ? (
              <Link href={next.href} onClick={() => rememberFrom(next.key)} className="inline-flex min-h-10 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl grad-brand px-3 text-sm font-semibold text-white">
                <span className="min-w-0 truncate"><span className="opacity-80">{T("Next:", "अगला:")}</span> {next.emoji} {T(next.en, next.hi)}</span><ChevronRight className="h-4 w-4 shrink-0" />
              </Link>
            ) : (
              <p className="min-w-0 flex-1 truncate px-1 text-xs text-muted">{!ready ? T("Looking at your set-up…", "आपका set-up देखा जा रहा है…") : here ? T(`Set-up: ${here.en}`, `Set-up: ${here.hi}`) : T("Set-up", "Set-up")}</p>
            )}
            <button type="button" onClick={() => { forget(); setFrom(null); }} aria-label={T("Close", "बंद करें")} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface2"><X className="h-4 w-4" /></button>
          </div>
        </div>
      </div>
    </>
  );
}
