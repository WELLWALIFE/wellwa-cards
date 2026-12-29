// The AI Manager writes a mail, a WhatsApp message or a letter in the owner's name (gm-help-calc.ts opens it ready in the right app).
// Only what the owner said and what customers can see of the business goes in; what is missing stands in [square brackets], it is
// never made up. Nothing is sent from here.
import { SPOKEN_ANY } from "@/lib/gm-voice";
import { geminiComplete } from "@/lib/gemini";
import { pickModel } from "@/lib/ai-usage";
import { cleanDraft, type Draft, type WriteWant } from "@/lib/gm-help-calc";

export type WriterBiz = { name: string; owner: string; trade: string; city: string; phone: string; address: string; email: string };
const WHAT: Record<Draft["what"], string> = { mail: "an e-mail (greeting, two to five short paragraphs, a closing with the signature)", message: "ONE WhatsApp message: two to six short lines, friendly and clear, at most one emoji, ending with the business's name", letter: "a formal letter or application (To, Subject, greeting, body, closing with the signature; [Date] at the top)" };
export function writeSystem(w: WriteWant): string {
  return `You write in the name of the owner of a small business in India. Write ${WHAT[w.what]}.
Return ONE JSON object: {"subject":"...","body":"..."}. "subject": under 80 characters ("" for a WhatsApp message). "body": plain text with line breaks, no markdown.
Language: the one the owner asks for. If they name none: a mail or letter to a company, a bank or an office is in simple, polite English; a message to a customer or a supplier is in the language the owner speaks here (Hindi in Devanagari).
Whatever the language, it reads as written by someone whose own language it is, never as a translation:
${SPOKEN_ANY}
Rules: say only what the owner said and what stands under BUSINESS. Never make up a name, a date, an amount, an order number, a promise, a discount or a law. Something needed that was not said stands as a short gap in square brackets, for example [order number]. No threats and no legal claims unless the owner said them. The signature: the owner's name, the business, the phone number, as given.
If THE TALK BEFORE holds a draft of yours and the owner now wants it changed ("shorter", "in English", "add the price"), return the whole changed text.`;
}
export async function writeDraft(ownerId: string, w: WriteWant, said: string, biz: WriterBiz, talk: string[]): Promise<Draft | null> {
  const input = [`BUSINESS: ${[biz.name, biz.trade, biz.city].filter(Boolean).join(", ") || "-"}`, `OWNER: ${biz.owner || "-"}`, `PHONE: ${biz.phone || "-"}`, `ADDRESS: ${biz.address || "-"}`, ...(biz.email ? [`E-MAIL: ${biz.email}`] : []),
    ...(talk.length ? [`THE TALK BEFORE:\n${talk.slice(-6).join("\n")}`] : []), `TO: ${w.name || w.to || "-"}`, `WHAT IT MUST SAY: ${w.points}`, `THE OWNER'S OWN WORDS: "${said.slice(0, 600)}"`].join("\n");
  const mind = await pickModel(ownerId, "deep");
  const r = await geminiComplete({ apiKey: process.env.GEMINI_API_KEY ?? "", system: writeSystem(w), contents: [{ role: "user", parts: [{ text: input }] }], json: true, temperature: 0.4, tag: "gm-write", model: mind.model, think: "low", owner: ownerId }).catch(() => null);
  if (!r || r.blocked || !r.text) return null;
  const t = r.text.replace(/^```(?:json)?|```$/g, "").trim();
  try { return cleanDraft(JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)), w); } catch { return null; }
}
