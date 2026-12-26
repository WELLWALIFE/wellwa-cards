"use client";
// The seven steps (rules: src/lib/first-steps.ts): one card, the next step big with one button, the rest under it with ticks.
// Every step can be skipped, the card can be folded or put away; what was skipped is kept on the account, so another phone agrees.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ChevronRight, ChevronUp, Mic, X } from "lucide-react";
import { api } from "@/lib/poster-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { cleanMarks, firstView, NO_MARKS, type FirstFacts, type FirstKey, type FirstMarks, type FirstStep } from "@/lib/first-steps";
import { useTellReady } from "@/components/poster/manager-tell";
import { openManager } from "@/components/poster/manager-dock";

type Loaded = { facts: FirstFacts; wa: boolean | null; marks: FirstMarks; at: number };
async function read(): Promise<Loaded | null> {
  const [f, wa, u] = await Promise.all([
    api<{ facts?: FirstFacts }>("/api/first-steps", { fresh: true }).catch(() => null),
    api<{ state?: string; error?: string }>("/api/wa/status").then((r) => (r.ok && r.data.state ? r.data.state === "connected" : r.status === 402 ? false : null)).catch(() => null),
    getBrowserSupabase()?.auth.getUser().then((r) => r.data.user).catch(() => null) ?? null,
  ]);
  return f?.ok && f.data.facts && u ? { facts: f.data.facts, wa, marks: cleanMarks((u.user_metadata as { first_steps?: unknown } | undefined)?.first_steps), at: Date.now() } : null;
}

/** What the steps are right now, and how to keep a change. Read once; Home draws it in one of two places (StepsCard). */
export function useFirstSteps({ always = false, skip = false }: { /** On the set-up list's own page: shown even when it was put away on Home. */ always?: boolean; /** do not read yet */ skip?: boolean } = {}) {
  const [d, setD] = useState<Loaded | null>(null);
  const [unfold, setUnfold] = useState<boolean | null>(null);     // null = as the rules say
  const [err, setErr] = useState(false);
  const last = useRef(0);
  const load = useCallback(async () => {
    if (Date.now() - last.current < 3000) return;                 // focus and pageshow come together
    last.current = Date.now();
    const x = await read(); if (x) setD(x);
  }, []);
  useEffect(() => {
    if (skip) return;
    const t = setTimeout(() => void load(), 0);
    // Back from a step's screen: read again, so the step just done shows its tick.
    const again = () => { if (document.visibilityState === "visible") void load(); };
    window.addEventListener("focus", again); window.addEventListener("pageshow", again); document.addEventListener("visibilitychange", again);
    // Something was made in the AI Manager's sheet over this screen: no focus change tells of it.
    const closed = () => { last.current = 0; void load(); };
    window.addEventListener("gm-tell-closed", closed);
    return () => { clearTimeout(t); window.removeEventListener("focus", again); window.removeEventListener("pageshow", again); document.removeEventListener("visibilitychange", again); window.removeEventListener("gm-tell-closed", closed); };
  }, [load, skip]);

  const save = useCallback(async (next: FirstMarks) => {
    setErr(false);
    setD((x) => (x ? { ...x, marks: next } : x));
    const r = await getBrowserSupabase()?.auth.updateUser({ data: { first_steps: next } }).catch(() => null);
    if (!r || r.error) setErr(true);
  }, []);

  const m = d?.marks ?? NO_MARKS, v = d ? firstView(d.facts, d.wa, m, d.at, always) : null;
  return { m, v, unfold, setUnfold, err, save };
}
export type StepsData = ReturnType<typeof useFirstSteps>;

/** The seven steps on the set-up list's own page. */
export function FirstSteps({ hi, always = false }: { hi: boolean; always?: boolean }) {
  return <StepsCard s={useFirstSteps({ always })} hi={hi} always={always} />;
}

/** place "top" = Home, right under Today's work: only while the list is open for a new owner. place "setup" = a line in Home's set-up
 *  box: an old account that has something left, or the finished list (it opens again there, to see or change a step). */
export function StepsCard({ s: data, hi, always = false, place }: { s: StepsData; hi: boolean; always?: boolean; place?: "top" | "setup" }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const router = useRouter();
  const tell = useTellReady();
  const { m, v, unfold, setUnfold, err, save } = data;
  if (!v || v.show === "none") return null;
  if (place && (v.show === "open") !== (place === "top")) return null;
  const mark = (k: FirstKey): FirstMarks => ({ ...m, seen: m.seen.includes(k) ? m.seen : [...m.seen, k], skip: m.skip.filter((x) => x !== k) });
  const go = async (s: FirstStep) => {
    // Kept first: leaving the screen in the middle of it could lose the mark.
    if (!m.seen.includes(s.key)) await Promise.race([save(mark(s.key)), new Promise((r) => setTimeout(r, 1500))]);
    if (s.say && tell) { openManager(hi ? s.say.hi : s.say.en); return; }
    router.push(s.href);
  };

  if (v.show === "end" && !unfold) return (
    <div className="flex min-h-[48px] items-center gap-3 py-1.5 pl-4 pr-2">
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-good text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
      <button type="button" onClick={() => setUnfold(true)} className="flex min-h-9 min-w-0 flex-1 items-center gap-2 text-left text-sm">
        <span className="font-semibold">{T("First 7 steps", "पहले 7 steps")}</span>
        <span className="min-w-0 flex-1 truncate text-right text-xs font-semibold text-good">{T("Done · see or change", "पूरे · देखें या बदलें")}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
      </button>
      <button type="button" onClick={() => void save({ ...m, hide: true })} aria-label={T("Put away", "हटाएँ")} className="grid h-9 w-7 shrink-0 place-items-center text-muted"><X className="h-4 w-4" /></button>
    </div>
  );

  const open = unfold ?? v.show === "open", next = v.next;
  return (
    <section aria-label={T("Learn the app in 7 steps", "7 steps में app सीखें")} className={place === "setup" ? "" : "overflow-hidden rounded-3xl border border-brand/40 bg-surface shadow-card"}>
      <div className={`flex items-center gap-1 py-1.5 pl-4 pr-1.5 ${place === "setup" ? "" : "bg-brand-soft/60"}`}>
        <button type="button" onClick={() => setUnfold(!open)} aria-expanded={open} className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">{T("Learn the app in 7 steps", "7 steps में app सीखें")} · {v.done}/{v.total}</span>
            {!open && next && <span className="block truncate text-xs text-muted">{T("Next", "अगला")}: {hi ? next.hi : next.en}</span>}
          </span>
          {open ? <ChevronUp className="h-5 w-5 shrink-0 text-muted" /> : <ChevronDown className="h-5 w-5 shrink-0 text-muted" />}
        </button>
        {!always && <button type="button" onClick={() => void save({ ...m, hide: true })} aria-label={T("Put away", "हटाएँ")} className="grid h-11 w-9 shrink-0 place-items-center text-muted"><X className="h-4 w-4" /></button>}
      </div>
      <div className="flex gap-1 px-4 pt-3">{v.steps.map((s) => <span key={s.key} className={`h-1.5 flex-1 rounded-full ${s.done ? "bg-good" : s.skipped ? "bg-faint/50" : "bg-surface2"}`} />)}</div>
      {!open && <div className="h-3" />}
      {open && (
        <ol className="space-y-1 p-2.5">
          {v.steps.map((s, i) => {
            const now = next?.key === s.key, title = hi ? s.hi : s.en;
            const dot = <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${s.done ? "bg-good text-white" : now ? "grad-brand text-white" : "bg-surface2 text-muted"}`}>{s.done ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}</span>;
            if (now) return (
              <li key={s.key} className="rounded-2xl border border-brand bg-brand-soft/40 p-3">
                <div className="flex gap-3">{dot}<div className="min-w-0 flex-1"><p className="text-[15px] font-bold leading-snug">{title}</p><p className="mt-0.5 text-xs text-muted">{hi ? s.whyHi : s.whyEn}</p></div></div>
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => void go(s)} className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl grad-brand px-4 text-sm font-semibold text-white">{s.say && <Mic className="h-4 w-4" />}{hi ? s.goHi : s.goEn}{!s.say && <ChevronRight className="h-4 w-4" />}</button>
                  <button type="button" onClick={() => void save({ ...m, skip: [...m.skip, s.key] })} className="min-h-[44px] rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-muted">{T("Skip", "छोड़ें")}</button>
                </div>
              </li>
            );
            return (
              <li key={s.key}>
                <button type="button" onClick={() => void go(s)} className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left active:bg-surface2">
                  {dot}<span className={`min-w-0 flex-1 text-sm ${s.done ? "text-muted" : "font-medium"}`}>{title}</span>
                  {s.skipped ? <span className="shrink-0 text-[11px] text-muted">{T("Skipped", "छोड़ा")}</span> : s.done ? null : <ChevronRight className="h-4 w-4 shrink-0 text-faint" />}
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {open && !always && <p className="px-4 pb-3 text-center text-[11px] text-muted">{T("Do them in any order. You find them again under", "किसी भी क्रम में करें। बाद में यहाँ मिलेंगे:")} <Link href="/poster/setup" className="font-semibold underline">{T("All steps", "सारे steps")}</Link></p>}
      {err && <p role="status" className="px-4 pb-3 text-center text-[11px] text-danger">{T("This was not kept. Check the internet.", "यह save नहीं हुआ। Internet देखें।")}</p>}
    </section>
  );
}
