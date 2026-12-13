// npx tsx scripts/test-ai-manager-calc.ts — the salary sheet and weekly score maths.
import { monthDays, prevMonth, salaryLine, scoreLine, weekdayOf, addDays, type AttRow, type PayRow } from "../src/lib/ai-manager-calc";
let fail = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fail += 1; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` — got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); };

eq("days in Feb 2028 (leap)", monthDays("2028-02").length, 29);
eq("days in Dec 2026", monthDays("2026-12").length, 31);
eq("month before Jan", prevMonth("2027-01"), "2026-12");
eq("13 Dec 2026 is a Sunday", weekdayOf("2026-12-13"), 0);
eq("add days across a month", addDays("2026-12-30", 3), "2027-01-02");

const p = { id: "a", salary: 30000, week_off: 0 };
const att: AttRow[] = [
  { person_id: "a", day: "2026-11-02", status: "present" }, { person_id: "a", day: "2026-11-03", status: "absent" }, { person_id: "a", day: "2026-11-04", status: "absent" },
  { person_id: "a", day: "2026-11-05", status: "half" }, { person_id: "a", day: "2026-11-06", status: "leave" }, { person_id: "a", day: "2026-11-07", status: "leave" },
  { person_id: "b", day: "2026-11-03", status: "absent" }, { person_id: "a", day: "2026-12-01", status: "absent" },
];
const pay: PayRow[] = [
  { id: "1", person_id: "a", month: "2026-11", kind: "advance", amount: 5000, day: "2026-11-10", note: "" },
  { id: "2", person_id: "a", month: "2026-11", kind: "salary", amount: 10000, day: "2026-12-01", note: "" },
  { id: "3", person_id: "b", month: "2026-11", kind: "advance", amount: 999, day: "2026-11-10", note: "" },
];
// Nov has 30 days → ₹1000 a day. Cut: 2 absent + 0.5 half + (2 leave − 1 paid) = 3.5 days = ₹3500.
const s = salaryLine(p, "2026-11", att, pay, 1, "2026-12-13");
eq("salary: counts", [s.present, s.half, s.leave, s.absent], [1, 1, 2, 2]);
eq("salary: cut days and rupees", [s.cutDays, s.cut], [3.5, 3500]);
eq("salary: earned, advance, paid, balance", [s.earned, s.advance, s.paid, s.balance], [26500, 5000, 10000, 11500]);
// Nov 2026: 30 days, 5 Sundays (1, 8, 15, 22, 29) → 25 working days, 6 marked → 19 not marked.
eq("salary: unmarked working days", s.unmarked, 19);
eq("salary: this month counts only up to today", salaryLine(p, "2026-12", att, pay, 1, "2026-12-03").unmarked, 2);
eq("salary: no salary set → nothing cut", salaryLine({ id: "a", salary: 0, week_off: 0 }, "2026-11", att, pay, 1, "2026-12-13").cut, 0);
eq("salary: cut never above the salary", salaryLine({ id: "z", salary: 3000, week_off: 7 }, "2026-11", monthDays("2026-11").map((day) => ({ person_id: "z", day, status: "absent" as const })), [], 0, "2026-12-13").earned, 0);

const now = new Date("2026-12-13T12:00:00+05:30").getTime();
const tasks = [
  { person_id: "a", status: "done", due_at: null, done_at: "2026-12-10T10:00:00+05:30" },                                   // on time
  { person_id: "a", status: "done", due_at: "2026-12-09T10:00:00+05:30", done_at: "2026-12-11T10:00:00+05:30" },            // late: half
  { person_id: "a", status: "missed", due_at: null, done_at: null, day: "2026-12-12" },
  { person_id: "a", status: "open", due_at: "2026-12-20T10:00:00+05:30", done_at: null },                                   // not due yet: not counted
  { person_id: "a", status: "done", due_at: null, done_at: "2026-11-01T10:00:00+05:30" },                                   // old: not counted
  { person_id: "b", status: "stuck", due_at: null, done_at: null },
];
const checks = [{ person_id: "a", day: "2026-12-10", answered_at: "x" }, { person_id: "a", day: "2026-12-11", answered_at: null }];
const watt: AttRow[] = [{ person_id: "a", day: "2026-12-10", status: "present" }, { person_id: "a", day: "2026-12-11", status: "half" }, { person_id: "a", day: "2026-12-12", status: "leave" }];
// work: good 1.5, bad 1.5 → 50%; reply 1/2 → 50%; attendance (1 + 0.5)/2 → 75% (leave left out). Score = (50×50 + 50×30 + 75×20)/100 = 55.
const sc = scoreLine("a", tasks, checks, watt, "2026-12-07", "2026-12-13", now);
eq("score: parts", [sc.work, sc.reply, sc.attendance], [50, 50, 75]);
eq("score: total", sc.score, 55);
eq("score: nothing to judge → no score", scoreLine("nobody", tasks, checks, watt, "2026-12-07", "2026-12-13", now).score, null);
eq("score: only work known → that alone", scoreLine("b", tasks, [], [], "2026-12-07", "2026-12-13", now).score, 0);
console.log(fail ? `\n${fail} FAILED` : "\nALL PASS");
process.exit(fail ? 1 : 0);
