// The books (lib/books.ts) as the screens need them: today's standing with what is still to be put right, one account, one day, one entry,
// who owes what. Pure; the numbers are the engine's, nothing is added up here a second time. Tested in books-view.test.mjs.
import { accOf, balancesOn, balOf, between, duesOf, fyRangeOf, isMoneyAcc, ledgerOf, MOVABLE, partyName, sideOf, trialByAcc, trialOf, type Books, type Entry, type EntryKind, type Facts, type GroupKey, type PartySide, type Say, type Src, type Warn } from "@/lib/books";
import { addDays, fyOf } from "@/lib/books-assets";
import { profitLoss } from "@/lib/books-statements";
import type { StockBook } from "@/lib/books-stock";
import { entryTitle } from "@/lib/books-words";

export type AccMap = Record<string, Say & { g: GroupKey }>;
/** An entry in a list. */
export type RowView = { id: string; day: string; kind: EntryKind; src: Src; no: string; who: string; note: string; p: number; bal?: number; with: string[]; warn?: Warn[]; ca?: boolean; /** the day on the paper, when its month was locked before it was written */ late?: string };
export type LineView = { acc: string; party: string; name: Say; p: number };
/** At most this many entries on one screen: longer lists are asked for by month. */
export const MOST = 2500;

const accMap = (b: Books, keys: Iterable<string>): AccMap => Object.fromEntries([...new Set(keys)].map((k) => { const a = accOf(b, k); return [k, { en: a.en, hi: a.hi, g: a.g }]; }));
const names = (b: Books, acc: string, party: string | undefined): Say => ({ en: party ? partyName(b, acc, party, false) : "", hi: party ? partyName(b, acc, party, true) : "" });
export const amountOf = (e: Entry) => e.lines.reduce((a, l) => (l.p > 0 ? a + l.p : a), 0);
const rowOf = (e: Entry, p: number, w: string[], bal?: number): RowView => ({ id: e.id, day: e.day, kind: e.kind, src: e.src, no: e.no, who: e.who, note: e.note, p, ...(bal === undefined ? {} : { bal }), with: w, ...(e.warn?.length ? { warn: e.warn } : {}), ...(e.ca ? { ca: true } : {}), ...(e.late ? { late: e.late } : {}) });

/** An entry in a few words, for a list of questions, papers or changes. */
export type About = { title: Say; who: string; day: string; p: number };
export const aboutOf = (b: Books, e: Entry): About => ({ title: entryTitle(e, (k) => accOf(b, k)), who: e.who, day: e.day, p: amountOf(e) });

/* ---------------- how it stands today ---------------- */

export type Fix = { key: Warn | "suspense" | "open_diff" | "minus" | "cashminus" | /** lines of a bank statement still to settle, what is to be done with TDS, and dates of a company (put in by the route) */ "bank" | "tds" | "company"; n: number; paise?: number; /** the first day it is seen */ day?: string };
export type HomeView = {
  year: number; from: string; to: string; money: { acc: string; name: Say; paise: number }[];
  customers: { owe: number; adv: number }; suppliers: { owe: number; adv: number }; staff: { owe: number; adv: number }; stock: number; gst: number;
  sales: number; gross: number; net: number; fix: Fix[];
};
export function homeView(b: Books, gstOn: boolean, st: Pick<StockBook, "on">): HomeView {
  const { from } = fyRangeOf(b, b.today), to = b.today, bal = balancesOn(b, addDays(to, 1)), pl = profitLoss(b, from, to);
  const two = (key: string, plus: 1 | -1) => { let owe = 0, adv = 0; for (const v of (bal.get(key) ?? new Map<string, number>()).values()) if (v * plus > 0) owe += v * plus; else adv -= v * plus; return { owe, adv }; };
  const list = between(b, from, to), fix: Fix[] = [], money = [...b.accs.values()].filter((a) => isMoneyAcc(a.key)).map((a) => ({ acc: a.key, name: { en: a.en, hi: a.hi }, paise: balOf(bal, a.key) }));
  for (const key of ["mode", ...(gstOn ? ["nogst", "nogstin", "total"] : [])] as Warn[]) { const es = list.filter((e) => e.warn?.includes(key)); if (es.length) fix.push({ key, n: es.length, paise: es.reduce((a, e) => a + amountOf(e), 0), day: es[0].day }); }
  const sus = balOf(bal, "suspense"), diff = balOf(bal, "open_diff"); if (sus) fix.push({ key: "suspense", n: 1, paise: sus }); if (diff) fix.push({ key: "open_diff", n: 1, paise: diff });
  // Cash in a drawer cannot be less than nothing: on such a day something that came in is not written.
  let run = balOf(balancesOn(b, from), "cash"), at = "", worst = 0; for (let i = 0; i < list.length; i++) { for (const l of list[i].lines) if (l.acc === "cash") run += l.p; if (run < worst && list[i + 1]?.day !== list[i].day) { if (!at) at = list[i].day; worst = run; } }
  if (at) fix.push({ key: "cashminus", n: 1, paise: worst, day: at });
  const minus = st.on(to).minus; if (minus) fix.push({ key: "minus", n: minus });
  const salary = two("salary_pay", -1), adv = two("staff_adv", 1); let gst = 0; for (const [k, m] of bal) if (accOf(b, k).g === "gst") for (const v of m.values()) gst += v;
  return { year: fyOf(to), from, to, money, customers: two("customers", 1), suppliers: two("suppliers", -1), staff: { owe: salary.owe, adv: adv.owe }, stock: b.stockAt(to), gst: -gst, sales: pl.sales.reduce((a, r) => a + r.p, 0), gross: pl.gross, net: pl.net, fix };
}

/* ---------------- one account ---------------- */

export type LedgerView = { acc: string; party: string; name: Say; who: Say | null; from: string; to: string; open: number; dr: number; cr: number; close: number; rows: RowView[]; more: number; /** the account by person, when nobody is chosen */ people: { party: string; name: Say; phone: string; open: number; close: number }[] | null; accs: AccMap };
export function ledgerView(b: Books, acc: string, party: string | null, from: string, to: string): LedgerView {
  const l = ledgerOf(b, acc, party, from, to), a = accOf(b, acc), side = sideOf(acc);
  const people = side && party === null ? trialOf(b, from, to).filter((r) => r.acc === acc && (r.open || r.close || r.dr || r.cr)).map((r) => ({ party: r.party, name: names(b, acc, r.party), phone: b.parties[side as PartySide].get(r.party)?.phone ?? "", open: r.open, close: r.close })).sort((x, y) => Math.abs(y.close) - Math.abs(x.close)) : null;
  const rows = people ? [] : l.rows.slice(-MOST).map((r) => rowOf(r.e, r.p, r.with, r.bal));
  return { acc, party: party ?? "", name: { en: a.en, hi: a.hi }, who: party === null ? null : names(b, acc, party), from, to, open: l.open, dr: l.dr, cr: l.cr, close: l.close, rows, more: people ? 0 : Math.max(0, l.rows.length - MOST), people, accs: accMap(b, [acc, ...rows.flatMap((r) => r.with)]) };
}

/* ---------------- entries of a period, or those that need a hand ---------------- */

export type DayView = { from: string; to: string; rows: (RowView & { lines: LineView[] })[]; more: number; accs: AccMap };
export function dayView(b: Books, from: string, to: string, only?: (e: Entry) => boolean): DayView {
  const all = between(b, from, to).filter((e) => !only || only(e)), es = all.slice(-MOST);
  return { from, to, rows: es.map((e) => ({ ...rowOf(e, amountOf(e), e.lines.map((l) => l.acc)), lines: lineViews(b, e) })), more: all.length - es.length, accs: accMap(b, es.flatMap((e) => e.lines.map((l) => l.acc))) };
}
const lineViews = (b: Books, e: Entry): LineView[] => e.lines.map((l) => ({ acc: l.acc, party: l.party ?? "", name: names(b, l.acc, l.party), p: l.p }));

/* ---------------- one entry ---------------- */

export type EntryView = RowView & { at: string; mode: string; href: string; lines: LineView[]; accs: AccMap; /** its cash or bank account can be chosen */ move: string; /** the account an expense stands on can be chosen */ head: string };
export function entryView(b: Books, id: string): EntryView | null {
  const e = b.entries.find((x) => x.id === id); if (!e) return null;
  const side = e.lines.find((l) => isMoneyAcc(l.acc) || ["online", "emi", "other_money"].includes(l.acc));
  return { ...rowOf(e, amountOf(e), []), at: e.at, mode: e.mode ?? "", href: e.href, lines: lineViews(b, e), accs: accMap(b, e.lines.map((l) => l.acc)), move: MOVABLE.has(e.src) && side ? side.acc : "", head: e.src === "expense" ? e.lines[0].acc : "" };
}

/* ---------------- who owes what ---------------- */

export type DueRow = { party: string; name: Say; phone: string; gstin: string; paise: number; /** the oldest bill still open, and its last day when days of credit are set */ since: string; last: string; open: { id: string; no: string; day: string; left: number }[] };
/** Suppliers to pay (plus; minus = they have our advance), with their open bills, the oldest first. `days` = days of credit agreed with each. */
export function supplierDues(b: Books, purchases: Facts["purchases"], keyOf: (p: Facts["purchases"][number]) => string, days: Record<string, number>): DueRow[] {
  const open = new Map<string, DueRow["open"]>();
  for (const p of purchases) { const left = p.total_paise - p.paid_paise; if (left <= 0) continue; const k = keyOf(p), list = open.get(k) ?? []; list.push({ id: p.id, no: p.bill_no, day: p.bill_date || new Date(Date.parse(p.created_at) + 330 * 60_000).toISOString().slice(0, 10), left }); open.set(k, list); }
  return duesOf(b, "suppliers", b.today).map(({ party, paise: p }) => { const paise = -p; const o = (open.get(party.key) ?? []).sort((x, y) => (x.day < y.day ? -1 : 1)), since = o[0]?.day ?? ""; return { party: party.key, name: names(b, "suppliers", party.key), phone: party.phone, gstin: party.gstin, paise, since, last: since && days[party.key] ? addDays(since, days[party.key]) : "", open: o }; }).sort((x, y) => y.paise - x.paise);
}

/* ---------------- all accounts of a period ---------------- */

export type TrialView = { from: string; to: string; rows: { acc: string; name: Say; g: GroupKey; open: number; dr: number; cr: number; close: number }[] };
export const trialView = (b: Books, from: string, to: string): TrialView => ({ from, to, rows: trialByAcc(trialOf(b, from, to)).map((r) => { const a = accOf(b, r.acc); return { acc: r.acc, name: { en: a.en, hi: a.hi }, g: a.g, open: r.open, dr: r.dr, cr: r.cr, close: r.close }; }) });
