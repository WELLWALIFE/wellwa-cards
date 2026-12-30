import "server-only";
// The AI Manager answers a question about the app itself, from the app's own knowledge (lib/gm-know.ts) and in the manager's voice
// (lib/gm-voice.ts). null = no answer that can be trusted came: the caller says the tool's fixed card (lib/gm-guide.ts) instead.
import { geminiComplete } from "@/lib/gemini";
import { pickModel } from "@/lib/ai-usage";
import { cleanKnow, knowInput, knowSystem } from "@/lib/gm-know";
import { rupeeCommas } from "@/lib/ai-manager-biz-calc";

export async function guideAnswer(ownerId: string, q: { question: string; about: string; lang: string; talk: string[] }): Promise<{ text: string; href: string } | null> {
  const key = process.env.GEMINI_API_KEY ?? "";
  if (!key || !q.question.trim()) return null;
  const mind = await pickModel(ownerId, "deep");
  const r = await geminiComplete({ apiKey: key, system: knowSystem(), contents: [{ role: "user", parts: [{ text: knowInput(q) }] }], json: true, temperature: 0.2, tag: "gm-know", model: mind.model, think: "low", owner: ownerId, maxOutputTokens: 1200 }).catch(() => null);
  if (!r || r.blocked || !r.text) return null;
  const t = r.text.replace(/^```(?:json)?|```$/g, "").trim(), a = t.indexOf("{"), z = t.lastIndexOf("}");
  if (a < 0 || z <= a) return null;
  try { const got = cleanKnow(JSON.parse(t.slice(a, z + 1)), q.question); return got ? { ...got, text: rupeeCommas(got.text) } : null; } catch { return null; }
}
