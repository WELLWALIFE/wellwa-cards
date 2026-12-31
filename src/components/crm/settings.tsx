"use client";
// Settings (docs/crm-pro.md 6, 3.13): calling behaviour + the existing sheets (quick replies, team, menu bot,
// integrations, import, export). Reports = the existing analytics sheet, inline, plus a calls line.
// Four headings of thin lines since 27 Dec 2026 (components/crm/settings-parts.tsx); before, twelve cards and a wall of buttons.
import { STAGE_KEYS } from "@/lib/crm-forecast";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { STAGE_BASE, STAGE_LABEL, applyStageNames } from "@/components/crm/i18n";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Zap, Users, GitBranch, Plug, Link2, Upload, Download, UserCheck, LoaderCircle, Check, PhoneCall, BellRing, Copy, ListPlus, Tags, Workflow, Ban } from "lucide-react";
import { api } from "@/lib/poster-client";
import { Templates, TeamSheet, ImportSheet, FlowSheet, IntegrationsSheet, AnalyticsSheet } from "@/components/crm/crm";
import { useShell, inputCls, Chip, type Prefs, type CrmField } from "@/components/crm/shared";
import { DuplicatesSheet, ContactsImport, Leaderboard } from "@/components/crm/sales";
import { LeadSourcesSheet } from "@/components/crm/lead-sources";
import { FollowupCard } from "@/components/crm/followup";
import { Fold, Group, Line } from "@/components/crm/settings-parts";
import { csatWords, type CsatSummary } from "@/lib/wa-csat-calc";
import { monthWord, SOURCE_WORDS, type MonthForecast } from "@/lib/crm-ahead";

export function SettingsSection({ onChanged }: { onChanged: () => void }) {
  const { L, ws, ctx, as } = useShell();
  const router = useRouter();
  // Back from the Facebook lead-forms login (?fbleads=pick or a reason): Lead sources opens at its Facebook card.
  const q = useSearchParams(), fbReturn = q.get("fbleads") ?? "";
  // ?open=sources | integrations: from Home's set-up box; closing it takes the word off the address, so a reload does not open it again.
  const want = q.get("open") === "sources" ? "sources" as const : q.get("open") === "integrations" ? "integrations" as const : "" as const;
  const [picked, setSheet] = useState<"" | "tpl" | "team" | "import" | "flow" | "integrations" | "dups" | "sources">(() => (fbReturn ? "sources" : ""));
  const sheet = picked || want;
  const closeOpened = () => { setSheet(""); if (want) router.replace("/poster/crm?s=settings", { scroll: false }); };
  const [p, setP] = useState<Prefs>(ws.prefs);
  const [busy, setBusy] = useState(false); const [ok, setOk] = useState(false); const [err, setErr] = useState("");
  const owner = ctx.role === "owner";
  const fieldList: CrmField[] = p.fields ?? [];
  const setField = (i: number, patch: Partial<CrmField>) => { setOk(false); setP({ ...p, fields: fieldList.map((f, j) => (j === i ? { ...f, ...patch } : f)) }); };
  async function save() {
    setBusy(true); setOk(false); setErr("");
    const r = await api<{ prefs: Prefs; error?: string }>("/api/crm/automations", { method: "PUT", json: { ...p, sales_target_k: undefined, stage_names: undefined, stage_rules: undefined, assign_rules: undefined, segments: undefined, followup: undefined, fields: (p.fields ?? []).map((f) => ({ ...f, options: f.type === "choice" ? (f.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined })) } });   // the target is set on Reports, saved filters on Customers, auto follow-up on its own card
    setBusy(false); if (!r.ok) { setErr(r.data.error || L.failed); return; } setP(r.data.prefs); setOk(true); onChanged();
  }
  async function exportCsv() {
    const own = ws.prefs.fields ?? [];   // the business's own fields, one column each
    const rows = [["Name", "Phone", "City", "Business", "Stage", "Kind", "Tags", "Score", "Value", "Follow-up", "Source", "Calls", "Last activity", "Notes", "Created", ...own.map((f) => f.label)]];
    for (let page = 0; page < 40; page += 1) {
      const r = await api<{ leads: Record<string, unknown>[]; more: boolean }>(`/api/crm/leads?page=${page}${own.length ? "&extra=1" : ""}${as ? `&as=${as}` : ""}`);
      if (!r.ok) break;
      for (const l of r.data.leads) rows.push([l.name, l.phone, l.city, l.business, l.status, l.kind, (l.tags as string[] ?? []).join(" "), l.score, Number(l.value_paise ?? 0) / 100, l.next_follow_up ?? "", l.source, l.calls_count, l.last_activity_at, l.notes, l.created_at, ...own.map((f) => (l.extra as Record<string, string> | undefined)?.[f.key] ?? "")].map((v) => String(v ?? "")));
      if (!r.data.more) break;
    }
    const csv = "﻿" + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" })); a.download = `customers-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  }
  const T = (en: string, hi: string) => (L.hi ? hi : en);
  const boss = ctx.role !== "agent";
  return (
    <div className="space-y-3 @3xl:grid @3xl:grid-cols-2 @3xl:items-start @3xl:gap-4 @3xl:space-y-0">
      <div className="space-y-3">
        {boss && (
          <Group title={T("New leads", "नए lead")}>
            {owner && <Line I={Link2} title={T("Lead sources (website, IndiaMART…)", "Leads कहाँ से आएँ (website, IndiaMART…)")} onClick={() => setSheet("sources")} />}
            <Line I={Upload} title={L.stImport} onClick={() => setSheet("import")} />
            <ContactsImport onDone={onChanged} />
            {owner && <Line I={Plug} title={L.stIntegrations} onClick={() => setSheet("integrations")} />}
            <AssignRules />
          </Group>
        )}
        {owner && (
          <Group title={T("Calls and reminders", "Call और याद दिलाना")}>
            <Fold I={PhoneCall} title={L.stCalling}>
          <label className="flex items-center justify-between gap-3 text-xs text-ink">{L.stAskOutcome}<input type="checkbox" checked={p.ask_outcome} onChange={(e) => setP({ ...p, ask_outcome: e.target.checked })} /></label>
          <label className="block text-xs text-ink">{L.stRetry}<input type="number" min={15} max={1440} value={p.retry_after_min} onChange={(e) => setP({ ...p, retry_after_min: Math.max(15, parseInt(e.target.value || "180", 10)) })} className={inputCls + " mt-1 w-28"} /></label>
          <label className="flex items-center justify-between gap-3 text-xs text-ink">{L.stMissedWa}<input type="checkbox" checked={p.missed_call_wa} onChange={(e) => setP({ ...p, missed_call_wa: e.target.checked })} /></label>
          {p.missed_call_wa && <textarea value={p.missed_call_text} onChange={(e) => setP({ ...p, missed_call_text: e.target.value.slice(0, 1000) })} rows={3} className={inputCls} />}
          <label className="block text-xs text-ink">{L.stTarget}<input type="number" min={0} max={500} value={p.call_target} onChange={(e) => setP({ ...p, call_target: Math.max(0, parseInt(e.target.value || "0", 10)) })} className={inputCls + " mt-1 w-28"} /></label>
          {err && <p className="text-xs text-danger">{err}</p>}
          <button type="button" disabled={busy} onClick={save} className="grad-brand inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : ok ? <Check className="h-4 w-4" /> : null} {ok ? L.saved : L.save}</button>
            </Fold>
            <Fold I={BellRing} title={T("Reminders and the daily summary", "याद दिलाना और रोज़ की summary")}>
          {([
            ["auto_task_new_lead", L.hi ? "नया lead आते ही \"10 मिनट में call\" task बने" : "New lead → a \"call within 10 min\" task"],
            ["round_robin", L.hi ? "नए lead agents में बारी-बारी बँटें (round-robin)" : "New leads go to agents in turn (round-robin)"],
            ["daily_summary", L.hi ? "रोज़ रात 8 बजे WhatsApp पर दिन की summary" : "Daily summary at 8 pm on WhatsApp"],
            ["birthday_wish", L.hi ? "जन्मदिन / सालगिरह पर ग्राहक को शुभकामना (आपके नंबर से)" : "Birthday / anniversary wish to the customer (from your number)"],
            ["csat", L.hi ? "chat बंद करने पर ग्राहक से एक टैप में rating पूछें (official API नंबर)" : "After you close a chat, ask the customer for a one-tap rating (official API number)"],
            ["staff_summary", L.hi ? "रोज़ रात 8 बजे staff की summary भी (बिल, हाज़िरी, lead)" : "Evening staff summary too (bills, attendance, leads) at 8 pm"],
            ["first_reply", L.hi ? "IndiaMART / JustDial / Facebook का lead आते ही official API नंबर से पहला जवाब (approved template)" : "First reply to an IndiaMART / JustDial / Facebook lead within a minute, from the official API number (approved template)"],
          ] as const).map(([k, t]) => <label key={k} className="flex items-center justify-between gap-3 text-xs text-ink">{t}<input type="checkbox" checked={!!p[k]} onChange={(e) => setP({ ...p, [k]: e.target.checked })} /></label>)}
          {p.first_reply && <div className="space-y-1.5 rounded-xl border border-border p-2 text-xs">
            <input value={p.first_reply_template ?? ""} onChange={(e) => setP({ ...p, first_reply_template: e.target.value })} placeholder={L.hi ? "template का नाम|भाषा, जैसे lead_welcome_hi|hi ({{1}} = नाम)" : "template name|language, e.g. lead_welcome_hi|hi ({{1}} = name)"} className={inputCls} />
            <input value={p.first_reply_sources ?? ""} onChange={(e) => setP({ ...p, first_reply_sources: e.target.value })} placeholder={L.hi ? "किन source पर: indiamart, justdial, facebook, webhook (खाली = सब बाहरी)" : "Which sources: indiamart, justdial, facebook, webhook (empty = all outside doors)"} className={inputCls} />
            <p className="text-faint">{L.hi ? "Template WhatsApp → Business API → Templates में बनाएँ और Meta से approve कराएँ। हाथ से जोड़े या WhatsApp से आए lead को कभी नहीं जाता।" : "Make the template in WhatsApp → Business API → Templates and get it approved. Never sent to a lead added by hand or one who wrote on WhatsApp."}</p>
          </div>}
          <label className="block text-xs text-ink">{L.hi ? "नया lead इतने मिनट में किसी ने नहीं उठाया तो push भेजें (0 = नहीं)" : "Push me when nobody answered a new lead within (minutes, 0 = off)"}<input type="number" min={0} max={1440} value={p.speed_minutes} onChange={(e) => setP({ ...p, speed_minutes: Math.max(0, parseInt(e.target.value || "0", 10)) })} className={inputCls + " mt-1 w-28"} /></label>
          <label className="block text-xs text-ink">{L.hi ? "इतने दिन चुप रहे तो \"ठंडा पड़ रहा\" याद दिलाएँ (0 = नहीं)" : "Nudge me when a lead is quiet for (days, 0 = off)"}<input type="number" min={0} max={60} value={p.stale_days} onChange={(e) => setP({ ...p, stale_days: Math.max(0, parseInt(e.target.value || "0", 10)) })} className={inputCls + " mt-1 w-28"} /></label>
          <button type="button" disabled={busy} onClick={save} className="grad-brand inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : ok ? <Check className="h-4 w-4" /> : null} {ok ? L.saved : L.save}</button>
          <a href="/poster/crm/phone-ai" className="block text-xs font-semibold text-brand-ink">{L.hi ? "AI आपके अपने number पर call उठाए और ग्राहकों को call करे: Phone AI →" : "The AI answers your own number and calls customers: Phone AI →"}</a>
          <a href="/poster/crm/leaderboard" className="block text-xs font-semibold text-brand-ink">{L.hi ? "हर व्यक्ति की calls, मिनट, जीते ग्राहक और बिल — दिन, हफ़्ता, महीना: Leaderboard →" : "Calls, minutes, customers won and bills per person, by day, week, month: Leaderboard →"}</a>
          <a href="/poster/automations" className="block text-xs font-semibold text-brand-ink">{L.hi ? "बिक्री के बाद review माँगना, त्योहार की शुभकामनाएँ और सबको offer भेजना: Automations →" : "Review ask after a sale, festival wishes and sending an offer to everyone: Automations →"}</a>
            </Fold>
            {!as && <FollowupCard onChanged={onChanged} />}
            <StageRules />
          </Group>
        )}
      </div>
      <div className="space-y-3">
        <Group title={T("Your way", "अपने हिसाब से")}>
          <Line I={Zap} title={L.stTemplates} onClick={() => setSheet("tpl")} />
          {owner && <Line I={GitBranch} title={L.stBot} onClick={() => setSheet("flow")} />}
          <StageNames />
          {owner && !as && (
            <Fold I={ListPlus} title={T("Your own fields", "आपके अपने field")} note={fieldList.length ? String(fieldList.length) : undefined}>
          <p className="text-xs text-muted">{L.hi ? "अपने काम के हिसाब से ग्राहक पर नए field जोड़ें — जैसे गाड़ी नंबर, policy की तारीख, size। ये हर ग्राहक की Details में दिखेंगे। (12 तक)" : "Add fields that fit your work — vehicle number, policy date, size. They show in every customer's Details. (up to 12)"}</p>
          {fieldList.map((fd, i) => (
            <div key={fd.key} className="space-y-1.5 rounded-xl border border-border p-2">
              <div className="flex items-center gap-2">
                <input value={fd.label} onChange={(e) => setField(i, { label: e.target.value.slice(0, 40) })} placeholder={L.hi ? "field का नाम" : "Field name"} className={inputCls} />
                <select value={fd.type} onChange={(e) => setField(i, { type: e.target.value as CrmField["type"] })} className={inputCls + " w-32 shrink-0"}>
                  <option value="text">{L.hi ? "लिखावट" : "Text"}</option><option value="number">{L.hi ? "संख्या" : "Number"}</option><option value="date">{L.hi ? "तारीख" : "Date"}</option><option value="choice">{L.hi ? "चुनाव" : "Choice"}</option>
                </select>
                <button type="button" onClick={() => setP({ ...p, fields: fieldList.filter((_, j) => j !== i) })} className="inline-flex min-h-10 items-center justify-center shrink-0 rounded-lg px-2 py-1 text-xs text-danger" aria-label="remove">✕</button>
              </div>
              {fd.type === "choice" && <input value={(fd.options ?? []).join(", ")} onChange={(e) => setField(i, { options: e.target.value.split(",").map((o) => o.replace(/^\s+/, "").slice(0, 40)).slice(0, 20) })} placeholder={L.hi ? "विकल्प, comma से अलग: Small, Medium, Large" : "Choices, comma separated: Small, Medium, Large"} className={inputCls} />}
            </div>
          ))}
          {fieldList.length < 12 && <button type="button" onClick={() => setP({ ...p, fields: [...fieldList, { key: `f${Date.now().toString(36)}`, label: "", type: "text" }] })} className="rounded-xl border border-dashed border-border px-3 py-2 text-xs font-semibold text-brand-ink">＋ {L.hi ? "field जोड़ें" : "Add a field"}</button>}
          {fieldList.some((fd) => !fd.label.trim()) && <p className="text-xs text-danger">{L.hi ? "बिना नाम वाला field save नहीं होगा।" : "A field without a name is not saved."}</p>}
          <p className="text-xs text-faint">{L.hi ? "field हटाने से ग्राहकों में भरी उसकी जानकारी दिखना बंद हो जाती है।" : "Removing a field hides what was filled in it."}</p>
          <button type="button" disabled={busy} onClick={save} className="grad-brand inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : ok ? <Check className="h-4 w-4" /> : null} {ok ? L.saved : L.save}</button>
            </Fold>
          )}
        </Group>
        <Group title={T("Team and data", "Team और data")}>
          {owner && <Line I={Users} title={T("Add staff and give work", "Staff जोड़ें और काम दें")} onClick={() => router.push("/poster/staff")} />}
          {!as && <Line I={UserCheck} title={L.stJoin} onClick={() => setSheet("team")} />}
          {boss && <Line I={Copy} title={T("Duplicate customers — merge", "एक ही ग्राहक दो बार — मिलाएँ")} onClick={() => setSheet("dups")} />}
          {boss && <PersonalNumbers />}
          <Line I={Download} title={L.stExport} onClick={exportCsv} />
        </Group>
      </div>
      {sheet === "tpl" && <Templates ctx={ctx} onClose={() => setSheet("")} />}
      {sheet === "team" && <TeamSheet ctx={ctx} onClose={() => setSheet("")} onChanged={onChanged} />}
      {sheet === "import" && <ImportSheet ctx={ctx} onClose={() => setSheet("")} onDone={() => { setSheet(""); onChanged(); }} />}
      {sheet === "flow" && <FlowSheet onClose={() => setSheet("")} />}
      {sheet === "integrations" && <IntegrationsSheet onClose={closeOpened} />}
      {sheet === "sources" && <LeadSourcesSheet onClose={closeOpened} onImport={() => setSheet("import")} fbReturn={fbReturn || undefined} />}
      {sheet === "dups" && <DuplicatesSheet onClose={() => setSheet("")} onChanged={onChanged} />}
    </div>
  );
}

export function ReportsSection() {
  const { L, ctx, as } = useShell();
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [r, setR] = useState<Rep | null>(null);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let dead = false;   // switching 7 / 30 / 90 quickly: only the last answer counts
    setR(null); setErr("");
    api<Rep & { error?: string }>(`/api/crm/reports?days=${days}${as ? `&as=${as}` : ""}`).then((x) => { if (dead) return; if (x.ok) setR(x.data); else setErr(x.data.error || L.failed); }).catch(() => { if (!dead) setErr(L.failed); });
    return () => { dead = true; };
  }, [days, as, retry, L.failed]);
  const agentName = (id: string) => (id === ctx.me ? (L.hi ? "मैं" : "me") : ctx.agents.find((a) => a.id === id)?.name ?? (L.hi ? "मालिक" : "owner"));
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const kpi = (l: string, v: string | number, s?: string) => <div key={l} className="rounded-xl border border-border bg-surface p-2"><div className="text-[10px] font-semibold uppercase tracking-wide text-muted">{l}</div><div className="text-lg font-bold text-ink">{v}</div>{s && <div className="text-[10px] text-faint">{s}</div>}</div>;
  const maxDay = Math.max(1, ...(r?.calls.byDay.map((d) => d.made) ?? [1]));
  return (
    <div className="space-y-3">
      <TargetCard agentName={agentName} />
      <div className="flex gap-1.5">{([7, 30, 90] as const).map((d) => <Chip key={d} on={days === d} onClick={() => setDays(d)}>{d} {L.hi ? "दिन" : "days"}</Chip>)}</div>
      {err ? <div className="space-y-2 py-6 text-center"><p className="text-xs text-danger">{err}</p><button type="button" onClick={() => setRetry((n) => n + 1)} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-border px-3 py-1.5 text-xs">↻</button></div>
        : !r ? <LoaderCircle className="mx-auto h-5 w-5 animate-spin text-muted" /> : (
        <>
          <div className="grid grid-cols-3 gap-2 @3xl:grid-cols-6">
            {kpi(`${L.callsReport} · ${L.callsMade}`, r.calls.made, `${r.calls.connected} ${L.callsConnected}`)}
            {kpi(L.callsConnected, r.calls.made ? `${Math.round((r.calls.connected / r.calls.made) * 100)}%` : "—", r.calls.avgSeconds ? `${L.avgDuration} ${mmss(r.calls.avgSeconds)}` : "")}
            {kpi(L.hi ? "Follow-up समय पर" : "Follow-ups on time", r.tasks.done ? `${Math.round((r.tasks.onTime / r.tasks.done) * 100)}%` : "—", `${r.tasks.done} ${L.doneTasks.toLowerCase()} · ${r.tasks.overdueOpen} ${L.overdueTag}`)}
            {kpi(L.hi ? "नए lead" : "New leads", r.leads.newInRange, `${r.leads.total} ${L.hi ? "कुल" : "total"}`)}
            {kpi(L.won, r.leads.wonInRange, r.leads.wonValue ? `₹${(r.leads.wonValue / 100).toLocaleString("en-IN")}` : "")}
            {kpi(L.hi ? "7 दिन से चुप" : "Quiet 7+ days", r.leads.idle7, `${r.leads.customers} ${L.customer.toLowerCase()}`)}
          </div>
          <div className="space-y-3 @3xl:grid @3xl:grid-cols-2 @3xl:items-start @3xl:gap-3 @3xl:space-y-0">
          {r.calls.byDay.length > 1 && (
            <div className="rounded-xl border border-border bg-surface p-2.5">
              <div className="mb-1 text-xs font-semibold text-muted">{L.callsReport}</div>
              <div className="flex h-20 items-end gap-px">{r.calls.byDay.map((d) => <div key={d.day} className="flex flex-1 flex-col justify-end" title={`${d.day}: ${d.made} / ${d.connected}`}><div className="w-full rounded-t-sm bg-brand/30" style={{ height: `${(d.made / maxDay) * 72}px` }}><div className="w-full rounded-t-sm bg-brand" style={{ height: `${d.made ? (d.connected / d.made) * 100 : 0}%` }} /></div></div>)}</div>
              <div className="mt-1 flex justify-between text-xs text-faint"><span>{r.calls.byDay[0].day.slice(5)}</span><span>{L.today}</span></div>
            </div>
          )}
          {r.calls.byAgent.length > 1 && (
            <table className="w-full text-xs"><thead><tr className="text-left text-[10px] uppercase text-faint"><th className="py-1">{L.hi ? "कौन" : "Who"}</th><th>{L.callsMade}</th><th>{L.callsConnected}</th><th>{L.avgDuration}</th></tr></thead>
              <tbody>{r.calls.byAgent.map((a) => <tr key={a.id} className="border-t border-border"><td className="py-1.5 font-semibold text-ink">{agentName(a.id)}</td><td>{a.made}</td><td>{a.connected}</td><td>{a.connected ? mmss(Math.round(a.seconds / a.connected)) : "—"}</td></tr>)}</tbody></table>
          )}
          <div className="rounded-xl border border-border bg-surface p-2.5">
            <div className="mb-1 text-xs font-semibold text-muted">{L.hi ? "कहाँ से आए, कितने बिके" : "By source"}</div>
            {r.bySource.map((s) => <div key={s.source} className="flex items-center gap-2 py-0.5 text-xs"><span className="w-24 truncate text-ink">{(SOURCE_WORDS[s.source] ?? [s.source, s.source])[L.hi ? 1 : 0]}</span><div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface2"><div className="h-full rounded-full bg-brand/70" style={{ width: `${(s.leads / Math.max(1, r.bySource[0].leads)) * 100}%` }} /></div><span className="w-28 text-right text-muted">{s.leads} · <b className="text-good">{s.won}</b>{s.pct != null && s.leads >= 3 ? <span className="text-faint"> · {s.pct}%</span> : null}</span></div>)}
            {r.bySource.length === 0 && <p className="text-xs text-faint">{L.hi ? "इन दिनों में कोई नया lead नहीं।" : "No new leads in these days."}</p>}
          </div>
          <CsatCard days={days} />
          <Leaderboard days={days} />
          {r.lost.length > 0 && <div className="rounded-xl border border-border bg-surface p-2.5"><div className="mb-1 text-xs font-semibold text-muted">{L.lostReason}</div><div className="flex flex-wrap gap-1.5 text-xs">{r.lost.map((x) => <span key={x.reason} className="rounded-full border border-border px-2 py-0.5"><b className="text-ink">{x.count}</b> <span className="text-muted">{x.reason}</span></span>)}</div></div>}
          </div>
          {ctx.role !== "agent" && <button type="button" onClick={() => setOpen(true)} className="rounded-xl border border-border px-3 py-2 text-xs text-muted">{L.hi ? "WhatsApp / reply-time analytics (30 दिन)" : "WhatsApp / reply-time analytics (30 days)"}</button>}
          {open && ctx.role !== "agent" && <AnalyticsSheet ctx={ctx} onClose={() => setOpen(false)} />}
        </>
      )}
    </div>
  );
}
/** The customers' one-tap ratings after a closed chat (lib/wa-csat.ts): off per shop; the card says so until the first one. */
function CsatCard({ days }: { days: number }) {
  const { L, as } = useShell();
  const [c, setC] = useState<{ ready: boolean; summary: CsatSummary } | null>(null);
  useEffect(() => { api<{ ready: boolean; summary: CsatSummary }>(`/api/crm/csat?days=${days}${as ? `&as=${as}` : ""}`).then((r) => { if (r.ok) setC(r.data); }).catch(() => undefined); }, [days, as]);
  if (!c) return null;
  const face = c.summary.pct === null ? "⭐" : c.summary.pct >= 70 ? "😊" : c.summary.pct >= 40 ? "😐" : "😞";
  return (
    <div className="rounded-xl border border-border bg-surface p-2.5">
      <div className="mb-1 text-xs font-semibold text-muted">{L.hi ? "ग्राहक की rating (chat बंद होने पर)" : "Customer rating (after a closed chat)"}</div>
      {!c.ready ? <p className="text-xs text-faint">{L.hi ? "यह हिस्सा अभी तैयार नहीं (migration 0154)।" : "Not ready yet (migration 0154)."}</p> : (
        <div className="flex items-center gap-3"><span className="text-2xl">{face}</span><div className="text-xs"><p className="text-ink">{csatWords(c.summary, L.hi)}</p>{c.summary.asked === 0 && <p className="text-faint">{L.hi ? "Settings → याद दिलाना में rating पूछना चालू करें।" : "Switch it on in Settings → Reminders."}</p>}</div></div>
      )}
    </div>
  );
}
type Rep = { days: number; calls: { made: number; connected: number; avgSeconds: number; byDay: { day: string; made: number; connected: number }[]; byAgent: { id: string; made: number; connected: number; seconds: number }[]; outcomes: { outcome: string; count: number }[] }; tasks: { done: number; onTime: number; overdueOpen: number; openTotal: number }; bySource: { source: string; leads: number; won: number; value: number; pct?: number | null }[]; lost: { reason: string; count: number }[]; stages: { stage: string; count: number; value: number }[]; leads: { total: number; newInRange: number; wonInRange: number; wonValue: number; customers: number; idle7: number } };

/** Personal numbers (lib/crm-block.ts): never in the CRM, never answered by the AI. Add one by number, or bring one back. */
function PersonalNumbers() {
  const { L, as, reload } = useShell();
  const T = (en: string, hi: string) => (L.hi ? hi : en);
  const [nums, setNums] = useState<string[] | null>(null);
  const [add, setAdd] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const qs = as ? `?as=${as}` : "";
  async function load() { const r = await api<{ numbers: string[] }>(`/api/crm/block${qs}`).catch(() => null); setNums(r?.ok ? r.data.numbers : []); }
  async function block() {
    const d = add.replace(/\D/g, "").slice(-10);
    if (d.length !== 10) { setErr(T("Enter a 10-digit mobile number.", "10 अंकों का mobile number डालें।")); return; }
    setBusy("add"); setErr("");
    const r = await api<{ error?: string }>("/api/crm/block", { method: "POST", json: { phone: d, as: as ?? undefined } }).catch(() => null);
    setBusy(""); if (!r?.ok) { setErr(r?.data.error || L.failed); return; }
    setAdd(""); reload(); void load();
  }
  async function unblock(n: string) {
    setBusy(n); setErr("");
    const r = await api<{ error?: string }>(`/api/crm/block?phone=${n}${as ? `&as=${as}` : ""}`, { method: "DELETE" }).catch(() => null);
    setBusy(""); if (!r?.ok) { setErr(r?.data.error || L.failed); return; }
    void load();
  }
  return (
    <Fold I={Ban} title={T("Personal numbers (not in CRM, no AI)", "Personal numbers (CRM में नहीं, AI बंद)")} onOpen={() => { if (nums === null) void load(); }}>
          <p className="text-xs text-muted">{T("Family and friends: never saved in the CRM and the AI never replies to them on WhatsApp.", "परिवार और दोस्त: CRM में कभी save नहीं होंगे और WhatsApp पर AI इन्हें कभी जवाब नहीं देगा।")}</p>
          <div className="flex gap-2">
            <input value={add} onChange={(e) => setAdd(e.target.value.slice(0, 20))} inputMode="tel" placeholder={T("Mobile number", "Mobile number")} className={inputCls} />
            <button type="button" disabled={busy === "add"} onClick={() => void block()} className="shrink-0 rounded-xl bg-danger px-3 text-xs font-semibold text-white disabled:opacity-60">{busy === "add" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : T("Add", "जोड़ें")}</button>
          </div>
          {err && <p className="text-xs text-danger">{err}</p>}
          {nums === null ? <LoaderCircle className="h-4 w-4 animate-spin text-muted" />
            : nums.length === 0 ? <p className="text-xs text-muted">{T("None yet.", "अभी कोई नहीं।")}</p>
            : <ul className="divide-y divide-border rounded-xl border border-border">{nums.map((n) => (
                <li key={n} className="flex items-center justify-between px-3 py-2"><span className="font-mono text-xs text-ink">+91 {n.slice(0, 5)} {n.slice(5)}</span>
                  <button type="button" disabled={busy === n} onClick={() => void unblock(n)} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border px-2 py-1 text-xs font-semibold text-ink disabled:opacity-60">{busy === n ? "…" : T("Bring back", "वापस लाएँ")}</button></li>
              ))}</ul>}
    </Fold>
  );
}

/** The owner's own names for the eight stages. Empty = the app's name. Only the name changes; reports and automatic
 *  messages go by the stage itself. */
export function StageNames() {
  const { L, ctx, ws, reload } = useShell();
  const [v, setV] = useState<Record<string, string>>(ws.prefs.stage_names ?? {});
  const [note, setNote] = useState("");
  if (ctx.role !== "owner") return null;
  const T = (en: string, hi: string) => (L.hi ? hi : en);
  async function save() {
    setNote("");
    const r = await api<{ prefs?: { stage_names?: Record<string, string> }; error?: string }>("/api/crm/automations", { method: "PUT", json: { stage_names: v } }).catch(() => null);
    if (!r?.ok) { setNote(r?.data?.error || L.failed); return; }
    applyStageNames(r.data.prefs?.stage_names); setV(r.data.prefs?.stage_names ?? {}); setNote(T("✅ Saved.", "✅ Save हो गया।")); reload();
  }
  return (
    <Fold I={Tags} title={T("Stage names", "Stage के नाम")}>
        <p className="text-xs text-muted">{T("Write your own word for a stage, or leave it empty. Only the name on the screen changes.", "किसी stage के लिए अपना शब्द लिखें, या खाली छोड़ दें। सिर्फ़ screen पर नाम बदलता है।")}</p>
        <div className="grid grid-cols-2 gap-2">{STAGE_KEYS.map((k) => <label key={k} className="text-xs text-muted">{STAGE_BASE[k][L.lang]}<input value={v[k] ?? ""} maxLength={18} onChange={(e) => setV({ ...v, [k]: e.target.value })} placeholder={STAGE_BASE[k][L.lang]} className="mt-0.5 w-full rounded-lg border border-border bg-bg px-2 py-1.5 text-sm text-ink" /></label>)}</div>
        <div className="flex items-center gap-2"><button type="button" onClick={() => void save()} className="inline-flex min-h-10 items-center justify-center grad-brand rounded-xl px-3 py-1.5 text-xs font-semibold text-white">{L.save}</button>{note && <span className="text-xs text-muted">{note}</span>}</div>
    </Fold>
  );
}

/** "When the stage becomes X": a WhatsApp to the customer and/or a task. Nothing happens until the owner writes one. */
export function StageRules() {
  const { L, ctx, ws, reload } = useShell();
  const [v, setV] = useState<Record<string, { text: string; task: string; days: number }>>(ws.prefs.stage_rules ?? {});
  const [note, setNote] = useState("");
  if (ctx.role !== "owner") return null;
  const T = (en: string, hi: string) => (L.hi ? hi : en);
  const at = (k: string) => v[k] ?? { text: "", task: "", days: 0 };
  const on = Object.values(v).filter((r) => r.text.trim() || r.task.trim()).length;
  async function save() {
    setNote("");
    const withText = STAGE_KEYS.filter((k) => at(k).text.trim());
    if (withText.length && !(await confirmSheet({ title: T("Save these rules?", "ये नियम Save करें?"), body: T(`A WhatsApp message will go to the customer from your number each time a customer is moved to: ${withText.map((k) => STAGE_LABEL[k].en).join(", ")}.`, `जब भी कोई ग्राहक इन stage में जाएगा, आपके नंबर से उसे WhatsApp संदेश जाएगा: ${withText.map((k) => STAGE_LABEL[k].hi).join(", ")}।`), ok: T("Save", "Save करें"), hi: L.hi }))) return;
    const r = await api<{ prefs?: { stage_rules?: Record<string, { text: string; task: string; days: number }> }; error?: string }>("/api/crm/automations", { method: "PUT", json: { stage_rules: v } }).catch(() => null);
    if (!r?.ok) { setNote(r?.data?.error || L.failed); return; }
    setV(r.data.prefs?.stage_rules ?? {}); setNote(T("✅ Saved.", "✅ Save हो गया।")); reload();
  }
  return (
    <Fold I={Workflow} title={T("When the stage changes", "Stage बदलने पर")} note={on ? `${on} ${T("on", "चालू")}` : undefined}>
        <p className="text-xs text-muted">{T("For a stage, write a WhatsApp message for the customer, a task for your team, or both. Leave both empty for nothing. It runs when one customer is moved by hand, not in a bulk change, and never for a customer who asked for no messages. {name} = the customer's name, {business} = your shop.", "किसी stage के लिए ग्राहक को जाने वाला WhatsApp संदेश, टीम के लिए काम, या दोनों लिखें। दोनों खाली = कुछ नहीं। ये तब चलता है जब एक ग्राहक को हाथ से उस stage में ले जाएँ, एक साथ कई बदलने पर नहीं; और जिसने संदेश मना किए हैं उसे कभी नहीं। {name} = ग्राहक का नाम, {business} = आपकी दुकान।")}</p>
        {STAGE_KEYS.map((k) => (
          <div key={k} className="rounded-lg border border-border p-2">
            <p className="text-xs font-semibold text-ink">{STAGE_LABEL[k][L.lang]}</p>
            <textarea value={at(k).text} maxLength={600} rows={2} onChange={(e) => setV({ ...v, [k]: { ...at(k), text: e.target.value } })} placeholder={T("WhatsApp message to the customer (empty = none)", "ग्राहक को WhatsApp संदेश (खाली = नहीं)")} className="mt-1 w-full rounded-lg border border-border bg-bg px-2 py-1.5 text-sm text-ink" />
            <div className="mt-1 flex gap-2">
              <input value={at(k).task} maxLength={80} onChange={(e) => setV({ ...v, [k]: { ...at(k), task: e.target.value } })} placeholder={T("Task for the team (empty = none)", "टीम के लिए काम (खाली = नहीं)")} className="min-w-0 flex-1 rounded-lg border border-border bg-bg px-2 py-1.5 text-sm text-ink" />
              <label className="flex shrink-0 items-center gap-1 text-xs text-muted">{T("after days", "कितने दिन बाद")}<input type="number" min={0} max={60} value={at(k).days} onChange={(e) => setV({ ...v, [k]: { ...at(k), days: Math.max(0, Math.min(60, parseInt(e.target.value || "0", 10))) } })} className="w-14 rounded-lg border border-border bg-bg px-2 py-1.5 text-sm text-ink" /></label>
            </div>
          </div>
        ))}
        <div className="flex items-center gap-2"><button type="button" onClick={() => void save()} className="inline-flex min-h-10 items-center justify-center grad-brand rounded-xl px-3 py-1.5 text-xs font-semibold text-white">{L.save}</button>{note && <span className="text-xs text-muted">{note}</span>}</div>
    </Fold>
  );
}

/** "A lead from this source / this city goes to this person." The first rule that fits wins; otherwise round-robin, if it is on. */
export function AssignRules() {
  const { L, ctx, ws, reload } = useShell();
  const [v, setV] = useState<{ source: string; city: string; agent: string }[]>(ws.prefs.assign_rules ?? []);
  const [note, setNote] = useState("");
  const people = ctx.agents.filter((a) => a.joined);
  if (ctx.role !== "owner" || !people.length) return null;
  const T = (en: string, hi: string) => (L.hi ? hi : en);
  const set = (i: number, p: Partial<{ source: string; city: string; agent: string }>) => setV(v.map((r, j) => (j === i ? { ...r, ...p } : r)));
  async function save() {
    setNote("");
    const r = await api<{ prefs?: { assign_rules?: { source: string; city: string; agent: string }[] }; error?: string }>("/api/crm/automations", { method: "PUT", json: { assign_rules: v } }).catch(() => null);
    if (!r?.ok) { setNote(r?.data?.error || L.failed); return; }
    setV(r.data.prefs?.assign_rules ?? []); setNote(T("✅ Saved. A rule with no source and no city, or no person, is dropped.", "✅ Save हो गया। बिना source और शहर वाला, या बिना व्यक्ति वाला नियम हट जाता है।")); reload();
  }
  const cls = "min-w-0 rounded-lg border border-border bg-bg px-2 py-1.5 text-sm text-ink";
  return (
    <Fold I={UserCheck} title={T("Who gets a new lead", "नया lead किसे मिले")} note={v.length ? String(v.length) : undefined}>
        <p className="text-xs text-muted">{T("A new lead goes to the person of the first rule that fits. Source: a word from where the lead came, like indiamart, website or facebook. City: the exact city. A lead that fits no rule goes by turn, if round-robin is on.", "नया lead पहले मिलने वाले नियम के व्यक्ति को जाता है। Source: lead कहाँ से आया उसका एक शब्द, जैसे indiamart, website या facebook। शहर: पूरा नाम। जिस lead पर कोई नियम न बैठे वो बारी-बारी से जाता है, अगर round-robin चालू है।")}</p>
        {v.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1.5">
            <input value={r.source} maxLength={40} onChange={(e) => set(i, { source: e.target.value })} placeholder={T("Source", "Source")} className={cls} />
            <input value={r.city} maxLength={40} onChange={(e) => set(i, { city: e.target.value })} placeholder={T("City", "शहर")} className={cls} />
            <select value={r.agent} onChange={(e) => set(i, { agent: e.target.value })} className={cls}><option value="">{T("Person…", "व्यक्ति…")}</option>{people.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
            <button type="button" aria-label="Remove" onClick={() => setV(v.filter((_, j) => j !== i))} className="rounded-lg border border-border px-2 text-sm text-muted">✕</button>
          </div>
        ))}
        <div className="flex items-center gap-2">
          {v.length < 20 && <button type="button" onClick={() => setV([...v, { source: "", city: "", agent: "" }])} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-border px-3 py-1.5 text-xs font-semibold text-ink">+ {T("Add a rule", "नियम जोड़ें")}</button>}
          <button type="button" onClick={() => void save()} className="inline-flex min-h-10 items-center justify-center grad-brand rounded-xl px-3 py-1.5 text-xs font-semibold text-white">{L.save}</button>{note && <span className="text-xs text-muted">{note}</span>}
        </div>
    </Fold>
  );
}

/** This month: sales against the target, per person, and the expected sales in the pipeline (owner, 23 Oct 2026). */
type Targets = { month: string; target_paise: number; sold_paise: number; billed_paise?: number; sales: number; byAgent: { id: string; sold_paise: number; sales: number }[]; pipeline: { paise: number; leads: number; likely_paise?: number }; closing?: { paise: number; likely_paise: number; deals: number; late: number }; months?: MonthForecast[] };
function TargetCard({ agentName }: { agentName: (id: string) => string }) {
  const { L, ctx, as } = useShell();
  const T = (en: string, hi: string) => (L.hi ? hi : en);
  const [t, setT] = useState<Targets | null>(null);
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => { api<Targets>(`/api/crm/targets${as ? `?as=${as}` : ""}`).then((r) => { if (r.ok) setT(r.data); }).catch(() => undefined); }, [as, tick]);
  if (!t) return null;
  const rs = (p: number) => "₹" + Math.round(p / 100).toLocaleString("en-IN");
  const pct = t.target_paise ? Math.min(100, Math.round((t.sold_paise / t.target_paise) * 100)) : 0;
  async function save() {
    const k = Math.round((parseFloat(val.replace(/[^\d.]/g, "")) || 0) / 1000);
    setBusy(true); setErr("");
    const r = await api<{ error?: string }>("/api/crm/automations", { method: "PUT", json: { sales_target_k: k } }).catch(() => null);
    setBusy(false); if (!r?.ok) { setErr(L.failed); return; }
    setEdit(false); setTick((n) => n + 1);
  }
  return (
    <section className="space-y-2 rounded-2xl border border-border bg-surface p-3 text-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-ink">🎯 {T("This month's sales", "इस महीने की बिक्री")}</h3>
        {ctx.role === "owner" && <button type="button" onClick={() => { setEdit((v) => !v); setVal(t.target_paise ? String(t.target_paise / 100) : ""); }} className="text-xs font-semibold text-brand-ink">{t.target_paise ? T("Change target", "Target बदलें") : T("Set target", "Target लगाएँ")}</button>}
      </div>
      <p className="text-xl font-bold text-ink">{rs(t.sold_paise)}{t.target_paise > 0 && <span className="text-sm font-semibold text-muted"> / {rs(t.target_paise)}</span>} <span className="text-xs font-normal text-muted">· {t.sales} {T("sales", "बिक्री")}{t.billed_paise ? ` · ${T("bills included", "बिल भी जुड़े हैं")}: ${rs(t.billed_paise)}` : ""}</span></p>
      {t.target_paise > 0 && (
        <div>
          <div className="h-2.5 overflow-hidden rounded-full bg-surface2"><div className="h-full rounded-full bg-good" style={{ width: `${pct}%` }} /></div>
          <p className="mt-1 text-xs text-muted">{pct}% {T("of the target", "target का")}{t.sold_paise < t.target_paise ? ` · ${T("left", "बाकी")} ${rs(t.target_paise - t.sold_paise)}` : " 🎉"}</p>
        </div>
      )}
      {edit && (
        <div className="flex gap-2">
          <input value={val} onChange={(e) => setVal(e.target.value)} inputMode="decimal" placeholder={T("Monthly target ₹, e.g. 500000", "महीने का target ₹, जैसे 500000")} className={inputCls} />
          <button type="button" disabled={busy} onClick={() => void save()} className="grad-brand shrink-0 rounded-xl px-3 text-xs font-semibold text-white disabled:opacity-60">{busy ? "…" : L.save}</button>
        </div>
      )}
      {err && <p className="text-xs text-danger">{err}</p>}
      <p className="rounded-xl bg-brand-soft/40 px-3 py-2 text-xs text-ink">{T("Expected (interested + follow-up):", "उम्मीद (रुचि + follow-up वाले):")} <b>{rs(t.pipeline.paise)}</b> · {t.pipeline.leads} {T("customers", "ग्राहक")}{(t.pipeline.likely_paise ?? 0) > 0 ? <> · {T("likely to come, by stage:", "stage के हिसाब से आने की उम्मीद:")} <b>{rs(t.pipeline.likely_paise ?? 0)}</b></> : null}{t.closing && t.closing.deals > 0 ? <> · {T("to close this month:", "इस महीने पक्के होने वाले:")} <b>{rs(t.closing.paise)}</b> ({t.closing.deals})</> : null}{t.closing && t.closing.late > 0 ? <> · <span className="font-semibold text-danger">{t.closing.late} {T("past their day", "की तारीख़ निकल गई")}</span></> : null}{t.pipeline.paise === 0 && t.pipeline.leads > 0 ? ` — ${T("add a deal value on their Details to see it", "Details में deal की कीमत डालें तो दिखेगा")}` : ""}</p>
      {t.months && t.months.some((x) => x.deals > 0) && (
        <div className="grid grid-cols-3 gap-2 text-xs">{t.months.map((x) => <div key={x.month} className="rounded-xl border border-border bg-surface2/40 p-2"><div className="text-[10px] font-semibold uppercase text-muted">{monthWord(x.month, L.hi)}</div><div className="font-bold text-ink">{rs(x.likely_paise)}</div><div className="text-[10px] text-faint">{x.deals} {T("deals", "deal")} · {rs(x.paise)} {T("in all", "कुल")}</div></div>)}</div>
      )}
      {t.byAgent.length > 1 && (
        <ul className="space-y-1 text-xs">{t.byAgent.map((a) => <li key={a.id} className="flex justify-between"><span className="text-ink">{agentName(a.id)}</span><span className="font-semibold text-ink">{rs(a.sold_paise)} · {a.sales}</span></li>)}</ul>
      )}
    </section>
  );
}
