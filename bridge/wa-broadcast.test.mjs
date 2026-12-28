// Run: node --test bridge/wa-broadcast.test.mjs
// One run of the broadcast sender (wa-broadcast.mjs, started every minute) with a stand-in database and the clock held at a minute: what
// it asks when nothing is to be sent, and that a campaign whose time has come is still taken up. No WhatsApp, no .env.local.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
let dir, port, asked = [], campaigns = [];
const base = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const u = new URL(req.url, "http://db"), what = u.pathname.replace("/rest/v1/", ""), body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : null;
  asked.push(`${req.method} ${what}${body?.p_what ? `:${body.p_what}` : body?.status ? `:${body.status}` : ""}`);
  const q = u.searchParams, say = (b) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
  if (what !== "wa_broadcasts") return say([]);
  const open = (c) => c.status === "sending" || (c.status === "scheduled" && c.scheduled_at <= new Date(q.get("or")?.match(/lte\.([^)]+)/)?.[1] ?? q.get("scheduled_at")?.slice(4) ?? 0).toISOString());
  if (req.method === "PATCH") { if (q.get("status") === "eq.scheduled") for (const c of campaigns) if (c.status === "scheduled" && open(c)) c.status = "sending"; if (q.get("id")) for (const c of campaigns) if (`eq.${c.id}` === q.get("id")) Object.assign(c, body); return say([]); }
  say(campaigns.filter((c) => (q.get("or") ? open(c) : `eq.${c.status}` === q.get("status"))));
});
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-bc-")); fs.mkdirSync(path.join(dir, "bridge"));
  for (const f of ["wa-broadcast.mjs", "job-runs.mjs", "answer-mode.mjs"]) fs.copyFileSync(path.join(HERE, f), path.join(dir, "bridge", f));
  fs.writeFileSync(path.join(dir, "clock.mjs"), `const Real = Date, start = Real.now(), at = Real.parse(process.env.AT); globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Date.now()); } static now() { return at + Real.now() - start; } };`);
  await new Promise((r) => base.listen(0, "127.0.0.1", r)); port = base.address().port;
});
after(() => { base.close(); fs.rmSync(dir, { recursive: true, force: true }); });
/** One run at that minute: what it asked, sorted. */
async function at(hm) {
  asked = [];
  const code = await new Promise((r) => spawn(process.execPath, ["--import", path.join(dir, "clock.mjs"), path.join(dir, "bridge", "wa-broadcast.mjs")], { cwd: dir, stdio: "ignore",
    env: { PATH: process.env.PATH, HOME: dir, AT: `2026-12-28T${hm}:00.000Z`, NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${port}`, SUPABASE_SERVICE_ROLE_KEY: "x" } }).on("exit", r));
  assert.equal(code, 0);
  return [...asked].sort();
}

test("nothing to send: one question; every fourth minute its line in the book; every tenth the whole pass", async () => {
  assert.deepEqual(await at("05:01"), ["GET wa_broadcasts"]);
  assert.deepEqual(await at("05:04"), ["GET wa_broadcasts", "POST rpc/job_run_mark:ok", "POST rpc/job_run_mark:try"]);
  assert.deepEqual(await at("05:10"), ["GET wa_broadcasts", "GET wa_broadcasts", "PATCH wa_broadcast_items:failed", "PATCH wa_broadcasts:sending"]);
});

test("a campaign waits for its minute, is taken up then, and one that is being sent is seen at every run", async () => {
  campaigns = [{ id: "b1", owner_id: "o", status: "scheduled", scheduled_at: "2026-12-28T05:30:00.000Z" }];
  assert.deepEqual(await at("05:29"), ["GET wa_broadcasts"]);
  assert.equal(campaigns[0].status, "scheduled");
  const run = await at("05:31");
  assert.ok(run.includes("GET wa_cloud_accounts"), run.join(" "));
  assert.equal(campaigns[0].status, "failed");                 // the stand-in owner has no WhatsApp API number: the campaign says so
  campaigns = [{ id: "b2", owner_id: "o", status: "sending" }];
  assert.ok((await at("05:33")).includes("GET wa_cloud_accounts"));
});
