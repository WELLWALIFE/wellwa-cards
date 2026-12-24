// npx tsx scripts/test-ai-manager-calc.ts — the salary sheet and weekly score maths.
import { dropRepeats, greetHi, monthDays, prevMonth, salaryLine, scoreLine, weekdayOf, addDays, metricLine, crmRows, byCategory, partyBalances, toCsv, daysOpen, leaveDays, leaveOk, partyReminderDue, stockAfter, langFor, translationOk, MGR_LANGS, otRate, parseLoc, distM, distText, selfToday, selfRemind, type SelfItem, type AttRow, type PayRow } from "../src/lib/ai-manager-calc";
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

// Numbers against the target: 2 people × 300 a month = 600. By 15 Dec (15/31) the month should be at 290; 80% of that = 232.
const nums = [
  { metric_id: "m", person_id: "a", day: "2026-12-14", value: 100 }, { metric_id: "m", person_id: "b", day: "2026-12-15", value: 40 }, { metric_id: "m", person_id: "a", day: "2026-12-15", value: 60 },
  { metric_id: "m", person_id: "a", day: "2026-11-30", value: 999 }, { metric_id: "x", person_id: "a", day: "2026-12-15", value: 999 }, { metric_id: "m", person_id: "c", day: "2026-12-15", value: 999 },
];
const ml = metricLine({ id: "m", target: 300 }, nums, ["a", "b"], "2026-12-15");
eq("numbers: today, month, target, %", [ml.today, ml.month, ml.target, ml.pct], [100, 200, 600, 33]);
eq("numbers: behind the pace", ml.behind, true);
eq("numbers: on pace is not behind", metricLine({ id: "m", target: 200 }, nums, ["a", "b"], "2026-12-15").behind, false);
eq("numbers: no target → no % and not behind", [metricLine({ id: "m", target: 0 }, nums, ["a"], "2026-12-15").pct, metricLine({ id: "m", target: 0 }, nums, ["a"], "2026-12-15").behind], [null, false]);

const crm = crmRows([{ id: "a", phone: "+919876543210" }, { id: "b", phone: "+911111111111" }], [{ agent_user_id: "U1", phone: "98765 43210" }, { agent_user_id: null, phone: "1111111111" }],
  [{ assigned_to: "U1", status: "new", next_follow_up: null }, { assigned_to: "U1", status: "follow_up", next_follow_up: "2026-12-01T00:00:00Z" }, { assigned_to: "U2", status: "new", next_follow_up: null }],
  [{ assigned_to: "U1" }, { assigned_to: "U9" }], [{ agent_id: "U1", amount_paise: 2500000 }, { agent_id: "U2", amount_paise: 100 }], now);
eq("crm: only the linked agent, by mobile number", crm.map((x) => x.person_id), ["a"]);
eq("crm: open, new, overdue, sales, rupees", [crm[0].open, crm[0].fresh, crm[0].overdue, crm[0].sales, crm[0].sold], [2, 1, 2, 1, 25000]);

const mny = [{ kind: "out", amount: 500, category: "Rent" }, { kind: "out", amount: 2000, category: "Purchase" }, { kind: "out", amount: 300, category: "Rent" }, { kind: "out", amount: 50 }, { kind: "in", amount: 9000, category: "Sale" }];
eq("accounts: spending by category, biggest first", byCategory(mny, "out"), [{ category: "Purchase", amount: 2000 }, { category: "Rent", amount: 800 }, { category: "", amount: 50 }]);
eq("accounts: party balances join the same name", partyBalances([{ kind: "pay", party: "Sharma Ji", amount: 5000 }, { kind: "pay", party: " sharma  ji", amount: 1000 }, { kind: "receive", party: "Gupta", amount: 700 }]), [{ party: "Sharma Ji", pay: 6000, receive: 0 }, { party: "Gupta", pay: 0, receive: 700 }]);
eq("accounts: csv quotes commas and quotes", toCsv([["a,b", "c\"d", 5]]).slice(1), "\"a,b\",\"c\"\"d\",5");

eq("complaint: days open", daysOpen("2026-12-10T12:00:00+05:30", now), 3);
eq("leave: Sat to Tue with Sunday off = 3 days", leaveDays("2026-12-12", "2026-12-15", 0), ["2026-12-12", "2026-12-14", "2026-12-15"]);
eq("leave: a long range stops at 31 days", leaveDays("2026-12-01", "2027-06-01", 7).length, 31);
eq("leave: good request", leaveOk("2026-12-15", "2026-12-17", "2026-12-13"), true);
eq("leave: past, reversed or junk dates are refused", [leaveOk("2026-12-01", "2026-12-02", "2026-12-13"), leaveOk("2026-12-17", "2026-12-15", "2026-12-13"), leaveOk("kal", "parso", "2026-12-13"), leaveOk("2027-08-01", "2027-08-02", "2026-12-13")], [false, false, false, false]);
const due = { kind: "receive", remind: true, phone: "+919999999999", due_on: "2026-12-10", party_nudges: 0, party_reminded_on: null as string | null };
eq("party reminder: due and ticked → yes", partyReminderDue(due, "2026-12-13"), true);
eq("party reminder: not ticked, no phone, we owe, not due yet, paid → no", [partyReminderDue({ ...due, remind: false }, "2026-12-13"), partyReminderDue({ ...due, phone: "" }, "2026-12-13"), partyReminderDue({ ...due, kind: "pay" }, "2026-12-13"), partyReminderDue(due, "2026-12-09"), partyReminderDue({ ...due, paid_at: "x" }, "2026-12-13")], [false, false, false, false, false]);
eq("party reminder: again only after 3 days, 3 times at most", [partyReminderDue({ ...due, party_nudges: 1, party_reminded_on: "2026-12-12" }, "2026-12-13"), partyReminderDue({ ...due, party_nudges: 1, party_reminded_on: "2026-12-10" }, "2026-12-13"), partyReminderDue({ ...due, party_nudges: 3, party_reminded_on: "2026-12-01" }, "2026-12-13")], [false, true, false]);
eq("stock: goes out, hits the low mark once", [stockAfter({ qty: 12, low_at: 10 }, -3), stockAfter({ qty: 9, low_at: 10 }, -1), stockAfter({ qty: 2, low_at: 0 }, -5)], [{ qty: 9, nowLow: true }, { qty: 8, nowLow: false }, { qty: 0, nowLow: false }]);

eq("language: own, then the business, then Hindi; junk codes ignored", [langFor("pa", "en"), langFor("", "en"), langFor(null, null), langFor("xx", "zz"), langFor("xx", "mr")], ["pa", "en", "hi", "hi", "mr"]);
eq("language: codes are unique", new Set(MGR_LANGS.map((l) => l.code)).size, MGR_LANGS.length);
const srcMsg = "🙏 राजू जी, *₹1,500* का भुगतान 15 Dec को होना था। 3 काम बाकी हैं।";
eq("translation: same numbers and bold → used", translationOk(srcMsg, "🙏 Raju ji, the payment of *₹1,500* was due on 15 Dec. 3 tasks are pending."), true);
eq("translation: comma style may differ", translationOk(srcMsg, "Raju ji, *₹1500* due 15 Dec. 3 tasks pending."), true);
eq("translation: a changed amount, a dropped number, an added number, broken bold, empty → refused", [translationOk(srcMsg, "Raju ji, *₹1,600* due 15 Dec. 3 tasks."), translationOk(srcMsg, "Raju ji, *₹1,500* due 15 Dec."), translationOk(srcMsg, "Raju ji, *₹1,500* due 15 Dec 2026. 3 tasks."), translationOk(srcMsg, "Raju ji, *₹1,500 due 15 Dec. 3 tasks."), translationOk(srcMsg, "  ")], [false, false, false, false, false]);

// overtime: December has 31 days; ₹31,000 a month → ₹1,000 a day → ₹125 an hour
eq("overtime: rate from salary, or the person's own", [otRate({ salary: 31000 }, 31), otRate({ salary: 31000, ot_rate: 200 }, 31), otRate({ salary: 0 }, 31)], [125, 200, 0]);
const otAtt: AttRow[] = [{ person_id: "o", day: "2026-12-01", status: "present", ot_hours: 2 }, { person_id: "o", day: "2026-12-02", status: "present", ot_hours: 1.5 }, { person_id: "o", day: "2026-12-03", status: "absent" }];
const otS = salaryLine({ id: "o", salary: 31000, week_off: 0 }, "2026-12", otAtt, [], 1, "2026-12-03");
eq("overtime: 3.5 hours at ₹125 added, one absent day cut", [otS.otHours, otS.otPay, otS.cut, otS.earned], [3.5, 438, 1000, 30438]);
eq("overtime: own rate", salaryLine({ id: "o", salary: 31000, week_off: 0, ot_rate: 200 }, "2026-12", otAtt, [], 1, "2026-12-03").otPay, 700);
eq("overtime: none marked → nothing added", (() => { const x = salaryLine({ id: "o", salary: 31000, week_off: 0 }, "2026-12", [], [], 1, "2026-12-03"); return [x.otHours, x.otPay, x.earned]; })(), [0, 0, 31000]);
eq("location: read", [parseLoc("📍 28.6139,77.2090"), parseLoc("📍28.5, 77"), parseLoc("[location]"), parseLoc("📍 0,0"), parseLoc("📍 99,77")], [{ lat: 28.6139, lng: 77.209 }, { lat: 28.5, lng: 77 }, null, null, null]);
const cp = { lat: 28.6315, lng: 77.2167 }, ig = { lat: 28.6129, lng: 77.2295 };   // Connaught Place → India Gate, about 2.4 km
eq("location: same point 0 m; CP to India Gate about 2.4 km", [distM(cp, cp), distM(cp, ig) > 2300 && distM(cp, ig) < 2500], [0, true]);
eq("location: distance text", [distText(85), distText(2410)], ["85 m", "2.4 km"]);
const one: SelfItem = { id: "1", title: "bank", due_at: "2026-12-13T17:00:00+05:30", repeat: "", on_day: null, at_hour: null, done_at: null, done_day: null, reminded_at: null, reminded_day: null };
const at = (h: number) => new Date(`2026-12-13T${String(h).padStart(2, "0")}:00:00+05:30`).getTime();
eq("own work, one-time: on today's list; not tomorrow's work today; gone when done; no date = always", [selfToday(one, "2026-12-13"), selfToday({ ...one, due_at: "2026-12-14T10:00:00+05:30" }, "2026-12-13"), selfToday({ ...one, done_at: "x" }, "2026-12-13"), selfToday({ ...one, due_at: null }, "2026-12-13")], [true, false, false, true]);
eq("own work, one-time: reminded at its time, once", [selfRemind(one, at(16), "2026-12-13", 16), selfRemind(one, at(17), "2026-12-13", 17), selfRemind({ ...one, reminded_at: "x" }, at(18), "2026-12-13", 18), selfRemind({ ...one, done_at: "x" }, at(18), "2026-12-13", 18)], [false, true, false, false]);
const rpt: SelfItem = { ...one, due_at: null, repeat: "weekly", on_day: 0, at_hour: 10 };   // every Sunday at 10; 13 Dec 2026 is a Sunday
eq("own work, weekly: only on its day, not once done that day", [selfToday(rpt, "2026-12-13"), selfToday(rpt, "2026-12-14"), selfToday({ ...rpt, done_day: "2026-12-13" }, "2026-12-13"), selfToday({ ...rpt, done_day: "2026-12-06" }, "2026-12-13")], [true, false, false, true]);
eq("own work, monthly and daily", [selfToday({ ...rpt, repeat: "monthly", on_day: 13 }, "2026-12-13"), selfToday({ ...rpt, repeat: "monthly", on_day: 5 }, "2026-12-13"), selfToday({ ...rpt, repeat: "daily" }, "2026-12-14")], [true, false, true]);
eq("own work, repeating: reminded from its hour, once a day, not without an hour", [selfRemind(rpt, at(9), "2026-12-13", 9), selfRemind(rpt, at(10), "2026-12-13", 10), selfRemind({ ...rpt, reminded_day: "2026-12-13" }, at(11), "2026-12-13", 11), selfRemind({ ...rpt, at_hour: null }, at(11), "2026-12-13", 11)], [false, true, false, false]);
const dd = (id: string, title: string, kind: string, std = false, photo = false) => ({ id, title, kind, std, photo });
eq("greeting by the hour", [greetHi(9), greetHi(11), greetHi(12), greetHi(18)], ["🌅 सुप्रभात", "🌅 सुप्रभात", "🙏 नमस्ते", "🙏 नमस्ते"]);
eq("repeats: the same work from two departments goes once", dropRepeats([dd("a", "आज का stock: क्या आया, क्या गया, क्या कम है", "stores", true), dd("b", "आज का stock: क्या आया, क्या गया, क्या कम है", "stores", true), dd("c", "आज कितने order भेजे, कितने बाकी हैं", "dispatch", true)]).map((x) => x.id), ["a", "c"]);
eq("repeats: the one that needs a photo stays", dropRepeats([dd("a", "दुकान की सफ़ाई", "x"), dd("b", "दुकान की सफ़ाई", "x", false, true)]).map((x) => x.id), ["b"]);
eq("repeats: a ready-made line gives way to the fuller one of the same kind, in any order", [["a", "b"], ["b", "a"]].map((o) => dropRepeats(o.map((i) => (i === "a" ? dd("a", "आज की service: कितनी पूरी, कितनी बाकी, कितना पैसा लिया", "service") : dd("b", "आज की service calls: कितनी पूरी, कितनी बाकी", "service", true)))).map((x) => x.id)), [["a"], ["a"]]);
eq("repeats: complaints and service stay two; two typed titles that look alike stay two", dropRepeats([dd("a", "आज की शिकायतें: कितनी आईं, कितनी सुलझीं", "support", true), dd("b", "आई शिकायतें technician को दीं, बाकी कौन सी हैं बताएँ", "support"), dd("c", "Showroom A की सफ़ाई की photo भेजें", "stores"), dd("d", "Showroom B की सफ़ाई की photo भेजें", "stores")]).length, 4);
console.log(fail ? `\n${fail} FAILED` : "\nALL PASS");
process.exit(fail ? 1 : 0);
