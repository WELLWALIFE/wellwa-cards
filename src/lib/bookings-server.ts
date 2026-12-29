// The server-side write for bookings (service role): the AI salesman's bookings from the website chat, WhatsApp and
// the phone receptionist. Kept apart from bookings.ts so the browser bundles never pull poster-server in.
import { restAsService } from "@/lib/poster-server";
import { fmtWhen, tapLink, type Booking } from "@/lib/bookings";
import { notify } from "@/lib/notify";

/** Service-role insert (the AI salesman's bookings). Returns the row id, or null. */
export async function createBooking(b: { ownerId: string; cardId?: string | null; leadId?: string | null; name: string; phone: string; service: string; startsAt: Date; note?: string; source: Booking["source"] }): Promise<string | null> {
  const r = await restAsService<{ id: string }[]>("bookings", {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ owner_id: b.ownerId, card_id: b.cardId ?? null, lead_id: b.leadId ?? null, name: b.name.slice(0, 80), phone: b.phone.slice(0, 20), service: b.service.slice(0, 120), starts_at: b.startsAt.toISOString(), note: (b.note ?? "").slice(0, 300), source: b.source }),
  });
  if (!r.ok) console.error("[bookings] insert failed", r.status, r.text.slice(0, 160), "— has migration 0064 run?");
  return r.ok ? r.data?.[0]?.id ?? null : null;
}

/** The people on the waiting list for the time a cancelled booking held (booking_waits, migration 0153): the owner gets one push naming
 *  them, with a tap-to-WhatsApp line for the first; the rows are marked told. Nobody is messaged by itself. Returns how many waited. */
export async function tellWaiters(ownerId: string, b: Pick<Booking, "id" | "starts_at" | "service">): Promise<number> {
  const at = new Date(b.starts_at), ist = new Date(at.getTime() + 5.5 * 3600_000);
  const day = ist.toISOString().slice(0, 10), hour = ist.getUTCHours() + ist.getUTCMinutes() / 60;
  const r = await restAsService<{ id: string; name: string; phone: string; service: string }[]>(`booking_waits?owner_id=eq.${ownerId}&day=eq.${day}&hour=eq.${hour}&status=eq.waiting&select=id,name,phone,service&order=created_at&limit=20`).catch(() => null);
  if (!r?.ok || !r.data?.length) return 0;
  const when = fmtWhen(b.starts_at, true), first = r.data[0];
  const text = `नमस्ते ${first.name} 🙏 ${when} का समय अब खाली है — आपने इसका इंतज़ार किया था। आएँगे? हाँ लिखें, हम बुक कर देंगे।`;
  await notify(ownerId, "booking_reminder", { title: `⏳ ${r.data.length} waiting for ${when}`, body: `${r.data.map((w) => `${w.name} (${w.phone.slice(-10)})`).join(", ")} wanted this time. Tap to offer it to ${first.name}.`.slice(0, 160), path: `/poster/leads?tab=bookings&wa=${encodeURIComponent(tapLink(first.phone, text))}`, ref: `waits:${b.id}`, channels: ["push"] }).catch(() => undefined);
  await restAsService(`booking_waits?owner_id=eq.${ownerId}&id=in.(${r.data.map((w) => w.id).join(",")})`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "told", told_at: new Date().toISOString() }) }).catch(() => undefined);
  return r.data.length;
}
