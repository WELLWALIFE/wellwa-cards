// The photo or PDF of a paper on an entry (docs/ca-books.md, lib/books-paper-server.ts):
//   GET ?entry=<name of the entry> or ?kind=purchase | expense → { files }     GET ?id= → { url } a link that works for five minutes
//   POST multipart { entry, file } → { file }                                  DELETE ?id= (not in a locked month)
// Who writes purchases adds to a purchase, who writes expenses to an expense, who writes the books to every entry; who sees the books or
// writes such papers can look. Before migration 0144 the answer is { ready: false } and the pages show no button.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { stopLocked } from "@/lib/books-lock-server";
import { fileById, filesOf, dropFileOf, keepFile, linkTo, MOST_FILES, type BookFile } from "@/lib/books-paper-server";
import { byOf, loadBooks, seeBooks, writeBooks } from "@/lib/books-server";
import { aboutOf } from "@/lib/books-view";
import { istDay } from "@/lib/jewellery-server";
import type { MsRight } from "@/lib/mobile";
import { msCtx, msDenied, msHas } from "@/lib/mobile-server";
import type { MsAccess } from "@/lib/mobile-types";
import { PAPER_MAX, PAPER_TYPES } from "@/lib/paper-read";

export const maxDuration = 60;
const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const noSave = () => fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502), gone = () => fail("This file was not found.", "यह file नहीं मिली।", 404);
const OWN: Record<string, MsRight> = { purchase: "stock", expense: "expense" }, kindOf = (entry: string) => /^([a-z]+):/.exec(entry)?.[1] ?? "";
const mayAdd = (a: MsAccess, entry: string) => writeBooks(a) || (!!OWN[kindOf(entry)] && msHas(a, OWN[kindOf(entry)])), mayLook = (a: MsAccess, entry: string) => seeBooks(a) || mayAdd(a, entry);
const show = (f: BookFile) => ({ id: f.id, entry: f.entry, name: f.name, mime: f.mime, size: f.size, by: f.by_name, ca: f.ca, at: f.created_at });

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams, c = await msCtx(request, sp.get("as")); if (!c.ok) return c.res; const o = c.scope.ownerId, id = sp.get("id");
  if (id) { const f = await fileById(o, id); if (!f) return gone(); if (!mayLook(c.access, f.entry)) return msDenied("see this paper"); const url = await linkTo(o, f.path); return url ? NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } }) : fail("Could not open the file. Try again.", "File नहीं खुली। दोबारा कोशिश करें।", 502); }
  const entry = (sp.get("entry") ?? "").slice(0, 160), kind = OWN[sp.get("kind") ?? ""] ? String(sp.get("kind")) : ""; if (!entry && !kind) return fail("Nothing to show.", "दिखाने को कुछ नहीं है।"); if (!mayLook(c.access, entry || `${kind}:`)) return msDenied("see these papers");
  const files = await filesOf(o, entry ? { entry } : { kind }); if (files === "off") return NextResponse.json({ ready: false, files: [], add: false }); return files ? NextResponse.json({ ready: true, files: files.map(show), add: mayAdd(c.access, entry || `${kind}:`) }) : fail("Could not load. Try again.", "नहीं खुला। दोबारा कोशिश करें।", 502);
}

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null), as = form?.get("as"), c = await msCtx(request, typeof as === "string" && as ? as : null); if (!c.ok) return c.res;
  const o = c.scope.ownerId, entry = String(form?.get("entry") ?? "").slice(0, 160), file = form?.get("file"); if (!mayAdd(c.access, entry)) return msDenied("add a paper here");
  if (!(file instanceof File) || !file.size) return fail("Choose a photo or a PDF.", "Photo या PDF चुनें।"); if (file.size > PAPER_MAX * 2) return fail("That file is too big: send one under 8 MB.", "File बहुत बड़ी है: 8 MB से छोटी भेजें।", 413);
  if (!PAPER_TYPES[file.type]) return fail("Send a photo (JPG, PNG) or a PDF.", "Photo (JPG, PNG) या PDF भेजें।", 415); if (file.type === "application/pdf" && file.size > PAPER_MAX) return fail("That PDF is too big: send one under 8 MB.", "PDF बहुत बड़ी है: 8 MB से छोटी भेजें।", 413);
  if (rateLimited(`book-paper:${o}`, 120, 60 * 60_000)) return fail("Too many papers in an hour. Try again a little later.", "एक घंटे में बहुत सारे काग़ज़ हो गए। थोड़ी देर बाद कोशिश करें।", 429);
  // Only on an entry that is there: its day and its name go with the file, so the year's pack can sort it.
  const x = await loadBooks(o, c.setup, istDay()); if (x === "off") return fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (!x) return noSave();
  const e = x.b.entries.find((r) => r.id === entry); if (!e) return fail("This was not found in the books. It may be from before their first day.", "यह हिसाब में नहीं मिला। शायद यह पहले दिन से पहले का है।", 404);
  const had = await filesOf(o, { entry }); if (!had || had === "off") return noSave(); if (had.length >= MOST_FILES) return fail(`${MOST_FILES} papers are on it already.`, `इस पर पहले से ${MOST_FILES} काग़ज़ हैं।`);
  const a = aboutOf(x.b, e), kept = await keepFile(o, byOf(c), { entry, day: e.day, title: [...new Set([a.title.en, a.who])].filter(Boolean).join(" - ") }, { name: file.name, mime: file.type, data: Buffer.from(await file.arrayBuffer()) });
  return kept === "unread" ? fail("This file cannot be opened. Take the photo again.", "यह file नहीं खुल रही। Photo दोबारा लें।", 415) : kept ? NextResponse.json({ ok: true, file: show(kept) }) : noSave();
}

export async function DELETE(request: Request) {
  const sp = new URL(request.url).searchParams, c = await msCtx(request, sp.get("as")); if (!c.ok) return c.res; const o = c.scope.ownerId, f = await fileById(o, sp.get("id")); if (!f) return gone(); if (!mayAdd(c.access, f.entry)) return msDenied("remove this paper");
  const stop = f.day ? await stopLocked(o, [{ day: f.day }]) : null; if (stop) return stop; return (await dropFileOf(o, f)) ? NextResponse.json({ ok: true }) : noSave();
}
