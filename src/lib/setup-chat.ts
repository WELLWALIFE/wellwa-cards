// Setting up a new business by talking to the AI Manager, one question at a time (owner, 25 Dec 2026), instead of filling the form.
// It asks only for what the website needs first: the business's name, what it does, and the city. Anything else the owner says along
// the way (address, timings, since when, what makes them special) is kept too. Each answer is kept as it is given (26 Dec 2026: a
// person who left before the last "Yes" lost everything): the name, the work, the city, the address and the about go on the account,
// where the form's own autosave keeps them (user_metadata.business), so coming back goes on from the next question. The owner's yes
// still sets the kind of business, makes the poster profile and moves the set-up on to "Make".
// The form (src/app/poster/onboard) stays, for whoever prefers it and for every later change.
// Rules and words only: the AI call and the saving are in src/app/api/setup/chat/route.ts. Isomorphic.
import { CATEGORIES, categoryOf } from "@/lib/poster-categories";
import { ALIASES, exactCategory, matchCategory, suggestCategories } from "@/lib/category-match";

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
  // Came back in the middle: it says what it has kept and goes on from the next question.
  const kept = REQUIRED.map((k) => t(f[k], 80)).filter(Boolean);
  if (kept.length && missingOf(f).length) return who + (hi ? `मैं आपका AI Manager हूँ। आपने जो बताया था वह मेरे पास है: ${kept.join(", ")}। ` : `I am your AI Manager. I have kept what you told me: ${kept.join(", ")}. `) + nextQuestion(f, hi);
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
/** Words as they are compared: small letters, Latin and Devanagari only, a nukta or not is the same letter ("फ़र्नीचर" = "फर्नीचर"). */
const words = (s: string) => String(s ?? "").normalize("NFC").replace(/\u093c/g, "").toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, " ").trim().split(" ").filter(Boolean);
/** Words that say nothing about the trade: "sweets shop", "mithai ki dukaan", "sweets and namkeen". Kept short on purpose: "wala",
 *  "work", "centre" and "my" are not here, so "Mithai wala" and "medical centre" are still asked (owner, 5 Oct 2026). */
const FILLER = new Set(["shop", "shops", "store", "stores", "and", "ki", "ka", "ke", "aur", "dukaan", "dukan", ...words("की का के और दुकान शॉप स्टोर")]);
const sameWord = (a: string, b: string) => a === b || a === `${b}s` || `${a}s` === b;
let NAMES: { key: string; names: string[][] }[] | null = null;
const kindNames = () => (NAMES ??= CATEGORIES.filter((c) => c.key !== "other" && c.key !== "personal").map((c) => ({ key: c.key,
  names: [c.key, ...c.en.split("/"), ...c.hi.split("/"), ...(ALIASES[c.key] ?? [])].map(words).filter((n) => n.length).sort((a, b) => b.length - a.length) })));
/** The ONE kind of business the typed trade clearly means, or "". Every word of it must be a name of that kind (its English or Hindi
 *  name, or an everyday word for it) or a filler, and no other kind may explain it as well: "sweets and namkeen" and "मिठाई की दुकान"
 *  are Sweets; "Drone repair" (one stray word), "halwai" (sweets or catering) and "dance classes" (two kinds) are nothing. */
export function clearCategory(trade: string): string {
  const w = words(trade);
  if (!w.length || w.length > 8) return "";
  const fits: string[] = [];
  for (const c of kindNames()) {
    let i = 0, hits = 0;
    while (i < w.length) {
      const n = c.names.find((name) => name.every((x, j) => i + j < w.length && sameWord(w[i + j], x)));
      if (n) { i += n.length; hits++; } else if (FILLER.has(w[i])) i++; else break;
    }
    if (i === w.length && hits) fits.push(c.key);
  }
  return fits.length === 1 ? fits[0] : "";
}
/** The kinds of business the owner picks from, for what they said they do: the clear or exact one first, then the nearest ones,
 *  "Other" always last. `sure`: the typed trade names ONE kind clearly (clearCategory), so the screen does not ask a second time: it
 *  shows the kind with what it understood, with "Change" beside it. Otherwise nothing is guessed into a kind for them
 *  (category-match.ts): the nearest ones are only offered. `had`: the kind already on the account, picked when the trade names none. */
export function tradeChoices(trade: string, business = "", had = ""): { picked: string; choices: Choice[]; sure: boolean } {
  const exact = exactCategory(trade), clear = clearCategory(trade);
  const old = had && had !== "other" && categoryOf(had) ? had : "";
  const first = clear || exact || "";
  const keys = [...new Set([first, first ? "" : old, ...suggestCategories(trade, 3), ...(first ? [] : [matchCategory(trade) ?? "", ...suggestCategories(business, 2)])])].filter((k) => k && k !== "other").slice(0, 4);
  return { picked: first || old, choices: [...keys, "other"].map(choice).filter((c): c is Choice => !!c), sure: !!clear };
}
/** One answer kept on the account before the last "Yes": only what the chat knows, over what is there. The kind of business, the
 *  role and the reach are not touched: the owner's yes sets them (businessOf). */
export function keepBusinessOf(old: Record<string, unknown>, f: SetupFacts): Record<string, unknown> {
  const c = cleanFacts(f);
  return { ...old, ...(c.business ? { name: c.business } : {}), ...(c.trade ? { trade: c.trade } : {}), ...(c.city ? { city: c.city } : {}), ...(c.address ? { address: c.address } : {}), ...(c.about ? { about: c.about } : {}) };
}
/** Did this answer change anything that is kept on the account? */
export const keptChanged = (a: SetupFacts, b: SetupFacts) => (["business", "trade", "city", "address", "about"] as const).some((k) => t(a[k], 1200) !== t(b[k], 1200));
/** What goes on the account as the business (user_metadata.business): the chat's facts over what is there, nothing else touched. */
export function businessOf(old: Record<string, unknown>, f: SetupFacts, category: string): Record<string, unknown> {
  const cat = CATEGORIES.some((c) => c.key === category) ? category : "other";
  return { ...old, name: f.business ?? "", role: t(old.role, 20) || "business", reach: t(old.reach, 20) || "local", category: cat, trade: t(f.trade, 40), city: f.city ?? "",
    ...(f.address ? { address: f.address } : {}), ...(f.about ? { about: f.about } : {}) };
}
