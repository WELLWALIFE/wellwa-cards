// The CA's page (docs/ca-books.md): GET ?tab=ask (questions, the open ones first) | months (how every month stands) | year (what the file
// of a year has in it) | history. POST { action: "ask" } a question on an entry (&entry) or on the books; "answer"; "settled" (on: false =
// open again); "check" ticks a month (on: false takes the tick away); "lock" closes a month and all before it, "unlock" opens it and all
// after it again, with a reason that stays written. The owner's side and the CA do the same here; each line says who it was.
import { NextResponse } from "next/server";
import { fyEnd, fyOf } from "@/lib/books-assets";
import { cleanText, type NoteView } from "@/lib/books-ca";
import { checksFor, openChecks } from "@/lib/books-checklist";
import { answerCheck, checksOf } from "@/lib/books-checklist-server";
import { answer, ask, asksFor, casOf, checkMonth, lockMonths, monthRows, monthsFor, noteById, notesOf, openMonths, settleNote, traceOf } from "@/lib/books-ca-server";
import { isMonthKey, monthAfter, monthSay } from "@/lib/books-locks";
import { isOver, monthsOf } from "@/lib/books-months";
import { packCounts } from "@/lib/books-paper-server";
import { baseOf, booksCtx, byOf, headOf0, loadBooks, nowIso } from "@/lib/books-server";
import { yearsOf } from "@/lib/books-setup";
import { aboutOf } from "@/lib/books-view";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const noLoad = () => fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502), noSave = () => fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502), gone = () => fail("This question was not found.", "यह सवाल नहीं मिला।", 404);

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await booksCtx(request, sp.get("as")); if (!c.ok) return c.res;
  const { o, today, setup, access } = c, tab = (["months", "year", "history", "checklist"] as const).find((t) => t === sp.get("tab")) ?? "ask", whole = tab === "ask" || tab === "months";
  const x = whole ? await loadBooks(o, setup, today) : null, head = whole ? (x && x !== "off" ? x.head : x) : await headOf0(o, today); if (head === "off") return NextResponse.json({ ready: false, today }); if (!head) return noLoad();
  const [asks, cas] = await Promise.all([asksFor(o, baseOf(c, head).ca), access.owner ? casOf(o, setup) : null]), base = { ...baseOf(c, head), tab, asks, ...(access.owner ? { cas: cas ?? [] } : {}) };
  if (tab === "history") { const rows = await traceOf(o); return rows ? NextResponse.json({ ...base, history: rows }) : noLoad(); }
  // The CA's questions for the shop (lib/books-checklist.ts): the year asked for, its answers, how many are open. Not switched on = the migration has not run.
  if (tab === "checklist") {
    const years = yearsOf(head.setup.begin, today), y = years.find((v) => v === Number(sp.get("y"))) ?? years[0], gst = setup.gstOn, got = await checksOf(o, y); if (got === null) return noLoad();
    const answers = got === "off" ? {} : got; return NextResponse.json({ ...base, checklist: { years, y, gst, on: got !== "off", answers, open: openChecks(answers, gst).length, of: checksFor(gst).length } });
  }
  if (tab === "year") {
    const years = yearsOf(head.setup.begin, today), y = years.find((v) => v === Number(sp.get("y"))) ?? years[0], rows = await monthRows(o), has = await packCounts(o, y); if (!rows || !has) return noLoad();
    const ms = monthsOf(head.setup.begin, today).filter((m) => fyOf(`${m}-15`) === y); return NextResponse.json({ ...base, year: { years, y, over: fyEnd(y) < today, months: ms.length, locked: ms.filter((m) => rows.some((r) => r.month === m && r.locked_at)).length, ...has } });
  }
  if (!x || x === "off") return noLoad();
  if (tab === "months") { const months = await monthsFor(o, x); return months ? NextResponse.json({ ...base, months }) : noLoad(); }
  const notes = await notesOf(o); if (!notes) return noLoad(); const get = new Map(x.b.entries.map((e) => [e.id, e]));
  return NextResponse.json({ ...base, notes: notes.map((n): NoteView => { const e = n.entry ? get.get(n.entry) : undefined; return { ...n, now: e ? aboutOf(x.b, e) : null }; }) });
}

export async function POST(request: Request) {
  // Taken before anything is read: a paper written from now on counts after a lock.
  const at = nowIso(), b = (await request.json().catch(() => null)) as Record<string, unknown> | null, c = await booksCtx(request, b?.as, "ca"); if (!c.ok) return c.res;
  const { o, today, setup } = c, by = byOf(c), text = cleanText(b?.text), ok = (more: Record<string, unknown> = {}) => NextResponse.json({ ok: true, ...more });
  switch (b?.action) {
    case "ask": {
      if (!text) return fail("Write the question.", "सवाल लिखें।"); const entry = String(b.entry ?? "").slice(0, 160); if (!entry) return (await ask(o, by, { entry: "", title: "", day: null, text })) ? ok() : noSave();
      const x = await loadBooks(o, setup, today); if (!x || x === "off") return noSave(); const e = x.b.entries.find((r) => r.id === entry); if (!e) return fail("Entry not found. It may have been changed since.", "यह entry नहीं मिली। शायद बाद में बदल गई।", 404);
      const r = aboutOf(x.b, e); return (await ask(o, by, { entry, title: [...new Set([r.title.en, r.who])].filter(Boolean).join(" · "), day: e.day, text })) ? ok() : noSave();
    }
    case "answer": { const n = await noteById(o, b.id); if (!n) return gone(); if (!text) return fail("Write the answer.", "जवाब लिखें।"); return (await answer(o, by, n.id, text)) ? ok() : noSave(); }
    case "settled": {
      const n = await noteById(o, b.id); if (!n) return gone();
      // Whether an answer is enough says the one who asked: the owner does not close a question of the CA, as long as there is a CA.
      if (n.ca && !by.ca && (await casOf(o, setup))?.length) return fail("Your CA settles this question. Write your answer below it.", "यह सवाल आपके CA बंद करेंगे। नीचे अपना जवाब लिखें।", 403);
      return (await settleNote(o, by, n.id, b.on !== false)) ? ok() : noSave();
    }
    case "answer-check": {
      const h0 = await headOf0(o, today); if (!h0 || h0 === "off") return noSave(); const y = Number(b.y), key = String(b.key ?? ""); if (!yearsOf(h0.setup.begin, today).includes(y) || !checksFor(true).some((c) => c.k === key)) return fail("Which question?", "कौन सा सवाल?");
      return (await answerCheck(o, by, y, key, b.a, b.text)) ? ok() : noSave();
    }
    case "check": case "lock": case "unlock": break;
    default: return fail("Nothing to save.", "Save करने को कुछ नहीं है।");
  }
  /* the months */
  const month = b.month; if (!isMonthKey(month)) return fail("Choose the month.", "महीना चुनें।");
  if (b.action === "unlock") {
    const reason = String(b.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 300); if (reason.length < 3) return fail("Write why it is opened again. The reason stays in the history.", "दोबारा खोलने की वजह लिखें। वजह इतिहास में रहेगी।");
    const got = await openMonths(o, by, month, reason); return !got ? noSave() : got.length ? ok({ months: got }) : fail("This month is open already.", "यह महीना पहले से खुला है।", 409);
  }
  const x = await loadBooks(o, setup, today); if (!x || x === "off") return noSave(); const { b: books, head } = x, name = monthSay(month);
  if (month < books.setup.begin.slice(0, 7)) return fail("The books begin later than this month.", "हिसाब इस महीने के बाद शुरू होता है।"); if (!isOver(month, today)) return fail(`${name.en} is not over yet.`, `${name.hi} अभी पूरा नहीं हुआ है।`);
  if (b.action === "check") return (await checkMonth(o, by, x, month, b.on !== false)) ? ok() : noSave();
  if (!head.saved) return fail("First save the first day of the books in Settings.", "पहले Settings में हिसाब का पहला दिन save करें।", 409);
  const got = await lockMonths(o, by, x, month, at); if (!got) return noSave(); if (!got.length) return fail(`${name.en} is locked already.`, `${name.hi} पहले से lock है।`, 409);
  return ok({ months: got, free: `${monthAfter(month)}-01` });
}
