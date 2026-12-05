// Run: node --test src/lib/module-batches.test.mjs
// Modules C — Batches / timetable: what the owner types is cleaned before it is stored; days into a fixed week, times as typed,
// seats only when the owner gave a number. Nothing counted, nothing made up.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const b = await jiti.import("./module-batches.ts");
const sm = await jiti.import("./site-modules.ts");

test("cleanDays: English, Hindi, ranges, lists, every day, weekends", () => {
  assert.deepEqual(b.cleanDays("Mon–Sat"), ["mon", "tue", "wed", "thu", "fri", "sat"]);
  assert.deepEqual(b.cleanDays("Mon, Wed, Fri"), ["mon", "wed", "fri"]);
  assert.deepEqual(b.cleanDays("tue & thursday"), ["tue", "thu"]);
  assert.deepEqual(b.cleanDays("Monday to Friday"), ["mon", "tue", "wed", "thu", "fri"]);
  assert.deepEqual(b.cleanDays("Sat - Mon"), ["mon", "sat", "sun"]);
  assert.deepEqual(b.cleanDays("सोम-शनि"), ["mon", "tue", "wed", "thu", "fri", "sat"]);
  assert.deepEqual(b.cleanDays("सोमवार से शुक्रवार तक"), ["mon", "tue", "wed", "thu", "fri"]);
  assert.deepEqual(b.cleanDays("शनिवार, रविवार"), ["sat", "sun"]);
  assert.deepEqual(b.cleanDays("रोज़"), b.DAY_KEYS);
  assert.deepEqual(b.cleanDays("Daily"), b.DAY_KEYS);
  assert.deepEqual(b.cleanDays("Weekends"), ["sat", "sun"]);
  assert.deepEqual(b.cleanDays(["sun", "mon", "mon", "x", 3, null]), ["mon", "sun"]);
  assert.deepEqual(b.cleanDays("monthly"), []);
  assert.deepEqual(b.cleanDays(undefined), []);
});

test("cleanBatches: name required, caps, seats only as a typed number, list kept while off", () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({ name: ` Batch ${i} `, days: "Mon-Fri", time: " 6:00  am ", seats: i === 0 ? "5" : i === 1 ? "full" : i === 2 ? 0 : i === 3 ? "१२" : i === 4 ? 5000 : undefined, fee: i === 0 ? "₹1,500 / month" : "", junk: 1 }));
  const out = b.cleanBatches({ on: true, rows: [{ name: "" }, null, ...rows] });
  assert.equal(out.on, true);
  assert.equal(out.rows.length, b.BATCHES_MAX);
  assert.deepEqual(out.rows[0], { name: "Batch 0", days: ["mon", "tue", "wed", "thu", "fri"], time: "6:00 am", seats: 5, fee: "₹1,500 / month" });
  assert.equal("seats" in out.rows[1], false);
  assert.equal(out.rows[2].seats, 0);
  assert.equal(out.rows[3].seats, 12);
  assert.equal("seats" in out.rows[4], false);
  assert.equal("junk" in out.rows[0], false);
  assert.deepEqual(b.cleanBatches({ on: false, rows: [{ name: "A", days: [], time: "" }] }), { on: false, rows: [{ name: "A", days: [], time: "" }] });
  for (const v of [undefined, null, [], "x", { on: false }, { on: false, rows: [{ name: " " }] }]) assert.equal(b.cleanBatches(v), null, JSON.stringify(v));
  assert.deepEqual(b.cleanBatches({ on: true }), { on: true, rows: [] });
  assert.equal(b.cleanBatch({ name: "x".repeat(90), time: "t".repeat(90) }).name.length, 60);
});

test("through cleanModules and moduleLive (the save path and the page)", () => {
  const m = sm.cleanModules({ batches: { on: true, rows: [{ name: "Morning yoga", days: "रोज़", time: "सुबह 6 बजे" }] }, other: 1 });
  assert.deepEqual(m, { batches: { on: true, rows: [{ name: "Morning yoga", days: b.DAY_KEYS, time: "सुबह 6 बजे" }] } });
  assert.equal(sm.moduleLive(m, "batches"), true);
  assert.equal(sm.moduleLive({ batches: { on: true, rows: [] } }, "batches"), false);
  assert.equal(sm.moduleLive({ batches: { on: false, rows: [{ name: "A", days: [], time: "" }] } }, "batches"), false);
  assert.equal(sm.moduleLive({}, "batches"), false);
});

test("timeKey and batchesByDay: earliest first, unreadable times keep the owner's order at the end", () => {
  assert.equal(b.timeKey("6:00 am"), 360);
  assert.equal(b.timeKey("6 PM"), 1080);
  assert.equal(b.timeKey("6–7 pm"), 1080);
  assert.equal(b.timeKey("18:30"), 1110);
  assert.equal(b.timeKey("12 pm"), 720);
  assert.equal(b.timeKey("12:30 am"), 30);
  assert.equal(b.timeKey("शाम 5:30 बजे"), 1050);
  assert.equal(b.timeKey("सुबह ६ बजे"), 360);
  assert.equal(b.timeKey("दोपहर 2 बजे"), 840);
  assert.equal(b.timeKey("after school"), 9999);
  const rows = [
    { name: "Evening", days: ["mon", "wed"], time: "6 pm" },
    { name: "Ask", days: ["mon"], time: "after school" },
    { name: "Morning", days: ["mon", "sat"], time: "7:00 am" },
    { name: "Early", days: ["wed"], time: "5:30 am" },
  ];
  const by = b.batchesByDay(rows);
  assert.deepEqual(by.mon.map((r) => r.batch.name), ["Morning", "Evening", "Ask"]);
  assert.deepEqual(by.wed.map((r) => r.batch.name), ["Early", "Evening"]);
  assert.deepEqual(by.sat.map((r) => r.i), [2]);
  assert.deepEqual(by.sun, []);
});

test("labels and the WhatsApp line name the batch, in the page's language", () => {
  assert.equal(b.daysLabel(["mon", "tue", "wed", "thu", "fri", "sat"], false), "Mon–Sat");
  assert.equal(b.daysLabel(["mon", "wed", "fri"], false), "Mon, Wed, Fri");
  assert.equal(b.daysLabel(["mon", "tue", "thu", "fri", "sat"], false), "Mon, Tue, Thu–Sat");
  assert.equal(b.daysLabel(b.DAY_KEYS, true), "रोज़");
  assert.equal(b.daysLabel(["sat", "sun"], true), "शनि, रवि");
  assert.equal(b.seatsLabel(undefined, false), "");
  assert.equal(b.seatsLabel(0, false), "Batch full");
  assert.equal(b.seatsLabel(1, false), "1 seat left");
  assert.equal(b.seatsLabel(4, true), "4 सीट बाकी");
  assert.equal(b.joinText({ name: "JEE Morning", days: ["mon", "tue", "wed", "thu", "fri", "sat"], time: "7–9 am" }, "TEST Academy", false),
    `Hi TEST Academy, I'd like to join the "JEE Morning" batch (Mon–Sat, 7–9 am). Is there a seat?`);
  assert.equal(b.joinText({ name: "योग", days: [], time: "" }, "TEST योग", true), `नमस्ते TEST योग, मुझे "योग" बैच में जुड़ना है। क्या जगह है?`);
});
