"use client";
// Super Admin → Google checks: the free Google check's runs and the leads it brought (to which card each lead went).
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { adminHeaders } from "@/lib/admin-client";

type Check = { created_at: string; name: string; city: string; score: number; phone: string | null; query: string | null; user_id: string | null; checker?: { name?: string; tester?: boolean } | null };
type Tester = { name: string; phone: string; today: number; week: number; month: number; sent: number; last: string; account: boolean };
type Lead = { created_at: string; name: string; phone: string; message: string; card: string; stage?: "lead" | "joined" | "paying" };
type Funnel = { checks: number; leads: number; joined: number; paying: number };
type ByCard = { card: string; leads: number; joined: number; paying: number };
const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function GoogleChecksAdmin() {
  const [d, setD] = useState<{ checks: Check[]; leads: Lead[]; funnel?: Funnel; byCard?: ByCard[]; byTester?: Tester[] } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { (async () => {
    const r = await fetch("/api/admin/google-checks", { headers: await adminHeaders(), cache: "no-store" });
    if (r.ok) setD(await r.json()); else setErr("Could not load.");
  })(); }, []);
  if (err) return <p className="text-danger">{err}</p>;
  if (!d) return <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted" /></div>;
  const th = "px-3 py-2 text-left text-xs font-semibold text-muted";
  const td = "px-3 py-2 text-sm";
  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Google checks</h1>
        <p className="mt-1 text-muted">The free check at shubhora.com/google-check. Step 3 asks everyone for a name and WhatsApp number. The business owner checking their own business becomes a lead; a team member who ticks &quot;I am checking for a customer&quot; is counted below, and the customer becomes the lead at &quot;Send to customer&quot;. A lead goes to the partner&apos;s card when the visitor came from a partner&apos;s website, on the signed-in user&apos;s own card, else on the company card. Each lead also shows in that account&apos;s Customers → Leads.</p>
      </div>
      {d.funnel && (
        <section className="rounded-2xl border border-border bg-surface p-4 shadow-card">
          <h2 className="font-semibold">Last 30 days: who joined from the check</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {([["Checks run", d.funnel.checks], ["Leads (number left)", d.funnel.leads], ["Joined (account made)", d.funnel.joined], ["Paying now", d.funnel.paying]] as const).map(([l, v], i, a) => (
              <div key={l} className="rounded-xl bg-surface2/60 p-3"><div className="text-2xl font-bold">{v}</div><div className="text-xs text-muted">{l}{i > 0 && a[i - 1][1] ? ` · ${Math.round((v / a[i - 1][1]) * 100)}%` : ""}</div></div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Joined = an account with the lead&apos;s mobile number. Paying = a plan running now.</p>
          {!!d.byCard?.length && (
            <table className="mt-3 w-full"><thead><tr className="border-b border-border"><th className={th}>Lead went to (card)</th><th className={th}>Leads</th><th className={th}>Joined</th><th className={th}>Paying</th></tr></thead>
              <tbody>{d.byCard.map((c) => <tr key={c.card} className="border-b border-border/60"><td className={td}>{c.card}</td><td className={td}>{c.leads}</td><td className={td}>{c.joined}</td><td className={td}>{c.paying}</td></tr>)}</tbody></table>
          )}
        </section>
      )}
      {/* The team (owner, 6 Dec 2026): who ran how many checks for customers, by the number they typed as the checker. */}
      <section className="overflow-x-auto rounded-2xl border border-border bg-surface shadow-card">
        <h2 className="px-4 pt-4 font-semibold">Team: checks run for customers</h2>
        <p className="px-4 pt-1 text-xs text-muted">Counted by the checker&apos;s own number (the &quot;I am checking for a customer&quot; tick). Sent = reports sent to a customer with &quot;Send to customer&quot;. Last 30 days; today is India time.</p>
        {!d.byTester?.length ? <p className="px-4 pb-4 pt-2 text-sm text-muted">No checks run for customers yet.</p> : (
          <table className="mt-2 w-full"><thead><tr className="border-b border-border"><th className={th}>Checked by</th><th className={th}>Number</th><th className={th}>Today</th><th className={th}>7 days</th><th className={th}>30 days</th><th className={th}>Sent</th><th className={th}>Last check</th></tr></thead>
            <tbody>{d.byTester.map((t) => <tr key={t.phone} className="border-b border-border/60"><td className={td}>{t.name}{t.account && <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand-ink">Signed in</span>}</td><td className={`${td} whitespace-nowrap`}>{t.phone}</td><td className={`${td} font-bold`}>{t.today}</td><td className={td}>{t.week}</td><td className={td}>{t.month}</td><td className={td}>{t.sent}</td><td className={`${td} whitespace-nowrap`}>{t.last ? when(t.last) : "—"}</td></tr>)}</tbody></table>
        )}
      </section>
      <section className="overflow-x-auto rounded-2xl border border-border bg-surface shadow-card">
        <h2 className="px-4 pt-4 font-semibold">Leads ({d.leads.length})</h2>
        {d.leads.length === 0 ? <p className="px-4 pb-4 pt-2 text-sm text-muted">No leads yet.</p> : (
          <table className="mt-2 w-full"><thead><tr className="border-b border-border"><th className={th}>When</th><th className={th}>Name</th><th className={th}>Phone</th><th className={th}>Went to card</th><th className={th}>Report</th></tr></thead>
            <tbody>{d.leads.map((l, i) => <tr key={i} className="border-b border-border/60 align-top"><td className={`${td} whitespace-nowrap`}>{when(l.created_at)}</td><td className={td}>{l.name}{l.stage && l.stage !== "lead" && <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${l.stage === "paying" ? "bg-good/15 text-good" : "bg-brand-soft text-brand-ink"}`}>{l.stage === "paying" ? "Paying" : "Joined"}</span>}</td><td className={`${td} whitespace-nowrap`}>{l.phone}</td><td className={td}>{l.card ? <a className="text-brand underline" href={`/c/${l.card}`} target="_blank" rel="noreferrer">{l.card}</a> : "—"}</td><td className={`${td} text-muted`}>{l.message.split("\n")[0]}</td></tr>)}</tbody></table>
        )}
      </section>
      <section className="overflow-x-auto rounded-2xl border border-border bg-surface shadow-card">
        <h2 className="px-4 pt-4 font-semibold">All checks ({d.checks.length})</h2>
        {d.checks.length === 0 ? <p className="px-4 pb-4 pt-2 text-sm text-muted">No checks yet.</p> : (
          <table className="mt-2 w-full"><thead><tr className="border-b border-border"><th className={th}>When</th><th className={th}>Business</th><th className={th}>City</th><th className={th}>Score</th><th className={th}>Checked by</th><th className={th}>Phone</th><th className={th}>Signed in</th></tr></thead>
            <tbody>{d.checks.map((c, i) => <tr key={i} className="border-b border-border/60"><td className={`${td} whitespace-nowrap`}>{when(c.created_at)}</td><td className={td}>{c.name}</td><td className={td}>{c.city}</td><td className={td}>{c.score}</td><td className={td}>{c.checker?.name || "—"}{c.checker?.tester && <span className="ml-1.5 rounded-full bg-surface2 px-1.5 py-0.5 text-[10px] font-semibold text-muted">team</span>}</td><td className={`${td} whitespace-nowrap`}>{c.phone || "—"}</td><td className={td}>{c.user_id ? "Yes" : "No"}</td></tr>)}</tbody></table>
        )}
      </section>
    </div>
  );
}
