// GET (cookie session, like the reel's own routes) → { url } of the shop's newest jingle, or { url: "" }. The reel screen shows the
// "My jingle" music chip only when this answers with an address.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api-security";
import { latestJingleUrl } from "@/lib/jingle-latest";

export async function GET() {
  const session = await requireUser();
  if (!session) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  return NextResponse.json({ url: await latestJingleUrl(session.user.id) }, { headers: { "Cache-Control": "no-store" } });
}
