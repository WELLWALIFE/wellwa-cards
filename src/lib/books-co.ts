// A private limited company behind the books (docs/ca-books.md, "Company"): who it is, its directors and shareholders, what happened to its
// shares, its meetings, and what a year asks for. This file cleans and checks what is typed and answers for any day who was a director and
// who held how many shares. The dates are in lib/books-co-dates.ts, the drafts in lib/books-co-papers.ts, the figures for the forms in
// lib/books-co-forms.ts. Kept in ms_books.setup.co (the company itself), ms_book_company (people, shares, meetings) and
// ms_book_years.data.co (a year). Pure. Money in paise. Tested in books-co.test.mjs.
import { nameKey, type Say } from "@/lib/books-accounts";
import { addDays, daysIn, fyOf, fyStart, isDay } from "@/lib/books-assets";

const w = (en: string, hi: string): Say => ({ en, hi });
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
const txt = (v: unknown, n = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
/** Words over more than one line: a report's paragraph. */
const long = (v: unknown, n = 4000) => String(v ?? "").replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);
const amount = (v: unknown, most = 1e13) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 && n <= most ? n : 0; };
const one = <T extends string>(v: unknown, of: readonly T[], none: T): T => of.find((x) => x === v) ?? none;
const list = (v: unknown, most: number) => (Array.isArray(v) ? v : []).slice(0, most), day = (v: unknown) => (isDay(v) ? v : ""), code = (v: unknown, n: number) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9/-]/g, "").slice(0, n);
const id = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : "");
const okPan = (v: string) => /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v);

/* ---------------- the company ---------------- */

/** Who lent money to the company: decides the line in the forms, and whether the money counts as a deposit. */
export const LENDERS = {
  bank: w("Bank", "Bank"), nbfc: w("Finance company", "Finance company"), director: w("Director", "Director"), relative: w("Relative of a director", "Director के रिश्तेदार"), company: w("Another company", "दूसरी company"), member: w("Shareholder who is neither", "Shareholder, जो न director है न रिश्तेदार"), other: w("Somebody else", "कोई और"),
} as const satisfies Record<string, Say>;
export type Lender = keyof typeof LENDERS;
export type Auditor = { firm: string; /** firm registration number */ frn: string; pan: string; /** the member who signs */ by: string; /** membership number */ mno: string; email: string; address: string; /** first year they audit in this term, and how many years it runs */ from: number; years: number };
export type CoPrefs = {
  /** a One Person Company */ opc: boolean; /** a holding or a subsidiary company: never small */ group: boolean; cin: string; /** day of the incorporation */ born: string; /** registered office */ office: string; email: string; phone: string; site: string;
  /** face value of one equity share; authorised capital in all */ face: number; auth: number; /** what the company does, with its NIC code */ work: string; nic: string; /** it makes the goods it sells */ makes: boolean;
  auditor: Auditor; /** by the key of the account of a loan */ loans: Record<string, Lender>;
};
export const NO_AUDITOR: Auditor = { firm: "", frn: "", pan: "", by: "", mno: "", email: "", address: "", from: 0, years: 0 };
export const NO_CO: CoPrefs = { opc: false, group: false, cin: "", born: "", office: "", email: "", phone: "", site: "", face: 0, auth: 0, work: "", nic: "", makes: false, auditor: NO_AUDITOR, loans: {} };
/** L or U, 5 digits of the trade, 2 letters of the state, the year, 3 letters of the kind, 6 digits. */
export const okCin = (v: string) => /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/.test(v);
/** What a CIN says by itself. */
export const cinSays = (v: string) => (okCin(v) ? { nic: v.slice(1, 6), year: Number(v.slice(8, 12)), opc: v.slice(12, 15) === "OPC" } : null);
export const okDin = (v: string) => /^\d{8}$/.test(v);
export function cleanCo(v: unknown): CoPrefs {
  const x = obj(v), a = obj(x.auditor), cin = code(x.cin, 21), pan = code(a.pan, 10), from = Math.round(Number(a.from)), years = Math.round(Number(a.years));
  return {
    opc: x.opc === true, group: x.group === true, cin: okCin(cin) ? cin : "", born: day(x.born), office: txt(x.office, 240), email: txt(x.email, 80), phone: txt(x.phone, 40), site: txt(x.site, 120), face: amount(x.face, 1e9), auth: amount(x.auth), work: txt(x.work, 160), nic: String(x.nic ?? "").replace(/\D/g, "").slice(0, 5), makes: x.makes === true,
    auditor: { firm: txt(a.firm, 120), frn: code(a.frn, 12), pan: okPan(pan) ? pan : "", by: txt(a.by, 80), mno: code(a.mno, 10), email: txt(a.email, 80), address: txt(a.address, 240), from: from >= 1990 && from <= 2100 ? from : 0, years: years >= 1 && years <= 5 ? years : 0 },
    loans: Object.fromEntries(Object.entries(obj(x.loans)).filter((e): e is [string, Lender] => /^(loan_other|(loan|ledger):[A-Za-z0-9-]{1,40})$/.test(e[0]) && typeof e[1] === "string" && Object.hasOwn(LENDERS, e[1])).slice(0, 200)),
  };
}
/** The name of a detail, for the history. */
export const CO_SAY: Record<keyof CoPrefs, Say> = {
  opc: w("One Person Company", "One Person Company"), group: w("Holding or subsidiary", "Holding या subsidiary"), cin: w("CIN", "CIN"), born: w("Day of incorporation", "Company बनने की तारीख़"), office: w("Registered office", "Registered office"), email: w("E-mail", "E-mail"), phone: w("Phone", "Phone"), site: w("Website", "Website"),
  face: w("Face value of a share", "एक share की क़ीमत"), auth: w("Authorised capital", "Authorised capital"), work: w("What the company does", "Company का काम"), nic: w("NIC code", "NIC code"), makes: w("Makes its goods", "माल ख़ुद बनाती है"), auditor: w("Auditor", "Auditor"), loans: w("Who lent the money", "Loan किसका है"),
};
/** What a date is about, by the first part of its key (lib/books-co-dates.ts): for the history. */
export const DATE_SAY: Record<string, Say> = {
  board: w("Board meeting", "Board meeting"), agm: w("Yearly members' meeting", "सालाना members' meeting"), aoc4: w("AOC-4", "AOC-4"), mgt7: w("Annual return", "सालाना return"), adt1: w("ADT-1", "ADT-1"), dpt3: w("DPT-3", "DPT-3"), msme1: w("MSME-1", "MSME-1"), pas6: w("PAS-6", "PAS-6"), kyc: w("DIR-3 KYC", "DIR-3 KYC"),
  dir12: w("DIR-12", "DIR-12"), mgt14: w("MGT-14", "MGT-14"), pay: w("Dividend paid", "Dividend दिया"), firstboard: w("First Board meeting", "पहली Board meeting"), auditor1: w("First auditor", "पहला auditor"), cert: w("Share certificates", "Share certificate"), inc20a: w("INC-20A", "INC-20A"),
};
/** The other things that are said about a year, for the history. */
export const YEAR_SAY: Record<string, Say> = {
  own: w("Own words in the report", "Report में अपने शब्द"), pay: w("Pay of the directors", "Directors की तनख़्वाह"), dividend: w("Dividend", "Dividend"), staff: w("People at work", "काम करने वाले"), harass: w("Complaints", "शिकायतें"), small: w("Small company", "Small company"), audit: w("Day of the auditor's report", "Auditor की report की तारीख़"), signed: w("Day the report was signed", "Report पर sign की तारीख़"),
};

/* ---------------- people ---------------- */

export const ROLES = {
  md: w("Managing Director", "Managing Director"), wtd: w("Whole-time Director", "Whole-time Director"), dir: w("Director", "Director"), add: w("Additional Director", "Additional Director"), nom: w("Nominee Director", "Nominee Director"),
} as const satisfies Record<string, Say>;
export type Role = keyof typeof ROLES;
/** Rows of the shareholding pattern in the annual return. */
export const KINDS = {
  person: w("Person in India", "भारत में रहने वाला व्यक्ति"), nri: w("Indian living abroad", "विदेश में रहने वाला भारतीय"), foreign: w("Foreign person", "विदेशी व्यक्ति"), company: w("Company or other body", "Company या कोई संस्था"),
} as const satisfies Record<string, Say>;
export type Kind = keyof typeof KINDS;
export type Office = { din: string; role: Role; /** first and last day in office ("" = still) */ from: string; to: string; /** how it ended */ why: string; /** last KYC; the day the DIN was given */ kyc: string; dinDay: string };
export type PersonIn = { name: string; father: string; pan: string; address: string; email: string; phone: string; gender: "" | "f" | "m" | "t"; kind: Kind; promoter: boolean; /** a relative of a director */ near: boolean; dir: Office | null };
export type Person = PersonIn & { id: string };
export function cleanPerson(v: unknown, today: string): PersonIn | Say {
  const x = obj(v), d = x.dir ? obj(x.dir) : null, name = txt(x.name, 100), pan = code(x.pan, 10), din = String(d?.din ?? "").replace(/\D/g, "");
  if (!name) return w("Write the name.", "नाम लिखें।"); if (pan && !okPan(pan)) return w("This PAN is not right: 5 letters, 4 digits, 1 letter.", "यह PAN सही नहीं है: 5 अक्षर, 4 अंक, 1 अक्षर।");
  if (d && din && !okDin(din)) return w("A DIN has 8 digits.", "DIN में 8 अंक होते हैं।"); const from = day(d?.from), to = day(d?.to);
  if (d && !from) return w("Write since when they are a director.", "लिखें कि कब से director हैं।"); if (d && to && to < from) return w("The last day as a director is before the first.", "Director रहने का आख़िरी दिन पहले दिन से पहले का है।"); if (from > today || to > today) return w("The date is still to come.", "यह तारीख़ अभी आई नहीं है।");
  return { name, father: txt(x.father, 100), pan, address: txt(x.address, 240), email: txt(x.email, 80), phone: txt(x.phone, 40), gender: one(x.gender, ["f", "m", "t"], "" as "" | "f" | "m" | "t"), kind: one(x.kind, ["person", "nri", "foreign", "company"], "person"), promoter: x.promoter === true, near: x.near === true, dir: d ? { din, role: one(d.role, ["md", "wtd", "dir", "add", "nom"], "dir"), from, to, why: to ? txt(d.why, 160) : "", kyc: day(d.kyc), dinDay: day(d.dinDay) } : null };
}
/** Directors in office on a day, the managing director first. */
export const directorsOn = (people: Person[], on: string): Person[] => directorsIn(people, on, on);
const RANK: Role[] = ["md", "wtd", "dir", "add", "nom"];
/** Everybody who was a director on at least one of these days. */
export const directorsIn = (people: Person[], from: string, to: string): Person[] => people.filter((p) => p.dir && p.dir.from <= to && (!p.dir.to || p.dir.to >= from)).sort((a, b) => RANK.indexOf((a.dir as Office).role) - RANK.indexOf((b.dir as Office).role) || ((a.dir as Office).from < (b.dir as Office).from ? -1 : (a.dir as Office).from > (b.dir as Office).from ? 1 : 0));

/* ---------------- shares ---------------- */

export const WAYS = {
  first: w("Holds since the start", "शुरू से हैं"), issue: w("New shares for money", "पैसे लेकर नए share"), bonus: w("Bonus shares", "Bonus share"), transfer: w("Moved from one to another", "एक से दूसरे को गए"), back: w("Bought back by the company", "Company ने वापस ख़रीदे"),
} as const satisfies Record<string, Say>;
export type Way = keyof typeof WAYS;
export type MoveIn = { day: string; way: Way; /** "" = the company */ from: string; to: string; n: number; /** paid for one share, premium included */ price: number; note: string };
export type ShareMove = MoveIn & { id: string };
type Holding = Map<string, number>;
const byDay = <T extends { day: string }>(xs: T[]) => [...xs].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
const step = (m: Holding, x: MoveIn) => { if (x.from) m.set(x.from, (m.get(x.from) ?? 0) - x.n); if (x.to) m.set(x.to, (m.get(x.to) ?? 0) + x.n); };
/** Who held how many on the evening of a day. */
export function heldOn(moves: MoveIn[], on: string): Holding { const m: Holding = new Map(); for (const x of moves) if (x.day <= on) step(m, x); for (const [k, n] of m) if (!n) m.delete(k); return m; }
export const totalOn = (moves: MoveIn[], on: string): number => [...heldOn(moves, on).values()].reduce((a, n) => a + n, 0);
/** The first day on which somebody would have given away more than they had; "" = it all fits. */
export function shortOn(moves: MoveIn[]): string { const m: Holding = new Map(), all = byDay(moves); for (let i = 0; i < all.length; i++) { step(m, all[i]); if (all[i + 1]?.day !== all[i].day && [...m.values()].some((n) => n < 0)) return all[i].day; } return ""; }
export function cleanMove(v: unknown, c: { people: Person[]; moves: ShareMove[]; today: string }): MoveIn | Say {
  const x = obj(v), way = one(x.way, ["issue", "bonus", "transfer", "back"], "first"), on = day(x.day), from = id(x.from), to = id(x.to), n = amount(x.n, 1e10), known = (k: string) => c.people.some((p) => p.id === k), gives = way === "transfer" || way === "back", takes = way !== "back";
  if (!on) return w("Choose the date.", "तारीख़ चुनें।"); if (on > c.today) return w("The date is still to come.", "यह तारीख़ अभी आई नहीं है।"); if (!n) return w("Write how many shares.", "लिखें कि कितने share हैं।");
  if ((gives && !known(from)) || (takes && !known(to))) return w("Choose whose shares they are.", "चुनें कि share किसके हैं।"); if (gives && takes && from === to) return w("Choose two different people.", "दो अलग लोग चुनें।");
  const m: MoveIn = { day: on, way, from: gives ? from : "", to: takes ? to : "", n, price: way === "bonus" ? 0 : amount(x.price, 1e12), note: txt(x.note, 160) };
  return shortOn([...c.moves, m]) ? w("They do not have so many shares on that day.", "उस दिन इनके पास इतने share नहीं हैं।") : m;
}
/** Shares for the earnings per share: by the days they were there. Bonus shares brought no money, so they count from the start of both
 *  years that stand side by side (AS 20). `till`: the last day of the newer year. */
export function averageShares(moves: MoveIn[], from: string, to: string, till = to): number {
  const all = daysIn(from, to), real = moves.filter((m) => m.way !== "bonus"), bonus = moves.filter((m) => m.way === "bonus" && m.day <= till).reduce((a, m) => a + m.n, 0); if (all <= 0) return 0;
  let sum = totalOn(real, addDays(from, -1)) * all; for (const m of real) if (m.day >= from && m.day <= to) sum += (m.way === "back" ? -m.n : m.way === "transfer" ? 0 : m.n) * daysIn(m.day, to); return sum || bonus ? sum / all + bonus : 0;
}
export type Holder = { p: Person; n: number; /** hundredths of a per cent of all shares */ bp: number };
/** Shareholders on the evening of a day, the biggest first. */
export function holdersOn(c: Pick<Company, "people" | "moves">, on: string): Holder[] {
  const held = heldOn(c.moves, on), all = [...held.values()].reduce((a, n) => a + n, 0), by = new Map(c.people.map((p) => [p.id, p]));
  return [...held].flatMap(([k, n]): Holder[] => { const p = by.get(k); return p && n > 0 ? [{ p, n, bp: all ? Math.round((n * 10_000) / all) : 0 }] : []; }).sort((a, b) => b.n - a.n || (nameKey(a.p.name) < nameKey(b.p.name) ? -1 : 1));
}
export const partSay = (bp: number) => `${(bp / 100).toFixed(2)} %`;

/* ---------------- meetings ---------------- */

export const MEETS = { board: w("Board meeting", "Board meeting"), agm: w("Yearly members' meeting (AGM)", "Members की सालाना meeting (AGM)"), egm: w("Members' meeting in between (EGM)", "बीच की members' meeting (EGM)") } as const satisfies Record<string, Say>;
export type Meet = keyof typeof MEETS;
/** What is decided: lib/books-co-items.ts knows each kind (its questions and its wording). */
export type Item = { k: string; /** what was typed for it */ f: Record<string, string>; /** own words in place of the draft */ text: string };
export type MeetingIn = {
  kind: Meet; no: string; day: string; time: string; /** when it ended */ end: string; place: string; /** how to take part by video, "" = not offered */ video: string; /** the day the notice went out; by post it needs two days more */ sent: string; post: boolean; /** why at shorter notice */ urgent: string;
  /** members' meeting: the year whose accounts are laid before it */ y: number; items: Item[];
  /** it took place */ held: boolean; chair: string; /** directors who came (a members' meeting: those of them who came too) */ here: string[]; /** members who came, themselves or by somebody */ came: { id: string; by: "self" | "rep" | "proxy" }[]; /** the auditor or a representative was there */ auditor: boolean; guests: string; /** who voted against or did not vote, and on what; "" = nobody */ against: string; /** the day it was written into the minute book */ kept: string;
};
export type Meeting = MeetingIn & { id: string };
const time = (v: unknown) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : "");
export const cleanItem = (v: unknown): Item | null => { const x = obj(v), k = String(x.k ?? ""); return /^[a-z0-9]{2,16}$/.test(k) ? { k, f: Object.fromEntries(Object.entries(obj(x.f)).filter(([n]) => /^[a-z]{1,12}$/.test(n)).slice(0, 20).map(([n, s]) => [n, long(s, 1500)] as [string, string]).filter(([, s]) => s)), text: long(x.text) } : null; };
export function cleanMeeting(v: unknown, c: { people: Person[]; today: string; born: string }): MeetingIn | Say {
  const x = obj(v), kind = one(x.kind, ["agm", "egm"], "board" as Meet), on = day(x.day), known = new Set(c.people.map((p) => p.id)), held = x.held === true, sent = day(x.sent), kept = day(x.kept), ids = (l: unknown) => [...new Set(list(l, 60).map(id).filter((k) => known.has(k)))];
  if (!on) return w("Choose the date.", "तारीख़ चुनें।"); if (c.born && on < c.born) return w("The company was formed after that day.", "Company इस दिन के बाद बनी है।"); if (held && on > c.today) return w("The meeting is still to come.", "यह meeting अभी हुई नहीं है।"); if (sent && sent > on) return w("The notice cannot go out after the meeting.", "Notice meeting के बाद का नहीं हो सकता।");
  if (held && kept && (kept < on || kept > c.today)) return w("The minutes are written after the meeting, and not after today.", "Minutes meeting के बाद लिखे जाते हैं, और आज से आगे की तारीख़ नहीं।");
  const came = list(x.came, 250).flatMap((r): MeetingIn["came"] => { const k = id(obj(r).id); return known.has(k) ? [{ id: k, by: one(obj(r).by, ["rep", "proxy"], "self" as "self" | "rep" | "proxy") }] : []; }), y = Math.round(Number(x.y));
  return {
    kind, no: txt(x.no, 30), day: on, time: time(x.time), end: time(x.end), place: txt(x.place, 240), video: txt(x.video, 300), sent, post: x.post === true, urgent: txt(x.urgent, 300), y: kind === "agm" ? (y >= 2000 && y <= 2100 ? y : fyOf(on) - 1) : 0, items: list(x.items, 40).map(cleanItem).filter((i): i is Item => !!i),
    held, chair: known.has(id(x.chair)) ? id(x.chair) : "", here: ids(x.here), came: came.filter((r, i) => came.findIndex((s) => s.id === r.id) === i), auditor: x.auditor === true, guests: txt(x.guests, 300), against: txt(x.against, 600), kept: held ? kept : "",
  };
}
/** The number a new meeting gets: a Board meeting counts within the financial year, a yearly meeting since the company was formed. */
export function nextNo(c: Pick<Company, "meetings">, kind: Meet, on: string, born: string, y: number): string {
  if (kind === "agm") return born ? String(Math.max(1, y - firstYear(born) + 1)) : "";
  const same = c.meetings.filter((m) => m.kind === kind && fyOf(m.day) === fyOf(on)), last = Math.max(0, ...same.map((m) => Number(/^(\d+)/.exec(m.no)?.[1] ?? 0)), same.length); return `${last + 1}/${fyOf(on)}-${String((fyOf(on) + 1) % 100).padStart(2, "0")}`;
}
/** The financial year whose accounts are the company's first: formed in January to March, it closes them a year later. */
export const firstYear = (born: string) => (born >= `${born.slice(0, 4)}-01-01` && born < fyStart(Number(born.slice(0, 4))) ? Number(born.slice(0, 4)) : fyOf(born));

/* ---------------- a year ---------------- */

/** An answer to a question about the year, with the words that belong to it (lib/books-co-asks.ts). */
export type Answer = { a: "no" | "yes"; t: string };
export type Pay = { salary: number; commission: number; other: number };
export type CoYear = {
  ask: Record<string, Answer>; /** own words in place of a part of the drafted report, or of the reason a ratio moved */ own: Record<string, string>;
  /** forms given, or not needed: by the key of lib/books-co-dates.ts */ done: Record<string, { day: string; ref: string; no?: true }>;
  /** pay of the directors, by person */ pay: Record<string, Pay>; /** dividend for one share */ dividend: number; /** people at work on 31 March */ staff: { f: number; m: number; t: number } | null;
  /** complaints under the law on harassment at work */ harass: { got: number; done: number; open: number } | null; /** small company: by the CA's word, "" = as the app counts */ small: "" | "yes" | "no"; /** the day of the auditor's report, and of the Board's */ audit: string; signed: string;
};
export const NO_YEAR: CoYear = { ask: {}, own: {}, done: {}, pay: {}, dividend: 0, staff: null, harass: null, small: "", audit: "", signed: "" };
const count = (v: unknown) => amount(v, 1e6), key = /^[a-z0-9-]{1,60}(:[a-z0-9-]{1,60}){0,3}$/i;
const record = <T,>(v: unknown, most: number, of: (x: unknown) => T | null): Record<string, T> => Object.fromEntries(Object.entries(obj(v)).filter(([k]) => key.test(k)).slice(0, most).flatMap(([k, x]) => { const r = of(x); return r === null ? [] : [[k, r] as [string, T]]; }));
export function cleanYear(v: unknown): CoYear {
  const x = obj(v), s = x.staff ? obj(x.staff) : null, h = x.harass ? obj(x.harass) : null;
  return {
    ask: record(x.ask, 80, (r): Answer | null => { const a = obj(r).a; return a === "no" || a === "yes" ? { a, t: long(obj(r).t) } : null; }), own: record(x.own, 80, (r) => long(r) || null),
    done: record(x.done, 200, (r) => { const d = day(obj(r).day), no = obj(r).no === true; return d || no ? { day: d, ref: txt(obj(r).ref, 160), ...(no ? { no } : {}) } : null; }), pay: record(x.pay, 60, (r) => { const p = { salary: amount(obj(r).salary), commission: amount(obj(r).commission), other: amount(obj(r).other) }; return p.salary || p.commission || p.other ? p : null; }),
    dividend: amount(x.dividend, 1e10), staff: s ? { f: count(s.f), m: count(s.m), t: count(s.t) } : null, harass: h ? { got: count(h.got), done: count(h.done), open: count(h.open) } : null, small: one(x.small, ["yes", "no"], "" as "" | "yes" | "no"), audit: day(x.audit), signed: day(x.signed),
  };
}
const MAPS = ["ask", "own", "done", "pay"] as const;
/** Only what was touched is sent: another answer that somebody else gave meanwhile stays. null takes an answer away. */
export function patchYear(had: CoYear, v: unknown): CoYear {
  const x = obj(v), next: Record<string, unknown> = { ...had };
  for (const k of MAPS) if (x[k] !== undefined) { const m: Record<string, unknown> = { ...had[k] }; for (const [n, r] of Object.entries(obj(x[k]))) if (r === null) delete m[n]; else m[n] = r; next[k] = m; }
  for (const k of ["dividend", "staff", "harass", "small", "audit", "signed"] as const) if (x[k] !== undefined) next[k] = x[k]; return cleanYear(next);
}
export const coYearOf = (years: { year: number; data: Record<string, unknown> }[], y: number): CoYear => cleanYear(years.find((r) => r.year === y)?.data.co);

/* ---------------- what is kept ---------------- */

/** A row of ms_book_company. */
export type CoRow = { id: string; kind: "person" | "shares" | "meeting"; day: string | null; data: Record<string, unknown>; created_at: string };
export type Company = { people: Person[]; moves: ShareMove[]; /** the oldest first */ meetings: Meeting[] };
export const NO_COMPANY: Company = { people: [], moves: [], meetings: [] };
export function companyOf(rows: CoRow[]): Company {
  const of = <T,>(kind: CoRow["kind"]) => rows.filter((r) => r.kind === kind).map((r) => ({ ...r.data, id: r.id, ...(kind === "person" ? {} : { day: r.day ?? "" }) }) as T);
  return { people: of<Person>("person"), moves: byDay(of<ShareMove>("shares")), meetings: byDay(of<Meeting>("meeting")) };
}
/** Can this person be taken off the list? Not while shares or a meeting name them. */
export const namedIn = (c: Company, who: string): boolean => c.moves.some((m) => m.from === who || m.to === who) || c.meetings.some((m) => m.chair === who || m.here.includes(who) || m.came.some((r) => r.id === who) || m.items.some((i) => Object.values(i.f).includes(who)));
/** Meetings of a kind that took place on these days. */
export const heldIn = (c: Pick<Company, "meetings">, kind: Meet, from: string, to: string): Meeting[] => c.meetings.filter((m) => m.kind === kind && m.held && m.day >= from && m.day <= to);
/** The yearly meeting for the accounts of a year. */
export const agmOf = (c: Pick<Company, "meetings">, y: number): Meeting | null => c.meetings.filter((m) => m.kind === "agm" && m.y === y).at(-1) ?? null;
/** The Board meeting that approved something for a year (its accounts, its report). */
export const boardFor = (c: Pick<Company, "meetings">, k: string, y: number): Meeting | null => c.meetings.filter((m) => m.kind === "board" && m.items.some((i) => i.k === k && Number(i.f.y || fyOf(m.day) - 1) === y)).at(-1) ?? null;
