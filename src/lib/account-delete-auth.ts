// "Is it really you?" for the account's own dangerous changes: delete my account, change password, change the login mobile.
// The password is checked the way /api/login does it: a sign-in with the account's own email (read with the service role, never
// taken from the request). 5 wrong tries on one account close these changes for 15 minutes.
// HONEST NOTE: the counter lives in this server process (a Map); a restart or a second process starts it from zero. It slows guessing
// down, it is not a hard limit (the same note as /api/business/password).
import { SUPA_URL, serviceHeaders } from "@/lib/service";
import type { AuthUser } from "@/lib/account-delete";

const WRONG_MAX = 5;
const WRONG_MS = 15 * 60_000;
const wrong = new Map<string, { n: number; first: number; until: number }>();

export function pwLocked(id: string): boolean {
  const w = wrong.get(id);
  if (!w) return false;
  const now = Date.now();
  if (w.until > now) return true;
  if (now - w.first > WRONG_MS) wrong.delete(id);
  return false;
}
function noteWrong(id: string) {
  const now = Date.now();
  let w = wrong.get(id);
  if (!w || now - w.first > WRONG_MS) w = { n: 0, first: now, until: 0 };
  w.n += 1;
  if (w.n >= WRONG_MAX) w.until = now + WRONG_MS;
  wrong.set(id, w);
  if (wrong.size > 2000) for (const [k, v] of wrong) if (v.until < now && now - v.first > WRONG_MS) wrong.delete(k);
}

/** The login's own record, fresh from the auth server. null = it could not be read. */
export async function readLogin(id: string): Promise<AuthUser | null> {
  const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, { headers: serviceHeaders(), cache: "no-store" }).catch(() => null);
  if (!r?.ok) return null;
  const u = (await r.json().catch(() => null)) as AuthUser | null;
  return u?.id === id ? u : null;
}

/** "right" · "wrong" (counted) · "locked" (too many wrong tries) · "down" (the auth server did not answer: nothing is decided). */
export async function passwordCheck(u: AuthUser, password: string): Promise<"right" | "wrong" | "locked" | "down"> {
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  if (pwLocked(u.id)) return "locked";
  if (!u.email || !SUPA_URL || !anon) return "down";
  if (!password || password.length > 200) { noteWrong(u.id); return "wrong"; }
  const r = await fetch(`${SUPA_URL}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: anon, "Content-Type": "application/json" }, body: JSON.stringify({ email: u.email, password }), cache: "no-store",
  }).catch(() => null);
  if (!r || r.status >= 500 || r.status === 429) return "down";
  if (!r.ok) { noteWrong(u.id); return "wrong"; }
  wrong.delete(u.id);
  return "right";
}
