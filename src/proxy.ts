// Custom-domain routing for verified customer domains and white-label brands.
import { PLATFORM_HOSTS, SITE_HOST, SITE_URL } from "@/lib/site-url";
import { ownBlogPath } from "@/lib/biz";
import { lastGood, type Answer } from "@/lib/last-good";
import { pageOk } from "@/lib/staff";
import { NextResponse, type NextRequest } from "next/server";

const SUPA = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const OWN = new Set([...PLATFORM_HOSTS, "localhost", "127.0.0.1"]);
type Host = { username: string | null; own: boolean };
const cache = new Map<string, Host & { at: number }>();
const TTL = 60_000;
const MAX_CACHE = 1000;

/** Asks the database whose host this is. A refusal is no answer: it must never be remembered as "nobody's". */
async function askHost(host: string): Promise<Answer<Host>> {
  const auth = { apikey: ANON, Authorization: `Bearer ${ANON}` };
  const signal = AbortSignal.timeout(6000);
  const exact = await fetch(
    `${SUPA}/rest/v1/card_domains?domain=eq.${encodeURIComponent(host)}&verified=is.true&select=username`,
    { headers: auth, cache: "no-store", signal },
  );
  if (!exact.ok) return { ok: false, value: null };
  const mine = ((await exact.json()) as { username: string }[])[0]?.username;
  if (mine) return { ok: true, value: { username: mine, own: true } };
  const brand = await fetch(`${SUPA}/rest/v1/rpc/resolve_brand_host`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ p_host: host }),
    cache: "no-store", signal,
  });
  if (!brand.ok) return { ok: false, value: null };
  const theirs = ((await brand.json()) as { username: string }[])[0]?.username;
  return { ok: true, value: theirs ? { username: theirs, own: false } : null };
}

/** The card served on this host, and whether the host is the member's OWN domain (not a white-label brand's subdomain).
 *  null = the database gives no answer and nobody knows. An answer from before is used as long as there is no new one: this process'
 *  own, else the one kept on the disk (lib/last-good.ts). */
async function resolveDomain(host: string): Promise<Host | null> {
  const hit = cache.get(host);
  if (hit && Date.now() - hit.at < TTL) return hit;
  if (!SUPA || !ANON) return { username: null, own: false };

  const { value, from } = await lastGood<Host>(`host:${host}`, () => askHost(host));
  if (from === "unknown") return hit ?? null;
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value as string);
  // One from before stands for twenty seconds, then the database is asked again.
  const got = { username: value?.username ?? null, own: value?.own ?? false, at: from === "live" ? Date.now() : Date.now() - TTL + 20_000 };
  cache.set(host, got);
  return got;
}

/** A customer's own address while nobody can say whose it is: "try again", never Shubhora's own home page. */
const tryAgain = () => new NextResponse(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Please try again</title><body style="margin:0;min-height:90vh;display:flex;align-items:center;justify-content:center;font:16px/1.5 system-ui,sans-serif;color:#222;text-align:center;padding:24px"><div><h1 style="font-size:20px;margin:0 0 8px">This website is not opening right now</h1><p style="margin:0 0 4px">Please try again in a minute.</p><p style="margin:0 0 20px">यह website अभी नहीं खुल रही। एक minute बाद दोबारा खोलें।</p><a href="" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#222;color:#fff;text-decoration:none">Try again</a></div></body></html>`, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "retry-after": "60", "cache-control": "no-store" } });

/** A staff login's phone carries its ticks in a cookie (lib/staff-client.ts): the owner's screens send it to its own Home before anything
 *  is drawn. Only the way of the screens — every server route checks the login itself (lib/staff-server.ts). */
function staffHome(req: NextRequest): NextResponse | null {
  const c = req.cookies.get("sh_staff")?.value, p = req.nextUrl.pathname.replace(/\/+$/, "");
  if (!c || !/^\/(poster|dashboard|cards|settings|leads|ads|analytics|whatsapp|studio|ai)(\/|$)/.test(p) || p === "/poster/work") return null;
  if (p !== "/poster" && p.startsWith("/poster/") && pageOk(p, c.split("."))) return null;
  const url = req.nextUrl.clone(); url.pathname = "/poster/work"; url.search = "";
  return NextResponse.redirect(url, 302);
}

export async function proxy(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").toLowerCase().split(":")[0];
  // One address for search engines: www → bare domain.
  if (host === `www.${SITE_HOST}`) return NextResponse.redirect(`${SITE_URL}${req.nextUrl.pathname}${req.nextUrl.search}`, 301);
  if (OWN.has(host)) { const home = staffHome(req); if (home) return home; }
  if (!host || OWN.has(host) || host.length > 253 || !/^[a-z0-9.-]+$/.test(host)) return NextResponse.next();

  const got = await resolveDomain(host);
  if (!got) return tryAgain();
  const username = got.username;
  if (!username) return NextResponse.next();
  const url = req.nextUrl.clone();
  const p = url.pathname;
  // The free Google check lives on the platform (owner, 25 Nov 2026): a partner's own domain sends it there instead of showing its home page.
  if (/^\/google-check\/?$/.test(p)) return NextResponse.redirect(`${SITE_URL}/google-check?by=${encodeURIComponent(username)}`, 302);
  // The review helper on the member's own address (owner, 26 Nov 2026): /r is THEIR review page — never another card's.
  if (/^\/r(\/.*)?$/.test(p)) { url.pathname = `/r/${username}`; return NextResponse.rewrite(url); }
  // The business's blog on its own address (owner, 23 Dec 2026): /blog and /blog/<post> are ITS articles (app/blog/[username]).
  // That page itself shows the website's own "blog" page (or the card) while no article is published, as before the blog existed.
  const blog = ownBlogPath(p, username);
  if (blog) {
    url.pathname = blog;
    const h = new Headers(req.headers); h.set("x-blog-own", "1"); if (got?.own) h.set("x-own-domain", "1");
    return NextResponse.rewrite(url, { request: { headers: h } });
  }
  // On a member's own address only the card and the app itself exist. Any
  // other path (a link a bot or a customer typed, an old page, a typo) shows
  // the card — never the platform's marketing pages, 404 page or their OG tags.
  // With SITE_LEGAL=1 the business's own policy pages (lib/site-legal.ts): /privacy on its address is ITS policy, not the platform's.
  const legalHere = process.env.SITE_LEGAL === "1" && /^\/(privacy|terms|refund)\/?$/.test(p);
  const passThrough = !legalHere && /^\/(c\/|api\/|_next\/|wellwa\/|poster(\/|$)|login|signup|dashboard|cards|settings|leads|ads|analytics|whatsapp|tools|ai|studio|partner|admin|privacy|icon\.svg|favicon\.ico|robots\.txt|sitemap\.xml)/.test(p)
    || /\.[a-z0-9]{2,5}$/i.test(p);
  // "/products" on the owner's domain is that page of the card (each page has its own address for search engines).
  // "/in/<area>" is an area landing page of the card (lib/area-pages.ts); a Hindi area keeps its letters, percent-encoded.
  const page = /^\/[a-z0-9][a-z0-9_-]{0,60}\/?$/i.exec(p) || /^\/in\/[a-z0-9%][a-z0-9%_-]{0,400}\/?$/i.exec(p) ? p.replace(/\/$/, "") : "";
  url.pathname = passThrough ? p : `/c/${username}${page}`;
  if (passThrough || !got?.own) return NextResponse.rewrite(url);
  // The member's own domain (owner, 23 Oct 2026): the plain address is the WEBSITE on every screen; ?view=card is the card. The
  // choice is kept for the visit (cookie), so the card's own page links (which carry no ?view) stay on the card.
  const want = url.searchParams.get("view");
  const headers = new Headers(req.headers);
  headers.set("x-own-domain", "1");
  const res = NextResponse.rewrite(url, { request: { headers } });
  // The plain home address is always the website, and makes the website the choice for the pages after it too (owner, 23 Oct 2026:
  // after opening the card link, the plain address still showed the card).
  const keep = want === "card" || want === "site" ? want : !page ? "site" : null;
  if (keep) res.cookies.set("sv", keep, { path: "/", maxAge: 60 * 60, sameSite: "lax", secure: true, httpOnly: true });
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api|art|favicon.ico|robots.txt|sitemap.xml).*)"],
};
