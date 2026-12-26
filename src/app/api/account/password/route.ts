// Change my password (Me → Change password) — for every owner account, partner or not.
//   POST (bearer) { current, password, password2 } → { ok: true } | { error, code }
// The same way as the partner screen (/api/business/password): the current password is checked by signing in with it, the new one is set
// with the person's own token (PUT /auth/v1/user — Supabase "secure password change" must stay OFF), and the partner record, when
// there is one, is told so the old password stops working there too (best effort, never shown as a failure).
// A staff login changes its own password on its own screen (/api/staff/password); a Google-only login has no password to change.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { forgetUser, userFromRequest, userHeaders } from "@/lib/poster-server";
import { SUPA_URL } from "@/lib/service";
import { partnerCall, partnerLinked } from "@/lib/partner-link";
import { needsPassword } from "@/lib/account-delete";
import { passwordCheck, readLogin } from "@/lib/account-delete-auth";

export const dynamic = "force-dynamic";
const LATER = "The password cannot be changed right now. Please try again later.";

/** Does this login have a password at all? The screen shows the form, or the way to make one. */
export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me || me.staff) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const u = await readLogin(me.id);
  if (!u) return NextResponse.json({ error: LATER, code: "busy" }, { status: 503 });
  return NextResponse.json({ hasPassword: needsPassword(u) });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me || me.staff) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`acct-pw:${me.id}`, 15, 60 * 60_000)) return NextResponse.json({ error: "Too many tries. Please wait one hour and try again.", code: "wait" }, { status: 429 });

  const b = (await request.json().catch(() => ({}))) as { current?: unknown; password?: unknown; password2?: unknown };
  const current = String(b.current ?? "").slice(0, 200);
  const next = String(b.password ?? "");
  if (!current) return NextResponse.json({ error: "Enter your current password.", code: "current" }, { status: 400 });
  if (next.length < 8) return NextResponse.json({ error: "The new password must be at least 8 characters.", code: "short" }, { status: 422 });
  if (next.length > 72) return NextResponse.json({ error: "The new password is too long.", code: "long" }, { status: 422 });
  if (next !== String(b.password2 ?? "")) return NextResponse.json({ error: "The two new passwords do not match.", code: "match" }, { status: 422 });
  if (next === current) return NextResponse.json({ error: "The new password must be different from the current one.", code: "same" }, { status: 422 });

  const u = await readLogin(me.id);
  if (!u) return NextResponse.json({ error: LATER, code: "busy" }, { status: 503 });
  if (!needsPassword(u)) return NextResponse.json({ error: "This account signs in with Google and has no password.", code: "google" }, { status: 409 });
  const p = await passwordCheck(u, current);
  if (p === "locked") return NextResponse.json({ error: "Too many wrong passwords. Please wait 15 minutes and try again.", code: "locked" }, { status: 429 });
  if (p === "down") return NextResponse.json({ error: LATER, code: "busy" }, { status: 503 });
  if (p === "wrong") return NextResponse.json({ error: "The current password is not correct.", code: "wrong" }, { status: 401 });

  const set = await fetch(`${SUPA_URL}/auth/v1/user`, { method: "PUT", headers: userHeaders(me.token), body: JSON.stringify({ password: next }), cache: "no-store" }).catch(() => null);
  if (!set?.ok) {
    const j = (await set?.json().catch(() => ({}))) as { msg?: string; message?: string; error_description?: string } | undefined;
    const why = `${j?.msg ?? j?.message ?? j?.error_description ?? ""}`;
    if (/different from the old/i.test(why)) return NextResponse.json({ error: "The new password must be different from the current one.", code: "same" }, { status: 422 });
    if (/weak|short|characters|pwned|easy/i.test(why)) return NextResponse.json({ error: "This password is too easy to guess. Please choose a longer one.", code: "easy" }, { status: 422 });
    return NextResponse.json({ error: "The password could not be changed. Please try again.", code: "failed" }, { status: 502 });
  }
  forgetUser(me.token);

  if (partnerLinked()) {
    try {
      const r = await partnerCall("password_sync", { suiteUserId: me.id, password: next }, 6000);
      // 404 = no partner record for this account: nothing to keep in step.
      if (!r.ok && r.status !== 404) console.error("[account/password] partner password not synced", me.id, r.status, r.data.error);
    } catch (e) {
      console.error("[account/password] partner password not synced", me.id, (e as Error).message);
    }
  }
  return NextResponse.json({ ok: true });
}
