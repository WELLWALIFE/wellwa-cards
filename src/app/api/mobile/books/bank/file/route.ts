// A bank statement as a file: POST multipart { file, acc, do: "look" | "add", cols? }. "look" says what is in it and what of it is new,
// "add" keeps the new lines. The file itself is never kept. `cols` (JSON) says which column is what, when the headings were not found.
// PDFs and photos are not read: a wrong digit would go into the books unseen, and every bank gives the same statement as Excel or CSV.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { readStatement, type Cols, type ColKey, type Statement, type Told } from "@/lib/books-bank-read";
import { addStatement, planStatement } from "@/lib/books-bank-server";
import type { Look } from "@/lib/books-bank-view";
import type { BankData } from "@/lib/books-accounts";
import { booksCtx, headOf0 } from "@/lib/books-server";
import { readSheetFile, SHEET_MAX, type ReadWhy } from "@/lib/sheet-read";

export const maxDuration = 60;
const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const WHY: Record<ReadWhy, [string, string]> = {
  pdf: ["A PDF cannot be read safely: one wrong digit would go into your books. Open your bank's website or app and download the same statement as Excel or CSV.", "PDF भरोसे से नहीं पढ़ी जा सकती: एक ग़लत अंक भी आपके हिसाब में चला जाएगा। अपने bank की website या app से यही statement Excel या CSV में download करें।"],
  photo: ["This is a photo. Download the statement from your bank's website or app as Excel or CSV.", "यह photo है। अपने bank की website या app से statement Excel या CSV में download करें।"],
  locked: ["This file has a password. Open it in Excel, save it without a password, and choose it again.", "इस file पर password लगा है। इसे Excel में खोलें, बिना password के save करें और दोबारा चुनें।"],
  big: ["This file is too big. Download the statement for fewer months.", "यह file बहुत बड़ी है। कम महीनों की statement download करें।"],
  unknown: ["This file is neither Excel nor CSV.", "यह file न Excel है, न CSV।"], broken: ["This file is damaged. Download it from the bank again.", "यह file ख़राब है। Bank से दोबारा download करें।"], empty: ["There is nothing in this file.", "इस file में कुछ नहीं है।"],
};
const KEYS: ColKey[] = ["day", "vday", "text", "ref", "out", "in", "amount", "side", "bal", "balSide"];
function cleanTold(v: unknown): Told | undefined {
  let x: Record<string, unknown>; try { x = JSON.parse(String(v)) as Record<string, unknown>; } catch { return undefined; } const c = (x?.cols ?? {}) as Record<string, unknown>, cols: Cols = {};
  for (const k of KEYS) if (Number.isInteger(c[k]) && (c[k] as number) >= 0 && (c[k] as number) < 80) cols[k] = c[k] as number;
  return cols.day !== undefined && ((cols.out !== undefined && cols.in !== undefined) || cols.amount !== undefined) ? { sheet: Math.max(0, Math.round(Number(x.sheet) || 0)), head: Math.max(-1, Math.round(Number(x.head) || 0)), cols } : undefined;
}

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null), c = await booksCtx(request, form?.get("as") || null, true); if (!c.ok) return c.res; const { o, today, access } = c;
  if (rateLimited(`bank-file:${o}`, 80, 60 * 60_000)) return fail("Too many files in an hour. Try again a little later.", "एक घंटे में बहुत सारी files हो गईं। थोड़ी देर बाद कोशिश करें।", 429);
  const file = form?.get("file"), acc = String(form?.get("acc") ?? ""), add = form?.get("do") === "add"; if (!(file instanceof File) || !file.size) return fail("Choose the statement's file.", "Statement की file चुनें।");
  if (file.size > SHEET_MAX) return fail(...WHY.big, 413);
  const head = await headOf0(o, today); if (head === "off") return fail("The books are being switched on. Try again later.", "हिसाब का यह हिस्सा चालू किया जा रहा है। थोड़ी देर बाद कोशिश करें।", 409); if (!head) return fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502);
  const own = head.accounts.find((a) => a.kind === "bank" && a.id === acc && a.active); if (!own) return fail("Choose the bank account.", "Bank खाता चुनें।");
  const got = readSheetFile(Buffer.from(await file.arrayBuffer())); if (!got.ok) return fail(...WHY[got.why], 415);
  const s = readStatement(got.sheets, today, cleanTold(form?.get("cols")));
  if (!s.ok) return s.why === "none" ? fail("No payment was found in this file.", "इस file में कोई लेन-देन नहीं मिला।", 422) : NextResponse.json({ ok: true, need: "columns", sample: s.sample });
  if (add) { const r = await addStatement({ o, access, head }, acc, file.name, s); return r ? NextResponse.json({ ok: true, ...r }) : fail("Could not save. Try again.", "Save नहीं हुआ। दोबारा कोशिश करें।", 502); }
  const plan = await planStatement(o, acc, head.setup.begin, s); if (!plan) return fail("Could not load the books. Try again.", "हिसाब नहीं खुला। दोबारा कोशिश करें।", 502);
  return NextResponse.json({ ok: true, look: lookOf(s, plan, String((own.data as Partial<BankData>).last ?? "")) });
}
const lookOf = (s: Statement, p: NonNullable<Awaited<ReturnType<typeof planStatement>>>, last: string): Look => ({ from: p.rows[0]?.day ?? s.from, to: s.to, lines: p.rows.length, fresh: p.news.fresh.length, same: p.news.same.length, before: p.before, open: p.open, close: p.close, checked: s.checked > 0 && s.checked >= s.rows.length - 1 - s.holes.length, holes: s.holes, odd: s.odd, other: s.no && last && !s.no.endsWith(last.slice(-Math.min(last.length, s.no.length))) ? s.no : "", ...(s.turned ? { turned: s.turned } : {}), rows: (p.news.fresh.length ? p.news.fresh : p.rows).slice(0, 5).map(({ day, text, paise }) => ({ day, text: text.slice(0, 120), paise })) });
