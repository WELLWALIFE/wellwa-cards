import "server-only";
// Which WhatsApp line answers a customer when an account has both: its number linked by QR and an API number (wayOf in wa-api-calc.ts).
import { restAsService } from "@/lib/poster-server";
import { bridge } from "@/lib/crm-server";
import { serviceExpiry } from "@/lib/single-services-server";
import { sameNumber, wayOf } from "@/lib/wa-api-calc";

type QrLine = { connected: boolean; number: string; ai: boolean };
const NO_LINE: QrLine = { connected: false, number: "", ai: false };
const cache = new Map<string, { at: number; v: QrLine }>();
/** The number linked by QR, if any. Remembered for a minute. */
export async function qrLine(ownerId: string, fresh = false): Promise<QrLine> {
  const c = cache.get(ownerId);
  if (!fresh && c && Date.now() - c.at < 60_000) return c.v;
  const exp = (await serviceExpiry(ownerId, "crm").catch(() => null)) ?? (await serviceExpiry(ownerId, "wa_ai").catch(() => null));
  const r = exp ? await bridge(ownerId, exp, "status") : null;
  const me = r?.ok ? (r.data.me as { id?: string } | null) : null;
  const v: QrLine = r?.ok && r.data.state === "connected" ? { connected: true, number: String(me?.id ?? "").split(":")[0].split("@")[0], ai: r.data.enabled !== false } : NO_LINE;
  if (cache.size > 2000) cache.clear();
  cache.set(ownerId, { at: Date.now(), v });
  return v;
}
/** The line the last message with this customer went over: "cloud", "qr", or "" (never a message). */
export async function lastLine(ownerId: string, phone: string): Promise<string> {
  const r = await restAsService<{ channel: string | null }[]>(`wa_messages?owner_id=eq.${ownerId}&phone=eq.${encodeURIComponent(phone)}&select=channel&order=sent_at.desc&limit=1`).catch(() => null);
  const row = r?.ok && Array.isArray(r.data) ? r.data[0] : null;
  return row ? row.channel || "qr" : "";
}
/** Send this customer's message over the API or over the QR line? `cloudOn`: the account's API number is connected and on. */
export async function wayFor(ownerId: string, phone: string, cloudOn: boolean): Promise<"cloud" | "qr"> {
  if (!cloudOn) return "qr";
  const qr = await qrLine(ownerId);
  return wayOf({ cloud: true, qr: qr.connected, last: qr.connected ? await lastLine(ownerId, phone) : "" });
}
/** The API number is linked by QR as well: the QR link saves the chats and answers, so the API side stays quiet (else every
 *  message would be saved, and answered, twice). */
export async function qrHasIt(ownerId: string, apiNumber: string, fresh = false): Promise<boolean> {
  const qr = await qrLine(ownerId, fresh);
  return qr.connected && sameNumber(qr.number, apiNumber);
}
