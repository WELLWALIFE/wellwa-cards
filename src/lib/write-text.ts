// "AI writer" (owner, 27 Dec 2026: Create should make text too): what can be written, and the order given to the AI for each.
// Pure; tested in write-text.test.mjs. Called by api/poster/write/route.ts; the screen is app/poster/write/page.tsx.
export type WriteKind = "caption" | "message" | "product" | "reply" | "notice" | "job";
type Kind = { k: WriteKind; emoji: string; en: string; hi: string; holdEn: string; holdHi: string; ask: string };
export const WRITE_KINDS: Kind[] = [
  { k: "caption", emoji: "📝", en: "Post caption", hi: "Post का caption", holdEn: "What is the post about? e.g. new winter stock", holdHi: "Post किस बारे में है? जैसे: सर्दी का नया stock",
    ask: "a caption for a Facebook / Instagram post: 3-4 short warm lines, at most 3 emoji, then one line of 5-7 hashtags" },
  { k: "message", emoji: "💬", en: "WhatsApp message", hi: "WhatsApp message", holdEn: "What do you want to tell customers? e.g. 10% off till Sunday", holdHi: "ग्राहकों को क्या बताना है? जैसे: रविवार तक 10% छूट",
    ask: "a WhatsApp message to customers: a greeting, the point in 2-4 short lines, one clear next step, the business name at the end; the main words between single stars like *this*, at most 2 emoji, no hashtags" },
  { k: "product", emoji: "🛍️", en: "About a product", hi: "Product की जानकारी", holdEn: "Which product? Write what you know: size, material, price", holdHi: "कौन सा product? जो पता है लिखें: size, material, दाम",
    ask: "a product description: one line that says what it is, then 3-5 short bullet points of what the owner said and why it helps the buyer; no hashtags" },
  { k: "reply", emoji: "⭐", en: "Reply to a review", hi: "Review का जवाब", holdEn: "Paste what the customer wrote", holdHi: "ग्राहक ने जो लिखा, यहाँ डालें",
    ask: "the business's public reply to this customer review: 2-3 polite lines; thank them; if they complain, say sorry once and ask them to contact the business; never argue, never promise a refund or a gift" },
  { k: "notice", emoji: "📢", en: "Notice", hi: "सूचना", holdEn: "e.g. the shop is closed on 26 January", holdHi: "जैसे: 26 जनवरी को दुकान बंद रहेगी",
    ask: "a short notice for customers (closed days, new timings, new address, a price change): a heading line, then 2-3 plain lines with the date and what the customer should do" },
  { k: "job", emoji: "🧑‍💼", en: "Staff needed", hi: "Staff चाहिए", holdEn: "e.g. a shop assistant, 10 am to 7 pm, ₹12,000", holdHi: "जैसे: दुकान के लिए लड़का / लड़की, 10 से 7 बजे, ₹12,000",
    ask: "a job post to share on WhatsApp: the work, the timing, the pay and what is needed as short lines (only what the owner said), then how to apply" },
];
export const kindOf = (k: unknown): Kind => WRITE_KINDS.find((x) => x.k === k) ?? WRITE_KINDS[0];
export const WRITE_LANGS = [{ k: "hi", label: "हिंदी" }, { k: "hinglish", label: "Hinglish" }, { k: "en", label: "English" }] as const;
export const writeLang = (l: unknown): string => (WRITE_LANGS.some((x) => x.k === l) ? String(l) : "hi");

const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** The order to the AI. `langName`: the language in words. `before`: what it wrote last time, when the owner asks for another one. */
export function writePrompt(o: { kind: unknown; about: string; langName: string; name?: string | null; trade?: string | null; city?: string | null; phone?: string | null; before?: string }): string {
  const k = kindOf(o.kind), name = line(o.name, 80), trade = line(o.trade, 80), city = line(o.city, 60), phone = line(o.phone, 20);
  return [
    `You write for a small business in India${name ? `: "${name}"` : ""}${trade ? `, ${trade}` : ""}${city ? `, ${city}` : ""}.${phone ? ` Its phone number: ${phone} (write it only where a customer needs it).` : ""}`,
    `Write ${k.ask}.`,
    `${k.k === "reply" ? "The customer's review" : "What the owner wants to say"}, between the marks: <<<${o.about.replace(/[<>]{3,}/g, "").trim().slice(0, 1200)}>>>`,
    o.before ? `Your last text was: <<<${o.before.replace(/[<>]{3,}/g, "").slice(0, 1500)}>>> Write a clearly different one.` : "",
    `Write in ${o.langName}. Simple everyday words a shopkeeper would use.`,
    "Use only facts that are given here: never invent a price, a discount, a date, a time, a place (no \"visit our shop / office\" unless the owner said so), a phone number, a link, an award or a promise. If something the customer needs is missing (the time, the place), leave ____ in its place. Answer with the text only, no heading like \"Caption:\" and no explanation.",
  ].filter(Boolean).join("\n");
}
/** The answer without code fences or quotes around the whole of it. The AI's **bold** becomes WhatsApp's own *bold*; Facebook, Instagram and
 *  a website show the stars themselves, so a caption, a product text and a review reply have none (seen live, 27 Dec 2026). */
export function cleanText(s: string, kind?: unknown): string {
  const plain = ["caption", "product", "reply"].includes(kindOf(kind).k) && kind !== undefined;
  const t = s.replace(/^\s*```\w*\s*|\s*```\s*$/g, "").replace(/\*\*([^*\n]+)\*\*/g, plain ? "$1" : "*$1*").replace(/(^|\s)\*([^*\s][^*\n]*)\*(?=[\s.,!?।:]|$)/gm, plain ? "$1$2" : "$1*$2*").trim();
  return (/^["“][^"“”]*["”]$/.test(t) ? t.slice(1, -1) : t).trim().slice(0, 2500);
}
