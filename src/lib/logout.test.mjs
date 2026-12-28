// Run: node --test src/lib/logout.test.mjs
// Logging out of the app also ends the login of the Business section (/partners), even when that server is down or refuses the request.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.NEXT_PUBLIC_SITE_URL = "https://site.test";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });
const { endPartnerSession } = await jiti.import("./logout.ts");
const route = await jiti.import("../app/api/partner-panel/route.ts");

/** What the browser asks for when the panel answers like this (a number, or an error = it does not answer). */
async function asked(panel) {
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push(`${init.method} ${url}`); if (url === "/partners/logout") { if (panel instanceof Error) throw panel; return new Response(null, { status: panel }); } return new Response(null, { status: 204 }); };
  await endPartnerSession(); return calls;
}
test("the panel ends its own login; only when it does not, the app throws its cookie away", async () => {
  assert.deepEqual(await asked(204), ["POST /partners/logout"]);
  for (const bad of [431, 502, new Error("down")]) assert.deepEqual(await asked(bad), ["POST /partners/logout", "DELETE /api/partner-panel"]);
});
test("the app's answer takes the panel's cookie away, under the panel's own path, and only for our own pages", async () => {
  const call = (origin) => route.DELETE(new Request("https://site.test/api/partner-panel", { method: "DELETE", headers: { origin, host: "site.test" } }));
  const r = await call("https://site.test"); assert.equal(r.status, 204);
  const c = r.headers.get("set-cookie"); assert.match(c, /^sp_m=;/); assert.match(c, /Path=\/partners(;|$)/); assert.match(c, /Max-Age=0/); assert.match(c, /HttpOnly/i);
  const other = await call("https://evil.test"); assert.equal(other.status, 403); assert.equal(other.headers.get("set-cookie"), null);
});
