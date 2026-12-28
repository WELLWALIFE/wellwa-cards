import "server-only";
// The bank statement, the part that writes (docs/ca-books.md). A line that is in the books already is only tied to its entry; one that is
// not is written where the app keeps such money (an expense into Expenses, a customer's money on the bills, a supplier's on the purchases),
// else as an entry of the books. What a line did is kept with it, so it can be taken back as a whole. Proposals: lib/books-bank.ts.
import { restAsService } from "@/lib/poster-server";
import { buildBooks, COUNTER, isMoneyAcc, MOVABLE, OWN_ACCS, sideOf, type Acc, type BankData, type Say, type VoucherKind, type VoucherLine } from "@/lib/books";
import { addDays } from "@/lib/books-assets";
import { bankKey, checkLinks, isOpen, moneyFor, ruleWords, saidIn, takenBy, type ChequeIn, type LineData, type LineState, type Link, type Money, type Rule } from "@/lib/books-bank";
import { whatIsNew, type BankRow, type Statement } from "@/lib/books-bank-read";
import { loanCuts, plainWords, type Do, type FileView, type KeptLine, type Make } from "@/lib/books-bank-view";
import { C_COLS, chequeById, clearCheque, giveTo, setCheque, takeFrom, type Cheque, type Desk, type Once } from "@/lib/books-dues";
import { allRows, cancelVoucher, list, loadBooks, nowIso, saveSpend, saveVoucher, setMoves, type By, type Head, type Loaded } from "@/lib/books-server";
import { lockedPaper } from "@/lib/books-locks";
import { sameUpTo } from "@/lib/books-months";
import { cleanWho, isSay, isSpend } from "@/lib/books-setup";
import { BILL_COLS, type BillRow, type MsSetup } from "@/lib/mobile";
import { withTotals } from "@/lib/mobile-server";
import { usedOf, type PaperRow } from "@/lib/papers";
import { cancelPaper, paperById } from "@/lib/papers-server";

type Row = { id: string; account: string; day: string; paise: number; n: number; seq: number; text: string; ref: string; bal_paise: number | null; state: LineState; money: Link[]; data: LineData | null; file_id: string | null; done_by_name: string; done_at: string | null };
const L_COLS = "id,account,day,paise,n,seq,text,ref,bal_paise,state,money,data,file_id,done_by_name,done_at";
const lineOf = (r: Row): KeptLine => ({ id: r.id, account: r.account, day: r.day, seq: r.seq, n: r.n, paise: r.paise, text: r.text, ref: r.ref, bal: r.bal_paise, state: r.state, money: Array.isArray(r.money) ? r.money : [], data: r.data ?? {}, file: r.file_id, by: r.done_by_name, at: r.done_at });
const UNIQUE = "ms_bank_lines?on_conflict=owner_id,account,day,paise,n", QUIET = { Prefer: "return=minimal" }, TELL = { Prefer: "return=representation" };
const say = (en: string, hi: string): Say => ({ en, hi });
const CHANGED = say("Something changed a moment ago. Look again.", "अभी-अभी कुछ बदला है। दोबारा देखें।"), NOT_SAVED = say("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।");

/* ---------------- reading ---------------- */

/** How many lines are still to settle, for the line on the overview; 1000 stands for "1000 or more". */
export const openCount = async (o: string, begin: string) => list(await restAsService<{ id: string }[]>(`ms_bank_lines?owner_id=eq.${o}&state=in.(open,busy)&day=gte.${begin}&select=id&limit=1000`)).length;
export async function bankLines(o: string, begin: string): Promise<KeptLine[] | null> { const r = await allRows<Row>(`ms_bank_lines?owner_id=eq.${o}&day=gte.${begin}&select=${L_COLS}&order=day,seq,id`); return r && r.map(lineOf); }
export const rulesOf = async (o: string): Promise<Rule[]> => list(await restAsService<Rule[]>(`ms_book_rules?owner_id=eq.${o}&select=side,words,acc,party,name,phone&order=updated_at.desc&limit=1000`));
export const chequesOf = async (o: string): Promise<ChequeIn[]> => list(await restAsService<Cheque[]>(`ms_book_cheques?owner_id=eq.${o}&state=in.(waiting,bounced)&select=${C_COLS}&order=day&limit=500`));
export type Bank = { x: Loaded; lines: KeptLine[] };
/** The books and every line of the statements, those whose entry is gone marked as open again. */
export async function loadBank(o: string, ms: MsSetup, today: string, had?: Head): Promise<Bank | "off" | null> {
  const [x, lines] = await Promise.all([loadBooks(o, ms, today, had), bankLines(o, had?.setup.begin ?? "2000-01-01")]);
  if (x === "off") return "off"; if (!x || !lines) return null; const begin = x.head.setup.begin; return { x, lines: checkLinks(x.b, lines.filter((l) => l.day >= begin)) as KeptLine[] };
}

/* ---------------- a statement that was read ---------------- */

export type FileRow = FileView;
export const F_COLS = "id,account,name,from_day,to_day,open_paise,close_paise,lines,added,created_by_name,created_at";
type Plan = { rows: BankRow[]; /** lines of before the books begin */ before: number; news: ReturnType<typeof whatIsNew>; open: number | null; close: number | null };
/** What of it is new. Nothing is written. */
export async function planStatement(o: string, account: string, begin: string, s: Statement): Promise<Plan | null> {
  const rows = s.rows.filter((r) => r.day >= begin), before = s.rows.length - rows.length, first = rows[0]; if (!first) return { rows, before, news: { fresh: [], same: [] }, open: null, close: s.close };
  const kept = await allRows<Row>(`ms_bank_lines?owner_id=eq.${o}&account=eq.${account}&day=gte.${addDays(rows[0].day, -4)}&day=lte.${addDays(rows[rows.length - 1].day, 4)}&select=${L_COLS}&order=day,seq,id`); if (!kept) return null;
  return { rows, before, news: whatIsNew(kept.map(lineOf), rows), open: before ? (first.bal === null ? null : first.bal - first.paise) : s.open, close: s.close };
}
/** Keeps the new lines; read in twice, nothing is added. Either all of them are kept or none. */
export async function addStatement(d: Pick<Desk, "o" | "access" | "head">, account: string, name: string, s: Statement): Promise<{ added: number; same: number; before: number } | null> {
  const { o } = d, plan = await planStatement(o, account, d.head.setup.begin, s); if (!plan) return null; const { rows, before, news: { fresh, same } } = plan;
  if (fresh.length) {
    const file = list(await restAsService<{ id: string }[]>("ms_bank_files?select=id", { method: "POST", headers: TELL, body: JSON.stringify({ owner_id: o, account, name: name.replace(/\s+/g, " ").trim().slice(0, 120), from_day: rows[0].day, to_day: rows[rows.length - 1].day, open_paise: plan.open, close_paise: plan.close, lines: rows.length, added: fresh.length, created_by_name: d.access.name }) }))[0]; if (!file) return null;
    const put = fresh.map((r) => ({ owner_id: o, account, file_id: file.id, day: r.day, paise: r.paise, n: r.n, seq: r.seq, text: r.text.slice(0, 400), ref: r.ref.slice(0, 80), bal_paise: r.bal }));
    for (let i = 0; i < put.length; i += 500) if (!(await restAsService(UNIQUE, { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(put.slice(i, i + 500)) })).ok) {
      await restAsService(`ms_bank_lines?owner_id=eq.${o}&file_id=eq.${file.id}`, { method: "DELETE", headers: QUIET }); await restAsService(`ms_bank_files?owner_id=eq.${o}&id=eq.${file.id}`, { method: "DELETE", headers: QUIET }); return null;
    }
  }
  // The order inside a day and the printed balance follow the file read last; everything else of a known line stays as it is.
  const moved = same.filter((k) => fresh.length > 0 || k.bal === null).map((k) => ({ owner_id: o, account, day: k.day, paise: k.paise, n: k.n, seq: k.seq, bal_paise: k.now.bal ?? k.bal }));
  for (let i = 0; i < moved.length; i += 500) await restAsService(UNIQUE, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(moved.slice(i, i + 500)) });
  // The file names its account: its last digits are kept, so that the next file of another bank is noticed.
  const own = d.head.accounts.find((a) => a.id === account), data = (own?.data ?? {}) as Partial<BankData>;
  if (own && s.no && !data.last) await restAsService(`ms_book_accounts?id=eq.${account}&owner_id=eq.${o}`, { method: "PATCH", headers: QUIET, body: JSON.stringify({ data: { ...data, last: s.no }, updated_at: nowIso() }) });
  return { added: fresh.length, same: same.length, before };
}
/** A statement read in by mistake. Lines that are settled have to be taken back first. */
export async function dropFile(o: string, id: string): Promise<true | Say> {
  const busy = list(await restAsService<{ id: string }[]>(`ms_bank_lines?owner_id=eq.${o}&file_id=eq.${id}&state=in.(done,busy)&select=id&limit=1000`)).length;
  if (busy) return say(`${busy} lines of it are settled. Take them back first, under Done.`, `इसकी ${busy} lines तय हो चुकी हैं। पहले "हो गई" में जाकर उन्हें वापस लें।`);
  if (!(await restAsService(`ms_bank_lines?owner_id=eq.${o}&file_id=eq.${id}&state=in.(open,skip)`, { method: "DELETE", headers: QUIET })).ok) return NOT_SAVED;
  return (await restAsService(`ms_bank_files?owner_id=eq.${o}&id=eq.${id}`, { method: "DELETE", headers: QUIET })).ok || NOT_SAVED;
}

/* ---------------- settling lines ---------------- */

const patch = async (o: string, l: Pick<KeptLine, "id">, from: string, row: Record<string, unknown>) => list(await restAsService<{ id: string }[]>(`ms_bank_lines?id=eq.${l.id}&owner_id=eq.${o}&${from}&select=id`, { method: "PATCH", headers: TELL, body: JSON.stringify(row) })).length > 0;
/** Somebody is writing it right now; after three minutes that attempt is taken as broken off. */
const stale = () => new Date(Date.now() - 180_000).toISOString();
const fromState = (l: KeptLine) => (l.state === "busy" ? `state=eq.busy&done_at=lt.${encodeURIComponent(stale())}` : `state=eq.${l.state}`);
/** A line that did something before gets another number, so that a cancelled entry is not found again as "the same tap". */
const clientOf = (l: KeptLine) => `b${l.id.replace(/-/g, "")}.${l.data.tries ?? 0}`;
const WAY_MODE = { upi: "upi", card: "card", cheque: "cheque", bank: "bank", cash: "bank", "": "bank" } as const;

export type Result = { done: string[]; failed: { line: string; why: Say }[] };
/** One round of settling: what the books have, what is used up in this round, and the small writes every kind of line needs. */
class Round {
  readonly done: string[] = []; /** lines that are only tied to an entry: written together at the end */ readonly plain: { l: KeptLine; money: Link[]; moved: Record<string, string | null> }[] = [];
  readonly by: By; readonly byId: Map<string, KeptLine>; readonly moves: Map<string, string>; readonly loans: ReturnType<typeof loanCuts>;
  private readonly taken: ReturnType<typeof takenBy>; private readonly pools = new Map<string, Map<string, Money>>(); private once: Once | null;
  constructor(readonly d: Desk, readonly bank: Bank) { this.by = { id: d.scope.userId, name: d.access.name, ca: false }; this.byId = new Map(bank.lines.map((l) => [l.id, l])); this.moves = new Map(Object.entries(d.head.moves)); this.taken = takenBy(bank.lines); this.loans = loanCuts(bank.x.b, bank.x.facts.vouchers, d.head.accounts); this.once = { all: bank.x, open: new Map() }; }
  get b() { return this.bank.x.b; }
  /** The books for a payment on bills or purchases, read once for the whole round; after something was taken back they are read again. */
  async books(): Promise<Once | null> { if (!this.once) { const all = await loadBooks(this.d.o, this.d.setup, this.d.today, this.d.head); this.once = all && all !== "off" ? { all, open: new Map() } : null; } return this.once; }
  changed() { this.once = null; }
  /** In a locked month nothing is written any more, and no payment gets another account. */
  shut(day: string): Say | null { const to = this.d.head.locks.to; return to && day <= to ? lockedPaper(day) : null; }
  stamp() { return { done_by_name: this.d.access.name, done_at: nowIso() }; }
  /** What is still free of the books' money, for one bank account. */
  pool(account: string) { let m = this.pools.get(account); if (!m) { m = new Map(moneyFor(this.b, account, this.taken).map((x) => [x.id, x])); this.pools.set(account, m); } return m; }
  patch(l: Pick<KeptLine, "id">, from: string, row: Record<string, unknown>) { return patch(this.d.o, l, from, row); }
  claim(l: KeptLine) { return this.patch(l, fromState(l), { state: "busy", ...this.stamp() }); }
  /** It did not work: open again, with the next number when something had been written. */
  free(l: KeptLine, wrote: boolean) { return this.patch(l, "state=eq.busy", { state: "open", money: [], data: { tries: (l.data.tries ?? 0) + (wrote ? 1 : 0) } }); }
  async finish(l: KeptLine, money: Link[], data: LineData): Promise<Say | null> { if (!(await this.patch(l, "state=eq.busy", { state: "done", money, data: { ...triesOf(l), ...data }, ...this.stamp() }))) return NOT_SAVED; this.done.push(l.id); return null; }
  voucher(l: KeptLine, kind: VoucherKind, lines: VoucherLine[], who = "", about = "") { return saveVoucher(this.d.o, { kind, day: l.day, lines: [...lines].sort((x, y) => y.p - x.p), who, about, ref: refOf(l), client_id: clientOf(l) }, this.by, "bank"); }
}
const triesOf = (l: KeptLine) => (l.data.tries ? { tries: l.data.tries } : {});
const refOf = (l: KeptLine) => (l.ref || saidIn(l.text).digits.sort((x, y) => y.length - x.length)[0] || "").slice(0, 40);
const PICK_REST = say("Choose where the difference belongs.", "चुनें कि फ़र्क़ किस बात का है।"), PICK = say("Choose what it is.", "चुनें कि यह किस बात का है।");

/** Settles lines one after the other, so that two of them never take the same payment. What cannot be done says why; the others go on. */
export async function settle(d: Desk, bank: Bank, items: Do[]): Promise<Result> {
  const r = new Round(d, bank), failed: Result["failed"] = [];
  for (const item of items) { const why = await one(r, item); if (why) failed.push({ line: item.line, why }); }
  failed.push(...(await tieAll(r))); return { done: r.done, failed };
}
async function one(r: Round, item: Do): Promise<Say | null> {
  let l = r.byId.get(item.line); if (!l) return say("This line was not found.", "यह line नहीं मिली।");
  if (!isOpen(l) || r.done.includes(l.id) || r.plain.some((p) => p.l.id === item.line)) return say("This line is settled already.", "यह line पहले ही तय हो चुकी है।");
  // Its entry was cancelled or changed: what the line had written besides it goes first.
  if (l.lost) { const why = await takeBack(r.d, l, r.bank.x); if (why) return why; r.changed(); l = { ...l, state: "open", money: [], data: { tries: (l.data.tries ?? 0) + 1 }, lost: undefined }; r.byId.set(l.id, l); }
  if (item.skip) return leaveOut(r, l, item.pair); if (item.same) return tie(r, l, item.same, item.rest ?? ""); if (item.cheque) return pass(r, l, item.cheque); return item.make ? write(r, l, item.make, !!item.remember) : PICK;
}

/** Not for the books; with a pair, money that went out and came back. */
async function leaveOut(r: Round, l: KeptLine, pair: string | undefined): Promise<Say | null> {
  const twin = pair ? r.byId.get(pair) : undefined; if (pair && (!twin || !isOpen(twin) || twin.lost || twin.account !== l.account || twin.paise + l.paise !== 0)) return CHANGED;
  const put = (x: KeptLine, other?: string) => r.patch(x, fromState(x), { state: "skip", money: [], data: { ...triesOf(x), ...(other ? { pair: other } : {}) }, ...r.stamp() });
  if (!(await put(l, twin?.id))) return CHANGED; r.done.push(l.id);
  if (twin && (await put(twin, l.id))) { r.done.push(twin.id); r.byId.set(twin.id, { ...twin, state: "skip" }); } return null;
}

/** It is in the books already. `rest`: the account for a difference, or "more" when the rest comes in another line. */
async function tie(r: Round, l: KeptLine, ids: string[], rest: string): Promise<Say | null> {
  const key = bankKey(l.account), pool = r.pool(l.account), found = [...new Set(ids)].map((id) => pool.get(id)), rows = found.filter((m): m is Money => !!m); if (!rows.length || rows.length < found.length) return CHANGED;
  const way = rows.filter((m) => m.how === "way"), here = rows.filter((m) => m.how !== "way"), sum = rows.reduce((a, m) => a + m.p, 0), part = rest === "more" && sum !== l.paise, gap = part ? 0 : l.paise - sum;
  if (part && (way.length > 0 || Math.abs(sum) < Math.abs(l.paise) || rows.some((m) => m.p > 0 !== l.paise > 0))) return say("These come to less than the line. Choose where the difference belongs.", "ये मिलाकर line से कम हैं। चुनें कि फ़र्क़ किस बात का है।");
  const to = gap ? r.b.accs.get(rest) : undefined; if (gap && (!to || to.off || to.key === key || sideOf(to.key) || OWN_ACCS.includes(to.key))) return PICK_REST;
  const other = here.find((m) => m.on !== key && r.shut(m.day)), stop = other ? r.shut(other.day) : way.length || to ? r.shut(l.day) : null; if (stop) return stop;
  const money = part ? partOf(rows, l.paise) : here.map((m) => ({ id: m.id, p: m.p }));
  // From now on the payment stands on this bank, whatever is set up later for its mode: the bank has shown it.
  const moved = Object.fromEntries(here.filter((m) => MOVABLE.has(m.src) && r.moves.get(m.id) !== key).map((m) => [m.id, r.moves.get(m.id) ?? null]));
  if (way.length || to) { const why = await arrive(r, l, { way, gap, to: to?.key ?? "", money, moved }); if (why) return why; } else r.plain.push({ l, money, moved });
  for (const m of money) { const x = pool.get(m.id), left = x ? x.p - m.p : 0; if (x && left) pool.set(m.id, { ...x, p: left }); else pool.delete(m.id); }
  for (const m of way) pool.delete(m.id); for (const id of Object.keys(moved)) r.moves.set(id, key); return null;
}
function partOf(rows: Money[], paise: number): Link[] { const out: Link[] = []; let need = Math.abs(paise); for (const m of rows) { const p = Math.min(need, Math.abs(m.p)); if (p) out.push({ id: m.id, p: Math.sign(paise) * p }); need -= p; } return out; }
/** Money that was on its way arrives, less what was kept back; a difference alone gets an entry of its own. */
async function arrive(r: Round, l: KeptLine, x: { way: Money[]; gap: number; to: string; money: Link[]; moved: Record<string, string | null> }): Promise<Say | null> {
  const { o, access } = r.d, key = bankKey(l.account), from = new Map<string, number>(); if (!(await r.claim(l))) return CHANGED;
  for (const m of x.way) from.set(m.on, (from.get(m.on) ?? 0) + m.p); const p = x.way.reduce((a, m) => a + m.p, 0) + x.gap;
  const v = await r.voucher(l, p < 0 ? "payment" : "receipt", [...(p ? [{ acc: key, p }] : []), ...[...from].map(([acc, s]) => ({ acc, p: -s })), ...(x.gap ? [{ acc: x.to, p: -x.gap }] : [])]), ids = Object.keys(x.moved);
  if (!v) { await r.free(l, false); return NOT_SAVED; }
  if (ids.length && !(await setMoves(o, ids.map((id) => ({ money: id, acc: key })), access.name))) { await cancelVoucher(o, v.id, "Not finished", access.name); await r.free(l, true); return NOT_SAVED; }
  return r.finish(l, [...x.money, ...(p ? [{ id: `voucher:${v.id}`, p }] : [])], { made: [`voucher:${v.id}`], ...(ids.length ? { moved: x.moved } : {}), ...(x.way.length ? { from: x.way.map((m) => m.id) } : {}) });
}
/** Lines that are only tied to an entry go together: first where the payments stand, then the lines. */
async function tieAll(r: Round): Promise<Result["failed"]> {
  const { o, access } = r.d, failed: Result["failed"] = [], all = r.plain.flatMap((p) => Object.keys(p.moved).map((id) => ({ money: id, acc: bankKey(p.l.account) }))); let ok = true;
  for (let i = 0; ok && i < all.length; i += 500) ok = await setMoves(o, all.slice(i, i + 500), access.name);
  for (let i = 0; i < r.plain.length; i += 500) {
    const some = r.plain.slice(i, i + 500), rows = some.map(({ l, money, moved }) => ({ owner_id: o, account: l.account, day: l.day, paise: l.paise, n: l.n, state: "done", money, data: { ...triesOf(l), ...(Object.keys(moved).length ? { moved } : {}) }, ...r.stamp() }));
    const put = ok && (await restAsService(UNIQUE, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows) })).ok; for (const p of some) if (put) r.done.push(p.l.id); else failed.push({ line: p.l.id, why: NOT_SAVED });
  }
  return failed;
}

/** A cheque that was written down with its date: the bank has passed it. */
async function pass(r: Round, l: KeptLine, id: string): Promise<Say | null> {
  const stop = r.shut(l.day); if (stop) return stop;
  const q = await chequeById(r.d.o, id); if (!q || (q.side === "in" ? q.paise : -q.paise) !== l.paise || !(await r.claim(l))) return CHANGED;
  const now = await r.books(), x = now && (await clearCheque(r.d, q, l.day, bankKey(l.account), now)); if (!x || isSay(x)) { await r.free(l, false); return x ?? NOT_SAVED; }
  return r.finish(l, x.parts.map((m) => ({ id: m.id, p: m.paise * Math.sign(l.paise) })), { made: x.ids, cheque: q.id });
}

/** Not in the books yet: written where the app keeps such money. */
async function write(r: Round, l: KeptLine, m: Make, remember: boolean): Promise<Say | null> {
  const key = bankKey(l.account), amount = Math.abs(l.paise), a = r.b.accs.get(m.acc); if (!a || a.off || a.key === key || OWN_ACCS.includes(a.key) || ["online", "emi", "stock"].includes(a.key)) return PICK;
  const stop = r.shut(l.day); if (stop) return stop;
  const side = sideOf(a.key), who = side ? cleanWho({ party: m.party, name: m.name, phone: m.phone }) : null; if (side && (!who || who.party === COUNTER)) return say("Choose the person.", "व्यक्ति चुनें।");
  if (!(await r.claim(l))) return CHANGED;
  const x = await put(r, l, m, a, who ? { ...who, phone: m.phone.replace(/\D/g, "").slice(-10) } : null), parts = !x || isSay(x) ? [] : x, got = parts.reduce((s, p) => s + p.paise, 0);
  if (got !== amount) { await r.free(l, got > 0); return got ? say(`Only ₹${got / 100} of it could be written. Look at the bills, then settle the line with "In the books".`, `इसमें से सिर्फ़ ₹${got / 100} लिखा गया। बिल देखें, फिर line को "हिसाब में है" से तय करें।`) : isSay(x) ? x : NOT_SAVED; }
  const why = await r.finish(l, parts.map((p) => ({ id: p.id, p: p.paise * Math.sign(l.paise) })), { made: parts.map((p) => p.id) }), words = !why && remember && !plainWords(l, a.key) ? ruleWords(saidIn(l.text, l.ref)) : "";
  if (words) await restAsService("ms_book_rules?on_conflict=owner_id,side,words", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: r.d.o, side: l.paise < 0 ? "out" : "in", words: words.slice(0, 160), acc: a.key, party: who?.party ?? "", name: who?.name ?? "", phone: who ? m.phone.replace(/\D/g, "").slice(-10) : "", by_name: r.d.access.name, updated_at: nowIso() }) });
  return why;
}
type Parts = { id: string; paise: number }[];
async function put(r: Round, l: KeptLine, m: Make, a: Acc, who: { party: string; name: string; phone: string } | null): Promise<Parts | Say | null> {
  const { d, b } = r, key = bankKey(l.account), out = l.paise < 0, paise = Math.abs(l.paise), said = saidIn(l.text, l.ref), note = m.note.replace(/\s+/g, " ").trim().slice(0, 200);
  if (who && ((a.key === "customers" && !out) || (a.key === "suppliers" && out))) { const now = await r.books(), x = now && (await (out ? giveTo : takeFrom)(d, who, { day: l.day, acc: key, mode: WAY_MODE[said.way], paise, ref: refOf(l), client: clientOf(l), first: m.bill || null }, now)); return !x || isSay(x) ? x : x.parts; }
  if (out && isSpend(b.accs, a.key)) { const id = await saveSpend(d.o, { day: l.day, acc: a.key, from: key, paise, note: note || (a.key === "charges" || a.key === "interest" ? a.en : said.words.slice(0, 4).join(" ").toUpperCase()), store: d.access.store }, r.by, clientOf(l)); return id ? [{ id: `expense:${id}`, paise }] : null; }
  const cut = out ? r.loans.of(a.key, l.day, paise) : null;
  const other: VoucherLine[] = cut ? [{ acc: a.key, p: cut.principal }, { acc: "interest", party: a.key, p: cut.interest }].filter((x) => x.p) : [{ acc: a.key, ...(who ? { party: who.party, ...(who.name ? { name: who.name } : {}) } : {}), p: -l.paise }];
  const v = await r.voucher(l, isMoneyAcc(a.key) ? "contra" : out ? "payment" : "receipt", [...other, { acc: key, p: l.paise }], who?.name ?? "", note); if (!v) return null; if (cut) r.loans.keep(a.key, l.day, cut); return [{ id: `voucher:${v.id}`, paise }];
}

/* ---------------- taking a line back ---------------- */

/** Would taking it back change a locked month: something it wrote stands there, or a payment of that month would get another account? */
function heldBack(l: KeptLine, { b, facts, head }: Loaded): Say | null {
  const to = head.locks.to; if (!to) return null; const shut = new Map(b.entries.flatMap((e) => (e.day <= to ? [[e.id, e.day] as const] : []))), own = (l.data.made ?? []).find((id) => shut.has(id)); if (own) return lockedPaper(shut.get(own) as string);
  const back = Object.entries(l.data.moved ?? {}), one = back.find(([id]) => shut.has(id)); if (!one) return null;
  const moved = { ...facts.moved }; for (const [id, acc] of back) if (acc) moved[id] = acc; else delete moved[id]; return sameUpTo(b, buildBooks({ ...facts, moved }), to) ? null : lockedPaper(shut.get(one[0]) as string);
}
/** Everything the line wrote is undone and it is open again; null = done. Looks first whether every part can be undone. */
export async function takeBack(d: Pick<Desk, "o" | "access" | "setup">, l: KeptLine, x: Loaded): Promise<Say | null> {
  const held = heldBack(l, x); if (held) return held;
  const { o, access } = d, made = l.data.made ?? [], why = "Taken back on the bank page", bills: { b: BillRow; money: string }[] = [], papers: PaperRow[] = [];
  for (const id of made) {
    const m = /^(bill|paper):([0-9a-f-]{36})(?::(\d+))?$/.exec(id); if (!m) continue;
    if (m[1] === "paper") { const p = await paperById(o, m[2]); if (!p || p.status === "cancelled") continue; if (p.kind === "receipt" && usedOf(p.meta) > 0) return say(`The advance ${p.code} is already used on a bill. Cancel that bill first.`, `Advance ${p.code} एक बिल पर लग चुका है। पहले वह बिल रद्द करें।`); papers.push(p); continue; }
    const b = list(await restAsService<BillRow[]>(`ms_bills?id=eq.${m[2]}&owner_id=eq.${o}&select=${BILL_COLS}&limit=1`))[0], i = Number(m[3]), p = b?.payments?.[i], mine = l.money.find((x) => x.id === id); if (!b || b.status === "cancelled" || !p || !mine || p.paise !== Math.abs(mine.p)) continue;
    if (i !== b.payments.length - 1) return say(`Another payment came on bill ${b.code} after this one, so it cannot be taken back here.`, `बिल ${b.code} पर इसके बाद एक और payment आई है, इसलिए यह यहाँ से वापस नहीं हो सकती।`); bills.push({ b, money: id });
  }
  for (const { b } of bills) { const next = { ...b, payments: b.payments.slice(0, -1) }; if (!(await restAsService<{ id: string }[]>(`ms_bills?id=eq.${b.id}&owner_id=eq.${o}&updated_at=eq.${encodeURIComponent(b.updated_at)}&select=id`, { method: "PATCH", headers: TELL, body: JSON.stringify({ payments: next.payments, ...withTotals(next, b.gst_on, d.setup.stateCode), updated_at: nowIso() }) }).then(list)).length) return CHANGED; }
  for (const p of papers) { const r = await cancelPaper(o, p, why, access.name); if ("error" in r) return say(r.error, "यह काग़ज़ रद्द नहीं हो सका। उसे खोलकर देखें।"); }
  const drop: { money: string; acc: string | null }[] = [...bills.map((x) => ({ money: x.money, acc: null })), ...papers.map((p) => ({ money: `paper:${p.id}`, acc: null })), ...Object.entries(l.data.moved ?? {}).map(([money, acc]) => ({ money, acc }))];
  for (const id of made) {
    const x = id.slice(id.indexOf(":") + 1);
    if (id.startsWith("voucher:")) await cancelVoucher(o, x, why, access.name);
    else if (id.startsWith("expense:")) {
      // A voucher printed for it is cancelled with it, as in Expenses.
      await restAsService(`ms_papers?owner_id=eq.${o}&expense_id=eq.${x}&status=neq.cancelled`, { method: "PATCH", headers: QUIET, body: JSON.stringify({ status: "cancelled", cancel_reason: `${why} — ${access.name}`, updated_at: nowIso() }) });
      if (!(await restAsService(`ms_expenses?id=eq.${x}&owner_id=eq.${o}`, { method: "DELETE", headers: QUIET })).ok) return NOT_SAVED; drop.push({ money: id, acc: null }, { money: `head:${x}`, acc: null });
    }
  }
  if (drop.length) await setMoves(o, drop, access.name);
  if (l.data.cheque) await setCheque(o, l.data.cheque, "cleared", { state: "waiting", done_day: null });
  const open = (id: string, tries: number) => restAsService(`ms_bank_lines?id=eq.${id}&owner_id=eq.${o}`, { method: "PATCH", headers: QUIET, body: JSON.stringify({ state: "open", money: [], data: { tries }, done_by_name: "", done_at: null }) });
  if (l.data.pair) await open(l.data.pair, 0); return (await open(l.id, (l.data.tries ?? 0) + 1)).ok ? null : NOT_SAVED;
}
