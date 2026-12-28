// The papers of a private limited company (docs/ca-books.md, "Company"): GET ?r=dates (what has to be done by when) | people (directors,
// shareholders, movements of shares) | meet (meetings; &open=<id> one of them with its drafts) | report (the directors' report of &y=) |
// forms (figures for AOC-4 and MGT-7A or MGT-7 of &y=) | about (the company itself). POST { action: "about" | "person" | "shares" | "meeting"
// | "off" (take one off the list) | "year" (answers about a year) | "done" (a date is done) }: the owner's side and the CA. Files: ../file
// ?what=co-… Nothing is filed or sent from here.
import { NextResponse } from "next/server";
import { coBooks, coYearAsked, dropRow, saveAbout, saveDone, saveMeeting, saveMove, savePerson, saveYear, type CoDesk } from "@/lib/books-co-server";
import { aboutView, datesView, formsView, meetingView, meetView, peopleView, reportView } from "@/lib/books-co-view";
import { baseOf, booksCtx, byOf, failSay, headOf0 } from "@/lib/books-server";
import { isSay } from "@/lib/books-setup";
import type { Say } from "@/lib/books";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const gone = () => fail("This was not found.", "यह नहीं मिला।", 404);

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await booksCtx(request, sp.get("as")); if (!c.ok) return c.res; const { o, today, setup } = c, k = await coBooks(o, setup, today);
  if (k === "off") return NextResponse.json({ ready: false, today }); if (!k) return fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502); if (k === "other") return fail("This page is for a private limited company. The kind of business stands in Settings.", "यह page private limited company के लिए है। Business का प्रकार Settings में लिखा होता है।", 409);
  const y = coYearAsked(k, sp.get("y")), base = { ...baseOf(c, k.x.head), years: k.years, y };
  switch (sp.get("r")) {
    case "people": return NextResponse.json({ ...base, people: peopleView(k) });
    case "meet": { const open = sp.get("open"), one = open ? meetingView(k, open) : null; if (open && !one) return gone(); return NextResponse.json({ ...base, meet: meetView(k, sp.get("y") ? Number(sp.get("y")) : null), one }); }
    case "report": return NextResponse.json({ ...base, report: reportView(k, y) });
    case "forms": return NextResponse.json({ ...base, forms: formsView(k, y) });
    case "about": return NextResponse.json({ ...base, about: aboutView(k) });
    default: return NextResponse.json({ ...base, dates: datesView(k) });
  }
}

const done = (r: Say | null) => (r ? failSay(r, 409) : NextResponse.json({ ok: true })), gave = (r: Say | { id: string }) => (isSay(r) ? failSay(r, 409) : NextResponse.json({ ok: true, ...r }));
export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null, c = await booksCtx(request, b?.as, "ca"); if (!c.ok) return c.res; const { o, today } = c, head = await headOf0(o, today);
  if (head === "off") return fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (!head || !b) return fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502); if (head.setup.entity !== "company") return fail("This page is for a private limited company.", "यह page private limited company के लिए है।", 409);
  const d: CoDesk = { o, by: byOf(c), head, today };
  switch (b.action) {
    case "about": return done(await saveAbout(d, b));
    case "person": return gave(await savePerson(d, b));
    case "shares": return gave(await saveMove(d, b));
    case "meeting": return gave(await saveMeeting(d, b));
    case "off": return done(await dropRow(d, b.id));
    case "year": return done(await saveYear(d, b.year, b.data));
    case "done": return done(await saveDone(d, b));
  }
  return fail("Nothing to save.", "Save करने को कुछ नहीं है।");
}
