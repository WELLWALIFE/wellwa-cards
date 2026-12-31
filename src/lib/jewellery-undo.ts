// Shubhora Jewellery: taking back the LAST payment of a girvi loan or the LAST instalment of a gold scheme when it was typed
// wrong (final review A11). Pure functions, tested in jewellery-undo.test.mjs.
//
// Rules: only the newest payment, only on the India day it was written, only by the owner (the routes check the owner), with a
// reason. The payment leaves the list, so every figure is worked out again by the same maths as before (girviState,
// schemeState, the reports) as if it was never typed. What was removed, why and by whom is kept as a line in the row's note
// (close_note), marked with "↩"; a later close or use on a bill keeps those lines (keepUndo).

export const UNDO_MARK = "↩";
const SEP = " | ";

/** The India date of a moment: "2026-12-31". */
const istDay = (iso: string) => new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 10);

type Paid = { at: string; paise: number; mode: string };

/** The newest payment (by its time; of two at the same moment, the one written later). */
export function lastPayment<P extends Paid>(payments: P[] | null | undefined): { index: number; payment: P } | null {
  const list = payments ?? [];
  let best = -1;
  for (let i = 0; i < list.length; i++) if (list[i]?.at && (best < 0 || list[i].at >= list[best].at)) best = i;
  return best < 0 ? null : { index: best, payment: list[best] };
}

/** The payment that can be taken back today, or null (none, or the newest one is from another day). */
export function undoable<P extends Paid>(payments: P[] | null | undefined, today: string): P | null {
  const last = lastPayment(payments);
  return last && istDay(last.payment.at) === today ? last.payment : null;
}

export type UndoResult<P> = { ok: true; payments: P[]; removed: P } | { ok: false; why: "none" | "day" | "changed" };
/**
 * The list without its newest payment. `expectAt` is the time of the payment the person saw on the screen: when the newest one
 * is another (a second tap, or somebody took a payment meanwhile) nothing is removed ("changed").
 */
export function undoLast<P extends Paid>(payments: P[] | null | undefined, today: string, expectAt: string): UndoResult<P> {
  const last = lastPayment(payments);
  if (!last) return { ok: false, why: "none" };
  if (!expectAt || last.payment.at !== expectAt) return { ok: false, why: "changed" };
  if (istDay(last.payment.at) !== today) return { ok: false, why: "day" };
  return { ok: true, payments: (payments ?? []).filter((_, i) => i !== last.index), removed: last.payment };
}

/** The reason as typed, on one line, without the marks the note uses. */
export const cleanReason = (v: unknown) => String(v ?? "").replace(/[|↩]/g, "/").replace(/\s+/g, " ").trim().slice(0, 120);

const rupees = (paise: number) => `₹${(Math.abs(paise) / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** One line for the note: "↩ ₹2,000 cash removed on 2026-12-31: typed twice (Ravi)". */
export function undoLine(removed: Pick<Paid, "paise" | "mode">, reason: string, by: string, today: string): string {
  return `${UNDO_MARK} ${rupees(removed.paise)} ${removed.mode} removed on ${today}: ${cleanReason(reason)} (${cleanReason(by) || "Owner"})`;
}

/** The undo lines kept in a note. */
export const undoLines = (note: string | null | undefined) => String(note ?? "").split(SEP).map((s) => s.trim()).filter((s) => s.startsWith(UNDO_MARK));

/** The note with one more undo line at its end. */
export const addUndo = (note: string | null | undefined, line: string) => [String(note ?? "").trim(), line].filter(Boolean).join(SEP);

/** A new note (a close, an auction, "used on bill") that keeps the undo lines of the old one. */
export const keepUndo = (oldNote: string | null | undefined, next: string) => [next.trim(), ...undoLines(oldNote)].filter(Boolean).join(SEP);
