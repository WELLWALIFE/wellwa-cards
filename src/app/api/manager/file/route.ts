// The AI Manager's file on the business: what it knows and what is still missing (src/lib/gm-file-server.ts). Bearer, the signed-in
// account's own only. It only reads.   GET → { file: FileView }
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { fileOf } from "@/lib/gm-file-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`gm-file:${me.id}`, 120, 60 * 60_000)) return NextResponse.json({ error: "Try again in a little while." }, { status: 429 });
  try { return NextResponse.json({ file: await fileOf(me) }, { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { console.error("[gm-file]", e instanceof Error ? e.message : e); return NextResponse.json({ error: "Could not read your details just now." }, { status: 502 }); }
}
