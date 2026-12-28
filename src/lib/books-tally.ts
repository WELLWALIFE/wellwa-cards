// The whole books for TallyPrime (docs/ca-books.md): the accounts with their opening balances, and every entry as a voucher, in the shapes
// of Tally's own samples (help.tallysolutions.com/sample-xml, read 28 Dec 2026) like the older export of the sales in
// lib/mobile-reports.ts, which stays as it is. In Tally a debit is a negative amount. Every customer and supplier is a ledger of its own.
// The goods at the end of the year are no entry in the books: in Tally the value is typed into the ledger "Stock of goods" (the page says
// so). Not tried in a real Tally. Pure. Tested in books-report.test.mjs.
import { accOf, balancesOn, between, GROUPS, isMoneyAcc, sideOf, type BookAccount, type Books, type Entry, type EntryKind } from "@/lib/books";
import { COUNTER } from "@/lib/books-accounts";
import { entryTitle } from "@/lib/books-words";

const xml = (s: string) => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const amt = (p: number) => ((-p || 0) / 100).toFixed(2);
/** What Tally has by itself: a ledger or group with such a name must not be made a second time as something else. */
const TAKEN = ["Profit & Loss A/c", "Primary", ...new Set(Object.values(GROUPS).map((g) => g.tally)), "Bank OD A/c", "Branch / Divisions", "Current Assets", "Misc. Expenses (ASSET)", "Secured Loans", "Unsecured Loans", "Direct Incomes"];

export type TallyLedger = { key: string; name: string; parent: string; /** paise, debit plus */ open: number };
const keyOf = (acc: string, party: string | undefined) => (sideOf(acc) ? `${acc}|${party ?? ""}` : acc);
/** Every account that is used, each with a name of its own: Tally knows a ledger by its name alone, small and capital letters the same. */
export function tallyLedgers(b: Books, accounts: BookAccount[], from: string, to: string): TallyLedger[] {
  const open = balancesOn(b, from), used = new Map<string, { acc: string; party?: string }>(), mark = (acc: string, party?: string) => { const k = keyOf(acc, party); if (!used.has(k)) used.set(k, { acc, ...(sideOf(acc) ? { party: party ?? "" } : {}) }); };
  for (const [k, m] of open) for (const [party, v] of m) if (v) mark(k, party || undefined); for (const e of between(b, from, to)) for (const l of e.lines) mark(l.acc, l.party); mark("stock");
  const seen = new Set(TAKEN.map((t) => t.toLowerCase())), od = new Set(accounts.filter((a) => a.kind === "bank" && a.data.od === true).map((a) => `bank:${a.id}`));
  const order = [...b.accs.keys()], out: TallyLedger[] = [];
  for (const [key, { acc, party }] of [...used].sort((x, y) => order.indexOf(x[1].acc) - order.indexOf(y[1].acc))) {
    const a = accOf(b, acc), side = sideOf(acc), p = side ? b.parties[side].get(party ?? "") : undefined, who = p?.name || p?.phone || (party && party !== COUNTER ? "" : "Counter sale") || "Unknown";
    const base = (side ? (acc === "salary_pay" ? `${who} (salary)` : acc === "staff_adv" ? `${who} (advance)` : who) : acc === "cash" ? "Cash" : a.en).replace(/\s+/g, " ").trim().slice(0, 80);
    const tries = [base, ...(p?.phone && p.name ? [`${base} ${p.phone}`] : []), ...(side ? [`${base} (${side === "c" ? "customer" : side === "s" ? "supplier" : "staff"})`] : [`${base} (Shubhora)`])];
    let name = tries.find((t) => !seen.has(t.toLowerCase())); for (let n = 2; !name; n++) { const t = `${tries[tries.length - 1]} ${n}`; if (!seen.has(t.toLowerCase())) name = t; } seen.add(name.toLowerCase());
    out.push({ key, name, parent: od.has(acc) ? "Bank OD A/c" : GROUPS[a.g].tally, open: open.get(acc)?.get(party ?? "") ?? 0 });
  }
  return out;
}
/** Tally wants cash or bank in a receipt, a payment and a contra, and in no journal: the kind follows from what the entry moves. */
export function tallyType(e: Pick<Entry, "kind" | "lines">): EntryKind {
  if (["Sales", "Purchase", "Credit Note", "Debit Note"].includes(e.kind)) return e.kind;
  const money = e.lines.filter((l) => isMoneyAcc(l.acc)); if (!money.length) return "Journal"; if (money.length === e.lines.length) return "Contra";
  return money.reduce((a, l) => a + l.p, 0) > 0 ? "Receipt" : "Payment";
}
const wrap = (id: string, desc: string, body: string) => `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Import</TALLYREQUEST><TYPE>Data</TYPE><ID>${id}</ID></HEADER><BODY><DESC>${desc}</DESC><DATA>\n${body}\n</DATA></BODY></ENVELOPE>\n`;
export function tallyMasters(ls: TallyLedger[]): string {
  return wrap("All Masters", "<STATICVARIABLES><IMPORTDUPS>@@DUPMODIFY</IMPORTDUPS></STATICVARIABLES>", ls.map((l) => `<TALLYMESSAGE><LEDGER NAME="${xml(l.name)}" Action="Create"><NAME>${xml(l.name)}</NAME><PARENT>${xml(l.parent)}</PARENT><OPENINGBALANCE>${amt(l.open)}</OPENINGBALANCE></LEDGER></TALLYMESSAGE>`).join("\n"));
}
export function tallyVouchers(b: Books, ls: TallyLedger[], from: string, to: string): { xml: string; n: number } {
  const names = new Map(ls.map((l) => [l.key, l.name])), say = (k: string) => { const a = accOf(b, k); return { en: a.en, hi: a.hi }; }, es = between(b, from, to);
  const one = (e: Entry) => {
    const title = entryTitle(e, say).en, text = [title, e.who, e.note !== title ? e.note : ""].filter(Boolean).join(", "), yes = (p: number) => (p > 0 ? "Yes" : "No");
    const lines = [...e.lines].sort((x, y) => Number(!!sideOf(y.acc)) - Number(!!sideOf(x.acc)));
    return `<TALLYMESSAGE><VOUCHER><DATE>${e.day.replace(/-/g, "")}</DATE><VOUCHERTYPENAME>${tallyType(e)}</VOUCHERTYPENAME><VOUCHERNUMBER>${xml(e.no)}</VOUCHERNUMBER><NARRATION>${xml(text)}</NARRATION><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW><ISINVOICE>No</ISINVOICE>${lines.map((l, i) => `<LEDGERENTRIES.LIST><LEDGERNAME>${xml(names.get(keyOf(l.acc, l.party)) ?? "")}</LEDGERNAME><ISDEEMEDPOSITIVE>${yes(l.p)}</ISDEEMEDPOSITIVE>${i === 0 ? `<ISPARTYLEDGER>Yes</ISPARTYLEDGER><ISLASTDEEMEDPOSITIVE>${yes(l.p)}</ISLASTDEEMEDPOSITIVE>` : ""}<AMOUNT>${amt(l.p)}</AMOUNT></LEDGERENTRIES.LIST>`).join("")}</VOUCHER></TALLYMESSAGE>`;
  };
  return { xml: wrap("Vouchers", "", es.map(one).join("\n")), n: es.length };
}
