// The books (docs/ca-books.md): GET ?view=home | ledger (&acc, &party) | day | fix (&k) | entry (&id) | new (accounts and people to choose
// from) | trial, for ?from & ?to inside the books. Everything is worked out from the papers at the moment of asking (lib/books.ts); nothing is changed by looking.
// POST: { action: "entry" } money in, money out, cash to bank or journal; "spend" an expense, which goes into Expenses; "move" the account
// a payment really used, or the account an expense stands on; "cancel" an entry made by hand (it stays, crossed out, with the reason).
// Seeing needs the rights "reports" and "cost", writing also "expense". Messages come in both languages: { error, hi }.
import { NextResponse } from "next/server";
import { MOVABLE, isMoneyAcc, sideOf, type Warn } from "@/lib/books";
import { fyOf, fyStart, isDay } from "@/lib/books-assets";
import { openCount } from "@/lib/books-bank-server";
import { accsOf, booksCtx, cancelVoucher, headOf0, loadBooks, saveSpend, saveVoucher, setMoves, voucherById, writeBooks } from "@/lib/books-server";
import { cleanVoucher, isSay, isSpend } from "@/lib/books-setup";
import { dayView, entryView, homeView, ledgerView, trialView } from "@/lib/books-view";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const noLoad = () => fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502), noSave = () => fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502), gone = () => fail("Entry not found. It may have been changed since.", "यह entry नहीं मिली। शायद बाद में बदल गई।", 404);

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await booksCtx(request, sp.get("as")); if (!c.ok) return c.res;
  const { o, today, setup, access } = c, x = await loadBooks(o, setup, today);
  if (x === "off") return NextResponse.json({ ready: false, today }); if (!x) return noLoad();
  const { b, st, head } = x, begin = b.setup.begin, day = (k: string, d: string) => { const v = sp.get(k); return !isDay(v) ? d : v < begin ? begin : v > today ? today : v; };
  const year = fyStart(fyOf(today)), to = day("to", today), from = day("from", year < begin ? begin : year), base = { ready: true, today, begin, entity: b.setup.entity, saved: head.saved, owner: access.owner, write: writeBooks(access), name: head.prefs.legal || setup.shopName };
  if (from > to) return fail("The first date is after the last one.", "पहली तारीख़ आख़िरी के बाद की है।");
  switch (sp.get("view")) {
    case "ledger": { const acc = sp.get("acc") ?? ""; if (!b.accs.has(acc)) return fail("This account was not found.", "यह खाता नहीं मिला।", 404); const party = sp.get("party"); return NextResponse.json({ ...base, ledger: ledgerView(b, acc, party && sideOf(acc) ? party : null, from, to) }); }
    case "day": return NextResponse.json({ ...base, day: dayView(b, from, to) });
    case "fix": { const k = sp.get("k") as Warn; return NextResponse.json({ ...base, day: dayView(b, from, to, (e) => !!e.warn?.includes(k)) }); }
    case "new": { const people = (s: "c" | "s" | "e") => [...b.parties[s].values()].filter((p) => p.name || p.phone).map((p) => ({ key: p.key, name: p.name, phone: p.phone })); return NextResponse.json({ ...base, accounts: [...b.accs.values()], people: { c: people("c"), s: people("s"), e: people("e") }, main: b.setup.main }); }
    case "trial": return NextResponse.json({ ...base, trial: trialView(b, from, to) });
    case "entry": {
      const id = sp.get("id") ?? "", entry = entryView(b, id), hand = /^voucher:/.test(id) ? await voucherById(o, id.slice(8)) : null; if (!entry && !hand) return gone();
      return NextResponse.json({ ...base, entry, hand: hand && { id: hand.id, code: hand.code, by: hand.created_by_name, at: hand.created_at, ca: hand.ca, cancelled: hand.cancelled }, accounts: [...b.accs.values()] });
    }
    default: { const home = homeView(b, setup.gstOn, st), n = await openCount(o, begin); if (n) home.fix.unshift({ key: "bank", n }); return NextResponse.json({ ...base, home }); }
  }
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null, c = await booksCtx(request, b?.as, true); if (!c.ok) return c.res;
  const { o, today, setup, access, scope } = c, by = { id: scope.userId, name: access.name, ca: false }, head = await headOf0(o, today);
  if (head === "off") return fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (!head) return noSave();
  const accs = accsOf(head), begin = head.setup.begin;
  switch (b?.action) {
    case "entry": {
      const v = cleanVoucher(b.entry, { accs, begin, today }); if (isSay(v)) return fail(v.en, v.hi);
      const row = await saveVoucher(o, v, by); return row ? NextResponse.json({ ok: true, id: `voucher:${row.id}`, code: row.code }) : noSave();
    }
    case "spend": {
      const acc = String(b.acc ?? ""), from = String(b.from ?? ""), paise = Math.round(Number(b.paise) || 0), day = b.day;
      if (!isSpend(accs, acc)) return fail("Choose what the money was spent on.", "चुनें कि पैसा किस पर ख़र्च हुआ।"); if (!isMoneyAcc(from) || !accs.has(from)) return fail("Choose where the money went from: cash or a bank account.", "चुनें कि पैसा कहाँ से गया: नक़द या bank।");
      if (paise <= 0 || paise > 1e11) return fail("Type the amount.", "रकम लिखें।"); if (!isDay(day) || day > today || day < begin) return fail(`Choose a date from ${begin} to today.`, `${begin} से आज तक की कोई तारीख़ चुनें।`);
      const id = await saveSpend(o, { day, acc, from, paise, note: String(b.note ?? "").replace(/\s+/g, " ").trim(), store: access.store }, by); return id ? NextResponse.json({ ok: true, id: `expense:${id}` }) : noSave();
    }
    case "move": {
      // Only a payment that really is in the books, and only to an account that exists.
      const id = String(b.id ?? ""), to = String(b.to ?? ""), x = await loadBooks(o, setup, today, head); if (!x || x === "off") return noSave();
      const e = x.b.entries.find((r) => r.id === id); if (!e || !MOVABLE.has(e.src)) return gone();
      if (b.what === "head") {
        if (e.src !== "expense" || !accs.has(to) || isMoneyAcc(to) || sideOf(to) || ["stock_change", "open_diff"].includes(to)) return fail("Choose another account.", "कोई और खाता चुनें।");
        return (await setMoves(o, [{ money: id.replace(/^expense:/, "head:"), acc: to }], access.name)) ? NextResponse.json({ ok: true }) : noSave();
      }
      if (!accs.has(to) || !(isMoneyAcc(to) || ["online", "emi", "other_money"].includes(to))) return fail("Choose cash or a bank account.", "नक़द या bank खाता चुनें।");
      return (await setMoves(o, [{ money: id, acc: to }], access.name)) ? NextResponse.json({ ok: true }) : noSave();
    }
    case "cancel": {
      const v = await voucherById(o, b.id), why = String(b.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 200); if (!v) return gone(); if (v.cancelled) return fail("Already cancelled.", "पहले ही रद्द है।");
      if (!why) return fail("Write why it is cancelled.", "रद्द करने की वजह लिखें।");
      return (await cancelVoucher(o, v.id, why, access.name)) ? NextResponse.json({ ok: true }) : noSave();
    }
  }
  return fail("Nothing to save.", "Save करने को कुछ नहीं है।");
}
