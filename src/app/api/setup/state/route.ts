// The one set-up page (/poster/setup/all, lib/setup-all.ts): where the account's set-up stands, read in one go. It ONLY reads.
//   GET (Bearer, the business's own login) → { facts }   — every part is null when it could not be read; never a 500.
// What the phone itself knows (WhatsApp linked, who answers, notifications, the plan) the page asks as every other screen does.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { setupFacts } from "@/lib/setup-state-server";

export const maxDuration = 20;

export async function GET(request: Request) {
  const me = await userFromRequest(request).catch(() => null);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (me.staff) return NextResponse.json({ error: "Only the owner can open this." }, { status: 403 });
  return NextResponse.json({ facts: await setupFacts(me.id) }, { headers: { "Cache-Control": "no-store" } });
}
