// What the TDS page shows (docs/ca-books.md): what is to be done now, the register, the challans, the quarters, the people. Made from the
// books and the kept rows by lib/books-tds.ts; nothing is added up here a second time. Pure. Tested in books-tds-server.test.mjs.
import { accOf, balancesOn, balOf, isMoneyAcc, panOf, type Entry, type Say } from "@/lib/books";
import { fyEnd, fyName, fyOf, fyStart, isDay } from "@/lib/books-assets";
import { TDS_121, TDS_FROM } from "@/lib/books-law";
import type { Report } from "@/lib/books-report";
import type { Head, Loaded } from "@/lib/books-server";
import { NO_TDS, yearsOf, type TdsPrefs } from "@/lib/books-setup";
import {
  certificateDue, cutsOf, dueOf, filedKey, itemOf, kindName, kindOf, limitSay, owedOf, payeeAt, payeesOf, payerOf, QUARTERS, quarterSpan, rateFor, salaryWatch, salesOf, statementDue, statementsOf, taxOfBase, taxOnTop, watchOf,
  type Challan, type Cut, type Filed, type FiledMap, type Item, type Pay, type Payee, type Payees, type Payer, type Quarter, type Statement, type TdsFlag, type TdsForm, type TdsHow, type TdsRow, type Watch, type Watcher, type WItem,
} from "@/lib/books-tds";
import { challanReport, fileStops, form141Report, FORM_SAY, hasFile, registerReport, statementReport, type FilePayer } from "@/lib/books-tds-file";
import type { MsSetup } from "@/lib/mobile";

const say = (en: string, hi: string): Say => ({ en, hi }), obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>, sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0);
/** At most so many payments of one person at once; the next ones come when these are written. */
export const TDS_MOST = 60;

export type TdsBook = { x: Loaded; today: string; prefs: TdsPrefs; payees: Payees; rows: TdsRow[]; challans: Challan[]; /** of all years */ cuts: Cut[]; /** what was worked out already */ years: Map<number, YearBook> };
export function bookOf(x: Loaded, challans: Challan[]): TdsBook {
  const { b, facts, head } = x, rows = facts.tds ?? []; return { x, today: b.today, prefs: head.prefs.tds ?? NO_TDS, payees: payeesOf(b, head.parties, head.accounts), rows, challans, cuts: cutsOf(b, rows, facts.slips, head.parties, challans), years: new Map() };
}
/** Years the page knows: from the new Act on, the newest first. */
export const tdsYears = (t: Pick<TdsBook, "x" | "today">) => yearsOf(t.x.b.setup.begin, t.today).filter((y) => y >= fyOf(TDS_FROM));
const yearData = (h: Head, y: number) => obj(h.years.find((r) => r.year === y)?.data);
/** Sales of the year before: from the books, else as typed for last year's profit and loss, else as asked on this page. */
export function lastSales(x: Loaded, y: number): { paise: number | null; typed: boolean } {
  const whole = salesOf(x.b, y - 1); if (whole !== null) return { paise: whole, typed: false };
  const d = yearData(x.head, y - 1), n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null); return { paise: n(d.turn) ?? n(obj(d.pl).revenue), typed: true };
}
export function filedOf(h: Head, y: number): FiledMap {
  const out: FiledMap = {}; for (const [k, v] of Object.entries(obj(yearData(h, y).tds))) { const f = obj(v); if (/^1(38|40|43)-q[1-4]$/.test(k) && isDay(f.day)) out[k] = { day: f.day, token: String(f.token ?? ""), by: String(f.by ?? ""), n: Number(f.n) || 0, tax: Number(f.tax) || 0 }; } return out;
}
export type YearBook = { y: number; payer: Payer; w: Watcher } & ReturnType<typeof watchOf>;
export function yearBook(t: TdsBook, y: number): YearBook {
  const had = t.years.get(y); if (had) return had; const { b, head } = t.x, payer = payerOf(b.setup.entity, lastSales(t.x, y).paise, t.prefs.prof), w: Watcher = { b, payer, payees: t.payees, moved: head.moves, no: t.prefs.no, rows: t.rows }, out: YearBook = { y, payer, w, ...watchOf(w, head.accounts, y) }; t.years.set(y, out); return out;
}

/** Would last year's sales change anything? Only then they are asked for: one owner with a payment on which a larger shop keeps back TDS, or
 *  a firm that buys for more than the limit from one seller. */
function salesMatter(t: TdsBook, v: YearBook): boolean {
  if (!v.payer.ask) return false; const all = watchOf({ ...v.w, payer: { ...v.payer, must: true, goods: true } }, t.x.head.accounts, v.y);
  return all.groups.some((g) => g.over && !g.abroad && (!v.payer.must || g.kind === "goods")) || (!v.payer.must && all.unknown.length > 0);
}

/* ---------------- one payment ---------------- */

export const codeOf = (kind: string, type: Payee["type"]) => { const c = kindOf(kind)?.code; return c ? (type === "own" ? c.own : c.other) : ""; };
/** What can have been done with a payment. A way that would change what is locked is left out. */
export function howsFor(i: Item, e: Entry | undefined, x: { flag: TdsFlag; bp: number; code: string; shut: boolean }): TdsHow[] {
  if (i.has) return ["book", "skip"]; if (x.flag === "T" || (x.flag === "A" && !x.bp)) return ["none", "skip"];
  const pays = !!e?.lines.some((l) => l.p < 0 && isMoneyAcc(l.acc)), top = i.src === "expense" || i.src === "hand";
  return [...(pays && !x.shut ? (["in"] as const) : []), ...(pays && top ? (["on"] as const) : []), "due", ...(TDS_121.includes(x.code) ? (["none"] as const) : []), "skip"];
}
/** The day a tax that was not kept back at once is written on: the day it had to be, while its deposit is not late yet; else today. */
export const cutDayFor = (since: string, form: TdsForm, free: string, today: string) => (since >= free && since <= today && dueOf(since, form) >= today ? since : today);
export type CutItem = Pick<WItem, "id" | "day" | "note" | "paise" | "base" | "on" | "since" | "bp" | "tax" | "flag"> & { acc: Say; /** the tax when what is written is what was paid */ top: number; hows: TdsHow[]; when: string; has: number };
export type Found = { i: WItem; p: Payee; kind: string; view: CutItem };
export function cutItem(t: TdsBook, i: WItem, free: string): CutItem {
  const { b } = t.x, e = b.entries.find((r) => r.id === i.id), a = accOf(b, i.acc), k = kindOf(i.kind), type = payeeAt(b, t.payees, i.payee).type, on = i.on > 0 ? i.on : i.base;
  return { id: i.id, day: i.day, note: i.note, paise: i.paise, base: i.base, on: i.on, since: i.since, bp: i.bp, tax: i.has || taxOfBase(on, i.bp), top: taxOnTop(on, i.bp), flag: i.flag, has: i.has, acc: { en: a.en, hi: a.hi }, hows: howsFor(i, e, { flag: i.flag, bp: i.bp, code: codeOf(i.kind, type), shut: i.day < free }), when: cutDayFor(i.since, k?.form === "141" ? "141" : "140", free, t.today) };
}
/** Any payment of the books, watched or not; with another kind it stands by itself, without the limits of the year. */
export function findItem(t: TdsBook, id: string, free: string, kind = ""): Found | null {
  const { b, head } = t.x, e = b.entries.find((r) => r.id === id), asset = id.startsWith("asset:") ? head.accounts.find((a) => `asset:${a.id}` === id) : undefined, day = e?.day ?? String(asset?.data.bought ?? ""); if (!day || day < TDS_FROM) return null;
  const yb = yearBook(t, fyOf(day)), seen = yb.groups.flatMap((g) => g.items).find((i) => i.id === id), done = (i: WItem): Found => ({ i, p: payeeAt(b, t.payees, i.payee), kind: i.kind, view: cutItem(t, i, free) });
  if (seen && (!kind || kind === seen.kind)) return done(seen); const bare: Item | null = seen ?? (e ? itemOf(e, yb.w, true) : null); if (!bare) return null;
  const own = kind || bare.kind, k = kindOf(own), p = payeeAt(b, t.payees, bare.payee), r = k ? rateFor(k, p, day) : { bp: 0, flag: "" as const, cert: "" }; return done({ ...bare, kind: own, on: 0, since: day, ...r, tax: 0, open: !bare.row });
}

/* ---------------- what is to be done ---------------- */

export type GroupView = Pick<Watch, "payee" | "name" | "pan" | "abroad" | "kind" | "sum" | "cut" | "todo"> & { key: string; y: number; wait: string; say: Say; at: string; limit: Say; form: TdsForm; n: number; items: CutItem[] };
const groupView = (t: TdsBook, y: number, g: Watch, free: string): GroupView => {
  const k = kindOf(g.kind), open = g.items.filter((i) => i.open); return { key: `${y}\n${g.key}`, y, payee: g.payee, name: g.name, pan: g.pan, abroad: g.abroad, kind: g.kind, sum: g.sum, cut: g.cut, todo: g.todo, wait: g.wait ?? "", say: kindName(g.kind), at: k?.at ?? "", limit: k ? limitSay(k) : say("", ""), form: k?.form ?? "140", n: open.length, items: open.slice(0, TDS_MOST).map((i) => cutItem(t, i, free)) };
};
export type Unnamed = { y: number; acc: string; name: Say; kind: string; say: Say; limit: Say; n: number; sum: number; ids: { id: string; day: string; paise: number; note: string }[] };
export type FixRow = { id: string; why: "lost" | "changed" | "pan"; name: string; day: string; tax: number; say: Say; was: number; now: number; /** on a challan: that comes first */ tied: boolean };
export type OwedView = { key: string; form: TdsForm; co: boolean; month: string; due: string; late: boolean; tax: number; interest: number; rows: { id: string; name: string; tax: number; code: string; day: string; cut_day: string }[] };
export type StatView = { y: number; q: Quarter; form: TdsForm; say: Say; from: string; to: string; due: string; n: number; paid: number; tax: number; deposited: number; challans: number; filed: Filed | null; /** something came to it, or went, after it was filed */ changed: boolean; fee: number; over: boolean; late: boolean; /** the text file can be made in this app at all */ file: boolean; stops: Say[]; last: string };
export type Loose = { id: string; day: string; paise: number; who: string; tcs: boolean };
export type Todo = {
  /** the year whose sales are asked for, null = known */ ask: number | null; small: boolean; last: number | null; typed: boolean; groups: GroupView[]; later: GroupView[]; abroad: { name: string; sum: number }[]; unnamed: Unnamed[]; pay: (Pay & { pan: string })[]; owed: OwedView[]; statements: StatView[];
  fix: FixRow[]; loose: Loose[]; gap: { books: number; register: number } | null; tan: boolean; pans: { party: string; name: string }[];
};
/** Money that was entered as TDS paid in, without the numbers of its challan. */
export function looseOf(t: TdsBook): Loose[] {
  const tied = new Set(t.challans.flatMap((c) => [c.entry, c.voucher_id ? `voucher:${c.voucher_id}` : ""]));
  return t.x.b.entries.filter((e) => e.day >= TDS_FROM && e.src !== "tds" && !tied.has(e.id)).flatMap((e) => { const p = sum(e.lines.filter((l) => l.p > 0 && (l.acc === "tds_pay" || l.acc === "tcs_pay")).map((l) => l.p)); return p > 0 ? [{ id: e.id, day: e.day, paise: p, who: e.who || e.note, tcs: e.lines.some((l) => l.p > 0 && l.acc === "tcs_pay") }] : []; });
}
/** What stands on the two accounts "to deposit" beside what this page knows. Salaries stand in the books from their slip on, so they are left out on both sides. */
export function gapOf(t: TdsBook, loose: Loose[]): Todo["gap"] {
  const { b } = t.x, from = b.setup.begin > TDS_FROM ? b.setup.begin : TDS_FROM, before = balancesOn(b, from), two = ["tds_pay", "tcs_pay"], start = sum(two.map((k) => balOf(before, k)));
  const books = -(start + sum(b.entries.filter((e) => e.day >= from && e.day <= t.today && e.src !== "salary").flatMap((e) => e.lines.filter((l) => two.includes(l.acc)).map((l) => l.p))));
  const register = -start + sum(t.cuts.filter((c) => c.form !== "138" && c.row && !b.lost.includes(c.row.id)).map((c) => c.tax)) - sum(t.challans.map((c) => c.tax_paise)) - sum(loose.map((l) => l.paise)); return books === register ? null : { books, register };
}
export function fixesOf(t: TdsBook): FixRow[] {
  const { b, head } = t.x, at = new Map(t.cuts.map((c) => [c.id, c.challan])), w: Watcher = { b, payer: payerOf("firm", 0, false), payees: t.payees, moved: head.moves, no: [], rows: [] }, by = new Map(b.entries.map((e) => [e.id, e]));
  return t.rows.flatMap((r): FixRow[] => {
    const e = by.get(r.entry), now = e ? (r.entry.startsWith("asset:") ? Number(head.accounts.find((a) => `asset:${a.id}` === r.entry)?.data.cost) || 0 : itemOf(e, w, true)?.paise ?? 0) : 0, was = r.data.of ?? now, base = { id: r.id, name: r.name, day: r.day, tax: r.tax_paise, say: kindName(r.kind), was, now, tied: !!at.get(`tds:${r.id}`) };
    if (b.lost.includes(r.id)) return [{ ...base, why: "lost" }]; if (r.entry && was !== now && r.how !== "skip") return [{ ...base, why: "changed" }]; return r.flag === "C" && r.how !== "got" && payeeAt(b, t.payees, r.party).pan ? [{ ...base, why: "pan" }] : [];
  });
}
export function lastToken(h: Head, form: TdsForm, y: number, q: Quarter): string {
  for (let yy = y, k = q - 1; yy >= fyOf(TDS_FROM); yy--, k = 4) for (const f = filedOf(h, yy); k >= 1; k--) { const t = f[filedKey(form, k as Quarter)]?.token; if (t) return t; } return "";
}
type Shop = Pick<MsSetup, "gstin" | "shopName" | "stateCode" | "phone">;
/** What the owner wrote for the statements; the state and the phone of the shop stand there until something else is written. */
export const payerPrefs = (t: TdsBook, ms: Shop) => ({ ...t.prefs, state: t.prefs.state || ms.stateCode, phone: t.prefs.phone || (/([6-9]\d{9})$/.exec(ms.phone.replace(/\D/g, ""))?.[1] ?? "") });
export const filePayer = (t: TdsBook, ms: Shop): FilePayer => { const p = t.x.head.prefs; return { ...payerPrefs(t, ms), tan: p.tan, pan: p.pan || panOf(ms.gstin), name: p.legal || ms.shopName, entity: t.x.b.setup.entity, gstin: ms.gstin }; };
/** Statements of one quarter, or of all four, whose quarter has begun. */
export function statsOf(t: TdsBook, ms: Shop, y: number, only?: Quarter): StatView[] {
  const filed = filedOf(t.x.head, y), p = filePayer(t, ms);
  return QUARTERS.filter((q) => (!only || q === only) && quarterSpan(y, q).from <= t.today).flatMap((q) => statementsOf(t.cuts, t.challans, filed, y, q, t.today).map((s): StatView => ({
    y, q, form: s.form, say: FORM_SAY[s.form], from: s.from, to: s.to, due: s.due, n: s.rows.length, paid: s.paid, tax: s.tax, deposited: s.deposited, challans: s.challans.length, filed: s.filed, changed: !!s.filed && (s.filed.n !== s.rows.length || s.filed.tax !== s.tax), fee: s.fee, over: s.to < t.today, late: !s.filed && s.due < t.today, file: hasFile(s), stops: fileStops(s, p, t.today), last: lastToken(t.x.head, s.form, y, q),
  })));
}
export const statementOf = (t: TdsBook, y: number, q: Quarter, form: TdsForm): Statement | undefined => statementsOf(t.cuts, t.challans, filedOf(t.x.head, y), y, q, t.today).find((s) => s.form === form);
export const owedView = (t: TdsBook): OwedView[] => owedOf(t.cuts, t.today).map(({ rows, ...o }) => ({ ...o, rows: rows.map((r) => ({ id: r.id, name: r.name, tax: r.tax, code: r.code, day: r.day, cut_day: r.cut_day })) }));
export function todoOf(t: TdsBook, ms: Shop, free: string): Todo {
  const { b, facts, head } = t.x, ys = tdsYears(t).map((y) => yearBook(t, y)), now = ys[0], y = now?.y ?? fyOf(t.today), last = lastSales(t.x, y), loose = looseOf(t), open = ys.flatMap((v) => v.groups.filter((g) => !g.abroad && g.items.some((i) => i.open)).map((g) => groupView(t, v.y, g, free)));
  const pan = (party: string) => head.parties.find((p) => p.side === "e" && b.now.e(p.key) === party)?.pan ?? "", unfiled = t.cuts.some((c) => c.form !== "141");
  return {
    ask: now && salesMatter(t, now) ? y - 1 : null, small: !!now && !now.payer.must, last: last.paise, typed: last.typed, groups: open.filter((g) => !g.wait), later: open.filter((g) => g.wait),
    abroad: ys.flatMap((v) => v.groups.filter((g) => g.abroad && g.items.some((i) => !i.row)).map((g) => ({ name: g.name, sum: g.sum }))),
    unnamed: ys.flatMap((v) => v.unknown.map((u): Unnamed => { const a = accOf(b, u.acc), k = kindOf(u.kind); return { y: v.y, acc: u.acc, name: { en: a.en, hi: a.hi }, kind: u.kind, say: kindName(u.kind), limit: k ? limitSay(k) : say("", ""), n: u.n, sum: u.sum, ids: u.ids.slice(0, TDS_MOST) }; })),
    pay: now ? salaryWatch(b, facts.slips, now.y).filter((p) => p.left > 0 && p.month > p.last + 100_00).map((p) => ({ ...p, pan: pan(p.party) })) : [], owed: owedView(t), statements: ys.flatMap((v) => statsOf(t, ms, v.y)).filter((s) => s.over && s.n > 0 && (!s.filed || s.changed)),
    fix: fixesOf(t), loose, gap: gapOf(t, loose), tan: unfiled && !head.prefs.tan, pans: [...new Map(t.cuts.filter((c) => c.form === "138" && !c.pan).map((c) => [c.party, { party: c.party, name: c.name }])).values()],
  };
}
/** How many things wait, for the line on the first page of the books. */
export const todoCount = (d: Todo) => (d.ask !== null ? 1 : 0) + d.groups.length + d.unnamed.length + d.pay.length + d.owed.length + d.statements.length + d.fix.length + d.loose.length + (d.gap ? 1 : 0);

/* ---------------- register, challans, people ---------------- */

export type RegRow = Pick<Cut, "id" | "form" | "day" | "cut_day" | "name" | "pan" | "code" | "paise" | "bp" | "tax" | "flag" | "cert" | "entry"> & { say: Say; how: TdsHow | "slip"; note: string; by: string; challan: string; no: string };
export function registerOf(t: TdsBook, y: number): RegRow[] {
  const by = new Map(t.challans.map((c) => [c.id, c])), one = (c: Cut): RegRow => { const ch = by.get(c.challan); return { id: c.id, form: c.form, day: c.day, cut_day: c.cut_day, name: c.name, pan: c.pan, code: c.code, paise: c.paise, bp: c.bp, tax: c.tax, flag: c.flag, cert: c.cert, entry: c.entry, say: kindName(c.kind), how: c.row?.how ?? "slip", note: c.row?.note ?? "", by: c.row?.created_by_name ?? "", challan: c.challan, no: ch ? [ch.serial, ch.day].filter(Boolean).join(" · ") : "" }; };
  const skipped = t.rows.filter((r) => r.how === "skip").map((r): Cut => ({ id: `tds:${r.id}`, form: "140", co: false, party: r.party, name: r.name, pan: r.pan, type: r.type, kind: r.kind, code: "", day: r.day, cut_day: r.cut_day, paise: r.base_paise, bp: 0, tax: 0, flag: "", cert: "", entry: r.entry, challan: "", row: r }));
  return [...t.cuts, ...skipped].filter((c) => fyOf(c.day) === y).map(one).sort((a, z) => (a.day > z.day ? -1 : a.day < z.day ? 1 : a.id < z.id ? -1 : 1));
}
export type ChallanView = Omit<Challan, "covers" | "created_at" | "created_by_name"> & { by: string; rows: { id: string; name: string; tax: number; day: string }[]; /** of its tax, not used by any row */ rest: number; co: boolean };
export function challansOf(t: TdsBook, y: number): ChallanView[] {
  return t.challans.map((c): ChallanView & { in: boolean } => { const rows = t.cuts.filter((r) => r.challan === c.id); return { id: c.id, day: c.day, bsr: c.bsr, serial: c.serial, tax_paise: c.tax_paise, interest_paise: c.interest_paise, fee_paise: c.fee_paise, other_paise: c.other_paise, minor: c.minor, form: c.form, entry: c.entry, voucher_id: c.voucher_id, note: c.note, by: c.created_by_name, rows: rows.map((r) => ({ id: r.id, name: r.name, tax: r.tax, day: r.cut_day })), rest: c.tax_paise - sum(rows.map((r) => r.tax)), co: rows.some((r) => r.co), in: fyOf(c.day) === y || rows.some((r) => fyOf(r.day) === y) }; })
    .filter((c) => c.in).map(({ in: _in, ...c }) => { void _in; return c; }).sort((a, z) => (a.day > z.day ? -1 : 1));
}
export type PersonView = Pick<Payee, "key" | "name" | "phone" | "gstin" | "pan" | "type" | "kind" | "heads" | "few" | "abroad" | "cert"> & { side: "s" | "e" | "partner"; year: number; cut: number; lines: { say: Say; sum: number; limit: Say; over: boolean }[] };
export function peopleOf(t: TdsBook, y: number): PersonView[] {
  const { b, facts, head } = t.x, yb = yearBook(t, y), out = new Map<string, PersonView>(), put = (p: Payee, side: PersonView["side"]) => { const had = out.get(p.key); if (had) return had; const v: PersonView = { side, key: p.key, name: p.name, phone: p.phone, gstin: p.gstin, pan: p.pan, type: p.type, kind: p.kind, heads: p.heads, few: p.few, abroad: p.abroad, cert: p.cert, year: 0, cut: 0, lines: [] }; out.set(p.key, v); return v; };
  for (const p of t.payees.values()) if (p.key.startsWith("partner:") || p.kind || p.heads.length || p.cert || p.abroad || p.few || head.parties.some((r) => r.side === "s" && r.pan && b.now.s(r.key) === p.key)) put(p, p.key.startsWith("partner:") ? "partner" : "s");
  for (const g of yb.groups) { const v = put(payeeAt(b, t.payees, g.payee), g.payee.startsWith("partner:") ? "partner" : "s"), k = kindOf(g.kind); if (!v.name) v.name = g.name; v.year += g.sum; v.cut += g.cut; if (k) v.lines.push({ say: kindName(g.kind), sum: g.sum, limit: limitSay(k), over: g.over }); }
  for (const s of salaryWatch(b, facts.slips, y)) out.set(`e|${s.party}`, { side: "e", key: s.party, name: s.name, phone: "", gstin: "", pan: head.parties.find((p) => p.side === "e" && b.now.e(p.key) === s.party)?.pan ?? "", type: "own", kind: "", heads: [], few: false, abroad: false, cert: null, year: s.year, cut: s.cut, lines: [] });
  return [...out.values()].sort((a, z) => z.year - a.year || (a.name < z.name ? -1 : 1));
}
/** Last days of this year's quarters: for the money, the statements and the certificates. */
export const yearDates = (y: number): { q: Quarter; statement: string; certificate: string }[] => QUARTERS.map((q) => ({ q, statement: statementDue(y, q), certificate: certificateDue(y, q) }));

/* ---------------- files ---------------- */

/** One table of the page for Excel or print: the year's register with its challans, the statement of a quarter, or what goes into Form 141. */
export function tdsReports(t: TdsBook, a: { what: string; y: number; q: Quarter; form: TdsForm }): { parts: Report[]; name: string } | null {
  const from = fyStart(a.y), to = fyEnd(a.y), year = fyName(a.y);
  if (a.what === "tds") return { parts: [registerReport(t.cuts, t.challans, from, to), challanReport(t.challans, t.cuts, from, to)], name: `TDS register ${year}` };
  if (a.what === "tds141") return { parts: [form141Report(t.cuts, t.challans, from, to)], name: `Form 141 ${year}` };
  const s = a.what === "tdsq" ? statementOf(t, a.y, a.q, a.form) : undefined; return s?.rows.length ? { parts: [statementReport(s, a.y)], name: `Form ${a.form} Q${a.q} ${year}` } : null;
}
/** Everything of a year, each with a short name, for the year's file; empty when there was no TDS. */
export function tdsOfYear(t: TdsBook, y: number): { name: string; part: Report }[] {
  const from = fyStart(y), to = fyEnd(y), mine = t.cuts.filter((c) => c.day >= from && c.day <= to); if (!mine.length && !t.challans.some((c) => c.day >= from && c.day <= to)) return [];
  const stats = QUARTERS.flatMap((q) => statementsOf(t.cuts, t.challans, {}, y, q, t.today).filter((s) => s.rows.length).map((s) => ({ name: `Form ${s.form} Q${q}`, part: statementReport(s, y) })));
  return [{ name: "Register", part: registerReport(t.cuts, t.challans, from, to) }, { name: "Challans", part: challanReport(t.challans, t.cuts, from, to) }, ...stats, ...(mine.some((c) => c.form === "141") ? [{ name: "Form 141", part: form141Report(t.cuts, t.challans, from, to) }] : [])];
}
/** What a payment can be, for a list to choose from. */
export const kindSays = (co: boolean, forms: ("140" | "141")[]): { key: string; say: Say; form: string }[] => (["contract", "transport", "fees", "technical", "royalty", "director", "rent", "machine", "commission", "interest", "goods", "gift", "dividend", "rent141", "work141", "property"] as const).flatMap((key) => { const k = kindOf(key); return k && forms.includes(k.form) && (co || !k.co) ? [{ key, say: kindName(key), form: k.form }] : []; });
