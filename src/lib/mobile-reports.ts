// Shubhora Mobile Shop — reports, the pure part (phase 3 of https://claude.ai/artifact/Ji6XdzU2WzSU8eHGgmjEyd): one period's
// sale, returns, GST by HSN, profit, money in by mode, best-selling items and repair work, plus the CSV files for Excel / the CA
// and the day-close text for WhatsApp. Money in paise. Tested in mobile-reports.test.mjs.
import type { Payment } from "@/lib/jewellery";
import { inRange, istDate, toCsv, type Range } from "@/lib/jewellery-reports";
import { billInputOf, billTotals, isReturnAdjust, type BillRow } from "@/lib/mobile";
import type { JobRow } from "@/lib/mobile-repair";

export type MsHsnRow = { hsn: string; gstBp: number; qty: number; taxable: number; cgst: number; sgst: number; igst: number };
export type MsItemRow = { name: string; qty: number; amount: number; profit: number };
export type MsSaleRow = { day: string; code: string; kind: "sale" | "return"; name: string; phone: string; gstin: string; taxable: number; cgst: number; sgst: number; igst: number; round: number; total: number; paid: number; balance: number };
/** Money movements by day, for the accounts file: money in by mode, money given back on returns, old phones taken in exchange. */
export type MsCashRow = { day: string; kind: "in" | "refund" | "exchange"; mode: string; paise: number };
/** GSTR-1 lines: one per invoice and tax rate (registered customers), and other customers summed by place of supply and rate. */
export type G1Row = { gstin: string; name: string; code: string; day: string; pos: string; value: number; gstBp: number; taxable: number; gst: number; inter: boolean };
export type G1Sum = { pos: string; gstBp: number; taxable: number; gst: number; inter: boolean };
export type MsReport = {
  gstr1: { b2b: G1Row[]; notes: G1Row[]; b2c: G1Sum[] };
  range: Range; bills: number; qty: number; sale: number; returns: number; net: number;
  taxable: number; cgst: number; sgst: number; igst: number; gst: number; profit: number; udhaarGiven: number;
  money: Record<Payment["mode"], number>; moneyTotal: number;
  hsn: MsHsnRow[]; items: MsItemRow[]; rows: MsSaleRow[]; cash: MsCashRow[]; days: { day: string; sale: number; money: number }[];
  repair: { received: number; delivered: number; income: number };
};
type JobLike = Pick<JobRow, "status" | "payments" | "bill_id" | "created_at" | "delivered_at" | "labour_paise">;

/** bills: every sale and return that was made or took money in the period. jobs: those touched in it. advances: money taken before a
 *  bill and not on one yet (once it is, the bill carries it). */
export function buildMsReport(bills: BillRow[], jobs: JobLike[], stateCode: string, range: Range, advances: Payment[] = []): MsReport {
  const r: MsReport = { gstr1: { b2b: [], notes: [], b2c: [] }, range, bills: 0, qty: 0, sale: 0, returns: 0, net: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, gst: 0, profit: 0, udhaarGiven: 0,
    money: { cash: 0, upi: 0, card: 0, bank: 0, cheque: 0, other: 0 }, moneyTotal: 0, hsn: [], items: [], rows: [], cash: [], days: [], repair: { received: 0, delivered: 0, income: 0 } };
  const hsn = new Map<string, MsHsnRow>(), items = new Map<string, MsItemRow>(), days = new Map<string, { day: string; sale: number; money: number }>();
  const dayOf = (d: string) => { let x = days.get(d); if (!x) { x = { day: d, sale: 0, money: 0 }; days.set(d, x); } return x; };
  const moves = new Map<string, MsCashRow>();
  const move = (day: string, kind: MsCashRow["kind"], mode: string, paise: number) => { const k = `${day}|${kind}|${mode}`, x = moves.get(k) ?? { day, kind, mode, paise: 0 }; x.paise += paise; moves.set(k, x); };
  const cash = (p: Payment, sign: 1 | -1, d: string) => { r.money[p.mode] = (r.money[p.mode] ?? 0) + sign * p.paise; r.moneyTotal += sign * p.paise; dayOf(d).money += sign * p.paise; };
  for (const b of bills) {
    if (b.status === "cancelled" || (b.kind !== "sale" && b.kind !== "return")) continue;
    const made = istDate(b.created_at), sign = b.kind === "return" ? -1 : 1;
    if (inRange(made, range)) {
      const t = billTotals(billInputOf(b), { gstOn: b.gst_on, stateCode });
      if (b.kind === "sale") { r.bills += 1; r.sale += t.total; r.udhaarGiven += Math.max(0, b.balance_paise); } else r.returns += t.total;
      r.qty += sign * t.qty; r.taxable += sign * t.taxable; r.cgst += sign * t.cgst; r.sgst += sign * t.sgst; r.igst += sign * t.igst; r.gst += sign * t.gst; r.profit += sign * t.profit;
      dayOf(made).sale += sign * t.total;
      if (b.gst_on) {
        // For the return: tax by rate inside this bill; a customer with a GSTIN is listed bill by bill, the others are summed.
        const pos = b.customer_state || stateCode, inter = t.igst > 0;
        const per = new Map<number, { taxable: number; gst: number }>();
        (b.lines ?? []).forEach((l, i) => { const x = per.get(l.gstBp) ?? { taxable: 0, gst: 0 }; x.taxable += t.lines[i]?.taxable ?? 0; x.gst += t.lines[i]?.gst ?? 0; per.set(l.gstBp, x); });
        for (const [gstBp, x] of per) {
          if (b.customer_gstin) r.gstr1[b.kind === "sale" ? "b2b" : "notes"].push({ gstin: b.customer_gstin, name: b.customer_name, code: b.code, day: made, pos, value: t.total, gstBp, taxable: x.taxable, gst: x.gst, inter });
          else {
            let s = r.gstr1.b2c.find((o) => o.pos === pos && o.gstBp === gstBp && o.inter === inter);
            if (!s) { s = { pos, gstBp, taxable: 0, gst: 0, inter }; r.gstr1.b2c.push(s); }
            s.taxable += sign * x.taxable; s.gst += sign * x.gst;
          }
        }
      }
      r.rows.push({ day: made, code: b.code, kind: b.kind, name: b.customer_name, phone: b.customer_phone, gstin: b.customer_gstin, taxable: sign * t.taxable, cgst: sign * t.cgst, sgst: sign * t.sgst, igst: sign * t.igst, round: sign * t.roundOff, total: sign * t.total, paid: b.kind === "sale" ? t.paid : 0, balance: b.kind === "sale" ? Math.max(0, b.balance_paise) : 0 });
      (b.lines ?? []).forEach((l, i) => {
        const a = t.lines[i]; if (!a) return;
        const it = items.get(l.name) ?? { name: l.name, qty: 0, amount: 0, profit: 0 };
        it.qty += sign * l.qty; it.amount += sign * a.net; it.profit += sign * (a.taxable - l.qty * (l.cost || 0)); items.set(l.name, it);
        if (b.gst_on) {
          const k = `${l.hsn}|${l.gstBp}`, h = hsn.get(k) ?? { hsn: l.hsn, gstBp: l.gstBp, qty: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
          const half = Math.floor(a.gst / 2);
          h.qty += sign * l.qty; h.taxable += sign * a.taxable;
          if (t.igst > 0) h.igst += sign * a.gst; else { h.cgst += sign * half; h.sgst += sign * (a.gst - half); }
          hsn.set(k, h);
        }
      });
    }
    if (b.kind === "return") { if (inRange(made, range)) for (const p of b.payments ?? []) if (p.paise > 0) { cash(p, -1, made); move(made, "refund", p.mode, p.paise); } }
    else for (const p of b.payments ?? []) {
      const d = p.at ? istDate(p.at) : made;
      if (p.paise <= 0 || !inRange(d, range)) continue;
      if (/^Exchange /.test(p.ref || "")) move(d, "exchange", "exchange", p.paise);
      else if (!isReturnAdjust(p)) { cash(p, 1, d); move(d, "in", /^EMI/.test(p.ref || "") ? "emi" : p.mode, p.paise); }
    }
  }
  for (const j of jobs) {
    if (inRange(istDate(j.created_at), range)) r.repair.received += 1;
    if (j.status === "delivered" && j.delivered_at && inRange(istDate(j.delivered_at), range)) { r.repair.delivered += 1; r.repair.income += j.labour_paise || 0; }
    // An advance on a job that has no bill yet is money in the drawer; once billed, the bill carries it.
    if (!j.bill_id) for (const p of j.payments ?? []) { const d = p.at ? istDate(p.at) : ""; if (p.paise && d && inRange(d, range)) cash(p, 1, d); }
  }
  for (const a of advances) { const d = istDate(a.at); if (a.paise > 0 && inRange(d, range)) { cash(a, 1, d); move(d, "in", a.mode, a.paise); } }
  r.net = r.sale - r.returns;
  r.hsn = [...hsn.values()].sort((a, b) => a.hsn.localeCompare(b.hsn) || a.gstBp - b.gstBp);
  // Sums of part quantities (1.5 kg + 0.25 kg) without the dust of floating point.
  const q3 = (n: number) => Math.round(n * 1000) / 1000; r.qty = q3(r.qty); for (const i of items.values()) i.qty = q3(i.qty); for (const h of hsn.values()) h.qty = q3(h.qty);
  r.items = [...items.values()].filter((i) => i.qty !== 0 || i.amount !== 0).sort((a, b) => b.amount - a.amount);
  r.rows.sort((a, b) => a.day.localeCompare(b.day) || a.code.localeCompare(b.code, undefined, { numeric: true }));
  r.cash = [...moves.values()].sort((a, b) => a.day.localeCompare(b.day) || a.kind.localeCompare(b.kind) || a.mode.localeCompare(b.mode));
  r.days = [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
  return r;
}

const rupees = (p: number) => (p / 100).toFixed(2);
export const msSalesCsv = (r: MsReport) => toCsv([["Date", "Bill no", "Type", "Customer", "Mobile", "GSTIN", "Taxable", "CGST", "SGST", "IGST", "Total", "Received", "Balance"],
  ...r.rows.map((x) => [x.day, x.code, x.kind === "return" ? "Return" : "Sale", x.name, x.phone, x.gstin, rupees(x.taxable), rupees(x.cgst), rupees(x.sgst), rupees(x.igst), rupees(x.total), rupees(x.paid), rupees(x.balance)])]);
/** One file for the CA with what GSTR-1 asks: B2B invoices, B2C by state and rate, credit notes of registered customers, HSN. */
export function msGstr1Csv(r: MsReport): string {
  const tax = (x: { gst: number; inter: boolean }) => { const half = Math.floor(x.gst / 2); return x.inter ? [rupees(x.gst), "0.00", "0.00"] : ["0.00", rupees(half), rupees(x.gst - half)]; };
  const inv = (x: G1Row) => [x.gstin, x.name, x.code, x.day, rupees(x.value), x.pos, `${x.gstBp / 100}`, rupees(x.taxable), ...tax(x)];
  const head = ["GSTIN of customer", "Customer", "Invoice no", "Date", "Invoice value", "Place of supply (state code)", "GST %", "Taxable value", "IGST", "CGST", "SGST"];
  return toCsv([
    [`GSTR-1 data ${r.range.from} to ${r.range.to}`], [],
    ["B2B — invoices to customers with a GSTIN"], head, ...r.gstr1.b2b.map(inv), [],
    ["B2C — other customers, by place of supply and rate (returns taken off)"], ["Place of supply (state code)", "GST %", "Taxable value", "IGST", "CGST", "SGST"],
    ...r.gstr1.b2c.map((x) => [x.pos, `${x.gstBp / 100}`, rupees(x.taxable), ...tax(x)]), [],
    ["Credit notes — returns from customers with a GSTIN"], head.map((h) => h.replace("Invoice", "Note")), ...r.gstr1.notes.map(inv), [],
    ["HSN summary"], ["HSN", "GST %", "Qty", "Taxable", "CGST", "SGST", "IGST", "Total tax"],
    ...r.hsn.map((h) => [h.hsn, `${h.gstBp / 100}`, `${h.qty}`, rupees(h.taxable), rupees(h.cgst), rupees(h.sgst), rupees(h.igst), rupees(h.cgst + h.sgst + h.igst)]),
  ]);
}
export const msHsnCsv = (r: MsReport) => toCsv([["HSN", "GST %", "Qty", "Taxable", "CGST", "SGST", "IGST", "Total tax"],
  ...r.hsn.map((h) => [h.hsn, h.gstBp / 100, h.qty, rupees(h.taxable), rupees(h.cgst), rupees(h.sgst), rupees(h.igst), rupees(h.cgst + h.sgst + h.igst)])]);
export const msItemsCsv = (r: MsReport, withProfit: boolean) => toCsv([["Item", "Qty sold", "Amount", ...(withProfit ? ["Profit"] : [])],
  ...r.items.map((i) => [i.name, i.qty, rupees(i.amount), ...(withProfit ? [rupees(i.profit)] : [])])]);
/** Profit and loss of the period for the CA: sale without tax − cost of the goods sold = profit on goods; − expenses, head by
 *  head = net profit. (Goods with no cost typed count as full profit, as everywhere in these reports.) */
export function msPnlCsv(r: MsReport, expenses: { total: number; byCat: Record<string, number> }, catName: (k: string) => string): string {
  const amt = (p: number) => Math.round(p) / 100;   // a number, so a loss is not written as text
  const heads = Object.entries(expenses.byCat).sort((a, b) => b[1] - a[1]);
  return toCsv([["Profit and loss", `${r.range.from} to ${r.range.to}`], [], ["Income", ""], ["Sale (without tax, after returns)", amt(r.taxable)], ["Cost of goods sold", amt(r.taxable - r.profit)],
    ["Profit on goods", amt(r.profit)], [], ["Expenses", ""], ...heads.map(([k, v]) => [catName(k), amt(v)]), ["Total expenses", amt(expenses.total)], [],
    ["Net profit", amt(r.profit - expenses.total)], [], ["For information", ""], ["GST collected (not income)", amt(r.gst)], ["Money received in the period", amt(r.moneyTotal)], ["Udhaar given in the period", amt(r.udhaarGiven)]]);
}
/** Sale customer by customer (by mobile; without one, by name): who bought how much in the period, and what they still owe on it. */
export type MsCustomerRow = { name: string; phone: string; bills: number; total: number; balance: number };
export function msCustomers(r: MsReport): MsCustomerRow[] {
  const by = new Map<string, MsCustomerRow>();
  for (const x of r.rows) {
    const phone = (x.phone || "").replace(/\D/g, "").slice(-10), k = phone || x.name.trim().toLowerCase() || "-";
    const c = by.get(k) ?? { name: "", phone, bills: 0, total: 0, balance: 0 };
    if (!c.name && x.name) c.name = x.name;
    c.total += x.total; if (x.kind === "sale") { c.bills += 1; c.balance += x.balance; }
    by.set(k, c);
  }
  return [...by.values()].sort((a, b) => b.total - a.total);
}
export const msCustomersCsv = (r: MsReport) => toCsv([["Customer", "Mobile", "Bills", "Sale (after returns)", "Still to come"], ...msCustomers(r).map((c) => [c.name || "No name", c.phone, c.bills, rupees(c.total), rupees(c.balance)])]);
/** Money of the period mode by mode, counted the way `dayClose` counts one day: what came in on bills (and advances), what was
 *  given back on returns, and what is left. The "left" column adds up to Money in. EMI / other and empty modes show only when used. */
export type MsModeRow = { mode: Payment["mode"]; in: number; back: number; net: number };
export const MS_MODES: Payment["mode"][] = ["cash", "upi", "card", "bank", "cheque", "other"];
export function msModes(r: MsReport): MsModeRow[] {
  const back: Record<string, number> = {};
  for (const c of r.cash) if (c.kind === "refund") back[c.mode] = (back[c.mode] ?? 0) + c.paise;
  return MS_MODES.map((mode) => { const net = r.money[mode] ?? 0, b = back[mode] ?? 0; return { mode, in: net + b, back: b, net }; })
    .filter((x) => x.mode === "cash" || x.mode === "upi" || x.in !== 0 || x.back !== 0);
}
const MODE_NAME: Record<Payment["mode"], string> = { cash: "Cash", upi: "UPI", card: "Card", bank: "Bank", cheque: "Cheque", other: "EMI / other" };
export function msModesCsv(r: MsReport): string {
  const m = msModes(r), sum = (k: "in" | "back" | "net") => m.reduce((a, x) => a + x[k], 0);
  return toCsv([[`Money by payment mode ${r.range.from} to ${r.range.to}`], ["Mode", "Money in", "Given back on returns", "Left"],
    ...m.map((x) => [MODE_NAME[x.mode], rupees(x.in), rupees(x.back), rupees(x.net)]), ["Total", rupees(sum("in")), rupees(sum("back")), rupees(sum("net"))]]);
}
export const msDaysCsv = (r: MsReport) => toCsv([["Date", "Sale", "Money in"], ...r.days.map((d) => [d.day, rupees(d.sale), rupees(d.money)])]);

export function msCloseText(r: MsReport, shop: string, dueTotal: number, withProfit: boolean): string {
  const rs = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
  const when = r.range.from === r.range.to ? r.range.from : `${r.range.from} → ${r.range.to}`;
  return [`📱 ${shop} — ${when}`, `Sale: ${rs(r.net)} (${r.bills} bills, ${r.qty} pcs)${r.returns ? ` · returns ${rs(r.returns)}` : ""}`,
    `Money in: ${rs(r.moneyTotal)} — Cash ${rs(r.money.cash)}, UPI ${rs(r.money.upi)}${r.money.card ? `, Card ${rs(r.money.card)}` : ""}${r.money.other ? `, EMI/Other ${rs(r.money.other)}` : ""}`,
    withProfit ? `Profit: ${rs(r.profit)}` : "", r.repair.received || r.repair.delivered ? `Repair: ${r.repair.received} in, ${r.repair.delivered} given back` : "",
    `Udhaar given: ${rs(r.udhaarGiven)} · total udhaar: ${rs(dueTotal)}`].filter(Boolean).join("\n");
}

/* ---------------- Tally ---------------- */
// Two XML files for TallyPrime (Import → Masters, then Import → Transactions), in the shapes of Tally's own samples
// (help.tallysolutions.com/sample-xml). Accounting vouchers only, no stock items. One clearing ledger, "Shubhora Counter Sales",
// takes every bill (debit) and every receipt (credit), so its balance in Tally is the udhaar still to come. Debit = negative
// amount with ISDEEMEDPOSITIVE Yes; credit = positive with No — every voucher adds up to zero (tested).
export const TALLY_LEDGERS: { name: string; parent: string }[] = [
  { name: "Shubhora Counter Sales", parent: "Sundry Debtors" },
  { name: "Sales - Mobile Shop", parent: "Sales Accounts" },
  { name: "Sales Return - Mobile Shop", parent: "Sales Accounts" },
  { name: "Output CGST", parent: "Duties & Taxes" },
  { name: "Output SGST", parent: "Duties & Taxes" },
  { name: "Output IGST", parent: "Duties & Taxes" },
  { name: "Round Off", parent: "Indirect Expenses" },
  { name: "UPI Collection", parent: "Bank Accounts" },
  { name: "Card Collection", parent: "Bank Accounts" },
  { name: "Bank Collection", parent: "Bank Accounts" },
  { name: "EMI Finance Receivable", parent: "Sundry Debtors" },
  { name: "Other Collection", parent: "Sundry Debtors" },
  { name: "Old Phone Exchange", parent: "Purchase Accounts" },
];
const MODE_LEDGER: Record<string, string> = { cash: "Cash", upi: "UPI Collection", card: "Card Collection", bank: "Bank Collection", cheque: "Bank Collection", emi: "EMI Finance Receivable", other: "Other Collection", exchange: "Old Phone Exchange" };
const xml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function msTallyMastersXml(): string {
  return `<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>All Masters</REPORTNAME></REQUESTDESC><REQUESTDATA>\n`
    + TALLY_LEDGERS.map((l) => `<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER Action="Create"><NAME>${xml(l.name)}</NAME><PARENT>${xml(l.parent)}</PARENT></LEDGER></TALLYMESSAGE>`).join("\n")
    + `\n</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>\n`;
}

export type TallyEntry = { ledger: string; /** paise: debit is negative, credit positive */ amount: number };
export type TallyVoucher = { date: string; type: "Sales" | "Credit Note" | "Receipt" | "Payment" | "Journal"; number: string; narration: string; entries: TallyEntry[] };
/** The period as vouchers. Each one balances to zero. */
export function msTallyVouchers(r: MsReport): TallyVoucher[] {
  const out: TallyVoucher[] = [];
  const CTR = "Shubhora Counter Sales";
  const add = (v: TallyVoucher) => { v.entries = v.entries.filter((e) => e.amount !== 0); if (v.entries.length >= 2) out.push(v); };
  for (const x of r.rows) {
    const who = [x.name, x.phone].filter(Boolean).join(" ") || "Counter sale";
    if (x.kind === "sale") add({ date: x.day, type: "Sales", number: x.code, narration: who, entries: [{ ledger: CTR, amount: -x.total }, { ledger: "Sales - Mobile Shop", amount: x.taxable }, { ledger: "Output CGST", amount: x.cgst }, { ledger: "Output SGST", amount: x.sgst }, { ledger: "Output IGST", amount: x.igst }, { ledger: "Round Off", amount: x.round }] });
    // A return row carries negative numbers: turn them round.
    else add({ date: x.day, type: "Credit Note", number: x.code, narration: `Return · ${who}`, entries: [{ ledger: CTR, amount: -x.total }, { ledger: "Sales Return - Mobile Shop", amount: x.taxable }, { ledger: "Output CGST", amount: x.cgst }, { ledger: "Output SGST", amount: x.sgst }, { ledger: "Output IGST", amount: x.igst }, { ledger: "Round Off", amount: x.round }] });
  }
  r.cash.forEach((c, i) => {
    const led = MODE_LEDGER[c.mode] ?? "Other Collection", no = `SH-${c.day.replace(/-/g, "")}-${i + 1}`;
    if (c.kind === "in") add({ date: c.day, type: "Receipt", number: no, narration: `Counter collection (${c.mode})`, entries: [{ ledger: led, amount: -c.paise }, { ledger: CTR, amount: c.paise }] });
    else if (c.kind === "refund") add({ date: c.day, type: "Payment", number: no, narration: `Money given back on returns (${c.mode})`, entries: [{ ledger: CTR, amount: -c.paise }, { ledger: led, amount: c.paise }] });
    else add({ date: c.day, type: "Journal", number: no, narration: "Old phones taken in exchange", entries: [{ ledger: "Old Phone Exchange", amount: -c.paise }, { ledger: CTR, amount: c.paise }] });
  });
  return out;
}
export function msTallyVouchersXml(r: MsReport): string {
  const amt = (p: number) => (p / 100).toFixed(2);
  const body = msTallyVouchers(r).map((v) => `<TALLYMESSAGE><VOUCHER><DATE>${v.date.replace(/-/g, "")}</DATE><VOUCHERTYPENAME>${v.type}</VOUCHERTYPENAME><VOUCHERNUMBER>${xml(v.number)}</VOUCHERNUMBER><NARRATION>${xml(v.narration)}</NARRATION><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW><ISINVOICE>No</ISINVOICE>`
    + v.entries.map((e, i) => `<LEDGERENTRIES.LIST><LEDGERNAME>${xml(e.ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${e.amount < 0 ? "Yes" : "No"}</ISDEEMEDPOSITIVE>${i === 0 ? `<ISPARTYLEDGER>Yes</ISPARTYLEDGER><ISLASTDEEMEDPOSITIVE>${e.amount < 0 ? "Yes" : "No"}</ISLASTDEEMEDPOSITIVE>` : ""}<AMOUNT>${amt(e.amount)}</AMOUNT></LEDGERENTRIES.LIST>`).join("")
    + `</VOUCHER></TALLYMESSAGE>`).join("\n");
  return `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Import</TALLYREQUEST><TYPE>Data</TYPE><ID>Vouchers</ID></HEADER><BODY><DESC></DESC><DATA>\n${body}\n</DATA></BODY></ENVELOPE>\n`;
}
