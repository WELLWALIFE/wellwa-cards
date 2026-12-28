// node --test bridge/send-once.test.mjs
// The daily auto-post (social-autopost.mjs) and the monthly report (monthly-report.mjs), run as they run under pm2 — as their own
// process — against a stand-in database, WhatsApp manager and app (one small HTTP server in this test; nothing leaves this machine).
// The real file is copied into a temp folder: its heavy neighbours (poster engine, video, plan) are stand-ins, and in the auto-post
// copy three functions that render or read the disk (prepareDay, statusVideoFor, waLinked) are replaced. Everything this test is
// about is the real code: the day's turn (claim), who a later run may take, the Status send and what happens after it.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATE = "2026-12-26", YESTERDAY = "2026-12-25";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uid = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;

/* ---------------- the stand-in world ---------------- */
let W, server, base;
function reset(accounts = []) {
  W = { accounts, statusPlan: {}, statusCalls: [], sendCalls: [], sendPlan: {}, notes: [], posts: [], marks: [], log: new Set(), logFails: false, hold: [],
    reportUsers: [], google: [], gmb: [], gmbFails: false, cal: [] };
}
before(async () => {
  server = createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : null;
    const url = new URL(req.url, "http://x"), p = url.pathname, q = url.searchParams, user = req.headers["x-neuraledge-user"];
    const say = (code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(obj === undefined ? "" : JSON.stringify(obj)); };
    const next = (plan, key) => { const l = plan[key]; return (Array.isArray(l) ? (l.length > 1 ? l.shift() : l[0]) : l) ?? { status: 200, body: { ok: true, audience: 7 } }; };
    if (p === "/mgr/status") {
      W.statusCalls.push(user);
      const a = next(W.statusPlan, user);
      if (a === "never") { W.hold.push(res); return; }                       // the worker never answers (the run is killed meanwhile)
      if (a === "cut") return req.socket.destroy();                           // the line drops after the hand-over
      return setTimeout(() => say(a.status, a.body ?? {}), a.delay ?? 0);
    }
    if (p === "/mgr/send") { W.sendCalls.push(user); const a = next(W.sendPlan, user); if (a === "cut") return req.socket.destroy(); return say(a.status, a.body ?? { ok: true }); }
    if (p === "/mgr/self-note") { W.notes.push({ user, text: body.text ?? body.title ?? JSON.stringify(body) }); return say(200, { ok: true }); }
    if (p === "/site/api/poster/report-internal") return say(200, { text: `Report for ${q.get("user")}` });
    const t = p.replace("/db/rest/v1/", "");
    if (t === "rpc/job_run_mark") { W.marks.push(`${body.p_job}:${body.p_what}`); return say(200, null); }
    if (t === "social_accounts") {
      if (req.method === "GET") return say(200, q.get("select") === "plan_on" ? [{ plan_on: true }] : W.accounts);
      const row = W.accounts.find((a) => `eq.${a.id}` === q.get("id"));
      const or = q.get("or"), eq = q.get("last_auto_post");
      if (!row || (or && row.last_auto_post === or.match(/neq\.([\d-]+)/)[1]) || (eq && `eq.${row.last_auto_post}` !== eq)) return say(200, []);
      Object.assign(row, body);
      return say(200, [row]);
    }
    if (p.startsWith("/gmb/v4/")) { W.gmb.push(body); return W.gmbFails ? say(500, { error: { message: "Google is busy" } }) : say(200, { name: "accounts/1/locations/1/localPosts/9" }); }
    if (t === "google_accounts") {
      if (req.method === "GET") return say(200, W.google);
      const row = W.google.find((a) => `eq.${a.user_id}` === q.get("user_id")), or = q.get("or");
      if (!row || (or && row.last_auto_post === or.match(/neq\.([\d-]+)/)[1])) return say(200, []);
      Object.assign(row, body);
      return say(200, [row]);
    }
    if (t === "posters" && W.google.length) return say(200, [{ id: "po1", url: "/p.jpg", title: "Theme", caption: "Today's post" }]);
    if (t === "poster_calendar" && req.method === "PATCH") { W.cal.push([q.get("for_date"), q.get("kind"), body.status].join(" ")); return say(200, []); }
    if (t === "social_posts") { W.posts.push(body); return say(201, []); }
    if (t === "poster_profiles") {
      if (q.get("is_default")) return say(200, W.reportUsers.map((u) => ({ user_id: u, phone: "9000000001", name: "Shop", lang: "en" })));
      return say(200, [{ id: "p1", user_id: (q.get("user_id") ?? "").replace("eq.", ""), name: "Shop", phone: "", lang: "en", layout: { autoStatusVideo: false } }]);
    }
    if (t === "profiles") return say(200, [{ plan: "pro", plan_expires_at: "2099-01-01T00:00:00Z", poster_plan: "free", saas_expires_at: null, status_trial_until: null }]);
    if (t === "notification_log") {
      const key = req.method === "POST" ? `${body.user_id}|${body.ref}` : `${(q.get("user_id") ?? "").replace("eq.", "")}|${(q.get("ref") ?? "").replace("eq.", "")}`;
      if (req.method === "POST") { if (W.logFails) return say(500, { message: "down" }); if (W.log.has(key)) return say(409, { code: "23505" }); W.log.add(key); return say(201); }
      if (req.method === "DELETE") { W.log.delete(key); return say(204); }
    }
    return say(200, []);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { for (const r of W?.hold ?? []) r.destroy(); server.closeAllConnections?.(); server.close(); });

/* ---------------- the temp copy ---------------- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "send-once-")), bdir = path.join(tmp, "bridge");
fs.mkdirSync(bdir);
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
for (const f of ["monthly-report.mjs", "job-runs.mjs", "post-slot.mjs", "meta-version.mjs", "single-services.mjs"]) fs.copyFileSync(path.join(HERE, f), path.join(bdir, f));
{
  let src = fs.readFileSync(path.join(HERE, "social-autopost.mjs"), "utf8");
  // stand-ins for the heavy neighbours: every name the script imports exists and does nothing
  for (const mod of ["poster-engine", "poster-caption", "poster-video", "stock-art", "social-plan"]) {
    const names = src.match(new RegExp(`import \\{([^}]+)\\} from "\\./${mod}\\.mjs";`))[1].split(",").map((s) => s.trim());
    fs.writeFileSync(path.join(bdir, `${mod}.mjs`), names.map((n) => n === "istDate" ? `export const istDate = () => process.env.FAKE_DATE;` : n === "OUT_DIR" ? `export const OUT_DIR = ${JSON.stringify(tmp)};`
      : n === "statusCaption" ? `export const statusCaption = (c) => c;` : n === "themeFor" ? `export const themeFor = () => ({ title: "Theme" });` : `export const ${n} = async () => null;`).join("\n"));
  }
  const swap = (from, to) => { assert.equal(src.split(from).length, 2, `once in the script: ${from}`); src = src.replace(from, to); };
  swap("async function prepareDay(", "async function prepareDayReal(");
  swap("async function statusVideoFor(", "async function statusVideoForReal(");
  swap("const waLinked = (userId) => {", "const waLinked = () => true; const waLinkedReal = (userId) => {");
  swap("https://mybusiness.googleapis.com/v4/", "${process.env.GMB_BASE}/v4/");
  src += `\nasync function prepareDay(userId) { return (process.env.SKIP_USERS || "").split(",").includes(userId) ? null : { url: "/p.jpg", poster: { id: null }, caption: "Today's post", cal: null, link: { url: "" }, join: "" }; }\nasync function statusVideoFor() { throw new Error("no video in the test"); }\n`;
  fs.writeFileSync(path.join(bdir, "social-autopost.mjs"), src);
}
fs.writeFileSync(path.join(tmp, "clock.mjs"), `const R = Date, off = R.parse(process.env.FAKE_NOW) - R.now();\nglobalThis.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } };\n`);

function start(script, args = [], extra = {}) {
  const proc = spawn(process.execPath, [...(extra.FAKE_NOW ? ["--import", path.join(tmp, "clock.mjs")] : []), path.join(bdir, script), ...args], { cwd: tmp, stdio: ["ignore", "pipe", "pipe"],
    env: { PATH: process.env.PATH, NEXT_PUBLIC_SUPABASE_URL: `${base}/db`, SUPABASE_SERVICE_ROLE_KEY: "test", NEXT_PUBLIC_SITE_URL: `${base}/site`, WA_BRIDGE_URL: `${base}/mgr`, GMB_BASE: `${base}/gmb`, AUTOPOST_RETRY_MS: "40", FAKE_DATE: DATE, ...extra } });
  let out = ""; proc.stdout.on("data", (c) => { out += c; }); proc.stderr.on("data", (c) => { out += c; });
  return { proc, out: () => out, done: new Promise((r) => proc.on("exit", (code) => r(code))) };
}
const acct = (n, over = {}) => ({ id: `a${n}`, user_id: uid(n), provider: "whatsapp", name: `Shop ${n}`, auto_post: true, is_active: true, status: "ok", last_auto_post: YESTERDAY, post_slot: null, plan_on: true, ...over });
const calls = (n) => W.statusCalls.filter((u) => u === uid(n)).length;
const post = (n) => W.posts.filter((p) => p.user_id === uid(n)).map((p) => p.status);
const row = (n) => W.accounts.find((a) => a.id === `a${n}`);

/* ---------------- the daily auto-post ---------------- */
test("Status: sent → once; 'still sending' (202) → once, written down as unsure, owner told; refused → three tries; line cut → once", async () => {
  reset([acct(1), acct(2), acct(3), acct(4)]);
  W.statusPlan[uid(2)] = { status: 202, body: { ok: true, pending: true } };
  W.statusPlan[uid(3)] = { status: 409, body: { error: "not connected" } };
  W.statusPlan[uid(4)] = "cut";
  const r = start("social-autopost.mjs", ["--now"]);
  assert.equal(await r.done, 0, r.out());
  assert.deepEqual([calls(1), calls(2), calls(3), calls(4)], [1, 1, 3, 1]);
  assert.deepEqual([post(1), post(2), post(3), post(4)], [["ok"], ["unsure"], ["error"], ["unsure"]]);
  assert.match(W.posts.find((p) => p.user_id === uid(2)).error, /not sent a second time/);
  assert.deepEqual(W.notes.map((n) => n.user).sort(), [uid(2), uid(3), uid(4)].sort(), "each owner told once; the one whose Status went is not");
  assert.ok(W.accounts.every((a) => a.last_auto_post === DATE));
  assert.deepEqual(W.marks, ["autopost-early:try", "autopost-early:ok"]);

  // The same run started again (pm2 restart), and the later runs of the day: nobody gets a second Status, nobody a second notice.
  for (const slot of ["early", "morning", "evening"]) assert.equal(await start("social-autopost.mjs", ["--now", `--slot=${slot}`]).done, 0);
  assert.deepEqual([calls(1), calls(2), calls(3), calls(4)], [1, 1, 3, 1]);
  assert.equal(W.posts.length, 4); assert.equal(W.notes.length, 3);
});

test("a refusal that passes: the second try sends it (as before)", async () => {
  reset([acct(1)]);
  W.statusPlan[uid(1)] = [{ status: 409, body: { error: "not connected" } }, { status: 200, body: { ok: true, audience: 3 } }];
  assert.equal(await start("social-autopost.mjs", ["--now"]).done, 0);
  assert.equal(calls(1), 2); assert.deepEqual(post(1), ["ok"]); assert.equal(W.notes.length, 0);
});

test("a run that is killed half way: the next run of the day takes the accounts it never reached — and nobody twice", async () => {
  reset([acct(1), acct(2), acct(3), acct(4)]);
  W.statusPlan[uid(2)] = "never";
  const first = start("social-autopost.mjs", ["--now"]);
  for (let i = 0; i < 100 && calls(2) === 0; i++) await sleep(50);
  assert.equal(calls(2), 1, first.out());
  first.proc.kill("SIGKILL"); await first.done;
  assert.deepEqual([calls(1), calls(3), calls(4)], [1, 0, 0]);
  assert.deepEqual([row(3).last_auto_post, row(4).last_auto_post], [YESTERDAY, YESTERDAY]);

  delete W.statusPlan[uid(2)];
  const second = start("social-autopost.mjs", ["--now", "--slot=morning"]);
  assert.equal(await second.done, 0, second.out());
  assert.deepEqual([calls(1), calls(2), calls(3), calls(4)], [1, 1, 1, 1], "3 and 4 are posted now; 1 (done) and 2 (was being sent when the run died) are not sent again");
  assert.deepEqual([post(3), post(4)], [["ok"], ["ok"]]);
  assert.match(second.out(), /not reached by the early run/);
  assert.ok(W.marks.includes("autopost-morning:ok")); assert.equal(W.marks.includes("autopost-early:ok"), false, "the killed run never said it ended well: the watchman sees it");
});

test("two runs at the same moment: each account is worked on by one of them only", async () => {
  reset([acct(1), acct(2), acct(3), acct(4), acct(5), acct(6)]);
  for (const a of W.accounts) W.statusPlan[a.user_id] = { status: 200, body: { ok: true, audience: 1 }, delay: 60 };
  const [x, y] = [start("social-autopost.mjs", ["--now"]), start("social-autopost.mjs", ["--now", "--slot=afternoon"])];
  assert.deepEqual([await x.done, await y.done], [0, 0]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(calls), [1, 1, 1, 1, 1, 1]);
  assert.equal(W.posts.length, 6);
});

test("a skipped account gives its turn back (nothing posted, nothing tried), and an earlier run never takes a later run's account", async () => {
  reset([acct(1), acct(2, { last_auto_post: null }), acct(3, { provider: "instagram", post_slot: "evening", plan_on: false })]);
  const r = start("social-autopost.mjs", ["--now", "--slot=morning"], { SKIP_USERS: `${uid(1)},${uid(2)}` });
  assert.equal(await r.done, 0, r.out());
  assert.equal(W.statusCalls.length, 0); assert.equal(W.posts.length, 0);
  assert.deepEqual([row(1).last_auto_post, row(2).last_auto_post, row(3).last_auto_post], [YESTERDAY, null, YESTERDAY]);
});

test("Google: posted once a day, and the month plan then knows this day went out; a refused post leaves the plan as it was", async () => {
  const g = (n) => ({ user_id: uid(n), auto_post: true, status: "ok", refresh_token: "r", access_token: "t", token_expires_at: "2099-01-01T00:00:00Z", location_name: "accounts/1/locations/1", location_title: `Shop ${n}`, last_auto_post: YESTERDAY, post_slot: null });
  reset(); W.google = [g(1)];
  const r = start("social-autopost.mjs", ["--now"]);
  assert.equal(await r.done, 0, r.out());
  assert.equal(W.gmb.length, 1); assert.equal(W.gmb[0].summary, "Today's post");
  assert.deepEqual(W.cal, [`eq.${DATE} neq.skip done`]);
  assert.equal(await start("social-autopost.mjs", ["--now", "--slot=morning"]).done, 0);
  assert.equal(W.gmb.length, 1); assert.equal(W.cal.length, 1);

  reset(); W.google = [g(2)]; W.gmbFails = true;
  assert.equal(await start("social-autopost.mjs", ["--now"]).done, 0);
  assert.equal(W.gmb.length, 1); assert.deepEqual(W.cal, []); assert.equal(W.notes.length, 1);
});

/* ---------------- the monthly report ---------------- */
const FIRST = "2027-01-01T03:30:00Z";   // 1 January, 09:00 in India
test("monthly report: any start that is not on the 1st sends nothing (pm2 starts every cron job when pm2 restarts)", async () => {
  reset(); W.reportUsers = [uid(1), uid(2)];
  for (const now of ["2026-12-26T06:00:00Z", "2027-01-01T01:00:00Z" /* the 1st, 06:30 India: too early */, "2027-01-01T18:40:00Z" /* already the 2nd in India */]) {
    const r = start("monthly-report.mjs", [], { FAKE_NOW: now });
    assert.equal(await r.done, 0, r.out());
  }
  assert.equal(W.sendCalls.length, 0); assert.deepEqual(W.marks, []);
});

test("monthly report: once a month for each account, however often it is started on the 1st", async () => {
  reset(); W.reportUsers = [uid(1), uid(2), uid(3), uid(4)];
  W.sendPlan[uid(2)] = { status: 202, body: { ok: true, pending: true } };                              // still sending: may have gone
  W.sendPlan[uid(3)] = [{ status: 409, body: { error: "not connected" } }, { status: 200 }];             // refused now, fine later
  W.sendPlan[uid(4)] = "cut";                                                                           // no answer: may have gone
  const n = (i) => W.sendCalls.filter((u) => u === uid(i)).length;
  const r = start("monthly-report.mjs", [], { FAKE_NOW: FIRST });
  assert.equal(await r.done, 0, r.out());
  assert.deepEqual([n(1), n(2), n(3), n(4)], [1, 1, 1, 1]);
  assert.match(r.out(), /sent 1\/4, 2 without an answer/);
  assert.deepEqual(W.marks, ["monthly-report:try", "monthly-report:ok"]);
  // pm2 restarts twice more on the same day
  const again = start("monthly-report.mjs", [], { FAKE_NOW: "2027-01-01T08:00:00Z" });
  assert.equal(await again.done, 0, again.out());
  assert.deepEqual([n(1), n(2), n(3), n(4)], [1, 1, 2, 1], "only the one that was certainly not sent is tried again");
  assert.equal(await start("monthly-report.mjs", [], { FAKE_NOW: "2027-01-01T11:00:00Z" }).done, 0);
  assert.deepEqual([n(1), n(2), n(3), n(4)], [1, 1, 2, 1]);
  // next month it goes again
  assert.equal(await start("monthly-report.mjs", [], { FAKE_NOW: "2027-02-01T03:30:00Z" }).done, 0);
  assert.deepEqual([n(1), n(2), n(3), n(4)], [2, 2, 3, 2]);
});

test("monthly report: when the 'already sent' mark cannot be written, nothing is sent", async () => {
  reset(); W.reportUsers = [uid(1)]; W.logFails = true;
  const r = start("monthly-report.mjs", [], { FAKE_NOW: FIRST });
  assert.equal(await r.done, 0, r.out());
  assert.equal(W.sendCalls.length, 0); assert.match(r.out(), /mark not written/);
});
