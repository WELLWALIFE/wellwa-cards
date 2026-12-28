// The books (docs/ca-books.md): GET ?view=home | ledger (&acc, &party) | day | fix (&k) | entry (&id) | new (accounts and people to choose
// from) | trial, for ?from & ?to inside the books. Everything is worked out from the papers at the moment of asking (lib/books.ts); nothing is changed by looking.
// POST: { action: "entry" } money in, money out, cash to bank or journal; "spend" an expense, which goes into Expenses; "move" the account
// a payment really used, or the account an expense stands on; "cancel" an entry made by hand (it stays, crossed out, with the reason).
// Seeing needs the rights "reports" and "cost", writing also "expense"; the CA ("books") sees all and writes journal entries, marked as the
// CA's. Nothing is written on a day that is locked. Messages come in both languages: { error, hi }.
import { NextResponse } from "next/server";
import { MOVABLE, isMoneyAcc, sideOf, type Warn } from "@/lib/books";
import { fyOf, fyStart, isDay } from "@/lib/books-assets";
import { openCount } from "@/lib/books-bank-server";
import { asksFor, notesOf } from "@/lib/books-ca-server";
import { coBook, datesView } from "@/lib/books-co-view";
import { finalIn } from "@/lib/books-file-server";
import { accsOf, baseOf, booksCtx, byOf, cancelVoucher, failSay, headOf0, leaveTrace, loadBooks, saveSpend, saveVoucher, setMoves, stopDay, voucherById, writeBooks } from "@/lib/books-server";
import { lockedPaper } from "@/lib/books-locks";
import { cleanVoucher, isSay, isSpend } from "@/lib/books-setup";
import { challansFor } from "@/lib/books-tds-server";
import { bookOf, todoCount, todoOf } from "@/lib/books-tds-view";
import { dayView, entryView, homeView, ledgerView, trialView } from "@/lib/books-view";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const noLoad = () => fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502), noSave = () => fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502), gone = () => fail("Entry not found. It may have been changed since.", "यह entry नहीं मिली। शायद बाद में बदल गई।", 404);

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await booksCtx(request, sp.get("as")); if (!c.ok) return c.res;
  const { o, today, setup } = c, x = await loadBooks(o, setup, today);
  if (x === "off") return NextResponse.json({ ready: false, today }); if (!x) return noLoad();
  const { b, st, head } = x, begin = b.setup.begin, day = (k: string, d: string) => { const v = sp.get(k); return !isDay(v) ? d : v < begin ? begin : v > today ? today : v; };
  const year = fyStart(fyOf(today)), to = day("to", today), from = day("from", year < begin ? begin : year), base = baseOf(c, head);
  if (from > to) return fail("The first date is after the last one.", "पहली तारीख़ आख़िरी के बाद की है।");
  switch (sp.get("view")) {
    case "ledger": { const acc = sp.get("acc") ?? ""; if (!b.accs.has(acc)) return fail("This account was not found.", "यह खाता नहीं मिला।", 404); const party = sp.get("party"); return NextResponse.json({ ...base, ledger: ledgerView(b, acc, party && sideOf(acc) ? party : null, from, to) }); }
    case "day": return NextResponse.json({ ...base, day: dayView(b, from, to) });
    case "fix": { const k = sp.get("k") as Warn; return NextResponse.json({ ...base, day: dayView(b, from, to, (e) => !!e.warn?.includes(k)) }); }
    case "new": { const people = (s: "c" | "s" | "e") => [...b.parties[s].values()].filter((p) => p.name || p.phone).map((p) => ({ key: p.key, name: p.name, phone: p.phone })); return NextResponse.json({ ...base, accounts: [...b.accs.values()], people: { c: people("c"), s: people("s"), e: people("e") }, main: b.setup.main }); }
    case "trial": return NextResponse.json({ ...base, trial: trialView(b, from, to) });
    case "entry": {
      const id = (sp.get("id") ?? "").slice(0, 160), entry = entryView(b, id), [hand, notes] = await Promise.all([/^voucher:/.test(id) ? voucherById(o, id.slice(8)) : null, notesOf(o, id)]); if (!entry && !hand) return gone();
      return NextResponse.json({ ...base, entry, hand: hand && { id: hand.id, code: hand.code, by: hand.created_by_name, at: hand.created_at, ca: hand.ca, cancelled: hand.cancelled }, accounts: [...b.accs.values()], notes: notes ?? [] });
    }
    default: { const home = homeView(b, setup.gstOn, st), [n, asks, cs] = await Promise.all([openCount(o, begin), asksFor(o, base.ca), challansFor(o)]), tds = cs ? todoCount(todoOf(bookOf(x, cs), setup, base.free)) : 0; // The dates of a company only when somebody has begun with its page: before that the app would guess.
      if (b.setup.entity === "company" && (head.prefs.co?.born || x.co?.length)) { const v = datesView(coBook(x, setup, finalIn(x))), n = v.late + v.soon; if (n) home.fix.unshift({ key: "company", n }); }
      if (tds) home.fix.unshift({ key: "tds", n: tds }); if (n) home.fix.unshift({ key: "bank", n }); return NextResponse.json({ ...base, home, asks }); }
  }
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null, c = await booksCtx(request, b?.as, "ca"); if (!c.ok) return c.res;
  const { o, today, setup, access } = c, by = byOf(c), only = !writeBooks(access), head = await headOf0(o, today);
  if (head === "off") return fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (!head) return noSave();
  const accs = accsOf(head), begin = head.setup.begin, owners = () => fail("Only the owner's side can do this. Write a journal entry, or put a question on the entry.", "यह काम मालिक की तरफ़ से होता है। Journal entry लिखें, या entry पर सवाल पूछें।", 403);
  switch (b?.action) {
    case "entry": {
      const v = cleanVoucher(b.entry, { accs, begin, today }); if (isSay(v)) return fail(v.en, v.hi); if (only && v.kind !== "journal") return owners(); const stop = stopDay(head, v.day); if (stop) return stop;
      const row = await saveVoucher(o, v, by); return row ? NextResponse.json({ ok: true, id: `voucher:${row.id}`, code: row.code }) : noSave();
    }
    case "spend": {
      if (only) return owners();
      const acc = String(b.acc ?? ""), from = String(b.from ?? ""), paise = Math.round(Number(b.paise) || 0), day = b.day;
      if (!isSpend(accs, acc)) return fail("Choose what the money was spent on.", "चुनें कि पैसा किस पर ख़र्च हुआ।"); if (!isMoneyAcc(from) || !accs.has(from)) return fail("Choose where the money went from: cash or a bank account.", "चुनें कि पैसा कहाँ से गया: नक़द या bank।");
      if (paise <= 0 || paise > 1e11) return fail("Type the amount.", "रकम लिखें।"); if (!isDay(day) || day > today || day < begin) return fail(`Choose a date from ${begin} to today.`, `${begin} से आज तक की कोई तारीख़ चुनें।`); const stop = stopDay(head, day); if (stop) return stop;
      const id = await saveSpend(o, { day, acc, from, paise, note: String(b.note ?? "").replace(/\s+/g, " ").trim(), store: access.store }, by, typeof b.client_id === "string" ? b.client_id.slice(0, 60) : ""); return id ? NextResponse.json({ ok: true, id: `expense:${id}` }) : noSave();
    }
    case "move": {
      if (only) return owners();
      // Only a payment that really is in the books, and only to an account that exists.
      const id = String(b.id ?? ""), to = String(b.to ?? ""), x = await loadBooks(o, setup, today, head); if (!x || x === "off") return noSave();
      const e = x.b.entries.find((r) => r.id === id); if (!e || !MOVABLE.has(e.src)) return gone(); if (e.day <= head.locks.to) return failSay(lockedPaper(e.day), 409);
      const kept = async (money: string) => { if (!(await setMoves(o, [{ money, acc: to }], access.name))) return noSave(); await leaveTrace(o, by, "move", { note: e.who || e.note, data: { id: e.id, day: e.day, to } }); return NextResponse.json({ ok: true }); };
      if (b.what === "head") {
        if (e.src !== "expense" || !accs.has(to) || isMoneyAcc(to) || sideOf(to) || ["stock_change", "open_diff"].includes(to)) return fail("Choose another account.", "कोई और खाता चुनें।");
        return kept(id.replace(/^expense:/, "head:"));
      }
      if (!accs.has(to) || !(isMoneyAcc(to) || ["online", "emi", "other_money"].includes(to))) return fail("Choose cash or a bank account.", "नक़द या bank खाता चुनें।");
      return kept(id);
    }
    case "cancel": {
      const v = await voucherById(o, b.id), why = String(b.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 200); if (!v) return gone(); if (v.cancelled) return fail("Already cancelled.", "पहले ही रद्द है।");
      if (only && !v.ca) return owners(); if (v.day <= head.locks.to) return failSay(lockedPaper(v.day), 409);
      if (!why) return fail("Write why it is cancelled.", "रद्द करने की वजह लिखें।");
      return (await cancelVoucher(o, v.id, why, access.name)) ? NextResponse.json({ ok: true }) : noSave();
    }
  }
  return fail("Nothing to save.", "Save करने को कुछ नहीं है।");
}
