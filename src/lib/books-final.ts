// The final accounts of a year in the layout the law asks for (docs/ca-books.md): balance sheet and profit and loss, last year beside them,
// and under every line the accounts it is made of (the notes). Pure; the figures are those of lib/books.ts and lib/books-statements.ts.
//  · a company: Schedule III, Division I of the Companies Act, every line of it, a nil one too;
//  · one owner or HUF, a firm, an LLP: the formats of the ICAI's guidance notes; what is nil in both years is left out.
// Where they were read and from which year they count: LAW.schedule3 and LAW.icai in lib/books-law.ts.
// The app knows an account, not what the CA thinks of it: any account can be put on another line of its side (`place`, kept in the books'
// settings). Money in paise. Figures are rounded so that they still add up (roundParts). Tested in books-final.test.mjs.
import { accOf, balancesOn, balOf, fyRangeOf, isFirm, isOwn, isPl, sideOf, type Acc, type Bal, type BookAccount, type Books, type Entity, type GroupKey, type Say } from "@/lib/books";
import { addDays, addMonthsTo, emisOf, fyEnd, fyOf, fyStart, type AssetData, type LoanData } from "@/lib/books-assets";
import { capitalRows, profitLoss, standingOn, type ProfitLoss, type Row } from "@/lib/books-statements";

/* ---------------- the lines ---------------- */

export type Side = "has" | "owes" | "in" | "out";
const on = (side: Side, en: string, hi: string) => ({ side, en, hi });
/** Every line an account can stand on. `out` counts plus as a cost, `in` as income. */
export const PLACES = {
  capital: on("owes", "Capital", "पूँजी"), reserves: on("owes", "Reserves and surplus", "Reserves और surplus (जमा मुनाफ़ा)"), warrants: on("owes", "Money received against share warrants", "Share warrant का पैसा"), application: on("owes", "Share application money pending allotment", "Share का पैसा जिसके share अभी नहीं दिए"),
  lt_loans: on("owes", "Long-term borrowings", "लंबे समय के loan"), dtl: on("owes", "Deferred tax liabilities (Net)", "Deferred tax (देना)"), lt_other: on("owes", "Other long-term liabilities", "लंबे समय का बाक़ी देना"), lt_prov: on("owes", "Long-term provisions", "लंबे समय के provision"),
  st_loans: on("owes", "Short-term borrowings", "एक साल के अंदर चुकाने वाले loan"), msme: on("owes", "Trade payables: micro and small enterprises", "Micro और small सप्लायर को देना"), payables: on("owes", "Trade payables: others", "बाक़ी सप्लायर को देना"), ocl: on("owes", "Other current liabilities", "बाक़ी देना"), st_prov: on("owes", "Short-term provisions", "एक साल के अंदर के provision"),
  ppe: on("has", "Property, Plant and Equipment", "मशीन, furniture, गाड़ी, building"), intangible: on("has", "Intangible assets", "Software, goodwill वग़ैरह"), cwip: on("has", "Capital work-in-progress", "जो अभी बन रहा है (building, मशीन)"), iaud: on("has", "Intangible assets under development", "जो software अभी बन रहा है"),
  nc_invest: on("has", "Non-current investments", "लंबे समय के निवेश"), dta: on("has", "Deferred tax assets (net)", "Deferred tax (लेना)"), lt_adv: on("has", "Long-term loans and advances", "लंबे समय के advance और उधार"), nc_other: on("has", "Other non-current assets", "Security deposit वग़ैरह"),
  c_invest: on("has", "Current investments", "एक साल के अंदर के निवेश"), stock: on("has", "Inventories", "माल का stock"), debtors: on("has", "Trade receivables", "ग्राहकों से लेना"), cash: on("has", "Cash and bank balances", "नक़द और bank"), st_adv: on("has", "Short-term loans and advances", "दिए हुए advance और tax का credit"), c_other: on("has", "Other current assets", "बाक़ी आने वाला पैसा"),
  revenue: on("in", "Revenue from operations", "बिक्री और service की कमाई"), other_income: on("in", "Other income", "दूसरी कमाई"),
  materials: on("out", "Cost of materials consumed", "कच्चे माल की लागत"), purchases: on("out", "Purchases of Stock-in-Trade", "माल की ख़रीद"), change: on("out", "Changes in inventories of finished goods, work-in-progress and Stock-in-Trade", "Stock में बदलाव (शुरू का माल − आख़िर का माल)"), staff: on("out", "Employee benefits expense", "Staff का ख़र्च"), finance: on("out", "Finance costs", "ब्याज और bank charge"), wear: on("out", "Depreciation and amortization expense", "घिसावट (depreciation)"), other: on("out", "Other expenses", "बाक़ी ख़र्चे"),
  exceptional: on("out", "Exceptional items", "ख़ास एक बार के ख़र्चे (exceptional)"), extraordinary: on("out", "Extraordinary items", "असाधारण ख़र्चे (extraordinary)"), partners: on("out", "Partners' remuneration", "Partners की तनख़्वाह"), tax: on("out", "Current tax", "इस साल का income tax"), deferred: on("out", "Deferred tax", "Deferred tax"),
} as const satisfies Record<string, Say & { side: Side }>;
export type Place = keyof typeof PLACES;
export const isPlace = (v: unknown): v is Place => typeof v === "string" && Object.hasOwn(PLACES, v);

/** Where the accounts of a group stand: [money it has, money it owes]. */
const HOME: Partial<Record<GroupKey, [Place, Place]>> = {
  cash: ["cash", "cash"], bank: ["cash", "st_loans"], debtors: ["debtors", "ocl"], creditors: ["st_adv", "payables"], stock: ["stock", "stock"], given: ["st_adv", "ocl"], deposits: ["nc_other", "ocl"], other_assets: ["c_other", "ocl"], tax_assets: ["st_adv", "ocl"],
  fixed: ["ppe", "ppe"], invest: ["nc_invest", "ocl"], capital: ["capital", "capital"], reserves: ["reserves", "reserves"], loans: ["st_adv", "st_loans"], payables: ["st_adv", "ocl"], duties: ["st_adv", "ocl"], provisions: ["st_adv", "st_prov"], gst: ["st_adv", "ocl"], suspense: ["c_other", "ocl"],
};
const HOME_PL: Partial<Record<GroupKey, Place>> = { sales: "revenue", other_income: "other_income", purchases: "purchases", direct: "other", staff: "staff", expenses: "other", finance: "finance", wear: "wear", tax: "tax" };
/** Accounts that stand somewhere else than the rest of their group. */
const OWN_HOME: Record<string, [Place, Place]> = { emi: ["debtors", "ocl"], prepaid: ["st_adv", "ocl"] };
const OWN_PL: Record<string, Place> = { freight: "purchases", wages: "staff", partner_salary: "partners" };
/** Accounts whose line is fixed: people stand by what they owe, the capital and the goods where the law wants them. */
export const canMove = (a: Pick<Acc, "key" | "g">) => !sideOf(a.key) && !["cash", "capital", "reserves", "stock", "gst", "debtors", "creditors", "sales", "purchases"].includes(a.g);
/** Lines an account can be put on instead: the same side of the same statement. */
export const placesFor = (side: Side, e: Entity): Place[] => (Object.keys(PLACES) as Place[]).filter((p) => PLACES[p].side === side && !["capital", "reserves", "change", "stock"].includes(p) && (p !== "partners" || isFirm(e)) && (!["warrants", "application"].includes(p) || e === "company"));
/** Can this account stand on that line? An expense stays an expense; what is owed or owned may be on either side of the balance sheet. */
export const fits = (a: Pick<Acc, "key" | "g">, to: Place, e: Entity) => canMove(a) && placesFor(PLACES[to].side, e).includes(to) && (isPl(a.g) ? PLACES[to].side === (a.g === "other_income" ? "in" : "out") : ["has", "owes"].includes(PLACES[to].side));
/** as kept: checked where it is used */
export type Placed = Record<string, string>;

/* ---------------- rounding ---------------- */

/** Parts in whole units of `q` that still add up to `total` (which is itself in units of `q`): what the cutting leaves over goes to the
 *  parts that lost most. */
export function roundParts(total: number, ps: number[], q: number): number[] {
  const out = ps.map((p) => Math.floor(p / q) * q); if (!ps.length) return out;
  let left = Math.round((total - out.reduce((a, x) => a + x, 0)) / q); const by = ps.map((p, i) => ({ i, r: p - out[i] })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; left > 0; k++, left--) out[by[k % by.length].i] += q;
  for (let k = 0; left < 0; k++, left++) out[by[by.length - 1 - (k % by.length)].i] -= q;
  return out.map((p) => p || 0);
}
const near = (p: number, q: number) => Math.round(p / q) * q || 0;
const add = (ps: number[]) => ps.reduce((a, p) => a + p, 0);

/* ---------------- one column: what stands on each line ---------------- */

type Sub = { k: string; name: Say; p: number };
type K = { id: string; name: Say; p: number; acc?: string; party?: string; sub?: Sub[] };
type Col = Map<Place, K[]>;
const put = (c: Col, at: Place, k: K) => { if (!k.p && !k.sub?.some((s) => s.p)) return; const l = c.get(at); if (l) l.push(k); else c.set(at, [k]); };
const sumK = (ks: K[] | undefined) => add((ks ?? []).map((k) => k.p));

export type FinalIn = {
  b: Books; accounts: BookAccount[]; place?: Placed; /** a supplier that is a micro or small enterprise */ small?: (party: string) => boolean;
  /** last year's profit and loss as typed, for the first year of the books */ last?: LastTyped | null;
  /** a company: how many shares stand behind the profit of these days (lib/books-co.ts); `till`: last day of the newer year */ shares?: ((from: string, to: string, till: string) => number) | null;
  /** the last evening before `to` (from the day before `from` on) whose goods the books keep, and by how much today's list says more or less for it */ goods?: (from: string, to: string) => { day: string; p: number } | null;
  /** the goods of the first morning, as long as nobody wrote them down: worked back from today's list */ loose?: number;
};
const w = (en: string, hi: string): Say => ({ en, hi }), GAP = "gap";
/** The two names a person's account has: they owe us, or we owe them. */
const TWO: Record<string, [Say, Say]> = {
  customers: [w("Customers", "ग्राहक"), w("Advance from customers", "ग्राहकों का advance")], suppliers: [w("Advance to suppliers", "सप्लायर को दिया advance"), w("Suppliers", "सप्लायर")],
  salary_pay: [w("Salary paid in advance", "पहले से दी हुई salary"), w("Salary to pay", "देने की salary")], staff_adv: [w("Advance to staff", "Staff को advance"), w("Staff, to be given back", "Staff को लौटाना है")],
};
/** The line somebody chose for an account, when it is one of its own side. */
const chosen = (x: FinalIn, a: Acc, side: Side): Place | null => { const p = x.place?.[a.key]; return isPlace(p) && canMove(a) && PLACES[p].side === side ? p : null; };
const placeOf = (x: FinalIn, a: Acc, plus: boolean): Place => chosen(x, a, plus ? "has" : "owes") ?? (OWN_HOME[a.key] ?? HOME[a.g] ?? (["c_other", "ocl"] as [Place, Place]))[plus ? 0 : 1];
function sheetCol(x: FinalIn, bal: Bal, day: string, capital: Row[]): Col {
  const { b } = x, out: Col = new Map(), loans = new Map(x.accounts.filter((a) => a.kind === "loan").map((a) => [`loan:${a.id}`, a.data as unknown as LoanData]));
  const rights = new Set(x.accounts.filter((a) => a.kind === "asset" && (a.data as unknown as AssetData).cls === "rights").map((a) => `asset:${a.id}`));
  for (const r of capital) {
    const a = accOf(b, r.acc ?? "capital");
    // Nobody has drawings in a company: what was taken out is still to be given back to it.
    if (b.setup.entity === "company" && a.key === "drawings") { put(out, r.p < 0 ? "st_adv" : "ocl", { id: a.key, name: r.p < 0 ? w("Taken out by the owner, to be given back", "मालिक ने निकाला, कंपनी को लौटाना है") : w("Put in by the owner", "मालिक ने जो पैसा डाला"), p: Math.abs(r.p), acc: a.key }); continue; }
    put(out, a.g === "reserves" ? "reserves" : "capital", { id: a.key, name: { en: r.en, hi: r.hi }, p: r.p, acc: a.key, sub: r.sub?.map((s) => ({ k: s.k ?? s.en, name: { en: s.en, hi: s.hi }, p: s.p })) });
  }
  const gst: K[] = []; let net = 0;
  for (const a of b.accs.values()) {
    if (isPl(a.g) || a.g === "capital" || a.g === "reserves") continue;
    const people = bal.get(a.key); if (!people) continue;
    if (sideOf(a.key)) {
      let has = 0, small = 0, owes = 0; for (const [party, v] of people) if (v > 0) has += v; else if (a.key === "suppliers" && x.small?.(party)) small -= v; else owes -= v;
      const [plus, minus] = TWO[a.key] ?? [a, a];
      put(out, placeOf(x, a, true), { id: `${a.key}+`, name: plus, p: has, acc: a.key }); put(out, placeOf(x, a, false), { id: `${a.key}-`, name: minus, p: owes, acc: a.key }); put(out, "msme", { id: `${a.key}*`, name: w("Micro and small suppliers", "Micro और small सप्लायर"), p: small, acc: a.key });
      continue;
    }
    const v = balOf(bal, a.key); if (!v) continue;
    if (a.g === "gst") { net += v; gst.push({ id: a.key, name: a, p: v, acc: a.key }); continue; }
    if (a.g === "cash" || a.g === "stock" || a.g === "fixed") { put(out, rights.has(a.key) && !chosen(x, a, "has") ? "intangible" : placeOf(x, a, true), { id: a.key, name: a, p: v, acc: a.key }); continue; }
    const loan = loans.get(a.key);
    if (loan && v < 0 && !chosen(x, a, "owes")) {
      // What must be paid back within a year of the day stands apart from the rest. A loan with no instalments counts as asked for any day.
      const soon = loan.emi > 0 && !loan.until ? Math.min(-v, add(emisOf(loan, -v, addDays(day, 1), addMonthsTo(day, 12)).map((e) => e.principal))) : loan.term === "long" ? 0 : -v;
      put(out, "lt_loans", { id: a.key, name: a, p: -v - soon, acc: a.key }); put(out, "st_loans", { id: `${a.key}:soon`, name: loan.emi > 0 && !loan.until ? w(`${a.en}: due within a year`, `${a.hi}: एक साल के अंदर`) : a, p: soon, acc: a.key }); continue;
    }
    put(out, placeOf(x, a, v > 0), { id: a.key, name: a.g === "bank" && v < 0 ? w(`${a.en} (overdrawn)`, `${a.hi} (bank का उधार)`) : a, p: Math.abs(v), acc: a.key });
  }
  if (net) put(out, net > 0 ? "st_adv" : "ocl", { id: "gst", name: net > 0 ? w("GST credit left", "बचा हुआ GST credit") : w("GST to pay", "देना है GST"), p: Math.abs(net), sub: gst.map((g) => ({ k: g.id, name: g.name, p: net > 0 ? g.p : -g.p })) });
  // To the paisa both sides are the same. Should they ever not be, it is said on a line of its own; the rounding below spreads nothing but its own cuttings.
  const gap = add([...out].map(([p, ks]) => (PLACES[p].side === "has" ? 1 : -1) * sumK(ks)));
  if (gap) put(out, gap > 0 ? "ocl" : "c_other", { id: GAP, name: w("Difference: the two sides do not agree", "फ़र्क़: दोनों तरफ़ बराबर नहीं हैं"), p: Math.abs(gap) });
  return out;
}
function profitCol(x: FinalIn, pl: ProfitLoss): Col {
  const out: Col = new Map(), { b } = x;
  /** `sign`: 1 = the rows are income, -1 = they are costs */
  const each = (rows: Row[], sign: 1 | -1) => { for (const r of rows) {
    const a = r.acc ? accOf(b, r.acc) : null, loss = a?.key === "asset_gain" && r.p < 0;
    let at: Place = loss ? "other" : a ? OWN_PL[a.key] ?? HOME_PL[a.g] ?? "other" : "purchases"; if (at === "partners" && !isFirm(b.setup.entity)) at = "other";
    if (a) at = chosen(x, a, PLACES[at].side) ?? at;
    put(out, at, { id: a?.key ?? "hand", name: loss ? w("Loss on things sold", "बेची गई चीज़ पर नुक़सान") : { en: r.en, hi: r.hi }, p: (PLACES[at].side === "in" ? sign : -sign) * r.p, ...(a ? { acc: a.key } : {}) });
  } };
  each(pl.sales, 1); each(pl.income, 1); each(pl.purchases, -1); each(pl.direct, -1); for (const c of pl.costs) each(c.rows, -1);
  if (pl.open || pl.close) put(out, "change", { id: "change", name: w("Goods at the start less goods at the end", "शुरू का माल − आख़िर का माल"), p: pl.open - pl.close, sub: [{ k: "open", name: w("Goods at the start, at cost", "शुरू का माल, लागत पर"), p: pl.open }, { k: "close", name: w("Less: goods at the end, at cost", "घटाएँ: आख़िर का माल, लागत पर"), p: -pl.close }] });
  if (pl.tax) put(out, "tax", { id: "income_tax", name: accOf(b, "income_tax"), p: pl.tax, acc: "income_tax" });
  return out;
}

/* ---------------- a column rounded ---------------- */

const roundSub = (k: K, total: number, q: number): Sub[] | undefined => { const ps = roundParts(total, (k.sub ?? []).map((s) => s.p), q); return k.sub?.map((s, i) => ({ ...s, p: ps[i] })); };
function roundLines(c: [Place, K[]][], total: number, q: number, sign: (p: Place) => 1 | -1): [Place, K[]][] {
  const ls = roundParts(total, c.map(([p, ks]) => sign(p) * sumK(ks)), q);
  return c.map(([p, ks], i) => { const ps = roundParts(sign(p) * ls[i] || 0, ks.map((k) => k.p), q); return [p, ks.map((k, j) => ({ ...k, p: ps[j], sub: roundSub(k, ps[j], q) }))]; });
}
/** Both sides come to the same rounded total. In the capital the year's profit is the one of the profit and loss, and the start is what last
 *  year's column (`back`) ends with; what that leaves over goes to the other lines. */
function roundSheet(c: Col, profit: number, q: number, back: Col | null): Col {
  const side = (s: Side) => [...c].filter(([p]) => PLACES[p].side === s), own = (p: Place) => p === "capital" || p === "reserves", ends = new Map([...(back ?? [])].flatMap(([, ks]) => ks.map((k): [string, number] => [k.id, k.p])));
  const gains = [...c].flatMap(([, ks]) => ks.flatMap((k) => (k.sub ?? []).filter((s) => s.k === "gain").map((s) => ({ id: k.id, p: s.p })))), ps = roundParts(near(profit, q), gains.map((g) => g.p), q), of = new Map(gains.map((g, i) => [g.id, ps[i]]));
  const start = (k: K, p: number) => { const e = ends.get(k.id); return e !== undefined && Math.abs(e - p) < 2 * q ? e : near(p, q); };
  const mine = side("owes").filter(([p]) => own(p)).map(([p, ks]): [Place, K[]] => [p, ks.map((k) => { const sub = k.sub?.map((s) => ({ ...s, p: s.k === "gain" ? of.get(k.id) ?? 0 : s.k === "start" ? start(k, s.p) : near(s.p, q) })); return { ...k, p: sub ? add(sub.map((s) => s.p)) : near(k.p, q), sub }; })]);
  const rest = side("owes").filter(([p]) => !own(p)), held = add(mine.map(([, ks]) => sumK(ks))), total = rest.length ? near(add(side("has").map(([, ks]) => sumK(ks))), q) : held;
  return new Map([...mine, ...roundLines(rest, total - held, q, () => 1), ...roundLines(side("has"), total, q, () => 1)]);
}
const roundProfit = (c: Col, after: number, q: number): Col => new Map(roundLines([...c], near(after, q), q, (p) => (PLACES[p].side === "in" ? 1 : -1)));

/* ---------------- two columns as one ---------------- */

export type FSub = { k: string; name: Say; now: number | null; was: number | null };
export type FKid = { id: string; name: Say; now: number | null; was: number | null; /** opens the account */ acc?: string; sub?: FSub[] };
type Line = { now: number; was: number | null; kids: FKid[] };
type Lines = Map<Place, Line>;
function merge(now: Col, was: Col | null, typed?: Partial<Record<Place, number>> | null): Lines {
  const out: Lines = new Map(), last = (n: number) => (was ? n : null);
  for (const p of Object.keys(PLACES) as Place[]) {
    const a = now.get(p) ?? [], b = was?.get(p) ?? [], said = typed?.[p]; if (!a.length && !b.length && !said) continue;
    const ids = [...new Set([...a, ...b].map((k) => k.id))];
    const kids = ids.map((id): FKid => {
      const x = a.find((k) => k.id === id), y = b.find((k) => k.id === id), one = (x ?? y) as K, ks = [...new Set([...(x?.sub ?? []), ...(y?.sub ?? [])].map((s) => s.k))];
      const sub = ks.map((k): FSub => { const s = x?.sub?.find((v) => v.k === k), t = y?.sub?.find((v) => v.k === k); return { k, name: ((s?.p ? s : t) ?? s ?? (t as Sub)).name, now: s?.p ?? (x?.sub ? 0 : null), was: y?.sub ? t?.p ?? 0 : null }; }).filter((s) => s.now || s.was || s.k === "start").map((s) => ({ ...s, name: { en: s.name.en, hi: s.name.hi } }));
      return { id, name: { en: one.name.en, hi: one.name.hi }, now: x?.p ?? 0, was: typed ? null : last(y?.p ?? 0), ...(one.acc ? { acc: one.acc } : {}), ...(sub.length ? { sub } : {}) };
    });
    out.set(p, { now: sumK(a), was: typed ? said ?? 0 : last(sumK(b)), kids });
  }
  return out;
}

/* ---------------- the rows ---------------- */

export type FRow = {
  id: string; s: "big" | "part" | "head" | "line" | "sum" | "total"; ref: string; name: Say; now: number | null; was: number | null; /** how far in it stands */ in: 0 | 1 | 2;
  /** number of its note */ note?: number; at?: Place; kids?: FKid[]; /** earnings per share: rupees and paise, never in hundreds or lakhs */ raw?: true;
};
/** The words the layout has for a line, by the kind of business. */
function nameOf(p: Place, e: Entity): Say {
  if (p === "capital") return e === "company" ? w("Share capital", "Share capital") : isOwn(e) ? w("Owner's Capital Account", "मालिक की पूँजी") : w("Partners' Capital Account", "Partners की पूँजी");
  if (p === "cash" && e === "company") return w("Cash and cash equivalents", "नक़द और bank");
  const co = e === "company";
  if (p === "msme") return co ? w("total outstanding dues of micro enterprises and small enterprises", "micro और small सप्लायर को") : w("total outstanding dues of micro, small and medium enterprises", "micro, small और medium सप्लायर को");
  if (p === "payables") return co ? w("total outstanding dues of creditors other than micro enterprises and small enterprises", "बाक़ी सप्लायर को") : w("total outstanding dues of creditors other than micro, small and medium enterprises", "बाक़ी सप्लायर को");
  return PLACES[p];
}
type Many = { name: Say; of: Place[]; mark: string[] };
type Part = { name: Say; lines: (Place | Many)[] };
const PAY: Many = { name: w("Trade payables", "सप्लायर को देना"), of: ["msme", "payables"], mark: ["(A)", "(B)"] };
const PPE: Many = { name: w("Property, Plant and Equipment and Intangible assets", "मशीन, furniture, गाड़ी, building, software"), of: ["ppe", "intangible", "cwip", "iaud"], mark: ["(i)", "(ii)", "(iii)", "(iv)"] };
const NCL: Part = { name: w("Non-current liabilities", "एक साल के बाद चुकाना है"), lines: ["lt_loans", "dtl", "lt_other", "lt_prov"] }, CL: Part = { name: w("Current liabilities", "एक साल के अंदर चुकाना है"), lines: ["st_loans", PAY, "ocl", "st_prov"] };
const HAS: Part[] = [{ name: w("Non-current assets", "लंबे समय की चीज़ें"), lines: [PPE, "nc_invest", "dta", "lt_adv", "nc_other"] }, { name: w("Current assets", "एक साल के अंदर की चीज़ें और पैसा"), lines: ["c_invest", "stock", "debtors", "cash", "st_adv", "c_other"] }];
const owesOf = (e: Entity): Part[] => (e === "company"
  ? [{ name: w("Shareholders' funds", "Shareholders का पैसा"), lines: ["capital", "reserves", "warrants"] }, { name: PLACES.application, lines: ["application"] }, NCL, CL]
  : [{ name: isOwn(e) ? w("Owner's Funds", "मालिक का पैसा") : w("Partners' Funds", "Partners का पैसा"), lines: ["capital", "reserves"] }, NCL, CL]);
const bigOf = (e: Entity): Say => (e === "company" ? w("EQUITY AND LIABILITIES", "पैसा कहाँ से आया") : isOwn(e) ? w("OWNER'S FUNDS AND LIABILITIES", "पैसा कहाँ से आया") : w("PARTNERS' FUNDS AND LIABILITIES", "पैसा कहाँ से आया"));
const abc = (i: number) => `(${String.fromCharCode(97 + i)})`;

/** `all`: nil lines too, as a company's layout wants. */
function sheetRows(e: Entity, L: Lines, all: boolean, was: boolean): FRow[] {
  const rows: FRow[] = [], sum = (ps: Place[]) => ({ now: add(ps.map((p) => L.get(p)?.now ?? 0)), was: was ? add(ps.map((p) => L.get(p)?.was ?? 0)) : null }), there = (p: Place) => all || L.has(p);
  const one = (p: Place, ref: string, deep: 1 | 2, name: Say) => rows.push({ id: p, s: "line", ref, name: { en: name.en, hi: name.hi }, ...sum([p]), in: deep, at: p, ...(L.get(p)?.kids.length ? { kids: L.get(p)?.kids } : {}) });
  const block = (no: string, title: Say, parts: Part[]) => {
    rows.push({ id: no, s: "big", ref: no, name: title, now: null, was: null, in: 0 }); let n = 0; const every: Place[] = [];
    for (const part of parts) {
      const ps = part.lines.flatMap((l) => (typeof l === "string" ? [l] : l.of)); every.push(...ps); if (!ps.some(there)) continue; n += 1;
      if (ps.length === 1) { one(ps[0], `(${n})`, 1, part.name); continue; }
      rows.push({ id: `${no}.${n}`, s: "part", ref: `(${n})`, name: part.name, ...sum(ps), in: 0 }); let i = 0;
      for (const l of part.lines) {
        if (typeof l === "string") { if (there(l)) one(l, abc(i++), 1, nameOf(l, e)); continue; }
        const some = l.of.filter(there); if (!some.length) continue; const ref = abc(i++);
        // Only one of them is there: it stands on the heading's own line.
        if (some.length === 1 && (some[0] === "ppe" || some[0] === "payables")) { one(some[0], ref, 1, some[0] === "ppe" ? PLACES.ppe : l.name); continue; }
        rows.push({ id: `${no}.${n}.${i}`, s: "head", ref, name: l.name, ...sum(l.of), in: 1 }); some.forEach((p) => one(p, l.mark[all ? l.of.indexOf(p) : some.indexOf(p)], 2, nameOf(p, e)));
      }
    }
    rows.push({ id: `${no}.total`, s: "total", ref: "", name: w("TOTAL", "कुल"), ...sum(every), in: 0 });
  };
  block("I", bigOf(e), owesOf(e)); block("II", w("ASSETS", "पैसा कहाँ लगा है"), HAS); return rows;
}

const COSTS: Place[] = ["materials", "purchases", "change", "staff", "finance", "wear", "other"], ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI"];
/** What is still to be taken off, in the words of a subtotal. */
const STILL: Partial<Record<Place, Say>> = { exceptional: w("exceptional items", "ख़ास ख़र्चों"), extraordinary: w("extraordinary items", "असाधारण ख़र्चों"), partners: w("partners' remuneration", "partners की तनख़्वाह"), tax: w("tax", "tax") };
const listOf = (xs: string[], and: string) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${and} ${xs[xs.length - 1]}`);
function profitRows(e: Entity, L: Lines, all: boolean, was: boolean, eps: { now: number | null; was: number | null }): FRow[] {
  type V = { now: number; was: number | null };
  const rows: FRow[] = []; let r = 0; const of = (ps: Place[]): V => ({ now: add(ps.map((p) => L.get(p)?.now ?? 0)), was: was ? add(ps.map((p) => L.get(p)?.was ?? 0)) : null }), less = (a: V, b: V): V => ({ now: a.now - b.now, was: a.was === null ? null : a.was - (b.was ?? 0) }), there = (p: Place) => all || L.has(p), nil: V = { now: 0, was: was ? 0 : null };
  const line = (p: Place, ref: string, deep: 0 | 1, name: Say = nameOf(p, e)) => rows.push({ id: p, s: "line", ref, name: { en: name.en, hi: name.hi }, ...of([p]), in: deep, at: p, ...(L.get(p)?.kids.length ? { kids: L.get(p)?.kids } : {}) });
  const row = (s: FRow["s"], ref: string, en: string, hi: string, v: V | null, deep: 0 | 1 = 0) => rows.push({ id: `${s}${rows.length}`, s, ref, name: { en, hi }, now: v?.now ?? null, was: v?.was ?? null, in: deep }), next = () => ROMAN[r++];
  const income = of(["revenue", "other_income"]), costs = of(COSTS); let run = less(income, costs);
  line("revenue", next(), 0); if (there("other_income")) line("other_income", next(), 0);
  const inc = next(); row("sum", inc, `Total Income${inc === "III" ? " (I + II)" : ""}`, "कुल कमाई", income); const exp = next(); row("big", exp, "Expenses", "ख़र्चे", null); for (const p of COSTS) if (there(p)) line(p, "", 1); row("sum", "", "Total expenses", "कुल ख़र्चे", costs, 1);
  let before = next(), title = `(${inc} − ${exp})`;
  if (all) {
    // Schedule III, Part II, line by line. The printed text has "VII − VIII" at XI; the sum that is meant is IX − X.
    const step = (en: string, hi: string) => row("sum", before, `${en} ${title}`, hi, run), take = (p: Place) => { const ref = next(); line(p, ref, 0); run = less(run, of([p])); title = `(${before} − ${ref})`; before = next(); };
    step("Profit before exceptional and extraordinary items and tax", "मुनाफ़ा, ख़ास और असाधारण ख़र्चों और tax से पहले"); take("exceptional"); step("Profit before extraordinary items and tax", "मुनाफ़ा, असाधारण ख़र्चों और tax से पहले"); take("extraordinary"); step("Profit before tax", "Tax से पहले मुनाफ़ा");
    const t = next(); row("big", t, "Tax expense", "Income tax", null); line("tax", "(1)", 1); line("deferred", "(2)", 1); run = less(run, of(["tax", "deferred"])); const go = next(); row("sum", go, `Profit (Loss) for the period from continuing operations (${before} − ${t})`, "चलते काम का मुनाफ़ा", run);
    const d1 = next(), d2 = next(), d3 = next(), end = next(), share = next(); row("line", d1, "Profit/(loss) from discontinuing operations", "बंद किए काम का मुनाफ़ा या नुक़सान", nil); row("line", d2, "Tax expense of discontinuing operations", "बंद किए काम का tax", nil); row("sum", d3, `Profit/(loss) from discontinuing operations (after tax) (${d1} − ${d2})`, "बंद किए काम का मुनाफ़ा, tax के बाद", nil);
    row("total", end, `Profit (Loss) for the period (${go} + ${d3})`, "इस साल का मुनाफ़ा (या नुक़सान)", run); row("big", share, "Earnings per equity share (in ₹)", "हर share पर कमाई (₹ में)", null);
    for (const [ref, en] of [["(1)", "Basic"], ["(2)", "Diluted"]]) rows.push({ id: `eps${ref}`, s: "line", ref, name: { en, hi: en }, now: eps.now, was: was ? eps.was : null, in: 1, raw: true });
    return rows;
  }
  const steps = (["exceptional", "extraordinary", "partners", "tax"] as Place[]).filter((p) => L.has(p) || (p === "tax" && L.has("deferred")));
  steps.forEach((p, i) => {
    const rest = steps.slice(i).map((s) => STILL[s] as Say); row("sum", before, `Profit/(loss) before ${listOf(rest.map((s) => s.en), "and")} ${title}`, `मुनाफ़ा, ${listOf(rest.map((s) => s.hi), "और")} से पहले`, run);
    const ps: Place[] = p === "tax" ? ["tax", "deferred"] : [p], ref = next(); if (p === "tax" && L.has("tax") && L.has("deferred")) { row("big", ref, "Tax expense", "Income tax", null); line("tax", "(1)", 1); line("deferred", "(2)", 1); } else line(p === "tax" && !L.has("tax") ? "deferred" : p, ref, 0);
    run = less(run, of(ps)); title = `(${before} − ${ref})`; before = next();
  });
  row("total", before, `Profit/(Loss) for the year ${title}`, "इस साल का मुनाफ़ा (या नुक़सान)", run); return rows;
}

/* ---------------- last year's profit and loss, typed ---------------- */

/** For the year before the books in the app: from the statement the CA made then. Goods at both ends make the change of the stock. */
export const LAST_LINES = [
  { k: "revenue", ...w("Sales and service, without GST", "बिक्री और service, GST के बिना") }, { k: "other_income", ...w("Other income", "दूसरी कमाई") }, { k: "open", ...w("Goods at the start of that year", "उस साल के शुरू का माल") }, { k: "purchases", ...w("Purchases", "ख़रीद") }, { k: "close", ...w("Goods at the end of that year", "उस साल के आख़िर का माल") },
  { k: "staff", ...w("Salaries and staff", "Salary और staff") }, { k: "finance", ...w("Interest and bank charges", "ब्याज और bank charge") }, { k: "wear", ...w("Depreciation", "घिसावट (depreciation)") }, { k: "other", ...w("All other expenses", "बाक़ी सारे ख़र्चे") }, { k: "partners", ...w("Partners' remuneration", "Partners की तनख़्वाह") }, { k: "tax", ...w("Income tax", "Income tax") },
] as const;
export type LastTyped = Partial<Record<(typeof LAST_LINES)[number]["k"], number>>;
export function cleanLast(v: unknown): LastTyped {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, out: LastTyped = {};
  for (const { k } of LAST_LINES) { const p = Math.round(Number(x[k])); if (Number.isFinite(p) && p > 0 && p <= 1e13) out[k] = p; } return out;
}
const lastOf = ({ open = 0, close = 0, ...t }: LastTyped): Partial<Record<Place, number>> => ({ ...t, change: open - close });

/* ---------------- a year ---------------- */

export type Final = {
  year: number; from: string; to: string; entity: Entity;
  /** the column of last year: its days, and where its figures come from. "typed" = by the owner or the CA, for the year before the books */
  was: { from: string; to: string; bs: boolean; pl: "books" | "typed" | "none"; /** the books began inside it */ part: boolean };
  bs: FRow[]; pl: FRow[]; /** what keeps the figures from being final */ open: Say[];
  /** how the gross profit is made, exact to the paisa */ gross: { sales: number; open: number; bought: number; direct: number; close: number; gross: number };
};
/** The year `y` up to the evening of `to`, last year beside it. `q`: the smallest amount shown, in paise (1 = exact). */
export function finalAccounts(x: FinalIn, y: number, to: string, q = 1): Final {
  const { b } = x, e = b.setup.entity, begin = b.setup.begin, from = fyStart(y) < begin ? begin : fyStart(y), first = y <= fyOf(begin), pl = profitLoss(b, from, to), bal = standingOn(b, to);
  const wasTo = addDays(from, -1), wasFrom = first ? fyStart(y - 1) : fyRangeOf(b, wasTo).from, plWas = first ? null : profitLoss(b, wasFrom, wasTo), balWas = first ? balancesOn(b, begin) : standingOn(b, wasTo);
  const back = roundSheet(sheetCol(x, balWas, wasTo, plWas ? capitalRows(b, wasTo, plWas.after) : openCapital(b, balWas)), plWas?.after ?? 0, q, null), bs = back.size > 0;
  const now = roundSheet(sheetCol(x, bal, to, capitalRows(b, to, pl.after)), pl.after, q, back), typed = first && x.last && Object.values(x.last).some(Boolean) ? lastOf(x.last) : null;
  const sheet = merge(now, bs ? back : null), profit = merge(roundProfit(profitCol(x, pl), pl.after, q), plWas ? roundProfit(profitCol(x, plWas), plWas.after, q) : null, typed);
  // Profit for one share: from the profit to the paisa, not from the rounded one.
  const per = (p: number, a: string, z: string) => { const n = x.shares?.(a, z, to); return n ? Math.round(p / n) || 0 : null; }, lastAfter = typed ? add([...profit].map(([p, l]) => (PLACES[p].side === "in" ? 1 : -1) * (l.was ?? 0))) : null, eps = { now: per(pl.after, from, to), was: plWas ? per(plWas.after, wasFrom, wasTo) : lastAfter !== null ? per(lastAfter, wasFrom, wasTo) : null };
  const all = e === "company", out: Final = {
    year: y, from, to, entity: e, was: { from: wasFrom, to: wasTo, bs, pl: plWas ? "books" : typed ? "typed" : "none", part: !first && wasFrom > fyStart(y - 1) },
    bs: sheetRows(e, sheet, all, bs), pl: profitRows(e, profit, all, !!plWas || !!typed, eps), open: openPoints(x, bal, y, to, pl.after, sumK([...now.values()].flat().filter((k) => k.id === GAP))),
    gross: { sales: add(pl.sales.map((r) => r.p)), open: pl.open, bought: add(pl.purchases.map((r) => r.p)), direct: add(pl.direct.map((r) => r.p)), close: pl.close, gross: pl.gross },
  };
  // Note 1 says how the books are kept; the lines have theirs from 2 on, first the balance sheet.
  let n = 2; for (const r of [...out.bs, ...out.pl]) if (r.kids?.length) r.note = n++;
  return out;
}
/** The capital of the first morning, before the books: only what was typed. What one owner took out is part of their capital. */
function openCapital(b: Books, bal: Bal): Row[] {
  const own = isOwn(b.setup.entity);
  return [...b.accs.values()].filter((a) => (a.g === "capital" || a.g === "reserves") && !(own && a.key === "drawings")).map((a) => ({ en: a.en, hi: a.hi, p: -balOf(bal, a.key) - (own && a.key === "capital" ? balOf(bal, "drawings") : 0), acc: a.key })).filter((r) => r.p);
}
function openPoints(x: FinalIn, bal: Bal, y: number, to: string, profit: number, gap: number): Say[] {
  const { b } = x, out: Say[] = [], sus = balOf(bal, "suspense"), diff = balOf(bal, "open_diff"), rs = (p: number) => `₹${Math.round(Math.abs(p) / 100).toLocaleString("en-IN")}`;
  if (to < fyEnd(y)) out.push(w(`The year runs until 31 March ${y + 1}: these figures are up to today. Depreciation of the year and the count of goods come on that day.`, `साल 31 मार्च ${y + 1} तक है: ये आँकड़े आज तक के हैं। साल की घिसावट और माल की गिनती उसी दिन आएगी।`));
  if (gap) out.push(w(`The two sides differ by ${rs(gap)}. That is a fault in the app, not in your papers: tell us before you use this balance sheet.`, `दोनों तरफ़ में ${rs(gap)} का फ़र्क़ है। यह app की गड़बड़ है, आपके काग़ज़ों की नहीं: इस balance sheet को काम में लेने से पहले हमें बताएँ।`));
  if (sus) out.push(w(`${rs(sus)} is not sorted yet (account “To be sorted”).`, `${rs(sus)} अभी तय नहीं है (खाता “अभी तय नहीं”)।`));
  if (diff) out.push(w(`The opening balances differ by ${rs(diff)}.`, `शुरुआती balance में ${rs(diff)} का फ़र्क़ है।`));
  const swap = balOf(bal, "exchange"), put = x.goods?.(fyStart(y) < b.setup.begin ? b.setup.begin : fyStart(y), to);
  if (swap) out.push(w(`${rs(swap)} stands open on “Old goods taken in exchange”: the bill and the purchase of an old phone do not agree.`, `“Exchange में लिया पुराना माल” में ${rs(swap)} खुला है: पुराने फ़ोन का बिल और उसकी ख़रीद आपस में नहीं मिलते।`));
  if (put?.p) { const d = put.day.split("-").reverse().join("."); out.push(w(`Today's list of goods says ${rs(put.p)} ${put.p < 0 ? "less" : "more"} for ${d} than the books keep: a count or a cost was put right since, or an item was added. That ${put.p < 0 ? "loss" : "gain"} stands in the profit after that day.`, `आज की माल की list ${d} के लिए हिसाब में रखी क़ीमत से ${rs(put.p)} ${put.p < 0 ? "कम" : "ज़्यादा"} बताती है: उसके बाद गिनती या लागत ठीक की गई, या नया item जुड़ा। यह ${put.p < 0 ? "नुक़सान" : "फ़ायदा"} उस दिन के बाद के मुनाफ़े में है।`)); }
  if (x.loose && fyStart(y) <= b.setup.begin && b.setup.begin <= fyEnd(y)) { const d = b.setup.begin.split("-").reverse().join("."); out.push(w(`The goods of the first day (${d}, ${rs(x.loose)}) are worked back from today's list, so what is found missing at a count is no loss yet. Write their value from last year's balance sheet under Settings.`, `पहले दिन (${d}) का माल, ${rs(x.loose)}, आज की list से पीछे गिनकर निकाला गया है, इसलिए गिनती में कम निकला माल अभी घाटे में नहीं दिखता। पिछले साल की balance sheet से इसकी क़ीमत Settings में लिखें।`)); }
  const cash = balOf(bal, "cash"), took = balOf(bal, "drawings");
  if (cash < 0) out.push(w(`Cash stands ${rs(cash)} below zero: something that came in is not written.`, `नक़द शून्य से ${rs(cash)} नीचे है: आया हुआ कुछ पैसा लिखा नहीं है।`));
  if (took > 0 && !isOwn(b.setup.entity)) out.push(b.setup.entity === "company" ? w(`${rs(took)} was taken out by the owner. In a company that is money to be given back: ask your CA.`, `मालिक ने ${rs(took)} निकाले हैं। कंपनी में यह पैसा लौटाना होता है: अपने CA से पूछें।`) : w(`${rs(took)} was taken out, but not written which partner took it.`, `${rs(took)} निकाले गए, पर किस partner ने, यह नहीं लिखा है।`));
  const atTax = b.setup.entity === "company" ? x.accounts.filter((a) => a.kind === "asset" && (a.data as unknown as AssetData).way === "it" && balOf(bal, `asset:${a.id}`) > 0) : [];
  if (atTax.length) { const few = atTax.slice(0, 3).map((a) => a.name).join(", "), more = atTax.length - 3; out.push(w(`${few}${more > 0 ? ` and ${more} more` : ""} lose value at the income-tax rates. A company's own accounts go by the years of use (Companies Act, Schedule II): change it under Settings, the income tax keeps its rates by itself.`, `${few}${more > 0 ? ` और ${more} और` : ""} की क़ीमत income tax की दर से घट रही है। कंपनी के अपने हिसाब में चीज़ की उम्र से घटती है (Companies Act, Schedule II): Settings में बदलें, income tax अपनी दर ख़ुद रखता है।`)); }
  if (isFirm(b.setup.entity) && profit && !b.partners.some((p) => p.share > 0)) out.push(w("The partners and their shares are not written in Settings, so the profit stands undivided.", "Settings में partners और उनका हिस्सा नहीं लिखा है, इसलिए मुनाफ़ा बँटा नहीं है।"));
  return out;
}
