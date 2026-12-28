// Tax that was kept back, on the entry it belongs to (docs/ca-books.md): what the engine lib/books.ts does with the rows of ms_book_tds.
// The payment itself is never copied: it stays the expense, the purchase or the entry it was. A row whose payment is not there any more counts nowhere and is named, so that a person looks at it. Pure. Tested in
// books-tds.test.mjs.
import { COUNTER, isMoneyAcc, type Entry, type Line } from "@/lib/books-accounts";
import type { TdsRow } from "@/lib/books-tds";

const PAID_FROM = new Set(["online", "emi", "other_money"]), isMoney = (l: Line) => isMoneyAcc(l.acc) || PAID_FROM.has(l.acc);
const largest = (ls: Line[]) => [...ls].sort((a, b) => Math.abs(b.p) - Math.abs(a.p))[0] as Line | undefined;

/** The entry has the whole bill, but less money went out: the money's line is smaller by the tax. */
function inEntry(e: Entry, tax: number): boolean {
  const l = largest(e.lines.filter((x) => x.p < 0 && isMoney(x))); if (!l || -l.p < tax) return false; l.p += tax; e.lines = [...e.lines.filter((x) => x.p !== 0), { acc: "tds_pay", p: -tax }]; return true;
}
/** What the payment stands on, as it is today: rent, fees … */
const headOf = (e: Entry | undefined) => largest((e?.lines ?? []).filter((x) => x.p > 0 && !isMoney(x)))?.acc;
/** An entry of its own: the cost is the tax more than what was paid ("on"), taken off what the person gets ("due"), collected from a buyer ("got"). */
function ownEntry(r: TdsRow, e: Entry | undefined, now: { s: (key: string) => string; c: (key: string) => string }): Entry {
  const got = r.how === "got", other = r.how === "on" ? headOf(e) ?? r.data.acc ?? "suspense" : r.data.acc ?? (got ? "customers" : r.party.startsWith("partner:") ? r.party : "suppliers"), party = other === "suppliers" ? now.s(r.party) : other === "customers" ? now.c(r.party) : "";
  return { id: `tds:${r.id}`, day: r.cut_day, at: r.created_at, kind: got && isMoneyAcc(other) ? "Receipt" : "Journal", src: "tds", no: "", who: r.name, note: "", href: `/poster/mobile/books/tds?tab=list&open=${r.id}`, ...(r.ca ? { ca: true } : {}),
    lines: [{ acc: other, ...(other === "suppliers" || other === "customers" ? { party: party || COUNTER } : {}), p: r.tax_paise }, { acc: got ? "tcs_pay" : "tds_pay", p: -r.tax_paise }] };
}
/** Changes the entries in `out` ("in"), and gives back the new ones and the rows without a payment. */
export function putTds(out: Entry[], rows: TdsRow[], now: { s: (key: string) => string; c: (key: string) => string }): { add: Entry[]; lost: string[] } {
  const add: Entry[] = [], lost: string[] = []; if (!rows.length) return { add, lost }; const by = new Map(out.map((e) => [e.id, e]));
  for (const r of rows) {
    const e = r.entry ? by.get(r.entry) : undefined; if (r.entry && !e) { lost.push(r.id); continue; } if (r.tax_paise <= 0) continue;
    if (r.how === "in") { if (!e || !inEntry(e, r.tax_paise)) lost.push(r.id); } else if (["on", "due", "got"].includes(r.how)) add.push(ownEntry(r, e, now));
  }
  return { add, lost };
}
