// AI Manager: the salary sheet and the weekly score (owner, 13 Dec 2026). Plain maths on rows, no server imports — used by the
// engine (WhatsApp report) and by the screen, and checked by scripts/test-ai-manager-calc.ts.
export type AttStatus = "present" | "half" | "leave" | "absent";
export type AttRow = { person_id: string; day: string; status: AttStatus; source?: string; ot_hours?: number; lat?: number | null; lng?: number | null; dist_m?: number | null };
export type PayRow = { id: string; person_id: string; month: string; kind: "advance" | "salary"; amount: number; day: string; note: string };
type TaskRow = { person_id: string | null; status: string; due_at: string | null; done_at: string | null; day?: string | null };
type CheckRow = { person_id: string; day: string; answered_at: string | null };

const IST = 5.5 * 3600_000;
const istDay = (iso: string) => new Date(new Date(iso).getTime() + IST).toISOString().slice(0, 10);
/** Every date of a month ("YYYY-MM"). */
export function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}
export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const prevMonth = (month: string) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); };
export const addDays = (day: string, n: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

/** A person's overtime rate for an hour: their own, else salary ÷ days in the month ÷ 8. */
export const otRate = (p: { salary: number; ot_rate?: number }, daysInMonth: number) => (Number(p.ot_rate) > 0 ? Number(p.ot_rate) : Math.round(((Number(p.salary) || 0) / Math.max(1, daysInMonth) / 8) * 100) / 100);
export type SalaryLine = { present: number; half: number; leave: number; absent: number; unmarked: number; cutDays: number; cut: number; earned: number; advance: number; paid: number; balance: number; otHours: number; otPay: number };
/** One person's month. Cut = absent days + half of each half day + leave beyond the paid leaves, at salary ÷ days in the month.
 *  A working day nobody marked is not cut (it is shown, for the owner to mark). */
export function salaryLine(p: { id: string; salary: number; week_off: number; ot_rate?: number }, month: string, att: AttRow[], pay: PayRow[], paidLeaves: number, today: string): SalaryLine {
  const days = monthDays(month), mine = att.filter((a) => a.person_id === p.id && a.day.startsWith(month));
  const n = (s: AttStatus) => mine.filter((a) => a.status === s).length;
  const present = n("present"), half = n("half"), leave = n("leave"), absent = n("absent");
  const unmarked = days.filter((d) => d <= today && weekdayOf(d) !== p.week_off && !mine.some((a) => a.day === d)).length;
  const cutDays = absent + half * 0.5 + Math.max(0, leave - Math.max(0, paidLeaves));
  const salary = Number(p.salary) || 0;
  const cut = Math.min(salary, Math.round((salary / days.length) * cutDays));
  const sum = (k: string) => pay.filter((x) => x.person_id === p.id && x.month === month && x.kind === k).reduce((a, x) => a + Number(x.amount), 0);
  // Overtime: the hours marked in the month, at the person's hourly rate (none set = a day's salary ÷ 8).
  const otHours = Math.round(mine.reduce((a, x) => a + (Number(x.ot_hours) || 0), 0) * 100) / 100;
  const otPay = Math.round(otHours * otRate({ salary, ot_rate: p.ot_rate }, days.length));
  const advance = sum("advance"), paid = sum("salary"), earned = salary - cut + otPay;
  return { present, half, leave, absent, unmarked, cutDays, cut, earned, advance, paid, balance: earned - advance - paid, otHours, otPay };
}

export type ScoreLine = { score: number | null; work: number | null; reply: number | null; attendance: number | null; done: number; bad: number };
/** A person's score out of 100 for the days from..to: work 50 (done; done late counts half; late, stuck and missed count against),
 *  answering the evening question 30, attendance 20. A part with nothing to judge is left out and the rest is scaled up. */
export function scoreLine(personId: string, tasks: TaskRow[], checkins: CheckRow[], att: AttRow[], from: string, to: string, now = Date.now()): ScoreLine {
  const inRange = (d: string | null | undefined) => !!d && d >= from && d <= to;
  let good = 0, bad = 0, done = 0;
  for (const t of tasks.filter((x) => x.person_id === personId)) {
    if (t.status === "done" && t.done_at && inRange(istDay(t.done_at))) { done += 1; good += t.due_at && new Date(t.done_at).getTime() > new Date(t.due_at).getTime() ? 0.5 : 1; if (t.due_at && new Date(t.done_at).getTime() > new Date(t.due_at).getTime()) bad += 0.5; }
    else if (t.status === "missed" && inRange(t.day)) bad += 1;
    else if (t.status === "stuck") bad += 1;
    else if (t.status === "open" && t.due_at && new Date(t.due_at).getTime() < now) bad += 1;
  }
  const work = good + bad > 0 ? good / (good + bad) : null;
  const asked = checkins.filter((c) => c.person_id === personId && inRange(c.day));
  const reply = asked.length ? asked.filter((c) => c.answered_at).length / asked.length : null;
  const marks = att.filter((a) => a.person_id === personId && inRange(a.day) && a.status !== "leave");
  const attendance = marks.length ? marks.reduce((s, a) => s + (a.status === "present" ? 1 : a.status === "half" ? 0.5 : 0), 0) / marks.length : null;
  const parts = ([[work, 50], [reply, 30], [attendance, 20]] as const).filter(([v]) => v !== null) as [number, number][];
  const weight = parts.reduce((s, [, w]) => s + w, 0);
  const pct = (v: number | null) => (v === null ? null : Math.round(v * 100));
  return { score: weight ? Math.round((parts.reduce((s, [v, w]) => s + v * w, 0) / weight) * 100) : null, work: pct(work), reply: pct(reply), attendance: pct(attendance), done, bad: Math.round(bad * 10) / 10 };
}

/* ---------------- each department's numbers against the target ---------------- */
export type NumRow = { metric_id: string; person_id: string; day: string; value: number };
export type MetricLine = { today: number; month: number; target: number; pct: number | null; behind: boolean };
/** A number's today and month-to-date for these people. Target = per person × people; "behind" = under 80% of where the month
 *  should be by today (target × day ÷ days in the month). */
export function metricLine(metric: { id: string; target: number }, numbers: NumRow[], personIds: string[], today: string): MetricLine {
  const month = today.slice(0, 7), mine = numbers.filter((n) => n.metric_id === metric.id && personIds.includes(n.person_id) && n.day.startsWith(month) && n.day <= today);
  const sum = (rows: NumRow[]) => Math.round(rows.reduce((a, n) => a + Number(n.value), 0) * 100) / 100;
  const total = sum(mine), target = (Number(metric.target) || 0) * personIds.length;
  const due = target * (Number(today.slice(8)) / monthDays(month).length);
  return { today: sum(mine.filter((n) => n.day === today)), month: total, target, pct: target > 0 ? Math.round((total / target) * 100) : null, behind: target > 0 && total < due * 0.8 };
}

/* ---------------- sales people in the CRM ---------------- */
export type CrmRow = { person_id: string; open: number; fresh: number; overdue: number; sales: number; sold: number };
const last10 = (v: string | null | undefined) => String(v ?? "").replace(/\D/g, "").slice(-10);
/** A team member who is also a CRM agent (same mobile number): their open leads, new ones not yet worked, follow-ups and tasks
 *  past their time, and this month's sales (rupees). */
export function crmRows(people: { id: string; phone: string }[], agents: { agent_user_id: string | null; phone: string | null }[],
  leads: { assigned_to: string | null; status: string; next_follow_up: string | null }[], tasks: { assigned_to: string | null }[],
  sales: { agent_id: string | null; amount_paise: number }[], now: number): CrmRow[] {
  const out: CrmRow[] = [];
  for (const p of people) {
    const a = agents.find((x) => x.agent_user_id && last10(x.phone).length === 10 && last10(x.phone) === last10(p.phone)); if (!a) continue;
    const mine = leads.filter((l) => l.assigned_to === a.agent_user_id), sold = sales.filter((s) => s.agent_id === a.agent_user_id);
    out.push({ person_id: p.id, open: mine.length, fresh: mine.filter((l) => l.status === "new").length,
      overdue: mine.filter((l) => l.next_follow_up && new Date(l.next_follow_up).getTime() < now).length + tasks.filter((t) => t.assigned_to === a.agent_user_id).length,
      sales: sold.length, sold: Math.round(sold.reduce((n, s) => n + (Number(s.amount_paise) || 0), 0) / 100) });
  }
  return out;
}

/* ---------------- accounts ---------------- */
export const OUT_CATS = ["Purchase", "Salary", "Rent", "Electricity", "Transport", "Marketing", "Repair", "Tax", "Other"] as const;
export const IN_CATS = ["Sale", "Collection", "Other"] as const;
export const CAT_HI: Record<string, string> = { Purchase: "माल की खरीद", Salary: "Salary", Rent: "किराया", Electricity: "बिजली", Transport: "भाड़ा / यात्रा", Marketing: "प्रचार", Repair: "मरम्मत", Tax: "Tax / GST", Other: "अन्य", Sale: "बिक्री", Collection: "वसूली", "": "बिना श्रेणी" };
/** Money of one kind by category, biggest first ("" = no category given). */
export function byCategory(rows: { kind: string; amount: number; category?: string }[], kind: "in" | "out"): { category: string; amount: number }[] {
  const m = new Map<string, number>();
  for (const r of rows) if (r.kind === kind) m.set(r.category ?? "", (m.get(r.category ?? "") ?? 0) + Number(r.amount));
  return [...m].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}
/** Open dues by party: what we owe them, what they owe us. Names differing only in case or spaces are one party. */
export function partyBalances(dues: { kind: string; party: string; amount: number }[]): { party: string; pay: number; receive: number }[] {
  const m = new Map<string, { party: string; pay: number; receive: number }>();
  for (const d of dues) {
    const key = d.party.trim().toLowerCase().replace(/\s+/g, " ");
    const x = m.get(key) ?? { party: d.party.trim(), pay: 0, receive: 0 };
    if (d.kind === "receive") x.receive += Number(d.amount); else x.pay += Number(d.amount);
    m.set(key, x);
  }
  return [...m.values()].sort((a, b) => b.pay + b.receive - (a.pay + a.receive));
}
/** One CSV cell / file (Excel opens it; the BOM keeps Hindi readable). */
export function toCsv(rows: (string | number)[][]): string {
  return "﻿" + rows.map((r) => r.map((c) => { const s = String(c ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\r\n");
}

/* ---------------- complaints, leave, party reminders, stock ---------------- */
/** Whole days a complaint has been open. */
export const daysOpen = (createdAt: string, now: number) => Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 86_400_000));
/** The working days of a leave (the person's weekly day off is not a leave day); at most 31 days are counted. */
export function leaveDays(from: string, to: string, weekOff: number): string[] {
  const out: string[] = [];
  for (let d = from, i = 0; d <= to && i < 31; d = addDays(d, 1), i += 1) if (weekdayOf(d) !== weekOff) out.push(d);
  return out;
}
/** A leave request is sane: real dates, from ≤ to, not in the past, not further than 90 days ahead. */
export function leaveOk(from: string, to: string, today: string): boolean {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  return re.test(from) && re.test(to) && !Number.isNaN(Date.parse(from)) && !Number.isNaN(Date.parse(to)) && from <= to && from >= today && from <= addDays(today, 90);
}
/** A party that owes us is reminded on the due day and then every third day, three times in all — only when the owner ticked it. */
export function partyReminderDue(d: { kind: string; remind?: boolean; phone?: string; due_on: string; party_nudges?: number; party_reminded_on?: string | null; paid_at?: string | null }, today: string): boolean {
  if (d.kind !== "receive" || !d.remind || !d.phone || d.paid_at || d.due_on > today || (d.party_nudges ?? 0) >= 3) return false;
  return !d.party_reminded_on || addDays(d.party_reminded_on, 3) <= today;
}
/** Stock after a movement (never below zero) and whether this movement took it to the low mark. */
export function stockAfter(item: { qty: number; low_at: number }, delta: number): { qty: number; nowLow: boolean } {
  const qty = Math.max(0, Math.round((Number(item.qty) + delta) * 100) / 100), low = Number(item.low_at) || 0;
  return { qty, nowLow: low > 0 && qty <= low && Number(item.qty) > low };
}

/* ---------------- language of the WhatsApp messages ---------------- */
/** Messages are written in Hindi; the others are translated when sent. `ai` is how the language is named to the translator. */
export const MGR_LANGS: { code: string; name: string; ai: string }[] = [
  { code: "hi", name: "हिंदी", ai: "" },
  { code: "hinglish", name: "Hinglish (Hindi in English letters)", ai: "Hinglish: the same simple spoken Hindi, written in English (Roman) letters, the way people type on WhatsApp" },
  { code: "en", name: "English", ai: "simple Indian English" },
  { code: "mr", name: "मराठी (Marathi)", ai: "Marathi, in Devanagari script" },
  { code: "gu", name: "ગુજરાતી (Gujarati)", ai: "Gujarati, in Gujarati script" },
  { code: "pa", name: "ਪੰਜਾਬੀ (Punjabi)", ai: "Punjabi, in Gurmukhi script" },
  { code: "bn", name: "বাংলা (Bengali)", ai: "Bengali, in Bengali script" },
  { code: "ta", name: "தமிழ் (Tamil)", ai: "Tamil, in Tamil script" },
  { code: "te", name: "తెలుగు (Telugu)", ai: "Telugu, in Telugu script" },
  { code: "kn", name: "ಕನ್ನಡ (Kannada)", ai: "Kannada, in Kannada script" },
  { code: "ml", name: "മലയാളം (Malayalam)", ai: "Malayalam, in Malayalam script" },
  { code: "or", name: "ଓଡ଼ିଆ (Odia)", ai: "Odia, in Odia script" },
];
export const mgrLang = (code: string | null | undefined) => MGR_LANGS.find((l) => l.code === code);
/** The language a person is written to: their own, else the business's, else Hindi. */
export const langFor = (person: string | null | undefined, business: string | null | undefined): string => mgrLang(person)?.code ?? mgrLang(business)?.code ?? "hi";
const numsOf = (s: string) => (s.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((x) => x.replace(/,/g, "")).sort();
/** A translation is used only when it kept every number of the original (amounts, dates, counts, phone numbers), no more and no
 *  fewer, kept the *bold* marks in pairs, and is not empty or wildly longer — otherwise the Hindi original goes out. */
export function translationOk(src: string, out: string): boolean {
  if (!out.trim() || out.length > src.length * 4 + 200) return false;
  const a = numsOf(src), b = numsOf(out);
  if (a.length !== b.length || a.some((x, i) => x !== b[i])) return false;
  return (out.match(/\*/g) ?? []).length % 2 === 0;
}

/* ---------------- attendance by location, and the owner's own work ---------------- */
/** "📍 28.6139,77.2090" (how the WhatsApp worker writes a shared location) → the point, or null. */
export function parseLoc(text: string): { lat: number; lng: number } | null {
  const m = /^📍\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/.exec(text.trim());
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0) ? { lat, lng } : null;
}
/** Metres between two points on the ground. */
export function distM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000, rad = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}
/** Further than this from the workplace and the owner is told. */
export const FAR_M = 300;
export const distText = (m: number) => (m < 1000 ? `${m} m` : `${Math.round(m / 100) / 10} km`);

export type SelfItem = { id: string; title: string; due_at: string | null; repeat: "" | "daily" | "weekly" | "monthly"; on_day: number | null; at_hour: number | null; done_at: string | null; done_day: string | null; reminded_at: string | null; reminded_day: string | null;
  /** The caring partner (migration 0132, src/lib/partner-calc.ts); every one is absent before it has run. kind: '' own work | medicine | food | water | sleep | …;
   *  times: "HH:MM" India time; days: 0 Sunday … 6, empty = every day; next_at: the next ring; rung_slot: "YYYY-MM-DD HH:MM" of a ring that still waits for an answer;
   *  sched: 0 not taken by the every-minute pass yet · 1 scheduled · 2 "in 10 minutes" was said; replied_at: the time of the last WhatsApp answer taken. */
  kind?: string; times?: string[]; days?: number[]; until_day?: string | null; paused?: boolean; next_at?: string | null; rung_at?: string | null; rung_slot?: string | null; nudged_at?: string | null; sched?: number; replied_at?: string | null };
/** The owner's own work that is on today's list: one-time work not done and due by today (or with no date); repeating work whose day it is and that is not done today. */
export function selfToday(x: SelfItem, day: string): boolean {
  if (!x.repeat) return !x.done_at && (!x.due_at || istDay(x.due_at) <= day);
  if (x.paused || (x.until_day && day > x.until_day)) return false;
  const on = (x.repeat === "daily" && (!x.days?.length || x.days.includes(weekdayOf(day)))) || (x.repeat === "weekly" && weekdayOf(day) === (x.on_day ?? 1)) || (x.repeat === "monthly" && Number(day.slice(8)) === (x.on_day ?? 1));
  return on && x.done_day !== day;
}
/** Time to remind the owner now: one-time work at its time (once); repeating work at its hour on its day (once that day). */
export function selfRemind(x: SelfItem, now: number, day: string, hour: number): boolean {
  if (!x.repeat) return !x.done_at && !!x.due_at && !x.reminded_at && now >= new Date(x.due_at).getTime();
  return selfToday(x, day) && x.at_hour != null && hour >= x.at_hour && x.reminded_day !== day;
}

/* ---------------- technicians by city ---------------- */
// One key for the usual spellings of a city, so "Gurgaon", "Gurugram" and "गुरुग्राम" are the same place.
const CITY_SAME: string[][] = [
  ["gurgaon", "gurugram", "गुड़गांव", "गुड़गाँव", "गुरुग्राम"], ["delhi", "new delhi", "दिल्ली", "नई दिल्ली"], ["bangalore", "bengaluru", "बेंगलुरु", "बैंगलोर"],
  ["mumbai", "bombay", "मुंबई"], ["kolkata", "calcutta", "कोलकाता"], ["chennai", "madras", "चेन्नई"], ["pune", "poona", "पुणे"],
  ["prayagraj", "allahabad", "प्रयागराज", "इलाहाबाद"], ["varanasi", "banaras", "benaras", "वाराणसी", "बनारस"], ["vadodara", "baroda", "वडोदरा"],
  ["jaipur", "जयपुर"], ["rewari", "रेवाड़ी"], ["rohtak", "रोहतक"], ["hisar", "hissar", "हिसार"], ["faridabad", "फरीदाबाद"], ["noida", "नोएडा"],
  ["ghaziabad", "गाज़ियाबाद", "गाजियाबाद"], ["lucknow", "लखनऊ"], ["kanpur", "कानपुर"], ["indore", "इंदौर"], ["bhopal", "भोपाल"], ["ahmedabad", "अहमदाबाद"],
  ["surat", "सूरत"], ["chandigarh", "चंडीगढ़"], ["ludhiana", "लुधियाना"], ["patna", "पटना"], ["nagpur", "नागपुर"], ["hyderabad", "हैदराबाद"], ["alwar", "अलवर"],
  ["mahendragarh", "महेंद्रगढ़"], ["narnaul", "नारनौल"], ["mysore", "mysuru"], ["trivandrum", "thiruvananthapuram"], ["cochin", "kochi"], ["visakhapatnam", "vizag"],
];
const plainCity = (v: string) => String(v ?? "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}]+/gu, " ").replace(/ (city|district|dist)$/, "").trim();
const CITY_KEY = new Map(CITY_SAME.flatMap((g) => g.map((x) => [plainCity(x), g[0]] as const)));
export const cityKey = (v: string): string => { const p = plainCity(v); return CITY_KEY.get(p) ?? p; };
/** "Jaipur, Ajmer / Kota" → ["Jaipur", "Ajmer", "Kota"], each city once. */
export function citiesOf(text: string | null | undefined): string[] {
  const seen = new Set<string>();
  return String(text ?? "").split(/[,;/\n|]+/).map((x) => x.replace(/\s+/g, " ").trim().slice(0, 40)).filter((x) => { const k = cityKey(x); if (!k || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 40);
}
/** The technician for a job in this city: someone active who covers it, the one with the fewest open jobs. "Vaishali Nagar, Jaipur" is Jaipur. */
export function pickTech<P extends { id: string; active: boolean; cities?: string }>(people: P[], city: string, tasks: { person_id: string | null; status: string; city?: string }[]): P | null {
  const want = new Set(citiesOf(city).map(cityKey));
  if (!want.size) return null;
  const load = (id: string) => tasks.filter((t) => t.person_id === id && !!t.city && (t.status === "open" || t.status === "stuck")).length;
  const fit = people.filter((p) => p.active && citiesOf(p.cities).some((c) => want.has(cityKey(c))));
  return fit.length ? fit.reduce((a, b) => (load(b.id) < load(a.id) ? b : a)) : null;
}
export type JobKind = "install" | "service" | "complaint";
export const jobKind = (v: unknown): JobKind => (v === "install" || v === "complaint" ? v : "service");
export const JOB_HI: Record<JobKind, string> = { install: "Installation", service: "Service", complaint: "शिकायत" };
export const JOB_EN: Record<JobKind, string> = { install: "Installation", service: "Service", complaint: "Complaint" };
/** Tomorrow 7 pm (India): a job with no time still gets one, so it is chased if nobody does it. */
export const jobDue = (now: number): string => { const day = new Date(now + 5.5 * 3_600_000 + 86_400_000).toISOString().slice(0, 10); return new Date(`${day}T19:00:00+05:30`).toISOString(); };
/** The same job already written down in the last day (staff messages of a day are read together, so one job is seen again). */
export function sameJob(tasks: { kind?: string; city?: string; customer?: string; customer_phone?: string; title: string; created_at: string }[], j: { kind: string; city: string; customer: string; customer_phone: string; title: string }, now: number): boolean {
  return tasks.some((t) => !!t.city && t.kind === j.kind && cityKey(t.city) === cityKey(j.city) && now - new Date(t.created_at).getTime() < 86_400_000
    && (j.customer_phone ? t.customer_phone === j.customer_phone : j.customer ? (t.customer ?? "").trim().toLowerCase() === j.customer.trim().toLowerCase() : t.title === j.title));
}

/** The greeting of the first message of the day: it can go at noon too (switched on or added late). */
export const greetHi = (hour: number) => (hour < 12 ? "🌅 सुप्रभात" : "🙏 नमस्ते");

/** One person's repeating work of a day, without saying the same thing twice. Two departments of one person can ask the same:
 *  the same words go once (the one that needs a photo stays). A ready-made title (std) also gives way to a fuller one of a
 *  department of the same kind ("आज की service calls: कितनी पूरी, कितनी बाकी" ← "आज की service: … कितना पैसा लिया").
 *  Two titles the owner typed are only compared word for word: "Showroom A" and "Showroom B" are two jobs. */
export type DayDuty = { id: string; title: string; kind: string; std: boolean; photo: boolean };
export function dropRepeats<T extends DayDuty>(rows: T[]): T[] {
  const words = (t: string) => [...new Set(t.toLowerCase().split(/[\s:;,.।!?/—–-]+/).filter(Boolean))];
  const key = (t: string) => words(t).sort().join(" ");
  const once: T[] = [];
  for (const r of rows) {
    const at = once.findIndex((x) => key(x.title) === key(r.title));
    if (at < 0) once.push(r); else if (r.photo && !once[at].photo) once[at] = r;
  }
  return once.filter((r) => {
    if (!r.std || r.photo) return true;
    const mine = words(r.title);
    return mine.length < 5 || !once.some((x) => x !== r && !x.std && x.kind === r.kind && mine.filter((w) => words(x.title).includes(w)).length / mine.length >= 0.8);
  });
}
