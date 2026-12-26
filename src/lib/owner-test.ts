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

/** A platform owner's login, an active Super Admin, or one of the owner's test accounts. */
export async function ownerOwnAccount(user: { id: string; email?: string }): Promise<boolean> {
  if (isOwnerEmail(user.email)) return true;
  const row = await adminRow(user.id).catch(() => null);
  if (row && row.active && row.role === "super_admin") return true;
  const r = await restAsService<{ username: string }[]>(`profiles?id=eq.${encodeURIComponent(user.id)}&select=username&limit=1`).catch(() => null);
  return (r?.ok && Array.isArray(r.data) ? r.data : []).some((p) => isTestUsername(p.username));
}
