// The WhatsApp bot (bridge/index.mjs alertOwner, QR WhatsApp) asks for the owner's alert with a sound: a push notification
// and a WhatsApp from the company number (lib/owner-alert.ts). Called only from the same server:
//   POST http://127.0.0.1:3001/api/cron/owner-alert   x-cron-key: $CRON_KEY   { owner, name, phone, alert, inbound }
import { NextResponse } from "next/server";
import { customerAlert } from "@/lib/care-alert";

export async function POST(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { owner?: string; name?: string; phone?: string; alert?: string; inbound?: string };
  const owner = String(b.owner ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(owner) || !String(b.alert ?? "").trim()) return NextResponse.json({ error: "bad request" }, { status: 400 });
  // A complaint or "talk to a person" goes to customer care when the owner turned that on, else to the owner as before (care-alert.ts).
  const out = await customerAlert(owner, { name: String(b.name ?? "").slice(0, 80), phone: String(b.phone ?? "").slice(0, 20), alert: String(b.alert).slice(0, 300), inbound: String(b.inbound ?? "").slice(0, 300) });
  return NextResponse.json({ ok: true, out });
}
