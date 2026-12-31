"use client";
// The day report of the job cards: what was taken and what was handed over on a day, the money that came in by how it was
// paid, and what is still pending now. Worked out in lib/jobs-more.ts (dayReport); for those who see every order.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, LoaderCircle } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { fmtDay, rupees, type JobSetup } from "@/lib/jobs";
import { PAY_MODES, dayPlus, type DayReport } from "@/lib/jobs-more";
import { StatusBadge, useWorkspace } from "@/components/orders/orders-common";

type Line = { id: string; number: number; customer_name: string; what: string; qty: number; status: string; amount_paise: number; due_paise: number };
type Answer = { report: DayReport; day: string; today: string; money: boolean; setup?: JobSetup; takenJobs: Line[]; deliveredJobs: Line[]; error?: string };

export default function OrdersDayReport() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace();
  const [day, setDay] = useState("");   // "" = today (the server says which day that is)
  const [d, setD] = useState<Answer | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    if (!(await isLoggedIn())) { router.replace("/login?next=/poster/orders/report"); return; }
    const p = new URLSearchParams(ws.q); if (day) p.set("day", day);
    const qs = p.toString();
    const r = await api<Answer>(`/api/jobs/report${qs ? `?${qs}` : ""}`, { fresh: true });
    if (!r.ok) { setErr(r.data?.error || T("Could not load. Please try again.", "Load नहीं हुआ। फिर try करें।")); return; }
    setErr(""); setD(r.data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.q, day, router]);
  useEffect(() => { void load(); }, [load]);

  if (!d) return err ? <ErrNote err={err} /> : <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const r = d.report;
  const isToday = d.day === d.today;
  const card = "space-y-2 rounded-2xl border border-border bg-surface p-4 shadow-card";
  const tile = "rounded-xl bg-bg p-3 text-center";
  const jobsList = (rows: Line[]) => (
    <ul className="divide-y divide-border text-sm">
      {rows.map((j) => (
        <li key={j.id}>
          <Link href={`/poster/orders/${j.id}`} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0"><b className="block truncate">#{j.number} · {j.customer_name}</b><span className="block truncate text-[11px] text-muted">{j.what}{j.qty > 1 ? ` × ${j.qty}` : ""}</span></span>
            <span className="shrink-0 text-right"><StatusBadge status={j.status} hi={hi} setup={d.setup} />{d.money && j.amount_paise > 0 && <span className="block text-[11px] font-semibold tabular-nums">{rupees(j.amount_paise)}{j.due_paise > 0 ? ` · ${T("due", "बाकी")} ${rupees(j.due_paise)}` : ""}</span>}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
  const modes = [...PAY_MODES.map((m) => ({ key: m.key as keyof DayReport["money"], label: hi ? m.hi : m.en })), { key: "other" as const, label: T("Not said", "नहीं बताया") }];

  return (
    <div className="space-y-4 pb-10">
      <div className="flex items-center gap-2"><Link href="/poster/orders" className="text-muted" aria-label={T("Back", "पीछे")}><ChevronLeft className="h-5 w-5" /></Link><h1 className="flex-1 text-lg font-bold">{T("Day report", "दिन की रिपोर्ट")}</h1></div>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => { setD(null); setDay(dayPlus(d.day, -1)); }} aria-label={T("The day before", "पिछला दिन")} className="rounded-xl border border-border bg-surface p-2"><ChevronLeft className="h-4 w-4" /></button>
        <input type="date" aria-label={T("Day", "दिन")} className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm" value={d.day} max={d.today} onChange={(e) => { if (e.target.value) { setD(null); setDay(e.target.value); } }} />
        <button type="button" disabled={isToday} onClick={() => { setD(null); setDay(dayPlus(d.day, 1)); }} aria-label={T("The next day", "अगला दिन")} className="rounded-xl border border-border bg-surface p-2 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
        {!isToday && <button type="button" onClick={() => { setD(null); setDay(""); }} className="rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold">{T("Today", "आज")}</button>}
      </div>
      {err && <p className="text-sm font-semibold text-danger">{err}</p>}

      <div className="grid grid-cols-2 gap-2">
        <p className={`${tile} border border-border bg-surface`}><b className="block text-2xl tabular-nums">{r.taken.jobs}</b><span className="text-xs text-muted">{T("Jobs taken", "Job लिए")}</span>{d.money && r.taken.paise > 0 && <span className="block text-[11px] font-semibold">{T("Charge", "Charge")} {rupees(r.taken.paise)}</span>}</p>
        <p className={`${tile} border border-border bg-surface`}><b className="block text-2xl tabular-nums">{r.delivered.jobs}</b><span className="text-xs text-muted">{T("Jobs delivered", "Job दे दिए")}</span>{d.money && r.delivered.paise > 0 && <span className="block text-[11px] font-semibold">{T("Charge", "Charge")} {rupees(r.delivered.paise)}</span>}</p>
      </div>

      {d.money && (
        <section className={card}>
          <div className="flex items-center justify-between"><p className="text-sm font-bold">{T("Money in on this day", "इस दिन आया पैसा")}</p><b className="text-base tabular-nums">{rupees(r.money.total)}</b></div>
          <div className="grid grid-cols-5 gap-1.5">
            {modes.map((m) => <p key={m.key} className={`${tile} px-1`}><b className="block text-sm tabular-nums">{rupees(r.money[m.key])}</b><span className="text-[11px] text-muted">{m.label}</span></p>)}
          </div>
          <p className="text-[11px] text-muted">{T("Advances, payments and balances taken at delivery, on job cards. A payment undone on this day comes off.", "Job card पर लिया advance, payment और देते समय लिया बाकी पैसा। इस दिन गलत बताई payment घट जाती है।")}</p>
        </section>
      )}

      <section className={card}>
        <p className="text-sm font-bold">{T("Still pending (as of now)", "अभी बाकी (इस समय)")}</p>
        <div className="grid grid-cols-3 gap-2 text-xs">
          <p className={tile}><b className="block text-lg tabular-nums">{r.pending.jobs}</b>{T("jobs in the shop", "job दुकान में")}</p>
          <p className={tile}><b className={`block text-lg tabular-nums ${r.pending.late > 0 ? "text-danger" : ""}`}>{r.pending.late}</b>{isToday ? T("late", "देर हो गई") : T("were due before this day", "इस दिन से पहले देने थे")}</p>
          <p className={tile}><b className={`block text-lg tabular-nums ${r.pending.urgent > 0 ? "text-danger" : ""}`}>{r.pending.urgent}</b>{T("urgent", "जल्दी के")}</p>
          <p className={tile}><b className="block text-lg tabular-nums">{r.dueThatDay}</b>{isToday ? T("to give today", "आज देने हैं") : `${T("to give on", "देने हैं")} ${fmtDay(d.day)}`}</p>
          <p className={tile}><b className="block text-lg tabular-nums">{r.trials}</b>{isToday ? T("trials today", "आज trial") : `${T("trials on", "trial")} ${fmtDay(d.day)}`}</p>
          {d.money && <p className={tile}><b className={`block text-lg tabular-nums ${r.pending.duePaise > 0 ? "text-amber-700" : ""}`}>{rupees(r.pending.duePaise)}</b>{T("still to come", "पैसे बाकी")} · {r.pending.dueJobs} {T("jobs", "job")}</p>}
        </div>
      </section>

      {d.takenJobs.length > 0 && <section className={card}><p className="text-sm font-bold">{T("Taken on this day", "इस दिन लिए")} ({r.taken.jobs})</p>{jobsList(d.takenJobs)}</section>}
      {d.deliveredJobs.length > 0 && <section className={card}><p className="text-sm font-bold">{T("Delivered on this day", "इस दिन दिए")} ({r.delivered.jobs})</p>{jobsList(d.deliveredJobs)}</section>}
    </div>
  );
}
