"use client";
// What belongs to every new account right after sign-up, done again on the welcome page for whoever's sign-up was cut off in the middle (a
// closed tab, a lost connection, 27 Dec 2026): the username they chose, the partner or franchise whose link they came by, the welcome.
// Each call does nothing when it was done already.
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { usernameOk } from "@/lib/username";

const get = (k: string) => { try { return localStorage.getItem(k) || undefined; } catch { return undefined; } };
export async function finishSignup(): Promise<void> {
  const s = (await getBrowserSupabase()?.auth.getSession())?.data.session;
  if (!s || Date.now() - Date.parse(s.user.created_at) > 3 * 86_400_000) return;
  const auth = { Authorization: `Bearer ${s.access_token}` }, md = (s.user.user_metadata ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  const mine = await fetch("/api/account", { headers: auth, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { username?: string | null } | null;
  if (mine && !mine.username && typeof md.wanted_username === "string" && usernameOk(md.wanted_username)) {
    await fetch("/api/account", { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ username: md.wanted_username, by: str(md.introduced_by), leg: str(md.introduced_leg), franchise: get("shubhora-franchise"), seller: get("shubhora-seller") }) }).catch(() => null);
  }
  await fetch("/api/join", { method: "POST", headers: auth }).catch(() => null);
  await fetch("/api/welcome", { method: "POST", headers: auth }).catch(() => null);
}
