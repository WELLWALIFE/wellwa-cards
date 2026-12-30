// Run: node --test src/lib/live-browser.test.mjs
// The AI Manager's live-window browser (src/lib/live-browser.ts) against stand-ins for the database and for the provider: the real
// provider (Browser Use Cloud) is never called here, and no key is needed. It proves: the request shapes of the adapter; OFF without the
// key; OFF while the shop's switch is off; the safety suffix on every instruction and the refusal of a job that names a secret; the
// day's limit; the 20-minute cap; and that nothing breaks before migration 0156 has run. The last tests go through the AI Manager's own
// sentence reader (gm-tell-server.ts): the browser is offered to the AI only while it is on, and a started job comes back with its window.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
delete process.env.BROWSER_USE_API_KEY;

/* ---------------- the stand-ins ---------------- */
const OWNER = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
let db, missing, prov, answers, seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const reset = () => {
  db = { mgr_settings: [{ owner_id: OWNER, live_browser: true }], ai_browser_tasks: [], cards: [], poster_products: [], gm_commands: [] };
  missing = false; prov = [];
  answers = { create: { id: "task-1", sessionId: "sess-1" }, task: { status: "started", output: "", steps: [{}, {}, {}] }, session: { liveUrl: "https://live.test/sess-1" }, stop: {} };
};
const holds = (v, e) => { const [op, ...rest] = e.split("."), a = rest.join("."); if (op === "eq") return String(v) === a; if (op === "gte") return String(v) >= a; if (op === "is") return a === "null" ? v == null : v === (a === "true"); return true; };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method ?? "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : null;
  const answer = (status, b) => new Response(b === null ? "" : JSON.stringify(b), { status });
  if (u.host === "api.browser-use.com") {
    prov.push({ method, path: u.pathname, body, key: init.headers?.["X-Browser-Use-API-Key"] ?? "" });
    if (method === "POST" && u.pathname === "/api/v2/tasks") return answer(200, answers.create);
    if (method === "GET" && u.pathname.startsWith("/api/v2/tasks/")) return answer(200, answers.task);
    if (method === "GET" && u.pathname.startsWith("/api/v2/sessions/")) return answer(200, answers.session);
    if (method === "PATCH" && u.pathname.startsWith("/api/v2/tasks/")) return answer(200, answers.stop);
    return answer(404, { detail: "no" });
  }
  if (u.host !== "db.test") return answer(503, {});
  const table = u.pathname.replace("/rest/v1/", "");
  if (missing && table === "ai_browser_tasks") return answer(404, { code: "PGRST205", message: "Could not find the table 'public.ai_browser_tasks' in the schema cache" });
  if (missing && table === "mgr_settings" && (u.searchParams.get("select") ?? "").includes("live_browser")) return answer(400, { code: "42703", message: "column mgr_settings.live_browser does not exist" });
  if (!db[table]) return answer(200, []);
  const filters = [...u.searchParams].filter(([k]) => !["select", "order", "limit", "on_conflict"].includes(k));
  const hit = db[table].filter((r) => filters.every(([k, e]) => holds(r[k], e)));
  if (method === "GET") { const [col, dir] = (u.searchParams.get("order") ?? "").split("."); const out = col ? [...hit].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (dir === "desc" ? -1 : 1)) : hit; return answer(200, out.slice(0, Number(u.searchParams.get("limit") ?? 1e9))); }
  const rep = String(init.headers?.Prefer ?? "").includes("representation");
  if (method === "POST") {
    const key = u.searchParams.get("on_conflict");
    if (key) { const old = db[table].find((r) => r[key] === body[key]); if (old) { Object.assign(old, body); return answer(200, rep ? [old] : null); } }
    const fresh = { id: uuid(), created_at: new Date().toISOString(), ended_at: null, result: "", ...body }; db[table].push(fresh); return answer(201, rep ? [fresh] : null);
  }
  if (method === "PATCH") { for (const r of hit) Object.assign(r, body); return answer(200, rep ? hit : null); }
  return answer(405, {});
};

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const L = await jiti.import("./live-browser.ts");
const C = await jiti.import("./gm-tell-calc.ts");
const NOW = Date.UTC(2026, 11, 29, 6, 30);      // 29 Dec 2026, 12:00 in India
const fake = (over = {}) => ({ started: [], looked: 0, stopped: [], async start(ins, o) { this.started.push({ ins, o }); return { taskId: "t-1", sessionId: "s-1", liveUrl: "https://live.test/1" }; }, async look() { this.looked += 1; return { status: "running", result: "", steps: 4, liveUrl: "https://live.test/1" }; }, async stop(id) { this.stopped.push(id); return true; }, ...over });

/* ---------------- the adapter ---------------- */
test("the adapter: start sends the instructions with the key, reads the task id and the session's live view; look maps the status; stop patches", async () => {
  reset();
  const p = L.browserUseProvider("key-123");
  const got = await p.start("Do the job", { startUrl: "https://www.justdial.com/", maxSteps: 60 });
  assert.deepEqual(got, { taskId: "task-1", sessionId: "sess-1", liveUrl: "https://live.test/sess-1" });
  assert.deepEqual(prov.map((r) => [r.method, r.path]), [["POST", "/api/v2/tasks"], ["GET", "/api/v2/sessions/sess-1"]]);
  assert.equal(prov[0].key, "key-123");
  assert.deepEqual(prov[0].body, { task: "Do the job", maxSteps: 60, startUrl: "https://www.justdial.com/" });
  for (const [raw, status] of [["started", "running"], ["paused", "running"], ["finished", "done"], ["stopped", "stopped"], ["weird", "failed"]]) {
    answers.task = { status: raw, output: "All done.", steps: [{}, {}] };
    const seen = await p.look("task-1", "sess-1");
    assert.equal(seen.status, status, raw); assert.equal(seen.steps, 2); assert.equal(seen.result, "All done.");
  }
  prov = [];
  assert.equal(await p.stop("task-1"), true);
  assert.deepEqual(prov[0], { method: "PATCH", path: "/api/v2/tasks/task-1", body: { action: "stop" }, key: "key-123" });
  answers.create = { detail: "Unauthorized" };
  await assert.rejects(() => p.start("x", { startUrl: "", maxSteps: 1 }), /no task id|Unauthorized/);
});

/* ---------------- off, off, and the rules ---------------- */
test("no key = off everywhere: nothing is offered, nothing is started, nothing reaches the provider", async () => {
  reset(); delete process.env.BROWSER_USE_API_KEY;
  assert.equal(await L.canBrowse(OWNER), "no-key");
  const out = await L.startBrowserJob(OWNER, "List my shop on JustDial", "justdial.com");
  assert.deepEqual(out, { ok: false, why: "no-key" });
  assert.equal(prov.length, 0); assert.equal(db.ai_browser_tasks.length, 0);
  // Off, the AI is still told of the kind (so the owner hears how to switch it on), but never how to give a job.
  assert.match(C.routerSystem(false), /switched OFF for this shop/); assert.equal(C.routerSystem(false).includes(C.BROWSE_LINE), false);
});
test("the shop's switch off = off for that shop, with the key there", async () => {
  reset(); process.env.BROWSER_USE_API_KEY = "key-123";
  db.mgr_settings[0].live_browser = false;
  assert.equal(await L.canBrowse(OWNER), "off");
  const p = fake(), out = await L.startBrowserJob(OWNER, "List my shop on JustDial", "justdial.com", p, NOW);
  assert.deepEqual(out, { ok: false, why: "off" }); assert.equal(p.started.length, 0);
  // No settings row at all is off too; the switch makes one.
  db.mgr_settings = [];
  assert.equal(await L.canBrowse(OWNER), "off");
  assert.equal(await L.setBrowserSwitch(OWNER, true), true);
  assert.equal(await L.canBrowse(OWNER), "on");
});
test("every instruction ends with the safety suffix; a job that names a password, an OTP, a card or a bank page is refused before anything is sent", async () => {
  reset(); process.env.BROWSER_USE_API_KEY = "key-123";
  assert.ok(L.instructionsFor("Fill the form", "indiamart.com").endsWith(L.SAFETY_SUFFIX));
  assert.ok(L.instructionsFor("Fill the form", "").endsWith(L.SAFETY_SUFFIX));
  assert.match(L.SAFETY_SUFFIX, /never type.*password/i); assert.match(L.SAFETY_SUFFIX, /stop/i);
  const p = fake(), ok = await L.startBrowserJob(OWNER, "Update my shop's timings on JustDial to 10 am - 8 pm", "justdial.com", p, NOW);
  assert.equal(ok.ok, true);
  assert.ok(p.started[0].ins.endsWith(L.SAFETY_SUFFIX)); assert.ok(p.started[0].ins.startsWith("Update my shop's timings"));
  assert.equal(p.started[0].o.startUrl, "https://justdial.com/"); assert.equal(p.started[0].o.maxSteps, L.MAX_STEPS);
  assert.equal(ok.task.status, "running"); assert.equal(ok.task.live_url, "https://live.test/1"); assert.equal(db.ai_browser_tasks.length, 1);
  for (const job of ["Log in with password Ram@123 and update the listing", "enter the OTP 4521 and submit", "pay with card 4111 1111 1111 1111", "मेरा पासवर्ड shubh123 है, login करके listing बदलो", "transfer 5000 by net banking"]) {
    db.ai_browser_tasks = []; const q = fake();
    const out = await L.startBrowserJob(OWNER, job, "indiamart.com", q, NOW);
    assert.equal(out.ok, false, job); assert.ok(["secret", "bank"].includes(out.why), job); assert.equal(q.started.length, 0, job);
  }
  assert.equal(L.siteUrl("IndiaMART"), ""); assert.equal(L.siteUrl("https://seller.amazon.in/x?y=1"), "https://seller.amazon.in/x?y=1"); assert.equal(L.siteUrl("javascript:alert(1)"), "");
});
test("ten jobs a day, one at a time, and the provider's no is said plainly", async () => {
  reset(); process.env.BROWSER_USE_API_KEY = "key-123";
  const today = new Date(NOW).toISOString(), yesterday = new Date(NOW - 86_400_000).toISOString();
  for (let i = 0; i < L.TASKS_A_DAY; i += 1) db.ai_browser_tasks.push({ id: uuid(), owner_id: OWNER, task_id: `t${i}`, session_id: "", job: "x", site: "", live_url: "", status: "done", started_at: today, ended_at: today, result: "", steps: 3, cost_estimate: 5 });
  const p = fake();
  assert.deepEqual(await L.startBrowserJob(OWNER, "List my shop on JustDial", "justdial.com", p, NOW), { ok: false, why: "limit" }); assert.equal(p.started.length, 0);
  // Yesterday's do not count.
  for (const r of db.ai_browser_tasks) r.started_at = yesterday;
  assert.equal((await L.startBrowserJob(OWNER, "List my shop on JustDial", "justdial.com", p, NOW)).ok, true);
  // One runs: a second waits.
  assert.deepEqual(await L.startBrowserJob(OWNER, "Another job", "indiamart.com", p, NOW), { ok: false, why: "busy" });
  // The provider refuses: nothing is kept.
  db.ai_browser_tasks = db.ai_browser_tasks.filter((r) => r.status !== "running");
  const q = fake({ async start() { throw new Error("401"); } });
  assert.deepEqual(await L.startBrowserJob(OWNER, "List my shop on JustDial", "justdial.com", q, NOW), { ok: false, why: "provider" });
  assert.equal(db.ai_browser_tasks.filter((r) => r.status === "running").length, 0);
});
test("a job is stopped after 20 minutes; the red Stop ends it; a finished one keeps its result, its steps and a cost guess", async () => {
  reset(); process.env.BROWSER_USE_API_KEY = "key-123";
  const p = fake(), { task } = await L.startBrowserJob(OWNER, "List my shop on JustDial", "justdial.com", p, NOW);
  // Still running at 10 minutes: steps follow.
  let t = await L.lookBrowserTask(OWNER, task.id, p, NOW + 10 * 60_000);
  assert.equal(t.status, "running"); assert.equal(t.steps, 4); assert.equal(t.cost_estimate, L.estimateRupees(4));
  // At 21 minutes: stopped by us, the owner told why.
  t = await L.lookBrowserTask(OWNER, task.id, p, NOW + 21 * 60_000);
  assert.equal(t.status, "stopped"); assert.deepEqual(p.stopped, ["t-1"]); assert.match(t.result, /20 minutes/); assert.ok(t.ended_at);
  assert.equal(db.ai_browser_tasks[0].status, "stopped");
  // Another: the owner presses Stop.
  db.ai_browser_tasks = [];
  const q = fake(), b = await L.startBrowserJob(OWNER, "Fill the supplier's form", "", q, NOW);
  assert.equal(q.started[0].o.startUrl, "");
  const s = await L.stopBrowserTask(OWNER, b.task.id, q, NOW + 60_000);
  assert.equal(s.status, "stopped"); assert.deepEqual(q.stopped, ["t-1"]); assert.equal(s.result, "Stopped by you.");
  assert.equal((await L.stopBrowserTask(OWNER, b.task.id, q, NOW + 120_000)).ended_at, s.ended_at, "a second tap changes nothing");
  // Another: it finishes by itself.
  db.ai_browser_tasks = [];
  const r = fake({ async look() { return { status: "done", result: "Listing saved. Phone verification is still open.", steps: 12, liveUrl: "" }; } });
  const c = await L.startBrowserJob(OWNER, "List my shop on JustDial", "justdial.com", r, NOW);
  const d = await L.lookBrowserTask(OWNER, c.task.id, r, NOW + 5 * 60_000);
  assert.equal(d.status, "done"); assert.equal(d.steps, 12); assert.equal(d.cost_estimate, L.estimateRupees(12)); assert.match(d.result, /Listing saved/);
  assert.match(await L.browserProgress(OWNER, false, r, NOW + 6 * 60_000), /finished.*Listing saved/);
  assert.match(await L.browserProgress(OWNER, true, r, NOW + 6 * 60_000), /पूरा हुआ/);
  assert.equal(await L.browserProgress(OWNER, false, r, NOW + 60 * 60_000), "", "an old one is not repeated");
  assert.equal(L.estimateRupees(0), 5); assert.equal(L.estimateRupees(20), 30);
});
test("before migration 0156 nothing breaks: not ready, nothing started, an empty history, the switch cannot be saved", async () => {
  reset(); process.env.BROWSER_USE_API_KEY = "key-123"; missing = true;
  assert.deepEqual(await L.browserGate(OWNER), { key: true, shop: false, ready: false });
  assert.equal(await L.canBrowse(OWNER), "not-ready");
  const p = fake();
  assert.deepEqual(await L.startBrowserJob(OWNER, "List my shop on JustDial", "justdial.com", p, NOW), { ok: false, why: "not-ready" }); assert.equal(p.started.length, 0);
  assert.deepEqual(await L.browserTasks(OWNER), []); assert.equal(await L.todayCount(OWNER, NOW), 0);
  assert.equal(await L.browserProgress(OWNER, true, p, NOW), "");
  assert.equal(await L.lookBrowserTask(OWNER, uuid(), p, NOW), null);
});

/* ---------------- through the AI Manager's sentence reader ---------------- */
test("the reader: the browser is offered to the AI only while it is on; a browse answer starts the job and comes back with its window; every answer carries the running job's line", async () => {
  reset(); process.env.BROWSER_USE_API_KEY = "key-123";
  const S = await jiti.import("./gm-tell-server.ts");
  const systems = [];
  let routed = { kind: "browse", job: "List my shop on JustDial with the timings 10 am - 8 pm", site: "JustDial" };
  const can = { v: "on" }, p = fake();
  const hands = {
    api: async () => ({ ok: true, status: 200, data: {}, error: "" }), route: async (system) => { systems.push(system); return routed; }, siteOps: async () => null, answer: async () => "₹12,000", web: async () => ({ text: "", sources: [], searched: [], ok: false }),
    write: async () => null, googleName: async () => "", gform: async () => "", talk: async (_s, f) => f, team: async () => ({ people: [] }), shop: async () => ({ open: false, items: [], multi: false, gstOn: false, stateCode: "", combos: [] }),
    crm: async () => ({ names: {}, rules: {}, reviewAsk: false }), plan: async () => "growth", sitePlan: async () => "growth", bizMeta: async () => true, blog: async () => null, seoFacts: async () => null, seoWords: async () => null,
    browse: { can: async () => can.v, start: (job, site) => L.startBrowserJob(OWNER, job, site, p, NOW), progress: () => L.browserProgress(OWNER, false, p, NOW + 60_000) },
  };
  const ctx = S.ctxOf(OWNER, false, hands);
  // Off: the AI is told only that it is switched off, and a "browse" it returns is answered with the switch, nothing started.
  can.v = "off";
  let r = await S.tellSay(ctx, "JustDial par meri dukaan daalo");
  assert.equal(systems[0].includes(C.BROWSE_LINE), false); assert.match(systems[0], /switched OFF for this shop/); assert.equal(systems[0], C.routerSystem(false));
  assert.equal(r.kind, "text"); assert.match(r.text, /Live browser/); assert.equal(r.link.href, "/poster/manager/setup#browser"); assert.equal(p.started.length, 0); assert.equal(r.browser, undefined);
  can.v = "no-key";
  r = await S.tellSay(ctx, "JustDial par meri dukaan daalo");
  assert.match(r.text, /₹500/); assert.equal(p.started.length, 0);
  // On: offered, started, the window comes with the answer, and it says who types the password.
  can.v = "on";
  r = await S.tellSay(ctx, "JustDial par meri dukaan daalo");
  assert.ok(systems.at(-1).includes(C.BROWSE_LINE)); assert.equal(systems.at(-1), C.routerSystem(true));
  assert.equal(r.kind, "text"); assert.match(r.text, /Password, OTP and payment: you type them yourself/); assert.equal(r.browser.status, "running"); assert.equal(r.browser.live_url, "https://live.test/1"); assert.equal(r.browser.job, routed.job);
  assert.equal(p.started.length, 1); assert.ok(p.started[0].ins.endsWith(L.SAFETY_SUFFIX));
  // The next sentence, whatever it is: the job's line comes first.
  routed = { kind: "answer" };
  r = await S.tellSay(ctx, "is mahine kitni bikri hui?");
  assert.equal(r.kind, "text"); assert.match(r.text, /^🌐 The browser is still at work: “List my shop on JustDial/); assert.match(r.text, /₹12,000$/);
  routed = { kind: "ask", question: "Which one?" };
  r = await S.tellSay(ctx, "woh wala");
  assert.equal(r.kind, "ask"); assert.match(r.text, /^🌐 The browser/); assert.match(r.text, /Which one\?$/);
  // A second browser job while one runs: "busy", nothing started.
  routed = { kind: "browse", job: "Download the GST return", site: "gst.gov.in" };
  r = await S.tellSay(ctx, "GST return download karo");
  assert.match(r.text, /One job is running/); assert.equal(p.started.length, 1);
  // Said with a password: refused, nothing sent, the owner told to type it themself.
  await L.stopBrowserTask(OWNER, db.ai_browser_tasks[0].id, p, NOW);
  routed = { kind: "browse", job: "Login with password abc123 and change the listing", site: "indiamart.com" };
  r = await S.tellSay(ctx, "…");
  assert.match(r.text, /never take those/); assert.equal(p.started.length, 1);
  // The reader's own check of the AI's answer.
  assert.deepEqual(C.cleanRouted({ kind: "browse", job: "  Fill  the form ", site: "x.com" }), { kind: "browse", job: "Fill the form", site: "x.com" });
  assert.deepEqual(C.cleanRouted({ kind: "browse", job: "ab" }), { kind: "none" });
});
