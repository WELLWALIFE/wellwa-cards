// Udhaar (credit) collection, the pure part (owner, 29 Dec 2026: ahead of Khatabook — "आज किससे लेना है", a reminder in the tone the
// shop picks, and a schedule per customer that stops by itself). What a customer owes comes from the open bills (lib/mobile-server.ts
// dueByCustomer); what the shop decided about that customer is a row of ms_udhaar (migration 0153). Dates are India days "YYYY-MM-DD".
// Tested in udhaar.test.mjs.
import type { DueBill } from "@/lib/mobile";

export type UdhaarTone = "soft" | "firm";
export type UdhaarPref = {
  id?: string; phone: string; name: string;
  /** the day of the month the shop collects from this customer (0 = none) */
  day: number; tone: UdhaarTone;
  /** automatic reminders: every `every_days` days, at most `max_n` for one lot of dues; `sent_n` of them went, the last at `last_at` */
  auto: boolean; every_days: number; max_n: number; sent_n: number; last_at: string | null;
  /** "will pay on", the customer's word */
  promise: string | null; note: string;
};
export const UDHAAR_COLS = "id,phone,name,day,tone,auto,every_days,max_n,sent_n,last_at,promise,note";
export const UDHAAR_TONES: { key: UdhaarTone; en: string; hi: string }[] = [
  { key: "soft", en: "Polite", hi: "नरमी से" }, { key: "firm", en: "Firm", hi: "सख़्ती से" },
];

const int = (v: unknown, min: number, max: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
/** +91XXXXXXXXXX from whatever was typed; "" when it is no Indian mobile. */
export function udhaarPhone(v: unknown): string {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : "";
}
/** What the shop may set about a customer (never the counters: those are the server's). Null without a mobile number. */
export function cleanPref(v: unknown, old?: UdhaarPref | null): UdhaarPref | null {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const phone = udhaarPhone(x.phone ?? old?.phone);
  if (!phone) return null;
  const o = old ?? { phone, name: "", day: 0, tone: "soft" as const, auto: false, every_days: 7, max_n: 3, sent_n: 0, last_at: null, promise: null, note: "" };
  return {
    ...(old?.id ? { id: old.id } : {}), phone, name: "name" in x ? txt(x.name, 80) : o.name,
    day: "day" in x ? int(x.day, 0, 28, 0) : o.day, tone: "tone" in x ? (x.tone === "firm" ? "firm" : "soft") : o.tone,
    auto: "auto" in x ? x.auto === true : o.auto, every_days: "every_days" in x ? int(x.every_days, 1, 30, 7) : o.every_days, max_n: "max_n" in x ? int(x.max_n, 1, 10, 3) : o.max_n,
    sent_n: o.sent_n, last_at: o.last_at,
    promise: "promise" in x ? (isDay(x.promise) ? x.promise : null) : o.promise, note: "note" in x ? txt(x.note, 200) : o.note,
  };
}

export type DueRow = { id: string; token: string; code: string; customer_name: string; customer_phone: string; balance_paise: number; created_at: string; reminded_at: string | null; due_date?: string | null };
export type Why = "promise" | "day" | "due" | "old";
export type DueCustomer = { phone: string; name: string; paise: number; bills: DueRow[]; oldest: string; days: number; remindedAt: string | null; pref: UdhaarPref | null; why: Why[] };
const istDay = (iso: string) => { const t = Date.parse(iso); return Number.isNaN(t) ? "" : new Date(t + 330 * 60_000).toISOString().slice(0, 10); };
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400_000);
export const OLD_DAYS = 30;

/** Every customer who owes, and why today is the day to ask: their promise is today or has passed; it is their collection day; a bill's
 *  due date is today or has passed; or the oldest bill is 30 days old and nobody was reminded this week. `today` first, by the most money;
 *  the rest under `later`. */
export function collectList(groups: Map<string, DueRow[]>, prefs: UdhaarPref[], today: string): { today: DueCustomer[]; later: DueCustomer[] } {
  const byPhone = new Map(prefs.map((p) => [p.phone, p]));
  const dom = Number(today.slice(8, 10));
  const all: DueCustomer[] = [];
  for (const [phone, bills] of groups) {
    const live = bills.filter((b) => b.balance_paise > 0);
    if (!live.length) continue;
    const pref = byPhone.get(phone) ?? null;
    const oldest = live.reduce((m, b) => (b.created_at < m ? b.created_at : m), live[0].created_at);
    const last = live.reduce<string | null>((m, b) => (b.reminded_at && (!m || b.reminded_at > m) ? b.reminded_at : m), null);
    const why: Why[] = [];
    if (pref?.promise && pref.promise <= today) why.push("promise");
    if (pref?.day && pref.day === dom) why.push("day");
    if (live.some((b) => b.due_date && b.due_date <= today)) why.push("due");
    const age = daysBetween(istDay(oldest), today);
    if (!why.length && age >= OLD_DAYS && (!last || daysBetween(istDay(last), today) >= 7)) why.push("old");
    all.push({ phone, name: pref?.name || live.find((b) => b.customer_name)?.customer_name || "", paise: live.reduce((a, b) => a + b.balance_paise, 0), bills: live, oldest, days: Math.max(0, age), remindedAt: last, pref, why });
  }
  all.sort((a, b) => b.paise - a.paise);
  return { today: all.filter((c) => c.why.length), later: all.filter((c) => !c.why.length) };
}

/** Does an automatic reminder go to this customer now? Only when the shop switched it on for them, fewer than `max_n` went for these
 *  dues, and `every_days` have passed since the last one (the first goes at once). */
export function autoDue(pref: UdhaarPref, now: number): boolean {
  if (!pref.auto || pref.sent_n >= pref.max_n) return false;
  if (!pref.last_at) return true;
  return now - Date.parse(pref.last_at) >= pref.every_days * 86400_000;
}

/** The firm reminder: how long it has been due, and a plain ask for today. (The polite one is remindMessage in lib/mobile.ts.) */
export function firmMessage(name: string, shop: string, bills: (DueBill & { created_at: string })[], days: number, upi: string, hi = true): string {
  const rs = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
  const total = bills.reduce((a, b) => a + Math.max(0, b.balance_paise), 0);
  const who = name.trim() ? (hi ? `${name.trim()} जी` : name.trim()) : "";
  const rows = bills.slice(0, 5).map((b) => `• ${b.code} — ${rs(b.balance_paise)}\n  ${b.link}`);
  if (bills.length > 5) rows.push(hi ? `…और ${bills.length - 5} बिल` : `…and ${bills.length - 5} more bills`);
  return (hi
    ? [`${who} 🙏`, `${shop} पर आपके ${rs(total)} ${days > 0 ? `${days} दिन से ` : ""}बाक़ी हैं। कृपया आज ही चुका दें।`, ...rows, upi ? `UPI: ${upi} — या बिल के लिंक पर online भरें` : "बिल के लिंक पर online भर सकते हैं", "भुगतान हो चुका हो तो बता दें, ताकि हिसाब ठीक कर लें।"]
    : [`${who} 🙏`, `${rs(total)} has been due at ${shop}${days > 0 ? ` for ${days} days` : ""}. Please clear it today.`, ...rows, upi ? `UPI: ${upi} — or pay online on the bill link` : "You can pay online on the bill link", "If it is already paid, please tell us so we can set the account right."]).filter(Boolean).join("\n");
}
/** The one line of the owner's push: "आज 4 ग्राहकों से ₹12,500 लेना है". */
export function collectPush(list: DueCustomer[], hi = true): { title: string; body: string } {
  const rs = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
  const total = list.reduce((a, c) => a + c.paise, 0);
  const names = list.slice(0, 3).map((c) => `${c.name || c.phone.slice(-10)} ${rs(c.paise)}`).join(", ");
  return hi
    ? { title: `💰 आज ${list.length} ग्राहक से ${rs(total)} लेना है`, body: `${names}${list.length > 3 ? ` …और ${list.length - 3}` : ""}. एक tap में WhatsApp याद दिलाएँ।` }
    : { title: `💰 Collect ${rs(total)} from ${list.length} customer${list.length > 1 ? "s" : ""} today`, body: `${names}${list.length > 3 ? ` …and ${list.length - 3} more` : ""}. One tap reminds them on WhatsApp.` };
}
