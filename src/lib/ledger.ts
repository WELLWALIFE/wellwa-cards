// A customer's account ("khaata"), the pure part: every bill made for one mobile number and every payment taken on them, oldest
// first, with the running balance — what a shop prints or sends when a customer asks "mera hisaab kya hai?" (owner, 23 Dec 2026:
// the Odoo items we only half had — Accounting). A return that was set against a bill is already a payment on that bill
// ("Return …"), so return bills themselves are not added again. Money in paise. Tested in ledger.test.mjs.
import type { BillRow } from "@/lib/mobile";

export type LedgerRow = { at: string; day: string; code: string; what: "bill" | "paid"; note: string; debit: number; credit: number; balance: number };
export type Ledger = { rows: LedgerRow[]; billed: number; paid: number; balance: number };
type B = Pick<BillRow, "kind" | "status" | "code" | "total_paise" | "payments" | "created_at">;
const istDay = (iso: string) => { const t = Date.parse(iso); return Number.isNaN(t) ? "" : new Date(t + 330 * 60_000).toISOString().slice(0, 10); };

/** `advances`: money taken before any bill, not yet put on one. */
export function ledgerOf(bills: B[], advances: { code: string; at: string; paise: number; mode: string }[] = []): Ledger {
  const rows: LedgerRow[] = [];
  for (const a of advances) if (a.paise > 0) rows.push({ at: a.at, day: istDay(a.at), code: a.code, what: "paid", note: `${a.mode.toUpperCase()} · Advance`, debit: 0, credit: a.paise, balance: 0 });
  for (const b of bills) {
    if (b.kind !== "sale" || b.status === "cancelled") continue;
    rows.push({ at: b.created_at, day: istDay(b.created_at), code: b.code, what: "bill", note: "", debit: Math.max(0, b.total_paise || 0), credit: 0, balance: 0 });
    for (const p of b.payments ?? []) {
      if (!(p.paise > 0)) continue;
      const at = p.at && !Number.isNaN(Date.parse(p.at)) ? p.at : b.created_at;
      rows.push({ at, day: istDay(at), code: b.code, what: "paid", note: [String(p.mode || "").toUpperCase(), p.ref || ""].filter(Boolean).join(" · "), debit: 0, credit: p.paise, balance: 0 });
    }
  }
  // Oldest first; on the same moment the bill comes before its payment.
  rows.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.what === b.what ? 0 : a.what === "bill" ? -1 : 1));
  let bal = 0, billed = 0, paid = 0;
  for (const r of rows) { bal += r.debit - r.credit; r.balance = bal; billed += r.debit; paid += r.credit; }
  return { rows, billed, paid, balance: bal };
}

const rs = (p: number) => (p / 100).toFixed(2);
const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export function ledgerCsv(l: Ledger, name: string, phone: string): string {
  return [["Account of", name, phone], [], ["Date", "Bill no", "What", "Note", "Bill amount", "Received", "Balance"],
    ...l.rows.map((r) => [r.day, r.code, r.what === "bill" ? "Bill" : "Received", r.note, r.debit ? rs(r.debit) : "", r.credit ? rs(r.credit) : "", rs(r.balance)]),
    [], ["Total", "", "", "", rs(l.billed), rs(l.paid), rs(l.balance)]].map((row) => row.map((c) => cell(String(c))).join(",")).join("\r\n");
}
/** The short text for WhatsApp. */
export function ledgerText(l: Ledger, name: string, shop: string, hi = true): string {
  const r = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
  const last = l.rows.slice(-8).map((x) => `${x.day.slice(8)}/${x.day.slice(5, 7)} · ${x.code} · ${x.what === "bill" ? (hi ? "बिल" : "bill") : hi ? "जमा" : "received"} ${r(x.debit || x.credit)}`);
  return hi
    ? [`🙏 ${name || "ग्राहक"} जी, ${shop} में आपका हिसाब:`, ...last, `कुल बिल ${r(l.billed)} · जमा ${r(l.paid)}`, l.balance > 0 ? `*बाक़ी: ${r(l.balance)}*` : "कुछ बाक़ी नहीं ✅"].join("\n")
    : [`Hello ${name || ""}, your account at ${shop}:`, ...last, `Billed ${r(l.billed)} · received ${r(l.paid)}`, l.balance > 0 ? `*Balance to pay: ${r(l.balance)}*` : "Nothing to pay ✅"].join("\n");
}
