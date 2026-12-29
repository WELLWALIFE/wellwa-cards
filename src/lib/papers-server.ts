import "server-only";
// Business papers — server side (rules in lib/papers.ts, table ms_papers, migration 0142). The rights are those of Bills & accounts
// (lib/mobile-server.ts). Whatever moves stock or money first CLAIMS the row (updated_at must still be what was read), so two taps
// or two people never send the same goods or bill the same challan twice.
import { restAsService } from "@/lib/poster-server";
import type { Scope } from "@/lib/crm-server";
import { leadIn } from "@/lib/crm-pro3";
import { shopSend } from "@/lib/jobs-server";
import { finYear, type Payment } from "@/lib/jewellery";
import { istDay, isUuid, linkCustomerPhone } from "@/lib/jewellery-server";
import { notePayment } from "@/lib/payment-note";
import { BILL_COLS, itemTitle, type BillLine, type BillRow, type MsSetup } from "@/lib/mobile";
import { billById, createBill, itemsByIds, itemsOf, moveStock, msHas, shopOf, trueLines, withTotals } from "@/lib/mobile-server";
import type { MsAccess } from "@/lib/mobile-types";
import { SITE_URL } from "@/lib/site-url";
import {
  PAPER_COLS, advanceLeft, challanBillLines, discountShare, freeAdvance, goneOf, grnLines, orderStatus, paperDef, paperMessage, paperTotals, quoteLines, restLines, stillOut, putAdvances, usedOf,
  type Draft, type PaperKind, type PaperLine, type PaperMeta, type PaperRow, type PaperStatus,
} from "@/lib/papers";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const enc = encodeURIComponent;
const now = () => new Date().toISOString();
export type Fail = { error: string; status?: number };

/* ---------------- who may see what ---------------- */

/** Customer papers belong to those who bill; a supplier's to those who keep the stock; money paid to those who write expenses. */
export const maySee = (a: MsAccess, k: PaperKind) => msHas(a, "reports") || msHas(a, paperDef(k).right) || (k === "voucher" && msHas(a, "stock") && msHas(a, "cost"));
export const mayMake = (a: MsAccess, k: PaperKind) => msHas(a, paperDef(k).right) || (k === "voucher" && msHas(a, "stock") && msHas(a, "cost"));
/** Without "see all bills" a login sees only the customer papers it made itself, as with bills. */
export const mayOpen = (a: MsAccess, s: Scope, p: PaperRow) => maySee(a, p.kind) && (msHas(a, "reports") || (paperDef(p.kind).side === "supplier" && p.kind !== "voucher") || p.created_by === s.userId);
/** The cost of goods is for those with the "cost" right; on a supplier's paper the price IS the cost. */
export function hidePaper(p: PaperRow, a: MsAccess): PaperRow {
  if (msHas(a, "cost")) return p;
  const sup = paperDef(p.kind).side === "supplier" && !paperDef(p.kind).money;
  return { ...p, ...(sup ? { total_paise: 0, gst_paise: 0, discount_paise: 0 } : {}), lines: (p.lines ?? []).map((l) => ({ ...l, cost: 0, ...(sup ? { price: 0, discount: 0 } : {}) })) };
}

/* ---------------- read ---------------- */

export async function paperById(ownerId: string, id: unknown): Promise<PaperRow | null> {
  if (!isUuid(id)) return null;
  return list(await restAsService<PaperRow[]>(`ms_papers?id=eq.${id}&owner_id=eq.${ownerId}&select=${PAPER_COLS}&limit=1`))[0] ?? null;
}
const papersFrom = async (ownerId: string, id: string) => list(await restAsService<PaperRow[]>(`ms_papers?owner_id=eq.${ownerId}&from_id=eq.${id}&select=${PAPER_COLS}&order=created_at&limit=300`));
const billsFrom = async (ownerId: string, id: string) => list(await restAsService<Pick<BillRow, "id" | "code" | "status" | "lines" | "total_paise">[]>(`ms_bills?owner_id=eq.${ownerId}&from_paper=eq.${id}&kind=eq.sale&select=id,code,status,lines,total_paise&order=created_at&limit=300`));
export async function around(ownerId: string, p: PaperRow) {
  const [papers, bills, up, est, bill] = await Promise.all([papersFrom(ownerId, p.id), billsFrom(ownerId, p.id), p.from_id ? paperById(ownerId, p.from_id) : null, p.from_bill ? billById(ownerId, p.from_bill) : null, p.bill_id ? billById(ownerId, p.bill_id) : null]);
  return { papers, bills, up, est, bill, gone: goneOf(p, papers, bills) };
}
/** Open advances: all of the business, or of one customer. */
export async function openAdvances(ownerId: string, phone = "", since = ""): Promise<PaperRow[]> {
  const r = await restAsService<PaperRow[]>(`ms_papers?owner_id=eq.${ownerId}&kind=eq.receipt&status=eq.open${phone ? `&party_phone=eq.${enc(phone)}` : ""}${since ? `&created_at=gte.${enc(since)}` : ""}&select=${PAPER_COLS}&order=created_at&limit=2000`).catch(() => ({ data: null }));
  return list(r).filter((p) => advanceLeft(p) > 0);
}
export const paperLink = (p: Pick<PaperRow, "id" | "token">) => `${SITE_URL}/mb/${p.id}?t=${p.token}`;

/* ---------------- write ---------------- */

export type NewPaper = Partial<Omit<PaperRow, "id" | "owner_id" | "kind" | "number" | "fin_year" | "code" | "token" | "created_at" | "updated_at">> & Pick<PaperRow, "created_by" | "created_by_name">;
export async function insertPaper(ownerId: string, setup: MsSetup, kind: PaperKind, f: NewPaper): Promise<PaperRow | null> {
  const def = paperDef(kind), fy = finYear(new Date(`${istDay()}T12:00:00`));
  const same = async () => f.client_id ? list(await restAsService<PaperRow[]>(`ms_papers?owner_id=eq.${ownerId}&client_id=eq.${enc(f.client_id)}&select=${PAPER_COLS}&limit=1`))[0] ?? null : null;
  const had = await same(); if (had) return had;
  const gst_on = f.gst_on ?? setup.gstOn;
  const t = def.money ? null : paperTotals({ lines: f.lines ?? [], discount_paise: f.discount_paise ?? 0, party_state: f.party_state ?? "", gst_on }, setup.stateCode);
  for (let i = 0; i < 5; i++) {
    const last = list(await restAsService<{ number: number }[]>(`ms_papers?owner_id=eq.${ownerId}&kind=eq.${kind}&fin_year=eq.${fy}&select=number&order=number.desc&limit=1`))[0];
    const number = (last?.number ?? 0) + 1;
    const row = { ...f, owner_id: ownerId, kind, number, fin_year: fy, code: `${def.prefix}/${fy}/${number}`, gst_on, total_paise: t ? t.total : f.total_paise ?? 0, gst_paise: t ? t.gst : 0 };
    const r = await restAsService<PaperRow[]>(`ms_papers?select=${PAPER_COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
    if (r.ok) return list(r)[0] ?? null;
    const twin = await same(); if (twin) return twin;
    // Not the number: this purchase, expense or payment already has its paper. The caller looks it up.
    if (/ms_papers_(purchase|expense|pay)_idx/.test(r.text)) return null;
    if (r.status !== 409 && !/duplicate key/i.test(r.text)) { console.error("[papers] save", r.status, r.text.slice(0, 200)); return null; }
  }
  return null;
}
/** Change a paper only if nobody changed it since it was read. */
export async function claimPaper(p: Pick<PaperRow, "id" | "owner_id" | "updated_at">, patch: Partial<PaperRow>): Promise<PaperRow | null> {
  return list(await restAsService<PaperRow[]>(`ms_papers?id=eq.${p.id}&owner_id=eq.${p.owner_id}&updated_at=eq.${enc(p.updated_at)}&select=${PAPER_COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: now() }) }))[0] ?? null;
}
/** An order being sent or billed is held for a moment: two people at once would otherwise both find the same goods still to go. */
const heldNow = (p: PaperRow) => !!p.meta.hold && Date.now() - Date.parse(p.meta.hold) < 20_000;
const holdOf = (p: PaperRow): Partial<PaperRow> => ({ meta: { ...p.meta, hold: now() } });
const CHANGED: Fail = { error: "This paper was changed a moment ago. Open it again.", status: 409 };

/** The order looks again at what has gone. */
export async function syncOrder(ownerId: string, id: string | null | undefined): Promise<void> {
  for (let i = 0; id && i < 3; i++) {
    const p = await paperById(ownerId, id);
    if (!p || p.status === "cancelled" || (p.kind !== "order" && p.kind !== "proforma")) return;
    const [papers, bills] = await Promise.all([papersFrom(ownerId, id), billsFrom(ownerId, id)]);
    const status: PaperStatus = p.kind === "order" ? orderStatus(p, goneOf(p, papers, bills)) : papers.some((x) => x.kind !== "receipt" && x.status !== "cancelled") || bills.some((b) => b.status !== "cancelled") ? "done" : "open";
    const { hold, ...meta } = p.meta;
    if ((status === p.status && !hold) || (await claimPaper(p, { status, meta }))) return;
  }
}

/** Units of a challan are "sold" from the day they go; the bill made later puts its own number on them (moveStock reads only these). */
const asBill = (p: Pick<PaperRow, "store">, lines: BillLine[]) => ({ id: null, lines, store: p.store } as unknown as BillRow);
const stock = (p: PaperRow, lines: BillLine[], dir: 1 | -1) => moveStock(p.owner_id, asBill(p, lines), dir);

export type MakeInput = {
  kind: PaperKind; party_name: string; party_phone: string; party_gstin: string; party_state: string; party_address: string; ship_to: string;
  lines: PaperLine[]; discount_paise: number; meta: PaperMeta; notes: string; client_id: string | null; store: string; from: string; purchase_id: string;
};
/** A proforma, an order, a challan or a debit note. */
export async function makePaper(scope: Scope, setup: MsSetup, access: MsAccess, b: MakeInput): Promise<{ paper: PaperRow } | Fail> {
  const o = scope.ownerId, by = { created_by: scope.userId, created_by_name: access.name };
  if (b.client_id) { const had = list(await restAsService<PaperRow[]>(`ms_papers?owner_id=eq.${o}&client_id=eq.${enc(b.client_id)}&select=${PAPER_COLS}&limit=1`))[0]; if (had) return { paper: had }; }
  const goes = b.kind === "challan" || b.kind === "debit";
  let lines: PaperLine[];
  if (goes) {
    const tl = await trueLines(o, b.lines, "sale", setup.stores.length ? b.store : null);
    if ("error" in tl) return { error: tl.error, status: 400 };
    lines = tl.lines;
  } else {
    // Nothing leaves on these, so a phone needs no IMEI yet; tax, HSN and cost still come from the item.
    const items = await itemsByIds(o, b.lines.map((l) => l.itemId));
    lines = b.lines.map((l) => { const it = items.find((i) => i.id === l.itemId); return it ? { ...l, name: l.name || it.name, hsn: it.hsn, gstBp: it.gst_bp, warrantyMonths: it.warranty_months, cost: it.cost_paise, unitId: "", imei: "" } : { ...l, itemId: "", unitId: "", imei: "", cost: 0 }; });
  }
  const [what, id] = b.from.split(":");
  let up: PaperRow | null = null, est: BillRow | null = null;
  if (what === "paper") {
    up = await paperById(o, id);
    if (!up || !mayOpen(access, scope, up)) return { error: "The paper this comes from was not found.", status: 404 };
    if (up.status === "cancelled" || (up.kind !== "order" && up.kind !== "proforma")) return { error: "This paper cannot be taken further.", status: 400 };
    if (up.kind === "order") {
      const a = await around(o, up);
      if (!restLines(up, a.gone).length) return { error: "Everything on this order has already gone.", status: 400 };
      // Both at the same moment: the second one finds the order changed and stops here.
      if (goes && (heldNow(up) || !(await claimPaper(up, holdOf(up))))) return CHANGED;
    }
  } else if (what === "bill") {
    est = await billById(o, id);
    if (!est || est.kind !== "estimate" || (!msHas(access, "reports") && est.created_by !== scope.userId)) return { error: "Estimate not found.", status: 404 };
    if (b.kind !== "proforma" && est.status !== "open") return { error: "This estimate is already used or cancelled.", status: 400 };
  }
  if (what !== "paper") lines = lines.map((l) => { const { ref, ...x } = l; void ref; return x; });
  type Owed = { id: string; supplier_name: string; bill_no: string; total_paise: number; paid_paise: number };
  let pur: Owed | null = null;
  if (b.kind === "debit" && b.purchase_id) {
    pur = list(await restAsService<Owed[]>(`ms_purchases?id=eq.${b.purchase_id}&owner_id=eq.${o}&status=eq.received&select=id,supplier_name,bill_no,total_paise,paid_paise&limit=1`))[0] ?? null;
    if (!pur) return { error: "That purchase was not found.", status: 404 };
  }
  const paper = await insertPaper(o, setup, b.kind, {
    party_name: b.party_name, party_phone: b.party_phone, party_gstin: b.party_gstin, party_state: b.party_state, party_address: b.party_address, ship_to: b.ship_to, lines, discount_paise: b.discount_paise,
    meta: { ...b.meta, ...(what === "quote" && isUuid(id) ? { quote: id } : {}), ...(pur?.bill_no ? { about: `Your bill ${pur.bill_no}` } : {}) }, notes: b.notes, client_id: b.client_id, store: b.store,
    status: b.kind === "debit" ? "done" : "open", from_id: up?.id ?? null, from_bill: est?.id ?? null, purchase_id: pur?.id ?? null, ...by,
  });
  if (!paper) { if (up) await syncOrder(o, up.id); return { error: "Could not save. Please try again.", status: 500 }; }
  if (goes) await stock(paper, paper.lines, -1).catch((e) => console.error("[papers] stock out", e));
  if (pur) {
    const off = Math.max(0, Math.min(paper.total_paise, pur.total_paise - pur.paid_paise));
    if (off > 0) {
      const r = await restAsService<{ id: string }[]>(`ms_purchases?id=eq.${pur.id}&owner_id=eq.${o}&paid_paise=eq.${pur.paid_paise}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ paid_paise: pur.paid_paise + off }) });
      if (list(r).length) { const n = await claimPaper(paper, { meta: { ...paper.meta, adjusted: off } }); if (n) Object.assign(paper, n); }
    }
  }
  if (up) await syncOrder(o, up.id);
  if (est && b.kind !== "proforma") await restAsService(`ms_bills?id=eq.${est.id}&owner_id=eq.${o}&status=eq.open`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "converted", updated_at: now() }) });
  if (paper.party_phone && b.kind !== "debit") await linkCustomerPhone(o, paper.party_phone, paper.party_name, `${paperDef(b.kind).emoji} ${paperDef(b.kind).en} ${paper.code} · ₹${Math.round(paper.total_paise / 100).toLocaleString("en-IN")}`, "interested").catch(() => undefined);
  return { paper };
}

/* ---------------- a bill from an order, a proforma or challans ---------------- */

export async function billFromPapers(scope: Scope, setup: MsSetup, access: MsAccess, ids: string[]): Promise<{ bill: BillRow; advance: number } | Fail> {
  const o = scope.ownerId, want = [...new Set(ids.filter(isUuid))].slice(0, 100);
  const papers = want.length ? list(await restAsService<PaperRow[]>(`ms_papers?owner_id=eq.${o}&id=in.(${want.join(",")})&select=${PAPER_COLS}&order=created_at`)) : [];
  if (!papers.length || papers.length !== want.length || papers.some((p) => !mayOpen(access, scope, p))) return { error: "Paper not found.", status: 404 };
  const f = papers[0], many = f.kind === "challan";
  if (papers.length > 1 && !papers.every((p) => p.kind === "challan")) return { error: "Only challans can be put together on one bill.", status: 400 };
  const who = (p: PaperRow) => p.party_phone || p.party_name.trim().toLowerCase();
  if (papers.some((p) => who(p) !== who(f) || p.party_gstin !== f.party_gstin)) return { error: "These challans are of different customers.", status: 400 };
  if (papers.some((p) => p.store !== f.store || p.gst_on !== f.gst_on)) return { error: "These challans are of different branches or tax settings. Bill them separately.", status: 400 };
  if (papers.some((p) => p.status === "cancelled" || p.bill_id || (many && p.status !== "open"))) return { error: "One of these is already billed, returned or cancelled.", status: 400 };
  if (!many && f.kind !== "order" && f.kind !== "proforma") return { error: "A bill is made from a challan, an order or a proforma.", status: 400 };
  const phone = papers.find((p) => p.party_phone)?.party_phone ?? "";
  if (!phone) return { error: "Write the customer's mobile on this paper first (Change details). A bill whose money is still to come needs it.", status: 400 };

  let lines: BillLine[], discount: number;
  if (many) ({ lines, discount } = challanBillLines(papers));
  else {
    const rest = f.kind === "order" ? restLines(f, (await around(o, f)).gone) : (f.lines ?? []).map((l, i) => ({ ...l, ref: i }));
    if (f.kind === "proforma" && f.status !== "open") return { error: "This proforma was already taken further.", status: 400 };
    const tl = await trueLines(o, rest, "sale", setup.stores.length ? f.store : null);
    if ("error" in tl) return { error: /^Scan the IMEI/.test(tl.error) ? `${tl.error} Make the challan first: the IMEI is written there.` : tl.error, status: 400 };
    lines = tl.lines; discount = discountShare(f, rest);
  }
  if (!lines.length) return { error: "Nothing is left to bill.", status: 400 };
  // Claim every paper before the bill is made; if one was taken meanwhile, give the others back.
  const held: PaperRow[] = [];
  if (!many && heldNow(f)) return CHANGED;
  for (const p of papers) { const h = await claimPaper(p, many ? { status: "done" } : holdOf(p)); if (!h) { for (const x of held) if (many) await claimPaper(x, { status: "open" }); return CHANGED; } held.push(h); }
  const cars = [...new Set(papers.map((p) => p.meta.vehicle).filter(Boolean))], theirs = [...new Set(papers.map((p) => p.meta.their_no).filter(Boolean))];
  const notes = [`${many ? "Challan" : f.kind === "order" ? "Order" : "Proforma"}: ${papers.map((p) => p.code).join(", ")}`, theirs.length ? `Your PO: ${theirs.join(", ")}` : "", cars.length ? `Vehicle: ${cars.join(", ")}` : "", f.ship_to ? `Ship to: ${f.ship_to.replace(/\s+/g, " ")}` : "", papers.length === 1 ? f.notes : ""].filter(Boolean).join(" · ").slice(0, 400);
  const bill = await createBill(scope, { ...setup, gstOn: f.gst_on }, "sale", {
    customer_name: f.party_name, customer_phone: phone, customer_gstin: f.party_gstin, customer_state: f.party_state, lines, payments: [], discount_paise: discount, notes, due_date: null, client_id: null, store: f.store,
    created_by: scope.userId, created_by_name: access.name, ...(many ? {} : { from_paper: f.id }),
  }, many);
  if (!bill) { if (many) for (const x of held) await claimPaper(x, { status: "open" }); else await syncOrder(o, f.id); return { error: "Could not make the bill. Please try again.", status: 500 }; }
  if (many) {
    await restAsService(`ms_papers?owner_id=eq.${o}&id=in.(${want.join(",")})`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ bill_id: bill.id, updated_at: now() }) });
    const units = lines.map((l) => l.unitId).filter(Boolean);
    if (units.length) await restAsService(`ms_units?owner_id=eq.${o}&id=in.(${units.join(",")})`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ bill_id: bill.id }) });
  } else await syncOrder(o, f.id);
  // An advance taken on this order or proforma (or on the order the challans came from) goes on the bill by itself.
  const roots = new Set([...papers.map((p) => p.id), ...papers.map((p) => p.from_id).filter((x): x is string => !!x)]);
  const done = await advanceOnBill(o, setup, bill, (a) => !!a.from_id && roots.has(a.from_id));
  return { bill: done.bill, advance: done.paise };
}

/** Put a customer's open advances on a bill. */
export async function advanceOnBill(ownerId: string, setup: MsSetup, bill: BillRow, which: (a: PaperRow) => boolean = () => true): Promise<{ bill: BillRow; paise: number }> {
  if (bill.kind !== "sale" || bill.status !== "open" || !bill.customer_phone || bill.balance_paise <= 0) return { bill, paise: 0 };
  const adv = (await openAdvances(ownerId, bill.customer_phone)).filter(which);
  const plan = putAdvances(adv, bill.balance_paise, bill.id), got: Payment[] = [];
  for (let i = 0; i < plan.rows.length; i++) { const a = adv.find((x) => x.id === plan.rows[i].id)!; if (await claimPaper(a, { meta: plan.rows[i].meta, status: plan.rows[i].status })) got.push(plan.payments[i]); }
  if (!got.length) return { bill, paise: 0 };
  const next = await payBill(ownerId, setup, bill, got);
  return next ? { bill: next, paise: got.reduce((a, p) => a + p.paise, 0) } : { bill, paise: 0 };
}
async function payBill(ownerId: string, setup: MsSetup, bill: BillRow, more: Payment[]): Promise<BillRow | null> {
  const payments = [...(bill.payments ?? []), ...more], next = { ...bill, payments };
  return list(await restAsService<BillRow[]>(`ms_bills?id=eq.${bill.id}&owner_id=eq.${ownerId}&select=${BILL_COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ payments, ...withTotals(next, bill.gst_on, setup.stateCode), updated_at: now() }) }))[0] ?? null;
}
/** A bill was cancelled. Its challans are open again and their goods stay out (true: do not put the stock back); its order and
 *  advances are freed. */
export async function billCancelled(ownerId: string, bill: BillRow): Promise<boolean> {
  const [linked, adv, from] = await Promise.all([
    restAsService<PaperRow[]>(`ms_papers?owner_id=eq.${ownerId}&bill_id=eq.${bill.id}&kind=eq.challan&select=${PAPER_COLS}&limit=200`).then(list).catch(() => [] as PaperRow[]),
    restAsService<PaperRow[]>(`ms_papers?owner_id=eq.${ownerId}&kind=eq.receipt&meta=cs.${enc(JSON.stringify({ uses: [{ bill: bill.id }] }))}&select=${PAPER_COLS}&limit=200`).then(list).catch(() => [] as PaperRow[]),
    restAsService<{ from_paper: string | null }[]>(`ms_bills?id=eq.${bill.id}&owner_id=eq.${ownerId}&select=from_paper&limit=1`).then((r) => list(r)[0]?.from_paper ?? null).catch(() => null),
  ]);
  for (const a of adv) await claimPaper(a, { meta: freeAdvance(a.meta, bill.id), status: a.status === "cancelled" ? "cancelled" : "open" });
  if (linked.length) await restAsService(`ms_papers?owner_id=eq.${ownerId}&bill_id=eq.${bill.id}&kind=eq.challan`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ bill_id: null, status: "open", updated_at: now() }) });
  if (from) await syncOrder(ownerId, from);
  return linked.length > 0;
}

/* ---------------- receipts and vouchers ---------------- */

type Party = Pick<MakeInput, "party_name" | "party_phone" | "client_id" | "store" | "notes">;
/** Money received: on a bill (the bill's balance goes down) or as an advance (it waits for the bill). */
export async function takeMoney(scope: Scope, setup: MsSetup, access: MsAccess, b: Party & { paise: number; meta: PaperMeta; bill_id: string; from: string }): Promise<{ paper: PaperRow } | Fail> {
  const o = scope.ownerId, by = { created_by: scope.userId, created_by_name: access.name }, mode = b.meta.mode ?? "cash";
  if (b.client_id) { const had = list(await restAsService<PaperRow[]>(`ms_papers?owner_id=eq.${o}&client_id=eq.${enc(b.client_id)}&select=${PAPER_COLS}&limit=1`))[0]; if (had) return { paper: had }; }
  if (b.paise <= 0) return { error: "Type the amount.", status: 400 };
  if (b.bill_id) {
    const bill = await billById(o, b.bill_id);
    if (!bill || (!msHas(access, "reports") && bill.created_by !== scope.userId)) return { error: "Bill not found.", status: 404 };
    if (bill.kind !== "sale" || bill.status !== "open" || b.paise > bill.balance_paise) return { error: `Only ₹${(Math.max(0, bill.balance_paise) / 100).toLocaleString("en-IN")} is due on this bill.`, status: 400 };
    const at = now(), next = await payBill(o, setup, bill, [{ mode, paise: b.paise, ref: (b.meta.ref ?? "").slice(0, 40), at }]);
    if (!next) return { error: "Could not save.", status: 500 };
    const paper = await receiptOf(scope, access, setup, next, at, b.client_id);
    // Payment sound (lib/payment-note.ts): the owner's phones hear of money a staff login took; the owner's own tap only writes it down.
    await notePayment({ ownerId: o, source: "receipt", paise: b.paise, payer: bill.customer_name || bill.customer_phone, ref: `bill:${bill.id}:${at}`, mode, href: `/poster/mobile/bill/${bill.id}`, byName: access.name, at, push: scope.userId !== o, note: bill.code });
    return paper ? { paper } : { error: "The money is on the bill, but its receipt could not be made. Open the bill and tap Receipt.", status: 500 };
  }
  if (!b.party_name && !b.party_phone) return { error: "Write who paid: a name or a mobile number.", status: 400 };
  const [what, id] = b.from.split(":"), up = what === "paper" ? await paperById(o, id) : null;
  if (what === "paper" && (!up || !mayOpen(access, scope, up) || !["order", "proforma"].includes(up.kind) || up.status === "cancelled")) return { error: "The order was not found.", status: 404 };
  const paper = await insertPaper(o, setup, "receipt", { party_name: b.party_name, party_phone: b.party_phone, total_paise: b.paise, meta: { ...b.meta, mode, advance: true, about: b.meta.about || (up ? `Advance on ${up.code}` : "Advance") }, notes: b.notes, client_id: b.client_id, store: b.store, status: "open", from_id: up?.id ?? null, ...by });
  if (paper) await notePayment({ ownerId: o, source: "receipt", paise: b.paise, payer: b.party_name || b.party_phone, ref: `paper:${paper.id}`, mode, href: `/poster/mobile/papers`, byName: access.name, at: paper.created_at, push: scope.userId !== o, note: paper.code });
  return paper ? { paper } : { error: "Could not save. Please try again.", status: 500 };
}
/** The receipt of one payment that is already on a bill; made once. */
export async function receiptOf(scope: Scope, access: MsAccess, setup: MsSetup, bill: BillRow, at: string, client_id: string | null = null): Promise<PaperRow | null> {
  const p = (bill.payments ?? []).find((x) => x.at === at && x.paise > 0);
  if (!p || /^(Return|Exchange|Points|TDS|Advance) /.test(p.ref || "")) return null;
  const find = async () => list(await restAsService<PaperRow[]>(`ms_papers?owner_id=eq.${scope.ownerId}&kind=eq.receipt&bill_id=eq.${bill.id}&meta->>pay_at=eq.${enc(at)}&select=${PAPER_COLS}&limit=1`))[0] ?? null;
  return (await find()) ?? (await insertPaper(scope.ownerId, setup, "receipt", { party_name: bill.customer_name, party_phone: bill.customer_phone, party_gstin: bill.customer_gstin, party_state: bill.customer_state, total_paise: p.paise, status: "done", bill_id: bill.id, client_id, store: bill.store || "",
    meta: { mode: p.mode, ...(p.ref ? { ref: p.ref } : {}), about: `Bill ${bill.code}`, pay_at: at }, created_by: scope.userId, created_by_name: access.name })) ?? (await find());
}
/** Money paid: to a supplier (their bill's balance goes down) or an expense (it is written in Expenses). */
export async function payOut(scope: Scope, setup: MsSetup, access: MsAccess, b: Party & { paise: number; meta: PaperMeta; purchase_id: string; category: string }): Promise<{ paper: PaperRow } | Fail> {
  const o = scope.ownerId, by = { created_by: scope.userId, created_by_name: access.name }, mode = b.meta.mode ?? "cash";
  if (b.client_id) { const had = list(await restAsService<PaperRow[]>(`ms_papers?owner_id=eq.${o}&client_id=eq.${enc(b.client_id)}&select=${PAPER_COLS}&limit=1`))[0]; if (had) return { paper: had }; }
  if (b.paise <= 0) return { error: "Type the amount.", status: 400 };
  if (b.purchase_id) {
    if (!msHas(access, "stock") || !msHas(access, "cost")) return { error: "You do not have the right to pay suppliers. Ask the owner.", status: 403 };
    const p = list(await restAsService<{ id: string; supplier_name: string; supplier_phone: string; bill_no: string; total_paise: number; paid_paise: number }[]>(`ms_purchases?id=eq.${b.purchase_id}&owner_id=eq.${o}&status=eq.received&select=id,supplier_name,supplier_phone,bill_no,total_paise,paid_paise&limit=1`))[0];
    if (!p) return { error: "That purchase was not found.", status: 404 };
    if (b.paise > p.total_paise - p.paid_paise) return { error: `Only ₹${(Math.max(0, p.total_paise - p.paid_paise) / 100).toLocaleString("en-IN")} is left to pay on it.`, status: 400 };
    const r = await restAsService<{ id: string }[]>(`ms_purchases?id=eq.${p.id}&owner_id=eq.${o}&paid_paise=eq.${p.paid_paise}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ paid_paise: p.paid_paise + b.paise }) });
    if (!list(r).length) return CHANGED;
    const paper = await insertPaper(o, setup, "voucher", { party_name: p.supplier_name || b.party_name, party_phone: p.supplier_phone || b.party_phone, total_paise: b.paise, meta: { ...b.meta, mode, about: b.meta.about || (p.bill_no ? `Your bill ${p.bill_no}` : "Goods bought") }, notes: b.notes, client_id: b.client_id, store: b.store, status: "done", purchase_id: p.id, ...by });
    return paper ? { paper } : { error: "The payment is noted on the purchase, but the voucher could not be made.", status: 500 };
  }
  if (!msHas(access, "expense")) return { error: "You do not have the right to write expenses. Ask the owner.", status: 403 };
  if (!b.party_name) return { error: "Write who was paid.", status: 400 };
  const e = list(await restAsService<{ id: string }[]>("ms_expenses?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: o, day: istDay(), amount_paise: b.paise, category: b.category, mode: mode === "cheque" ? "bank" : mode, note: [b.party_name, b.meta.about].filter(Boolean).join(" · ").slice(0, 200), store: b.store, ...by }) }))[0];
  if (!e) return { error: "Could not save. Please try again.", status: 500 };
  const paper = await insertPaper(o, setup, "voucher", { party_name: b.party_name, party_phone: b.party_phone, total_paise: b.paise, meta: { ...b.meta, mode }, notes: b.notes, client_id: b.client_id, store: b.store, status: "done", expense_id: e.id, ...by });
  if (paper) return { paper };
  await restAsService(`ms_expenses?id=eq.${e.id}&owner_id=eq.${o}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  return { error: "Could not save. Please try again.", status: 500 };
}

/* ---------------- purchase order and goods received note: made from the purchase, once ---------------- */

type Pur = { id: string; supplier_name: string; supplier_phone: string; supplier_gstin: string; bill_no: string; lines: { itemId: string; name: string; qty: number; cost: number }[]; status: string; store: string };
export async function purchasePaper(scope: Scope, setup: MsSetup, access: MsAccess, purchaseId: string, kind: "po" | "grn"): Promise<{ paper: PaperRow } | Fail> {
  const o = scope.ownerId;
  const find = async (k: string) => list(await restAsService<PaperRow[]>(`ms_papers?owner_id=eq.${o}&purchase_id=eq.${purchaseId}&kind=eq.${k}&select=${PAPER_COLS}&limit=1`))[0] ?? null;
  const had = await find(kind); if (had) return { paper: had };
  const p = list(await restAsService<Pur[]>(`ms_purchases?id=eq.${purchaseId}&owner_id=eq.${o}&select=id,supplier_name,supplier_phone,supplier_gstin,bill_no,lines,status,store&limit=1`))[0];
  if (!p) return { error: "Purchase not found.", status: 404 };
  if (kind === "po" && p.status !== "ordered") return { error: "This is not an open order.", status: 400 };
  if (kind === "grn" && p.status !== "received") return { error: "The goods have not come yet.", status: 400 };
  const items = await itemsByIds(o, (p.lines ?? []).map((l) => l.itemId)), po = kind === "grn" ? await find("po") : null;
  const lines: PaperLine[] = (kind === "grn" ? grnLines(p.lines ?? [], po ? po.lines : null) : grnLines(p.lines ?? [], null))
    .map((l) => { const it = items.find((i) => i.id === l.itemId); return { ...l, name: it ? itemTitle(it) : l.name, hsn: it?.hsn ?? "", gstBp: it?.gst_bp ?? l.gstBp }; });
  const paper = await insertPaper(o, setup, kind, { party_name: p.supplier_name, party_phone: p.supplier_phone, party_gstin: p.supplier_gstin ?? "", party_state: /^\d{2}/.test(p.supplier_gstin ?? "") ? p.supplier_gstin.slice(0, 2) : "", lines, store: p.store || "",
    status: kind === "grn" ? "done" : "open", purchase_id: p.id, from_id: po?.id ?? null, meta: kind === "grn" && p.bill_no ? { about: `Your bill ${p.bill_no}` } : {}, created_by: scope.userId, created_by_name: access.name }) ?? (await find(kind));
  return paper ? { paper } : { error: "Could not make the paper. Please try again.", status: 500 };
}
/** The order's goods came, or it was cancelled: its paper says so. */
export async function poMoved(ownerId: string, purchaseId: string, status: "done" | "cancelled"): Promise<void> {
  await restAsService(`ms_papers?owner_id=eq.${ownerId}&purchase_id=eq.${purchaseId}&kind=eq.po`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status, updated_at: now() }) }).catch(() => undefined);
}

/* ---------------- cancel, take back ---------------- */

export async function cancelPaper(ownerId: string, p: PaperRow, reason: string, by: string): Promise<{ paper: PaperRow } | Fail> {
  if (p.status === "cancelled") return { error: "Already cancelled.", status: 400 };
  if (p.kind === "po") return { error: "Cancel the order in Purchase; its paper follows.", status: 400 };
  if (p.kind === "receipt" && !p.meta.advance) return { error: "This money is on a bill. If the bill is wrong, cancel the bill.", status: 400 };
  if (p.kind === "receipt" && usedOf(p.meta) > 0) return { error: "This advance is already on a bill. Cancel that bill first.", status: 400 };
  if (p.kind === "challan" && p.bill_id) return { error: "A bill is made from this challan. Cancel that bill first.", status: 400 };
  if (p.kind === "order" || p.kind === "proforma") {
    const a = await around(ownerId, p);
    if (a.bills.some((b) => b.status !== "cancelled") || a.papers.some((x) => x.kind !== "receipt" && x.status !== "cancelled")) return { error: "A challan or a bill is already made from this. Cancel that first.", status: 400 };
  }
  const next = await claimPaper(p, { status: "cancelled", cancel_reason: `${reason} — ${by}` });
  if (!next) return CHANGED;
  if (p.kind === "challan") await stock(p, p.lines.map((l) => ({ ...l, qty: Math.max(0, l.qty - (l.back ?? 0)) })).filter((l) => l.qty > 0), 1).catch((e) => console.error("[papers] stock back", e));
  if (p.kind === "debit") await stock(p, p.lines, 1).catch((e) => console.error("[papers] stock back", e));
  const back = p.kind === "debit" ? p.meta.adjusted ?? 0 : p.kind === "voucher" ? p.total_paise : 0;
  if (p.purchase_id && back > 0) for (let i = 0; i < 3; i++) {
    const x = list(await restAsService<{ paid_paise: number }[]>(`ms_purchases?id=eq.${p.purchase_id}&owner_id=eq.${ownerId}&select=paid_paise&limit=1`))[0]; if (!x) break;
    const r = await restAsService<{ id: string }[]>(`ms_purchases?id=eq.${p.purchase_id}&owner_id=eq.${ownerId}&paid_paise=eq.${x.paid_paise}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ paid_paise: Math.max(0, x.paid_paise - back) }) });
    if (list(r).length) break;
  }
  if (p.kind === "voucher" && p.expense_id) await restAsService(`ms_expenses?id=eq.${p.expense_id}&owner_id=eq.${ownerId}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  if (p.from_id) await syncOrder(ownerId, p.from_id);
  if (p.from_bill && p.kind !== "proforma") await restAsService(`ms_bills?id=eq.${p.from_bill}&owner_id=eq.${ownerId}&status=eq.converted`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "open", updated_at: now() }) });
  return { paper: next };
}
export async function goodsBack(p: PaperRow, next: { lines: PaperLine[]; came: BillLine[] }): Promise<{ paper: PaperRow } | Fail> {
  if (p.kind !== "challan" || p.status !== "open" || p.bill_id) return { error: "Goods come back only on a challan that is not billed yet.", status: 400 };
  // The challan keeps the value it went out with; what came back is shown beside it.
  const saved = await claimPaper(p, { lines: next.lines, status: stillOut(next.lines) ? "open" : "done" });
  if (!saved) return CHANGED;
  await stock(p, next.came, 1).catch((e) => console.error("[papers] stock back", e));
  await syncOrder(p.owner_id, p.from_id);
  return { paper: saved };
}

/* ---------------- a new paper, already filled in ---------------- */

export async function draftOf(scope: Scope, access: MsAccess, from: string): Promise<Draft | null> {
  const o = scope.ownerId, [what, id] = from.split(":"); if (!isUuid(id)) return null;
  const empty: Draft = { party_name: "", party_phone: "", party_gstin: "", party_state: "", party_address: "", ship_to: "", lines: [], discount_paise: 0, meta: {}, notes: "", store: "", from, from_code: "" };
  if (what === "paper" || what === "copy") {
    const p = await paperById(o, id); if (!p || !mayOpen(access, scope, p)) return null;
    const lines = what === "copy" || p.kind !== "order" ? (p.lines ?? []).map((l, i) => ({ ...l, back: undefined, unitId: "", ref: what === "copy" ? undefined : i })) : restLines(p, (await around(o, p)).gone);
    const { transporter, vehicle, lr, their_no, their_date, purpose } = p.meta;
    return { ...empty, party_name: p.party_name, party_phone: p.party_phone, party_gstin: p.party_gstin, party_state: p.party_state, party_address: p.party_address, ship_to: p.ship_to, lines, discount_paise: discountShare(p, lines), meta: { transporter, vehicle, lr, their_no, their_date, purpose }, notes: p.notes, store: p.store, from: what === "copy" ? "" : from, from_code: p.code };
  }
  if (what === "bill") {
    const b = await billById(o, id); if (!b || b.kind !== "estimate" || (!msHas(access, "reports") && b.created_by !== scope.userId)) return null;
    return { ...empty, party_name: b.customer_name, party_phone: b.customer_phone, party_gstin: b.customer_gstin, party_state: b.customer_state, lines: b.lines ?? [], discount_paise: b.discount_paise, notes: b.notes, store: b.store || "", from_code: b.code };
  }
  if (what === "quote") {
    type Q = { number: string; lead_id: string; items: { name: string; qty: number; rate_paise: number; discount_pct?: number }[]; discount_paise: number; gst_pct: number };
    const q = list(await restAsService<Q[]>(`crm_quotes?id=eq.${id}&owner_id=eq.${o}&select=number,lead_id,items,discount_paise,gst_pct&limit=1`))[0]; if (!q) return null;
    // An agent works only on the quotations of their own customers, as in the CRM.
    if (scope.role === "agent" && !(await leadIn(scope, q.lead_id))) return null;
    const [lead, items] = await Promise.all([restAsService<{ name: string; phone: string; address?: string; city?: string}[]>(`leads?id=eq.${q.lead_id}&owner_id=eq.${o}&select=*&limit=1`).then((r) => list(r)[0]), itemsOf(o)]);
    if (!lead) return null;
    const got = quoteLines(q, items.map((i) => ({ id: i.id, name: i.name, full: itemTitle(i), hsn: i.hsn })));
    return { ...empty, party_name: lead.name ?? "", party_phone: lead.phone ?? "", party_address: [lead.address, lead.city].filter(Boolean).join(", "), lines: got.lines, discount_paise: got.discount, notes: `Quotation ${q.number}`, from_code: q.number };
  }
  return null;
}

export async function sendPaper(scope: Scope, setup: MsSetup, p: PaperRow): Promise<{ sent: boolean; link: string; error?: string }> {
  const text = paperMessage(p, await shopOf(scope.ownerId, setup), paperLink(p));
  if (!p.party_phone) return { sent: false, link: "", error: "No mobile number on this paper." };
  const link = `https://wa.me/${p.party_phone.replace(/\D/g, "")}?text=${enc(text)}`;
  return (await shopSend(scope, p.party_phone, text)) ? { sent: true, link } : { sent: false, link, error: "Your WhatsApp is not linked — send it with the button." };
}
