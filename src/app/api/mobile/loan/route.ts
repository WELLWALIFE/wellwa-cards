// Loan readiness (lib/loan-ready.ts): GET → the report from the shop's own figures; &f=xlsx | pdf (&lang=hi|en) → the file the owner
// carries to the bank. Seeing the books is enough (the owner, the CA, a login with reports + cost); nothing is changed, nothing is sent.
// Shubhora lends nothing and promises nothing: the band is marked indicative everywhere.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { readinessFor, readinessHtml, readinessSheets } from "@/lib/loan-ready-server";
import { askText } from "@/lib/loan-ready";
import { msCtx, shopOf } from "@/lib/mobile-server";
import { seeBooks } from "@/lib/books-server";
import { browserAvailable, htmlToPdf } from "@/lib/render-page";
import { xlsxOf } from "@/lib/sheet-write";

export const maxDuration = 60;
const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const send = (body: Buffer, type: string, name: string) => new Response(new Uint8Array(body), { headers: { "content-type": type, "content-disposition": `attachment; filename="${name}"`, "cache-control": "private, no-store" } });
const safe = (s: string) => s.replace(/[^A-Za-z0-9 _-]/g, "").trim().slice(0, 40) || "Shop";

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await msCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  if (!seeBooks(c.access)) return fail("Only the owner or the accounts login sees this.", "यह सिर्फ़ मालिक या हिसाब वाला login देखता है।", 403);
  const o = c.scope.ownerId, hi = sp.get("lang") !== "en", f = sp.get("f");
  if (f && rateLimited(`loan-file:${o}`, 20, 600_000)) return fail("Too many files at once. Try again in ten minutes.", "एक साथ बहुत सारी files। दस मिनट बाद कोशिश करें।", 429);
  const [shop, { facts, r }] = await Promise.all([shopOf(o, c.setup), readinessFor(o, c.setup)]);
  if (f === "xlsx") return send(xlsxOf(readinessSheets(r, shop, facts.today, hi)), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", `${safe(shop)} loan readiness ${facts.today}.xlsx`);
  if (f === "pdf") {
    if (!browserAvailable()) return fail("The PDF cannot be made right now. Take the Excel file.", "PDF अभी नहीं बन सकती। Excel file लें।", 503);
    const pdf = await htmlToPdf(readinessHtml(r, shop, facts.today, hi), { format: "A4" });
    return pdf ? send(pdf, "application/pdf", `${safe(shop)} loan readiness ${facts.today}.pdf`) : fail("The PDF could not be made. Try again, or take the Excel file.", "PDF नहीं बनी। दोबारा कोशिश करें, या Excel file लें।", 502);
  }
  return NextResponse.json({ shop, today: facts.today, r, ask: { hi: askText(r, shop, true), en: askText(r, shop, false) }, owner: c.access.owner });
}
