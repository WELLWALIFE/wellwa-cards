// The AI Manager's standing rules (owner, 27 Dec 2026: "हाँ, बनाओ" to "हर सोमवार उधार की list दो"): said once, they run by themselves
// at their time. The AI prepares the answer, from the records or from public web pages, and tells the OWNER. A rule never writes to a
// customer, never changes anything, never spends money. Plain rules on rows: no server imports, no AI (gm-rules-calc.test.mjs).
// The clock is the caring partner's (partner-calc.ts): India time, the next run worked out from the row.
import { cleanDays, cleanTimes, nextRing, sayTime } from "@/lib/partner-calc";
import type { SelfItem } from "@/lib/ai-manager-calc";

export const MAX_RULES = 10, MAX_WEB_RULES = 3, MAX_RULE_TIMES = 3;
/** A run that is later than this is left out: the server was away, and an old morning list at night helps nobody. */
export const RULE_LATE_MIN = 120;

export type RuleSource = "records" | "web";
export type RuleRepeat = "daily" | "weekly" | "monthly";
export type RuleInput = { title: string; ask: string; source: RuleSource; repeat: RuleRepeat; times: string[]; days: number[]; on_day: number | null; until_day: string | null };
export type Rule = RuleInput & { id: string; paused: boolean; lang: "hi" | "en"; next_at: string | null; last_at: string | null; last_text: string; last_ok: boolean | null; created_at?: string };

const S = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n) : "");
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
/** A rule as it is saved, or null when it says nothing. No time said: 9 in the morning. A week's rule keeps its weekday, a month's its date
 *  (the 29th, 30th and 31st become the 28th, so no month is left out). */
export function cleanRule(o: Record<string, unknown>): RuleInput | null {
  const ask = S(o.ask, 600), title = S(o.title, 160) || Array.from(ask).slice(0, 120).join("");
  if (ask.length < 2 || title.length < 2) return null;
  const times = cleanTimes(o.times).slice(0, MAX_RULE_TIMES), days = cleanDays(o.days), said = Number(o.on_day), has = o.on_day !== null && o.on_day !== undefined && o.on_day !== "" && Number.isInteger(said);
  let repeat: RuleRepeat = o.repeat === "weekly" || o.repeat === "monthly" ? o.repeat : "daily";
  // "Every Monday": one weekday is a week's rule, whichever of the two ways it was read.
  let on_day: number | null = null, keep: number[] = [];
  if (repeat === "monthly") on_day = has && said >= 1 && said <= 31 ? Math.min(said, 28) : 1;
  else if (days.length === 1) { repeat = "weekly"; on_day = days[0]; }
  else if (days.length > 1) { repeat = "daily"; keep = days; }
  else if (repeat === "weekly") on_day = has && said >= 0 && said <= 6 ? said : 1;
  return { title, ask, source: o.source === "web" ? "web" : "records", repeat, times: times.length ? times : ["09:00"], days: keep, on_day, until_day: isDay(o.until_day) ? o.until_day : isDay(o.until) ? o.until : null };
}
/** The next run after that moment, or null when none is to come (paused, or its last day is over). */
export const nextRun = (r: Pick<Rule, "repeat" | "times" | "days" | "on_day" | "until_day"> & { paused?: boolean }, afterMs: number): number | null =>
  nextRing({ id: "", title: "", due_at: null, at_hour: null, done_at: null, done_day: null, reminded_at: null, reminded_day: null, ...r } as SelfItem, afterMs);

const EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], HI = ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"];
/** "हर सोमवार, सुबह 9:00" / "Every Monday, 9:00 AM" */
export function ruleWhen(r: Pick<Rule, "repeat" | "times" | "days" | "on_day">, hi: boolean): string {
  const often = r.repeat === "monthly" ? (hi ? `हर महीने ${r.on_day ?? 1} तारीख़` : `Every month on the ${r.on_day ?? 1}`)
    : r.repeat === "weekly" ? (hi ? `हर ${HI[r.on_day ?? 1]}` : `Every ${EN[r.on_day ?? 1]}`)
    : r.days.length ? (hi ? `हर ${r.days.map((d) => HI[d]).join(", ")}` : `Every ${r.days.map((d) => EN[d]).join(", ")}`) : hi ? "रोज़" : "Every day";
  return `${often}, ${r.times.map((t) => sayTime(t, !hi)).join(", ")}`;
}
/** May one more be added? "" = yes; else why not, for the owner. */
export function ruleRoom(have: { source: string }[], source: RuleSource, hi: boolean): string {
  if (have.length >= MAX_RULES) return hi ? `आपके ${MAX_RULES} नियम हो चुके हैं। पहले कोई एक हटाएँ।` : `You already have ${MAX_RULES} rules. Remove one first.`;
  if (source === "web" && have.filter((x) => x.source === "web").length >= MAX_WEB_RULES) return hi ? `Websites देखने वाले ${MAX_WEB_RULES} नियम हो चुके हैं। पहले कोई एक हटाएँ।` : `You already have ${MAX_WEB_RULES} rules that look at websites. Remove one first.`;
  return "";
}
