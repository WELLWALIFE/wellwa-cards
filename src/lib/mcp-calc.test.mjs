// Run: node --test src/lib/mcp-calc.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./mcp-calc.ts";
const SITE = "https://shubhora.com", CB = "https://claude.ai/api/mcp/auth_callback", V = "a".repeat(43), CH = M.s256(V);
const q = (o = {}) => new URLSearchParams({ response_type: "code", client_id: "x", redirect_uri: CB, code_challenge: CH, code_challenge_method: "S256", state: "s1", scope: "read write", resource: `${SITE}/api/mcp`, ...o });
const TOOLS = [{ name: "look", title: "Look", description: "", scope: "read", inputSchema: { type: "object" } }, { name: "add", title: "Add", description: "", scope: "write", inputSchema: { type: "object" } }];
const H = (o = {}) => new Headers(o), run = async (name, a) => ({ text: `${name}:${a.x ?? ""}`, data: { n: 1 } });
const rpc = (method, params, o = {}) => ({ jsonrpc: "2.0", id: 1, method, params, ...o });
const newer = (method, params = {}) => rpc(method, { ...params, _meta: { "io.modelcontextprotocol/protocolVersion": M.NEW } });

test("only Claude and ChatGPT can be let in", () => {
  assert.equal(M.appOf(CB), "Claude"); assert.equal(M.appOf("https://chatgpt.com/connector_platform_oauth_redirect"), "ChatGPT"); assert.equal(M.appOf("https://chatgpt.com/connector/oauth/abc_12-x"), "ChatGPT");
  for (const bad of ["https://claude.ai.evil.com/x", "http://claude.ai/x", "https://u:p@claude.ai/x", "https://claude.ai:8443/x", "https://claude.ai/artifact/x", "https://chatgpt.com/g/x", "https://chatgpt.com/connector/../g/x", "https://evil.com/?claude.ai", "javascript:alert(1)", "", null, "https://constructor/x"]) assert.equal(M.appOf(bad), "", String(bad));
  assert.equal(M.idDocument("https://chatgpt.com/oauth/client.json"), "https://chatgpt.com/oauth/client.json"); assert.equal(M.idDocument("https://evil.com/c.json"), ""); assert.equal(M.idDocument("https://claude.ai/"), "");
});
test("the login request: checked before anything is shown, the answer carries the issuer", () => {
  const r = M.readAsk(q(), SITE); assert.equal(r.ask.app, "Claude"); assert.equal(r.ask.scope, "write");
  assert.equal(M.readAsk(q({ redirect_uri: "https://evil.com/cb" }), SITE).no, "redirect"); assert.equal(M.readAsk(q({ code_challenge_method: "plain" }), SITE).no, "request");
  assert.equal(M.readAsk(q({ code_challenge: "short" }), SITE).no, "request"); assert.equal(M.readAsk(q({ resource: "https://other.com/api/mcp" }), SITE).no, "resource"); assert.equal(M.readAsk(q({ client_id: "" }), SITE).no, "client");
  assert.equal(M.readAsk(q({ scope: "" }), SITE).ask.scope, "read");
  assert.equal(M.backTo(r.ask, SITE, { code: "c1" }), `${CB}?code=c1&state=s1&iss=${encodeURIComponent(SITE)}`);
  assert.equal(M.pkceOk(V, CH), true); assert.equal(M.pkceOk("b".repeat(43), CH), false); assert.equal(M.pkceOk(undefined, CH), false);
});
test("the pages other apps read name the same address everywhere", () => {
  const a = M.resourceDoc(SITE), b = M.serverDoc(SITE);
  assert.equal(a.resource, "https://shubhora.com/api/mcp"); assert.deepEqual(a.authorization_servers, [b.issuer]); assert.deepEqual(b.token_endpoint_auth_methods_supported, ["none"]); assert.ok(b.client_id_metadata_document_supported);
  assert.match(M.askLogin(SITE), /resource_metadata="https:\/\/shubhora\.com\/\.well-known\/oauth-protected-resource\/api\/mcp"/);
});
test("the older way: a handshake, a notification without an answer, tools", async () => {
  const i = await M.answerRpc(rpc("initialize", { protocolVersion: "2025-06-18" }), H(), "read", TOOLS, run);
  assert.equal(i.body.result.protocolVersion, "2025-06-18"); assert.equal(i.body.result.resultType, undefined);
  assert.equal((await M.answerRpc(rpc("initialize", { protocolVersion: "1999" }), H(), "read", TOOLS, run)).body.result.protocolVersion, "2025-11-25");
  assert.deepEqual(await M.answerRpc({ jsonrpc: "2.0", method: "notifications/initialized" }, H(), "read", TOOLS, run), { status: 202, body: null });
  assert.deepEqual((await M.answerRpc(rpc("ping"), H(), "read", TOOLS, run)).body.result, {});
  const c = await M.answerRpc(rpc("tools/call", { name: "look", arguments: { x: 5 } }), H({ "mcp-protocol-version": "2025-06-18" }), "read", TOOLS, run);
  assert.deepEqual(c.body.result, { content: [{ type: "text", text: "look:5" }], structuredContent: { n: 1 }, isError: false });
});
test("looking only: the tools that add are neither shown nor run", async () => {
  const l = await M.answerRpc(rpc("tools/list"), H(), "read", TOOLS, run); assert.deepEqual(l.body.result.tools.map((t) => [t.name, t.annotations.readOnlyHint, "scope" in t]), [["look", true, false]]);
  assert.equal((await M.answerRpc(rpc("tools/list"), H(), "write", TOOLS, run)).body.result.tools.length, 2);
  let ran = 0; const c = await M.answerRpc(rpc("tools/call", { name: "add" }), H(), "read", TOOLS, async () => { ran++; return { text: "" }; });
  assert.equal(c.body.result.isError, true); assert.equal(ran, 0);
});
test("the 2026 way: version and headers must agree", async () => {
  const h = { "mcp-protocol-version": M.NEW, "mcp-method": "server/discover" }, d = await M.answerRpc(newer("server/discover"), H(h), "read", TOOLS, run);
  assert.equal(d.status, 200); assert.equal(d.body.result.resultType, "complete"); assert.ok(d.body.result.supportedVersions.includes(M.NEW));
  const miss = await M.answerRpc(newer("tools/call", { name: "look" }), H({ "mcp-protocol-version": M.NEW, "mcp-method": "tools/call" }), "read", TOOLS, run);
  assert.equal(miss.status, 400); assert.equal(miss.body.error.code, -32020);
  const v = await M.answerRpc(rpc("tools/list", { _meta: { "io.modelcontextprotocol/protocolVersion": "1900-01-01" } }), H(), "read", TOOLS, run);
  assert.equal(v.status, 400); assert.equal(v.body.error.code, -32022); assert.equal(v.body.error.data.requested, "1900-01-01");
  assert.equal((await M.answerRpc(newer("nope"), H({ "mcp-protocol-version": M.NEW, "mcp-method": "nope" }), "read", TOOLS, run)).status, 404);
});
test("rubbish is refused, a tool that breaks says so without its reason", async () => {
  for (const x of [null, [], "x", { id: 1 }, { jsonrpc: "2.0", id: 1 }]) assert.equal((await M.answerRpc(x, H(), "read", TOOLS, run)).status, 400);
  const c = await M.answerRpc(rpc("tools/call", { name: "look" }), H(), "read", TOOLS, async () => { throw new Error("secret detail"); });
  assert.equal(c.body.result.isError, true); assert.doesNotMatch(JSON.stringify(c.body), /secret/);
  assert.equal((await M.answerRpc(rpc("tools/call", { name: "constructor" }), H(), "read", TOOLS, run)).body.error.code, -32602);
});
