import "server-only";
// Coming back from the login page of Google or Facebook (27 Dec 2026). The signed state says WHICH Shubhora account gets the login, but
// not WHO pressed Allow: somebody could send their own login link to a shop owner and receive the owner's Google profile or Page.
// So "Connect" leaves a cookie in the browser that asked. The same browser comes back: nothing changes. Another one (the phone app
// can come back in the phone's own browser): the person is shown the account's name and says whether it is theirs.
import { createHash, timingSafeEqual } from "node:crypto";
import type { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";

const NAME = "sh_oa";
const mark = (state: string) => createHash("sha256").update(state).digest("hex");
/** On the answer of "Connect": this browser asked for the login with this state. */
export function rememberAsked<R>(res: NextResponse<R>, url: string): NextResponse<R> {
  const state = new URL(url).searchParams.get("state") ?? "";
  if (state) res.cookies.set(NAME, mark(state), { httpOnly: true, secure: true, sameSite: "lax", path: "/api", maxAge: 15 * 60 });
  return res;
}
export function sameBrowser(cookieHeader: string | null, state: string): boolean {
  const got = /(?:^|;\s*)sh_oa=([0-9a-f]{64})(?:;|$)/.exec(cookieHeader ?? "")?.[1], want = mark(state);
  return !!got && !!state && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** null = go on; otherwise the page that asks. `ok=1` is only ever added by its own button. */
export async function askWhose(request: Request, userId: string, what: "Google" | "Facebook"): Promise<Response | null> {
  const u = new URL(request.url), state = u.searchParams.get("state") ?? "";
  if (!u.searchParams.get("code") || u.searchParams.get("ok") === "1" || sameBrowser(request.headers.get("cookie"), state)) return null;
  const got = await restAsService<{ full_name: string | null; username: string | null }[]>(`profiles?id=eq.${encodeURIComponent(userId)}&select=full_name,username&limit=1`).catch(() => null);
  const p = Array.isArray(got?.data) ? got!.data![0] : undefined;
  u.searchParams.set("ok", "1");
  return new Response(askPage(what, p?.full_name ?? "", p?.username ?? "", `${u.pathname}${u.search}`), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex", "X-Frame-Options": "DENY", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" },
  });
}
export function askPage(what: string, name: string, username: string, yes: string): string {
  const who = [name.trim().slice(0, 60), username ? `@${username}` : ""].filter(Boolean).map(esc).join("<br>") || "Shubhora";
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shubhora</title><style>
body{margin:0;font-family:system-ui,sans-serif;background:#f4f6fb;color:#0f172a;display:grid;place-items:center;min-height:100vh}
main{background:#fff;border:1px solid #e2e8f0;border-radius:20px;padding:24px;margin:16px;max-width:380px}
h1{font-size:19px;margin:0 0 12px}p{font-size:15px;line-height:1.5;margin:0 0 12px;color:#475569}b{display:block;color:#0f172a;background:#eef2ff;border-radius:12px;padding:12px;font-size:17px;margin:0 0 12px;overflow-wrap:anywhere}
a{display:block;text-align:center;border-radius:12px;padding:14px;font-weight:600;text-decoration:none;margin-top:10px}.y{background:#2563eb;color:#fff}.n{background:#f1f5f9;color:#0f172a}</style></head><body><main>
<h1>क्या यह आपका Shubhora account है?</h1><b>${who}</b>
<p>आपका ${esc(what)} इसी account से जुड़ेगा। यह login किसी और के भेजे link से खुला है, तो “नहीं” दबाएँ।</p>
<p>Is this your Shubhora account? Your ${esc(what)} will be connected to it. If somebody sent you this link, press No.</p>
<a class="y" href="${esc(yes)}" rel="noreferrer">हाँ, मेरा है · Yes, mine</a><a class="n" href="/" rel="noreferrer">नहीं · No</a>
</main></body></html>`;
}
