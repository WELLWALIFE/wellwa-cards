// Setting up a new business by talking to the AI Manager, one question at a time (owner, 25 Dec 2026), instead of filling the form.
// It asks only for what the website needs first: the business's name, what it does, and the city. Anything else the owner says along
// the way (address, timings, since when, what makes them special) is kept too. Nothing is saved until the owner says yes to what it
// understood. The form (src/app/poster/onboard) stays, for whoever prefers it and for every later change.
// Rules and words only: the AI call and the saving are in src/app/api/setup/chat/route.ts. Isomorphic.
import { CATEGORIES, categoryOf } from "@/lib/poster-categories";
import { exactCategory, suggestCategories } from "@/lib/category-match";

export type SetupFacts = { business?: string; trade?: string; city?: string; address?: string; about?: string; hours?: string; since?: string };
export const REQUIRED = ["business", "trade", "city"] as const;
const MAX: Record<keyof SetupFacts, number> = { business: 80, trade: 40, city: 60, address: 200, about: 1200, hours: 120, since: 4 };
const t = (v: unknown, n: number) => (typeof v === "string" || typeof v === "number" ? String(v) : "").replace(/\s+/g, " ").trim().slice(0, n);

/** Only the known keys, each within its length; "since" is a year. Empty values are dropped. */
export function cleanFacts(raw: unknown): SetupFacts {
  const o = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>, out: SetupFacts = {};
  for (const k of Object.keys(MAX) as (keyof SetupFacts)[]) {
    const v = t(o[k], k === "since" ? 20 : MAX[k]);
    if (k === "since") { const y = v.match(/\b(19[5-9]\d|20\d{2})\b/)?.[1]; if (y && Number(y) <= new Date().getFullYear()) out.since = y; }
    else if (v) out[k] = v;
  }
  return out;
}
/** What was known with what this answer gives: an empty answer never wipes a known thing. */
export const mergeFacts = (a: SetupFacts, b: SetupFacts): SetupFacts => ({ ...cleanFacts(a), ...cleanFacts(b) });
export const missingOf = (f: SetupFacts) => REQUIRED.filter((k) => !t(f[k], 200));

/** The next question, in plain words: used when the AI gives no answer, so the chat never stops. */
export function nextQuestion(f: SetupFacts, hi: boolean): string {
  const m = missingOf(f)[0];
  return m === "business" ? (hi ? "आपकी दुकान या बिज़नेस का नाम क्या है?" : "What is your shop or business called?")
    : m === "trade" ? (hi ? "आप क्या काम करते हैं, या क्या बेचते हैं?" : "What do you do or sell?")
    : m === "city" ? (hi ? "आपका बिज़नेस किस शहर में है?" : "Which city is your business in?")
    : (hi ? "ठीक है। नीचे देख लें, मैंने सही समझा?" : "All right. Look below: did I understand it right?");
}
export function hello(name: string, f: SetupFacts, hi: boolean): string {
  const who = name ? (hi ? `नमस्ते ${name} जी! ` : `Hello ${name}! `) : hi ? "नमस्ते! " : "Hello! ";
  return who + (hi ? "मैं आपका AI Manager हूँ। दो-तीन बातें पूछूँगा, फिर आपकी वेबसाइट की तैयारी हो जाएगी। लिखकर या बोलकर बताइए। " : "I am your AI Manager. I will ask two or three things, and then your website can be made. Type or speak. ") + nextQuestion(f, hi);
}

/** The instructions for the AI that reads one answer. It gathers; it never decides what is saved. */
export function collectSystem(f: SetupFacts, name: string, hi: boolean): string {
  const missing = missingOf(f);
  return `You are the AI Manager of Shubhora, an app that runs a small Indian business's website, posters, customers and bills. A new owner${name ? ` (${name})` : ""} has just signed up and you are setting up their business by talking, ONE short question at a time (1 or 2 lines). No lists of questions.
REQUIRED, ask only for what is still missing, in this order: business = the shop / firm / clinic name (for a professional with no firm use "<Name> — <profession>"); trade = what they do or sell, in a few words of their own; city.
ALSO KEEP when they say it, never ask for it: address (area / landmark), about (what makes them special, in their words), hours (timings as they said them), since (the year they started).
Never ask for a phone number, email or password: the account has them. Never invent a fact. Never state a price or promise what the website will cost or when it is ready.
If they ask what this is, answer in one line (this sets up your business in the app: website, digital card, posters and the AI Manager) and go on. If they write something unrelated, answer in one line and return to the question.
Write in ${hi ? "simple Hindi in Devanagari, with the everyday English words people use (website, business, city)" : "simple Indian English"}. Address them with respect.
Reply with ONE JSON object only: {"facts":{only what THIS message gives or corrects; keys: business, trade, city, address, about, hours, since},"reply":"your next message"}.
KNOWN SO FAR: ${JSON.stringify(f)}. STILL MISSING: ${missing.join(", ") || "nothing"}.
When nothing is missing after this message, "reply" is one short line saying you have what you need and asking them to check it below. Do not repeat the facts in it.`;
}
/** The AI's answer, checked. reply "" = use nextQuestion. */
export function readCollected(text: string): { facts: SetupFacts; reply: string } {
  try {
    const s = String(text ?? "").replace(/^```(?:json)?|```$/g, "").trim(), o = JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1)) as { facts?: unknown; reply?: unknown };
    return { facts: cleanFacts(o.facts), reply: t(o.reply, 600) };
  } catch { return { facts: {}, reply: "" }; }
}

export type Choice = { key: string; en: string; hi: string };
const choice = (key: string): Choice | null => { const c = categoryOf(key); return c ? { key: c.key, en: c.en, hi: c.hi } : null; };
/** The kinds of business the owner picks from, for what they said they do: an exact name first, then the nearest ones, "Other" always
 *  last. Nothing is chosen for them: a trade in the owner's own words is not guessed into a kind (category-match.ts). */
export function tradeChoices(trade: string, business = ""): { picked: string; choices: Choice[] } {
  const exact = exactCategory(trade);
  const keys = [...new Set([...(exact ? [exact] : []), ...suggestCategories(trade, 3), ...(exact ? [] : suggestCategories(business, 2))])].filter((k) => k !== "other").slice(0, 4);
  return { picked: exact ?? "", choices: [...keys, "other"].map(choice).filter((c): c is Choice => !!c) };
}
/** What goes on the account as the business (user_metadata.business): the chat's facts over what is there, nothing else touched. */
export function businessOf(old: Record<string, unknown>, f: SetupFacts, category: string): Record<string, unknown> {
  const cat = CATEGORIES.some((c) => c.key === category) ? category : "other";
  return { ...old, name: f.business ?? "", role: t(old.role, 20) || "business", reach: t(old.reach, 20) || "local", category: cat, trade: t(f.trade, 40), city: f.city ?? "",
    ...(f.address ? { address: f.address } : {}), ...(f.about ? { about: f.about } : {}) };
}
