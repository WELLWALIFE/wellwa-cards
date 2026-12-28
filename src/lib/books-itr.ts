// The figures of the return, item by item (docs/ca-books.md): which form it is, the trading account, profit and loss and balance sheet with
// the numbers the form has for them, the income by the presumptive scheme for ITR-4, and what was not allowed. The amounts are those of the
// final accounts, in whole rupees. Which account goes to which item is this app's reading of the forms, for the CA to check once; the
// numbers stand in lib/books-law.ts. Nothing is sent anywhere. Pure. Money in paise. Tested in books-year.test.mjs.
import { accOf, isFirm, type Books, type Say } from "@/lib/books";
import { fyName } from "@/lib/books-assets";
import { PLACES, type Final, type FRow, type Place } from "@/lib/books-final";
import { ITR4, ITR_BS, ITR_OI, ITR_PL, NEW_ACT, PRESUME, type ItrForm } from "@/lib/books-law";
import { spanSay, type Column, type Report, type ReportRow } from "@/lib/books-report";
import type { YearFacts } from "@/lib/books-year-facts";

const w = (en: string, hi: string): Say => ({ en, hi }), sum = (xs: number[]) => xs.reduce((a, p) => a + p, 0), near = (p: number) => Math.round(p / 100) * 100 || 0;
const col = (en: string, hi: string, k: Column["k"], width: number): Column => ({ en, hi, k, w: width });
type Pl = keyof typeof ITR_PL; type Bs = keyof typeof ITR_BS;

/* ---------------- which form ---------------- */

export type Which = { form: ItrForm; why: Say[] };
/** By the rules for the assessment year 2026-27: a company ITR-6, an LLP ITR-5; a firm ITR-4 or 5, a person or HUF ITR-4 or 3. */
export function formFor(v: Pick<YearFacts, "x" | "t" | "income" | "presumed">): Which {
  const e = v.x.b.setup.entity, { t, income } = v, long: ItrForm = isFirm(e) ? "ITR-5" : "ITR-3"; if (e === "company") return { form: "ITR-6", why: [w("A company.", "Company है।")] }; if (e === "llp") return { form: "ITR-5", why: [w("An LLP.", "LLP है।")] };
  const no: Say[] = []; if (!income.presume) no.push(v.presumed.ok ? w("The income is declared by the books, not by the presumptive scheme.", "कमाई किताबों से बताई जा रही है, presumptive तरीक़े से नहीं।") : w("The presumptive scheme cannot be used.", "Presumptive तरीक़ा नहीं लिया जा सकता।"));
  if (income.total > PRESUME.income) no.push(w("The total income is above ₹50 lakh.", "कुल कमाई ₹50 लाख से ऊपर है।")); if (t.long) no.push(w("One of the things that close ITR-4 is there (director, unlisted shares, something abroad, capital gains).", "ITR-4 को रोकने वाली कोई बात है (director, unlisted share, विदेश में कुछ, capital gain)।"));
  if (t.loss || t.wear) no.push(w("A loss is brought forward from earlier years.", "पिछले सालों का नुक़सान आगे लाया गया है।")); if (income.blocks.some((k) => k.gain)) no.push(w("There is a gain or loss on machines or vehicles sold.", "बेची गई मशीन या गाड़ी का फ़ायदा या नुक़सान है।"));
  return no.length ? { form: long, why: no } : { form: "ITR-4", why: [w("Presumptive income, not above ₹50 lakh, and nothing that closes the short form.", "Presumptive कमाई, ₹50 लाख तक, और छोटे form को रोकने वाली कोई बात नहीं।")] };
}

/* ---------------- accounts to items ---------------- */

const PL_OF: Record<string, Pl> = {
  sales: "goods", sales_ret: "goods", services: "services", purchases: "purchases", purchases_ret: "purchases", freight: "inward", outside: "direct", wages: "direct", gst_blocked: "taxes", gst_nogstin: "taxes", stock_change: "purchases", hand: "purchases",
  interest_in: "interestIn", asset_gain: "assetGain", salary: "wages", tea: "welfare", pf_own: "pf", rent: "rents", power: "power", transport: "outward", phone: "phone", upkeep: "repairs", ads: "ads", travel: "travel", insurance: "insurance", fees: "fees", audit_fee: "audit", licence: "rates", commission: "commission", bad_debts: "badDebts",
  partner_salary: "partnerPay", interest: "interest", partner_interest: "interest", wear: "wear", income_tax: "tax",
};
const PL_AT: Partial<Record<Place, Pl>> = { revenue: "operating", other_income: "otherIn", materials: "purchases", purchases: "purchases", staff: "staff", finance: "interest", wear: "wear", tax: "tax", deferred: "tax" };
const IN: Pl[] = ["goods", "services", "operating"], TRADE: Pl[] = ["purchases", "inward", "direct", "taxes"], GOT: Pl[] = ["commissionIn", "interestIn", "assetGain", "otherIn"], COSTS: Pl[] = ["outward", "power", "rents", "repairs", "wages", "pf", "staff", "insurance", "welfare", "ads", "commission", "fees", "travel", "phone", "rates", "audit", "partnerPay", "other", "badDebts"];
export type ItrLine = { no: string; say: Say; p: number; s?: "head" | "sum" | "total"; /** the accounts in it */ from: { name: Say; p: number; acc?: string }[] };
type Bag = Map<string, ItrLine["from"]>;
const put = (b: Bag, k: string, name: Say, p: number, acc?: string) => { if (!p) return; const l = b.get(k), x = { name: { en: name.en, hi: name.hi }, p, ...(acc ? { acc } : {}) }; if (l) l.push(x); else b.set(k, [x]); };
const of = (b: Bag, k: string) => sum((b.get(k) ?? []).map((x) => x.p));
const kidsOf = (rows: FRow[]) => rows.flatMap((r) => (r.at ? (r.kids?.length ? r.kids : [{ id: r.id, name: r.name, now: r.now, was: null }]).map((k) => ({ at: r.at as Place, k })) : []));
/** The profit and loss of the final accounts by the items of the form. */
function plBag(b: Books, f: Final): Bag {
  const bag: Bag = new Map(); for (const { at, k } of kidsOf(f.pl)) {
    const p = k.now ?? 0; if (at === "change") { for (const s of k.sub ?? []) put(bag, s.k === "open" ? "open" : "close", s.name, s.k === "open" ? s.now ?? 0 : -(s.now ?? 0) || 0); continue; }
    const loss = k.id === "asset_gain" && PLACES[at].side === "out", own = loss ? "other" : PL_OF[k.acc ?? k.id] ?? (accOf(b, k.acc ?? "").g === "direct" ? "direct" : PL_AT[at] ?? "other"); put(bag, own === "partnerPay" && !isFirm(b.setup.entity) ? "other" : own, k.name, p, k.acc);
  } return bag;
}
const nos = (form: ItrForm) => (form === "ITR-5" ? 1 : form === "ITR-6" ? 2 : 0);
function plLines(b: Books, f: Final, form: ItrForm): ItrLine[] {
  const bag = plBag(b, f), at = nos(form), one = (k: Pl, s?: ItrLine["s"], p?: number): ItrLine => ({ no: ITR_PL[k].no[at], say: { en: ITR_PL[k].en, hi: ITR_PL[k].hi }, p: p ?? of(bag, k), ...(s ? { s } : {}), from: bag.get(k) ?? [] }), some = (ks: Pl[]) => ks.filter((k) => bag.has(k)).map((k) => one(k)), all = (ks: Pl[]) => sum(ks.map((k) => of(bag, k)));
  const gross = all(IN) + of(bag, "close") - of(bag, "open") - all(TRADE), credits = gross + all(GOT), before = credits - all(COSTS), net = before - of(bag, "interest") - of(bag, "wear"), head = (en: string, hi: string): ItrLine => ({ no: "", say: w(en, hi), p: 0, s: "head", from: [] });
  return [head("Trading account", "Trading account"), ...some(IN), ...(of(bag, "close") ? [one("close")] : []), ...(of(bag, "open") ? [one("open")] : []), ...some(TRADE), one("gross", "sum", gross), head("Profit and loss account", "Profit and loss account"), ...some(GOT), one("credits", "sum", credits), ...some(COSTS), one("before", "sum", before), ...some(["interest", "wear"]), one("net", "sum", net), ...some(["tax"]), one("after", "total", net - of(bag, "tax"))];
}
/** On which item of the balance sheet an account stands. */
function bsAt(b: Books, at: Place, id: string): Bs {
  const key = id.replace(/[+*-]$|:soon$/, ""), g = accOf(b, key).g;
  switch (at) {
    case "capital": case "warrants": case "application": return "capital"; case "reserves": return "reserves"; case "lt_loans": case "st_loans": return "loans"; case "dtl": return "deferred"; case "payables": case "msme": return "creditors";
    case "ocl": return key === "customers" ? "advances" : "owed"; case "st_prov": return key === "tax_prov" ? "taxProv" : "prov"; case "lt_prov": return "prov"; case "lt_other": return "owed"; case "ppe": case "intangible": return "fixed"; case "cwip": case "iaud": return "building";
    case "nc_invest": return "investLong"; case "c_invest": return "investShort"; case "stock": return "stock"; case "debtors": return "debtors"; case "dta": return "deferredHas"; case "cash": return g === "cash" ? "cash" : "bank"; case "c_other": return "otherNow";
    default: return key === "gst" || g === "tax_assets" || g === "gst" ? "taxes" : g === "deposits" ? "deposits" : "given";
  }
}
const FROM: Bs[] = ["capital", "reserves", "loans", "deferred", "advances"], MINUS: Bs[] = ["creditors", "owed", "taxProv", "prov"], HAS: Bs[] = ["fixed", "building", "investLong", "investShort", "stock", "debtors", "bank", "cash", "otherNow", "given", "deposits", "taxes", "deferredHas"];
export type Sheet = { lines: ItrLine[]; /** both sides, as the form adds them up */ from: number; has: number };
/** ITR-3 and ITR-5 take what is owed in the short run off the money and goods; ITR-4 and ITR-6 leave it among the sources. */
function bsLines(b: Books, f: Final, form: ItrForm): Sheet {
  const bag: Bag = new Map(); for (const { at, k } of kidsOf(f.bs)) put(bag, bsAt(b, at, k.id), k.name, k.now ?? 0, k.acc);
  const i = form === "ITR-3" ? 0 : form === "ITR-4" ? 1 : form === "ITR-5" ? 2 : 3, net = i === 0 || i === 2, must = new Set<string>(form === "ITR-4" ? ITR4.must : []), one = (k: Bs): ItrLine => ({ no: ITR_BS[k].no[i], say: { en: ITR_BS[k].en, hi: ITR_BS[k].hi }, p: of(bag, k), from: bag.get(k) ?? [] }), some = (ks: Bs[]) => ks.filter((k) => bag.has(k) || must.has(k)).map(one), all = (ks: Bs[]) => sum(ks.map((k) => of(bag, k)));
  const head = (en: string, hi: string): ItrLine => ({ no: "", say: w(en, hi), p: 0, s: "head", from: [] }), end = (en: string, hi: string, p: number, no = ""): ItrLine => ({ no, say: w(en, hi), p, s: "total", from: [] }), from = all(FROM) + (net ? 0 : all(MINUS)), has = all(HAS) - (net ? all(MINUS) : 0);
  return { from, has, lines: [head("Where the money came from", "पैसा कहाँ से आया"), ...some(FROM), ...(net ? [] : some(MINUS)), end("Total", "कुल", from, i === 1 ? ITR4.from : ""), head("Where it stands", "पैसा कहाँ लगा है"), ...some(HAS), ...(net ? [head("Less: to be paid within a year", "घटाएँ: एक साल के अंदर देना है"), ...some(MINUS).map((l) => ({ ...l, p: -l.p || 0, from: l.from.map((x) => ({ ...x, p: -x.p || 0 })) }))] : []), end("Total", "कुल", has, i === 1 ? ITR4.has : "")] };
}

/* ---------------- ITR-4 ---------------- */

/** Schedule BP: sales by the way the money came and the income on them. `outward`: sales by the GST returns of the year. */
export function fourLines(v: Pick<YearFacts, "turn" | "presumed" | "ms">, outward: number | null): ItrLine[] {
  const { turn, presumed } = v, line = (no: string, en: string, hi: string, p: number, s?: ItrLine["s"]): ItrLine => ({ no, say: w(en, hi), p: near(p), ...(s ? { s } : {}), from: [] }), B = PRESUME.business, bank = near((turn.bank * B.bank) / 10_000), rest = near(((turn.total - turn.bank) * B.rest) / 10_000);
  const gst = v.ms.gstin && outward !== null ? [line(ITR4.outward, `Sales by the GST returns (GSTIN in ${ITR4.gstin})`, `GST return के हिसाब से बिक्री (GSTIN ${ITR4.gstin} में)`, outward)] : [];
  if (presumed.prof) return [line(ITR4.prof, "Receipts of the profession", "पेशे की कमाई (receipts)", turn.total), line(`${ITR4.prof}a`, "of it by bank or online", "उसमें bank या online से", turn.bank), line(`${ITR4.prof}b, c`, "of it in cash and any other way", "उसमें नक़द और किसी और तरह", turn.total - turn.bank), line(ITR4.profIncome, "Income: 50% of it, or more", "कमाई: उसका 50%, या ज़्यादा", presumed.income, "sum"), ...gst];
  return [line("E1", "Turnover", "बिक्री (turnover)", turn.total), line(ITR4.bank, "of it by bank or online, until the return's last day", "उसमें bank या online से, return की आख़िरी तारीख़ तक", turn.bank), line(ITR4.cash, "of it in cash", "उसमें नक़द", turn.cash), line(ITR4.rest, "of it any other way, or not received yet", "उसमें किसी और तरह, या अभी मिला नहीं", turn.other), line(ITR4.six, "6% of what came by bank", "bank से आए का 6%", bank), line(ITR4.eight, "8% of the rest", "बाक़ी का 8%", rest), line(ITR4.income, "Income, or more", "कमाई, या ज़्यादा", bank + rest, "sum"), ...gst];
}

/* ---------------- all of it ---------------- */

export type Itr = Which & { four: ItrLine[] | null; pl: ItrLine[]; bs: Sheet; other: ItrLine[]; /** what the form checks and would stop on */ stops: Say[] };
/** Part A, Other information: what was not allowed. */
function otherLines(v: YearFacts): ItrLine[] {
  const cash = sum(v.cash.filter((r) => !r.free && !r.guess).map((r) => r.cost)), dues = sum(v.dues.filter((r) => r.cost).map((r) => r.left)), notds = sum(v.noTds.map((r) => r.off)), pay = isFirm(v.x.b.setup.entity) ? sum(v.income.partners.map((r) => r.interest - r.interestOk + r.pay - r.payOk)) : 0, small = sum(v.small.filter((r) => !r.open).map((r) => r.cost));
  return ([[ITR_OI.notds, "Not allowed: expenses without TDS (section 40)", "नहीं माना: बिना TDS के ख़र्चे (धारा 40)", notds], [ITR_OI.partner, "Not allowed: partners' interest and salary above the limit (section 40)", "नहीं माना: partners का ब्याज और तनख़्वाह, limit से ऊपर (धारा 40)", pay], [ITR_OI.cash, "Not allowed: paid in cash above ₹10,000 (section 40A)", "नहीं माना: ₹10,000 से ज़्यादा नक़द (धारा 40A)", cash], [ITR_OI.dues, "Dues not paid until the return's last day (section 43B)", "Return की आख़िरी तारीख़ तक नहीं चुकाया (धारा 43B)", dues], [ITR_OI.small, "Micro and small suppliers not paid in time", "Micro और small सप्लायर, समय पर नहीं दिया", small]] as [string, string, string, number][]).filter((r) => r[3]).map(([no, en, hi, p]): ItrLine => ({ no, say: w(en, hi), p: near(p), from: [] }));
}
export function itrOf(v: YearFacts, outward: number | null): Itr {
  const { b } = v.x, which = formFor(v), { form } = which, bs = bsLines(b, v.final, form), stops: Say[] = [];
  if (bs.from !== bs.has) stops.push(w("The two sides of the balance sheet are not the same.", "Balance sheet के दोनों तरफ़ बराबर नहीं हैं।")); if (form !== "ITR-4" && v.need.need === "yes") stops.push(w("The audit report has to be given before the return.", "Audit report, return से पहले देनी है।"));
  if (form === "ITR-3" && v.income.total > 1e10) stops.push(w("Total income above ₹1 crore: the list of the owner's own property and debts (Schedule AL) is asked for too.", "कुल कमाई ₹1 करोड़ से ऊपर: मालिक की अपनी संपत्ति और क़र्ज़ की list (Schedule AL) भी देनी है।"));
  if (!v.over) stops.push(w("The year is not over: these are the figures so far.", "साल पूरा नहीं हुआ: ये अब तक के आँकड़े हैं।")); return { ...which, four: form === "ITR-4" ? fourLines(v, outward) : null, pl: plLines(b, v.final, form), bs, other: form === "ITR-4" ? [] : otherLines(v), stops };
}
/** For which year the numbers of the items were read. */
export const itrNote = (y: number): Say => (y >= NEW_ACT ? w(`The forms for the income of ${fyName(y)} are not out yet: the item numbers are those of the forms for 2025-26 (assessment year 2026-27).`, `साल ${fyName(y)} के form अभी आए नहीं: नंबर 2025-26 (assessment year 2026-27) के form के हैं।`) : w("The item numbers are those of the forms for the assessment year 2026-27.", "नंबर assessment year 2026-27 के form के हैं।"));
export const ITR_READ: Say = w("Which account stands on which item is the app's reading of the form: the CA checks it once.", "कौन सा खाता किस item में जाए, यह app ने form पढ़कर तय किया है: CA एक बार देख लें।");
const table = (key: string, title: Say, sub: Say, lines: ItrLine[], notes: Say[]): Report => ({ key, title, sub, cols: [col("Item", "Item", "text", 12), col("What", "क्या", "text", 52), col("Amount", "रक़म", "money", 16)], notes, unit: "rupees", rows: lines.flatMap((l): ReportRow[] => [{ c: [l.no, l.say, l.s === "head" ? null : l.p], ...(l.s ? { s: l.s } : {}) }, ...(l.from.length > 1 || (l.from[0] && l.from[0].name.en !== l.say.en) ? l.from.map((x): ReportRow => ({ c: [null, x.name, x.p], in: 1, s: "small", ...(x.acc ? { acc: x.acc } : {}) })) : [])]) });
export function itrReports(v: YearFacts, i: Itr): Report[] {
  const sub = spanSay(v.from, v.to), read = ITR_READ, first = w(`${i.form}: ${i.why.map((s) => s.en).join(" ")}`, `${i.form}: ${i.why.map((s) => s.hi).join(" ")}`);
  return [...(i.four ? [table("itr4", w("Income by the presumptive scheme (Schedule BP)", "Presumptive तरीक़े से कमाई (Schedule BP)"), sub, i.four, [first, itrNote(v.y)])] : []), table("itrbs", w(`Balance sheet by the items of ${i.form}`, `Balance sheet, ${i.form} के नंबर से`), spanSay(v.to, v.to), i.bs.lines, i.four ? [read] : [first, itrNote(v.y), read]), ...(i.four ? [] : [table("itrpl", w(`Trading account and profit and loss by the items of ${i.form}`, `Trading account और profit and loss, ${i.form} के नंबर से`), sub, i.pl, [])]), ...(i.other.length ? [table("itroi", w("Part A, Other information: not allowed as expenses", "Part A, Other information: जो ख़र्चा नहीं माना गया"), sub, i.other, [])] : [])];
}
