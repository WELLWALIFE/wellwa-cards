// Run: node --test src/lib/admin-door.test.mjs
// Who may open the admin panel (28 Dec 2026). The login service lets anybody sign up with any address and asks nobody to confirm it, and
// one of the two owner addresses had no account: whoever signed up with it was made Super Admin. Now only an active row in admin_users
// opens the panel; an owner's address makes the very first one only. The auth server and the database are a stand-in fetch.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.SUPER_ADMIN_PASSWORD = "a-long-test-password";
process.env.ADMIN_EMAILS = "boss@shop.test,second@shop.test";
const OWNER = "11111111-1111-4111-8111-111111111111", STRANGER = "22222222-2222-4222-8222-222222222222", CLERK = "33333333-3333-4333-8333-333333333333", SHOP = "44444444-4444-4444-8444-444444444444";
const row = (id, email, role, active = true) => ({ id, email, name: "", phone: "", role, rights: [], franchise_id: null, active, must_change_password: false });
let rows, down, n = 0;
const people = { [OWNER]: "boss@shop.test", [STRANGER]: "second@shop.test", [CLERK]: "clerk@shop.test", [SHOP]: "shop@shop.test" };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), json = (x, status = 200) => new Response(JSON.stringify(x), { status });
  if (u.pathname === "/auth/v1/user") { const id = String(new Headers(init.headers).get("authorization")).slice(7).split("~")[0]; return people[id] ? json({ id, email: people[id], user_metadata: {}, factors: [] }) : json({}, 401); }
  if (u.pathname === "/rest/v1/admin_users") {
    if (down) return json({ message: "no answer" }, 503);
    if (init.method === "POST") { const b = JSON.parse(init.body); rows = [...rows.filter((r) => r.id !== b.id), { ...row(b.id, b.email, b.role), ...b }]; return json([]); }
    const q = u.searchParams, id = q.get("id")?.slice(3), role = q.get("role")?.slice(3);
    return json(rows.filter((r) => (!id || r.id === id) && (!role || r.role === role) && (!q.has("active") || r.active)));
  }
  return json([]);
};
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });
const { adminAllowed, adminIdentity } = await jiti.import("./admin-guard.ts");
const { identify, requireAdmin, ownerSession } = await jiti.import("./admin-v2.ts");
const { ownerOwnAccount } = await jiti.import("./owner-test.ts");

/** A call as the panel makes it: the login's key in both headers. A new key each time, so nothing comes from the 20 seconds' memory. */
const call = (id, more = {}) => { const key = `${id}~${n += 1}`; return new Request("http://site.test/api/admin/users", { headers: { authorization: `Bearer ${key}`, "x-owner-token": key, ...more } }); };
test.beforeEach(() => { down = false; rows = [row(OWNER, "boss@shop.test", "super_admin"), row(CLERK, "clerk@shop.test", "support")]; });

test("a stranger who signed up with an owner's address opens nothing, and no row is made for them", async () => {
  assert.equal(await adminAllowed(call(STRANGER)), false); assert.equal(await adminIdentity(call(STRANGER)), null);
  assert.equal(await identify(call(STRANGER)), null); assert.equal(await ownerSession(call(STRANGER)), false);
  assert.equal((await requireAdmin(call(STRANGER))).ok, false); assert.equal(await ownerOwnAccount({ id: STRANGER, email: people[STRANGER] }), false);
  // The older routes send the key in x-owner-token only.
  assert.equal(await adminAllowed(new Request("http://site.test/", { headers: { "x-owner-token": `${STRANGER}~only` } })), false);
  assert.equal(rows.length, 2);
});
test("the owner goes on as before: every route, the older ones too, also while looking at the panel as a franchise", async () => {
  assert.equal(await adminAllowed(call(OWNER)), true); assert.deepEqual(await adminIdentity(call(OWNER)), { scope: "all", sub: "owner" });
  assert.equal((await identify(call(OWNER)))?.role, "super_admin"); assert.equal((await requireAdmin(call(OWNER), "users.delete")).ok, true);
  assert.equal(await adminAllowed(call(OWNER, { "x-admin-view-as": "55555555-5555-4555-8555-555555555555" })), true);
  assert.equal(await adminAllowed(new Request("http://site.test/", { headers: { "x-owner-token": `${OWNER}~only` } })), true);
  assert.equal(await ownerOwnAccount({ id: OWNER, email: people[OWNER] }), true);
});
test("staff and customers keep what they had; the password of the panel still opens it", async () => {
  assert.equal(await adminAllowed(call(CLERK)), false); assert.equal((await identify(call(CLERK)))?.role, "support");
  assert.equal(await adminAllowed(call(SHOP)), false); assert.equal(await identify(call(SHOP)), null);
  assert.equal(await adminAllowed(new Request("http://site.test/", { headers: { "x-admin-key": "a-long-test-password" } })), true);
  assert.equal(await adminAllowed(new Request("http://site.test/", { headers: { "x-admin-key": "a-wrong-test-password" } })), false);
  assert.equal(await adminAllowed(new Request("http://site.test/")), false);
});
test("a Super Admin who was switched off stays out, whatever the address", async () => {
  rows = [row(OWNER, "boss@shop.test", "super_admin"), row(STRANGER, "second@shop.test", "super_admin", false)];
  assert.equal(await adminAllowed(call(STRANGER)), false); assert.equal(await identify(call(STRANGER)), null);
});
test("a new installation: the owner's address makes the first Super Admin, a customer's does not", async () => {
  rows = [];
  assert.equal(await identify(call(SHOP)), null); assert.equal(rows.length, 0);
  assert.equal((await identify(call(OWNER)))?.role, "super_admin"); assert.equal(rows.length, 1);
  assert.equal(await identify(call(STRANGER)), null); assert.equal(rows.length, 1);      // the second address comes too late
});
test("a database that does not answer lets nobody in and makes nobody an admin", async () => {
  down = true;
  assert.equal(await adminAllowed(call(OWNER)), false); assert.equal(await adminAllowed(call(STRANGER)), false);
  down = false; assert.equal(rows.length, 2); assert.equal(await adminAllowed(call(OWNER)), true);
});
test("nowhere in the code does an address alone open a door", () => {
  const src = new URL("../", import.meta.url).pathname, users = [];
  for (const f of fs.readdirSync(src, { recursive: true })) if (/\.tsx?$/.test(f) && /isOwnerEmail|OWNER_EMAILS/.test(fs.readFileSync(src + f, "utf8"))) users.push(f.replaceAll("\\", "/"));
  // Each of these was read: mailing alarms, a name in a log, not deleting the owner's account, a link that is only shown, the way back to
  // the admin page. A new file in this list must be read the same way: does the ADDRESS let somebody in?
  assert.deepEqual(users.sort(), ["app/api/account/delete/route.ts", "app/api/admin/partner-link/route.ts", "app/api/notify/owner/route.ts", "app/auth/as/page.tsx", "components/sidebar.tsx", "lib/account-delete.ts", "lib/admin-v2.ts", "lib/owner-emails.ts", "lib/payment-alert.ts"]);
  assert.match(fs.readFileSync(src + "lib/admin-v2.ts", "utf8"), /!isOwnerEmail\(u\.email\) \? null : \(await mayBeFirst\(\)\)/);
});
