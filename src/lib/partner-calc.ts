// AI Manager, the caring partner (owner, 26 Dec 2026: "ऐसा दोस्त चाहिए था"; docs/LAUNCH-PLAN.md B1–B4, B9): the owner's own reminders
// (medicine, food, water, sleep, their own work) ring at the exact minute, are followed through ("done / in 10 minutes / not today")
// and leave a small record of the week. Plain rules on rows: no server imports, no AI. Used by the every-minute pass
// (src/lib/partner-server.ts), the API (/api/manager/partner) and the screen (components/poster/manager-partner.tsx).
// Every clock time here is India time; the server's own clock is UTC.
import { addDays, weekdayOf, type SelfItem } from "@/lib/ai-manager-calc";
import type { Speak } from "@/lib/gm-calc";
import { nearYear } from "@/lib/near-year";

const IST = 5.5 * 3600_000;
export const SNOOZE_MIN = 10, NUDGE_MIN = 15, MISSED_MIN = 90, LATE_MIN = 30, MAX_TIMES = 8;

/* ---------------- what kind of reminder ---------------- */
export type Kind = "" | "medicine" | "food" | "water" | "sleep" | "exercise" | "study" | "meeting" | "call" | "payment" | "other";
export type KindDef = { key: Kind; emoji: string; en: string; hi: string; /** the usual times, offered on the screen */ times: string[]; /** the ring's first line */ ringEn: string; ringHi: string };
export const KINDS: KindDef[] = [
  { key: "medicine", emoji: "💊", en: "Medicine", hi: "दवा", times: ["09:00", "21:00"], ringEn: "Time for your medicine", ringHi: "दवा का समय" },
  { key: "food", emoji: "🍽️", en: "Food", hi: "खाना", times: ["09:00", "13:30", "20:30"], ringEn: "Time to eat", ringHi: "खाने का समय" },
  { key: "water", emoji: "💧", en: "Water", hi: "पानी", times: ["10:00", "12:00", "14:00", "16:00", "18:00"], ringEn: "Drink some water", ringHi: "पानी पी लीजिए" },
  { key: "sleep", emoji: "😴", en: "Sleep", hi: "नींद", times: ["22:30"], ringEn: "Time to sleep", ringHi: "सोने का समय" },
  { key: "exercise", emoji: "🏃", en: "Exercise", hi: "कसरत", times: ["06:30"], ringEn: "Time to exercise", ringHi: "कसरत का समय" },
  { key: "study", emoji: "📚", en: "Study", hi: "पढ़ाई", times: [], ringEn: "Time to study", ringHi: "पढ़ाई का समय" },
  { key: "meeting", emoji: "🤝", en: "Meeting", hi: "Meeting", times: [], ringEn: "Your meeting", ringHi: "Meeting का समय" },
  { key: "call", emoji: "📞", en: "Call", hi: "Call", times: [], ringEn: "A call to make", ringHi: "Call करनी है" },
  { key: "payment", emoji: "💰", en: "Payment", hi: "Payment", times: [], ringEn: "A payment to make", ringHi: "Payment करना है" },
  { key: "other", emoji: "⏰", en: "Something else", hi: "कुछ और", times: [], ringEn: "Reminder", ringHi: "याद" },
];
const OWN: KindDef = { key: "", emoji: "📝", en: "My work", hi: "मेरा काम", times: [], ringEn: "Reminder", ringHi: "याद" };
export const kindOf = (k: string | null | undefined): KindDef => KINDS.find((x) => x.key === k) ?? OWN;
export const cleanKind = (v: unknown): Kind => (KINDS.find((x) => x.key === v)?.key ?? "");

/* ---------------- times and days ---------------- */
/** "9", "9:5", "09:05", "9.30", 9 → "09:05"; anything else → "". */
export function cleanTime(v: unknown): string {
  const m = /^\s*(\d{1,2})(?:\s*[:.]\s*(\d{1,2}))?\s*$/.exec(typeof v === "number" ? String(v) : typeof v === "string" ? v : "");
  if (!m) return "";
  const h = Number(m[1]), mi = Number(m[2] ?? 0);
  return h <= 23 && mi <= 59 ? `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}` : "";
}
/** Clock times as "HH:MM", sorted, each once, at most 8. */
export const cleanTimes = (v: unknown): string[] => [...new Set((Array.isArray(v) ? v : []).map(cleanTime).filter(Boolean))].sort().slice(0, MAX_TIMES);
/** Weekdays 0 Sunday … 6 Saturday, sorted, each once; all seven = every day = []. */
export function cleanDays(v: unknown): number[] {
  const d = [...new Set((Array.isArray(v) ? v : []).filter((x) => (typeof x === "number" || (typeof x === "string" && x.trim() !== "")) && Number.isInteger(Number(x)) && Number(x) >= 0 && Number(x) <= 6).map(Number))].sort((a, b) => a - b);
  return d.length === 7 ? [] : d;
}
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
/** India date and "HH:MM" of a moment. */
export const istDayOf = (ms: number) => new Date(ms + IST).toISOString().slice(0, 10);
export const istTimeOf = (ms: number) => new Date(ms + IST).toISOString().slice(11, 16);
export const istHourOf = (ms: number) => new Date(ms + IST).getUTCHours();
/** The moment of an India date and clock time. */
export const istMs = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+05:30`);
/** One ring's name: "YYYY-MM-DD HH:MM" (India). */
export const slotOf = (ms: number) => `${istDayOf(ms)} ${istTimeOf(ms)}`;
export const slotParts = (slot: string | null | undefined): { day: string; hm: string } | null => { const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/.exec(slot ?? ""); return m ? { day: m[1], hm: m[2] } : null; };

/** The clock times of repeating work: its own, else the old single hour. */
export const timesOf = (x: SelfItem): string[] => (x.times?.length ? [...x.times].sort() : x.at_hour != null && x.at_hour >= 0 && x.at_hour <= 23 ? [`${String(x.at_hour).padStart(2, "0")}:00`] : []);
/** Is repeating work on that India day (its weekdays, its day of the week or of the month, not after its last day)? */
export function onDay(x: SelfItem, day: string): boolean {
  if (!x.repeat || (x.until_day && day > x.until_day)) return false;
  if (x.repeat === "daily") return !x.days?.length || x.days.includes(weekdayOf(day));
  return x.repeat === "weekly" ? weekdayOf(day) === (x.on_day ?? 1) : Number(day.slice(8)) === (x.on_day ?? 1);
}
/** The next ring after that moment, or null when none is to come. One-time work: its time, once. Repeating work: each of its clock
 *  times on each of its days, never after its last day. Paused work never rings. */
export function nextRing(x: SelfItem, afterMs: number): number | null {
  if (x.paused) return null;
  if (!x.repeat) { const due = x.due_at ? Date.parse(x.due_at) : NaN; return !x.done_at && Number.isFinite(due) && due > afterMs ? due : null; }
  const times = timesOf(x);
  if (!times.length) return null;
  let day = istDayOf(afterMs);
  for (let i = 0; i < 63; i += 1, day = addDays(day, 1)) {      // a month's day comes within 31 days; two months is the far wall
    if (x.until_day && day > x.until_day) return null;
    if (!onDay(x, day)) continue;
    for (const hm of times) { const at = istMs(day, hm); if (at > afterMs) return at; }
  }
  return null;
}
/** A row the every-minute pass meets for the first time (written before migration 0132, or by the old paths): one-time work that
 *  was already reminded or is done never rings again; one that was never reminded rings at its time (late ones are sorted out by the pass). */
export function adoptRing(x: SelfItem, nowMs: number): number | null {
  if (x.repeat) return nextRing(x, nowMs);
  const due = x.due_at ? Date.parse(x.due_at) : NaN;
  return x.paused || x.done_at || x.reminded_at || !Number.isFinite(due) ? null : due;
}

/* ---------------- the words ---------------- */
/** "09:00" → "सुबह 9:00" / "9:00 AM" */
export function sayTime(hm: string, en = false): string {
  const h = Number(hm.slice(0, 2)), t = `${((h + 11) % 12) + 1}:${hm.slice(3, 5)}`;
  return en ? `${t} ${h < 12 ? "AM" : "PM"}` : `${h < 4 ? "रात" : h < 12 ? "सुबह" : h < 16 ? "दोपहर" : h < 20 ? "शाम" : "रात"} ${t}`;
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** The title only when it says more than the kind's own name ("दवा" under "दवा का समय" says nothing). */
const extra = (x: { title: string; kind?: string }) => { const k = kindOf(x.kind); return !x.title.trim() || same(x.title, k.hi) || same(x.title, k.en) ? "" : x.title.trim(); };
const sign = (name: string) => `— ${name || "AI Manager"}`;
export const RING_FOOT = "1 हो गया · 2 दस मिनट बाद · 3 आज नहीं";
/** The ring's two lines for the screen and the phone notification. */
export function ringParts(x: { title: string; kind?: string }, hm: string, en = false): { title: string; body: string } {
  const k = kindOf(x.kind), more = extra(x), own = !x.kind || x.kind === "other";
  const head = own && more ? more : en ? k.ringEn : k.ringHi;
  return { title: `${k.emoji} ${head}${hm ? ` · ${sayTime(hm, en)}` : ""}`.slice(0, 80), body: (own || !more ? (en ? "Tap when it is done." : "हो जाए तो यहाँ दबा दें।") : more).slice(0, 160) };
}
/** The ring on WhatsApp: warm, short, and ends with the three answers. */
export function ringText(x: { title: string; kind?: string }, name: string, hm = ""): string {
  const k = kindOf(x.kind), more = extra(x), own = !x.kind || x.kind === "other";
  return [`${k.emoji} *${own && more ? more : k.ringHi}*${hm ? ` · ${sayTime(hm)}` : ""}`, !own && more ? more : "", "", RING_FOOT, sign(name)].filter((l, i) => l || i === 2).join("\n");
}
/** One gentle nudge when a ring got no answer. */
export function nudgeText(x: { title: string; kind?: string }, name: string): string {
  const k = kindOf(x.kind), what = extra(x) || k.hi;
  return `${k.emoji} *${what}*: हो गया क्या? बस एक बार और पूछ रहा हूँ 🙂\n\n${RING_FOOT}\n${sign(name)}`;
}
export function nudgeParts(x: { title: string; kind?: string }, en = false): { title: string; body: string } {
  const k = kindOf(x.kind), what = extra(x) || (en ? k.en : k.hi);
  return { title: `${k.emoji} ${what}`.slice(0, 80), body: en ? "Is it done? Tap to tell me." : "हो गया क्या? दबाकर बता दें।" };
}
export type RingAnswer = "done" | "later" | "skip";
/** One warm line back after the answer. */
export function answerLine(what: RingAnswer, x: { title: string; kind?: string; repeat?: string }, en = false): string {
  const k = kindOf(x.kind);
  if (what === "later") return en ? `Fine, I will remind you again in ${SNOOZE_MIN} minutes.` : `ठीक है, ${SNOOZE_MIN} मिनट बाद फिर याद दिलाता हूँ ⏰`;
  if (what === "skip") return en ? (x.repeat ? "All right, not today. I will remind you next time." : "All right, left for today.") : x.repeat ? "ठीक है, आज नहीं। अगली बार फिर याद दिलाऊँगा 🙏" : "ठीक है, आज छोड़ दिया 🙏";
  if (en) return "Well done 👏 I have noted it.";
  return x.kind === "medicine" ? "शाबाश, दवा समय पर 👏 लिख लिया।" : x.kind === "water" ? "बहुत बढ़िया 💧 लिख लिया।" : x.kind === "sleep" ? "शुभ रात्रि 🌙 अच्छे से सोइए।" : `बहुत बढ़िया ${k.key ? k.emoji : "👏"} लिख लिया।`;
}

/** A SHORT WhatsApp message that answers a ring: "1", "हो गया", "le li" → done · "2", "10 min", "बाद में" → later · "3", "आज नहीं",
 *  "chhodo" → skip. A longer sentence is never read as an answer (null): it goes to the AI Manager as before. */
const SAID: Record<RingAnswer, string[]> = {
  done: ["1", "done", "ho gaya", "ho gya", "hogaya", "ho gayi", "ho gai", "हो गया", "हो गई", "हो गयी", "le li", "le liya", "ले ली", "ले लिया", "kar liya", "kar li", "kar diya", "कर लिया", "कर ली", "कर दिया", "kha liya", "kha li", "खा लिया", "खा ली", "pi liya", "pi li", "पी लिया", "पी ली", "haan", "han", "haa", "हाँ", "हां", "yes"],
  later: ["2", "later", "10 min", "10 mins", "10 minute", "10 minutes", "10 min baad", "10 minute baad", "das minute", "das minute baad", "10 मिनट", "10 मिनट बाद", "दस मिनट", "दस मिनट बाद", "baad me", "baad mein", "baad mai", "बाद में", "बाद मे", "thodi der", "thodi der me", "thodi der mein", "thodi der baad", "थोड़ी देर", "थोड़ी देर में", "थोड़ी देर बाद", "abhi nahi", "abhi nahin", "अभी नहीं", "ruko", "रुको"],
  skip: ["3", "skip", "nahi", "nahin", "nhi", "नहीं", "नही", "no", "aaj nahi", "aaj nahin", "aaj nhi", "आज नहीं", "आज नही", "chhodo", "chodo", "chhod do", "chod do", "छोड़ो", "छोड़ दो", "rehne do", "rahne do", "रहने दो"],
};
const norm = (s: string) => s.toLowerCase().replace(/^🎤\s*/u, "").replace(/[.!?,;:।|*_~"'`()\-–—…]+/g, " ").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, " ").replace(/\s+/g, " ").trim();
const SAID_MAP = new Map<string, RingAnswer>((Object.keys(SAID) as RingAnswer[]).flatMap((k) => SAID[k].map((w) => [norm(w), k] as [string, RingAnswer])));
export function readRingReply(text: string): RingAnswer | null {
  let t = norm(String(text ?? ""));
  if (!t || t.length > 28 || t.split(" ").length > 5) return null;
  // A polite word around the answer changes nothing: "ji haan", "ho gaya ji", "हो गया है".
  t = t.replace(/^(ji|जी|ok|ओके)\s+(?=\S)/u, "").replace(/\s+(ji|जी|hai|है|sir|bhai|भाई)$/u, "").trim();
  return SAID_MAP.get(t) ?? null;
}

/* ---------------- how much it speaks ---------------- */
export type Say = "ring" | "nudge" | "word" | "midday";
/** off: nothing at all · less: only the reminders the owner set · normal: also one nudge, one morning and one evening word · more: also a mid-day word. */
export const speakAllows = (speak: Speak | string | null | undefined, what: Say): boolean =>
  speak === "more" ? true : speak === "normal" ? what !== "midday" : speak === "off" ? false : what === "ring";
/** The hour (India) of the evening word: 21:00, or one hour before the quiet hours begin, whichever is earlier. */
export const eveningHour = (quietFrom: number) => (quietFrom >= 18 && quietFrom <= 21 ? quietFrom - 1 : 21);
export const MIDDAY_HOUR = 14;

/* ---------------- today, and the week ---------------- */
export type LogRow = { self_id: string; day: string; slot: string; status: "done" | "skip" | "missed" };
export type SlotState = "done" | "skip" | "missed" | "ringing" | "waiting";
export type TodaySlot = { id: string; title: string; kind: string; /** "HH:MM", or "" for work with no clock time */ hm: string; state: SlotState; repeat: string };
/** Everything of one India day in time order, each with what became of it. Work with no clock time comes last. */
export function todaySlots(items: SelfItem[], logs: LogRow[], day: string): TodaySlot[] {
  const out: TodaySlot[] = [], said = new Map(logs.filter((l) => l.day === day).map((l) => [`${l.self_id} ${l.slot}`, l.status] as const));
  const open = (x: SelfItem, hm: string): SlotState => said.get(`${x.id} ${hm}`) ?? (x.rung_slot === `${day} ${hm}` ? "ringing" : "waiting");
  for (const x of items) {
    const row = (hm: string, state: SlotState) => out.push({ id: x.id, title: x.title, kind: x.kind ?? "", hm, state, repeat: x.repeat });
    if (!x.repeat) {
      const dueDay = x.due_at ? istDayOf(Date.parse(x.due_at)) : "", hm = dueDay === day ? istTimeOf(Date.parse(x.due_at!)) : "";
      const doneDay = x.done_at ? istDayOf(Date.parse(x.done_at)) : "";
      if (doneDay === day) row(hm, "done");
      else if (!x.done_at && !x.paused && (!dueDay || dueDay <= day)) row(hm, hm ? open(x, hm) : said.get(`${x.id} `) ?? (x.rung_slot ? "ringing" : "waiting"));
      continue;
    }
    if (x.paused || !onDay(x, day)) continue;
    const times = timesOf(x);
    if (!times.length) row("", said.get(`${x.id} `) ?? (x.done_day === day ? "done" : "waiting"));
    for (const hm of times) row(hm, open(x, hm));
  }
  return out.sort((a, b) => (a.hm || "99:99").localeCompare(b.hm || "99:99"));
}
export type DayMark = "done" | "part" | "skip" | "missed" | "none" | "off";
/** Seven small marks per reminder, the oldest day first and `day` last: done (every ring of the day), part (some), skip, missed,
 *  none (nothing said yet), off (not its day). Work that is done and over is left out. */
export function weekRecord(logs: LogRow[], items: SelfItem[], day: string): { id: string; title: string; kind: string; marks: { day: string; mark: DayMark }[] }[] {
  const days = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6));
  return items.filter((x) => x.repeat && !x.paused).map((x) => ({ id: x.id, title: x.title, kind: x.kind ?? "", marks: days.map((d) => {
    const mine = logs.filter((l) => l.self_id === x.id && l.day === d), n = Math.max(1, timesOf(x).length), done = mine.filter((l) => l.status === "done").length;
    const mark: DayMark = done >= n ? "done" : done ? "part" : mine.some((l) => l.status === "missed") ? "missed" : mine.some((l) => l.status === "skip") ? "skip" : onDay(x, d) && (!x.until_day || d <= x.until_day) ? "none" : "off";
    return { day: d, mark };
  }) }));
}

/** One morning word: what it will remind of today. "" when there is nothing today. */
export function morningWord(name: string, slots: TodaySlot[]): string {
  if (!slots.length) return "";
  const lines = slots.slice(0, 20).map((s) => `${kindOf(s.kind).emoji} ${s.hm ? `${sayTime(s.hm)} · ` : ""}${s.title}`);
  return [`🌅 *सुप्रभात!* आज मैं आपको ये याद दिलाऊँगा:`, ...lines, slots.length > 20 ? `… और ${slots.length - 20}` : "", "", "अपना ध्यान रखिएगा 🙏", sign(name)].filter((l, i, a) => l || i === a.length - 3).join("\n");
}
/** One mid-day word (only with "more"). "" when nothing is on today. */
export function middayWord(name: string, slots: TodaySlot[]): string {
  if (!slots.length) return "";
  const done = slots.filter((s) => s.state === "done").length, left = slots.filter((s) => s.state === "waiting" || s.state === "ringing").length;
  return `☀️ आधा दिन निकल गया: ${done} हो गए, ${left} बाकी।${left ? "" : " आज सब समय पर 👏"}\nबीच-बीच में पानी पीते रहिए 💧\n${sign(name)}`;
}
/** One evening word: done, left, missed, and tomorrow's first reminder. "" when nothing was on today and nothing comes tomorrow. */
export function eveningWord(name: string, slots: TodaySlot[], first: { title: string; kind: string; hm: string } | null): string {
  if (!slots.length && !first) return "";
  const group = (st: SlotState[]) => { const m = new Map<string, number>(); for (const s of slots.filter((x) => st.includes(x.state))) m.set(s.title, (m.get(s.title) ?? 0) + 1); return [...m].map(([t, n]) => (n > 1 ? `${t} (${n})` : t)).slice(0, 8).join(", "); };
  const done = group(["done"]), skip = group(["skip"]), missed = group(["missed"]), left = group(["waiting", "ringing"]);
  const all = slots.length > 0 && !skip && !missed && !left;
  return ["🌙 *आज का दिन*", all ? `✅ आज सब पूरा किया: ${done}। शाबाश 👏` : done ? `✅ हो गया: ${done}` : "", skip ? `➖ आज नहीं: ${skip}` : "", missed ? `⏳ रह गया: ${missed}` : "", left ? `🕘 अभी बाकी: ${left}` : "",
    first ? `कल सबसे पहले: ${kindOf(first.kind).emoji} ${first.hm ? `${sayTime(first.hm)} · ` : ""}${first.title}` : "", "", "अब आराम कीजिए। शुभ रात्रि 🙏", sign(name)].filter((l, i, a) => l || i === a.length - 3).join("\n");
}
/** Tomorrow's first reminder with a clock time, for the evening word. */
export function firstOf(items: SelfItem[], day: string): { title: string; kind: string; hm: string } | null {
  const s = todaySlots(items.map((x) => ({ ...x, rung_slot: null })), [], day).find((x) => x.hm && x.state === "waiting");
  return s ? { title: s.title, kind: s.kind, hm: s.hm } : null;
}

/* ---------------- a reminder as it was said or typed ---------------- */
export type SelfInput = { title?: unknown; /** one time: "YYYY-MM-DDTHH:mm" (India) or a full ISO moment */ due?: unknown; repeat?: unknown; times?: unknown; days?: unknown; until?: unknown; kind?: unknown; on_day?: unknown };
export type SelfRow = { title: string; due_at: string | null; repeat: "" | "daily" | "weekly" | "monthly"; on_day: number | null; at_hour: number | null; kind?: Kind; times?: string[]; days?: number[]; until_day?: string | null };
const DAY_HI = ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"];
/** The row to save from what the AI understood, the Tell box planned or the screen sent, and one line that says it back in Hindi.
 *  `partner` false (before migration 0132): only the old columns, with the first time's hour in at_hour, so the old reminder loop
 *  still rings at that hour. A weekday list makes it daily on those days; one-time work with only a clock time rings at its next coming. */
export function selfFields(c: SelfInput, nowMs: number, partner: boolean): { row: SelfRow; said: string; partner: boolean } {
  const today = istDayOf(nowMs), title = String(c.title ?? "").trim().slice(0, 200), kind = cleanKind(c.kind);
  let times = cleanTimes(c.times), days = cleanDays(c.days);
  let repeat: SelfRow["repeat"] = c.repeat === "daily" || c.repeat === "weekly" || c.repeat === "monthly" ? c.repeat : "";
  if (!repeat && days.length) repeat = "daily";
  const until = repeat && isDay(c.until) && c.until >= today ? c.until : null;
  let due: string | null = null, on_day: number | null = null;
  if (!repeat) {
    const raw = typeof c.due === "string" ? nearYear(c.due.trim()) : "", at = raw ? Date.parse(/(z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw.length === 16 ? `${raw}:00` : raw}+05:30`) : NaN;
    if (Number.isFinite(at)) due = new Date(at).toISOString();
    else if (times.length) { const t = istMs(today, times[0]); due = new Date(t > nowMs ? t : istMs(addDays(today, 1), times[0])).toISOString(); }
    times = []; days = [];
  } else if (repeat === "weekly") {
    // Several weekdays are "daily on those days"; one weekday stays weekly, as the old rows are.
    const n = Number(c.on_day);
    if (days.length > 1) repeat = "daily"; else { on_day = days.length === 1 ? days[0] : c.on_day != null && c.on_day !== "" && Number.isInteger(n) && n >= 0 && n <= 6 ? n : weekdayOf(today); days = []; }
  } else if (repeat === "monthly") { const n = Number(c.on_day); on_day = Number.isInteger(n) && n >= 1 && n <= 28 ? n : Math.min(28, Number(today.slice(8))); days = []; }
  const row: SelfRow = { title, due_at: due, repeat, on_day, at_hour: repeat && times.length ? Number(times[0].slice(0, 2)) : null, ...(partner ? { kind, times, days, until_day: until } : {}) };
  const shown = partner ? times : times.slice(0, 1).map((t) => `${t.slice(0, 2)}:00`);
  const when = !repeat ? (due ? `${dayHi(istDayOf(Date.parse(due)), today)} ${sayTime(istTimeOf(Date.parse(due)))} पर याद दिलाऊँगा` : "आपके काम की सूची में")
    : `${repeat === "daily" ? (days.length && partner ? `हर ${days.map((d) => DAY_HI[d]).join(", ")}` : "रोज़") : repeat === "weekly" ? `हर ${DAY_HI[on_day ?? 1]}वार` : `हर महीने ${on_day} तारीख़`}${shown.length ? ` · ${shown.map((t) => sayTime(t)).join(", ")}` : " · सुबह की सूची में"}${until && partner ? ` · ${until} तक` : ""}`;
  return { row, said: `${kindOf(kind).emoji} लिख लिया: ${title.slice(0, 80)} (${when})`, partner };
}
const dayHi = (day: string, today: string) => (day === today ? "आज" : day === addDays(today, 1) ? "कल" : `${Number(day.slice(8))}/${Number(day.slice(5, 7))} को`);
