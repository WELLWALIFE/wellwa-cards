// The AI Manager's live-window browser (owner, 29 Dec 2026: "AI Manager का live-window browser: बनाना है, अभी"). The AI does a job on
// ANOTHER website (IndiaMART, JustDial, Amazon Seller, a supplier's site, a government portal) through a cloud browser, and the owner
// watches it live in the popup (components/poster/manager-browser.tsx). Passwords, OTPs and payments the owner types in that window
// themself: the AI is never given one (secretIn), and every instruction sent out ends with SAFETY_SUFFIX, which tells the browser to
// stop and ask when a login or a payment appears.
// OFF until two things are on: the server's key (env BROWSER_USE_API_KEY, the owner's own account at the provider, about ₹500 a month)
// AND the shop's switch (mgr_settings.live_browser, migration 0156). Without the key the tool is not offered to the AI and the screen
// shows "switched on after the owner's browser account" with the price line instead of a button.
// The provider is Browser Use Cloud (API v2); its request shapes stand in BROWSER_USE, in one place, so a changed field name is
// corrected there and nowhere else. Tests (live-browser.test.mjs) use a stand-in for fetch: the real provider is never called there.
// Server only (reads and writes with the service key); the top half is pure.
import { svc as rest } from "@/lib/service";

/* ---------------- the rules ---------------- */
/** A job may run this long; then it is stopped and the owner is told. */
export const MAX_MINUTES = 20;
/** Jobs a shop may start in one India day. */
export const TASKS_A_DAY = 10;
/** The provider stops a task after this many steps (a long task is a costly one). */
export const MAX_STEPS = 60;
/** What the owner's provider account costs them, said on the screen while the key is not there. */
export const PRICE_LINE = { en: "about ₹500 a month", hi: "क़रीब ₹500 महीना" };
/** Every instruction sent to the provider ends with this. */
export const SAFETY_SUFFIX = "SAFETY RULES (always): Never type, paste or guess a password, a PIN, an OTP, a card number, a CVV, a bank account number or any payment detail. When a login, an OTP, a CAPTCHA or a payment page appears, STOP and wait: the owner is watching this window and will type it themself; carry on only after they have. Never buy, pay, transfer money or accept paid terms. Never delete anything. Do only the job above and nothing else; when it is done, say in one or two lines what you did and what is still open.";

/** The job itself names a secret: it is refused before anything is sent (the AI is never given one to type). */
const SECRET = /pass\s?word|passcode|पासवर्ड|\botp\b|ओटीपी|\b(?:m|upi\s*|atm\s*)?pin\b(?!\s*code)|पिन(?![\p{L}\p{M}]|\s*कोड)|\bcvv\b|card\s*(?:no|number)|कार्ड\s*(?:नंबर|नम्बर)|account\s*(?:no|number)|खाता\s*(?:नंबर|संख्या)/iu;
const LONG_DIGITS = /\d(?:[\s-]?\d){12,}/;      // 13 digits and more: a card or an account number, not a phone number
export const secretIn = (text: string) => SECRET.test(text) || LONG_DIGITS.test(text);
/** A bank's own pages are never given to the browser at all. */
const BANK = /net\s?banking|internet\s*banking|bank(?:ing)?\s*login|नेट\s?बैंकिंग|\bupi\s*app|phonepe|paytm\s*(?:wallet|login)|google\s*pay/i;
export const bankPage = (text: string) => BANK.test(text);
/** The instructions as they go out: the job, the site, and always the safety suffix at the very end. */
export function instructionsFor(job: string, site: string): string {
  const j = job.replace(/\s+/g, " ").trim().slice(0, 1500), s = site.replace(/\s+/g, " ").trim().slice(0, 200);
  return `${j}${s ? `\n\nWebsite: ${s}` : ""}\n\n${SAFETY_SUFFIX}`;
}
/** "indiamart.com" / "https://seller.amazon.in/x" → the page to start on; a bare name ("IndiaMART") → "" (the browser finds it). */
export function siteUrl(site: string): string {
  const s = site.trim().split(/\s+/)[0] ?? "";
  if (!/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(s)) return "";
  try { const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : ""; } catch { return ""; }
}
/** Rupees a task of this many steps may have cost: about ₹1.50 a step (the provider's step price with its model), ₹5 at the least.
 *  A guess until the first real bill is seen; the screen says so. */
export const estimateRupees = (steps: number) => Math.max(5, Math.round(Math.max(0, steps) * 1.5));
const HOUR = 3600_000;
/** The start of today in India, as ISO. */
export const istDayStart = (now = Date.now()) => new Date(`${new Date(now + 5.5 * HOUR).toISOString().slice(0, 10)}T00:00:00+05:30`).toISOString();

/* ---------------- the provider ---------------- */
export type BrowserStatus = "running" | "done" | "stopped" | "failed";
export type Started = { taskId: string; sessionId: string; liveUrl: string };
export type Looked = { status: BrowserStatus; result: string; steps: number; liveUrl: string };
/** What a cloud browser must offer: start a task from plain-word instructions with a live view, look how it stands, stop it. */
export interface LiveBrowserProvider {
  start(instructions: string, opts: { startUrl: string; maxSteps: number }): Promise<Started>;
  look(taskId: string, sessionId: string): Promise<Looked>;
  stop(taskId: string): Promise<boolean>;
}
/** Browser Use Cloud, API v2 (https://docs.browser-use.com). Every path, header and field name is here and only here.
 *   POST  {base}/tasks            { task, startUrl?, maxSteps? }       → { id, sessionId }
 *   GET   {base}/tasks/{id}       → { status: started|paused|finished|stopped, output, steps: [...], ... }
 *   GET   {base}/sessions/{id}    → { liveUrl, ... }                   (the live view belongs to the session)
 *   PATCH {base}/tasks/{id}       { action: "stop" }
 *  If the provider renames a field, change it below. */
export const BROWSER_USE = {
  base: "https://api.browser-use.com/api/v2",
  header: "X-Browser-Use-API-Key",
  create: { path: "/tasks", task: "task", startUrl: "startUrl", maxSteps: "maxSteps", id: "id", session: "sessionId" },
  task: { path: "/tasks/", status: "status", output: "output", steps: "steps", liveUrl: "liveUrl", running: ["created", "started", "paused"], done: ["finished"], stopped: ["stopped"] },
  session: { path: "/sessions/", liveUrl: "liveUrl" },
  stop: { path: "/tasks/", method: "PATCH", body: { action: "stop" } },
} as const;
type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
/** The adapter. `fetcher` is a stand-in in tests. */
export function browserUseProvider(apiKey: string, fetcher: typeof fetch = fetch): LiveBrowserProvider {
  const call = async (path: string, init: { method?: string; body?: unknown } = {}): Promise<{ ok: boolean; status: number; data: Json }> => {
    const r = await fetcher(`${BROWSER_USE.base}${path}`, { method: init.method ?? (init.body === undefined ? "GET" : "POST"), cache: "no-store", signal: AbortSignal.timeout(30_000),
      headers: { [BROWSER_USE.header]: apiKey, Accept: "application/json", ...(init.body === undefined ? {} : { "Content-Type": "application/json" }) }, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
    const text = await r.text();
    let data: Json = {};
    try { data = obj(JSON.parse(text)); } catch { data = {}; }
    return { ok: r.ok, status: r.status, data };
  };
  const statusOf = (raw: unknown): BrowserStatus => {
    const s = str(raw).toLowerCase();
    if ((BROWSER_USE.task.running as readonly string[]).includes(s)) return "running";
    if ((BROWSER_USE.task.done as readonly string[]).includes(s)) return "done";
    if ((BROWSER_USE.task.stopped as readonly string[]).includes(s)) return "stopped";
    return "failed";
  };
  return {
    async start(instructions, opts) {
      const c = BROWSER_USE.create;
      const r = await call(c.path, { body: { [c.task]: instructions, [c.maxSteps]: opts.maxSteps, ...(opts.startUrl ? { [c.startUrl]: opts.startUrl } : {}) } });
      const taskId = str(r.data[c.id]), sessionId = str(r.data[c.session]);
      if (!r.ok || !taskId) throw new Error(`browser-use start ${r.status}: ${str(r.data.detail || r.data.message) || "no task id"}`);
      let liveUrl = str(r.data[BROWSER_USE.task.liveUrl]);
      if (!liveUrl && sessionId) liveUrl = str((await call(`${BROWSER_USE.session.path}${encodeURIComponent(sessionId)}`).catch(() => ({ data: {} as Json }))).data[BROWSER_USE.session.liveUrl]);
      return { taskId, sessionId, liveUrl };
    },
    async look(taskId, sessionId) {
      const t = BROWSER_USE.task, r = await call(`${t.path}${encodeURIComponent(taskId)}`);
      if (!r.ok) throw new Error(`browser-use look ${r.status}`);
      const steps = Array.isArray(r.data[t.steps]) ? (r.data[t.steps] as unknown[]).length : Number(r.data[t.steps]) || 0;
      let liveUrl = str(r.data[t.liveUrl]);
      if (!liveUrl && sessionId) liveUrl = str((await call(`${BROWSER_USE.session.path}${encodeURIComponent(sessionId)}`).catch(() => ({ data: {} as Json }))).data[BROWSER_USE.session.liveUrl]);
      return { status: statusOf(r.data[t.status]), result: str(r.data[t.output]).slice(0, 2000), steps, liveUrl };
    },
    async stop(taskId) {
      const s = BROWSER_USE.stop, r = await call(`${s.path}${encodeURIComponent(taskId)}`, { method: s.method, body: s.body });
      return r.ok;
    },
  };
}
/** The key on this server; "" = the feature is off everywhere. */
export const browserKey = () => (process.env.BROWSER_USE_API_KEY ?? "").trim();
let made: { key: string; p: LiveBrowserProvider } | null = null;
const provider = (): LiveBrowserProvider | null => { const key = browserKey(); if (!key) return null; if (made?.key !== key) made = { key, p: browserUseProvider(key) }; return made.p; };

/* ---------------- the table and the switch ---------------- */
export type BrowserTask = { id: string; owner_id: string; task_id: string; session_id: string; job: string; site: string; live_url: string; status: BrowserStatus; started_at: string; ended_at: string | null; result: string; steps: number; cost_estimate: number };
const COLS = "id,owner_id,task_id,session_id,job,site,live_url,status,started_at,ended_at,result,steps,cost_estimate";
const list = <T,>(r: { data: T[] | null } | null | undefined): T[] => (r && Array.isArray(r.data) ? r.data : []);
/** PostgREST says the table or the column is not there yet (migration 0156 not run). */
export const notThere = (r: { ok: boolean; status: number; text: string } | null | undefined) => !r || (!r.ok && (r.status === 404 || /PGRST20[45]|42P01|42703|does not exist|Could not find/i.test(r.text)));
const back = { Prefer: "return=representation" }, quiet = { Prefer: "return=minimal" };
const clean = (r: BrowserTask): BrowserTask => ({ ...r, steps: Number(r.steps) || 0, cost_estimate: Number(r.cost_estimate) || 0 });

/** Where the feature stands for one shop. `ready` = migration 0156 has run. */
export type Gate = { key: boolean; shop: boolean; ready: boolean };
export async function browserGate(ownerId: string): Promise<Gate> {
  const [s, t] = await Promise.all([
    rest<{ live_browser: boolean | null }[]>(`mgr_settings?owner_id=eq.${ownerId}&select=live_browser&limit=1`).catch(() => null),
    rest<{ id: string }[]>(`ai_browser_tasks?owner_id=eq.${ownerId}&select=id&limit=1`).catch(() => null),
  ]);
  const ready = !!s?.ok && !!t?.ok;
  return { key: !!browserKey(), shop: ready && list(s)[0]?.live_browser === true, ready };
}
export type Can = "on" | "no-key" | "off" | "not-ready";
/** Both must be on: the server's key and the shop's switch. */
export const canOf = (g: Gate): Can => (!g.key ? "no-key" : !g.ready ? "not-ready" : !g.shop ? "off" : "on");
export const canBrowse = async (ownerId: string): Promise<Can> => canOf(await browserGate(ownerId));
/** The shop's switch. false = the column is not there yet (migration 0156). */
export async function setBrowserSwitch(ownerId: string, on: boolean): Promise<boolean> {
  const r = await rest(`mgr_settings?on_conflict=owner_id`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: ownerId, live_browser: on, updated_at: new Date().toISOString() }) }).catch(() => null);
  return !!r?.ok;
}
/** What the browser did, newest first. [] also before the migration. */
export async function browserTasks(ownerId: string, limit = 20): Promise<BrowserTask[]> {
  return list(await rest<BrowserTask[]>(`ai_browser_tasks?owner_id=eq.${ownerId}&select=${COLS}&order=started_at.desc&limit=${limit}`).catch(() => null)).map(clean);
}
const taskRow = async (ownerId: string, id: string) => list(await rest<BrowserTask[]>(`ai_browser_tasks?id=eq.${id}&owner_id=eq.${ownerId}&select=${COLS}&limit=1`).catch(() => null)).map(clean)[0] ?? null;
/** Jobs started today (India). */
export async function todayCount(ownerId: string, now = Date.now()): Promise<number> {
  return list(await rest<{ id: string }[]>(`ai_browser_tasks?owner_id=eq.${ownerId}&started_at=gte.${encodeURIComponent(istDayStart(now))}&select=id&limit=${TASKS_A_DAY + 1}`).catch(() => null)).length;
}

/* ---------------- start, look, stop ---------------- */
export type Why = Can | "secret" | "bank" | "limit" | "busy" | "provider" | "empty";
export type StartOut = { ok: true; task: BrowserTask } | { ok: false; why: Exclude<Why, "on"> };
/** A job for the browser: checked (the switches, no secret, no bank, the day's limit, one at a time), started at the provider with the
 *  safety suffix, and kept in the table. Nothing is started while any check fails. */
export async function startBrowserJob(ownerId: string, job: string, site: string, p: LiveBrowserProvider | null = provider(), now = Date.now()): Promise<StartOut> {
  const gate = await browserGate(ownerId), can = canOf(gate);
  if (can !== "on") return { ok: false, why: can };
  if (!p) return { ok: false, why: "no-key" };
  const j = job.replace(/\s+/g, " ").trim(), s = site.replace(/\s+/g, " ").trim();
  if (j.length < 3) return { ok: false, why: "empty" };
  if (secretIn(`${j} ${s}`)) return { ok: false, why: "secret" };
  if (bankPage(`${j} ${s}`)) return { ok: false, why: "bank" };
  const open = (await browserTasks(ownerId, 5)).find((t) => t.status === "running");
  if (open) { const fresh = await lookBrowserTask(ownerId, open.id, p, now); if (fresh?.status === "running") return { ok: false, why: "busy" }; }
  if ((await todayCount(ownerId, now)) >= TASKS_A_DAY) return { ok: false, why: "limit" };
  let got: Started;
  try { got = await p.start(instructionsFor(j, s), { startUrl: siteUrl(s), maxSteps: MAX_STEPS }); } catch { return { ok: false, why: "provider" }; }
  const row = { owner_id: ownerId, task_id: got.taskId, session_id: got.sessionId, job: j.slice(0, 2000), site: s.slice(0, 300), live_url: got.liveUrl.slice(0, 1000), status: "running", started_at: new Date(now).toISOString(), steps: 0, cost_estimate: estimateRupees(0) };
  const r = await rest<BrowserTask[]>(`ai_browser_tasks?select=${COLS}`, { method: "POST", headers: back, body: JSON.stringify(row) }).catch(() => null);
  const kept = list(r).map(clean)[0];
  if (!kept) { await p.stop(got.taskId).catch(() => false); return { ok: false, why: "not-ready" }; }      // not kept = not watched: it must not run on
  return { ok: true, task: kept };
}
/** How the task stands now: the provider is asked while it runs, the row follows; past MAX_MINUTES it is stopped. null = no such task. */
export async function lookBrowserTask(ownerId: string, id: string, p: LiveBrowserProvider | null = provider(), now = Date.now()): Promise<BrowserTask | null> {
  const row = await taskRow(ownerId, id);
  if (!row || row.status !== "running") return row;
  if (!p) return row;
  const late = now - Date.parse(row.started_at) > MAX_MINUTES * 60_000;
  let seen: Looked | null = null;
  try { seen = await p.look(row.task_id, row.session_id); } catch { seen = null; }
  if (seen?.status === "running" && late) { await p.stop(row.task_id).catch(() => false); seen = { ...seen, status: "stopped", result: seen.result || `Stopped: the ${MAX_MINUTES} minutes a job may take are over.` }; }
  if (!seen) return late ? finish(row, { status: "failed", result: "No answer came from the browser for too long." }, now) : row;
  const steps = Math.max(row.steps, seen.steps), patch: Partial<BrowserTask> = { steps, cost_estimate: estimateRupees(steps), ...(seen.liveUrl && seen.liveUrl !== row.live_url ? { live_url: seen.liveUrl.slice(0, 1000) } : {}) };
  if (seen.status !== "running") return finish(row, { ...patch, status: seen.status, result: seen.result.slice(0, 2000) }, now);
  if (steps !== row.steps || patch.live_url) { await rest(`ai_browser_tasks?id=eq.${row.id}&owner_id=eq.${ownerId}`, { method: "PATCH", headers: quiet, body: JSON.stringify(patch) }).catch(() => null); return { ...row, ...patch }; }
  return row;
}
async function finish(row: BrowserTask, patch: Partial<BrowserTask>, now: number): Promise<BrowserTask> {
  const p = { ...patch, ended_at: new Date(now).toISOString() };
  await rest(`ai_browser_tasks?id=eq.${row.id}&owner_id=eq.${row.owner_id}`, { method: "PATCH", headers: quiet, body: JSON.stringify(p) }).catch(() => null);
  return { ...row, ...p };
}
/** The red Stop button. */
export async function stopBrowserTask(ownerId: string, id: string, p: LiveBrowserProvider | null = provider(), now = Date.now()): Promise<BrowserTask | null> {
  const row = await taskRow(ownerId, id);
  if (!row) return null;
  if (row.status !== "running") return row;
  if (p) await p.stop(row.task_id).catch(() => false);
  return finish(row, { status: "stopped", result: row.result || "Stopped by you." }, now);
}
/** One line on what the browser is doing, for the start of the AI Manager's next answer: the task that runs now (looked at again), or the
 *  one that ended in the last quarter hour. "" = nothing to say. */
export async function browserProgress(ownerId: string, hi: boolean, p: LiveBrowserProvider | null = provider(), now = Date.now()): Promise<string> {
  const last = (await browserTasks(ownerId, 1))[0];
  if (!last) return "";
  const t = last.status === "running" ? (await lookBrowserTask(ownerId, last.id, p, now)) ?? last : last;
  const what = t.job.length > 60 ? `${t.job.slice(0, 57)}…` : t.job;
  if (t.status === "running") return hi ? `🌐 Browser पर काम चल रहा है: “${what}” (${t.steps} कदम हो गए)। ऊपर की window में देखें; रोकना हो तो लाल Stop दबाएँ।` : `🌐 The browser is still at work: “${what}” (${t.steps} steps so far). Watch it in the window above; the red Stop ends it.`;
  if (t.ended_at && now - Date.parse(t.ended_at) < 15 * 60_000) {
    const end = t.status === "done" ? (hi ? "पूरा हुआ" : "finished") : t.status === "stopped" ? (hi ? "रोका गया" : "was stopped") : hi ? "पूरा नहीं हो पाया" : "could not be finished";
    return `🌐 ${hi ? `Browser का काम ${end}` : `The browser job ${end}`}: “${what}”${t.result ? ` — ${t.result.slice(0, 300)}` : ""}`;
  }
  return "";
}
