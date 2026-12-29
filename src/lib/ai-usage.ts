// What each AI call cost, in the server log (owner's call, 3 Oct 2026: "asli hisaab dikhe, andaaza nahi").
// Gemini returns usageMetadata with every reply; this prints one line per call —
//   [ai] card-copy gemini-3.5-flash in=8123 out=3410 ≈₹1.42
// and, since 26 Dec 2026, keeps what each ACCOUNT spent today (addSpend / spentToday), so that the manager's thinking answers stop at a
// daily limit and the light model takes over (pickModel). The answer always comes.
import { SUPA_URL, serviceHeaders } from "./service";

/** Rupees for one US dollar. An estimate, rounded UP on purpose (a limit that stops a little early is the safe side). Change it here. */
export const USD_INR = 90;

// US dollars per million tokens, paid tier, "Standard", as read on Google's price page (ai.google.dev/gemini-api/docs/pricing, which now
// opens aistudio.google.com/docs/pricing) on 26 Dec 2026. Thinking tokens are billed as OUTPUT ("including thinking tokens").
//  - gemini-3.5-flash has no price section any more: Google's deprecations page says its endpoint "automatically routes API requests to
//    gemini-3.6-flash", so it is charged here at the 3.6 price (taken from that routing note, not from a price line of its own).
//  - 3.6 / 3.8 flash: $0.75 in / $3.75 out through 31 Dec 2026, $1.50 / $7.50 from 1 Jan 2027 (`from2027`).
//  - image models: `out` is the TEXT and thinking output; the pictures themselves are in IMAGE_USD below.
//  - gemini-2.5-flash-preview-tts: `out` is audio output. Google shuts it down on 30 Jan 2027.
type Rate = { in: number; out: number; from2027?: { in: number; out: number } };
const FLASH: Rate = { in: 0.75, out: 3.75, from2027: { in: 1.5, out: 7.5 } };
const USD: Record<string, Rate> = {
  "gemini-3.5-flash": FLASH,
  "gemini-3.6-flash": FLASH,
  "gemini-3.8-flash": FLASH,
  "gemini-3.5-flash-lite": { in: 0.3, out: 2.5 },
  "gemini-3.1-flash-image": { in: 0.5, out: 3 },
  "gemini-3.1-flash-lite-image": { in: 0.25, out: 1.5 },
  "gemini-2.5-flash-image": { in: 0.3, out: 2.5 },
  "gemini-2.5-flash-preview-tts": { in: 0.5, out: 10 },
};
const Y2027 = Date.UTC(2027, 0, 1);
/** Rupees per million tokens for a model on a date (null = a model this table does not know). */
export function rateOf(model: string, at: number = Date.now()): { in: number; out: number } | null {
  const r = USD[model];
  if (!r) return null;
  const now = r.from2027 && at >= Y2027 ? r.from2027 : r;
  return { in: now.in * USD_INR, out: now.out * USD_INR };
}
// US dollars per generated picture (26 Dec 2026, the same page): 3.1 flash image at 1K ($0.045 at 0.5K, $0.101 at 2K, $0.151 at 4K);
// 3.1 flash-lite image at 1K; 2.5 flash image up to 1024 px (shut down on 15 Mar 2027).
const IMAGE_USD: Record<string, number> = { "gemini-3.1-flash-image": 0.067, "gemini-3.1-flash-lite-image": 0.0336, "gemini-2.5-flash-image": 0.039 };
/** Approximate rupees per generated picture (image models bill per image, not per token). */
export const IMAGE_RUPEES: Record<string, number> = Object.fromEntries(Object.entries(IMAGE_USD).map(([m, usd]) => [m, Math.round(usd * USD_INR * 100) / 100]));

export type Usage = { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number; thoughtsTokenCount?: number;
  /** of promptTokenCount, the part Google served from its cache (implicit caching on Gemini 2.5+): billed at a quarter of the input price */ cachedContentTokenCount?: number };
/** Cached input tokens cost this share of the input price (Google's price page, 26 Dec 2026: "context caching price" = 0.25 × input for the flash models). */
export const CACHED_SHARE = 0.25;

/** What one call cost, in rupees (0 when the model is unknown). The thinking is charged as output. */
export function costRupees(model: string, usage: Usage | undefined | null, at: number = Date.now()): number {
  const inT = Number(usage?.promptTokenCount ?? 0), outT = Number(usage?.candidatesTokenCount ?? 0) + Number(usage?.thoughtsTokenCount ?? 0);
  const cached = Math.min(inT, Number(usage?.cachedContentTokenCount ?? 0));
  const r = rateOf(model, at);
  return r ? ((inT - cached) * r.in + cached * r.in * CACHED_SHARE + outT * r.out) / 1_000_000 : 0;
}

/** One log line for a call; returns the rupee estimate (0 when the model is unknown). */
export function logUsage(tag: string, model: string, usage: Usage | undefined | null): number {
  const inT = Number(usage?.promptTokenCount ?? 0), outT = Number(usage?.candidatesTokenCount ?? 0) + Number(usage?.thoughtsTokenCount ?? 0);
  const known = !!rateOf(model), rupees = costRupees(model, usage), cached = Number(usage?.cachedContentTokenCount ?? 0);
  console.log(`[ai] ${tag} ${model} in=${inT}${cached ? ` cached=${cached}` : ""} out=${outT}${known ? ` ≈₹${rupees.toFixed(2)}` : ""}`);
  return rupees;
}

/** One log line for pictures made. */
export function logImages(tag: string, model: string, count: number): number {
  const rupees = (IMAGE_RUPEES[model] ?? IMAGE_RUPEES["gemini-3.1-flash-image"]) * count;
  if (count) console.log(`[ai] ${tag} ${model} images=${count} ≈₹${rupees.toFixed(2)}`);
  return rupees;
}

/* ---------------- what one account spent today ---------------- */
// Counted in "micro": millionths of a rupee, whole numbers (₹1 = 1,000,000). Kept in the table ai_spend once migration 0136 has run
// (every server process then sees the same total); before that, and whenever the database does not answer, in this process's own map.
/** Thinking answers for one account stop here for the day: ₹3. */
export const AI_DAY_LIMIT = 3_000_000;
export const DEEP_MODEL = "gemini-3.5-flash";
export const LIGHT_MODEL = "gemini-3.5-flash-lite";
export type Think = "minimal" | "low" | "medium" | "high";

const MEM = new Map<string, number>();
const isId = (v: string) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(v);
/** The day in India. */
export const spendDay = (at: number = Date.now()) => new Date(at + 5.5 * 3600_000).toISOString().slice(0, 10);
// The table is missing (before migration 0136): do not ask again for ten minutes, then look once more (no restart needed after the migration).
let noTableUntil = 0;
const dbOpen = () => !!SUPA_URL && Date.now() >= noTableUntil;
const gone = (status: number) => { if (status === 404) noTableUntil = Date.now() + 10 * 60_000; };
function remember(key: string, total: number) {
  if (MEM.size > 5000) for (const k of MEM.keys()) if (!k.endsWith(key.slice(-10))) MEM.delete(k);      // yesterday's totals go
  MEM.set(key, total);
}

/** Adds the cost of one call to the account's day and returns the day's total so far. Never throws: a cost that could not be written
 *  must not cost the owner their answer. */
export async function addSpend(ownerId: string, micro: number): Promise<number> {
  const add = Math.max(0, Math.round(Number(micro) || 0)), day = spendDay(), key = `${ownerId}:${day}`;
  const local = (MEM.get(key) ?? 0) + add;
  remember(key, local);
  if (!add || !isId(ownerId) || !dbOpen()) return local;
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/rpc/ai_spend_add`, { method: "POST", headers: serviceHeaders(), body: JSON.stringify({ p_owner: ownerId, p_day: day, p_micro: add }), cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!r.ok) { gone(r.status); return local; }
    const total = Number(await r.json());
    if (Number.isFinite(total) && total >= 0) { remember(key, Math.max(total, 0)); return total; }
  } catch { /* the map holds it */ }
  return local;
}

/** What the account has spent today (micro). The database's total when it answers, else what this process counted. */
export async function spentToday(ownerId: string): Promise<number> {
  const day = spendDay(), key = `${ownerId}:${day}`, local = MEM.get(key) ?? 0;
  if (!isId(ownerId) || !dbOpen()) return local;
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/ai_spend?owner_id=eq.${ownerId}&day=eq.${day}&select=micro`, { headers: serviceHeaders(), cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!r.ok) { gone(r.status); return local; }
    const rows = (await r.json()) as { micro?: number | string }[];
    const total = Number(rows?.[0]?.micro ?? 0);
    return Number.isFinite(total) ? Math.max(total, local) : local;
  } catch { return local; }
}

/** Which model answers, and how hard it thinks. "deep" (the manager's answers, advice and talk): the strong model with medium thinking
 *  while today's spend is under the limit; over it, and for "light" work, the light model with a little thinking. */
export async function pickModel(ownerId: string, need: "deep" | "light"): Promise<{ model: string; think: Think }> {
  if (need === "deep" && (await spentToday(ownerId)) < AI_DAY_LIMIT) return { model: DEEP_MODEL, think: "medium" };
  return { model: LIGHT_MODEL, think: "low" };
}

/** For tests only: forget what this process counted. */
export function _resetSpend() { MEM.clear(); noTableUntil = 0; }
