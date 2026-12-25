"use client";

// The AI Manager and the team (phase 7, docs/ai-manager-gm.md): one list of the people out of the app's lists (who is missing where),
// whether the team has more work than hands, customer chats nobody answered, and the open complaints. It reads; the one thing it changes
// is on the owner's tap: a person missing from a list is added to it (through the AI Manager's and the register's own routes).
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import type { Level, Member, Team } from "@/lib/gm-team-calc";

const DOT: Record<Level, string> = { act: "bg-red-500", watch: "bg-amber-500", ok: "bg-emerald-500" };
const chip = "rounded-full border border-border px-2 py-0.5 text-[11px]";

export function ManagerTeam({ tick = 0 }: { /** changes when something was done on the screen: it reads again */ tick?: number }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [team, setTeam] = useState<Team | null>(null);
  const load = useCallback(async () => {
    const r = await api<{ team?: Team }>("/api/manager/crew", { fresh: true }).catch(() => null);
    if (r?.ok && r.data.team) setTeam(r.data.team);
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), tick ? 2000 : 0); return () => clearTimeout(t); }, [load, tick]);
  // Closing a gap: first tap shows what will happen, the second does it. busy = the person being added; said = the result, per person.
  const [ask, setAsk] = useState(""), [busy, setBusy] = useState(""), [said, setSaid] = useState<Record<string, { ok: boolean; text: string }>>({});
  const fixNow = async (m: Member) => {
    if (busy) return;
    setBusy(m.key);
    const r = m.fix === "manager"
      ? await api<{ error?: string }>("/api/manager", { method: "POST", json: { action: "person_add", name: m.name, phone: m.phone, role: m.post } }).catch(() => null)
      : await api<{ error?: string }>("/api/biz", { method: "POST", json: { kind: "staff", record: { person: m.name, phone: m.phone, title: m.post } } }).catch(() => null);
    const plan = !r?.ok && r?.status === 403;
    setSaid((x) => ({ ...x, [m.key]: r?.ok ? { ok: true, text: m.fix === "manager" ? T("Added to the AI Manager.", "AI Manager में जोड़ दिया।") : T("Added to the staff register. Fill in salary and joining date there.", "स्टाफ़ रजिस्टर में जोड़ दिया। वेतन और जॉइनिंग की तारीख़ वहाँ भरें।") }
      : { ok: false, text: plan ? T("The staff register is part of a paid plan that is not running on this account.", "स्टाफ़ रजिस्टर एक paid plan का हिस्सा है, जो इस खाते पर चालू नहीं है।") : r?.data?.error || T("Could not add just now. Try again.", "अभी जोड़ नहीं पाया। फिर कोशिश करें।") } }));
    setBusy(""); setAsk("");
    if (r?.ok) void load();
  };
  if (!team) return null;
  const rows = [team.demand && { key: "demand", ...team.demand, href: team.demand.hire ? "/poster/biz/job" : "", label: T("Open a job", "नौकरी निकालें") }, team.chats && { key: "chats", ...team.chats, href: team.chats.waiting ? "/crm" : "", label: T("Open the chats", "चैट खोलें") },
    team.complaints && { key: "complaints", ...team.complaints, href: (team.complaints.register ?? 0) > 0 ? "/poster/biz/ticket" : "", label: T("Open the register", "रजिस्टर खोलें") }].filter((x): x is NonNullable<typeof x> => !!x);
  if (!rows.length && team.members.length < 2) return null;
  const title = (k: string) => (k === "demand" ? T("Work and hands", "काम और हाथ") : k === "chats" ? T("Customer chats", "ग्राहकों की चैट") : T("Complaints", "शिकायतें"));

  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-sm font-bold">{T("The team, as I see it", "टीम, जैसी मुझे दिखती है")}</h2>
      {rows.length > 0 && (
        <ul className="mt-3 space-y-2">
          {rows.map((r) => (
            <li key={r.key} className="flex items-start gap-2.5 rounded-xl border border-border p-2.5">
              <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[r.level]}`} />
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title(r.key)}</span><span className="block text-xs text-muted">{hi ? r.hi : r.en}</span>
                {r.href && <Link href={r.href} className="mt-1 inline-block text-xs font-semibold text-brand">{r.label} →</Link>}</span>
            </li>
          ))}
        </ul>
      )}

      {team.load.some((l) => l.given > 0 || l.open > 0) && (
        <details className="group mt-3 rounded-xl border border-border">
          <summary className="flex cursor-pointer list-none items-center gap-2 p-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 flex-1">{T("Each person's work, last 30 days", "हर व्यक्ति का काम, पिछले 30 दिन")}</span>
            <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
          </summary>
          <div className="overflow-x-auto border-t border-border p-3"><table className="w-full text-left text-sm">
            <thead className="text-xs text-muted"><tr><th className="px-2 py-1 font-medium" /><th className="px-2 py-1 text-right font-medium">{T("Given", "दिए")}</th><th className="px-2 py-1 text-right font-medium">{T("Done", "हुए")}</th><th className="px-2 py-1 text-right font-medium">{T("Late", "देर")}</th><th className="px-2 py-1 text-right font-medium">{T("Open now", "अभी खुले")}</th></tr></thead>
            <tbody className="divide-y divide-border">
              {team.load.filter((l) => l.given > 0 || l.open > 0).map((l) => <tr key={l.id}><td className="px-2 py-1">{l.name}{l.heavy && <span className="ml-1.5 rounded-full bg-red-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">{T("overloaded", "ज़्यादा बोझ")}</span>}</td><td className="px-2 py-1 text-right tabular-nums">{l.given}</td><td className="px-2 py-1 text-right tabular-nums">{l.done}</td><td className={`px-2 py-1 text-right tabular-nums ${l.late ? "font-semibold text-red-600" : ""}`}>{l.late}</td><td className="px-2 py-1 text-right tabular-nums">{l.open}</td></tr>)}
            </tbody>
          </table></div>
        </details>
      )}

      {team.members.length > 0 && team.lists > 1 && (
        <details className="group mt-3 rounded-xl border border-border">
          <summary className="flex cursor-pointer list-none items-center gap-2 p-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 flex-1">{T("One list of your people", "आपके लोगों की एक सूची")}<span className="block text-xs font-normal text-muted">{team.gaps ? T(`${team.members.length} people; ${team.gaps} not the same in every list`, `${team.members.length} लोग; ${team.gaps} हर सूची में एक जैसे नहीं`) : T(`${team.members.length} people; the lists agree`, `${team.members.length} लोग; सूचियाँ मिलती हैं`)}</span></span>
            <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
          </summary>
          <ul className="space-y-2 border-t border-border p-3">
            {team.members.map((m) => (
              <li key={m.key} className="text-sm">
                <span className="font-semibold">{m.name || T("No name", "नाम नहीं")}</span>{m.phone && <span className="ml-1.5 text-xs text-muted">{m.phone.slice(0, 5)} {m.phone.slice(5)}</span>}
                <span className="mt-1 flex flex-wrap gap-1">{m.manager && <span className={chip}>AI Manager</span>}{m.register && <span className={chip}>{T("Staff register", "स्टाफ़ रजिस्टर")}</span>}{m.login && <span className={chip}>{T("App login", "ऐप लॉगिन")}</span>}{m.crm && <span className={chip}>CRM</span>}</span>
                {m.gap && <span className="mt-1 block text-xs text-amber-700">{hi ? m.gap.hi : m.gap.en}</span>}
                {said[m.key] ? <span role="status" className={`mt-1 block text-xs ${said[m.key].ok ? "text-emerald-700" : "text-red-600"}`}>{said[m.key].text}</span>
                  : m.fix && ask !== m.key ? <button type="button" onClick={() => setAsk(m.key)} className="mt-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold">{m.fix === "manager" ? T("Add to the AI Manager", "AI Manager में जोड़ें") : T("Add to the staff register", "स्टाफ़ रजिस्टर में जोड़ें")}</button>
                  : m.fix ? (
                    <span className="mt-1.5 block rounded-lg bg-surface-2 p-2.5 text-xs">
                      {m.fix === "manager" ? T(`${m.name} will be in the AI Manager${m.post ? ` as “${m.post}”` : ""}. Nothing is sent now; while the AI Manager is on, the evening question goes to ${m.phone.slice(0, 5)} ${m.phone.slice(5)} on WhatsApp.`, `${m.name} AI Manager में जुड़ जाएँगे${m.post ? ` (“${m.post}”)` : ""}। अभी कुछ नहीं भेजा जाएगा; AI Manager चालू रहने पर शाम का सवाल WhatsApp पर ${m.phone.slice(0, 5)} ${m.phone.slice(5)} को जाएगा।`)
                        : T(`${m.name} will be written on the staff register${m.post ? ` as “${m.post}”` : ""}, with nothing else filled in. No message goes to anyone.`, `${m.name} स्टाफ़ रजिस्टर में लिखे जाएँगे${m.post ? ` (“${m.post}”)` : ""}, बाकी खाने खाली रहेंगे। किसी को कोई मैसेज नहीं जाएगा।`)}
                      <span className="mt-2 flex gap-2"><button type="button" disabled={!!busy} onClick={() => void fixNow(m)} className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-white disabled:opacity-60">{busy === m.key ? T("Adding…", "जोड़ रहा हूँ…") : T("Yes, add", "हाँ, जोड़ें")}</button><button type="button" disabled={!!busy} onClick={() => setAsk("")} className="rounded-lg border border-border px-3 py-1.5 font-semibold">{T("No", "नहीं")}</button></span>
                    </span>
                  ) : null}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
