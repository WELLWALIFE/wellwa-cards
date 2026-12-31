// node --test src/lib/jewellery-undo.test.mjs — taking back the last girvi payment / scheme instalment, and what it does to the sums.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const U = await jiti.import("./jewellery-undo.ts");
const F = await jiti.import("./jewellery-finance.ts");

// 31 Dec 2026, 11:00 and 16:00 in India; 30 Dec 2026, 23:50 in India (18:20 UTC).
const AM = "2026-12-31T05:30:00.000Z", PM = "2026-12-31T10:30:00.000Z", YDAY = "2026-12-30T18:20:00.000Z";
const pay = (at, paise, more = {}) => ({ mode: "cash", paise, ref: "", at, ...more });

test("only the newest payment, only on its own India day", () => {
  assert.equal(U.undoable([], "2026-12-31"), null);
  assert.equal(U.undoable(null, "2026-12-31"), null);
  assert.equal(U.undoable([pay(YDAY, 100)], "2026-12-31"), null);                 // written yesterday night
  assert.equal(U.undoable([pay(YDAY, 100)], "2026-12-30").paise, 100);
  assert.equal(U.undoable([pay(AM, 100), pay(PM, 200)], "2026-12-31").paise, 200);
  assert.equal(U.undoable([pay(PM, 200), pay(YDAY, 100)], "2026-12-31").paise, 200); // order in the list does not matter
  // 00:10 India time on 1 Jan is still 31 Dec in UTC: it belongs to 1 Jan.
  assert.equal(U.undoable([pay("2026-12-31T18:40:00.000Z", 100)], "2026-12-31"), null);
  assert.equal(U.undoable([pay("2026-12-31T18:40:00.000Z", 100)], "2027-01-01").paise, 100);
});

test("undo removes exactly one payment, and refuses a second tap or an old one", () => {
  const list = [pay(YDAY, 100), pay(AM, 200), pay(PM, 300)];
  const r = U.undoLast(list, "2026-12-31", PM);
  assert.equal(r.ok, true); assert.equal(r.removed.paise, 300);
  assert.deepEqual(r.payments.map((p) => p.paise), [100, 200]);
  assert.equal(list.length, 3);                                                   // the list given is not changed
  assert.deepEqual(U.undoLast(r.payments, "2026-12-31", PM), { ok: false, why: "changed" });   // the same tap again
  assert.deepEqual(U.undoLast(list, "2026-12-31", ""), { ok: false, why: "changed" });
  assert.deepEqual(U.undoLast([], "2026-12-31", PM), { ok: false, why: "none" });
  assert.deepEqual(U.undoLast([pay(YDAY, 100)], "2026-12-31", YDAY), { ok: false, why: "day" });
  // Two payments at the same moment: the one written later goes.
  const two = U.undoLast([pay(PM, 1), pay(PM, 2)], "2026-12-31", PM);
  assert.deepEqual(two.payments.map((p) => p.paise), [1]);
});

test("the note keeps what was removed, why and by whom; a later close keeps those lines", () => {
  const line = U.undoLine({ paise: 200000, mode: "cash" }, "  typed | twice ", "Ravi", "2026-12-31");
  assert.equal(line, "↩ ₹2,000 cash removed on 2026-12-31: typed / twice (Ravi)");
  assert.equal(U.undoLine({ paise: 12345, mode: "upi" }, "x", "", "2026-12-31"), "↩ ₹123.45 upi removed on 2026-12-31: x (Owner)");
  const note = U.addUndo("", line);
  assert.equal(note, line);
  const note2 = U.addUndo(note, U.undoLine({ paise: 100, mode: "upi" }, "wrong member", "Ravi", "2026-12-31"));
  assert.equal(U.undoLines(note2).length, 2);
  const closed = U.keepUndo(note2, "Pieces returned to the customer — Ravi");
  assert.ok(closed.startsWith("Pieces returned to the customer — Ravi | ↩ "));
  assert.equal(U.undoLines(closed).length, 2);
  assert.equal(U.keepUndo(closed, "Bill J/1 cancelled — open again").split(" | ").length, 3);   // the old close line goes, the undo lines stay
  assert.equal(U.keepUndo("", "Closed"), "Closed");
  assert.equal(U.keepUndo(null, "Closed"), "Closed");
  assert.equal(U.cleanReason("a\n b ↩ c"), "a b / c");
});

test("girvi: after the undo the loan stands exactly as before the wrong payment", () => {
  const g = { loan_paise: 10000000, rate_bp: 150, min_days: 30, start_day: "2026-10-01", due_day: "2027-04-01", payments: [pay("2026-11-15T06:00:00.000Z", 500000, { interest: 221918, principal: 278082 })] };
  const before = F.girviState(g, "2026-12-31");
  const sp = F.splitPayment(300000, before);
  const wrong = { ...g, payments: [...g.payments, pay(PM, 300000, sp)] };
  assert.notDeepEqual(F.girviState(wrong, "2026-12-31"), before);
  const r = U.undoLast(wrong.payments, "2026-12-31", PM);
  assert.deepEqual(F.girviState({ ...g, payments: r.payments }, "2026-12-31"), before);
  assert.deepEqual(F.girviState({ ...g, payments: r.payments }, "2027-02-10"), F.girviState(g, "2027-02-10"));
});

test("scheme: after the undo the member stands exactly as before the wrong instalment", () => {
  const s = { plan: { key: "p11", name: "11 + 1", months: 11, monthlyPaise: 200000, bonusPaise: 200000, on: true }, start_day: "2026-10-05", payments: [pay("2026-10-05T06:00:00.000Z", 200000), pay("2026-11-05T06:00:00.000Z", 200000)] };
  const before = F.schemeState(s, "2026-12-31");
  const wrong = { ...s, payments: [...s.payments, pay(PM, 2000000)] };
  assert.equal(F.schemeState(wrong, "2026-12-31").installments, 11);
  const r = U.undoLast(wrong.payments, "2026-12-31", PM);
  assert.deepEqual(F.schemeState({ ...s, payments: r.payments }, "2026-12-31"), before);
});
