"use client";
// Tasks (docs/crm-pro.md 3.8): the New-task sheet (kind, what, when — quick chips first), one task row with
// Done / Snooze, and the Calendar section (tasks + bookings by day).
import { countByDay, monthGrid } from "@/lib/crm-forecast";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, LoaderCircle, Phone, MessageCircle, Footprints, Handshake, CircleDot, Clock, Trash2, AlarmClock, ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useShell, quickMoments, inputCls, Chip, BottomSheet, fmtWhen, fmtTime, isPast, toLocalInput, type Task } from "@/components/crm/shared";
import { Bookings } from "@/components/poster/bookings";

export const KIND_ICON = { call: Phone, whatsapp: MessageCircle, visit: Footprints, meeting: Handshake, other: CircleDot } as const;
export function kindLabel(L: ReturnType<typeof useShell>["L"], k: Task["kind"]) { return k === "call" ? L.kCall : k === "whatsapp" ? L.kWhatsapp : k === "visit" ? L.kVisit : k === "meeting" ? L.kMeeting : L.kOther; }

/** A follow-up that RINGS (owner, 23 Oct 2026): the app's own reminder is a notification, which a busy phone can bury. This
 *  puts the task in the phone's calendar with an alarm at the time: Google Calendar on Android, a calendar file on iPhone. */
export function addToPhoneCalendar(title: string, dueIso: string, details = "") {
  const start = new Date(dueIso); if (!Number.isFinite(start.getTime())) return;
  const end = new Date(start.getTime() + 15 * 60_000);
  const z = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (!ios) {
    const u = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${z(start)}/${z(end)}&details=${encodeURIComponent(details)}`;
    window.open(u, "_blank", "noopener");
    return;
  }
  const esc = (v: string) => v.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Shubhora//CRM//EN", "BEGIN:VEVENT", `UID:${z(start)}-${Math.random().toString(36).slice(2, 8)}@shubhora`, `DTSTAMP:${z(new Date())}`,
    `DTSTART:${z(start)}`, `DTEND:${z(end)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(details)}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" })); a.download = "follow-up.ics";
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function TaskSheet({ leadId, task, onClose, onSaved }: { leadId: string | null; task?: Task; onClose: () => void; onSaved: (t: Task) => void }) {
  const { L, as } = useShell();
  const moments = quickMoments();
  const [kind, setKind] = useState<Task["kind"]>(task?.kind ?? "call");
  const [title, setTitle] = useState(task?.title ?? "");
  const [key, setKey] = useState<string>(task ? "custom" : "tomorrow11");
  const [custom, setCustom] = useState(task ? toLocalInput(task.due_at) : "");
  /** Months between two of these (renewal, AMC, premium); 0 = once. Only when the reminder is new and about a customer. */
  const [repeat, setRepeat] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const due = key === "custom" ? (custom ? new Date(custom).toISOString() : "") : moments.find((m) => m.key === key)?.iso ?? "";
  async function save() {
    if (!due || busy) return; setBusy(true); setErr("");
    const r = task
      ? await api<{ task: Task; error?: string }>("/api/crm/tasks", { method: "PATCH", json: { id: task.id, as: as ?? undefined, kind, title: title.trim(), due_at: due } })
      : await api<{ task: Task; error?: string }>("/api/crm/tasks", { method: "POST", json: { lead_id: leadId, as: as ?? undefined, kind, title: title.trim() || kindLabel(L, kind), due_at: due, repeat_months: kind !== "whatsapp" && repeat ? repeat : undefined } });
    setBusy(false);
    if (!r.ok) { setErr(r.data.error || L.failed); return; }
    onSaved(r.data.task); onClose();
  }
  return (
    <BottomSheet title={task ? L.edit : L.newTask} onClose={onClose}>
      <div className="space-y-3 text-sm">
        <div><div className="mb-1 text-xs text-muted">{L.taskKind}</div><div className="flex flex-wrap gap-1.5">{(["call", "whatsapp", "visit", "meeting", "other"] as const).map((k) => { const I = KIND_ICON[k]; return <Chip key={k} on={kind === k} onClick={() => setKind(k)}><I className="mr-1 inline h-3 w-3" />{kindLabel(L, k)}</Chip>; })}</div></div>
        <label className="block text-xs text-muted">{L.taskTitle}<input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} placeholder={L.taskTitlePh} className={inputCls} /></label>
        <div><div className="mb-1 text-xs text-muted">{L.when}</div>
          <div className="flex flex-wrap gap-1.5">{moments.map((m) => <Chip key={m.key} on={key === m.key} onClick={() => setKey(m.key)}>{m.key === "today6" ? L.quickToday6 : m.key === "tomorrow11" ? L.quickTomorrow11 : m.key === "d3" ? L.quick3d : L.quickWeek}</Chip>)}<Chip on={key === "custom"} onClick={() => setKey("custom")}>{L.pick}</Chip></div>
          {key === "custom" && <input type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} className={inputCls + " mt-1.5"} />}
          {due && <p className="mt-1 text-xs text-muted">→ {fmtWhen(due, L.hi)}</p>}
        </div>
        {!task && leadId && kind !== "whatsapp" && (
          <div><div className="mb-1 text-xs text-muted">{L.hi ? "दोहराएँ (renewal, AMC, किस्त)" : "Repeat (renewal, AMC, premium)"}</div>
            <div className="flex flex-wrap gap-1.5">{[0, 1, 3, 6, 12].map((n) => <Chip key={n} on={repeat === n} onClick={() => setRepeat(n)}>{n === 0 ? (L.hi ? "एक बार" : "Once") : n === 12 ? (L.hi ? "हर साल" : "Every year") : L.hi ? `हर ${n} महीने` : n === 1 ? "Every month" : `Every ${n} months`}</Chip>)}</div>
            {repeat > 0 && <p className="mt-1 text-xs text-muted">{L.hi ? "पूरा करते ही अगला अपने-आप बन जाएगा, उसी तारीख के हिसाब से।" : "When you mark it done, the next one is made by itself, on the same day of the month."}</p>}
          </div>
        )}
        {err && <p role="alert" className="text-xs text-danger">{err}</p>}
        <button type="button" disabled={!due || busy} onClick={save} className="grad-brand inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 font-semibold text-white disabled:opacity-50">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {L.save}</button>
      </div>
    </BottomSheet>
  );
}

/** One task line with Done · Snooze (1 h / tomorrow 11) · delete. */
export function TaskRow({ task, onChanged, showLead }: { task: Task; onChanged: (t: Task | null) => void; showLead?: string }) {
  const { L, as } = useShell();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const I = KIND_ICON[task.kind] ?? CircleDot;
  async function patch(json: Record<string, unknown>, tag: string) {
    setBusy(tag); setErr("");
    const r = await api<{ task: Task; error?: string }>("/api/crm/tasks", { method: "PATCH", json: { id: task.id, as: as ?? undefined, ...json } }).catch(() => null);
    setBusy(""); if (!r?.ok) { setErr(r?.data.error || L.failed); return; } onChanged(r.data.task);
  }
  async function remove() {
    if (!(await confirmSheet({ title: L.hi ? "यह reminder हटा दें?" : "Delete this reminder?", body: L.hi ? "यह वापस नहीं आएगा। ग्राहक और उसकी बातचीत वैसी ही रहेगी।" : "It cannot be brought back. The customer and the chat stay as they are.", ok: L.delete, danger: true, hi: L.hi }))) return;
    setBusy("del"); const r = await api<{ ok: boolean }>(`/api/crm/tasks?id=${task.id}${as ? `&as=${as}` : ""}`, { method: "DELETE" }); setBusy(""); if (r.ok) onChanged(null); else setErr(L.failed);
  }
  const done = !!task.done_at, late = !done && isPast(task.due_at);
  const tomorrow11 = quickMoments().find((m) => m.key === "tomorrow11")?.iso ?? "";
  return (
    <div className={`flex flex-wrap items-start gap-2 rounded-xl border border-border px-2.5 py-2 text-xs ${done ? "opacity-60" : ""}`}>
      <button type="button" disabled={!!busy} onClick={() => patch({ done: !done }, "done")} className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border ${done ? "border-good bg-good text-white" : "border-border"}`} aria-label={L.done}>{busy === "done" ? <LoaderCircle className="h-3 w-3 animate-spin" /> : done ? <Check className="h-3 w-3" /> : null}</button>
      <div className="min-w-[9rem] flex-1">
        <p className={`flex items-center gap-1 font-semibold text-ink ${done ? "line-through" : ""}`}><I className="h-3.5 w-3.5 text-brand" /> {task.title || kindLabel(L, task.kind)}{/^\[repeat:\d{1,2}\]/.test(task.text ?? "") && <span title={L.hi ? "दोहराता है" : "Repeats"}>🔁</span>}{showLead && <span className="font-normal text-muted">· {showLead}</span>}</p>
        <p className={`${late ? "text-danger" : "text-muted"}`}>{fmtWhen(task.due_at, L.hi)}{late ? ` · ${L.overdueTag}` : ""}{task.outcome ? ` · ${task.outcome}` : ""}</p>
        {err && <p className="text-danger">{err}</p>}
      </div>
      {!done && (
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <button type="button" disabled={!!busy} onClick={() => patch({ snooze_to: new Date(Date.now() + 3600_000).toISOString() }, "s1")} className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-border px-1.5 text-xs text-muted" title={L.snooze1h}><Clock className="mr-0.5 inline h-3 w-3" />1h</button>
          <button type="button" disabled={!!busy} onClick={() => patch({ snooze_to: tomorrow11 }, "s2")} className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-border px-1.5 text-xs text-muted" title={L.snoozeTomorrow}>{L.hi ? "कल" : "Tmrw"}</button>
          <button type="button" onClick={() => addToPhoneCalendar(`${task.title || kindLabel(L, task.kind)}${showLead ? ` — ${showLead}` : ""}`, task.due_at, "Shubhora CRM follow-up")} className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-border px-1.5 text-xs text-muted" title={L.hi ? "फ़ोन में alarm लगाएँ" : "Phone alarm"}><AlarmClock className="inline h-3 w-3" /></button>
          <button type="button" disabled={!!busy} onClick={remove} className="grid h-10 w-10 shrink-0 place-items-center text-faint" aria-label={L.delete}><Trash2 className="h-3.5 w-3.5" /></button>
        </div>
      )}
    </div>
  );
}

/* ---------------- calendar section ---------------- */
export function CalendarSection() {
  const { L, as, openCustomer, version } = useShell();
  const [day, setDay] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  type Row = Task & { leads?: { name: string; phone: string } | null };
  const [tasks, setTasks] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const seq = useRef(0);
  const load = useCallback(async (d: string) => {
    const my = ++seq.current;
    const from = new Date(`${d}T00:00:00+05:30`).toISOString(), to = new Date(new Date(`${d}T00:00:00+05:30`).getTime() + 86400000).toISOString();
    const r = await api<{ tasks: Row[]; error?: string }>(`/api/crm/tasks?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${as ? `&as=${as}` : ""}`).catch(() => null);
    if (my !== seq.current) return;   // a quicker tap on ‹ › already asked for another day
    setErr(r?.ok ? "" : r?.data.error || L.failed);
    setTasks(r?.ok ? r.data.tasks : []);
  }, [as, L.failed]);
  useEffect(() => { setTasks(null); load(day); }, [day, load, version]);
  // The month at a glance: how many tasks fall on each day (asked again only when the month changes).
  const month = day.slice(0, 7);
  const [dots, setDots] = useState<Record<string, number>>({});
  useEffect(() => {
    let live = true; const grid = monthGrid(month).filter(Boolean) as string[]; if (!grid.length) return;
    const from = new Date(`${grid[0]}T00:00:00+05:30`).toISOString(), to = new Date(new Date(`${grid[grid.length - 1]}T00:00:00+05:30`).getTime() + 86400000).toISOString();
    void api<{ tasks: { due_at: string }[] }>(`/api/crm/tasks?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${as ? `&as=${as}` : ""}`).then((r) => { if (live && r.ok) setDots(countByDay(r.data.tasks.map((t) => t.due_at))); }).catch(() => {});
    return () => { live = false; };
  }, [month, as, version]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const say = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString(L.hi ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", ...o });
  const moveMonth = (n: number) => { const [y, m] = month.split("-").map(Number); const to = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); setDay(to === today.slice(0, 7) ? today : `${to}-01`); };
  const arrow = "grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-surface2";
  return (
    <div className="space-y-3 @3xl:grid @3xl:grid-cols-[20rem_minmax(0,1fr)] @3xl:items-start @3xl:gap-4 @3xl:space-y-0">
      <section className="rounded-2xl border border-border bg-surface p-3 shadow-card">
        <div className="mb-1 flex items-center">
          <button type="button" onClick={() => moveMonth(-1)} aria-label={L.hi ? "पिछला महीना" : "Previous month"} className={arrow}><ChevronLeft className="h-5 w-5" /></button>
          <h2 className="flex-1 text-center text-sm font-bold text-ink">{say(`${month}-15`, { month: "long", year: "numeric" })}</h2>
          <button type="button" onClick={() => moveMonth(1)} aria-label={L.hi ? "अगला महीना" : "Next month"} className={arrow}><ChevronRight className="h-5 w-5" /></button>
        </div>
        <div className="grid grid-cols-7 gap-y-1 text-center">
          {(L.hi ? ["सो", "मं", "बु", "गु", "शु", "श", "र"] : ["M", "T", "W", "T", "F", "S", "S"]).map((d, i) => <span key={i} className="pb-1 text-[11px] font-semibold text-faint">{d}</span>)}
          {monthGrid(month).map((d, i) => d
            ? <button key={d} type="button" onClick={() => setDay(d)} aria-pressed={d === day} aria-label={`${say(d, { day: "numeric", month: "long" })}${dots[d] ? ` · ${dots[d]}` : ""}`} className={`mx-auto flex h-10 w-10 flex-col items-center justify-center rounded-full text-sm font-semibold transition ${d === day ? "grad-brand text-white" : d === today ? "text-brand-ink ring-1 ring-brand" : "text-ink hover:bg-surface2"}`}>
                <span className="leading-none">{Number(d.slice(8))}</span><span className={`mt-0.5 h-1 w-1 rounded-full ${dots[d] ? (d === day ? "bg-white" : "bg-lead") : "bg-transparent"}`} />
              </button>
            : <span key={`e${i}`} />)}
        </div>
      </section>
      <div className="min-w-0 space-y-4">
      <div className="flex min-h-10 items-center justify-between gap-2">
        <h2 className="text-base font-bold text-ink">{say(day, { weekday: "long", day: "numeric", month: "long" })}</h2>
        {day !== today && <button type="button" onClick={() => setDay(today)} className="inline-flex min-h-10 items-center rounded-full border border-border bg-surface px-3.5 text-xs font-semibold text-brand-ink">{L.today}</button>}
      </div>
      <section>
        <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">{L.tasks}</h3>
        {err && <p role="alert" className="mb-1.5 text-xs text-danger">{err}</p>}
        {tasks === null ? <LoaderCircle className="mx-auto h-5 w-5 animate-spin text-muted" /> : tasks.length === 0 ? <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted">{L.calendarEmpty}</p> : (
          <div className="space-y-1.5">{tasks.map((t) => (
            <div key={t.id} className="flex items-center gap-2">
              <span className="w-14 shrink-0 text-right text-xs text-muted">{fmtTime(t.due_at, L.hi)}</span>
              <div className="min-w-0 flex-1"><TaskRow task={t} showLead={t.leads ? t.leads.name || t.leads.phone : undefined} onChanged={(n) => setTasks((xs) => (xs ?? []).flatMap((x) => (x.id === t.id ? (n ? [{ ...x, ...n }] : []) : [x])))} /></div>
              {t.lead_id && <button type="button" onClick={() => openCustomer(t.lead_id as string)} className="inline-flex min-h-10 items-center justify-center shrink-0 rounded-lg border border-border px-2 py-1 text-xs text-brand-ink">›</button>}
            </div>
          ))}</div>
        )}
      </section>
      <section>
        <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">{L.bookings}</h3>
        <Bookings />
      </section>
      </div>
    </div>
  );
}
