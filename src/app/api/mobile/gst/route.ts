// GST of a month (?month=YYYY-MM): tax on the sales, credit on the purchases, the GSTR-3B summary and our purchases matched with the
// GSTR-2B file (all worked out in lib/gst.ts). POST keeps what the owner fills in: the file, last month's credit, tax details of
// purchases. Needs the rights "reports" and "cost". Nothing here talks to a government site; filing is apart (/api/mobile/gst/filing).
// A month whose GSTR-3B is filed stays as it is: what is still missing in it may be written in, what is there may not be changed.
// Messages come in both languages: { error, hi }.
import { NextResponse } from "next/server";
import { cleanGstin, cleanHeads, clean2bDocs, isMonth, monthRange, ownName, workMonth } from "@/lib/gst";
import { stopLocked } from "@/lib/books-lock-server";
import { closedMonths } from "@/lib/gst-filing-server";
import { costLines, filledIn, gstMonth, monthsOf, saveMonth, saveTax, taxDays } from "@/lib/gst-server";
import { inRange } from "@/lib/jewellery-reports";
import { istDay } from "@/lib/jewellery-server";
import { buildMsReport } from "@/lib/mobile-reports";
import { msCtx, msDenied, msHas, shopOf } from "@/lib/mobile-server";

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await msCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  const { scope, setup, access } = c, o = scope.ownerId;
  if (!msHas(access, "reports") || !msHas(access, "cost")) return msDenied("see the GST page");
  const today = istDay(), asked = sp.get("month"), month = isMonth(asked) && asked <= today.slice(0, 7) ? asked : workMonth(today);
  const head = { month, today, gstOn: setup.gstOn, gstin: setup.gstin, stateCode: setup.stateCode, owner: scope.role === "owner" };
  if (!setup.gstOn || !setup.gstin) return NextResponse.json({ ...head, ready: true });
  const [m, shop, closed] = await Promise.all([gstMonth(o, setup, month), shopOf(o, setup), closedMonths(o)]);
  if (m === null) return NextResponse.json({ error: "Could not load this month. Try again.", hi: "यह महीना नहीं खुला। दोबारा कोशिश करें।" }, { status: 502 });
  if (m === "off") return NextResponse.json({ ...head, ready: false });
  const range = monthRange(month), mine = m.books.filter((b) => inRange(b.day, range));
  // The GSTR-1 and HSN files are the same ones the Reports page makes; of that report only the tax part is sent here.
  const { gstr1, hsn } = buildMsReport(m.bills, [], setup.stateCode, range);
  // Tax details can be filled in for this month's purchases, and for older ones that the file brought up.
  const ids = [...new Set([...mine.map((b) => b.id), ...(m.match ?? []).flatMap((r) => (r.book ? [r.book.id] : []))])];
  return NextResponse.json({ ...head, ready: true, shop: ownName(shop), sum: m.sum, gstr1, hsn, range, books: mine, lines: await costLines(o, ids, m.lines), match: m.match, file: m.row?.file ?? null, file_at: m.row?.file_at ?? null, opening: m.sum.opening, basis: m.row?.basis ?? "2b", filed: { gstr1: !!closed?.gstr1.includes(month), gstr3b: !!closed?.gstr3b.includes(month), unsure: (closed?.unsure ?? []).filter((x) => x.endsWith(month)).map((x) => x.split(" ")[0]) } });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const c = await msCtx(request, typeof b?.as === "string" ? b.as : null);
  if (!c.ok) return c.res;
  const { scope, setup, access } = c, o = scope.ownerId;
  if (!msHas(access, "reports") || !msHas(access, "cost")) return msDenied("change the GST page");
  const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
  const month = b?.month, noMonth = () => fail("Choose the month first.", "पहले महीना चुनें।"), notSaved = () => fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502), nothing = () => fail("Nothing to save.", "Save करने को कुछ नहीं है।");
  /** The answer that stops a change of a filed month; null = go on. `there` = is there something already that the filed return rests on? */
  const closed = async (there: (months: string[]) => boolean | null | Promise<boolean | null>) => {
    const months = (await closedMonths(o))?.gstr3b, at = months && (months.length ? await there(months) : false);
    return at === false ? null : at ? fail("GSTR-3B of this month is filed, so this can no longer be changed.", "इस महीने की GSTR-3B भरी जा चुकी है, इसलिए यह अब नहीं बदला जा सकता।", 409) : notSaved();
  };
  switch (b?.action) {
    case "file": {
      if (!isMonth(month) || month > istDay().slice(0, 7)) return noMonth();
      const of = cleanGstin(b.gstin);
      if (!of || of !== setup.gstin) return fail(`This file is of another GSTIN (${of || "none"}). Yours in the settings is ${setup.gstin || "not filled in"}.`, `यह file किसी और GSTIN की है (${of || "कोई नहीं"})। Settings में आपका GSTIN ${setup.gstin || "भरा नहीं"} है।`);
      const raw = Array.isArray(b.docs) ? b.docs : [], docs = clean2bDocs(raw), n = (v: unknown) => Math.max(0, Math.min(99999, Math.round(Number(v)) || 0));
      if (raw.length > 5000) return fail("This file has more than 5000 bills. Please match this month on the portal.", "इस file में 5000 से ज़्यादा बिल हैं। इस महीने का मिलान portal पर करें।");
      if (docs.length !== raw.length) return fail("Some bills in this file could not be read, so nothing was kept.", "इस file के कुछ बिल पढ़े नहीं गए, इसलिए कुछ भी save नहीं किया।");
      const stop = await closed(async (f) => (f.includes(month) ? (await monthsOf(o, month, month))?.some((m) => m.docs) ?? null : false)); if (stop) return stop;
      const file = { name: String(b.name ?? "").replace(/[^\p{L}\p{N}._ ()-]/gu, "").slice(0, 80), made: String(b.made ?? "").slice(0, 10), count: docs.length, other: n(b.other), rejected: n(b.rejected), cess: docs.reduce((a, d) => a + d.cess, 0) };
      return (await saveMonth(o, month, { docs, file, file_at: new Date().toISOString(), file_by: access.name })) ? NextResponse.json({ ok: true, month }) : notSaved();
    }
    case "drop": {
      if (!isMonth(month)) return noMonth();
      const stop = await closed((f) => f.includes(month)); if (stop) return stop;
      return (await saveMonth(o, month, { docs: null, file: null, file_at: null, file_by: "" })) ? NextResponse.json({ ok: true }) : notSaved();
    }
    case "month": {
      if (!isMonth(month)) return noMonth();
      const patch = { ...(b.opening !== undefined ? { opening: cleanHeads(b.opening) } : {}), ...(b.basis === "books" || b.basis === "2b" ? { basis: b.basis as "books" | "2b" } : {}) };
      if (!Object.keys(patch).length) return nothing();
      const stop = (await closed((f) => f.includes(month))) ?? (await stopLocked(o, [{ day: monthRange(month).to }])); if (stop) return stop;
      return (await saveMonth(o, month, patch)) ? NextResponse.json({ ok: true }) : notSaved();
    }
    case "tax": {
      const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 100) as Record<string, unknown>[];
      if (!rows.length) return nothing();
      const stop = await closed((f) => filledIn(o, rows, f)); if (stop) return stop;
      const days = await taxDays(o, rows); if (!days) return notSaved(); const shut = await stopLocked(o, days); if (shut) return shut;
      let done = 0;
      // Ten at a time: a whole month filled in from the file must not open a hundred connections.
      for (let i = 0; i < rows.length; i += 10) done += (await Promise.all(rows.slice(i, i + 10).map((r) => saveTax(o, { id: r.id, kind: r.kind, gst: r.gst, gstin: r.gstin, no: r.no, day: r.day, total: r.total })))).filter(Boolean).length;
      return done === rows.length ? NextResponse.json({ ok: true, done }) : done ? fail(`${done} of ${rows.length} were saved. Open the page again and look at the rest.`, `${rows.length} में से ${done} save हुए। Page दोबारा खोलकर बाक़ी देखें।`, 502) : notSaved();
    }
  }
  return fail("Unknown request.", "यह काम समझ नहीं आया।");
}
