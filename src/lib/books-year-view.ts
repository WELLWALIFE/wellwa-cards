// The income tax of the year as tables (docs/ca-books.md): the computation line by line, the instalments of advance tax, the tax paid, and
// one list for every figure that was not simply taken from the profit and loss: cash payments, dues, small suppliers, expenses without TDS,
// machines by block, partners. The page, the PDF and the Excel file are drawn from the same tables, so they cannot differ. Pure.
// Money in paise. Tested in books-year.test.mjs.
import { fyEnd, fyName } from "@/lib/books-assets";
import { STATE_SAY } from "@/lib/books-advance";
import { AS_SAY } from "@/lib/books-income";
import { ADVANCE, NEW_ACT, returnDates, secOf, TAX_FROM } from "@/lib/books-law";
import { daySay, spanSay, type Column, type Report, type ReportRow } from "@/lib/books-report";
import type { Say } from "@/lib/books-accounts";
import type { YearFacts } from "@/lib/books-year-facts";
import { inr } from "@/lib/jewellery";

const w = (en: string, hi: string): Say => ({ en, hi }), sum = (xs: number[]) => xs.reduce((a, p) => a + p, 0), rs = (p: number) => inr(p, true);
const col = (en: string, hi: string, k: Column["k"], width: number): Column => ({ en, hi, k, w: width }), money = (en: string, hi: string) => col(en, hi, "money", 15), DAY = (en = "Date", hi = "तारीख़") => col(en, hi, "day", 13), text = (en: string, hi: string, width = 30) => col(en, hi, "text", width);
const T = w("Total", "कुल"), total = (n: number, ...ps: (number | null)[]): ReportRow => ({ c: [T, ...Array(n).fill(null), ...ps], s: "total" });
export const LISTS = ["steps", "paid", "cash", "dues", "small", "notds", "blocks", "partners"] as const;
export type ListKey = (typeof LISTS)[number];

/* ---------------- the computation ---------------- */

/** What stands under the figures: how the tax was worked out, what is still open, what goes on to the next year. */
export function taxNotes(v: YearFacts): Say[] {
  const i = v.income, out: Say[] = [w(`Tax: ${AS_SAY[i.as].en}. A preparation from the books of the business: the CA checks, corrects and files.`, `Tax: ${AS_SAY[i.as].hi}। कारोबार की किताबों से बनी तैयारी: जाँचना, सुधारना और भरना CA का काम है।`)];
  if (!i.over) out.push(w(`The year is not over: an estimate from the figures up to ${daySay(v.to).en}${v.t.expect !== null ? " and the profit you expect" : ", as if it went on like this"}.`, `साल पूरा नहीं हुआ: ${daySay(v.to).hi} तक के आँकड़ों${v.t.expect !== null ? " और आपके बताए मुनाफ़े" : ""} से अंदाज़ा${v.t.expect !== null ? "" : ", जैसे आगे भी ऐसा ही चलेगा"}।`));
  for (const o of i.open) out.push(w(`${o.say.en}: ${rs(o.p)} more income if it is not paid${o.until ? ` by ${daySay(o.until).en}` : ""}.`, `${o.say.hi}: ${o.until ? `${daySay(o.until).hi} तक ` : ""}न देने पर कमाई ${rs(o.p)} और बढ़ेगी।`));
  const go = ([[i.loss, "business loss", "कारोबार का नुक़सान"], [i.wear, "depreciation", "घिसावट"], [i.capital, "loss on machines sold", "मशीन बेचने का नुक़सान"]] as const).filter(([p]) => p > 0); if (go.length) out.push(w(`Goes on to ${fyName(v.y + 1)}: ${go.map(([p, en]) => `${en} ${rs(p)}`).join(", ")}. A loss goes on only when the return is given in time.`, `साल ${fyName(v.y + 1)} में जाएगा: ${go.map(([p, , hi]) => `${hi} ${rs(p)}`).join(", ")}। नुक़सान तभी आगे जाता है जब return समय पर भरी हो।`));
  if (v.y >= NEW_ACT) out.push(w("The Income-tax Act, 2025: the numbers of the sections are its own.", "Income-tax Act, 2025: धाराओं के नंबर उसी के हैं।")); return out;
}
export function taxReport(v: YearFacts): Report {
  const i = v.income, rows = i.lines.flatMap((l): ReportRow[] => [{ c: [l.say, l.sec ?? null, l.p], ...(l.s ? { s: l.s } : { in: 1 }), ...(l.acc ? { acc: l.acc } : {}) }, ...(l.note ? [{ c: [l.note, null, null], in: 2, s: "small" } as ReportRow] : [])]);
  return { key: "tax", title: w(`Computation of income and tax, ${fyName(v.y)}${i.over ? "" : " (estimate)"}`, `कमाई और tax का हिसाब, ${fyName(v.y)}${i.over ? "" : " (अंदाज़ा)"}`), sub: spanSay(v.from, v.to), cols: [text("", "", 72), text("Section", "धारा", 16), money("Amount", "रक़म")], rows, notes: taxNotes(v) };
}

/* ---------------- advance tax ---------------- */

/** Interest, fee and what is left, under the instalments. */
function endRows(v: YearFacts): ReportRow[] {
  const a = v.advance, i = v.income, sec = (k: Parameters<typeof secOf>[0]) => secOf(k, v.y), row = (en: string, hi: string, p: number, more: Partial<ReportRow> = {}): ReportRow[] => (p || more.s ? [{ c: [w(en, hi), null, p, null, null, null, null], ...more }] : []);
  return [...row(`Tax of the year${i.over ? "" : ", by the estimate"}`, `साल का tax${i.over ? "" : ", अंदाज़े से"}`, i.all), ...row("Less: TDS and TCS kept back by others", "घटाएँ: दूसरों का काटा TDS / TCS", -i.cut || 0), ...row("Less: paid until 31 March", "घटाएँ: 31 मार्च तक भरा", -a.paid || 0), ...row("Less: paid after 31 March", "घटाएँ: 31 मार्च के बाद भरा", -a.after || 0), ...row(`Interest for short instalments (section ${sec("part")})`, `कम किस्त का ब्याज (धारा ${sec("part")})`, a.part), ...row(`Interest for too little by 31 March (section ${sec("less")})`, `31 मार्च तक कम भरने का ब्याज (धारा ${sec("less")})`, a.less), ...row(`Interest for the late return (section ${sec("late")})`, `देर से return का ब्याज (धारा ${sec("late")})`, a.late), ...row(`Fee for the late return (section ${sec("fee")})`, `देर से return की fee (धारा ${sec("fee")})`, a.fee), ...row(a.left < 0 ? "Comes back" : "Left to be paid", a.left < 0 ? "वापस मिलेगा" : "भरना बाक़ी", Math.abs(a.left), { s: "total" })];
}
export function stepsReport(v: YearFacts): Report {
  const a = v.advance, rows = a.none ? [] : a.steps.map((s): ReportRow => ({ c: [daySay(s.day), `${s.bp / 100}%`, s.need, s.paid, s.short, s.interest, STATE_SAY[s.state]] }));
  const notes = [...(a.none ? [w(`Less than ${rs(ADVANCE.from)} is left after TDS: no advance tax.`, `TDS के बाद ${rs(ADVANCE.from)} से कम बचता है: advance tax नहीं भरना।`)] : []), ...(v.income.over ? [] : [w("The amounts move with the estimate: look again before each date.", "रक़म अंदाज़े के साथ बदलती है: हर तारीख़ से पहले दोबारा देखें।")]), ...(a.isLate ? [w("The return's last day is over: interest and fee are counted up to today or the day the return was given.", "Return की आख़िरी तारीख़ निकल चुकी है: ब्याज और fee आज तक, या return देने के दिन तक गिनी है।")] : [])];
  return { key: "steps", title: w(`Advance tax, ${fyName(v.y)}`, `Advance tax, ${fyName(v.y)}`), sub: spanSay(v.from, v.to), cols: [text("Until", "कब तक", 30), text("Of the year's tax", "साल के tax का", 12), money("Needed until then", "तब तक चाहिए"), money("Paid until then", "तब तक भरा"), money("Missing", "कम"), money("Interest", "ब्याज"), text("", "", 10)], rows: [...rows, ...endRows(v)], notes };
}
export const paidReport = (v: YearFacts): Report => ({ key: "paid", title: w(`Income tax paid for ${fyName(v.y)}`, `${fyName(v.y)} का भरा income tax`), sub: spanSay(v.from, v.to), cols: [DAY("Paid on", "कब भरा"), text("What", "क्या", 44), money("Amount", "रक़म")], rows: v.paid.length ? [...v.paid.map((p): ReportRow => ({ c: [p.day, p.note || w("Typed under Details", "\"ब्योरा\" में लिखा"), p.p], ...(p.href ? { href: p.href } : {}) })), { c: [null, T, sum(v.paid.map((p) => p.p))], s: "total" }] : [], notes: [] });

/* ---------------- what was not allowed ---------------- */

const cashState = (r: YearFacts["cash"][number]): Say => (r.free ? w("the CA lets it pass", "CA ने मान लिया") : r.guess ? w("way not written", "तरीक़ा नहीं लिखा") : w("not allowed", "नहीं माना जाएगा"));
const partsSay = (r: YearFacts["cash"][number]): Say => { const all = r.parts.map((p) => (p.no ? { en: `${p.what.en} ${p.no}`, hi: `${p.what.hi} ${p.no}` } : p.what)), cut = (xs: string[]) => [...new Set(xs)].slice(0, 4).join(", "); return w(cut(all.map((s) => s.en)), cut(all.map((s) => s.hi))); };
const cashSum = (v: YearFacts) => sum(v.cash.filter((r) => !r.free && !r.guess).map((r) => r.cost));
export const cashReport = (v: YearFacts): Report => ({ key: "cash", title: w("Paid in cash, more than ₹10,000 to one person in a day", "एक दिन में एक को ₹10,000 से ज़्यादा नक़द"), sub: spanSay(v.from, v.to), cols: [DAY(), text("To whom", "किसे", 24), text("For", "किस बात का", 28), text("PAN", "PAN", 16), money("Cash", "नक़द"), money("Of it a cost", "उसमें ख़र्चा"), text("", "", 18)], rows: v.cash.length ? [...v.cash.map((r): ReportRow => ({ c: [r.day, r.who, partsSay(r), r.pan || null, r.p, r.cost, cashState(r)], ...(r.parts[0] ? { href: r.parts[0].href } : {}) })), { c: [null, w("Not allowed as a cost", "ख़र्चा नहीं माना जाएगा"), null, null, null, cashSum(v), null], s: "total" }] : [],
  notes: [w(`Section ${secOf("cash", v.y)}. The law makes exceptions: paid to a bank, LIC or the Government, to a farmer for his own produce, where there is no bank, and a few more. The CA says which payments pass.`, `धारा ${secOf("cash", v.y)}। क़ानून में छूट है: bank, LIC या सरकार को दिया, किसान को उसकी अपनी उपज का, जहाँ bank नहीं है, और कुछ और। कौन सा payment मान्य है, यह CA बताएँगे।`), ...(v.cash.some((r) => r.guess && !r.free) ? [w("“Way not written”: nobody wrote how it was paid. The books take it as cash, but it is not counted here.", "“तरीक़ा नहीं लिखा”: कैसे दिया, यह किसी ने नहीं लिखा। किताबें इसे नक़द मानती हैं, पर यहाँ गिना नहीं गया।")] : [])] });
export function duesReport(v: YearFacts): Report {
  const pf = v.pf.filter((m) => m.staff || m.own), rows: ReportRow[] = [...v.dues.map((r): ReportRow => ({ c: [r.say, null, r.owed, r.paid, r.left, r.cost ? w("a cost only when it is paid", "भरने पर ही ख़र्चा") : w("not among the costs", "ख़र्चे में है ही नहीं")] })), ...(pf.length ? [{ c: [w("PF / ESI month by month", "PF / ESI महीने के हिसाब से"), null, null, null, null, null], s: "head" } as ReportRow, ...pf.map((m): ReportRow => { const d = daySay(`${m.month}-01`), days = m.paid.map((p) => p.day); return { c: [w(d.en.slice(2), d.hi.slice(2)), m.due, m.staff + m.own, sum(m.paid.map((p) => p.p)), m.left, days.length ? w(`paid ${daySay(days.at(-1) as string).en}${m.late ? `, late: ${rs(m.late)} of the workers' part` : ""}`, `${daySay(days.at(-1) as string).hi} को भरा${m.late ? `, देर से: staff का ${rs(m.late)}` : ""}`) : w("not paid", "नहीं भरा")], in: 1 }; })] : [])];
  return { key: "dues", title: w("Dues to the State at the end of the year", "साल के आख़िर में सरकार को देना"), sub: v.over ? w(`On 31 March ${v.y + 1}, and what was paid until ${daySay(v.until < fyEnd(v.y) ? fyEnd(v.y) : v.until).en}`, `31 मार्च ${v.y + 1} को, और ${daySay(v.until < fyEnd(v.y) ? fyEnd(v.y) : v.until).hi} तक कितना भरा`) : w(`On ${daySay(v.to).en}`, `${daySay(v.to).hi} को`), cols: [text("What", "क्या", 32), DAY("Last day", "आख़िरी तारीख़"), money("Owed", "देना था"), money("Paid", "भरा"), money("Left", "बाक़ी"), text("", "", 36)], rows, notes: rows.length ? [w(`Section ${secOf("dues", v.y)}: such dues are a cost only when they are paid by the return's last day, ${daySay(v.due).en}.`, `धारा ${secOf("dues", v.y)}: ऐसा पैसा तभी ख़र्चा है जब return की आख़िरी तारीख़ ${daySay(v.due).hi} तक भरा हो।`)] : [] };
}
export const smallReport = (v: YearFacts): Report => ({ key: "small", title: w("Micro and small suppliers: bills open at the end of the year", "Micro और small सप्लायर: साल के आख़िर में बाक़ी bill"), sub: spanSay(v.from, v.to), cols: [text("Supplier", "सप्लायर", 30), text("Bill", "Bill", 16), DAY("Of", "तारीख़"), DAY("To be paid by", "कब तक देना"), money("Open", "बाक़ी"), money("Not paid in time", "समय पर नहीं दिया"), text("", "", 26)], rows: v.small.length ? [...v.small.map((r): ReportRow => ({ c: [r.name, r.no || null, r.day, r.last, r.left, r.open ? null : r.late, r.open ? w("that day has not come yet", "तारीख़ अभी नहीं आई") : r.trader ? w("a trader: the CA decides", "व्यापारी (trader): CA तय करेंगे") : null], ...(r.href ? { href: r.href } : {}) })), { c: [T, null, null, null, sum(v.small.map((r) => r.left)), sum(v.small.filter((r) => !r.open).map((r) => r.late)), null], s: "total" }] : [],
  notes: [w(`Section ${secOf("msme", v.y)}: 15 days without an agreement in writing, with one the days agreed, at most 45. Counted from the bill's date; the law counts from the day the goods were accepted. Which supplier is micro or small is marked under Dues.`, `धारा ${secOf("msme", v.y)}: लिखित समझौता न हो तो 15 दिन, हो तो तय दिन, ज़्यादा से ज़्यादा 45। गिनती bill की तारीख़ से है; क़ानून माल स्वीकार करने के दिन से गिनता है। कौन micro या small है, यह \"लेना-देना\" में लिखें।`)] });
export const notdsReport = (v: YearFacts): Report => ({ key: "notds", title: w("Expenses without TDS", "जिन ख़र्चों पर TDS नहीं कटा या जमा नहीं हुआ"), sub: spanSay(v.from, v.to), cols: [DAY(), text("To whom", "किसे", 26), text("For", "किस बात का", 24), text("PAN", "PAN", 16), money("Expense", "ख़र्चा"), money("30% of it", "उसका 30%"), text("", "", 22)], rows: v.noTds.length ? [...v.noTds.map((r): ReportRow => ({ c: [r.day, r.who || w("no name", "बिना नाम"), r.what, r.pan || null, r.p, r.off, r.why === "cut" ? w("no TDS kept back", "TDS नहीं काटा") : r.why === "late" ? w("kept back, paid in too late", "काटा, पर देर से जमा किया") : w("kept back, not paid in", "काटा, जमा नहीं किया")], href: r.href })), { c: [null, T, null, null, sum(v.noTds.map((r) => r.p)), sum(v.noTds.map((r) => r.off)), null], s: "total" }] : [], notes: [w(`Section ${secOf("notds", v.y)}. It is a cost again in the year in which the TDS is paid in; and it stays a cost when the other person has shown the money in their return and a CA certifies it.`, `धारा ${secOf("notds", v.y)}। जिस साल TDS जमा होगा, उस साल यह ख़र्चा मान लिया जाएगा; और तब भी, जब सामने वाले ने अपनी return में यह पैसा दिखाया हो और CA certificate दे।`)] });

/* ---------------- machines, partners ---------------- */

const FROM: Record<string, Say> = { chain: w("from last year", "पिछले साल से"), typed: w("typed from the return", "return से लिखा"), books: w("from the books", "हिसाब से"), guess: w("worked out by the app", "app का अंदाज़ा"), new: w("new", "नया") };
export const blocksReport = (v: YearFacts): Report => ({ key: "blocks", title: w("Depreciation for the income tax, by block", "Income tax की घिसावट, block के हिसाब से"), sub: spanSay(v.from, fyEnd(v.y)), cols: [text("Block and rate", "Block और दर", 34), money("On 1 April", "1 अप्रैल को"), text("taken", "कहाँ से", 16), money("Bought, used 180 days or more", "ख़रीदा, 180 दिन या ज़्यादा चला"), money("Bought, used less", "ख़रीदा, कम चला"), money("Got for what was sold", "बेचने पर मिला"), money("Depreciation", "घिसावट"), money("On 31 March", "31 मार्च को"), money("Gain or loss", "फ़ायदा / नुक़सान")],
  rows: v.income.blocks.length ? [...v.income.blocks.map((r): ReportRow => ({ c: [r.say, r.open, r.open ? FROM[r.from] : null, r.long, r.short, r.sold, r.wear, r.close, r.gain || null] })), total(0, sum(v.income.blocks.map((r) => r.open)), null, ...(["long", "short", "sold", "wear", "close", "gain"] as const).map((k) => sum(v.income.blocks.map((r) => r[k]))))] : [],
  notes: [w("What was used for less than 180 days in the year it was bought gets half the rate.", "जो ख़रीद वाले साल में 180 दिन से कम चला, उस पर आधी दर लगती है।"), ...(v.income.blocks.some((r) => r.cash) ? [w(`Paid for in cash above ₹10,000 and so not part of the cost (section ${secOf("cashCost", v.y)}): ${rs(sum(v.income.blocks.map((r) => r.cash)))}.`, `₹10,000 से ज़्यादा नक़द में ख़रीदा, इसलिए लागत में नहीं (धारा ${secOf("cashCost", v.y)}): ${rs(sum(v.income.blocks.map((r) => r.cash)))}।`)] : []), ...(v.income.blocks.some((r) => r.from === "guess") ? [w("Type the values of the last return under Details: the app's own are worked out from the price and the day.", "पिछली return की क़ीमतें \"ब्योरा\" में लिखें: app वाली दाम और तारीख़ से निकाली हैं।")] : []), ...(v.income.presume ? [w("With the presumptive scheme it counts as already taken off.", "Presumptive तरीक़े में यह घटा हुआ माना जाता है।")] : [])] });
export const partnersReport = (v: YearFacts): Report => ({ key: "partners", title: w("Partners: for their own returns", "Partners: उनकी अपनी return के लिए"), sub: spanSay(v.from, v.to), cols: [text("Partner", "Partner", 30), money("Share of the profit after tax", "tax के बाद मुनाफ़े में हिस्सा"), money("Interest", "ब्याज"), money("of it allowed", "उसमें मान्य"), money("Salary", "तनख़्वाह"), money("of it allowed", "उसमें मान्य")], rows: v.income.partners.length ? [...v.income.partners.map((r): ReportRow => ({ c: [r.name || w("not known whose", "किसका, पता नहीं"), r.share, r.interest, r.interestOk, r.pay, r.payOk], ...(r.key ? { acc: r.key } : {}) })), total(0, ...(["share", "interest", "interestOk", "pay", "payOk"] as const).map((k) => sum(v.income.partners.map((r) => r[k]))))] : [], notes: [w("The share of the profit is not taxed again at the partner. Interest and salary are taxed there as far as the firm may take them off.", "मुनाफ़े का हिस्सा partner के यहाँ दोबारा tax में नहीं आता। ब्याज और तनख़्वाह उतनी ही वहाँ tax में आती है जितनी firm घटा सकती है।"), ...(v.over ? [] : [w("Interest and salary: as written so far.", "ब्याज और तनख़्वाह: अब तक लिखी हुई।")])] });

/* ---------------- all of it ---------------- */

const MAKE: Record<ListKey, (v: YearFacts) => Report> = { steps: stepsReport, paid: paidReport, cash: cashReport, dues: duesReport, small: smallReport, notds: notdsReport, blocks: blocksReport, partners: partnersReport };
export const listOf = (v: YearFacts, k: ListKey): Report => MAKE[k](v);
/** The figure on the line that opens a list. */
export function listSum(v: YearFacts, k: ListKey): number | null {
  switch (k) {
    case "steps": return v.advance.none ? null : v.advance.steps.find((s) => s.state === "next")?.short ?? null; case "paid": return sum(v.paid.map((p) => p.p)); case "cash": return cashSum(v); case "dues": return sum(v.dues.map((r) => r.left)); case "small": return sum(v.small.filter((r) => !r.open).map((r) => r.cost));
    case "notds": return sum(v.noTds.map((r) => r.off)); case "blocks": return sum(v.income.blocks.map((r) => r.wear)); case "partners": return null;
  }
}
/** The computation first, then every list that has something in it. A year whose tax is not worked out here has no instalments. */
export const taxReports = (v: YearFacts): Report[] => [taxReport(v), ...LISTS.filter((k) => k !== "steps" || v.y >= TAX_FROM).map((k) => listOf(v, k)).filter((r) => r.rows.length)];
/** For the screen: a long list is cut, its last line stays. The files have all of it. */
export function shortOf(t: Report, most = 60): Report & { more: number } {
  const last = t.rows.at(-1), end = last?.s === "total" ? [last] : [], rows = t.rows.slice(0, t.rows.length - end.length); return rows.length <= most ? { ...t, more: 0 } : { ...t, rows: [...rows.slice(0, most), ...end], more: rows.length - most };
}

/* ---------------- the page ---------------- */

export type YearTop = { over: boolean; from: string; to: string; /** last days: the return, the audit report ("" = none), a belated return, a corrected one */ due: string; report: string; belated: string; revised: string; moved: boolean; filed: string; audit: YearFacts["need"]["need"] };
export const topOf = (v: YearFacts): YearTop => { const d = returnDates(v.y); return { over: v.over, from: v.from, to: v.to, due: v.due, report: v.need.need === "yes" ? d.report : "", belated: d.belated, revised: d.revised, moved: d.moved && v.due === d.audit, filed: v.t.filed, audit: v.need.need }; };
export type TaxView = {
  lines: YearFacts["income"]["lines"]; notes: Say[]; total: number; all: number; cut: number; given: number; left: number; /** the next instalment */ next: { day: string; p: number } | null;
  /** worked out the other way: the books instead of the presumptive scheme, or the other way round */ alt: { presume: boolean; total: number; all: number } | null; regime: YearFacts["regime"];
  lists: { k: ListKey; t: Report & { more: number }; p: number | null }[]; cash: { key: string; free: boolean; guess: boolean }[]; /** tax paid for the year, and what was paid in it for the year before */ paid: PaidRow[];
};
/** `old`: it belongs to the year before. `fixed`: it was paid against last year's provision, so nobody has to say so. `mine`: paid in this year by the books; only there the choice is offered. */
export type PaidRow = { id: string; day: string; p: number; note: string; href: string; old: boolean; fixed: boolean; mine: boolean };
function paidRows(v: YearFacts): PaidRow[] {
  const ids = new Set(v.inYear.map((r) => r.id)), rest = v.paid.filter((r) => !r.id || !ids.has(r.id)).map((r): PaidRow => ({ ...r, old: false, fixed: false, mine: false }));
  return [...v.inYear.map((r): PaidRow => ({ ...r, fixed: r.old && !v.t.before.includes(r.id), mine: true })), ...rest].sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : 0));
}
export function taxView(v: YearFacts): TaxView {
  const i = v.income, a = v.advance, step = a.none ? undefined : a.steps.find((s) => s.state === "next");
  return { lines: i.lines, notes: taxNotes(v), total: i.total, all: i.all, cut: i.cut, given: a.paid + a.after, left: a.left, next: step ? { day: step.day, p: step.short } : null, alt: v.alt ? { presume: v.alt.presume, total: v.alt.total, all: v.alt.all } : null, regime: v.regime, lists: LISTS.map((k) => ({ k, t: shortOf(listOf(v, k)), p: listSum(v, k) })).filter((l) => l.t.rows.length || (l.k === "paid" && v.inYear.length)), cash: v.cash.map((r) => ({ key: r.key, free: r.free, guess: r.guess })), paid: paidRows(v) };
}
