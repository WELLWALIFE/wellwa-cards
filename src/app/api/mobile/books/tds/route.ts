// TDS and TCS of the books (docs/ca-books.md): GET ?tab=todo | list | challans | quarters | people | mine (&y= the tax year), or ?entry=<id>
// one payment. POST { action: "cut" } writes a tax that was kept back, "add" one by hand (or TCS from a buyer), "again" the same anew with
// today's figures, "keep" leaves the tax and brings the rest up to date, "uncut" takes it back; "challan" the deposit, "receipt" its numbers or more rows, "unchallan" takes it back; "person" who somebody is; "never" an
// expense without TDS; "sales" last year's sales; "setup" what the statements need; "filed" that a statement was filed (also the CA's to
// say). Nothing is deposited or filed from here: the owner does that on the department's site, the CA checks.
import { NextResponse } from "next/server";
import { baseOf, booksCtx, byOf, failSay, headOf0, leaveTrace, type Head } from "@/lib/books-server";
import { isSay } from "@/lib/books-setup";
import { HEAD_KIND, type Quarter } from "@/lib/books-tds";
import { addByHand, changeChallan, cleanCut, keepBack, keepTax, markFiled, payIn, saveNever, savePerson, saveSales, saveTdsPrefs, takeBackChallan, takeBackCut, tdsBook, writeAnew, type TdsDesk } from "@/lib/books-tds-server";
import { challansOf, findItem, kindSays, owedView, payerPrefs, peopleOf, registerOf, statsOf, tdsYears, todoCount, todoOf, yearDates, type TdsBook } from "@/lib/books-tds-view";
import { FILE_STATES, TCS_KINDS } from "@/lib/books-law";
import { fyOf } from "@/lib/books-assets";
import { firstFree } from "@/lib/books-locks";
import { accOf, isMoneyAcc, type Books, type Say } from "@/lib/books";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const freeOf = (h: Head) => firstFree(h.locks, h.setup.begin);
const people = (b: Books, s: "c" | "s") => [...b.parties[s].values()].filter((p) => p.name || p.phone).map((p) => ({ key: p.key, name: p.name, phone: p.phone }));
/** Who can have got a payment: suppliers, everybody with tax details, partners. */
const payees = (t: TdsBook) => { const s = people(t.x.b, "s"), has = new Set(s.map((p) => p.key)); return [...s, ...[...t.payees.values()].filter((p) => p.name && !has.has(p.key)).map((p) => ({ key: p.key, name: p.name, phone: p.phone }))]; };
const money = (b: Books) => [...b.accs.values()].filter((a) => isMoneyAcc(a.key) && !a.off);
/** What customers kept back from this shop in a year: it is asked back with the income tax. */
const keptByOthers = (b: Books, y: number) => b.entries.reduce((a, e) => (fyOf(e.day) === y ? a + e.lines.reduce((n, l) => (l.acc === "tds_rec" && l.p > 0 ? n + l.p : n), 0) : a), 0);

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await booksCtx(request, sp.get("as")); if (!c.ok) return c.res;
  const { o, today, setup } = c, t = await tdsBook(o, setup, today); if (t === "off") return NextResponse.json({ ready: false, today }); if (!t) return fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502);
  const { b, head } = t.x, free = freeOf(head), years = tdsYears(t), typed = Number(sp.get("y")), y = years.includes(typed) ? typed : years[0] ?? fyOf(today), co = b.setup.entity === "company", base = { ...baseOf(c, head), years, y, kinds: kindSays(co, ["140", "141"]), tcs: TCS_KINDS.map((k) => ({ key: k.key, say: { en: k.en, hi: k.hi } })) }, entry = sp.get("entry");
  if (entry) { const f = findItem(t, entry.slice(0, 160), free, sp.get("kind") ?? ""); return f ? NextResponse.json({ ...base, people: payees(t), one: { ...f.view, kind: f.kind, payee: f.i.payee, person: f.p, row: f.i.row, late: false } }) : fail("There is no TDS on this entry.", "इस entry पर TDS नहीं होता।", 404); }
  switch (sp.get("tab")) {
    case "list": return NextResponse.json({ ...base, rows: registerOf(t, y), kept: keptByOthers(b, y), people: { c: people(b, "c"), s: payees(t) }, accounts: money(b) });
    case "challans": return NextResponse.json({ ...base, challans: challansOf(t, y), owed: owedView(t), accounts: money(b) });
    case "quarters": return NextResponse.json({ ...base, stats: statsOf(t, setup, y), dates: yearDates(y), f141: t.cuts.some((r) => r.form === "141" && fyOf(r.day) === y) });
    case "people": return NextResponse.json({ ...base, list: peopleOf(t, y), people: payees(t), heads: Object.keys(HEAD_KIND).map((acc) => { const a = accOf(b, acc); return { acc, name: { en: a.en, hi: a.hi }, no: t.prefs.no.includes(acc) }; }) });
    case "mine": return NextResponse.json({ ...base, prefs: { ...payerPrefs(t, setup), tan: head.prefs.tan, pan: head.prefs.pan || (setup.gstin.length === 15 ? setup.gstin.slice(2, 12) : "") }, states: FILE_STATES.map((s) => ({ key: s.gst, name: s.name })), entityOwn: b.setup.entity === "prop" || b.setup.entity === "huf" });
    default: { const todo = todoOf(t, setup, free); return NextResponse.json({ ...base, todo, n: todoCount(todo), accounts: money(b), people: payees(t) }); }
  }
}

const done = (r: Say | null) => (r ? failSay(r, 409) : NextResponse.json({ ok: true }));
const gave = (r: Say | Record<string, unknown>) => (isSay(r) ? failSay(r, 409) : NextResponse.json({ ok: true, ...r }));
export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null, c = await booksCtx(request, b?.as, b?.action === "filed" ? "ca" : true); if (!c.ok) return c.res;
  const { o, today, setup } = c, by = byOf(c), head = await headOf0(o, today), off = () => fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (head === "off") return off();
  const t = head && b ? await tdsBook(o, setup, today, head) : null; if (t === "off") return off(); if (!t || !b) return fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502);
  const d: TdsDesk = { o, by, t }, reason = String(b.reason ?? "");
  switch (b.action) {
    case "cut": { const q = cleanCut(b); return isSay(q) ? failSay(q) : gave(await keepBack(d, q)); }
    case "add": return gave(await addByHand(d, b));
    case "again": return gave(await writeAnew(d, setup, b.id));
    case "keep": return done(await keepTax(d, b.id));
    case "uncut": return done(await takeBackCut(d, b.id, reason));
    case "challan": return gave(await payIn(d, b));
    case "receipt": return done(await changeChallan(d, b));
    case "unchallan": return done(await takeBackChallan(d, b.id, reason));
    case "person": return gave(await savePerson(d, b));
    case "never": return done(await saveNever(d, String(b.acc ?? ""), b.on !== false));
    case "sales": return done(await saveSales(d, b.year, b.paise));
    case "setup": return done(await saveTdsPrefs(d, b));
    case "filed": {
      const why = await markFiled(d, b); if (why) return failSay(why, 409); const q = Number(b.q) as Quarter;
      await leaveTrace(o, by, b.on === false ? "tdsOpen" : "tdsFiled", { note: `Form ${String(b.form)}`, data: { y: Number(b.y), q, day: b.day ?? null, token: String(b.token ?? "") } }); return NextResponse.json({ ok: true });
    }
  }
  return fail("Nothing to save.", "Save करने को कुछ नहीं है।");
}
