// The lines of the bank statement against the books (docs/ca-books.md): for every line what it most likely is — a payment that is there
// already, several that came as one sum, a cheque, money that went out and came back, or something still to be written — and how the bank
// and the books stand against each other on a day. Pure; nothing is decided here: it proposes, the owner taps. "sure" means that a list of
// such lines may be confirmed with one tap. Money in paise, plus = came into the bank. Tested in books-bank.test.mjs.
import { balancesOn, balOf, isMoneyAcc, MOVABLE, type Books, type Src } from "@/lib/books";
import { addDays, type LoanData } from "@/lib/books-assets";
import type { Hole } from "@/lib/books-bank-read";

export type LineState = "open" | "busy" | "done" | "skip";
/** The part of an entry that a line is. */
export type Link = { id: string; p: number };
export type LineData = {
  /** entries written from this line, and where the payments it was matched with stood before (null = where their mode says): for taking it back */ made?: string[]; moved?: Record<string, string | null>;
  /** payments that were on the way and came with this sum */ from?: string[]; /** the line that takes this one back */ pair?: string; /** the cheque it passed */ cheque?: string; tries?: number;
};
export type BankLine = { id: string; account: string; day: string; seq: number; n: number; paise: number; text: string; ref: string; bal: number | null; state: LineState; money: Link[]; data: LineData; /** what it was matched with is gone or has changed */ lost?: true };
export const bankKey = (account: string) => `bank:${account}`;
export const byLine = (a: BankLine, b: BankLine) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.seq - b.seq || a.n - b.n);
const num = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86400_000);

/* ---------------- money of the books, as far as no line has taken it ---------------- */

/** Accounts for money that is on its way to the bank. */
const WAY = new Set(["online", "emi", "other_money"]);
/** here: it stands on this bank account · other: on another one · guess: nobody wrote how it was paid · way: on its way to the bank */
export type Money = { id: string; day: string; /** what is still free of it */ p: number; all: number; src: Src; mode: string; who: string; no: string; note: string; on: string; how: "here" | "other" | "guess" | "way" };
type Taken = { /** account and entry → paise */ on: Map<string, number>; way: Set<string> };
const key2 = (acc: string, id: string) => `${acc}\n${id}`;
export function takenBy(lines: BankLine[]): Taken {
  const on = new Map<string, number>(), way = new Set<string>();
  for (const l of lines) if (l.state === "done" && !l.lost) { for (const m of l.money) { const k = key2(bankKey(l.account), m.id); on.set(k, (on.get(k) ?? 0) + m.p); } for (const id of l.data.from ?? []) way.add(id); }
  return { on, way };
}
export function moneyFor(b: Books, account: string, t: Taken): Money[] {
  const bank = bankKey(account), out: Money[] = [];
  for (const e of b.entries) {
    const base = { id: e.id, day: e.day, src: e.src, mode: e.mode ?? "", who: e.who, no: e.no, note: e.note };
    let own = 0; for (const l of e.lines) if (l.acc === bank) own += l.p;
    if (own) { const left = own - (t.on.get(key2(bank, e.id)) ?? 0); if (left && Math.sign(left) === Math.sign(own)) out.push({ ...base, p: left, all: own, on: bank, how: "here" }); continue; }
    if (!MOVABLE.has(e.src)) continue; const l = e.lines.find((x) => isMoneyAcc(x.acc) || WAY.has(x.acc)); if (!l) continue;
    if (WAY.has(l.acc)) { if (!t.way.has(e.id)) out.push({ ...base, p: l.p, all: l.p, on: l.acc, how: "way" }); }
    else if (l.acc === "cash") { if (e.warn?.includes("mode")) out.push({ ...base, p: l.p, all: l.p, on: l.acc, how: "guess" }); }
    else if (!t.on.has(key2(l.acc, e.id))) out.push({ ...base, p: l.p, all: l.p, on: l.acc, how: "other" });
  }
  return out;
}
/** A line whose entry was cancelled or changed afterwards is open again: worked out at every reading, so nothing has to be repaired. */
export function checkLinks(b: Books, lines: BankLine[]): BankLine[] {
  const done = lines.filter((l) => l.state === "done"); if (!done.length) return lines;
  const want = new Set(done.flatMap((l) => l.money.map((m) => m.id))), has = new Map<string, number>(), used = new Map<string, number>();
  for (const e of b.entries) if (want.has(e.id)) for (const l of e.lines) if (l.acc.startsWith("bank:")) has.set(key2(l.acc, e.id), (has.get(key2(l.acc, e.id)) ?? 0) + l.p);
  return lines.map((l) => {
    if (l.state !== "done") return l; let ok = l.money.length > 0 && l.money.reduce((a, m) => a + m.p, 0) === l.paise;
    for (const m of l.money) { const k = key2(bankKey(l.account), m.id), all = has.get(k) ?? 0, now = (used.get(k) ?? 0) + m.p; if (!all || Math.sign(all) !== Math.sign(m.p) || Math.abs(now) > Math.abs(all)) ok = false; }
    if (!ok) return { ...l, lost: true as const }; for (const m of l.money) { const k = key2(bankKey(l.account), m.id); used.set(k, (used.get(k) ?? 0) + m.p); } return l;
  });
}
/** Is there still something to do with it? */
export const isOpen = (l: BankLine) => l.state === "open" || l.state === "busy" || !!l.lost;

/* ---------------- what the bank's words say ---------------- */

/** Words of the banking itself: they say nothing about who or what. */
const STOP = new Set(("upi neft rtgs imps mmt inb ibl tpt inf inft bil onl ach nach ecs emi pos trf tfr transfer txn trans transaction from the and for via ref payment pay paid pymt received recd sent null self india private limited pvt ltd branch mobile net netbank netbanking banking bank internet collect p2a p2m p2p debit credit deposit withdrawal wdl chq cheque clg clearing cts micr mum online phone app "
  + "sbin hdfc icic icici utib axis kkbk kotak yesb ybl idfb idfc barb baroda punb pnb cnrb canara ubin union ioba idib indian indusind indb fdrl federal okhdfcbank okicici okaxis oksbi ptsbi ptyes pthdfc ptaxis axl apl jio waaxis wahdfcbank airp paytm phonepe gpay google bhim one97 "
  + "jan feb mar apr may jun jul aug sep sept oct nov dec january february march april june july august september october november december").split(" "));
/** Half of the country, or of the trade, has these in the name: alone they prove nothing. */
const COMMON = new Set("kumar kumari singh sharma verma gupta yadav khan devi lal ram shri shree smt mrs miss master traders trading enterprises enterprise store stores agency agencies mobile mobiles electronics electricals communication communications telecom company brothers sons and the".split(" "));
export type Said = { way: "upi" | "bank" | "card" | "cheque" | "cash" | ""; vpa: string; /** small letters, only words that say something */ words: string[]; phones: string[]; digits: string[] };
const wordsOf = (s: string) => s.toLowerCase().match(/[a-zऀ-ॿ]{3,}|(?<![a-z0-9])\d{1,3}(?![a-z0-9])/g) ?? [];
export function saidIn(text: string, ref = ""): Said {
  // HDFC puts dashes between the parts ("UPI-NAME-name@okaxis-…"): there the address begins after the last one.
  const all = `${text} ${ref}`, found = (/([a-z0-9][a-z0-9._-]{1,40}@[a-z]{2,})/i.exec(all)?.[1] ?? "").toLowerCase(), vpa = /\bUPI-/i.test(text) ? found.replace(/^.*-/, "") : found;
  const way = /\bUPI|\bBHIM\b/i.test(text) ? "upi" : /\b(ATM|ATW|NWD|EAW|ATL|CASH|CDM|CSH)\b/i.test(text) ? "cash" : /\b(CHQ|CHEQUE|CLG|CTS|MICR|CLEARING)\b/i.test(text) ? "cheque" : /\b(POS|CARD|VISA|RUPAY|EDC|MPOS)\b|SETTL/i.test(text) ? "card" : /\b(NEFT|RTGS|IMPS|MMT|TPT|INFT?|TRF|TFR|TRANSFER|FT|NETBANK\w*)\b/i.test(text) ? "bank" : "";
  // Digits beside X or * are a card's, not a reference. The bank's part of an address (…@okaxis) is no name; the part before it often is.
  const words = [...new Set(wordsOf(text.replace(/@[a-z]+/gi, " ")))].filter((w) => !STOP.has(w));
  return { way, vpa, words, phones: all.match(/(?<!\d)(?:91)?[6-9]\d{9}(?!\d)/g)?.map((p) => p.slice(-10)) ?? [], digits: [...new Set(all.match(/(?<![\dX*])\d{5,}(?![\dX*])/gi) ?? [])] };
}
/** How much of a name the bank's words have, 0 to 1. Banks cut long names, so the beginning of a word counts too. */
export function nameFit(name: string, s: Said): number {
  const all = [...new Set(wordsOf(name))]; if (!all.length) return 0; const own = all.filter((w) => !COMMON.has(w)), look = own.length ? own : all, local = s.vpa.split("@")[0].replace(/[^a-z]/g, "");
  const hit = look.filter((w) => s.words.some((x) => x === w || (x.length >= 4 && w.startsWith(x)) || (w.length >= 5 && x.startsWith(w))) || (w.length >= 5 && local.includes(w))).length;
  return (hit / look.length) * (own.length ? 1 : 0.6);
}

/* ---------------- choices that are remembered ---------------- */

export type Rule = { side: "in" | "out"; words: string; acc: string; party: string; name: string; phone: string };
/** What stays the same the next time: the UPI address, else the first words that say something. "" = nothing to remember it by. */
export function ruleWords(s: Said): string {
  if (s.vpa) return `@${s.vpa}`; const own = s.words.filter((w) => !/^\d+$/.test(w)).slice(0, 4), real = own.filter((w) => !COMMON.has(w));
  return real.some((w) => w.length >= 4) || real.length >= 2 ? own.join(" ") : "";
}
export function ruleFor(paise: number, s: Said, rules: Rule[]): Rule | null {
  const side = paise > 0 ? "in" : "out", has = new Set(s.words); let best: Rule | null = null, most = 0;
  for (const r of rules) { if (r.side !== side) continue; const n = r.words.startsWith("@") ? (r.words === `@${s.vpa}` ? 99 : 0) : r.words.split(" ").every((w) => has.has(w)) ? r.words.split(" ").length : 0; if (n > most) { most = n; best = r; } }
  return best;
}

/* ---------------- what the words alone tell ---------------- */

/** Words a bank uses for its own charges. Any other word beside them ("labour charges", a name) may mean a payment to somebody. */
const FEES = new Set(("charge charges chrg chrgs chg chgs fee fees amc maint maintenance annual yearly half quarter quarterly qtr month monthly sms alert alerts insta instant instaalert atm card visa rupay mastercard cash book issue issued issuance stop statement stmt passbook duplicate min bal minimum balance average avg mab amb aqb qab nmc non "
  + "nonmaint locker processing markup folio handling counting excess limit return returned rtn ret bounce bounced dishonour unpaid inward outward mandate registration standing instruction pos edc rental terminal service services srv consolidated misc penal penalty renewal gst cgst sgst igst ugst cess tax incl including inclusive nfs reversal reversed refund").split(" "));
/** Money sent to or by somebody: what stands there may be that person's words, not the bank's. */
const SENT = /\b(UPI|BHIM|NEFT|RTGS|IMPS|MMT|TPT|INFT?|ACH|NACH|ECS)\b/i;
/** Bank charges, interest, cash and the like. `sure` only where the words leave no doubt. */
export function wordsGuess(text: string, paise: number, s: Said = saidIn(text)): { acc: string; sure: boolean } | null {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `, out = paise < 0, big = Math.abs(paise), is = (re: RegExp) => re.test(t), sent = SENT.test(text) || !!s.vpa;
  const fee = is(/ (chrgs?|chgs?|charges?|amc|sms alert|min bal|minimum balance|non maint\w*|annual fee|processing fee|markup fee|folio) /) && !is(/ (school|college|parking|hospital|courier|freight) /), own = !s.vpa && !(sent && s.digits.length) && s.words.every((w) => /^\d+$/.test(w) || FEES.has(w));
  if (out) {
    if (is(/ int(erest)? (coll|collected|debit|charged|recovered|on od|on cc) | (od|cc) int(erest)? /)) return { acc: "interest", sure: !sent };
    // Cash from the machine with its charge in one sum, or the charge of it alone: the words are the same.
    const drawn = is(/ (atw|nwd|eaw|atl|atm wdl|cash wdl|cash withdrawal|csh wdl|cash paid) /); if (fee) return drawn && big > 300_00 ? { acc: "cash", sure: false } : { acc: "charges", sure: own && !drawn && big <= 2000_00 };
    if (drawn || is(/ atm /)) return { acc: "cash", sure: !sent && !(is(/ cash paid /) && !is(/ self /)) };
    if (is(/ (gst|gstn|cbic|cpin|pmt 06) /)) return { acc: "gst_paid", sure: false };
    if (is(/ (income ?tax|itax|cbdt|direct tax|advance tax|tin ?2 0) /)) return { acc: "advance_tax", sure: false };
    if (is(/ (epfo?|esic?) /)) return { acc: "pf_pay", sure: false };
    if (is(/ (airtel|vodafone|bsnl|broadband|recharge|reliance jio|jiofiber) /)) return { acc: "phone", sure: false };
    if (is(/ (electricity|bijli|dhbvn|uhbvn|bses|tata power|mseb|msedcl|bescom|uppcl|pspcl|tneb|tangedco|kseb|jvvnl|avvnl|vidyut) /)) return { acc: "power", sure: false };
    if (is(/ (insurance|lic of|lic|lombard|star health) /)) return { acc: "insurance", sure: false };
    if (is(/ (facebook|facebk|google ads|googleads|fb ads|meta ads) /)) return { acc: "ads", sure: false };
    if (is(/ (petrol|fuel|hpcl|bpcl|iocl|indian oil|fastag|irctc|uber|olacabs|rapido) /)) return { acc: "travel", sure: false };
    if (is(/ (courier|delhivery|dtdc|blue ?dart|porter|freight) /)) return { acc: "transport", sure: false };
    if (is(/ rent /)) return { acc: "rent", sure: false };
    return null;
  }
  if (fee) return own ? { acc: "charges", sure: false } : null;
  if (is(/ (cash dep|cash deposit|by cash|cdm|csh dep|cash recd|cash received|cash dept) /)) return { acc: "cash", sure: !sent };
  if (is(/ int(erest)? (pd|paid|credit|credited|cap|capitalised) | credit interest | sb int | int pd /)) return { acc: "interest_in", sure: !sent };
  return null;
}

/* ---------------- a proposal for every line ---------------- */

export type Idea =
  /** it is there already; gap = less came than the books have (minus), more (plus) */
  | { k: "same"; ids: string[]; gap: number; sure: boolean }
  | { k: "cheque"; id: string; sure: boolean }
  | { k: "pair"; id: string; sure: boolean }
  | { k: "new"; acc: string; party: string; name: string; phone: string; sure: boolean; from: "rule" | "words" | "due" | "loan"; /** the open bill or purchase of just this amount */ bill?: { id: string; no: string } };
export type ChequeIn = { id: string; side: "in" | "out"; paise: number; no: string; day: string; name: string; account: string | null };
export type Owing = { party: string; name: string; phone: string; /** everything open */ total: number; bills: { id: string; no: string; left: number }[] };
export type Ctx = { /** the last locked day of the books, "" = none */ locked?: string; money: Money[]; rules: Rule[]; cheques: ChequeIn[]; customers: Owing[]; suppliers: Owing[]; loans: { key: string; name: string; emi: number }[]; /** accounts that can be written on */ ok: (acc: string) => boolean };

const SETTLES = /settl|merchant|\bpos\b|\bedc\b|\bmpos\b|pine ?labs|mswipe|ezetap|bharat ?pe|phonepe|paytm|one ?97|razorpay|cashfree|payu\b|mosambee|innoviti|worldline|bijlipay|instamojo|card sale/i;
const BACK = /\b(rev|reversal|reversed|refund|rtn|return|returned|reject|rejected|failed)\b/i;
/** How well a line and a payment of the same amount fit; under 14 it is not even proposed. */
function scoreOf(l: BankLine, s: Said, m: Money): number {
  const gap = num(l.day) - num(m.day), cheque = m.mode === "cheque" || /\bch(e)?q(ue)?\b/i.test(m.note); if (gap > (cheque ? 100 : m.how === "way" ? 45 : 10) || gap < -4) return -1;
  // A cheque comes to the bank some days later: which day says little about it.
  let x = cheque ? (gap >= 0 && gap <= 8 ? 18 : 4) : gap === 0 ? 30 : gap === 1 ? 24 : gap === 2 || gap === 3 ? 14 : gap > 3 ? 4 : gap === -1 ? 16 : 5;
  x += m.how === "here" ? 10 : m.how === "way" ? 4 : m.how === "guess" ? 2 : 0;
  if (s.way && m.mode) x += s.way === m.mode ? 10 : (s.way === "upi" && (m.mode === "card" || m.mode === "cheque")) || ((s.way === "card" || s.way === "cheque") && m.mode === "upi") ? -12 : 0;
  const nos = `${m.note} ${m.no}`.match(/\d{5,}/g) ?? []; if (nos.some((d) => s.digits.some((y) => y === d || y.endsWith(d)))) x += 50;
  const fit = nameFit(m.who, s); if (fit >= 0.5) x += Math.round(30 * fit); if (s.phones.length && s.phones.some((p) => m.id && m.who.includes(p))) x += 30;
  return x;
}

export function ideasFor(lines: BankLine[], c: Ctx): Map<string, Idea> {
  const out = new Map<string, Idea>(), open = lines.filter(isOpen).sort(byLine), said = new Map(open.map((l) => [l.id, saidIn(l.text, l.ref)])), used = new Set<string>(), S = (l: BankLine) => said.get(l.id) as Said;

  /* went out and came back: the same number, or the bank's own word for it */
  const outs = new Map<number, BankLine[]>(); for (const l of open) if (l.paise < 0) { const k = outs.get(-l.paise); if (k) k.push(l); else outs.set(-l.paise, [l]); }
  for (const l of open) {
    if (l.paise < 0) continue; const back = BACK.test(l.text), long = (d: string) => d.length >= 8;
    const twin = (outs.get(l.paise) ?? []).filter((o) => !out.has(o.id) && num(l.day) - num(o.day) >= 0 && num(l.day) - num(o.day) <= 12).map((o) => ({ o, same: S(o).digits.some((d) => long(d) && S(l).digits.includes(d)) })).filter((t) => t.same || back).sort((a, b) => Number(b.same) - Number(a.same) || (a.o.day < b.o.day ? 1 : -1))[0];
    if (twin) { out.set(l.id, { k: "pair", id: twin.o.id, sure: twin.same && back }); out.set(twin.o.id, { k: "pair", id: l.id, sure: twin.same && back }); }
  }

  /* the same amount: the best pairs first, each payment once */
  const byP = new Map<number, Money[]>(); for (const m of c.money) { const k = byP.get(m.p); if (k) k.push(m); else byP.set(m.p, [m]); }
  type Pair = { l: BankLine; m: Money; x: number }; const pairs: Pair[] = [], ofLine = new Map<string, Pair[]>(), ofMoney = new Map<string, Pair[]>(), add = (m: Map<string, Pair[]>, k: string, p: Pair) => { const a = m.get(k); if (a) a.push(p); else m.set(k, [p]); };
  for (const l of open) if (!out.has(l.id)) for (const m of byP.get(l.paise) ?? []) { const x = scoreOf(l, S(l), m); if (x >= 14) { const p = { l, m, x }; pairs.push(p); add(ofLine, l.id, p); add(ofMoney, m.id, p); } }
  pairs.sort((a, b) => b.x - a.x || (a.l.day < b.l.day ? -1 : a.l.day > b.l.day ? 1 : a.l.seq - b.l.seq) || (a.m.day < b.m.day ? -1 : 1));
  const taken = new Map<string, Pair>(); for (const p of pairs) if (!taken.has(p.l.id) && !used.has(p.m.id)) { taken.set(p.l.id, p); used.add(p.m.id); }
  // Two payments nobody can tell apart (same day, same way, no name in the bank's words) may stand for each other: the books are the same.
  const alike = (a: Money, b: Money) => a.day === b.day && a.mode === b.mode && a.on === b.on && a.src === b.src;
  const sureOf = ({ l, m, x }: Pair) => x >= 40 && !(ofLine.get(l.id) ?? []).some((o) => o.m.id !== m.id && o.x > x - 10 && !alike(o.m, m)) && !(ofMoney.get(m.id) ?? []).some((o) => o.l.id !== l.id && o.x > x - 10 && !taken.has(o.l.id));
  const weak: Pair[] = []; for (const p of taken.values()) if (sureOf(p)) out.set(p.l.id, { k: "same", ids: [p.m.id], gap: 0, sure: true }); else { weak.push(p); used.delete(p.m.id); }

  /* a cheque written down with its date */
  const cheques = new Set<string>();
  for (const l of open) {
    if (out.has(l.id)) continue; const hit = c.cheques.filter((q) => !cheques.has(q.id) && (q.side === "in" ? q.paise : -q.paise) === l.paise && num(l.day) >= num(q.day) - 1 && (!q.account || q.account === l.account)).map((q) => ({ q, no: q.no.length >= 4 && S(l).digits.concat(S(l).words).some((d) => d.endsWith(q.no.replace(/^0+/, ""))), fit: nameFit(q.name, S(l)) })).sort((a, b) => Number(b.no) - Number(a.no) || b.fit - a.fit)[0];
    if (hit && (hit.no || hit.fit >= 0.5 || S(l).way === "cheque")) { cheques.add(hit.q.id); out.set(l.id, { k: "cheque", id: hit.q.id, sure: hit.no }); }
  }

  /* several payments that came as one sum, with or without the machine's charges */
  const pool = new Map<string, Map<string, Money[]>>();
  for (const m of c.money) if (m.p > 0 && !used.has(m.id)) { const g = m.how === "way" ? m.on : m.mode === "upi" || m.mode === "card" ? m.mode : ""; if (!g || m.how === "other") continue; let days = pool.get(g); if (!days) { days = new Map(); pool.set(g, days); } const d = days.get(m.day); if (d) d.push(m); else days.set(m.day, [m]); }
  for (const l of open) {
    if (l.paise < 0 || out.has(l.id)) continue; const settles = SETTLES.test(l.text) || S(l).way === "card"; let best: { ids: Money[]; gap: number; rank: number } | null = null;
    for (const days of pool.values()) for (let lag = 0; lag <= 3; lag++) {
      const ids: Money[] = []; let sum = 0; for (let len = 1; len <= 4; len++) {
        const more = (days.get(addDays(l.day, -lag - len + 1)) ?? []).filter((m) => !used.has(m.id)); if (!more.length) { if (len === 1) break; continue; } ids.push(...more); for (const m of more) sum += m.p; if (ids.length > 500) break;
        const gap = l.paise - sum, rank = (gap ? 100 + -gap / 1000 : 0) + lag * 2 + len;
        if ((gap === 0 && ids.length > 1) || (gap < 0 && settles && -gap <= sum * 0.035)) if (!best || rank < best.rank) best = { ids: [...ids], gap, rank };
      }
    }
    if (best) { for (const m of best.ids) used.add(m.id); out.set(l.id, { k: "same", ids: best.ids.map((m) => m.id), gap: best.gap, sure: best.gap === 0 && (settles || best.ids.length > 2) }); }
  }
  for (const p of weak) if (!out.has(p.l.id) && !used.has(p.m.id)) { used.add(p.m.id); out.set(p.l.id, { k: "same", ids: [p.m.id], gap: 0, sure: false }); }

  /* not in the books yet */
  for (const l of open) {
    if (out.has(l.id)) continue; const s = S(l), r = ruleFor(l.paise, s, c.rules), amount = Math.abs(l.paise);
    const make = (acc: string, sure: boolean, from: "rule" | "words" | "due" | "loan", who = { party: "", name: "", phone: "" }) => {
      const open = acc === "customers" && l.paise > 0 ? c.customers : acc === "suppliers" && l.paise < 0 ? c.suppliers : [], just = open.find((o) => o.party === who.party)?.bills.filter((x) => x.left === amount) ?? [];
      out.set(l.id, { k: "new", acc, party: who.party, name: who.name, phone: who.phone, sure, from, ...(just.length ? { bill: { id: just[0].id, no: just[0].no } } : {}) });
    };
    if (r && c.ok(r.acc) && r.acc !== bankKey(l.account)) { make(r.acc, true, "rule", r); continue; }
    const loan = l.paise < 0 ? c.loans.find((x) => (x.emi > 0 && Math.abs(-l.paise - x.emi) <= 200) || (nameFit(x.name, s) >= 0.99 && /\b(emi|ach|nach|ecs|loan)\b/i.test(l.text))) : undefined; if (loan) { make(loan.key, false, "loan"); continue; }
    const g = wordsGuess(l.text, l.paise, s); if (g?.sure) { make(g.acc, true, "words"); continue; }
    const owing = (l.paise > 0 ? c.customers : c.suppliers).map((o) => ({ o, x: (o.phone && s.phones.includes(o.phone) ? 50 : 0) + Math.round(40 * nameFit(o.name, s)) + (o.bills.some((x) => x.left === amount) ? 30 : o.total === amount ? 25 : 0) })).filter((o) => o.x >= 30).sort((a, b) => b.x - a.x);
    // Only the amount fits: good for a proposal when nobody else owes just that, and it is no round sum.
    if (owing[0] && (owing[0].x > 30 || (amount % 500_00 !== 0 && !owing[1])) && !(owing[1] && owing[1].x === owing[0].x)) { make(l.paise > 0 ? "customers" : "suppliers", false, "due", owing[0].o); continue; }
    if (g && c.ok(g.acc)) make(g.acc, false, "words");
  }
  // What would change a locked month is not among the clear ones.
  if (c.locked) { const day = new Map(open.map((l) => [l.id, l.day])), by = new Map(c.money.map((m) => [m.id, m])); for (const [id, i] of out) if (i.sure && isHeld(c.locked, day.get(id) ?? "", i, by)) out.set(id, { ...i, sure: false }); }
  return out;
}
/** Would it change a locked month? A line of such a month may still be tied to a payment that stands on this bank already: that changes nothing. */
export function isHeld(locked: string, day: string, i: Idea, money: Map<string, Money>): boolean {
  if (!locked || i.k === "pair") return false; if (i.k !== "same") return day <= locked; const ms = i.ids.map((id) => money.get(id)).filter((m): m is Money => !!m);
  return (day <= locked && (i.gap !== 0 || ms.some((m) => m.how === "way"))) || ms.some((m) => m.day <= locked && (m.how === "other" || m.how === "guess"));
}

/** An EMI the owner pays by hand: a month's interest on what is left, the rest lowers the loan. `had`: what of this month's interest is written already (somebody who pays a little every day owes it once). When the EMIs come by themselves, anything else that goes to the loan is a part payment. */
export function loanSplit(l: Pick<LoanData, "bp" | "auto">, left: number, paise: number, had = 0): { interest: number; principal: number } {
  const month = l.auto ? 0 : Math.min(paise, Math.max(0, Math.round((Math.max(0, left) * l.bp) / 120000) - had)), principal = Math.min(paise - month, Math.max(0, left)); return { interest: paise - principal, principal };
}

/** For choosing by hand: payments of the same direction, the likely ones first. */
export function nearby(l: BankLine, money: Money[], most = 40): Money[] {
  const s = saidIn(l.text, l.ref), size = Math.abs(l.paise);
  return money.filter((m) => Math.sign(m.p) === Math.sign(l.paise)).map((m) => { const days = Math.abs(num(l.day) - num(m.day)), fit = nameFit(m.who, s); return { m, x: (m.p === l.paise ? 60 : 0) + 40 * fit + Math.max(0, 30 - days * 2) - Math.min(20, (Math.abs(Math.abs(m.p) - size) / size) * 10) }; }).filter((r) => r.x > 0).sort((a, b) => b.x - a.x).slice(0, most).map((r) => r.m);
}

/* ---------------- bank and books against each other ---------------- */

export type Recon = {
  day: string; /** the first day of the statements read in */ first: string; /** the balance the bank printed; null = its file has none */ bank: number | null; books: number;
  /** written in the books, not seen at the bank yet */ waiting: Money[];
  /** at the bank, not in the books yet · left out by the owner · in the books on a later day */ missing: string[]; left: string[]; early: number;
  /** lines the statements leave out: a printed balance does not follow from the one before it */ holes: Hole[];
  /** what remains: the balance on the first day of the statements was not the same */ start: number;
};
/** Where a printed balance does not follow from the one before it. A line without a balance is counted in and does not hide a hole. */
function holesOf(lines: BankLine[]): Hole[] {
  const out: Hole[] = []; let was: number | null = null, run = 0;
  lines.forEach((l, i) => { run += l.paise; if (l.bal === null) return; if (was !== null && was + run !== l.bal) out.push({ after: lines[i - 1].day, before: l.day, paise: l.bal - was - run }); was = l.bal; run = 0; }); return out;
}
/** The bank on the evening of a day = books − waiting + missing + left out + early + holes + start. */
export function reconcile(b: Books, account: string, all: BankLine[], day: string): Recon | null {
  const lines = all.filter((l) => l.account === account).sort(byLine); if (!lines.length) return null;
  const key = bankKey(account), first = lines[0].day, upTo = lines.filter((l) => l.day <= day), sum = (ls: BankLine[]) => ls.reduce((a, l) => a + l.paise, 0); if (!upTo.length) return null;
  let bank: number | null = null; for (let i = upTo.length - 1, run = 0; i >= 0; i--) { if (upTo[i].bal !== null) { bank = (upTo[i].bal as number) + run; break; } run += upTo[i].paise; }
  const covered = new Map<string, number>(), linked = new Set<string>(), when = new Map(b.entries.map((e) => [e.id, e.day])); let early = 0;
  for (const l of lines) if (!isOpen(l) && l.state === "done") for (const m of l.money) { linked.add(m.id); if (l.day > day) continue; if ((when.get(m.id) ?? "") > day) early += m.p; else covered.set(m.id, (covered.get(m.id) ?? 0) + m.p); }
  const waiting: Money[] = [];
  for (const e of b.entries) { if (e.day > day) break; let own = 0; for (const l of e.lines) if (l.acc === key) own += l.p; const p = own - (covered.get(e.id) ?? 0); if (p && (e.day >= first || linked.has(e.id))) waiting.push({ id: e.id, day: e.day, p, all: own, src: e.src, mode: e.mode ?? "", who: e.who, no: e.no, note: e.note, on: key, how: "here" }); }
  const missing = upTo.filter(isOpen), left = upTo.filter((l) => l.state === "skip"), books = balOf(balancesOn(b, addDays(day, 1)), key), holes = holesOf(upTo);
  const start = bank === null ? 0 : bank - (books - waiting.reduce((a, m) => a + m.p, 0) + sum(missing) + sum(left) + early + holes.reduce((a, h) => a + h.paise, 0));
  return { day, first, bank, books, waiting, missing: missing.map((l) => l.id), left: left.map((l) => l.id), early, start, holes };
}
