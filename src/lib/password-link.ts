import "server-only";
// The one-time token behind "Forgot password" (28 Dec 2026). The login service makes it, WE send it (lib/mailer.ts): the service's own mailer
// only writes to the addresses of our team, two an hour, so until then no customer ever got a mail. Only the newest token of an account works,
// once, for an hour. It is never written to a log; in the mail's link it stands behind the "#", which a browser does not send to any server.
import { SUPA_URL, serviceHeaders } from "@/lib/service";

export type LinkFor = { id: string; email: string; token: string; contact: string; staff: boolean; banned: boolean };
type Answer = { id?: string; email?: string; hashed_token?: string; banned_until?: string | null; user_metadata?: { contact_email?: unknown }; app_metadata?: { staff_owner?: unknown }; properties?: { hashed_token?: string }; user?: Answer };

/** A new token for the account with this sign-in address. null = there is no such account; "busy" = the login service did not answer. */
export async function passwordToken(address: string): Promise<LinkFor | null | "busy"> {
  const r = await fetch(`${SUPA_URL}/auth/v1/admin/generate_link`, { method: "POST", headers: serviceHeaders(), body: JSON.stringify({ type: "recovery", email: address }), cache: "no-store" }).catch(() => null);
  if (!r || r.status === 429 || r.status >= 500) return "busy";
  const j = r.ok ? ((await r.json().catch(() => null)) as Answer | null) : null;
  const u = j?.user ?? j, token = j?.hashed_token ?? j?.properties?.hashed_token ?? "";
  if (!u?.id || !token) return null;
  return {
    id: u.id, email: u.email ?? "", token, contact: String(u.user_metadata?.contact_email ?? "").trim(),
    staff: !!u.app_metadata?.staff_owner, banned: Date.parse(u.banned_until ?? "") > Date.now(),
  };
}
