"use client";
// "आपका Growth plan ख़त्म हो गया है" on the app's screens (owner, 24 Dec 2026). Home: the whole message with the Renew button. Every other
// screen: one line, which can be put away for the day. Nothing while all is well, and nothing where the owner is paying, filling a form or
// working in a full-screen editor. The words and the choice of what is most urgent: lib/plan-status.ts.
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, CalendarClock, X } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { stripOf } from "@/lib/plan-status";
import { usePlanStatus } from "@/lib/plan-status-client";

const QUIET = /^\/poster\/(?:plan|onboard|setup|site\/(?:plans|order)|card\/build|website\/edit|d\/|embed-done)(?:\/|$)/;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const key = (k: string, until: number) => `plan-strip:${k}:${until}`;
const away = (k: string) => { try { return localStorage.getItem(k) === today(); } catch { return false; } };

export function PlanStrip() {
  const path = usePathname() ?? "";
  const { lang } = useT(); const hi = lang !== "en";
  const status = usePlanStatus(path);
  const [, bump] = useState(0);
  if (!status || QUIET.test(path)) return null;
  const s = stripOf(status, hi);
  if (!s) return null;
  const ended = s.tone === "ended";
  const box = ended ? "border-danger/50 bg-danger/5" : "border-amber/50 bg-amber/10", ink = ended ? "text-danger" : "text-amber";
  const Icon = ended ? AlertTriangle : CalendarClock;
  if (path === "/poster") {
    return (
      <section data-plan-strip={s.kind} className={`mb-4 rounded-2xl border-2 p-3.5 print:hidden ${box}`}>
        <p className={`flex items-center gap-1.5 text-sm font-bold ${ink}`}><Icon className="h-4 w-4 shrink-0" /> {s.title}</p>
        <p className="mt-1 text-[13px] leading-relaxed text-ink">{s.body}</p>
        <Link href={s.path} className="mt-2.5 inline-block rounded-xl grad-brand px-4 py-2 text-sm font-semibold text-white">{s.button}</Link>
      </section>
    );
  }
  const k = key(s.kind, s.until);
  if (away(k)) return null;
  return (
    <div data-plan-strip={s.kind} className={`mb-3 flex items-center gap-2 rounded-xl border px-3 py-2 print:hidden ${box}`}>
      <Icon className={`h-4 w-4 shrink-0 ${ink}`} />
      <p className="min-w-0 flex-1 text-[13px] font-semibold leading-snug text-ink">{s.title}</p>
      <Link href={s.path} className="shrink-0 rounded-lg grad-brand px-3 py-1.5 text-xs font-semibold text-white">{hi ? "Renew करें" : "Renew"}</Link>
      <button type="button" onClick={() => { try { localStorage.setItem(k, today()); } catch { /* private mode */ } bump((n) => n + 1); }} className="shrink-0 rounded p-1 text-muted" aria-label={hi ? "आज के लिए हटाएँ" : "Hide for today"}><X className="h-4 w-4" /></button>
    </div>
  );
}
