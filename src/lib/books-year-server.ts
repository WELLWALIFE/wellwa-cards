import "server-only";
// The year-end sheets — the database side (docs/ca-books.md): reads the books once and makes the sheets of a year from them, for the page
// (api/mobile/books/year), the files (api/mobile/books/file) and the year's pack; keeps what the owner or the CA types about the year in
// ms_book_years.data.tax. Everything that is worked out is in the pure files: books-year-facts, -income, -itr, -audit, -match, -year-view.
import type { Say } from "@/lib/books";
import { fyEnd, fyName, fyOf, isDay } from "@/lib/books-assets";
import { auditOf, auditReports } from "@/lib/books-audit";
import { checkLinks } from "@/lib/books-bank";
import { bankLines } from "@/lib/books-bank-server";
import type { KeptLine } from "@/lib/books-bank-view";
import { finalIn, type Parts } from "@/lib/books-file-server";
import { itrOf, itrReports } from "@/lib/books-itr";
import { gstMonths, matchOf, matchReports, type Matched } from "@/lib/books-match";
import { leaveTrace, loadBooks, nowIso, type By, type Head, type Loaded, type YearRow } from "@/lib/books-server";
import { returnDates } from "@/lib/books-law";
import { changedIn, cleanTaxIn, taxInOf, type TaxIn } from "@/lib/books-tax-in";
import { challansFor } from "@/lib/books-tds-server";
import { bookOf, todoCount, todoOf, type TdsBook } from "@/lib/books-tds-view";
import { homeView } from "@/lib/books-view";
import { taxYears, yearFacts, type YearFacts } from "@/lib/books-year-facts";
import { taxReports } from "@/lib/books-year-view";
import { firstFree } from "@/lib/books-locks";
import { closedMonths } from "@/lib/gst-filing-server";
import { monthsOf } from "@/lib/gst-server";
import type { MsSetup } from "@/lib/mobile";
import { restAsService } from "@/lib/poster-server";

const say = (en: string, hi: string): Say => ({ en, hi });
export type YearBooks = { x: Loaded; tds: TdsBook };
export async function yearBooks(o: string, ms: MsSetup, today: string, had?: Head): Promise<YearBooks | "off" | null> {
  const [x, cs] = await Promise.all([loadBooks(o, ms, today, had), challansFor(o)]); return x === "off" ? x : !x || !cs ? null : { x, tds: bookOf(x, cs) };
}
/** The year asked for, if the books have it; else the last one that is over and whose return can still be given, else the running one. */
export function yearAsked(x: Loaded, typed: string | null, today: string): number {
  const all = taxYears(x), n = Number(typed); if (typed && all.includes(n)) return n; const last = all.find((y) => fyEnd(y) < today); return last !== undefined && !taxInOf(x.head.years, last).filed && today <= returnDates(last).belated ? last : all[0];
}
export const factsFor = (d: YearBooks, ms: MsSetup, y: number): YearFacts => yearFacts(d.x, d.tds, ms, y, finalIn(d.x));

/** Books against GST page, bank and TDS: needs three more questions to the database. */
export async function matchFor(o: string, ms: MsSetup, d: YearBooks, v: YearFacts): Promise<Matched> {
  const begin = d.x.b.setup.begin, [gst, filed, raw] = await Promise.all([ms.gstin ? monthsOf(o, v.from.slice(0, 7), v.to.slice(0, 7)) : [], ms.gstin ? closedMonths(o) : null, bankLines(o, begin)]);
  return matchOf({ v, gst, filed: filed ? filed.gstr3b : null, bank: raw && (checkLinks(d.x.b, raw.filter((l) => l.day >= begin)) as KeptLine[]), fix: homeView(d.x.b, ms.gstOn, d.x.st).fix.length, tds: todoCount(todoOf(d.tds, ms, firstFree(d.x.head.locks, begin))) });
}
/** Sales by the GST returns of the year, for the short return. */
export const outwardOf = (v: YearFacts): number | null => (v.ms.gstin ? gstMonths(v, [], []).reduce((a, m) => a + m.sales[1], 0) : null);

export const YEAR_SHEETS = ["match", "tax", "itr", "audit"] as const;
export type YearSheet = (typeof YEAR_SHEETS)[number];
export const isYearSheet = (v: string): v is YearSheet => (YEAR_SHEETS as readonly string[]).includes(v);
const NAME: Record<YearSheet, string> = { match: "What does not agree", tax: "Income tax", itr: "Figures for the return", audit: "Tax audit data sheet" };
/** The tables of a sheet, with the name of its file. */
export async function yearParts(o: string, ms: MsSetup, d: YearBooks, what: YearSheet, y: number, v = factsFor(d, ms, y)): Promise<{ parts: Parts; name: string }> {
  const parts = what === "tax" ? taxReports(v) : what === "itr" ? itrReports(v, itrOf(v, outwardOf(v))) : what === "audit" ? auditReports(v, auditOf(v)) : matchReports(v, await matchFor(o, ms, d, v)); return { parts, name: `${NAME[what]} ${fyName(y)}` };
}

/* ---------------- what is typed ---------------- */

const NOT_SAVED = say("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।");
/** A year may be typed for as soon as it has begun; the year before the books too, because its losses come over. */
const okYear = (h: Head, y: number, today: string) => Number.isInteger(y) && y >= fyOf(h.setup.begin) - 1 && y <= fyOf(today);
async function keep(o: string, by: By, h: Head, y: number, tax: TaxIn, note: string, data: Record<string, unknown> = {}): Promise<Say | null> {
  const had: YearRow | undefined = h.years.find((r) => r.year === y);
  const r = await restAsService("ms_book_years", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: o, year: y, stock_paise: had?.stock_paise ?? null, stock_by_name: had?.stock_by_name ?? "", stock_at: had?.stock_at ?? null, data: { ...(had?.data ?? {}), tax }, updated_at: nowIso() }) });
  if (!r.ok) { console.error("[books] tax details", r.status, r.text.slice(0, 200)); return NOT_SAVED; } await leaveTrace(o, by, "tax", { note, data: { year: y, ...data } }); return null;
}
/** The page "Details". The ticks on single payments are kept apart: a page that was open for an hour must not take them back. */
export async function saveTax(o: string, by: By, h: Head, today: string, year: unknown, v: unknown): Promise<Say | null> {
  const y = Number(year); if (!okYear(h, y, today)) return say("Choose the year.", "साल चुनें।"); const had = taxInOf(h.years, y), t = { ...cleanTaxIn(v), free: had.free, before: had.before };
  if (t.filed && (t.filed > today || t.filed <= fyEnd(y))) return say("The return of a year is given after 31 March, and not after today.", "किसी साल की return 31 मार्च के बाद दी जाती है, और आज से आगे की नहीं।"); if (t.paid.some((p) => p.day > today)) return say("A payment of tax cannot lie in the future.", "Tax भरने की तारीख़ आगे की नहीं हो सकती।");
  const what = changedIn(had, t); return what.length ? keep(o, by, h, y, t, "", { what, was: Object.fromEntries(what.map((k) => [k, had[k]])), now: Object.fromEntries(what.map((k) => [k, t[k]])) }) : null;
}
/** One tick: a cash payment the CA lets pass, or a payment of tax that belongs to the year before. */
export async function saveTick(o: string, by: By, h: Head, today: string, q: { year: unknown; k: "free" | "before"; id: unknown; on: boolean }): Promise<Say | null> {
  const y = Number(q.year), id = String(q.id ?? ""); if (!okYear(h, y, today) || !id || id.length > 160) return say("This was not found.", "यह नहीं मिला।"); const had = taxInOf(h.years, y), rest = had[q.k].filter((x) => x !== id);
  return keep(o, by, h, y, cleanTaxIn({ ...had, [q.k]: q.on ? [...rest, id] : rest }), q.k, { id, on: q.on, ...(isDay(id.slice(0, 10)) ? { day: id.slice(0, 10) } : {}) });
}
