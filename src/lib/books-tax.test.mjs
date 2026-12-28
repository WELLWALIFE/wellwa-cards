// The income-tax figures of the books (lib/books-tax.ts, rates in lib/books-law.ts) against worked answers: ICAI's own example (12,18,000 in
// the new regime = 18,720), and sums done by hand from the Finance Act, 2026.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const T = await jiti.import("./books-tax.ts"), LAW = await jiti.import("./books-law.ts");
const rs = (n) => n * 100, of = (income, as, person) => { const t = T.taxOn(rs(income), as, person); return [t.tax, t.rebate, t.surcharge, t.cess, t.total].map((p) => p / 100); };

test("a person: slabs, rebate, the narrow band above 12 lakh, surcharge with its relief", () => {
  assert.deepEqual(of(1200000, "new", true), [60000, 60000, 0, 0, 0]);
  assert.deepEqual(of(1218000, "new", true), [62700, 44700, 0, 720, 18720]);
  assert.deepEqual(of(1300000, "new", true), [75000, 0, 0, 3000, 78000]);
  assert.deepEqual(of(2000000, "new", true), [200000, 0, 0, 8000, 208000]);
  assert.deepEqual(of(5010000, "new", true), [1083000, 0, 7000, 43600, 1133600]);
  assert.deepEqual(of(6000000, "new", true), [1380000, 0, 138000, 60720, 1578720]);
  assert.deepEqual(of(500000, "old", true), [12500, 12500, 0, 0, 0]);
  assert.deepEqual(of(1000000, "old", true), [112500, 0, 0, 4500, 117000]);
  assert.equal(of(1000000, "old60", true)[4], 114400); assert.equal(of(1000000, "old80", true)[4], 104000);
  assert.equal(of(1200000, "new", false)[4], 62400, "an HUF gets no rebate"); assert.deepEqual(of(-5, "new", true), [0, 0, 0, 0, 0]);
});
test("a firm and a company", () => {
  assert.deepEqual(of(1000000, "firm"), [300000, 0, 0, 12000, 312000]); assert.deepEqual(of(10050000, "firm"), [3015000, 0, 35000, 122000, 3172000]);
  assert.deepEqual(of(12000000, "firm"), [3600000, 0, 432000, 161280, 4193280]); assert.deepEqual(of(1000000, "co25"), [250000, 0, 0, 10000, 260000]);
  assert.deepEqual(of(12000000, "co25"), [3000000, 0, 210000, 128400, 3338400]); assert.deepEqual(of(1000000, "co22"), [220000, 0, 22000, 9680, 251680]);
});
test("tax never falls when the income grows, and never grows faster than the income in a band of relief", () => {
  for (const as of ["new", "old", "old60", "old80", "firm", "co25", "co30", "co22", "co15"]) for (const at of [2.5, 5, 12, 50, 100, 200, 500, 1000]) {
    let last = -1; for (let i = -3; i <= 40; i++) { const x = at * 100000 + i * 2500, t = T.taxOn(rs(x), as, true); assert.ok(t.total >= last, `${as} ${x}`); if (last >= 0 && i > 0) assert.ok(t.total - last <= rs(2500) * 1.05 || (as === "old" && at === 5) || (as === "old60" && at === 5) || (as === "old80" && at === 5), `${as} ${x}: ${t.total - last}`); last = t.total; }
  }
});
test("a salary: nothing up to 12,75,000 a year", () => {
  assert.equal(T.SALARY_FREE, rs(1275000)); assert.equal(T.salaryTax(rs(1275000)), 0); assert.ok(T.salaryTax(rs(1276000)) > 0); assert.equal(T.salaryTax(rs(1560000)), rs(106860), "14,85,000 after the standard deduction: 1,02,750 and 4 % on it");
  assert.equal(T.salaryTax(rs(50000)), 0); assert.equal(T.round10(rs(12344)), rs(12340)); assert.equal(T.round10(rs(12345)), rs(12350));
});
test("every figure of law has its source and the day it was read", () => {
  for (const s of [...Object.values(LAW.LAW), ...Object.values(LAW.TDS_LAW), ...Object.values(LAW.TAX_LAW), ...Object.values(LAW.CO_LAW)]) { assert.match(s.url, /^https:\/\//); assert.match(s.read, /^2026-\d\d-\d\d$/); assert.ok(["official", "two"].includes(s.how)); }
  const codes = LAW.TDS_KINDS.flatMap((k) => (k.code ? [k.code.own, k.code.other] : [])); for (const no of ["1007", "1010", "1025", "1036"]) assert.ok(!codes.includes(no), `${no} stands in no official list`);
  assert.equal(new Set(LAW.TDS_KINDS.map((k) => k.key)).size, LAW.TDS_KINDS.length); assert.equal(new Set(LAW.TCS_KINDS.map((k) => k.code)).size, LAW.TCS_KINDS.length); assert.ok(LAW.TDS_KINDS.every((k) => (k.form === "140") === !!k.code && k.hi && k.en && k.at));
  assert.equal(LAW.FILE_STATES.length, 36); assert.equal(new Set(LAW.FILE_STATES.map((s) => s.gst)).size, 36); assert.equal(LAW.FILE_STATES.find((s) => s.name === "Haryana").no, "12"); assert.equal(LAW.FILE_STATES.find((s) => s.name === "Maharashtra").no, "19"); assert.ok(!LAW.FILE_STATES.some((s) => s.no === "08"));
  assert.deepEqual([200, 100, 2000].map(LAW.tcsNoPan), [500, 500, 2000]);
});
