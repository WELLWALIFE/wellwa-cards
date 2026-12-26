// 1st of every month 08:30 IST: WhatsApp the last-30-day marketing report to
// every user who has WhatsApp connected (their own number = profile.phone).
//
// Once a month, whatever starts it (26 Dec 2026). PM2 starts EVERY cron job once when PM2 itself restarts (see post-slot.mjs), and
// this job had no "already sent" mark: each restart on the 1st sent the report again, and a restart on any other day sent it too.
// - It runs only on its day: the 1st in India, from 08:25 to 21:00. Any other start does nothing. `--now` (by hand) runs anyway.
// - One mark per account per month, written BEFORE the send in notification_log (type monthly_report, ref YYYY-MM; its unique
//   index lets only one run write it). A send that certainly did not go (not connected, no worker) takes its mark away again, so a
//   later run on the same day can try once more. A send without an answer in time keeps its mark: it may have gone, and is never
//   sent twice. When the mark cannot be written, nothing is sent.
import fs from "node:fs"; import path from "node:path";
import { jobRuns } from "./job-runs.mjs";
const APP = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const env = { ...process.env }; try { for (const l of fs.readFileSync(path.join(APP, ".env.local"), "utf8").split("\n")) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !(m[1] in process.env)) env[m[1]] = m[2].replace(/^"|"$/g, ""); } } catch {}
const SUPA = env.NEXT_PUBLIC_SUPABASE_URL, KEY = env.SUPABASE_SERVICE_ROLE_KEY, SITE = (env.NEXT_PUBLIC_SITE_URL || "https://shubhora.com").replace(/\/$/, "");
const MANAGER = (env.WA_BRIDGE_URL || "http://127.0.0.1:8787").replace(/\/$/, "");
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const rest = async (q) => { const r = await fetch(`${SUPA}/rest/v1/${q}`, { headers: H }); try { return await r.json(); } catch { return null; } };
const { jobTried, jobOk, jobFailed } = jobRuns(env);

/** The day and time in India (UTC+5:30), whatever the server's clock zone is. */
function india(now = new Date()) { const t = new Date(now.getTime() + 330 * 60_000); return { month: t.toISOString().slice(0, 7), day: t.getUTCDate(), minutes: t.getUTCHours() * 60 + t.getUTCMinutes() }; }
/** Is this the report's own time? The 1st, 08:25–21:00 India. */
function itsTime(now = new Date()) { const t = india(now); return t.day === 1 && t.minutes >= 8 * 60 + 25 && t.minutes < 21 * 60; }

const markQ = (userId, month) => `notification_log?user_id=eq.${userId}&type=eq.monthly_report&channel=eq.whatsapp&ref=eq.${month}`;
/** Take this account's report of the month: "mine", "done" (sent, or being sent, by an earlier run) or "error" (cannot be written). */
async function mark(userId, month) {
  const r = await fetch(`${SUPA}/rest/v1/notification_log`, { method: "POST", headers: { ...H, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ user_id: userId, type: "monthly_report", channel: "whatsapp", ref: month, ok: true }) }).catch(() => null);
  return r?.status === 201 ? "mine" : r?.status === 409 ? "done" : "error";
}
const unmark = (userId, month) => fetch(`${SUPA}/rest/v1/${markQ(userId, month)}`, { method: "DELETE", headers: H }).catch(() => null);

async function main() {
  const month = india().month;
  const profiles = await rest(`poster_profiles?is_default=eq.true&phone=neq.&select=user_id,phone,name,lang`);
  if (!Array.isArray(profiles)) throw new Error(`query failed ${JSON.stringify(profiles).slice(0, 200)}`);
  let sent = 0, unsure = 0, already = 0;
  for (const p of profiles) {
    try {
      const pl = (await rest(`profiles?id=eq.${p.user_id}&select=plan_expires_at,plan`))?.[0];
      if (!pl?.plan_expires_at || new Date(pl.plan_expires_at) < new Date()) continue; // bridge only runs for active plans
      const to = String(p.phone).replace(/\D/g, "").slice(-10);
      if (to.length !== 10) continue;
      // reuse the app's report endpoint via an internal service call
      const r = await fetch(`${SITE}/api/poster/report-internal?user=${p.user_id}`, { headers: { "x-internal-key": env.INTERNAL_KEY || KEY } }).then((x) => x.json()).catch(() => null);
      if (!r?.text) continue;
      const m = await mark(p.user_id, month);
      if (m === "done") { already++; continue; }
      if (m === "error") { console.log("mark not written — report not sent", p.user_id); continue; }
      let end = "no";   // "sent" | "unsure" (may have gone: the mark stays) | "no" (certainly not sent: the mark goes)
      try {
        const s = await fetch(`${MANAGER}/send`, { method: "POST", headers: { "content-type": "application/json", "x-neuraledge-user": p.user_id, "x-neuraledge-plan-expires": pl.plan_expires_at }, body: JSON.stringify({ to: "91" + to, text: r.text }), signal: AbortSignal.timeout(30000) });
        const body = await s.json().catch(() => ({}));
        end = s.status === 202 || (s.ok && body.pending) ? "unsure" : s.ok ? "sent" : "no";
        if (end === "no") console.log("send failed", p.user_id, s.status);
      } catch (e) {
        end = e?.cause?.code === "ECONNREFUSED" ? "no" : "unsure";
        console.log(end === "no" ? "send failed" : "send unsure (not sent again)", p.user_id, e.message);
      }
      if (end === "sent") sent++; else if (end === "unsure") unsure++; else await unmark(p.user_id, month);
    } catch (e) { console.log("report failed", p.user_id, e.message); }
  }
  console.log(`[report] ${month}: sent ${sent}/${profiles.length}${unsure ? `, ${unsure} without an answer (not sent again)` : ""}${already ? `, ${already} had it already` : ""}`);
}

async function run() {
  if (!process.argv.includes("--now") && !itsTime()) { console.log("[report] not the 1st, 08:25–21:00 India: nothing sent"); return; }
  await jobTried("monthly-report");
  try { await main(); await jobOk("monthly-report"); }
  catch (e) { await jobFailed("monthly-report", e); throw e; }
}
run().then(() => process.exit(0)).catch((e) => { console.error("[report]", e?.message ?? e); process.exit(1); });
