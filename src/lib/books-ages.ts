// How long customers owe their money and suppliers wait for theirs, on any evening, bill by bill (docs/ca-books.md). Pure.
// A bill counts with what was still open on it that evening. Money that names no bill (an advance, an entry by hand, a typed opening
// balance) takes from the oldest bill first. The age runs from the bill's date, because the app keeps no other due date; a balance typed
// for the first day without a bill counts from the evening before the books began. Money in paise. Tested in books-ages.test.mjs.
import { partyName, purchaseDay, type Books, type Entry, type Facts, type Say } from "@/lib/books";
import { addDays, addMonthsTo } from "@/lib/books-assets";
import { istDate } from "@/lib/jewellery-reports";

export const AGES: Say[] = [{ en: "Less than 6 months", hi: "6 महीने से कम" }, { en: "6 months to 1 year", hi: "6 महीने से 1 साल" }, { en: "1 to 2 years", hi: "1 से 2 साल" }, { en: "2 to 3 years", hi: "2 से 3 साल" }, { en: "More than 3 years", hi: "3 साल से ज़्यादा" }];
export type OpenDoc = { no: string; day: string; left: number; href: string };
export type AgeRow = { party: string; name: Say; phone: string; total: number; /** by AGES */ parts: number[]; docs: OpenDoc[] };
export type Ages = { day: string; rows: AgeRow[]; total: number; parts: number[] };
/** The place in AGES of a bill of `d`, seen on the evening of `day`. */
export function ageAt(d: string, day: string): number { const back = [6, 12, 24, 36].findIndex((n) => d > addMonthsTo(day, -n)); return back < 0 ? 4 : back; }

type Papers = Pick<Facts, "bills" | "purchases" | "papers" | "jobs">;
type Doc = { no: string; day: string; href: string };
/** The bills of one side, and how an entry on the people's account is spread over them ("" = names no bill). */
function docsOf(f: Papers, key: "customers" | "suppliers", day: string, begin: string): { docs: Map<string, Doc>; split: (e: Entry, p: number) => [string, number][] } {
  const docs = new Map<string, Doc>(), papers = new Map(f.papers.map((p) => [p.id, p])), refs = new Map<string, string>(), jobs = new Map<string, string>(), there = (id: string | null | undefined): id is string => !!id && (docs.get(id)?.day ?? "9") <= day;
  if (key === "customers") {
    for (const b of f.bills) if (b.kind === "return") { if (b.ref_bill_id) refs.set(b.id, b.ref_bill_id); } else docs.set(b.id, { no: b.code, day: istDate(b.created_at), href: `/poster/mobile/bill/${b.id}` });
    for (const j of f.jobs) if (j.bill_id) jobs.set(j.id, j.bill_id);
  } else for (const x of f.purchases) docs.set(x.id, { no: x.bill_no, day: purchaseDay(x), href: `/poster/mobile/purchase?open=${x.id}` });
  const split = (e: Entry, p: number): [string, number][] => {
    const m = /^(bill|purchase|paper|job):([0-9a-f-]{36})/i.exec(e.id); if (!m) return [["", p]]; const id = m[2];
    if (m[1] === "job") { const b = jobs.get(id); return [[there(b) ? b : "", p]]; }
    if (m[1] !== "paper") { const at = refs.get(id) ?? id; return [[there(at) ? at : "", p]]; }
    const x = papers.get(id), out: [string, number][] = []; let left = p; const on = (at: string, most: number) => { const n = Math.sign(p) * Math.min(Math.abs(left), Math.max(0, most)); if (n) { out.push([at, n]); left -= n; } };
    // An advance goes to the bills it was used on, as far as they were made by that evening; a debit note to the purchase it came off.
    if (x?.kind === "receipt" && e.day >= begin) for (const u of x.meta.uses ?? []) if (there(u.bill)) on(u.bill, u.paise);
    if (there(x?.purchase_id)) on(x.purchase_id, x.kind === "debit" ? x.meta.adjusted ?? 0 : Infinity);
    if (left) out.push(["", left]); return out;
  };
  return { docs, split };
}

export function agesOf(b: Books, f: Papers, key: "customers" | "suppliers", day: string): Ages {
  const s = key === "customers" ? 1 : -1, side = key === "customers" ? "c" : "s", begin = b.setup.begin, { docs, split } = docsOf(f, key, day, begin);
  /** what each person owes: on a bill, on a paper without one, and what was paid without naming one */
  const people = new Map<string, { on: Map<string, number>; loose: OpenDoc[]; pool: number; typed: number }>(), of = (k: string) => { let x = people.get(k); if (!x) { x = { on: new Map(), loose: [], pool: 0, typed: 0 }; people.set(k, x); } return x; };
  for (const l of b.opening) if (l.acc === key) of(l.party ?? "").typed += s * l.p;
  const take = (e: Entry, old: boolean) => { for (const l of e.lines) if (l.acc === key) { const x = of(l.party ?? ""); if (old) x.typed -= s * l.p; for (const [at, q] of split(e, s * l.p)) if (at) x.on.set(at, (x.on.get(at) ?? 0) + q); else if (q > 0) x.loose.push({ no: e.no, day: e.day, left: q, href: e.href }); else x.pool -= q; } };
  for (const e of b.before) take(e, true); for (const e of b.entries) if (e.day <= day) take(e, false);
  const rows: AgeRow[] = [], parts = AGES.map(() => 0); let total = 0;
  for (const [party, x] of people) {
    let pool = x.pool; const open = [...x.loose]; if (x.typed > 0) open.push({ no: "", day: addDays(begin, -1), left: x.typed, href: "" }); else pool -= x.typed;
    for (const [id, left] of x.on) if (left > 0) open.push({ ...(docs.get(id) as Doc), left }); else pool -= left;
    open.sort((p, q) => (p.day < q.day ? -1 : p.day > q.day ? 1 : 0)); const still: OpenDoc[] = [];
    for (const d of open) { const n = Math.min(pool, d.left); pool -= n; if (d.left > n) still.push({ ...d, left: d.left - n }); }
    if (!still.length) continue; const mine = AGES.map(() => 0); for (const d of still) mine[ageAt(d.day, day)] += d.left;
    const sum = mine.reduce((a, p) => a + p, 0); total += sum; mine.forEach((p, i) => { parts[i] += p; });
    rows.push({ party, name: { en: partyName(b, key, party, false), hi: partyName(b, key, party, true) }, phone: b.parties[side].get(party)?.phone ?? "", total: sum, parts: mine, docs: still });
  }
  return { day, rows: rows.sort((p, q) => q.total - p.total), total, parts };
}
