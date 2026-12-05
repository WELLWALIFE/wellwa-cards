// Website modules C — Batches / timetable (coaching, gym, yoga; docs/website-framework.md "Modules C — Batches"). The OWNER types
// each batch in the editor (Settings → Website modules → Batches, components/poster/mod-batches-sheet.tsx): name, days, time, seats
// left (optional) and fee. Stored as `card.site.modules.batches` through the same whitelisted save as the other modules
// (lib/site-modules.ts cleanModules → cleanBatches here) and drawn on the Premium website (components/site-adv/mod-batches.tsx).
// Nothing is counted or made up: seats are shown only when the owner typed a number, times exactly as typed. Pure module.

export const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type DayKey = (typeof DAY_KEYS)[number];
export type Batch = {
  name: string;
  /** Week days, Monday first, each once. None = the owner did not say (drawn under "Days on request"). */
  days: DayKey[];
  /** As the owner typed it ("6:00 – 7:00 am", "शाम 5 बजे"); "" = not given. */
  time: string;
  /** Seats left as the OWNER typed it, 0–999 (0 = full). Absent = not shown. Never counted by us. */
  seats?: number;
  /** As typed ("₹1,500 / month"). */
  fee?: string;
};
export type BatchesModule = { on: boolean; rows: Batch[] };

export const BATCHES_MAX = 20;

const DAY_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_HI = ["सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि", "रवि"];
const DAY_EN_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY_HI_LONG = ["सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार", "रविवार"];
/** The short name of a day in the page's language. */
export const dayName = (d: DayKey, hi: boolean, long = false): string => {
  const i = DAY_KEYS.indexOf(d);
  return (long ? (hi ? DAY_HI_LONG : DAY_EN_LONG) : hi ? DAY_HI : DAY_EN)[i] ?? d;
};

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const DEV_DIGITS = /[०-९]/g;
const ascii = (s: string) => s.replace(DEV_DIGITS, (c) => String(c.charCodeAt(0) - 0x0966));

// Longest spelling first, so "sunday" is not read as "sun" + "day", "शनिवार" not as "शनि" + "वार".
const DAY_WORDS: [string, number][] = [
  ["monday", 0], ["mon", 0], ["tuesday", 1], ["tues", 1], ["tue", 1], ["wednesday", 2], ["wed", 2], ["thursday", 3], ["thurs", 3],
  ["thur", 3], ["thu", 3], ["friday", 4], ["fri", 4], ["saturday", 5], ["sat", 5], ["sunday", 6], ["sun", 6],
  ["सोमवार", 0], ["सोम", 0], ["मंगलवार", 1], ["मंगल", 1], ["बुधवार", 2], ["बुध", 2], ["बृहस्पतिवार", 3], ["गुरुवार", 3], ["वीरवार", 3],
  ["गुरु", 3], ["शुक्रवार", 4], ["शुक्र", 4], ["शनिवार", 5], ["शनि", 5], ["रविवार", 6], ["इतवार", 6], ["रवि", 6],
];
const DAY_RE = new RegExp(`(?<![a-z])(${DAY_WORDS.map(([w]) => w).join("|")})(?![a-z])`, "g");
const dayIndex = (w: string) => DAY_WORDS.find(([k]) => k === w)?.[1] ?? -1;
const ALL_RE = /(daily|every ?day|all days|all week|7 days|seven days|रोज़|रोज|रोजाना|रोज़ाना|हर दिन|हररोज़|सातों दिन|प्रतिदिन)/;
const WEEKDAY_RE = /(weekdays|week days|सोमवार से शुक्रवार तक)/;
const WEEKEND_RE = /(weekends?|सप्ताहांत|वीकेंड)/;
const RANGE_RE = /^\s*(-|–|—|to|till|until|से|तक)\s*(?:-|–|—)?\s*$/;

/** The week days in what the owner sent: a list of day keys / words, or free text ("Mon–Sat", "Mon, Wed, Fri", "सोम-शनि",
 *  "रोज़", "weekends"). A range runs forward and may wrap (Sat–Mon). Monday first, each once; nothing readable = []. */
export function cleanDays(input: unknown): DayKey[] {
  const parts = Array.isArray(input) ? input.slice(0, 14) : [input];
  const on = new Set<number>();
  for (const p of parts) {
    if (typeof p !== "string") continue;
    const s = p.toLowerCase().slice(0, 120);
    if (ALL_RE.test(s)) { for (let i = 0; i < 7; i++) on.add(i); continue; }
    if (WEEKDAY_RE.test(s)) for (let i = 0; i < 5; i++) on.add(i);
    if (WEEKEND_RE.test(s)) { on.add(5); on.add(6); }
    const hits = [...s.matchAll(DAY_RE)].map((m) => ({ d: dayIndex(m[1]), at: m.index ?? 0, end: (m.index ?? 0) + m[1].length }));
    for (let i = 0; i < hits.length; i++) {
      const a = hits[i], b = hits[i + 1];
      if (b && RANGE_RE.test(s.slice(a.end, b.at))) {
        for (let d = a.d; ; d = (d + 1) % 7) { on.add(d); if (d === b.d) break; }
        i++;
        continue;
      }
      on.add(a.d);
    }
  }
  return DAY_KEYS.filter((_, i) => on.has(i));
}

/** Seats left as typed: a whole number 0–999 (a number or digits in a string, Hindi digits too); anything else = not shown. */
export function cleanSeats(v: unknown): number | undefined {
  const s = typeof v === "number" ? String(v) : typeof v === "string" ? ascii(v).trim() : "";
  return /^\d{1,3}$/.test(s) ? Number(s) : undefined;
}

/** One batch as a card may store it: a name is required (60); days cleaned; time 40, fee 40 characters; seats 0–999. */
export function cleanBatch(input: unknown): Batch | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const name = str(o.name, 60);
  if (!name) return null;
  const time = str(o.time, 40), fee = str(o.fee, 40), seats = cleanSeats(o.seats);
  return { name, days: cleanDays(o.days), time, ...(seats !== undefined ? { seats } : {}), ...(fee ? { fee } : {}) };
}

/** `site.modules.batches` as sent / stored → what may be stored, or null when nothing is left. The list is kept while switched off. */
export function cleanBatches(input: unknown): BatchesModule | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const o = input as { on?: unknown; rows?: unknown };
  const on = o.on === true;
  const rows = (Array.isArray(o.rows) ? o.rows : []).slice(0, BATCHES_MAX * 2).map(cleanBatch).filter((b): b is Batch => !!b).slice(0, BATCHES_MAX);
  return rows.length || on ? { on, rows } : null;
}

/** On AND at least one batch to draw. */
export const batchesLive = (b: BatchesModule | undefined): boolean => b?.on === true && b.rows.length > 0;

/** Minutes after midnight of the first time in what was typed ("6 am", "18:30", "शाम 5:30 बजे"), for ordering only; 9999 when
 *  no time can be read (such a batch keeps its place after the timed ones). The owner's words are still what is shown. */
export function timeKey(t: string): number {
  const s = ascii(t ?? "").toLowerCase();
  const m = /(\d{1,2})(?:\s*[:.]\s*(\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?/.exec(s);
  if (!m) return 9999;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h > 23 || min > 59) return 9999;
  // "6–7 pm": the am / pm written once, after the range, belongs to the first time as well.
  const mer = m[3] ?? /(?<![a-z])([ap])\.?\s?m\.?(?![a-z])/.exec(s.slice(m.index))?.[1];
  const pm = mer ? mer.startsWith("p") : /(शाम|रात|दोपहर|evening|night|afternoon)/.test(s);
  const am = mer ? mer.startsWith("a") : /(सुबह|morning)/.test(s);
  if (pm && h < 12 && !(/दोपहर|afternoon/.test(s) && h >= 11)) h += 12;
  if (am && h === 12) h = 0;
  return h * 60 + min;
}

export type DayRow = { batch: Batch; i: number };
/** The batches of each day, earliest first (equal / unreadable times keep the owner's order). */
export function batchesByDay(rows: Batch[]): Record<DayKey, DayRow[]> {
  const out = Object.fromEntries(DAY_KEYS.map((d) => [d, [] as DayRow[]])) as Record<DayKey, DayRow[]>;
  rows.forEach((batch, i) => { for (const d of batch.days) out[d].push({ batch, i }); });
  for (const d of DAY_KEYS) out[d].sort((a, b) => timeKey(a.batch.time) - timeKey(b.batch.time) || a.i - b.i);
  return out;
}

/** "Every day", "Mon–Sat", "Mon, Wed, Fri" (Hindi: "रोज़", "सोम–शनि", "सोम, बुध, शुक्र"). A run of 3+ days is drawn as a range. */
export function daysLabel(days: DayKey[], hi: boolean): string {
  if (days.length === 7) return hi ? "रोज़" : "Every day";
  const idx = DAY_KEYS.map((d, i) => (days.includes(d) ? i : -1)).filter((i) => i >= 0);
  const out: string[] = [];
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
    const a = dayName(DAY_KEYS[idx[i]], hi), b = dayName(DAY_KEYS[idx[j]], hi);
    if (j - i >= 2) out.push(`${a}–${b}`); else for (let k = i; k <= j; k++) out.push(dayName(DAY_KEYS[idx[k]], hi));
    i = j + 1;
  }
  return out.join(", ");
}

/** "3 seats left" / "Full" in the page's language, "" when the owner gave no number. */
export function seatsLabel(seats: number | undefined, hi: boolean): string {
  if (seats === undefined) return "";
  if (seats === 0) return hi ? "बैच भर गया" : "Batch full";
  return hi ? `${seats} सीट बाकी` : `${seats} seat${seats === 1 ? "" : "s"} left`;
}

/** The WhatsApp line that names the batch: "Hi <biz>, I'd like to join the "<batch>" batch (Mon–Sat, 6 am). Is there a seat?" */
export function joinText(b: Batch, biz: string, hi: boolean): string {
  const when = [b.days.length ? daysLabel(b.days, hi) : "", b.time].filter(Boolean).join(", ");
  return hi
    ? `नमस्ते ${biz}, मुझे "${b.name}" बैच${when ? ` (${when})` : ""} में जुड़ना है। क्या जगह है?`
    : `Hi ${biz}, I'd like to join the "${b.name}" batch${when ? ` (${when})` : ""}. Is there a seat?`;
}
