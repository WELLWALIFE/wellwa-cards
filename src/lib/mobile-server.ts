import "server-only";
// Shubhora Mobile Shop — server side (plan https://claude.ai/artifact/Ji6XdzU2WzSU8eHGgmjEyd). Every call goes through the service
// role; the rights checks live here, like Jewellery (lib/jewellery-server.ts): the owner → everything; a staff login → the rights
// the owner gave it in Mobile → Settings (a manager with nothing set gets all, an agent can make bills).
import { NextResponse } from "next/server";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { NOT_READ, changeCrm, readCrm } from "@/lib/shop-settings";
import { addonOn } from "@/lib/addons-server";
import { ownerPlanExpiry, resolveScope, type Scope } from "@/lib/crm-server";
import { shopName, shopSend } from "@/lib/jobs-server";
import { accountFacts } from "@/lib/account-facts";
import { autoStopFor } from "@/lib/customer-send";
import { SITE_URL } from "@/lib/site-url";
import { customerLang, type LangCode } from "@/lib/langs";
import { finYear } from "@/lib/jewellery";
import { istDay, isUuid, linkCustomerPhone } from "@/lib/jewellery-server";
import { notePayment } from "@/lib/payment-note";
import {
  BATCH_COLS, BILL_COLS, DEFAULT_MS_SETUP, cardLogo, type AccountFacts, ITEM_COLS, ITEM_COLS_BATCH, ITEM_COLS_UNIT, ITEM_COLS_MORE, isLoose, qtyFor, MS_ALL_RIGHTS, MS_MANAGER_RIGHTS, UNIT_COLS, billInputOf, billMessage, billTotals, cleanCode, cleanMsSetup, pickBatches, pointsBalance, pointsEarned, remindMessage, splitByBatches, validUpi,
  type BatchRow, type BillKind, type BillLine, type BillRow, type ItemRow, type MsRight, type MsSetup, type UnitRow,
} from "@/lib/mobile";
import type { MsAccess } from "@/lib/mobile-types";
import { billRights } from "@/lib/staff";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const setupMemo = new Map<string, { v: MsSetup; until: number; saved: boolean }>();

export async function msSetup(ownerId: string): Promise<MsSetup> {
  const hit = setupMemo.get(ownerId);
  if (hit && hit.until > Date.now()) return hit.v;
  const crm = await readCrm(ownerId);
  // No answer is not "nothing is set": a bill made then would have no GST and another number. The last ones known, else none at all.
  if (!crm) { if (hit) return hit.v; throw new Error("bill settings not read"); }
  const saved = crm.mobileSetup ? cleanMsSetup(crm.mobileSetup) : DEFAULT_MS_SETUP;
  // The logo is the account's own (its card), read here so every bill — the print, the customer's link — carries the same one.
  const isSaved = !!crm.mobileSetup, acc = await accountFacts(ownerId);
  // Settings never saved: the bill carries the number, address and UPI that already stand on the business's public card (27 Dec 2026),
  // instead of a name alone. Once the owner has saved them, an empty box stays empty. GSTIN and tax are never filled in by this.
  const v = { ...saved, ...(isSaved ? {} : { phone: acc.pub.phone, address: acc.pub.address, upi: acc.pub.upi }), logo: saved.showLogo ? cardLogo(acc.card) : "" };
  setupMemo.set(ownerId, { v, until: Date.now() + 60_000, saved: isSaved });
  return v;
}
/** The settings as the form shows them: what was filled in from the account is empty again, so that the form can say so. */
export async function msSetupForm(ownerId: string): Promise<MsSetup> {
  const v = await msSetup(ownerId);
  return setupMemo.get(ownerId)?.saved === false ? { ...v, phone: "", address: "", upi: "" } : v;
}
/** What the account says about the business: its logo for the bill, and the facts that fill the settings' empty boxes. */
export async function accountCard(ownerId: string): Promise<AccountFacts & { logo: string }> {
  const { all, card } = await accountFacts(ownerId);
  return { phone: all.phone, address: all.address, gstin: all.gstin, upi: all.upi, logo: cardLogo(card) };
}
/** The UPI ID of the bill settings, for the screens whose card has none. */
export const shopUpi = async (ownerId: string): Promise<string> => { const u = (await msSetup(ownerId).catch(() => null))?.upi.trim() ?? ""; return validUpi(u) ? u : ""; };
export async function saveMsSetup(ownerId: string, setup: MsSetup): Promise<boolean> {
  const kept = await changeCrm(ownerId, (crm) => ({ ...crm, mobileSetup: cleanMsSetup(setup) }));
  if (kept) setupMemo.delete(ownerId);   // read again next time: the logo is not part of what is saved
  return !!kept;
}

/** Who may use these screens (owner, 23 Dec 2026: "ek super app — saari services ek platform par"): a shop with the Mobile shop add-on
 *  gets all of it ("mobile"); any other account with a running paid plan gets the same bills, udhaar, stock, purchase and expenses as
 *  "Bills & accounts" ("general"); nobody else (null). ONE place to change who gets it. */
export async function shopOpen(ownerId: string): Promise<"mobile" | "general" | null> {
  if (await addonOn(ownerId, "mobile")) return "mobile";
  return (await ownerPlanExpiry(ownerId)) ? "general" : null;
}

export const msHas = (a: MsAccess, right: MsRight) => a.owner || a.rights.includes(right);
export const msDenied = (what: string) => NextResponse.json({ error: `You do not have the right to ${what}. Ask the owner (Settings → Staff).` }, { status: 403 });

export async function msCtx(request: Request, as: string | null): Promise<{ ok: true; scope: Scope; setup: MsSetup; access: MsAccess } | { ok: false; res: NextResponse }> {
  const me = await userFromRequest(request);
  if (!me) return { ok: false, res: NextResponse.json({ error: "Please log in." }, { status: 401 }) };
  const scope = await resolveScope(me, as);
  if (!scope) return { ok: false, res: NextResponse.json({ error: "Not allowed." }, { status: 403 }) };
  const [gate, setup, row, prof] = await Promise.all([
    shopOpen(scope.ownerId),
    msSetup(scope.ownerId).catch(() => null),
    scope.role === "owner" ? Promise.resolve(null) : restAsService<{ id: string; name: string }[]>(`crm_agents?owner_id=eq.${scope.ownerId}&agent_user_id=eq.${scope.userId}&active=is.true&select=id,name&limit=1`).then((r) => list(r)[0] ?? null),
    restAsService<{ full_name: string | null }[]>(`profiles?id=eq.${scope.userId}&select=full_name&limit=1`).then((r) => list(r)[0]?.full_name ?? ""),
  ]);
  if (!gate) return { ok: false, res: NextResponse.json({ error: "Bills & accounts opens with the Growth Plan. See My plan.", code: "plan_needed" }, { status: 403 }) };
  if (!setup) return { ok: false, res: NextResponse.json({ error: NOT_READ }, { status: 503 }) };
  const general = gate === "general";
  const name = (row?.name || prof || "").trim().slice(0, 60);
  if (scope.role === "owner") return { ok: true, scope, setup, access: { title: "Owner", rights: MS_ALL_RIGHTS, owner: true, name: name || "Owner", store: "", agentId: "", general } };
  const st = row ? setup.staff[row.id] : undefined;
  const has: MsRight[] = scope.tasks ? billRights(scope.tasks) : st ? st.rights : scope.role === "manager" ? MS_MANAGER_RIGHTS : ["bill"];
  // The CA sees everything and changes nothing by that: the two rights to look count only where something is read.
  const rights0: MsRight[] = has.includes("books") && request.method === "GET" ? [...new Set<MsRight>([...has, "reports", "cost"])] : has;
  // The person's own limits (owner, Staff → this person): see the purchase cost, give this much discount (lib/staff-limits.ts).
  const limits = row ? await limitsOf(row.id, scope.ownerId) : null;
  const rights = rightsWithLimits(rights0, limits) as MsRight[];
  return { ok: true, scope, setup, access: { title: st?.title || (scope.role === "manager" ? "Manager" : "Counter"), rights, owner: false, name, store: st?.store ?? "", agentId: row?.id ?? "", general, ...(typeof limits?.discount_bp === "number" ? { discountBp: limits.discount_bp } : {}) } };
}

/** Cost and profit are for those with the "cost" right only. */
import { rightsWithLimits, type StaffLimits } from "@/lib/staff-limits";
/** The person's own limits (crm_agents.limits, migration 0154); null until it is run or when none are set. */
async function limitsOf(rowId: string, ownerId: string): Promise<StaffLimits | null> {
  const r = await restAsService<{ limits: StaffLimits | null }[]>(`crm_agents?id=eq.${rowId}&owner_id=eq.${ownerId}&select=limits&limit=1`).catch(() => null);
  return r?.ok ? list(r)[0]?.limits ?? null : null;
}
export const hideCost = <T extends ItemRow>(i: T, a: MsAccess): T => (msHas(a, "cost") ? i : { ...i, cost_paise: 0 });
export function hideBillCost(b: BillRow, a: MsAccess): BillRow {
  return msHas(a, "cost") ? b : { ...b, profit_paise: 0, lines: (b.lines ?? []).map((l) => ({ ...l, cost: 0 })) };
}

/* ---------------- items and units ---------------- */

/* Batches and expiry (migration 0147). Every screen must answer before the migration has run: the table is probed once (and again after
 * five minutes while it is missing); without it items are read without the batch switch and there are no batches. */
let batchMemo: { ok: boolean; until: number } | null = null;
export async function batchReady(): Promise<boolean> {
  if (batchMemo && (batchMemo.ok || batchMemo.until > Date.now())) return batchMemo.ok;
  const r = await restAsService("ms_batches?select=id&limit=1").catch(() => ({ ok: false }));
  batchMemo = { ok: r.ok, until: Date.now() + 5 * 60_000 };
  return r.ok;
}
/* Units and part quantities (migration 0158), the same way: probed once; without the column every item is in pieces, as it was. */
let unitMemo: { ok: boolean; until: number } | null = null;
/** Has migration 0160 run (wholesale price, the note of corrected counts)? Asked once in five minutes until it has. */
let moreMemo: { ok: boolean; until: number } | null = null;
export async function moreReady(): Promise<boolean> {
  if (moreMemo && (moreMemo.ok || moreMemo.until > Date.now())) return moreMemo.ok;
  const r = await restAsService("ms_items?select=price2_paise&limit=1").catch(() => ({ ok: false }));
  moreMemo = { ok: r.ok, until: Date.now() + 5 * 60_000 };
  return moreMemo.ok;
}
export async function unitReady(): Promise<boolean> {
  if (unitMemo && (unitMemo.ok || unitMemo.until > Date.now())) return unitMemo.ok;
  const r = await restAsService("ms_items?select=unit&limit=1").catch(() => ({ ok: false }));
  unitMemo = { ok: r.ok, until: Date.now() + 5 * 60_000 };
  return r.ok;
}
/** { itemId: unit } of the items that have one. */
export async function unitsOf(ownerId: string, ids: string[]): Promise<Record<string, string>> {
  const ok = [...new Set(ids.filter(isUuid))];
  if (!ok.length || !(await unitReady())) return {};
  const r = await restAsService<{ id: string; unit: string | null }[]>(`ms_items?owner_id=eq.${ownerId}&id=in.(${ok.join(",")})&select=id,unit`);
  return Object.fromEntries(list(r).filter((x) => x.unit).map((x) => [x.id, x.unit as string]));
}
/** The fields of an item as the table can take them today: the batch switch only once migration 0147 has run, the unit once 0158 has. */
export async function itemFieldsFor<T extends { track_batch?: boolean; unit?: string; price2_paise?: number }>(f: T): Promise<T> {
  let out: T = f;
  if (!(await moreReady())) { const { price2_paise, ...rest } = out; void price2_paise; out = rest as T; }
  if (!(await unitReady())) { const { unit, ...rest } = out; void unit; out = rest as T; }
  if (await batchReady()) return out;
  const { track_batch, ...rest } = out; void track_batch;
  return rest as T;
}
/** Items, with the batch switch where the table has it. */
async function readItems(q: string): Promise<ItemRow[]> {
  if ((await batchReady()) && (await unitReady()) && (await moreReady())) { const r = await restAsService<ItemRow[]>(`ms_items?${q}&select=${ITEM_COLS_MORE}`); if (r.ok) return list(r).map((i) => ({ ...i, unit: i.unit || "" })); }
  if ((await batchReady()) && (await unitReady())) { const r = await restAsService<ItemRow[]>(`ms_items?${q}&select=${ITEM_COLS_UNIT}`); if (r.ok) return list(r).map((i) => ({ ...i, unit: i.unit || "" })); }
  if (await batchReady()) { const r = await restAsService<ItemRow[]>(`ms_items?${q}&select=${ITEM_COLS_BATCH}`); if (r.ok) return list(r); }
  return list(await restAsService<ItemRow[]>(`ms_items?${q}&select=${ITEM_COLS}`)).map((i) => ({ ...i, track_batch: false }));
}
export async function itemsOf(ownerId: string, all = false): Promise<ItemRow[]> {
  return readItems(`owner_id=eq.${ownerId}${all ? "" : "&active=is.true"}&order=name&limit=5000`);
}
export async function itemsByIds(ownerId: string, ids: string[]): Promise<ItemRow[]> {
  const ok = [...new Set(ids.filter(isUuid))];
  if (!ok.length) return [];
  return readItems(`owner_id=eq.${ownerId}&id=in.(${ok.join(",")})`);
}
export const itemById = async (ownerId: string, id: unknown): Promise<ItemRow | null> => (isUuid(id) ? (await readItems(`owner_id=eq.${ownerId}&id=eq.${id}&limit=1`))[0] ?? null : null);
/** The batches of the shop (or of these items), the soonest expiry first. None before the migration. */
export async function batchesOf(ownerId: string, itemIds?: string[], onlyInStock = false): Promise<BatchRow[]> {
  if (!(await batchReady())) return [];
  const ids = itemIds ? [...new Set(itemIds.filter(isUuid))] : null;
  if (ids && !ids.length) return [];
  return list(await restAsService<BatchRow[]>(`ms_batches?owner_id=eq.${ownerId}${ids ? `&item_id=in.(${ids.join(",")})` : ""}${onlyInStock ? "&qty=gt.0" : ""}&select=${BATCH_COLS}&order=expiry_date.asc.nullslast,created_at.asc&limit=20000`));
}
export const batchById = async (ownerId: string, id: unknown): Promise<BatchRow | null> => (isUuid(id) && (await batchReady()) ? list(await restAsService<BatchRow[]>(`ms_batches?owner_id=eq.${ownerId}&id=eq.${id}&select=${BATCH_COLS}&limit=1`))[0] ?? null : null);
/** A batch's count moves in one statement (never below what two counters at once would lose). The item's own count moves apart, as before. */
export async function batchQtyAdd(ownerId: string, batchId: string, delta: number): Promise<void> {
  if (!delta) return;
  await restAsService("rpc/ms_batch_qty_add", { method: "POST", body: JSON.stringify({ p_owner: ownerId, p_batch: batchId, p_delta: delta }) });
}
/** Goods of a purchase came in as a batch: the same number and expiry already on the shelf grows; else a new batch. The item's count is
 *  moved by the caller (qtyAdd), as it always was. Returns the batch's id, or null when the table is not there yet. */
export async function batchIn(ownerId: string, itemId: string, b: { batch_no: string; mfg_date: string | null; expiry_date: string | null; qty: number; cost: number; mrp: number }, purchaseId: string | null): Promise<string | null> {
  if (!(await batchReady())) return null;
  if (b.batch_no) {
    const same = list(await restAsService<BatchRow[]>(`ms_batches?owner_id=eq.${ownerId}&item_id=eq.${itemId}&batch_no=eq.${encodeURIComponent(b.batch_no)}&expiry_date=${b.expiry_date ? `eq.${b.expiry_date}` : "is.null"}&select=${BATCH_COLS}&limit=1`))[0];
    if (same) { await batchQtyAdd(ownerId, same.id, b.qty); return same.id; }
  }
  const r = await restAsService<{ id: string }[]>("ms_batches?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: ownerId, item_id: itemId, batch_no: b.batch_no, mfg_date: b.mfg_date, expiry_date: b.expiry_date, qty: b.qty, cost: b.cost, mrp: b.mrp, purchase_id: purchaseId }) });
  return list(r)[0]?.id ?? null;
}
/** How many units of each serial item are in stock (in one place when `store` is given: "" = the main shop). */
export async function unitCounts(ownerId: string, store?: string | null): Promise<Record<string, number>> {
  const at = typeof store === "string" ? `&store=eq.${encodeURIComponent(store)}` : "";
  const rows = list(await restAsService<{ item_id: string }[]>(`ms_units?owner_id=eq.${ownerId}&status=eq.in_stock${at}&select=item_id&limit=20000`));
  const out: Record<string, number> = {};
  for (const r of rows) out[r.item_id] = (out[r.item_id] ?? 0) + 1;
  return out;
}
export async function unitByImei(ownerId: string, imei: string): Promise<UnitRow | null> {
  const c = cleanCode(imei, 20);
  if (!c) return null;
  return list(await restAsService<UnitRow[]>(`ms_units?owner_id=eq.${ownerId}&or=(imei1.eq.${c},imei2.eq.${c},serial_no.eq.${c})&select=${UNIT_COLS}&limit=1`))[0] ?? null;
}
export async function qtyAdd(ownerId: string, itemId: string, delta: number, cost?: number, store = ""): Promise<void> {
  await restAsService("rpc/ms_qty_add", { method: "POST", body: JSON.stringify({ p_owner: ownerId, p_item: itemId, p_delta: delta, p_cost: cost ?? null }) });
  // ms_items.qty is the whole stock; a branch keeps its own count too (the main shop's is the rest).
  if (store) await restAsService("rpc/ms_store_qty_add", { method: "POST", body: JSON.stringify({ p_owner: ownerId, p_item: itemId, p_store: store, p_delta: delta }) });
}
/** Counted stock in each branch: { itemId: { storeId: qty } }. */
export async function branchQtys(ownerId: string): Promise<Record<string, Record<string, number>>> {
  const rows = list(await restAsService<{ item_id: string; store: string; qty: number }[]>(`ms_store_qty?owner_id=eq.${ownerId}&select=item_id,store,qty&limit=50000`));
  const out: Record<string, Record<string, number>> = {};
  for (const r of rows) (out[r.item_id] ??= {})[r.store] = r.qty;
  return out;
}
/** The counted stock of an item in one place: a branch's own count, or for the main shop ("") the whole stock minus the branches. */
export const qtyAt = (i: Pick<ItemRow, "id" | "qty">, store: string, branches: Record<string, Record<string, number>>) =>
  store ? branches[i.id]?.[store] ?? 0 : i.qty - Object.values(branches[i.id] ?? {}).reduce((a, b) => a + b, 0);

/* ---------------- bills ---------------- */

/** from_paper: the order or proforma it was made from (lib/papers-server.ts). */
/** created_at: only for a bill of an earlier day typed in afterwards (noon of that day, India time). */
export type NewBill = { from_paper?: string; created_at?: string } & Partial<Pick<BillRow, "ref_bill_id" | "store">> & Pick<BillRow, "customer_name" | "customer_phone" | "customer_gstin" | "customer_state" | "lines" | "payments" | "discount_paise" | "notes" | "due_date" | "client_id" | "created_by" | "created_by_name">;

/**
 * The bill's lines made true against the stock: cost, HSN, GST rate and warranty always come from the item (never from the app);
 * a serial item needs an IMEI that is in stock and belongs to it. Returns the problem in plain words, or the lines.
 */
export async function trueLines(ownerId: string, lines: BillLine[], kind: BillKind, store: string | null = null): Promise<{ error: string } | { lines: BillLine[] }> {
  const items = await itemsByIds(ownerId, lines.map((l) => l.itemId));
  // The batches of the items that keep them: a sale takes the batch that expires first unless the counter picked one (lib/mobile.ts).
  const tracked = items.filter((i) => i.track_batch && !i.serial).map((i) => i.id);
  const batches = tracked.length ? await batchesOf(ownerId, tracked) : [], today = istDay();
  const seen = new Set<string>();
  const out: BillLine[] = [];
  for (const l of lines) {
    const it = items.find((i) => i.id === l.itemId);
    // The unit is the item's own, never the one sent: a free-typed line and an item in pieces are whole numbers.
    const { unit: sentUnit, ...bare } = l; void sentUnit;
    if (!it) { out.push(noBatch({ ...bare, qty: Math.max(1, Math.round(l.qty)), itemId: "", unitId: "", imei: "", cost: 0 })); continue; }   // a free-typed line (no stock)
    const base = { ...bare, qty: isLoose(it.unit) ? l.qty : Math.max(1, qtyFor(it.unit, l.qty)), ...(it.unit ? { unit: it.unit } : {}), name: l.name || it.name, hsn: it.hsn, gstBp: it.gst_bp, warrantyMonths: it.warranty_months, cost: it.cost_paise };
    if (!it.serial && it.track_batch) {
      const mine = batches.filter((b) => b.item_id === it.id), plain = { ...base, imei: "", unitId: "" };
      if (l.batchId) {
        // Picked on purpose (an expired batch too — a debit note sends it back): it must be this item's.
        const b = mine.find((x) => x.id === l.batchId);
        if (!b) return { error: `Batch${l.batchNo ? ` ${l.batchNo}` : ""} of ${it.name} was not found. Pick the batch again.` };
        out.push(withBatch(plain, b, it)); continue;
      }
      // An estimate moves no stock, so it names no batch yet; the bill made from it picks then.
      if (kind !== "sale") { out.push(noBatch(plain)); continue; }
      const { picks, left } = pickBatches(mine, l.qty, today);
      for (const part of splitByBatches(noBatch(plain), picks, left)) { const b = mine.find((x) => x.id === part.batchId); out.push(b ? withBatch(part, b, it) : part); }
      continue;
    }
    if (!it.serial) { out.push(noBatch({ ...base, imei: "", unitId: "" })); continue; }
    if (!l.imei) return { error: `Scan the IMEI of ${it.name}.` };
    if (seen.has(l.imei)) return { error: `IMEI ${l.imei} is on the bill twice.` };
    seen.add(l.imei);
    const u = await unitByImei(ownerId, l.imei);
    if (!u || u.item_id !== it.id) return { error: `IMEI ${l.imei} is not in your stock of ${it.name}.` };
    if (kind === "sale" && u.status !== "in_stock") return { error: `IMEI ${l.imei} is already ${u.status === "sold" ? "sold" : u.status}.` };
    if (kind === "sale" && store !== null && (u.store || "") !== store) return { error: `IMEI ${l.imei} is in the stock of another branch. Move it here first (Mobile shop → Stock transfer).` };
    out.push(noBatch({ ...base, qty: 1, imei: u.imei1, unitId: u.id, cost: u.cost_paise || it.cost_paise }));
  }
  return { lines: out };
}
/** A line of an item without batches carries no batch, whatever the app sent. */
const noBatch = (l: BillLine): BillLine => { const { batchId, batchNo, expiry, ...rest } = l; void batchId; void batchNo; void expiry; return rest; };
/** The line with its batch: number and expiry for the print, the batch's own cost for the profit (else the item's). */
const withBatch = (l: BillLine, b: BatchRow, it: ItemRow): BillLine => ({ ...noBatch(l), batchId: b.id, ...(b.batch_no ? { batchNo: b.batch_no } : {}), ...(b.expiry_date ? { expiry: b.expiry_date } : {}), cost: b.cost || it.cost_paise });

/** noStock: a repair bill — its parts already left the stock when they were put on the job. */
export async function createBill(scope: Scope, setup: MsSetup, kind: BillKind, f: NewBill, noStock = false): Promise<BillRow | null> {
  // A bill made offline and sent twice is saved once.
  if (f.client_id) {
    const had = list(await restAsService<BillRow[]>(`ms_bills?owner_id=eq.${scope.ownerId}&client_id=eq.${encodeURIComponent(f.client_id)}&select=${BILL_COLS}&limit=1`))[0];
    if (had) return had;
  }
  const t = billTotals(billInputOf(f), setup);
  // The year of the bill number is the year of the bill's own day.
  const fy = finYear(new Date(`${f.created_at ? f.created_at.slice(0, 10) : istDay()}T12:00:00`));
  const prefix = kind === "sale" ? setup.billPrefix : kind === "return" ? "CN" : setup.estimatePrefix;
  for (let tries = 0; tries < 4; tries++) {
    const last = list(await restAsService<{ number: number }[]>(`ms_bills?owner_id=eq.${scope.ownerId}&kind=eq.${kind}&fin_year=eq.${fy}&select=number&order=number.desc&limit=1`))[0];
    const number = (last?.number ?? 0) + 1;
    const row = {
      ...f, owner_id: scope.ownerId, kind, number, fin_year: fy, code: `${prefix}/${fy}/${number}`, gst_on: setup.gstOn,
      // A return is settled as it is made: its payments are the money given back.
      status: kind === "return" || (kind === "sale" && t.balance <= 0) ? "paid" : "open", total_paise: t.total, gst_paise: t.gst, balance_paise: kind === "return" ? 0 : t.balance, profit_paise: t.profit,
    };
    const r = await restAsService<BillRow[]>(`ms_bills?select=${BILL_COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
    if (r.ok) {
      const bill = list(r)[0] ?? null;
      if (bill && kind === "sale" && !noStock) await moveStock(scope.ownerId, bill, -1).catch((e) => console.error("[mobile] stock out", e));
      if (bill && kind === "return") await moveStock(scope.ownerId, bill, 1).catch((e) => console.error("[mobile] stock back", e));
      if (bill?.customer_phone && kind !== "return") await linkCustomerPhone(scope.ownerId, bill.customer_phone, bill.customer_name, `📱 ${kind === "sale" ? "Bill" : "Estimate"} ${bill.code} · ₹${Math.round(bill.total_paise / 100).toLocaleString("en-IN")}`, kind === "sale" ? "converted" : "interested", kind === "sale" ? bill.total_paise : 0).catch(() => undefined);
      // Payment sound (lib/payment-note.ts): money taken with the bill itself. Not an exchange, points or an advance taken earlier — those are
      // no new money, nor a repair job's advance copied on to its bill (it was told when it came); and the owner's own bill only writes it
      // down (a staff login's bill tells the owner's phones).
      if (bill && kind === "sale") for (const [i, p] of (bill.payments ?? []).entries()) {
        if (!(p.paise > 0) || p.mode === "other" || /^(Exchange|Points|Advance|Return|TDS) /.test(p.ref || "")) continue;
        if (p.at && Date.parse(bill.created_at) - Date.parse(p.at) > 120_000) continue;
        await notePayment({ ownerId: scope.ownerId, source: "bill_counter", paise: p.paise, payer: bill.customer_name || bill.customer_phone, ref: `bill:${bill.id}:${p.key || `n${i}`}`, mode: p.mode, href: `/poster/mobile/bill/${bill.id}`, byName: f.created_by_name, at: p.at, push: scope.userId !== scope.ownerId, note: bill.code });
      }
      return bill;
    }
    // The same bill arrived twice at the same moment (two taps): the other one is saved, so that bill is the answer.
    if (f.client_id && (r.status === 409 || /duplicate key/i.test(r.text))) {
      const twin = list(await restAsService<BillRow[]>(`ms_bills?owner_id=eq.${scope.ownerId}&client_id=eq.${encodeURIComponent(f.client_id)}&select=${BILL_COLS}&limit=1`))[0];
      if (twin) return twin;
    }
    if (r.status !== 409 && !/duplicate key/i.test(r.text)) { console.error("[mobile] bill save", r.status, r.text.slice(0, 200)); return null; }
  }
  return null;
}

/** Stock out on a sale (dir −1), back in on a cancel (dir +1): counted items by qty, serial items by their unit. A line of a batch
 *  moves its batch's count too (the item's count is the whole stock, as before). */
export async function moveStock(ownerId: string, bill: BillRow, dir: 1 | -1): Promise<void> {
  const now = new Date().toISOString();
  for (const l of bill.lines ?? []) {
    if (!l.itemId) continue;
    if (l.unitId) {
      const patch = dir === -1 ? { status: "sold", bill_id: bill.id, sold_at: now } : { status: "in_stock", bill_id: null, sold_at: null };
      await restAsService(`ms_units?id=eq.${l.unitId}&owner_id=eq.${ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch) });
    } else {
      await qtyAdd(ownerId, l.itemId, dir * l.qty, undefined, bill.store || "");
      if (l.batchId) await batchQtyAdd(ownerId, l.batchId, dir * l.qty).catch((e) => console.error("[mobile] batch qty", e));
    }
  }
}

export function withTotals(b: BillRow, gstOn: boolean, stateCode: string): Pick<BillRow, "total_paise" | "gst_paise" | "balance_paise" | "profit_paise" | "status"> {
  const t = billTotals(billInputOf(b), { gstOn, stateCode });
  const status = b.status === "cancelled" || b.status === "converted" ? b.status : b.kind === "return" || (b.kind === "sale" && t.balance <= 0) ? "paid" : "open";
  return { total_paise: t.total, gst_paise: t.gst, balance_paise: t.balance, profit_paise: t.profit, status };
}
export async function billById(ownerId: string, id: string): Promise<BillRow | null> {
  if (!isUuid(id)) return null;
  return list(await restAsService<BillRow[]>(`ms_bills?id=eq.${id}&owner_id=eq.${ownerId}&select=${BILL_COLS}&limit=1`))[0] ?? null;
}
/** `lang`: a language of src/lib/langs.ts other than Hindi / English puts `&lang=` in the link, so the customer's copy draws its words in it. */
export const billLink = (b: Pick<BillRow, "id" | "token">, lang?: LangCode | null) => `${SITE_URL}/mb/${b.id}?t=${b.token}${lang && lang !== "hi" && lang !== "en" ? `&lang=${lang}` : ""}`;

/** The language a bill's WhatsApp text goes in: the shop's pin (card.customerLang), else what the CRM knows of this customer (leads.lang),
 *  else Hindi as before. Any read that fails = Hindi; a bill always goes out. */
export async function billLangFor(ownerId: string, phone: string | null): Promise<LangCode> {
  try {
    const [cards, leads] = await Promise.all([
      restAsService<{ data: { customerLang?: string; language?: string } | null }[]>(`cards?owner_id=eq.${ownerId}&order=created_at.asc&limit=1&select=data`),
      phone && /^\+91[6-9]\d{9}$/.test(phone) ? restAsService<{ lang: string | null }[]>(`leads?owner_id=eq.${ownerId}&phone=eq.${encodeURIComponent(phone)}&select=lang&limit=1`) : Promise.resolve(null),
    ]);
    // The card's own language is left out on purpose: a bill's text was Hindi for every shop until now, and stays so unless the shop pins
    // a language or the customer has one.
    return customerLang({ card: { customerLang: cards.ok ? cards.data?.[0]?.data?.customerLang : undefined }, leadLang: leads?.ok ? leads.data?.[0]?.lang : null });
  } catch { return "hi"; }
}
export const shopOf = async (ownerId: string, setup: MsSetup) => setup.shopName || (await shopName(ownerId)) || "हमारी दुकान";

/** Every bill of one customer (for points and what they owe). */
export async function customerBills(ownerId: string, phone: string): Promise<BillRow[]> {
  if (!/^\+91[6-9]\d{9}$/.test(phone)) return [];
  return list(await restAsService<BillRow[]>(`ms_bills?owner_id=eq.${ownerId}&customer_phone=eq.${encodeURIComponent(phone)}&kind=in.(sale,return)&select=${BILL_COLS}&order=created_at.desc&limit=2000`));
}

export async function sendBill(scope: Scope, setup: MsSetup, b: BillRow): Promise<{ sent: boolean; link: string; error?: string }> {
  let extra = "";
  if (setup.points.on && b.kind === "sale" && b.customer_phone) {
    const got = pointsEarned(b.total_paise, setup.points);
    const bal = pointsBalance(await customerBills(scope.ownerId, b.customer_phone), setup.points).balance;
    if (got || bal) extra = `⭐ ${got ? `+${got} points · ` : ""}कुल ${bal} points (₹${Math.floor((bal * setup.points.worth) / 100)} के) — अगली ख़रीद पर काम आएँगे`;
  }
  // The customer's language (29 Dec 2026): the shop's pin, else what the CRM knows of this customer, else Hindi as before.
  const lang = await billLangFor(scope.ownerId, b.customer_phone);
  const text = billMessage(b, await shopOf(scope.ownerId, setup), billLink(b, lang), lang, extra);
  const link = b.customer_phone ? `https://wa.me/${b.customer_phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}` : "";
  if (!b.customer_phone) return { sent: false, link, error: "No customer number on this bill." };
  if (!(await shopSend(scope, b.customer_phone, text))) return { sent: false, link, error: "The shop's WhatsApp is not linked — send it with the button." };
  return { sent: true, link };
}

/* ---------------- udhaar reminders ---------------- */

type DueRow = Pick<BillRow, "id" | "token" | "code" | "customer_name" | "customer_phone" | "balance_paise" | "created_at" | "reminded_at" | "store" | "due_date">;
/** Open udhaar bills, grouped by customer mobile (oldest bill first). `ids`: only these bills' customers. */
export async function dueByCustomer(ownerId: string, ids?: string[]): Promise<Map<string, DueRow[]>> {
  const rows = list(await restAsService<DueRow[]>(`ms_bills?owner_id=eq.${ownerId}&kind=eq.sale&status=eq.open&balance_paise=gt.0&customer_phone=neq.&select=id,token,code,customer_name,customer_phone,balance_paise,created_at,reminded_at,store,due_date&order=created_at&limit=5000`));
  const want = ids ? new Set(rows.filter((r) => ids.includes(r.id)).map((r) => r.customer_phone)) : null;
  const out = new Map<string, DueRow[]>();
  for (const r of rows) if (!want || want.has(r.customer_phone)) out.set(r.customer_phone, [...(out.get(r.customer_phone) ?? []), r]);
  return out;
}
export type RemindResult = { sent: number; skipped: number; manual: { phone: string; name: string; paise: number; link: string }[] };
/**
 * Remind customers of their udhaar on WhatsApp: one message per customer with all their due bills. `minDays`: skip a customer
 * reminded (or whose newest bill was made) less than this many days ago. A shop without its WhatsApp linked gets wa.me links back.
 */
export async function sendReminders(scope: Scope, setup: MsSetup, opts: { ids?: string[]; minDays: number; max: number; auto?: boolean }): Promise<RemindResult> {
  const groups = await dueByCustomer(scope.ownerId, opts.ids);
  const shop = await shopOf(scope.ownerId, setup);
  const cut = Date.now() - opts.minDays * 86400_000;
  const out: RemindResult = { sent: 0, skipped: 0, manual: [] };
  for (const [phone, bills] of groups) {
    if (out.sent + out.manual.length >= opts.max) { out.skipped += 1; continue; }
    const last = Math.max(...bills.map((b) => Date.parse(b.reminded_at || "") || 0));
    const newest = Math.max(...bills.map((b) => Date.parse(b.created_at)));
    if (opts.minDays > 0 && (last > cut || newest > cut)) { out.skipped += 1; continue; }
    // The daily run obeys the owner's "stop all automatic sending" and the customer's own stop; a reminder sent by hand goes.
    if (opts.auto && (await autoStopFor(scope.ownerId, phone))) { out.skipped += 1; continue; }
    const name = bills.find((b) => b.customer_name)?.customer_name ?? "";
    const text = remindMessage(name, shop, bills.map((b) => ({ code: b.code, balance_paise: b.balance_paise, created_at: b.created_at, link: billLink(b) })), setup.upi);
    const ok = await shopSend(scope, phone, text);
    if (ok) out.sent += 1;
    else out.manual.push({ phone, name, paise: bills.reduce((a, b) => a + b.balance_paise, 0), link: `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}` });
    if (ok) await restAsService(`ms_bills?owner_id=eq.${scope.ownerId}&id=in.(${bills.map((b) => b.id).join(",")})`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ reminded_at: new Date().toISOString() }) });
  }
  return out;
}
