// Run: node --test src/lib/admin-grants.test.mjs
// What an admin login may change (review, 31 Dec 2026): the right for EVERY field of a user change, no right given that the giver does not
// hold, no password touched before the look, 2-step and the first password on the older routes too, and a payout never "paid" without its
// ledger line. The auth server and the database are a stand-in fetch.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.SUPER_ADMIN_PASSWORD = "a-long-test-password";
process.env.ADMIN_EMAILS = "boss@shop.test";
const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const OWNER = id(1), ADMIN = id(2), SALES = id(3), CUSTOMER = id(4), FR = id(5), PAY = id(6);
const MAIL = { [OWNER]: "boss@shop.test", [ADMIN]: "admin@shop.test", [SALES]: "sales@shop.test", [CUSTOMER]: "cust@shop.test" };
let db, factors, fail, writes, n = 0;
const json = (x, status = 200) => new Response(x === null ? "" : JSON.stringify(x), { status: status === 204 ? 200 : status });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), m = init.method ?? "GET", p = u.pathname, body = init.body ? JSON.parse(init.body) : null;
  if (p === "/auth/v1/user") { const k = String(new Headers(init.headers).get("authorization")).slice(7).split(".")[2]?.split("~")[0]; return MAIL[k] ? json({ id: k, email: MAIL[k], factors: factors[k] ? [{ id: "f", factor_type: "totp", status: "verified" }] : [] }) : json({}, 401); }
  if (m !== "GET" && m !== "HEAD") writes.push({ m, p, q: u.search, body });
  if (p === "/auth/v1/admin/users") return m === "POST" ? json({ id: id(9) }) : fail.look-- > 0 ? json({}, 503) : json({ users: Object.entries(MAIL).map(([k, email]) => ({ id: k, email })) });
  if (p.startsWith("/auth/v1/")) return json({});
  const t = p.split("/").pop();
  if (fail[`${m} ${t}`]) return json({ message: "no" }, 500);
  const rows = (db[t] ??= []), hit = (r) => [...u.searchParams].every(([k, v]) => !v.startsWith("eq.") || String(r[k]) === v.slice(3));
  if (m === "POST") {
    if (t === "franchise_ledger" && body.payment_ref && rows.some((r) => r.payment_ref === body.payment_ref && r.kind === body.kind)) return json({ code: "23505", message: "duplicate key value" }, 409);
    rows.push({ ...body }); return json([body], 201);
  }
  const found = rows.filter(hit);
  if (m === "PATCH") { for (const r of found) Object.assign(r, body); return json(found.map((r) => ({ ...r }))); }
  if (m === "DELETE") { db[t] = rows.filter((r) => !hit(r)); return json([]); }
  return json(found.map((r) => ({ ...r })));
};
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });
const { userPatchPlan, unmetNeeds, grantProblem, selfChange, sessionBlock } = await jiti.import("./admin-grants.ts");
const { ALL_RIGHTS, ROLES } = await jiti.import("./admin-rights.ts");
const { adminAllowed } = await jiti.import("./admin-guard.ts");
const { requireAdmin } = await jiti.import("./admin-v2.ts");
const staff = await jiti.import("../app/api/admin/v2/staff/route.ts");
const users = await jiti.import("../app/api/admin/users/route.ts");
const franchise = await jiti.import("../app/api/admin/v2/franchises/[id]/route.ts");
const search = await jiti.import("../app/api/admin/v2/search/route.ts");
const dash = await jiti.import("../app/api/admin/v2/dashboard/route.ts");

const roleRights = (k) => [...ROLES.find((r) => r.key === k).rights];
const row = (k, role, more = {}) => ({ id: k, email: MAIL[k], name: role, phone: "", role, rights: roleRights(role), franchise_id: null, active: true, must_change_password: false, ...more });
/** A call by this login; `aal` = whether the 2-step code was entered. A new key each time, so nothing comes from the 20 seconds' memory. */
const call = (who, method = "GET", body, { aal = "aal1", path = "/", key } = {}) => {
  const token = `h.${Buffer.from(JSON.stringify({ aal })).toString("base64url")}.${who}~${n += 1}`;
  return new Request(`http://site.test${path}`, { method, headers: { ...(who ? { authorization: `Bearer ${token}`, "x-owner-token": token } : {}), ...(key ? { "x-admin-key": key } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
};
const passwords = () => writes.filter((w) => w.p.startsWith("/auth/") && w.body?.password);
const audits = () => (db.audit_log ?? []).map((a) => a.action);
test.beforeEach(() => {
  factors = {}; fail = { look: 0 }; writes = [];
  db = { admin_users: [row(OWNER, "super_admin"), row(ADMIN, "admin"), row(SALES, "sales")], franchises: [{ id: FR, code: "JAI01", name: "Asha", status: "active", parent_id: null, bank: {} }], payouts: [{ id: PAY, franchise_id: FR, amount_paise: 50000, status: "requested" }], franchise_ledger: [], profiles: [] };
});

test("a user change needs the right for every field in it", () => {
  const needs = (b) => userPatchPlan(b).needs;
  assert.deepEqual(needs({ plan: "pro" }), [["users.plan", "franchises.view"]]);
  assert.deepEqual(needs({ plan: "pro", password: "x", suspend: true }), [["users.plan", "franchises.view"], ["users.block"], ["users.edit"]]);
  assert.deepEqual(needs({}), [["users.edit"]]);
  assert.deepEqual(unmetNeeds(roleRights("sales"), needs({ plan: "pro", password: "x" })), [["users.edit"]]);
  assert.deepEqual(unmetNeeds(ALL_RIGHTS, needs({ plan: "pro", password: "x", suspend: false })), []);
  assert.ok(userPatchPlan({ mobile: "9", plan: "pro" }).error); assert.ok(userPatchPlan({ demo: true, official: true }).error);
  const p = userPatchPlan({ plan: "pro", password: "very-secret", email: "a@b.in" });
  assert.deepEqual(p.audits.map((a) => a.action), ["user.plan", "user.email", "user.password"]); assert.ok(!JSON.stringify(p).includes("very-secret")); assert.equal(p.sensitive, true);
});
test("nobody gives what they do not hold, and nobody changes themselves", () => {
  const sup = { role: "super_admin", rights: ALL_RIGHTS }, adm = { role: "admin", rights: roleRights("admin") }, lead = { role: "custom", rights: ["staff.manage", "users.view"] };
  assert.equal(grantProblem(sup, null, sup), null); assert.equal(grantProblem(adm, null, { role: "sales", rights: roleRights("sales") }), null);
  assert.match(grantProblem(adm, null, { role: "custom", rights: ["settings.manage"] }), /settings.manage/); assert.ok(grantProblem(adm, null, sup));
  assert.ok(grantProblem(lead, null, { role: "admin", rights: ["users.view"] })); assert.equal(grantProblem(lead, null, { role: "custom", rights: ["users.view"] }), null);
  assert.equal(grantProblem(lead, { role: "custom", rights: ["users.plan"] }, { role: "custom", rights: ["users.plan", "users.view"] }), null);   // what was there may stay
  assert.equal(selfChange(lead, { role: "custom", rights: ["users.view", "staff.manage"] }), false); assert.equal(selfChange(lead, { rights: ["users.view"] }), true); assert.equal(selfChange(lead, { role: "admin" }), true);
});
test("the older routes ask a login the same two things as requireAdmin, and nothing stricter", async () => {
  const same = async (who, o) => { const a = await adminAllowed(call(who, "GET", null, o)), b = (await requireAdmin(call(who, "GET", null, o))).ok; assert.equal(a, b, `${MAIL[who]} ${JSON.stringify(o ?? {})}`); return a; };
  for (const who of [OWNER, ADMIN]) {
    assert.equal(await same(who), true);                                       // no 2-step set up: in
    factors[who] = true; assert.equal(await same(who), false); assert.equal(await same(who, { aal: "aal2" }), true); factors[who] = false;
    db.admin_users.find((r) => r.id === who).must_change_password = true; assert.equal(await same(who), false);
  }
  assert.equal(await adminAllowed(call("", "GET", null, { key: "a-long-test-password" })), true);
  assert.equal(await adminAllowed(call(OWNER, "GET", null, { key: "a-long-test-password" })), true);   // the emergency password opens it whatever the login still has to do
  assert.equal(await adminAllowed(call(SALES)), false);
  assert.equal(sessionBlock({ via: "session", mfaEnrolled: false, aal: "aal1", mustChangePassword: false }, true), "mfa"); assert.equal(sessionBlock({ via: "key", mfaEnrolled: false, aal: "aal1", mustChangePassword: true }, true), null);
});
test("adding staff never touches the password of a login that has admin access, or of a customer when an Admin adds them", async () => {
  const add = (who, login) => staff.POST(call(who, "POST", { login, name: "X", role: "support" }));
  for (const who of [ADMIN, OWNER]) assert.equal((await add(who, "boss@shop.test")).status, 409);
  assert.equal((await add(OWNER, "admin@shop.test")).status, 409); assert.deepEqual(passwords(), []); assert.ok(audits().includes("staff.create_refused"));
  const kept = await (await add(ADMIN, "cust@shop.test")).json(); assert.equal(kept.passwordKept, true); assert.equal(kept.password, ""); assert.deepEqual(passwords(), []);
  db.admin_users = db.admin_users.filter((r) => r.id !== CUSTOMER);
  const reset = await (await add(OWNER, "cust@shop.test")).json(); assert.ok(reset.password); assert.equal(passwords().length, 1);
  assert.equal((await add(ADMIN, "new@shop.test")).status, 200);
});
test("the login of somebody with more admin access is not reset, changed or opened by a lesser one", async () => {
  const LEAD = id(7); MAIL[LEAD] = "lead@shop.test";
  db.admin_users.push(row(LEAD, "custom", { rights: ["staff.manage", "users.view", "users.edit", "users.block", "users.login_as"] }));
  const reset = (who, op, k) => staff.POST(call(who, "POST", { op, id: k })).then((r) => r.status);
  const change = (who, k, b) => users.PATCH(call(who, "PATCH", { id: k, ...b })).then((r) => r.status);
  const open = (who, k) => users.POST(call(who, "POST", { action: "login_as", id: k })).then((r) => r.status);
  for (const k of [OWNER, ADMIN]) {
    for (const op of ["reset_password", "reset_mfa"]) assert.equal(await reset(LEAD, op, k), 403);
    for (const b of [{ password: "new-password" }, { email: "x@y.in" }, { mobile: "9876543210" }, { suspend: true }]) assert.equal(await change(LEAD, k, b), 403);
    assert.equal(await open(LEAD, k), 403);
  }
  assert.equal(await change(ADMIN, OWNER, { password: "new-password" }), 403); assert.equal(await open(ADMIN, OWNER), 403); assert.deepEqual(passwords(), []);
  assert.equal(await change(LEAD, CUSTOMER, { password: "new-password" }), 200);
  assert.equal(await change(OWNER, ADMIN, { password: "new-password" }), 200); assert.equal(await reset(OWNER, "reset_password", ADMIN), 200); assert.equal(passwords().length, 3);
  delete MAIL[LEAD];
});
test("a first look that gets no answer leaves the account alone", async () => {
  fail.look = 2;   // the look (both its ways) fails, the next one finds the owner
  assert.equal((await staff.POST(call(ADMIN, "POST", { login: "boss@shop.test", name: "X", role: "support" }))).status, 502); assert.deepEqual(passwords(), []);
});
test("own role and rights stay; the Super Admin can still save their own row", async () => {
  const patch = (who, b) => staff.PATCH(call(who, "PATCH", b)).then((r) => r.status);
  assert.equal(await patch(ADMIN, { id: ADMIN, rights: ALL_RIGHTS }), 403); assert.equal(await patch(ADMIN, { id: ADMIN, name: "New", role: "admin", rights: roleRights("admin"), franchise_id: null }), 200);
  assert.equal(await patch(ADMIN, { id: SALES, rights: ["settings.manage"] }), 403); assert.equal(await patch(ADMIN, { id: OWNER, name: "Z" }), 403);
  assert.equal(await patch(OWNER, { id: OWNER, name: "Boss", role: "super_admin", rights: ALL_RIGHTS, franchise_id: null }), 200); assert.equal(await patch(OWNER, { id: OWNER, role: "support" }), 403);
  assert.equal(await patch(OWNER, { id: SALES, rights: ALL_RIGHTS }), 200);
});
test("a plan login cannot send a password with the plan; a franchise gives at most 12 months", async () => {
  const patch = (who, b) => users.PATCH(call(who, "PATCH", { id: CUSTOMER, ...b })).then((r) => r.status);
  assert.equal(await patch(SALES, { plan: "pro", password: "new-password" }), 403); assert.deepEqual(passwords(), []);
  assert.equal(await patch(SALES, { plan: "pro", months: 1 }), 200); assert.equal(await patch(OWNER, { plan: "pro", password: "new-password" }), 200); assert.ok(!JSON.stringify(db.audit_log).includes("new-password"));
  db.admin_users.push(row(CUSTOMER, "franchise", { franchise_id: FR })); db.franchises[0].can_activate = true; db.profiles.push({ id: CUSTOMER, franchise_id: FR });
  assert.equal(await patch(CUSTOMER, { package: "site_standard", packageMonths: 24 }), 403); assert.equal(await patch(CUSTOMER, { package: "site_standard", packageMonths: 12 }), 200);
});
test("a payout is never paid without its ledger line, and the line never twice", async () => {
  const decide = (status) => franchise.POST(call(OWNER, "POST", { op: "payout_decide", payout_id: PAY, status, utr: "U1" }), { params: Promise.resolve({ id: FR }) }).then((r) => r.status);
  const lines = () => db.franchise_ledger.length, now = () => db.payouts[0].status;
  fail["POST franchise_ledger"] = true; assert.equal(await decide("paid"), 502); assert.equal(now(), "requested"); fail = { look: 0 };
  fail["PATCH payouts"] = true; assert.equal(await decide("paid"), 502); assert.equal(now(), "requested"); assert.equal(lines(), 1); fail = { look: 0 };
  assert.equal(await decide("paid"), 200); assert.equal(now(), "paid"); assert.equal(lines(), 1); assert.equal(db.franchise_ledger[0].amount_paise, -50000);
  assert.equal(await decide("rejected"), 400); assert.equal(lines(), 1);
  db.payouts[0].status = "approved"; assert.equal(await decide("rejected"), 200); assert.equal(lines(), 0);   // a "Paid" that stopped half way, then rejected
  fail["POST franchise_ledger"] = true;
  assert.equal((await franchise.POST(call(OWNER, "POST", { op: "adjustment", amount: "5", note: "x" }), { params: Promise.resolve({ id: FR }) })).status, 502);
});
test("search asks the database in its own words; the dashboard sends no money or names to a login without the right", async () => {
  const asked = [], real = globalThis.fetch; globalThis.fetch = (u, i) => { asked.push(String(u)); return real(u, i); };
  try {
    await search.GET(call(OWNER, "GET", null, { path: "/?q=98765" })); await search.GET(call(OWNER, "GET", null, { path: "/?q=Asha%20%26%20Co" }));
    assert.ok(asked.some((u) => u.includes("poster_profiles?phone=ilike.*98765*&"))); assert.ok(asked.some((u) => u.includes("poster_profiles?name=ilike.*Asha%20%26%20Co*&")));
    asked.length = 0; db.admin_users.push(row(CUSTOMER, "content"));
    const d = await (await dash.GET(call(CUSTOMER))).json(); assert.equal(d.revenue, null); assert.deepEqual(d.newest, []); assert.ok(!asked.some((u) => u.includes("subscriptions")));
    assert.ok((await (await dash.GET(call(OWNER))).json()).revenue);
  } finally { globalThis.fetch = real; }
});
