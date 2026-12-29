// "Add to calendar" for a booking the customer just made (owner, 29 Dec 2026: the booking apps give one; now ours does): a Google
// Calendar link, and an .ics file (Apple, Outlook, any phone) as a data address. Pure; tested in booking-calendar.test.mjs.
export type CalEvent = { title: string; /** when it starts, an instant (ISO) */ startIso: string; minutes: number; details?: string; place?: string };

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const span = (e: CalEvent) => { const a = Date.parse(e.startIso); return { a: stamp(a), b: stamp(a + Math.max(5, e.minutes) * 60_000) }; };
/** Opens Google Calendar with the event filled in (the time is kept as an instant: right in every time zone). */
export function googleCalendarUrl(e: CalEvent): string {
  const { a, b } = span(e), q = new URLSearchParams({ action: "TEMPLATE", text: e.title.slice(0, 120), dates: `${a}/${b}` });
  if (e.details) q.set("details", e.details.slice(0, 500));
  if (e.place) q.set("location", e.place.slice(0, 200));
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** The .ics text of one event, with a reminder 60 minutes before. `uid` keeps a second import from making a second event. */
export function icsText(e: CalEvent, uid: string): string {
  const { a, b } = span(e);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Shubhora//Booking//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT", `UID:${uid}@shubhora`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${a}`, `DTEND:${b}`, `SUMMARY:${esc(e.title.slice(0, 120))}`,
    ...(e.details ? [`DESCRIPTION:${esc(e.details.slice(0, 500))}`] : []), ...(e.place ? [`LOCATION:${esc(e.place.slice(0, 200))}`] : []),
    "BEGIN:VALARM", "TRIGGER:-PT60M", "ACTION:DISPLAY", "DESCRIPTION:Reminder", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n") + "\r\n";
}
/** The .ics as an address a link can point at (no file on any server). */
export const icsDataUrl = (e: CalEvent, uid: string) => `data:text/calendar;charset=utf-8,${encodeURIComponent(icsText(e, uid))}`;
