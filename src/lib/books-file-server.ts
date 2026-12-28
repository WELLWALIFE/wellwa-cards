import "server-only";
// What stands on a paper of the books (docs/ca-books.md): from a question (which statement, which days, which account) to the tables of
// lib/books-report.ts, for the screen (api/mobile/books/reports), the files (api/mobile/books/file) and the year's pack.
import { accOf, sideOf, type Entity } from "@/lib/books";
import { agesOf } from "@/lib/books-ages";
import { addDays, fyEnd, fyName, fyOf, isDay } from "@/lib/books-assets";
import { averageShares, companyOf, directorsOn, ROLES } from "@/lib/books-co";
import { coFacts } from "@/lib/books-co-facts";
import { companyNotes } from "@/lib/books-co-notes";
import { isSmall, marksOf } from "@/lib/books-disallow";
import { finalAccounts, type Final, type FinalIn, type LastTyped } from "@/lib/books-final";
import { isText, type Paper, type TextPart } from "@/lib/books-print";
import { agesReport, basisNotes, dayReport, finalReports, isUnit, ledgerReport, openReport, peopleReport, stockReport, trialReport, UNITS, wearReport, wearRows, type Report, type Unit } from "@/lib/books-report";
import type { Loaded } from "@/lib/books-server";
import { yearsOf, yearSpan } from "@/lib/books-setup";
import type { MsSetup } from "@/lib/mobile";

/** A question for a statement: always inside the books, never in the future. */
export type Ask = { what: string; y: number; from: string; to: string; acc: string; party: string | null; unit: Unit };
export function askOf(sp: URLSearchParams, begin: string, today: string, entity: Entity): Ask {
  const years = yearsOf(begin, today), typed = Number(sp.get("y")), y = years.includes(typed) ? typed : years[0], span = yearSpan(y, begin, today), given = (k: string) => { const d = sp.get(k); return isDay(d) && d >= begin && d <= today ? d : null; };
  // With a year asked for, the days stay inside it; a ledger may run over more than one.
  const free = !sp.get("y"), inside = (d: string | null) => (d && (free || (d >= span.from && d <= span.to)) ? d : null), to = inside(given("to")) ?? span.to, from = inside(given("from")) ?? (span.from <= to ? span.from : begin), u = sp.get("unit");
  return { what: sp.get("what") ?? "", y, from: from > to ? to : from, to, acc: sp.get("acc") ?? "", party: sp.get("party"), unit: isUnit(u) && u !== "paise" ? u : entity === "company" ? "hundreds" : "rupees" };
}

/** Last year's profit and loss as it was typed, for the first year of the books. */
export const typedLast = (x: Loaded): LastTyped => (x.head.years.find((r) => r.year === fyOf(x.b.setup.begin) - 1)?.data.pl ?? {}) as LastTyped;
/** The goods of an evening the books keep (a lock, a value typed for 31 March) against today's list: counts and costs put right since. */
const goodsSince = (x: Loaded) => (from: string, to: string): { day: string; p: number } | null => {
  const k = x.head.locks, day = [...(k.keep?.[k.to.slice(0, 7)] ? [k.to] : []), ...x.head.years.filter((r) => r.stock_paise !== null).map((r) => fyEnd(r.year))].filter((d) => d >= addDays(from, -1) && d < to).sort().at(-1);
  return day ? { day, p: x.st.on(day).total - x.b.stockAt(day) } : null;
};
export function finalIn(x: Loaded): FinalIn {
  const marks = marksOf(x.b, x.head.parties), { moves } = companyOf(x.co ?? []);
  return { b: x.b, accounts: x.head.accounts, goods: goodsSince(x), loose: x.head.opening.some((l) => l.acc === "stock") ? 0 : x.b.opening.find((l) => l.acc === "stock")?.p ?? 0, place: x.head.prefs.place, small: (party) => isSmall(marks.get(party)), last: typedLast(x), ...(moves.length ? { shares: (from, to, till) => averageShares(moves, from, to, till) } : {}) };
}
export const finalFor = (x: Loaded, y: number, to: string, q: number): Final => finalAccounts(finalIn(x), y, to, q);
/** The value typed for the goods on a 31 March, if that is the day. */
export const saidStock = (x: Loaded, day: string): number | null => (day === fyEnd(fyOf(day)) ? x.head.years.find((r) => r.year === fyOf(day))?.stock_paise ?? null : null);

export type Parts = (Report | TextPart)[];
/** The complete final accounts: both statements, the notes and the lists that belong to them; for a company also its shares, ratios and the
 *  points of Schedule III that no account shows, for a whole year or the running one until today. */
export function finalParts(x: Loaded, y: number, to: string, unit: Unit): Parts {
  const f = finalFor(x, y, to, UNITS[unit].q), [bs, pl, notes] = finalReports(f, unit), acc = x.head.accounts;
  const ages = (["customers", "suppliers"] as const).map((k) => agesReport(agesOf(x.b, x.facts, k, to), k, unit)).filter((r) => r.rows.length > 1);
  const more = x.b.setup.entity === "company" && to === yearSpan(y, x.b.setup.begin, x.b.today).to ? companyNotes(coFacts(x, "", y, finalIn(x)), finalIn(x), Math.max(1, ...[...f.bs, ...f.pl].map((r) => r.note ?? 0)) + 1) : [];
  return [bs, pl, { key: "text", title: "Note 1. How these accounts are made", lines: basisNotes(f, acc, saidStock(x, to) !== null && x.head.years.find((r) => r.year === y)?.data.kept !== true) }, notes, ...more, ...(wearRows(x.b, acc, f.from, to).length ? [wearReport(x.b, acc, f.from, to, unit)] : []), ...ages];
}
/** The worth of the goods in the books, when it is not the one of today's list: counted on a 31 March, or kept by the lock of its month. */
export const keptGoods = (x: Loaded, day: string): number | null => saidStock(x, day) ?? (day <= x.head.locks.to && x.head.locks.keep?.[day.slice(0, 7)] ? x.b.stockAt(day) : null);
/** The tables of a question, with the name of the file; null = there is no such statement or account. */
export function partsFor(x: Loaded, a: Ask, sheet: boolean): { parts: Parts; name: string } | null {
  const { b, facts, st, head } = x, days = `${a.from} to ${a.to}`, one = (r: Report, name: string) => ({ parts: [r], name });
  switch (a.what) {
    // In Excel every amount stands to the paisa; the CA rounds there as he needs.
    case "final": return { parts: finalParts(x, a.y, a.to, sheet ? "paise" : a.unit), name: `Final accounts ${fyName(a.y)}` };
    case "ledger": {
      if (!b.accs.has(a.acc)) return null; if (sideOf(a.acc) && a.party === null) return one(peopleReport(b, a.acc, a.from, a.to), `${accOf(b, a.acc).en} ${days}`);
      const r = ledgerReport(b, a.acc, sideOf(a.acc) ? a.party : null, a.from, a.to); return one(r, `${r.title.en.replace(/^Ledger: /, "")} ${days}`);
    }
    case "day": return one(dayReport(b, a.from, a.to), `Day book ${days}`);
    case "trial": return one(trialReport(b, a.from, a.to), `Trial balance ${days}`);
    case "stock": return one(stockReport(st, a.to, keptGoods(x, a.to)), `Stock ${a.to}`);
    case "assets": return one(wearReport(b, head.accounts, a.from, a.to), `Machines and depreciation ${days}`);
    case "owed": case "owing": { const key = a.what === "owed" ? "customers" : "suppliers", g = agesOf(b, facts, key, a.to); return { parts: [agesReport(g, key), ...(sheet ? [openReport(g, key)] : [])], name: `${a.what === "owed" ? "Customers who owe" : "Suppliers to pay"} ${a.to}` }; }
  }
  return null;
}

const SIGNS: Record<Entity, string> = { prop: "Proprietor", huf: "Karta", firm: "Partner", llp: "Designated Partner", company: "Director" };
export function paperFor(x: Loaded, ms: MsSetup, today: string, parts: Parts): Paper {
  const p = x.head.prefs, pan = p.pan || (ms.gstin.length === 15 ? ms.gstin.slice(2, 12) : ""), co = x.b.setup.entity === "company" ? p.co : undefined, sign = parts.some((r) => !isText(r) && r.key === "bs") ? SIGNS[x.b.setup.entity] : "";
  // For a company the names of those who sign: two directors, the managing director first; one of a One Person Company.
  const by = sign && co ? directorsOn(companyOf(x.co ?? []).people, today).slice(0, co.opc ? 1 : 2).map((d) => [d.name, `${d.dir ? ROLES[d.dir.role].en : sign}${d.dir?.din ? `, DIN ${d.dir.din}` : ""}`]) : [];
  return { name: p.legal || ms.shopName || "The business", lines: [co?.office || ms.address.replace(/\s*\n\s*/g, ", "), [co?.cin && `CIN ${co.cin}`, ms.gstin && `GSTIN ${ms.gstin}`, pan && `PAN ${pan}`].filter(Boolean).join("   ")], today, parts, sign, ...(by.length ? { by } : {}) };
}
/** A name every phone and computer takes. */
export const fileName = (shop: string, name: string, ext: string) => `${[shop, name].map((s) => s.normalize("NFKD").replace(/[^A-Za-z0-9 -]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean).join(" - ").slice(0, 110) || "books"}.${ext}`;
