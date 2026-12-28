import "server-only";
// The locked months of the books (docs/ca-books.md, lib/books-locks.ts) for every route that changes a paper: a bill, a purchase's GST, a
// debit note, an expense, a salary slip, a repair advance. Reads one small table; before migration 0144 there is no such table and so no
// locked month, and nothing here changes what those routes did before.
import { NextResponse } from "next/server";
import { buildBooks, newSetup, type Facts, type Say } from "@/lib/books";
import { isShut, lockedPaper, locksOf, type Locks } from "@/lib/books-locks";
import { sameUpTo } from "@/lib/books-months";
import { istDay } from "@/lib/jewellery-server";
import type { ExpenseRow } from "@/lib/mobile";
import { restAsService } from "@/lib/poster-server";

/** The table is not there: migration 0144 is not run yet. */
export const isOff = (r: { ok: boolean; status: number; text: string }) => !r.ok && (r.status === 404 || /PGRST205|42P01|schema cache/.test(r.text));
/** null = it could not be read just now. */
export async function locksFor(o: string): Promise<Locks | null> {
  const r = await restAsService<{ month: string; locked_at: string | null }[]>(`ms_book_months?owner_id=eq.${o}&locked_at=not.is.null&select=month,locked_at&order=month&limit=1000`).catch(() => null);
  return !r || (!r.ok && !isOff(r)) ? null : locksOf(r.ok && Array.isArray(r.data) ? r.data : []);
}
export const notSavedNow = () => NextResponse.json({ error: "Could not save. Try again.", hi: "Save नहीं हुआ। दोबारा कोशिश करें।" }, { status: 502 });
const no = (s: Say) => NextResponse.json({ error: s.en, hi: s.hi }, { status: 409 });
/** The answer that stops a change of papers in a locked month; null = go on. `written`: a paper written after the lock counts later. */
export async function stopLocked(o: string, papers: { day: string; written?: string | null }[], how?: Say): Promise<NextResponse | null> {
  const k = await locksFor(o); if (!k) return notSavedNow();
  const p = papers.find((x) => isShut(k, x.day, x.written)); return p ? no(lockedPaper(p.day, how)) : null;
}

type Slip = Facts["slips"][number];
/** Would a salary slip, changed like this, move a locked month? Asked of the engine itself, with books that know only this slip. */
export function slipMoves(k: Locks, was: Slip | null, now: Slip | null, expense: { was: ExpenseRow | null; now: ExpenseRow | null }, today: string): boolean {
  if (!k.to) return false;
  const books = (x: Slip | null, e: ExpenseRow | null) => buildBooks({ setup: { ...newSetup(today), begin: "2000-04-01" }, stateCode: "", today, bills: [], purchases: [], papers: [], expenses: e ? [e] : [], jobs: [], slips: x ? [x] : [], items: [], accounts: [], vouchers: [], opening: [], moved: {}, locks: k });
  return !sameUpTo(books(was, expense.was), books(now, expense.now), k.to);
}
/** The same for the route of the salary slips (api/biz): reads the locks and the slip's expense. `next` null = the slip is removed. */
export async function stopSlip(o: string, was: Slip, next: Slip | null): Promise<NextResponse | null> {
  const k = await locksFor(o); if (!k) return notSavedNow(); if (!k.to) return null;
  const id = typeof was.data?.expenseId === "string" ? was.data.expenseId : "", r = /^[0-9a-f-]{36}$/i.test(id) ? await restAsService<ExpenseRow[]>(`ms_expenses?id=eq.${id}&owner_id=eq.${o}&select=id,day,category,amount_paise,mode,note,store,created_by,created_by_name,created_at&limit=1`) : null; if (r && !r.ok) return notSavedNow();
  const had = r?.data?.[0] ?? null, today = istDay(), paid = next?.status === "paid", now = new Date().toISOString();
  // Marked as paid: the route writes the expense with today's date. Back to "to pay": it takes it out again.
  const after = !next || !paid ? null : had ?? ({ id: "00000000-0000-4000-8000-000000000001", day: today, category: "salary", amount_paise: 1, mode: "cash", note: "", store: "", created_by: o, created_by_name: "", created_at: now } as ExpenseRow);
  const slip = next && { ...next, data: { ...next.data, ...(after ? { expenseId: after.id } : { expenseId: "" }) } };
  return slipMoves(k, was, slip as Slip | null, { was: had, now: after }, today) ? no(lockedPaper(k.to)) : null;
}
