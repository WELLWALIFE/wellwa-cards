"use client";

// The AI Manager's eyes on the rest of the business (phase 4, docs/ai-manager-gm.md): the three things that matter most today, what
// stands where (expenses, suppliers, repairs, complaints, follow-ups, website orders, bookings, Google, posting, the team's work), and
// the last seven days against the seven before. It only reads; every line opens the screen where the thing is put right.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import type { Eyes, Level, Top, WeekRow } from "@/lib/gm-eyes-calc";

const DOT: Record<Level, string> = { act: "bg-red-500", watch: "bg-amber-500", ok: "bg-emerald-500" };
const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function ManagerEyes({ tick = 0, onTab }: { /** changes when something was done on the screen: it reads again */ tick?: number; onTab?: (tab: "people" | "work") => void }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [eyes, setEyes] = useState<Eyes | null>(null);
  const load = useCallback(async () => {
    const r = await api<{ eyes?: Eyes }>("/api/manager/eyes", { fresh: true }).catch(() => null);
    if (r?.ok && r.data.eyes) setEyes(r.data.eyes);
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), tick ? 2000 : 0); return () => clearTimeout(t); }, [load, tick]);
  if (!eyes) return null;

  const go = (href: string, children: React.ReactNode, cls: string) => {
    if (href.startsWith("#")) return <button type="button" className={cls} onClick={() => document.getElementById(href.slice(1))?.scrollIntoView({ behavior: "smooth", block: "center" })}>{children}</button>;
    if (href === "/poster/manager") return <button type="button" className={cls} onClick={() => onTab?.("work")}>{children}</button>;
    return <Link href={href} className={cls}>{children}</Link>;
  };
  const three = (t: Top, i: number) => (
    <li key={t.key}>
      {go(t.href, <>
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-white">{i + 1}</span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{hi ? t.hi : t.en}</span><span className="mt-0.5 block text-xs text-muted">{hi ? t.whyHi : t.whyEn}</span></span>
        <ChevronRight aria-hidden className="mt-1 h-4 w-4 shrink-0 text-muted" />
      </>, "flex w-full items-start gap-2.5 rounded-xl border border-border p-2.5 text-left")}
    </li>
  );
  const move = (w: WeekRow) => {
    if (!w.b) return <span className="text-muted">{T("new", "नया")}</span>;
    const pct = Math.round(((w.a - w.b) / w.b) * 100), good = w.lowGood ? pct <= 0 : pct >= 0;
    return <span className={pct === 0 ? "text-muted" : good ? "text-emerald-700" : "text-red-600"}>{pct > 0 ? "▲" : pct < 0 ? "▼" : ""} {Math.abs(pct)}%</span>;
  };
  const fig = (w: WeekRow, n: number) => (w.money ? rs(n) : String(Math.round(n)));
  const act = eyes.seen.filter((s) => s.level !== "ok").length;

  return (<>
    <section className="rounded-2xl border border-brand/30 bg-brand-soft/30 p-4">
      <h2 className="text-sm font-bold">{T("Today's three", "आज की तीन बातें")}</h2>
      <p className="mt-0.5 text-xs text-muted">{T("Out of everything I looked at this morning, this matters most.", "आज सुबह मैंने जो कुछ देखा, उसमें सबसे ज़रूरी यह है।")}</p>
      {eyes.three.length ? <ol className="mt-3 space-y-1.5">{eyes.three.map(three)}</ol>
        : <p className="mt-3 rounded-xl bg-emerald-500/10 p-2.5 text-sm">{T("Nothing is waiting on you today. I will tell you when something does.", "आज आपके लिए कुछ रुका हुआ नहीं है। जब कुछ होगा, मैं बता दूँगा।")}</p>}
    </section>

    {(eyes.seen.length > 0 || eyes.calm.length > 0) && (
      <details className="group rounded-2xl border border-border bg-surface">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-bold [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">{T("Around the business", "पूरे बिज़नेस पर नज़र")}<span className="block text-xs font-normal text-muted">{act ? T(`${act} ${act === 1 ? "place needs" : "places need"} a look`, `${act} जगह देखने की ज़रूरत है`) : T("All quiet", "सब ठीक चल रहा है")}</span></span>
          <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
        </summary>
        <div className="border-t border-border p-4">
          <ul className="space-y-2">
            {eyes.seen.map((s) => (
              <li key={s.key}>
                {go(s.href, <>
                  <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[s.level]}`} />
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{hi ? s.hi : s.en}</span>{s.lines.map((l, i) => <span key={i} className="block text-xs text-muted">{hi ? l.hi : l.en}</span>)}</span>
                  <ChevronRight aria-hidden className="mt-1 h-4 w-4 shrink-0 text-muted" />
                </>, "flex w-full items-start gap-2.5 rounded-xl border border-border p-2.5 text-left")}
              </li>
            ))}
          </ul>
          {eyes.calm.length > 0 && <p className="mt-3 text-xs text-muted">{T("Also looked at, nothing waiting: ", "यह भी देखा, कुछ रुका नहीं: ")}{eyes.calm.map((c) => (hi ? c.hi : c.en)).join(", ")}.</p>}
        </div>
      </details>
    )}

    {eyes.week && eyes.week.rows.length > 0 && (
      <details className="group rounded-2xl border border-border bg-surface">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-bold [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">{T("The last 7 days", "पिछले 7 दिन")}<span className="block text-xs font-normal text-muted">{eyes.week.from} → {eyes.week.to}</span></span>
          <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
        </summary>
        <div className="border-t border-border p-4">
          {eyes.week.short && <p className="mb-2 rounded-xl bg-amber-500/10 p-2.5 text-xs">{T("My daily record does not go back two full weeks yet, so the comparison is not complete.", "मेरा रोज़ का रिकॉर्ड अभी पूरे दो हफ़्ते पुराना नहीं है, इसलिए तुलना अधूरी है।")}</p>}
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead className="text-xs text-muted"><tr><th className="px-2 py-1.5 font-medium" /><th className="px-2 py-1.5 text-right font-medium">{T("Last 7 days", "पिछले 7 दिन")}</th><th className="px-2 py-1.5 text-right font-medium">{T("The 7 before", "उससे पहले के 7")}</th><th className="px-2 py-1.5 text-right font-medium" /></tr></thead>
            <tbody className="divide-y divide-border">
              {eyes.week.rows.map((w) => <tr key={w.key}><td className="px-2 py-1.5">{hi ? w.hi : w.en}</td><td className="px-2 py-1.5 text-right font-semibold tabular-nums">{fig(w, w.a)}</td><td className="px-2 py-1.5 text-right tabular-nums text-muted">{fig(w, w.b)}</td><td className="px-2 py-1.5 text-right text-xs tabular-nums">{move(w)}</td></tr>)}
            </tbody>
          </table></div>
        </div>
      </details>
    )}
  </>);
}
