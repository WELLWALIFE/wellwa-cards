// The Set-up page (/poster/setup/all): what the owner types there, and what they put aside. The owner's own login only.
//   POST { field, value }      → { value, was }        one business detail, checked and kept (lib/setup-fill-server.ts)
//   POST { skip: [keys], on }  → { skip }              "Not now" / take it up again
//   POST { need: [parts] }     → { skip, need }        "What do you need?": the other parts are put aside
//   A refusal says why in both languages: { error, hi }.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { userFromRequest } from "@/lib/poster-server";
import { cleanNeed, cleanSkip } from "@/lib/setup-all";
import { fillField, isField, setNeed, setSkip } from "@/lib/setup-fill-server";

export const maxDuration = 60;
const no = (status: number, error: string, hi: string) => NextResponse.json({ error, hi }, { status });

export async function POST(request: Request) {
  const me = await userFromRequest(request).catch(() => null);
  if (!me) return no(401, "Please log in.", "पहले login करें।");
  if (me.staff) return no(403, "Only the owner can do this.", "यह सिर्फ़ मालिक कर सकते हैं।");
  if (rateLimited(`setup-fill:${me.id}`, 120, 60 * 60_000)) return no(429, "Try again in a little while.", "थोड़ी देर बाद कोशिश करें।");
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (b.need !== undefined) {
    if (!Array.isArray(b.need)) return no(400, "Nothing to change.", "बदलने को कुछ नहीं है।");
    const r = await setNeed(me.id, cleanNeed(b.need));
    return r ? NextResponse.json(r) : no(502, "It was not saved. Please try again.", "यह save नहीं हुआ। फिर से कोशिश करें।");
  }
  if (b.skip !== undefined) {
    const keys = cleanSkip(b.skip);
    if (!keys.length) return no(400, "Nothing to change.", "बदलने को कुछ नहीं है।");
    const skip = await setSkip(me.id, keys, b.on !== false);
    return skip ? NextResponse.json({ skip }) : no(502, "It was not saved. Please try again.", "यह save नहीं हुआ। फिर से कोशिश करें।");
  }
  if (!isField(b.field) || typeof b.value !== "string") return no(400, "Nothing to save.", "Save करने को कुछ नहीं है।");
  const r = await fillField(me, b.field, b.value.slice(0, 1200));
  return r.ok ? NextResponse.json({ value: r.value, was: r.was }) : no(r.status, r.error.en, r.error.hi);
}
