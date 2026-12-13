"use client";
// AI Manager (owner, 13 Dec 2026: "mere behalf pe sab kaam kare … SaaS ki tarah sab use kar saken"). The owner adds companies and
// people and gives work; the AI does the following-up on WhatsApp and reports at night (src/lib/ai-manager.ts). One screen, top to
// bottom: switch + today, give work, people, companies, settings, the last report.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrainCircuit, Check, Loader2, Plus, Send, Trash2, TriangleAlert } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { Toggle } from "@/components/poster/automations";
import type { MgrCheckin, MgrDue, MgrMoney, MgrPerson, MgrSettings, MgrTask, MgrUnit } from "@/lib/ai-manager";

type Data = { missing: boolean; settings: MgrSettings; units: MgrUnit[]; people: MgrPerson[]; tasks: MgrTask[]; checkins: MgrCheckin[]; reports: { day: string; text: string; sent: boolean }[]; alerts: { id: string; text: string; created_at: string }[]; money: MgrMoney[]; dues: MgrDue[]; round2: boolean };
const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const box = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const btn = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60";
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const hours = Array.from({ length: 18 }, (_, i) => i + 6);
const hourLabel = (h: number) => `${((h + 11) % 12) + 1}:00 ${h < 12 ? "AM" : "PM"}`;

function Card({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-sm font-bold">{title}</h2>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default function ManagerPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [d, setD] = useState<Data | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [task, setTask] = useState({ person_id: "", title: "", details: "", due_at: "" });
  const [person, setPerson] = useState({ name: "", phone: "", role: "", duties: "", unit_id: "" });
  const [unit, setUnit] = useState({ name: "", about: "" });
  const [money, setMoney] = useState({ kind: "out", amount: "", unit_id: "", note: "" });
  const [due, setDue] = useState({ kind: "pay", party: "", amount: "", due_on: "", note: "" });
  const [st, setSt] = useState<MgrSettings | null>(null);
  const [now, setNow] = useState(0);   // the time of the last load: "late" is worked out from it (render stays pure)

  const load = useCallback(async () => {
    const r = await api<Data>("/api/manager", { fresh: true });
    if (r.ok) { setD(r.data); setSt(r.data.settings); setNow(Date.now()); }
  }, []);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace("/login?next=/poster/manager"); return; } await load(); })(); }, [router, load]);

  async function act(action: string, json: Record<string, unknown>, done?: string) {
    setBusy(action); setErr(""); setMsg("");
    const r = await api<{ ok?: boolean; error?: string; sent?: boolean; stats?: Record<string, number | boolean> }>("/api/manager", { method: "POST", json: { action, ...json } });
    setBusy("");
    if (!r.ok) { setErr(r.data.error || T("Could not save. Try again.", "Save नहीं हुआ, फिर से करें।")); return false; }
    if (action === "task_add") setMsg(r.data.sent ? T("Sent to them on WhatsApp.", "WhatsApp पर भेज दिया।") : T("Saved. It goes on WhatsApp as soon as your WhatsApp is linked.", "Save हो गया। WhatsApp जुड़ते ही भेज दिया जाएगा।"));
    else if (action === "checkin_now") setMsg(T(`Asked ${r.data.stats?.asked ?? 0} people.`, `${r.data.stats?.asked ?? 0} लोगों से पूछ लिया।`));
    else if (action === "report_now") setMsg(T("Report sent to you.", "Report आपको भेज दी।"));
    else if (done) setMsg(done);
    await load();
    return true;
  }

  if (!d || !st) return <div className="grid place-items-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted" /></div>;
  const unitName = (id: string | null) => d.units.find((u) => u.id === id)?.name ?? "";
  const personName = (id: string | null) => d.people.find((p) => p.id === id)?.name ?? "—";
  const open = d.tasks.filter((t) => t.status !== "done");
  const done = d.tasks.filter((t) => t.status === "done");
  const answered = d.checkins.filter((c) => c.answered_at);
  const late = open.filter((t) => t.due_at && new Date(t.due_at).getTime() < now);

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#7c3aed] to-[#a78bfa] text-white"><BrainCircuit className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold">AI Manager</h1>
          <p className="text-sm text-muted">{T("You give the work; the AI follows up with everyone on WhatsApp, reports to you at night, and calls you in only when it matters.", "आप काम बताइए — AI हर किसी से WhatsApp पर follow-up करेगा, रात को आपको report देगा, और ज़रूरत हो तभी आपको बुलाएगा।")}</p>
        </div>
      </div>

      {d.missing && <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />{T("One database step is pending (migration 0106). Saving will work after it is run.", "Database का एक step बाकी है (migration 0106)। उसके बाद save होगा।")}</p>}
      {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30">{err}</p>}
      {msg && <p className="rounded-xl bg-green-50 p-3 text-sm text-green-700 dark:bg-green-950/30">{msg}</p>}

      {/* On / off and today */}
      <section className="rounded-2xl border border-border bg-surface p-4">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{st.enabled ? T("The AI Manager is on", "AI Manager चालू है") : T("The AI Manager is off", "AI Manager बंद है")}</p>
            <p className="text-xs text-muted">{T(`Asks everyone at ${hourLabel(st.checkin_hour)}, reports to you at ${hourLabel(st.report_hour)}.`, `सबसे ${hourLabel(st.checkin_hour)} बजे पूछेगा, आपको ${hourLabel(st.report_hour)} बजे report।`)}</p>
          </div>
          <Toggle on={st.enabled} busy={busy === "settings"} label="AI Manager" onClick={() => void act("settings", { ...st, enabled: !st.enabled })} />
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
          {[[T("People", "लोग"), d.people.filter((p) => p.active).length], [T("Open work", "खुले काम"), open.length], [T("Late", "देर"), late.length], [T("Replied today", "आज जवाब"), `${answered.length}/${d.checkins.length}`]].map(([l, n]) => (
            <div key={String(l)} className="rounded-xl bg-surface2 p-2"><p className="text-lg font-bold">{n}</p><p className="text-[11px] text-muted">{l}</p></div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button disabled={!!busy || !d.people.length} onClick={() => void act("checkin_now", {})} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold disabled:opacity-50">{busy === "checkin_now" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}{T("Ask everyone now", "अभी सबसे पूछें")}</button>
          <button disabled={!!busy} onClick={() => void act("report_now", {})} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold disabled:opacity-50">{busy === "report_now" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}{T("Send me the report now", "Report अभी भेजें")}</button>
        </div>
      </section>

      {d.alerts.length > 0 && (
        <Card title={T("Needs you", "आपका ध्यान चाहिए")}>
          <ul className="space-y-2">{d.alerts.slice(0, 5).map((a) => <li key={a.id} className="rounded-xl bg-red-50 p-2.5 text-sm dark:bg-red-950/30">🚨 {a.text}<span className="block text-[11px] text-muted">{when(a.created_at)}</span></li>)}</ul>
        </Card>
      )}

      {/* Give work */}
      <Card title={T("Give work", "काम दें")} sub={T("Goes to them on WhatsApp at once. The AI reminds them if it is late and tells you after the second reminder.", "उसी समय WhatsApp पर चला जाएगा। देर हुई तो AI याद दिलाएगा, दूसरी बार के बाद आपको बताएगा।")}>
        {d.people.length === 0 ? <p className="text-sm text-muted">{T("Add a person first (below).", "पहले नीचे एक आदमी जोड़ें।")}</p> : (
          <form onSubmit={(e) => { e.preventDefault(); void act("task_add", task).then((ok) => ok && setTask({ person_id: task.person_id, title: "", details: "", due_at: "" })); }} className="grid gap-2">
            <select value={task.person_id} onChange={(e) => setTask({ ...task, person_id: e.target.value })} required className={box}>
              <option value="">{T("Who will do it?", "कौन करेगा?")}</option>
              {d.people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}{p.unit_id ? ` · ${unitName(p.unit_id)}` : ""}</option>)}
            </select>
            <input value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })} required minLength={2} placeholder={T("The work, e.g. 5 demos this week", "काम, जैसे: इस हफ़्ते 5 demo")} className={box} />
            <input value={task.details} onChange={(e) => setTask({ ...task, details: e.target.value })} placeholder={T("Details (optional)", "Detail (ज़रूरी नहीं)")} className={box} />
            <label className="text-xs text-muted">{T("By when", "कब तक")}<input type="datetime-local" value={task.due_at} onChange={(e) => setTask({ ...task, due_at: e.target.value })} className={`${box} mt-1`} /></label>
            <button disabled={busy === "task_add"} className={btn}>{busy === "task_add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{T("Give work", "काम भेजें")}</button>
          </form>
        )}
        {open.length > 0 && (
          <ul className="mt-4 divide-y divide-border">
            {open.map((t) => {
              const isLate = t.due_at && new Date(t.due_at).getTime() < now;
              return (
                <li key={t.id} className="flex items-start gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{t.title}</p>
                    <p className="text-[11px] text-muted">{personName(t.person_id)}{t.due_at ? ` · ${when(t.due_at)}` : ""}{t.status === "stuck" ? T(" · stuck", " · अटका") : isLate ? T(" · late", " · देर") : ""}{t.sent_at ? "" : T(" · not sent yet", " · अभी भेजा नहीं")}</p>
                    {t.note && <p className="text-[11px] text-ink">“{t.note}”</p>}
                  </div>
                  <button onClick={() => void act("task_edit", { id: t.id, status: "done" })} aria-label={T("Mark done", "हो गया")} className="rounded-lg p-1.5 text-good hover:bg-surface2"><Check className="h-4 w-4" /></button>
                  <button onClick={() => void act("task_del", { id: t.id })} aria-label={T("Delete", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Trash2 className="h-4 w-4" /></button>
                </li>
              );
            })}
          </ul>
        )}
        {done.length > 0 && <p className="mt-2 text-xs text-muted">✅ {T(`${done.length} done in the last 3 days`, `पिछले 3 दिन में ${done.length} काम पूरे`)}</p>}
      </Card>

      {/* Today's answers */}
      {d.checkins.length > 0 && (
        <Card title={T("Today's answers", "आज के जवाब")}>
          <ul className="space-y-2">
            {d.checkins.map((c) => (
              <li key={c.id} className="rounded-xl bg-surface2 p-2.5 text-sm">
                <span className="font-semibold">{personName(c.person_id)}</span>{" "}
                {c.answered_at ? <span className="text-muted">— {c.summary?.line || c.answer.slice(0, 160)}</span> : <span className="text-muted">— {T("no reply yet", "अभी जवाब नहीं")}</span>}
                {c.summary?.stuck && <span className="block text-xs text-amber-700">⚠️ {c.summary.stuck}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Money: this month by company, and the dues */}
      {d.round2 && (
        <Card title={T("Money this month", "इस महीने का पैसा")} sub={T("Filled from the evening answers by itself. Add anything else here, or just tell the AI on WhatsApp.", "शाम के जवाबों से अपने-आप भरता है। बाकी यहाँ जोड़ें, या WhatsApp पर AI को बता दें।")}>
          {(() => {
            const sum = (rows: MgrMoney[], k: string) => rows.filter((x) => x.kind === k).reduce((a, x) => a + x.amount, 0);
            const groups = [...d.units.map((u) => ({ name: u.name, rows: d.money.filter((x) => x.unit_id === u.id) })), { name: T("Other", "बाकी"), rows: d.money.filter((x) => !d.units.some((u) => u.id === x.unit_id)) }].filter((g) => g.rows.length);
            return groups.length === 0 ? <p className="text-sm text-muted">{T("Nothing yet this month.", "इस महीने अभी कुछ नहीं।")}</p> : (
              <ul className="divide-y divide-border">
                {groups.map((g) => { const i = sum(g.rows, "in"), o = sum(g.rows, "out"); return (
                  <li key={g.name} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="font-semibold">{g.name}</span>
                    <span className="text-right text-xs"><span className="text-good">+{rs(i)}</span> · <span className="text-red-600">−{rs(o)}</span> · <b>{rs(i - o)}</b></span>
                  </li>); })}
              </ul>
            );
          })()}
          <form onSubmit={(e) => { e.preventDefault(); void act("money_add", { ...money, amount: Number(money.amount) }, T("Added.", "जोड़ दिया।")).then((ok) => ok && setMoney({ ...money, amount: "", note: "" })); }} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-[auto_1fr_1fr_2fr_auto]">
            <select value={money.kind} onChange={(e) => setMoney({ ...money, kind: e.target.value })} className={box}><option value="out">{T("Spent", "खर्च")}</option><option value="in">{T("Received", "आया")}</option></select>
            <input value={money.amount} onChange={(e) => setMoney({ ...money, amount: e.target.value })} required inputMode="decimal" placeholder="₹" className={box} />
            <select value={money.unit_id} onChange={(e) => setMoney({ ...money, unit_id: e.target.value })} className={box}><option value="">{T("Company", "कंपनी")}</option>{d.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            <input value={money.note} onChange={(e) => setMoney({ ...money, note: e.target.value })} placeholder={T("For what", "किस लिए")} className={box} />
            <button disabled={busy === "money_add"} className={`${btn} col-span-2 sm:col-span-1`}><Plus className="h-4 w-4" />{T("Add", "जोड़ें")}</button>
          </form>
        </Card>
      )}
      {d.round2 && (
        <Card title={T("To pay and to receive", "देना और लेना")} sub={T("You are reminded two days before and on the day.", "2 दिन पहले और उसी दिन आपको याद दिलाया जाएगा।")}>
          {d.dues.length > 0 && (
            <ul className="mb-3 divide-y divide-border">
              {d.dues.map((x) => (
                <li key={x.id} className="flex items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{x.kind === "pay" ? T("Pay", "देना") : T("Receive", "लेना")}: {x.party} — {rs(x.amount)}</p>
                    <p className="text-[11px] text-muted">{x.due_on}{x.note ? ` · ${x.note}` : ""}</p>
                  </div>
                  <button onClick={() => void act("due_paid", { id: x.id }, T("Marked done.", "पूरा मार्क किया।"))} aria-label={T("Done", "हो गया")} className="rounded-lg p-1.5 text-good hover:bg-surface2"><Check className="h-4 w-4" /></button>
                  <button onClick={() => void act("due_del", { id: x.id })} aria-label={T("Delete", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={(e) => { e.preventDefault(); void act("due_add", { ...due, amount: Number(due.amount) }, T("Added.", "जोड़ दिया।")).then((ok) => ok && setDue({ kind: due.kind, party: "", amount: "", due_on: "", note: "" })); }} className="grid grid-cols-2 gap-2 sm:grid-cols-[auto_2fr_1fr_auto_auto]">
            <select value={due.kind} onChange={(e) => setDue({ ...due, kind: e.target.value })} className={box}><option value="pay">{T("I have to pay", "मुझे देना है")}</option><option value="receive">{T("I will receive", "मुझे लेना है")}</option></select>
            <input value={due.party} onChange={(e) => setDue({ ...due, party: e.target.value })} required minLength={2} placeholder={T("Whose (name)", "किसका (नाम)")} className={box} />
            <input value={due.amount} onChange={(e) => setDue({ ...due, amount: e.target.value })} required inputMode="decimal" placeholder="₹" className={box} />
            <input type="date" value={due.due_on} onChange={(e) => setDue({ ...due, due_on: e.target.value })} required aria-label={T("Date", "तारीख़")} className={box} />
            <button disabled={busy === "due_add"} className={`${btn} col-span-2 sm:col-span-1`}><Plus className="h-4 w-4" />{T("Add", "जोड़ें")}</button>
          </form>
        </Card>
      )}

      {/* People */}
      <Card title={T("People", "लोग")} sub={T("Everyone the AI follows up with. They only need WhatsApp — no app.", "जिनसे AI follow-up करेगा। उन्हें बस WhatsApp चाहिए, कोई app नहीं।")}>
        {d.people.length > 0 && (
          <ul className="mb-3 divide-y divide-border">
            {d.people.map((p) => (
              <li key={p.id} className="flex items-start gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{p.name}{!p.active && <span className="text-xs text-muted"> · {T("paused", "रुका")}</span>}</p>
                  <p className="text-[11px] text-muted">{[p.role, unitName(p.unit_id), p.phone].filter(Boolean).join(" · ")}</p>
                  {p.duties && <p className="text-[11px] text-muted">{p.duties}</p>}
                </div>
                <button onClick={() => void act("person_edit", { ...p, active: !p.active })} className="rounded-lg px-2 py-1 text-[11px] font-semibold text-muted hover:bg-surface2">{p.active ? T("Pause", "रोकें") : T("Resume", "चालू")}</button>
                <button onClick={() => { if (confirm(T(`Remove ${p.name}? Their work is removed too.`, `${p.name} को हटाएँ? उनके काम भी हट जाएँगे।`))) void act("person_del", { id: p.id }); }} aria-label={T("Remove", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={(e) => { e.preventDefault(); void act("person_add", person, T("Added.", "जोड़ दिया।")).then((ok) => ok && setPerson({ name: "", phone: "", role: "", duties: "", unit_id: person.unit_id })); }} className="grid gap-2 sm:grid-cols-2">
          <input value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} required minLength={2} placeholder={T("Name", "नाम")} className={box} />
          <input value={person.phone} onChange={(e) => setPerson({ ...person, phone: e.target.value })} required inputMode="tel" placeholder={T("WhatsApp number", "WhatsApp नंबर")} className={box} />
          <input value={person.role} onChange={(e) => setPerson({ ...person, role: e.target.value })} placeholder={T("Role, e.g. Plant manager", "काम, जैसे: Plant manager")} className={box} />
          <select value={person.unit_id} onChange={(e) => setPerson({ ...person, unit_id: e.target.value })} className={box}>
            <option value="">{T("Company (optional)", "कंपनी (ज़रूरी नहीं)")}</option>
            {d.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <input value={person.duties} onChange={(e) => setPerson({ ...person, duties: e.target.value })} placeholder={T("What they look after daily (the AI asks about it)", "रोज़ क्या संभालते हैं (AI इसी के बारे में पूछेगा)")} className={`${box} sm:col-span-2`} />
          <button disabled={busy === "person_add"} className={`${btn} sm:col-span-2`}>{busy === "person_add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{T("Add person", "आदमी जोड़ें")}</button>
        </form>
      </Card>

      {/* Companies */}
      <Card title={T("Companies", "कंपनियाँ")} sub={T("The report is split by these.", "Report इन्हीं के हिसाब से बँटेगी।")}>
        {d.units.length > 0 && (
          <ul className="mb-3 flex flex-wrap gap-2">
            {d.units.map((u) => (
              <li key={u.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface2 py-1 pl-3 pr-1 text-sm">
                {u.name}
                <button onClick={() => { if (confirm(T(`Remove ${u.name}?`, `${u.name} हटाएँ?`))) void act("unit_del", { id: u.id }); }} aria-label={T("Remove", "हटाएँ")} className="rounded-full p-1 text-muted hover:bg-surface"><Trash2 className="h-3.5 w-3.5" /></button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={(e) => { e.preventDefault(); void act("unit_add", unit, T("Added.", "जोड़ दिया।")).then((ok) => ok && setUnit({ name: "", about: "" })); }} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
          <input value={unit.name} onChange={(e) => setUnit({ ...unit, name: e.target.value })} required minLength={2} placeholder={T("Company name", "कंपनी का नाम")} className={box} />
          <input value={unit.about} onChange={(e) => setUnit({ ...unit, about: e.target.value })} placeholder={T("What it does, in a line", "क्या करती है, एक लाइन में")} className={box} />
          <button disabled={busy === "unit_add"} className={btn}><Plus className="h-4 w-4" />{T("Add", "जोड़ें")}</button>
        </form>
      </Card>

      {/* Settings */}
      <Card title={T("Settings", "Settings")}>
        <div className="grid gap-2 sm:grid-cols-2">
          {d.round2 && <label className="text-xs text-muted">{T("Morning work list at", "सुबह काम की list का समय")}<select value={st.morning_hour ?? 9} onChange={(e) => setSt({ ...st, morning_hour: Number(e.target.value) })} className={`${box} mt-1`}>{hours.filter((h) => h <= 12).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>}
          <label className="text-xs text-muted">{T("Ask everyone at", "सबसे पूछने का समय")}<select value={st.checkin_hour} onChange={(e) => setSt({ ...st, checkin_hour: Number(e.target.value) })} className={`${box} mt-1`}>{hours.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>
          <label className="text-xs text-muted">{T("Your report at", "आपकी report का समय")}<select value={st.report_hour} onChange={(e) => setSt({ ...st, report_hour: Number(e.target.value) })} className={`${box} mt-1`}>{hours.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>
          <label className="text-xs text-muted">{T("Your own WhatsApp number (report and alerts)", "आपका अपना WhatsApp नंबर (report और alert)")}<input value={st.owner_phone} onChange={(e) => setSt({ ...st, owner_phone: e.target.value })} inputMode="tel" placeholder="98XXXXXXXX" className={`${box} mt-1`} /></label>
          <label className="text-xs text-muted">{T("Tell me at once about money above ₹", "इससे ऊपर के पैसे की बात तुरंत बताएँ ₹")}<input type="number" min={0} value={st.approval_limit} onChange={(e) => setSt({ ...st, approval_limit: Number(e.target.value) })} className={`${box} mt-1`} /></label>
        </div>
        {d.round2 && <p className="mt-2 rounded-xl bg-surface2 p-2.5 text-xs">{T("Give orders on WhatsApp: from your own number above, write or speak to your business WhatsApp number — \"Tell Nitin 5 demos by tomorrow evening\", \"3000 spent at the plant\", \"Pay Sharma 50000 on the 20th\", \"send report\". Done within 15 minutes, with a confirmation.", "WhatsApp से हुक्म दें: ऊपर वाले अपने नंबर से अपने business WhatsApp नंबर पर लिखें या बोलें — \"नितिन को बोलो कल शाम तक 5 demo\", \"Plant में 3000 खर्च\", \"शर्मा जी को 20 तारीख को 50000 देना है\", \"report भेजो\"। 15 मिनट के अंदर हो जाएगा, और जवाब आएगा।")}</p>}
        <p className="mt-2 text-[11px] text-muted">{T("Messages go from your linked WhatsApp (Connections → WhatsApp). Your team's replies are never answered by the sales bot.", "Message आपके जुड़े WhatsApp से जाते हैं (Connections → WhatsApp)। आपकी team के जवाब पर sales bot कुछ नहीं बोलेगा।")}</p>
        <button disabled={busy === "settings"} onClick={() => void act("settings", { ...st }, T("Saved.", "Save हो गया।"))} className={`${btn} mt-3`}>{busy === "settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{T("Save", "Save करें")}</button>
      </Card>

      {d.reports[0] && (
        <Card title={T("Last report", "पिछली report")} sub={d.reports[0].day}>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{d.reports[0].text.replace(/\*/g, "")}</pre>
        </Card>
      )}
    </div>
  );
}
