// The year-end sheets of the books (docs/ca-books.md): GET ?r=match (what does not agree) | tax (computation, advance tax) | itr (figures by
// the items of the return) | audit (data sheet of the tax audit) | ask (what the books do not know), &y= the year. POST { action: "tax" }
// keeps what was typed for a year, "tick" one payment (the CA lets it pass, or it belongs to the year before). Both are open to the CA too.
// Files: ../file ?what=match | tax | itr | audit. Nothing is filed or sent from here.
import { NextResponse } from "next/server";
import { auditOf } from "@/lib/books-audit";
import { itrNote, itrOf, itrReports } from "@/lib/books-itr";
import { baseOf, booksCtx, byOf, failSay, headOf0 } from "@/lib/books-server";
import { factsFor, matchFor, outwardOf, saveTax, saveTick, yearAsked, yearBooks, type YearBooks } from "@/lib/books-year-server";
import { ownAudit, taxYears, type YearFacts } from "@/lib/books-year-facts";
import { shortOf, taxView, topOf } from "@/lib/books-year-view";
import { yearsOf } from "@/lib/books-setup";
import type { MsSetup } from "@/lib/mobile";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
/** What the form starts with, and what the app can say to it from the year before. In the first year worked out here the values of machines come from the last return. */
function details(d: YearBooks, ms: MsSetup, v: YearFacts) {
  const first = v.y === taxYears(d.x).at(-1), last = first ? null : factsFor(d, ms, v.y - 1).income;
  return { t: v.t, blocks: v.income.blocks.map((b) => ({ key: b.key, say: b.say, open: b.open, from: b.from })), first, over: v.over, part: v.part, begin: v.from, presumed: { ok: v.presumed.ok, why: v.presumed.why, prof: v.presumed.prof }, sofar: v.income.sofar, before: last ? { loss: last.loss, wear: last.wear } : null };
}

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await booksCtx(request, sp.get("as")); if (!c.ok) return c.res;
  const { o, today, setup } = c, d = await yearBooks(o, setup, today); if (d === "off") return NextResponse.json({ ready: false, today }); if (!d) return fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502);
  // The comparison with GST, bank and TDS is there for every year of the books, the income tax only for those whose rates are known.
  const r = sp.get("r"), tax = ["tax", "itr", "audit", "ask"].includes(r ?? ""), all = yearsOf(d.x.b.setup.begin, today), asked = all.find((n) => String(n) === sp.get("y")), y = !tax && asked !== undefined ? asked : yearAsked(d.x, sp.get("y"), today), v = factsFor(d, setup, y), base = { ...baseOf(c, d.x.head), years: tax ? taxYears(d.x) : all, y, top: topOf(v) };
  switch (r) {
    case "tax": return NextResponse.json({ ...base, tax: taxView(v) });
    case "itr": { const i = itrOf(v, outwardOf(v)); return NextResponse.json({ ...base, itr: { form: i.form, why: i.why, stops: i.stops, note: itrNote(y), tables: itrReports(v, i).map((t) => ({ ...shortOf(t, 400), notes: [] })) } }); }
    case "audit": { const a = auditOf(v); return NextResponse.json({ ...base, audit: { ...a, clauses: a.clauses.map((k) => ({ ...k, t: k.t ? shortOf(k.t, 40) : null })), need: v.need, own: ownAudit(v) } }); }
    case "ask": return NextResponse.json({ ...base, ask: details(d, setup, v) });
    default: { const m = await matchFor(o, setup, d, v); return NextResponse.json({ ...base, match: { ...m, tables: Object.fromEntries(Object.entries(m.tables).map(([g, ts]) => [g, ts.map((t) => shortOf(t))])) } }); }
  }
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null, c = await booksCtx(request, b?.as, "ca"); if (!c.ok) return c.res;
  const { o, today } = c, head = await headOf0(o, today), by = byOf(c); if (head === "off") return fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (!head || !b) return fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502);
  const why = b.action === "tax" ? await saveTax(o, by, head, today, b.year, b.tax) : b.action === "tick" && (b.k === "free" || b.k === "before") ? await saveTick(o, by, head, today, { year: b.year, k: b.k, id: b.id, on: b.on !== false }) : { en: "Nothing to save.", hi: "Save करने को कुछ नहीं है।" };
  return why ? failSay(why, 409) : NextResponse.json({ ok: true });
}
