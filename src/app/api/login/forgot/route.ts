// Forgot password: POST { id } — username, mobile number or email.
//   { ok: true }                    a link that sets a new password has gone to the account's email (the page says "check your email")
//   { ok: true, mobileOnly: true }  this account has no email at all: support gives a new password on WhatsApp
//   { ok: true, mailDown: true }    no mail can go out right now: the same way
// An id that is no account gets the first answer, so nothing can be probed. The email is the one the account logs in with or, for an account
// made with a mobile number (it logs in with a stand-in address), the one given at sign-up. How the link works: lib/password-link.ts.
import { NextResponse } from "next/server";
import { clientIp, rateLimited } from "@/lib/api-security";
import { mailWorks, realEmail, resetMail, sendMail } from "@/lib/mailer";
import { passwordToken } from "@/lib/password-link";
import { phoneEmail, toE164 } from "@/lib/phone";
import { restAsService } from "@/lib/poster-server";
import { SITE_URL } from "@/lib/site-url";

const HOUR = 3600_000;
type Said = { ok: true; mobileOnly?: true; mailDown?: true };
/** What the last request for this account was told. A second press within two minutes sends no second mail: its link would end the first one. */
const said = new Map<string, { at: number; answer: Said }>();

export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { id?: unknown };
  const id = String(b.id ?? "").trim().slice(0, 120);
  if (!id) return NextResponse.json({ error: "Enter your username, mobile number or email." }, { status: 400 });
  // Many phones of a mobile network share one address, so that limit is wide; what was typed has its own.
  if (rateLimited(`forgot-ip:${clientIp(request)}`, 40, HOUR) || rateLimited(`forgot:${id.toLowerCase()}`, 10, HOUR)) return NextResponse.json({ error: "Too many tries. Please wait an hour, or message support on WhatsApp.", code: "wait" }, { status: 429 });
  if (!mailWorks()) return NextResponse.json({ ok: true, mailDown: true } satisfies Said);
  const later = () => NextResponse.json({ error: "This is not possible right now. Please try again in a minute.", code: "busy" }, { status: 503 });

  const r = await restAsService<string>("rpc/auth_email_for", { method: "POST", body: JSON.stringify({ p: id }) }), typed = toE164(id);
  const address = (r.ok ? (typeof r.data === "string" ? r.data : "") : id.includes("@") ? id : typed ? phoneEmail(typed) : "").toLowerCase();
  if (!address) return r.ok ? NextResponse.json({ ok: true } satisfies Said) : later();
  const before = said.get(address);
  if (before && Date.now() - before.at < 2 * 60_000) return NextResponse.json(before.answer);
  if (rateLimited(`forgot-to:${address}`, 6, HOUR)) return NextResponse.json({ ok: true } satisfies Said);

  const u = await passwordToken(address);
  if (u === "busy") return later();
  // A staff login's password comes from its business; a blocked account stays blocked.
  if (!u || u.staff || u.banned) return NextResponse.json({ ok: true } satisfies Said);
  const to = realEmail(u.email) ? u.email : realEmail(u.contact) ? u.contact : "";
  let answer: Said = { ok: true, mobileOnly: true };
  if (to) {
    const name = (await restAsService<{ username: string | null }[]>(`profiles?id=eq.${u.id}&select=username&limit=1`)).data?.[0]?.username;
    // Never the whole mobile number: an address with a typing mistake in it belongs to somebody else.
    const login = name || (realEmail(u.email) ? u.email : `mobile …${u.email.split("@")[0].slice(-4)}`);
    const m = await sendMail({ to, ...resetMail({ login, url: `${SITE_URL}/auth/reset#t=${encodeURIComponent(u.token)}` }) });
    answer = m.ok ? { ok: true } : { ok: true, mailDown: true };
  }
  if (said.size > 2000) said.clear();
  said.set(address, { at: Date.now(), answer });
  return NextResponse.json(answer);
}
