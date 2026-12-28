// The other half of "Forgot password": POST { t, password } → { access_token, refresh_token } for supabase.auth.setSession, or
// { error, code } with code expired | short | long | easy | busy | wait | failed. `t` is the one-time token of the mail (/auth/reset#t=…).
// It is used here, when the person presses Save, not when the page opens: a mail program that opens links beforehand does not use it up.
// Every other phone that was logged in to this account is logged out by the login service itself when the password changes.
import { NextResponse } from "next/server";
import { clientIp, rateLimited } from "@/lib/api-security";
import { syncPartnerPassword } from "@/lib/partner-link";
import { passwordToken } from "@/lib/password-link";
import { userHeaders } from "@/lib/poster-server";
import { SUPA_URL } from "@/lib/service";

const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const no = (status: number, code: string, error: string, more: object = {}) => NextResponse.json({ error, code, ...more }, { status });

export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { t?: unknown; password?: unknown };
  const t = String(b.t ?? ""), password = String(b.password ?? "");
  if (rateLimited(`pw-reset:${clientIp(request)}`, 40, 3600_000)) return no(429, "wait", "Too many tries. Please wait an hour and try again.");
  if (!/^[\w-]{16,200}$/.test(t)) return no(410, "expired", "This link has expired.");
  if (password.length < 8) return no(422, "short", "The new password must be at least 8 characters.");
  if (password.length > 72) return no(422, "long", "The new password is too long.");

  const v = await fetch(`${SUPA_URL}/auth/v1/verify`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ type: "recovery", token_hash: t }), cache: "no-store" }).catch(() => null);
  if (!v || v.status === 429 || v.status >= 500) return no(503, "busy", "This is not possible right now. Please try again in a minute.");   // the link is not used up
  const s = (await v.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; user?: { id?: string; email?: string } };
  if (!v.ok || !s.access_token || !s.refresh_token || !s.user?.id) return no(410, "expired", "This link has expired.");

  const set = await fetch(`${SUPA_URL}/auth/v1/user`, { method: "PUT", headers: userHeaders(s.access_token), body: JSON.stringify({ password }), cache: "no-store" }).catch(() => null);
  const why = set?.ok ? "" : JSON.stringify((await set?.json().catch(() => null)) ?? "");
  // "Different from the old one": they have remembered it. It stays, and they are in.
  if (!set?.ok && !/different from the old|same_password/i.test(why)) {
    // The link is used up by now, so the page gets a new token for the next try.
    const again = s.user.email ? await passwordToken(s.user.email) : null, more = again && again !== "busy" ? { t: again.token } : {};
    console.error("[login/reset] password not set", s.user.id, set?.status ?? 0);
    return /weak|short|characters|pwned|easy/i.test(why) ? no(422, "easy", "This password is too easy to guess. Please choose a longer one.", more) : no(502, "failed", "The password could not be changed. Please try again.", more);
  }
  await syncPartnerPassword(s.user.id, password, "login/reset");
  return NextResponse.json({ access_token: s.access_token, refresh_token: s.refresh_token });
}
