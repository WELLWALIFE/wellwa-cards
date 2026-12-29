// AI Manager: reads Shubhora's own books of one account (bills, purchases, stock, expenses, CRM). Figures and work: ai-manager-biz-calc.ts.
// A table an account does not use is simply empty. Server only, read only.
import { restAsService } from "@/lib/poster-server";
import { prevMonth } from "@/lib/ai-manager-calc";
import type { BizRaw } from "@/lib/ai-manager-biz-calc";

const enc = encodeURIComponent;
/** The database hands out at most 1000 rows at a time: read on, up to five pages. */
async function pages<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < 5; i += 1) {
    const r = await restAsService<T[]>(`${path}&limit=1000&offset=${i * 1000}`).catch(() => ({ data: null }));
    const rows = Array.isArray(r.data) ? r.data : [];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

export async function loadBiz(ownerId: string, day: string): Promise<BizRaw> {
  const own = `owner_id=eq.${ownerId}`, first = `${prevMonth(day.slice(0, 7))}-01`, since = enc(`${first}T00:00:00+05:30`), now = enc(new Date().toISOString());
  const person = "tags=not.cs.%7Bpersonal%7D", year = enc(new Date(Date.now() - 365 * 86_400_000).toISOString());
  const [bills, unpaid, purchases, items, units, expenses, recent, late, todos, sales, quotes, batches] = await Promise.all([
    pages<BizRaw["bills"][number]>(`ms_bills?${own}&kind=in.(sale,return)&status=neq.cancelled&created_at=gte.${since}&order=created_at.desc,id&select=id,kind,code,customer_name,customer_phone,lines,total_paise,balance_paise,profit_paise,due_date,created_at`),
    pages<BizRaw["unpaid"][number]>(`ms_bills?${own}&kind=eq.sale&status=eq.open&balance_paise=gt.0&order=created_at.desc,id&select=id,code,customer_name,customer_phone,balance_paise,due_date,created_at`),
    pages<BizRaw["purchases"][number]>(`ms_purchases?${own}&status=neq.cancelled&created_at=gte.${year}&order=created_at.desc,id&select=id,supplier_name,total_paise,paid_paise,bill_date,created_at,status,lines`),
    pages<BizRaw["items"][number]>(`ms_items?${own}&active=is.true&order=name.asc,id&select=id,name,brand,model,variant,kind,qty,low_qty,serial`),
    pages<BizRaw["units"][number]>(`ms_units?${own}&status=eq.in_stock&order=id&select=item_id`),
    pages<BizRaw["expenses"][number]>(`ms_expenses?${own}&day=gte.${first}&order=day.desc,id&select=day,category,amount_paise,note`),
    pages<BizRaw["leads"][number]>(`leads?${own}&${person}&created_at=gte.${since}&order=created_at.desc,id&select=id,name,phone,status,created_at,next_follow_up`),
    pages<BizRaw["leads"][number]>(`leads?${own}&${person}&created_at=lt.${since}&status=not.in.(converted,won,lost)&next_follow_up=lt.${now}&order=created_at.desc,id&select=id,name,phone,status,created_at,next_follow_up`),
    pages<BizRaw["todos"][number]>(`crm_tasks?${own}&done_at=is.null&due_at=lt.${now}&source=in.(manual,ai)&order=due_at.desc,id&select=title,due_at,lead:leads(name)`),
    pages<BizRaw["sales"][number]>(`crm_sales?${own}&status=neq.refunded&sold_at=gte.${since}&order=sold_at.desc,id&select=id,items,amount_paise,paid_paise,sold_at,lead:leads(name,phone)`),
    pages<BizRaw["quotes"][number]>(`crm_quotes?${own}&status=eq.sent&order=created_at.desc,id&select=number,total_paise,created_at,lead:leads(name)`),
    // Batches with pieces and an expiry (migration 0147): an empty list where the table is not there yet.
    pages<NonNullable<BizRaw["batches"]>[number]>(`ms_batches?${own}&qty=gt.0&expiry_date=not.is.null&order=expiry_date.asc,id&select=item_id,batch_no,expiry_date,qty`),
  ]);
  return { bills, unpaid, purchases, items, units, batches, expenses, leads: [...recent, ...late], todos, sales, quotes };
}
