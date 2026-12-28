// The bank page (/poster/mobile/books/bank) as it is drawn: every line with its proposal in words, what a settled line is, and the bank
// against the books. Pure; the proposals are lib/books-bank.ts, the names lib/books-words.ts. Tested in books-bank-server.test.mjs.
import { accOf, balancesOn, balOf, COUNTER, type BankData, type BookAccount, type Books, type Entry, type Facts, type Say, type Src, type VoucherRow } from "@/lib/books";
import { addDays, type LoanData } from "@/lib/books-assets";
import { bankKey, byLine, ideasFor, isOpen, loanSplit, moneyFor, reconcile, ruleWords, saidIn, takenBy, wordsGuess, type BankLine, type ChequeIn, type Ctx, type Idea, type Link, type Money, type Owing, type Recon, type Rule } from "@/lib/books-bank";
import type { Hole } from "@/lib/books-bank-read";
import { entryTitle } from "@/lib/books-words";

/** A line, with who settled it and from which file it is. */
export type KeptLine = BankLine & { file: string | null; by: string; at: string | null };
export type BankTop = { id: string; name: string; last: string; open: number; lines: number; /** the last day read in, what the bank printed on it, and the books on that evening */ day: string; bank: number | null; books: number };
export function banksOf(b: Books, accounts: BookAccount[], lines: KeptLine[]): BankTop[] {
  return accounts.filter((a) => a.kind === "bank" && (a.active || lines.some((l) => l.account === a.id && isOpen(l)))).map((a) => {
    const own = lines.filter((l) => l.account === a.id).sort(byLine), last = own.at(-1), r = last ? reconcile(b, a.id, own, last.day) : null;
    return { id: a.id, name: a.name, last: String((a.data as Partial<BankData>).last ?? ""), open: own.filter(isOpen).length, lines: own.length, day: last?.day ?? "", bank: r?.bank ?? null, books: r?.books ?? balOf(balancesOn(b, addDays(b.today, 1)), bankKey(a.id)) };
  });
}

/* ---------------- what the proposals need to know ---------------- */

export function owingOf(b: Books, f: Pick<Facts, "bills" | "purchases">): { customers: Owing[]; suppliers: Owing[] } {
  const make = <T,>(rows: T[], one: (r: T) => { party: string; name: string; phone: string; id: string; no: string; left: number } | null) => {
    const m = new Map<string, Owing>(); for (const r of rows) { const x = one(r); if (!x || x.left <= 0 || x.party === COUNTER) continue; const o = m.get(x.party) ?? { party: x.party, name: x.name, phone: x.phone, total: 0, bills: [] }; o.total += x.left; o.name ||= x.name; o.phone ||= x.phone; o.bills.push({ id: x.id, no: x.no, left: x.left }); m.set(x.party, o); } return [...m.values()];
  };
  return {
    customers: make(f.bills, (r) => (r.kind === "sale" && r.status === "open" ? { party: b.keyOf.c({ name: r.customer_name, phone: r.customer_phone, gstin: r.customer_gstin }), name: r.customer_name, phone: r.customer_phone, id: r.id, no: r.code, left: r.balance_paise } : null)),
    suppliers: make(f.purchases, (p) => ({ party: b.keyOf.s({ name: p.supplier_name, phone: p.supplier_phone, gstin: p.supplier_gstin }), name: p.supplier_name, phone: p.supplier_phone, id: p.id, no: p.bill_no, left: p.total_paise - p.paid_paise })),
  };
}
export function ctxOf(b: Books, f: Pick<Facts, "bills" | "purchases">, accounts: BookAccount[], lines: BankLine[], account: string, rules: Rule[], cheques: ChequeIn[], locked = ""): Ctx {
  return { locked, money: moneyFor(b, account, takenBy(lines)), rules, cheques, ...owingOf(b, f), loans: accounts.filter((a) => a.kind === "loan" && a.active).map((a) => { const l = a.data as unknown as LoanData; return { key: `loan:${a.id}`, name: `${a.name} ${l.lender ?? ""}`, emi: l.auto ? 0 : l.emi }; }), ok: (acc) => { const a = b.accs.get(acc); return !!a && !a.off; } };
}
/** What is left of a loan on the evening before `day`, as plus. */
export const loanLeft = (b: Books, key: string, day: string) => Math.max(0, -balOf(balancesOn(b, day), key));
/** Interest on a loan that is written in this month (YYYY-MM) already. An entry that is nothing but interest names the loan as its `party`. */
const interestHad = (vouchers: VoucherRow[], key: string, month: string) => vouchers.reduce((a, v) => a + (!v.cancelled && v.day.startsWith(month) && v.lines.some((l) => l.acc === key || l.party === key) ? v.lines.reduce((x, l) => x + (l.acc === "interest" ? l.p : 0), 0) : 0), 0);
/** Payments to loans, one after the other: what the ones before paid off, and the interest of a month they took, counts for the next. */
export function loanCuts(b: Books, vouchers: VoucherRow[], accounts: BookAccount[]) {
  const paid = new Map<string, number>(), had = new Map<string, number>(), at = (acc: string, day: string) => `${acc} ${day.slice(0, 7)}`;
  return {
    of(acc: string, day: string, paise: number): { interest: number; principal: number } | null {
      const loan = accounts.find((a) => a.kind === "loan" && `loan:${a.id}` === acc), k = at(acc, day); if (!loan) return null;
      if (!had.has(k)) had.set(k, interestHad(vouchers, acc, day.slice(0, 7))); return loanSplit(loan.data as unknown as LoanData, loanLeft(b, acc, day) - (paid.get(acc) ?? 0), paise, had.get(k));
    },
    keep(acc: string, day: string, cut: { interest: number; principal: number }) { const k = at(acc, day); paid.set(acc, (paid.get(acc) ?? 0) + cut.principal); had.set(k, (had.get(k) ?? 0) + cut.interest); },
  };
}

/* ---------------- words ---------------- */

export type MoneyView = { id: string; day: string; p: number; title: Say; who: string; src: Src; how: Money["how"] };
export type IdeaView =
  | { k: "same"; ids: string[]; gap: number; sure: boolean; rows: MoneyView[] }
  | { k: "cheque"; id: string; sure: boolean; no: string; name: string; day: string }
  | { k: "pair"; id: string; sure: boolean; day: string; text: string }
  | (Extract<Idea, { k: "new" }> & { /** part of an EMI that is interest */ interest?: number });
export type OpenView = { id: string; day: string; paise: number; text: string; ref: string; lost?: true; /** a choice by hand is remembered for lines like this */ mem: boolean; /** its month is locked: nothing new can be written from it */ held?: true; idea: IdeaView | null };
export type DoneView = { id: string; day: string; paise: number; text: string; ref: string; state: "done" | "skip"; is: MoneyView[]; pair?: string; by: string; at: string };

const nameOf = (b: Books) => (acc: string): Say => { const a = accOf(b, acc); return { en: a.en, hi: a.hi }; };
const entriesOf = (b: Books) => { let m: Map<string, Entry> | null = null; return (id: string) => (m ??= new Map(b.entries.map((e) => [e.id, e]))).get(id); };
export function moneyView(b: Books, get: (id: string) => Entry | undefined, m: Pick<Money, "id" | "p"> & Partial<Money>): MoneyView {
  const e = get(m.id); return { id: m.id, day: e?.day ?? m.day ?? "", p: m.p, title: e ? entryTitle(e, nameOf(b)) : { en: "Entry", hi: "Entry" }, who: e?.who ?? "", src: e?.src ?? "hand", how: m.how ?? "here" };
}
export type OpenList = { total: number; /** how many are clear, by what they are */ sure: { same: number; new: number; pair: number; cheque: number }; ask: number; rows: OpenView[] };
export type Show = "all" | "sure" | "ask";
export function openView(b: Books, all: KeptLine[], account: string, c: Ctx, accounts: BookAccount[], vouchers: VoucherRow[], show: Show, most: number): OpenList {
  const lines = all.filter((l) => l.account === account && isOpen(l)).sort(byLine), ideas = ideasFor(lines, c), get = entriesOf(b), by = new Map(c.money.map((m) => [m.id, m])), line = new Map(all.map((l) => [l.id, l])), chq = new Map(c.cheques.map((q) => [q.id, q]));
  const sure = { same: 0, new: 0, pair: 0, cheque: 0 }; for (const l of lines) { const i = ideas.get(l.id); if (i?.sure) sure[i.k]++; } const n = sure.same + sure.new + sure.pair + sure.cheque;
  const interest = new Map<string, number>(), cuts = loanCuts(b, vouchers, accounts);
  for (const l of lines) { const i = ideas.get(l.id), cut = l.paise < 0 && i?.k === "new" ? cuts.of(i.acc, l.day, -l.paise) : null; if (cut && i?.k === "new") { interest.set(l.id, cut.interest); cuts.keep(i.acc, l.day, cut); } }
  const view = (l: KeptLine): IdeaView | null => {
    const i = ideas.get(l.id); if (!i) return null;
    if (i.k === "same") return { ...i, rows: i.ids.slice(0, 30).map((id) => moneyView(b, get, by.get(id) ?? { id, p: 0 })) };
    if (i.k === "cheque") { const q = chq.get(i.id); return { ...i, no: q?.no ?? "", name: q?.name ?? "", day: q?.day ?? "" }; }
    if (i.k === "pair") { const o = line.get(i.id); return { ...i, day: o?.day ?? "", text: o?.text ?? "" }; }
    return interest.has(l.id) ? { ...i, interest: interest.get(l.id) } : i;
  };
  const pick = lines.filter((l) => show === "all" || !!ideas.get(l.id)?.sure === (show === "sure"));
  return { total: lines.length, sure, ask: lines.length - n, rows: pick.slice(0, most).map((l) => ({ id: l.id, day: l.day, paise: l.paise, text: l.text, ref: l.ref, ...(l.lost ? { lost: true as const } : {}), ...(c.locked && l.day <= c.locked ? { held: true as const } : {}), mem: !!ruleWords(saidIn(l.text, l.ref)), idea: view(l) })) };
}
/** Settled lines, the last ones first. */
export function doneView(b: Books, all: KeptLine[], account: string, most: number): { total: number; rows: DoneView[] } {
  const rows = all.filter((l) => l.account === account && !isOpen(l)).sort((x, y) => byLine(y, x)), get = entriesOf(b), line = new Map(all.map((l) => [l.id, l]));
  return { total: rows.length, rows: rows.slice(0, most).map((l) => ({ id: l.id, day: l.day, paise: l.paise, text: l.text, ref: l.ref, state: l.state === "skip" ? "skip" : "done", is: l.money.slice(0, 30).map((m) => moneyView(b, get, m)), ...(l.data.pair ? { pair: line.get(l.data.pair)?.day ?? "" } : {}), by: l.by, at: l.at ?? "" })) };
}

/* ---------------- the bank and the books ---------------- */

export type ReconView = Omit<Recon, "waiting" | "missing" | "left"> & { waiting: MoneyView[]; waitingSum: { in: number; out: number; n: number }; missing: { n: number; paise: number }; left: { n: number; paise: number; rows: { id: string; day: string; paise: number; text: string }[] }; /** the opening balance may be set from here: nothing of this bank stands in the books before the first line */ canSet: boolean };
export function reconView(b: Books, all: KeptLine[], account: string, day: string): ReconView | null {
  const r = reconcile(b, account, all, day); if (!r) return null; const get = entriesOf(b), line = new Map(all.map((l) => [l.id, l])), sum = (ids: string[]) => ids.reduce((a, id) => a + (line.get(id)?.paise ?? 0), 0), key = bankKey(account);
  return {
    ...r, waiting: r.waiting.slice(0, 300).map((m) => moneyView(b, get, m)), waitingSum: { in: r.waiting.reduce((a, m) => a + Math.max(0, m.p), 0), out: r.waiting.reduce((a, m) => a + Math.min(0, m.p), 0), n: r.waiting.length },
    missing: { n: r.missing.length, paise: sum(r.missing) }, left: { n: r.left.length, paise: sum(r.left), rows: r.left.slice(0, 100).map((id) => line.get(id) as KeptLine).map((l) => ({ id: l.id, day: l.day, paise: l.paise, text: l.text })) },
    canSet: !b.entries.some((e) => e.day < r.first && e.lines.some((l) => l.acc === key)),
  };
}

/* ---------------- reading a statement in ---------------- */

/** What the owner sees of a file before saying yes. `other`: the file names another account than the one chosen. */
export type Look = { from: string; to: string; lines: number; fresh: number; same: number; before: number; open: number | null; close: number | null; /** the printed balances were checked line by line */ checked: boolean; holes: Hole[]; odd: number; other: string; /** day and month stood the wrong way round (lib/books-bank-read.ts) */ turned?: "fixed" | "maybe"; rows: { day: string; text: string; paise: number }[] };
/** A statement that was read in. */
export type FileView = { id: string; account: string; name: string; from_day: string; to_day: string; open_paise: number | null; close_paise: number | null; lines: number; added: number; created_by_name: string; created_at: string };

/* ---------------- a list of clear lines, ready to be written ---------------- */

export type Make = { acc: string; party: string; name: string; phone: string; note: string; bill: string };
export type Do = { line: string; /** entries it is */ same?: string[]; /** the account for a difference, or "more": the rest comes in another line */ rest?: string; cheque?: string; /** not for the books; with `pair` the line that takes it back */ skip?: boolean; pair?: string; make?: Make; /** the next line of this kind is proposed the same way */ remember?: boolean };
export const doOf = (line: string, i: Idea): Do => (i.k === "same" ? { line, same: i.ids } : i.k === "cheque" ? { line, cheque: i.id } : i.k === "pair" ? { line, skip: true, pair: i.id } : { line, make: { acc: i.acc, party: i.party, name: i.name, phone: i.phone, note: "", bill: i.bill?.id ?? "" } });
/** Is the bank's own wording enough, so that nothing has to be remembered? */
export const plainWords = (l: Pick<BankLine, "text" | "ref" | "paise">, acc: string) => { const g = wordsGuess(l.text, l.paise, saidIn(l.text, l.ref)); return !!g?.sure && g.acc === acc; };
export type { Link };
