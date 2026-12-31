"use client";
// Staff leaderboard (29 Dec 2026): who made how many calls, how many connected, minutes on the phone, leads converted, bills and their
// money — per day, week or month (lib/staff-board.ts). The menu stands on top: Day · Week · Month, then the range. An agent sees only
// their own line; the owner and a manager see everybody.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, LoaderCircle, Trophy } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ReportsDoor } from "@/components/mobile/reports-door";

type By = "day" | "week" | "month";
type Cell = { who: string; period: string; calls: number; connected: number; seconds: number; converted: number; bills: number; billed_paise: number };
type Board = { by: By; periods: string[]; people: { id: string; name: string }[]; cells: Cell[]; totals: Record<string, Omit<Cell, "who" | "period">>; error?: string };
const WS_KEY = "akp-crm-ws";
const mins = (s: number) => (s ? `${Math.round(s / 60)}` : "0");
const rupees = (p: number) => (p ? `₹${Math.round(p / 100).toLocaleString("en-IN")}` : "—");

function periodLabel(p: string, by: By, hi: boolean): string {
  if (by === "month") { const [y, m] = p.split("-").map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(hi ? "hi-IN" : "en-IN", { month: "long", year: "numeric", timeZone: "UTC" }); }
  const d = new Date(`${p}T00:00:00Z`);
  const day = d.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  if (by === "day") return day;
  const end = new Date(d.getTime() + 6 * 86400000).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${day} – ${end}`;
}

export default function LeaderboardPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [by, setBy] = useState<By>("day");
  const [days, setDays] = useState(7);
  const [b, setB] = useState<Board | null>(null);
  const [err, setErr] = useState("");
  const [as] = useState<string | null>(() => { try { return localStorage.getItem(WS_KEY); } catch { return null; } });
  useEffect(() => { (async () => { if (!(await isLoggedIn())) router.replace(`/login?next=${encodeURIComponent("/poster/crm/leaderboard")}`); })(); }, [router]);
  useEffect(() => {
    setB(null); setErr("");
    api<Board>(`/api/crm/leaderboard/board?by=${by}&days=${days}${as ? `&as=${as}` : ""}`).then((r) => { if (r.ok) setB(r.data); else setErr(r.data.error || T("Could not load.", "लोड नहीं हो सका।")); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [by, days, as]);
  const pick = (k: By) => { setBy(k); setDays(k === "day" ? 7 : k === "week" ? 30 : 90); };
  const chip = (on: boolean) => `min-h-10 rounded-full border px-3.5 text-sm font-semibold ${on ? "border-brand bg-brand text-white" : "border-border bg-surface text-ink"}`;
  const people = b?.people ?? [];
  const ranked = [...people].sort((x, y) => { const a = b?.totals[x.id], c = b?.totals[y.id]; return (c?.billed_paise ?? 0) - (a?.billed_paise ?? 0) || (c?.converted ?? 0) - (a?.converted ?? 0) || (c?.connected ?? 0) - (a?.connected ?? 0) || (c?.calls ?? 0) - (a?.calls ?? 0); });
  const th = "px-2 py-1.5 text-left text-xs font-semibold text-muted";
  const td = "px-2 py-1.5 text-sm tabular-nums";
  return (
    <main className="mx-auto w-full max-w-4xl px-4 pb-24 pt-3">
      <div className="flex items-center gap-2">
        <Link href="/poster/crm" aria-label={T("Back", "वापस")} className="grid h-10 w-9 place-items-center rounded-lg text-muted hover:bg-surface2"><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="flex items-center gap-2 text-lg font-bold text-ink"><Trophy className="h-5 w-5 text-brand" />{T("Staff leaderboard", "Staff leaderboard")}</h1>
      </div>
      <p className="mt-1 text-xs text-muted">{T("Calls, minutes on the phone, customers won and bills — per person. From the CRM's calls and the bills already made; nothing to fill in.", "Calls, phone पर मिनट, जीते ग्राहक और बिल — हर व्यक्ति के। CRM की calls और बने हुए बिलों से; कुछ भरना नहीं।")}</p>
      <div className="mt-3"><ReportsDoor at="staff" hi={hi} /></div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {(["day", "week", "month"] as const).map((k) => <button key={k} type="button" onClick={() => pick(k)} className={chip(by === k)}>{k === "day" ? T("Day", "दिन") : k === "week" ? T("Week", "हफ़्ता") : T("Month", "महीना")}</button>)}
        <span className="mx-1 h-6 w-px bg-border" />
        {[7, 30, 90].map((n) => <button key={n} type="button" onClick={() => setDays(n)} className={chip(days === n)}>{n} {T("days", "दिन")}</button>)}
      </div>
      {err && <p role="alert" className="mt-4 text-sm text-danger">{err}</p>}
      {!b && !err && <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}
      {b && (
        <>
          <section className="mt-4 overflow-x-auto rounded-2xl border border-border bg-surface">
            <table className="w-full min-w-[560px]">
              <thead><tr className="border-b border-border"><th className={th}>#</th><th className={th}>{T("Person", "व्यक्ति")}</th><th className={th}>{T("Calls", "Calls")}</th><th className={th}>{T("Connected", "बात हुई")}</th><th className={th}>{T("Minutes", "मिनट")}</th><th className={th}>{T("Won", "जीते")}</th><th className={th}>{T("Bills", "बिल")}</th><th className={th}>{T("Billed", "बिल की रक़म")}</th></tr></thead>
              <tbody>
                {ranked.map((p, i) => { const t = b.totals[p.id]; return (
                  <tr key={p.id} className="border-t border-border">
                    <td className={td}>{i === 0 && (t?.billed_paise || t?.connected) ? "🏆" : i + 1}</td>
                    <td className={`${td} font-semibold text-ink`}>{p.name}</td>
                    <td className={td}>{t?.calls ?? 0}</td><td className={td}>{t?.connected ?? 0}</td><td className={td}>{mins(t?.seconds ?? 0)}</td><td className={td}>{t?.converted ?? 0}</td><td className={td}>{t?.bills ?? 0}</td><td className={td}>{rupees(t?.billed_paise ?? 0)}</td>
                  </tr>
                ); })}
                {!ranked.length && <tr><td colSpan={8} className="px-3 py-8 text-center text-sm text-muted">{T("Nothing in this range yet.", "इस समय में अभी कुछ नहीं।")}</td></tr>}
              </tbody>
            </table>
          </section>
          {b.periods.length > 0 && (
            <section className="mt-4 space-y-3">
              <h2 className="text-sm font-semibold text-ink">{by === "day" ? T("Day by day", "दिन के हिसाब से") : by === "week" ? T("Week by week", "हफ़्ते के हिसाब से") : T("Month by month", "महीने के हिसाब से")}</h2>
              {b.periods.map((p) => (
                <div key={p} className="rounded-2xl border border-border bg-surface p-3">
                  <p className="text-xs font-semibold text-muted">{periodLabel(p, by, hi)}</p>
                  <ul className="mt-1.5 space-y-1">
                    {b.cells.filter((c) => c.period === p).map((c) => (
                      <li key={c.who} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
                        <span className="min-w-28 font-semibold text-ink">{people.find((x) => x.id === c.who)?.name ?? T("Staff", "Staff")}</span>
                        <span className="text-muted">📞 {c.calls} · {T("connected", "बात हुई")} {c.connected} · {mins(c.seconds)} {T("min", "मिनट")}</span>
                        {c.converted > 0 && <span className="text-good">🏷 {c.converted} {T("won", "जीते")}</span>}
                        {c.bills > 0 && <span className="text-brand-ink">🧾 {c.bills} · {rupees(c.billed_paise)}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}
