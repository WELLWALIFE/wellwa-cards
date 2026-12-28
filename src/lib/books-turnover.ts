// The sales of a year and how their money came: by bank, in cash, not yet or another way (docs/ca-books.md). The presumptive scheme
// (section 44AD, new 58) takes 6 % of what came by bank and 8 % of the rest, and lets a larger shop in when little of it was cash. Pure.
// Without GST, in paise. Limits and rates: lib/books-law.ts. Tested in books-income.test.mjs.
import { accOf, between, isMoneyAcc, type Books, type Entry, type Entity, type Facts, type Say } from "@/lib/books";
import { PRESUME } from "@/lib/books-law";
import type { TaxIn } from "@/lib/books-tax-in";
import { billInputOf, billTotals } from "@/lib/mobile";

const w = (en: string, hi: string): Say => ({ en, hi });
export type Turn = { total: number; bank: number; cash: number; /** not come yet, taken off as points or TDS, or written by hand without the money */ other: number };
type Way = "bank" | "cash" | "other";
const wayOf = (e: Entry | undefined): Way => { const l = e?.lines.find((x) => isMoneyAcc(x.acc)); return !l ? "other" : l.acc === "cash" ? "cash" : l.acc === "other_money" ? "other" : "bank"; };

/** Money on one bill, by the way it came; `until`: money after this day does not count any more. */
function waysOf(b: Facts["bills"][number], by: Map<string, Entry>, adv: Map<string, { way: Way; day: string }>, jobs: Map<string, string>, until: string): Record<Way, number> {
  const out: Record<Way, number> = { bank: 0, cash: 0, other: 0 }, job = jobs.get(b.id);
  (b.payments ?? []).forEach((p, i) => {
    if (!(p.paise > 0)) return; const code = /^Advance (.+)$/.exec(p.ref ?? "")?.[1], a = code ? adv.get(code) : undefined, e = by.get(`bill:${b.id}:${i}`) ?? (job ? [...Array(20).keys()].map((k) => by.get(`job:${job}:${k}`)).find((x) => x && x.at === new Date(p.at || 0).toISOString()) : undefined);
    const way = a?.way ?? wayOf(e), day = a?.day ?? e?.day ?? ""; if (day && day > until) return; out[way] += p.paise;
  });
  return out;
}
/** Sales written by hand with their money in the same entry: each rupee of it holds the same part of sales, as on a bill. Money given back has a minus. */
function handOf(b: Books, e: Entry): Record<"bank" | "cash", number> {
  const add = (ok: (l: Entry["lines"][number]) => boolean) => e.lines.filter(ok).reduce((a, l) => a + l.p, 0), sales = -add((l) => accOf(b, l.acc).g === "sales"), all = add((l) => l.p > 0), of = (p: number) => (Math.sign(p) === Math.sign(sales) ? Math.round((p * Math.abs(sales)) / all) : 0);
  if (!sales || !all) return { bank: 0, cash: 0 }; const cash = of(add((l) => l.acc === "cash")); return { cash, bank: Math.sign(sales) * Math.min(Math.abs(of(add((l) => isMoneyAcc(l.acc) && l.acc !== "cash"))), Math.abs(sales) - Math.abs(cash)) };
}
/** The year's sales as the books have them. */
export function turnOf(b: Books, f: Pick<Facts, "bills" | "papers" | "jobs" | "stateCode">, from: string, to: string, until: string): Turn {
  const list = between(b, from, to), by = new Map(b.entries.map((e) => [e.id, e])), bills = new Map(f.bills.map((x) => [`bill:${x.id}`, x])), jobs = new Map(f.jobs.filter((j) => j.bill_id).map((j) => [j.bill_id as string, j.id])), t: Turn = { total: 0, bank: 0, cash: 0, other: 0 };
  const adv = new Map(f.papers.filter((p) => p.kind === "receipt").map((p) => { const e = by.get(`paper:${p.id}`); return [p.code, { way: wayOf(e), day: e?.day ?? "" }] as const; }));
  for (const e of list) for (const l of e.lines) if (accOf(b, l.acc).g === "sales") t.total -= l.p;
  for (const e of list) {
    const x = bills.get(e.id); if (!x) { const h = handOf(b, e); t.bank += h.bank; t.cash += h.cash; continue; } const s = x.kind === "return" ? -1 : 1, sum = billTotals(billInputOf(x), { gstOn: x.gst_on, stateCode: f.stateCode }), ways = waysOf(x, by, adv, jobs, until); if (!(sum.total > 0)) continue;
    // The money pays price and GST alike, so each rupee of it holds the same part of sales.
    let left = sum.total; for (const k of ["bank", "cash"] as const) { const p = Math.min(left, ways[k]); left -= p; t[k] += s * Math.round((p * sum.taxable) / sum.total); }
  }
  t.bank = Math.max(0, t.bank); t.cash = Math.max(0, t.cash); t.other = t.total - t.bank - t.cash; return t;
}

export type Presumed = { /** can it be used at all */ ok: boolean; /** what stands against it, or what has to be known first */ why: Say[]; limit: number; income: number; prof: boolean; turn: Turn };
/** What the income would be by the presumptive scheme. */
export function presumeOf(turn: Turn, entity: Entity, t: TaxIn): Presumed {
  const prof = t.work === "prof", rule = prof ? PRESUME.profession : PRESUME.business, few = turn.cash * 10_000 <= turn.total * rule.cashBp, limit = few ? rule.more : rule.limit, why: Say[] = [], cr = (p: number) => `₹${(p / 1e9).toLocaleString("en-IN")}`;
  if (entity === "company" || entity === "llp") why.push(w("A company or an LLP cannot use it.", "Company या LLP इसे नहीं ले सकते।"));
  if (prof && entity === "huf") why.push(w("An HUF cannot use it for a profession.", "HUF पेशे (profession) के लिए इसे नहीं ले सकता।"));
  if (t.abroad) why.push(w("Only for somebody who is resident in India.", "सिर्फ़ उनके लिए जो भारत में resident हैं।")); if (t.work === "agent") why.push(w("Not for commission or agency income.", "Commission या agency की कमाई के लिए नहीं।"));
  if (turn.total > limit) why.push(w(`Only up to ${cr(limit)} crore of sales in the year${few ? "" : `; up to ${cr(rule.more)} crore when at most 5% of it is cash`}.`, `साल की बिक्री ${cr(limit)} करोड़ तक ही${few ? "" : `; नक़द 5% से ज़्यादा न हो तो ${cr(rule.more)} करोड़ तक`}।`));
  const income = prof ? Math.round((turn.total * PRESUME.profession.bp) / 10_000) : Math.round((turn.bank * PRESUME.business.bank + (turn.total - turn.bank) * PRESUME.business.rest) / 10_000); return { ok: !why.length, why, limit, income: Math.max(0, income), prof, turn };
}
