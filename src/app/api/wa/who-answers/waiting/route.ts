// "Nobody answered in N minutes" (launch plan C3, 26 Dec 2026). The WhatsApp worker (bridge/index.mjs tickNobody) calls this ONCE per
// customer per waiting spell, when a customer's message has had no word from a person for the minutes the owner chose (off unless
// chosen) on a number or in a chat that people answer. The owner gets one app notification; the customer gets nothing.
// Only from the same server:
//   POST http://127.0.0.1:3001/api/wa/who-answers/waiting   x-cron-key: $CRON_KEY   { owner, name, phone, lead, minutes, since, text }
import { NextResponse } from "next/server";
import { notify } from "@/lib/notify";
import { cardOf, hindiCard } from "@/lib/customer-send";

export async function POST(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { owner?: string; name?: string; phone?: string; lead?: string; minutes?: number; since?: number; text?: string };
  const owner = String(b.owner ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(owner)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const digits = String(b.phone ?? "").replace(/\D/g, "").slice(0, 15);
  const name = String(b.name ?? "").trim().slice(0, 60);
  const minutes = Math.max(1, Math.min(24 * 60, Math.round(Number(b.minutes) || 0)));
  const text = String(b.text ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  const lead = /^[0-9a-f-]{36}$/i.test(String(b.lead ?? "")) ? String(b.lead) : "";
  const hi = hindiCard(await cardOf(owner).catch(() => null));
  const who = name || (digits ? `+${digits}` : hi ? "एक ग्राहक" : "A customer");
  const out = await notify(owner, "customer_alert", {
    title: hi ? `⏳ ${who} जवाब का इंतज़ार कर रहे हैं` : `⏳ ${who} is waiting for a reply`,
    body: (hi ? `${minutes} मिनट से किसी ने जवाब नहीं दिया।` : `Nobody has answered for ${minutes} minutes.`) + (text ? ` "${text}"` : ""),
    path: lead ? `/poster/crm?lead=${lead}` : "/poster/crm",
    // One per waiting spell: the worker says when the spell began.
    ref: `wait:${digits || name || "x"}:${Math.round(Number(b.since) || Date.now() / 60_000)}`,
    channels: ["push"],
  }).catch(() => ({}));
  return NextResponse.json({ ok: true, out });
}
