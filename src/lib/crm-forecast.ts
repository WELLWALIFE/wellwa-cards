// Small sums for the CRM (owner, 24 Dec 2026 — the comparison with Odoo CRM). No server code here: the screens and routes use it.

/** How likely a customer at each open stage is to buy, in percent. One fixed table — a small shop has too few deals to learn
 *  its own. New and contacted are left out: nothing is known about them yet. */
export const STAGE_CHANCE: Record<string, number> = { interested: 30, follow_up: 40, visit_fixed: 60, visit_done: 75 };
/** The pipeline weighed by stage: each deal's value (else its budget) × the chance of its stage. Paise. */
export function likelyPaise(rows: { status?: string | null; value_paise?: number | null; budget_paise?: number | null }[]): number {
  return Math.round(rows.reduce((n, l) => n + ((Number(l.value_paise) || Number(l.budget_paise) || 0) * (STAGE_CHANCE[String(l.status ?? "")] ?? 0)) / 100, 0));
}
/** The ad or campaign a lead came from (utm_campaign of the form), as one tag "ad:<name>" — "" when there is none. */
export function campaignTag(v: unknown): string {
  const t = String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 21);
  return t ? `ad:${t}` : "";
}
/** A month ("YYYY-MM") as a grid that starts on Monday: null for the empty boxes before the 1st, then each day "YYYY-MM-DD". */
export function monthGrid(month: string): (string | null)[] {
  const [y, m] = month.split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) return [];
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();   // 0 = Sunday
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [...Array<null>((first + 6) % 7).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
}
/** How many things fall on each India day. */
export function countByDay(times: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of times) { const ms = Date.parse(t); if (Number.isNaN(ms)) continue; const d = new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10); out[d] = (out[d] ?? 0) + 1; }
  return out;
}

/** The customer's answer to a quotation, given on its link. It is one line of the customer's timeline (lead_events, kind
 *  "quote") — no new column; the shop still presses Accepted itself, which makes the sale. Newest line first in `texts`. */
export const quoteAnswerText = (number: string, ok: boolean) => (ok ? `📄 ${number} — ✅ the customer accepted it on the link` : `📄 ${number} — ❌ the customer said no on the link`);
export function quoteAnswerOf(texts: string[], number: string): "yes" | "no" | "" {
  for (const t of texts) { if (t === quoteAnswerText(number, true)) return "yes"; if (t === quoteAnswerText(number, false)) return "no"; }
  return "";
}
/** May the customer still answer? Not after the shop closed it, and not after its last day (India days). */
export const quoteOpen = (q: { status: string; valid_till: string | null }, today: string) => (q.status === "draft" || q.status === "sent") && (!q.valid_till || q.valid_till >= today);

/** The owner's own names for the eight stages (owner, 24 Dec 2026: "sab banao"). Only the NAME on the screen changes — the
 *  stage's key, and so every report, follow-up and automatic message, stays exactly as it was. */
export const STAGE_KEYS = ["new", "contacted", "interested", "follow_up", "visit_fixed", "visit_done", "converted", "lost"] as const;
export function cleanStageNames(v: unknown): Record<string, string> {
  const out: Record<string, string> = {}; const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  for (const k of STAGE_KEYS) { const t = String(x[k] ?? "").replace(/\s+/g, " ").trim().slice(0, 18); if (t) out[k] = t; }
  return out;
}
let stageNames: Record<string, string> = {};
export const setStageNames = (v: unknown) => { stageNames = cleanStageNames(v); };
/** The name to draw for a stage: the owner's own, else the app's. */
export const stageName = (key: string, fallback: string) => stageNames[key] || fallback;
