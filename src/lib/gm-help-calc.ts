// What the AI Manager prepares for the owner on other people's apps and sites (27 Dec 2026: "मेल लिखना … इस तरह के काम सारे थर्ड पार्टी से
// कर सके"): a mail, a WhatsApp message or a letter written and opened ready in Gmail, the phone's mail app or WhatsApp; a meeting put
// into Google Calendar. The owner presses Send or Save there: no password and no permission is needed for any of it, and nothing goes
// out by itself. Pure: links and checks only (gm-help-calc.test.mjs).

export type DraftKind = "mail" | "message" | "letter";
/** `to`: an e-mail address for a mail, a mobile (digits with the country code) for a message; "" when the owner did not say it. */
export type Draft = { what: DraftKind; to: string; subject: string; body: string };
export type WriteWant = { what: DraftKind; to: string; name: string; points: string };
export type EventWant = { title: string; at: string; minutes: number; place: string; guests: string[]; note: string };

const S = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
export const isMail = (v: string) => /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]{2,}$/.test(v) && v.length <= 120;
/** A mobile as WhatsApp's link wants it: 91XXXXXXXXXX, or "" when it is not one. */
export function waPhone(v: string): string {
  let d = v.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return d.length === 10 && /^[6-9]/.test(d) ? `91${d}` : d.length >= 11 && d.length <= 15 ? d : "";
}
export function cleanWrite(o: Record<string, unknown>): WriteWant | null {
  const points = S(o.points, 800), what: DraftKind = o.what === "message" || o.what === "letter" ? o.what : "mail", raw = S(o.to, 120);
  if (points.length < 3) return null;
  const to = what === "mail" ? (isMail(raw) ? raw : "") : what === "message" ? waPhone(raw) : "";
  return { what, to, name: S(o.name, 80) || (to ? "" : isMail(raw) ? "" : raw.slice(0, 80)), points };
}
const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
export function cleanEvent(o: Record<string, unknown>): EventWant | null {
  const title = S(o.title, 120), at = S(o.at, 20), m = Math.round(Number(o.minutes));
  if (title.length < 2) return null;
  return { title, at: AT.test(at) && !Number.isNaN(Date.parse(`${at}:00+05:30`)) ? at : "", minutes: m >= 5 && m <= 24 * 60 ? m : 60, place: S(o.place, 160), note: S(o.note, 400), guests: (Array.isArray(o.guests) ? o.guests : []).map((g) => S(g, 120)).filter(isMail).slice(0, 10) };
}

const enc = encodeURIComponent;
/** Longer than this a link is cut or refused by browsers and mail apps: then the words are copied and only the address goes along. */
export const LINK_MAX = 6000;
/** `whole` false: the words did not fit into the link, the screen copies them and says so. */
export type DraftLink = { href: string; whole: boolean };
export function gmailLink(d: Draft): DraftLink {
  const head = `https://mail.google.com/mail/?view=cm&fs=1${d.to ? `&to=${enc(d.to)}` : ""}&su=${enc(d.subject)}`, full = `${head}&body=${enc(d.body)}`;
  return full.length <= LINK_MAX ? { href: full, whole: true } : { href: head, whole: false };
}
export function mailtoLink(d: Draft): DraftLink {
  const head = `mailto:${enc(d.to).replace(/%40/g, "@")}?subject=${enc(d.subject)}`, full = `${head}&body=${enc(d.body.replace(/\r?\n/g, "\r\n"))}`;
  return full.length <= LINK_MAX ? { href: full, whole: true } : { href: head, whole: false };
}
export function waLink(d: Draft): DraftLink {
  const full = `https://wa.me/${d.to}?text=${enc(d.body)}`;
  return full.length <= LINK_MAX ? { href: full, whole: true } : { href: `https://wa.me/${d.to}`, whole: false };
}
/** Google Calendar's own "new event" page, filled in: the owner presses Save there. */
export function calendarLink(e: EventWant): string {
  const from = Date.parse(`${e.at}:00+05:30`), z = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${enc(e.title)}&dates=${z(from)}/${z(from + e.minutes * 60_000)}&ctz=Asia/Kolkata${e.note ? `&details=${enc(e.note)}` : ""}${e.place ? `&location=${enc(e.place)}` : ""}${e.guests.length ? `&add=${enc(e.guests.join(","))}` : ""}`;
}
/** The writer's answer, checked: plain words, no markup, a body or nothing. */
export function cleanDraft(raw: unknown, w: WriteWant): Draft | null {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const body = (typeof o.body === "string" ? o.body : "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(w.what === "message" ? /[#`]/g : /[*#`]/g, "").trim().slice(0, 4000);
  return body.length < 10 ? null : { what: w.what, to: w.to, subject: w.what === "message" ? "" : S(o.subject, 150), body };
}
