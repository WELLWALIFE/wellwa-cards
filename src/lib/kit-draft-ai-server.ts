import "server-only";
// Phase 7 round 3 (docs/kit-grows.md): ONE ask to the AI for ONE recipe — draftPrompt → the model → cleanDraftOutput → validateRecipe.
// The build's "as new" draft (kit-build-drafts-server.ts) and the monthly drafting (kit-monthly-server.ts) share it. Never throws.
// A recipe that breaks a rule is thrown away: never repaired by hand, never stored.
import { geminiComplete } from "@/lib/gemini";
import { cleanDraftOutput, draftPrompt, type DraftAsk, type DraftRecipe } from "@/lib/kit-recipe";

export type AskOutcome = { ok: true; recipe: DraftRecipe } | { ok: false; why: "no-ai" | "empty" | "refused" | "failed"; detail: string };

export const kitAiReady = () => !!process.env.GEMINI_API_KEY;

export async function askForRecipe(ask: DraftAsk, tag: string): Promise<AskOutcome> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, why: "no-ai", detail: "No AI key on this server (GEMINI_API_KEY)." };
  const p = draftPrompt(ask);
  try {
    const { text, blocked } = await geminiComplete({ apiKey: key, system: p.system, contents: [{ role: "user", parts: [{ text: p.user }] }], maxOutputTokens: 1500, temperature: 0.9, json: true, tag });
    if (blocked || !text) return { ok: false, why: "empty", detail: "The AI gave no draft." };
    const v = cleanDraftOutput(text);
    if (!v.ok) return { ok: false, why: "refused", detail: v.errors.slice(0, 3).join("; ") };
    return { ok: true, recipe: v.recipe };
  } catch (e) {
    return { ok: false, why: "failed", detail: e instanceof Error ? e.message.slice(0, 160) : "The AI could not draft it now." };
  }
}
