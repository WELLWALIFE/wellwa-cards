// The last good answer to a question about a customer's public page (server only; its own folder outside the app).
//
// A website or card is drawn from the database at every visit. While the database gives NO answer (an outage, or the month's limit of its
// plan is full and it refuses everybody) the visitor was told "This card is not available" with a 404, and a customer's own domain opened
// Shubhora's home page (found on 28 Dec 2026, before it happened). Now the page is shown as it was last read.
//   · What is kept is used only while there is no answer. "There is none" (deleted, switched off) IS an answer: what was kept is thrown away.
//   · One small file per question, written when the answer changed (and twice a day), so it outlives a restart and a deploy.
//   · After 30 days without a good answer it is neither used nor kept: the same 30 days as the nightly copies (docs/BACKUP.md).
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
// "turbopackIgnore" below: this folder lies outside the app. Without it the build looks through the whole project for files these lines might open.

export type Answer<T> = { /** The database answered (a "no such row" is an answer too). */ ok: boolean; value: T | null };
export type Good<T> = { value: T | null; /** live = the answer of now · kept = the last good one · unknown = no answer, and nothing kept */ from: "live" | "kept" | "unknown" };

const DAY = 864e5, KEEP = 30 * DAY, AGAIN = DAY / 2, MANY = 5000;
/** Only the running server keeps copies: not a build, not a developer's own server (tests name a folder of their own). */
const on = () => !!process.env.LAST_GOOD_DIR || (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build");
const folder = () => process.env.LAST_GOOD_DIR || path.join(/* turbopackIgnore: true */ os.homedir(), ".shubhora-last-good");
const fileOf = (key: string) => path.join(/* turbopackIgnore: true */ folder(), `${createHash("sha256").update(key).digest("hex").slice(0, 40)}.json`);
const sum = (v: unknown) => createHash("sha1").update(JSON.stringify(v) ?? "").digest("base64");

/** While the database is known to be silent nobody waits long for it: 15 seconds from the last question it did not answer. */
let silentUntil = 0;
export const patience = (ms: number) => (Date.now() < silentUntil ? Math.min(ms, 1500) : ms);

/** `p`, or `otherwise` when it fails or takes too long: for the small look-ups of a page, which is then drawn without them. */
export async function soon<T>(p: Promise<T>, otherwise: T, ms = 6000): Promise<T> {
  let bell: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((done) => { bell = setTimeout(() => done(otherwise), patience(ms)); });
  try { return await Promise.race([p.catch(() => otherwise), late]); } finally { clearTimeout(bell); }
}

/** What this process last wrote for a question ("" = nothing is kept), so an unchanged answer costs no disk. */
const wrote = new Map<string, { sum: string; at: number }>();
let turn = 0, sweptAt = 0;

function noteWrote(key: string, s: string, at: number) {
  wrote.delete(key); wrote.set(key, { sum: s, at });
  if (wrote.size > MANY) wrote.delete(wrote.keys().next().value as string);
}

/** Kept copies nobody has asked for in 30 days, and halves of a write that was cut off, go. Once a day at most. */
async function sweep(now: number) {
  if (now - sweptAt < DAY) return;
  sweptAt = now;
  for (const name of await fs.readdir(/* turbopackIgnore: true */ folder()).catch(() => [] as string[])) {
    const f = path.join(/* turbopackIgnore: true */ folder(), name), st = await fs.stat(/* turbopackIgnore: true */ f).catch(() => null);
    if (st && now - st.mtimeMs > (name.endsWith(".tmp") ? DAY / 24 : KEEP)) await fs.rm(f, { force: true }).catch(() => undefined);
  }
}

async function keep(key: string, value: unknown, same: unknown, now: number): Promise<void> {
  if (!on()) return;
  const had = wrote.get(key), s = value === null ? "" : sum(same);
  if (had?.sum === s && (s === "" || now - had.at < AGAIN)) return;
  noteWrote(key, s, now);
  const f = fileOf(key);
  try {
    if (value === null) { await fs.rm(f, { force: true }); return; }
    await fs.mkdir(folder(), { recursive: true, mode: 0o700 });
    const part = `${f}.${process.pid}.${turn += 1}.tmp`;
    await fs.writeFile(part, JSON.stringify({ key, value }), { mode: 0o600 });
    await fs.rename(part, f);
    await sweep(now);
  } catch { wrote.delete(key); /* a full disk never costs the page; tried again at the next visit */ }
}

/** One write after the other, so that the last answer is the one that stays. The page does not wait for them. */
let line: Promise<void> = Promise.resolve();
/** For tests: everything answered so far is on the disk. */
export const stored = () => line;

async function kept<T>(key: string, now: number): Promise<T | null> {
  if (!on()) return null;
  try {
    const f = fileOf(key);
    if (now - (await fs.stat(/* turbopackIgnore: true */ f)).mtimeMs > KEEP) return null;
    const row = JSON.parse(await fs.readFile(/* turbopackIgnore: true */ f, "utf8")) as { key: string; value: T };
    return row.key === key ? row.value : null;
  } catch { return null; }
}

/**
 * Asks, and remembers a good answer. No answer within `wait` ms, or a refusal: the last good one; with nothing kept, the answer itself
 * however late it comes. `same` says what counts as a change (a view counter does not).
 */
export async function lastGood<T>(key: string, ask: () => PromiseLike<Answer<T>>, { wait = patience(8000), same, now = Date.now }: { wait?: number; same?: (v: T) => unknown; now?: () => number } = {}): Promise<Good<T>> {
  const answer: Promise<Answer<T>> = (async () => ask())().then((r) => {
    if (r.ok) { const v = r.value ?? null, at = now(); line = line.then(() => keep(key, v, v === null || !same ? v : same(v), at)); }
    return r;
  }).catch(() => ({ ok: false, value: null }));
  let bell: ReturnType<typeof setTimeout> | undefined;
  const first = await Promise.race([answer, new Promise<null>((done) => { bell = setTimeout(() => done(null), wait); })]);
  clearTimeout(bell);
  silentUntil = first?.ok ? 0 : Date.now() + 15_000;
  if (first?.ok) return { value: first.value ?? null, from: "live" };
  const old = await kept<T>(key, now());
  if (old !== null) return { value: old, from: "kept" };
  const late = first ?? (await answer);
  return late.ok ? { value: late.value ?? null, from: "live" } : { value: null, from: "unknown" };
}

/** An account was deleted: its pages are not kept either. */
export async function forgetGood(keys: string[]): Promise<void> {
  for (const k of keys) { wrote.delete(k); await fs.rm(fileOf(k), { force: true }).catch(() => undefined); }
}
