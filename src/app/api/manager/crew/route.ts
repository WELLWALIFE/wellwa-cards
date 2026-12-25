// The AI Manager and the team: one list of the people, whether the team is short of hands, customer chats without an answer, open
// complaints (src/lib/gm-team-server.ts). Bearer, the signed-in account's own only. It only reads.   GET → { team: Team }
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { teamFor } from "@/lib/gm-team-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`gm-team:${me.id}`, 120, 60 * 60_000)) return NextResponse.json({ error: "Try again in a little while." }, { status: 429 });
  try { return NextResponse.json({ team: await teamFor(me.id) }, { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { console.error("[gm-team]", e instanceof Error ? e.message : e); return NextResponse.json({ error: "Could not read your records just now." }, { status: 502 }); }
}
