// Day close, the server half: is the table there, and the cash facts of one day (see lib/day-close.ts).
import { restAsService } from "@/lib/poster-server";
import { BILL_COLS, dayClose, type BillRow, type DayClose } from "@/lib/mobile";
import type { Payment } from "@/lib/jewellery";
import { addAdvances, type PaperRow } from "@/lib/papers";
import { openAdvances } from "@/lib/papers-server";
import { CLOSE_COLS, supplierCash, type CloseRow } from "@/lib/day-close";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const ist = (iso: string) => new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 10);

/** Has migration 0159 run? Asked once in five minutes. Until it has, the purchase screens keep no payment mode and there is no close. */
let seen = { at: 0, ok: false };
export async function closeReady(): Promise<boolean> {
  if (Date.now() - seen.at < 300_000 && seen.at) return seen.ok;
  const r = await restAsService<unknown[]>("ms_day_close?select=day&limit=1").catch(() => ({ data: null as unknown[] | null }));
  seen = { at: Date.now(), ok: Array.isArray(r.data) };
  return seen.ok;
}

export type DayFacts = { money: DayClose["money"]; cashIn: number; expenses: number; suppliers: number };
/** The whole shop's cash of one day: in from bills, udhaar and advances; out on expenses and to suppliers. */
export async function dayFacts(ownerId: string, day: string): Promise<DayFacts> {
  const from = new Date(`${day}T00:00:00+05:30`).toISOString(), to = new Date(Date.parse(from) + 86_400_000).toISOString();
  const [bills, adv, jobs, exp, vouchers, bought] = await Promise.all([
    restAsService<BillRow[]>(`ms_bills?owner_id=eq.${ownerId}&kind=in.(sale,return)&updated_at=gte.${encodeURIComponent(from)}&select=${BILL_COLS}&limit=5000`),
    openAdvances(ownerId, "", from),
    restAsService<{ payments: Payment[] | null; bill_id: string | null }[]>(`ms_jobs?owner_id=eq.${ownerId}&updated_at=gte.${encodeURIComponent(from)}&select=payments,bill_id&limit=3000`).catch(() => ({ data: null })),
    restAsService<{ amount_paise: number }[]>(`ms_expenses?owner_id=eq.${ownerId}&day=eq.${day}&mode=eq.cash&select=amount_paise&limit=2000`),
    // A payment voucher to a supplier (an expense's voucher is the expense itself, counted above).
    restAsService<Pick<PaperRow, "total_paise" | "meta">[]>(`ms_papers?owner_id=eq.${ownerId}&kind=eq.voucher&status=neq.cancelled&expense_id=is.null&created_at=gte.${encodeURIComponent(from)}&created_at=lt.${encodeURIComponent(to)}&select=total_paise,meta&limit=2000`).catch(() => ({ data: null })),
    restAsService<{ pays: unknown; status: string }[]>(`ms_purchases?owner_id=eq.${ownerId}&pays=cs.${encodeURIComponent(JSON.stringify([{ day }]))}&select=pays,status&limit=2000`).catch(() => ({ data: null })),
  ]);
  const close = addAdvances(dayClose(list(bills), day), adv, day);
  // An advance on a repair job that has no bill yet is money of the day it came.
  for (const j of list(jobs)) if (!j.bill_id) for (const p of j.payments ?? []) if (p.at && ist(p.at) === day && p.paise) close.money[p.mode] = (close.money[p.mode] ?? 0) + p.paise;
  return {
    money: close.money, cashIn: close.money.cash ?? 0,
    expenses: list(exp).reduce((a, e) => a + Number(e.amount_paise || 0), 0),
    suppliers: supplierCash(list(bought), day) + list(vouchers).reduce((a, v) => a + ((v.meta?.mode ?? "cash") === "cash" ? Number(v.total_paise || 0) : 0), 0),
  };
}
export async function closesOf(ownerId: string, limit = 40): Promise<CloseRow[]> {
  return list(await restAsService<CloseRow[]>(`ms_day_close?owner_id=eq.${ownerId}&select=${CLOSE_COLS}&order=day.desc&limit=${limit}`));
}
