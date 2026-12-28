// Delete my account (Me → Delete my account; Google Play asks for it inside the app).
//   GET  (bearer) → { needsPassword, blocked: null | code, autopay: boolean }     what the screen must ask and say
//   POST (bearer) { confirm: "DELETE", password? } → { ok: true } | { error, code }
// The account that goes is ALWAYS the one the login token belongs to: no id is read from the request.
// Refused with 403 and a plain reason (lib/account-delete.ts): a staff login, the demo account, the company's own account, an admin,
// a franchise, a brand admin, a partner ID with a team or wallet money. A login with a password must type it again; it is checked by
// signing in with it. A Google-only login types DELETE only.
import { NextResponse } from "next/server";
import { clientIp, rateLimited } from "@/lib/api-security";
import { MAX_LOGIN_KEY, forgetUser, userFromRequest } from "@/lib/poster-server";
import { SUPA_URL } from "@/lib/service";
import { razorpayConfigured } from "@/lib/billing";
import { LIVE_STATES, latestAutopay, razorpay, saveAutopay } from "@/lib/autopay";
import { partnerCall, partnerLinked, type PartnerSummary } from "@/lib/partner-link";
import { forgetJob } from "@/lib/card-jobs";
import { isOwnerEmail } from "@/lib/owner-emails";
import { deleteAccount, deleteBlock, needsPassword, type BlockCode, type Hands } from "@/lib/account-delete";
import { passwordCheck, readLogin } from "@/lib/account-delete-auth";

export const dynamic = "force-dynamic";

const BRIDGE = "http://127.0.0.1:8787";
const SUPPORT = "Please message Shubhora support on WhatsApp and we will help you.";
const WHY: Record<BlockCode, string> = {
  staff: "This is a staff login. Only the owner of the business can delete the business account.",
  demo: "This is a demo account. It cannot be deleted.",
  official: `This account cannot be deleted from the app. ${SUPPORT}`,
  admin: `An admin account cannot be deleted from the app. ${SUPPORT}`,
  franchise: `A franchise account cannot be deleted from the app, because other accounts and payouts depend on it. ${SUPPORT}`,
  brand: `This account manages a brand and its wallet, so it cannot be deleted from the app. ${SUPPORT}`,
  partner: `Your partner ID has team members or wallet money, so it cannot be deleted from the app. ${SUPPORT}`,
  busy: "We could not check your account right now. Nothing was deleted. Please try again in a few minutes.",
};

const hands: Hands = {
  isOwnerEmail,
  forgetJob,
  partnerSummary: async (id) => {
    if (!partnerLinked()) return null;
    const r = await partnerCall<PartnerSummary>("summary", { suiteUserId: id }, 6000);
    return { status: r.status, data: r.ok ? r.data : null };
  },
  cancelAutopay: async (id) => {
    const last = await latestAutopay(id);
    if (!last || !LIVE_STATES.includes(last.status)) return { ok: true, had: false };
    if (!razorpayConfigured()) return { ok: false, had: true };
    try {
      const sub = await razorpay().subscriptions.cancel(last.id, false);
      await saveAutopay({ id: last.id, owner_id: id, status: sub.status || "cancelled", charge_at: null });
      return { ok: true, had: true };
    } catch (e) {
      console.error("[account-delete] autopay not stopped", id, e instanceof Error ? e.message : "");
      return { ok: false, had: true };
    }
  },
  bridgeLogout: async (id, line) => {
    const r = await fetch(`${BRIDGE}/logout`, {
      method: "POST", body: "{}", signal: AbortSignal.timeout(6000),
      headers: { "X-Shubhora-User": id, "X-Shubhora-Plan-Expires": "2999-12-31T23:59:59.000Z", "X-Shubhora-Ai-Until": "none", "Content-Type": "application/json", ...(line ? { "X-Shubhora-Line": line } : {}) },
    });
    return r.ok;
  },
  // The partner panel decides: it removes only an ID that never paid, has nobody under it and no records. Otherwise the record stays
  // (it holds money history) and is only untied from the login that no longer exists.
  partnerRemove: async (code, id) => {
    const by = `self-delete ${id}`;
    const d = await partnerCall("member_delete", { code, by }, 10000);
    if (d.ok) return "removed";
    const u = await partnerCall("unlink", { code, by }, 8000);
    return u.ok ? "kept, untied" : "kept";
  },
};

/** A staff login gets no answer from userFromRequest on this route; it is told why instead of "please log in". */
async function isStaffToken(request: Request): Promise<boolean> {
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) return false;
  const token = auth.slice(7);
  if (!token || token.length > MAX_LOGIN_KEY) return false;
  const r = await fetch(`${SUPA_URL}/auth/v1/user`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "", Authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => null);
  const j = r?.ok ? ((await r.json().catch(() => null)) as { app_metadata?: { staff_owner?: unknown } } | null) : null;
  return !!j?.app_metadata?.staff_owner;
}

async function who(request: Request) {
  const me = await userFromRequest(request);
  if (me && !me.staff) return { me, refuse: null };
  if (me?.staff || (await isStaffToken(request))) return { me: null, refuse: NextResponse.json({ error: WHY.staff, code: "staff" }, { status: 403 }) };
  return { me: null, refuse: NextResponse.json({ error: "Please log in." }, { status: 401 }) };
}

export async function GET(request: Request) {
  const { me, refuse } = await who(request);
  if (!me) return refuse!;
  if (rateLimited(`acct-del-look:${me.id}`, 60, 60 * 60_000)) return NextResponse.json({ error: "Too many tries. Please wait and try again." }, { status: 429 });
  const u = await readLogin(me.id);
  if (!u) return NextResponse.json({ error: WHY.busy, code: "busy" }, { status: 503 });
  const block = await deleteBlock(u, hands);
  const last = await latestAutopay(me.id).catch(() => null);
  return NextResponse.json({ needsPassword: needsPassword(u), blocked: block.code, why: block.code ? WHY[block.code] : "", autopay: !!last && LIVE_STATES.includes(last.status) });
}

export async function POST(request: Request) {
  const { me, refuse } = await who(request);
  if (!me) return refuse!;
  if (rateLimited(`acct-del:${me.id}`, 8, 60 * 60_000) || rateLimited(`acct-del-ip:${clientIp(request)}`, 30, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many tries. Please wait one hour and try again.", code: "wait" }, { status: 429 });
  }
  const b = (await request.json().catch(() => ({}))) as { confirm?: unknown; password?: unknown };
  if (String(b.confirm ?? "").trim() !== "DELETE") return NextResponse.json({ error: "Type DELETE in capital letters to confirm.", code: "confirm" }, { status: 400 });

  // Fresh from the auth server, by the id of the token: never the 5-minute memory, never anything from the request.
  const u = await readLogin(me.id);
  if (!u) return NextResponse.json({ error: WHY.busy, code: "busy" }, { status: 503 });
  if (needsPassword(u)) {
    const p = await passwordCheck(u, String(b.password ?? ""));
    if (p === "locked") return NextResponse.json({ error: "Too many wrong passwords. Please wait 15 minutes and try again.", code: "locked" }, { status: 429 });
    if (p === "down") return NextResponse.json({ error: WHY.busy, code: "busy" }, { status: 503 });
    if (p === "wrong") return NextResponse.json({ error: "The password is not correct.", code: "password" }, { status: 401 });
  }

  const r = await deleteAccount(u, hands);
  if (!r.ok && r.why === "blocked") return NextResponse.json({ error: WHY[r.code], code: r.code }, { status: r.code === "busy" ? 503 : 403 });
  if (!r.ok && r.why === "autopay") return NextResponse.json({ error: `We could not stop your automatic payment, so nothing was deleted. Stop it from your UPI app or bank and try again. ${SUPPORT}`, code: "autopay" }, { status: 502 });
  if (!r.ok) return NextResponse.json({ error: `Your account could not be deleted right now. Your data is still there. Please try again. ${SUPPORT}`, code: "failed" }, { status: 502 });
  forgetUser(me.token);
  return NextResponse.json({ ok: true });
}
