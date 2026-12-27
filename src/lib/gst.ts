// GST of Bills & accounts — the pure part (owner, 28 Dec 2026: "क्या साथ में हम जीएसटी वाला काम कर सकते हैं?"; docs/business-360.md,
// part 2): GST paid on purchases, the month's GSTR-3B summary with the portal's own table numbers, how the credit pays the tax, and
// our purchases matched with the GSTR-2B file the owner downloads from the portal. Nothing here talks to a government site; filing the
// two returns is apart (lib/gst-filing.ts), and only by the owner's own tap and OTP.
//
// Money in paise, rates in basis points (18% = 1800). Read on official pages, 28 Dec 2026:
//  · GSTR-3B tables: cbic-gst.gov.in, CGST Rules part B (forms); 4(B)(1), 4(B)(2), 4(D): the portal's GSTR-3B manual (tutorial.gst.gov.in)
//  · credit order: CGST Act 49(5), 49A, 49B and rule 88A · whole rupees: CGST Act 170 · blocked credit: CGST Act 17(5)
//  · GSTR-2B (tables, "ITC not available", late bills): the portal's GSTR-2B manual and FAQ. The names INSIDE its JSON file are not on
//    a public official page: they come from an open reader (india-compliance), so read2b takes what it knows and refuses the rest.
// A challan, an order, a proforma and an estimate are never counted. Tested in gst.test.mjs.
import { inRange, istDate, toCsv, type Range } from "@/lib/jewellery-reports";
import { billInputOf, billTotals, type BillRow } from "@/lib/mobile";

export type Heads = { igst: number; cgst: number; sgst: number };
export type Amt = Heads & { taxable: number };
export const noTax = (): Heads => ({ igst: 0, cgst: 0, sgst: 0 });
export const noAmt = (): Amt => ({ taxable: 0, igst: 0, cgst: 0, sgst: 0 });
export const taxOf = (h: Heads) => h.igst + h.cgst + h.sgst;
/** "1 bill was …" or "3 bills were …". */
export const oneOr = (n: number, one: string, more: string) => (n === 1 ? one : more);
const put = <T extends Heads>(to: T, h: Heads, sign = 1): T => { to.igst += sign * h.igst; to.cgst += sign * h.cgst; to.sgst += sign * h.sgst; return to; };
const putAmt = (to: Amt, a: Amt, sign = 1): Amt => { to.taxable += sign * a.taxable; return put(to, a, sign); };

const txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const paise = (v: unknown, max = 1e12) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0; };
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/* ---------------- months ---------------- */

export const isMonth = (v: unknown): v is string => typeof v === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(v);
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number), at = y * 12 + (m - 1) + n;
  return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`;
}
export function monthRange(month: string): Range {
  const [y, m] = month.split("-").map(Number);
  return { from: `${month}-01`, to: `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}` };
}
/** The month people work on when they open the page: in the first days of a month it is still the last one. */
export const workMonth = (today: string) => (Number(today.slice(8, 10)) <= 20 ? addMonths(today.slice(0, 7), -1) : today.slice(0, 7));
export const monthName = (month: string, hi: boolean) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(hi ? "hi-IN" : "en-IN", { month: "long", year: "numeric", timeZone: "UTC" }); };

/* ---------------- GSTIN ---------------- */

const ABC = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const cleanGstin = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 15);
export const okGstin = (v: string) => /^[0-9]{2}[0-9A-Z]{13}$/.test(v);
/** The last character of a GSTIN is worked out from the other fourteen, so one wrong letter or digit shows. */
export function gstinEnd(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) { const p = ABC.indexOf(first14[i]) * (i % 2 ? 2 : 1); sum += Math.floor(p / 36) + (p % 36); }
  return ABC[(36 - (sum % 36)) % 36];
}
/** Only a hint ("look at it once more"): never a reason to refuse a number. */
export const gstinLooksWrong = (v: string) => v.length > 0 && (!okGstin(v) || gstinEnd(v.slice(0, 14)) !== v[14]);
/** Is the supplier in another state? Null when there is no way to know. */
export const interOf = (gstin: string, own: string): boolean | null => (/^\d{2}/.test(gstin) && /^\d{2}$/.test(own) ? gstin.slice(0, 2) !== own : null);

/* ---------------- GST paid on a purchase ---------------- */

/** One line of the supplier's bill (or one rate of it). credit false = the law gives no credit on it. */
export type TaxRow = Amt & { name: string; hsn: string; bp: number; credit: boolean };
export type PurchaseGst = {
  /** none = the supplier charged no GST on this bill */ kind: "tax" | "none";
  /** the supplier is in another state: IGST */ inter: boolean;
  /** the costs typed on the purchase already had the GST in them */ with: boolean;
  /** "tax payable on reverse charge: yes" is written on the bill: the buyer pays it */ rcm: boolean;
  rows: TaxRow[];
  /** goods sent back: the supplier's own credit note */ no?: string; day?: string;
};
/** The rates offered; any other can be typed on an old bill. */
export const GST_BPS = [0, 25, 300, 500, 1200, 1800, 2800, 4000] as const;
/** What a supplier prints: CGST and SGST are each worked out on their own, so the two are always the same. */
export function taxFor(taxable: number, bp: number, inter: boolean): Heads {
  if (inter) return { igst: Math.round((taxable * bp) / 10000), cgst: 0, sgst: 0 };
  const half = Math.round((taxable * bp) / 20000); return { igst: 0, cgst: half, sgst: half };
}
/** The first guess from the purchase's own lines: HSN and rate of the item, qty × cost. */
export function taxRowsFor(lines: { name: string; hsn?: string; bp?: number; amount: number }[], o: { with: boolean; inter: boolean }): TaxRow[] {
  return lines.filter((l) => l.amount > 0).map((l) => {
    const bp = Math.max(0, Math.min(4000, Math.round(l.bp ?? 0))), taxable = o.with ? Math.round((l.amount * 10000) / (10000 + bp)) : l.amount;
    return { name: l.name, hsn: (l.hsn ?? "").replace(/\D/g, "").slice(0, 8), bp, taxable, ...taxFor(taxable, bp, o.inter), credit: true };
  });
}
/** The tax of each line in CGST and SGST so that the lines add up to the bill's own two figures, to the paisa. */
export function halves(gst: number[]): { cgst: number; sgst: number }[] {
  let run = 0;
  return gst.map((g) => { const was = Math.floor(run / 2); run += g; const cgst = Math.floor(run / 2) - was; return { cgst, sgst: g - cgst }; });
}
export function cleanPurchaseGst(v: unknown): PurchaseGst | null {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  if (x.kind !== "tax" && x.kind !== "none") return null;
  const inter = x.inter === true, extra = { ...(txt(x.no, 40) ? { no: txt(x.no, 40) } : {}), ...(isDay(x.day) ? { day: x.day } : {}) };
  if (x.kind === "none") return { kind: "none", inter, with: true, rcm: false, rows: [], ...extra };
  const rows = (Array.isArray(x.rows) ? x.rows : []).slice(0, 200).map((r): TaxRow => {
    const y = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    return { name: txt(y.name, 120), hsn: String(y.hsn ?? "").replace(/\D/g, "").slice(0, 8), bp: paise(y.bp, 4000), taxable: paise(y.taxable), igst: inter ? paise(y.igst) : 0, cgst: inter ? 0 : paise(y.cgst), sgst: inter ? 0 : paise(y.sgst), credit: y.credit !== false };
  }).filter((r) => r.taxable > 0 || taxOf(r) > 0);
  return rows.length ? { kind: "tax", inter, with: x.with === true, rcm: x.rcm === true, rows, ...extra } : null;
}
/** All of a bill, and the part of its tax with no credit. */
export function gstSums(g: PurchaseGst): Amt & { total: number; blocked: Heads } {
  const all = noAmt(), blocked = noTax();
  for (const r of g.rows) { putAmt(all, r); if (!r.credit) put(blocked, r); }
  return { ...all, total: all.taxable + taxOf(all), blocked };
}
/** What the supplier is owed on this bill: costs typed without GST need the tax on top. Reverse charge is not paid to the supplier. */
export const billTotalOf = (lines: number, g: PurchaseGst | null) => (g && g.kind === "tax" && !g.with && !g.rcm ? lines + taxOf(gstSums(g)) : lines);

/** The same while it is being typed. rows null = still worked out from the purchase's own lines; the first change by hand keeps them.
 *  tax "" = worked out from the rate. */
export type TaxRowDraft = { name: string; hsn: string; bp: number; taxable: string; tax: string; credit: boolean };
export type TaxDraft = { kind: "" | "tax" | "none"; with: boolean; inter: boolean | null; rcm: boolean; rows: TaxRowDraft[] | null; no: string; day: string };
export type CostLine = { name: string; hsn?: string; bp?: number; amount: number };
export const newTax = (): TaxDraft => ({ kind: "", with: true, inter: null, rcm: false, rows: null, no: "", day: "" });
const rupees = (p: number) => (p ? String(p / 100) : "");
const typed = (v: string) => paise(Number(v.replace(/[,₹\s]/g, "")) * 100);
export const rowDrafts = (rows: TaxRow[]): TaxRowDraft[] => rows.map((r) => {
  const own = taxFor(r.taxable, r.bp, r.igst > 0), same = own.igst === r.igst && own.cgst === r.cgst && own.sgst === r.sgst;
  return { name: r.name, hsn: r.hsn, bp: r.bp, taxable: rupees(r.taxable), tax: same ? "" : rupees(taxOf(r)), credit: r.credit };
});
export function draftGst(d: TaxDraft, lines: CostLine[], inter: boolean): PurchaseGst | null {
  if (!d.kind) return null;
  const rows = d.rows ? d.rows.map((r): TaxRow => {
    const taxable = typed(r.taxable), tax = typed(r.tax);
    return { name: r.name, hsn: r.hsn, bp: r.bp, taxable, ...(r.tax.trim() ? (inter ? { igst: tax, cgst: 0, sgst: 0 } : { igst: 0, ...halves([tax])[0] }) : taxFor(taxable, r.bp, inter)), credit: r.credit };
  }) : taxRowsFor(lines, { with: d.with, inter });
  return cleanPurchaseGst({ kind: d.kind, inter, with: d.with, rcm: d.rcm, rows, no: d.no, day: d.day });
}
export const draftOf = (g: PurchaseGst | null): TaxDraft => (g ? { kind: g.kind, with: g.with, inter: g.inter, rcm: g.rcm, rows: g.kind === "tax" ? rowDrafts(g.rows) : null, no: g.no ?? "", day: g.day ?? "" } : newTax());

/** One bill of a supplier in our books, or goods sent back to one (debit). gst null = "tax details missing". */
export type BookRow = { id: string; kind: "purchase" | "debit"; code: string; name: string; gstin: string; no: string; day: string; total: number; gst: PurchaseGst | null };

/* ---------------- sales of the month ---------------- */

export type Sales = {
  /** 3.1(a) */ tax: Amt; /** 3.1(c): lines at 0% */ nil: number;
  /** 3.2: other states, customers without a GSTIN */ far: { pos: string; taxable: number; igst: number }[];
  /** bills made with GST off: in no total here */ off: { count: number; value: number };
  bills: number; returns: number; byRate: (Amt & { bp: number })[];
  /** bill numbers longer than the 16 characters rule 46 allows */ long: string[];
};
export function salesOf(bills: BillRow[], stateCode: string, range: Range): Sales {
  const s: Sales = { tax: noAmt(), nil: 0, far: [], off: { count: 0, value: 0 }, bills: 0, returns: 0, byRate: [], long: [] };
  for (const b of bills) {
    if (b.status === "cancelled" || (b.kind !== "sale" && b.kind !== "return") || !inRange(istDate(b.created_at), range)) continue;
    const back = b.kind === "return", sign = back ? -1 : 1, t = billTotals(billInputOf(b), { gstOn: b.gst_on, stateCode });
    if (!b.gst_on) { s.off.count += 1; s.off.value += sign * t.total; continue; }
    if (back) s.returns += 1; else s.bills += 1;
    if (b.code.length > 16) s.long.push(b.code);
    const half = halves(t.lines.map((x) => x.gst)); let taxed = 0;
    (b.lines ?? []).forEach((l, i) => {
      const x = t.lines[i];
      if (l.gstBp > 0) taxed += x.taxable; else s.nil += sign * x.taxable;
      let r = s.byRate.find((o) => o.bp === l.gstBp); if (!r) { r = { bp: l.gstBp, ...noAmt() }; s.byRate.push(r); }
      putAmt(r, { taxable: x.taxable, ...(t.igst > 0 ? { igst: x.gst, cgst: 0, sgst: 0 } : { igst: 0, ...half[i] }) }, sign);
    });
    putAmt(s.tax, { taxable: taxed, igst: t.igst, cgst: t.cgst, sgst: t.sgst }, sign);
    if (t.igst > 0 && !b.customer_gstin) {
      let f = s.far.find((o) => o.pos === b.customer_state); if (!f) { f = { pos: b.customer_state, taxable: 0, igst: 0 }; s.far.push(f); }
      f.taxable += sign * taxed; f.igst += sign * t.igst;
    }
  }
  s.byRate.sort((a, b) => a.bp - b.bp); s.far.sort((a, b) => a.pos.localeCompare(b.pos));
  return s;
}

/* ---------------- the GSTR-2B file ---------------- */

export type TwoBDoc = Amt & {
  kind: "inv" | "credit" | "debit"; gstin: string; name: string; no: string; day: string; pos: string; value: number; cess: number;
  rcm: boolean; /** false = "ITC not available" */ itc: boolean; /** a later change of an older bill */ amend: boolean;
  rates: (Amt & { bp: number })[];
};
export type TwoB = { gstin: string; month: string; made: string; docs: TwoBDoc[]; /** imports, ISD: only told, not worked out */ other: number; rejected: number };
export type Say = { en: string; hi: string };
type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const arr = (v: unknown): Raw[] => (Array.isArray(v) ? v.map(obj) : []);
/** Rupees in the file (a number, or text with commas) to paise. */
const rup = (v: unknown) => { const n = Number(typeof v === "string" ? v.replace(/,/g, "") : v); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
/** 05-12-2026 or 05/12/2026 */
const dmy = (v: unknown) => { const m = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(String(v ?? "").trim()); return m && isDay(`${m[3]}-${m[2]}-${m[1]}`) ? `${m[3]}-${m[2]}-${m[1]}` : ""; };
const NOT_2B: Say = { en: "This is not a GSTR-2B JSON file. On the GST portal open GSTR-2B of the month, press Download, and choose the JSON file (not Excel).", hi: "यह GSTR-2B की JSON file नहीं है। GST portal पर उस महीने का GSTR-2B खोलें, Download दबाएँ और JSON file चुनें (Excel नहीं)।" };

export function read2b(json: unknown): TwoB | { error: Say } {
  const top = obj(json), root = top.data && typeof top.data === "object" ? obj(top.data) : top, d = root.docdata ? obj(root.docdata) : root;
  const period = String(root.rtnprd ?? "");
  const month = /^(0[1-9]|1[0-2])20\d{2}$/.test(period) ? `${period.slice(2)}-${period.slice(0, 2)}` : "", gstin = cleanGstin(root.gstin);
  if (!okGstin(gstin) || !month || (!root.docdata && !["b2b", "b2ba", "cdnr", "cdnra"].some((k) => Array.isArray(d[k])))) return { error: NOT_2B };
  const docs: TwoBDoc[] = []; let odd = 0;
  const add = (from: unknown, list: "inv" | "nt", amend: boolean) => {
    for (const s of arr(from)) for (const x of arr(s[list])) {
      const parts = Array.isArray(x.items) && x.items.length ? arr(x.items) : [x];
      const rates = parts.map((i) => ({ bp: Math.round((Number(i.rt) || 0) * 100), taxable: rup(i.txval), igst: rup(i.igst), cgst: rup(i.cgst), sgst: rup(i.sgst) }));
      const sum = rates.reduce((a, r) => putAmt(a, r), noAmt());
      const no = txt(list === "inv" ? x.inum : x.ntnum, 40), from2 = cleanGstin(s.ctin), day = dmy(x.dt);
      if (!no || !from2 || !day || !("txval" in parts[0])) { odd += 1; continue; }
      const kind = list === "inv" ? "inv" : String(x.typ ?? "").toUpperCase().startsWith("D") ? "debit" : "credit";
      docs.push({ kind, gstin: from2, name: txt(s.trdnm, 100), no, day, pos: String(x.pos ?? "").padStart(2, "0").slice(0, 2), value: rup(x.val), cess: parts.reduce((a, i) => a + rup(i.cess), 0),
        rcm: String(x.rev ?? "").toUpperCase() === "Y", itc: x.itcavl === undefined || String(x.itcavl).toUpperCase() === "Y", amend, rates, ...sum });
    }
  };
  add(d.b2b, "inv", false); add(d.b2ba, "inv", true); add(d.cdnr, "nt", false); add(d.cdnra, "nt", true);
  // A file we cannot read in full is refused: half a credit would be worse than none.
  if (odd) return { error: { en: `${odd} ${oneOr(odd, "bill in this file is", "bills in this file are")} written in a way the app does not know. Nothing was read. Please match this month on the portal.`, hi: `इस file ${oneOr(odd, "का 1 बिल ऐसे लिखा है जिसे", `के ${odd} बिल ऐसे लिखे हैं जिन्हें`)} app नहीं पढ़ पाया, इसलिए कुछ भी नहीं लिया। इस महीने का मिलान portal पर करें।` } };
  const many = (o: Raw, keys: string[], list: string) => keys.reduce((a, k) => a + arr(o[k]).reduce((n, s) => n + (Array.isArray(s[list]) ? (s[list] as unknown[]).length : 1), 0), 0);
  const rej = obj(root.docRejdata);
  return { gstin, month, made: dmy(root.gendt), docs, other: many(d, ["isd", "isda"], "doclist") + many(d, ["impg", "impga", "impgsez", "impgsza", "impgasez"], "boe"), rejected: many(rej, ["b2b", "b2ba"], "inv") + many(rej, ["cdnr", "cdnra"], "nt") };
}
/** What the browser sends to be kept is read again as strictly as a purchase. */
export function clean2bDocs(v: unknown): TwoBDoc[] {
  return arr(v).slice(0, 5000).map((x): TwoBDoc => {
    const amt = (y: Raw): Amt => ({ taxable: paise(y.taxable), igst: paise(y.igst), cgst: paise(y.cgst), sgst: paise(y.sgst) });
    return { kind: x.kind === "credit" ? "credit" : x.kind === "debit" ? "debit" : "inv", gstin: cleanGstin(x.gstin), name: txt(x.name, 100), no: txt(x.no, 40), day: isDay(x.day) ? x.day : "", pos: /^\d{2}$/.test(String(x.pos)) ? String(x.pos) : "",
      value: paise(x.value), cess: paise(x.cess), rcm: x.rcm === true, itc: x.itc === true, amend: x.amend === true, rates: arr(x.rates).slice(0, 20).map((r) => ({ bp: paise(r.bp, 10000), ...amt(r) })), ...amt(x) };
  }).filter((x) => x.gstin && x.no && x.day);
}
/** The tax details of a purchase (saved as `total`), taken from the supplier's bill in the file. HSN is not in that file. */
export const gstFrom2b = (d: TwoBDoc, total: number): PurchaseGst => ({
  kind: "tax", inter: d.igst > 0, with: Math.abs(total - d.taxable) > 100, rcm: d.rcm,
  rows: d.rates.map((r) => ({ name: "", hsn: "", bp: r.bp, taxable: r.taxable, igst: r.igst, cgst: r.cgst, sgst: r.sgst, credit: true })),
  ...(d.kind === "credit" ? { no: d.no, day: d.day } : {}),
});

/* ---------------- our books against the file ---------------- */

/** number: written differently · date: another date · month: a bill of another month · gstin: our purchase has none · twin: the same number
 *  and amount, but from another GSTIN · heads: IGST on one side, CGST + SGST on the other · rcm: reverse charge on one side only ·
 *  noitc: no credit as per the file · later: found in another month's file · older: an earlier month's bill, still in no file ·
 *  amend: changed later by the supplier */
export type MatchNote = "number" | "date" | "month" | "gstin" | "twin" | "heads" | "rcm" | "noitc" | "later" | "older" | "amend";
/** same: matched · diff: amount different · fill: found, but our purchase has no tax details · only2b · onlybook */
export type MatchState = "same" | "diff" | "fill" | "only2b" | "onlybook";
export type MatchRow = { state: MatchState; doc?: TwoBDoc; book?: BookRow; notes: MatchNote[]; /** the file less our books */ off?: Amt; /** the file it was found in */ where?: string };

const parts = (no: string) => (no.toUpperCase().match(/[A-Z]+|\d+/g) ?? []).map((t) => t.replace(/^0+(?=\d)/, ""));
/** INV/2026-27/0012, inv-2026-27-12 and "INV 2026-27 / 12" are one number. */
export const billKey = (no: string) => parts(no).join("-");
const flat = (no: string) => parts(no).join("");
const tail = (no: string) => { const p = parts(no); return p.length && /^\d/.test(p[p.length - 1]) ? p[p.length - 1] : ""; };
const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400_000;
/** Suppliers round in different ways: up to a rupee on each amount is the same bill. */
const NEAR = 100;
const offOf = (d: TwoBDoc, b: BookRow): Amt => { const s = b.gst ? gstSums(b.gst) : noAmt(); return { taxable: d.taxable - s.taxable, igst: d.igst - s.igst, cgst: d.cgst - s.cgst, sgst: d.sgst - s.sgst }; };
const sameMoney = (d: TwoBDoc, b: BookRow): boolean => {
  if (b.gst?.kind === "tax") { const o = offOf(d, b); return [o.taxable, o.igst, o.cgst, o.sgst].every((x) => Math.abs(x) <= NEAR); }
  // No tax details yet: the purchase's total is either the bill's total or its amount before GST.
  return b.total > 0 && [d.value, d.taxable, d.taxable + taxOf(d)].some((x) => Math.abs(x - b.total) <= NEAR);
};
const ours = (b: BookRow) => ({ no: b.kind === "debit" ? b.gst?.no || "" : b.no, day: b.kind === "debit" ? b.gst?.day || b.day : b.day });

function pairUp(docs: TwoBDoc[], books: BookRow[], took: Set<string>): Map<TwoBDoc, BookRow> {
  const out = new Map<TwoBDoc, BookRow>();
  const free = (d: TwoBDoc) => books.filter((b) => !took.has(b.id) && (b.kind === "debit") === (d.kind === "credit"));
  const best = (d: TwoBDoc, list: BookRow[]) => [...list].sort((a, b) => Number(sameMoney(d, b)) - Number(sameMoney(d, a)) || daysApart(d.day, ours(a).day) - daysApart(d.day, ours(b).day))[0];
  const pass = (ok: (d: TwoBDoc, b: BookRow) => boolean, only = false) => {
    for (const d of docs) {
      if (out.has(d)) continue;
      const fit = free(d).filter((b) => ok(d, b)); if (!fit.length || (only && fit.length > 1)) continue;
      const b = best(d, fit); out.set(d, b); took.add(b.id);
    }
  };
  const own = (d: TwoBDoc, b: BookRow) => b.gstin === d.gstin;
  const far = (d: TwoBDoc, b: BookRow) => daysApart(d.day, ours(b).day);
  // The same money first, so that of two bills with one number (another year) the right one is taken.
  pass((d, b) => own(d, b) && billKey(d.no) === billKey(ours(b).no) && sameMoney(d, b));
  // A number starts again every year: another date AND another amount is another bill.
  pass((d, b) => own(d, b) && billKey(d.no) === billKey(ours(b).no) && far(d, b) <= 100);
  // "12" for INV/2026-27/0012: only with the same money, and close in time (a monthly bill has the same amount and may end in the same digit).
  const alike = (d: TwoBDoc, b: BookRow) => !!tail(d.no) && sameMoney(d, b) && ((flat(d.no) === flat(ours(b).no) && far(d, b) <= 100) || (tail(d.no) === tail(ours(b).no) && far(d, b) <= 7));
  pass((d, b) => own(d, b) && alike(d, b));
  pass((d, b) => own(d, b) && !!tail(d.no) && tail(d.no) === tail(ours(b).no) && d.day === ours(b).day);
  pass((d, b) => own(d, b) && taxOf(d) > 0 && sameMoney(d, b) && far(d, b) <= (b.kind === "debit" ? 45 : 3));
  // A purchase without the supplier's GSTIN: only when nothing else could be meant.
  pass((d, b) => !b.gstin && alike(d, b), true);
  return out;
}

/** The month's file against the purchases. `files` = every month's file that is kept (a late supplier's bill comes in a later one);
 *  each purchase is used once. `books` should reach back a year. */
export function matchMonth(month: string, files: { month: string; docs: TwoBDoc[] }[], books: BookRow[]): MatchRow[] {
  const took = new Set<string>(), where = new Map<string, string>(), out: MatchRow[] = [], range = monthRange(month);
  const order = [...files].sort((a, b) => a.month.localeCompare(b.month)), mine = order.find((f) => f.month === month);
  let pairs = new Map<TwoBDoc, BookRow>();
  for (const f of order) {
    const got = pairUp(f.docs.filter((d) => !d.amend), books, took);
    if (f === mine) pairs = got; else for (const b of got.values()) where.set(b.id, f.month);
  }
  for (const d of mine?.docs ?? []) {
    const b = pairs.get(d), notes: MatchNote[] = [];
    if (d.amend) notes.push("amend");
    if (!d.itc) notes.push("noitc");
    if (d.day.slice(0, 7) !== month) notes.push("month");
    if (!b) { out.push({ state: "only2b", doc: d, notes }); continue; }
    const o = ours(b);
    if (o.no && billKey(o.no) !== billKey(d.no)) notes.push("number");
    if (o.day !== d.day) notes.push("date");
    if (!b.gstin) notes.push("gstin");
    if (b.gst?.kind === "tax" && b.gst.rcm !== d.rcm) notes.push("rcm");
    if (!b.gst) { out.push({ state: "fill", doc: d, book: b, notes }); continue; }
    const off = offOf(d, b), same = b.gst.kind === "tax" && sameMoney(d, b);
    if (!same && b.gst.kind === "tax" && (d.igst > 0) !== b.gst.inter && Math.abs(taxOf(off)) <= 2 * NEAR && taxOf(d) > 0) notes.push("heads");
    out.push(same ? { state: "same", doc: d, book: b, notes } : { state: "diff", doc: d, book: b, notes, off });
  }
  const seen = new Set([...pairs.values()].map((b) => b.id)), kept = new Set(order.map((f) => f.month));
  for (const b of books) {
    // Not expected in the file: a bill without GST, and anything from a supplier who has no GSTIN and no tax details here.
    if (seen.has(b.id) || b.gst?.kind === "none" || (!b.gstin && (!b.gst || b.gst.rcm))) continue;
    const own = inRange(b.day, range), at = where.get(b.id);
    if (own) out.push({ state: "onlybook", book: b, notes: at ? ["later"] : [], ...(at ? { where: at } : {}) });
    // An earlier bill whose own month's file was read and had nothing: still waiting for the supplier.
    else if (!at && b.day < range.from && kept.has(b.day.slice(0, 7))) out.push({ state: "onlybook", book: b, notes: ["older"] });
  }
  // Two different suppliers can use one number: never matched, only pointed at (a GSTIN may have been typed wrong).
  for (const x of out) if (x.state === "only2b" && x.doc) for (const y of out) if (y.state === "onlybook" && y.book && y.book.gstin && y.book.gstin !== x.doc.gstin && y.book.no && billKey(y.book.no) === billKey(x.doc.no) && sameMoney(x.doc, y.book)) { x.notes.push("twin"); y.notes.push("twin"); }
  return out;
}

/* ---------------- GSTR-3B of the month ---------------- */

/** books = our own purchases · 2b = the file from the portal (the portal fills the credit from it too) */
export type Basis = "books" | "2b";
export type Credit = {
  /** 3.1(d): bills with reverse charge */ rcm: Amt;
  /** 4(A)(3) */ a3: Heads; /** 4(A)(5), goods sent back already taken off */ a5: Heads; /** … that much was taken off */ back: Heads;
  /** 4(B)(1): no credit by law */ b1: Heads; /** 4(B)(2): in the file but not in our purchases, to be taken when it is */ b2: Heads;
  /** 4(C) */ net: Heads; /** 4(D)(2): "ITC not available" in the file */ d2: Heads;
  /** 5: bills without GST and 0% goods, by where the supplier is */ none: { inter: number; intra: number };
  /** bills with GST but no supplier GSTIN: no credit counted */ noGstin: number; /** purchases without tax details */ missing: number;
};
export function creditOf(books: BookRow[], range: Range, own: string, file: MatchRow[] | null): Credit {
  const c: Credit = { rcm: noAmt(), a3: noTax(), a5: noTax(), back: noTax(), b1: noTax(), b2: noTax(), net: noTax(), d2: noTax(), none: { inter: 0, intra: 0 }, noGstin: 0, missing: 0 };
  for (const b of books) {
    if (!inRange(b.day, range)) continue;
    const g = b.gst, sign = b.kind === "debit" ? -1 : 1, known = okGstin(b.gstin), side = interOf(b.gstin, own) ? "inter" : "intra";
    if (!g) { c.missing += 1; continue; }
    if (g.kind === "none") { if (known) c.none[side] += sign * b.total; continue; }
    const s = gstSums(g);
    if (known) c.none[side] += sign * g.rows.filter((r) => !r.bp && !taxOf(r)).reduce((a, r) => a + r.taxable, 0);
    if (g.rcm) { putAmt(c.rcm, s, sign); put(c.a3, s, sign); put(c.b1, s.blocked, sign); continue; }
    if (!known) { if (taxOf(s)) c.noGstin += 1; continue; }
    if (file) continue;
    put(c.a5, s, sign); put(c.b1, s.blocked, sign); if (sign < 0) put(c.back, s);
  }
  for (const r of file ?? []) {
    const d = r.doc; if (!d || d.amend || d.rcm) continue;
    if (!d.itc) { put(c.d2, d, d.kind === "credit" ? -1 : 1); continue; }
    if (d.kind === "credit") { put(c.a5, d, -1); put(c.back, d); if (r.book?.gst) put(c.b1, gstSums(r.book.gst).blocked, -1); continue; }
    put(c.a5, d);
    if (r.state === "only2b") put(c.b2, d); else if (r.book?.gst) put(c.b1, gstSums(r.book.gst).blocked);
  }
  put(c.net, c.a3); put(c.net, c.a5); put(c.net, c.b1, -1); put(c.net, c.b2, -1);
  return c;
}

/** Which credit paid which tax (table 6.1). CGST credit never pays SGST, nor the other way round. */
export type SetOff = { igst: Heads; cgst: { cgst: number; igst: number }; sgst: { sgst: number; igst: number }; /** still to be paid in money */ cash: Heads; /** credit for the next month */ left: Heads };
export function setOff(due: Heads, credit: Heads): SetOff {
  const D = { igst: Math.max(0, due.igst), cgst: Math.max(0, due.cgst), sgst: Math.max(0, due.sgst) }, C = { igst: Math.max(0, credit.igst), cgst: Math.max(0, credit.cgst), sgst: Math.max(0, credit.sgst) };
  const by: SetOff = { igst: noTax(), cgst: { cgst: 0, igst: 0 }, sgst: { sgst: 0, igst: 0 }, cash: noTax(), left: noTax() };
  const pay = (from: "igst" | "cgst" | "sgst", to: "igst" | "cgst" | "sgst", most: number) => { const n = Math.max(0, Math.min(most, C[from], D[to])); C[from] -= n; D[to] -= n; (by[from] as Record<string, number>)[to] += n; };
  // IGST credit: first IGST, then CGST and SGST in any order, and all of it before the other two are touched. It goes first where
  // CGST / SGST credit does not reach, half and half, so that the least money is paid.
  pay("igst", "igst", Infinity);
  for (const gap of [() => ({ c: D.cgst - C.cgst, s: D.sgst - C.sgst }), () => ({ c: D.cgst, s: D.sgst })]) {
    const g = gap(), c = Math.max(0, g.c), s = Math.max(0, g.s), half = Math.ceil(C.igst / 2), have = C.igst;
    const toC = Math.min(c, Math.max(half, have - s));
    pay("igst", "cgst", toC); pay("igst", "sgst", Math.min(s, have - toC));
  }
  pay("cgst", "cgst", Infinity); pay("cgst", "igst", Infinity);
  pay("sgst", "sgst", Infinity); pay("sgst", "igst", Infinity);
  by.cash = D; by.left = C;
  return by;
}
/** Section 170: fifty paise or more is the next rupee. */
export const wholeRupee = (p: number) => Math.floor((Math.max(0, p) + 50) / 100) * 100;

export type Gst3b = {
  month: string; basis: Basis; sales: Sales; credit: Credit; opening: Heads;
  /** tax of 3.1(a) that is to be paid; a minus month (more came back than was sold) pays nothing */ due: Heads; minus: number;
  /** last month's credit + this month's */ have: Heads; used: SetOff;
  /** in money, whole rupees by head: what the credit did not reach, and reverse charge (money only) */ pay: Heads; payRcm: Heads; toPay: number;
};
export function build3b(x: { month: string; bills: BillRow[]; books: BookRow[]; file: MatchRow[] | null; basis: Basis; stateCode: string; opening: Heads }): Gst3b {
  const range = monthRange(x.month), basis: Basis = x.basis === "2b" && x.file ? "2b" : "books";
  const sales = salesOf(x.bills, x.stateCode, range), credit = creditOf(x.books, range, x.stateCode, basis === "2b" ? x.file : null);
  const have = put(put(noTax(), x.opening), credit.net), due = { igst: Math.max(0, sales.tax.igst), cgst: Math.max(0, sales.tax.cgst), sgst: Math.max(0, sales.tax.sgst) };
  const used = setOff(due, have);
  const round = (h: Heads): Heads => ({ igst: wholeRupee(h.igst), cgst: wholeRupee(h.cgst), sgst: wholeRupee(h.sgst) });
  // More credit given back than there is: that part is money to pay too.
  const short = { igst: Math.max(0, -have.igst), cgst: Math.max(0, -have.cgst), sgst: Math.max(0, -have.sgst) };
  const pay = round(put({ ...used.cash }, short)), payRcm = round(credit.rcm);
  return { month: x.month, basis, sales, credit, opening: x.opening, due, minus: Math.min(0, sales.tax.igst) + Math.min(0, sales.tax.cgst) + Math.min(0, sales.tax.sgst), have, used, pay, payRcm, toPay: taxOf(pay) + taxOf(payRcm) };
}
export const cleanHeads = (v: unknown): Heads => { const x = obj(v); return { igst: paise(x.igst), cgst: paise(x.cgst), sgst: paise(x.sgst) }; };

/* ---------------- files for the CA ---------------- */

type Cells = (string | number)[][];
const r2 = (p: number) => Math.round(p) / 100;   // a number, so a minus is not written as text
const heads = (h: Heads) => [r2(h.igst), r2(h.cgst), r2(h.sgst)];
const pct = (bp: number) => bp / 100;
export function rows3b(s: Gst3b): Cells {
  const c = s.credit, u = s.used, none: number[] = [0, 0, 0];
  return [
    ["GSTR-3B summary", s.month], ["Table", "What", "Taxable value", "IGST", "CGST", "SGST"],
    ["3.1(a)", "Outward taxable supplies (other than zero rated, nil rated and exempted)", r2(s.sales.tax.taxable), ...heads(s.sales.tax)],
    ["3.1(c)", "Other outward supplies (nil rated, exempted)", r2(s.sales.nil), ...none],
    ["3.1(d)", "Inward supplies (liable to reverse charge)", r2(c.rcm.taxable), ...heads(c.rcm)],
    ...s.sales.far.map((f) => ["3.2", `Inter-State supplies to unregistered persons, state ${f.pos}`, r2(f.taxable), r2(f.igst), 0, 0]),
    ["4(A)(3)", "ITC: inward supplies liable to reverse charge", "", ...heads(c.a3)],
    ["4(A)(5)", `All other ITC (${s.basis === "2b" ? "from the GSTR-2B file" : "from the purchases entered"}; credit notes taken off)`, "", ...heads(c.a5)],
    ["4(B)(1)", "ITC reversed: section 17(5) (rules 38, 42 and 43 not worked out)", "", ...heads(c.b1)],
    ["4(B)(2)", "ITC reversed: others (in the GSTR-2B file, not in the purchases)", "", ...heads(c.b2)],
    ["4(C)", "Net ITC", "", ...heads(c.net)],
    ["4(D)(2)", "ITC not available as per the GSTR-2B file", "", ...heads(c.d2)],
    ["5", "Composition, exempt and nil rated inward supplies: inter-State", r2(c.none.inter), "", "", ""], ["5", "Composition, exempt and nil rated inward supplies: intra-State", r2(c.none.intra), "", "", ""],
    [], ["6.1", "Tax and how it is paid", "", "IGST", "CGST", "SGST"], ["", "Tax payable (other than reverse charge)", "", ...heads(s.due)],
    ["", "Credit from last month (typed in)", "", ...heads(s.opening)], ["", "Credit to use (last month + 4(C))", "", ...heads(s.have)],
    ["", "Paid by IGST credit", "", ...heads(u.igst)], ["", "Paid by CGST credit", "", r2(u.cgst.igst), r2(u.cgst.cgst), 0], ["", "Paid by SGST credit", "", r2(u.sgst.igst), 0, r2(u.sgst.sgst)],
    ["", "To pay in money (whole rupees)", "", ...heads(s.pay)], ["", "Reverse charge, to pay in money", "", ...heads(s.payRcm)], ["", "Credit left for the next month", "", ...heads(u.left)],
    [], ["Not in the totals", `Bills made with GST off: ${s.sales.off.count}`, r2(s.sales.off.value)], ["", `Purchases with tax details missing: ${c.missing}`], ["", `Purchases with GST but without the supplier's GSTIN: ${c.noGstin}`],
  ];
}
export function rowsPurchases(books: BookRow[], range: Range): Cells {
  const out: Cells = [["GST on purchases"], ["Date", "Type", "Supplier", "GSTIN", "Bill no", "HSN", "GST %", "Taxable value", "IGST", "CGST", "SGST", "Credit", "Reverse charge", "Bill total", "Note"]];
  for (const b of books.filter((x) => inRange(x.day, range)).sort((a, z) => a.day.localeCompare(z.day))) {
    const sign = b.kind === "debit" ? -1 : 1, head = [b.day, b.kind === "debit" ? "Sent back" : "Purchase", b.name, b.gstin, (b.kind === "debit" ? b.gst?.no : b.no) || b.no || b.code];
    if (!b.gst) out.push([...head, "", "", "", "", "", "", "", "", r2(sign * b.total), "Tax details missing"]);
    else if (b.gst.kind === "none") out.push([...head, "", 0, r2(sign * b.total), 0, 0, 0, "", "", r2(sign * b.total), "No GST on this bill"]);
    else for (const r of b.gst.rows) out.push([...head, r.hsn, pct(r.bp), r2(sign * r.taxable), ...heads({ igst: sign * r.igst, cgst: sign * r.cgst, sgst: sign * r.sgst }), r.credit ? "Yes" : "No", b.gst.rcm ? "Yes" : "No", r2(sign * b.total), r.name]);
  }
  return out;
}
const STATE_EN: Record<MatchState, string> = { same: "Matched", diff: "Amount different", fill: "Matched, tax details missing in our purchase", only2b: "Only in GSTR-2B", onlybook: "Only in our books" };
const NOTE_EN: Record<MatchNote, string> = { number: "bill number written differently", date: "date different", month: "bill of another month", gstin: "supplier's GSTIN missing in our purchase", twin: "same number and amount under another GSTIN", heads: "IGST on one side, CGST + SGST on the other", rcm: "reverse charge on one side only", noitc: "ITC not available as per the file", later: "found in another month's file", older: "older bill, still in no file", amend: "changed later by the supplier, not counted" };
export function rowsMatch(rows: MatchRow[]): Cells {
  const doc = (d?: TwoBDoc) => (d ? [d.no, d.day, r2(d.taxable), ...heads(d)] : ["", "", "", "", "", ""]);
  const book = (b?: BookRow) => { if (!b) return ["", "", "", "", "", ""]; const s = b.gst ? gstSums(b.gst) : null; return [ours(b).no || b.no || b.code, ours(b).day, ...(s ? [r2(s.taxable), ...heads(s)] : ["", "", "", ""])]; };
  return [["GSTR-2B and our purchases"], ["Result", "Type", "Supplier", "GSTIN", "2B: number", "2B: date", "2B: taxable", "2B: IGST", "2B: CGST", "2B: SGST", "Ours: number", "Ours: date", "Ours: taxable", "Ours: IGST", "Ours: CGST", "Ours: SGST", "Note"],
    ...rows.map((r) => [STATE_EN[r.state], r.doc?.kind === "credit" || r.book?.kind === "debit" ? "Credit note" : r.doc?.kind === "debit" ? "Debit note" : "Bill", r.doc?.name || r.book?.name || "", r.doc?.gstin || r.book?.gstin || "", ...doc(r.doc), ...book(r.book), r.notes.map((n) => NOTE_EN[n]).join("; ")])];
}
/** Where a business has written no name yet, the app says "our business" or "हमारी दुकान". That belongs in no file. */
export const ownName = (shop: string) => (/^(our business|हमारी दुकान)$/i.test(shop.trim()) ? "" : shop);
/** Everything of the month in one file for the CA. */
export const caCsv = (shop: string, gstin: string, s: Gst3b, books: BookRow[], match: MatchRow[] | null) =>
  toCsv([[[shop, `GST, ${s.month}`].filter(Boolean).join(" — ")], ["GSTIN", gstin], ["Made by the app from the bills and purchases entered. To be checked by the CA before filing."], [], ...rows3b(s), [], ...rowsPurchases(books, monthRange(s.month)), ...(match ? [[], ...rowsMatch(match)] : [])]);
export const sheetCsv = (rows: Cells) => toCsv(rows);
