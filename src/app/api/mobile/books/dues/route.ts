// What is to be paid (docs/ca-books.md): GET the suppliers with their open bills, salaries, loans with the next EMI, and cheques with a
// later date. POST { action: "give" } pays a supplier and "take" is money from a customer, the oldest bill first; "days" the days of credit
// agreed with a supplier; "cheque" writes one down, "chequeDone" when it cleared (then it goes on its bill, purchase or expense), bounced or
// was given back.
import { NextResponse } from "next/server";
import { COUNTER, duesOf, isMoneyAcc, type Books, type Facts } from "@/lib/books";
import { addDays, emisOf, isDay, type LoanData } from "@/lib/books-assets";
import { moneyIn, moneyOut, type Who } from "@/lib/books-money";
import { accsOf, booksCtx, headOf0, list, loadBooks, nowIso, saveSpend, writeBooks, type Head, type Loaded } from "@/lib/books-server";
import { cleanWho, isSay, isSpend } from "@/lib/books-setup";
import { supplierDues } from "@/lib/books-view";
import { isUuid } from "@/lib/jewellery-server";
import { restAsService } from "@/lib/poster-server";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const noSave = () => fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502), txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
export type Cheque = { id: string; side: "in" | "out"; party: string; name: string; phone: string; acc: string; paise: number; no: string; bank: string; day: string; account: string | null; bill_id: string | null; purchase_id: string | null; state: "waiting" | "clearing" | "cleared" | "bounced" | "cancelled"; done_day: string | null; note: string };
const C_COLS = "id,side,party,name,phone,acc,paise,no,bank,day,account,bill_id,purchase_id,state,done_day,note";
const people = (b: Books, s: "c" | "s") => [...b.parties[s].values()].filter((p) => p.name || p.phone).map((p) => ({ key: p.key, name: p.name, phone: p.phone }));
/** A customer's bills with something still to come, the oldest first. */
const openBills = (x: Loaded, party: string) => x.facts.bills.filter((r) => r.kind === "sale" && r.status === "open" && r.balance_paise > 0 && x.b.keyOf.c({ name: r.customer_name, phone: r.customer_phone, gstin: r.customer_gstin }) === party).map((r) => ({ id: r.id, no: r.code, day: r.created_at, left: r.balance_paise }));
const keysOf = (b: Books) => (p: Facts["purchases"][number]) => b.keyOf.s({ name: p.supplier_name, phone: p.supplier_phone, gstin: p.supplier_gstin });
const daysOf = (h: Head) => Object.fromEntries(h.parties.filter((p) => p.side === "s" && Number(p.data.days) > 0).map((p) => [p.key, Number(p.data.days)]));

export async function GET(request: Request) {
  const c = await booksCtx(request, new URL(request.url).searchParams.get("as")); if (!c.ok) return c.res;
  const [x, q] = await Promise.all([loadBooks(c.o, c.setup, c.today), restAsService<Cheque[]>(`ms_book_cheques?owner_id=eq.${c.o}&state=in.(waiting,clearing,bounced)&select=${C_COLS}&order=day,created_at&limit=500`)]);
  if (x === "off") return NextResponse.json({ ready: false, today: c.today }); if (!x || !q.ok) return fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502);
  const { b, facts, head } = x;
  const loans = head.accounts.filter((a) => a.kind === "loan").map((a) => { const l = a.data as unknown as LoanData, left = Math.max(0, -duesSum(b, `loan:${a.id}`)), next = l.auto ? emisOf(l, left, addDays(c.today, 1), addDays(c.today, 62))[0] : undefined; return { id: a.id, name: a.name, left, emi: l.emi, next: next?.day ?? "" }; });
  return NextResponse.json({ ready: true, today: c.today, begin: b.setup.begin, entity: b.setup.entity, saved: head.saved, owner: c.access.owner, write: writeBooks(c.access), name: head.prefs.legal || c.setup.shopName, main: b.setup.main, accounts: [...b.accs.values()], people: { c: people(b, "c"), s: people(b, "s") }, suppliers: supplierDues(b, facts.purchases, keysOf(b), daysOf(head)), salary: duesOf(b, "salary_pay", c.today).filter((s) => s.paise < 0).map(({ party, paise }) => ({ party: party.key, name: party.name, paise: -paise })), loans, cheques: list(q), days: daysOf(head) });
}
const duesSum = (b: Books, key: string) => { let t = 0; for (const l of b.opening) if (l.acc === key) t += l.p; for (const e of b.entries) if (e.day <= b.today) for (const l of e.lines) if (l.acc === key) t += l.p; return t; };

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null, c = await booksCtx(request, b?.as, true); if (!c.ok) return c.res;
  const { o, today, setup, access, scope } = c, head = await headOf0(o, today);
  if (head === "off") return fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (!head) return noSave();
  const accs = accsOf(head), begin = head.setup.begin, okDay = (d: unknown): d is string => isDay(d) && d <= today && d >= begin, badDay = () => fail(`Choose a date from ${begin} to today.`, `${begin} से आज तक की कोई तारीख़ चुनें।`);
  /** Pays a supplier: the bill asked for first, then the oldest. */
  const give = async (who: Who, x: { day: string; acc: string; mode: "cash" | "upi" | "bank" | "cheque"; paise: number; ref: string; client: string; first?: string | null }) => {
    const all = await loadBooks(o, setup, today, head); if (!all || all === "off") return null;
    const due = supplierDues(all.b, all.facts.purchases, keysOf(all.b), {}).find((d) => d.party === who.party), open = (due?.open ?? []).sort((p, q) => Number(q.id === x.first) - Number(p.id === x.first) || (p.day < q.day ? -1 : 1));
    return moneyOut({ scope, setup, access, day: x.day, acc: x.acc, mode: x.mode, paise: x.paise, ref: x.ref, client: x.client }, { ...who, name: who.name || due?.name.en || "", phone: who.phone || due?.phone || "" }, open);
  };
  /** From a customer: the bill asked for first, then the oldest. */
  const take = async (who: Who, x: { day: string; acc: string; mode: "cash" | "upi" | "bank" | "cheque"; paise: number; ref: string; client: string; first?: string | null }) => {
    const all = await loadBooks(o, setup, today, head); if (!all || all === "off") return null;
    const p = all.b.parties.c.get(who.party), ids = openBills(all, who.party).map((r) => r.id);
    return moneyIn({ scope, setup, access, day: x.day, acc: x.acc, mode: x.mode, paise: x.paise, ref: x.ref, client: x.client }, { ...who, name: who.name || p?.name || "", phone: who.phone || p?.phone || "" }, x.first ? [x.first, ...ids.filter((i) => i !== x.first)] : ids);
  };
  switch (b?.action) {
    case "take": case "give": {
      const who = cleanWho(b), paise = Math.round(Number(b.paise) || 0), acc = String(b.acc ?? "cash"), client = txt(b.client_id, 40), out = b.action === "give"; if (!who || who.party === COUNTER) return out ? fail("Choose the supplier.", "सप्लायर चुनें।") : fail("Choose the customer.", "ग्राहक चुनें।");
      if (paise <= 0 || paise > 1e13) return fail("Type the amount.", "रकम लिखें।"); if (!isMoneyAcc(acc) || !accs.has(acc)) return fail("Choose cash or a bank account.", "नक़द या bank खाता चुनें।"); if (!okDay(b.day)) return badDay();
      const mode = acc === "cash" ? "cash" : (["upi", "bank", "cheque"] as const).find((k) => k === b.mode) ?? "bank", r = await (out ? give : take)({ ...who, phone: txt(b.phone, 15) }, { day: b.day, acc, mode, paise, ref: txt(b.ref, 40), client: client || `${b.action}-${Date.now()}` });
      return !r ? noSave() : isSay(r) ? fail(r.en, r.hi, 409) : NextResponse.json({ ok: true, ids: r.ids });
    }
    case "days": {
      const who = cleanWho(b), days = Math.min(365, Math.max(0, Math.round(Number(b.days) || 0))); if (!who) return fail("Choose the supplier.", "सप्लायर चुनें।");
      const had = head.parties.find((p) => p.side === "s" && p.key === who.party), r = await restAsService("ms_book_parties", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: o, side: "s", key: who.party, name: had?.name || who.name, data: { ...(had?.data ?? {}), days }, updated_at: nowIso() }) });
      return r.ok ? NextResponse.json({ ok: true }) : noSave();
    }
    case "cheque": {
      const side = b.side === "in" ? "in" : "out", who = cleanWho(b), paise = Math.round(Number(b.paise) || 0), acc = side === "out" && isSpend(accs, String(b.acc ?? "")) ? String(b.acc) : "";
      if (!who) return fail("Write the name.", "नाम लिखें।"); if (paise <= 0 || paise > 1e13) return fail("Type the amount.", "रकम लिखें।"); if (!isDay(b.day)) return fail("Choose the date on the cheque.", "Cheque पर लिखी तारीख़ चुनें।");
      const r = await restAsService("ms_book_cheques", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: o, side, party: who.party, name: who.name, phone: txt(b.phone, 15), acc, paise, no: txt(b.no, 20), bank: txt(b.bank, 60), day: b.day, account: isUuid(b.account) && accs.has(`bank:${b.account}`) ? b.account : null, bill_id: side === "in" && isUuid(b.bill_id) ? b.bill_id : null, purchase_id: side === "out" && isUuid(b.purchase_id) ? b.purchase_id : null, note: txt(b.note, 200), created_by_name: access.name }) });
      return r.ok ? NextResponse.json({ ok: true }) : noSave();
    }
    case "chequeDone": {
      const state = (["cleared", "bounced", "cancelled"] as const).find((s) => s === b.state), q = isUuid(b.id) ? list(await restAsService<Cheque[]>(`ms_book_cheques?id=eq.${b.id}&owner_id=eq.${o}&select=${C_COLS}&limit=1`))[0] : undefined;
      if (!state || !q) return fail("This cheque was not found.", "यह cheque नहीं मिला।", 404); if (q.state === "cleared" || q.state === "cancelled") return fail("This cheque is already settled.", "इस cheque का काम हो चुका है।"); if (!okDay(b.day)) return badDay();
      const set = (from: string, patch: Record<string, unknown>) => restAsService<{ id: string }[]>(`ms_book_cheques?id=eq.${q.id}&owner_id=eq.${o}&state=in.(${from})&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: nowIso() }) }).then(list);
      if (state !== "cleared") return (await set("waiting,bounced", { state, done_day: b.day })).length ? NextResponse.json({ ok: true }) : noSave();
      // Taken in hand first, so that two taps do not write the money twice.
      if (!(await set("waiting,bounced", { state: "clearing" })).length) return fail("This cheque is being written already.", "यह cheque अभी लिखा जा रहा है।", 409);
      const acc = q.account && accs.has(`bank:${q.account}`) ? `bank:${q.account}` : head.setup.main ? `bank:${head.setup.main}` : "bank:main", who: Who = { party: q.party, name: q.name, phone: q.phone }, ref = ["Cheque", q.no].filter(Boolean).join(" "), m = { day: b.day, acc, mode: "cheque" as const, paise: q.paise, ref, client: `chq-${q.id}` };
      let ok = false, why = noSave();
      if (q.acc) ok = !!(await saveSpend(o, { day: b.day, acc: q.acc, from: acc, paise: q.paise, note: [q.name, ref].filter(Boolean).join(" · "), store: "" }, { id: scope.userId, name: access.name, ca: false }));
      else {
        const r = q.side === "in" ? await take(who, { ...m, first: q.bill_id }) : await give(who, { ...m, first: q.purchase_id });
        if (r && isSay(r)) why = fail(r.en, r.hi, 409); else ok = !!r;
      }
      await set("clearing", ok ? { state: "cleared", done_day: b.day } : { state: "waiting" }); return ok ? NextResponse.json({ ok: true }) : why;
    }
  }
  return fail("Nothing to save.", "Save करने को कुछ नहीं है।");
}
