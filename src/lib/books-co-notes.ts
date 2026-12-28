// What a company's accounts have to say beyond the balance sheet and the profit and loss (docs/ca-books.md, "Company"): the share capital
// and who holds it, the eleven ratios, the points of the additional regulatory information, and the dues to micro and small enterprises.
// Schedule III of the Companies Act, 2013; the ratios as the ICAI works them out (lib/books-law.ts, CO_LAW.ratios). Figures from the final
// accounts and the share register, answers from the questions about the year. Pure. Money in paise. Tested in books-co.test.mjs.
import { fyName, fyOf } from "@/lib/books-assets";
import { agmOf, directorsOn, holdersOn, partSay, ROLES, WAYS } from "@/lib/books-co";
import type { Say } from "@/lib/books-accounts";
import { answer } from "@/lib/books-co-asks";
import { loanFlow, type CoFacts } from "@/lib/books-co-facts";
import { marksOf, smallDues } from "@/lib/books-disallow";
import { finalAccounts, type Final, type FinalIn, type Place } from "@/lib/books-final";
import { HOLDER_BP, RATIO_BP } from "@/lib/books-law";
import type { TextPart } from "@/lib/books-print";
import { daySay, spanSay, type Column, type Report, type ReportRow } from "@/lib/books-report";
import { plainOf } from "@/lib/doc-blocks";
import { inr } from "@/lib/jewellery";

const w = (en: string, hi: string): Say => ({ en, hi }), col = (en: string, hi: string, k: Column["k"], width: number): Column => ({ en, hi, k, w: width });
const num = (n: number) => n.toLocaleString("en-IN");

/* ---------------- ratios ---------------- */

export type Ratio = { k: string; name: Say; how: Say; /** hundredths of the figure (a ratio) or of a per cent */ now: number | null; was: number | null; pct: boolean; /** change against last year in hundredths of a per cent */ change: number | null; /** the reason the company wrote */ why: string };
const NOW: Place[] = ["c_invest", "stock", "debtors", "cash", "st_adv", "c_other"], DUE: Place[] = ["st_loans", "msme", "payables", "ocl", "st_prov"], GOODS: Place[] = ["materials", "purchases", "change"];
const NAMES: Record<string, [Say, Say, boolean]> = {
  current: [w("Current ratio", "Current ratio"), w("Current assets / current liabilities", "एक साल के अंदर मिलने वाला / एक साल के अंदर देने वाला"), false], debt: [w("Debt-equity ratio", "Debt-equity ratio"), w("All borrowings / shareholders' funds", "सारे loan / shareholders का पैसा"), false],
  service: [w("Debt service coverage ratio", "Debt service coverage ratio"), w("Profit after tax + depreciation + finance costs / finance costs + loans paid back", "Tax के बाद मुनाफ़ा + घिसावट + ब्याज / ब्याज + चुकाया loan"), false], equity: [w("Return on equity ratio", "Return on equity ratio"), w("Profit after tax / average shareholders' funds", "Tax के बाद मुनाफ़ा / shareholders का औसत पैसा"), true],
  stock: [w("Inventory turnover ratio", "Inventory turnover ratio"), w("Cost of goods sold / average inventories", "बिके माल की लागत / औसत माल"), false], debtors: [w("Trade receivables turnover ratio", "Trade receivables turnover ratio"), w("Revenue from operations / average trade receivables", "बिक्री / ग्राहकों से औसत लेना"), false],
  payables: [w("Trade payables turnover ratio", "Trade payables turnover ratio"), w("Purchases / average trade payables", "ख़रीद / सप्लायर को औसत देना"), false], capital: [w("Net capital turnover ratio", "Net capital turnover ratio"), w("Revenue from operations / average working capital", "बिक्री / औसत working capital"), false],
  profit: [w("Net profit ratio", "Net profit ratio"), w("Profit after tax / revenue from operations", "Tax के बाद मुनाफ़ा / बिक्री"), true], employed: [w("Return on capital employed", "Return on capital employed"), w("Profit before tax + finance costs / shareholders' funds less intangible assets + borrowings + deferred tax liability", "Tax से पहले मुनाफ़ा + ब्याज / shareholders का पैसा − software आदि + loan"), true],
  invest: [w("Return on investment", "Return on investment"), w("Return / value of the investments, weighted by time", "फ़ायदा / निवेश की क़ीमत, समय के हिसाब से"), true],
};
/** The ratios of one column of the final accounts. `open` = the column of the year before, for the averages; without it the closing figure counts. */
function valuesOf(at: (p: Place) => number, open: ((p: Place) => number) | null, back: number | null): Record<string, number | null> {
  const sum = (ps: Place[], f = at) => ps.reduce((a, p) => a + f(p), 0), mid = (ps: Place[]) => (open ? (sum(ps) + sum(ps, open)) / 2 : sum(ps)), per = (a: number, b: number, k = 100): number | null => (b > 0 ? Math.round((a * k) / b) : null);
  const own: Place[] = ["capital", "reserves", "warrants"], debt = sum(["lt_loans", "st_loans"]), gain = sum(["revenue", "other_income"]), cost = sum([...GOODS, "staff", "finance", "wear", "other", "exceptional", "extraordinary"]), before = gain - cost, after = before - sum(["tax", "deferred"]), fin = at("finance"), work = (f: (p: Place) => number) => sum(NOW, f) - sum(DUE, f), sales = at("revenue");
  return { current: per(sum(NOW), sum(DUE)), debt: per(debt, sum(own)), service: back === null ? null : per(after + at("wear") + fin, fin + back), equity: per(after, mid(own), 10_000), stock: per(sum(GOODS), mid(["stock"])), debtors: per(sales, mid(["debtors"])), payables: per(sum(["materials", "purchases"]), mid(["msme", "payables"])), capital: per(sales, open ? (work(at) + work(open)) / 2 : work(at)), profit: per(after, sales, 10_000), employed: per(before + fin, sum(own) - at("intangible") + debt + at("dtl"), 10_000), invest: null };
}
const column = (f: Final, k: "now" | "was") => { const by = new Map([...f.bs, ...f.pl].flatMap((r) => (r.at ? [[r.at, r[k] ?? 0] as const] : []))); return (p: Place) => by.get(p) ?? 0; };
/** Loans paid back in the days of a year, bank overdrafts left out. */
const paidBack = (v: CoFacts, from: string, to: string) => [...loanFlow(v.x.b, from, to).values()].reduce((a, r) => a + r.back, 0);
export function ratiosOf(v: CoFacts, final: FinalIn): Ratio[] {
  const f = v.final, now = valuesOf(column(f, "now"), f.was.bs ? column(f, "was") : null, paidBack(v, f.from, f.to)), last = f.was.pl === "books" ? finalAccounts(final, v.y - 1, f.was.to, 100) : null;
  const was = last ? valuesOf(column(last, "now"), last.was.bs ? column(last, "was") : null, paidBack(v, last.from, last.to)) : f.was.pl === "typed" && f.was.bs ? valuesOf(column(f, "was"), null, null) : {};
  return Object.entries(NAMES).map(([k, [name, how, pct]]): Ratio => { const a = now[k] ?? null, b = was[k] ?? null; return { k, name, how, now: a, was: b, pct, change: a !== null && b ? Math.round(((a - b) * 10_000) / Math.abs(b)) : null, why: v.t.own[`ratio:${k}`] ?? "" }; });
}
/** Ratios that moved so far that the company has to say why. */
export const moved = (rs: Ratio[]) => rs.filter((r) => r.change !== null && Math.abs(r.change) > RATIO_BP);
export const ratioText = (r: Pick<Ratio, "pct">, n: number | null) => (n === null ? "–" : `${(n / 100).toFixed(2)}${r.pct ? " %" : ""}`);
function ratioReport(v: CoFacts, rs: Ratio[], title: Say): Report {
  const cell = (r: Ratio): ReportRow => ({ c: [r.name, r.how, ratioText(r, r.now), ratioText(r, r.was), r.change === null ? "–" : `${(r.change / 100).toFixed(1)} %`, r.why || (moved([r]).length ? w("[why it moved by more than 25 %]", "[25 % से ज़्यादा क्यों बदला]") : r.k === "invest" && v.at("c_invest").now + v.at("nc_invest").now ? w("[by the CA]", "[CA बताएँगे]") : null)] });
  return { key: "coratios", title, sub: spanSay(v.from, v.to), notes: [w("The Act gives the names of the ratios only. They are worked out as the Guidance Note of the ICAI on Schedule III suggests. All sales and all purchases are taken, because cash and credit are not kept apart; where the figure of the beginning is not there, the one of the end stands for the average. A dash: the figure below the line is zero or negative, so the ratio would say nothing.", "क़ानून में सिर्फ़ ratio के नाम हैं। हिसाब ICAI की Schedule III वाली Guidance Note से है। सारी बिक्री और सारी ख़रीद ली गई है; जहाँ शुरू का आँकड़ा नहीं है वहाँ आख़िर का लिया है। जहाँ – है, वहाँ नीचे का आँकड़ा शून्य या घाटे में है, इसलिए ratio का मतलब नहीं बनता।")], cols: [col("Ratio", "Ratio", "text", 26), col("How it is worked out", "कैसे निकला", "text", 44), col("This year", "इस साल", "num", 12), col("Last year", "पिछला साल", "num", 12), col("Change", "बदलाव", "num", 11), col("Reason", "वजह", "text", 34)], rows: rs.map(cell) };
}

/* ---------------- shares ---------------- */

function shareReport(v: CoFacts, title: Say): Report {
  const { co, shares: s } = v, f = co.face, of = (way: string) => s.moves.filter((m) => m.way === way).reduce((a, m) => a + m.n, 0), line = (say: Say, n: number | null, x: Partial<ReportRow> = {}): ReportRow => ({ c: [say, n, n === null || !f ? null : n * f], ...x }), rise = of("issue"), bonus = of("bonus"), back = of("back"), first = of("first");
  const five = v.c.moves.filter((m) => m.day > `${v.y - 4}-03-31` && m.day <= v.to), old = (way: string) => five.filter((m) => m.way === way).reduce((a, m) => a + m.n, 0);
  return {
    key: "coshares", title, sub: daySay(v.to), unit: "rupees", cols: [col("Particulars", "क्या", "text", 70), col("Number", "कितने", "num", 20), col("Amount", "रक़म", "money", 24)],
    rows: [{ c: [w("Authorised", "Authorised"), co.auth && f ? Math.floor(co.auth / f) : null, co.auth || null] }, line(w(`Issued, subscribed and fully paid: equity shares of ${f ? inr(f, f % 100 !== 0) : "[face value]"} each`, `जारी और पूरे चुकाए: ${f ? inr(f, f % 100 !== 0) : "[face value]"} वाले equity share`), s.close), { c: [w("Movement in the year", "साल में बदलाव"), null, null], s: "head" }, line(w("At the beginning of the year", "साल के शुरू में"), s.open, { in: 1 }), ...(first ? [line(w("Subscribed at the start of the company", "Company शुरू होने पर लिए गए"), first, { in: 1 })] : []), line(w("Issued in the year", "साल में जारी"), rise, { in: 1 }), line(w("Bonus shares", "Bonus share"), bonus, { in: 1 }), line(w("Bought back", "वापस ख़रीदे"), -back || 0, { in: 1 }), line(w("At the end of the year", "साल के आख़िर में"), s.close, { s: "sum" })],
    notes: [
      w("The company has one class of equity shares. Each share gives one vote and the same right to dividend; at a winding up the holders share what is left after all dues in proportion to their shares. (To be compared with the articles.)", "Company में एक ही तरह के equity share हैं। हर share पर एक vote और dividend का बराबर हक़ है; company बंद होने पर सब देने के बाद जो बचे वह shares के हिसाब से बँटता है। (Articles से मिला लें।)"),
      w(`In the last five years: ${num(old("bonus"))} bonus shares, ${num(old("back"))} shares bought back. Shares issued for something other than money: to be added where there were any.`, `पिछले पाँच साल में: ${num(old("bonus"))} bonus share, ${num(old("back"))} वापस ख़रीदे। पैसे के बदले किसी और चीज़ पर दिए share हों तो जोड़ें।`),
      ...(v.capital && v.booked !== v.capital ? [w(`By the share register the capital is ${inr(v.capital, false)}, in the books it is ${inr(v.booked, false)}.`, `Share के हिसाब से पूँजी ${inr(v.capital, false)} है, किताबों में ${inr(v.booked, false)}।`)] : []),
    ],
  };
}
function holderReport(v: CoFacts, title: Say): Report {
  const last = new Map(v.before.map((h) => [h.p.id, h])), has = v.before.length > 0, row = (h: { p: { id: string; name: string }; n: number; bp: number }, change: boolean): ReportRow => { const b = last.get(h.p.id); return { c: [h.p.name, h.n, partSay(h.bp), has ? (b?.n ?? 0) : null, has ? partSay(b?.bp ?? 0) : null, change && has ? partSay(h.bp - (b?.bp ?? 0)) : null], in: 1 }; };
  const gone = v.before.filter((h) => !v.holders.some((n) => n.p.id === h.p.id)).map((h) => ({ ...h, n: 0, bp: 0 })), all = [...v.holders, ...gone], big = all.filter((h) => h.bp > HOLDER_BP || (last.get(h.p.id)?.bp ?? 0) > HOLDER_BP), own = all.filter((h) => h.p.promoter);
  return { key: "coholders", title, sub: daySay(v.to), notes: [], cols: [col("Name", "नाम", "text", 46), col("Shares", "Share", "num", 16), col("Part", "हिस्सा", "num", 13), col("Shares last year", "पिछले साल share", "num", 16), col("Part last year", "पिछले साल हिस्सा", "num", 13), col("Change in the year", "साल में बदलाव", "num", 15)], rows: [{ c: [w("Holders of more than 5 %", "5 % से ज़्यादा वाले"), null, null, null, null, null], s: "head" }, ...big.map((h) => row(h, false)), { c: [w("Promoters", "Promoters"), null, null, null, null, null], s: "head" }, ...(own.length ? own.map((h) => row(h, true)) : [{ c: [w("[mark the promoters under People]", "[“लोग” में promoters पर निशान लगाएँ]"), null, null, null, null, null], in: 1 } as ReportRow])] };
}

/* ---------------- the points of the law ---------------- */

function points(v: CoFacts, title: string): TextPart {
  const a = (k: string, calm: string) => plainOf(answer(v.t, k, calm)), bank = v.loans.some((l) => l.lender === "bank" && l.now), cwip = v.at("cwip").now + v.at("iaud").now, crypto = a("crypto", "The company neither traded in nor held crypto currency or virtual currency.");
  return {
    key: "text", title, lines: [
      a("deeds", "The title deeds of all land and buildings of the company are held in its name."), a("reval", "No property, plant or equipment was revalued in the year."), a("demand", "No loan or advance repayable on demand or without terms was given to promoters, directors, key managerial personnel or related parties."),
      cwip ? "[Work in progress on buildings, machines or software: ages of the projects, and those that are late or over their budget]" : "There is no capital work-in-progress and no intangible asset under development.", a("benami", "No proceeding was started or is pending against the company for holding benami property."),
      bank ? a("stock", "The quarterly statements of current assets given to the banks agree with the books of account.") : "The company has no borrowing from banks or financial institutions on the security of current assets.", a("wilful", "No bank or other lender declared the company a wilful defaulter."), a("struck", "The company had no dealings with companies struck off the register."),
      a("charges", "No charge and no satisfaction of a charge is yet to be registered with the Registrar beyond the time the law allows."), v.co.group ? "[Are the rules on the number of layers of companies followed?]" : "The rules on the number of layers of companies do not touch the company, because it has no subsidiary.",
      a("scheme", "No scheme of arrangement was approved in the year."), a("through", "The company did not lend, invest or receive money with the understanding that somebody else passes it on to, or guarantees it for, another person."), a("purpose", "Money borrowed from banks and financial institutions was used for the purpose for which it was taken."), a("undisc", "No income was surrendered or disclosed in a tax assessment that was not recorded in the books."), crypto,
      a("claims", "There are no contingent liabilities and no commitments."), a("worth", "In the opinion of the Board all assets other than fixed assets and non-current investments would bring at least the amount at which they stand, in the ordinary course of business."),
    ],
  };
}

/* ---------------- micro and small enterprises ---------------- */

/** The five amounts of section 22 of the MSMED Act, 2006. The app knows the bills; the interest is worked out by the CA. */
function msmeReport(v: CoFacts, title: Say): Report {
  const { b, facts, head } = v.x, own = smallDues(b, facts, marksOf(b, head.parties), v.y, v.today), all = own.reduce((a, d) => a + d.left, 0), late = own.filter((d) => d.last < v.to).reduce((a, d) => a + d.left, 0), ca = w("by the CA", "CA बताएँगे"), row = (en: string, hi: string, c: number | Say): ReportRow => ({ c: [w(en, hi), c] });
  return {
    key: "comsme", title, sub: daySay(v.to), unit: "rupees", cols: [col("Particulars", "क्या", "text", 92), col("Amount", "रक़म", "money", 24)], notes: [w("Suppliers count as the business marked them (Udyam number). Interest is compound interest with monthly rests at three times the Bank Rate of the Reserve Bank from the day after the last day for paying (section 16).", "सप्लायर वैसे गिने गए हैं जैसे निशान लगाया गया है (Udyam number)। ब्याज: भुगतान के आख़िरी दिन के बाद से, Reserve Bank के Bank Rate का तीन गुना, हर महीने जुड़ता हुआ (section 16)।")],
    rows: [row("Principal unpaid at the end of the year", "साल के आख़िर में बाक़ी मूल रक़म", all), { ...row("of it past the last day for paying", "इसमें से जिसका समय निकल चुका", late), in: 1 }, row("Interest due on it", "उस पर ब्याज", late ? ca : 0), row("Interest paid under section 16, and payments made after the last day in the year", "Section 16 में दिया ब्याज, और साल में देर से किए भुगतान", ca), row("Interest due for payments that were made late in the year", "साल में देर से हुए भुगतान पर बनता ब्याज", ca), row("Interest accrued and unpaid at the end of the year", "साल के आख़िर में बना पर न दिया ब्याज", ca), row("Further interest due in the following years until it is paid", "आगे के सालों में, देने तक, बनता ब्याज", ca)],
  };
}

/** The further notes, numbered on from the last one of the final accounts. */
export function companyNotes(v: CoFacts, final: FinalIn, from: number): (Report | TextPart)[] {
  let n = from; const t = (en: string, hi: string) => { const k = n++; return w(`Note ${k}. ${en}`, `Note ${k}. ${hi}`); }, rs = ratiosOf(v, final), out: (Report | TextPart)[] = [];
  if (v.c.moves.length) out.push(shareReport(v, t("Share capital", "Share capital")), holderReport(v, t("Shareholders", "Shareholders")));
  out.push(msmeReport(v, t("Dues to micro and small enterprises", "Micro और small सप्लायर का बाक़ी")), ratioReport(v, rs, t("Ratios", "Ratios")), points(v, t("Additional regulatory information", "Additional regulatory information").en)); return out;
}
/** The list of shareholders and directors on a day, for the files of the company. */
export function listReports(v: Pick<CoFacts, "c" | "co">, day: string): Report[] {
  const hs = holdersOn(v.c, day), dirs = directorsOn(v.c.people, day), all = hs.reduce((a, h) => a + h.n, 0), agm = agmOf(v.c, fyOf(day) - 1);
  return [
    { key: "comembers", title: w("List of shareholders", "Shareholders की list"), sub: daySay(day), notes: agm ? [w(`The yearly members' meeting for ${fyName(fyOf(day) - 1)} is on ${daySay(agm.day).en}.`, `${fyName(fyOf(day) - 1)} की सालाना members' meeting: ${daySay(agm.day).hi}।`)] : [], cols: [col("No.", "नंबर", "num", 5), col("Name", "नाम", "text", 28), col("Father's name", "पिता का नाम", "text", 24), col("Address", "पता", "text", 40), col("PAN", "PAN", "text", 13), col("Shares", "Share", "num", 14), col("Part", "हिस्सा", "num", 11), col("Promoter", "Promoter", "text", 10)], rows: [...hs.map((h, i): ReportRow => ({ c: [i + 1, h.p.name, h.p.father, h.p.address, h.p.pan, h.n, partSay(h.bp), h.p.promoter ? w("yes", "हाँ") : null] })), { c: [null, w("Total", "कुल"), null, null, null, all, all ? partSay(10_000) : null, null], s: "total" }] },
    { key: "codirs", title: w("List of directors", "Directors की list"), sub: daySay(day), notes: [], cols: [col("No.", "नंबर", "num", 5), col("Name", "नाम", "text", 28), col("DIN", "DIN", "text", 12), col("Function", "पद", "text", 20), col("Since", "कब से", "day", 13), col("PAN", "PAN", "text", 14), col("Address", "पता", "text", 42), col("Shares", "Share", "num", 14)], rows: dirs.map((p, i): ReportRow => ({ c: [i + 1, p.name, p.dir?.din ?? "", p.dir ? ROLES[p.dir.role] : null, p.dir?.from ?? "", p.pan, p.address, hs.find((h) => h.p.id === p.id)?.n ?? 0] })) },
  ];
}
/** Every movement of shares, with who held how many afterwards. */
export function moveReport(v: Pick<CoFacts, "c">): Report {
  const name = (id: string) => v.c.people.find((p) => p.id === id)?.name ?? (id ? "?" : ""); let left = 0;
  return { key: "comoves", title: w("Register of share movements", "Shares के बदलाव का register"), sub: w("From the first share on", "पहले share से"), notes: [], cols: [col("Date", "तारीख़", "day", 13), col("What", "क्या", "text", 32), col("From", "किससे", "text", 28), col("To", "किसको", "text", 28), col("Shares", "Share", "num", 15), col("Paid for one", "एक का दाम", "money", 13), col("All shares then", "तब कुल share", "num", 14)], rows: v.c.moves.map((m): ReportRow => { left += m.way === "transfer" ? 0 : m.way === "back" ? -m.n : m.n; return { c: [m.day, WAYS[m.way], name(m.from), name(m.to), m.n, m.price || null, left] }; }) };
}
