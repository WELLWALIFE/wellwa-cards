import "server-only";
// The owner's own logins: they may try a thing before everybody gets it (lead forms before Meta's review, a filmed
// opening of a product video). ONE list, so "who may try it" cannot differ from feature to feature.
import { restAsService } from "@/lib/poster-server";
import { adminRow } from "@/lib/admin-v2";
import { isOwnerEmail } from "@/lib/owner-emails";

/** The owner's own test accounts (owner, 20 Dec 2026). The login handle (@JS_Yadav, @Next_Level) is profiles.username,
 *  not the card's address. */
const TEST_USERNAMES = new Set(["js_yadav", "next_level"]);
export const isTestUsername = (name: unknown): boolean => TEST_USERNAMES.has(String(name ?? "").replace(/^@/, "").trim().toLowerCase());

/** The empty login Meta's reviewers get (owner, 26 Dec 2026: nothing of a real business in it). It sees the WhatsApp connect
 *  button and nothing else of the list above. The account is made by the owner; until then the name opens nothing. */
const REVIEWER = "metareview";
export const isReviewerUsername = (name: unknown): boolean => String(name ?? "").replace(/^@/, "").trim().toLowerCase() === REVIEWER;

const usernamesOf = async (id: string): Promise<string[]> => {
  const r = await restAsService<{ username: string }[]>(`profiles?id=eq.${encodeURIComponent(id)}&select=username&limit=1`).catch(() => null);
  return (r?.ok && Array.isArray(r.data) ? r.data : []).map((p) => p.username);
};
export const metaReviewer = async (user: { id: string }): Promise<boolean> => (await usernamesOf(user.id)).some(isReviewerUsername);

/** A platform owner's login, an active Super Admin, or one of the owner's test accounts. */
export async function ownerOwnAccount(user: { id: string; email?: string }): Promise<boolean> {
  if (isOwnerEmail(user.email)) return true;
  const row = await adminRow(user.id).catch(() => null);
  if (row && row.active && row.role === "super_admin") return true;
  return (await usernamesOf(user.id)).some(isTestUsername);
}
