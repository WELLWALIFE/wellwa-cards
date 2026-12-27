"use client";
// The business's health score (lib/gm-learn-calc.ts): one short line on Home, which opens the whole of it (owner, 27 Dec 2026: "business
// health score bhi home par hona chahiye, short me, click karne par complete open hona chahiye"). The same HealthFull stands on the AI
// Manager's "Work and team" page (manager-learn.tsx). It only reads.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ChevronRight, X } from "lucide-react";
import { api } from "@/lib/poster-client";
import type { Health, Learn, Trend } from "@/lib/gm-learn-calc";

export const BAND = { good: "text-emerald-700", fair: "text-amber-700", weak: "text-red-600" } as const;
const BAR = { good: "bg-emerald-500", fair: "bg-amber-500", weak: "bg-red-500" } as const;
const RING = { good: "stroke-emerald-500", fair: "stroke-amber-500", weak: "stroke-red-500" } as const;

/** The score over the days, as one line: the days run left to right at their true distance, the scale is 0 to 100. */
function Spark({ points }: { points: { day: string; score: number }[] }) {
  const n = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000, a = n(points[0].day), span = Math.max(1, n(points[points.length - 1].day) - a);
  const xy = points.map((p) => [4 + ((n(p.day) - a) / span) * 292, 4 + (1 - p.score / 100) * 40] as const), last = xy[xy.length - 1];
  return (
    <svg viewBox="0 0 300 48" role="img" aria-label={points.map((p) => `${p.day}: ${p.score}`).join(", ")} className="h-12 w-full text-primary">
      <line x1="4" x2="296" y1="44" y2="44" className="stroke-border" strokeWidth="1" />
      <polyline points={xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="3" fill="currentColor" />
    </svg>
  );
}

/** Where a thing that pulls the score down is put right. The AI Manager's own parts live on its "Work and team" page. */
const fixHref = (h?: string) => (!h ? "" : h === "/poster/manager" ? "/poster/manager/desk?tab=work" : h.startsWith("#") ? "/poster/manager/desk" : h);

/** The whole of it: the parts, what pulls it down (each opens the place where it is put right), the score over the days. */
export function HealthFull({ h, tr, hi, onGo }: { h: Health; tr: Trend | null; hi: boolean; /** given = the lines are links (Home) */ onGo?: () => void }) {
  const T = (en: string, x: string) => (hi ? x : en);
  const delta = (n: number) => <span className={`font-semibold tabular-nums ${n > 0 ? "text-emerald-700" : n < 0 ? "text-red-600" : "text-muted"}`}>{n > 0 ? `+${n}` : n}</span>;
  const part = (got: number, of: number) => (got / of >= 0.8 ? "good" : got / of >= 0.6 ? "fair" : "weak");
  return (<>
    <ul className="space-y-2">
      {h.parts.map((p) => (
        <li key={p.key} className="text-sm">
          <span className="flex justify-between"><span>{hi ? p.hi : p.en}</span><span className="tabular-nums text-muted">{p.got}/{p.of}</span></span>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-border"><span className={`block h-full rounded-full ${BAR[part(p.got, p.of)]}`} style={{ width: `${Math.round((p.got / p.of) * 100)}%` }} /></span>
        </li>
      ))}
    </ul>
    {h.pulls.length > 0 ? (
      <div>
        <p className="text-xs font-semibold">{T("What pulls it down", "इसे क्या नीचे खींच रहा है")}</p>
        {onGo ? (
          <ul className="mt-1.5 divide-y divide-border rounded-xl border border-border">
            {h.pulls.map((p, i) => <li key={i}><Link href={fixHref(p.href) || "/poster/manager/desk"} onClick={onGo} className="flex min-h-11 items-center gap-2 px-3 py-2 text-[13px] leading-snug"><span className="min-w-0 flex-1">{hi ? p.hi : p.en}</span><span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-brand-ink">{T("Fix", "ठीक करें")} <ChevronRight className="h-3.5 w-3.5" aria-hidden /></span></Link></li>)}
          </ul>
        ) : <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted">{h.pulls.map((p, i) => <li key={i}>{hi ? p.hi : p.en}</li>)}</ul>}
      </div>
    ) : <p className="text-xs text-muted">{T("Nothing I looked at is pulling it down.", "जो मैंने देखा, उसमें कुछ भी इसे नीचे नहीं खींच रहा।")}</p>}
    {tr ? (
      <div className="space-y-1.5 rounded-xl bg-surface-2 p-3">
        <p className="text-xs font-semibold">{T(`The score over ${tr.days} days`, `${tr.days} दिन में स्कोर`)}</p>
        <Spark points={tr.points} />
        {(tr.week !== null || tr.month !== null) && <p className="text-xs">{tr.week !== null && <>{delta(tr.week)} {T("against a week ago", "एक हफ़्ते पहले से")}</>}{tr.week !== null && tr.month !== null && " · "}{tr.month !== null && <>{delta(tr.month)} {T("against a month ago", "एक महीने पहले से")}</>}</p>}
        <p className="text-xs text-muted">{hi ? tr.say.hi : tr.say.en}</p>
      </div>
    ) : <p className="text-xs text-muted">{T("From today I keep this score each day; after a few days you will see here how it moves.", "आज से मैं यह स्कोर रोज़ रखूँगा; कुछ दिन बाद यहाँ दिखेगा कि यह कैसे बदल रहा है।")}</p>}
  </>);
}

/** The number in a ring. */
function Ring({ score, band, big = false }: { score: number; band: keyof typeof RING; big?: boolean }) {
  const r = 15.5, c = 2 * Math.PI * r;
  return (
    <span className={`relative grid shrink-0 place-items-center ${big ? "h-14 w-14" : "h-10 w-10"}`}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3" className="stroke-border" />
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} className={RING[band]} />
      </svg>
      <span className={`font-extrabold tabular-nums ${big ? "text-lg" : "text-[13px]"} ${BAND[band]}`}>{score}</span>
    </span>
  );
}

type Kept = { at: number; health: Health | null; trend: Trend | null };
const KEEP = "home-health", KEEP_MS = 15 * 60_000;
const kept = (): Kept | null => { try { const k = JSON.parse(sessionStorage.getItem(KEEP) ?? "null") as Kept | null; return k && Date.now() - k.at < KEEP_MS ? k : null; } catch { return null; } };

/** The line in Home's "Today's work" box. Nothing is drawn until there is a score (an account with too little to look at has none). */
export function HealthRow({ hi }: { hi: boolean }) {
  const T = (en: string, x: string) => (hi ? x : en);
  const [k, setK] = useState<Kept | null>(null);
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let on = true;
    // After the screen itself has loaded: the score reads many records, and nobody waits for it. Read again after 15 minutes.
    const t = setTimeout(async () => {
      const had = kept();
      if (had) { if (on) setK(had); return; }
      const r = await api<{ learn?: Learn }>("/api/manager/learn").catch(() => null);
      if (!on || !r?.ok || !r.data.learn) return;
      const now: Kept = { at: Date.now(), health: r.data.learn.health, trend: r.data.learn.trend };
      try { sessionStorage.setItem(KEEP, JSON.stringify(now)); } catch { /* storage off: read each time */ }
      setK(now);
    }, kept() ? 0 : 1200);
    return () => { on = false; clearTimeout(t); };
  }, []);
  const h = k?.health;
  if (!h) return null;
  const n = h.pulls.length, close = () => { setOpen(false); btn.current?.focus(); };
  return (<>
    <button ref={btn} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="flex min-h-[56px] w-full items-center gap-3 border-t border-border px-4 py-2 text-left">
      <Ring score={h.score} band={h.band} />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold leading-snug">{T("Business health", "बिज़नेस की सेहत")}</span>
        <span className="block text-[11px] leading-snug text-muted">{n === 0 ? T("Out of 100 · nothing pulls it down", "100 में से · सब ठीक है") : T(`Out of 100 · ${n} thing${n > 1 ? "s" : ""} to improve`, `100 में से · ${n} बात${n > 1 ? "ें" : ""} सुधारनी ${n > 1 ? "हैं" : "है"}`)}</span>
      </span>
      <span className="inline-flex min-h-9 shrink-0 items-center rounded-lg bg-brand-soft px-2.5 text-xs font-bold text-brand-ink">{T("See", "देखें")}</span>
    </button>
    {open && <HealthSheet h={h} tr={k!.trend} hi={hi} onClose={close} />}
  </>);
}

/** The whole score over Home: from below on a phone, a box in the middle on a computer. */
function HealthSheet({ h, tr, hi, onClose }: { h: Health; tr: Trend | null; hi: boolean; onClose: () => void }) {
  const T = (en: string, x: string) => (hi ? x : en);
  const box = useRef<HTMLDivElement>(null), end = useRef(onClose);
  useEffect(() => { end.current = onClose; });
  useEffect(() => {
    box.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") end.current(); };
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden"; window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = was; };
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={T("Business health", "बिज़नेस की सेहत")} onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl bg-surface text-left text-ink shadow-float outline-none sm:max-w-lg sm:rounded-3xl">
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Ring score={h.score} band={h.band} big />
          <span className="min-w-0 flex-1"><span className="block text-base font-bold leading-tight">{T("Business health", "बिज़नेस की सेहत")}</span><span className="block text-xs text-muted">{T("Out of 100, from what the AI Manager saw today", "100 में से, आज AI Manager ने जो देखा उससे")}</span></span>
          <button type="button" onClick={onClose} aria-label={T("Close", "बंद करें")} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface2 text-muted"><X className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
          <HealthFull h={h} tr={tr} hi={hi} onGo={onClose} />
        </div>
      </div>
    </div>, document.body);
}
