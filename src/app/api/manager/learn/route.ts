// What the AI Manager has learned: the business's health score, what became of its advice and work, and the nearby businesses on
// Google over the weeks (src/lib/gm-learn-server.ts). Bearer, the signed-in account's own only. It reads, and keeps the day's score.   GET → { learn: Learn }
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { learnFor } from "@/lib/gm-learn-server";
import { fileOf } from "@/lib/gm-file-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`gm-learn:${me.id}`, 120, 60 * 60_000)) return NextResponse.json({ error: "Try again in a little while." }, { status: 429 });
  try {
    const file = await fileOf(me).catch(() => null);
    return NextResponse.json({ learn: await learnFor(me.id, file ? { known: file.known, total: file.total } : null, true) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { console.error("[gm-learn]", e instanceof Error ? e.message : e); return NextResponse.json({ error: "Could not read your records just now." }, { status: 502 }); }
}
