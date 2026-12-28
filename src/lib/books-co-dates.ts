// What a private company has to do by which day (docs/ca-books.md, "Company"): Board meetings, the yearly meeting of the members, the forms
// for the Registrar, the KYC of its directors, and the first steps of a new company. Days and rules stand in lib/books-law.ts (CO_LAW).
// Counted from the real day of the meeting; where the law can be read in two ways the earlier day is shown. The app sends nothing: a form
// is done when somebody writes the day and the number it got. Pure. Tested in books-co.test.mjs.
import type { Say } from "@/lib/books-accounts";
import { addDays, addMonthsTo, daysIn, fyEnd, fyName, fyOf } from "@/lib/books-assets";
import { agmOf, directorsOn, firstYear, heldIn, MEETS, type Company, type CoPrefs, type CoYear, type Meeting } from "@/lib/books-co";
import { isSpecialVote } from "@/lib/books-co-items";
import { AGM, BOARD, CO_DAYS, CO_FEE, CO_KYC, CO_MORE } from "@/lib/books-law";

const w = (en: string, hi: string): Say => ({ en, hi });
export type DateState = "late" | "soon" | "later" | "done" | "off";
export type CoDate = {
  /** under this key it is ticked in the year `y` */ key: string; y: number; say: Say; /** what it is for */ sub: Say; /** last day; a circular may have given more time */ due: string; more?: string; /** by the other way of counting */ latest?: string;
  state: DateState; done?: { day: string; ref: string }; /** days after the last day, and the fee for them so far */ over: number; fee: number; rule: string;
  /** hangs on a meeting that has not been held yet */ guess?: true; /** not needed, by what the books say */ why?: Say; /** ticked by hand (a meeting is done when it is written down as held) */ tick: boolean; /** somebody marked it as not needed */ hand?: true; /** where it is done: ?r=…&open=… of the page */ go?: string;
};
export type DatesIn = {
  co: CoPrefs; c: Company; yearOf: (y: number) => CoYear; /** first day of the books */ begin: string; today: string; small: (y: number) => boolean;
  /** something to report as a loan or deposit on 31 March of the year; null = the books do not go there */ loans: (y: number) => boolean | null;
  /** micro and small suppliers with a bill older than 45 days on the evening of a day; null = not known */ waiting: (day: string) => number | null;
};
/** Within `n` days of an event: the last day that is right in both ways of counting. */
export const lastSafe = (event: string, n: number) => addDays(event, n - 1);
const EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
const dayEn = (d: string) => `${Number(d.slice(8))} ${EN[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`, dayHi = (d: string) => `${Number(d.slice(8))} ${HI[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

/** The last day for the yearly meeting: nine months after the first year, six after a later one, and 15 months after the last meeting. */
export function agmDue(born: string, y: number, last: string): string {
  if (born && firstYear(born) === y) return `${y + 1}-12-31`; const by = `${y + 1}-09-30`, gap = last ? addDays(addMonthsTo(last, AGM.gap), -1) : ""; return gap && gap < by ? gap : by;
}
/** The day from which the forms of a year count: the meeting, or the last day it could have been held on. */
export function baseOf(d: Pick<DatesIn, "co" | "c">, y: number): { day: string; held: boolean } { const m = agmOf(d.c, y); return m?.held ? { day: m.day, held: true } : { day: agmDue(d.co.born, y, agmOf(d.c, y - 1)?.day ?? ""), held: false }; }

type Draft = Omit<CoDate, "state" | "over" | "fee" | "tick"> & { fee?: boolean; tick?: boolean; off?: boolean };
/** From the days to a state. A fee runs only for AOC-4 and the annual return. */
function made(d: DatesIn, x: Draft): CoDate {
  const { fee, tick = true, off, ...rest } = x, mark = d.yearOf(x.y).done[x.key], done = x.done ?? (mark && !mark.no && mark.day ? { day: mark.day, ref: mark.ref } : undefined), end = x.more ?? x.due, at = done?.day ?? d.today, over = at > end ? daysIn(x.due, at) - 1 : 0;
  const state: DateState = done ? "done" : mark?.no || off ? "off" : end < d.today ? "late" : end <= addDays(d.today, 60) ? "soon" : "later"; return { ...rest, ...(done ? { done } : {}), ...(mark?.no ? { hand: true as const, ...(mark.ref ? { why: w(mark.ref, mark.ref) } : {}) } : {}), state, over: state === "off" ? 0 : over, fee: fee && state !== "off" ? over * CO_FEE : 0, tick };
}

/* ---------------- Board meetings ---------------- */

const half = (day: string) => (day.slice(5) <= "06-30" ? 1 : 2), halfEnd = (y: number, h: number) => `${y}-${h === 1 ? "06-30" : "12-31"}`, halfStart = (y: number, h: number) => `${y}-${h === 1 ? "01-01" : "07-01"}`;
function boards(d: DatesIn): CoDate[] {
  const { c, co, today } = d, from = co.born > d.begin ? co.born : d.begin, held = c.meetings.filter((m) => m.kind === "board" && m.held), last = (before: string): Meeting | undefined => held.filter((m) => m.day < before).at(-1), out: CoDate[] = [], go = (on?: Meeting) => (on ? `r=meet&open=${on.id}` : "r=meet&open=new-board");
  if (co.opc && directorsOn(c.people, today).length < 2) return out;
  if (co.opc || d.small(fyOf(today))) {
    for (let y = Number(from.slice(0, 4)), h = half(from); y < Number(today.slice(0, 4)) || (y === Number(today.slice(0, 4)) && h <= half(today)); h === 2 ? (y++, h = 1) : h++) {
      const a = halfStart(y, h), z = halfEnd(y, h), m = held.find((x) => x.day >= a && x.day <= z), prev = last(a), soonest = prev ? addDays(prev.day, BOARD.apart) : "", early = !m && soonest > a && soonest <= z;
      out.push(made(d, { key: `board:${y}:${h}`, y: fyOf(z), say: w(`Board meeting, ${h === 1 ? "January to June" : "July to December"} ${y}`, `Board meeting, ${h === 1 ? "जनवरी से जून" : "जुलाई से दिसंबर"} ${y}`), sub: early ? w(`One in each half of the year, 90 days apart: not before ${dayEn(soonest)}.`, `हर छह महीने में एक, 90 दिन का फ़ासला रखकर: ${dayHi(soonest)} से पहले नहीं।`) : w("One in each half of the year, 90 days apart.", "हर छह महीने में एक, 90 दिन का फ़ासला रखकर।"), due: z, rule: "Section 173(5)", tick: false, ...(m ? { done: { day: m.day, ref: m.no } } : {}), go: go(m) }));
    }
    return out;
  }
  // Every other company: four in a calendar year, never more than 120 days from one to the next.
  const y = Number(today.slice(0, 4)), n = held.filter((m) => m.day.startsWith(String(y))).length, before = last("9999"), due = before && addDays(before.day, BOARD.most) < `${y}-12-31` ? addDays(before.day, BOARD.most) : `${y}-12-31`;
  if (n < BOARD.year || before) out.push(made(d, { key: `board:${y}:n${n + 1}`, y: fyOf(due), say: w("Next Board meeting", "अगली Board meeting"), sub: w(`Four in a calendar year, at most 120 days apart. ${n} held in ${y}${before ? `, the last on ${dayEn(before.day)}` : ""}.`, `साल (जनवरी से दिसंबर) में चार, दो के बीच 120 दिन से ज़्यादा नहीं। ${y} में ${n} हुई${before ? `, आख़िरी ${dayHi(before.day)} को` : ""}।`), due, rule: "Section 173(1)", tick: false, go: go() }));
  return out;
}

/* ---------------- the accounts of a year ---------------- */

/** Is an auditor appointed at the meeting for this year? null = it cannot be known yet. */
export function appoints(d: DatesIn, y: number): boolean | null {
  const a = d.co.auditor, m = agmOf(d.c, y); if (m?.items.some((i) => i.k === "aud")) return true; if (m?.held) return false; return a.from && a.years ? y === a.from - 1 || y === a.from + a.years - 1 : null;
}
function yearRows(d: DatesIn, y: number): CoDate[] {
  const { co, c } = d, name = fyName(y), more = CO_MORE[y], out: CoDate[] = [], short = co.opc || d.small(y), form = short ? "MGT-7A" : "MGT-7", form4 = w(`AOC-4: accounts of ${name}`, `AOC-4: ${name} का हिसाब`), formBack = w(`${form}: annual return of ${name}`, `${form}: ${name} की सालाना return`), had = y >= fyOf(d.begin), site = w("To the Registrar of Companies, on the Ministry's site.", "Registrar of Companies को, सरकारी site पर।"), to = had ? site : w(`${site.en} The books of ${name} were not kept here: your CA has the figures.`, `${site.hi} ${name} का हिसाब यहाँ नहीं रखा गया: आँकड़े आपके CA के पास हैं।`), figures = (open: string) => (had ? { go: `r=forms&y=${y}&open=${open}` } : {});
  const longer = (day: string, by?: string) => (by && by > day ? { more: by } : {});
  if (co.opc) {
    const a = lastSafe(fyEnd(y), CO_DAYS.opcAoc4), b = lastSafe(fyEnd(y), CO_DAYS.opcMgt7);
    out.push(made(d, { key: `aoc4:${y}`, y, say: form4, sub: to, due: a, latest: addDays(a, 1), ...longer(a, more?.aoc4), rule: "Section 137(1)", fee: true, ...figures("aoc4") }));
    out.push(made(d, { key: `mgt7:${y}`, y, say: formBack, sub: w("To the Registrar. The law names no day for a One Person Company; this one is safe in every reading.", "Registrar को। One Person Company के लिए क़ानून में तारीख़ साफ़ नहीं है; यह तारीख़ हर मतलब में सही है।"), due: b, ...longer(b, more?.mgt7), rule: "Section 92(4)", fee: true, ...figures("mgt7") })); return out;
  }
  const m = agmOf(c, y), base = baseOf(d, y), due = agmDue(co.born, y, agmOf(c, y - 1)?.day ?? ""), guess = base.held ? {} : { guess: true as const }, aud = appoints(d, y);
  out.push(made(d, { key: `agm:${y}`, y, say: w(`Yearly members' meeting (AGM) for ${name}`, `Members की सालाना meeting (AGM), ${name}`), sub: w(due.endsWith("12-31") ? "The first one: within nine months of 31 March. The members adopt the accounts." : "Within six months of 31 March and 15 months of the last one. The members adopt the accounts.", due.endsWith("12-31") ? "पहली meeting: 31 मार्च के नौ महीने के अंदर। Members हिसाब पास करते हैं।" : "31 मार्च के छह महीने के अंदर, और पिछली के 15 महीने के अंदर। Members हिसाब पास करते हैं।"), due, rule: "Section 96(1)", tick: false, ...(m?.held ? { done: { day: m.day, ref: m.no } } : {}), go: m ? `r=meet&open=${m.id}` : `r=meet&open=new-agm&y=${y}` }));
  const after = (key: string, say: Say, sub: Say, n: number, rule: string, x: Partial<Draft> = {}) => out.push(made(d, { key: `${key}:${y}`, y, say, sub, due: lastSafe(base.day, n), latest: addDays(base.day, n), rule, ...guess, ...x }));
  if (aud !== false) after("adt1", w(`ADT-1: auditor appointed at the AGM for ${name}`, `ADT-1: ${name} की AGM में auditor की नियुक्ति`), aud ? w("To the Registrar within 15 days of the meeting.", "Meeting के 15 दिन के अंदर Registrar को।") : w("Only if an auditor is appointed at this meeting; usually once in five years.", "तभी, जब इस meeting में auditor चुना जाए; आम तौर पर पाँच साल में एक बार।"), CO_DAYS.adt1, "Section 139(1)");
  after("aoc4", form4, to, CO_DAYS.aoc4, "Section 137(1)", { fee: true, ...figures("aoc4"), ...longer(lastSafe(base.day, CO_DAYS.aoc4), more?.aoc4) }); after("mgt7", formBack, to, CO_DAYS.mgt7, "Section 92(4)", { fee: true, ...figures("mgt7"), ...longer(lastSafe(base.day, CO_DAYS.mgt7), more?.mgt7) }); return out;
}

/* ---------------- fixed days ---------------- */

function fixedRows(d: DatesIn, y: number): CoDate[] {
  const out: CoDate[] = [], end = fyEnd(y), has = end <= d.today ? d.loans(y) : null;
  out.push(made(d, { key: `dpt3:${y}`, y, say: w(`DPT-3: loans and deposits on 31 March ${y + 1}`, `DPT-3: 31 मार्च ${y + 1} के loan और deposit`), sub: w("Every loan counts, also from a bank or a director.", "हर loan गिना जाता है, bank और director का भी।"), due: `${y + 1}-06-30`, rule: "Deposit Rules, rule 16", ...(has === false ? { off: true, why: w("The books show no loan and no deposit on that day.", "किताबों में उस दिन कोई loan या deposit नहीं है।") } : {}) }));
  for (const [h, to, due, en, hi] of [[1, `${y}-09-30`, `${y}-10-31`, `April to September ${y}`, `अप्रैल से सितंबर ${y}`], [2, end, `${y + 1}-04-30`, `October ${y} to March ${y + 1}`, `अक्टूबर ${y} से मार्च ${y + 1}`]] as const) {
    const n = to <= d.today ? d.waiting(to) : null; out.push(made(d, { key: `msme1:${y}:${h}`, y, say: w(`MSME-1: ${en}`, `MSME-1: ${hi}`), sub: n ? w(`${n} micro or small ${n === 1 ? "supplier" : "suppliers"} waited longer than 45 days on ${dayEn(to)}.`, `${dayHi(to)} को ${n} micro या small सप्लायर का bill 45 दिन से पुराना था।`) : w("Only if a bill of a micro or small supplier is older than 45 days on the last day.", "तभी, जब आख़िरी दिन किसी micro या small सप्लायर का bill 45 दिन से पुराना हो।"), due, rule: "S.O. 2751(E) of 2024", ...(n === 0 ? { off: true, why: w("No such bill in the books on that day.", "किताबों में उस दिन ऐसा कोई bill नहीं है।") } : {}) }));
  }
  if (!d.small(y) && !d.co.opc && y >= 2023) for (const [h, to] of [[1, `${y}-09-30`], [2, end]] as const) out.push(made(d, { key: `pas6:${y}:${h}`, y, say: w(`PAS-6: shares in demat form, half-year to ${dayEn(to)}`, `PAS-6: demat share, ${dayHi(to)} तक का छह महीना`), sub: w("A company that is not small keeps its shares in demat form (rule 9B). Your company secretary knows from when.", "जो company small नहीं है उसे share demat में रखने होते हैं (rule 9B)। कब से, यह company secretary बताएँगे।"), due: lastSafe(to, CO_DAYS.pas6), rule: "Rules 9A(8) and 9B" }));
  return out;
}
/** KYC of a director: by 30 June after every third year. A KYC of before April 2025 stands under the old rule, which nobody explains for today. */
export function kycDue(o: { kyc: string; dinDay: string }): string | null {
  const by = (y: number) => `${y}-${CO_KYC.last}`; if (o.kyc >= CO_KYC.from) return by(fyOf(o.kyc) + CO_KYC.every); return !o.kyc && o.dinDay >= CO_KYC.from ? by(fyOf(o.dinDay) + CO_KYC.every + 1) : null;
}
function kycRows(d: DatesIn): CoDate[] {
  return directorsOn(d.c.people, d.today).flatMap((p) => { const o = p.dir as NonNullable<typeof p.dir>, due = kycDue(o); return due ? [made(d, { key: `kyc:${due.slice(0, 4)}:${p.id}`, y: fyOf(due), say: w(`DIR-3 KYC of ${p.name}`, `${p.name} की DIR-3 KYC`), sub: w("By the director, on the Ministry's site; every third year. Then write the day under People.", "Director ख़ुद सरकारी site पर; हर तीसरे साल। फिर तारीख़ “लोग” में लिखें।"), due, rule: "Rule 12A", tick: false, go: `r=people&open=${p.id}` })] : []; });
}
/** Directors whose next KYC cannot be told. */
export const kycOpen = (d: Pick<DatesIn, "c" | "today">) => directorsOn(d.c.people, d.today).filter((p) => p.dir && !kycDue(p.dir));

/** What a decision brings with it: a director came or went, the members took a special resolution, a dividend was declared. */
function eventRows(d: DatesIn): CoDate[] {
  const out: CoDate[] = [], from = d.co.born > d.begin ? d.co.born : d.begin, put = (key: string, on: string, say: Say, sub: Say, n: number, rule: string, go: string) => { if (on >= from && on <= d.today) out.push(made(d, { key, y: fyOf(on), say, sub, due: lastSafe(on, n), latest: addDays(on, n), rule, go })); };
  // The directors of the first day stand in the papers of the incorporation.
  for (const p of d.c.people) if (p.dir) {
    const go = `r=people&open=${p.id}`; if (p.dir.from !== d.co.born) put(`dir12:${p.id}:from`, p.dir.from, w(`DIR-12: ${p.name} became a director`, `DIR-12: ${p.name} director बने`), w("To the Registrar within 30 days.", "30 दिन के अंदर Registrar को।"), CO_DAYS.dir12, "Section 170(2)", go);
    if (p.dir.to) put(`dir12:${p.id}:to`, p.dir.to, w(`DIR-12: ${p.name} is no longer a director`, `DIR-12: ${p.name} अब director नहीं`), w("To the Registrar within 30 days.", "30 दिन के अंदर Registrar को।"), CO_DAYS.dir12, "Section 170(2)", go);
  }
  for (const m of d.c.meetings) if (m.held) {
    const go = `r=meet&open=${m.id}`; if (m.kind !== "board" && m.items.some(isSpecialVote)) put(`mgt14:${m.id}`, m.day, w(`MGT-14: special resolution of ${dayEn(m.day)}`, `MGT-14: ${dayHi(m.day)} का special resolution`), w("To the Registrar within 30 days, with the resolution and the statement of facts.", "30 दिन के अंदर Registrar को, resolution और उसकी वजह के साथ।"), CO_DAYS.mgt14, "Section 117", go);
    if (m.items.some((i) => i.k === "div" || i.k === "divi")) put(`pay:${m.id}`, m.day, w(`Pay the dividend decided on ${dayEn(m.day)}`, `${dayHi(m.day)} को तय हुआ dividend देना`), w(`${MEETS[m.kind].en} ${m.no}: into a separate bank account by ${dayEn(addDays(m.day, CO_DAYS.divBank))}, to the shareholders within 30 days. TDS may have to be kept back.`, `${MEETS[m.kind].hi} ${m.no}: ${dayHi(addDays(m.day, CO_DAYS.divBank))} तक अलग bank खाते में, 30 दिन के अंदर shareholders को। TDS काटना पड़ सकता है।`), CO_DAYS.dividend, "Sections 123(4), 127", go);
  }
  return out;
}
/** The first steps of a company formed in the last year or so. */
function startRows(d: DatesIn): CoDate[] {
  const { born } = d.co; if (!born || born < addDays(d.today, -400)) return []; const y = fyOf(born), first = heldIn(d.c, "board", born, d.today)[0], one = (key: string, say: Say, sub: Say, due: string, rule: string, x: Partial<Draft> = {}) => made(d, { key, y, say, sub, due, rule, ...x });
  return [
    one("firstboard", w("First Board meeting", "पहली Board meeting"), w("Within 30 days of the incorporation.", "Company बनने के 30 दिन के अंदर।"), lastSafe(born, CO_DAYS.board), "Section 173(1)", { tick: false, ...(first ? { done: { day: first.day, ref: first.no } } : {}), go: first ? `r=meet&open=${first.id}` : "r=meet&open=new-board" }),
    one("auditor1", w("First auditor, named by the Board", "पहला auditor, Board चुनता है"), w("Within 30 days of the incorporation; until the first AGM.", "Company बनने के 30 दिन के अंदर; पहली AGM तक के लिए।"), lastSafe(born, CO_DAYS.auditor), "Section 139(6)"),
    one("cert", w("Share certificates for the first shareholders", "पहले shareholders को share certificate"), w("Within two months.", "दो महीने के अंदर।"), addDays(addMonthsTo(born, 2), -1), "Section 56(4)"),
    one("inc20a", w("INC-20A: declaration that the share money has come", "INC-20A: share का पैसा आ गया, यह घोषणा"), w("Before that the company may not begin its business or borrow.", "इससे पहले company काम शुरू नहीं कर सकती, न loan ले सकती है।"), lastSafe(born, CO_DAYS.begin), "Section 10A"),
  ];
}

const ORDER: DateState[] = ["late", "soon", "later", "off", "done"];
/** Everything from the first day of the books until the year that runs now, by its state and its day. */
export function datesOf(d: DatesIn): CoDate[] {
  const first = d.co.born ? firstYear(d.co.born) : 0, out = [...boards(d), ...kycRows(d), ...eventRows(d), ...startRows(d)];
  for (let y = Math.max(fyOf(d.begin) - 1, d.co.born ? fyOf(d.co.born) : 0); y <= fyOf(d.today); y++) { if (y >= first) out.push(...yearRows(d, y)); out.push(...fixedRows(d, y)); }
  return out.filter((r) => (r.more ?? r.due) >= d.begin && (!d.co.born || r.due >= d.co.born)).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || ((a.more ?? a.due) < (b.more ?? b.due) ? -1 : (a.more ?? a.due) > (b.more ?? b.due) ? 1 : 0) * (a.state === "done" ? -1 : 1));
}
/** How many are late or due within two months: the line on the overview. */
export const datesOpen = (rows: CoDate[]) => ({ late: rows.filter((r) => r.state === "late").length, soon: rows.filter((r) => r.state === "soon").length });
