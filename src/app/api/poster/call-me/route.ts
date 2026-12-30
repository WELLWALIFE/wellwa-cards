// "Call me" (owner, 30 Dec 2026): somebody stuck in the app asks the Shubhora team to phone them. POST { phone, note?, screen? }.
// The request is kept in site_leads (source "call-me"), so it stands in Admin → Leads and the Super Admins hear of it as of any lead.
// Nothing goes to the person: the team phones them. Three requests an hour for one account.
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { saveSiteLead } from "@/lib/site-leads";
import { callMeFields } from "@/lib/call-me";

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const f = callMeFields(await request.json().catch(() => ({})));
  if (!f) return NextResponse.json({ error: "Enter a 10-digit mobile number." }, { status: 400 });
  if (rateLimited(`call-me:${me.id}`, 3, 60 * 60_000)) return NextResponse.json({ error: "Your request is already with us. We will call you soon." }, { status: 429 });
  const p = (await restAsService<{ full_name: string | null; username: string | null }[]>(`profiles?id=eq.${me.id}&select=full_name,username&limit=1`)).data?.[0];
  const name = (p?.full_name || p?.username || "Shubhora user").slice(0, 100);
  const saved = await saveSiteLead({ source: "call-me", name, phone: f.phone, message: [f.note, f.screen && `Screen: ${f.screen}`, p?.username && `Account: @${p.username}`].filter(Boolean).join("\n") });
  if (!saved) return NextResponse.json({ error: "Could not save your request. Please try again." }, { status: 502 });
  return NextResponse.json({ ok: true });
}
