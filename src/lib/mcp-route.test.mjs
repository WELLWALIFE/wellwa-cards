// Run: node --test src/lib/mcp-route.test.mjs
// The whole way an app like Claude goes, through the real routes: it describes itself, the owner says yes, it gets its tokens, asks and
// adds, and is let out again. The database is a stand-in; the real apps are only seen live.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const ME = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", db = { app_clients: [], app_codes: [], app_logins: [], leads: [], cards: [{ id: "c1", owner_id: ME }] }; let seq = 0;
const holds = (v, e) => { const i = e.indexOf("."), op = e.slice(0, i), arg = e.slice(i + 1); return op === "eq" ? String(v) === arg : op === "gt" ? Date.parse(v) > Date.parse(arg) : op === "lt" ? Date.parse(v) < Date.parse(arg) : true; };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), method = init.method ?? "GET", out = (s, b) => new Response(b === null ? null : JSON.stringify(b), { status: s });
  if (u.pathname === "/auth/v1/user") return String(init.headers?.Authorization).includes("owner-session") ? out(200, { id: ME, email: "a@example.test" }) : out(401, {});
  const t = u.pathname.split("/").pop(), rows = db[t]; if (!rows) return out(200, []);
  const hit = rows.filter((r) => [...u.searchParams].filter(([k]) => !["select", "order", "limit", "or", "tags"].includes(k)).every(([k, e]) => holds(r[k], e))), body = init.body ? JSON.parse(init.body) : null;
  if (method === "GET") return out(200, hit);
  if (method === "POST") { rows.push({ id: `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`, refresh_was: "", created_at: new Date().toISOString(), used_at: new Date().toISOString(), ...body }); return out(201, null); }
  if (method === "PATCH") { for (const r of hit) Object.assign(r, body); return out(200, String(init.headers?.Prefer).includes("representation") ? hit : null); }
  db[t] = rows.filter((r) => !hit.includes(r)); return out(200, hit);
};
const J = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });
const O = await J.import("../app/api/oauth/[step]/route.ts"), M = await J.import("../app/api/mcp/route.ts");
const S = "https://shubhora.test", CB = "https://claude.ai/api/mcp/auth_callback", V = "v".repeat(60), mine = { authorization: "Bearer owner-session", "content-type": "application/json" };
const step = (step, method, o = {}, q = "") => O[method](new Request(`${S}/api/oauth/${step}${q}`, { method, ...o }), { params: Promise.resolve({ step }) });
const rpc = (token, method, params, id = 1) => M.POST(new Request(`${S}/api/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", ...(id ? { id } : {}), method, ...(params ? { params } : {}) }) }));
const json = async (r) => (await r).json();

test("from the first knock to the last", async () => {
  const knock = await rpc("", "initialize", {}); assert.equal(knock.status, 401); assert.match(knock.headers.get("www-authenticate"), /oauth-protected-resource\/api\/mcp/);
  const c = await json(step("register", "POST", { body: JSON.stringify({ client_name: "Claude", redirect_uris: [CB] }) })); assert.ok(c.client_id);
  const doc = await json(step("server", "GET")), res = (await json(step("resource", "GET"))).resource;
  const q = new URLSearchParams({ response_type: "code", client_id: c.client_id, redirect_uri: CB, state: "s1", code_challenge: createHash("sha256").update(V).digest("base64url"), code_challenge_method: "S256", scope: "read write", resource: res }).toString();
  assert.equal((await step("ask", "GET", {}, `?${q}`)).status, 401, "nobody is logged in"); assert.deepEqual(await json(step("ask", "GET", { headers: mine }, `?${q}`)), { app: "Claude", scope: "write" });
  const said = new URL((await json(step("ask", "POST", { headers: mine, body: JSON.stringify({ query: q, allow: true, write: false }) }))).to);
  assert.equal(said.origin + said.pathname, CB); assert.equal(said.searchParams.get("state"), "s1"); assert.equal(said.searchParams.get("iss"), doc.issuer);
  const no = new URL((await json(step("ask", "POST", { headers: mine, body: JSON.stringify({ query: q, allow: false }) }))).to); assert.equal(no.searchParams.get("error"), "access_denied"); assert.equal(no.searchParams.get("code"), null);
  const t = await json(step("token", "POST", { body: new URLSearchParams({ grant_type: "authorization_code", code: said.searchParams.get("code"), client_id: c.client_id, redirect_uri: CB, code_verifier: V, resource: res }).toString() }));
  assert.equal(t.token_type, "Bearer"); assert.equal(t.scope, "read", "adding was not ticked");
  const hi = await json(rpc(t.access_token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-ai", version: "1" } })); assert.equal(hi.result.protocolVersion, "2025-06-18");
  assert.equal((await rpc(t.access_token, "notifications/initialized", undefined, 0)).status, 202);
  const names = (await json(rpc(t.access_token, "tools/list"))).result.tools.map((x) => x.name); assert.ok(names.includes("business_summary")); assert.equal(names.includes("add_customer"), false);
  assert.equal((await json(rpc(t.access_token, "tools/call", { name: "add_customer", arguments: { phone: "9800000001" } }))).result?.content?.length ? db.leads.length : 0, 0, "not allowed to add");
  const sum = await json(rpc(t.access_token, "tools/call", { name: "business_summary", arguments: {} })); assert.match(sum.result.content[0].text, /INR/);
  const more = await json(step("ask", "POST", { headers: mine, body: JSON.stringify({ query: q, allow: true, write: true }) })), t2 = await json(step("token", "POST", { body: new URLSearchParams({ grant_type: "authorization_code", code: new URL(more.to).searchParams.get("code"), client_id: c.client_id, redirect_uri: CB, code_verifier: V }).toString() }));
  assert.equal(t2.scope, "read write"); await rpc(t2.access_token, "tools/call", { name: "add_customer", arguments: { name: "Ravi", phone: "98000 00001", note: "wants a demo" } });
  assert.deepEqual(db.leads.map((l) => [l.owner_id, l.phone, l.name, l.source]), [[ME, "+919800000001", "Ravi", "claude"]]);
  const { apps } = await json(step("apps", "GET", { headers: mine })); assert.equal(apps.length, 1);
  assert.equal((await step("apps", "DELETE", { headers: mine }, `?id=${apps[0].id}`)).status, 200); assert.equal((await rpc(t2.access_token, "tools/list")).status, 401);
});
