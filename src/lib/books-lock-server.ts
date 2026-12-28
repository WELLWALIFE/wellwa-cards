import "server-only";
// The locked months of the books (docs/ca-books.md, lib/books-locks.ts) for every route that changes a paper: a bill, a purchase's GST, a
// debit note, an expense, a salary slip, a repair advance. Reads one small table; before migration 0144 there is no such table and so no
// locked month, and nothing here changes what those routes did before.
import { NextResponse } from "next/server";
import { buildBooks, newSetup, partyBook, type Facts, type Say } from "@/lib/books";
import { addDays } from "@/lib/books-assets";
import { isShut, lockedDay, lockedPaper, locksOf, monthSay, type Locks } from "@/lib/books-locks";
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
/** Would a salary slip, changed like this, move a locked month? Asked of the engine itself, with books that know only this slip. They take
 *  its advance as given: the lock keeps what the slip took of it, so a changed slip would say something else than the books. */
export function slipMoves(k: Locks, was: Slip | null, now: Slip | null, expense: { was: ExpenseRow | null; now: ExpenseRow | null }, today: string): boolean {
  if (!k.to) return false;
  const given = [was, now].flatMap((x) => { const who = x && { name: x.person, phone: x.phone }; return who ? [{ acc: "staff_adv", party: partyBook("e", [who]).keyOf(who), p: 1e12 }] : []; });
  const books = (x: Slip | null, e: ExpenseRow | null) => buildBooks({ setup: { ...newSetup(today), begin: "2000-04-01" }, stateCode: "", today, bills: [], purchases: [], papers: [], expenses: e ? [e] : [], jobs: [], slips: x ? [x] : [], items: [], accounts: [], vouchers: [], opening: given, moved: {}, locks: { to: k.to, at: k.at } });
  return !sameUpTo(books(was, expense.was), books(now, expense.now), k.to);
}
/** An expense is removed that is the payment of a salary slip: without it the slip counts as paid on the last day of its month, and that can be a locked one. */
export async function stopPayment(o: string, e: ExpenseRow): Promise<NextResponse | null> {
  if (e.category !== "salary") return null;
  const k = await locksFor(o); if (!k) return notSavedNow(); if (!k.to) return null;
  const r = await restAsService<Slip[]>(`biz_records?owner_id=eq.${o}&kind=eq.salary&data->>expenseId=eq.${e.id}&select=id,title,person,phone,day,status,data,created_at&limit=1`); if (!r.ok) return notSavedNow();
  const s = r.data?.[0]; if (!s || !slipMoves(k, s, s, { was: e, now: null }, istDay())) return null; const m = monthSay(k.to.slice(0, 7));
  return no({ en: `This is the payment of a salary slip, and the books are locked up to ${m.en}. Set the slip back to “To pay” under Salary slips instead: this expense goes with it.`, hi: `यह एक salary slip का payment है, और ${m.hi} तक का हिसाब बंद (lock) है। इसकी जगह Salary slip में जाकर slip को “देना है” पर करें: यह ख़र्च उसके साथ हट जाएगा।` });
}
/** The first moment after the locked days, as the database compares it. */
const after = (k: Locks) => new Date(`${addDays(k.to, 1)}T00:00:00+05:30`).toISOString();
const BILLS = "kind=in.(sale,return)&status=neq.cancelled";
/** Goods or a service: the books follow the item, so an item that is on bills of locked months stays what it was. */
export async function stopKind(o: string, item: string): Promise<NextResponse | null> {
  const k = await locksFor(o); if (!k) return notSavedNow(); if (!k.to) return null;
  const r = await restAsService<{ id: string }[]>(`ms_bills?owner_id=eq.${o}&${BILLS}&created_at=lt.${after(k)}&lines=cs.${encodeURIComponent(JSON.stringify([{ itemId: item }]))}&select=id&limit=1`); if (!r.ok) return notSavedNow(); if (!r.data?.length) return null;
  return no({ en: "This item is on bills of months that are locked in the books, so it cannot change between goods and a service any more. Add a new item of the right kind and use that from now on.", hi: "यह item उन महीनों के बिलों पर है जिनका हिसाब बंद (lock) है, इसलिए यह अब माल से service (या service से माल) नहीं हो सकता। सही तरह का नया item जोड़ें और अब से उसे काम में लें।" });
}
/** Another state of the shop turns CGST and SGST into IGST, or back, on every bill to a customer of one of the two states: the bills do not keep the split. */
export async function stopState(o: string, was: string, now: string): Promise<NextResponse | null> {
  if (was === now) return null; const k = await locksFor(o); if (!k) return notSavedNow(); if (!k.to) return null;
  const which = was && now ? `customer_state=in.(${was},${now})` : `customer_state=neq.&and=(customer_state.neq.${was || now})`;
  const r = await restAsService<{ id: string }[]>(`ms_bills?owner_id=eq.${o}&${BILLS}&gst_on=is.true&created_at=lt.${after(k)}&${which}&select=id&limit=1`); if (!r.ok) return notSavedNow(); if (!r.data?.length) return null; const d = lockedDay(k);
  return no({ en: `With another state the GST on bills of locked months would move between IGST and CGST + SGST. ${d.en.replace(/ Choose .*$/, "")} Ask your CA: the months have to be opened again first.`, hi: `State बदलने से बंद महीनों के बिलों का GST, IGST और CGST + SGST के बीच बदल जाएगा। ${d.hi.replace(/ उसके बाद की .*$/, "")} अपने CA से पूछें: पहले वे महीने दोबारा खोलने होंगे।` });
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
