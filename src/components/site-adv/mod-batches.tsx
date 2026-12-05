"use client";
// Website modules C — Batches / timetable on the Premium website (docs/website-framework.md "Modules C — Batches"): the batches the
// OWNER typed (card.site.modules.batches, lib/module-batches.ts), drawn by ModuleSections (modules.tsx) inside `.md-host`, so a
// whole-page design dresses it in its own colours through `.dr-whole` like the other modules.
//   • Computer (≥ 900px): a week grid — a column per day, each batch at its time — and under it one row per batch: days, time, fee,
//     seats left (only when the owner typed a number) and "Join this batch".
//   • Phone: a chip per day that has a batch (today's chosen when it has one), that day's batches as a list, earliest first.
// "Join this batch" = WhatsApp with a line naming the batch; when the owner has set booking hours, the booking sheet (BookTime) with the
// batch as the service (which itself falls back to WhatsApp / a call when no hour is free). No buttons on an information website.
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock } from "lucide-react";
import type { Card, CardLink } from "@/lib/types";
import { Sec } from "@/components/site-adv/shared";
import { BookTime } from "@/components/site-adv/book-time";
import { DAY_KEYS, batchesByDay, dayName, daysLabel, joinText, seatsLabel, timeKey, type Batch, type DayKey } from "@/lib/module-batches";

type BX = {
  card: Card; hi: boolean; t: (s: string) => string; ui: (en: string, hi: string) => string; wa?: CardLink; phone?: CardLink;
  waHref: (text?: string) => string; track: (k: string) => void;
};

/** Today's week day in India, after the page is on screen (the server and the first paint agree on the first day with a batch). */
function useToday(): DayKey | null {
  const [d, setD] = useState<DayKey | null>(null);
  useEffect(() => {
    const k = new Date().toLocaleDateString("en-US", { weekday: "short", timeZone: "Asia/Kolkata" }).toLowerCase().slice(0, 3);
    if ((DAY_KEYS as readonly string[]).includes(k)) setD(k as DayKey);
  }, []);
  return d;
}

function Join({ b, biz, x, booking }: { b: Batch; biz: string; x: BX; booking: boolean }) {
  const label = b.seats === 0 ? x.ui("Ask about a seat", "सीट के बारे में पूछें") : x.ui("Join this batch", "इस बैच से जुड़ें");
  if (booking) return <BookTime username={x.card.username} x={x} service={b.name} label={label} className="md-btn mb-join" icon={false} onOpen={() => x.track("batch-book")} />;
  if (!x.wa) return null;
  return <a className="md-btn mb-join" href={x.waHref(joinText(b, biz, x.hi))} target="_blank" rel="noreferrer" onClick={() => x.track("batch-join")}>{label}</a>;
}

function Seats({ n, x }: { n: number | undefined; x: BX }) {
  const s = seatsLabel(n, x.hi);
  return s ? <span className="mb-seats" data-full={n === 0 || undefined}>{s}</span> : null;
}

export function BatchesSection({ c, x, rows }: { c: { name: string }; x: BX; rows: Batch[] }) {
  const by = useMemo(() => batchesByDay(rows), [rows]);
  const days = DAY_KEYS.filter((d) => by[d].length > 0);
  const undated = rows.filter((b) => !b.days.length);
  // Rows in the order of the week: first day, then time; batches without days keep the owner's order at the end.
  const ordered = useMemo(() => rows.map((b, i) => ({ b, i })).sort((p, q) => {
    const dp = p.b.days.length ? DAY_KEYS.indexOf(p.b.days[0]) : 9, dq = q.b.days.length ? DAY_KEYS.indexOf(q.b.days[0]) : 9;
    return dp - dq || timeKey(p.b.time) - timeKey(q.b.time) || p.i - q.i;
  }), [rows]);
  const today = useToday();
  const [pick, setPick] = useState<DayKey | null>(null);
  const day = pick ?? (today && by[today].length ? today : days[0]);
  const info = (x.card.site as { showcase?: boolean } | undefined)?.showcase === true;
  const bk = (x.card.site as { booking?: { on?: boolean } } | undefined)?.booking;
  const booking = !!bk && bk.on !== false;
  const act = (b: Batch) => (info ? null : <Join b={b} biz={c.name} x={x} booking={booking} />);
  const title = x.ui("Batches & timings", "बैच और समय");

  const card = (b: Batch, i: number, showDays: boolean) => (
    <li key={i} className="mb-item">
      <span className="mb-item-time">{b.time ? x.t(b.time) : x.ui("Time on request", "समय पूछें")}</span>
      <h3>{x.t(b.name)}</h3>
      {showDays && <span className="mb-meta"><CalendarDays size={16} aria-hidden="true" /> {b.days.length ? daysLabel(b.days, x.hi) : x.ui("Days on request", "दिन पूछें")}</span>}
      {(b.fee || b.seats !== undefined) && <span className="mb-meta">{b.fee && <b>{x.t(b.fee)}</b>}<Seats n={b.seats} x={x} /></span>}
      {act(b)}
    </li>
  );

  return (
    <Sec k="batches" label={title}>
      <div className="md-head"><h2 className="adv-h2">{title}</h2></div>

      {/* Computer: the week grid, then one row per batch with its button. */}
      <div className="mb-wide">
        {days.length > 0 && (
          <div className="mb-grid" role="table" aria-label={x.ui("Week timetable", "हफ़्ते का टाइम-टेबल")}>
            <div role="row" className="mb-grid-row">
              {DAY_KEYS.map((d) => <div role="columnheader" key={d} className="mb-grid-h" data-empty={!by[d].length || undefined}>{dayName(d, x.hi)}</div>)}
            </div>
            <div role="row" className="mb-grid-row">
              {DAY_KEYS.map((d) => (
                <div role="cell" key={d} className="mb-grid-c" aria-label={dayName(d, x.hi, true)}>
                  {by[d].length ? by[d].map(({ batch: b, i }) => (
                    <div key={i} className="mb-slot" data-full={b.seats === 0 || undefined}>
                      {b.time && <span className="mb-slot-t">{x.t(b.time)}</span>}
                      <b>{x.t(b.name)}</b>
                      <Seats n={b.seats} x={x} />
                    </div>
                  )) : <span className="mb-none" aria-label={x.ui("No batch", "कोई बैच नहीं")}>—</span>}
                </div>
              ))}
            </div>
          </div>
        )}
        <ul className="mb-rows">
          {ordered.map(({ b, i }) => (
            <li key={i} className="mb-row">
              <b className="mb-row-n">{x.t(b.name)}</b>
              <span className="mb-meta"><CalendarDays size={16} aria-hidden="true" /> {b.days.length ? daysLabel(b.days, x.hi) : x.ui("Days on request", "दिन पूछें")}</span>
              <span className="mb-meta"><Clock size={16} aria-hidden="true" /> {b.time ? x.t(b.time) : x.ui("Time on request", "समय पूछें")}</span>
              <span className="mb-meta">{b.fee && <b>{x.t(b.fee)}</b>}<Seats n={b.seats} x={x} /></span>
              <span className="mb-row-act">{act(b)}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Phone: a chip per day, that day's batches as a list. */}
      <div className="mb-narrow">
        {days.length > 0 && day && (
          <>
            <div className="mb-tabs" role="group" aria-label={x.ui("Pick a day", "दिन चुनें")}>
              {days.map((d) => <button key={d} type="button" aria-pressed={d === day} onClick={() => setPick(d)}>{dayName(d, x.hi)}</button>)}
            </div>
            <p className="mb-dayname">{dayName(day, x.hi, true)}</p>
            <ul className="mb-list">{by[day].map(({ batch: b, i }) => card(b, i, true))}</ul>
          </>
        )}
        {undated.length > 0 && (
          <>
            {days.length > 0 && <p className="mb-dayname">{x.ui("Days on request", "दिन पूछें")}</p>}
            <ul className="mb-list">{rows.map((b, i) => (b.days.length ? null : card(b, i, false)))}</ul>
          </>
        )}
      </div>
    </Sec>
  );
}

/* ---------------- CSS (inside .md-host: the Premium page's names, a whole-page design's through .dr-whole) ---------------- */

export const BATCHES_CSS = `
.mb-wide{display:none}
.mb-narrow{display:block}
@media(min-width:900px){.mb-wide{display:block}.mb-narrow{display:none}}
.mb-meta{display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px 10px;font-size:15px;color:var(--md-mu);min-width:0;overflow-wrap:anywhere}
.mb-meta b{color:var(--ink,inherit);font-weight:700}
.mb-meta svg{flex:none}
.mb-seats{display:inline-block;padding:2px 10px;border-radius:999px;background:color-mix(in srgb,var(--md-acc) 12%,transparent);color:var(--md-acc);font-size:14px;font-weight:700}
.mb-seats[data-full]{background:color-mix(in srgb,#b42318 12%,transparent);color:#b42318}
.mb-join{min-width:0;max-width:100%;text-align:center}
.mb-grid{display:flex;flex-direction:column;border:1px solid var(--md-line);border-radius:var(--md-r);overflow:hidden;margin-bottom:22px}
.mb-grid-row{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}
.mb-grid-h{padding:10px 8px;font-size:14px;font-weight:700;text-align:center;border-bottom:1px solid var(--md-line);background:color-mix(in srgb,var(--md-acc) 8%,transparent)}
.mb-grid-h[data-empty]{color:var(--md-mu);font-weight:600}
.mb-grid-c{display:flex;flex-direction:column;gap:8px;padding:10px 8px;min-width:0}
.mb-grid-c+.mb-grid-c,.mb-grid-h+.mb-grid-h{border-left:1px solid var(--md-line)}
.mb-slot{display:flex;flex-direction:column;gap:3px;padding:8px 10px;border-radius:10px;border-left:3px solid var(--md-acc);background:color-mix(in srgb,var(--md-acc) 7%,transparent);min-width:0}
.mb-slot[data-full]{opacity:.7}
.mb-slot b{font-size:14px;line-height:1.3;overflow-wrap:anywhere}
.mb-slot-t{font-size:13px;font-weight:700;color:var(--md-acc);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.mb-slot .mb-seats{align-self:flex-start;font-size:12px;padding:1px 8px}
.mb-none{align-self:center;color:var(--md-mu)}
.mb-rows{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.mb-row{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1.1fr) auto;gap:14px;align-items:center;padding:14px 4px;border-top:1px solid var(--md-line)}
.mb-row:last-child{border-bottom:1px solid var(--md-line)}
.mb-row-n{font-size:17px;overflow-wrap:anywhere}
.mb-row-act{display:flex;justify-content:flex-end}
.mb-tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px}
.mb-tabs button{flex:none;min-width:52px;min-height:44px;padding:0 14px;border:1px solid var(--md-line);border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:15px;font-weight:600;cursor:pointer}
.mb-tabs button[aria-pressed=true]{background:var(--md-acc);border-color:var(--md-acc);color:var(--md-on)}
.mb-dayname{margin:14px 0 10px;font-size:15px;font-weight:700;color:var(--md-mu)}
.mb-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}
.mb-item{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:16px;border:1px solid var(--md-line);border-left:4px solid var(--md-acc);border-radius:var(--md-r);background:var(--paper,#fff);min-width:0}
.mb-item h3{font-size:1.15rem;line-height:1.25;overflow-wrap:anywhere;margin:0}
.mb-item-time{font-size:15px;font-weight:700;color:var(--md-acc);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.mb-item .mb-join{margin-top:6px;align-self:stretch}
`;
