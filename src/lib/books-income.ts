// The income of the year for the income tax, line by line from the profit in the books (docs/ca-books.md): what the law does not take as a
// cost is added back, its own depreciation comes off, a firm's partners get what the law lets them have, earlier losses and the owner's
// other income follow, and the tax on it. A preparation: the CA checks, corrects and signs, and the return is theirs.
//
// A year that is still running is an estimate: the profit of the months so far, carried on to 31 March, or what the owner expects.
// Pure. Money in paise. Rates and limits: lib/books-law.ts; the payments looked at one by one: lib/books-disallow.ts. Tested in
// books-income.test.mjs.
import { accOf, balancesOn, balOf, between, isFirm, isMoneyAcc, isOwn, profitLines, type BookAccount, type Books, type Entity, type Entry, type Say } from "@/lib/books";
import { addDays, daysIn, fyEnd, fyName, fyStart } from "@/lib/books-assets";
import { blocksOf, type Block } from "@/lib/books-blocks";
import type { CashOut, Due, NoTds, PfMonth, SmallDue } from "@/lib/books-disallow";
import { CESS, HOUSE_LOSS, matBp, NEW_ACT, PARTNER_LIMITS, secOf } from "@/lib/books-law";
import { profitLoss } from "@/lib/books-statements";
import { round10, taxOn, type TaxAs, type TaxOf } from "@/lib/books-tax";
import type { TaxIn } from "@/lib/books-tax-in";
import type { Presumed } from "@/lib/books-turnover";

const w = (en: string, hi: string): Say => ({ en, hi }), sum = (xs: number[]) => xs.reduce((a, p) => a + p, 0), neg = (p: number) => -p || 0;
export type Line = { id: string; s?: "head" | "sum" | "total" | "small"; say: Say; /** the section it stands under */ sec?: string; p: number | null; note?: Say; /** opens this account */ acc?: string; /** opens this page or list */ href?: string };
export type PartnerRow = { key: string; name: string; /** of the profit after tax: not taxed again at the partner */ share: number; interest: number; interestOk: number; pay: number; payOk: number };
export type Income = {
  y: number; from: string; to: string; /** 31 March has passed */ over: boolean; entity: Entity; as: TaxAs; presume: boolean; lines: Line[];
  /** profit of the whole year before depreciation and partners' pay: written, and still to come */ sofar: number; rest: number;
  /** what would be added if it is not paid by the day of the law */ open: { say: Say; p: number; until: string }[];
  business: number; other: number; total: number; tax: TaxOf; mat: { book: number; bp: number; total: number } | null; all: number; cut: number; net: number;
  /** goes on to the next year */ loss: number; wear: number; capital: number; blocks: Block[]; partners: PartnerRow[]; limit: number;
};
export type IncomeIn = {
  b: Books; accounts: BookAccount[]; y: number; today: string; t: TaxIn; typed: (y: number) => Record<string, number>; presumed: Presumed; /** the last day for the return */ due: string;
  cash: CashOut[]; dues: Due[]; pf: PfMonth[]; small: SmallDue[]; noTds: NoTds[]; /** dues of the year before that were not allowed then and were paid in this year */ back: { dues: number; small: number };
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
  for (const r of rows) r.interestOk = Math.max(0, Math.min(r.interest, interestOn(b, r.key, from, to))); none.interestOk = none.interest; return [...rows, ...(none.interest || none.pay ? [none] : [])];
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
/** What the law does not take as a cost of this year. */
function addedBack(x: IncomeIn, a: Basis): { lines: Line[]; open: Income["open"] } {
  const { y, t, today, due: until } = x, late = today > until, sec = (k: Parameters<typeof secOf>[0]) => secOf(k, y), pf = x.dues.find((r) => r.k === "pf"), small = sum(x.small.filter((r) => !r.open).map((r) => r.cost)), smallOpen = sum(x.small.filter((r) => r.open).map((r) => r.cost));
  // Under the Act of 1961 the workers' part had to be paid by the fund's own day; under the new one until the return's last day.
  const staffLate = y < NEW_ACT ? sum(x.pf.map((m) => m.late)) : 0, own = Math.max(0, (pf?.left ?? 0) - (y < NEW_ACT ? sum(x.pf.map((m) => Math.min(m.left, m.staff))) : 0)), cut = sum(x.noTds.filter((r) => r.why === "cut").map((r) => r.off)), paid = sum(x.noTds.filter((r) => r.why === "paid").map((r) => r.off));
  const lines = some([
    line("cash", "Paid in cash, more than ₹10,000 to one person in a day", "नक़द में दिया, एक दिन में एक को ₹10,000 से ज़्यादा", cashSum(x), { sec: sec("cash"), href: "cash" }),
    line("dues", "PF / ESI not paid by the return's last day", "PF / ESI जो return की आख़िरी तारीख़ तक जमा नहीं हुआ", late ? own : 0, { sec: sec("dues"), href: "dues" }),
    line("pf", "The workers' PF / ESI, paid in late", "Staff का PF / ESI, देर से जमा", staffLate, { sec: sec("pf"), href: "dues" }),
    line("small", "Micro and small suppliers not paid in time", "Micro और small सप्लायर, जिन्हें समय पर पैसा नहीं मिला", small, { sec: sec("msme"), href: "small" }),
    line("notds", "30% of expenses without TDS", "जिन ख़र्चों पर TDS नहीं कटा, उनका 30%", late ? cut + paid : 0, { sec: sec("notds"), href: "notds" }),
    line("fines", "Late fees and penalties", "Late fee और जुर्माना", a.fines, { sec: sec("fines"), acc: "fines", note: w("A fine for breaking a law is never allowed; what only pays for a delay may be. The CA decides.", "क़ानून तोड़ने का जुर्माना कभी ख़र्च नहीं माना जाता; सिर्फ़ देरी का पैसा माना जा सकता है। CA तय करेंगे।") }),
    ...t.adj.filter((r) => r.p > 0).map((r, i) => line(`plus${i}`, r.what || "Added by hand", r.what || "हाथ से जोड़ा", r.p, { href: "ask" })),
  ]);
  const open = [{ say: w("PF / ESI not paid yet", "PF / ESI जो अभी जमा नहीं"), p: late ? 0 : own, until }, { say: w("30% of expenses without TDS", "बिना TDS वाले ख़र्चों का 30%"), p: late ? 0 : cut + paid, until }, { say: w("Micro and small suppliers not paid yet", "Micro और small सप्लायर, जिन्हें अभी नहीं दिया"), p: smallOpen, until: x.small.filter((r) => r.open).map((r) => r.last).sort()[0] ?? "" }].filter((r) => r.p > 0); return { lines, open };
}
function takenOff(x: IncomeIn, a: Basis, blocks: Block[]): Line[] {
  const { y, t } = x; return some([
    line("itwear", "Depreciation at the income tax's rates", "Income tax के हिसाब की घिसावट", neg(sum(blocks.map((r) => r.wear))), { sec: secOf("wear", y), href: "blocks" }),
    line("back", "Dues of last year, paid in this year", "पिछले साल का बाक़ी, जो इस साल चुकाया", neg(x.back.dues + x.back.small), { sec: secOf("dues", y) }),
    line("got", "Interest received: counted below", "मिला हुआ ब्याज: नीचे गिना है", neg(a.got), { acc: "interest_in" }),
    ...t.adj.filter((r) => r.p < 0).map((r, i) => line(`minus${i}`, r.what || "Taken off by hand", r.what || "हाथ से घटाया", r.p, { href: "ask" })),
  ]);
}
/** A firm's own pay to its partners, up to the limits. */
function partnersPart(x: IncomeIn, a: Basis, before: number): { lines: Line[]; partners: PartnerRow[]; limit: number; off: number } {
  const partners = partnersIn(x.b, a.from, a.to), interest = Math.round(sum(partners.map((p) => p.interestOk)) * a.ratio), book = before - interest, limit = payLimit(book), want = Math.round(sum(partners.map((p) => p.pay)) * a.ratio), pay = Math.max(0, Math.min(want, limit)), over = Math.round(a.interest * a.ratio) - interest, sec = secOf("partner", x.y);
  if (want > 0) { let left = Math.round(pay / a.ratio); partners.forEach((p, i) => { p.payOk = i === partners.length - 1 ? left : Math.round((p.pay * pay) / want); left -= p.payOk; }); }
  const lines = [...some([line("interest", "Interest to partners, up to 12%", "Partners का ब्याज, 12% तक", neg(interest), { sec, ...(over > 0 ? { note: w(`₹${Math.round(over / 100).toLocaleString("en-IN")} is above 12% and not allowed.`, `₹${Math.round(over / 100).toLocaleString("en-IN")} 12% से ऊपर है, वह नहीं माना जाएगा।`) } : {}) })]), total("book", "Book profit", "Book profit", book), ...some([line("pay", "Salary to working partners, up to the limit", "काम करने वाले partners की तनख़्वाह, limit तक", neg(pay), { sec, note: w(`At most ₹${Math.round(limit / 100).toLocaleString("en-IN")}${want > limit ? `; ₹${Math.round((want - limit) / 100).toLocaleString("en-IN")} is above it` : ""}. Only what the partnership deed allows.`, `ज़्यादा से ज़्यादा ₹${Math.round(limit / 100).toLocaleString("en-IN")}${want > limit ? `; ₹${Math.round((want - limit) / 100).toLocaleString("en-IN")} उससे ऊपर है` : ""}। सिर्फ़ उतना जितना partnership deed में लिखा है।`) })])];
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
/** Losses: this year's against other income (never a salary), earlier ones only against the business, old depreciation against all but a salary. */
function lossPart(business: number, o: Other, t: TaxIn, wear: number, y: number): { lines: Line[]; income: number; loss: number; wear: number } {
  if (business < 0) { const eat = Math.min(-business, Math.max(0, o.rest)), left = -business - eat, dep = Math.min(left, wear), free = Math.min(Math.max(0, o.rest - eat), t.wear); return { lines: some([oldWear(free, y)]), income: o.salary + o.rest - eat - free, loss: t.loss + left - dep, wear: t.wear - free + dep }; }
  const old = Math.min(business, t.loss), dep = Math.min(business - old + Math.max(0, o.rest), t.wear);
  return { lines: some([line("oldloss", "Less: business loss of earlier years", "घटाएँ: पिछले सालों का नुक़सान", neg(old), { sec: secOf("loss", y) }), oldWear(dep, y)]), income: business - old - dep + o.rest + o.salary, loss: t.loss - old, wear: t.wear - dep };
}
/** A company in the usual regime pays at least this on the profit of its books. */
function matOf(as: TaxAs, y: number, book: number): Income["mat"] { if (as !== "co25" && as !== "co30") return null; const bp = matBp(y), tax = Math.round((Math.max(0, book) * bp) / 10_000), all = taxOn(Math.max(0, book), as), s = all.tax ? Math.round((tax * all.surcharge) / all.tax) : 0; return { book: Math.max(0, book), bp, total: tax + s + Math.round(((tax + s) * CESS) / 10_000) }; }

/** TDS and TCS that others kept back in the year, by the books. */
export function cutIn(b: Books, from: string, to: string): number {
  // Money that comes in against it is a refund of an earlier year.
  const back = (e: Entry) => e.lines.some((l) => isMoneyAcc(l.acc) && l.p > 0); return sum(between(b, from, to).flatMap((e) => e.lines.filter((l) => l.acc === "tds_rec" && (l.p > 0 || !back(e))).map((l) => l.p)));
}

export function incomeOf(x: IncomeIn): Income {
  const { b, y, t, accounts } = x, e = b.setup.entity, a = basisOf(x), as = taxAsOf(e, t), blocks = blocksOf(accounts, b.setup.begin, y, x.typed), presume = t.presume && x.presumed.ok, lines: Line[] = [head("h1", "Business", "कारोबार")];
  let business: number, open: Income["open"] = [], partners: PartnerRow[] = isFirm(e) ? partnersIn(b, a.from, a.to) : [], limit = 0;
  const one = firstPart(x, a), { sofar, rest } = one, wear = sum(blocks.map((r) => r.wear)), /** the profit the books will show for the whole year */ whole = sofar + rest - a.wear - a.soon + a.gain - (isFirm(e) ? Math.round((a.pay + a.interest) * a.ratio) : 0);
  if (presume) {
    const p = x.presumed; business = Math.round(p.income * a.ratio); partners.forEach((r) => { r.payOk = 0; r.interestOk = 0; });
    lines.push(line("turn", `Sales of the year${a.over ? "" : ", carried on to 31 March"}`, `साल की बिक्री${a.over ? "" : ", 31 मार्च तक के अंदाज़े से"}`, Math.round(p.turn.total * a.ratio), { s: "small" }), total("business", p.prof ? "Income by the presumptive scheme: 50% of it" : "Income by the presumptive scheme: 6% of what came by bank, 8% of the rest", p.prof ? "Presumptive तरीक़े से कमाई: उसका 50%" : "Presumptive तरीक़े से कमाई: bank से आए पर 6%, बाक़ी पर 8%", business, { sec: secOf(p.prof ? "prof" : "presume", y) }));
  } else {
    const add = addedBack(x, a), off = takenOff(x, a, blocks), before = sofar + rest + sum([...add.lines, ...off].map((l) => l.p ?? 0)); open = add.open; lines.push(...one.lines);
    if (add.lines.length) lines.push(head("h2", "Added back: not a cost for the income tax", "जोड़ा: income tax में ये ख़र्च नहीं माने जाते"), ...add.lines); if (off.length) lines.push(head("h3", "Taken off", "घटाया"), ...off);
    if (isFirm(e)) { const p = partnersPart(x, a, before); lines.push(...p.lines); partners = p.partners; limit = p.limit; business = before - p.off; } else business = before; lines.push(total("business", "Income from the business", "कारोबार की कमाई", business));
  }
  const o = otherPart(x, a, blocks, as), l = lossPart(business, o, t, presume ? 0 : wear, y), off = as === "new" ? 0 : Math.min(t.off, Math.max(0, l.income)); lines.push(...l.lines); if (o.lines.length) lines.push(head("h4", "Other income", "दूसरी कमाई"), ...o.lines);
  if (off) lines.push(line("off", "Less: deductions", "घटाएँ: छूट (80C वग़ैरह)", neg(off), { href: "ask" })); const income = Math.max(0, round10(l.income - off)), tax = taxOn(income, as, e === "prop" && !t.abroad), mat = matOf(as, y, whole), all = round10(Math.max(tax.total, mat?.total ?? 0)), cut = cutIn(b, a.from, a.to) + t.cut;
  lines.push(line("total", "Total income", "कुल कमाई", income, { s: "total" }), ...taxLines(tax, mat, as, all, y), ...some([line("cut", "Less: TDS and TCS kept back by others", "घटाएँ: दूसरों का काटा हुआ TDS / TCS", neg(cut), { acc: "tds_rec" })]), line("topay", "Tax still to be paid by yourself, before advance tax", "Tax जो ख़ुद भरना है (advance tax से पहले)", all - cut, { s: "total" }));
  const after = whole - all; if (partners.length) for (const p of profitLines(b, after)) { const r = partners.find((v) => v.key === p.acc); if (r) r.share = neg(p.p); }
  return { y, from: a.from, to: a.to, over: a.over, entity: e, as, presume, lines, sofar, rest, open, business, other: o.rest + o.salary, total: income, tax, mat, all, cut, net: all - cut, loss: l.loss, wear: l.wear, capital: o.capital, blocks, partners, limit };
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
