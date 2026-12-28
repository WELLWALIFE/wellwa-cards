// A bank statement out of the rows of a file (lib/sheet-read.ts), whichever bank it is from: the columns are found by their headings, not
// by a list of banks. The statement checks itself: it prints the balance after every line, so each amount must lead from one balance to the
// next; that also tells which way the dates run, and which side an amount is on when the file does not say. Then: which of its lines are
// new, when some of the days were read in before. Pure; money in paise, plus = came in. Tested in books-bank-read.test.mjs.
import { addDays, isDay } from "@/lib/books-assets";

export type Cell = string | number;
export type SheetIn = { name: string; rows: Cell[][] };

/* ---------------- a date, an amount ---------------- */

/** "turned": an American Excel had the bank's file open. It takes "01/12/2026" for 12 January and leaves "13/12/2026" as a text. */
export type DayWay = "dmy" | "mdy" | "turned";
const MONTH: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/** "01/04/2026", "1-Apr-26", "01 APR 2026", "2026-04-01 10:05:00" → "2026-04-01"; "" when it is no date. `serial`: a bare number is Excel's day number. */
export function dayIn(c: Cell | undefined, way: DayWay = "dmy", serial = false): string {
  if (typeof c === "number") return serial && c > 36_000 && c < 61_000 ? addDays("1899-12-30", Math.floor(c)) : "";
  const s = (c ?? "").trim(), make = (y: string, m: number | string, d: string) => { const day = `${y.length === 2 ? `20${y}` : y}-${String(m).padStart(2, "0")}-${d.padStart(2, "0")}`; return isDay(day) ? day : ""; };
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s); if (m) return way === "turned" ? make(m[1], m[3], m[2]) : make(m[1], m[2], m[3]);
  m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})(?!\d)/.exec(s); if (m) return way === "mdy" ? make(m[3], m[1], m[2]) : make(m[3], m[2], m[1]);
  m = /^(\d{1,2})(?:st|nd|rd|th)?[-/., ]*([a-z]{3,9})[-/., ']*(\d{4}|\d{2})(?!\d)/i.exec(s); if (m) return make(m[3], MONTH[m[2].slice(0, 3).toLowerCase()] ?? 0, m[1]);
  m = /^([a-z]{3,9})[-/. ]*(\d{1,2})(?:st|nd|rd|th)?[-/., ]+(\d{4}|\d{2})(?!\d)/i.exec(s); if (m) return make(m[3], MONTH[m[1].slice(0, 3).toLowerCase()] ?? 0, m[2]);
  m = /^(20\d{2})(\d{2})(\d{2})$/.exec(s); return m ? make(m[1], m[2], m[3]) : "";
}
/** "1,23,456.50", "₹ 500", "500.00 Dr", "(500.00)", "Cr 20" → paise, with the side the cell itself says (-1 = out). null = no amount. */
export function amountIn(c: Cell | undefined): { p: number; side: -1 | 0 | 1 } | null {
  if (typeof c === "number") return Number.isFinite(c) && Math.abs(c) < 1e13 ? { p: Math.round(c * 100), side: 0 } : null;
  let s = (c ?? "").replace(/[\s\u00a0]+/g, " ").trim(); if (!/\d/.test(s)) return null;
  let side: -1 | 0 | 1 = 0; const mark = (m: string) => { side = /^d/i.test(m) ? -1 : 1; return ""; };
  s = s.replace(/₹|\binr\b|\brs\b\.?/gi, "").trim().replace(/[([\s]*\b(dr|cr|debit|credit)\b\.?\s*[)\]]?$/i, (_, m: string) => mark(m)).replace(/^(dr|cr)\b\.?\s*/i, (_, m: string) => mark(m)).trim();
  s = s.replace(/(\d)(dr|cr)\.?$/i, (_, d: string, m: string) => d + mark(m));
  const m = /^([(+-]?)\s*(\d[\d,]*|(?=\.\d))(?:\.(\d*))?\s*([)-]?)$/.exec(s); if (!m) return null;
  const whole = Number(m[2].replace(/,/g, "") || "0"), part = `${m[3] ?? ""}000`; if (whole > 1e13) return null;
  const p = whole * 100 + Number(part.slice(0, 2)) + (Number(part[2]) >= 5 ? 1 : 0); return { p: m[1] === "-" || m[1] === "(" || m[4] === "-" ? -p : p, side };
}

/* ---------------- the columns ---------------- */

export type ColKey = "day" | "vday" | "text" | "ref" | "out" | "in" | "amount" | "side" | "bal" | "balSide";
export type Cols = Partial<Record<ColKey, number>>;
/** What a heading says. Order matters: "Value Date" is not the day, "Cheque details" is a number, "Withdrawal (Dr) / Deposit (Cr)" is one column for both. */
export function headingOf(c: Cell | undefined): ColKey | "" {
  if (typeof c !== "string" || c.length > 70) return ""; const h = c.toLowerCase().replace(/[^a-z]+/g, " ").trim(); if (!h) return "";
  const debit = /withdraw|debit|(^| )dr( |$)|paid out|money out/.test(h), credit = /deposit|credit|(^| )cr( |$)|paid in|money in/.test(h);
  if (/^(dr|cr|debit|credit|d|c)( or)? (dr|cr|debit|credit|d|c)( (flag|indicator|type))?$/.test(h) || /^((txn|tran|transaction) )?type$/.test(h) || /^dr cr( |$)/.test(h)) return "side";
  if (/balance|^bal( |$)/.test(h)) return "bal";
  if (/^value (d|on)/.test(h)) return "vday";
  if (/(^| )(date|dt)( |$)/.test(h) && !/birth|open|report|statement|from|print|branch/.test(h)) return "day";
  if (/(^| )(chq|cheque|check|ref|refno|reference|instrument|utr|chqno)( |$)/.test(h) || /^(txn|tran|transaction) (id|no|number)$/.test(h)) return "ref";
  if (debit && credit) return "amount"; if (debit && !/card/.test(h)) return "out"; if (credit && !/card/.test(h)) return "in";
  if (/narration|description|particular|remark|detail/.test(h)) return "text";
  if (/(^| )(amount|amt)( |$)/.test(h)) return "amount";
  return "";
}
/** The columns of a heading row, or null when the row is none. */
export function colsOf(row: Cell[]): Cols | null {
  const cols: Cols = {}; let last: ColKey | "" = "";
  row.forEach((c, i) => {
    let k = headingOf(c); if (!k) return;
    // Kotak and Federal: the second "Dr / Cr" belongs to the balance beside it.
    if (k === "side" && last === "bal" && (cols.side !== undefined || cols.out !== undefined)) k = "balSide";
    if (cols[k] === undefined) cols[k] = i; last = k;
  });
  if (cols.day === undefined && cols.vday !== undefined) { cols.day = cols.vday; delete cols.vday; }
  return cols.day !== undefined && ((cols.out !== undefined && cols.in !== undefined) || cols.amount !== undefined) ? cols : null;
}

/* ---------------- the statement ---------------- */

export type BankRow = { day: string; text: string; ref: string; paise: number; /** the balance after it, as printed */ bal: number | null };
/** Between two lines the balance jumps: some lines are missing there. */
export type Hole = { after: string; before: string; paise: number };
export type Statement = {
  ok: true; sheet: number; head: number; cols: Cols; way: DayWay; rows: BankRow[]; from: string; to: string;
  /** before the first line and after the last one */ open: number | null; close: number | null;
  /** lines whose balance follows from the line before, and where it does not */ checked: number; holes: Hole[];
  /** last digits of the account number printed above */ no: string; /** rows with a date whose amount could not be read */ odd: number;
  /** day and month stood the wrong way round and were put right, or it looks so and nothing in the file proves it */ turned?: "fixed" | "maybe";
};
export type NoStatement = { ok: false; /** columns: no heading was found that names a date and an amount · none: it was found, but no line stands under it */ why: "columns" | "none"; sample: { sheet: number; name: string; at: number; rows: string[][] }[] };
/** What the owner says about the columns, when they were not found. */
export type Told = { sheet: number; head: number; cols: Cols };

const cellText = (c: Cell | undefined) => String(c ?? "").replace(/[\s\u00a0]+/g, " ").trim();
const FOOT = /^(statement summary|opening balance|closing balance|total|grand total|page \d|\*+|-{3,}|={3,}|this is a (computer|system)|end of statement|legends?\b)/i;
const BROUGHT = /opening balance|balance b ?\/? ?f|brought forward|^b\/f$/i;

export function readStatement(sheets: SheetIn[], today: string, told?: Told): Statement | NoStatement {
  let best: Statement | null = null, headed = false;
  const tries: Told[] = told ? [told] : [];
  if (!told) sheets.forEach((s, sheet) => { let n = 0; for (let head = 0; head < Math.min(s.rows.length, 400) && n < 3; head++) { const cols = colsOf(s.rows[head]); if (cols) { tries.push({ sheet, head, cols }); n++; } } });
  for (const t of tries) { const s = sheets[t.sheet]; if (!s) continue; headed = true; const got = fromRows(s.rows, t, today); if (got && (!best || got.rows.length > best.rows.length)) best = got; }
  return best ?? { ok: false, why: headed && !told ? "none" : "columns", sample: sheets.slice(0, 4).map((s, sheet) => { const at = widest(s.rows); return { sheet, name: s.name, at, rows: s.rows.slice(at, at + 8).map((r) => r.slice(0, 14).map((c) => cellText(c).slice(0, 60))) }; }) };
}
/** Where a table seems to begin: the first row as wide as most rows are. */
function widest(rows: Cell[][]): number {
  const n = rows.slice(0, 200).map((r) => r.filter((c) => c !== "").length), many = [...n].sort((a, b) => b - a)[Math.floor(Math.min(n.length, 200) / 4)] ?? 0; return Math.max(0, n.findIndex((k) => k >= Math.max(3, many - 1)));
}

type Raw = { day: string; text: string; ref: string; p: number; /** 0 = the file does not say which side */ side: -1 | 0 | 1; bal: number | null };
function fromRows(rows: Cell[][], { sheet, head, cols }: Told, today: string): Statement | null {
  if (cols.day === undefined) return null; const dayCol = cols.day, under = rows.slice(head + 1), at = (r: Cell[], k: ColKey) => (cols[k] === undefined ? undefined : r[cols[k] as number]);
  /* day first, or month first (a file saved by an Excel set to America) */
  const cells = under.map((r) => r[dayCol]).filter((c) => c !== undefined && c !== ""), serial = !cells.some((c) => typeof c === "string" && dayIn(c));
  const wayScore = (way: DayWay) => { const ds = cells.map((c) => dayIn(c, way, serial)).filter(Boolean); let up = 0, down = 0, late = 0; ds.forEach((d, i) => { if (d > today) late++; if (i && d < ds[i - 1]) down++; if (i && d > ds[i - 1]) up++; }); return ds.length * 4 - Math.min(up, down) - late * 4; };
  // Dates that are all up to the 12th beside texts that all are from the 13th on: the American Excel took what it could read its own way.
  const paid = under.filter((r) => (amountIn(at(r, "out"))?.p ?? 0) !== 0 || (amountIn(at(r, "in"))?.p ?? 0) !== 0 || (amountIn(at(r, "amount"))?.p ?? 0) !== 0).map((r) => r[dayCol]);
  const cut = (re: RegExp) => paid.flatMap((c) => { const m = typeof c === "string" ? re.exec(c.trim()) : null; return m ? [[Number(m[1]), Number(m[2])]] : []; }), whole = cut(/^\d{4}-(\d\d)-(\d\d)(?!\d)/), typed = cut(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](?:\d{4}|\d{2})(?!\d)/);
  const turned = whole.length > 0 && typed.length > 0 && whole.every(([, d]) => d <= 12) && typed.every(([d, m]) => d > 12 && m <= 12);
  // No text beside them, and every date on the same day of another month: perhaps the first days of one month.
  const maybe = !typed.length && new Set(whole.map(([m]) => m)).size > 2 && new Set(whole.map(([, d]) => d)).size === 1 && whole[0][1] <= 12;
  const way: DayWay = turned ? "turned" : wayScore("mdy") > wayScore("dmy") ? "mdy" : "dmy";
  /* a bank that prints withdrawals with a minus does it on all of them; one minus among the others is money that came back */
  const minus = (k: "out" | "in") => { let n = 0; for (const r of under) if (dayIn(r[dayCol], way, serial)) n += Math.sign(amountIn(at(r, k))?.p ?? 0); return n < 0 ? -1 : 1; }, outWay = minus("out"), inWay = minus("in");
  /* lines */
  const raw: Raw[] = []; let odd = 0, open: number | null = null, joined = false;
  for (const r of under) {
    const day = dayIn(r[dayCol], way, serial), text = cellText(at(r, "text")), ref = cellText(at(r, "ref")).replace(/^[-–0]+$|^na$/i, ""), out = amountIn(at(r, "out")), came = amountIn(at(r, "in")), one = amountIn(at(r, "amount")), b = amountIn(at(r, "bal"));
    const bSide = b && (b.side || markOf(at(r, "balSide"))), bal = b ? (bSide === -1 ? -Math.abs(b.p) : b.p) : null, moved = (out?.p ?? 0) !== 0 || (came?.p ?? 0) !== 0 || (one?.p ?? 0) !== 0;
    if (!day) {
      if (!moved && bal !== null && open === null && !raw.length && r.some((c) => BROUGHT.test(cellText(c)))) open = bal;
      // A long narration goes on in the next row, alone.
      const alone = text && !moved && bal === null && r.filter((c) => c !== "").length <= 2 && !FOOT.test(text); if (alone && raw.length && joined) { const l = raw[raw.length - 1]; if (l.text.length < 400) l.text = `${l.text} ${text}`; } else joined = false; continue;
    }
    if (!moved) { if (bal !== null && open === null && !raw.length && (BROUGHT.test(text) || r.some((c) => BROUGHT.test(cellText(c))))) open = bal; else if (day <= today && !(bal !== null && (BROUGHT.test(text) || /closing balance/i.test(text)))) odd++; joined = false; continue; }
    if (day > today) { odd++; joined = false; continue; }
    let p: number, side: -1 | 0 | 1;
    if (out || came) { p = inWay * (came?.p ?? 0) - outWay * (out?.p ?? 0); side = p < 0 ? -1 : 1; p = Math.abs(p); }
    else { const o = one as { p: number; side: -1 | 0 | 1 }; side = o.side || markOf(at(r, "side")) || (o.p < 0 ? -1 : 0); p = Math.abs(o.p); }
    if (!p) { joined = false; continue; }
    raw.push({ day, text, ref: ref === text ? "" : ref, p, side, bal }); joined = true;
  }
  if (!raw.length) return null;
  // A column of signed numbers: some have a minus, so the ones without it came in.
  if (raw.some((r) => r.side === 0) && raw.some((r) => r.side === -1) && cols.out === undefined && cols.side === undefined) for (const r of raw) if (r.side === 0) r.side = 1;
  /* the oldest line first, balances of an overdraft as minus, and the sides that only the balances tell */
  type View = { list: Raw[]; sign: 1 | -1; good: number };
  const look = (list: Raw[], sign: 1 | -1): View => { let good = 0; for (let i = 1; i < list.length; i++) { const a = list[i - 1].bal, z = list[i].bal; if (a === null || z === null) continue; const d = sign * (z - a); if (list[i].side ? d === list[i].side * list[i].p : Math.abs(d) === list[i].p) good++; } return { list, sign, good }; };
  const back = [...raw].reverse(), desc = raw[0].day > raw[raw.length - 1].day, views = [look(raw, 1), look(back, 1), look(raw, -1), look(back, -1)], most = Math.max(...views.map((v) => v.good));
  const fits = views.filter((v) => v.good === most), pick = fits.find((v) => (v.list === back) === desc && v.sign === 1) ?? fits.find((v) => (v.list === back) === desc) ?? fits[0], view = most > 0 ? pick : views[desc ? 1 : 0];
  const lines: BankRow[] = []; let prev: number | null = open;
  for (const r of view.list) {
    const bal = r.bal === null ? null : view.sign * r.bal; let side = r.side;
    if (!side && bal !== null && prev !== null) side = bal - prev === r.p ? 1 : bal - prev === -r.p ? -1 : 0;
    if (!side) { odd++; prev = bal; continue; }
    lines.push({ day: r.day, text: r.text.slice(0, 400), ref: r.ref.slice(0, 80), paise: side * r.p, bal }); prev = bal;
  }
  if (!lines.length || lines.length < odd) return null;
  /* does every balance follow from the one before? */
  let checked = 0; const holes: Hole[] = [];
  for (let i = 1; i < lines.length; i++) { const a = lines[i - 1], z = lines[i]; if (a.bal === null || z.bal === null) continue; const gap = z.bal - z.paise - a.bal; if (gap) holes.push({ after: a.day, before: z.day, paise: gap }); else checked++; }
  const days = lines.map((l) => l.day).sort(), first = lines[0];
  return { ok: true, sheet, head, cols, way, rows: lines, from: days[0], to: days[days.length - 1], open: first.bal === null ? open : first.bal - first.paise, close: lines[lines.length - 1].bal, checked, holes, no: numberIn(rows.slice(0, head)), odd, ...(turned ? { turned: "fixed" as const } : maybe ? { turned: "maybe" as const } : {}) };
}
const markOf = (c: Cell | undefined): -1 | 0 | 1 => { const s = cellText(c).toLowerCase().replace(/[^a-z]/g, ""); return /^(d|dr|debit|debited|w|wdl|withdrawal)$/.test(s) ? -1 : /^(c|cr|credit|credited|dep|deposit)$/.test(s) ? 1 : 0; };
/** The account number printed above the lines: only its last four digits are used. */
function numberIn(rows: Cell[][]): string {
  for (const r of rows.slice(0, 60)) { const m = /(?:a\s*\/\s*c|account)(?:\s*(?:no|num|number)\b)?[^0-9x*]{0,20}([\dx*][\dx* -]{6,24}\d{3})(?!\d)/i.exec(r.map(cellText).filter(Boolean).join(" ")); if (m) { const d = /(\d{3,})$/.exec(m[1].replace(/[ -]/g, "")); if (d) return d[1].slice(-4); } }
  return "";
}

/* ---------------- what is new in it ---------------- */

export type Kept = { id: string; day: string; paise: number; n: number; text: string; ref: string; bal: number | null };
/** `n` counts the lines of one day with the same amount; `seq` is the place in the file, for the order inside a day. */
export type Fresh = BankRow & { n: number; seq: number };
const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9ऀ-ॿ]+/g, "");
const near = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= 3 * 86400_000;
/** The same statement again, or one that overlaps: a line that is there already is found by its words and its balance, else by one of them,
 *  else by its number of the same amount on the same day; only what is left over is new. */
export function whatIsNew(kept: Kept[], rows: BankRow[]): { fresh: Fresh[]; same: (Kept & { seq: number; now: BankRow })[] } {
  const pool = new Map<number, Kept[]>(); for (const k of kept) { const l = pool.get(k.paise); if (l) l.push(k); else pool.set(k.paise, [k]); }
  const used = new Set<string>(), of = new Array<Kept | null>(rows.length).fill(null);
  const pass = (fits: (k: Kept, r: BankRow) => boolean) => rows.forEach((r, i) => { if (of[i]) return; const k = pool.get(r.paise)?.find((x) => !used.has(x.id) && fits(x, r)); if (k) { used.add(k.id); of[i] = k; } });
  const words = (x: { text: string; ref: string }) => letters(x.text + x.ref), bal = (k: Kept, r: BankRow) => k.bal !== null && k.bal === r.bal;
  pass((k, r) => k.day === r.day && bal(k, r) && words(k) === words(r));
  pass((k, r) => k.day === r.day && words(k) === words(r));
  pass((k, r) => k.day === r.day && bal(k, r));
  // One file shows the day of the payment, another the day it was booked.
  pass((k, r) => near(k.day, r.day) && bal(k, r) && words(k) === words(r) && words(r).length > 9);
  // Two numbers that are both there and differ are two payments; else the count of the day decides. Not on the file's first day: it may
  // begin in the middle of it, and then a line with another balance and other words is another payment.
  const first = rows.reduce((a, r) => (!a || r.day < a ? r.day : a), "");
  pass((k, r) => k.day === r.day && !(letters(k.ref).length > 5 && letters(r.ref).length > 5 && letters(k.ref) !== letters(r.ref)) && !(r.day === first && k.bal !== null && r.bal !== null));
  const top = new Map<string, number>(); for (const k of kept) { const key = `${k.day}:${k.paise}`; top.set(key, Math.max(top.get(key) ?? 0, k.n)); }
  const fresh: Fresh[] = [], same: (Kept & { seq: number; now: BankRow })[] = [];
  rows.forEach((r, seq) => { const k = of[seq]; if (k) { same.push({ ...k, seq, now: r }); return; } const key = `${r.day}:${r.paise}`, n = (top.get(key) ?? 0) + 1; top.set(key, n); fresh.push({ ...r, n, seq }); });
  return { fresh, same };
}
