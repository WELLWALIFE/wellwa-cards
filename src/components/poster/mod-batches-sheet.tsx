"use client";
// Website modules C — Batches / timetable: the rows under the "Batches" switch in editor → Settings → Website modules
// (site-modules.tsx). Add / edit / remove a batch: name, days (a chip per day, or Mon–Sat / every day in one tap), time as the owner
// writes it, seats left (optional — shown only when typed; we never count), fee. Every change goes through `onChange` (the sheet's
// put → the editor's set), so Undo / Draft / Save work; the server cleans it again on Save (lib/module-batches.ts cleanBatches).
import { Plus, Trash2 } from "lucide-react";
import { BATCHES_MAX, DAY_KEYS, dayName, type Batch, type BatchesModule, type DayKey } from "@/lib/module-batches";

const INPUT = "min-h-[48px] w-full rounded-xl border border-border bg-surface px-3 text-[16px] text-ink";
const CHIP = "min-h-[44px] rounded-full border text-[14px] font-semibold";

export function BatchesRows({ hi, value, onChange }: { hi: boolean; value: BatchesModule | undefined; onChange: (next: BatchesModule) => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const rows = value?.rows ?? [];
  const setRows = (list: Batch[]) => onChange({ on: value?.on ?? true, rows: list });
  const edit = (i: number, p: Partial<Batch>) => setRows(rows.map((b, j) => (j === i ? { ...b, ...p } : b)));
  const toggleDay = (i: number, d: DayKey) => {
    const has = rows[i].days.includes(d);
    edit(i, { days: DAY_KEYS.filter((k) => (k === d ? !has : rows[i].days.includes(k))) });
  };

  return (
    <div className="space-y-3">
      <p className="text-[15px] text-muted">{T(`Up to ${BATCHES_MAX} batches. Write the time the way you say it. Seats left shows only if you type a number.`, `ज़्यादा से ज़्यादा ${BATCHES_MAX} बैच। समय वैसे लिखें जैसे आप बताते हैं। बची सीटें तभी दिखेंगी जब आप नंबर लिखेंगे।`)}</p>
      {rows.map((b, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-border p-3">
          <div className="flex items-center gap-2">
            <input className={`${INPUT} min-w-0 flex-1`} value={b.name} maxLength={60} onChange={(e) => edit(i, { name: e.target.value })}
              placeholder={T("Batch name (e.g. JEE Morning, Power Yoga)", "बैच का नाम (जैसे JEE सुबह, पावर योग)")} aria-label={T("Batch name", "बैच का नाम")} />
            <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={T("Remove batch", "बैच हटाएँ")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border text-muted"><Trash2 className="h-4 w-4" /></button>
          </div>
          <div role="group" aria-label={T("Days", "दिन")} className="grid grid-cols-7 gap-1">
            {DAY_KEYS.map((d) => {
              const on = b.days.includes(d);
              return <button key={d} type="button" aria-pressed={on} aria-label={dayName(d, hi, true)} onClick={() => toggleDay(i, d)} className={`${CHIP} px-0 ${on ? "border-brand bg-brand text-white" : "border-border bg-surface text-ink"}`}>{dayName(d, hi)}</button>;
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => edit(i, { days: DAY_KEYS.slice(0, 6) })} className={`${CHIP} border-border bg-surface2 px-3 text-ink`}>{T("Mon–Sat", "सोम–शनि")}</button>
            <button type="button" onClick={() => edit(i, { days: [...DAY_KEYS] })} className={`${CHIP} border-border bg-surface2 px-3 text-ink`}>{T("Every day", "रोज़")}</button>
            <button type="button" onClick={() => edit(i, { days: ["sat", "sun"] })} className={`${CHIP} border-border bg-surface2 px-3 text-ink`}>{T("Sat–Sun", "शनि–रवि")}</button>
          </div>
          <input className={INPUT} value={b.time} maxLength={40} onChange={(e) => edit(i, { time: e.target.value })}
            placeholder={T("Time (e.g. 6:00 – 7:00 am)", "समय (जैसे सुबह 6 – 7 बजे)")} aria-label={T("Time", "समय")} />
          <div className="grid grid-cols-2 gap-2">
            <input className={INPUT} value={b.fee ?? ""} maxLength={40} onChange={(e) => edit(i, { fee: e.target.value || undefined })}
              placeholder={T("Fee (e.g. ₹1,500 / month)", "फ़ीस (जैसे ₹1,500 / महीना)")} aria-label={T("Fee", "फ़ीस")} />
            <input className={INPUT} value={b.seats ?? ""} inputMode="numeric" maxLength={3}
              onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 3); edit(i, { seats: d ? Number(d) : undefined }); }}
              placeholder={T("Seats left", "बची सीटें")} aria-label={T("Seats left (optional; 0 = full)", "बची सीटें (ज़रूरी नहीं; 0 = भर गया)")} />
          </div>
        </div>
      ))}
      {rows.length < BATCHES_MAX && (
        <button type="button" onClick={() => setRows([...rows, { name: "", days: [], time: "" }])} className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border text-[15px] font-semibold text-ink">
          <Plus className="h-4 w-4" /> {T("Add a batch", "बैच जोड़ें")}
        </button>
      )}
      {rows.some((b) => !b.name.trim()) && <p className="text-[15px] text-muted">{T("A batch without a name is not saved.", "बिना नाम का बैच सेव नहीं होगा।")}</p>}
      {rows.some((b) => b.name.trim() && !b.days.length) && <p className="text-[15px] text-muted">{T("A batch without days shows “Days on request”.", "बिना दिन वाले बैच पर “दिन पूछें” दिखेगा।")}</p>}
    </div>
  );
}
