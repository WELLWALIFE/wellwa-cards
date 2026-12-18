// GET (bearer) → the Facebook connection, its ad accounts and the chosen one; whether ads permission is there.
// POST { ad_account } → choose the ad account.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { fbAccount, adAccounts, chooseAdAccount, isPermissionError, pageWhatsApp } from "@/lib/ads-server";
import { billingUrl, NEW_AD_ACCOUNT_URL } from "@/lib/ads-shared";
import { fbLeadsAllowed, leadsPageFor } from "@/lib/fb-leads-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const fb = await fbAccount(me.id);
  if (!fb) return NextResponse.json({ connected: false, accounts: [], selected: "", permission: "none" });
  // "Get leads (form)" goal (Part 6): only with the lead-forms switch on for this login and the ad's Page connected for lead forms.
  const leadsGoal = (await fbLeadsAllowed(me)) && !!(await leadsPageFor(me.id, fb.page_id));
  try {
    const [accounts, pageWa] = await Promise.all([adAccounts(fb), pageWhatsApp(fb)]);
    const selected = fb.ad_account_id && accounts.some((a) => a.id === fb.ad_account_id) ? fb.ad_account_id : (accounts.find((a) => a.ok)?.id ?? accounts[0]?.id ?? "");
    // v2: where to add the money (Meta's billing hub for THAT account) and whether a way to pay is on it yet.
    const withPay = accounts.map((a) => ({ ...a, hasFunding: !!a.funding, billingUrl: billingUrl(a.id) }));
    return NextResponse.json({ connected: true, page: fb.name, picture: fb.picture, accounts: withPay, selected, permission: "ok", pageWhatsapp: pageWa === null ? null : pageWa.slice(-10), newAccountUrl: NEW_AD_ACCOUNT_URL, leadsGoal });
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json({ connected: true, page: fb.name, picture: fb.picture, accounts: [], selected: "", permission: isPermissionError(msg) ? "missing" : "error", error: msg.slice(0, 200), leadsGoal });
  }
}
export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const id = String(b.ad_account ?? "");
  if (!/^act_\d{5,20}$/.test(id)) return NextResponse.json({ error: "bad ad account" }, { status: 400 });
  const fb = await fbAccount(me.id);
  if (!fb) return NextResponse.json({ error: "Connect Facebook first." }, { status: 400 });
  await chooseAdAccount(fb, id);
  return NextResponse.json({ ok: true });
}
