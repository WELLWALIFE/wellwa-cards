// Run: node --test src/lib/mcp-auth.test.mjs
// The logins for ChatGPT and Claude against a stand-in for the database and for the internet: a code and a refresh token work once,
// for the right app only, and nothing in the tables can be used by whoever reads them.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
const RealDate = Date; let NOW = RealDate.parse("2026-12-27T06:00:00Z");
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };
let db, web = {}, seq = 0;
const holds = (v, e) => { const i = e.indexOf("."), op = e.slice(0, i), arg = e.slice(i + 1); if (op === "eq") return String(v) === arg; if (op === "gt") return RealDate.parse(v) > RealDate.parse(arg); if (op === "lt") return RealDate.parse(v) < RealDate.parse(arg); throw new Error(e); };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), t = u.pathname.split("/").pop(), method = init.method ?? "GET", out = (status, b) => new Response(b === null ? null : JSON.stringify(b), { status });
  if (u.host !== "db.test") return web[u.href] ? out(200, web[u.href]) : out(404, {});
  const hit = db[t].filter((r) => [...u.searchParams].filter(([k]) => !["select", "order", "limit"].includes(k)).every(([k, e]) => holds(r[k], e)));
  const back = String(init.headers?.Prefer ?? "").includes("representation"), body = init.body ? JSON.parse(init.body) : null;
  if (method === "GET") return out(200, hit);
  if (method === "POST") { db[t].push({ id: `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`, refresh_was: "", ...body }); return out(201, null); }
  if (method === "PATCH") { for (const r of hit) Object.assign(r, body); return out(200, back ? hit : null); }
  db[t] = db[t].filter((r) => !hit.includes(r)); return out(200, back ? hit : null);
};
const J = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });
const A = await J.import("./mcp-auth.ts"), C = await J.import("./mcp-calc.ts");
const ME = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", CB = "https://claude.ai/api/mcp/auth_callback", V = "v".repeat(50);
async function start() {
  db = { app_clients: [], app_codes: [], app_logins: [] };
  const c = await A.register("Claude", [CB]), ask = { client_id: c.id, redirect_uri: CB, state: "", challenge: C.s256(V), scope: "write", app: "Claude" };
  return { c, ask, login: async (scope = "read") => A.codeToTokens(await A.giveCode(ME, ask, scope), c.id, CB, V) };
}
const bearer = (t) => `Bearer ${t.access_token}`;

test("an app may register only with the addresses of Claude or ChatGPT", async () => {
  const { c, ask } = await start();
  assert.equal(await A.register("x", ["https://evil.com/cb"]), null); assert.equal(await A.register("x", [CB, "https://evil.com/cb"]), null); assert.equal(await A.register("x", "no"), null);
  assert.equal(await A.clientOk(ask), true); assert.equal(await A.clientOk({ client_id: c.id, redirect_uri: "https://claude.ai/other" }), false); assert.equal(await A.clientOk({ client_id: "shoapp_x' or 1", redirect_uri: CB }), false);
  const id = "https://chatgpt.com/oauth/client.json", r = "https://chatgpt.com/connector_platform_oauth_redirect";
  assert.equal(await A.clientOk({ client_id: id, redirect_uri: r }), false);
  web = { [id]: { client_id: id, redirect_uris: [r] } }; assert.equal(await A.clientOk({ client_id: id, redirect_uri: r }), true); assert.equal(await A.clientOk({ client_id: id, redirect_uri: CB }), false);
});
test("a code works once, for five minutes, with its own secret and address", async () => {
  const { c, ask } = await start(), code = await A.giveCode(ME, ask, "read"), t = await A.codeToTokens(code, c.id, CB, V);
  assert.equal(t.scope, "read"); assert.equal((await A.loginOf(bearer(t))).owner_id, ME); assert.equal(await A.codeToTokens(code, c.id, CB, V), null);
  for (const bad of [[c.id, CB, "w".repeat(50)], ["other", CB, V], [c.id, `${CB}x`, V], [c.id, CB, undefined]]) { const k = await A.giveCode(ME, ask, "read"); assert.equal(await A.codeToTokens(k, ...bad), null); assert.equal(await A.codeToTokens(k, c.id, CB, V), null, "a wrong try uses the code up"); }
  const late = await A.giveCode(ME, ask, "read"); NOW += 6 * 60_000; assert.equal(await A.codeToTokens(late, c.id, CB, V), null);
});
test("nothing in the tables can be used, and rubbish is refused", async () => {
  const { login } = await start(), t = await login(), all = JSON.stringify(db);
  assert.ok(!all.includes(t.access_token) && !all.includes(t.refresh_token) && !all.includes(V));
  for (const x of [null, "", "Bearer", "Bearer x", `Bearer ${t.refresh_token}`, `Bearer ${db.app_logins[0].access_hash}`]) assert.equal(await A.loginOf(x), null);
  NOW += 61 * 60_000; assert.equal(await A.loginOf(bearer(t)), null, "an hour");
});
test("a refresh token is changed at each use; a lost answer is forgiven once, an old one ends the login", async () => {
  const { c, login } = await start(), t1 = await login("write"), t2 = await A.refreshTokens(t1.refresh_token, c.id);
  assert.equal(t2.scope, "read write"); assert.ok(await A.loginOf(bearer(t2))); assert.equal(await A.loginOf(bearer(t1)), null);
  assert.equal(await A.refreshTokens(t2.refresh_token, "other"), null);
  NOW += 30_000; const t3 = await A.refreshTokens(t1.refresh_token, c.id); assert.ok(t3); assert.equal(await A.loginOf(bearer(t2)), null);
  NOW += 5 * 60_000; assert.equal(await A.refreshTokens(t1.refresh_token, c.id), null); assert.equal(db.app_logins.length, 0); assert.equal(await A.refreshTokens(t3.refresh_token, c.id), null);
  const idle = await login(); NOW += 91 * 86_400_000; assert.equal(await A.refreshTokens(idle.refresh_token, c.id), null);
});
test("one login per app; the owner closes it, only their own", async () => {
  const { login } = await start(), a = await login(), b = await login("write");
  assert.equal(await A.loginOf(bearer(a)), null); const [x, ...more] = await A.loginsOf(ME); assert.equal(more.length, 0); assert.deepEqual([x.app, x.scope], ["Claude", "write"]); assert.equal("access_hash" in x, false);
  await A.endLogin("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", x.id); assert.ok(await A.loginOf(bearer(b)));
  await A.endLogin(ME, x.id); assert.equal(await A.loginOf(bearer(b)), null);
  const c = await login(); await A.revoke(c.refresh_token); assert.equal(await A.loginOf(bearer(c)), null);
});
