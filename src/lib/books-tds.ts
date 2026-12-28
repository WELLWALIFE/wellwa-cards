// TDS and TCS of the books (docs/ca-books.md): who has to deduct, which payments of the year pass a limit, how much is to be kept back,
// what is to be deposited by which day, and what stands in the statement of a quarter. Pure. The payments are the entries of lib/books.ts,
// every rate, limit and date is in lib/books-law.ts. A deduction is written once (table ms_book_tds); the engine puts it on the entry it
// belongs to. The app prepares; the owner deposits and files, the CA checks. Paise. Tested in books-tds.test.mjs.
import { accOf, between, COUNTER, isMoneyAcc, isOwn, nameKey, panOf, slipMonth, type BookAccount, type Books, type Entity, type Entry, type Facts, type PartnerData, type Say } from "@/lib/books";
import { addDays, addMonthsTo, fyEnd, fyOf, fyStart } from "@/lib/books-assets";
import { SALARY_CODE, tcsNoPan, TCS_KINDS, TDS_DATES, TDS_FEE, TDS_FROM, TDS_FROM_LIMIT, TDS_KINDS, TDS_TURNOVER, type TdsKind } from "@/lib/books-law";
import { okPan } from "@/lib/books-setup";
import { SALARY_FREE, salaryTax } from "@/lib/books-tax";
import { dueOf, interestOf, type TdsForm } from "@/lib/books-tds-dates";

export { dueOf, interestOf, monthsTouched } from "@/lib/books-tds-dates";
export type { TdsForm } from "@/lib/books-tds-dates";

const say = (en: string, hi: string): Say => ({ en, hi });
const rs = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
export const kindOf = (key: string): TdsKind | undefined => TDS_KINDS.find((k) => k.key === key);
export const tcsOf = (key: string) => TCS_KINDS.find((k) => k.key === key);
export const kindName = (key: string): Say => kindOf(key) ?? tcsOf(key) ?? (key === "salary" ? say("Salary", "Salary") : say(key, key));

/* ---------------- what is kept ---------------- */

/** own = a person or HUF, co = a company, other = a firm, LLP, trust … */
export type PayeeType = "own" | "co" | "other";
export type Cert = { no: string; bp: number; from: string; to: string };
/** in: the entry is the whole bill, less money went out · on: the entry is what was paid, the tax comes on top · due: taken off what the
 *  payee gets, or the payee gives it back · book: an entry by hand has it already · none: nothing to keep back, but reported · skip: no
 *  TDS here, not reported · got: TCS from a buyer (lib/books-tds-book.ts puts them into the books) */
export type TdsHow = "in" | "on" | "due" | "book" | "none" | "skip" | "got";
export const TDS_HOW: TdsHow[] = ["in", "on", "due", "book", "none", "skip", "got"];
/** A: certificate for a lower rate · B: declaration Form 121 · C: no PAN · T: transporter with ten or fewer vehicles */
export type TdsFlag = "" | "A" | "B" | "C" | "T";
export type TdsRow = {
  id: string; /** the bill or payment; for one that passes a limit only together with later ones: the day the limit was passed */ day: string; /** the day the tax was kept back */ cut_day: string; /** the entry in the books, "" = typed by hand */ entry: string;
  /** a supplier's key, or "partner:<id>"; for TCS a customer's */ party: string; name: string; pan: string; type: PayeeType; kind: string; code: string;
  base_paise: number; rate_bp: number; tax_paise: number; flag: TdsFlag; cert: string; how: TdsHow; note: string;
  data: { /** the account on the other side of the tax, when it is not the person's own */ acc?: string; /** of it on the purchase's own balance */ adj?: number; /** what the payment was when this was written */ of?: number }; ca?: boolean; created_at: string; created_by_name: string;
};
/** A deposit: the bank's branch (BSR code) and the challan's number are on its receipt. `covers`: whose tax is in it (Cut.id). */
export type Challan = { id: string; day: string; bsr: string; serial: string; tax_paise: number; interest_paise: number; fee_paise: number; other_paise: number; minor: "200" | "400"; form: TdsForm; covers: string[]; entry: string; voucher_id: string | null; note: string; created_at: string; created_by_name: string };

/* ---------------- the person who is paid ---------------- */

export type Payee = { key: string; name: string; phone: string; gstin: string; pan: string; type: PayeeType; /** what this person is always paid for */ kind: string; /** expenses that always go to this person */ heads: string[]; /** transporter: ten or fewer vehicles, declared, with PAN */ few: boolean; /** lives abroad: the CA's */ abroad: boolean; cert: Cert | null };
export type PartyLike = { side: string; key: string; name: string; phone: string; gstin: string; pan: string; data: Record<string, unknown> };
/** The fourth letter of a PAN says who has it. */
export const typeOfPan = (pan: string): PayeeType | null => (!okPan(pan) ? null : /[PH]/.test(pan[3]) ? "own" : pan[3] === "C" ? "co" : "other");
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
const TYPES = ["own", "co", "other"];
export function payeeFrom(key: string, r: Partial<PartyLike>): Payee {
  const t = obj(r.data?.tds), pan = r.pan || panOf(r.gstin ?? "") || (key.startsWith("p:") ? key.slice(2) : ""), c = obj(t.cert);
  return {
    key, name: r.name ?? "", phone: r.phone ?? "", gstin: r.gstin ?? "", pan: okPan(pan) ? pan : "", type: typeOfPan(pan) ?? (TYPES.includes(String(t.type)) ? (t.type as PayeeType) : "own"), kind: kindOf(String(t.kind)) ? String(t.kind) : "",
    heads: Array.isArray(t.heads) ? t.heads.filter((h): h is string => typeof h === "string" && h in HEAD_KIND) : [], few: t.few === true, abroad: t.abroad === true, cert: typeof c.no === "string" && c.no ? { no: c.no, bp: Number(c.bp) || 0, from: String(c.from ?? ""), to: String(c.to ?? "") } : null,
  };
}
export type Payees = Map<string, Payee>;
/** Everybody with tax details, and the partners. Somebody else is made from what the books know (payeeAt). */
export function payeesOf(b: Books, rows: PartyLike[], accounts: BookAccount[]): Payees {
  // Somebody known under an older key too (a name, before the PAN was there): what was written under today's key counts.
  const out: Payees = new Map(), exact = new Set<string>();
  for (const r of rows) if (r.side === "s") { const key = b.now.s(r.key), p = b.parties.s.get(key), pay = payeeFrom(key, { ...r, name: p?.name || r.name, phone: p?.phone || r.phone, gstin: p?.gstin || r.gstin }), had = out.get(key), own = r.key === key; if (!had || own || (!exact.has(key) && (pay.kind || pay.heads.length || pay.cert))) out.set(key, pay); if (own) exact.add(key); }
  for (const a of accounts) if (a.kind === "partner") { const pan = String((a.data as Partial<PartnerData>).pan ?? ""); out.set(`partner:${a.id}`, payeeFrom(`partner:${a.id}`, { name: a.name, pan, data: { tds: { kind: "partner" } } })); }
  return out;
}
export const payeeAt = (b: Books, ps: Payees, key: string): Payee => { const p = b.parties.s.get(key); return ps.get(key) ?? payeeFrom(key, p ? { name: p.name, phone: p.phone, gstin: p.gstin } : {}); };

/* ---------------- who has to deduct ---------------- */

export type Payer = { /** deducts like a firm */ must: boolean; /** and on goods */ goods: boolean; /** nobody knows last year's sales yet */ ask: boolean; /** last year's sales */ last: number | null; limit: number };
/** A firm, an LLP and a company always; one owner and an HUF only after a year above the limit. */
export function payerOf(entity: Entity, last: number | null, prof: boolean): Payer {
  const limit = prof ? TDS_TURNOVER.profession : TDS_TURNOVER.business, own = isOwn(entity);
  return { must: !own || (last ?? 0) > limit, goods: (last ?? 0) > TDS_TURNOVER.goods, ask: last === null, last, limit };
}
/** Sales and service of a year without GST, less what came back; null = the books do not hold the whole year. */
export function salesOf(b: Books, y: number): number | null {
  if (b.setup.begin > fyStart(y) || fyEnd(y) > b.today) return null; let t = 0;
  for (const e of between(b, fyStart(y), fyEnd(y))) for (const l of e.lines) if (accOf(b, l.acc).g === "sales") t -= l.p; return t;
}

/* ---------------- payments that are watched ---------------- */

/** What an expense usually is, when nobody said more. */
export const HEAD_KIND: Record<string, string> = { rent: "rent", fees: "fees", audit_fee: "fees", commission: "commission", outside: "contract", ads: "contract", upkeep: "contract", freight: "transport", transport: "transport", interest: "interest", partner_salary: "partner", partner_interest: "partner" };
/** One owner below the limit has only these left: rent over 50,000 a month, and very large contracts, fees and commissions. */
const SMALL: Record<string, string> = { rent: "rent141", contract: "work141", transport: "work141", fees: "work141", technical: "work141", commission: "work141", property: "property" };
export type Item = { id: string; day: string; acc: string; payee: string; kind: string; /** as it is written */ paise: number; /** without GST that stands separately */ base: number; /** TDS that an entry by hand has already */ has: number; src: Entry["src"]; who: string; note: string; row: TdsRow | null };
export type Watcher = { b: Books; payer: Payer; payees: Payees; /** the payee chosen for an entry: "to:<id of the expense or voucher>" → key */ moved: Record<string, string>; /** expenses that never have TDS, by the owner's word */ no: string[]; rows: TdsRow[] };

const partnerIn = (e: Entry) => e.lines.find((l) => l.acc.startsWith("partner:"))?.acc ?? "";
function payeeOfExpense(e: Entry, acc: string, w: Watcher): { key: string; sure: boolean } {
  const to = w.moved[`to:${e.id.split(":")[1]}`]; if (to) return { key: to.startsWith("partner:") ? to : w.b.now.s(to), sure: true };
  const who = e.who ? w.b.keyOf.s({ name: e.who }) : ""; if (who && who !== COUNTER) return { key: who, sure: true };
  const note = ` ${nameKey(e.note)} `, named = e.note ? [...w.payees.values()].filter((p) => nameKey(p.name).length > 3 && note.includes(` ${nameKey(p.name)} `)) : []; if (named.length === 1) return { key: named[0].key, sure: true };
  const always = [...w.payees.values()].filter((p) => p.heads.includes(acc)); return { key: always.length === 1 ? always[0].key : "", sure: false };
}
/** Whom a row was written for. */
const payeeOfRow = (r: TdsRow | null, w: Watcher) => (!r?.party ? "" : r.party.startsWith("partner:") ? r.party : w.b.now.s(r.party));
function payeeOfHand(e: Entry, w: Watcher): string { const to = w.moved[`to:${e.id.split(":")[1]}`]; if (to) return to.startsWith("partner:") ? to : w.b.now.s(to); const s = e.lines.find((l) => l.acc === "suppliers" && l.party && l.party !== COUNTER)?.party, who = e.who ? w.b.keyOf.s({ name: e.who }) : ""; return partnerIn(e) || s || (who === COUNTER ? "" : who); }
/** `all`: any payment, also one that is not watched (its kind is "" then), for "TDS on this payment". */
export function itemOf(e: Entry, w: Watcher, all = false): Item | null {
  const base = { id: e.id, day: e.day, src: e.src, who: e.who, note: e.note, has: 0, row: w.rows.find((r) => r.entry === e.id) ?? null }, mine = payeeOfRow(base.row, w);
  if (e.src === "expense") {
    const l = e.lines.find((x) => x.p > 0 && !isMoneyAcc(x.acc)); if (!l) return null; const p = mine ? { key: mine, sure: true } : payeeOfExpense(e, l.acc, w), own = p.key ? payeeAt(w.b, w.payees, p.key).kind : "", kind = base.row?.kind || (p.sure && own) || HEAD_KIND[l.acc] || "";
    return all || (kind && (base.row || p.key || !w.no.includes(l.acc))) ? { ...base, acc: l.acc, payee: p.key, kind, paise: l.p, base: l.p } : null;
  }
  if (e.src === "purchase") {
    const owed = e.lines.find((l) => l.acc === "suppliers"), party = owed?.party ?? "", kind = base.row?.kind || payeeAt(w.b, w.payees, party).kind || (w.payer.goods ? "goods" : ""), net = e.lines.find((l) => l.acc === "purchases")?.p ?? 0;
    return (all || (kind && party !== COUNTER)) && net > 0 ? { ...base, acc: "purchases", payee: party === COUNTER ? mine : party, kind, paise: -(owed?.p ?? 0), base: net } : null;
  }
  if (e.src === "hand") {
    const has = -e.lines.reduce((a, x) => (x.acc === "tds_pay" && x.p < 0 ? a + x.p : a), 0) || 0, ups = e.lines.filter((x) => x.p > 0 && !isMoneyAcc(x.acc)).sort((a, c) => c.p - a.p), l = ups.find((x) => HEAD_KIND[x.acc]) ?? (all || base.row ? ups[0] : undefined); if (!l) return null;
    const payee = mine || payeeOfHand(e, w); if (!all && !payee && !base.row && w.no.includes(l.acc)) return null;
    return { ...base, has, acc: l.acc, payee, kind: base.row?.kind || (payee && !payee.startsWith("partner:") && payeeAt(w.b, w.payees, payee).kind) || HEAD_KIND[l.acc] || "", paise: l.p, base: l.p };
  }
  return null;
}
/** Buildings bought: the only things on which tax is kept back when they are bought. */
function property(w: Watcher, accounts: BookAccount[], from: string, to: string): Item[] {
  return accounts.filter((a) => a.kind === "asset" && ["building", "factory", "home"].includes(String(a.data.cls))).flatMap((a): Item[] => { const day = String(a.data.bought ?? ""), cost = Number(a.data.cost) || 0, id = `asset:${a.id}`; return day >= from && day <= to && day >= w.b.setup.begin ? [{ id, day, acc: id, payee: a.data.vendor ? w.b.keyOf.s({ name: String(a.data.vendor) }) : "", kind: "property", paise: cost, base: cost, has: 0, src: "asset", who: String(a.data.vendor ?? ""), note: a.name, row: w.rows.find((r) => r.entry === id) ?? null }] : []; });
}
export function itemsOf(w: Watcher, accounts: BookAccount[], y: number): Item[] {
  const from = fyStart(y) < TDS_FROM ? TDS_FROM : fyStart(y), to = fyEnd(y), out = [...between(w.b, from, to).map((e) => itemOf(e, w)).filter((i): i is Item => !!i), ...property(w, accounts, from, to)];
  return (w.payer.must ? out : out.map((i) => ({ ...i, kind: i.row?.kind ?? SMALL[i.kind] ?? "" }))).filter((i) => kindOf(i.kind)).sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : 0));
}

/* ---------------- limits, rates, amounts ---------------- */

/** Never less than the exact tax: up to the next whole rupee. */
export const taxOfBase = (base: number, bp: number) => Math.max(0, Math.ceil((base * bp) / 1_000_000 - 1e-6)) * 100;
/** The tax on top of what was paid, so that paid + tax is the whole bill and the tax is right for it. */
export const taxOnTop = (paid: number, bp: number) => (bp >= 10_000 ? 0 : taxOfBase(paid / (1 - bp / 10_000), bp));
export function rateFor(k: TdsKind, p: Pick<Payee, "pan" | "type" | "few" | "cert">, day: string): { bp: number; flag: TdsFlag; cert: string } {
  const usual = p.type === "own" ? k.bp.own : k.bp.other; if (!okPan(p.pan)) return { bp: Math.max(k.noPan, usual), flag: "C", cert: "" };
  if (k.key === "transport" && p.few) return { bp: 0, flag: "T", cert: "" };
  return p.cert && day >= p.cert.from && day <= p.cert.to ? { bp: p.cert.bp, flag: "A", cert: p.cert.no } : { bp: usual, flag: "", cert: "" };
}
export type Part = { /** the tax is on this much of it */ on: number; /** from this day the tax had to be kept back: its own, or the day the limit was passed */ since: string };
/** The day a running sum passes a limit, "" = never. */
const passed = (xs: { day: string; base: number }[], limit: number) => { let run = 0; for (const x of xs) { run += x.base; if (run > limit) return x.day; } return ""; };
/** How much of each payment the tax is on, looking at the whole year. The payments in the order of their days. */
export function taxedParts(k: TdsKind, xs: { day: string; base: number }[]): Part[] {
  const { one, month, year } = k.limit, at = TDS_FROM_LIMIT.includes(k.key), free = one === undefined && month === undefined && year === undefined;
  if (k.excess) { let run = 0; return xs.map((x) => { const had = Math.max(0, run - (year ?? 0)); run += x.base; return { on: Math.max(0, run - (year ?? 0)) - had, since: x.day }; }); }
  const byYear = year === undefined ? "" : passed(xs, year), byMonth = new Map<string, string>(); if (month !== undefined) for (const m of new Set(xs.map((x) => x.day.slice(0, 7)))) byMonth.set(m, passed(xs.filter((x) => x.day.startsWith(m)), month));
  return xs.map((x) => {
    const days = [free || (one !== undefined && (at ? x.base >= one : x.base > one)) ? x.day : "", byYear, byMonth.get(x.day.slice(0, 7)) ?? ""].filter(Boolean).map((d) => (d > x.day ? d : x.day)).sort(); return { on: days.length ? x.base : 0, since: days[0] ?? x.day };
  });
}
export type WItem = Item & Part & { bp: number; tax: number; flag: TdsFlag; cert: string; /** still to be written down */ open: boolean };
export type Watch = { key: string; payee: string; name: string; pan: string; abroad: boolean; kind: string; sum: number; over: boolean; items: WItem[]; /** kept back so far */ cut: number; /** still to keep back */ todo: number; /** Form 141 rent: once, with the last month's rent */ wait?: string };
/** Rent of a small payer is taxed once, for all the months over the limit, with the rent of the last month. */
function rentOnce(items: WItem[], p: Payee, k: TdsKind): void {
  const last = items[items.length - 1], on = items.reduce((a, i) => a + i.on, 0); if (!last) return; const r = rateFor(k, p, last.day), done = items.some((i) => i.row && i.row.how !== "skip");
  for (const i of items) { i.open = false; i.tax = 0; } last.on = on; last.bp = r.bp; last.tax = r.flag === "C" ? Math.min(taxOfBase(on, r.bp), last.paise) : taxOfBase(on, r.bp); last.open = on > 0 && !done && !last.row;
}
export function watchOf(w: Watcher, accounts: BookAccount[], y: number): { groups: Watch[]; /** payments nobody is named for, by kind of expense, when they could pass a limit */ unknown: { acc: string; kind: string; n: number; sum: number; ids: { id: string; day: string; paise: number; note: string }[] }[] } {
  const by = new Map<string, Item[]>(), lost = new Map<string, Item[]>(), put = (m: Map<string, Item[]>, k: string, i: Item) => { const had = m.get(k); if (had) had.push(i); else m.set(k, [i]); };
  for (const i of itemsOf(w, accounts, y)) put(i.payee ? by : lost, i.payee ? `${i.payee}\n${i.kind}` : i.acc, i);
  const groups = [...by].map(([key, list]): Watch => {
    const [payee, kind] = key.split("\n"), k = kindOf(kind) as TdsKind, p = payeeAt(w.b, w.payees, payee), live = list.filter((i) => i.row?.how !== "skip"), parts = taxedParts(k, live);
    const items = live.map((i, n): WItem => { const { on, since } = parts[n], r = rateFor(k, p, since); return { ...i, on, since, ...r, tax: taxOfBase(on, r.bp), open: on > 0 && !i.row && !p.abroad }; }); if (kind === "rent141") rentOnce(items, p, k);
    return { key, payee, name: p.name || list.find((i) => i.who)?.who || payee.replace(/^[a-z]+:/, ""), pan: p.pan, abroad: p.abroad, kind, sum: live.reduce((a, i) => a + i.base, 0), over: parts.some((x) => x.on > 0), items, cut: live.reduce((a, i) => a + (i.row?.tax_paise ?? 0), 0), todo: items.reduce((a, i) => a + (i.open ? i.tax : 0), 0), ...(kind === "rent141" && w.b.today < `${y + 1}-03-01` ? { wait: `${y + 1}-03-31` } : {}) };
  }).filter((g) => g.items.length).sort((a, z) => z.todo - a.todo || Number(z.over) - Number(a.over) || z.sum - a.sum);
  const could = (k: TdsKind, xs: Item[]) => taxedParts(k, xs).some((x) => x.on > 0);
  const unknown = [...lost].filter(([, xs]) => xs.some((i) => !i.row) && could(kindOf(xs[0].kind) as TdsKind, xs)).map(([acc, xs]) => { const open = xs.filter((i) => !i.row); return { acc, kind: xs[0].kind, n: open.length, sum: open.reduce((a, i) => a + i.paise, 0), ids: open.map((i) => ({ id: i.id, day: i.day, paise: i.paise, note: i.note })) }; }).sort((a, z) => z.sum - a.sum);
  return { groups, unknown };
}
/** The limit of a kind in words. */
export function limitSay(k: TdsKind): Say {
  const { one, month, year } = k.limit, at = TDS_FROM_LIMIT.includes(k.key); if (one === undefined && month === undefined && year === undefined) return say("from the first rupee", "पहले रुपये से");
  const parts = [...(one ? [at ? say(`${rs(one)} or more`, `${rs(one)} या ज़्यादा`) : say(`one payment over ${rs(one)}`, `एक बार में ${rs(one)} से ज़्यादा`)] : []), ...(month ? [say(`over ${rs(month)} in a month`, `महीने में ${rs(month)} से ज़्यादा`)] : []), ...(year ? [say(`over ${rs(year)} in the year${k.excess ? ", on the part above it" : ""}`, `साल में ${rs(year)} से ज़्यादा${k.excess ? ", सिर्फ़ ऊपर वाले हिस्से पर" : ""}`)] : [])];
  return say(parts.map((p) => p.en).join(", or "), parts.map((p) => p.hi).join(", या "));
}

/* ---------------- salaries ---------------- */

export type Pay = { party: string; name: string; /** the year's salary as it looks now */ year: number; tax: number; cut: number; /** months still to be paid */ left: number; month: number; /** what stands on the latest slip */ last: number };
/** Whose salary passes the free amount of the new regime, and how much to keep back in each month that is left. */
export function salaryWatch(b: Books, slips: Facts["slips"], y: number): Pay[] {
  const by = new Map<string, { name: string; months: Map<string, { gross: number; tds: number }> }>(), n = (d: Record<string, unknown>, k: string) => Math.max(0, Number(d[k]) || 0);
  for (const s of slips) {
    const m = slipMonth(s.title, s.created_at.slice(0, 10)), d = s.data as Record<string, unknown>; if (`${m}-01` < fyStart(y) || `${m}-01` > fyEnd(y)) continue;
    const key = b.keyOf.e({ name: s.person, phone: s.phone }), x = by.get(key) ?? { name: s.person, months: new Map() }, had = x.months.get(m) ?? { gross: 0, tds: 0 };
    x.months.set(m, { gross: had.gross + Math.max(0, n(d, "basic") + n(d, "allow") + n(d, "overtime") - n(d, "cut")), tds: had.tds + n(d, "tds") }); by.set(key, x);
  }
  return [...by].flatMap(([party, x]): Pay[] => {
    const ms = [...x.months.keys()].sort(), last = ms[ms.length - 1], left = (y + 1) * 12 + 3 - (Number(last.slice(0, 4)) * 12 + Number(last.slice(5))), sum = [...x.months.values()].reduce((a, m) => a + m.gross, 0), cut = [...x.months.values()].reduce((a, m) => a + m.tds, 0), year = sum + left * (x.months.get(last)?.gross ?? 0);
    if (year <= SALARY_FREE && !cut) return []; const tax = salaryTax(year); return [{ party, name: x.name, year, tax, cut, left, last: x.months.get(last)?.tds ?? 0, month: left > 0 ? Math.max(0, Math.ceil((tax - cut) / left / 100) * 100) : 0 }];
  }).sort((a, z) => z.tax - a.tax);
}

/* ---------------- what is to be deposited ---------------- */

/** One tax that was kept back: a row of the register, or the TDS on a salary slip. */
export type Cut = { id: string; form: TdsForm; co: boolean; party: string; name: string; pan: string; type: PayeeType; kind: string; code: string; day: string; cut_day: string; paise: number; bp: number; tax: number; flag: TdsFlag; cert: string; entry: string; challan: string; row?: TdsRow };
const formOf = (r: TdsRow): TdsForm => (r.how === "got" ? "143" : kindOf(r.kind)?.form === "141" ? "141" : "140");
/** The slip's tax counts on the day the salary was paid. */
function slipCuts(b: Books, slips: Facts["slips"], people: PartyLike[]): Omit<Cut, "challan">[] {
  const paid = new Map(b.entries.filter((e) => e.src === "salarypaid").map((e) => [e.id, e.day]));
  return slips.flatMap((s) => {
    const d = s.data as Record<string, unknown>, n = (k: string) => Math.max(0, Number(d[k]) || 0), tax = n("tds"), entry = typeof d.expenseId === "string" && paid.has(`expense:${d.expenseId}`) ? `expense:${d.expenseId}` : `slip:${s.id}:paid`, day = paid.get(entry); if (!tax || !day || day < TDS_FROM) return [];
    const party = b.keyOf.e({ name: s.person, phone: s.phone }), pan = people.find((p) => p.side === "e" && b.now.e(p.key) === party)?.pan ?? "", gross = Math.max(0, n("basic") + n("allow") + n("overtime") - n("cut"));
    return [{ id: `slip:${s.id}`, form: "138" as const, co: false, party, name: s.person, pan: okPan(pan) ? pan : "", type: "own" as const, kind: "salary", code: SALARY_CODE, day, cut_day: day, paise: gross, bp: 0, tax, flag: okPan(pan) ? ("" as const) : ("C" as const), cert: "", entry }];
  });
}
/** Everything that belongs into a statement, the earliest first. Rows marked "no TDS" are not among them, nor those whose payment is
 *  gone from the books, unless their tax was deposited already. */
export function cutsOf(b: Books, rows: TdsRow[], slips: Facts["slips"], people: PartyLike[], challans: Challan[]): Cut[] {
  const at = new Map(challans.flatMap((c) => c.covers.map((r) => [r, c.id] as const)));
  const mine = rows.filter((r) => r.how !== "skip" && (at.has(`tds:${r.id}`) || !b.lost.includes(r.id))).map((r): Omit<Cut, "challan"> => ({ id: `tds:${r.id}`, form: formOf(r), co: r.type === "co", party: r.party, name: r.name, pan: r.pan, type: r.type, kind: r.kind, code: r.code, day: r.day, cut_day: r.cut_day, paise: r.base_paise, bp: r.rate_bp, tax: r.tax_paise, flag: r.flag, cert: r.cert, entry: r.entry, row: r }));
  return [...mine, ...slipCuts(b, slips, people)].map((c) => ({ ...c, challan: at.get(c.id) ?? "" })).sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : a.id < z.id ? -1 : 1));
}
/** One challan: the tax of a month of one statement, for companies and for others apart. */
export type Owed = { key: string; form: TdsForm; co: boolean; month: string; due: string; late: boolean; tax: number; interest: number; rows: Cut[] };
export function owedOf(cuts: Cut[], today: string): Owed[] {
  const by = new Map<string, Cut[]>(); for (const c of cuts) if (c.tax > 0 && !c.challan) { const k = [c.cut_day.slice(0, 7), c.form, c.co ? "co" : ""].join("|"), had = by.get(k); if (had) had.push(c); else by.set(k, [c]); }
  return [...by].map(([key, rows]): Owed => { const due = dueOf(rows[0].cut_day, rows[0].form); return { key, form: rows[0].form, co: rows[0].co, month: key.slice(0, 7), due, late: today > due, tax: rows.reduce((a, r) => a + r.tax, 0), interest: interestOf(rows, today), rows }; }).sort((a, z) => (a.due < z.due ? -1 : a.due > z.due ? 1 : a.key < z.key ? -1 : 1));
}

/* ---------------- quarters and statements ---------------- */

export type Quarter = 1 | 2 | 3 | 4;
export const QUARTERS: Quarter[] = [1, 2, 3, 4];
export const quarterOf = (day: string): Quarter => ((Math.floor(((Number(day.slice(5, 7)) + 8) % 12) / 3) + 1) as Quarter);
export const quarterSpan = (y: number, q: Quarter) => { const from = addMonthsTo(fyStart(y), (q - 1) * 3); return { from, to: addDays(addMonthsTo(from, 3), -1) }; };
const dated = (y: number, md: string) => `${Number(md.slice(0, 2)) < 7 ? y + 1 : y}-${md}`;
export const statementDue = (y: number, q: Quarter) => dated(y, TDS_DATES.statement[q - 1]);
export const certificateDue = (y: number, q: Quarter) => dated(y, TDS_DATES.certificate[q - 1]);
/** What was typed after the statement was filed on the department's site. */
export type Filed = { day: string; /** the 15-digit token number of its receipt */ token: string; by: string; /** how many entries and how much tax it had then */ n: number; tax: number };
export type FiledMap = Record<string, Filed>;
export const filedKey = (form: TdsForm, q: Quarter) => `${form}-q${q}`;
export type Statement = { form: TdsForm; q: Quarter; from: string; to: string; due: string; rows: Cut[]; paid: number; tax: number; /** of it in a challan */ deposited: number; challans: Challan[]; filed: Filed | null; /** a statement after its day: so much is due before filing, never more than its tax */ fee: number };
export function statementsOf(cuts: Cut[], challans: Challan[], filed: FiledMap, y: number, q: Quarter, today: string): Statement[] {
  const { from, to } = quarterSpan(y, q), due = statementDue(y, q);
  return (["138", "140", "143"] as const).flatMap((form): Statement[] => {
    const rows = cuts.filter((c) => c.form === form && c.day >= from && c.day <= to), f = filed[filedKey(form, q)] ?? null; if (!rows.length && !f) return []; const ids = new Set(rows.map((r) => r.challan).filter(Boolean)), tax = rows.reduce((a, r) => a + r.tax, 0), end = f?.day ?? today, late = end > due ? Math.round((Date.parse(end) - Date.parse(due)) / 86_400_000) : 0;
    return [{ form, q, from, to, due, rows, paid: rows.reduce((a, r) => a + r.paise, 0), tax, deposited: rows.reduce((a, r) => a + (r.challan ? r.tax : 0), 0), challans: challans.filter((c) => ids.has(c.id)), filed: f, fee: Math.min(tax, late * TDS_FEE) }];
  });
}

/* ---------------- a challan is typed ---------------- */

/** The tax a challan has to hold for the rows ticked. */
export const taxIn = (cuts: Cut[], ids: string[]) => cuts.reduce((a, c) => (ids.includes(c.id) ? a + c.tax : a), 0);
export const tcsRate = (key: string, pan: string) => { const k = tcsOf(key); return k ? (okPan(pan) ? k.bp : tcsNoPan(k.bp)) : 0; };
/** Rows whose payment is not there any more, or is smaller than its tax: they count nowhere until somebody looks at them. */
export const goneRows = (b: Books, rows: TdsRow[]): TdsRow[] => rows.filter((r) => b.lost.includes(r.id));
export const yearOf = (day: string) => fyOf(day);
