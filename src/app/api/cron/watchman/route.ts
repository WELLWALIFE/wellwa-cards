// The watchman — every 15 minutes from cron (deploy.sh writes /etc/cron.d/shubhora-watchman → scripts/watchman.sh):
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/watchman
// Until 26 Dec 2026 nobody noticed a job that had stopped. It looks for
//   (a) a scheduled job that has stopped: the book every job writes (job_runs, migration 0133; lib/job-runs.ts jobProblems);
//   (b) the server filling up: the disk above 85%, or free memory under 300 MB;
//   (c) the WhatsApp manager (bridge/manager.mjs, GET /manager-status) not answering, or saying that numbers wait for memory or
//       that slow sends failed in the last hour;
//   (d) the AI (Gemini) refusing us because the balance is empty or the key is not good any more (lib/ai-health.ts);
//   (e) the mail server refusing our login: "Forgot password", plan reminders and receipts would reach nobody (lib/mailer.ts mailCheck);
//   (f) the database not answering, or refusing everybody because the month's limit of its plan is full. Asked only when the book of
//       (a) could not be read; told by e-mail, the other ways need the database.
// The platform owners are told through /api/notify/owner (email + WhatsApp + phone, type "system_alert"), each problem once in
// 6 hours. Nothing is sent when all is well. Before migration 0133 has run, (a) is skipped and the rest still works.
import fs from "node:fs";
import os from "node:os";
import { NextResponse } from "next/server";
import { jobOk, jobProblems, jobRows, watched, type JobPlan, type JobProblem } from "@/lib/job-runs";
import { aiMark, aiProblem } from "@/lib/ai-health";
import { geminiComplete } from "@/lib/gemini";
import { mailCheck, type MailState } from "@/lib/mailer";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const DAY = 1440, WEEK = 7 * DAY, MONTH = 31 * DAY;
/** Every scheduled job: its period in minutes (and the longest one run may take, when over 20 minutes). Keep in step with the cron
 *  block of deploy.sh and with ecosystem.config.cjs. A job that is switched off still answers and counts as well. */
const JOBS: Record<string, JobPlan> = {
  // cron routes (src/app/api/cron)
  "ai-manager": { every: 15 }, "booking-reminders": { every: 15 }, "crm-followup": { every: 15 }, "lead-pull": { every: 15 }, "domains": { every: 10 },
  "reminders": { every: 1, needsOk: true },   // built separately: no alarm until it has answered well once
  "site-live": { every: 60 }, "site-preview": { every: 60 }, "indexnow": { every: 60 }, "ads-sync-hourly": { every: 60 }, "udhaar": { every: 60 },
  "ads-sync-daily": { every: DAY }, "crm-daily-morning": { every: DAY }, "crm-daily-evening": { every: DAY }, "crm-daily-speed": { every: 10 }, "card-renewals": { every: DAY },
  "advanced-expiry": { every: DAY }, "mobile-remind": { every: DAY, run: 60 }, "festival-wishes": { every: DAY, run: 120 }, "trial-reminders": { every: DAY },
  "daily-summary": { every: DAY }, "site-alerts": { every: DAY, run: 60 }, "google-rating": { every: DAY, run: 60 },
  "db-backup": { every: DAY, run: 90 },   // scripts/db-backup.mjs, the nightly copy (docs/BACKUP.md)
  "weekly-report": { every: WEEK, run: 60 }, "google-health": { every: WEEK, run: 60 }, "kit-monthly": { every: MONTH },
  // bridge jobs under pm2 (bridge/job-runs.mjs)
  "wa-broadcast": { every: 1 },
  "autopost-early": { every: DAY, run: 360 }, "autopost-morning": { every: DAY, run: 240 }, "autopost-afternoon": { every: DAY, run: 240 }, "autopost-evening": { every: DAY, run: 240 },
  "autopost-prerender": { every: DAY, run: 360 }, "monthly-report": { every: MONTH, run: 120 },
};
const DISK_MAX = 85, FREE_MIN_MB = 300, TOLD_MS = 6 * 3600_000, DB_AGAIN_MS = Number(process.env.WATCH_DB_AGAIN_MS ?? 5000);
const BRIDGE = process.env.WA_BRIDGE_URL ?? "http://127.0.0.1:8787";
// When the book cannot be written, the 6 hours are kept here (for as long as the app runs).
const toldHere = new Map<string, number>();

async function serverProblems(): Promise<JobProblem[]> {
  const out: JobProblem[] = [];
  try {
    const d = await fs.promises.statfs("/");
    const used = d.blocks ? Math.round((1 - Number(d.bavail) / Number(d.blocks)) * 100) : 0;
    if (used > DISK_MAX) out.push({ key: "disk", text: `The server's disk is ${used}% full (limit ${DISK_MAX}%). Old videos and logs need clearing.` });
  } catch { /* cannot be read here: not a problem to report */ }
  let free = Math.round(os.freemem() / 1048576);
  try { const m = fs.readFileSync("/proc/meminfo", "utf8").match(/MemAvailable:\s+(\d+)\s+kB/); if (m) free = Math.round(Number(m[1]) / 1024); } catch { /* not Linux */ }
  if (free < FREE_MIN_MB) out.push({ key: "memory", text: `The server has only ${free} MB of memory free (limit ${FREE_MIN_MB} MB).` });
  return out;
}

async function managerProblems(): Promise<JobProblem[]> {
  type Status = { ok?: boolean; activeWorkers?: number; waiting?: number; lateFailed1h?: number; lastLate?: { id: string; route: string; why: string }[] };
  let s: Status | null = null;
  try { const r = await fetch(`${BRIDGE}/manager-status`, { cache: "no-store", signal: AbortSignal.timeout(5000) }); s = r.ok ? ((await r.json()) as Status) : null; } catch { s = null; }
  if (!s?.ok) return [{ key: "wa-manager", text: "The WhatsApp manager does not answer (pm2: neuraledge-bridge). No WhatsApp number can send or reply until it is back." }];
  const out: JobProblem[] = [];
  if ((s.waiting ?? 0) > 0) out.push({ key: "wa-waiting", text: `${s.waiting} linked WhatsApp number(s) are not running: the server has no room for them (${s.activeWorkers ?? "?"} running). They start by themselves when memory is free.` });
  if ((s.lateFailed1h ?? 0) > 0) out.push({ key: "wa-late", text: `${s.lateFailed1h} WhatsApp message(s) in the last hour were slow and then failed. They were not sent again. Last: ${(s.lastLate ?? []).slice(-3).map((x) => `${x.id} ${x.route} (${x.why})`).join("; ")}`.slice(0, 600) });
  return out;
}

/** The AI: nothing is asked while some call of the last 14 minutes was answered; else one tiny question (a few tokens) shows how it is. */
async function aiProblems(): Promise<JobProblem[]> {
  const key = process.env.GEMINI_API_KEY;
  if (!key || Date.now() - aiMark().okAt < 14 * 60_000) return [];
  const from = Date.now();
  await Promise.race([
    geminiComplete({ apiKey: key, tag: "watchman", contents: [{ role: "user", parts: [{ text: "Answer with the one word OK." }] }] }).catch(() => null),
    new Promise((r) => setTimeout(r, 10_000)),
  ]);
  const m = aiMark(), p = m.badAt >= from && m.badAt > m.okAt ? aiProblem(m.status, m.why) : null;
  return p ? [p] : [];
}

/** Three questions in some 20 seconds, so that a hiccup rings nobody. */
async function databaseProblems(): Promise<JobProblem[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];
  let said = "no answer", full = false;
  for (let i = 0; i < 3; i += 1) {
    if (i) await new Promise((r) => setTimeout(r, DB_AGAIN_MS));
    try {
      const r = await fetch(`${url}/rest/v1/platform_settings?select=id&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (r.ok) return [];
      const why = ((await r.json().catch(() => null)) as { message?: string } | null)?.message;
      full = r.status === 402; said = `${r.status}${why ? `, "${String(why).slice(0, 160)}"` : ""}`;
    } catch { full = false; said = "no answer"; }
  }
  return [{ key: "database", text: `${full ? "The database refuses every request: a limit of its plan is full. Raise the plan at supabase.com → Organization → Billing" : "The database does not answer. See status.supabase.com and the project's page at supabase.com"} (it said: ${said}). Until then nobody can log in and nothing is saved; customers' websites are shown as they were last read.` }];
}

const mailProblems = (m: MailState): JobProblem[] => (m.state === "bad" ? [{ key: "mail", text: `E-mails are not going out: the mail server answered "${m.why ?? ""}". "Forgot password", plan reminders and receipts reach nobody until this is repaired.` }] : []);

export const GET = watched("watchman", async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const now = Date.now();
  const rows = await jobRows();
  const mail = await mailCheck();
  const problems = [...(rows ? jobProblems(rows, JOBS, now) : await databaseProblems()), ...mailProblems(mail), ...(await Promise.all([serverProblems(), managerProblems(), aiProblems()])).flat()];
  // Each problem once in 6 hours: the mark is a line "alert:<problem>" in the same book.
  const toldAt = (key: string) => Math.max(toldHere.get(key) ?? 0, Date.parse(rows?.find((r) => r.job === `alert:${key}`)?.last_ok ?? "") || 0);
  const fresh = problems.filter((p) => now - toldAt(p.key) > TOLD_MS);
  let told = false;
  if (fresh.length) {
    const subject = fresh.length === 1 ? `Watchman: ${fresh[0].text.slice(0, 80)}` : `Watchman: ${fresh.length} things need you`;
    const text = `${fresh.map((p) => `• ${p.text}`).join("\n")}\n\nThis is said once in 6 hours for each problem while it lasts.`;
    try {
      const r = await fetch(`${process.env.INTERNAL_APP_URL || new URL(request.url).origin}/api/notify/owner`, {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(40_000), headers: { "content-type": "application/json", "x-cron-key": process.env.CRON_KEY },
        body: JSON.stringify({ subject, text, key: `watchman:${fresh.map((p) => p.key).join(",")}`.slice(0, 120), path: "/admin" }),
      });
      told = r.ok;
    } catch { told = false; }
    if (told) for (const p of fresh) { toldHere.set(p.key, now); await jobOk(`alert:${p.key}`); }
    else console.error("[watchman] the owners could not be told:", fresh.map((p) => p.text).join(" | "));
  }
  return NextResponse.json({ ok: true, book: rows ? "read" : "not there (migration 0133) or not reachable", mail: mail.state, problems, told: told ? fresh.map((p) => p.key) : [] });
});
