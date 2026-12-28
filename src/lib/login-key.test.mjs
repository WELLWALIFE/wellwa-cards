// Run: node --test src/lib/login-key.test.mjs
// Who is calling (28 Dec 2026): a login's key carries the business's own text, so a long "about" makes the key longer than 4,096 characters.
// Such an account was told "Please log in" by every route while it was logged in. The auth server is a stand-in fetch.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const ME = "11111111-1111-4111-8111-111111111111";
let asked = [], saved = null, meta = {};
globalThis.fetch = async (url, init = {}) => {
  const p = new URL(String(url)).pathname; asked.push(p);
  if (p === "/auth/v1/user") return new Response(JSON.stringify({ id: ME, email: "a@b.in", app_metadata: {} }));
  if (p === `/auth/v1/admin/users/${ME}`) { if (init.method === "PUT") { saved = JSON.parse(init.body).user_metadata; return new Response("{}"); } return new Response(JSON.stringify({ id: ME, user_metadata: meta })); }
  return new Response("[]");
};
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });
const { userFromRequest, MAX_LOGIN_KEY } = await jiti.import("./poster-server.ts");
const { patchBusinessMeta } = await jiti.import("./card-inputs.ts");

const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
/** A key as the auth server makes it, for an account with this "about". */
const key = (about) => [b64({ alg: "ES256", kid: "k".repeat(36), typ: "JWT" }), b64({ iss: "https://x.supabase.co/auth/v1", sub: ME, exp: Math.floor(Date.now() / 1000) + 3600, email: "919876543210@phone.shubhora.com", app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { business: { about, name: "नाम ".repeat(20), address: "पता ".repeat(50), city: "रेवाड़ी", category: "clinic" }, home_tools: Array(10).fill("bills-accounts"), full_name: "Asha", first_steps: { seen: ["a", "b"], skip: [] } } }), "s".repeat(86)].join(".");
const call = (token) => userFromRequest(new Request("http://site.test/api/account", { headers: { authorization: `Bearer ${token}` } }));

test("an account with a long text about its business is let in, in English and in Hindi", async () => {
  for (const about of ["We sell water ionizers. ".repeat(75), "हम पानी की मशीन बेचते हैं और घर पर लगाते हैं। ".repeat(26)]) {
    const k = key(about);
    assert.ok(k.length > 4096, `only ${k.length}`); assert.ok(k.length < MAX_LOGIN_KEY, `${k.length} is too near the limit`);
    assert.equal((await call(k))?.id, ME);
  }
});
test("no key, another kind of key and a flood of letters are refused without asking the auth server", async () => {
  asked = [];
  assert.equal(await userFromRequest(new Request("http://site.test/api/account")), null);
  assert.equal(await call(""), null); assert.equal(await call("x".repeat(MAX_LOGIN_KEY + 1)), null);
  assert.equal(await userFromRequest(new Request("http://site.test/api/account", { headers: { authorization: "Basic abc" } })), null);
  assert.deepEqual(asked, []);
});
test("the website's long text is kept in short on the login, whole sentences, and nothing else of the business is touched", async () => {
  meta = { full_name: "Asha", business: { name: "Asha Silk", city: "Rewari", about: "old" } };
  assert.equal(await patchBusinessMeta(ME, { about: "हम पानी की मशीन बेचते हैं। ".repeat(200) }), true);
  assert.ok(saved.business.about.length <= 1200 && saved.business.about.length > 600); assert.ok(saved.business.about.endsWith("।"));
  assert.deepEqual([saved.full_name, saved.business.name, saved.business.city], ["Asha", "Asha Silk", "Rewari"]);
  await patchBusinessMeta(ME, { city: "Dharuhera" }); assert.equal(saved.business.about, "old"); assert.equal(saved.business.city, "Dharuhera");
});
