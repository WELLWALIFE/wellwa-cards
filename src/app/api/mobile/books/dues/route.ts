// What is to be paid (docs/ca-books.md): GET the suppliers with their open bills, salaries, loans with the next EMI, and cheques with a
// later date. POST { action: "give" } pays a supplier and "take" is money from a customer, the oldest bill first (with `tds`: what the customer kept back); "days" the days of credit
// agreed with a supplier and whether it is a micro or small enterprise; "cheque" writes one down, "chequeDone" when it cleared (then it goes on its bill, purchase or expense), bounced or
// was given back.
import { NextResponse } from "next/server";
import { COUNTER, duesOf, isMoneyAcc, type Books } from "@/lib/books";
import { addDays, emisOf, isDay, type LoanData } from "@/lib/books-assets";
import { cleanMark, marksOf } from "@/lib/books-disallow";
import { partly } from "@/lib/books-money";
import { C_COLS, chequeById, clearCheque, daysOf, giveTo, keysOf, setCheque, takeFrom, type Cheque } from "@/lib/books-dues";
import { accsOf, baseOf, booksCtx, headOf0, list, loadBooks, nowIso, stopDay } from "@/lib/books-server";
import { cleanWho, isSay, isSpend } from "@/lib/books-setup";
import { supplierDues } from "@/lib/books-view";
import { isUuid } from "@/lib/jewellery-server";
import { restAsService } from "@/lib/poster-server";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const noSave = () => fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502), txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const people = (b: Books, s: "c" | "s") => [...b.parties[s].values()].filter((p) => p.name || p.phone).map((p) => ({ key: p.key, name: p.name, phone: p.phone }));

export async function GET(request: Request) {
  const c = await booksCtx(request, new URL(request.url).searchParams.get("as")); if (!c.ok) return c.res;
  const [x, q] = await Promise.all([loadBooks(c.o, c.setup, c.today), restAsService<Cheque[]>(`ms_book_cheques?owner_id=eq.${c.o}&state=in.(waiting,clearing,bounced)&select=${C_COLS}&order=day,created_at&limit=500`)]);
  if (x === "off") return NextResponse.json({ ready: false, today: c.today }); if (!x || !q.ok) return fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502);
  const { b, facts, head } = x, marks = marksOf(b, head.parties);
  const loans = head.accounts.filter((a) => a.kind === "loan").map((a) => { const l = a.data as unknown as LoanData, left = Math.max(0, -duesSum(b, `loan:${a.id}`)), next = l.auto ? emisOf(l, left, addDays(c.today, 1), addDays(c.today, 62))[0] : undefined; return { id: a.id, name: a.name, left, emi: l.emi, next: next?.day ?? "" }; });
  return NextResponse.json({ ...baseOf(c, head), main: b.setup.main, accounts: [...b.accs.values()], people: { c: people(b, "c"), s: people(b, "s") }, suppliers: supplierDues(b, facts.purchases, keysOf(b), daysOf(marks)), salary: duesOf(b, "salary_pay", c.today).filter((s) => s.paise < 0).map(({ party, paise }) => ({ party: party.key, name: party.name, paise: -paise })), loans, cheques: list(q), marks: Object.fromEntries([...marks].filter(([, m]) => m.kind || m.days)) });
}
const duesSum = (b: Books, key: string) => { let t = 0; for (const l of b.opening) if (l.acc === key) t += l.p; for (const e of b.entries) if (e.day <= b.today) for (const l of e.lines) if (l.acc === key) t += l.p; return t; };

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null, c = await booksCtx(request, b?.as, true); if (!c.ok) return c.res;
  const { o, today, setup, access, scope } = c, head = await headOf0(o, today);
  if (head === "off") return fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (!head) return noSave();
  const accs = accsOf(head), begin = head.setup.begin, okDay = (d: unknown): d is string => isDay(d) && d <= today && d >= begin, badDay = () => fail(`Choose a date from ${begin} to today.`, `${begin} से आज तक की कोई तारीख़ चुनें।`);
  const desk = { scope, setup, access, o, today, head };
  switch (b?.action) {
    case "take": case "give": {
      const who = cleanWho(b), paise = Math.round(Number(b.paise) || 0), acc = String(b.acc ?? "cash"), client = txt(b.client_id, 40).replace(/[^\w.-]/g, ""), out = b.action === "give"; if (!who || who.party === COUNTER) return out ? fail("Choose the supplier.", "सप्लायर चुनें।") : fail("Choose the customer.", "ग्राहक चुनें।");
      const tds = out ? 0 : Math.max(0, Math.round(Number(b.tds) || 0)); if ((paise <= 0 && !tds) || paise < 0 || paise > 1e13 || tds > 1e13) return fail("Type the amount.", "रकम लिखें।"); if (!isMoneyAcc(acc) || !accs.has(acc)) return fail("Choose cash or a bank account.", "नक़द या bank खाता चुनें।"); if (!okDay(b.day)) return badDay(); const stop = stopDay(head, b.day); if (stop) return stop;
      const mode = acc === "cash" ? "cash" : (["upi", "bank", "cheque"] as const).find((k) => k === b.mode) ?? "bank", r = await (out ? giveTo : takeFrom)(desk, { ...who, phone: txt(b.phone, 15) }, { day: b.day, acc, mode, paise, ref: txt(b.ref, 40), client: client || `${b.action}-${Date.now()}`, ...(tds ? { tds } : {}) });
      const half = r && !isSay(r) ? partly(r, paise) : r; return !r ? noSave() : half ? fail(half.en, half.hi, 409) : NextResponse.json({ ok: true, ids: isSay(r) ? [] : r.ids });
    }
    case "days": {
      const who = cleanWho(b), m = cleanMark(b); if (!who) return fail("Choose the supplier.", "सप्लायर चुनें।");
      const had = head.parties.find((p) => p.side === "s" && p.key === who.party), r = await restAsService("ms_book_parties", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: o, side: "s", key: who.party, name: had?.name || who.name, data: { ...(had?.data ?? {}), days: m.days, ...(b.msme === undefined ? {} : { msme: m.kind, udyam: m.no, trader: m.trader }) }, updated_at: nowIso() }) });
      return r.ok ? NextResponse.json({ ok: true }) : noSave();
    }
    case "cheque": {
      const side = b.side === "in" ? "in" : "out", who = cleanWho(b), paise = Math.round(Number(b.paise) || 0), acc = side === "out" && isSpend(accs, String(b.acc ?? "")) ? String(b.acc) : "";
      if (!who) return fail("Write the name.", "नाम लिखें।"); if (paise <= 0 || paise > 1e13) return fail("Type the amount.", "रकम लिखें।"); if (!isDay(b.day)) return fail("Choose the date on the cheque.", "Cheque पर लिखी तारीख़ चुनें।");
      const r = await restAsService("ms_book_cheques", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: o, side, party: who.party, name: who.name, phone: txt(b.phone, 15), acc, paise, no: txt(b.no, 20), bank: txt(b.bank, 60), day: b.day, account: isUuid(b.account) && accs.has(`bank:${b.account}`) ? b.account : null, bill_id: side === "in" && isUuid(b.bill_id) ? b.bill_id : null, purchase_id: side === "out" && isUuid(b.purchase_id) ? b.purchase_id : null, note: txt(b.note, 200), created_by_name: access.name }) });
      return r.ok ? NextResponse.json({ ok: true }) : noSave();
    }
    case "chequeDone": {
      const state = (["cleared", "bounced", "cancelled"] as const).find((s) => s === b.state), q = await chequeById(o, b.id);
      if (!state || !q) return fail("This cheque was not found.", "यह cheque नहीं मिला।", 404); if (q.state === "cleared" || q.state === "cancelled") return fail("This cheque is already settled.", "इस cheque का काम हो चुका है।"); if (!okDay(b.day)) return badDay();
      if (state !== "cleared") return (await setCheque(o, q.id, "waiting,bounced", { state, done_day: b.day })) ? NextResponse.json({ ok: true }) : noSave();
      const stop = stopDay(head, b.day); if (stop) return stop;
      const r = await clearCheque(desk, q, b.day, q.account && accs.has(`bank:${q.account}`) ? `bank:${q.account}` : head.setup.main ? `bank:${head.setup.main}` : "bank:main"); return !r ? noSave() : isSay(r) ? fail(r.en, r.hi, 409) : NextResponse.json({ ok: true });
    }
  }
  return fail("Nothing to save.", "Save करने को कुछ नहीं है।");
}
