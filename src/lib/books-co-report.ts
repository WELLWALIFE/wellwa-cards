// The directors' report of a private company as a draft (docs/ca-books.md, "Company"): what section 134, rule 8 and, for a small company or
// an OPC, rule 8A ask for (lib/books-law.ts, CO_LAW). The figures come from the final accounts, the meetings, directors and loans from what
// is written down; what only people know comes from the questions of lib/books-co-asks.ts; an open one is a yellow place. Every part can be
// replaced by own words. Not a word about an audit is the app's own: the auditor's remarks are typed by whoever has read the audit report.
// Pure. Money in whole rupees. Tested in books-co-papers.test.mjs.
import type { Say } from "@/lib/books-accounts";
import { fyEnd, fyName, fyStart } from "@/lib/books-assets";
import { directorsOn } from "@/lib/books-co";
import { answer } from "@/lib/books-co-asks";
import { decided, fromDirectors, loanFlow, type CoFacts } from "@/lib/books-co-facts";
import { BY_HAND, dirName, draftFoot, firmOf, letterhead, longDay, roleOf, rs, rsIn, signersOf, signLines, yearEnd, type PaperIn } from "@/lib/books-co-words";
import { CO_LIMITS } from "@/lib/books-law";
import { gap, orGap, type Block, type Doc } from "@/lib/doc-blocks";
import { inr } from "@/lib/jewellery";

const w = (en: string, hi: string): Say => ({ en, hi }), p = (s: string): Block => ({ t: "p", s });
export type ReportPart = { k: string; title: Say; blocks: Block[]; /** the company wrote this part itself */ own: boolean };
const money = (n: number) => inr(n, false);

function summary(v: CoFacts): Block[] {
  const { profit: r } = v, a = v.at, had = v.had.pl, fin = a("finance"), wear = a("wear"), rows: [string, number, number][] = [
    ["Revenue from operations", a("revenue").now, a("revenue").was], ["Other income", a("other_income").now, a("other_income").was], ["Total income", v.income.now, v.income.was], ["Profit before finance costs, depreciation and tax", r.before + fin.now + wear.now, r.wasBefore + fin.was + wear.was], ["Finance costs", fin.now, fin.was], ["Depreciation", wear.now, wear.was], ["Profit before tax", r.before, r.wasBefore], ["Tax", r.tax, r.wasTax], ["Profit after tax", r.after, r.wasAfter],
  ];
  return [{ t: "table", cols: [{ s: "In rupees", w: 52 }, { s: `Year ended ${yearEnd(v.y)}`, w: 24, right: true }, ...(had ? [{ s: `Year ended ${yearEnd(v.y - 1)}`, w: 24, right: true }] : [])], rows: rows.map(([n, now, was]) => [n, money(now), ...(had ? [money(was)] : [])]) }, ...(v.over ? [] : [p(gap(`the year ends on ${longDay(fyEnd(v.y))}: the figures are not final`))])];
}
function affairs(v: CoFacts, x: PaperIn): Block[] {
  const more = answer(v.t, "affairs", ""), r = v.at("revenue"), moved = v.had.pl ? ` The year before the revenue was ${money(r.was)} and the ${v.profit.wasAfter < 0 ? "loss" : "profit"} ${money(Math.abs(v.profit.wasAfter))}.` : "";
  return [p(`The company's business is ${orGap(x.co.work, "what the company does")}. In the year the revenue from operations was ${money(r.now)} and the ${v.profit.after < 0 ? "loss" : "profit"} after tax ${money(Math.abs(v.profit.after))}.${moved}`), ...(more ? [p(more)] : [])];
}
function people(v: CoFacts, x: PaperIn): Block[] {
  const at = v.over ? v.to : v.today, now = directorsOn(x.c.people, at), came = v.dirs.filter((d) => d.dir && d.dir.from >= fyStart(v.y) && d.dir.from > x.co.born), went = v.dirs.filter((d) => d.dir?.to && d.dir.to >= fyStart(v.y) && d.dir.to <= fyEnd(v.y));
  return [p(`Directors on ${longDay(at)}: ${now.map((d) => `${dirName(d)}, ${roleOf(d)}`).join("; ") || gap("names of the directors")}.`), ...came.map((d) => p(`${dirName(d)} was appointed as ${roleOf(d)} on ${longDay(d.dir?.from ?? "")}.`)), ...went.map((d) => p(`${dirName(d)} left the office of a director on ${longDay(d.dir?.to ?? "")}: ${orGap(d.dir?.why, "how it ended, for example by resignation")}.`)), ...(came.length + went.length ? [] : [p("No director was appointed and none left in the year.")])];
}
function meetings(v: CoFacts, x: PaperIn): Block[] {
  if (x.co.opc && now(v, x) < 2) return [p("The company has one director. The decisions of the year were entered in the minute book and signed (section 122(4)).")]; const n = v.board.length; if (!n) return [p(`The Board met ${gap("how many")} times in the year.`)];
  return [p(`The Board met ${n === 1 ? "once" : `${n} times`} in the year.`), { t: "table", cols: [{ s: "Meeting", w: 30 }, { s: "Day", w: 30 }, { s: "Directors in office", w: 20, right: true }, { s: "Present", w: 20, right: true }], rows: v.board.map((m) => [m.no, longDay(m.day), String(directorsOn(x.c.people, m.day).length), m.here.length ? String(m.here.length) : gap("how many")]) }];
}
const now = (v: CoFacts, x: PaperIn) => directorsOn(x.c.people, v.over ? v.to : v.today).length;
function dividend(v: CoFacts, x: PaperIn): Block[] { const all = v.t.dividend * v.shares.close; return [p(v.t.dividend ? `The Board recommends a dividend of ${rs(v.t.dividend)} per equity share of ${rs(x.co.face, "face value")}, in all ${rs(all, "total")}.` : "The Board does not recommend a dividend for the year."), ...decided(v, "divi").map(({ m, i }) => p(`An interim dividend of ${rsIn(i.f.per, "amount for one share")} per equity share was declared on ${longDay(m.day)}.`))]; }
/** Money of directors and their relatives has to be named in every report, a small company's too. */
function lent(v: CoFacts): Block[] {
  const ls = fromDirectors(v).filter((l) => l.now || l.was), flow = loanFlow(v.x.b, v.from, v.to), open = v.loans.filter((l) => !l.lender);
  return [...(ls.length ? [p("Money lent by directors and their relatives. Each lender declared in writing that it does not come from borrowing or from deposits taken from others."), { t: "table", cols: [{ s: "Lender", w: 34 }, { s: "At the beginning", w: 16, right: true }, { s: "Received", w: 16, right: true }, { s: "Paid back", w: 16, right: true }, { s: "At the end", w: 18, right: true }], rows: ls.map((l) => { const f = flow.get(l.key); return [l.name.en, money(l.was), money(f?.got ?? 0), money(f?.back ?? 0), money(l.now)]; }) } as Block] : [p("The company took no money from a director or a relative of a director.")]), ...(open.length ? [p(gap(`who lent: ${open.map((l) => l.name.en).join(", ")}`))] : [])];
}
function related(v: CoFacts): Block[] {
  const it = decided(v, "rpt"); if (!it.length) return [p(answer(v.t, "rpt", "The company made no contract or arrangement with a related party that section 188(1) covers."))]; return [p("The contracts and arrangements with related parties that section 188(1) covers stand in Form AOC-2 in the annexure to this report."), ...(v.t.ask.rpt?.t ? [p(v.t.ask.rpt.t)] : [])];
}
const RESP = (v: CoFacts): Block[] => [
  p("The directors state under section 134(5) of the Companies Act, 2013 that"), ...([["(a)", v.t.ask.depart?.a === "yes" ? `the applicable accounting standards were followed in the annual accounts, except: ${orGap(v.t.ask.depart.t, "the departure and why")}` : `the applicable accounting standards were followed in the annual accounts${v.t.ask.depart ? ", and there is no material departure" : ` ${gap("is there a departure from an accounting standard")}`}`], ["(b)", "they chose accounting policies, applied them consistently, and made judgments and estimates that are reasonable and prudent, so that the accounts give a true and fair view of the state of affairs of the company at the end of the year and of its profit or loss for the year"], ["(c)", "they took proper and sufficient care to keep adequate accounting records under the Act, to safeguard the assets of the company, and to prevent and find fraud and other irregularities"], ["(d)", "they prepared the annual accounts on a going concern basis"], ["(e)", "they set up proper systems to follow all laws that apply, and these systems were adequate and worked"]] as const).map(([no, s]): Block => ({ t: "n", no, s: `${s}.` })),
];
/** Section 135 looks at the figures of the year before. */
function csr(v: CoFacts): Block[] { const l = CO_LIMITS.csr, big = v.worth >= l.worth || Math.max(v.at("revenue").now, v.at("revenue").was) >= l.sales || Math.max(v.profit.before, v.profit.wasBefore) >= l.profit; return [p(big ? gap("section 135 may apply: the CSR policy and the yearly report on it") : "Section 135 on corporate social responsibility does not apply to the company.")]; }

const HARASS = (v: CoFacts) => { const h = v.t.harass; return `${answer(v.t, "posh", "The company has a committee for complaints under the Sexual Harassment of Women at Workplace Act, 2013.")} Complaints received in the year: ${h ? h.got : gap("complaints received")}; settled: ${h ? h.done : gap("complaints settled")}; open for more than 90 days: ${h ? h.open : gap("complaints open for more than 90 days")}.`; };

/** The report in its parts. A small company and an OPC give the shorter one of rule 8A. */
export function reportParts(v: CoFacts, x: PaperIn): ReportPart[] {
  const small = v.small.yes || x.co.opc, t = v.t, out: ReportPart[] = [], ans = (k: string, calm: string) => [p(answer(t, k, calm))], add = (k: string, title: Say, make: () => Block[], full = false) => { if (full && small) return; const own = t.own[`rep:${k}`]; out.push({ k, title, own: !!own, blocks: own ? own.split(/\n{2,}/).map(p) : make() }); };
  add("fin", w("Financial summary", "हिसाब का सार"), () => summary(v)); add("affairs", w("State of the company's affairs", "Company की हालत"), () => affairs(v, x)); add("nature", w("Nature of the business", "काम का प्रकार"), () => ans("nature", "The nature of the business did not change in the year."));
  add("material", w("Changes after the end of the year", "साल के बाद के बदलाव"), () => ans("material", `Between ${yearEnd(v.y)} and the day of this report there was no material change that affects the financial position of the company.`)); add("reserve", w("Reserves", "Reserves"), () => ans("reserve", "The profit of the year stays in the surplus of the statement of profit and loss; no amount is carried to a reserve."), true);
  add("div", w("Dividend", "Dividend"), () => dividend(v, x)); add("dirs", w("Directors", "Directors"), () => people(v, x)); add("meets", w("Meetings of the Board", "Board की meetings"), () => meetings(v, x));
  add("web", w("Annual return", "Annual return"), () => [p(x.co.site ? `The annual return is placed on the company's website: ${x.co.site}` : "The company has no website on which the annual return could be placed.")]); add("resp", w("Directors' responsibility statement", "Directors की ज़िम्मेदारी का बयान"), () => RESP(v));
  add("audit", w("Auditor and the auditor's remarks", "Auditor और उनकी टिप्पणियाँ"), () => [p(`The auditor of the company is ${firmOf(x.co)}${x.co.auditor.from && x.co.auditor.years ? `, appointed for the years ${fyName(x.co.auditor.from)} to ${fyName(x.co.auditor.from + x.co.auditor.years - 1)}` : ""}.`), ...ans("remarks", "The auditor's report holds no qualification, reservation, adverse remark or disclaimer that asks for a comment of the Board.")]);
  add("fraud", w("Frauds", "धोखाधड़ी"), () => ans("fraud", "The auditor reported no fraud under section 143(12).")); add("s186", w("Loans, guarantees and investments", "Loan, guarantee और निवेश"), () => { const it = decided(v, "lend"); return it.length ? it.map(({ m, i }) => p(`${rsIn(i.f.sum)} ${i.f.kind === "inv" ? "invested in" : i.f.kind === "loan" ? "lent to" : "guaranteed or secured for"} ${orGap(i.f.to, "name")} for ${orGap(i.f.why, "purpose")}, decided by the Board on ${longDay(m.day)}.`)) : ans("s186", "The company gave no loan, no guarantee and no security under section 186 and made no investment."); }, true);
  add("rpt", w("Contracts with related parties", "अपनों के साथ contract"), () => related(v)); add("lent", w("Money from directors and their relatives", "Directors और रिश्तेदारों का पैसा"), () => lent(v)); add("deposits", w("Deposits", "Deposits"), () => { const m = v.loans.filter((l) => l.lender === "member" && (l.now || l.was)); return m.length ? [p(`${orGap(t.ask.deposits?.t, `deposits: money of shareholders stands in the books (${m.map((l) => l.name.en).join(", ")})`)}`)] : ans("deposits", "The company took no deposit under Chapter V of the Act, and none is unpaid or overdue."); }, true);
  add("energy", w("Energy, technology, foreign exchange", "बिजली, technology, विदेशी मुद्रा"), () => [...ans("energy", "The business needs little energy; no technology was imported and no money was spent on research."), ...ans("fx", "No foreign exchange was earned and none was spent.")], true); add("risk", w("Risks", "ख़तरे"), () => ans("risk", "The Board looks at the risks of the business from time to time. It sees no risk that threatens the existence of the company."), true); add("csr", w("Corporate social responsibility", "CSR"), () => csr(v), true);
  add("subs", w("Subsidiaries, joint ventures, associates", "Subsidiary, joint venture, associate"), () => ans("subs", "No company became or stopped being a subsidiary, a joint venture or an associate of the company in the year."), true); add("orders", w("Orders of courts and authorities", "Court और विभागों के आदेश"), () => ans("orders", "No court, tribunal or regulator gave a significant order that touches the going concern status of the company or its work in the future."));
  add("ifc", w("Internal financial controls", "अंदर की जाँच"), () => ans("ifc", "The internal financial controls with reference to the financial statements are adequate for the size of the company."), true); add("cost", w("Cost records", "Cost records"), () => ans("cost", "The Central Government has not asked the company to keep cost records under section 148(1)."), true);
  add("posh", w("Harassment at work, maternity benefit", "उत्पीड़न की रोक, maternity benefit"), () => [p(HARASS(v)), ...ans("mat", "The company followed the Maternity Benefit Act, 1961.")], true); add("ibc", w("Insolvency Code", "Insolvency Code"), () => ans("ibc", "No application was made and no proceeding is pending under the Insolvency and Bankruptcy Code, 2016."), true); add("ots", w("One-time settlement", "One-time settlement"), () => ans("ots", "There was no one-time settlement with a bank or financial institution."), true);
  if (!(x.co.opc && now(v, x) < 2)) add("ss", w("Secretarial Standards", "Secretarial Standards"), () => ans("ss", "The company followed the Secretarial Standards on meetings of the Board (SS-1) and on general meetings (SS-2) that apply to it."));
  add("thanks", w("Thanks", "धन्यवाद"), () => [p("The Board thanks the members, customers, suppliers, banks and everybody who works for the company.")]); return out;
}
/** Form AOC-2: the contracts with related parties that the Board approved in the year. */
function aoc2(v: CoFacts, x: PaperIn): Block[] {
  const it = decided(v, "rpt"); if (!it.length) return []; const far = it.filter(({ i }) => i.f.arm === "no"), near = it.filter(({ i }) => i.f.arm === "yes"), open = it.filter(({ i }) => i.f.arm !== "yes" && i.f.arm !== "no");
  const table = (rows: typeof it, why: boolean): Block => ({ t: "table", cols: [{ s: "Name and relationship", w: 24 }, { s: "Nature", w: 20 }, { s: "Duration", w: 14 }, { s: "Main terms and value", w: 18 }, ...(why ? [{ s: "Why", w: 14 }] : []), { s: "Approved by the Board on", w: 14 }, { s: "Advance", w: 10 }], rows: rows.map(({ m, i }) => [`${orGap(i.f.who, "name")}, ${orGap(i.f.rel, "relationship")}`, orGap(i.f.what, "nature"), orGap(i.f.till, "period"), `${rsIn(i.f.sum, "value")}; price found by ${orGap(i.f.basis, "basis of the price")}`, ...(why ? [gap("why not at arm's length")] : []), longDay(m.day), i.f.adv ? rsIn(i.f.adv) : "none"]) });
  return [{ t: "break" }, { t: "title", s: "Annexure: Form AOC-2", sub: "Section 134(3)(h) and rule 8(2) of the Companies (Accounts) Rules, 2014" }, { t: "h", s: "1. Contracts that are not at arm's length" }, ...(far.length ? [table(far, true)] : [p(open.length ? gap("for each contract: is it at arm's length") : "None.")]), { t: "h", s: "2. Material contracts at arm's length" }, ...(near.length + open.length ? [table([...near, ...open], false)] : [p("None.")]), ...signed(v, x)];
}
const signed = (v: CoFacts, x: PaperIn): Block[] => { const who = signersOf(x, v.t.signed || v.today), n = x.co.opc ? 1 : 2; return [p("For and on behalf of the Board"), { t: "signs", who: Array.from({ length: n }, (_, i) => signLines(who[i])) }, p(`Place: ${BY_HAND}   Date: ${longDay(v.t.signed || v.okReport?.day || "", "day of the report")}`)]; };
export function reportDoc(v: CoFacts, x: PaperIn): Doc {
  let n = 0; return {
    name: `Directors report ${fyName(v.y)}`, head: letterhead(x), foot: draftFoot(x.today), blocks: [
      { t: "title", s: "Report of the Board of Directors", sub: `for the year ended ${yearEnd(v.y)}` }, p("To the members,"), p(`The Board presents its report together with the financial statements of the company for the year ended ${yearEnd(v.y)} and the auditor's report on them.`),
      ...reportParts(v, x).flatMap((r): Block[] => [{ t: "h", s: `${++n}. ${r.title.en}` }, ...r.blocks]), ...signed(v, x), ...aoc2(v, x),
    ],
  };
}
