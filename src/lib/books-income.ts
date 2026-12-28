// The income of the year for the income tax, line by line from the profit in the books (docs/ca-books.md): what the law does not take as a
// cost is added back, its own depreciation comes off, a firm's partners get what the law lets them have, earlier losses and the owner's
// other income follow, and the tax on it. A preparation: the CA checks, corrects and signs, and the return is theirs.
//
// A year that is still running is an estimate: the profit of the months so far, carried on to 31 March, or what the owner expects.
// Pure. Money in paise. Rates and limits: lib/books-law.ts; the payments looked at one by one: lib/books-disallow.ts. Tested in
// books-income.test.mjs.
import { accOf, balancesOn, balOf, between, isFirm, isMoneyAcc, isOwn, profitLines, type BookAccount, type Books, type Entity, type Entry, type Say } from "@/lib/books";
import { addDays, daysIn, fyEnd, fyName, fyOf, fyStart } from "@/lib/books-assets";
import { blocksOf, type Block } from "@/lib/books-blocks";
import { staffOpen, type CashOut, type Due, type NoTds, type PfMonth, type SmallDue } from "@/lib/books-disallow";
import { CESS, HOUSE_LOSS, matBp, NEW_ACT, PARTNER_LIMITS, secOf, SURCHARGE, TAX_FROM } from "@/lib/books-law";
import { profitLoss } from "@/lib/books-statements";
import { round10, taxOn, type TaxAs, type TaxOf } from "@/lib/books-tax";
import type { TaxIn } from "@/lib/books-tax-in";
import type { Presumed } from "@/lib/books-turnover";

const w = (en: string, hi: string): Say => ({ en, hi }), sum = (xs: number[]) => xs.reduce((a, p) => a + p, 0), neg = (p: number) => -p || 0, rs = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
export type Line = { id: string; s?: "head" | "sum" | "total" | "small"; say: Say; /** the section it stands under */ sec?: string; p: number | null; note?: Say; /** opens this account */ acc?: string; /** opens this page or list */ href?: string };
export type PartnerRow = { key: string; name: string; /** of the profit after tax: not taxed again at the partner */ share: number; interest: number; interestOk: number; pay: number; payOk: number };
export type Income = {
  y: number; from: string; to: string; /** 31 March has passed */ over: boolean; entity: Entity; as: TaxAs; presume: boolean; lines: Line[];
  /** profit of the whole year before depreciation and partners' pay: written, and still to come */ sofar: number; rest: number;
  /** what would be added if it is not paid by the day of the law */ open: { say: Say; p: number; until: string }[];
  business: number; other: number; /** before the deductions of the old regime */ gross: number; total: number; tax: TaxOf; mat: { book: number; bp: number; total: number } | null; all: number; cut: number; net: number;
  /** goes on to the next year */ loss: number; wear: number; capital: number; blocks: Block[]; partners: PartnerRow[]; limit: number;
};
export type IncomeIn = {
  b: Books; accounts: BookAccount[]; y: number; today: string; t: TaxIn; typed: (y: number) => Record<string, number>; presumed: Presumed; /** the last day for the return */ due: string;
  cash: CashOut[]; /** cash for transport above the usual limit, but within that of goods vehicles */ carried?: number; dues: Due[]; pf: PfMonth[]; small: SmallDue[]; noTds: NoTds[];
  /** not allowed in an earlier year, and paid in this one; `tds`: 30 % of expenses whose TDS was paid in. `older`: owed to small suppliers from before the books, only told to the CA */ back: { dues: number; small: number; tds?: number; older?: number };
};

/** By which table the tax is worked out. */
export function taxAsOf(e: Entity, t: TaxIn): TaxAs {
  if (isFirm(e)) return "firm"; if (e === "company") return t.rate || "co25"; if (t.regime !== "old") return "new"; return e === "huf" || t.abroad || !t.age ? "old" : t.age === "80" ? "old80" : "old60";
}
/** So much of the book profit may go to working partners as pay. */
export const payLimit = (book: number) => { const L = PARTNER_LIMITS, first = Math.min(Math.max(0, book), L.first); return Math.max(L.least, Math.round((first * L.firstBp) / 10_000)) + Math.round((Math.max(0, book - L.first) * L.restBp) / 10_000); };

/* ---------------- partners ---------------- */

/** Interest the law allows on what a partner has in the firm, day by day. */
export function interestOn(b: Books, key: string, from: string, to: string): number {
  let bal = -balOf(balancesOn(b, from), key), day = from, t = 0; const until = (d: string) => { const n = d > day ? daysIn(day, d) - 1 : 0; t += Math.max(0, bal) * n; day = d; };
  for (const e of between(b, from, to)) { const p = -sum(e.lines.filter((l) => l.acc === key).map((l) => l.p)); if (!p) continue; until(e.day); bal += p; } until(addDays(to, 1)); return Math.round((t * PARTNER_LIMITS.interest) / 10_000 / 365);
}
function partnersIn(b: Books, from: string, to: string): PartnerRow[] {
  const rows = b.partners.map((p): PartnerRow => ({ key: p.key, name: accOf(b, p.key).en, share: 0, interest: 0, interestOk: 0, pay: 0, payOk: 0 })), none: PartnerRow = { key: "", name: "", share: 0, interest: 0, interestOk: 0, pay: 0, payOk: 0 };
  for (const e of between(b, from, to)) for (const [acc, k] of [["partner_interest", "interest"], ["partner_salary", "pay"]] as const) {
    let p = sum(e.lines.filter((l) => l.acc === acc).map((l) => l.p)); if (!p) continue; const its = e.lines.filter((l) => l.acc.startsWith("partner:") && Math.sign(l.p) === -Math.sign(p));
    for (const l of its) { const r = rows.find((x) => x.key === l.acc), q = Math.sign(p) * Math.min(Math.abs(p), Math.abs(l.p)); if (r) { r[k] += q; p -= q; } } none[k] += p;
  }
  for (const r of rows) r.interestOk = Math.max(0, Math.min(r.interest, interestOn(b, r.key, from, to))); /* whose it is nobody wrote: nothing is allowed */ none.interestOk = Math.min(0, none.interest); return [...rows, ...(none.interest || none.pay ? [none] : [])];
}

/* ---------------- the business ---------------- */

type Basis = { from: string; to: string; over: boolean; net: number; wear: number; /** the books' own depreciation that comes on 31 March */ soon: number; gain: number; pay: number; interest: number; got: number; fines: number; /** the running year carried on: whole year ÷ days so far */ ratio: number };
function basisOf(x: IncomeIn): Basis {
  const { b, y, today } = x, end = fyEnd(y), over = end <= today, to = over ? end : today, from = fyStart(y) < b.setup.begin ? b.setup.begin : fyStart(y), pl = profitLoss(b, from, to), of = (k: string) => sum([...pl.income, ...pl.costs.flatMap((c) => c.rows)].filter((r) => r.acc === k).map((r) => r.p));
  return { from, to, over, net: pl.net, wear: of("wear"), soon: over ? 0 : sum(between(b, addDays(to, 1), end).flatMap((e) => e.lines.filter((l) => l.acc === "wear").map((l) => l.p))), gain: of("asset_gain"), pay: of("partner_salary"), interest: of("partner_interest"), got: of("interest_in"), fines: of("fines"), ratio: over ? 1 : daysIn(from, end) / daysIn(from, to) };
}
const line = (id: string, en: string, hi: string, p: number | null, more: Partial<Line> = {}): Line => ({ id, say: w(en, hi), p, ...more });
const head = (id: string, en: string, hi: string): Line => line(id, en, hi, null, { s: "head" }), total = (id: string, en: string, hi: string, p: number, more: Partial<Line> = {}): Line => line(id, en, hi, p, { s: "sum", ...more });
const some = (ls: Line[]) => ls.filter((l) => l.p !== 0);

/** From the profit of the books to the profit before depreciation and partners' pay, for the whole year. */
function firstPart(x: IncomeIn, a: Basis): { lines: Line[]; sofar: number; rest: number } {
  const { t, b } = x, firm = isFirm(b.setup.entity), own = firm ? a.pay + a.interest : 0, sofar = a.net + a.wear - a.gain + own + t.early, months = a.net + a.wear - a.gain + own;
  const rest = a.over ? 0 : t.expect !== null ? t.expect - sofar : Math.round(months * a.ratio) - months;
  const lines = [
    line("net", `Profit in the books${a.over ? "" : " so far"}, before income tax`, `हिसाब का मुनाफ़ा${a.over ? "" : " (अब तक)"}, income tax से पहले`, a.net, { href: "pl" }),
    ...some([line("wear", "Add: depreciation in the books", "जोड़ें: हिसाब की घिसावट", a.wear, { acc: "wear" }), line("gain", "Gain or loss on machines and vehicles sold: taken out here", "बेची गई मशीन, गाड़ी का फ़ायदा या नुक़सान: यहाँ से हटाया", neg(a.gain), { acc: "asset_gain" }), ...(firm ? [line("own", "Add: partners' salary and interest", "जोड़ें: partners की तनख़्वाह और ब्याज", own, { acc: "partner_salary" })] : []), line("early", "Profit from 1 April until the books began here", "1 अप्रैल से यहाँ हिसाब शुरू होने तक का मुनाफ़ा", t.early)]),
    ...(a.over ? [] : [line("rest", t.expect !== null ? "Still to come by 31 March, as you expect" : "Still to come by 31 March, if it goes on like this", t.expect !== null ? "31 मार्च तक और आएगा, आपके अंदाज़े से" : "31 मार्च तक और आएगा, अगर ऐसा ही चलता रहा", rest)]),
    total("before", "Profit before depreciation" + (firm ? " and partners' pay" : ""), "घिसावट" + (firm ? " और partners के पैसे" : "") + " से पहले का मुनाफ़ा", sofar + rest),
  ];
  return { lines, sofar, rest: rest || 0 };
}
const cashSum = (x: IncomeIn) => sum(x.cash.filter((r) => !r.free && !r.guess).map((r) => r.cost));
/** What the law does not take as a cost of this year; `said`: what was left out, and why. */
function addedBack(x: IncomeIn, a: Basis): { lines: Line[]; said: Line[]; open: Income["open"] } {
  const { y, t, today, due: until } = x, late = today > until, sec = (k: Parameters<typeof secOf>[0]) => secOf(k, y), pf = x.dues.find((r) => r.k === "pf" && r.cost), small = sum(x.small.filter((r) => !r.open).map((r) => r.cost)), smallOpen = sum(x.small.filter((r) => r.open).map((r) => r.cost));
  // Under the Act of 1961 the workers' part had to be paid by the fund's own day; under the new one until the return's last day. What was open of it on the return's day stands in `staffLate`.
  const staffLate = y < NEW_ACT ? sum(x.pf.map((m) => m.late)) : 0, own = Math.max(0, (pf?.left ?? 0) - (y < NEW_ACT ? sum(x.pf.map((m) => staffOpen(m, late ? until : today))) : 0)), noTds = sum(x.noTds.map((r) => r.off));
  const lines = some([
    line("cash", "Paid in cash, more than ₹10,000 to one person in a day", "नक़द में दिया, एक दिन में एक को ₹10,000 से ज़्यादा", cashSum(x), { sec: sec("cash"), href: "cash" }),
    line("dues", "PF / ESI not paid by the return's last day", "PF / ESI जो return की आख़िरी तारीख़ तक जमा नहीं हुआ", late ? own : 0, { sec: sec("dues"), href: "dues" }),
    line("pf", "The workers' PF / ESI, paid in late", "Staff का PF / ESI, देर से जमा", staffLate, { sec: sec("pf"), href: "dues" }),
    line("small", "Micro and small suppliers not paid in time", "Micro और small सप्लायर, जिन्हें समय पर पैसा नहीं मिला", small, { sec: sec("msme"), href: "small" }),
    line("notds", "30% of expenses without TDS", "जिन ख़र्चों पर TDS नहीं कटा, उनका 30%", late ? noTds : 0, { sec: sec("notds"), href: "notds" }),
    line("fines", "Late fees and penalties", "Late fee और जुर्माना", a.fines, { sec: sec("fines"), acc: "fines", note: w("A fine for breaking a law is never allowed; what only pays for a delay may be. The CA decides.", "क़ानून तोड़ने का जुर्माना कभी ख़र्च नहीं माना जाता; सिर्फ़ देरी का पैसा माना जा सकता है। CA तय करेंगे।") }),
    ...t.adj.filter((r) => r.p > 0).map((r, i) => line(`plus${i}`, r.what || "Added by hand", r.what || "हाथ से जोड़ा", r.p, { href: "ask" })),
  ]);
  const open = [{ say: w("PF / ESI not paid yet", "PF / ESI जो अभी जमा नहीं"), p: late ? 0 : own, until }, { say: w("30% of expenses without TDS", "बिना TDS वाले ख़र्चों का 30%"), p: late ? 0 : noTds, until }, { say: w("Micro and small suppliers not paid yet", "Micro और small सप्लायर, जिन्हें अभी नहीं दिया"), p: smallOpen, until: x.small.filter((r) => r.open).map((r) => r.last).sort()[0] ?? "" }].filter((r) => r.p > 0);
  const y0 = fyOf(x.b.setup.begin), was = x.dues.find((r) => r.k === "pf" && !r.cost), again = sum(x.small.filter((r) => fyOf(r.day) >= y0 && fyOf(r.day) < y).map((r) => r.left)) + (was?.owed ?? 0) - (was?.older ?? 0), older = (x.back.older ?? 0) + (was?.older ?? 0), said = [
    ...(x.carried ? [line("goods", `${rs(x.carried)} paid in cash for transport is not added: for goods vehicles the limit is ₹35,000 a day to one person. For a courier or a taxi it is ₹10,000: ask your CA.`, `भाड़े में नक़द दिया ${rs(x.carried)} नहीं जोड़ा: माल गाड़ी के लिए limit एक दिन में एक को ₹35,000 है। Courier या taxi के लिए ₹10,000 है: CA से पूछें।`, null, { s: "small" })] : []),
    ...(again ? [line("again", `${rs(again)} of earlier years was not paid in this year either (small suppliers, PF / ESI). It was added in its own year, so not again here. When it is paid it comes off; of PF / ESI only the shop's part.`, `पिछले सालों का ${rs(again)} इस साल भी नहीं चुकाया (छोटे सप्लायर, PF / ESI)। वह अपने साल में जुड़ चुका है, इसलिए यहाँ दोबारा नहीं। चुकाने पर घटेगा; PF / ESI में सिर्फ़ दुकान का हिस्सा।`, null, { s: "small" })] : []),
    ...(older ? [line("older", `${rs(older)} was owed from before these books (small suppliers, PF / ESI). It is left out here, also when it is paid. What an earlier return did not allow comes off in the year of payment: ask your CA.`, `इन किताबों से पहले का ${rs(older)} देना था (छोटे सप्लायर, PF / ESI)। वह यहाँ नहीं गिना, चुकाने पर भी नहीं। पिछली return में जो नहीं माना गया था, वह चुकाने वाले साल में घटता है: CA से पूछें।`, null, { s: "small" })] : []),
  ]; return { lines, said, open };
}
function takenOff(x: IncomeIn, a: Basis, blocks: Block[]): Line[] {
  const { y, t } = x, idle = sum(blocks.map((r) => r.idle)); return some([
    line("itwear", "Depreciation at the income tax's rates", "Income tax के हिसाब की घिसावट", neg(sum(blocks.map((r) => r.wear))), { sec: secOf("wear", y), href: "blocks", ...(idle ? { note: w(`Nothing for ${rs(idle)} of things not used by 31 March: it starts in the year of their first use.`, `${rs(idle)} की चीज़ें 31 मार्च तक इस्तेमाल नहीं हुईं, उन पर कुछ नहीं: जिस साल पहली बार चलेंगी, उस साल से।`) } : {}) }),
    line("back", "Dues of earlier years, paid in this year", "पिछले सालों का बाक़ी, जो इस साल चुकाया", neg(x.back.dues + x.back.small), { sec: secOf("dues", y) }),
    line("backtds", "30% of expenses of earlier years, whose TDS was paid in this year", "पिछले सालों के उन ख़र्चों का 30%, जिनका TDS इस साल जमा हुआ", neg(x.back.tds ?? 0), { sec: secOf("notds", y) }),
    line("got", "Interest received: counted below", "मिला हुआ ब्याज: नीचे गिना है", neg(a.got), { acc: "interest_in" }),
    ...t.adj.filter((r) => r.p < 0).map((r, i) => line(`minus${i}`, r.what || "Taken off by hand", r.what || "हाथ से घटाया", r.p, { href: "ask" })),
  ]);
}
/** A firm's own pay to its partners, up to the limits. */
function partnersPart(x: IncomeIn, a: Basis, before: number): { lines: Line[]; partners: PartnerRow[]; limit: number; off: number } {
  const partners = partnersIn(x.b, a.from, a.to), interest = Math.round(sum(partners.map((p) => p.interestOk)) * a.ratio), book = before - interest, limit = payLimit(book), want = Math.round(sum(partners.map((p) => p.pay)) * a.ratio), pay = Math.max(0, Math.min(want, limit)), lost = partners.find((p) => !p.key)?.interest ?? 0, over = Math.round((a.interest - Math.max(0, lost)) * a.ratio) - interest, sec = secOf("partner", x.y);
  if (want > 0) { let left = Math.round(pay / a.ratio); partners.forEach((p, i) => { p.payOk = i === partners.length - 1 ? left : Math.round((p.pay * pay) / want); left -= p.payOk; }); }
  const lines = [...some([line("interest", "Interest to partners, up to 12%", "Partners का ब्याज, 12% तक", neg(interest), { sec, ...(over > 0 ? { note: w(`₹${Math.round(over / 100).toLocaleString("en-IN")} is above 12% and not allowed.`, `₹${Math.round(over / 100).toLocaleString("en-IN")} 12% से ऊपर है, वह नहीं माना जाएगा।`) } : {}) })]), ...(lost > 0 ? [line("whose", `${rs(lost)} of partners' interest has no partner's name on it, so it is not allowed. Open the entry and choose the partner: then up to 12% a year counts.`, `Partners के ब्याज में ${rs(lost)} पर किसी partner का नाम नहीं है, इसलिए नहीं माना गया। Entry खोलकर partner चुनें: तब साल का 12% तक माना जाएगा।`, null, { s: "small", acc: "partner_interest" })] : []), total("book", "Book profit", "Book profit", book), ...some([line("pay", "Salary to working partners, up to the limit", "काम करने वाले partners की तनख़्वाह, limit तक", neg(pay), { sec, note: w(`At most ₹${Math.round(limit / 100).toLocaleString("en-IN")}${want > limit ? `; ₹${Math.round((want - limit) / 100).toLocaleString("en-IN")} is above it` : ""}. Only what the partnership deed allows.`, `ज़्यादा से ज़्यादा ₹${Math.round(limit / 100).toLocaleString("en-IN")}${want > limit ? `; ₹${Math.round((want - limit) / 100).toLocaleString("en-IN")} उससे ऊपर है` : ""}। सिर्फ़ उतना जितना partnership deed में लिखा है।`) })])];
  return { lines, partners, limit, off: interest + pay };
}

/* ---------------- all of it ---------------- */

type Other = { lines: Line[]; salary: number; rest: number; capital: number };
function otherPart(x: IncomeIn, a: Basis, blocks: Block[], as: TaxAs): Other {
  const { t, y } = x, gain = sum(blocks.map((r) => r.gain)), of = (k: string) => t.other.filter((r) => r.k === k), house = sum(of("house").map((r) => r.p)), houseOk = house >= 0 ? house : as === "new" ? 0 : Math.max(house, -HOUSE_LOSS), own = isOwn(x.b.setup.entity), rows = own ? t.other : t.other.filter((r) => r.k !== "salary");
  const lines = [...some([line("blockgain", "Gain on machines and vehicles sold (short-term)", "बेची गई मशीन, गाड़ी का फ़ायदा (short-term)", Math.max(0, gain), { sec: secOf("sold", y), href: "blocks" }), line("interest_in", "Interest received, from the books", "मिला हुआ ब्याज, हिसाब से", a.got, { acc: "interest_in" })]), ...rows.map((r, i) => line(`other${i}`, r.what || "Other income", r.what || "दूसरी कमाई", r.p, { href: "ask" })),
    ...some([line("house", "Loss from a house: not all of it counts", "मकान का नुक़सान: पूरा नहीं गिना जाता", houseOk - house)])];
  return { lines, salary: own ? sum(of("salary").map((r) => r.p)) : 0, rest: Math.max(0, gain) + a.got + sum(rows.filter((r) => r.k !== "salary" && r.k !== "house").map((r) => r.p)) + houseOk, capital: Math.max(0, -gain) };
}
const oldWear = (p: number, y: number) => line("oldwear", "Less: depreciation of earlier years that found no income", "घटाएँ: पिछले सालों की घिसावट जो घट नहीं पाई थी", neg(p), { sec: secOf("oldWear", y) });
/** Losses: this year's against other income (never a salary), earlier ones only against the business, old depreciation against all but a salary. This year's loss from a house goes before the earlier ones (section 109, old 71). */
function lossPart(business: number, o: Other, t: TaxIn, wear: number, y: number): { lines: Line[]; income: number; loss: number; wear: number } {
  if (business < 0) { const eat = Math.min(-business, Math.max(0, o.rest)), left = -business - eat, dep = Math.min(left, wear), free = Math.min(Math.max(0, o.rest - eat), t.wear); return { lines: some([oldWear(free, y)]), income: o.salary + o.rest - eat - free, loss: t.loss + left - dep, wear: t.wear - free + dep }; }
  const free = Math.max(0, business - Math.max(0, -(o.rest + o.salary))), old = Math.min(free, t.loss), dep = Math.min(free - old + Math.max(0, o.rest), t.wear);
  return { lines: some([line("oldloss", "Less: business loss of earlier years", "घटाएँ: पिछले सालों का नुक़सान", neg(old), { sec: secOf("loss", y) }), oldWear(dep, y)]), income: business - old - dep + o.rest + o.salary, loss: t.loss - old, wear: t.wear - dep };
}
/** A company in the usual regime pays at least this on the profit of its books. The surcharge goes by that profit; just above a step, tax and surcharge together never grow by more than the profit does. */
function matOf(as: TaxAs, y: number, profit: number): Income["mat"] {
  if (as !== "co25" && as !== "co30") return null; const book = Math.max(0, profit), bp = matBp(y), tax = Math.round((book * bp) / 10_000), steps = SURCHARGE.company, i = steps.findIndex(([to]) => to === null || book <= to), [at, less] = i ? [steps[i - 1][0] as number, steps[i - 1][1]] : [0, 0];
  const s = i ? Math.max(0, Math.round(Math.min((tax * steps[i][1]) / 10_000, ((at * bp) / 10_000) * (1 + less / 10_000) + book - at - tax))) : 0; return { book, bp, total: tax + s + Math.round(((tax + s) * CESS) / 10_000) };
}

/** TDS and TCS that others kept back in the year, by the books. */
export function cutIn(b: Books, from: string, to: string): number {
  // Money that comes in against it is a refund of an earlier year.
  const back = (e: Entry) => e.lines.some((l) => isMoneyAcc(l.acc) && l.p > 0); return sum(between(b, from, to).flatMap((e) => e.lines.filter((l) => l.acc === "tds_rec" && (l.p > 0 || !back(e))).map((l) => l.p)));
}

const NO_TAX: TaxOf = { tax: 0, rebate: 0, surcharge: 0, cess: 0, total: 0 };
/** Why an earlier loss and old depreciation stay as they are under the presumptive scheme. */
const keptSay = (y: number, prof: boolean, p: number): Say => (y >= NEW_ACT ? w(`By the words of section 58(4) no earlier loss and no old depreciation comes off under this scheme: ${rs(p)} stays as carried on. Your CA decides.`, `धारा 58(4) के शब्दों में इस तरीक़े में न पिछला नुक़सान घटता है, न पुरानी घिसावट: ${rs(p)} आगे के लिए वैसे ही रहता है। फ़ैसला CA का।`)
  : w(`By section ${secOf(prof ? "prof" : "presume", y)}(2) old depreciation counts as taken off already under this scheme: ${rs(p)} is not taken off and stays as carried on. Your CA decides.`, `धारा ${secOf(prof ? "prof" : "presume", y)}(2) में इस तरीक़े में पुरानी घिसावट घटी हुई मानी जाती है: ${rs(p)} यहाँ नहीं घटाया, आगे के लिए वैसे ही रहता है। फ़ैसला CA का।`));
export function incomeOf(x: IncomeIn): Income {
  const { b, y, t, accounts } = x, e = b.setup.entity, a = basisOf(x), as = taxAsOf(e, t), blocks = blocksOf(accounts, b.setup.begin, y, x.typed), presume = t.presume && x.presumed.ok, lines: Line[] = [head("h1", "Business", "कारोबार")];
  let business: number, open: Income["open"] = [], partners: PartnerRow[] = isFirm(e) ? partnersIn(b, a.from, a.to) : [], limit = 0;
  const one = firstPart(x, a), { sofar, rest } = one, wear = sum(blocks.map((r) => r.wear)), /** the profit the books will show for the whole year */ whole = sofar + rest - a.wear - a.soon + a.gain - (isFirm(e) ? Math.round((a.pay + a.interest) * a.ratio) : 0);
  const kept = { loss: presume && y >= NEW_ACT ? t.loss : 0, wear: presume ? t.wear : 0 };
  if (presume) {
    const p = x.presumed; business = Math.round(p.income * a.ratio); partners.forEach((r) => { r.payOk = 0; r.interestOk = 0; });
    lines.push(line("turn", `Sales of the year${a.over ? "" : ", carried on to 31 March"}`, `साल की बिक्री${a.over ? "" : ", 31 मार्च तक के अंदाज़े से"}`, Math.round(p.turn.total * a.ratio), { s: "small", ...(a.from > fyStart(y) ? { note: w("Only since the books began: the sales from 1 April until then are not in it. Tell your CA.", "सिर्फ़ किताबें शुरू होने के बाद की: 1 अप्रैल से तब तक की बिक्री इसमें नहीं है। CA को बताएँ।") } : {}) }), total("business", p.prof ? "Income by the presumptive scheme: 50% of it" : "Income by the presumptive scheme: 6% of what came by bank, 8% of the rest", p.prof ? "Presumptive तरीक़े से कमाई: उसका 50%" : "Presumptive तरीक़े से कमाई: bank से आए पर 6%, बाक़ी पर 8%", business, { sec: secOf(p.prof ? "prof" : "presume", y), ...(kept.loss || kept.wear ? { note: keptSay(y, p.prof, kept.loss + kept.wear) } : {}) }));
  } else {
    const add = addedBack(x, a), off = takenOff(x, a, blocks), before = sofar + rest + sum([...add.lines, ...off].map((l) => l.p ?? 0)); open = add.open; lines.push(...one.lines);
    if (add.lines.length) lines.push(head("h2", "Added back: not a cost for the income tax", "जोड़ा: income tax में ये ख़र्च नहीं माने जाते"), ...add.lines); lines.push(...add.said); if (off.length) lines.push(head("h3", "Taken off", "घटाया"), ...off);
    if (isFirm(e)) { const p = partnersPart(x, a, before); lines.push(...p.lines); partners = p.partners; limit = p.limit; business = before - p.off; } else business = before; lines.push(total("business", "Income from the business", "कारोबार की कमाई", business));
  }
  const o = otherPart(x, a, blocks, as), l = lossPart(business, o, { ...t, loss: t.loss - kept.loss, wear: t.wear - kept.wear }, presume ? 0 : wear, y), off = as === "new" ? 0 : Math.min(t.off, Math.max(0, l.income)); lines.push(...l.lines); if (o.lines.length) lines.push(head("h4", "Other income", "दूसरी कमाई"), ...o.lines);
  if (off) lines.push(line("off", "Less: deductions", "घटाएँ: छूट (80C वग़ैरह)", neg(off), { href: "ask" })); const known = y >= TAX_FROM, income = Math.max(0, round10(l.income - off)), tax = known ? taxOn(income, as, e === "prop" && !t.abroad) : NO_TAX, mat = known ? matOf(as, y, whole) : null, all = round10(Math.max(tax.total, mat?.total ?? 0)), cut = known ? cutIn(b, a.from, a.to) + t.cut : 0;
  lines.push(line("total", "Total income", "कुल कमाई", income, { s: "total" }), ...(!known ? [line("notax", `The income tax of ${fyName(y)} is not worked out here: the app has the rates from ${fyName(TAX_FROM)} on. Ask your CA.`, `${fyName(y)} का income tax यहाँ नहीं निकाला गया: app में दरें ${fyName(TAX_FROM)} से हैं। CA से पूछें।`, null, { s: "small" })] : [...taxLines(tax, mat, as, all, y), ...some([line("cut", "Less: TDS and TCS kept back by others", "घटाएँ: दूसरों का काटा हुआ TDS / TCS", neg(cut), { acc: "tds_rec" })]), line("topay", "Tax still to be paid by yourself, before advance tax", "Tax जो ख़ुद भरना है (advance tax से पहले)", all - cut, { s: "total" })]));
  const after = whole - all; if (partners.length) for (const p of profitLines(b, after)) { const r = partners.find((v) => v.key === p.acc); if (r) r.share = neg(p.p); }
  return { y, from: a.from, to: a.to, over: a.over, entity: e, as, presume, lines, sofar, rest, open, business, other: o.rest + o.salary, gross: Math.max(0, round10(l.income)), total: income, tax, mat, all, cut, net: all - cut, loss: l.loss + kept.loss, wear: l.wear + kept.wear, capital: o.capital, blocks, partners, limit };
}
export const AS_SAY: Record<TaxAs, Say> = {
  new: w("New regime", "नई व्यवस्था (new regime)"), old: w("Old regime", "पुरानी व्यवस्था (old regime)"), old60: w("Old regime, 60 to 79 years", "पुरानी व्यवस्था, उम्र 60 से 79"), old80: w("Old regime, 80 years and more", "पुरानी व्यवस्था, उम्र 80 या ज़्यादा"), firm: w("Firm or LLP: 30%", "Firm या LLP: 30%"),
  co25: w("Company: 25%", "Company: 25%"), co30: w("Company: 30%", "Company: 30%"), co22: w("Company: 22% (section 115BAA, new 200)", "Company: 22% (धारा 115BAA, नई 200)"), co15: w("Company: 15% (section 115BAB, new 201)", "Company: 15% (धारा 115BAB, नई 201)"),
};
function taxLines(t: TaxOf, mat: Income["mat"], as: TaxAs, all: number, y: number): Line[] {
  const s = AS_SAY[as], higher = !!mat && mat.total > t.total; return [
    line("tax", `Tax on it (${s.en})`, `उस पर tax (${s.hi})`, t.tax), ...some([line("rebate", "Less: rebate for small incomes", "घटाएँ: कम कमाई की छूट (rebate)", neg(t.rebate)), line("surcharge", "Surcharge", "Surcharge", t.surcharge), line("cess", "Health and education cess, 4%", "Health और education cess, 4%", t.cess)]),
    ...(higher && mat ? [line("mat", `Minimum tax (MAT, ${mat.bp / 100}% of the profit in the books) is higher`, `कम से कम tax (MAT, हिसाब के मुनाफ़े का ${mat.bp / 100}%) ज़्यादा है`, mat.total - t.total, { sec: secOf("mat", y) })] : []), line("all", `Tax of the year ${fyName(y)}`, `साल ${fyName(y)} का tax`, all, { s: "sum" }),
  ];
}
