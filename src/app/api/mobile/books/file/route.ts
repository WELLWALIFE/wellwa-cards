// A statement of the books as a file to download (docs/ca-books.md): GET ?what=final | ledger (&acc, &party) | day | trial | stock |
// assets | owed | owing, for &y= a year or &from= and &to=, &f=pdf or xlsx; ?what=tally &part=masters | vouchers gives the XML for Tally;
// ?what=match | tax | itr | audit: the year-end sheets; ?what=tds (register of the year) | tdsq (&form= &q= one statement, with &f=txt the text file for the department's program) | tds141.
// &unit= rupees | hundreds | thousands | lakhs for the printed final accounts. Seeing the books is enough; nothing is changed.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { fyStart } from "@/lib/books-assets";
import { askOf, fileName, paperFor, partsFor } from "@/lib/books-file-server";
import { PDF_ROWS, printHtml, rowsOf, sheetsOf } from "@/lib/books-print";
import { booksCtx, loadBooks } from "@/lib/books-server";
import { tallyLedgers, tallyMasters, tallyVouchers } from "@/lib/books-tally";
import type { Quarter, TdsForm } from "@/lib/books-tds";
import { fileNameTxt, hasFile, statementFile } from "@/lib/books-tds-file";
import { challansFor } from "@/lib/books-tds-server";
import { bookOf, filePayer, lastToken, statementOf, statsOf, tdsReports } from "@/lib/books-tds-view";
import { isYearSheet, yearParts } from "@/lib/books-year-server";
import { browserAvailable, htmlToPdf } from "@/lib/render-page";
import { xlsxOf } from "@/lib/sheet-write";

export const maxDuration = 60;
const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const send = (body: Buffer | string, type: string, name: string) => new Response(typeof body === "string" ? body : new Uint8Array(body), { headers: { "content-type": type, "content-disposition": `attachment; filename="${name}"`, "cache-control": "private, no-store" } });

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await booksCtx(request, sp.get("as")); if (!c.ok) return c.res;
  const { o, today, setup } = c, f = sp.get("f"); if (rateLimited(`books-file:${o}`, 60, 600_000)) return fail("Too many files at once. Try again in ten minutes.", "एक साथ बहुत सारी files। दस मिनट बाद कोशिश करें।", 429);
  const x = await loadBooks(o, setup, today); if (x === "off") return fail("This page is being switched on.", "यह page चालू किया जा रहा है।", 409); if (!x) return fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502);
  const { b, head } = x, begin = b.setup.begin, a = askOf(sp, begin, today, b.setup.entity), shop = head.prefs.legal || setup.shopName;
  if (a.what === "tally") {
    // The opening balances are those of the year's first day in the books, whatever months the entries are taken for.
    const from = fyStart(a.y) < begin ? begin : fyStart(a.y), ls = tallyLedgers(b, head.accounts, from, a.to); if (sp.get("part") === "masters") return send(tallyMasters(ls), "application/xml; charset=utf-8", fileName(shop, `Tally 1 accounts ${from}`, "xml"));
    const v = tallyVouchers(b, ls, a.from, a.to); return v.n ? send(v.xml, "application/xml; charset=utf-8", fileName(shop, `Tally 2 entries ${a.from} to ${a.to}`, "xml")) : fail("There is no entry in these days.", "इन दिनों में कोई entry नहीं है।", 404);
  }
  let got = null;
  if (a.what.startsWith("tds")) {
    const cs = await challansFor(o); if (!cs) return fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502); const t = bookOf(x, cs), q = ([1, 2, 3, 4].includes(Number(sp.get("q"))) ? Number(sp.get("q")) : 1) as Quarter, form = (["138", "140", "143"].includes(sp.get("form") ?? "") ? sp.get("form") : "140") as TdsForm;
    if (f === "txt") {
      const s = statementOf(t, a.y, q, form), why = statsOf(t, setup, a.y, q).find((v) => v.form === form)?.stops[0]; if (!s || !hasFile(s)) return fail("There is no file for this statement.", "इस statement की file नहीं बनती।", 404); if (why) return fail(why.en, why.hi, 409);
      return send(statementFile(s, filePayer(t, setup), { y: a.y, today, last: lastToken(head, form, a.y, q) }), "text/plain; charset=us-ascii", fileNameTxt(s, a.y));
    }
    got = tdsReports(t, { what: a.what, y: a.y, q, form }); if (!got) return fail("There is nothing in this quarter.", "इस quarter में कुछ नहीं है।", 404);
  }
  if (isYearSheet(a.what)) { const cs = await challansFor(o); if (!cs) return fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502); got = await yearParts(o, setup, { x, tds: bookOf(x, cs) }, a.what, a.y); }
  got ??= partsFor(x, a, f === "xlsx"); if (!got) return fail("This account was not found.", "यह खाता नहीं मिला।", 404);
  const paper = paperFor(x, setup, today, got.parts); if (f === "xlsx") return send(xlsxOf(sheetsOf(paper)), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName(shop, got.name, "xlsx"));
  if (rowsOf(paper) > PDF_ROWS) return fail("Too long for a PDF. Choose fewer days, or take the Excel file.", "PDF के लिए बहुत लंबा है। कम दिन चुनें, या Excel file लें।");
  if (!browserAvailable()) return fail("The PDF cannot be made right now. Take the Excel file.", "PDF अभी नहीं बन सकती। Excel file लें।", 503);
  const pdf = await htmlToPdf(printHtml(paper), { format: "A4" }); return pdf ? send(pdf, "application/pdf", fileName(shop, got.name, "pdf")) : fail("The PDF could not be made. Try again, or take the Excel file.", "PDF नहीं बनी। दोबारा कोशिश करें, या Excel file लें।", 502);
}
