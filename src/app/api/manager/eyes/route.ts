// The AI Manager's eyes on the rest of the business: the three things that matter most today, what stands where, and the week's review
// (src/lib/gm-eyes-server.ts). Bearer, the signed-in account's own only. It only reads.   GET → { eyes: Eyes }
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { eyesFor } from "@/lib/gm-eyes-server";
import { fileOf } from "@/lib/gm-file-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`gm-eyes:${me.id}`, 120, 60 * 60_000)) return NextResponse.json({ error: "Try again in a little while." }, { status: 429 });
  try {
    const file = await fileOf(me).catch(() => null);
    return NextResponse.json({ eyes: await eyesFor(me.id, { fileMust: file ? file.mustLeft : null, papersLate: file ? file.due.filter((d) => d.late).length : 0 }) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { console.error("[gm-eyes]", e instanceof Error ? e.message : e); return NextResponse.json({ error: "Could not read your records just now." }, { status: 502 }); }
}
