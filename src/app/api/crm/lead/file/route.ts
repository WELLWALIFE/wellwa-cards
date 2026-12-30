// POST multipart { file, as? } -> { text }: an Excel file of customers, read into the tab-separated text the CRM's import box
// already understands. Nothing is saved here and the file is not kept: the owner sees the rows first and then presses Import.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { userFromRequest } from "@/lib/poster-server";
import { resolveScope } from "@/lib/crm-server";
import { readSheetFile, SHEET_MAX, type ReadWhy } from "@/lib/sheet-read";
import { sheetToText } from "@/lib/lead-file";

const fail = (error: string, hi: string, status = 400) => NextResponse.json({ error, hi }, { status });
const WHY: Record<ReadWhy, [string, string]> = {
  pdf: ["A PDF cannot be read. Save the list as Excel or CSV.", "PDF नहीं पढ़ी जा सकती। List को Excel या CSV में save करें।"],
  photo: ["This is a photo. Choose the Excel or CSV file.", "यह photo है। Excel या CSV file चुनें।"],
  locked: ["This file has a password. Save it without a password and choose it again.", "इस file पर password लगा है। बिना password के save करके दोबारा चुनें।"],
  big: ["This file is too big. Split the list into smaller files.", "यह file बहुत बड़ी है। List को छोटी files में बाँटें।"],
  unknown: ["This file is neither Excel nor CSV.", "यह file न Excel है, न CSV।"],
  broken: ["This file is damaged. Save it again from Excel.", "यह file ख़राब है। Excel से दोबारा save करें।"],
  empty: ["There is nothing in this file.", "इस file में कुछ नहीं है।"],
};

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return fail("Please log in.", "Login करें।", 401);
  const form = await request.formData().catch(() => null), as = form?.get("as");
  const scope = await resolveScope(me, typeof as === "string" && as ? as : null);
  if (!scope || scope.role === "agent") return fail("Only the owner or a manager can add customers.", "सिर्फ़ मालिक या manager ग्राहक जोड़ सकते हैं।", 403);
  if (rateLimited(`lead-file:${scope.ownerId}`, 30, 60 * 60_000)) return fail("Too many files in an hour. Try again a little later.", "एक घंटे में बहुत सारी files हो गईं। थोड़ी देर बाद कोशिश करें।", 429);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.size) return fail("Choose the file.", "File चुनें।");
  if (file.size > SHEET_MAX) return fail(...WHY.big, 413);
  const got = readSheetFile(Buffer.from(await file.arrayBuffer()));
  if (!got.ok) return fail(...WHY[got.why], 415);
  const text = sheetToText(got.sheets);
  return text ? NextResponse.json({ text }) : fail(...WHY.empty, 422);
}
