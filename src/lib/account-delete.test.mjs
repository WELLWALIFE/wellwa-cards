// Run: node --test src/lib/account-delete.test.mjs
// "Delete my account" against a stand-in for the database and the auth server (the same REST questions, answered from memory).
// It proves the order and the guards: who is refused, that nothing goes when the autopay cannot be stopped, that only this account's
// rows and its own staff logins go, and what is written down. It cannot prove the real database's cascades: those are read from the
// migrations (profiles.id → auth.users ON DELETE CASCADE, and the owner tables → profiles) and must be seen once on a test account.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";

const ME = "11111111-1111-4111-8111-111111111111", OTHER = "22222222-2222-4222-8222-222222222222";
const STAFF = "33333333-3333-4333-8333-333333333333", NOT_MINE = "44444444-4444-4444-8444-444444444444";
let db, users, calls, broken, authDeleteFails, passwords;
function reset() {
  db = {
    admin_users: [], franchises: [], brand_admins: [], audit_log: [],
    cards: [{ owner_id: ME, username: "sharma" }, { owner_id: OTHER, username: "verma" }],
    card_events: [{ username: "sharma" }, { username: "sharma" }, { username: "verma" }],
    card_translations: [{ username: "sharma" }, { username: "verma" }],
    profiles: [{ id: STAFF, staff_of: ME }, { id: OTHER, staff_of: null }],
    crm_agents: [{ owner_id: ME, agent_user_id: STAFF, tasks: ["crm"] }, { owner_id: ME, agent_user_id: NOT_MINE, tasks: ["crm"] }],
    subscriptions: [{ owner_id: ME, provider_ref: "pay_1", amount: 299900, created_at: "2026-12-01T00:00:00Z", plan: "pro" }],
    kit_look_events: [{ owner_id: ME }, { owner_id: OTHER }],
    wa_onboard: [{ user_id: ME, phone: "+919999999999" }, { user_id: OTHER, phone: "+918888888888" }],
    google_checks: [{ user_id: ME }],
  };
  users = new Map([
    [ME, { id: ME, email: "9999999999@phone.shubhora.com", identities: [{ provider: "email" }], app_metadata: {}, user_metadata: { full_name: "Sharma ji" } }],
    [OTHER, { id: OTHER, email: "o@x.com", app_metadata: {}, user_metadata: {} }],
    [STAFF, { id: STAFF, app_metadata: { staff_owner: ME } }],
    [NOT_MINE, { id: NOT_MINE, app_metadata: {} }],          // a real person's own account that joined the team: never touched
  ]);
  calls = []; broken = new Set(); authDeleteFails = false; passwords = { "9999999999@phone.shubhora.com": "right-password" };
}
const inList = (arg) => arg.replace(/^\(|\)$/g, "").split(",").map((x) => x.replace(/^"|"$/g, ""));
function holds(v, expr) {
  if (expr === "not.is.null") return v != null;
  const [op, ...rest] = expr.split("."), arg = rest.join(".");
  if (op === "eq") return String(v) === arg;
  if (op === "in") return inList(arg).includes(String(v));
  throw new Error(`the stand-in does not know "${expr}"`);
}
const WORDS = new Set(["select", "order", "limit"]);
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), method = init.method ?? "GET";
  const answer = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status });
  if (u.pathname === "/auth/v1/token") {
    const b = JSON.parse(init.body);
    calls.push(`LOGIN ${b.email}`);
    if (broken.has("auth")) return answer(500, {});
    return passwords[b.email] === b.password ? answer(200, { access_token: "t" }) : answer(400, { error: "invalid_grant" });
  }
  const adminUser = u.pathname.match(/^\/auth\/v1\/admin\/users\/(.+)$/);
  if (adminUser) {
    const id = adminUser[1];
    calls.push(`${method} user ${id}`);
    if (method === "DELETE") { if (authDeleteFails) return answer(500, {}); return users.delete(id) ? answer(200, {}) : answer(404, {}); }
    return users.has(id) ? answer(200, users.get(id)) : answer(404, {});
  }
  const table = u.pathname.split("/").pop();
  calls.push(`${method} ${table}`);
  if (broken.has(table)) return answer(500, { message: "the database is away" });
  if (!db[table]) return answer(404, { code: "PGRST205" });
  const filters = [...u.searchParams].filter(([k]) => !WORDS.has(k));
  const rows = () => db[table].filter((r) => filters.every(([k, e]) => holds(r[k], e)));
  if (method === "GET") return answer(200, rows());
  if (method === "POST") { db[table].push(JSON.parse(init.body)); return answer(201, null); }
  if (method === "DELETE") { assert.ok(filters.length, `a DELETE on ${table} without a filter`); const hit = rows(); db[table] = db[table].filter((r) => !hit.includes(r)); return answer(200, hit); }
  return answer(405, {});
};

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const D = await jiti.import("./account-delete.ts");
const A = await jiti.import("./account-delete-auth.ts");

function hands(over = {}) {
  const seen = [];
  return {
    seen,
    isOwnerEmail: (e) => e === "boss@shubhora.com",
    partnerSummary: async () => null,
    cancelAutopay: async (id) => { seen.push(`autopay ${id}`); return { ok: true, had: true }; },
    bridgeLogout: async (id, line) => { seen.push(`bridge ${id} ${line ?? "main"}`); return true; },
    partnerRemove: async (code, id) => { seen.push(`partner ${code} ${id}`); return "removed"; },
    forgetJob: async (id) => { seen.push(`job ${id}`); },
    ...over,
  };
}
const me = () => users.get(ME);

test("who has a password to ask for", () => {
  assert.equal(D.needsPassword({ id: ME, email: "a@b.c", identities: [{ provider: "email" }] }), true);
  assert.equal(D.needsPassword({ id: ME, email: "a@b.c", identities: [{ provider: "google" }] }), false);
  assert.equal(D.needsPassword({ id: ME, email: "a@b.c", identities: [{ provider: "google" }, { provider: "email" }] }), true);
  assert.equal(D.needsPassword({ id: ME, email: "a@b.c" }), true, "an old row without identities signed up with a password");
});

test("refused from the login's own record: staff, demo, the company's account, an owner email", () => {
  const no = () => false;
  assert.equal(D.blockFromLogin({ id: ME, app_metadata: { staff_owner: OTHER } }, no), "staff");
  assert.equal(D.blockFromLogin({ id: ME, user_metadata: { is_demo: true } }, no), "demo");
  assert.equal(D.blockFromLogin({ id: ME, app_metadata: { shubhora_official: true } }, no), "official");
  assert.equal(D.blockFromLogin({ id: ME, email: "boss@shubhora.com" }, (e) => e === "boss@shubhora.com"), "admin");
  assert.equal(D.blockFromLogin({ id: ME, email: "a@b.c", app_metadata: {}, user_metadata: {} }, no), null);
});

test("the partner panel: a team, wallet money or a hidden wallet refuse; no record or no panel do not", () => {
  assert.equal(D.blockFromPartner(null), null);
  assert.equal(D.blockFromPartner({ status: 404, data: null }), null);
  assert.equal(D.blockFromPartner({ status: 200, data: { code: "SH1", team: 0, directs: 0, walletPaise: 0 } }), null);
  assert.equal(D.blockFromPartner({ status: 200, data: { code: "SH1", team: 3, directs: 0, walletPaise: 0 } }), "partner");
  assert.equal(D.blockFromPartner({ status: 200, data: { code: "SH1", team: 0, directs: 1, walletPaise: 0 } }), "partner");
  assert.equal(D.blockFromPartner({ status: 200, data: { code: "SH1", team: 0, directs: 0, walletPaise: 500 } }), "partner");
  assert.equal(D.blockFromPartner({ status: 200, data: { code: "SH1", team: 0, directs: 0, walletPaise: null } }), "partner", "a hidden wallet is not guessed to be empty");
  assert.equal(D.blockFromPartner({ status: 0, data: null }), "busy");
  assert.equal(D.blockFromPartner({ status: 500, data: null }), "busy");
});

test("an admin, a franchise owner and a brand admin are refused, and nothing is touched", async () => {
  for (const [table, row, code] of [["admin_users", { id: ME }, "admin"], ["franchises", { owner_user_id: ME }, "franchise"], ["brand_admins", { user_id: ME }, "brand"]]) {
    reset(); db[table].push(row);
    const h = hands();
    const r = await D.deleteAccount(me(), h);
    assert.deepEqual(r, { ok: false, why: "blocked", code });
    assert.deepEqual(h.seen, [], "no autopay, bridge or partner call");
    assert.ok(users.has(ME)); assert.ok(!calls.some((c) => c.startsWith("DELETE")));
  }
});

test("when the admin list cannot be read, or the partner panel is away, nothing is deleted on a guess", async () => {
  reset(); broken.add("admin_users");
  assert.deepEqual(await D.deleteAccount(me(), hands()), { ok: false, why: "blocked", code: "busy" });
  reset();
  assert.deepEqual(await D.deleteAccount(me(), hands({ partnerSummary: async () => { throw new Error("down"); } })), { ok: false, why: "blocked", code: "busy" });
  assert.ok(users.has(ME));
});

test("a partner with a team is refused; one with nobody and no money goes, and the panel is told", async () => {
  reset();
  assert.deepEqual(await D.deleteAccount(me(), hands({ partnerSummary: async () => ({ status: 200, data: { code: "SH7", team: 2, directs: 2, walletPaise: 0 } }) })), { ok: false, why: "blocked", code: "partner" });
  assert.ok(users.has(ME));
  const h = hands({ partnerSummary: async () => ({ status: 200, data: { code: "SH7", team: 0, directs: 0, walletPaise: 0 } }) });
  const r = await D.deleteAccount(me(), h);
  assert.equal(r.ok, true);
  assert.ok(h.seen.includes(`partner SH7 ${ME}`));
  assert.equal(r.done.partner_record, "removed");
});

test("the account goes: autopay first, then the login, then what the database keeps; nobody else's rows", async () => {
  reset();
  const h = hands();
  const r = await D.deleteAccount(me(), h, new Date("2026-12-26T10:00:00Z"));
  assert.equal(r.ok, true);
  assert.equal(h.seen[0], `autopay ${ME}`, "the debit is stopped before anything else");
  assert.ok(h.seen.includes(`bridge ${ME} main`) && h.seen.includes(`bridge ${ME} manager`));
  assert.ok(calls.indexOf(`DELETE user ${ME}`) > -1);
  assert.ok(!users.has(ME), "the login is gone");
  assert.ok(!users.has(STAFF), "its staff login is gone");
  assert.ok(users.has(NOT_MINE), "a team member's own account is never deleted");
  assert.ok(users.has(OTHER));
  assert.deepEqual(db.card_events, [{ username: "verma" }]);
  assert.deepEqual(db.card_translations, [{ username: "verma" }]);
  assert.deepEqual(db.kit_look_events, [{ owner_id: OTHER }]);
  assert.deepEqual(db.wa_onboard.map((x) => x.user_id), [OTHER]);
  assert.deepEqual(db.google_checks, []);
  assert.equal(r.done.staff_logins, 1);
  // the line that outlives the account: the id, when, the payment references. No name, no number, no email.
  assert.equal(db.audit_log.length, 1);
  const a = db.audit_log[0];
  assert.equal(a.action, "account.delete"); assert.equal(a.actor_id, ME); assert.equal(a.target_id, ME);
  assert.deepEqual(a.before.payments, [{ ref: "pay_1", paise: 299900, at: "2026-12-01T00:00:00Z", plan: "pro" }]);
  assert.ok(!/Sharma|9999999999|@/.test(JSON.stringify(a)), "no personal data in the audit line");
});

test("the autopay cannot be stopped: nothing at all is deleted", async () => {
  reset();
  const h = hands({ cancelAutopay: async () => ({ ok: false, had: true }) });
  assert.deepEqual(await D.deleteAccount(me(), h), { ok: false, why: "autopay" });
  assert.ok(users.has(ME) && users.has(STAFF));
  assert.ok(!calls.some((c) => c.startsWith("DELETE")));
  assert.equal(db.audit_log.length, 0);
  reset();
  assert.deepEqual(await D.deleteAccount(me(), hands({ cancelAutopay: async () => { throw new Error("razorpay away"); } })), { ok: false, why: "autopay" });
});

test("the auth server refuses the delete: the data stays, the staff logins stay, nothing is written down", async () => {
  reset(); authDeleteFails = true;
  assert.deepEqual(await D.deleteAccount(me(), hands()), { ok: false, why: "login" });
  assert.ok(users.has(ME) && users.has(STAFF));
  assert.equal(db.card_events.length, 3); assert.equal(db.wa_onboard.length, 2); assert.equal(db.audit_log.length, 0);
});

test("no audit table: one plain line in the log, with the id and the time only", async () => {
  reset(); delete db.audit_log;
  const lines = []; const real = console.log; console.log = (...a) => lines.push(a.join(" "));
  try { assert.equal((await D.deleteAccount(me(), hands(), new Date("2026-12-26T10:00:00Z"))).ok, true); } finally { console.log = real; }
  assert.deepEqual(lines, [`[account-delete] ${ME} 2026-12-26T10:00:00.000Z`]);
});

test("the password: right, wrong, closed after five wrong tries, and not decided when the auth server is away", async () => {
  reset();
  const u = { id: "55555555-5555-4555-8555-555555555555", email: "9999999999@phone.shubhora.com" };
  assert.equal(await A.passwordCheck(u, "right-password"), "right");
  assert.equal(await A.passwordCheck(u, "nope"), "wrong");
  broken.add("auth");
  assert.equal(await A.passwordCheck(u, "nope"), "down", "a broken auth server is not counted as a wrong password");
  broken.delete("auth");
  for (let i = 0; i < 4; i++) assert.equal(await A.passwordCheck(u, "nope"), "wrong");
  assert.equal(await A.passwordCheck(u, "right-password"), "locked", "after five wrong tries even the right one waits");
  assert.equal(await A.passwordCheck({ id: "66666666-6666-4666-8666-666666666666" }, "x"), "down", "an account without an email cannot be checked");
});

test("readLogin gives the record only for the id asked", async () => {
  reset();
  assert.equal((await A.readLogin(ME)).id, ME);
  assert.equal(await A.readLogin("77777777-7777-4777-8777-777777777777"), null);
});
