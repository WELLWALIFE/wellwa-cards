import "server-only";
// GST of Bills & accounts — the database side. The sums are in lib/gst.ts and lib/gst-files.ts. Every read and write goes through the
// service role and always by owner_id; who may do what is checked in the routes (/api/mobile/gst, /api/mobile/gst/file).
import { restAsService } from "@/lib/poster-server";
import { changeCrm, readCrm } from "@/lib/shop-settings";
import type { Scope } from "@/lib/crm-server";
import { istDate } from "@/lib/jewellery-reports";
import { isUuid } from "@/lib/jewellery-server";
import { BILL_COLS, type BillRow, type MsSetup, type PurchaseLine } from "@/lib/mobile";
import { billById, itemsByIds, msHas } from "@/lib/mobile-server";
import type { MsAccess } from "@/lib/mobile-types";
import { claimPaper, mayMake, mayOpen, paperById } from "@/lib/papers-server";
import type { PaperRow } from "@/lib/papers";
import { addMonths, build3b, clean2bDocs, cleanGstin, cleanHeads, cleanPurchaseGst, matchMonth, monthRange, noTax, okGstin, ownName, type Basis, type BookRow, type CostLine, type Gst3b, type Heads, type MatchRow, type TwoBDoc } from "@/lib/gst";
import { cleanSeller, docOfBill, docOfPaper, govPrint, type Gov, type GovDoc, type GovNum, type Seller } from "@/lib/gst-files";
import { gstr1Of, gstr3bOf, okHsn, type NumberRow, type R1, type R3b } from "@/lib/gst-filing";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const now = () => new Date().toISOString();
/** The first moment of an India date. */
const from0 = (day: string) => new Date(`${day}T00:00:00+05:30`).toISOString();

/** Every row, a thousand at a time (the database gives no more in one answer). ok false = the read failed, or there is more than `most`
 *  thousand: never half a month. */
async function allRows<T>(path: string, most = 20): Promise<{ ok: boolean; rows: T[] }> {
  const rows: T[] = [];
  for (let n = 0; n < most; n++) {
    const r = await restAsService<T[]>(`${path}&limit=1000&offset=${n * 1000}`);
    if (!r.ok) return { ok: false, rows: [] };
    const got = list(r); rows.push(...got);
    if (got.length < 1000) return { ok: true, rows };
  }
  return { ok: false, rows: [] };
}

export const billsOfMonth = (o: string, month: string) => {
  const r = monthRange(month);
  return allRows<BillRow>(`ms_bills?owner_id=eq.${o}&kind=in.(sale,return)&status=neq.cancelled&created_at=gte.${from0(r.from)}&created_at=lt.${from0(`${addMonths(month, 1)}-01`)}&select=${BILL_COLS}&order=created_at,id`);
};

type Pur = { id: string; supplier_name: string; supplier_gstin: string; bill_no: string; bill_date: string | null; created_at: string; total_paise: number; lines: PurchaseLine[]; notes: string; gst: unknown };
/** The app's own line on an old phone taken in exchange: a person sold it, so there is no GST on it. */
const EXCHANGE = /^Old phone taken in exchange/;
/** Our purchases and the goods sent back, `months` back from this month and one month on (a bill may be entered later than its date).
 *  null = the database has no place for tax details yet (migration 0143). */
export async function booksOf(o: string, month: string, months = 6): Promise<{ books: BookRow[]; lines: Record<string, PurchaseLine[]> } | null> {
  const from = monthRange(addMonths(month, -months)).from, to = monthRange(addMonths(month, 1)).to, after = `${addMonths(month, 2)}-01`;
  const [p, d] = await Promise.all([
    allRows<Pur>(`ms_purchases?owner_id=eq.${o}&status=eq.received&or=(and(bill_date.gte.${from},bill_date.lte.${to}),and(bill_date.is.null,created_at.gte.${from0(from)},created_at.lt.${from0(after)}))&select=id,supplier_name,supplier_gstin,bill_no,bill_date,created_at,total_paise,lines,notes,gst&order=created_at,id`),
    allRows<Pick<PaperRow, "id" | "code" | "party_name" | "party_gstin" | "lines" | "total_paise" | "meta" | "created_at" | "purchase_id">>(`ms_papers?owner_id=eq.${o}&kind=eq.debit&status=neq.cancelled&created_at=gte.${from0(from)}&created_at=lt.${from0(after)}&select=id,code,party_name,party_gstin,lines,total_paise,meta,created_at,purchase_id&order=created_at,id`),
  ]);
  if (!p.ok) return null;
  const lines: Record<string, PurchaseLine[]> = {}, by = new Map(p.rows.map((x) => [x.id, x]));
  const none = { kind: "none" as const, inter: false, with: true, rcm: false, rows: [] };
  const books = p.rows.map((x): BookRow => {
    lines[x.id] = x.lines ?? [];
    return { id: x.id, kind: "purchase", code: "", name: x.supplier_name, gstin: cleanGstin(x.supplier_gstin), no: x.bill_no, day: x.bill_date || istDate(x.created_at), total: x.total_paise, gst: cleanPurchaseGst(x.gst) ?? (EXCHANGE.test(x.notes) ? none : null) };
  });
  for (const x of d.rows) {
    const src = x.purchase_id ? by.get(x.purchase_id) : undefined, gst = cleanPurchaseGst((x.meta as { gst?: unknown }).gst);
    lines[x.id] = (x.lines ?? []).map((l) => ({ itemId: l.itemId, name: l.name, qty: l.qty, cost: l.price, imeis: [] }));
    books.push({ id: x.id, kind: "debit", code: x.code, name: x.party_name, gstin: cleanGstin(x.party_gstin) || cleanGstin(src?.supplier_gstin), no: "", day: istDate(x.created_at), total: x.total_paise, gst: gst ?? (src && cleanPurchaseGst(src.gst)?.kind === "none" ? none : null) });
  }
  return { books, lines };
}

export type MonthRow = { month: string; docs: TwoBDoc[] | null; file: FileNote | null; file_at: string | null; file_by: string; opening: Heads; basis: Basis };
/** What the uploaded file was, for the line on the screen. */
export type FileNote = { name: string; made: string; count: number; other: number; rejected: number; cess: number };
export async function monthsOf(o: string, from: string, to: string): Promise<MonthRow[] | null> {
  const r = await allRows<MonthRow>(`ms_gst_months?owner_id=eq.${o}&month=gte.${from}&month=lte.${to}&select=month,docs,file,file_at,file_by,opening,basis&order=month`);
  return r.ok ? r.rows.map((m) => ({ ...m, docs: m.docs ? clean2bDocs(m.docs) : null, opening: cleanHeads(m.opening), basis: m.basis === "books" ? "books" : "2b" })) : null;
}
export async function saveMonth(o: string, month: string, patch: Partial<{ docs: TwoBDoc[] | null; file: FileNote | null; file_at: string | null; file_by: string; opening: Heads; basis: Basis }>): Promise<boolean> {
  return (await restAsService("ms_gst_months", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: o, month, ...patch, updated_at: now() }) })).ok;
}

export type GstMonth = { sum: Gst3b; bills: BillRow[]; books: BookRow[]; lines: Record<string, PurchaseLine[]>; match: MatchRow[] | null; row: MonthRow | null };
/** Everything of one month. "off" = migration 0143 is not run yet; null = the database did not answer. */
export async function gstMonth(o: string, setup: MsSetup, month: string): Promise<GstMonth | "off" | null> {
  const [bills, got, months] = await Promise.all([billsOfMonth(o, month), booksOf(o, month), monthsOf(o, addMonths(month, -6), addMonths(month, 6))]);
  if (!bills.ok) return null;
  if (!got || !months) return "off";
  const row = months.find((m) => m.month === month) ?? null;
  const files = months.filter((m) => m.docs).map((m) => ({ month: m.month, docs: m.docs as TwoBDoc[] }));
  const match = row?.docs ? matchMonth(month, files, got.books) : null;
  const sum = build3b({ month, bills: bills.rows, books: got.books, file: match, basis: row?.basis ?? "2b", stateCode: setup.stateCode, opening: row?.opening ?? noTax() });
  return { sum, bills: bills.rows, ...got, match, row };
}

/** The two returns of a month (lib/gst-filing.ts), from the same bills and purchases as the page. Also read here: HSN codes and units typed
 *  for an e-way bill or e-invoice, the HSN an item has today, the bills that goods came back from, and every bill number used. */
export async function returnsOf(o: string, setup: MsSetup, month: string, today: string): Promise<{ r1: R1; r3: R3b } | "off" | null> {
  const m = await gstMonth(o, setup, month); if (m === null || m === "off") return m;
  const r = monthRange(month), span = `owner_id=eq.${o}&kind=in.(sale,return)&created_at=gte.${from0(r.from)}&created_at=lt.${from0(`${addMonths(month, 1)}-01`)}`;
  const src = [...new Set(m.bills.flatMap((b) => (b.kind === "return" && b.ref_bill_id ? [b.ref_bill_id] : [])))];
  const [all, govs, einv] = await Promise.all([
    allRows<NumberRow & { status: string }>(`ms_bills?${span}&select=kind,number,code,fin_year,status&order=created_at,id`),
    allRows<{ id: string; gov: unknown }>(`ms_bills?${span}&gov=not.is.null&select=id,gov&order=created_at,id`),
    einvFlags(o, span),
  ]);
  if (!all.ok || !govs.ok) return null;
  const gov: Record<string, unknown> = Object.fromEntries(govs.rows.map((g) => [g.id, g.gov])), from: Record<string, { total: number }> = {};
  for (let i = 0; i < src.length; i += 100) {
    const x = await restAsService<{ id: string; total_paise: number; gov: unknown }[]>(`ms_bills?owner_id=eq.${o}&id=in.(${src.slice(i, i + 100).join(",")})&select=id,total_paise,gov`);
    if (!x.ok) return null;
    for (const b of list(x)) { from[b.id] = { total: b.total_paise }; if (b.gov) gov[b.id] = b.gov; }
  }
  // Only for lines whose own HSN will not do (the item got it later). Read in parts: a long list would not fit into one address.
  const need = [...new Set(m.bills.flatMap((b) => (b.lines ?? []).filter((l) => l.itemId && !okHsn((l.hsn ?? "").replace(/\D/g, ""))).map((l) => l.itemId)))], hsn: Record<string, string> = {};
  for (let i = 0; i < need.length; i += 100) for (const it of await itemsByIds(o, need.slice(i, i + 100))) hsn[it.id] = it.hsn;
  const base = { month, today, gstOn: setup.gstOn, gstin: setup.gstin, stateCode: setup.stateCode };
  const r1 = gstr1Of({ ...base, bills: m.bills, numbers: all.rows.map((n) => ({ kind: n.kind, number: n.number, code: n.code, fin_year: n.fin_year, cancelled: n.status === "cancelled" })), gov, hsn, from, einv });
  return { r1, r3: gstr3bOf({ ...base, sum: m.sum, r1, file: !!m.row?.docs }) };
}

/** The lines of purchases that still need their tax details, with the item's HSN and rate. */
export async function costLines(o: string, ids: string[], lines: Record<string, PurchaseLine[]>): Promise<Record<string, CostLine[]>> {
  const items = await itemsByIds(o, ids.flatMap((id) => (lines[id] ?? []).map((l) => l.itemId)).slice(0, 400));
  return Object.fromEntries(ids.map((id) => [id, (lines[id] ?? []).map((l) => { const it = items.find((i) => i.id === l.itemId); return { name: l.name, hsn: it?.hsn ?? "", bp: it?.gst_bp ?? 1800, amount: l.qty * l.cost }; })]));
}

/** Is one of these purchases (or goods sent back) of one of `months`, with its tax details filled in? null = it could not be read. */
export async function filledIn(o: string, rows: { id?: unknown; kind?: unknown }[], months: string[]): Promise<boolean | null> {
  const ids = (debit: boolean) => rows.filter((r) => (r.kind === "debit") === debit && isUuid(r.id)).map((r) => String(r.id)), p = ids(false), d = ids(true), in_ = (day: string) => months.includes(day.slice(0, 7));
  const [a, b] = await Promise.all([
    p.length ? restAsService<Pick<Pur, "bill_date" | "created_at">[]>(`ms_purchases?owner_id=eq.${o}&id=in.(${p.join(",")})&gst=not.is.null&select=bill_date,created_at`) : null,
    d.length ? restAsService<Pick<PaperRow, "meta" | "created_at">[]>(`ms_papers?owner_id=eq.${o}&id=in.(${d.join(",")})&kind=eq.debit&select=meta,created_at`) : null,
  ]);
  if ((a && !a.ok) || (b && !b.ok)) return null;
  return (a ? list(a) : []).some((x) => in_(x.bill_date || istDate(x.created_at))) || (b ? list(b) : []).some((x) => !!(x.meta as { gst?: unknown }).gst && in_(istDate(x.created_at)));
}

/** The days these stand on in the books, as they are and as they would be: a locked month is not changed (lib/books-lock-server.ts). null = not read. */
export async function taxDays(o: string, rows: { id?: unknown; kind?: unknown; day?: unknown }[]): Promise<{ day: string; written: string }[] | null> {
  const day = new Map(rows.filter((r) => isUuid(r.id) && typeof r.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.day)).map((r) => [String(r.id), String(r.day)])), ids = (debit: boolean) => rows.filter((r) => (r.kind === "debit") === debit && isUuid(r.id)).map((r) => String(r.id)), p = ids(false), d = ids(true);
  const [a, b] = await Promise.all([
    p.length ? restAsService<Pick<Pur, "id" | "bill_date" | "created_at">[]>(`ms_purchases?owner_id=eq.${o}&id=in.(${p.join(",")})&select=id,bill_date,created_at`) : null,
    d.length ? restAsService<{ created_at: string }[]>(`ms_papers?owner_id=eq.${o}&id=in.(${d.join(",")})&kind=eq.debit&select=created_at`) : null,
  ]);
  if ((a && !a.ok) || (b && !b.ok)) return null;
  return [...(a ? list(a) : []).flatMap((x) => [x.bill_date || istDate(x.created_at), day.get(x.id) ?? ""].filter(Boolean).map((v) => ({ day: v, written: x.created_at }))), ...(b ? list(b) : []).map((x) => ({ day: istDate(x.created_at), written: x.created_at }))];
}

/** Tax details of one purchase, or of goods sent back; the supplier's GSTIN, bill number and date can be put right with them. */
export async function saveTax(o: string, b: { id: unknown; kind: unknown; gst: unknown; gstin?: unknown; no?: unknown; day?: unknown; total?: unknown }): Promise<boolean> {
  if (!isUuid(b.id)) return false;
  const gst = cleanPurchaseGst(b.gst), gstin = cleanGstin(b.gstin);
  if (b.kind === "debit") {
    const p = await paperById(o, b.id); if (!p || p.kind !== "debit" || p.status === "cancelled") return false;
    const { gst: _, ...meta } = p.meta; void _;
    return !!(await claimPaper(p, { meta: { ...meta, ...(gst ? { gst } : {}) }, ...(okGstin(gstin) ? { party_gstin: gstin } : {}) }));
  }
  const patch: Record<string, unknown> = { gst };
  if (okGstin(gstin)) patch.supplier_gstin = gstin;
  if (typeof b.no === "string" && b.no.trim()) patch.bill_no = b.no.replace(/\s+/g, " ").trim().slice(0, 40);
  if (typeof b.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.day)) patch.bill_date = b.day;
  // Only when it was asked for: a purchase typed without GST owes the supplier the tax on top.
  const total = Math.round(Number(b.total) || 0); if (total > 0 && total < 1e12) patch.total_paise = total;
  const r = await restAsService<{ id: string }[]>(`ms_purchases?id=eq.${b.id}&owner_id=eq.${o}&status=eq.received${patch.total_paise ? `&paid_paise=lte.${total}` : ""}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
  return r.ok && list(r).length === 1;
}

/* ---------------- e-way bill and e-invoice files (lib/gst-files.ts): what is kept with a bill or a challan ---------------- */

/** The business's own name and address as those files want them. saved false = filled in from the settings, not yet looked at; null = not read. */
export async function sellerOf(o: string, setup: MsSetup, shop: string): Promise<{ seller: Seller; saved: boolean } | null> {
  const crm = await readCrm(o); if (!crm) return null;
  const kept = crm.msGst;
  return kept ? { seller: cleanSeller(kept), saved: true } : { seller: cleanSeller({ legal: ownName(shop), addr1: setup.address }), saved: false };
}

export async function saveSeller(o: string, seller: Seller): Promise<boolean> {
  return !!(await changeCrm(o, (crm) => ({ ...crm, msGst: cleanSeller(seller) })));
}

export type GovSource = { id: string; doc: GovDoc; saved: unknown; cancelled: boolean; mine: boolean; back: string; write: (gov: Gov) => Promise<boolean>; /** the GSTR-1 mark of a live e-invoice (ms_bills.einv, migration 0149); a challan has none */ flag: (einv: boolean) => Promise<boolean> };
/** A bill, a credit note or a challan that this person may open. "off" = migration 0143 is not run yet (bills only). */
export async function govSource(scope: Scope, setup: MsSetup, access: MsAccess, of: { bill?: unknown; paper?: unknown }): Promise<GovSource | "off" | null> {
  const o = scope.ownerId;
  if (isUuid(of.paper)) {
    const p = await paperById(o, of.paper);
    if (!p || p.kind !== "challan" || !mayOpen(access, scope, p)) return null;
    return { id: p.id, doc: docOfPaper(p, setup), saved: p.meta.gov ?? null, cancelled: p.status === "cancelled", mine: mayMake(access, "challan"), back: `/poster/mobile/papers/${p.id}`, write: async (gov) => !!(await claimPaper(p, { meta: { ...p.meta, gov } })), flag: async () => true };
  }
  if (!isUuid(of.bill)) return null;
  const b = await billById(o, of.bill);
  if (!b || (b.kind !== "sale" && b.kind !== "return") || (!msHas(access, "reports") && b.created_by !== scope.userId)) return null;
  const [g, ref] = await Promise.all([restAsService<{ gov: unknown }[]>(`ms_bills?id=eq.${b.id}&owner_id=eq.${o}&select=gov`), b.ref_bill_id ? billById(o, b.ref_bill_id) : null]);
  if (!g.ok) return "off";
  return { id: b.id, doc: docOfBill(b, setup, ref ? { code: ref.code, day: istDate(ref.created_at) } : undefined), saved: list(g)[0]?.gov ?? null, cancelled: b.status === "cancelled", mine: msHas(access, "bill"), back: `/poster/mobile/bill/${b.id}`,
    write: async (gov) => (await restAsService(`ms_bills?id=eq.${b.id}&owner_id=eq.${o}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ gov }) })).ok,
    flag: async (einv) => (await restAsService(`ms_bills?id=eq.${b.id}&owner_id=eq.${o}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ einv }) }).catch(() => ({ ok: false }))).ok };
}
/** The bills of a span that carry a live e-invoice (ms_bills.einv). {} before migration 0149, or when it could not be read: the mark in
 *  gov.num.irn still stands. */
export async function einvFlags(o: string, span: string): Promise<Record<string, true>> {
  const r = await restAsService<{ id: string }[]>(`ms_bills?${span}&einv=is.true&select=id&limit=1000`).catch(() => null);
  return r?.ok ? Object.fromEntries(list(r).map((b) => [b.id, true as const])) : {};
}
/** The address typed last time for the same customer (by GSTIN; a customer without one is typed again). */
export async function govBefore(o: string, gstin: string): Promise<unknown> {
  if (!okGstin(gstin)) return null;
  const [b, p] = await Promise.all([
    restAsService<{ gov: unknown; created_at: string }[]>(`ms_bills?owner_id=eq.${o}&customer_gstin=eq.${gstin}&gov=not.is.null&select=gov,created_at&order=created_at.desc&limit=1`),
    restAsService<{ meta: { gov?: unknown }; created_at: string }[]>(`ms_papers?owner_id=eq.${o}&kind=eq.challan&party_gstin=eq.${gstin}&meta->gov=not.is.null&select=meta,created_at&order=created_at.desc&limit=1`),
  ]);
  const x = b.ok ? list(b)[0] : undefined, y = p.ok ? list(p)[0] : undefined;
  return x && (!y || x.created_at > y.created_at) ? x.gov : y?.meta.gov ?? null;
}
/** The numbers a bill prints. Its own read: before migration 0143 the column is missing, and the bill must open all the same. */
export async function billNumbers(o: string, id: string): Promise<GovNum | null> {
  const r = await restAsService<{ gov: unknown }[]>(`ms_bills?id=eq.${id}&owner_id=eq.${o}&select=gov`).catch(() => null);
  return r?.ok ? govPrint(list(r)[0]?.gov) : null;
}
