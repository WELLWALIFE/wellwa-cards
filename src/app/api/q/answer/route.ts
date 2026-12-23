// The customer's quotation link → "Accept" / "No, thank you": POST { id, k, ok } → { answer }. The answer is written on the
// customer's timeline and the shop is told by push. The quotation's status does NOT change here: the shop presses Accepted
// itself, which is what makes the sale. Public; the key is a signature of the id. The same answer twice is written once.
import { NextResponse } from "next/server";
import { clientKey, rateLimited, sameOrigin } from "@/lib/api-security";
import { restAsService } from "@/lib/poster-server";
import { QUOTE_COLS, type QuoteRow } from "@/lib/crm-pro3";
import { quoteKeyOk } from "@/lib/quote-link";
import { quoteAnswerOf, quoteAnswerText, quoteOpen } from "@/lib/crm-forecast";
import { notify } from "@/lib/notify";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  if (rateLimited(clientKey(request, "q-answer"), 6, 10 * 60_000)) return NextResponse.json({ error: "Please try again in a few minutes." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as { id?: unknown; k?: unknown; ok?: unknown };
  const id = String(b.id ?? ""), k = String(b.k ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || typeof b.ok !== "boolean" || !quoteKeyOk(id, k)) return NextResponse.json({ error: "Quotation not found." }, { status: 404 });
  const q = (await restAsService<QuoteRow[]>(`crm_quotes?id=eq.${id}&select=${QUOTE_COLS}&limit=1`)).data?.[0];
  if (!q) return NextResponse.json({ error: "Quotation not found." }, { status: 404 });
  const want = b.ok ? "yes" : "no";
  const old = (await restAsService<{ text: string }[]>(`lead_events?lead_id=eq.${q.lead_id}&kind=eq.quote&select=text&order=created_at.desc&limit=40`)).data ?? [];
  if (quoteAnswerOf(old.map((e) => e.text), q.number) === want) return NextResponse.json({ answer: want });
  if (!quoteOpen(q, new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10))) return NextResponse.json({ error: "This quotation is closed. Please message the shop." }, { status: 409 });
  const r = await restAsService("lead_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: q.owner_id, lead_id: q.lead_id, kind: "quote", text: quoteAnswerText(q.number, b.ok) }) });
  if (!r.ok) return NextResponse.json({ error: "Could not save just now. Please try again." }, { status: 500 });
  await notify(q.owner_id, "new_lead", { title: `${b.ok ? "✅ Quotation accepted" : "❌ Quotation refused"}: ${q.number}`, body: `₹${Math.round(q.total_paise / 100).toLocaleString("en-IN")} — the customer answered on the link.${b.ok ? " Open the customer and press Accepted to make the sale." : ""}`.slice(0, 160), path: "/poster/crm", channels: ["push"] }).catch(() => undefined);
  return NextResponse.json({ answer: want });
}
