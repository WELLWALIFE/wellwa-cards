// Run: node --test src/lib/login-doors.test.mjs
// "Forgot password" from the first press to the new password, and the logins while the login service is full (28 Dec 2026). The routes, the
// mailer and nodemailer are the real ones; the login service and the database are a stand-in fetch, the mail server a small one of our own.
import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { createJiti } from "jiti";

/* ---- a mail server: says what it was sent; `mode` "login" refuses ours, "to" refuses the address ---- */
let mode = "", mailLogins = 0; const mails = [];
const smtp = net.createServer((s) => {
  let buf = "", to = "", body = false;
  const say = (l) => s.write(`${l}\r\n`);
  say("220 mail.test");
  s.on("error", () => {}).on("data", (d) => {
    buf += d.toString("utf8");
    for (;;) {
      const end = buf.indexOf(body ? "\r\n.\r\n" : "\r\n"); if (end < 0) return;
      const l = buf.slice(0, end); buf = buf.slice(end + (body ? 5 : 2));
      if (body) { mails.push({ to, text: decoded(l) }); body = false; say("250 taken"); }
      else if (/^EHLO/i.test(l)) s.write("250-mail.test\r\n250 AUTH PLAIN\r\n");
      else if (/^AUTH/i.test(l)) { mailLogins += 1; say(mode === "login" ? "535 5.7.8 the password is not right" : "235 welcome"); }
      else if (/^RCPT/i.test(l)) { to = /<(.*)>/.exec(l)[1]; say(mode === "to" ? "550 no such mailbox" : "250 ok"); }
      else if (/^DATA/i.test(l)) { body = true; say("354 go on"); }
      else if (/^QUIT/i.test(l)) { say("221 bye"); s.end(); }
      else say("250 ok");
    }
  });
});
const decoded = (raw) => raw.split(/\r\n--[^\r\n]+/).map((p) => {
  const at = p.indexOf("\r\n\r\n"), head = p.slice(0, at), text = p.slice(at + 4);
  if (/base64/i.test(head)) return Buffer.from(text, "base64").toString("utf8");
  return /quoted-printable/i.test(head) ? Buffer.from(text.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, x) => String.fromCharCode(parseInt(x, 16))), "latin1").toString("utf8") : text;
}).join("\n");
await new Promise((r) => smtp.listen(0, "127.0.0.1", r));
test.after(() => smtp.close());

Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: "http://db.test", SUPABASE_SERVICE_ROLE_KEY: "service", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", LINK_SECRET: "",
  SMTP_USER: "support@shop.test", SMTP_PASS: "test", SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.address().port),
});

/* ---- the login service: accounts, one-time tokens (only an account's newest works, once), sessions ---- */
const PEOPLE = {
  "p919876543210@phone.neuraledge.me": { id: "11111111-1111-4111-8111-111111111111", username: "ravi_store", password: "old-password-1", contact: "ravi@home.test" },
  "p919000000001@phone.neuraledge.me": { id: "22222222-2222-4222-8222-222222222222", username: "asha", password: "old-password-2", contact: "" },
  "meena@home.test": { id: "33333333-3333-4333-8333-333333333333", username: null, password: "old-password-3", contact: "" },
  "p919000000002@phone.neuraledge.me": { id: "44444444-4444-4444-8444-444444444444", username: "blocked_one", password: "old-password-4", contact: "blocked@home.test", banned: "2099-01-01T00:00:00Z" },
  "staff-55555555-5555-4555-8555-555555555555@staff.neuraledge.me": { id: "55555555-5555-4555-8555-555555555555", username: null, password: "staff-pass", contact: "", staff: "11111111-1111-4111-8111-111111111111" },
};
let people, sessions, full, weak, down, n = 0;
const json = (x, status = 200) => new Response(JSON.stringify(x), { status });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), b = init.body ? JSON.parse(init.body) : {}, p = u.pathname;
  assert.equal(u.host, "db.test", "nothing else is asked");
  if (p === "/rest/v1/rpc/auth_email_for") {
    const q = b.p.trim().toLowerCase(), d = q.replace(/\D/g, "").slice(-10);
    return json(Object.entries(people).find(([mail, x]) => x.username === q || mail === q || x.contact === q || (d.length === 10 && mail.startsWith(`p91${d}@`)))?.[0] ?? null);
  }
  if (p === "/rest/v1/profiles") return json([{ username: Object.values(people).find((x) => u.searchParams.get("id") === `eq.${x.id}`)?.username ?? null }]);
  if (p === "/rest/v1/crm_agents") return json(init.method === "PATCH" ? [] : [{ id: "55555555-5555-4555-8555-555555555555", agent_user_id: "55555555-5555-4555-8555-555555555555", active: true, tasks: [] }]);
  if (full) return full === "gone" ? Promise.reject(new TypeError("fetch failed")) : json({ msg: "Request rate limit reached", error_code: "over_request_rate_limit" }, full);
  if (p === "/auth/v1/admin/generate_link") {
    const x = people[b.email]; assert.equal(b.type, "recovery"); if (!x) return json({ error_code: "user_not_found" }, 404);
    x.token = `${String(n += 1).padStart(4, "0")}${"ab12".repeat(13)}`;
    return json({ id: x.id, email: b.email, hashed_token: x.token, action_link: "http://db.test/x", banned_until: x.banned, user_metadata: { contact_email: x.contact || undefined }, app_metadata: x.staff ? { staff_owner: x.staff } : {} });
  }
  if (p === "/auth/v1/verify") {
    const [mail, x] = Object.entries(people).find(([, y]) => y.token && y.token === b.token_hash) ?? []; if (!x || x.banned) return json({ error_code: "otp_expired", msg: "Email link is invalid or has expired" }, 403);
    x.token = ""; const key = `key-${n += 1}`; sessions[key] = mail; return json({ access_token: key, refresh_token: `r-${key}`, user: { id: x.id, email: mail } });
  }
  if (p === "/auth/v1/user" && init.method === "PUT") {
    const x = people[sessions[new Headers(init.headers).get("authorization").slice(7)]]; if (!x) return json({}, 401);
    if (down) { down = false; return json({ msg: "fault" }, 500); }
    if (weak.has(b.password)) return json({ error_code: "weak_password", msg: "Password is known to be weak and easy to guess, please choose a different one." }, 422);
    if (b.password === x.password) return json({ error_code: "same_password", msg: "New password should be different from the old password." }, 422);
    x.password = b.password; return json({ id: x.id });
  }
  if (p === "/auth/v1/token") { const x = people[b.email]; return x && x.password === b.password && !x.banned ? json({ access_token: `in-${x.id}`, refresh_token: "r" }) : json({ error_code: "invalid_credentials", msg: "Invalid login credentials" }, 400); }
  throw new Error(`asked for ${init.method ?? "GET"} ${p}`);
};

const options = { alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } };
const jiti = createJiti(import.meta.url, options);
const forgotRoute = await jiti.import("../app/api/login/forgot/route.ts"), resetRoute = await jiti.import("../app/api/login/reset/route.ts");
const loginRoute = await jiti.import("../app/api/login/route.ts"), staffRoute = await jiti.import("../app/api/staff/login/route.ts");
const { mailCheck } = await jiti.import("./mailer.ts"), { patiently } = await jiti.import("./supabase/browser.ts");

let ip = 0;
const post = async (route, body, from = `10.0.${Math.floor((ip += 1) / 250)}.${ip % 250}`) => { const r = await route.POST(new Request("http://site.test/", { method: "POST", headers: { "x-forwarded-for": from }, body: JSON.stringify(body) })); return { status: r.status, ...(await r.json()) }; };
const forgot = (id, from) => post(forgotRoute, { id }, from), reset = (t, password) => post(resetRoute, { t, password }), login = (id, password, from) => post(loginRoute, { id, password }, from);
const linkIn = (m) => /https?:\/\/\S+\/auth\/reset#t=([\w-]+)/.exec(m.text)?.[1];
const clock = Date.now; let ahead = 0; Date.now = () => clock() + ahead;
const later = (min) => { ahead += min * 60_000; };
test.beforeEach(() => { later(3 * 60); people = structuredClone(PEOPLE); sessions = {}; full = 0; weak = new Set(["password123"]); down = false; mode = ""; mails.length = 0; });

test("a mobile-number account: the link goes to the email given at sign-up, sets the password once and logs in", async () => {
  assert.deepEqual(await forgot("98765 43210"), { status: 200, ok: true });
  assert.equal(mails.length, 1); assert.equal(mails[0].to, "ravi@home.test");
  assert.match(mails[0].text, /ravi_store/); assert.doesNotMatch(mails[0].text, /9876543210/);      // a stranger who got it by a typing mistake
  assert.match(mails[0].text, /1 घंटे/); assert.match(mails[0].text, /within 1 hour/);
  const t = linkIn(mails[0]); assert.ok(t);
  assert.equal((await login("ravi_store", "old-password-1")).status, 200);
  const r = await reset(t, "a-new-password"); assert.equal(r.status, 200); assert.equal(sessions[r.access_token], "p919876543210@phone.neuraledge.me"); assert.ok(r.refresh_token);
  assert.equal((await login("ravi_store", "a-new-password")).status, 200); assert.equal((await login("ravi_store", "old-password-1")).status, 401);
  assert.deepEqual([(await reset(t, "another-password")).code, people["p919876543210@phone.neuraledge.me"].password], ["expired", "a-new-password"]);
});
test("an account that logs in with an email: found by it, also in capitals", async () => {
  assert.equal((await forgot(" Meena@Home.test ")).ok, true); assert.equal(mails[0].to, "meena@home.test"); assert.match(mails[0].text, /Account: (<b>)?meena@home\.test/);
});
test("nobody, a blocked account and a staff login: the same answer, and no mail", async () => {
  for (const id of ["nobody_here", "9123456789", "someone@else.test", "blocked_one", "staff-55555555-5555-4555-8555-555555555555@staff.neuraledge.me"]) assert.deepEqual(await forgot(id), { status: 200, ok: true });
  assert.equal(mails.length, 0);
});
test("an account without any email is told at once to write to support", async () => {
  assert.deepEqual(await forgot("asha"), { status: 200, ok: true, mobileOnly: true }); assert.equal(mails.length, 0);
});
test("a second press sends no second mail, so the first link stays good; later a new one ends it", async () => {
  await forgot("ravi_store"); later(1); assert.deepEqual(await forgot("9876543210"), { status: 200, ok: true });
  assert.equal(mails.length, 1);
  later(2); await forgot("ravi_store"); assert.equal(mails.length, 2);
  assert.equal((await reset(linkIn(mails[0]), "a-new-password")).code, "expired"); assert.equal((await reset(linkIn(mails[1]), "a-new-password")).status, 200);
  for (let i = 0; i < 9; i++) { later(3); await forgot("ravi_store"); }
  assert.ok(mails.length <= 7, `${mails.length} mails in half an hour`);
});
test("the mail server refuses our login: said to this person and the next ones, tried again after half an hour", async () => {
  assert.deepEqual(await mailCheck(), { state: "ok" });
  mode = "login"; assert.deepEqual(await forgot("ravi_store"), { status: 200, ok: true, mailDown: true });
  const c = await mailCheck(); assert.equal(c.state, "bad"); assert.match(c.why, /535/);
  const asked = mailLogins; assert.equal((await forgot("meena@home.test")).mailDown, true); assert.equal((await forgot("nobody_here")).mailDown, true); assert.equal(mailLogins, asked);
  later(31); mode = ""; assert.deepEqual(await forgot("meena@home.test"), { status: 200, ok: true }); assert.deepEqual(await mailCheck(), { state: "ok" });
});
test("one address that does not exist: this person is sent to support, the others still get their mail", async () => {
  mode = "to"; assert.equal((await forgot("ravi_store")).mailDown, true);
  mode = ""; assert.deepEqual(await forgot("meena@home.test"), { status: 200, ok: true }); assert.equal(mails.length, 1);
});
test("whether the mail server takes us is asked four times a day, not at every look", async () => {
  later(7 * 60); await mailCheck(); const asked = mailLogins; later(5 * 60); await mailCheck(); assert.equal(mailLogins, asked); later(61); await mailCheck(); assert.equal(mailLogins, asked + 1);
});
test("without mail settings everybody is sent to support", async () => {
  const user = process.env.SMTP_USER; process.env.SMTP_USER = "";
  const fresh = createJiti(import.meta.url, { ...options, moduleCache: false });
  try {
    assert.deepEqual(await post(await fresh.import("../app/api/login/forgot/route.ts"), { id: "ravi_store" }), { status: 200, ok: true, mailDown: true });
    assert.deepEqual(await (await fresh.import("./mailer.ts")).mailCheck(), { state: "off" });
  } finally { process.env.SMTP_USER = user; }
});
test("a password that is too short, too easy, or the old one", async () => {
  await forgot("ravi_store"); let t = linkIn(mails[0]);
  assert.equal((await reset(t, "short")).code, "short"); assert.equal((await reset(t, "x".repeat(73))).code, "long");
  const easy = await reset(t, "password123"); assert.equal(easy.code, "easy"); assert.ok(easy.t && easy.t !== t);          // the first is used up, the page goes on with this one
  assert.equal((await reset(easy.t, "old-password-1")).status, 200);                                                       // remembered after all: they are in
  await forgot("meena@home.test"); t = linkIn(mails[1]); down = true;
  const bad = await reset(t, "a-new-password"); assert.deepEqual([bad.status, bad.code], [502, "failed"]); assert.equal((await reset(bad.t, "a-new-password")).status, 200);
});
test("the login service is full: the link is not used up and nobody is told that it is old", async () => {
  await forgot("ravi_store"); const t = linkIn(mails[0]);
  for (full of [429, 500, "gone"]) assert.deepEqual((({ status, code }) => [status, code])(await reset(t, "a-new-password")), [503, "busy"]);
  assert.equal((await forgot("meena@home.test")).status, 503); full = 0;
  assert.equal((await reset(t, "a-new-password")).status, 200); assert.equal((await reset("<script>", "a-new-password")).code, "expired");
});
test("logging in while the login service is full: said as it is, and never counted as a wrong password", async () => {
  for (full of [429, 503, "gone"]) for (let i = 0; i < 6; i++) { const r = await login("ravi_store", "old-password-1", "10.9.9.9"); assert.equal(r.status, 503); assert.equal(r.busy, true); }
  full = 0; assert.equal((await login("ravi_store", "old-password-1", "10.9.9.9")).status, 200);
  for (let i = 0; i < 10; i++) assert.equal((await login("ravi_store", "wrong", "10.9.9.8")).status, 401);
  assert.equal((await login("ravi_store", "old-password-1", "10.9.9.8")).status, 429);                                     // ten really wrong ones
});
test("the staff login says it too", async () => {
  assert.equal((await post(staffRoute, { phone: "9000000003", password: "wrong" })).status, 401);
  full = 429; assert.deepEqual(await post(staffRoute, { phone: "9000000003", password: "staff-pass" }), { status: 503, error: "busy" });
  full = 0; assert.ok((await post(staffRoute, { phone: "9000000003", password: "staff-pass" })).access_token);
});
test("a change that met \"too many\" is made a little later; any other answer is final", async () => {
  const run = (...a) => { let i = 0; const f = async () => ({ error: a[i++] ?? null }); f.count = () => i; return f; };
  const twice = run({ status: 429 }, { status: 429 }); assert.equal((await patiently(twice, [1, 1])).error, null); assert.equal(twice.count(), 3);
  const never = run({ status: 429 }, { status: 429 }, { status: 429 }, { status: 429 }); assert.equal((await patiently(never, [1, 1])).error.status, 429); assert.equal(never.count(), 3);
  const no = run({ status: 422 }); assert.equal((await patiently(no, [1, 1])).error.status, 422); assert.equal(no.count(), 1);
});
