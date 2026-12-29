import "server-only";
// The books of Bills & accounts — the database side (docs/ca-books.md). The engine is lib/books.ts; here its papers are read, and the
// few things that only the books know are kept (migration 0144). Every read and write goes through the service role and always by
// owner_id; who may do what is checked in the routes (/api/mobile/books/…) with booksCtx.
import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import type { Scope } from "@/lib/crm-server";
import { buildBooks, FIXED, isMoneyAcc, newSetup, type Say, type Acc, type BookAccount, type Books, type BookSetup, type Facts, type OpenLine, type PartySide, type PurchaseRow, type VoucherRow } from "@/lib/books";
import { acc, GROUPS, HEAD_OF, headOf, type GroupKey } from "@/lib/books-accounts";
import { fyEnd, fyName, fyOf } from "@/lib/books-assets";
import type { CoRow } from "@/lib/books-co";
import { firstFree, lockedDay, locksOf, type Locks } from "@/lib/books-locks";
import { isOff } from "@/lib/books-lock-server";
import { sameUpTo } from "@/lib/books-months";
import { cleanEntity, cleanPrefs, voucherCode, type BookPrefs, type VoucherIn } from "@/lib/books-setup";
import { stockBook, type StockBook, type StockFacts } from "@/lib/books-stock";
import type { TdsRow } from "@/lib/books-tds";
import { cleanHeads } from "@/lib/gst";
import { istDay, isUuid } from "@/lib/jewellery-server";
import { EXPENSE_COLS, type ExpenseRow, type MsSetup } from "@/lib/mobile";
import { batchReady, msCtx, msDenied, msHas } from "@/lib/mobile-server";
import type { MsAccess } from "@/lib/mobile-types";

export const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
export const enc = encodeURIComponent;
export const nowIso = () => new Date().toISOString();
/** The first moment of an India date. */
export const from0 = (day: string) => new Date(`${day}T00:00:00+05:30`).toISOString();
export { isOff };

/* ---------------- who may do what ---------------- */

/** The figures of the whole business: the owner, a login with both "reports" and "cost", or the CA. */
export const seeBooks = (a: MsAccess) => a.owner || msHas(a, "books") || (msHas(a, "reports") && msHas(a, "cost"));
/** The CA (or somebody of the CA's office): questions, journal entries, ticks, locks. The owner's own login is never the CA's. */
export const isCa = (a: MsAccess) => !a.owner && msHas(a, "books");
/** Writes entries, the bank and the settings of the books. */
export const writeBooks = (a: MsAccess) => a.owner || (seeBooks(a) && msHas(a, "expense"));
type Ctx = { ok: true; scope: Scope; setup: MsSetup; access: MsAccess; o: string; today: string } | { ok: false; res: NextResponse };
/** write: true = the owner's side writes; "ca" = also what the CA alone may do (the route looks at isCa itself). */
export async function booksCtx(request: Request, as: unknown, write: boolean | "ca" = false): Promise<Ctx> {
  const c = await msCtx(request, typeof as === "string" ? as : null); if (!c.ok) return c;
  if (!(write === "ca" ? (a: MsAccess) => writeBooks(a) || isCa(a) : write ? writeBooks : seeBooks)(c.access)) return { ok: false, res: msDenied(write ? "change the books" : "see the books") };
  return { ...c, o: c.scope.ownerId, today: istDay() };
}

/** What every page of the books gets besides its own figures. */
export const baseOf = (c: { today: string; access: MsAccess; setup: MsSetup }, h: Head) => ({ ready: true as const, today: c.today, begin: h.setup.begin, entity: h.setup.entity, saved: h.saved, owner: c.access.owner, write: writeBooks(c.access), ca: isCa(c.access), locked: h.locks.to, /** the first day that can still be written on */ free: firstFree(h.locks, h.setup.begin), name: h.prefs.legal || c.setup.shopName });
export const failSay = (s: Say, status = 400) => NextResponse.json({ error: s.en, hi: s.hi }, { status });
/** A date typed in a locked month is refused; null = it is free. */
export const stopDay = (h: Head, day: string) => (h.locks.to && day <= h.locks.to ? failSay(lockedDay(h.locks), 409) : null);

/* ---------------- reading ---------------- */

/** Every row, a thousand at a time (the database gives no more in one answer), four at once after the first. null = a read failed, or
 *  there is more than `most` thousand: never half the books. */
export async function allRows<T>(path: string, most = 60): Promise<T[] | null> {
  const page = (n: number) => restAsService<T[]>(`${path}&limit=1000&offset=${n * 1000}`), first = await page(0); if (!first.ok) return null;
  const rows = list(first); if (rows.length < 1000) return rows;
  for (let n = 1; n < most; n += 4) {
    const got = await Promise.all([n, n + 1, n + 2, n + 3].map(page)); if (got.some((r) => !r.ok)) return null;
    for (const r of got) rows.push(...list(r)); if (got.some((r) => list(r).length < 1000)) return rows;
  }
  return null;
}

export type YearRow = { year: number; stock_paise: number | null; stock_by_name: string; stock_at: string | null; data: Record<string, unknown> };
export type PartyRow = { side: PartySide; key: string; name: string; phone: string; gstin: string; pan: string; data: Record<string, unknown> };
export type Head = { /** has the owner saved how the books begin? */ saved: boolean; setup: BookSetup; prefs: BookPrefs; opening: OpenLine[]; accounts: BookAccount[]; moves: Record<string, string>; parties: PartyRow[]; years: YearRow[]; locks: Locks };

type BooksRow = { begin_day: string; entity: string; setup: unknown; opening: unknown };
/** What is kept of the books themselves. "off" = migration 0144 is not run yet; null = the database did not answer. */
export async function headOf0(o: string, today: string): Promise<Head | "off" | null> {
  const [b, a, m, p, y, k] = await Promise.all([
    restAsService<BooksRow[]>(`ms_books?owner_id=eq.${o}&select=begin_day,entity,setup,opening&limit=1`),
    restAsService<{ id: string; kind: BookAccount["kind"]; name: string; opening_paise: number | null; data: Record<string, unknown>; active: boolean }[]>(`ms_book_accounts?owner_id=eq.${o}&select=id,kind,name,opening_paise,data,active&order=created_at,id&limit=1000`),
    allRows<{ money: string; acc: string }>(`ms_book_moves?owner_id=eq.${o}&select=money,acc&order=money`),
    allRows<PartyRow>(`ms_book_parties?owner_id=eq.${o}&select=side,key,name,phone,gstin,pan,data&order=side,key`),
    restAsService<YearRow[]>(`ms_book_years?owner_id=eq.${o}&select=year,stock_paise,stock_by_name,stock_at,data&order=year&limit=100`),
    restAsService<{ month: string; locked_at: string | null }[]>(`ms_book_months?owner_id=eq.${o}&locked_at=not.is.null&select=month,locked_at,keep:snap->keep&order=month&limit=1000`),
  ]);
  if (isOff(b)) return "off"; if (!b.ok || !a.ok || !m || !p || !y.ok || !k.ok) return null;
  const row = list(b)[0], prefs = cleanPrefs(row?.setup), start = newSetup(today);
  return {
    saved: !!row, prefs, setup: { ...start, ...(row ? { begin: row.begin_day, entity: cleanEntity(row.entity) } : {}), modes: prefs.modes, main: prefs.main, unknown: prefs.unknown, ...(prefs.past ? { past: prefs.past } : {}) },
    opening: Array.isArray(row?.opening) ? (row.opening as OpenLine[]) : [], accounts: list(a).map((x) => ({ id: x.id, kind: x.kind, name: x.name, opening: x.opening_paise, data: x.data ?? {}, active: x.active })),
    moves: Object.fromEntries(m.map((x) => [x.money, x.acc])), parties: p, years: list(y), locks: locksOf(list(k)),
  };
}
const PERSONAL: Record<BookAccount["kind"], GroupKey> = { bank: "bank", loan: "loans", asset: "fixed", partner: "capital", ledger: "expenses" };
/** The accounts that can be written on, without building the books. */
export function accsOf(h: Pick<Head, "accounts" | "setup">): Map<string, Acc> {
  const m = new Map(FIXED.map((a) => [a.key, a]));
  for (const a of h.accounts) { const key = `${a.kind}:${a.id}`; m.set(key, acc(key, a.kind === "ledger" && String(a.data.g) in GROUPS ? (a.data.g as GroupKey) : PERSONAL[a.kind], a.name, a.name, a.active)); }
  if (!h.accounts.some((a) => a.kind === "bank") || h.setup.past?.some((p) => !p.main)) m.set("bank:main", acc("bank:main", "bank", "Bank", "Bank"));
  return m;
}

type VRow = { id: string; kind: VoucherRow["kind"]; code: string; day: string; lines: VoucherRow["lines"]; who: string; about: string; ref: string; ca: boolean; cancelled_at: string | null; created_at: string; created_by_name: string; src: string };
export const V_COLS = "id,kind,code,day,lines,who,about,ref,ca,cancelled_at,created_at,created_by_name,src";
const voucherOf = ({ cancelled_at, ...x }: VRow): VoucherRow => ({ ...x, lines: Array.isArray(x.lines) ? x.lines : [], cancelled: !!cancelled_at });

/** The columns are called as in lib/books-tds.ts. */
export const T_COLS = "id,day,cut_day,entry,party,name,pan,type,kind,code,base_paise,rate_bp,tax_paise,flag,cert,how,note,data,ca,created_at,created_by_name";
export type Loaded = { b: Books; facts: Facts; st: StockBook; head: Head; /** a company: its people, shares and meetings */ co?: CoRow[] };
/** Everything the books are made of, and the books. The papers of before the first day are read only as far as something of them is
 *  still open: they come in as opening balances. */
export async function loadBooks(o: string, ms: MsSetup, today: string, had?: Head): Promise<Loaded | "off" | null> {
  const head = had ?? (await headOf0(o, today)); if (!head || head === "off") return head;
  const own = `owner_id=eq.${o}`, day0 = head.setup.begin, at0 = from0(day0), month0 = day0.slice(0, 7);
  const paper = "id,kind,status,code,party_name,party_phone,party_gstin,lines,total_paise,meta,purchase_id,expense_id,bill_id,created_at";
  const [bills, purchases, adv, vou, deb, cha, expenses, jobs, slips, items, units, vouchers, tds, gst, co, batches] = await Promise.all([
    allRows<Facts["bills"][number]>(`ms_bills?${own}&kind=in.(sale,return)&status=neq.cancelled&or=(created_at.gte.${at0},updated_at.gte.${at0},balance_paise.gt.0)&select=id,kind,status,code,customer_name,customer_phone,customer_gstin,customer_state,lines,payments,discount_paise,total_paise,balance_paise,gst_on,created_at,ref_bill_id&order=created_at,id`),
    allRows<PurchaseRow>(`ms_purchases?${own}&status=eq.received&select=id,supplier_name,supplier_phone,supplier_gstin,bill_no,bill_date,created_at,total_paise,paid_paise,notes,gst,lines&order=created_at,id`),
    allRows<Facts["papers"][number]>(`ms_papers?${own}&kind=eq.receipt&status=neq.cancelled&meta->>advance=eq.true&select=${paper}&order=created_at,id`),
    allRows<Facts["papers"][number]>(`ms_papers?${own}&kind=eq.voucher&status=neq.cancelled&select=${paper}&order=created_at,id`),
    allRows<Facts["papers"][number]>(`ms_papers?${own}&kind=eq.debit&status=neq.cancelled&select=${paper}&order=created_at,id`),
    allRows<Facts["papers"][number]>(`ms_papers?${own}&kind=eq.challan&status=neq.cancelled&bill_id=is.null&select=${paper}&order=created_at,id`),
    allRows<ExpenseRow>(`ms_expenses?${own}&day=gte.${day0}&select=${EXPENSE_COLS}&order=day,id`),
    allRows<Facts["jobs"][number] & StockFacts["openJobs"][number]>(`ms_jobs?${own}&or=(bill_id.is.null,delivered_at.gte.${at0})&select=id,code,status,customer_name,customer_phone,payments,parts,bill_id,created_at&order=created_at,id`),
    allRows<Facts["slips"][number]>(`biz_records?${own}&kind=eq.salary&select=id,title,person,phone,day,status,data,created_at&order=created_at,id`),
    allRows<StockFacts["goods"][number]>(`ms_items?${own}&select=id,name,kind,qty,cost_paise,serial&order=id`),
    allRows<StockFacts["units"][number]>(`ms_units?${own}&select=id,item_id,status,cost_paise,purchase_id,bill_id&order=id`),
    allRows<VRow>(`ms_book_vouchers?${own}&select=${V_COLS}&order=day,created_at,id`),
    allRows<TdsRow>(`ms_book_tds?${own}&cancelled_at=is.null&select=${T_COLS}&order=day,created_at,id`),
    restAsService<{ opening: unknown }[]>(`ms_gst_months?${own}&month=eq.${month0}&select=opening&limit=1`),
    head.setup.entity === "company" ? companyRows(o) : [],
    // Batches (migration 0147): none before it has run, and an item without batches is valued as before.
    batchReady().then((ok) => (ok ? allRows<NonNullable<StockFacts["batches"]>[number]>(`ms_batches?${own}&select=id,item_id,qty,cost,purchase_id,created_at&order=id`) : [])),
  ]);
  if (!bills || !purchases || !adv || !vou || !deb || !cha || !expenses || !jobs || !slips || !items || !units || !vouchers || !tds || !co || !batches) return null;
  // Without the GST credit of the first morning every balance would be another one.
  if (!gst.ok && !isOff(gst)) return null;
  const papers = [...adv, ...vou, ...deb, ...cha], st = stockBook({ bills, purchases, papers, goods: items, units, openJobs: jobs.filter((j) => !j.bill_id), locks: head.locks, batches });
  // The value the owner confirmed for 31 March wins over the one worked out from the stock list.
  const said = new Map(head.years.filter((y) => y.stock_paise !== null).map((y) => [fyEnd(y.year), y.stock_paise as number])), stockAt = (day: string) => said.get(day) ?? st.on(day).total;
  const g = gst.ok ? list(gst)[0] : undefined;
  const facts: Facts = { setup: head.setup, stateCode: ms.stateCode, today, bills, purchases, papers, expenses, jobs, slips, items: items.map((i) => ({ id: i.id, kind: i.kind })), accounts: head.accounts, vouchers: vouchers.map(voucherOf), opening: head.opening, moved: head.moves, gstOpening: g ? cleanHeads(g.opening) : null, known: head.parties, stockAt, locks: head.locks, tds: tds.map((r) => ({ ...r, data: r.data ?? {} })) };
  return { b: buildBooks(facts), facts, st, head, co };
}
/** Directors, shareholders, shares and meetings of a company (lib/books-co.ts). */
export const companyRows = (o: string): Promise<CoRow[] | null> => allRows<CoRow>(`ms_book_company?owner_id=eq.${o}&cancelled_at=is.null&select=id,kind,day,data,created_at&order=created_at,id`);

/** Would the books stand in every locked month as they do now, if this were changed? null = they could not be read. */
export async function holds(o: string, ms: MsSetup, today: string, head: Head, next: Partial<Pick<Head, "setup" | "accounts" | "opening">>): Promise<boolean | null> {
  if (!head.locks.to) return true; const x = await loadBooks(o, ms, today, head); if (!x || x === "off") return null;
  return sameUpTo(x.b, buildBooks({ ...x.facts, ...next }), head.locks.to);
}

/* ---------------- writing ---------------- */

/** What was done to the books as a whole stays written down (ms_book_trace). false = it could not be written. */
export async function leaveTrace(o: string, by: By, what: string, x: { month?: string; note?: string; data?: Record<string, unknown> } = {}): Promise<boolean> {
  const r = await restAsService("ms_book_trace", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: o, by_id: by.id, by_name: by.name, ca: by.ca, what, month: x.month ?? "", note: (x.note ?? "").slice(0, 500), data: x.data ?? {} }) }).catch(() => null);
  if (!r?.ok) console.error("[books] trace", what, r?.status, r?.text.slice(0, 200)); return !!r?.ok;
}
export const byOf = (c: { scope: Scope; access: MsAccess }): By => ({ id: c.scope.userId, name: c.access.name, ca: isCa(c.access) });

export async function saveHead(o: string, h: { begin: string; entity: string; prefs: BookPrefs; opening: OpenLine[] }, by: string): Promise<boolean> {
  return (await restAsService("ms_books", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: o, begin_day: h.begin, entity: h.entity, setup: h.prefs, opening: h.opening, updated_by_name: by, updated_at: nowIso() }) })).ok;
}
export async function saveAccount(o: string, id: unknown, a: { kind: string; name: string; opening: number | null; data: Record<string, unknown> }): Promise<string | null> {
  const row = { name: a.name, opening_paise: a.opening, data: a.data, active: true, updated_at: nowIso() };
  const r = isUuid(id)
    ? await restAsService<{ id: string }[]>(`ms_book_accounts?id=eq.${id}&owner_id=eq.${o}&kind=eq.${a.kind}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) })
    : await restAsService<{ id: string }[]>("ms_book_accounts?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...row, owner_id: o, kind: a.kind }) });
  return r.ok ? list(r)[0]?.id ?? null : null;
}

export type By = { id: string; name: string; ca: boolean };
/** An entry by hand gets the next number of its kind in the financial year of its date. The same tap twice gives the same entry. */
export async function saveVoucher(o: string, v: VoucherIn, by: By, src = "hand"): Promise<VoucherRow | null> {
  const same = async () => (v.client_id ? list(await restAsService<VRow[]>(`ms_book_vouchers?owner_id=eq.${o}&client_id=eq.${enc(v.client_id)}&select=${V_COLS}&limit=1`))[0] : undefined);
  const had = await same(); if (had) return voucherOf(had);
  const fy = fyName(fyOf(v.day));
  for (let i = 0; i < 5; i++) {
    const last = list(await restAsService<{ number: number }[]>(`ms_book_vouchers?owner_id=eq.${o}&kind=eq.${v.kind}&fin_year=eq.${fy}&select=number&order=number.desc&limit=1`))[0], number = (last?.number ?? 0) + 1;
    const r = await restAsService<VRow[]>(`ms_book_vouchers?select=${V_COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: o, kind: v.kind, number, fin_year: fy, code: voucherCode(v.kind, v.day, number), day: v.day, lines: v.lines, who: v.who, about: v.about, ref: v.ref, src, ca: by.ca, client_id: v.client_id || null, created_by: by.id, created_by_name: by.name }) });
    if (r.ok) { const row = list(r)[0]; return row ? voucherOf(row) : null; }
    const twin = await same(); if (twin) return voucherOf(twin);
    if (r.status !== 409 && !/duplicate key/i.test(r.text)) { console.error("[books] entry", r.status, r.text.slice(0, 200)); return null; }
  }
  return null;
}
export async function voucherById(o: string, id: unknown): Promise<VoucherRow | null> {
  const v = isUuid(id) ? list(await restAsService<VRow[]>(`ms_book_vouchers?id=eq.${id}&owner_id=eq.${o}&select=${V_COLS}&limit=1`))[0] : undefined; return v ? voucherOf(v) : null;
}
export async function cancelVoucher(o: string, id: string, reason: string, by: string): Promise<boolean> {
  const r = await restAsService<{ id: string }[]>(`ms_book_vouchers?id=eq.${id}&owner_id=eq.${o}&cancelled_at=is.null&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ cancelled_at: nowIso(), cancelled_by_name: by, cancel_reason: reason }) }); return list(r).length > 0;
}
/** Which account a payment really used, or an expense stands on. null takes the choice away again. */
export async function setMoves(o: string, rows: { money: string; acc: string | null }[], by: string): Promise<boolean> {
  const put = rows.filter((r) => r.acc), drop = rows.filter((r) => !r.acc);
  if (put.length && !(await restAsService("ms_book_moves", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(put.map((r) => ({ owner_id: o, money: r.money, acc: r.acc, by_name: by, updated_at: nowIso() }))) })).ok) return false;
  for (const r of drop) if (!(await restAsService(`ms_book_moves?owner_id=eq.${o}&money=eq.${enc(r.money)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } })).ok) return false;
  return true;
}

/** The same name gives the same id, in the form the database wants. */
const idOf = (name: string) => { const h = createHash("sha256").update(name).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
/** Money spent on an expense is written where every expense is (Expenses), once; the books keep only the finer account and the bank.
 *  `client`: the name of this tap. The same one again (its answer was lost, or the account beside it was not kept) finds the expense it
 *  wrote, and that gets what was chosen last. */
export async function saveSpend(o: string, x: { day: string; acc: string; from: string; paise: number; note: string; store: string }, by: By, client: string): Promise<string | null> {
  const category = Object.keys(HEAD_OF).find((k) => HEAD_OF[k] === x.acc) ?? "other", id = client ? idOf(`${o} ${client}`) : randomUUID(), row = { day: x.day, category, amount_paise: x.paise, mode: x.from === "cash" ? "cash" : "bank", note: x.note.slice(0, 200), store: x.store };
  const r = await restAsService("ms_expenses?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ id, owner_id: o, ...row, created_by: by.id, created_by_name: by.name }) }), again = !r.ok && (r.status === 409 || /duplicate key/i.test(r.text));
  if (!r.ok && !again) return null; if (again && !list(await restAsService<{ id: string }[]>(`ms_expenses?id=eq.${id}&owner_id=eq.${o}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) })).length) return null;
  const moves = [{ money: `head:${id}`, acc: headOf(category) === x.acc ? null : x.acc }, { money: `expense:${id}`, acc: x.from === "cash" ? null : x.from }].filter((m) => m.acc || again);
  return !moves.length || (await setMoves(o, moves, by.name)) ? id : null;
}
export const moneyAccs = (accs: Map<string, Acc>) => [...accs.values()].filter((a) => isMoneyAcc(a.key));
