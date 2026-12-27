// The door for ChatGPT and Claude: one address, JSON answers, no session kept (src/lib/mcp-calc.ts). The caller shows the login the
// owner gave it (src/lib/mcp-auth.ts); without one it is told where to ask for it.
import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site-url";
import { rateLimited } from "@/lib/api-security";
import { answerRpc, askLogin } from "@/lib/mcp-calc";
import { loginOf } from "@/lib/mcp-auth";
import { runTool, TOOLS } from "@/lib/mcp-tools";

export const maxDuration = 120;
export async function POST(request: Request) {
  const auth = request.headers.get("authorization"), me = await loginOf(auth).catch(() => null);
  if (!me) return NextResponse.json({ error: "login needed" }, { status: 401, headers: { "WWW-Authenticate": askLogin(SITE_URL, auth ? "invalid_token" : "") } });
  // A page in somebody's browser has no business here: the apps call from their own servers.
  const origin = request.headers.get("origin");
  if (origin && !/^https:\/\/(claude\.ai|claude\.com|chatgpt\.com)$/.test(origin)) return NextResponse.json({ error: "origin" }, { status: 403 });
  if (rateLimited(`mcp-all:${me.owner_id}`, 1200, 3600_000)) return NextResponse.json({ error: "too many requests" }, { status: 429 });
  const raw = await request.text().catch(() => "");
  if (raw.length > 100_000) return NextResponse.json({ error: "too large" }, { status: 413 });
  let msg: unknown = null;
  try { msg = JSON.parse(raw); } catch { return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 }); }
  const r = await answerRpc(msg, request.headers, me.scope, TOOLS, (name, args) => runTool(me.owner_id, me.app, name, args));
  return r.body ? NextResponse.json(r.body, { status: r.status, headers: { "Cache-Control": "no-store" } }) : new NextResponse(null, { status: r.status });
}
const none = () => new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
export const GET = none, DELETE = none;
