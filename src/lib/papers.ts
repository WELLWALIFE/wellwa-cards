// Business papers — the shared, pure part (owner, 27 Dec 2026; docs/business-360.md, part 1): proforma, customer's order, delivery
// challan, purchase order, goods received note, receipt, payment voucher, debit note. One engine: the same party and lines, each paper
// made from the one before (quotation → order → challan → bill). Bills stay in lib/mobile.ts and all sums come from its billTotals.
//
// Rules: a challan moves the stock, so a bill made from it must not move it again; no paper is ever a sale or in the GST return —
// only the bill is; an advance is money in the drawer from the day it came. Money in paise. Tested in papers.test.mjs.
import type { Payment } from "@/lib/jewellery";
import { billTotals, cleanLine, type BillLine, type BillTotals, type DayClose, type MsRight } from "@/lib/mobile";
import type { PurchaseGst } from "@/lib/gst";
import type { Gov } from "@/lib/gst-files";

export type PaperKind = "proforma" | "order" | "challan" | "po" | "grn" | "receipt" | "voucher" | "debit";
export type PaperStatus = "open" | "part" | "done" | "cancelled";
export type PaperDef = { key: PaperKind; emoji: string; prefix: string; title: string; en: string; hi: string; noteEn: string; noteHi: string; side: "customer" | "supplier"; right: MsRight; money: boolean };
export const PAPERS: PaperDef[] = [
  { key: "challan", emoji: "🚚", prefix: "DC", title: "Delivery Challan", en: "Delivery challan", hi: "चालान (Delivery challan)", noteEn: "Goods go out now, the bill later. The stock goes down.", noteHi: "माल अभी जाए, बिल बाद में बने। स्टॉक घट जाता है।", side: "customer", right: "bill", money: false },
  { key: "order", emoji: "📋", prefix: "SO", title: "Sales Order", en: "Customer's order", hi: "ग्राहक का order", noteEn: "What a customer has ordered, and how much is still to go.", noteHi: "ग्राहक ने क्या मँगाया, और कितना भेजना बाकी है।", side: "customer", right: "bill", money: false },
  { key: "proforma", emoji: "📄", prefix: "PI", title: "Proforma Invoice", en: "Proforma invoice", hi: "Proforma invoice", noteEn: "Asks for payment before the bill. Not a tax invoice.", noteHi: "बिल से पहले payment माँगने के लिए। यह tax invoice नहीं है।", side: "customer", right: "bill", money: false },
  { key: "receipt", emoji: "🧾", prefix: "RC", title: "Payment Receipt", en: "Receipt (money came)", hi: "रसीद (पैसा मिला)", noteEn: "For money received: on a bill, or as an advance.", noteHi: "मिले पैसे की: किसी बिल पर, या advance।", side: "customer", right: "bill", money: true },
  { key: "po", emoji: "🛒", prefix: "PO", title: "Purchase Order", en: "Purchase order (PO)", hi: "Purchase order (PO)", noteEn: "Your order to a supplier, as a PDF with number and terms.", noteHi: "सप्लायर को आपका order, नंबर और शर्तों के साथ PDF।", side: "supplier", right: "stock", money: false },
  { key: "grn", emoji: "📦", prefix: "GRN", title: "Goods Received Note", en: "Goods received note", hi: "माल आने की पर्ची (GRN)", noteEn: "What was ordered, what came, what is short or broken.", noteHi: "कितना मँगाया, कितना आया, कितना कम या टूटा।", side: "supplier", right: "stock", money: false },
  { key: "debit", emoji: "↩️", prefix: "DN", title: "Debit Note", en: "Debit note (sent back)", hi: "Debit note (सप्लायर को वापसी)", noteEn: "Goods sent back to a supplier. The stock goes down and you owe less.", noteHi: "सप्लायर को लौटाया माल। स्टॉक और देनदारी दोनों घटते हैं।", side: "supplier", right: "stock", money: false },
  { key: "voucher", emoji: "💵", prefix: "PV", title: "Payment Voucher", en: "Payment voucher (money paid)", hi: "Payment voucher (पैसा दिया)", noteEn: "For money you paid: a supplier or an expense.", noteHi: "दिए गए पैसे की: सप्लायर को या किसी ख़र्चे का।", side: "supplier", right: "expense", money: true },
];
export const paperDef = (k: PaperKind): PaperDef => PAPERS.find((p) => p.key === k) as PaperDef;
export const isPaperKind = (v: unknown): v is PaperKind => PAPERS.some((p) => p.key === v);

/** back: pieces of a challan that came back · ordered / broken: only on a goods received note · ref: the line of the paper it was made from. */
export type PaperLine = BillLine & { back?: number; ordered?: number; broken?: number };
export type PaperMeta = {
  /** why goods go on a challan */ purpose?: Purpose;
  transporter?: string; vehicle?: string; lr?: string;
  /** the customer's own order number and date */ their_no?: string; their_date?: string;
  /** valid till / to be delivered by */ day?: string;
  terms?: string;
  /** receipt / voucher */ mode?: Payment["mode"]; ref?: string; about?: string; pay_at?: string; advance?: boolean; uses?: { bill: string; paise: number }[];
  /** debit note: how much came off the supplier's bill */ adjusted?: number;
  /** the quotation it was made from (CRM) */ quote?: string;
  /** being sent or billed right now (set for a moment, so a second tap finds it) */ hold?: string;
  /** challan: address and transport for the e-way bill, and the number received (lib/gst-files.ts) */ gov?: Gov;
  /** debit note: the GST on the goods sent back (lib/gst.ts), filled on the GST page */ gst?: PurchaseGst;
};
export const PURPOSES = [
  { key: "sale", en: "Sale (bill later)", hi: "बिक्री (बिल बाद में)", print: "Supply, invoice to follow" },
  { key: "approval", en: "On approval", hi: "पसंद के लिए (approval)", print: "Goods on approval" },
  { key: "jobwork", en: "For job work", hi: "Job work के लिए", print: "Job work" },
  { key: "returnable", en: "To come back (demo, repair)", hi: "वापस आएगा (demo, repair)", print: "Returnable, not for sale" },
  { key: "other", en: "Other", hi: "कुछ और", print: "Other" },
] as const;
export type Purpose = (typeof PURPOSES)[number]["key"];

export type PaperRow = {
  id: string; owner_id: string; kind: PaperKind; number: number; fin_year: string; code: string; status: PaperStatus;
  party_name: string; party_phone: string; party_gstin: string; party_state: string; party_address: string; ship_to: string;
  lines: PaperLine[]; discount_paise: number; total_paise: number; gst_paise: number; gst_on: boolean; meta: PaperMeta; notes: string;
  from_id: string | null; from_bill: string | null; bill_id: string | null; purchase_id: string | null; expense_id: string | null;
  token: string; client_id: string | null; store: string; created_by: string | null; created_by_name: string; cancel_reason: string; created_at: string; updated_at: string;
};
export const PAPER_COLS = "id,owner_id,kind,number,fin_year,code,status,party_name,party_phone,party_gstin,party_state,party_address,ship_to,lines,discount_paise,total_paise,gst_paise,gst_on,meta,notes,from_id,from_bill,bill_id,purchase_id,expense_id,token,client_id,store,created_by,created_by_name,cancel_reason,created_at,updated_at";

const txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const long = (v: unknown, n: number) => String(v ?? "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : "");
const whole = (v: unknown, max: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(max, n) : 0; };
export const PAY_MODES = ["cash", "upi", "bank", "cheque", "card"] as const;

export function cleanPaperLine(v: unknown): PaperLine {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const l: PaperLine = cleanLine(v);
  if (Number.isInteger(x.ref) && (x.ref as number) >= 0 && (x.ref as number) < 200) l.ref = x.ref as number;
  return l;
}
/** What a person may type on a paper. The app's own marks (advance, uses, adjusted, pay_at, quote, gov, gst) are never taken from outside. */
export function cleanMeta(v: unknown): PaperMeta {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, out: PaperMeta = {};
  const purpose = PURPOSES.find((p) => p.key === x.purpose)?.key; if (purpose) out.purpose = purpose;
  for (const [k, n] of [["transporter", 80], ["lr", 40], ["their_no", 40], ["ref", 60], ["about", 200]] as const) { const t = txt(x[k], n); if (t) out[k] = t; }
  const veh = txt(x.vehicle, 20).toUpperCase(); if (veh) out.vehicle = veh;
  for (const k of ["their_date", "day"] as const) { const d = day(x[k]); if (d) out[k] = d; }
  const terms = long(x.terms, 800); if (terms) out.terms = terms;
  const mode = PAY_MODES.find((m) => m === x.mode); if (mode) out.mode = mode;
  return out;
}

export const paperTotals = (p: Pick<PaperRow, "lines" | "discount_paise" | "party_state" | "gst_on">, stateCode: string): BillTotals =>
  billTotals({ lines: p.lines ?? [], payments: [], discountPaise: p.discount_paise ?? 0, customerState: p.party_state ?? "" }, { gstOn: p.gst_on, stateCode });

/* ---------------- what has gone, what is left ---------------- */

const left = (l: PaperLine) => Math.max(0, l.qty - Math.max(0, l.back ?? 0));
/** Of each line of an order, how many pieces have gone: on its live challans (less what came back) and its live bills. */
export function goneOf(order: Pick<PaperRow, "lines">, papers: Pick<PaperRow, "kind" | "status" | "lines">[], bills: { status: string; lines: BillLine[] }[]): number[] {
  const out = (order.lines ?? []).map(() => 0);
  const put = (l: BillLine, n: number) => { if (typeof l.ref === "number" && l.ref >= 0 && l.ref < out.length) out[l.ref] += n; };
  for (const p of papers) if (p.kind === "challan" && p.status !== "cancelled") for (const l of p.lines ?? []) put(l, left(l));
  for (const b of bills) if (b.status !== "cancelled") for (const l of b.lines ?? []) put(l, l.qty);
  return out;
}
/** A part of a line keeps its part of the line's discount. */
const part = (l: PaperLine, qty: number): PaperLine => ({ ...l, qty, discount: qty === l.qty ? l.discount : Math.round((Math.max(0, l.discount) * qty) / l.qty) });
/** The lines still to be sent, each remembering which line of the order it is. */
export const restLines = (order: Pick<PaperRow, "lines">, gone: number[]): PaperLine[] =>
  (order.lines ?? []).map((l, i) => ({ ...part(l, Math.max(0, l.qty - (gone[i] ?? 0))), ref: i, back: undefined })).filter((l) => l.qty > 0);
export function orderStatus(order: Pick<PaperRow, "lines">, gone: number[]): PaperStatus {
  if (!restLines(order, gone).length) return "done";
  return gone.some((n) => n > 0) ? "part" : "open";
}
/** The paper's own discount, for only a part of its lines: by their share of the value. */
export function discountShare(p: Pick<PaperRow, "lines" | "discount_paise">, lines: BillLine[]): number {
  const net = (ls: BillLine[]) => ls.reduce((a, l) => a + Math.max(0, l.qty * l.price - Math.max(0, l.discount)), 0);
  const all = net(p.lines ?? []); return all > 0 ? Math.min(p.discount_paise, Math.round((p.discount_paise * net(lines)) / all)) : 0;
}
/** One bill from many challans: what stayed with the customer. The same item at the same price is one line; an IMEI always its own. */
export function challanBillLines(challans: Pick<PaperRow, "lines" | "discount_paise">[]): { lines: BillLine[]; discount: number } {
  const out: BillLine[] = []; let discount = 0;
  for (const c of challans) {
    const kept = (c.lines ?? []).map((l) => part(l, left(l))).filter((l) => l.qty > 0);
    discount += discountShare(c, kept);
    for (const l of kept) {
      const same = l.imei ? undefined : out.find((o) => !o.imei && o.itemId === l.itemId && o.name === l.name && o.price === l.price && o.gstBp === l.gstBp);
      if (same) { same.cost = Math.round((same.cost * same.qty + l.cost * l.qty) / (same.qty + l.qty)); same.qty += l.qty; same.discount += l.discount; }
      // The order's line number stays off this bill: the challan already told the order what has gone.
      else out.push({ itemId: l.itemId, name: l.name, hsn: l.hsn, qty: l.qty, price: l.price, discount: l.discount, gstBp: l.gstBp, imei: l.imei, unitId: l.unitId, warrantyMonths: l.warrantyMonths, cost: l.cost });
    }
  }
  return { lines: out, discount };
}
/** Goods of a challan coming back: `want[i]` more pieces of line i. Null when nothing, or more than is out, is asked. */
export function takeBack(lines: PaperLine[], want: number[]): { lines: PaperLine[]; came: BillLine[] } | null {
  const came: BillLine[] = []; let bad = false;
  const next = lines.map((l, i) => {
    const n = Math.round(Number(want[i]) || 0); if (!n) return l;
    if (n < 0 || n > left(l)) { bad = true; return l; }
    came.push({ ...l, qty: n }); return { ...l, back: (l.back ?? 0) + n };
  });
  return bad || !came.length ? null : { lines: next, came };
}
/** Is anything of a challan still with the customer? */
export const stillOut = (lines: PaperLine[]) => lines.some((l) => left(l) > 0);

/* ---------------- advances ---------------- */

export const usedOf = (m: PaperMeta) => (m.uses ?? []).reduce((a, u) => a + Math.max(0, u.paise), 0);
/** What is left of an advance: money that is on no bill yet. */
export const advanceLeft = (p: Pick<PaperRow, "kind" | "status" | "total_paise" | "meta">) => (p.kind === "receipt" && p.meta?.advance && p.status !== "cancelled" ? Math.max(0, p.total_paise - usedOf(p.meta)) : 0);
type Adv = Pick<PaperRow, "id" | "code" | "kind" | "status" | "total_paise" | "meta" | "created_at">;
/** Put advances on a bill, oldest first, never more than it needs. Each payment keeps the day the money really came. */
export function putAdvances(advances: Adv[], need: number, bill: string): { payments: Payment[]; rows: { id: string; meta: PaperMeta; status: PaperStatus }[] } {
  const payments: Payment[] = [], rows: { id: string; meta: PaperMeta; status: PaperStatus }[] = [];
  let n = Math.max(0, need);
  for (const a of [...advances].sort((x, y) => Date.parse(x.created_at) - Date.parse(y.created_at))) {
    const take = Math.min(n, advanceLeft(a)); if (take <= 0) continue;
    n -= take;
    payments.push({ mode: a.meta.mode ?? "cash", paise: take, ref: `Advance ${a.code}`.slice(0, 40), at: a.created_at });
    const meta = { ...a.meta, uses: [...(a.meta.uses ?? []), { bill, paise: take }] };
    rows.push({ id: a.id, meta, status: usedOf(meta) >= a.total_paise ? "done" : "open" });
  }
  return { payments, rows };
}
/** The bill was cancelled: its part of the advance is free again. */
export const freeAdvance = (m: PaperMeta, bill: string): PaperMeta => ({ ...m, uses: (m.uses ?? []).filter((u) => u.bill !== bill) });
const ist = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);
/** Day close: advances not yet on a bill are money that came that day too. (Once on a bill, the bill's payment carries them.) */
export function addAdvances(close: DayClose, receipts: Adv[], on: string): DayClose {
  const out = { ...close, money: { ...close.money } };
  for (const r of receipts) { const p = advanceLeft(r); if (!p || ist(r.created_at) !== on) continue; const m = r.meta.mode ?? "cash"; out.money[m] = (out.money[m] ?? 0) + p; out.moneyTotal += p; }
  return out;
}

/* ---------------- papers made from another ---------------- */

export type Draft = { party_name: string; party_phone: string; party_gstin: string; party_state: string; party_address: string; ship_to: string; lines: PaperLine[]; discount_paise: number; meta: PaperMeta; notes: string; store: string; from: string; from_code: string };
type QuoteIn = { number: string; items: { name: string; qty: number; rate_paise: number; discount_pct?: number }[]; discount_paise: number; gst_pct: number; note?: string };
/** A CRM quotation's rates are before tax; papers carry the price with tax in it. `items`: the bill book, so the stock is found by name. */
export function quoteLines(q: QuoteIn, items: { id: string; name: string; full?: string; hsn: string }[]): { lines: PaperLine[]; discount: number } {
  const up = 1 + Math.max(0, q.gst_pct) / 100, key = (s: string) => s.trim().toLowerCase();
  const lines = q.items.map((i) => {
    const it = items.filter((x) => key(x.name) === key(i.name) || key(x.full ?? "") === key(i.name));
    const price = Math.round(i.rate_paise * up), qty = Math.max(1, Math.round(i.qty));
    return { ...cleanLine({ itemId: it.length === 1 ? it[0].id : "", name: i.name, hsn: it.length === 1 ? it[0].hsn : "", qty, price, discount: Math.round((qty * price * Math.max(0, i.discount_pct ?? 0)) / 100) }), gstBp: Math.min(2800, Math.round(q.gst_pct * 100)) };
  });
  return { lines, discount: Math.round(q.discount_paise * up) };
}
/** Goods received against what was ordered. An item not on the order was ordered 0 times. */
export function grnLines(came: { itemId: string; name: string; qty: number; cost: number }[], ordered: { itemId: string; name: string; qty: number }[] | null): PaperLine[] {
  const row = (x: { itemId: string; name: string; cost?: number }, qty: number, ord: number | undefined): PaperLine => ({ ...cleanLine({ itemId: x.itemId, name: x.name, price: x.cost ?? 0 }), qty, ...(ord === undefined ? {} : { ordered: ord }) });
  const out = came.map((c) => row(c, c.qty, ordered ? ordered.filter((o) => o.itemId === c.itemId).reduce((a, o) => a + o.qty, 0) : undefined));
  for (const o of ordered ?? []) if (!came.some((c) => c.itemId === o.itemId)) out.push(row(o, 0, o.qty));
  return out;
}
export const cleanBroken = (lines: PaperLine[], broken: unknown): PaperLine[] => lines.map((l, i) => ({ ...l, broken: Math.min(l.qty, whole(Array.isArray(broken) ? broken[i] : 0, 1e6)) }));

/* ---------------- words ---------------- */

export function paperMessage(p: Pick<PaperRow, "kind" | "code" | "party_name" | "total_paise" | "meta">, shop: string, link: string): string {
  const rs = `₹${(p.total_paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`, name = p.party_name.trim();
  const say: Record<PaperKind, string> = {
    proforma: `${shop} की ओर से proforma invoice ${p.code}: ${rs}`, order: `${shop}: आपका order ${p.code} लिख लिया गया है`, challan: `${shop} से माल भेजा गया है। चालान ${p.code}${p.meta.vehicle ? `, गाड़ी ${p.meta.vehicle}` : ""}`,
    po: `${shop} की ओर से purchase order ${p.code}`, grn: `${shop}: माल मिल गया, पर्ची ${p.code}`, receipt: `${shop}: ${rs} मिल गए, धन्यवाद। रसीद ${p.code}`,
    voucher: `${shop}: ${rs} का भुगतान किया गया। Voucher ${p.code}`, debit: `${shop}: लौटाए गए माल का debit note ${p.code}: ${rs}`,
  };
  return [`नमस्ते${name ? ` ${name} जी` : ""} 🙏`, say[p.kind], `देखें / PDF: ${link}`].join("\n");
}
export function statusWord(p: Pick<PaperRow, "kind" | "status" | "bill_id" | "meta" | "total_paise">, hi: boolean): { t: string; tone: "good" | "wait" | "off" } {
  const w = (en: string, h: string, tone: "good" | "wait" | "off") => ({ t: hi ? h : en, tone });
  if (p.status === "cancelled") return w("Cancelled", "रद्द", "off");
  if (p.kind === "receipt") return p.meta.advance ? (advanceLeft({ ...p }) > 0 ? w("Advance, not on a bill yet", "Advance, अभी बिल में नहीं लगा", "wait") : w("Advance used on a bill", "Advance बिल में लग गया", "good")) : w("Received", "मिल गया", "good");
  if (p.kind === "voucher") return w("Paid", "दे दिया", "good");
  if (p.kind === "debit" || p.kind === "grn") return w("Saved", "दर्ज", "good");
  if (p.kind === "challan") return p.bill_id ? w("Bill made", "बिल बन गया", "good") : p.status === "done" ? w("All came back", "सब वापस आया", "good") : w("Bill not made yet", "बिल बनना बाकी", "wait");
  if (p.kind === "order") return p.status === "done" ? w("All sent", "पूरा भेज दिया", "good") : p.status === "part" ? w("Partly sent", "थोड़ा भेजा, थोड़ा बाकी", "wait") : w("To be sent", "भेजना बाकी", "wait");
  if (p.kind === "po") return p.status === "done" ? w("Goods came", "माल आ गया", "good") : w("Waiting for goods", "माल आना बाकी", "wait");
  return p.status === "done" ? w("Moved ahead", "आगे बढ़ गया", "good") : w("Open", "खुला", "wait");
}
