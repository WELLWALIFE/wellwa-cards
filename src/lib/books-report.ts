// Every list and statement of the books as one plain table (docs/ca-books.md): ledger, cash book, bank book, day book, all accounts, goods,
// machines, who owes how long, balance sheet, profit and loss with its notes. The screen, the PDF and the Excel file are all drawn from
// these, so they can never say different things. Pure. Tested in books-report.test.mjs.
import { accOf, between, GROUPS, ledgerOf, partyName, sideOf, trialByAcc, trialOf, balancesOn, balOf, type BookAccount, type Books, type Entry, type Say } from "@/lib/books";
import { AGES, type Ages } from "@/lib/books-ages";
import type { AssetData } from "@/lib/books-assets";
import type { Final, FKid, FRow } from "@/lib/books-final";
import { ASSET_CLASSES } from "@/lib/books-law";
import type { StockBook } from "@/lib/books-stock";
import { entryTitle } from "@/lib/books-words";

export type Cell = string | number | null | Say;
/** money = paise, num = a count, w = width in letters */
export type Column = Say & { k: "text" | "money" | "day" | "num"; w: number };
export type ReportRow = { c: Cell[]; /** head = a heading, sum = a total inside, total = the last one, small = a remark */ s?: "head" | "sum" | "total" | "small"; in?: number; /** opens this account (of this person) */ acc?: string; party?: string; /** opens this page */ href?: string };
export type Report = { key: string; title: Say; /** its days */ sub: Say; cols: Column[]; rows: ReportRow[]; notes: Say[]; /** what its amounts are shown in */ unit?: Unit };

const w = (en: string, hi: string): Say => ({ en, hi });
const col = (en: string, hi: string, k: Column["k"], width: number): Column => ({ en, hi, k, w: width });
const EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
export const daySay = (d: string): Say => { const n = Number(d.slice(8)), m = Number(d.slice(5, 7)) - 1, y = d.slice(0, 4); return w(`${n} ${EN[m]} ${y}`, `${n} ${HI[m]} ${y}`); };
export const spanSay = (from: string, to: string): Say => { const a = daySay(from), b = daySay(to); return from === to ? a : w(`${a.en} to ${b.en}`, `${a.hi} से ${b.hi} तक`); };
const atSay = (day: string): Say => { const d = daySay(day); return w(`As at ${d.en}`, `${d.hi} को`); };

/* ---------------- amounts ---------------- */

export type Unit = "paise" | "rupees" | "hundreds" | "thousands" | "lakhs";
/** `q`: the smallest amount still seen, in paise; `div`: paise in one unit; `dec`: figures after the point. */
export const UNITS: Record<Unit, Say & { q: number; div: number; dec: number }> = {
  paise: { ...w("Amounts in ₹", "रकम ₹ में"), q: 1, div: 100, dec: 2 }, rupees: { ...w("Amounts in ₹", "रकम ₹ में"), q: 100, div: 100, dec: 0 }, hundreds: { ...w("₹ in hundreds", "₹ सौ में"), q: 100, div: 10_000, dec: 2 },
  thousands: { ...w("₹ in thousands", "₹ हज़ार में"), q: 1000, div: 100_000, dec: 2 }, lakhs: { ...w("₹ in lakhs", "₹ लाख में"), q: 100_000, div: 10_000_000, dec: 2 },
};
export const isUnit = (v: unknown): v is Unit => typeof v === "string" && Object.hasOwn(UNITS, v);
/** An amount as it is printed: Indian commas, a minus in brackets, nothing as a dash. */
export function moneyText(p: number, unit: Unit = "paise"): string {
  const u = UNITS[unit]; if (!p) return "–"; const s = (Math.abs(p) / u.div).toLocaleString("en-IN", { minimumFractionDigits: u.dec, maximumFractionDigits: u.dec }); return p < 0 ? `(${s})` : s;
}

/* ---------------- ledger, cash book, bank book ---------------- */

const sayAcc = (b: Books) => (k: string): Say => { const a = accOf(b, k); return { en: a.en, hi: a.hi }; };
const personOf = (b: Books, acc: string, party: string): Say => w(partyName(b, acc, party, false), partyName(b, acc, party, true));
const withWho = (s: Say, who: string): Say => (who ? w(`${s.en}, ${who}`, `${s.hi}, ${who}`) : s);
const drCr = (p: number) => (p > 0 ? "Dr" : p < 0 ? "Cr" : "");
export function ledgerReport(b: Books, acc: string, party: string | null, from: string, to: string): Report {
  const l = ledgerOf(b, acc, party, from, to), a = accOf(b, acc), name = sayAcc(b), money = a.g === "cash" || a.g === "bank", who = party === null ? null : personOf(b, acc, party), of = who ?? a;
  const title = a.g === "cash" ? w("Cash Book", "Cash Book (नक़द का हिसाब)") : a.g === "bank" ? w(`Bank Book: ${a.en}`, `Bank Book: ${a.hi}`) : w(`Ledger: ${of.en}`, `खाता: ${of.hi}`);
  const line = (what: Say, dr: number | null, cr: number | null, bal: number | null, s?: ReportRow["s"]): ReportRow => ({ c: [null, what, null, null, dr, cr, bal === null ? null : Math.abs(bal), bal === null ? null : drCr(bal)], ...(s ? { s } : {}) });
  return {
    key: "ledger", title, sub: spanSay(from, to), notes: [],
    cols: [col("Date", "तारीख़", "day", 14), col("Particulars", "किस बात का", "text", 43), col("Voucher", "Voucher", "text", 12), col("No.", "नंबर", "text", 15), money ? col("Money in (Dr)", "आया (Dr)", "money", 15) : col("Debit", "Debit", "money", 15), money ? col("Money out (Cr)", "गया (Cr)", "money", 15) : col("Credit", "Credit", "money", 15), col("Balance", "Balance", "money", 15), col("", "", "text", 5)],
    rows: [
      line(w("Opening balance", "शुरू का balance"), null, null, l.open, "sum"),
      ...l.rows.map((r): ReportRow => ({ c: [r.e.day, withWho(entryTitle(r.e, name), who && r.e.who === who.en ? "" : r.e.who), r.e.kind, r.e.no, r.p > 0 ? r.p : null, r.p < 0 ? -r.p : null, Math.abs(r.bal), drCr(r.bal)], href: r.e.href })),
      line(w("Total of these days", "इन दिनों का जोड़"), l.dr, l.cr, null, "sum"), line(w("Closing balance", "आख़िर का balance"), null, null, l.close, "total"),
    ],
  };
}

/* ---------------- day book ---------------- */

/** Every entry with both its sides, as in a journal: what is debited first, then "To" what is credited, then what it was. */
export function dayReport(b: Books, from: string, to: string, only?: (e: Entry) => boolean): Report {
  const rows: ReportRow[] = [], name = sayAcc(b); let dr = 0;
  for (const e of between(b, from, to)) {
    if (only && !only(e)) continue; const lines = [...e.lines.filter((l) => l.p > 0), ...e.lines.filter((l) => l.p < 0)], t = withWho(entryTitle(e, name), e.who);
    lines.forEach((l, i) => { const n = withWho(name(l.acc), l.party ? partyName(b, l.acc, l.party, false) : ""); if (l.p > 0) dr += l.p; rows.push({ c: [i ? null : e.day, l.p < 0 ? w(`To ${n.en}`, `To ${n.hi}`) : n, i ? null : e.kind, i ? null : e.no, l.p > 0 ? l.p : null, l.p < 0 ? -l.p : null], ...(l.p < 0 ? { in: 1 } : {}), href: e.href }); });
    rows.push({ c: [null, w(`(${t.en})`, `(${t.hi})`), null, null, null, null], s: "small" });
  }
  rows.push({ c: [null, w("Total", "कुल"), null, null, dr, dr], s: "total" });
  return { key: "day", title: w("Day Book", "Day Book (रोज़ की entry)"), sub: spanSay(from, to), notes: [], cols: [col("Date", "तारीख़", "day", 13), col("Particulars", "खाता", "text", 58), col("Voucher", "Voucher", "text", 12), col("No.", "नंबर", "text", 15), col("Debit", "Debit", "money", 15), col("Credit", "Credit", "money", 15)], rows };
}

/* ---------------- all accounts ---------------- */

export function trialReport(b: Books, from: string, to: string): Report {
  const all = trialByAcc(trialOf(b, from, to)), rows: ReportRow[] = [], sum = [0, 0, 0, 0, 0, 0], two = (p: number) => [p > 0 ? p : null, p < 0 ? -p : null];
  for (const g of Object.keys(GROUPS) as (keyof typeof GROUPS)[]) {
    const mine = all.filter((r) => accOf(b, r.acc).g === g && (r.open || r.close || r.dr || r.cr)); if (!mine.length) continue;
    rows.push({ c: [{ en: GROUPS[g].en, hi: GROUPS[g].hi }, null, null, null, null, null, null], s: "head" });
    for (const r of mine) { const c = [...two(r.open), r.dr || null, r.cr || null, ...two(r.close)]; c.forEach((p, i) => { sum[i] += p ?? 0; }); rows.push({ c: [sayAcc(b)(r.acc), ...c], in: 1, acc: r.acc }); }
  }
  rows.push({ c: [w("Total", "कुल"), ...sum], s: "total" });
  return { key: "trial", title: w("Trial Balance", "Trial Balance (सब खाते)"), sub: spanSay(from, to), notes: [w("The goods left at the end are not in this list: they come in with the profit and loss and the balance sheet.", "आख़िर में बचा माल इस list में नहीं है: वह मुनाफ़ा-नुक़सान और balance sheet में जुड़ता है।")], cols: [col("Account", "खाता", "text", 40), col("Opening Dr", "शुरू में Dr", "money", 15), col("Opening Cr", "शुरू में Cr", "money", 15), col("Debit", "Debit", "money", 15), col("Credit", "Credit", "money", 15), col("Closing Dr", "आख़िर में Dr", "money", 15), col("Closing Cr", "आख़िर में Cr", "money", 15)], rows };
}

/** An account with a page for each person: all of them, what they owed, what moved, what they owe. */
export function peopleReport(b: Books, acc: string, from: string, to: string): Report {
  const a = accOf(b, acc), all = trialOf(b, from, to).filter((r) => r.acc === acc && (r.open || r.dr || r.cr || r.close)).sort((x, y) => Math.abs(y.close) - Math.abs(x.close)), side = sideOf(acc), sum = (k: "open" | "dr" | "cr" | "close") => all.reduce((x, r) => x + r[k], 0);
  const cells = (n: Cell, phone: string, r: { open: number; dr: number; cr: number; close: number }): Cell[] => [n, phone, Math.abs(r.open), drCr(r.open), r.dr, r.cr, Math.abs(r.close), drCr(r.close)];
  return {
    key: "people", title: w(`${a.en}: every person`, `${a.hi}: हर एक का हिसाब`), sub: spanSay(from, to), notes: [],
    cols: [col("Name", "नाम", "text", 34), col("Phone", "फ़ोन", "text", 14), col("Opening", "शुरू में", "money", 15), col("", "", "text", 4), col("Debit", "Debit", "money", 15), col("Credit", "Credit", "money", 15), col("Closing", "आख़िर में", "money", 15), col("", "", "text", 4)],
    rows: [...all.map((r): ReportRow => ({ c: cells(personOf(b, acc, r.party), side ? b.parties[side].get(r.party)?.phone ?? "" : "", r), acc, party: r.party })), { c: cells(w("Total", "कुल"), "", { open: sum("open"), dr: sum("dr"), cr: sum("cr"), close: sum("close") }), s: "total" }],
  };
}

/* ---------------- goods ---------------- */

/** `said`: the value the books have for that day: the one the owner counted for a 31 March, or what the lock of the month kept. */
export function stockReport(st: Pick<StockBook, "on">, day: string, said: number | null): Report {
  const s = st.on(day), rows: ReportRow[] = s.rows.filter((r) => r.qty).sort((x, y) => y.paise - x.paise).map((r) => ({ c: [r.name, r.qty, r.qty > 0 ? Math.round(r.paise / r.qty) : null, r.paise] }));
  rows.push({ c: [w("Total", "कुल"), null, null, s.total], s: "total" });
  const notes = [w("At cost, without the GST that is taken as credit. Counted goods: first in, first out; goods with a serial number (IMEI): each at its own cost.", "लागत पर, credit में मिले GST के बिना। गिनकर रखा माल: जो पहले आया वह पहले बिका; IMEI वाला हर फ़ोन अपनी लागत पर।")];
  if (said !== null && said !== s.total) notes.push(w(`In the balance sheet stands the value that was counted and entered for this day, or kept when the month was locked: ₹${moneyText(said)}. This list is worked back from today's count.`, `Balance sheet में वह क़ीमत है जो इस दिन गिनकर लिखी गई, या महीना lock होते समय रखी गई: ₹${moneyText(said)}। यह list आज की गिनती से पीछे की ओर निकाली गई है।`));
  if (s.minus) notes.push(w(`${s.minus} kinds of goods stand below zero: sold, but never entered as bought. They count as nothing.`, `${s.minus} तरह के माल शून्य से नीचे हैं: बिके, पर ख़रीद में नहीं चढ़े। इनकी क़ीमत शून्य मानी है।`));
  return { key: "stock", title: w("Stock of goods at cost", "माल का stock, लागत पर"), sub: atSay(day), notes, cols: [col("Goods", "माल", "text", 46), col("Quantity", "कितना", "num", 10), col("Cost of one", "एक की लागत", "money", 15), col("Value", "क़ीमत", "money", 16)], rows };
}

/* ---------------- machines, furniture, vehicles ---------------- */

/** Where a class stands in the law's own list of kinds. */
const KIND_OF: Record<string, Say> = { computer: w("Computers", "Computer"), furniture: w("Furniture and fixtures", "Furniture"), office: w("Office equipment", "Office का सामान"), machine: w("Plant and equipment", "मशीन"), car: w("Vehicles", "गाड़ी"), bike: w("Vehicles", "गाड़ी"), electric: w("Vehicles", "गाड़ी"), hire: w("Vehicles", "गाड़ी"), building: w("Buildings", "Building"), factory: w("Buildings", "Building"), home: w("Buildings", "Building"), rights: w("Intangible assets", "Trademark, licence वग़ैरह") };
export type WearRow = { acc: string; name: Say; kind: Say; /** cost */ g0: number; add: number; gone: number; g1: number; /** depreciation taken off so far */ d0: number; wear: number; back: number; d1: number; /** value left */ n0: number; n1: number };
/** The value left is what the account says; the cost and what was taken off before the books are from the machine's own page. */
export function wearRows(b: Books, accounts: BookAccount[], from: string, to: string): WearRow[] {
  const open = balancesOn(b, from), list = between(b, from, to), data = new Map(accounts.filter((a) => a.kind === "asset").map((a) => [`asset:${a.id}`, a.data as unknown as AssetData])), out: WearRow[] = [];
  for (const a of b.accs.values()) {
    if (a.g !== "fixed") continue; const d = data.get(a.key), n0 = balOf(open, a.key); let add = 0, wear = 0, left = 0, sold = false;
    for (const e of list) for (const l of e.lines) if (l.acc === a.key) { if (e.src === "wear") wear -= l.p; else if (l.p > 0) add += l.p; else left -= l.p; if (e.src === "sold") sold = true; }
    if (!n0 && !add && !wear && !left) continue;
    const g0 = d && d.bought < from ? Math.max(d.cost, n0) : n0, d0 = g0 - n0, gone = sold ? g0 + add : left, back = gone - left;
    out.push({ acc: a.key, name: { en: a.en, hi: a.hi }, kind: d ? KIND_OF[d.cls] ?? KIND_OF.machine : KIND_OF.machine, g0, add, gone, g1: g0 + add - gone, d0, wear, back, d1: d0 + wear - back, n0, n1: n0 + add - wear - left });
  }
  return out;
}
export function wearReport(b: Books, accounts: BookAccount[], from: string, to: string, unit: Unit = "paise"): Report {
  const all = wearRows(b, accounts, from, to), kinds = [...new Set(["Buildings", "Plant and equipment", "Furniture and fixtures", "Vehicles", "Office equipment", "Computers", "Intangible assets"])], rows: ReportRow[] = [], F = ["g0", "add", "gone", "g1", "d0", "wear", "back", "d1", "n1", "n0"] as const, sum = (rs: WearRow[]) => F.map((f) => rs.reduce((x, r) => x + r[f], 0));
  for (const k of kinds) { const mine = all.filter((r) => r.kind.en === k); if (!mine.length) continue; rows.push({ c: [mine[0].kind, ...F.map(() => null)], s: "head" }, ...mine.map((r): ReportRow => ({ c: [r.name, ...F.map((f) => r[f])], in: 1, acc: r.acc }))); if (mine.length > 1) rows.push({ c: [w("Together", "कुल"), ...sum(mine)], s: "sum" }); }
  rows.push({ c: [w("Total", "कुल"), ...sum(all)], s: "total" });
  const m = (en: string, hi: string) => col(en, hi, "money", 13);
  return { key: "assets", title: w("Machines, furniture, vehicles and depreciation", "मशीन, furniture, गाड़ी और घिसावट"), sub: spanSay(from, to), notes: ways(accounts), unit, cols: [col("Name", "नाम", "text", 26), m("Cost at the start", "शुरू में लागत"), m("Bought", "ख़रीदी"), m("Sold", "बेची"), m("Cost at the end", "आख़िर में लागत"), m("Depreciation until the start", "पहले की घिसावट"), m("Depreciation of the period", "इन दिनों की घिसावट"), m("Depreciation on what was sold", "बेची चीज़ की घिसावट"), m("Depreciation until the end", "कुल घिसावट"), m("Value at the end", "अब की क़ीमत"), m("Value at the start", "शुरू की क़ीमत")], rows };
}
const WAYS: Record<AssetData["way"], Say> = { it: w("on the value left, at the income-tax rates", "बची क़ीमत पर, income tax की दर से"), wdv: w("on the value left, over the useful life", "बची क़ीमत पर, चीज़ की उम्र के हिसाब से"), slm: w("in equal parts over the useful life", "हर साल बराबर, चीज़ की उम्र के हिसाब से") };
/** How depreciation is worked out here, with the classes and their rate or years. */
export function ways(accounts: BookAccount[]): Say[] {
  const by = new Map<string, Map<string, Say>>();
  for (const a of accounts) { if (a.kind !== "asset") continue; const d = a.data as unknown as AssetData, c = ASSET_CLASSES.find((x) => x.key === d.cls), m = by.get(d.way) ?? new Map<string, Say>(), much = d.way === "slm" ? w(`${d.life} years`, `${d.life} साल`) : w(`${d.bp / 100}%`, `${d.bp / 100}%`); m.set(`${d.cls}${much.en}`, w(`${c?.en ?? d.cls} ${much.en}`, `${c?.hi ?? d.cls} ${much.hi}`)); by.set(d.way, m); }
  return [...by].map(([way, m]) => { const s = WAYS[way as AssetData["way"]], l = [...m.values()]; return w(`Depreciation ${s.en}: ${l.map((x) => x.en).join("; ")}.`, `घिसावट ${s.hi}: ${l.map((x) => x.hi).join("; ")}।`); });
}

/* ---------------- who owes how long ---------------- */

export function agesReport(a: Ages, key: "customers" | "suppliers", unit: Unit = "paise"): Report {
  const c = key === "customers", rows: ReportRow[] = a.rows.map((r) => ({ c: [r.name, r.phone, r.total, ...r.parts], acc: key, party: r.party })); rows.push({ c: [w("Total", "कुल"), null, a.total, ...a.parts], s: "total" });
  return {
    key: c ? "owed" : "owing", title: c ? w("Customers who owe, by age", "ग्राहकों से लेना, कितने दिन से") : w("Suppliers to pay, by age", "सप्लायर को देना, कितने दिन से"), sub: atSay(a.day), unit, rows,
    cols: [col("Name", "नाम", "text", 30), col("Phone", "फ़ोन", "text", 14), col("Total", "कुल", "money", 15), ...AGES.map((s) => col(s.en, s.hi, "money", 14))],
    notes: [w("Counted from the date of the bill. Money received or paid without a bill's name is taken off the oldest bill first.", "बिल की तारीख़ से गिना है। जो पैसा बिना बिल बताए आया या गया, वह सबसे पुराने बिल में से घटाया है।")],
  };
}
/** The same, bill by bill. */
export function openReport(a: Ages, key: "customers" | "suppliers"): Report {
  const rows: ReportRow[] = []; for (const r of a.rows) for (const d of r.docs) rows.push({ c: [r.name, r.phone, d.no || w("Balance from before the books", "किताब शुरू होने से पहले का"), d.day, Math.round((Date.parse(a.day) - Date.parse(d.day)) / 86400_000), d.left], href: d.href }); rows.push({ c: [w("Total", "कुल"), null, null, null, null, a.total], s: "total" });
  return { key: "open", title: key === "customers" ? w("Open bills of customers", "ग्राहकों के बाक़ी बिल") : w("Open bills of suppliers", "सप्लायर के बाक़ी बिल"), sub: atSay(a.day), notes: [], rows, cols: [col("Name", "नाम", "text", 30), col("Phone", "फ़ोन", "text", 14), col("Bill", "बिल", "text", 20), col("Date", "तारीख़", "day", 13), col("Days", "दिन", "num", 8), col("Still open", "बाक़ी", "money", 15)] };
}

/* ---------------- balance sheet, profit and loss, notes ---------------- */

const wasBs = (f: Final): Column[] => (f.was.bs ? [{ ...atSay(f.was.to), k: "money", w: 17 }] : []), wasPl = (f: Final): Column[] => { const s = spanSay(f.was.from, f.was.to); return f.was.pl === "none" ? [] : [{ ...(f.was.part || f.from.slice(5) !== "04-01" ? s : w(`Year ended ${daySay(f.was.to).en}`, `${daySay(f.was.to).hi} तक का साल`)), k: "money", w: 17 }]; };
const nowPl = (f: Final): Say => (f.from.slice(5) === "04-01" && f.to.slice(5) === "03-31" ? w(`Year ended ${daySay(f.to).en}`, `${daySay(f.to).hi} तक का साल`) : spanSay(f.from, f.to));
const STYLE: Partial<Record<FRow["s"], ReportRow["s"]>> = { big: "head", part: "head", head: "head", sum: "sum", total: "total" };
function statement(rows: FRow[], was: boolean, unit: Unit): ReportRow[] {
  // Earnings per share stay in rupees and paise, whatever the unit of the paper is.
  const cell = (r: FRow, p: number | null) => (r.raw && p && unit !== "paise" ? moneyText(p) : p);
  return rows.map((r) => ({ c: [r.ref, r.name, r.note ? String(r.note) : null, cell(r, r.now), ...(was ? [cell(r, r.was)] : [])], ...(STYLE[r.s] ? { s: STYLE[r.s] } : {}), ...(r.in ? { in: r.in } : {}) }));
}
/** The balance sheet, the profit and loss, and the notes to both. Amounts are already rounded for `unit` (finalAccounts' `q`). */
export function finalReports(f: Final, unit: Unit): Report[] {
  const a = wasBs(f), p = wasPl(f), one = (en: string, hi: string, sub: Say, now: Say, was: Column[], rows: FRow[], key: string): Report => ({ key, title: w(en, hi), sub, unit, notes: [], cols: [col("", "", "text", 6), col("Particulars", "क्या", "text", 58), col("Note", "Note", "text", 6), { ...now, k: "money", w: 17 }, ...was], rows: statement(rows, was.length > 0, unit) });
  const notes: ReportRow[] = [];
  for (const [rows, was] of [[f.bs, a.length > 0], [f.pl, p.length > 0]] as [FRow[], boolean][]) for (const r of rows) {
    if (!r.note || !r.kids) continue; const cell = (k: Pick<FKid, "now" | "was">) => [k.now, was ? k.was : null];
    const due = r.at === "payables" || r.at === "msme"; notes.push({ c: [String(r.note), due && /^total/.test(r.name.en) ? w(`Trade payables: ${r.name.en}`, `सप्लायर को देना: ${r.name.hi}`) : r.name, null, null], s: "head" });
    for (const k of r.kids) { if (k.sub?.length) { notes.push({ c: [null, k.name, null, null], in: 1, s: "small", ...(k.acc ? { acc: k.acc } : {}) }); for (const s of k.sub) notes.push({ c: [null, s.name, ...cell(s)], in: 2 }); notes.push({ c: [null, k.name, ...cell(k)], in: 1, s: "sum" }); } else notes.push({ c: [null, k.name, ...cell(k)], in: 1, ...(k.acc ? { acc: k.acc } : {}) }); }
    if (r.kids.length > 1) notes.push({ c: [null, w("Total", "कुल"), ...cell(r)], s: "sum" });
  }
  return [
    one("Balance Sheet", "Balance Sheet", atSay(f.to), atSay(f.to), a, f.bs, "bs"), one("Statement of Profit and Loss", "मुनाफ़ा-नुक़सान (Profit and Loss)", nowPl(f), nowPl(f), p, f.pl, "pl"),
    { key: "notes", title: w("Notes to the accounts", "Notes (हर लाइन किससे बनी)"), sub: spanSay(f.from, f.to), unit, notes: [], cols: [col("Note", "Note", "text", 6), col("Particulars", "क्या", "text", 58), col("This year", "इस साल", "money", 17), col("Last year", "पिछला साल", "money", 17)], rows: notes },
  ];
}
/** How the accounts are made, as the app really does it: note 1 of the printed statements. In English only, like every file. */
export function basisNotes(f: Final, accounts: BookAccount[], typedStock: boolean): string[] {
  return [
    `These accounts are prepared by the business from its own records, on the accrual basis and at historical cost. A sale counts on the day of its bill, a purchase on the date of the supplier's bill, an expense on the day written for it and a salary in the month it was earned.`,
    `Goods are valued at cost, without the GST that is taken as credit: counted goods first in, first out, goods with a serial number each at its own cost.${typedStock ? " The value at the end of the year is the one counted and entered by the business." : ""} Goods that can only be sold below their cost have to be written down by the business.`,
    ...(accounts.some((a) => a.kind === "asset") ? [`Machines, furniture and vehicles stand at cost less depreciation. ${ways(accounts).map((s) => s.en).join(" ")}`] : []),
    `GST collected from customers and GST that can be taken as credit are not part of sales and purchases. GST without credit is part of the cost.`,
    `Of a loan with instalments, the part to be paid back within twelve months of the balance sheet date is shown as short-term.`,
    `Not worked out by the app, to be added where needed: gratuity and leave of the staff, deferred tax, doubtful debts, and claims or guarantees against the business.`,
    ...[...(f.from.slice(5) === "04-01" ? [] : [f.from]), ...(f.was.part ? [f.was.from] : [])].map((d) => `The books in the app begin on ${daySay(d).en}: what was sold and spent before that day is not in the profit and loss of that year.`),
    ...(f.was.pl === "typed" ? [`Last year's profit and loss is from before the books in the app; its figures were typed in by the business.`] : []),
  ];
}
