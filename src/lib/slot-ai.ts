// On-page editor round 3 (docs/on-page-editor.md): AI for ONE slot. The owner taps 🪄 on a line of their website and says what they
// want ("छोटा करें", "Hindi में", "और भरोसेमंद"); the AI returns three versions of THAT line only, within the slot's limit, and the
// owner keeps one with ✓. It never touches another slot, the layout or the shop's data, and it never invents a number: a version with a
// number the owner's own words do not have is dropped. Pure module (the route and the tests use it).
import { slotDef, slotKey } from "./site-slots";
import { toneLine } from "./site-taste";
import { isLangCode, langInstruction, type LangCode } from "./langs";

export type SlotAiAsk = {
  slot: string;
  /** The words in the slot now. */
  words: string;
  /** What the owner wants, in their words (or one of the quick asks). */
  ask: string;
  /** The language of the page ("hi" | "en", or a code of src/lib/langs.ts). */
  lang: "hi" | "en" | LangCode;
  company?: string;
  trade?: string;
  city?: string;
  /** The voice the owner chose in the first-time questions (site.taste.tone, lib/site-taste.ts); the ask of the moment still leads. */
  tone?: string;
};

/** The quick asks the editor offers as chips. */
export const SLOT_AI_QUICK: { en: string; hi: string; ask: string }[] = [
  { en: "Shorter", hi: "छोटा करें", ask: "Make it shorter and clearer." },
  { en: "In Hindi", hi: "हिंदी में", ask: "Write it in simple, natural Hindi (Devanagari)." },
  { en: "In English", hi: "English में", ask: "Write it in simple, natural English." },
  { en: "More catchy", hi: "और आकर्षक", ask: "Make it more catchy and inviting, still honest." },
  { en: "More trustworthy", hi: "और भरोसेमंद", ask: "Make it sound more trustworthy and professional." },
];

/** The prompt for one slot. */
export function slotAiPrompt(a: SlotAiAsk): { system: string; user: string; max: number } {
  const def = slotDef(a.slot);
  const max = def?.max ?? 160;
  const what = def ? `${def.en} (${slotKey(a.slot)})` : a.slot;
  const system = [
    "You rewrite ONE short piece of an Indian small business's own website, for its owner.",
    "Rules: keep the meaning and the facts of the original; never add a number, price, year, discount, award, guarantee, phone or address that is not in the original or the business details; no medical, income or 'best in city' claims; no emojis unless the original has them; no quotes around the text.",
    `Each version must be at most ${max} characters.`,
    'Return JSON only: {"options": ["…", "…", "…"]} — three clearly different versions.',
  ].join("\n");
  const user = [
    `Business: ${a.company || "-"}${a.trade ? ` (${a.trade})` : ""}${a.city ? `, ${a.city}` : ""}`,
    `The piece: ${what}`,
    `Page language: ${a.lang === "hi" ? "Hindi (write Hindi unless asked otherwise)" : a.lang === "en" || !isLangCode(a.lang) ? "English (write English unless asked otherwise)" : langInstruction(a.lang)}`,
    `Original: ${a.words || "(empty — write a first version from the business details)"}`,
    `The owner wants: ${a.ask}`,
    ...(toneLine(a.tone) ? [toneLine(a.tone)] : []),
  ].join("\n");
  return { system, user, max };
}

const numbersIn = (s: string) => (s.replace(/[,٬]/g, "").match(/\d+(?:\.\d+)?/g) ?? []).map((n) => n.replace(/^0+(?=\d)/, ""));

/** The model's versions made safe: text only, trimmed, within the limit, no repeats, none equal to the original, and none with a
 *  number the source (the original words + the business details) does not have. At most three. */
export function cleanSlotOptions(raw: unknown, o: { max: number; source: string; original?: string }): string[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Array.isArray((raw as { options?: unknown }).options) ? (raw as { options: unknown[] }).options : [];
  const allowed = new Set(numbersIn(o.source));
  const out: string[] = [];
  for (const x of list) {
    if (typeof x !== "string") continue;
    let s = x.replace(/\s+/g, " ").trim().replace(/^["'“”‘’«»]+|["'“”‘’«»]+$/g, "").trim();
    if (!s) continue;
    if (Array.from(s).length > o.max) {
      const cut = Array.from(s).slice(0, o.max - 1).join("");
      const at = cut.lastIndexOf(" ");
      s = `${(at > o.max * 0.6 ? cut.slice(0, at) : cut).trimEnd()}…`;
    }
    if (numbersIn(s).some((n) => !allowed.has(n))) continue;
    if (o.original && s.toLowerCase() === o.original.trim().toLowerCase()) continue;
    if (out.some((y) => y.toLowerCase() === s.toLowerCase())) continue;
    out.push(s);
    if (out.length === 3) break;
  }
  return out;
}
