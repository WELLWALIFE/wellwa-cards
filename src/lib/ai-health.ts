// Is the AI (Gemini) answering us at all? (27 Dec 2026.) On 25 Dec 2026 the prepaid balance was empty for hours and nobody was told: posters
// came out in the stand-in design and the bots were silent. Every text call through lib/gemini.ts leaves its mark here; the watchman
// (api/cron/watchman) reads it, asks once itself when nothing was heard lately, and tells the platform owners. No imports: tested alone.
type Mark = { okAt: number; badAt: number; status: number; why: string };
const G = globalThis as { __aiHealth?: Mark };
export const aiMark = (): Mark => (G.__aiHealth ??= { okAt: 0, badAt: 0, status: 0, why: "" });
export function aiWorked(now = Date.now()) { aiMark().okAt = now; }
export function aiFailed(status: number, why: string, now = Date.now()) { Object.assign(aiMark(), { badAt: now, status, why: String(why ?? "").slice(0, 200) }); }

/** What the owners must hear about a refusal: the balance, or the key. null = passing trouble (busy, a time limit, a wrong request), which is not said. */
export function aiProblem(status: number, why: string): { key: string; text: string } | null {
  const w = String(why ?? "");
  if (status === 402 || /prepay|deplet|billing|credits? (?:is|are|has|have)|insufficient/i.test(w))
    return { key: "ai-balance", text: "The AI balance (Gemini) is empty: posters, WhatsApp answers and the AI Manager have no AI now. Add money in Google AI Studio → Billing." };
  if (status === 401 || status === 403 || /api key|permission_denied/i.test(w))
    return { key: "ai-key", text: "Google refuses our AI key (Gemini): posters, WhatsApp answers and the AI Manager have no AI now. Look at the key in Google AI Studio." };
  return null;
}
