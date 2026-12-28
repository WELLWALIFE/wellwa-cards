// What the page Company shows (docs/ca-books.md, "Company"): the dates, the people and their shares, the meetings with their papers, the
// report of the year and the figures for the forms, all from one reading of the books. Pure. Tested in books-co-server.test.mjs.
import { marksOf } from "@/lib/books-disallow";
import type { Say } from "@/lib/books-accounts";
import { agesOf } from "@/lib/books-ages";
import { addDays, fyEnd, fyOf } from "@/lib/books-assets";
import { agmOf, companyOf, coYearOf, holdersOn, MEETS, nextNo, totalOn, type CoYear, type Item, type Meet, type Meeting, type Person } from "@/lib/books-co";
import { agmDue, appoints, datesOf, datesOpen, kycOpen, type CoDate, type DatesIn } from "@/lib/books-co-dates";
import { coFacts, coPrefsOf, coYears, loansOn, payOf, type CoFacts } from "@/lib/books-co-facts";
import { aoc4Sheets, mgt7Sheets, returnForm, type Sheets } from "@/lib/books-co-forms";
import { agendaFor } from "@/lib/books-co-items";
import { moved, ratiosOf, ratioText } from "@/lib/books-co-notes";
import { checkMeeting, meetingDoc, papersOf, type PaperKind } from "@/lib/books-co-papers";
import { reportDoc, reportParts } from "@/lib/books-co-report";
import type { PaperIn } from "@/lib/books-co-words";
import type { FinalIn } from "@/lib/books-final";
import { MSME1_DAYS, SMALL_CO } from "@/lib/books-law";
import type { Loaded } from "@/lib/books-server";
import { shortOf } from "@/lib/books-year-view";
import { gapsOf, textsOf, runsOf, type Block, type Doc } from "@/lib/doc-blocks";
import type { MsSetup } from "@/lib/mobile";

const w = (en: string, hi: string): Say => ({ en, hi });
export type CoBook = { x: Loaded; paper: PaperIn; final: FinalIn; years: number[]; /** of a year the books have */ facts: (y: number) => CoFacts; dates: () => CoDate[]; datesIn: DatesIn };

/** Suppliers marked as micro or small whose bill was older than 45 days on the evening of a day; null = nobody is marked, or before the books. */
function waitingOn(x: Loaded, day: string): number | null {
  const marks = marksOf(x.b, x.head.parties), own = new Set([...marks].filter(([, m]) => (m.kind === "micro" || m.kind === "small") && !m.trader).map(([k]) => k)); if (!marks.size || day < x.b.setup.begin) return null;
  return agesOf(x.b, x.facts, "suppliers", day).rows.filter((r) => own.has(r.party) && r.docs.some((d) => d.day < addDays(day, -MSME1_DAYS))).length;
}
export function coBook(x: Loaded, ms: Pick<MsSetup, "shopName" | "gstin">, final: FinalIn): CoBook {
  const co = coPrefsOf(x), c = companyOf(x.co ?? []), today = x.b.today, years = coYears(x), kept = new Map<number, CoFacts>(), shop = ms.shopName, yearOf = (y: number) => coYearOf(x.head.years, y);
  const facts = (y: number): CoFacts => { let v = kept.get(y); if (!v) { v = coFacts(x, shop, y, final); kept.set(y, v); } return v; };
  const small = (y: number) => { if (years.includes(y)) return facts(y).small.yes; const said = yearOf(y).small; return said ? said === "yes" : !co.group && totalOn(c.moves, fyEnd(y)) * co.face <= SMALL_CO.capital; };
  const paper: PaperIn = { name: x.head.prefs.legal || shop || "The company", pan: x.head.prefs.pan || (ms.gstin.length === 15 ? ms.gstin.slice(2, 12) : ""), co, c, today, yearOf, small }, datesIn: DatesIn = { co, c, yearOf, begin: x.b.setup.begin, today, small, loans: (y) => loansOn(x.b, fyEnd(y)), waiting: (day) => waitingOn(x, day) };
  return { x, paper, final, years, facts, dates: () => datesOf(datesIn), datesIn };
}

/* ---------------- dates ---------------- */

export function datesView(k: CoBook) { const rows = k.dates(); return { rows, ...datesOpen(rows), /** day = the last one that is written down, too old for the rule of today */ kyc: kycOpen(k.datesIn).map((p) => ({ id: p.id, name: p.name, day: p.dir?.kyc ?? "" })), born: !!k.paper.co.born }; }

/* ---------------- people ---------------- */

export type PersonView = Person & { n: number; bp: number };
export function peopleView(k: CoBook) {
  const { c, co, today } = k.paper, held = new Map(holdersOn(c, today).map((h) => [h.p.id, h])), all = totalOn(c.moves, today), v = k.facts(k.years[0]);
  return { people: c.people.map((p): PersonView => ({ ...p, n: held.get(p.id)?.n ?? 0, bp: held.get(p.id)?.bp ?? 0 })).sort((a, b) => Number(!!b.dir && !b.dir.to) - Number(!!a.dir && !a.dir.to) || b.n - a.n || (a.name < b.name ? -1 : 1)), moves: [...c.moves].reverse(), total: all, capital: all * co.face, booked: v.booked, face: co.face, first: co.born || k.x.b.setup.begin };
}

/* ---------------- meetings ---------------- */

export type MeetCard = { id: string; kind: Meet; say: Say; no: string; day: string; held: boolean; kept: boolean; warn: number };
const cardOf = (k: CoBook, m: Meeting): MeetCard => ({ id: m.id, kind: m.kind, say: m.kind !== "board" && k.paper.co.opc ? w("Resolution of the member", "Member का resolution") : MEETS[m.kind], no: m.no, day: m.day, held: m.held, kept: !!m.kept, warn: checkMeeting(k.paper, m).length });
export type Fresh = { no: string; items: Item[]; y: number; due: string };
export function meetView(k: CoBook, asked: number | null) {
  const { c, co, today } = k.paper, has = (y: number) => !!agmOf(c, y), all = [...k.years, fyOf(k.x.b.setup.begin) - 1], last = all.filter((y) => fyEnd(y) < today && (!co.born || fyEnd(y) > co.born)), y = asked !== null && all.includes(asked) && !has(asked) ? asked : last.find((n) => !has(n)) ?? all.find((n) => !has(n)) ?? k.years[0];
  const one = (kind: Meet): Fresh => ({ no: nextNo(c, kind, today, co.born, y), items: agendaFor(kind, today, y, k.paper, (n) => appoints(k.datesIn, n)), y: kind === "agm" ? y : 0, due: kind === "agm" ? agmDue(co.born, y, agmOf(c, y - 1)?.day ?? "") : "" });
  return { list: [...c.meetings].reverse().map((m) => cardOf(k, m)), people: c.people.map((p) => ({ id: p.id, name: p.name, dir: p.dir ? { from: p.dir.from, to: p.dir.to } : null })), moves: c.moves, fresh: { board: one("board"), agm: one("agm"), egm: one("egm") }, /** years whose accounts can be laid before the members, and whether their meeting is written down */ laid: all.map((n) => ({ y: n, has: has(n) })), opc: co.opc, office: co.office };
}
export function meetingView(k: CoBook, id: string) {
  const m = k.paper.c.meetings.find((o) => o.id === id); if (!m) return null;
  return { m, card: cardOf(k, m), warn: checkMeeting(k.paper, m), papers: papersOf(k.paper, m).flatMap((p) => { const doc = meetingDoc(k.paper, m, p); return doc ? [{ k: p, doc, gaps: gapsOf(doc) }] : []; }) };
}
export const meetingPaper = (k: CoBook, id: string, p: PaperKind): Doc | null => { const m = k.paper.c.meetings.find((o) => o.id === id); return m ? meetingDoc(k.paper, m, p) : null; };

/* ---------------- the report of a year ---------------- */

const gapsIn = (bs: Block[]) => [...new Set(bs.flatMap(textsOf).flatMap((s) => runsOf(s).filter((r) => r.gap).map((r) => r.s)))];
export function reportView(k: CoBook, y: number) {
  const v = k.facts(y), t: CoYear = v.t, doc = reportDoc(v, k.paper);
  return { t, small: v.small, short: v.small.yes || v.co.opc, over: v.over, parts: reportParts(v, k.paper).map((r) => ({ k: r.k, title: r.title, own: r.own, blocks: r.blocks, gaps: gapsIn(r.blocks) })), gaps: gapsOf(doc), ratios: moved(ratiosOf(v, k.final)).map((r) => ({ k: r.k, name: r.name, now: ratioText(r, r.now), was: ratioText(r, r.was), why: r.why })), pay: v.dirs.map((p) => ({ id: p.id, name: p.name, ...payOf(v, p) })), shares: v.shares.close, ready: v.over };
}

/* ---------------- the forms ---------------- */

const slim = (s: Sheets) => ({ missing: s.missing, tables: s.reports.map((r) => shortOf(r, 120)) });
export function formsView(k: CoBook, y: number) { const v = k.facts(y); return { form: returnForm(v), over: v.over, aoc4: slim(aoc4Sheets(v, k.paper)), mgt7: slim(mgt7Sheets(v, k.paper)) }; }

/* ---------------- the company ---------------- */

export function aboutView(k: CoBook) { const v = k.facts(k.years[0]); return { co: k.paper.co, name: k.x.head.prefs.legal, pan: k.paper.pan, loans: v.loans.map((l) => ({ key: l.key, name: l.name, lender: l.lender, guess: l.guess, now: l.now })) }; }
