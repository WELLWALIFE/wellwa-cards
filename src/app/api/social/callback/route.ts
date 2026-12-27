// Meta redirects here with ?code&state (or ?error). We verify our own state,
// exchange the code, store the pages/IG accounts and bounce back into the app.
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { accountsFromCode, saveAccounts, verifyState, SITE_URL } from "@/lib/social-server";
import { FB_LEADS_COOKIE, fbLeadsMigrated, leadsFromCode } from "@/lib/fb-leads-server";
import { askWhose } from "@/lib/oauth-back";
import { createClient } from "@/lib/supabase/server";

const sameNonce = (a: string, b: string) => !!a && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Lead-forms login → the person's Pages wait to be ticked in CRM → Settings → Lead sources (?fbleads=pick | error reason).
 *  Taken only when it comes back to the SAME browser that pressed Connect (the httpOnly nonce cookie equals the nonce in the signed
 *  state) AND that browser is logged in as the account in the state — a dialog link sent to someone else lands nothing anywhere. */
async function leadsCallback(u: URL, userId: string, returnTo: string, nonce: string) {
  const back = (q: string) => {
    const res = NextResponse.redirect(`${SITE_URL}${returnTo}?s=settings&fbleads=${q}`);
    res.cookies.set(FB_LEADS_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/api/social/callback", maxAge: 0 });
    return res;
  };
  const jar = await cookies();
  if (!sameNonce(jar.get(FB_LEADS_COOKIE)?.value ?? "", nonce)) return back("session");
  const who = await (await createClient()).auth.getUser().catch(() => null);
  if (!who?.data.user || who.data.user.id !== userId) return back("session");
  if (u.searchParams.get("error")) return back("denied");
  const code = u.searchParams.get("code") ?? "";
  if (!code) return back("nocode");
  if (!(await fbLeadsMigrated())) return back("migration");
  try {
    const r = await leadsFromCode(userId, code);
    return "error" in r ? back(r.error) : back("pick");
  } catch (e) {
    console.error("[social/callback fbleads]", (e as Error)?.message ?? e);
    return back("graph");
  }
}

export async function GET(request: Request) {
  const u = new URL(request.url);
  const st = verifyState(u.searchParams.get("state") ?? "");
  const back = (q: string) => NextResponse.redirect(`${SITE_URL}${st?.returnTo ?? "/poster/social"}?tab=${st?.provider || "facebook"}&social=${q}`);
  if (!st) return back("error&reason=state");
  // The SEPARATE "Connect Facebook lead forms" login (CRM → Lead sources, Part 6) comes back here too; every other login goes on as before.
  if (st.provider.startsWith("fbleads:")) return leadsCallback(u, st.userId, st.returnTo, st.provider.slice("fbleads:".length));
  if (u.searchParams.get("error")) return back(`error&reason=${encodeURIComponent(u.searchParams.get("error_reason") ?? u.searchParams.get("error") ?? "denied")}`);
  const code = u.searchParams.get("code") ?? "";
  if (!code) return back("error&reason=nocode");
  const ask = await askWhose(request, st.userId, "Facebook");
  if (ask) return ask;
  try {
    const all = await accountsFromCode(code);
    const accounts = st.provider === "instagram" ? all.filter((a) => a.provider === "instagram") : all.filter((a) => a.provider === "facebook");
    if (!accounts.length) return back(st.provider === "instagram" ? "error&reason=noinstagram" : "error&reason=nopages");
    await saveAccounts(st.userId, accounts);
    return back(`pick&n=${accounts.length}`);
  } catch (e) {
    console.error("[social/callback]", e);
    return back(`error&reason=${encodeURIComponent(((e as Error).message ?? "graph").slice(0, 80))}`);
  }
}
