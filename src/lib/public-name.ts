import "server-only";
// The name in a public link of "More tools" (/f/<name>/…, /blog/<name>) is the card's address (cards.username). Until 28 Dec 2026 the app gave
// out these links with the ACCOUNT's name in them (@…, profiles.username). The two differ for nearly everybody, so every link to a complaint
// form, an event, a feedback form, a course, a referral offer, a job or a leave form, the QR for the tables and "See my blog" said "not found".
// The links carry the card's address now, and one that went out with the account's name opens as well.
import { restAsService } from "@/lib/poster-server";
import type { Card } from "@/lib/types";

export type PublicCard = { id: string; username: string; owner_id: string; active: boolean | null; data: Card | null };
const COLS = "id,username,owner_id,active,data";
const first = async (filter: string) => (await restAsService<PublicCard[]>(`cards?${filter}&select=${COLS}&limit=1`)).data?.[0] ?? null;

/** The address for the public links of this account: its first live card's, the one its posters print. "" when it has none. */
export async function publicNameOf(ownerId: string): Promise<string> {
  return (await restAsService<{ username: string }[]>(`cards?owner_id=eq.${ownerId}&active=eq.true&order=created_at.asc&limit=1&select=username`)).data?.[0]?.username ?? "";
}

/** The live card a public link is about; null when there is none (or it is switched off). */
export async function publicCard(raw: string): Promise<PublicCard | null> {
  let name = "";
  try { name = decodeURIComponent(raw).trim().toLowerCase(); } catch { return null; }
  if (!/^[a-z0-9._-]{2,60}$/.test(name)) return null;
  const card = await first(`username=eq.${encodeURIComponent(name)}`);
  if (card) return card.active ? card : null;
  // "_" stands for any letter in a like: @next_level must not find @nextxlevel.
  const who = (await restAsService<{ id: string }[]>(`profiles?username=ilike.${encodeURIComponent(name.replace(/_/g, "\\_"))}&select=id&limit=2`)).data ?? [];
  return who.length === 1 ? first(`owner_id=eq.${who[0].id}&active=eq.true&order=created_at.asc`) : null;
}
