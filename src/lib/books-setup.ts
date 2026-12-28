// The books (lib/books.ts): what a person types — how the books begin, the balances of that day, accounts, entries by hand — cleaned and
// checked before it is kept. Pure; every refusal in both languages. Tested in books-setup.test.mjs.
import { ENTITIES, FIXED, GROUPS, isMoneyAcc, isOwn, nameKey, OWN_ACCS, sideOf, type Acc, type BookAccount, type Entity, type GroupKey, type Say, type VoucherKind, type VoucherLine } from "@/lib/books-accounts";
import type { BookSetup, OpenLine, Past } from "@/lib/books";
import { cleanAsset, cleanLoan, fyEnd, fyName, fyOf, fyStart, isDay } from "@/lib/books-assets";
import { cleanCo, type CoPrefs } from "@/lib/books-co";
import { FILE_STATES } from "@/lib/books-law";
import { inr } from "@/lib/jewellery";

const txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const paise = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) && Math.abs(n) <= 1e13 ? n : 0; };
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
export const okPan = (v: string) => /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v);
export const cleanPan = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
export const okTan = (v: string) => /^[A-Z]{4}[0-9]{5}[A-Z]$/.test(v);

/** For the TDS statements: who signs for the business, and its address in the pieces the form wants. */
export type TdsPrefs = { person: string; role: string; ppan: string; flat: string; road: string; area: string; district: string; /** the state's GST number */ state: string; pin: string; email: string; phone: string; /** a profession, not a business: the smaller turnover limit */ prof: boolean; /** accounts whose expenses never have TDS, by the owner's word */ no: string[] };
/** Kept in ms_books.setup. */
export type BookPrefs = Pick<BookSetup, "modes" | "main" | "unknown"> & { tds?: TdsPrefs; /** a company's own details */ co?: CoPrefs; /** the same for locked months (keepPast) */ past?: Past[]; /** name on the statements, when it is not the shop's */ legal: string; pan: string; tan: string; /** accounts put on another line of the balance sheet or the profit and loss (lib/books-final.ts checks them) */ place: Record<string, string> };
const WAYS = ["upi", "card", "bank", "cheque"] as const;
const cleanWays = (v: unknown): Omit<Past, "to"> => {
  const x = obj(v), m = obj(x.modes), id = (k: unknown) => (typeof k === "string" && /^[A-Za-z0-9-]{1,40}$/.test(k) ? k : ""), modes: Past["modes"] = {};
  for (const k of WAYS) if (id(m[k])) modes[k] = id(m[k]);
  return { modes, main: id(x.main), unknown: x.unknown === "bank" ? "bank" : "cash" };
};
/** Where bank money goes may change from one day to the next, a locked month may not: what held up to the lock is kept beside the new. */
export function keepPast(old: BookPrefs, next: BookPrefs, lockedTo: string): Past[] {
  if (!lockedTo) return [];
  const same = (a: Omit<Past, "to">, b: Omit<Past, "to">) => a.main === b.main && a.unknown === b.unknown && WAYS.every((k) => (a.modes[k] ?? "") === (b.modes[k] ?? "")), had = old.past ?? [], at = had.find((p) => p.to >= lockedTo) ?? old;
  const out = [...had.filter((p) => p.to < lockedTo), { to: lockedTo, modes: at.modes, main: at.main, unknown: at.unknown }]; while (out.length && same(out[out.length - 1], next)) out.pop(); return out;
}
export const NO_TDS: TdsPrefs = { person: "", role: "", ppan: "", flat: "", road: "", area: "", district: "", state: "", pin: "", email: "", phone: "", prof: false, no: [] };
export function cleanTds(v: unknown): TdsPrefs {
  const x = obj(v), pan = cleanPan(x.ppan), digits = (k: unknown, n: number) => { const d = String(k ?? "").replace(/\D/g, "").slice(-n); return d.length === n ? d : ""; };
  return { person: txt(x.person, 75), role: txt(x.role, 20), ppan: okPan(pan) ? pan : "", flat: txt(x.flat, 25), road: txt(x.road, 25), area: txt(x.area, 25), district: txt(x.district, 25), state: FILE_STATES.some((s) => s.gst === x.state) ? String(x.state) : "", pin: digits(x.pin, 6), email: txt(x.email, 75), phone: digits(x.phone, 10), prof: x.prof === true, no: [...new Set((Array.isArray(x.no) ? x.no : []).filter((k): k is string => typeof k === "string" && /^[a-z_]{2,20}$/.test(k)))].slice(0, 40) };
}
export function cleanPrefs(v: unknown): BookPrefs {
  const x = obj(v), past = (Array.isArray(x.past) ? x.past : []).slice(0, 60).flatMap((p) => { const to = obj(p).to; return isDay(to) ? [{ to, ...cleanWays(p) }] : []; }).sort((a, b) => (a.to < b.to ? -1 : 1));
  const pan = cleanPan(x.pan), tan = cleanPan(x.tan), place = Object.fromEntries(Object.entries(obj(x.place)).filter((e): e is [string, string] => /^[a-z_]{2,20}(:[A-Za-z0-9-]{1,40})?$/.test(e[0]) && typeof e[1] === "string" && /^[a-z_]{2,20}$/.test(e[1])).slice(0, 300));
  return { ...cleanWays(x), ...(past.length ? { past } : {}), ...(x.tds ? { tds: cleanTds(x.tds) } : {}), ...(x.co ? { co: cleanCo(x.co) } : {}), legal: txt(x.legal, 120), pan: okPan(pan) ? pan : "", tan: okTan(tan) ? tan : "", place };
}
export const cleanEntity = (v: unknown): Entity => ENTITIES.find((e) => e.key === v)?.key ?? "prop";
/** The books begin on a 1 April, or later in the year for a new business; at most five years back, never after today. */
export function cleanBegin(v: unknown, today: string): string | null {
  return isDay(v) && v <= today && fyOf(v) >= fyOf(today) - 5 ? v : null;
}

/* ---------------- accounts a person may pick ---------------- */

/** Every account but the engine's own, in the order of the groups. */
export const pickable = (accs: Iterable<Acc>, entity?: Entity): Acc[] => { const g = Object.keys(GROUPS), all = [...accs], not = entity ? strange(entity, all) : []; return all.filter((a) => !OWN_ACCS.includes(a.key) && !a.off && !not.includes(a.key)).sort((a, b) => g.indexOf(a.g) - g.indexOf(b.g)); };
/** Accounts a business of this kind does not have: a proprietor no share capital, a company no drawings, a firm whose partners are written down no "owner". */
const strange = (e: Entity, all: Acc[]): string[] => (e === "company" ? ["capital", "drawings", "partner_salary", "partner_interest"] : isOwn(e) ? ["share_capital", "premium", "reserves", "partner_salary", "partner_interest"] : ["share_capital", "premium", ...(all.some((a) => a.key.startsWith("partner:")) ? ["capital", "drawings"] : [])]);
/** What money came in for / went out for, in the order people need it. The first few are what a shop meets every month. */
export const MONEY_IN = ["capital", "share_capital", "loan_other", "customers", "other_income", "interest_in", "discount_in", "deposits", "staff_adv", "lent", "tds_rec", "suppliers", "online", "emi"];
export const MONEY_OUT = ["drawings", "suppliers", "staff_adv", "salary_pay", "deposits", "lent", "invest", "loan_other", "gst_paid", "tds_pay", "pf_pay", "advance_tax", "tax_prov", "audit_pay", "exp_pay", "customers", "prepaid"];
/** An expense has its own list in the app (Expenses): money spent on one of these is written there, once. */
export const isSpend = (accs: Map<string, Acc>, key: string) => { const g = accs.get(key)?.g; return !!g && !OWN_ACCS.includes(key) && !["sales_ret", "purchases", "purchases_ret", "gst_blocked", "gst_nogstin", "wear", "round_off", "income_tax", "bad_debts"].includes(key) && GROUPS[g].side === "expense"; };

/* ---------------- balances of the first day ---------------- */

/** What the owner types on the settings page: account by account, what it had and what it owed. Goods of 0 are a figure too: without the
 *  line their value is worked back from today's list. */
export function cleanOpening(v: unknown, accs: Map<string, Acc>): OpenLine[] {
  const out: OpenLine[] = [], seen = new Set<string>();
  for (const r of (Array.isArray(v) ? v : []).slice(0, 600)) {
    const x = obj(r), key = String(x.acc ?? ""), a = accs.get(key), p = paise(x.p); if (!a || (!p && key !== "stock") || OWN_ACCS.includes(key) || GROUPS[a.g].side === "income" || GROUPS[a.g].side === "expense" || /^(loan|asset|partner|ledger|bank):(?!main$)/.test(key)) continue;
    const who = sideOf(key) ? cleanWho(x) : null; if (sideOf(key) && !who) continue;
    const k = `${key}\n${who?.party ?? ""}`; if (seen.has(k)) continue; seen.add(k);
    out.push({ acc: key, ...(who ?? {}), p });
  }
  return out;
}
/** A person: a key the books already know, or a new one from the name or mobile typed. */
export function cleanWho(v: unknown): { party: string; name: string } | null {
  const x = obj(v), name = txt(x.name, 80), key = txt(x.party, 100);
  if (/^t:\d{10}$/.test(key) || /^p:[A-Z]{5}\d{4}[A-Z]$/.test(key) || /^n:.{1,80}$/.test(key) || key === "counter") return { party: key, name };
  const phone = String(x.phone ?? "").replace(/\D/g, "").slice(-10); if (phone.length === 10) return { party: `t:${phone}`, name };
  return nameKey(name) ? { party: `n:${nameKey(name)}`, name } : null;
}

/* ---------------- accounts of the owner ---------------- */

const LEDGER_GROUPS: GroupKey[] = ["expenses", "direct", "staff", "finance", "other_income", "given", "deposits", "other_assets", "invest", "loans", "payables", "duties", "provisions", "capital", "reserves"];
export const ledgerGroups = (): { key: GroupKey; say: Say }[] => LEDGER_GROUPS.map((key) => ({ key, say: GROUPS[key] }));
export type AccountIn = Pick<BookAccount, "kind" | "name" | "opening" | "data">;
export function cleanAccount(v: unknown): AccountIn | Say {
  const x = obj(v), d = obj(x.data), kind = x.kind, name = txt(x.name, 80), typed = x.opening === null || x.opening === undefined || x.opening === "" ? null : paise(x.opening);
  if (!name) return { en: "Write a name.", hi: "नाम लिखें।" };
  if (kind === "bank") return { kind, name, opening: typed ?? 0, data: { bank: txt(d.bank, 60), last: String(d.last ?? "").replace(/\D/g, "").slice(-6), ...(txt(d.ifsc, 11) ? { ifsc: txt(d.ifsc, 11).toUpperCase() } : {}), ...(d.od === true ? { od: true } : {}) } };
  if (kind === "loan") {
    const l = cleanLoan({ ...d, lender: txt(d.lender, 80) || name }); if (!l) return { en: "Write the loan's amount and the day it came.", hi: "Loan की रकम और किस दिन मिला, लिखें।" };
    if (l.auto && !l.emi) return { en: "Write the EMI, or switch off “the bank cuts it by itself”.", hi: "EMI लिखें, या “bank अपने आप काटता है” बंद करें।" };
    return { kind, name, opening: typed === null ? null : -Math.abs(typed), data: l as unknown as Record<string, unknown> };
  }
  if (kind === "asset") {
    const a = cleanAsset(d); if (!a) return { en: "Write what it cost and the day it was bought.", hi: "कितने की थी और किस दिन ली, लिखें।" };
    if (a.way === "it" ? !a.bp : !a.life) return { en: "Choose what kind of thing it is.", hi: "चुनें कि यह किस तरह की चीज़ है।" };
    return { kind, name, opening: typed === null ? null : Math.min(a.cost, Math.abs(typed)), data: a as unknown as Record<string, unknown> };
  }
  if (kind === "partner") { const share = Math.min(10000, Math.max(0, paise(d.share))), pan = cleanPan(d.pan); return { kind, name, opening: typed === null ? null : typed, data: { share, ...(okPan(pan) ? { pan } : {}) } }; }
  if (kind === "ledger") { const g = LEDGER_GROUPS.find((k) => k === d.g); return g ? { kind, name, opening: ["income", "expense"].includes(GROUPS[g].side) ? null : typed, data: { g } } : { en: "Choose the group.", hi: "Group चुनें।" }; }
  return { en: "Nothing to save.", hi: "Save करने को कुछ नहीं है।" };
}
export { isSay } from "@/lib/books-accounts";

/* ---------------- an entry by hand ---------------- */

export type VoucherIn = { kind: VoucherKind; day: string; lines: VoucherLine[]; who: string; about: string; ref: string; client_id: string };
const KINDS: VoucherKind[] = ["receipt", "payment", "contra", "journal"];
export const V_CODE: Record<VoucherKind, string> = { receipt: "BR", payment: "BP", contra: "CO", journal: "JV" };
export const voucherCode = (kind: VoucherKind, day: string, n: number) => `${V_CODE[kind]}/${fyName(fyOf(day))}/${n}`;
export function cleanVoucher(v: unknown, c: { accs: Map<string, Acc>; begin: string; today: string }): VoucherIn | Say {
  const x = obj(v), kind = KINDS.find((k) => k === x.kind); if (!kind) return { en: "Choose what kind of entry it is.", hi: "चुनें कि किस तरह की entry है।" };
  if (!isDay(x.day)) return { en: "Choose the date.", hi: "तारीख़ चुनें।" };
  const day = x.day; if (day > c.today) return { en: "The date is still to come.", hi: "यह तारीख़ अभी आई नहीं है।" };
  if (day < c.begin) return { en: `The books begin on ${c.begin}. What was before it goes into the opening balances.`, hi: `हिसाब ${c.begin} से शुरू है। उससे पहले का पैसा शुरुआती balance में आता है।` };
  const lines: VoucherLine[] = [];
  for (const r of (Array.isArray(x.lines) ? x.lines : []).slice(0, 80)) {
    const l = obj(r), acc = String(l.acc ?? ""), p = paise(l.p); if (!p) continue;
    if (!c.accs.has(acc) || OWN_ACCS.includes(acc)) return { en: "Choose the account in every line.", hi: "हर line में खाता चुनें।" };
    const who = sideOf(acc) ? cleanWho(l) : null; if (sideOf(acc) && !who) return { en: "Write the name or mobile number of the person.", hi: "उस व्यक्ति का नाम या mobile number लिखें।" };
    lines.push({ acc, ...(who ? { party: who.party, ...(who.name ? { name: who.name } : {}) } : {}), p });
  }
  if (lines.length < 2) return { en: "Type the amount.", hi: "रकम लिखें।" };
  const sum = lines.reduce((a, l) => a + l.p, 0); if (sum) return { en: `Debit and credit differ by ${inr(Math.abs(sum), true)}.`, hi: `Debit और credit में ${inr(Math.abs(sum), true)} का फ़र्क़ है।` };
  const cash = lines.filter((l) => isMoneyAcc(l.acc)), moved = cash.reduce((a, l) => a + l.p, 0);
  if (kind === "receipt" && moved <= 0) return { en: "Choose where the money came: cash or a bank account.", hi: "चुनें कि पैसा कहाँ आया: नक़द या bank।" };
  if (kind === "payment" && moved >= 0) return { en: "Choose where the money went from: cash or a bank account.", hi: "चुनें कि पैसा कहाँ से गया: नक़द या bank।" };
  if (kind === "contra" && (cash.length !== lines.length || new Set(cash.map((l) => l.acc)).size < 2)) return { en: "Choose two different places: cash and a bank account, or two bank accounts.", hi: "दो अलग जगह चुनें: नक़द और bank, या दो bank खाते।" };
  if (kind === "journal" && cash.length) return { en: "Cash and bank go through “money in” or “money out”, not a journal entry.", hi: "नक़द और bank “पैसा आया” या “पैसा गया” से लिखें, journal से नहीं।" };
  return { kind, day, lines, who: txt(x.who, 80) || txt(lines.find((l) => l.name)?.name, 80), about: txt(x.about, 200), ref: txt(x.ref, 60), client_id: txt(x.client_id, 60) };
}

/* ---------------- years to choose from ---------------- */

/** Financial years the books have, the newest first. */
export function yearsOf(begin: string, today: string): number[] { const out: number[] = []; for (let y = fyOf(today); y >= fyOf(begin); y--) out.push(y); return out; }
/** The part of a year that is in the books and not still to come. */
export const yearSpan = (y: number, begin: string, today: string) => ({ from: fyStart(y) < begin ? begin : fyStart(y), to: fyEnd(y) > today ? today : fyEnd(y) });
export const accSay = (accs: Map<string, Acc>, key: string): Say => { const a = accs.get(key) ?? FIXED.find((x) => x.key === key); return a ? { en: a.en, hi: a.hi } : { en: key, hi: key }; };
