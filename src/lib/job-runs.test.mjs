// Run: node --test src/lib/job-runs.test.mjs
// The watchman's book: the three lines every job writes (never an error for the job itself), the wrapper round a cron route, and the
// rules that say which job has stopped. The database is a stand-in fetch.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
process.env.CRON_KEY = "k";
let calls = [], mode = "ok";
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null });
  if (mode === "down") throw new Error("fetch failed");
  if (mode === "missing") return new Response(JSON.stringify({ code: "PGRST202", message: "function not found" }), { status: 404 });
  return new Response("null", { status: 200 });
};
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });
const J = await jiti.import("./job-runs.ts");
const B = await import("../../bridge/job-runs.mjs");
const marks = () => calls.filter((c) => c.url.endsWith("/rpc/job_run_mark")).map((c) => `${c.body.p_job}:${c.body.p_what}`);
const req = (key = "k", q = "") => new Request(`http://app.test/api/cron/x${q}`, { headers: key ? { "x-cron-key": key } : {} });

test("the three lines go to the database; a missing table or a dead database is never an error for the job", async () => {
  calls = []; mode = "ok";
  await J.jobTried("a"); await J.jobOk("a"); await J.jobFailed("a", new Error("boom"));
  assert.deepEqual(marks(), ["a:try", "a:ok", "a:fail"]);
  assert.equal(calls[2].body.p_error, "boom");
  for (const m of ["missing", "down"]) { mode = m; await J.jobTried("a"); await J.jobOk("a"); await J.jobFailed("a", "x"); assert.equal(await J.jobRows(), null); }
  mode = "ok";
});

test("the bridge's three lines: the same, and nothing at all without keys", async () => {
  calls = [];
  const seen = [];
  const f = async (url, init) => { seen.push(`${JSON.parse(init.body).p_job}:${JSON.parse(init.body).p_what}`); return new Response("null"); };
  const b = B.jobRuns({ NEXT_PUBLIC_SUPABASE_URL: "http://db.test", SUPABASE_SERVICE_ROLE_KEY: "s" }, f);
  await b.jobTried("autopost-early"); await b.jobOk("autopost-early"); await b.jobFailed("autopost-early", new Error("x"));
  assert.deepEqual(seen, ["autopost-early:try", "autopost-early:ok", "autopost-early:fail"]);
  const dead = B.jobRuns({ NEXT_PUBLIC_SUPABASE_URL: "http://db.test", SUPABASE_SERVICE_ROLE_KEY: "s" }, async () => { throw new Error("down"); });
  await dead.jobTried("x"); await dead.jobOk("x"); await dead.jobFailed("x", "y");
  const none = B.jobRuns({}, f); await none.jobTried("x"); assert.equal(seen.length, 3);
});

test("a cron route: started + ended well; an answer of 400 or more is a failure; the answer itself is unchanged", async () => {
  calls = [];
  const good = J.watched("good", async () => Response.json({ ok: true, n: 3 }));
  const r = await good(req());
  assert.deepEqual(await r.json(), { ok: true, n: 3 });
  assert.deepEqual(marks(), ["good:try", "good:ok"]);
  calls = [];
  const bad = J.watched("bad", async () => Response.json({ error: "service key missing" }, { status: 503 }));
  const r2 = await bad(req());
  assert.equal(r2.status, 503); assert.deepEqual(await r2.json(), { error: "service key missing" });
  assert.deepEqual(marks(), ["bad:try", "bad:fail"]);
  assert.match(calls.at(-1).body.p_error, /503.*service key missing/);
});

test("a cron route that throws: written down, and still thrown", async () => {
  calls = [];
  const h = J.watched("thrower", async () => { throw new Error("kaput"); });
  await assert.rejects(() => h(req()), /kaput/);
  assert.deepEqual(marks(), ["thrower:try", "thrower:fail"]);
});

test("a call without the cron key, or a dry look, is not a run", async () => {
  calls = [];
  const h = J.watched((r) => (new URL(r.url).searchParams.get("dry") === "1" ? "" : "trial-reminders"), async () => Response.json({ error: "unauthorized" }, { status: 401 }));
  assert.equal((await h(req("wrong"))).status, 401);
  assert.equal((await h(req(""))).status, 401);
  await h(req("k", "?dry=1"));
  assert.deepEqual(marks(), []);
  await h(req("k"));
  assert.equal(marks()[0], "trial-reminders:try");
});

test("the name may depend on the call (ads-sync hourly / daily)", async () => {
  calls = [];
  const h = J.watched((r) => `ads-sync-${new URL(r.url).searchParams.get("mode") === "daily" ? "daily" : "hourly"}`, async () => Response.json({ ok: true }));
  await h(req("k", "?mode=daily")); await h(req("k"));
  assert.deepEqual(marks(), ["ads-sync-daily:try", "ads-sync-daily:ok", "ads-sync-hourly:try", "ads-sync-hourly:ok"]);
});

test("which job has stopped", () => {
  const now = Date.parse("2026-12-26T12:00:00Z"), at = (min) => new Date(now - min * 60_000).toISOString();
  const plan = { quarter: { every: 15 }, minute: { every: 1, needsOk: true }, daily: { every: 1440, run: 60 }, never: { every: 15 }, newjob: { every: 15, needsOk: true } };
  const p = (rows) => J.jobProblems(rows, plan, now).map((x) => x.key);
  // all well: nothing
  assert.deepEqual(p([{ job: "quarter", last_ok: at(16), last_try: at(16), last_error: null, runs: 9 }, { job: "daily", last_ok: at(600), last_try: at(601), last_error: null, runs: 2 }]), []);
  // a job with no line yet is not reported (the book is new, or the job has not had its day)
  assert.deepEqual(p([]), []);
  // 2.5 × the period
  assert.deepEqual(p([{ job: "quarter", last_ok: at(37), last_try: at(7), last_error: "answered 503", runs: 9 }]), []);
  assert.deepEqual(p([{ job: "quarter", last_ok: at(38), last_try: at(8), last_error: "answered 503", runs: 9 }]), ["job:quarter"]);
  assert.match(J.jobProblems([{ job: "quarter", last_ok: at(38), last_try: at(8), last_error: "answered 503", runs: 9 }], plan, now)[0].text, /quarter.*38 min.*answered 503/);
  // the every-minute job: never under 10 minutes
  assert.deepEqual(p([{ job: "minute", last_ok: at(9), last_try: at(1), last_error: null, runs: 9 }]), []);
  assert.deepEqual(p([{ job: "minute", last_ok: at(11), last_try: at(1), last_error: null, runs: 9 }]), ["job:minute"]);
  // started, never ended well: an alarm — but not for a job that must first answer well once (a route that is not there yet)
  assert.deepEqual(p([{ job: "never", last_ok: null, last_try: at(50), last_error: "x", runs: 3 }]), ["job:never"]);
  assert.deepEqual(p([{ job: "newjob", last_ok: null, last_try: at(500), last_error: "answered 500", runs: 3 }]), []);
  // a daily job that started and did not end (killed half way) is seen after its run time, not after 2.5 days
  assert.deepEqual(p([{ job: "daily", last_ok: at(1500), last_try: at(30), last_error: null, runs: 2 }]), []);
  assert.deepEqual(p([{ job: "daily", last_ok: at(1500), last_try: at(61), last_error: null, runs: 2 }]), ["job:daily"]);
  // a job not in the plan (the "alert:" marks) is never looked at
  assert.deepEqual(p([{ job: "alert:disk", last_ok: at(99999), last_try: null, last_error: null, runs: 0 }]), []);
});

test("a job that runs every minute writes a good run every fourth minute, an error and the good run after it at once", async () => {
  const real = Date.now; let t = real(), status = 200;
  Date.now = () => t;
  try {
    const every = J.watched("minute", async () => Response.json({}, { status }), { everyMinute: true });
    const run = async () => { calls = []; await every(req()); t += 60_000; return marks().join(" "); };
    const good = "minute:try minute:ok";
    assert.deepEqual([await run(), await run(), await run(), await run(), await run()], [good, "", "", "", good]);
    status = 503;
    assert.equal(await run(), "minute:fail");                 // between two written runs: the error all the same
    assert.equal(await run(), "minute:try minute:fail");
    status = 200;
    assert.deepEqual([await run(), await run()], [good, ""]);
    // The watchman's ten minutes are never reached by a job that runs well: at most four minutes between two lines.
    assert.deepEqual(J.jobProblems([{ job: "minute", last_ok: new Date(t - 4.5 * 60_000).toISOString(), last_try: null, last_error: null, runs: 1 }], { minute: { every: 1 } }, t), []);
    mode = "down"; t += 600_000;
    await run(); mode = "ok";
    assert.equal(await run(), good);                          // a line that was not written is written the next minute
  } finally { Date.now = real; mode = "ok"; }
});
