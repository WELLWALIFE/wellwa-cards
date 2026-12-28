// The year's file for the CA: GET ?y=2026 → one ZIP with everything of 1 April 2026 to 31 March 2027 (or up to today), made while it is
// being sent (lib/books-pack-server.ts, docs/ca-books.md). Seeing the books is enough; nothing is changed.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { fyName } from "@/lib/books-assets";
import { fileName } from "@/lib/books-file-server";
import { packFiles, packStart } from "@/lib/books-pack-server";
import { booksCtx, loadBooks } from "@/lib/books-server";
import { yearsOf } from "@/lib/books-setup";
import { zipStream } from "@/lib/zip-stream";

export const maxDuration = 300;
const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await booksCtx(request, sp.get("as")); if (!c.ok) return c.res; const { o, today, setup } = c;
  if (rateLimited(`books-pack:${o}`, 6, 600_000)) return fail("Too many files at once. Try again in ten minutes.", "एक साथ बहुत सारी files। दस मिनट बाद कोशिश करें।", 429);
  const x = await loadBooks(o, setup, today); if (x === "off") return fail("This page is being switched on.", "यह page चालू किया जा रहा है।", 409);
  const noLoad = () => fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502); if (!x) return noLoad();
  const years = yearsOf(x.head.setup.begin, today), y = Number(sp.get("y")); if (!years.includes(y)) return fail("Choose the year.", "साल चुनें।");
  const p = { o, ms: setup, today, x, y }, extra = await packStart(p); if (!extra) return noLoad();
  return new Response(zipStream(packFiles(p, extra)), { headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${fileName(x.head.prefs.legal || setup.shopName, `Books ${fyName(y)}`, "zip")}"`, "cache-control": "private, no-store" } });
}
