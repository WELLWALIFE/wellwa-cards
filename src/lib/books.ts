// The books of the business, the pure part (owner, 28 Dec 2026: "क्या हमारा software CA वाला काम भी कर सकता है?"; docs/ca-books.md).
// Double entry is worked out when it is read, from the papers that are already there: bills, returns, their payments, purchases, goods
// sent back, expenses, receipts, repair jobs, salary slips. So a changed or cancelled bill always agrees, and nothing is typed twice.
// Stored (migration 0144) is only what the app cannot know: opening balances, bank accounts, loans, machines, partners, entries by hand.
//
// Money in paise. A line is plus for debit and minus for credit, so every entry and every trial balance adds up to zero.
// The same figures as elsewhere: a bill by billTotals, the GST by the rules of lib/gst.ts (salesOf, creditOf). Tested in books.test.mjs.
// The app prepares; the owner's CA checks, corrects, locks and signs. Nothing here is ever "audited" or "filed".
import { salaryNet, type BizRecord } from "@/lib/biz";
import { addMonthsTo, addDays, emisOf, fyEnd, fyOf, fyStart, isDay, wearYears, type AssetData, type LoanData } from "@/lib/books-assets";
import { billTotalOf, cleanGstin, cleanPurchaseGst, gstSums, okGstin, taxOf, type BookRow, type Heads } from "@/lib/gst";
import { istDate } from "@/lib/jewellery-reports";
import { billInputOf, billTotals, type BillLine, type BillRow, type ExpenseRow, type PurchaseLine } from "@/lib/mobile";
import type { JobRow } from "@/lib/mobile-repair";
import { advanceLeft, type PaperRow } from "@/lib/papers";
import { countDay, goodsAt, type Locks } from "@/lib/books-locks";
import type { TdsRow } from "@/lib/books-tds";
import { putTds } from "@/lib/books-tds-book";
import { acc, COUNTER, FIXED, GROUPS, headOf, isFirm, isMoneyAcc, isOwn, isPl, nameKey, PARTY_ACCS, sideOf, type Acc, type BookAccount, type Entity, type Entry, type EntryKind, type GroupKey, type Line, type PartnerData, type PartySide, type VoucherKind, type VoucherLine, type Warn } from "@/lib/books-accounts";
export * from "@/lib/books-accounts";

/* ---------------- people and firms ---------------- */

export type Party = { key: string; side: PartySide; name: string; phone: string; gstin: string };
type Ids = { name?: string | null; phone?: string | null; gstin?: string | null };
const ten = (v: unknown) => { const d = String(v ?? "").replace(/\D/g, "").slice(-10); return d.length === 10 ? d : ""; };
/** The PAN inside a GSTIN: one firm keeps it in every state. */
export const panOf = (gstin: string) => (okGstin(gstin) ? gstin.slice(2, 12) : "");

export type PartyBook = { keyOf: (x: Ids) => string; /** a key kept some time ago, as it is today */ now: (key: string) => string; all: Map<string, Party> };
/** One supplier or customer is one page, however the bill was written: a customer by the mobile, a supplier by the PAN in the GSTIN, then
 *  by mobile, then by name. `seen` in the order of time: the last name written is the one shown. */
export function partyBook(side: PartySide, seen: Ids[], known: { key: string; name?: string; phone?: string; gstin?: string }[] = []): PartyBook {
  type S = Map<string, Set<string>>;
  const phonePan: S = new Map(), namePan: S = new Map(), namePhone: S = new Map(), panPhone: S = new Map();
  const put = (m: S, k: string, v: string) => { if (!k || !v) return; const s = m.get(k); if (s) s.add(v); else m.set(k, new Set([v])); };
  const ids = (x: Ids) => ({ name: nameKey(x.name), phone: ten(x.phone), pan: panOf(cleanGstin(x.gstin)) });
  const old = known.map((k) => ({ name: k.name || (k.key.startsWith("n:") ? k.key.slice(2) : ""), phone: k.phone || (k.key.startsWith("t:") ? k.key.slice(2) : ""), gstin: k.gstin ?? "", key: k.key }));
  for (const x of [...old, ...seen]) { const i = ids(x); put(phonePan, i.phone, i.pan); put(namePan, i.name, i.pan); put(namePhone, i.name, i.phone); put(panPhone, i.pan, i.phone); }
  const only = (s: Set<string> | undefined) => (s?.size === 1 ? [...s][0] : "");
  const key = (i: { name: string; phone: string; pan: string }): string => {
    if (side === "e") return i.name ? `n:${i.name}` : i.phone ? `t:${i.phone}` : COUNTER;
    if (side === "c") { const phone = i.phone || only(panPhone.get(i.pan)); return phone ? `t:${phone}` : i.pan ? `p:${i.pan}` : i.name ? `n:${i.name}` : COUNTER; }
    const pan = i.pan || only(phonePan.get(i.phone)) || only(namePan.get(i.name)); if (pan) return `p:${pan}`;
    const phone = i.phone || only(namePhone.get(i.name)); return phone ? `t:${phone}` : i.name ? `n:${i.name}` : COUNTER;
  };
  const now = (k: string) => (k.startsWith("n:") ? key({ name: nameKey(k.slice(2)), phone: "", pan: "" }) : k.startsWith("t:") ? key({ name: "", phone: ten(k.slice(2)), pan: "" }) : k.startsWith("p:") ? key({ name: "", phone: "", pan: k.slice(2) }) : COUNTER);
  const all = new Map<string, Party>();
  const note = (k: string, x: Ids) => {
    const p = all.get(k) ?? { key: k, side, name: "", phone: "", gstin: "" }, name = String(x.name ?? "").replace(/\s+/g, " ").trim(), gstin = cleanGstin(x.gstin);
    if (name) p.name = name; if (ten(x.phone)) p.phone = ten(x.phone); if (okGstin(gstin)) p.gstin = gstin; all.set(k, p);
  };
  for (const x of old) note(now(x.key), x);
  for (const x of seen) note(key(ids(x)), x);
  const c = all.get(COUNTER); if (c && side === "c") { c.name = ""; c.phone = ""; }
  return { keyOf: (x) => key(ids(x)), now, all };
}

/* ---------------- entries ---------------- */

export const entrySum = (e: Pick<Entry, "lines">) => e.lines.reduce((a, l) => a + l.p, 0);

/** An entry made by hand, by the CA, or from a line of the bank statement (table ms_book_vouchers). */
export type VoucherRow = { id: string; kind: VoucherKind; code: string; day: string; lines: VoucherLine[]; who: string; about: string; ref: string; ca: boolean; cancelled: boolean; created_at: string; created_by_name: string; src: string };
const V_KIND: Record<VoucherKind, EntryKind> = { receipt: "Receipt", payment: "Payment", contra: "Contra", journal: "Journal" };

export type PurchaseRow = { id: string; supplier_name: string; supplier_phone: string; supplier_gstin: string; bill_no: string; bill_date: string | null; created_at: string; total_paise: number; paid_paise: number; notes: string; gst: unknown; lines: PurchaseLine[] };
type Bill = Pick<BillRow, "id" | "kind" | "status" | "code" | "customer_name" | "customer_phone" | "customer_gstin" | "customer_state" | "lines" | "payments" | "discount_paise" | "balance_paise" | "gst_on" | "created_at" | "ref_bill_id">;
type Paper = Pick<PaperRow, "id" | "kind" | "status" | "code" | "party_name" | "party_phone" | "party_gstin" | "lines" | "total_paise" | "meta" | "purchase_id" | "expense_id" | "bill_id" | "created_at">;
type Job = Pick<JobRow, "id" | "code" | "status" | "customer_name" | "customer_phone" | "payments" | "bill_id" | "created_at">;
type Slip = Pick<BizRecord, "id" | "title" | "person" | "phone" | "day" | "status" | "data" | "created_at">;

export type BookSetup = {
  /** the first day of the books */ begin: string; entity: Entity;
  /** the bank account that UPI, card, bank and cheque money goes to ("" = the main one) */ modes: Partial<Record<"upi" | "card" | "bank" | "cheque", string>>; main: string;
  /** a supplier was paid and nobody wrote how */ unknown: "cash" | "bank";
  /** what these three were in locked months: a new bank account is for the days after them (the earliest first) */ past?: Past[];
};
export type Past = Pick<BookSetup, "modes" | "main" | "unknown"> & { /** the last day it holds for */ to: string };
export const newSetup = (today: string): BookSetup => ({ begin: fyStart(fyOf(today)), entity: "prop", modes: {}, main: "", unknown: "cash" });
export type OpenLine = { acc: string; party?: string; name?: string; p: number };
export type Facts = {
  setup: BookSetup; stateCode: string; today: string;
  bills: Bill[]; purchases: PurchaseRow[]; papers: Paper[]; expenses: ExpenseRow[]; jobs: Job[]; slips: Slip[];
  /** id → kind of an item: a "service" is not a sale of goods */ items: { id: string; kind: string }[];
  accounts: BookAccount[]; vouchers: VoucherRow[]; opening: OpenLine[];
  /** where a payment really went, when that is not what its mode says: payment id → account (from the bank match, or put right by hand);
   *  and "head:<expense id>" → the account an expense belongs to */ moved: Record<string, string>;
  /** credit of last month typed on the GST page for the first month of the books */ gstOpening?: Heads | null;
  /** people already known by a key (dues from before the app, tax details) */ known?: { side: PartySide; key: string; name: string; phone?: string; gstin?: string }[];
  /** value of the goods at the end of a day (lib/books-stock.ts, or the figure the owner confirmed) */ stockAt?: (day: string) => number;
  /** the locked months: a paper written after its month was locked counts on the day it was written (lib/books-locks.ts) */ locks?: Locks;
  /** tax kept back from others (lib/books-tds.ts), without what was cancelled */ tds?: TdsRow[];
};
export type Books = {
  setup: BookSetup; today: string; entries: Entry[]; /** on the morning of `begin`; adds up to zero */ opening: Line[]; /** papers of before the first day: what people owed from them is in `opening` */ before: Entry[];
  accs: Map<string, Acc>; parties: Record<PartySide, Map<string, Party>>; /** the person a paper belongs to, as the books found it from all papers together */ keyOf: Record<PartySide, PartyBook["keyOf"]>; /** a key kept some time ago, as it is today */ now: Record<PartySide, PartyBook["now"]>; /** TDS rows whose payment is not there any more: they count nowhere */ lost: string[]; partners: { key: string; share: number }[]; stockAt: (day: string) => number;
};

const FIXED_BY = new Map(FIXED.map((a) => [a.key, a]));
const EXCHANGE = /^Old phone taken in exchange/;
/** The app's own words for a payment made with one tap on the purchase screen: whole rupees, the day, no mode. */
const TAPPED = /Paid ₹([\d,]+) on (\d{4}-\d{2}-\d{2})/g;
const L = (accKey: string, p: number, party?: string): Line => ({ acc: accKey, ...(party ? { party } : {}), p });
const live = (lines: Line[]) => lines.filter((l) => l.p !== 0);
const heads = (pre: "in" | "out" | "rcm", h: Heads, sign: number): Line[] => [L(`${pre}_igst`, sign * h.igst), L(`${pre}_cgst`, sign * h.cgst), L(`${pre}_sgst`, sign * h.sgst)];

const EN = "january february march april may june july august september october november december".split(" "), HI = "जनवरी फरवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर".split(" ");
/** A word is a month when it is its name or the beginning of it (three signs or more); written wrongly ("Decmber") only with a year right after it. */
const monthOf = (word: string, y?: string) => 1 + Math.max(EN.findIndex((n) => (word.length > 2 && n.startsWith(word)) || (!!y && n.length > 4 && word.slice(0, 3) === n.slice(0, 3) && word.at(-1) === n.at(-1))), HI.findIndex((n) => n === word || (word.length > 2 && n.startsWith(word))));
/** The month a salary slip is for: "December 2026", "Dec", "दिसंबर 2026", "12/2026", "2026-12". A name that only begins like a month
 *  ("Mayank Nov 2026", "मानव") is none, and a month with its year goes before one without. Else the month it was made in. */
export function slipMonth(title: string, made: string): string {
  const t = title.toLowerCase().normalize("NFC").replace(/\u093c/g, "").replace(/म्ब/g, "ंब").replace(/क्त/g, "क्ट"), words = [...t.matchAll(/([\p{L}\p{M}]+)[\s.,'’-]*(20\d{2})?/gu)].map(([, word, y]) => ({ y, m: monthOf(word, y) })).filter((x) => x.m);
  const said = words.find((x) => x.y) ?? words[0], num = said ? null : /(?:^|\D)(0?[1-9]|1[0-2])\s*[/-]\s*(20\d{2})/.exec(t), back = said || num ? null : /(20\d{2})\s*[/-]\s*(0?[1-9]|1[0-2])(?!\d)/.exec(t);
  const m = said?.m ?? Number(num?.[1] ?? back?.[2] ?? 0), y = said?.y ?? num?.[2] ?? back?.[1] ?? /(20\d{2})/.exec(t)?.[1];
  if (!m) return made.slice(0, 7);
  const year = y ? Number(y) : Number(made.slice(0, 4)) - (m > Number(made.slice(5, 7)) ? 1 : 0);
  return `${year}-${String(m).padStart(2, "0")}`;
}
export const monthEnd = (month: string) => addDays(addMonthsTo(`${month}-01`, 1), -1);
export const purchaseDay = (x: Pick<PurchaseRow, "bill_date" | "created_at">) => x.bill_date || istDate(x.created_at);

/** The purchases and debit notes as the GST page reads them (lib/gst-server.ts, booksOf). */
export function gstRowsOf(purchases: PurchaseRow[], papers: Paper[]): BookRow[] {
  const none = { kind: "none" as const, inter: false, with: true, rcm: false, rows: [] }, by = new Map(purchases.map((x) => [x.id, x]));
  return [
    ...purchases.map((x): BookRow => ({ id: x.id, kind: "purchase", code: "", name: x.supplier_name, gstin: cleanGstin(x.supplier_gstin), no: x.bill_no, day: purchaseDay(x), total: x.total_paise, gst: cleanPurchaseGst(x.gst) ?? (EXCHANGE.test(x.notes) ? none : null) })),
    ...papers.filter((x) => x.kind === "debit" && x.status !== "cancelled").map((x): BookRow => {
      const src = x.purchase_id ? by.get(x.purchase_id) : undefined;
      return { id: x.id, kind: "debit", code: x.code, name: x.party_name, gstin: cleanGstin(x.party_gstin) || cleanGstin(src?.supplier_gstin), no: "", day: istDate(x.created_at), total: x.total_paise, gst: cleanPurchaseGst(x.meta.gst) ?? (src && cleanPurchaseGst(src.gst)?.kind === "none" ? none : null) };
    }),
  ];
}
/** A supplier's bill (or goods sent back, sign -1) in accounts: what it cost, and the GST that comes back as credit. The same rules as
 *  creditOf: no credit without the supplier's GSTIN, none on a line the law blocks; reverse charge is owed to the government. */
export function buyLines(b: BookRow, party: string): { lines: Line[]; warn: Warn[]; /** creditable tax inside the total */ credit: number } {
  const g = b.gst, back = b.kind === "debit", s = back ? -1 : 1, main = back ? "purchases_ret" : "purchases", total = back ? billTotalOf(b.total, g) : b.total, warn: Warn[] = [];
  const owed = L("suppliers", -s * total, party);
  if (!g) warn.push("nogst");
  if (!g || g.kind === "none") return { lines: live([L(main, s * total), owed]), warn, credit: 0 };
  const sum = gstSums(g), tax = taxOf(sum), blocked = taxOf(sum.blocked), free: Heads = { igst: sum.igst - sum.blocked.igst, cgst: sum.cgst - sum.blocked.cgst, sgst: sum.sgst - sum.blocked.sgst };
  if (Math.abs(total - (sum.taxable + (g.rcm ? 0 : tax))) > 500) warn.push("total");
  if (g.rcm) return { lines: live([L(main, s * total), ...heads("in", free, s), L("gst_blocked", s * blocked), ...heads("rcm", sum, -s), owed]), warn, credit: 0 };
  if (!okGstin(b.gstin)) { if (tax) warn.push("nogstin"); return { lines: live([L(main, s * (total - tax)), L("gst_nogstin", s * tax), owed]), warn, credit: 0 }; }
  return { lines: live([L(main, s * (total - tax)), ...heads("in", free, s), L("gst_blocked", s * blocked), owed]), warn, credit: taxOf(free) };
}

/** What was paid on a purchase, in parts. The purchase keeps one running total; the day and the way of a part are known only from its
 *  voucher, or (the day) from the line the app writes when "Pay" is tapped. What is left was paid with the purchase itself. */
export function paidParts(x: Pick<PurchaseRow, "id" | "paid_paise" | "notes" | "bill_date" | "created_at">, vouchers: number, adjusted: number): { id: string; day: string; paise: number }[] {
  let rest = Math.max(0, x.paid_paise - vouchers - adjusted); const out: { id: string; day: string; paise: number }[] = [], seen = new Map<string, number>();
  for (const m of x.notes.matchAll(TAPPED)) {
    const paise = Math.min(rest, Number(m[1].replace(/,/g, "")) * 100); if (paise <= 0) continue;
    const k = `${m[2]}:${m[1]}`, n = (seen.get(k) ?? 0) + 1; seen.set(k, n); rest -= paise;
    out.push({ id: `purchase:${x.id}:${k}${n > 1 ? `:${n}` : ""}`, day: m[2], paise });
  }
  // The app wrote whole rupees: a few paise left over belong to the last of them.
  if (rest > 0 && out.length && rest <= 50 * out.length) { out[out.length - 1].paise += rest; rest = 0; }
  if (rest > 0) out.unshift({ id: `purchase:${x.id}:first`, day: purchaseDay(x), paise: rest });
  return out;
}

const order: Record<EntryKind, number> = { Purchase: 1, Sales: 2, "Debit Note": 3, "Credit Note": 4, Receipt: 5, Contra: 6, Payment: 7, Journal: 8 };
export const byDay = (a: Entry, b: Entry) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.at < b.at ? -1 : a.at > b.at ? 1 : order[a.kind] - order[b.kind] || (a.id < b.id ? -1 : 1));

export function buildBooks(f: Facts): Books {
  const { setup: s, today } = f, out: Entry[] = [];
  /* accounts */
  const accs = new Map<string, Acc>(FIXED.map((a) => [a.key, a]));
  const G: Record<BookAccount["kind"], GroupKey> = { bank: "bank", loan: "loans", asset: "fixed", partner: "capital", ledger: "expenses" };
  for (const a of f.accounts) accs.set(`${a.kind}:${a.id}`, acc(`${a.kind}:${a.id}`, a.kind === "ledger" && typeof a.data.g === "string" && a.data.g in GROUPS ? (a.data.g as GroupKey) : G[a.kind], a.name, a.name, a.active));
  const waysOn = (day: string): Omit<Past, "to"> => s.past?.find((p) => day <= p.to) ?? s, mainOf = (w: Omit<Past, "to">) => (accs.has(`bank:${w.main}`) ? `bank:${w.main}` : "bank:main"), mainOn = (day: string) => mainOf(waysOn(day));
  if ([s, ...(s.past ?? [])].some((w) => mainOf(w) === "bank:main")) accs.set("bank:main", acc("bank:main", "bank", "Bank", "Bank"));
  const modeAcc = (mode: string, day: string) => { if (mode === "cash") return "cash"; if (mode === "other") return "other_money"; const b = waysOn(day).modes[mode as "upi"]; return b && accs.has(`bank:${b}`) ? `bank:${b}` : mainOn(day); };
  const money = (id: string, day: string, mode: string, ref = "") => { const m = f.moved[id]; return m && accs.has(m) ? m : /^EMI\b/.test(ref) ? "emi" : /^Razorpay /.test(ref) ? "online" : modeAcc(mode, day); };
  /* people */
  const known = (side: PartySide) => [...(f.known ?? []).filter((k) => k.side === side), ...[...f.opening, ...f.vouchers.flatMap((v) => v.lines as OpenLine[])].filter((l) => l.party && sideOf(l.acc) === side).map((l) => ({ key: l.party as string, name: l.name ?? "" }))];
  const time = <T extends { created_at: string }>(xs: T[]) => [...xs].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  const buyers = partyBook("c", time([...f.papers.filter((p) => p.kind === "receipt").map((p) => ({ name: p.party_name, phone: p.party_phone, gstin: p.party_gstin, created_at: p.created_at })), ...f.jobs.map((j) => ({ name: j.customer_name, phone: j.customer_phone, gstin: "", created_at: j.created_at })), ...f.bills.map((b) => ({ name: b.customer_name, phone: b.customer_phone, gstin: b.customer_gstin, created_at: b.created_at }))]), known("c"));
  const sellers = partyBook("s", time([...f.papers.filter((p) => p.kind === "debit").map((p) => ({ name: p.party_name, phone: p.party_phone, gstin: p.party_gstin, created_at: p.created_at })), ...f.purchases.map((p) => ({ name: p.supplier_name, phone: p.supplier_phone, gstin: p.supplier_gstin, created_at: p.created_at }))]), [...known("s"), ...f.accounts.flatMap((a) => (a.kind === "asset" && a.data.from === "suppliers" && a.data.vendor ? [{ key: `n:${nameKey(a.data.vendor)}`, name: String(a.data.vendor) }] : []))]);
  const workers = partyBook("e", time(f.slips).map((x) => ({ name: x.person, phone: x.phone })), known("e"));
  const book: Record<PartySide, PartyBook> = { c: buyers, s: sellers, e: workers };
  // One way of writing the moment: the papers' own times end in "+00:00", those inside a bill's payments in "Z".
  const on = (day: string, written: string | undefined): Pick<Entry, "day" | "late"> => { const d = countDay(day, written, f.locks); return d === day ? { day } : { day: d, late: day }; };
  const add = (e: Entry) => { e.lines = live(e.lines); if (!e.lines.length) return; const t = Date.parse(e.at); if (!Number.isNaN(t)) e.at = new Date(t).toISOString(); out.push(e); };

  /* bills, returns and the money on them */
  const service = new Set(f.items.filter((i) => i.kind === "service").map((i) => i.id)), jobOf = new Map(f.jobs.filter((j) => j.bill_id).map((j) => [j.bill_id as string, j]));
  // A receipt from before the books counts only with what is left of it; its used part is then a plain payment on the bill.
  const receipts = new Map(f.papers.filter((p) => p.kind === "receipt" && p.meta.advance && p.status !== "cancelled" && istDate(p.created_at) >= s.begin).map((p) => [p.code, p]));
  for (const b of f.bills) {
    if (b.status === "cancelled" || (b.kind !== "sale" && b.kind !== "return")) continue;
    const day = istDate(b.created_at), back = b.kind === "return", sign = back ? -1 : 1, party = buyers.keyOf({ name: b.customer_name, phone: b.customer_phone, gstin: b.customer_gstin }), href = `/poster/mobile/bill/${b.id}`;
    // A return from before the books is already a payment line ("Return …") on its bill.
    if (back && day < s.begin) continue;
    const t = billTotals(billInputOf(b), { gstOn: b.gst_on, stateCode: f.stateCode }), job = jobOf.get(b.id);
    const isWork = (l: BillLine) => (l.itemId ? service.has(l.itemId) : !!job); let work = 0;
    (b.lines ?? []).forEach((l, i) => { if (isWork(l)) work += t.lines[i].taxable; });
    add({ id: `bill:${b.id}`, day, at: b.created_at, kind: back ? "Credit Note" : "Sales", src: back ? "return" : "bill", no: b.code, who: b.customer_name, note: "", href,
      lines: [L("customers", sign * t.total, party), L(back ? "sales_ret" : "sales", -sign * (t.taxable - (back ? 0 : work))), L("services", back ? 0 : -work), ...heads("out", t, -sign), L("round_off", -sign * t.roundOff)] });
    const kept = new Map<number, number>();   // of the advance on the repair job: its place there → what the bill took of it
    (b.payments ?? []).forEach((p, i) => {
      if (!(p.paise > 0)) return;
      const d = p.at ? istDate(p.at) : day, ref = p.ref || "", base = { at: p.at || b.created_at, no: b.code, who: b.customer_name, href, day: d };
      if (back) { const id = `bill:${b.id}:${i}`; add({ ...base, id, kind: "Payment", src: "refund", note: ref, mode: p.mode, lines: [L("customers", p.paise, party), L(money(id, d, p.mode, ref), -p.paise)] }); return; }
      if (/^Return /.test(ref)) { if (d < s.begin) add({ ...base, id: `bill:${b.id}:${i}`, kind: "Journal", src: "return", note: ref, lines: [L("sales_ret", p.paise), L("customers", -p.paise, party)] }); return; }
      if (/^Exchange /.test(ref)) { add({ ...base, id: `bill:${b.id}:${i}`, kind: "Journal", src: "exchange", note: ref, lines: [L("exchange", p.paise), L("customers", -p.paise, party)] }); return; }
      if (/^Points /.test(ref)) { add({ ...base, id: `bill:${b.id}:${i}`, kind: "Journal", src: "points", note: ref, lines: [L("discount", p.paise), L("customers", -p.paise, party)] }); return; }
      if (/^TDS /.test(ref)) { add({ ...base, id: `bill:${b.id}:${i}`, kind: "Journal", src: "tdsgot", note: ref, lines: [L("tds_rec", p.paise), L("customers", -p.paise, party)] }); return; }
      const rc = /^Advance (.+)$/.exec(ref)?.[1], paper = rc ? receipts.get(rc) : undefined;
      if (paper?.meta.uses?.some((u) => u.bill === b.id)) return;   // the receipt itself carries this money, whole and on its own day
      // Money taken on a repair job keeps the job's number after the bill is made, so a bank match stays where it was.
      const k = job ? (job.payments ?? []).findIndex((q) => q.at === p.at && q.mode === p.mode && q.paise >= p.paise) : -1, id = job && k >= 0 ? `job:${job.id}:${k}` : `bill:${b.id}:${i}`;
      if (job && k >= 0) { kept.set(k, p.paise); return; }
      add({ ...base, id, kind: "Receipt", src: "paid", note: ref, mode: p.mode, lines: [L(money(id, d, p.mode, ref), p.paise), L("customers", -p.paise, party)] });
    });
    // The advance on the job came in whole on its own day; what the bill did not need was given back with the bill.
    if (job && kept.size) {
      let back = 0;
      (job.payments ?? []).forEach((p, k) => { if (!(p.paise > 0)) return; const id = `job:${job.id}:${k}`, at = p.at || b.created_at, d = istDate(at); back += p.paise - (kept.get(k) ?? 0); add({ id, day: d, at, no: b.code, who: b.customer_name, href, kind: "Receipt", src: "paid", note: p.ref || "", mode: p.mode, lines: [L(money(id, d, p.mode, p.ref || ""), p.paise), L("customers", -p.paise, party)] }); });
      if (back > 0) { const id = `job:${job.id}:back`; add({ id, day, at: b.created_at, no: b.code, who: b.customer_name, href, kind: "Payment", src: "refund", note: "", mode: "cash", lines: [L("customers", back, party), L(money(id, day, "cash"), -back)] }); }
    }
  }
  /* repair jobs not billed yet: the advance in the drawer */
  for (const j of f.jobs) {
    if (j.bill_id) continue;
    const party = buyers.keyOf({ name: j.customer_name, phone: j.customer_phone });
    // Less than nothing = given back after the month it came in was locked (the job's route writes it so).
    (j.payments ?? []).forEach((p, i) => { if (p.paise) { const id = `job:${j.id}:${i}`, at = p.at || j.created_at, d = istDate(at); add({ id, day: d, at, ...(p.paise > 0 ? { kind: "Receipt", src: "job" } : { kind: "Payment", src: "refund" }), no: j.code, who: j.customer_name, note: p.ref || "", href: `/poster/mobile/repair/${j.id}`, mode: p.mode, lines: [L(money(id, d, p.mode, p.ref || ""), p.paise), L("customers", -p.paise, party)] }); } });
  }
  /* purchases, goods sent back, and what was paid on them */
  const billed = new Set(f.bills.filter((b) => b.kind === "sale" && b.status !== "cancelled").map((b) => b.code));
  const rows = new Map(gstRowsOf(f.purchases, f.papers).map((r) => [r.id, r])), slipsPaid = new Set(f.slips.filter((x) => x.status === "paid" && typeof x.data?.expenseId === "string" && salaryNet(x.data as Record<string, string | number>) > 0).map((x) => String(x.data.expenseId)));
  const vouchers = f.papers.filter((p) => p.kind === "voucher" && p.status !== "cancelled"), voucherOf = new Map(vouchers.filter((p) => p.expense_id).map((p) => [p.expense_id as string, p]));
  const sums = new Map<string, { v: number; a: number }>();
  for (const p of f.papers) if (p.purchase_id && p.status !== "cancelled" && (p.kind === "voucher" || p.kind === "debit")) { const x = sums.get(p.purchase_id) ?? { v: 0, a: 0 }; if (p.kind === "voucher") x.v += p.total_paise; else x.a += Math.max(0, p.meta.adjusted ?? 0); sums.set(p.purchase_id, x); }
  // The tax taken off a supplier's bill is a part of what is written there as paid, but no money went to the supplier for it.
  for (const r of f.tds ?? []) if (r.how === "due" && r.data.adj && r.entry.startsWith("purchase:")) { const id = r.entry.slice(9), x = sums.get(id) ?? { v: 0, a: 0 }; x.a += r.data.adj; sums.set(id, x); }
  const sellerOf = new Map<string, string>();
  for (const x of f.purchases) {
    const r = rows.get(x.id) as BookRow, party = sellers.keyOf({ name: x.supplier_name, phone: x.supplier_phone, gstin: x.supplier_gstin }), href = `/poster/mobile/purchase?open=${x.id}`, old = EXCHANGE.test(x.notes), { lines, warn } = buyLines(r, party), its = on(r.day, x.created_at);
    sellerOf.set(x.id, party);
    add({ id: `purchase:${x.id}`, ...its, at: x.created_at, kind: "Purchase", src: "purchase", no: x.bill_no, who: x.supplier_name, note: old ? x.notes : "", href, lines, ...(warn.length ? { warn } : {}) });
    // An old phone in exchange is paid by the bill it was taken on. When that bill is cancelled, its value is owed to the customer until money is given or the phone goes back.
    if (old) { if (x.paid_paise > 0 && (r.day < s.begin || billed.has(x.bill_no))) add({ id: `purchase:${x.id}:first`, ...its, at: x.created_at, kind: "Journal", src: "exchange", no: x.bill_no, who: x.supplier_name, note: x.notes, href, lines: [L("suppliers", x.paid_paise, party), L("exchange", -x.paid_paise)] }); continue; }
    const paid = sums.get(x.id) ?? { v: 0, a: 0 };
    for (const p of paidParts(x, paid.v, paid.a)) { const to = f.moved[p.id], when = p.day === r.day ? its : { day: p.day }; add({ id: p.id, ...when, at: p.day === r.day ? x.created_at : `${p.day}T06:30:00.000Z`, kind: "Payment", src: "supplier", no: x.bill_no, who: x.supplier_name, note: "", href, ...(to && accs.has(to) ? {} : { warn: ["mode"] as Warn[] }), lines: [L("suppliers", p.paise, party), L(to && accs.has(to) ? to : waysOn(when.day).unknown === "bank" ? mainOn(when.day) : "cash", -p.paise)] }); }
  }
  for (const p of f.papers) {
    if (p.status === "cancelled") continue;
    const day = istDate(p.created_at), base = { id: `paper:${p.id}`, day, at: p.created_at, no: p.code, who: p.party_name, href: `/poster/mobile/papers/${p.id}` };
    if (p.kind === "receipt" && p.meta.advance) {
      const paise = day >= s.begin ? p.total_paise : advanceLeft(p);
      if (paise > 0) add({ ...base, kind: "Receipt", src: "advance", note: p.meta.ref || p.meta.about || "", mode: p.meta.mode ?? "cash", lines: [L(money(base.id, day, p.meta.mode ?? "cash", p.meta.ref ?? ""), paise), L("customers", -paise, buyers.keyOf({ name: p.party_name, phone: p.party_phone, gstin: p.party_gstin }))] });
    } else if (p.kind === "voucher" && p.purchase_id) {
      add({ ...base, kind: "Payment", src: "supplier", note: p.meta.ref || p.meta.about || "", mode: p.meta.mode ?? "cash", lines: [L("suppliers", p.total_paise, sellerOf.get(p.purchase_id) ?? sellers.keyOf({ name: p.party_name, phone: p.party_phone, gstin: p.party_gstin })), L(money(base.id, day, p.meta.mode ?? "cash"), -p.total_paise)] });
    } else if (p.kind === "debit") {
      const r = rows.get(p.id) as BookRow, { lines, warn } = buyLines(r, (p.purchase_id && sellerOf.get(p.purchase_id)) || sellers.keyOf({ name: p.party_name, phone: p.party_phone, gstin: r.gstin }));
      add({ ...base, kind: "Debit Note", src: "debit", note: p.meta.about ?? "", lines, ...(warn.length ? { warn } : {}) });
    }
  }
  /* salary: the month's work on the last day of the month (or the day it was paid, if that was earlier), the payment on its own day */
  const spent = new Map(f.expenses.map((e) => [e.id, e])), advances = new Map<string, { day: string; p: number }[]>();
  const knows = (l: OpenLine, day: string) => { if (l.acc !== "staff_adv" || !l.party) return; const k = workers.now(l.party), had = advances.get(k); if (had) had.push({ day, p: l.p }); else advances.set(k, [{ day, p: l.p }]); };
  for (const l of f.opening) knows(l, ""); for (const v of f.vouchers) if (!v.cancelled) for (const l of v.lines) knows(l, v.day);
  const slips = time(f.slips).map((x) => {
    const d = x.data as Record<string, string | number>, n = (k: string) => Math.max(0, Number(d[k]) || 0), net = salaryNet(d), all = n("basic") + n("allow") + n("overtime"), pf = Math.min(n("pf"), all), tds = Math.min(n("tds"), Math.max(0, all - n("cut") - pf)), party = workers.keyOf({ name: x.person, phone: x.phone });
    const expense = typeof d.expenseId === "string" ? spent.get(d.expenseId) : undefined, end = monthEnd(slipMonth(x.title, istDate(x.created_at))), paid = x.status === "paid", payDay = isDay(x.day) && x.day <= today ? x.day : expense?.day ?? end, its = on(paid && payDay < end ? payDay : end, x.created_at);
    // Never more than what is left of the salary after the cuts, however big the advance was.
    return { x, d, net, pf, tds, party, expense, paid, payDay, its, asked: Math.min(n("advance"), all - n("cut") - pf - tds - net), seen: [its.day, istDate(x.created_at), paid ? payDay : ""].sort()[2] };
  }).sort((a, b) => (a.its.day < b.its.day ? -1 : a.its.day > b.its.day ? 1 : 0));
  for (const { x, d, net, pf, tds, party, expense, paid, payDay, its, asked, seen } of slips) {
    // An advance counts only if the books knew of it when the slip was written or paid; else the slip's smaller amount is the salary, as in
    // the profit report. In a locked month it stays what it was at the lock, whatever was given or taken back since.
    const had = advances.get(party), kept = its.day <= (f.locks?.to ?? "") ? f.locks?.keep?.[its.day.slice(0, 7)] : undefined;
    const adv = Math.max(0, kept ? kept.adv[x.id] ?? 0 : Math.min(asked, (had ?? []).reduce((a, h) => (h.day <= seen ? a + h.p : a), 0)));
    if (net + pf + tds + adv <= 0) continue;
    if (adv && had) had.push({ day: "", p: -adv });
    const base = { who: x.person, no: x.title, href: "/poster/biz/salary" };
    add({ ...base, id: `slip:${x.id}`, ...its, at: `${its.day}T00:00:00.000Z`, kind: "Journal", src: "salary", note: "", lines: [L("salary", net + pf + adv + tds), L("salary_pay", -net, party), L("pf_pay", -pf), L("staff_adv", -adv, party), L("tds_pay", -tds)] });
    if (paid && net > 0) { const id = expense ? `expense:${expense.id}` : `slip:${x.id}:paid`, amount = expense?.amount_paise ?? net, mode = String(d.mode || expense?.mode || "cash"), when = on(payDay, expense?.created_at ?? x.created_at); add({ ...base, id, ...when, at: `${when.day}T06:30:00.000Z`, kind: "Payment", src: "salarypaid", note: "", mode, lines: [L("salary_pay", amount, party), L(money(id, when.day, mode), -amount)] }); }
  }
  /* expenses: on the head it was written on, or the finer one chosen in the books (Insurance, Bank charges, the owner's own …) */
  const head = (e: ExpenseRow) => { const h = f.moved[`head:${e.id}`]; return h && accs.has(h) && !isMoneyAcc(h) && !sideOf(h) ? h : headOf(e.category); };
  for (const e of f.expenses) {
    if (slipsPaid.has(e.id) || !(e.amount_paise > 0)) continue;
    const id = `expense:${e.id}`, v = voucherOf.get(e.id), mode = v?.meta.mode ?? e.mode, its = on(e.day, e.created_at);
    add({ id, ...its, at: e.created_at, kind: "Payment", src: "expense", no: v?.code ?? "", who: v?.party_name ?? "", note: e.note, href: v ? `/poster/mobile/papers/${v.id}` : `/poster/mobile/expenses?month=${e.day.slice(0, 7)}`, mode, lines: [L(head(e), e.amount_paise), L(money(id, its.day, mode), -e.amount_paise)] });
  }
  /* entries by hand, by the CA, from the bank */
  for (const v of f.vouchers) {
    if (v.cancelled) continue;
    const lines = v.lines.map((l) => { const side = sideOf(l.acc); return { acc: accs.has(l.acc) ? l.acc : "suspense", ...(side && l.party ? { party: book[side].now(l.party) } : side ? { party: COUNTER } : {}), p: l.p }; });
    add({ id: `voucher:${v.id}`, day: v.day, at: v.created_at, kind: V_KIND[v.kind], src: "hand", no: v.code, who: v.who, note: v.about ? [v.about, v.ref].filter(Boolean).join(" · ") : v.ref && `Ref. ${v.ref}`, href: `/poster/mobile/books/entry?id=${v.id}`, lines, ...(v.ca ? { ca: true } : {}) });
  }
  /* machines and loans */
  const fixed = (key: string | undefined, other: string) => (key && accs.has(key) ? key : other);
  for (const a of f.accounts) {
    const key = `${a.kind}:${a.id}`, href = "/poster/mobile/books/setup", base = { no: "", who: a.name, note: "", href };
    if (a.kind === "loan") {
      const x = a.data as unknown as LoanData; if (!isDay(x.day)) continue;
      const fresh = x.day >= s.begin;
      if (fresh && x.principal > 0) add({ ...base, id: `loan:${a.id}`, day: x.day, at: `${x.day}T00:00:01.000Z`, kind: "Receipt", src: "loan", lines: [L(fixed(x.into, mainOn(x.day)), x.principal), L(key, -x.principal)] });
    }
    if (a.kind === "asset") {
      const x = a.data as unknown as AssetData; if (!isDay(x.bought)) continue;
      const fresh = x.bought >= s.begin;
      const tax = x.gst ? taxOf(x.gst) : 0, from = fixed(x.from, isOwn(s.entity) ? "capital" : "suspense");
      if (fresh) add({ ...base, id: `asset:${a.id}`, day: x.bought, at: `${x.bought}T00:00:01.000Z`, kind: isMoneyAcc(from) ? "Payment" : "Journal", src: "asset", note: x.vendor ?? "", lines: [L(key, x.cost), ...(x.gst ? heads("in", x.gst, 1) : []), L(from, -x.cost - tax, from === "suppliers" ? sellers.keyOf({ name: x.vendor }) : undefined)] });
      for (const w of wearYears(x, fresh ? null : Math.max(0, a.opening ?? 0), s.begin, fyOf(today))) {
        const day = x.sold && w.out + w.wear > 0 && fyOf(x.sold) === w.year ? x.sold : fyEnd(w.year);
        add({ ...base, id: `asset:${a.id}:${w.year}`, day, at: `${day}T18:00:00.000Z`, kind: "Journal", src: "wear", lines: [L("wear", w.wear), L(key, -w.wear)] });
        if (x.sold && fyOf(x.sold) === w.year) add({ ...base, id: `asset:${a.id}:sold`, day: x.sold, at: `${x.sold}T18:00:01.000Z`, kind: "Journal", src: "sold", lines: [L(fixed(x.into, "cash"), x.got ?? 0), L(key, -w.out), L("asset_gain", -w.gain)] });
      }
    }
  }
  // The EMIs the bank takes by itself, last: what else went on or off the loan (a part paid early, all of it, more drawn, a machine bought
  // with it) changes the interest and how many are still to come.
  for (const a of f.accounts) {
    const x = a.data as unknown as LoanData, key = `loan:${a.id}`; if (a.kind !== "loan" || !x.auto || !isDay(x.day)) continue;
    const other = out.flatMap((e) => (e.id === key || e.day < s.begin ? [] : e.lines.filter((l) => l.acc === key).map((l) => ({ day: e.day, paise: -l.p }))));
    for (const m of emisOf(x, x.day >= s.begin ? x.principal : Math.abs(a.opening ?? 0), s.begin, today, other)) { const id = `${key}:${m.n}`; add({ id, day: m.day, at: `${m.day}T00:00:02.000Z`, kind: "Payment", src: "emi", no: "", who: a.name, note: `EMI ${m.n}`, href: "/poster/mobile/books/setup", lines: [L(key, m.principal), L("interest", m.interest), L(f.moved[id] && accs.has(f.moved[id]) ? f.moved[id] : fixed(x.from, mainOn(m.day)), -m.paise)] }); }
  }

  /* tax kept back: on the payment it belongs to, or an entry of its own */
  const kept = putTds(out, f.tds ?? [], { s: sellers.now, c: buyers.now }); for (const e of kept.add) add(e);

  /* the first morning: what was typed, and the customers', suppliers' and staff dues the app knows from papers before that day */
  const open = new Map<string, number>(), key2 = (a: string, p = "") => `${a}\n${p}`, put = (a: string, p: number, party = "") => { if (p) open.set(key2(a, party), (open.get(key2(a, party)) ?? 0) + p); };
  const CARRY = new Set<string>(PARTY_ACCS);
  for (const e of out) if (e.day < s.begin) for (const l of e.lines) if (CARRY.has(l.acc)) put(l.acc, l.p, l.party);
  for (const o of f.opening) { const side = sideOf(o.acc); if (accs.has(o.acc)) put(o.acc, o.p, side ? (o.party ? book[side].now(o.party) : COUNTER) : ""); }
  for (const a of f.accounts) {
    const day = a.kind === "loan" ? String(a.data.day ?? "") : a.kind === "asset" ? String(a.data.bought ?? "") : "";
    if (a.opening && !(day && day >= s.begin)) put(`${a.kind}:${a.id}`, a.opening);
  }
  if (f.gstOpening && !f.opening.some((o) => /^(in|out|rcm)_|^gst_paid$/.test(o.acc))) { put("in_igst", f.gstOpening.igst); put("in_cgst", f.gstOpening.cgst); put("in_sgst", f.gstOpening.sgst); }
  const stockAt = goodsAt(f.stockAt ?? (() => 0), f.locks);
  if (!f.opening.some((o) => o.acc === "stock")) put("stock", stockAt(addDays(s.begin, -1)));
  let left = 0; for (const p of open.values()) left += p;
  // One owner: the capital is what is left over. A firm or a company has it in its papers, so a difference is shown as one.
  put(isOwn(s.entity) ? "capital" : "open_diff", -left);
  const opening = [...open].filter(([, p]) => p !== 0).map(([k, p]) => { const [a, party] = k.split("\n"); return L(a, p, party || undefined); });
  const partners = f.accounts.filter((a) => a.kind === "partner").map((a) => ({ key: `partner:${a.id}`, share: Math.max(0, Number((a.data as unknown as PartnerData).share) || 0) }));
  return { setup: s, today, entries: out.filter((e) => e.day >= s.begin).sort(byDay), opening, before: out.filter((e) => e.day < s.begin).sort(byDay), accs, parties: { c: buyers.all, s: sellers.all, e: workers.all }, keyOf: { c: buyers.keyOf, s: sellers.keyOf, e: workers.keyOf }, now: { c: buyers.now, s: sellers.now, e: workers.now }, lost: kept.lost, partners, stockAt };
}

/** The financial year of a day, as far as the books go back. */
export const fyRangeOf = (b: Pick<Books, "setup">, day: string) => { const y = fyOf(day), from = fyStart(y); return { from: from < b.setup.begin ? b.setup.begin : from, to: fyEnd(y) }; };

/* ---------------- balances ---------------- */

/** account → person ("" = none) → paise, plus = debit */
export type Bal = Map<string, Map<string, number>>;
export function putLine(b: Bal, l: Line, sign = 1): void { let m = b.get(l.acc); if (!m) { m = new Map(); b.set(l.acc, m); } const k = l.party ?? ""; m.set(k, (m.get(k) ?? 0) + sign * l.p); }
export const balOf = (b: Bal, key: string, party?: string): number => { const m = b.get(key); if (!m) return 0; if (party !== undefined) return m.get(party) ?? 0; let t = 0; for (const v of m.values()) t += v; return t; };
export const balSum = (b: Bal): number => { let t = 0; for (const m of b.values()) for (const v of m.values()) t += v; return t; };
export const accOf = (b: Books, key: string): Acc => b.accs.get(key) ?? FIXED_BY.get(key) ?? acc(key, "suspense", key, key);

/** Whole paise by weight; the last one takes what is left, so the parts always add up. */
export function shareOut(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, w) => a + w, 0); let left = total;
  return weights.map((w, i) => { if (i === weights.length - 1) return left; const x = sum ? Math.round((total * w) / sum) : 0; left -= x; return x; });
}
/** Where the year's profit goes when the year is over: the owner's capital, the partners by their share, the company's reserves. */
export function profitLines(b: Books, profit: number): Line[] {
  if (!profit) return [];
  if (isOwn(b.setup.entity)) return [L("capital", -profit)];
  const ps = b.partners.filter((p) => p.share > 0);
  if (isFirm(b.setup.entity) && ps.length) { const parts = shareOut(profit, ps.map((p) => p.share)); return live(ps.map((p, i) => L(p.key, -parts[i]))); }
  return [L("reserves", -profit)];
}
/** Income less expenses in a balance (plus = profit). */
export function profitIn(books: Books, b: Bal): number { let t = 0; for (const [k, m] of b) if (isPl(accOf(books, k).g)) for (const v of m.values()) t -= v; return t; }

/** The balances on the morning of `day`. Income and expense accounts start again at every 1 April: the year's profit has moved to the
 *  capital, the goods stand at their value of that evening, and what the owner took out is taken off the capital. */
export function balancesOn(b: Books, day: string): Bal {
  const out: Bal = new Map(); for (const l of b.opening) putLine(out, l);
  let i = 0; const upTo = (d: string) => { for (; i < b.entries.length && b.entries[i].day < d; i++) for (const l of b.entries[i].lines) putLine(out, l); };
  for (let y = fyOf(b.setup.begin); fyEnd(y) < day; y++) { upTo(fyStart(y + 1)); closeYear(b, out, y); }
  upTo(day);
  return out;
}
/** The entry that brings the goods in the books to their value on a day. */
export function stockLines(b: Books, bal: Bal, day: string): Line[] { const d = b.stockAt(day) - balOf(bal, "stock"); return d ? [L("stock", d), L("stock_change", -d)] : []; }
function closeYear(b: Books, bal: Bal, y: number): void {
  for (const l of stockLines(b, bal, fyEnd(y))) putLine(bal, l);
  const profit = profitIn(b, bal);
  for (const k of [...bal.keys()]) if (isPl(accOf(b, k).g)) bal.delete(k);
  for (const l of profitLines(b, profit)) putLine(bal, l);
  const out = balOf(bal, "drawings"); if (out && isOwn(b.setup.entity)) { bal.delete("drawings"); putLine(bal, L("capital", out)); }
}

export type TrialRow = { acc: string; party: string; open: number; dr: number; cr: number; close: number };
/** Trial balance of a period inside one financial year: how each account stood, what came on each side, how it stands. */
export function trialOf(b: Books, from: string, to: string): TrialRow[] {
  const rows = new Map<string, TrialRow>(), row = (a: string, p: string) => { const k = `${a}\n${p}`; let r = rows.get(k); if (!r) { r = { acc: a, party: p, open: 0, dr: 0, cr: 0, close: 0 }; rows.set(k, r); } return r; };
  for (const [a, m] of balancesOn(b, from)) for (const [p, v] of m) if (v) row(a, p).open += v;
  for (const e of between(b, from, to)) for (const l of e.lines) { const r = row(l.acc, l.party ?? ""); if (l.p > 0) r.dr += l.p; else r.cr -= l.p; }
  const out = [...rows.values()]; for (const r of out) r.close = r.open + r.dr - r.cr;
  const at = new Map(FIXED.map((x, i) => [x.key, i])), g = Object.keys(GROUPS);
  return out.sort((x, y) => { const a = accOf(b, x.acc), c = accOf(b, y.acc); return g.indexOf(a.g) - g.indexOf(c.g) || (at.get(x.acc) ?? 999) - (at.get(y.acc) ?? 999) || a.en.localeCompare(c.en) || x.party.localeCompare(y.party); });
}
/** The same with one line for each account. */
export function trialByAcc(rows: TrialRow[]): TrialRow[] {
  const m = new Map<string, TrialRow>();
  for (const r of rows) { const x = m.get(r.acc); if (x) { x.open += r.open; x.dr += r.dr; x.cr += r.cr; x.close += r.close; } else m.set(r.acc, { ...r, party: "" }); }
  return [...m.values()].filter((r) => r.open || r.dr || r.cr || r.close);
}
export const between = (b: Books, from: string, to: string) => b.entries.filter((e) => e.day >= from && e.day <= to);

export type LedgerLine = { e: Entry; p: number; bal: number; /** the other side of the entry */ with: string[] };
/** One account (or one person in it): how it stood, each entry with the running balance, how it stands. */
export function ledgerOf(b: Books, key: string, party: string | null, from: string, to: string): { open: number; rows: LedgerLine[]; dr: number; cr: number; close: number } {
  const open = balOf(balancesOn(b, from), key, party ?? undefined), rows: LedgerLine[] = []; let bal = open, dr = 0, cr = 0;
  for (const e of between(b, from, to)) {
    let p = 0, hit = false; for (const l of e.lines) if (l.acc === key && (party === null || (l.party ?? "") === party)) { p += l.p; hit = true; }
    if (!hit) continue;
    bal += p; if (p > 0) dr += p; else cr -= p;
    rows.push({ e, p, bal, with: [...new Set(e.lines.filter((l) => l.acc !== key && Math.sign(l.p) !== Math.sign(p)).map((l) => l.acc))] });
  }
  return { open, rows, dr, cr, close: bal };
}
/** Everything one customer, supplier or worker owes or is owed today. */
export function duesOf(b: Books, key: "customers" | "suppliers" | "salary_pay" | "staff_adv", day: string): { party: Party; paise: number }[] {
  const m = balancesOn(b, addDays(day, 1)).get(key), side = sideOf(key) as PartySide; if (!m) return [];
  return [...m].filter(([, v]) => v !== 0).map(([k, paise]) => ({ party: b.parties[side].get(k) ?? { key: k, side, name: "", phone: "", gstin: "" }, paise })).sort((x, y) => Math.abs(y.paise) - Math.abs(x.paise));
}
/** The name on a page: a person, or "Counter sale" for bills without a name. */
export const partyName = (b: Books, accKey: string, party: string, hi: boolean): string => {
  const side = sideOf(accKey); if (!side || !party) return "";
  const p = b.parties[side].get(party); return p?.name || (p?.phone ? p.phone : party === COUNTER ? (side === "c" ? (hi ? "Counter की बिक्री" : "Counter sale") : hi ? "बिना नाम" : "No name") : party.slice(2));
};
