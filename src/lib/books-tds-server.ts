import "server-only";
// TDS of the books — the database side (docs/ca-books.md): writes a tax that was kept back, takes it back, writes the challan it was paid
// in with, who somebody is, and what a statement needs. The sums are lib/books-tds.ts, what the page shows lib/books-tds-view.ts. A
// deduction for a payment of a locked month is written on a later day; nothing here moves a locked month.
import { accOf, isMoneyAcc, isPl, type Entry, type Say } from "@/lib/books";
import { fyOf, isDay } from "@/lib/books-assets";
import { TDS_121, TDS_FROM } from "@/lib/books-law";
import { firstFree, lockedDay, lockedPaper } from "@/lib/books-locks";
import { allRows, cancelVoucher, enc, list, loadBooks, nowIso, saveHead, saveVoucher, setMoves, type By, type Head } from "@/lib/books-server";
import { cleanPan, cleanTds, cleanWho, isSay, okPan, okTan } from "@/lib/books-setup";
import { certificateDue, HEAD_KIND, filedKey, kindOf, payeeAt, payeeFrom, quarterOf, quarterSpan, rateFor, taxIn, taxOfBase, taxOnTop, tcsOf, tcsRate, type Challan, type Cut, type PayeeType, type Quarter, type TdsFlag, type TdsForm, type TdsHow, type TdsRow } from "@/lib/books-tds";
import { bookOf, codeOf, filedOf, findItem, TDS_MOST, type Found, type TdsBook } from "@/lib/books-tds-view";
import type { MsSetup } from "@/lib/mobile";
import { restAsService } from "@/lib/poster-server";

const say = (en: string, hi: string): Say => ({ en, hi }), txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n), obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
const QUIET = { Prefer: "return=minimal" }, BACK = { Prefer: "return=representation" };
export const NOT_SAVED = say("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।");
const MOST = 1e13, amount = (v: unknown): number | null => { if (v === null || v === undefined || v === "") return null; const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= MOST ? n : null; };

const H_COLS = "id,day,bsr,serial,tax_paise,interest_paise,fee_paise,other_paise,minor,form,covers,entry,voucher_id,note,created_at,created_by_name";
export const challansFor = async (o: string): Promise<Challan[] | null> => (await allRows<Challan>(`ms_book_challans?owner_id=eq.${o}&cancelled_at=is.null&select=${H_COLS}&order=day,created_at,id`))?.map((c) => ({ ...c, covers: Array.isArray(c.covers) ? c.covers : [] })) ?? null;
/** The books together with what is kept of TDS. */
export async function tdsBook(o: string, ms: MsSetup, today: string, had?: Head): Promise<TdsBook | "off" | null> {
  const [x, cs] = await Promise.all([loadBooks(o, ms, today, had), challansFor(o)]); return x === "off" ? x : !x || !cs ? null : bookOf(x, cs);
}
export type TdsDesk = { o: string; by: By; t: TdsBook };
const freeDay = (h: Head) => firstFree(h.locks, h.setup.begin);

/* ---------------- a tax that was kept back ---------------- */

type NewRow = Omit<TdsRow, "id" | "created_at" | "created_by_name" | "ca"> & { client_id?: string };
export type CutAsk = { ids: string[]; how: TdsHow; /** on / due: the day it was kept back; "" = the usual one */ day: string; /** typed instead of the one worked out */ tax: number | null; note: string; /** number of Form 121 */ f121: string; kind: string };
const HOWS: TdsHow[] = ["in", "on", "due", "book", "none", "skip"];
export function cleanCut(v: Record<string, unknown>): CutAsk | Say {
  const ids = (Array.isArray(v.ids) ? v.ids : []).filter((s): s is string => typeof s === "string" && /^[a-z]+:[A-Za-z0-9:_-]{1,150}$/.test(s)), how = HOWS.find((h) => h === v.how); if (!ids.length || ids.length > TDS_MOST) return say("Choose the payments.", "भुगतान चुनें।"); if (!how) return say("Say what was done with the tax.", "बताएँ कि TDS का क्या किया।");
  const tax = amount(v.tax); if (v.tax !== null && v.tax !== undefined && v.tax !== "" && tax === null) return say("Type the TDS in rupees.", "TDS रुपयों में लिखें।");
  return { ids: [...new Set(ids)], how, day: isDay(v.day) ? v.day : "", tax: ids.length === 1 ? tax : null, note: txt(v.note, 300), f121: txt(v.f121, 26).toUpperCase(), kind: kindOf(String(v.kind ?? "")) ? String(v.kind) : "" };
}
const tooMuch = say("The TDS cannot be as much as the payment.", "TDS पूरे भुगतान जितना नहीं हो सकता।");
/** Without tax a payment is reported only for these three reasons. */
function nilFlag(f: Found, q: CutAsk, code: string): { flag: TdsFlag; cert: string } | Say {
  if (f.i.flag === "T" || (f.i.flag === "A" && !f.i.bp)) return { flag: f.i.flag, cert: f.i.cert }; if (!TDS_121.includes(code)) return say("Form 121 is not for this kind of payment.", "इस तरह के भुगतान के लिए Form 121 नहीं होता।");
  return q.f121 && !/^D\d{15}[A-Z0-9]{10}$/.test(q.f121) ? say("The number of Form 121 has 26 characters: D, 15 digits, your TAN.", "Form 121 के नंबर में 26 अक्षर होते हैं: D, 15 अंक, आपका TAN।") : { flag: "B", cert: q.f121 };
}
/** An entry on an account "to be paid" gets its tax there, not on the person. */
const otherSide = (e: Entry | undefined) => { const l = [...(e?.lines ?? [])].filter((x) => x.p < 0 && x.acc !== "tds_pay").sort((a, z) => a.p - z.p)[0]; return e?.src === "hand" && l && !isMoneyAcc(l.acc) && l.acc !== "suppliers" && !l.acc.startsWith("partner:") ? l.acc : ""; };
function rowFor(d: TdsDesk, f: Found, q: CutAsk): NewRow | Say {
  const { i, p, view } = f, { b, head, facts } = d.t.x, k = kindOf(f.kind); if (i.row) return say(`This is written already: ${i.row.name}.`, `यह पहले से लिखा है: ${i.row.name}।`); if (!k) return say("Choose what the payment was for.", "चुनें कि भुगतान किस बात का था।");
  if (q.how !== "skip" && !i.payee) return say("First say who got this money.", "पहले बताएँ कि यह पैसा किसे मिला।"); if (!view.hows.includes(q.how)) return say("That does not fit this payment. Choose another way.", "यह इस भुगतान पर ठीक नहीं बैठता। कोई और तरीका चुनें।");
  const code = codeOf(f.kind, p.type), nil = q.how === "none" ? nilFlag(f, q, code) : null; if (nil && isSay(nil)) return nil; if (q.how === "skip" && !q.note) return say("Write why there is no TDS on it.", "लिखें कि इस पर TDS क्यों नहीं है।");
  const basis = i.on > 0 ? i.on : i.base, free = q.how === "none" || q.how === "skip", usual = free ? 0 : q.how === "book" ? i.has : q.how === "on" ? taxOnTop(basis, i.bp) : taxOfBase(basis, i.bp), tax = free || q.how === "book" ? usual : q.tax ?? usual; if (!free && tax <= 0) return say("Type the TDS.", "TDS की रकम लिखें।"); if (!free && tax >= i.paise) return tooMuch;
  const later = q.how === "on" || q.how === "due", cut = q.how === "none" ? i.since : later ? q.day || view.when : i.day; if (later && (cut < i.day || cut > d.t.today)) return say("Choose a day between the payment and today.", "भुगतान के दिन से आज तक की कोई तारीख़ चुनें।"); if (later && head.locks.to && cut <= head.locks.to) return lockedDay(head.locks);
  const acc = q.how === "due" ? otherSide(b.entries.find((e) => e.id === i.id)) : "", buy = q.how === "due" && i.id.startsWith("purchase:") ? facts.purchases.find((r) => `purchase:${r.id}` === i.id) : undefined, adj = buy ? Math.max(0, Math.min(tax, buy.total_paise - buy.paid_paise)) : 0;
  return { day: i.since < cut ? i.since : cut, cut_day: cut, entry: i.id, party: i.payee, name: txt(p.name || i.who || i.payee.replace(/^[a-z]+:/, ""), 80), pan: p.pan, type: p.type, kind: f.kind, code, base_paise: q.how === "on" ? basis + tax : basis, rate_bp: free ? 0 : i.bp, tax_paise: tax, flag: nil ? nil.flag : free ? "" : i.flag, cert: nil ? nil.cert : free ? "" : i.cert, how: q.how, note: q.note, data: { of: i.paise, ...(acc ? { acc } : {}), ...(adj ? { adj } : {}) } };
}
/** Payments the bank's statement shows going out in full: nothing was kept back then. */
async function wentWhole(o: string, ids: string[]): Promise<Set<string> | null> {
  const rows = await allRows<{ money: unknown }>(`ms_bank_lines?owner_id=eq.${o}&state=eq.done&select=money&order=id`); if (!rows) return null;
  const all = new Set(rows.flatMap((r) => (Array.isArray(r.money) ? r.money.map((m) => String(obj(m).id ?? "")) : []))); return new Set(ids.filter((id) => all.has(id)));
}
const insert = (o: string, by: By, rows: NewRow[]) => restAsService<{ id: string; entry: string }[]>("ms_book_tds?select=id,entry", { method: "POST", headers: BACK, body: JSON.stringify(rows.map((r) => ({ ...r, owner_id: o, client_id: r.client_id || null, created_by: by.id, created_by_name: by.name }))) });
/** All at once; if one of them was written a moment ago, one by one. */
async function writeRows(d: TdsDesk, rows: NewRow[]): Promise<{ id: string; entry: string }[] | Say> {
  const all = await insert(d.o, d.by, rows); if (all.ok) return list(all); if (all.status !== 409 && !/duplicate key/i.test(all.text)) { console.error("[tds]", all.status, all.text.slice(0, 200)); return NOT_SAVED; }
  const out: { id: string; entry: string }[] = []; for (const r of rows) { const a = await insert(d.o, d.by, [r]); if (a.ok) out.push(...list(a)); else if (a.status !== 409 && !/duplicate key/i.test(a.text)) return out.length ? out : NOT_SAVED; } return out;
}
/** What a purchase still owes goes down by the tax that is taken off it (`by` > 0), or up again. */
async function onPurchase(o: string, id: string, by: number): Promise<boolean> {
  for (let i = 0; i < 4; i++) {
    const x = list(await restAsService<{ paid_paise: number; total_paise: number }[]>(`ms_purchases?id=eq.${id}&owner_id=eq.${o}&select=paid_paise,total_paise&limit=1`))[0]; if (!x) return false; const next = x.paid_paise + by; if (by > 0 && next > x.total_paise) return false;
    const r = await restAsService<{ id: string }[]>(`ms_purchases?id=eq.${id}&owner_id=eq.${o}&paid_paise=eq.${x.paid_paise}&select=id`, { method: "PATCH", headers: BACK, body: JSON.stringify({ paid_paise: Math.max(0, next) }) }); if (list(r).length) return true; if (!r.ok) return false;
  }
  return false;
}
export async function keepBack(d: TdsDesk, q: CutAsk): Promise<{ n: number; tax: number } | Say> {
  const free = freeDay(d.t.x.head), rows: NewRow[] = [];
  for (const id of q.ids) { const f = findItem(d.t, id, free, q.kind); if (!f) return say("One of these payments is not in the books any more. Open the page again.", "इनमें से एक भुगतान अब हिसाब में नहीं है। Page दोबारा खोलें।"); const r = rowFor(d, f, q); if (isSay(r)) return r; rows.push(r); }
  if (q.how === "in") { const gone = await wentWhole(d.o, q.ids); if (!gone) return NOT_SAVED; if (gone.size) return say("The bank statement shows that the whole amount went out, so no TDS was kept back then. Choose “comes on top” or “off the next payment”.", "Bank statement के मुताबिक़ पूरी रकम गई थी, यानी तब TDS नहीं काटा गया। “अलग से” या “अगले भुगतान से” चुनें।"); }
  const done = await writeRows(d, rows); if (isSay(done)) return done; if (!done.length) return say("This is written already.", "यह पहले से लिखा है।");
  // Written first, then taken off the purchase: if something stops in between, the books are right and only the purchase's own page lags.
  const by = new Map(rows.map((r) => [r.entry, r])); for (const x of done) { const r = by.get(x.entry), adj = r?.data.adj ?? 0; if (adj && !(await onPurchase(d.o, x.entry.slice(9), adj))) await restAsService(`ms_book_tds?id=eq.${x.id}&owner_id=eq.${d.o}`, { method: "PATCH", headers: QUIET, body: JSON.stringify({ data: { ...r?.data, adj: 0 }, updated_at: nowIso() }) }); }
  return { n: done.length, tax: done.reduce((a, x) => a + (by.get(x.entry)?.tax_paise ?? 0), 0) };
}

/** Written by hand, for a payment the books do not show by itself; or TCS that a buyer paid on top. */
export async function addByHand(d: TdsDesk, v: Record<string, unknown>): Promise<{ n: number; tax: number } | Say> {
  const { b, head } = d.t.x, tcs = v.side === "tcs", who = cleanWho(v), kind = String(v.kind ?? ""), k = tcs ? null : kindOf(kind), c = tcs ? tcsOf(kind) : null, base = amount(v.base) ?? 0, day = v.day, typed = cleanPan(v.pan), client = txt(v.client_id, 60);
  if (!who || who.party === "counter") return say("Write the name.", "नाम लिखें।"); if (!k && !c) return say("Choose what it was for.", "चुनें कि किस बात का था।"); if (!isDay(day) || day > d.t.today || day < head.setup.begin || day < TDS_FROM) return say("Choose the date.", "तारीख़ चुनें।"); if (head.locks.to && day <= head.locks.to) return lockedDay(head.locks);
  if (typed && !okPan(typed)) return badPan; if (base <= 0) return say("Type the amount.", "रकम लिखें।"); const party = tcs ? b.now.c(who.party) : b.now.s(who.party), known = tcs ? payeeFrom(party, { name: who.name, pan: typed }) : { ...(d.t.payees.get(party) ?? payeeFrom(party, { name: who.name })), ...(typed ? { pan: typed } : {}) }, p = typed ? { ...known, type: payeeFrom("", { pan: typed }).type } : known;
  const r = k ? rateFor(k, p, day) : { bp: tcsRate(kind, p.pan), flag: p.pan ? ("" as const) : ("C" as const), cert: "" }, tax = amount(v.tax) ?? taxOfBase(base, r.bp); if (tax <= 0) return say("Type the TDS.", "TDS की रकम लिखें।"); if (tax >= base) return tooMuch;
  const acc = tcs && isMoneyAcc(String(v.acc ?? "")) && b.accs.has(String(v.acc)) ? String(v.acc) : "", name = who.name || p.name || (tcs ? b.parties.c : b.parties.s).get(party)?.name || party.replace(/^[a-z]+:/, "");
  const done = await writeRows(d, [{ day, cut_day: day, entry: "", party, name: txt(name, 80), pan: p.pan, type: p.type, kind, code: c?.code ?? codeOf(kind, p.type), base_paise: base, rate_bp: r.bp, tax_paise: tax, flag: r.flag, cert: r.cert, how: tcs ? "got" : "due", note: txt(v.note, 300), data: acc ? { acc } : {}, client_id: client }]); return isSay(done) ? done : { n: done.length, tax };
}

/** The statement of its quarter is marked as filed: it stays as it was filed. */
function inFiled(d: TdsDesk, c: Pick<Cut, "form" | "day">): boolean { return c.form !== "141" && !!filedOf(d.t.x.head, fyOf(c.day))[filedKey(c.form, quarterOf(c.day))]; }
const filedSay = say("This stands in a statement that is marked as filed. If it was wrong, a correction statement is needed: take the mark away under Quarters first.", "यह उस statement में है जो file हो चुकी लिखी है। ग़लत था तो correction statement लगेगी: पहले “Quarters” में निशान हटाएँ।");
export async function takeBackCut(d: TdsDesk, id: unknown, reason: string): Promise<Say | null> {
  const row = d.t.rows.find((r) => r.id === id), cut = d.t.cuts.find((c) => c.id === `tds:${id}`), lock = d.t.x.head.locks.to; if (!row) return say("This was not found.", "यह नहीं मिला।"); if (cut?.challan) return say("It is on a challan. Take it off there first.", "यह एक challan में है। पहले वहाँ से हटाएँ।"); if (cut && inFiled(d, cut)) return filedSay;
  if (lock && row.cut_day <= lock && ["in", "on", "due", "got"].includes(row.how) && !d.t.x.b.lost.includes(row.id)) return lockedPaper(row.cut_day);
  const r = await restAsService<{ id: string }[]>(`ms_book_tds?id=eq.${row.id}&owner_id=eq.${d.o}&cancelled_at=is.null&select=id`, { method: "PATCH", headers: BACK, body: JSON.stringify({ cancelled_at: nowIso(), cancelled_by_name: d.by.name, cancel_reason: txt(reason, 200), updated_at: nowIso() }) }); if (!r.ok) return NOT_SAVED;
  if (list(r).length && row.data.adj && row.entry.startsWith("purchase:")) await onPurchase(d.o, row.entry.slice(9), -row.data.adj); return null;
}
/** The payment or the person changed since: the same again, with today's figures. */
export async function writeAnew(d: TdsDesk, ms: MsSetup, id: unknown): Promise<{ n: number; tax: number } | Say> {
  const row = d.t.rows.find((r) => r.id === id); if (!row) return say("This was not found.", "यह नहीं मिला।"); if (!row.entry) return say("It was written by hand. Take it back and write it again.", "यह हाथ से लिखा था। हटाकर दोबारा लिखें।");
  const why = await takeBackCut(d, id, "Written anew"); if (why) return why; const t = await tdsBook(d.o, ms, d.t.today); if (!t || t === "off") return NOT_SAVED;
  const free = freeDay(t.x.head), f = findItem(t, row.entry, free, row.kind); return f ? keepBack({ ...d, t }, { ids: [row.entry], how: row.how, day: row.cut_day >= free ? row.cut_day : "", tax: null, note: row.note, f121: row.flag === "B" ? row.cert : "", kind: f.kind === row.kind ? "" : row.kind }) : say("The payment is not in the books any more. The TDS was taken back.", "भुगतान अब हिसाब में नहीं है। TDS हटा दिया।");
}
/** The payment or the person changed, but the tax that was kept back stays: only what is told about it is brought up to date. */
export async function keepTax(d: TdsDesk, id: unknown): Promise<Say | null> {
  const row = d.t.rows.find((r) => r.id === id), cut = d.t.cuts.find((c) => c.id === `tds:${id}`), { b, head } = d.t.x; if (!row) return say("This was not found.", "यह नहीं मिला।"); if (cut && inFiled(d, cut)) return filedSay;
  const f = row.entry ? findItem(d.t, row.entry, freeDay(head), row.kind) : null, p = payeeAt(b, d.t.payees, row.party); if (row.entry && !f) return say("The payment is not in the books any more.", "भुगतान अब हिसाब में नहीं है।"); if (f && row.tax_paise >= f.i.paise) return tooMuch;
  const base = f ? { base_paise: (f.i.on > 0 ? f.i.on : f.i.base) + (row.how === "on" ? row.tax_paise : 0), data: { ...row.data, of: f.i.paise } } : {}, who = p.pan ? { pan: p.pan, type: p.type, code: codeOf(row.kind, p.type) || row.code, flag: row.flag === "C" ? "" : row.flag } : {};
  return (await restAsService(`ms_book_tds?id=eq.${row.id}&owner_id=eq.${d.o}`, { method: "PATCH", headers: QUIET, body: JSON.stringify({ ...base, ...who, updated_at: nowIso() }) })).ok ? null : NOT_SAVED;
}

/* ---------------- the challan ---------------- */

const badPan = say("This PAN is not right: 5 letters, 4 digits, 1 letter.", "यह PAN सही नहीं है: 5 अक्षर, 4 अंक, 1 अक्षर।"), FORMS: TdsForm[] = ["138", "140", "141", "143"];
const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
/** The two numbers on the bank's receipt; "" = not there yet. */
function numbers(v: Record<string, unknown>): { bsr: string; serial: string } | Say {
  const bsr = digits(v.bsr), serial = digits(v.serial); if (bsr && bsr.length !== 7) return say("The BSR code has 7 digits.", "BSR code 7 अंकों का होता है।"); return serial.length > 5 ? say("The challan number has at most 5 digits.", "Challan नंबर ज़्यादा से ज़्यादा 5 अंकों का होता है।") : { bsr, serial: serial ? serial.padStart(5, "0") : "" };
}
/** The rows a challan is for: all of one statement, and companies apart from others. */
function coversOf(d: TdsDesk, v: unknown, mine = ""): { cuts: Cut[]; form: TdsForm } | Say {
  const ids = new Set((Array.isArray(v) ? v : []).filter((s): s is string => typeof s === "string")), cuts = d.t.cuts.filter((c) => ids.has(c.id) && c.tax > 0); if (!cuts.length || cuts.length !== ids.size) return say("Choose whose tax it was.", "चुनें कि किसका TDS था।");
  if (cuts.some((c) => c.challan && c.challan !== mine)) return say("One of these is on another challan already.", "इनमें से एक पहले से दूसरे challan में है।"); if (new Set(cuts.map((c) => `${c.form}${c.co}`)).size > 1) return say("One challan is for one form, and for companies apart from others.", "एक challan एक ही form का होता है, और company का अलग।"); return { cuts, form: cuts[0].form };
}
const taken = say("This challan is written already.", "यह challan पहले से लिखा है।");
export async function payIn(d: TdsDesk, v: Record<string, unknown>): Promise<{ id: string } | Say> {
  const { b, head } = d.t.x, got = coversOf(d, v.covers); if (isSay(got)) return got; const no = numbers(v); if (isSay(no)) return no; const { cuts, form } = got, need = taxIn(cuts, cuts.map((c) => c.id)), client = txt(v.client_id, 50);
  const tax = amount(v.tax) ?? need, interest = amount(v.interest) ?? 0, fee = amount(v.fee) ?? 0, other = amount(v.other) ?? 0, day = v.day, extra = interest + fee + other; if (tax < need) return say(`The tax of these entries is ₹${(need / 100).toLocaleString("en-IN")}; the challan has less.`, `इन entries का tax ₹${(need / 100).toLocaleString("en-IN")} है; challan में कम है।`);
  if (!isDay(day) || day > d.t.today || day < TDS_FROM) return say("Choose the day it was deposited.", "जमा करने की तारीख़ चुनें।"); if (no.bsr && d.t.challans.some((c) => c.bsr === no.bsr && c.serial === no.serial && c.day === day)) return taken; const pay = form === "143" ? "tcs_pay" : "tds_pay";
  const had = typeof v.entry === "string" && v.entry ? b.entries.find((e) => e.id === v.entry && !d.t.challans.some((c) => c.entry === e.id)) : undefined; if (v.entry && !had) return say("That entry is not free any more.", "वह entry अब ख़ाली नहीं है।"); const inBooks = had ? had.lines.reduce((a, l) => (l.acc === pay ? a + l.p : a), 0) : 0;
  // Money that stands in the books already: only what of it was interest or fee is put on its own account.
  if (had && inBooks !== tax && inBooks !== tax + extra) return say(`₹${(inBooks / 100).toLocaleString("en-IN")} stands in that entry. Tax, interest and fee have to come to the same.`, `उस entry में ₹${(inBooks / 100).toLocaleString("en-IN")} है। Tax, ब्याज और fee का जोड़ भी उतना ही होना चाहिए।`);
  const move = had ? inBooks - tax : 0, acc = String(v.acc ?? ""), writes = !had || move > 0; if (!had && (!isMoneyAcc(acc) || !b.accs.has(acc))) return say("Choose the account it was paid from.", "चुनें कि किस खाते से जमा किया।"); if (writes && head.locks.to && day <= head.locks.to) return lockedDay(head.locks); if (writes && day < head.setup.begin) return say("That day is before the first day of the books.", "यह दिन हिसाब के पहले दिन से पहले का है।");
  const about = `Form ${form}`, ref = [no.bsr, no.serial].filter(Boolean).join(" / "), x = !writes ? null : await saveVoucher(d.o, had ? { kind: "journal", day, lines: [{ acc: "fines", p: move }, { acc: pay, p: -move }], who: "", about, ref, client_id: client && `tds-${client}` } : { kind: "payment", day, lines: [{ acc: pay, p: tax }, ...(extra ? [{ acc: "fines", p: extra }] : []), { acc, p: -(tax + extra) }], who: "", about, ref, client_id: client && `tds-${client}` }, d.by, "tds"); if (writes && !x) return NOT_SAVED;
  const r = await restAsService<{ id: string }[]>("ms_book_challans?select=id", { method: "POST", headers: BACK, body: JSON.stringify({ owner_id: d.o, day, ...no, tax_paise: tax, interest_paise: interest, fee_paise: fee, other_paise: other, minor: v.minor === "400" ? "400" : "200", form, covers: cuts.map((c) => c.id), entry: had?.id ?? "", voucher_id: x?.id ?? null, note: txt(v.note, 300), client_id: client || null, created_by: d.by.id, created_by_name: d.by.name }) });
  if (r.ok && list(r)[0]) return { id: list(r)[0].id }; const twin = client ? list(await restAsService<{ id: string }[]>(`ms_book_challans?owner_id=eq.${d.o}&client_id=eq.${enc(client)}&select=id&limit=1`))[0] : undefined; if (twin) return twin; if (x) await cancelVoucher(d.o, x.id, "Not finished", d.by.name); return r.status === 409 ? taken : NOT_SAVED;
}
/** The numbers of the receipt that came later, or more rows for a tax that is not used up. */
export async function changeChallan(d: TdsDesk, v: Record<string, unknown>): Promise<Say | null> {
  const c = d.t.challans.find((x) => x.id === v.id); if (!c) return say("This challan was not found.", "यह challan नहीं मिला।"); const no = numbers({ bsr: v.bsr ?? c.bsr, serial: v.serial ?? c.serial }); if (isSay(no)) return no; const got = coversOf(d, v.covers ?? c.covers.filter((id) => d.t.cuts.some((x) => x.id === id)), c.id); if (isSay(got)) return got;
  if (taxIn(got.cuts, got.cuts.map((x) => x.id)) > c.tax_paise) return say("There is not so much tax on this challan.", "इस challan में इतना tax नहीं है।"); if (got.form !== c.form) return say("This challan is for another form.", "यह challan दूसरे form का है।"); if (d.t.cuts.some((x) => x.challan === c.id && inFiled(d, x))) return filedSay;
  const r = await restAsService<{ id: string }[]>(`ms_book_challans?id=eq.${c.id}&owner_id=eq.${d.o}&cancelled_at=is.null&select=id`, { method: "PATCH", headers: BACK, body: JSON.stringify({ ...no, covers: got.cuts.map((x) => x.id), updated_at: nowIso() }) }); return r.ok ? null : r.status === 409 ? taken : NOT_SAVED;
}
export async function takeBackChallan(d: TdsDesk, id: unknown, reason: string): Promise<Say | null> {
  const c = d.t.challans.find((x) => x.id === id), lock = d.t.x.head.locks.to; if (!c) return say("This challan was not found.", "यह challan नहीं मिला।"); if (d.t.cuts.some((x) => x.challan === c.id && inFiled(d, x))) return filedSay; if (c.voucher_id && lock && c.day <= lock) return lockedPaper(c.day);
  const r = await restAsService<{ id: string }[]>(`ms_book_challans?id=eq.${c.id}&owner_id=eq.${d.o}&cancelled_at=is.null&select=id`, { method: "PATCH", headers: BACK, body: JSON.stringify({ cancelled_at: nowIso(), cancelled_by_name: d.by.name, updated_at: nowIso() }) }); if (!r.ok) return NOT_SAVED; if (list(r).length && c.voucher_id) await cancelVoucher(d.o, c.voucher_id, txt(reason, 200) || "Challan taken back", d.by.name); return null;
}

/* ---------------- people ---------------- */

type Party = { side: "s" | "e"; key: string; name: string; pan?: string; phone?: string; data?: Record<string, unknown> };
const saveParty = async (o: string, p: Party) => (await restAsService("ms_book_parties", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: o, ...p, updated_at: nowIso() }) })).ok;
const TYPES: PayeeType[] = ["own", "co", "other"];
/** A certificate for a lower rate, "" = none. */
function certOf(v: unknown, y: number): { no: string; bp: number; from: string; to: string } | Say | null {
  const c = obj(v), no = txt(c.no, 15).toUpperCase(); if (!no) return null; const bp = Math.round(Number(c.bp)); if (!/^([A-Z0-9]{10}|[A-Z0-9]{15})$/.test(no)) return say("The certificate's number has 10 or 15 characters.", "Certificate के नंबर में 10 या 15 अक्षर होते हैं।");
  if (!Number.isFinite(bp) || bp < 0 || bp > 5000) return say("Type the rate on the certificate.", "Certificate पर लिखा rate लिखें।"); const from = isDay(c.from) ? c.from : `${y}-04-01`, to = isDay(c.to) ? c.to : `${y + 1}-03-31`; return from <= to ? { no, bp, from, to } : say("The first date is after the last one.", "पहली तारीख़ आख़िरी के बाद की है।");
}
/** Who somebody is; `ids`: expenses and entries by hand that went to this person; `always`: an account whose expenses always go to this person. */
export async function savePerson(d: TdsDesk, v: Record<string, unknown>): Promise<{ key: string } | Say> {
  const { b, head } = d.t.x, pan = cleanPan(v.pan), typed = v.pan !== undefined; if (pan && !okPan(pan)) return badPan; const ids = (Array.isArray(v.ids) ? v.ids : []).filter((s): s is string => typeof s === "string" && /^(expense|voucher):[0-9a-f-]{36}$/.test(s)).slice(0, 500), moves = (acc: string) => ids.map((id) => ({ money: `to:${id.split(":")[1]}`, acc })), always = String(v.always ?? "");
  if (typeof v.party === "string" && v.party.startsWith("partner:")) {
    const a = head.accounts.find((x) => `partner:${x.id}` === v.party); if (!a) return say("This partner was not found.", "यह partner नहीं मिला।"); const rest = { ...a.data }; delete rest.pan;
    if (typed && !(await restAsService(`ms_book_accounts?id=eq.${a.id}&owner_id=eq.${d.o}`, { method: "PATCH", headers: QUIET, body: JSON.stringify({ data: { ...rest, ...(pan ? { pan } : {}) }, updated_at: nowIso() }) })).ok) return NOT_SAVED; return ids.length && !(await setMoves(d.o, moves(`partner:${a.id}`), d.by.name)) ? NOT_SAVED : { key: `partner:${a.id}` };
  }
  const who = cleanWho(v); if (!who || who.party === "counter") return say("Write the name.", "नाम लिखें।"); const side = v.side === "e" ? "e" : "s", key = b.now[side](who.party), rows = head.parties.filter((r) => r.side === side && b.now[side](r.key) === key), had = rows.find((r) => r.key === key) ?? rows[0], name = b.parties[side].get(key)?.name || had?.name || who.name;
  if (side === "e") return (await saveParty(d.o, { side, key, name, pan })) ? { key } : NOT_SAVED;
  const cert = certOf(v.cert, fyOf(d.t.today)); if (cert && isSay(cert)) return cert; const old = obj(had?.data.tds), type = TYPES.find((x) => x === v.type), kind = String(v.kind ?? ""), heads = (Array.isArray(old.heads) ? old.heads : []).filter((h): h is string => typeof h === "string"), add = always in HEAD_KIND, next = add ? [...new Set([...heads, always])] : v.heads && Array.isArray(v.heads) ? heads.filter((h) => (v.heads as unknown[]).includes(h)) : heads;
  // Only one person can be the one who always gets an expense.
  if (add) for (const r of head.parties.filter((p) => p.side === "s" && b.now.s(p.key) !== key)) { const t = obj(r.data.tds), hs = Array.isArray(t.heads) ? t.heads : []; if (hs.includes(always) && !(await saveParty(d.o, { side: "s", key: r.key, name: r.name, data: { ...r.data, tds: { ...t, heads: hs.filter((h) => h !== always) } } }))) return NOT_SAVED; }
  const tds = { ...old, ...(type ? { type } : {}), ...(v.kind === undefined ? {} : { kind: kindOf(kind) ? kind : "" }), heads: next, ...(v.few === undefined ? {} : { few: v.few === true }), ...(v.abroad === undefined ? {} : { abroad: v.abroad === true }), ...(v.cert === undefined ? {} : { cert }) };
  if (!(await saveParty(d.o, { side, key, name, pan: typed ? pan : had?.pan ?? "", data: { ...(had?.data ?? {}), tds } }))) return NOT_SAVED; return ids.length && !(await setMoves(d.o, moves(key), d.by.name)) ? NOT_SAVED : { key };
}

/* ---------------- what the statements need ---------------- */

export async function saveTdsPrefs(d: TdsDesk, v: Record<string, unknown>): Promise<Say | null> {
  const h = d.t.x.head; if (!h.saved) return say("First save the first day in Settings.", "पहले Settings में पहला दिन save करें।"); const tan = v.tan === undefined ? h.prefs.tan : cleanPan(v.tan), pan = v.pan === undefined ? h.prefs.pan : cleanPan(v.pan), given = obj(v.tds), ppan = cleanPan(given.ppan); if (tan && !okTan(tan)) return say("This TAN is not right: 4 letters, 5 digits, 1 letter.", "यह TAN सही नहीं है: 4 अक्षर, 5 अंक, 1 अक्षर।"); if ((pan && !okPan(pan)) || (ppan && !okPan(ppan))) return badPan;
  return (await saveHead(d.o, { begin: h.setup.begin, entity: h.setup.entity, opening: h.opening, prefs: { ...h.prefs, tan, pan, tds: cleanTds({ ...d.t.prefs, ...given }) } }, d.by.name)) ? null : NOT_SAVED;
}
/** An account whose expenses never have TDS (or have it again). */
export async function saveNever(d: TdsDesk, acc: string, on: boolean): Promise<Say | null> {
  const a = accOf(d.t.x.b, acc); if (!(acc in HEAD_KIND) || !isPl(a.g)) return say("Choose the expense.", "ख़र्चा चुनें।"); const no = d.t.prefs.no.filter((k) => k !== acc); return saveTdsPrefs(d, { tds: { no: on ? [...no, acc] : no } });
}
/** One more part of what is kept of a year; the other parts stay as they are. */
async function saveYear(o: string, h: Head, y: number, data: Record<string, unknown>): Promise<boolean> {
  const had = h.years.find((r) => r.year === y); return (await restAsService("ms_book_years", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: o, year: y, stock_paise: had?.stock_paise ?? null, stock_by_name: had?.stock_by_name ?? "", stock_at: had?.stock_at ?? null, data: { ...(had?.data ?? {}), ...data }, updated_at: nowIso() }) })).ok;
}
export async function saveSales(d: TdsDesk, year: unknown, paise: unknown): Promise<Say | null> {
  const y = Number(year), p = amount(paise), now = fyOf(d.t.today); if (!Number.isInteger(y) || y < now - 6 || y >= now) return say("Choose the year.", "साल चुनें।"); if (p === null) return say("Type the sales of that year.", "उस साल की बिक्री लिखें।"); return (await saveYear(d.o, d.t.x.head, y, { turn: p })) ? null : NOT_SAVED;
}
/** "I filed it": the day and the token number of the receipt. The app itself never files anything. */
export async function markFiled(d: TdsDesk, v: Record<string, unknown>): Promise<Say | null> {
  const y = Number(v.y), q = Number(v.q) as Quarter, form = FORMS.find((f) => f === v.form && f !== "141"), h = d.t.x.head; if (!form || !Number.isInteger(y) || ![1, 2, 3, 4].includes(q)) return say("This statement was not found.", "यह statement नहीं मिली।"); const { from, to } = quarterSpan(y, q), all = obj(h.years.find((r) => r.year === y)?.data.tds), key = filedKey(form, q);
  if (v.on === false) { const rest = { ...all }; delete rest[key]; return (await saveYear(d.o, h, y, { tds: rest })) ? null : NOT_SAVED; } const token = digits(v.token), day = v.day; if (!isDay(day) || day <= to || day > d.t.today || day > `${Number(certificateDue(y, q).slice(0, 4)) + 7}-12-31`) return say("Choose the day it was filed: after the quarter, not after today.", "File करने की तारीख़ चुनें: quarter के बाद की, आज तक की।"); if (token && token.length !== 15) return say("The token number has 15 digits.", "Token नंबर 15 अंकों का होता है।");
  const rows = d.t.cuts.filter((c) => c.form === form && c.day >= from && c.day <= to); return (await saveYear(d.o, h, y, { tds: { ...all, [key]: { day, token, by: d.by.name, n: rows.length, tax: rows.reduce((a, c) => a + c.tax, 0) } } })) ? null : NOT_SAVED;
}
