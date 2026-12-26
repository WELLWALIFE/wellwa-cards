// Run: node --test src/lib/partner-calc.test.mjs
// The caring partner's rules (src/lib/partner-calc.ts): when a reminder rings next, what a short answer means, how much it may
// speak, today's list, the week's record and the words it writes. India time on a UTC clock throughout.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const P = await jiti.import("./partner-calc.ts");

const at = (day, hm) => Date.parse(`${day}T${hm}:00+05:30`);
const say = (ms) => (ms == null ? null : P.slotOf(ms));
const item = (x = {}) => ({ id: "a", title: "दवा", due_at: null, repeat: "daily", on_day: null, at_hour: null, done_at: null, done_day: null, reminded_at: null, reminded_day: null, kind: "medicine", times: ["09:00", "21:00"], days: [], until_day: null, paused: false, ...x });
const DAY = "2026-12-24";      // a Thursday

test("kinds: the usual times, an emoji and both names; an unknown kind is own work", () => {
  assert.deepEqual(P.kindOf("medicine").times, ["09:00", "21:00"]);
  assert.deepEqual(P.kindOf("food").times, ["09:00", "13:30", "20:30"]);
  assert.deepEqual(P.kindOf("water").times, ["10:00", "12:00", "14:00", "16:00", "18:00"]);
  assert.deepEqual(P.kindOf("sleep").times, ["22:30"]);
  assert.deepEqual(P.kindOf("exercise").times, ["06:30"]);
  for (const k of P.KINDS) assert.ok(k.emoji && k.en && k.hi && k.ringHi && k.ringEn, k.key);
  assert.equal(P.kindOf("nonsense").key, "");
  assert.equal(P.cleanKind("water"), "water");
  assert.equal(P.cleanKind("drugs"), "");
});

test("times and days are cleaned: HH:MM, sorted, once each, at most 8; seven days = every day", () => {
  assert.deepEqual(P.cleanTimes(["21:00", "9", "9:00", "13.30", "25:00", "x", 7, null]), ["07:00", "09:00", "13:30", "21:00"]);
  assert.equal(P.cleanTimes(Array.from({ length: 12 }, (_, i) => `${i + 6}:15`)).length, 8);
  assert.deepEqual(P.cleanTimes("09:00"), []);
  assert.deepEqual(P.cleanDays([4, "1", 1, 9, -1, 2.5, "", null]), [1, 4]);
  assert.deepEqual(P.cleanDays([0, 1, 2, 3, 4, 5, 6]), []);
});

test("the next ring: every time of every day, in India time on a UTC clock", () => {
  const x = item();
  assert.equal(say(P.nextRing(x, at(DAY, "08:59"))), `${DAY} 09:00`);
  assert.equal(say(P.nextRing(x, at(DAY, "09:00"))), `${DAY} 21:00`);
  assert.equal(say(P.nextRing(x, at(DAY, "21:00"))), "2026-12-25 09:00");
  // 02:00 in India is still the day before in UTC: the India day counts.
  assert.equal(say(P.nextRing(item({ times: ["04:00"] }), at(DAY, "02:00"))), `${DAY} 04:00`);
  assert.equal(say(P.nextRing(item({ times: ["00:10"] }), at(DAY, "23:50"))), "2026-12-25 00:10");
});

test("the next ring: chosen weekdays, a weekly day, a day of the month, the last day, paused, old rows", () => {
  // Monday and Saturday only; 24 Dec 2026 is a Thursday.
  assert.equal(say(P.nextRing(item({ days: [1, 6], times: ["07:00"] }), at(DAY, "10:00"))), "2026-12-26 07:00");
  assert.equal(say(P.nextRing(item({ repeat: "weekly", on_day: 0, times: ["18:30"] }), at(DAY, "10:00"))), "2026-12-27 18:30");
  assert.equal(say(P.nextRing(item({ repeat: "monthly", on_day: 5, times: ["11:00"] }), at(DAY, "10:00"))), "2027-01-05 11:00");
  // Never after its last day.
  assert.equal(say(P.nextRing(item({ until_day: DAY }), at(DAY, "10:00"))), `${DAY} 21:00`);
  assert.equal(P.nextRing(item({ until_day: DAY }), at(DAY, "21:00")), null);
  assert.equal(P.nextRing(item({ paused: true }), at(DAY, "08:00")), null);
  // A row from before the migration: the hour it had.
  assert.equal(say(P.nextRing(item({ times: undefined, at_hour: 17 }), at(DAY, "10:00"))), `${DAY} 17:00`);
  assert.equal(P.nextRing(item({ times: [], at_hour: null }), at(DAY, "10:00")), null);      // morning list only
});

test("one-time work rings once at its time; a row met for the first time is not rung again", () => {
  const due = new Date(at(DAY, "16:45")).toISOString();
  const once = item({ repeat: "", times: [], due_at: due, kind: "" });
  assert.equal(say(P.nextRing(once, at(DAY, "10:00"))), `${DAY} 16:45`);
  assert.equal(P.nextRing(once, at(DAY, "16:45")), null);
  assert.equal(P.nextRing({ ...once, done_at: due }, at(DAY, "10:00")), null);
  assert.equal(P.nextRing({ ...once, due_at: null }, at(DAY, "10:00")), null);
  assert.equal(say(P.adoptRing(once, at(DAY, "18:00"))), `${DAY} 16:45`);                    // never reminded: the pass sorts it out
  assert.equal(P.adoptRing({ ...once, reminded_at: due }, at(DAY, "18:00")), null);
  assert.equal(say(P.adoptRing(item({ times: undefined, at_hour: 9 }), at(DAY, "10:00"))), "2026-12-25 09:00");
});

test("a ring's name: India day and minute", () => {
  assert.equal(P.slotOf(Date.parse("2026-12-24T18:35:00Z")), "2026-12-25 00:05");
  assert.deepEqual(P.slotParts("2026-12-25 00:05"), { day: "2026-12-25", hm: "00:05" });
  assert.equal(P.slotParts("soon"), null);
});

test("the ring's words: the kind's emoji, the time, the three answers, signed with its name", () => {
  const t = P.ringText({ title: "दवा", kind: "medicine" }, "Meera", "09:00");
  assert.match(t, /^💊 \*दवा का समय\* · सुबह 9:00/);
  assert.ok(t.includes("1 हो गया · 2 दस मिनट बाद · 3 आज नहीं"));
  assert.ok(t.endsWith("— Meera"));
  assert.ok(!t.includes("\nदवा\n"));                                   // the title says nothing new: not repeated
  assert.match(P.ringText({ title: "BP की गोली", kind: "medicine" }, "", "21:00"), /\nBP की गोली\n/);
  assert.ok(P.ringText({ title: "x", kind: "" }, "").endsWith("— AI Manager"));
  assert.match(P.ringText({ title: "बैंक में cash जमा करना", kind: "" }, "Meera", "16:45"), /^📝 \*बैंक में cash जमा करना\* · शाम 4:45/);
  assert.deepEqual(P.ringParts({ title: "दवा", kind: "medicine" }, "09:00"), { title: "💊 दवा का समय · सुबह 9:00", body: "हो जाए तो यहाँ दबा दें।" });
  assert.equal(P.ringParts({ title: "Medicine", kind: "medicine" }, "21:00", true).title, "💊 Time for your medicine · 9:00 PM");
  assert.match(P.nudgeText({ title: "दवा", kind: "medicine" }, "Meera"), /हो गया क्या[\s\S]*1 हो गया · 2 दस मिनट बाद · 3 आज नहीं\n— Meera$/);
  for (const w of ["done", "later", "skip"]) assert.ok(P.answerLine(w, { title: "दवा", kind: "medicine", repeat: "daily" }).length > 5);
});

test("a short answer to a ring is read; a longer sentence never is", () => {
  for (const w of ["1", "done", "Done.", "ho gaya", "Ho gaya ji", "हो गया", "हो गया है", "le li", "ले ली", "kar liya", "kha liya", "pi liya", "haan", "🎤 हो गया", "हो गया 👍"]) assert.equal(P.readRingReply(w), "done", w);
  for (const w of ["2", "later", "10 min", "10 min baad", "baad me", "बाद में", "thodi der", "दस मिनट बाद"]) assert.equal(P.readRingReply(w), "later", w);
  for (const w of ["3", "skip", "nahi", "आज नहीं", "छोड़ो", "chhodo", "Aaj nahi"]) assert.equal(P.readRingReply(w), "skip", w);
  for (const w of ["", "12", "report bhejo", "haan Nitin ko bolo kal 5 demo kare", "1 haan", "ho gaya, ab Sharma ji ka payment likh lo 5000", "kal 3 baje meeting hai", "नहीं पता कब होगा ये काम", "ok"]) assert.equal(P.readRingReply(w), null, w);
});

test("how much it speaks: off nothing, less the ring only, normal also a nudge and the two words, more also mid-day", () => {
  const got = (s) => ["ring", "nudge", "word", "midday"].filter((w) => P.speakAllows(s, w));
  assert.deepEqual(got("off"), []);
  assert.deepEqual(got("less"), ["ring"]);
  assert.deepEqual(got("normal"), ["ring", "nudge", "word"]);
  assert.deepEqual(got("more"), ["ring", "nudge", "word", "midday"]);
  assert.deepEqual(got(undefined), ["ring"]);                             // never chosen: the least
  assert.equal(P.eveningHour(21), 20);
  assert.equal(P.eveningHour(22), 21);
  assert.equal(P.eveningHour(23), 21);
  assert.equal(P.eveningHour(0), 21);
});

test("today in time order, each with what became of it", () => {
  const items = [item(), item({ id: "w", title: "पानी", kind: "water", times: ["10:00", "12:00"], rung_slot: `${DAY} 12:00` }), item({ id: "o", title: "बैंक", kind: "", repeat: "", times: [], due_at: null }),
    item({ id: "p", paused: true }), item({ id: "s", title: "Sunday", days: [0], times: ["08:00"] }), item({ id: "m", title: "Call", kind: "call", repeat: "", times: [], due_at: new Date(at(DAY, "11:15")).toISOString() })];
  const logs = [{ self_id: "a", day: DAY, slot: "09:00", status: "done" }, { self_id: "w", day: DAY, slot: "10:00", status: "missed" }, { self_id: "a", day: "2026-12-23", slot: "21:00", status: "skip" }];
  assert.deepEqual(P.todaySlots(items, logs, DAY).map((s) => `${s.hm || "-"} ${s.id} ${s.state}`), ["09:00 a done", "10:00 w missed", "11:15 m waiting", "12:00 w ringing", "21:00 a waiting", "- o waiting"]);
  assert.deepEqual(P.firstOf(items, "2026-12-27"), { title: "Sunday", kind: "medicine", hm: "08:00" });
});

test("the week: seven marks a reminder, oldest first", () => {
  const x = item({ days: [1, 2, 3, 4, 5] });      // Monday to Friday
  const logs = [{ self_id: "a", day: "2026-12-21", slot: "09:00", status: "done" }, { self_id: "a", day: "2026-12-21", slot: "21:00", status: "done" }, { self_id: "a", day: "2026-12-22", slot: "09:00", status: "done" },
    { self_id: "a", day: "2026-12-22", slot: "21:00", status: "missed" }, { self_id: "a", day: "2026-12-23", slot: "09:00", status: "missed" }, { self_id: "a", day: "2026-12-18", slot: "09:00", status: "skip" }];
  const w = P.weekRecord(logs, [x, item({ id: "once", repeat: "", times: [] }), item({ id: "p", paused: true })], DAY);
  assert.equal(w.length, 1);
  assert.deepEqual(w[0].marks.map((m) => m.mark), ["skip", "off", "off", "done", "part", "missed", "none"]);
  assert.equal(w[0].marks[0].day, "2026-12-18");
  assert.equal(w[0].marks[6].day, DAY);
});

test("the morning, mid-day and evening words: rule-made, short, signed", () => {
  const slots = P.todaySlots([item(), item({ id: "o", title: "बैंक में cash", kind: "", repeat: "", times: [] })], [{ self_id: "a", day: DAY, slot: "09:00", status: "done" }, { self_id: "a", day: DAY, slot: "21:00", status: "missed" }], DAY);
  const am = P.morningWord("Meera", slots);
  assert.match(am, /सुप्रभात/);
  assert.ok(am.includes("💊 सुबह 9:00 · दवा") && am.includes("📝 बैंक में cash") && am.endsWith("— Meera"));
  assert.equal(P.morningWord("Meera", []), "");
  assert.match(P.middayWord("Meera", slots), /1 हो गए, 1 बाकी/);
  const pm = P.eveningWord("Meera", slots, { title: "कसरत", kind: "exercise", hm: "06:30" });
  assert.ok(pm.includes("✅ हो गया: दवा") && pm.includes("⏳ रह गया: दवा") && pm.includes("🕘 अभी बाकी: बैंक में cash") && pm.includes("कल सबसे पहले: 🏃 सुबह 6:30 · कसरत") && pm.endsWith("— Meera"));
  const all = P.eveningWord("", P.todaySlots([item()], [{ self_id: "a", day: DAY, slot: "09:00", status: "done" }, { self_id: "a", day: DAY, slot: "21:00", status: "done" }], DAY), null);
  assert.ok(all.includes("आज सब पूरा किया: दवा (2)") && all.endsWith("— AI Manager"));
  assert.equal(P.eveningWord("x", [], null), "");
});

test("a reminder as it was said: the time is kept (launch list A1)", () => {
  const now = at(DAY, "10:00");
  // "remind me daily at 9 for my medicine"
  const a = P.selfFields({ title: "दवा", repeat: "daily", times: ["09:00"], kind: "medicine" }, now, true);
  assert.deepEqual(a.row, { title: "दवा", due_at: null, repeat: "daily", on_day: null, at_hour: 9, kind: "medicine", times: ["09:00"], days: [], until_day: null });
  assert.match(a.said, /^💊 लिख लिया: दवा \(रोज़ · सुबह 9:00\)$/);
  // "दिन में तीन बार 8, 2 और 9 बजे"
  const b = P.selfFields({ title: "दवा", repeat: "daily", times: ["21:00", "8:00", "14:00"], kind: "medicine" }, now, true);
  assert.deepEqual(b.row.times, ["08:00", "14:00", "21:00"]);
  assert.equal(b.row.at_hour, 8);
  // Before the migration: only the old columns, the first time's hour kept.
  const old = P.selfFields({ title: "दवा", repeat: "daily", times: ["09:30", "21:00"], kind: "medicine" }, now, false);
  assert.deepEqual(old.row, { title: "दवा", due_at: null, repeat: "daily", on_day: null, at_hour: 9 });
  assert.match(old.said, /रोज़ · सुबह 9:00\)$/);
  // Weekdays make it daily on those days; one weekday stays weekly; a month's day is kept under 29.
  assert.deepEqual(P.selfFields({ title: "Gym", days: [1, 4], times: ["07:00"], kind: "exercise" }, now, true).row, { title: "Gym", due_at: null, repeat: "daily", on_day: null, at_hour: 7, kind: "exercise", times: ["07:00"], days: [1, 4], until_day: null });
  assert.equal(P.selfFields({ title: "Gym", repeat: "weekly", days: [1, 4], times: ["07:00"] }, now, true).row.repeat, "daily");
  const w = P.selfFields({ title: "Stock", repeat: "weekly", days: [6], times: ["18:00"] }, now, true).row;
  assert.deepEqual([w.repeat, w.on_day, w.days], ["weekly", 6, []]);
  assert.equal(P.selfFields({ title: "Stock", repeat: "weekly" }, now, true).row.on_day, 4);            // said on a Thursday
  assert.equal(P.selfFields({ title: "Rent", repeat: "monthly", on_day: 31 }, now, true).row.on_day, 24);
  assert.equal(P.selfFields({ title: "Rent", repeat: "monthly", on_day: 5, times: ["10:00"] }, now, true).row.on_day, 5);
  // The last day: kept when it is today or later.
  assert.equal(P.selfFields({ title: "Course", repeat: "daily", times: ["08:00"], until: "2027-01-10" }, now, true).row.until_day, "2027-01-10");
  assert.equal(P.selfFields({ title: "Course", repeat: "daily", times: ["08:00"], until: "2026-01-10" }, now, true).row.until_day, null);
  // Once: the India time that was said, or a full moment from the screen; a bare clock time means its next coming.
  assert.equal(P.selfFields({ title: "Bank", due: "2026-12-25T10:00" }, now, true).row.due_at, "2026-12-25T04:30:00.000Z");
  assert.equal(P.selfFields({ title: "Bank", due: "2026-12-25T04:30:00.000Z" }, now, true).row.due_at, "2026-12-25T04:30:00.000Z");
  assert.equal(P.selfFields({ title: "Call", times: ["16:00"] }, now, true).row.due_at, new Date(at(DAY, "16:00")).toISOString());
  assert.equal(P.selfFields({ title: "Call", times: ["09:00"] }, now, true).row.due_at, new Date(at("2026-12-25", "09:00")).toISOString());
  const none = P.selfFields({ title: "Think", due: "" }, now, true);
  assert.equal(none.row.due_at, null);
  assert.match(none.said, /आपके काम की सूची में/);
  assert.match(P.selfFields({ title: "Bank", due: "2026-12-25T10:00" }, now, true).said, /कल सुबह 10:00 पर याद दिलाऊँगा/);
});
