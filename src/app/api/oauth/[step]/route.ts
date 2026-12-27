// The login for ChatGPT and Claude (OAuth 2.1 with PKCE; rules: src/lib/mcp-calc.ts, tables: src/lib/mcp-auth.ts).
//   POST /api/oauth/register   the app describes itself                    → { client_id }
//   GET  /api/oauth/ask?…      (owner) what the request on the screen asks → { app, scope } or { no }
//   POST /api/oauth/ask        (owner) { query, allow, write }             → { to }   the address to go back to
//   POST /api/oauth/token      code or refresh token                       → tokens
//   POST /api/oauth/revoke     the app gives its login back
//   GET  /api/oauth/apps · DELETE /api/oauth/apps?id=…   (owner) the apps let in, and out again
import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site-url";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { backTo, readAsk, resourceDoc, serverDoc } from "@/lib/mcp-calc";
import { appsReady, clientOk, codeToTokens, endLogin, giveCode, loginsOf, refreshTokens, register, revoke } from "@/lib/mcp-auth";

type Ctx = { params: Promise<{ step: string }> };
const plain = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", Pragma: "no-cache" } });
const no = (error: string, status = 400, more = "") => plain({ error, ...(more ? { error_description: more } : {}) }, status);
const from = (r: Request) => (r.headers.get("x-forwarded-for") ?? "").split(",").pop()?.trim() || "?";

async function owner(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return { no: plain({ error: "Please log in." }, 401) };
  return me.staff ? { no: plain({ error: "Only the owner can do this." }, 403) } : { id: me.id };
}
export async function GET(request: Request, { params }: Ctx) {
  const { step } = await params;
  // /.well-known/oauth-protected-resource and /.well-known/oauth-authorization-server come here (next.config.ts, rewrites).
  if (step === "resource" || step === "server") return NextResponse.json(step === "resource" ? resourceDoc(SITE_URL) : serverDoc(SITE_URL), { headers: { "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" } });
  if (step !== "ask" && step !== "apps") return no("not_found", 404);
  const me = await owner(request);
  if ("no" in me) return me.no;
  const ready = await appsReady();
  if (step === "apps") return plain({ ready, apps: ready ? await loginsOf(me.id) : [], url: `${SITE_URL}/api/mcp` });
  if (!ready) return plain({ no: "ready" });
  const r = readAsk(new URL(request.url).searchParams, SITE_URL);
  if ("no" in r) return plain(r);
  return plain((await clientOk(r.ask)) ? { app: r.ask.app, scope: r.ask.scope } : { no: "client" });
}
export async function POST(request: Request, { params }: Ctx) {
  const { step } = await params;
  if (step === "register") {
    if (rateLimited(`oauth-reg:${from(request)}`, 600, 3600_000) || rateLimited("oauth-reg", 2000, 24 * 3600_000)) return no("temporarily_unavailable", 429);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>, c = await register(b.client_name, b.redirect_uris);
    if (!c) return no("invalid_redirect_uri", 400, "Only Claude and ChatGPT can be connected.");
    return plain({ client_id: c.id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: c.name, redirect_uris: c.redirect_uris, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }, 201);
  }
  if (step === "token" || step === "revoke") {
    if (rateLimited(`oauth-token:${from(request)}`, 12000, 3600_000)) return no("temporarily_unavailable", 429);
    const f = new URLSearchParams((await request.text().catch(() => "")).slice(0, 10_000)), v = (k: string) => f.get(k) ?? "";
    if (step === "revoke") { await revoke(v("token")); return plain({}); }
    const t = v("grant_type") === "authorization_code" ? await codeToTokens(v("code"), v("client_id"), v("redirect_uri"), f.get("code_verifier")) : v("grant_type") === "refresh_token" ? await refreshTokens(v("refresh_token"), v("client_id")) : undefined;
    return t === undefined ? no("unsupported_grant_type") : t ? plain(t) : no("invalid_grant");
  }
  if (step === "ask") {
    const me = await owner(request);
    if ("no" in me) return me.no;
    if (rateLimited(`oauth-ask:${me.id}`, 40, 3600_000)) return no("Too many tries. Do it again in an hour.", 429);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const r = readAsk(new URLSearchParams(typeof b.query === "string" ? b.query.slice(0, 4000) : ""), SITE_URL);
    if ("no" in r || !(await clientOk(r.ask))) return plain({ no: "no" in r ? r.no : "client" }, 400);
    if (b.allow !== true) return plain({ to: backTo(r.ask, SITE_URL, { error: "access_denied" }) });
    const code = await giveCode(me.id, r.ask, b.write === true ? "write" : "read");
    return code ? plain({ to: backTo(r.ask, SITE_URL, { code }) }) : no("Could not save. Try again.", 502);
  }
  return no("not_found", 404);
}
export async function DELETE(request: Request, { params }: Ctx) {
  if ((await params).step !== "apps") return no("not_found", 404);
  const me = await owner(request);
  if ("no" in me) return me.no;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  return /^[0-9a-f-]{36}$/i.test(id) && (await endLogin(me.id, id)) ? plain({ ok: true }) : no("Not found.", 404);
}
