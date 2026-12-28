// The statements of the books for the screen (docs/ca-books.md): GET ?r=pl | bs (the year &y, up to &to) in whole rupees with what each
// line is made of; stock | assets | owed | owing as a table; without ?r= what there is to choose from.
// POST { action: "stock" } the value of the goods counted on a 31 March (null = the item list again); "last" the profit and loss of the
// year before the books; "place" an account on another line of its side. Files: ../file.
import { NextResponse } from "next/server";
import { accOf, isPl, type Books } from "@/lib/books";
import { agesOf } from "@/lib/books-ages";
import { fyEnd, fyOf } from "@/lib/books-assets";
import { askOf, finalFor, keptGoods, typedLast } from "@/lib/books-file-server";
import { canMove, cleanLast, fits, isPlace, LAST_LINES, PLACES, placesFor, type Final, type Side } from "@/lib/books-final";
import { agesReport, stockReport, wearReport } from "@/lib/books-report";
import { lockedPaper } from "@/lib/books-locks";
import { accsOf, baseOf, booksCtx, byOf, failSay, headOf0, leaveTrace, loadBooks, nowIso, saveHead } from "@/lib/books-server";
import { yearsOf } from "@/lib/books-setup";
import { explainProfit } from "@/lib/books-statements";
import { restAsService } from "@/lib/poster-server";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const noSave = () => fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502);
/** Which accounts of a statement can stand on another line, and on which ones. */
function moves(b: Books, f: Final, r: "bs" | "pl") {
  const say = (s: Side) => placesFor(s, b.setup.entity).map((k) => ({ k, en: PLACES[k].en, hi: PLACES[k].hi })), accs = new Set(f[r].flatMap((x) => (x.kids ?? []).flatMap((k) => (k.acc ? [k.acc] : []))));
  return { choices: r === "bs" ? { has: say("has"), owes: say("owes") } : { in: say("in"), out: say("out") }, movable: [...accs].filter((k) => { const a = accOf(b, k); return canMove(a) && isPl(a.g) === (r === "pl"); }) };
}

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await booksCtx(request, sp.get("as")); if (!c.ok) return c.res;
  const { o, today, setup } = c, x = await loadBooks(o, setup, today); if (x === "off") return NextResponse.json({ ready: false, today });
  if (!x) return fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502);
  const { b, facts, st, head } = x, begin = b.setup.begin, a = askOf(sp, begin, today, b.setup.entity), r = sp.get("r") ?? "";
  const base = { ...baseOf(c, head), years: yearsOf(begin, today), y: a.y, to: a.to };
  switch (r) {
    case "pl": case "bs": {
      const f = finalFor(x, a.y, a.to, 100), first = a.y === fyOf(begin), rest = r === "bs" ? { pl: [] } : { bs: [] };
      return NextResponse.json({ ...base, final: { ...f, ...rest }, ...moves(b, f, r), place: head.prefs.place, ...(r === "pl" ? { why: explainProfit(b, facts, st, f.from, a.to), ...(first ? { last: typedLast(x), lastLines: LAST_LINES } : {}) } : {}) });
    }
    case "stock": { const said = keptGoods(x, a.to), day = fyEnd(a.y); return NextResponse.json({ ...base, report: stockReport(st, a.to, said), count: day <= today ? { year: a.y, day, said: x.head.years.find((v) => v.year === a.y)?.stock_paise ?? null, list: st.on(day).total } : null }); }
    case "assets": return NextResponse.json({ ...base, report: wearReport(b, head.accounts, a.from, a.to) });
    case "tally": return NextResponse.json({ ...base, goods: b.stockAt(a.to) });
    case "owed": case "owing": { const key = r === "owed" ? "customers" : "suppliers"; return NextResponse.json({ ...base, report: agesReport(agesOf(b, facts, key, a.to), key) }); }
  }
  return NextResponse.json({ ...base, banks: [...b.accs.values()].filter((v) => v.g === "bank" && !v.off).map((v) => ({ acc: v.key, en: v.en, hi: v.hi })), machines: [...b.accs.values()].some((v) => v.g === "fixed") });
}

export async function POST(request: Request) {
  // Which line of a statement an account stands on is also the CA's to say; the goods and last year's figures are the owner's.
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null, c = await booksCtx(request, b?.as, b?.action === "place" ? "ca" : true); if (!c.ok) return c.res;
  const { o, today, access } = c, head = await headOf0(o, today), by = byOf(c);
  if (head === "off") return fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (!head) return noSave();
  const year = Number(b?.year), first = fyOf(head.setup.begin), had = head.years.find((r) => r.year === year);
  const keep = async (row: Record<string, unknown>) => ((await restAsService("ms_book_years", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: o, year, stock_paise: had?.stock_paise ?? null, stock_by_name: had?.stock_by_name ?? "", stock_at: had?.stock_at ?? null, data: had?.data ?? {}, ...row, updated_at: nowIso() }) })).ok);
  switch (b?.action) {
    case "stock": {
      if (!Number.isInteger(year) || year < first || fyEnd(year) > today) return fail("The goods are counted on 31 March, for a year that is over.", "माल की गिनती 31 मार्च की होती है, उस साल की जो पूरा हो चुका है।");
      if (fyEnd(year) <= head.locks.to) return failSay(lockedPaper(fyEnd(year)), 409);
      const paise = b.paise === null ? null : Math.round(Number(b.paise)); if (paise !== null && (!Number.isFinite(paise) || paise < 0 || paise > 1e13)) return fail("Type the value of the goods.", "माल की क़ीमत लिखें।");
      if (!(await keep({ stock_paise: paise, stock_by_name: paise === null ? "" : access.name, stock_at: paise === null ? null : nowIso(), data: Object.fromEntries(Object.entries(had?.data ?? {}).filter(([k]) => k !== "kept")) }))) return noSave();
      await leaveTrace(o, by, "stock", { month: fyEnd(year).slice(0, 7), data: { was: had?.stock_paise ?? null, now: paise } }); return NextResponse.json({ ok: true });
    }
    case "last": {
      if (year !== first - 1) return fail("Only the year before the first day can be typed in.", "सिर्फ़ पहले दिन से पहले वाला साल लिखा जा सकता है।"); if (fyEnd(first) <= head.locks.to) return failSay(lockedPaper(fyEnd(first)), 409);
      if (!(await keep({ data: { ...(had?.data ?? {}), pl: cleanLast(b.pl) } }))) return noSave(); await leaveTrace(o, by, "last", { data: { year } }); return NextResponse.json({ ok: true });
    }
    case "place": {
      const acc = String(b.acc ?? ""), to = b.to, a = accsOf(head).get(acc); if (!a || !canMove(a)) return fail("This account cannot be moved.", "यह खाता दूसरी जगह नहीं जा सकता।");
      if (!head.saved) return fail("First save the first day in Settings.", "पहले Settings में पहला दिन save करें।");
      const place = { ...head.prefs.place }; if (to === null || to === "") delete place[acc]; else { if (!isPlace(to) || !fits(a, to, head.setup.entity)) return fail("Choose another line.", "कोई और line चुनें।"); place[acc] = to; }
      if (!(await saveHead(o, { begin: head.setup.begin, entity: head.setup.entity, prefs: { ...head.prefs, place }, opening: head.opening }, access.name))) return noSave();
      await leaveTrace(o, by, "place", { note: a.en, data: { acc, was: head.prefs.place[acc] ?? null, now: place[acc] ?? null } }); return NextResponse.json({ ok: true });
    }
  }
  return fail("Nothing to save.", "Save करने को कुछ नहीं है।");
}
