import "server-only";
// Personal numbers (owner, 23 Oct 2026: "ek option jisse wo hamesha ke liye CRM se hat jaaye aur AI WhatsApp par reply bhi
// for ever band kar de" — family, friends). A blocked number is matched on its last 10 digits and kept in the owner's CRM
// settings (owner_prefs.crm.blocked, outside the settings form so saving that form never drops it). Blocking:
//   • removes every lead of that number from the CRM, with its chat (wa_messages) — tasks, notes and calls go with the lead;
//   • the WhatsApp bridge reads the list (bridge/index.mjs isNeverReply): no AI reply, no follow-up, nothing logged as a lead;
//   • the WhatsApp Cloud path skips such a message altogether (lib/wa-cloud.ts).
// Unblocking takes the number off the list; the deleted history does not come back.
import { restAsService } from "@/lib/poster-server";
import { changeCrm, readCrm, type Crm } from "@/lib/shop-settings";

const tail = (phone: string) => String(phone ?? "").replace(/\D/g, "").slice(-10);
const MAX = 2000;
const cache = new Map<string, { at: number; list: string[] }>();

const listIn = (crm: Crm): string[] => (Array.isArray(crm.blocked) ? (crm.blocked as unknown[]).map((x) => tail(String(x))).filter((x) => x.length === 10) : []);
/** Changes the list as it stands in the database at this moment: a list that could not be read is never taken for an empty one, which would
 *  put every other personal number back into the CRM. Throws when it is not saved. */
async function changeList(ownerId: string, change: (list: string[]) => string[]) {
  const kept = await changeCrm(ownerId, (crm) => ({ ...crm, blocked: change(listIn(crm)).slice(0, MAX) }));
  if (!kept) throw new Error("personal numbers not saved");
  cache.set(ownerId, { at: Date.now(), list: listIn(kept) });
}

export async function blockedOf(ownerId: string): Promise<string[]> {
  const hit = cache.get(ownerId);
  if (hit && Date.now() - hit.at < 60_000) return hit.list;
  const crm = await readCrm(ownerId);
  if (!crm) return hit?.list ?? [];   // no answer: the last list known, and the next message asks again
  const list = listIn(crm);
  cache.set(ownerId, { at: Date.now(), list });
  return list;
}
export async function isBlocked(ownerId: string, phone: string): Promise<boolean> {
  const t = tail(phone);
  return t.length === 10 && (await blockedOf(ownerId)).includes(t);
}

/** Blocks the number and removes it from the CRM. Returns how many leads were removed. */
export async function blockNumber(ownerId: string, phone: string): Promise<{ ok: boolean; removed: number; number: string }> {
  const t = tail(phone);
  if (t.length !== 10) return { ok: false, removed: 0, number: t };
  await changeList(ownerId, (list) => [t, ...list.filter((x) => x !== t)]);
  const like = encodeURIComponent(`*${t}`);
  const gone = await restAsService<{ id: string }[]>(`leads?owner_id=eq.${ownerId}&phone=like.${like}&select=id`, { method: "DELETE", headers: { Prefer: "return=representation" } });
  await restAsService(`wa_messages?owner_id=eq.${ownerId}&phone=like.${like}`, { method: "DELETE", headers: { Prefer: "return=minimal" } }).catch(() => null);
  return { ok: true, removed: Array.isArray(gone.data) ? gone.data.length : 0, number: t };
}
export async function unblockNumber(ownerId: string, phone: string): Promise<boolean> {
  const t = tail(phone);
  await changeList(ownerId, (list) => list.filter((x) => x !== t));
  return true;
}
