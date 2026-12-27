"use client";
// The owner's own booking hours (1 Dec 2026): website editor → Settings → "Booking hours". A row with a one-line summary; a tap opens
// a small sheet — a switch, the seven days, From / To, the length of a booking, how many days ahead, closed dates. Every tap goes
// through the editor's own set({ booking }) (the `onChange` here), so Undo / Draft / Save work as for everything else on that screen;
// nothing is saved from here. The server cleans it again on Save (lib/site-booking.ts cleanBooking) and the website's Book button
// follows it (api/book/[username]). No setting = 9 am – 8 pm, every day, 1 hour each, 7 days ahead.
import { useState } from "react";
import { createPortal } from "react-dom";
import { CalendarCheck, ChevronRight, Plus, X } from "lucide-react";
import type { SiteBooking } from "@/lib/types";
import { BOOK_CLOSED_MAX, bookingFromHours, bookingRules, bookingSetting, type BookingRules } from "@/lib/site-booking";
import { WEEK_ORDER, bookingSummary, dayName, hourLabel, istDay } from "@/lib/booking-slots";

const AHEAD = [3, 7, 14, 30] as const;
const ROW = "flex w-full items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left shadow-[0_1px_2px_rgba(16,24,40,0.06),0_6px_16px_-8px_rgba(16,24,40,0.16)] transition hover:-translate-y-px hover:border-brand/40";
const CHIP = "min-h-[48px] rounded-xl border px-3 text-[15px] font-semibold transition";
const chip = (on: boolean) => `${CHIP} ${on ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-muted"}`;
const LABEL = "mb-2 mt-5 text-[15px] font-bold text-ink";
const SELECT = "min-h-[48px] w-full rounded-xl border border-border bg-surface px-3 text-[16px] text-ink";

const dateLabel = (day: string, hi: boolean) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export function BookingHours({ hi, value, shop, onChange }: { hi: boolean; value: SiteBooking | undefined; /** the website's opening hours */ shop?: { day?: string; time?: string }[]; onChange: (next: SiteBooking | undefined) => void }) {
  const [open, setOpen] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("open") === "booking");
  const [pick, setPick] = useState("");
  const [today] = useState(() => istDay(Date.now()));
  const T = (en: string, h: string) => (hi ? h : en);
  const r = bookingRules(value);
  const closed = r.closed.filter((d) => d >= today);
  const put = (patch: Partial<BookingRules>) => onChange(bookingSetting({ ...r, closed, ...patch }));

  const same = bookingFromHours(shop), asShop = !!same && same.from === r.from && same.to === r.to && same.days.join() === [...r.days].sort((a, b) => a - b).join();
  const toggleDay = (d: number) => {
    const days = r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d];
    if (days.length) put({ days });   // the last day stays on: the switch is what turns bookings off
  };
  const setFrom = (from: number) => put({ from, to: r.to > from ? r.to : Math.min(23, from + 1) });
  const canAdd = /^\d{4}-\d{2}-\d{2}$/.test(pick) && pick >= today && !closed.includes(pick) && closed.length < BOOK_CLOSED_MAX;
  const addDate = () => { if (!canAdd) return; put({ closed: [...closed, pick].sort() }); setPick(""); };

  const sheet = open && (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={T("Booking hours", "बुकिंग का समय")}>
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto overflow-x-hidden rounded-t-2xl bg-surface p-4 pb-[max(16px,env(safe-area-inset-bottom))] shadow-float sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[17px] font-bold text-ink">{T("Booking hours", "बुकिंग का समय")}</p>
            <p className="text-[15px] text-muted">{T("Used by the Book button on your website", "आपकी वेबसाइट का Book बटन इसी से चलता है")}</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label={T("Close", "बंद करें")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border text-muted"><X className="h-5 w-5" /></button>
        </div>

        <button type="button" role="switch" aria-checked={r.on} onClick={() => put({ on: !r.on })} className="mt-4 flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface2 px-3 text-left">
          <span className="text-[15px] font-semibold text-ink">{T("Take bookings on the website", "वेबसाइट पर बुकिंग लें")}</span>
          <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${r.on ? "bg-brand" : "bg-border"}`}><span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${r.on ? "left-[22px]" : "left-0.5"}`} /></span>
        </button>
        {!r.on && <p className="mt-2 text-[15px] text-muted">{T("Off: the Book button opens WhatsApp, or a call, instead of the time sheet.", "बंद: Book बटन समय की सूची की जगह WhatsApp या call खोलेगा।")}</p>}

        {r.on && (<>
          {same && !asShop && <button type="button" onClick={() => put(same)} className="mt-3 min-h-[48px] w-full rounded-xl border border-brand/40 bg-brand-soft px-3 text-left text-[15px] font-semibold text-brand-ink">{T("Same as my shop's opening hours", "दुकान खुलने के समय जैसा रखें")}<span className="block text-[13px] font-normal">{bookingSummary({ ...same }, hi)}</span></button>}
          <p className={LABEL}>{T("Days", "किन दिनों में")}</p>
          <div className="grid grid-cols-4 gap-2" role="group" aria-label={T("Days", "किन दिनों में")}>
            {WEEK_ORDER.map((d) => <button key={d} type="button" aria-pressed={r.days.includes(d)} onClick={() => toggleDay(d)} className={chip(r.days.includes(d))}>{dayName(d, hi)}</button>)}
          </div>
          <p className="mt-2 text-[15px] text-muted">{T("Tap a day to turn it off.", "जिस दिन बुकिंग नहीं लेनी, उसे दबाकर बंद करें।")}</p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <label className="block min-w-0">
              <span className="mb-2 block text-[15px] font-bold text-ink">{T("From", "से")}</span>
              <select className={SELECT} value={r.from} onChange={(e) => setFrom(Number(e.target.value))}>
                {Array.from({ length: 23 }, (_, h) => <option key={h} value={h}>{hourLabel(h, hi)}</option>)}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-2 block text-[15px] font-bold text-ink">{T("To", "तक")}</span>
              <select className={SELECT} value={r.to} onChange={(e) => put({ to: Number(e.target.value) })}>
                {Array.from({ length: 23 - r.from }, (_, i) => r.from + 1 + i).map((h) => <option key={h} value={h}>{hourLabel(h, hi)}</option>)}
              </select>
            </label>
          </div>
          <p className="mt-2 text-[15px] text-muted">{T("The last booking of the day starts at the “To” time.", "दिन की आख़िरी बुकिंग “तक” वाले समय पर शुरू होती है।")}</p>

          <p className={LABEL}>{T("Each booking", "हर बुकिंग")}</p>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label={T("Each booking", "हर बुकिंग")}>
            <button type="button" aria-pressed={r.every === 30} onClick={() => put({ every: 30 })} className={chip(r.every === 30)}>{T("30 min", "30 मिनट")}</button>
            <button type="button" aria-pressed={r.every === 60} onClick={() => put({ every: 60 })} className={chip(r.every === 60)}>{T("1 hour", "1 घंटा")}</button>
          </div>

          <p className={LABEL}>{T("How many days ahead", "कितने दिन आगे तक")}</p>
          <div className="grid grid-cols-4 gap-2" role="group" aria-label={T("How many days ahead", "कितने दिन आगे तक")}>
            {AHEAD.map((n) => <button key={n} type="button" aria-pressed={r.ahead === n} onClick={() => put({ ahead: n })} className={chip(r.ahead === n)}>{n} {T("days", "दिन")}</button>)}
          </div>

          <p className={LABEL}>{T("Closed dates", "बंद रहने की तारीख़ें")}</p>
          <div className="flex gap-2">
            <input type="date" min={today} value={pick} onChange={(e) => setPick(e.target.value)} aria-label={T("A date you are closed", "जिस तारीख़ को बंद है")} className={`${SELECT} min-w-0 flex-1`} />
            <button type="button" onClick={addDate} disabled={!canAdd} className="inline-flex min-h-[48px] shrink-0 items-center gap-1 rounded-xl grad-brand px-4 text-[15px] font-semibold text-white disabled:opacity-40"><Plus className="h-4 w-4" /> {T("Add", "जोड़ें")}</button>
          </div>
          {closed.length >= BOOK_CLOSED_MAX && <p className="mt-2 text-[15px] text-muted">{T(`At most ${BOOK_CLOSED_MAX} dates — remove one to add another.`, `ज़्यादा से ज़्यादा ${BOOK_CLOSED_MAX} तारीख़ें — नई जोड़ने के लिए एक हटाएँ।`)}</p>}
          {closed.length === 0
            ? <p className="mt-2 text-[15px] text-muted">{T("No closed dates. Add a holiday or a day you are away.", "कोई तारीख़ बंद नहीं। छुट्टी या बाहर रहने का दिन जोड़ें।")}</p>
            : <ul className="mt-2 space-y-2">
              {closed.map((d) => (
                <li key={d} className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl border border-border bg-surface2 pl-3 pr-1 text-[15px] text-ink">
                  <span className="min-w-0 truncate">{dateLabel(d, hi)}</span>
                  <button type="button" onClick={() => put({ closed: closed.filter((x) => x !== d) })} aria-label={T(`Remove ${dateLabel(d, false)}`, `${dateLabel(d, true)} हटाएँ`)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:text-ink"><X className="h-5 w-5" /></button>
                </li>
              ))}
            </ul>}
        </>)}

        <p className="mt-5 text-[15px] text-muted">{T("Times are India time. Press Save on top to put this on your website.", "समय भारत के समय से है। वेबसाइट पर लागू करने के लिए ऊपर Save दबाएँ।")}</p>
        <button type="button" onClick={() => setOpen(false)} className="mt-3 min-h-[48px] w-full rounded-xl grad-brand text-[15px] font-semibold text-white">{T("Done", "हो गया")}</button>
      </div>
    </div>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={ROW}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink"><CalendarCheck className="h-[18px] w-[18px]" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{T("Booking hours", "बुकिंग का समय")}</span>
          <span className="block truncate text-[12px] text-ink">{bookingSummary(value, hi)}</span>
          <span className="block truncate text-[12px] text-muted">{T("Used by the Book button on your website", "आपकी वेबसाइट का Book बटन इसी से चलता है")}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
      </button>
      {typeof document !== "undefined" && sheet ? createPortal(sheet, document.body) : null}
    </>
  );
}
