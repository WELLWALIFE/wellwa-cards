// CSAT on the official WhatsApp number: when a person closes a chat they had taken over (the chat screen's AI switch gives it back), the
// customer gets one tap — good / ok / bad — and the owner sees the average in Reports. Off for every shop until the owner switches it on
// (owner_prefs.crm.csat). Nothing goes to a customer who did not write in the last 24 hours (Meta's window; a template would be needed),
// nor to one asked in the last 7 days. Table wa_csat, migration 0154; without it nothing is sent.
import "server-only";
import { restAsService } from "@/lib/poster-server";
import { cloudAccount, sendCloud, logCloud } from "@/lib/wa-cloud";
import { prefsOf } from "@/lib/crm-pro";
import { CSAT_BUTTONS, CSAT_ASK, csatScore } from "@/lib/wa-csat-calc";
export { CSAT_BUTTONS, CSAT_ASK, CSAT_THANKS, csatScore, csatSummary, csatWords, type CsatSummary } from "@/lib/wa-csat-calc";

const WINDOW_MS = 24 * 3600_000, AGAIN_DAYS = 7, PENDING_H = 48;
const list = <T,>(r: { ok?: boolean; data: T[] | null } | null) => (r && Array.isArray(r.data) ? r.data : []);
/** A person gave the chat back: ask the customer, when the shop wants it and the rules allow. Returns what happened, for the log. */
export async function askCsat(ownerId: string, lead: { id: string; phone: string }, askedBy: string | null, now = Date.now()): Promise<"sent" | "off" | "no-api" | "window" | "asked-recently" | "no-table" | "failed"> {
  const prefs = await prefsOf(ownerId).catch(() => null);
  if (!prefs || !(prefs as { csat?: boolean }).csat) return "off";
  const acc = await cloudAccount(ownerId);
  if (!acc?.enabled) return "no-api";
  const phone = encodeURIComponent(lead.phone);
  const lastIn = list(await restAsService<{ sent_at: string }[]>(`wa_messages?owner_id=eq.${ownerId}&phone=eq.${phone}&direction=eq.in&select=sent_at&order=sent_at.desc&limit=1`))[0];
  if (!lastIn || now - Date.parse(lastIn.sent_at) > WINDOW_MS) return "window";
  const recent = await restAsService<{ id: string }[]>(`wa_csat?owner_id=eq.${ownerId}&phone=eq.${phone}&asked_at=gte.${new Date(now - AGAIN_DAYS * 86400_000).toISOString()}&select=id&limit=1`);
  if (!recent.ok) return "no-table";
  if (list(recent).length) return "asked-recently";
  const row = await restAsService<{ id: string }[]>("wa_csat?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: ownerId, lead_id: lead.id, phone: lead.phone, asked_by: askedBy, asked_at: new Date(now).toISOString() }) });
  if (!row.ok) return "no-table";
  try {
    const id = await sendCloud(acc, lead.phone, { interactive: { body: CSAT_ASK, buttons: CSAT_BUTTONS.map((b) => b.label) } });
    if (id) await logCloud({ ownerId, cardId: null, phone: lead.phone, waId: id, direction: "out", sender: "bot", kind: "text", text: CSAT_ASK, sentAt: new Date(now).toISOString() });
    return "sent";
  } catch {
    await restAsService(`wa_csat?id=eq.${list(row)[0]?.id}&owner_id=eq.${ownerId}`, { method: "DELETE", headers: { Prefer: "return=minimal" } }).catch(() => null);
    return "failed";
  }
}
/** An incoming message: is it the answer to a rating asked in the last 48 h? Then it is kept, and the caller thanks instead of the AI. */
export async function takeCsat(ownerId: string, phone: string, text: string, now = Date.now()): Promise<boolean> {
  const score = csatScore(text);
  if (!score) return false;
  const pending = list(await restAsService<{ id: string }[]>(`wa_csat?owner_id=eq.${ownerId}&phone=eq.${encodeURIComponent(phone)}&score=is.null&asked_at=gte.${new Date(now - PENDING_H * 3600_000).toISOString()}&select=id&order=asked_at.desc&limit=1`).catch(() => null));
  if (!pending.length) return false;
  const r = await restAsService(`wa_csat?id=eq.${pending[0].id}&owner_id=eq.${ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ score, answered_at: new Date(now).toISOString() }) });
  return r.ok;
}
/** The last `days` days for the owner's Reports. null = the table is not there yet (migration 0154). */
export async function csatRows(ownerId: string, days: number): Promise<{ score: number | null; asked_at: string; phone: string }[] | null> {
  const r = await restAsService<{ score: number | null; asked_at: string; phone: string }[]>(`wa_csat?owner_id=eq.${ownerId}&asked_at=gte.${new Date(Date.now() - days * 86400_000).toISOString()}&select=score,asked_at,phone&order=asked_at.desc&limit=2000`);
  return r.ok ? list(r) : null;
}
