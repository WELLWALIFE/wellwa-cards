// Setting up a new account by talking to the AI Manager, one short question at a time (owner, 25 Dec 2026), instead of filling the form.
// The order (owner, 27 Dec 2026: "page aisa aana chahiye jo sabke liye universal ho, aur wo filter hota hua aage jaaye"):
//   1. the language (the screen asks it, two buttons)      2. "What do you do?", the same for everybody, by a tap or in words
//   3. the name of the shop, clinic, temple… in that work's own word; a leader, a singer or a student is not asked (their name is known)
//   4. the city, or the area for a leader.
// Anything else said along the way (address, timings, since when, what makes them special) is kept too. Each answer is kept as it is
// given (26 Dec 2026): on the account, where the form's own autosave keeps it (user_metadata.business), so coming back goes on from the
// next question. The last "Yes" makes the poster profile and moves the set-up on to "Make".
// The form (src/app/poster/onboard) stays, for whoever prefers it and for every later change.
// Rules and words only: the AI call and the saving are in src/app/api/setup/chat/route.ts. Isomorphic.
import { CATEGORIES, categoryOf } from "@/lib/poster-categories";
import { ALIASES, exactCategory, matchCategory, suggestCategories } from "@/lib/category-match";
import { orgWordFor } from "@/lib/catalog-copy";
import { ownName, reachOf, roleOf, whoOf } from "@/lib/who-kind";

/** category: the kind of work, from the app's own list. trade: their own words, only when the list does not say it. */
export type SetupFacts = { category?: string; business?: string; trade?: string; city?: string; address?: string; about?: string; hours?: string; since?: string };
/** What is still needed, in the order it is asked. "kind" = they said what they do, but not which of the app's kinds it is. */
export type Missing = "trade" | "kind" | "business" | "city";
const MAX: Record<keyof SetupFacts, number> = { category: 40, business: 80, trade: 40, city: 60, address: 200, about: 1200, hours: 120, since: 4 };
const t = (v: unknown, n: number) => (typeof v === "string" || typeof v === "number" ? String(v) : "").replace(/\s+/g, " ").trim().slice(0, n);

/** Only the known keys, each within its length; "since" is a year, "category" one of the app's kinds. Empty values are dropped. */
export function cleanFacts(raw: unknown): SetupFacts {
  const o = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>, out: SetupFacts = {};
  for (const k of Object.keys(MAX) as (keyof SetupFacts)[]) {
    const v = t(o[k], k === "since" ? 20 : MAX[k]);
    if (k === "since") { const y = v.match(/\b(19[5-9]\d|20\d{2})\b/)?.[1]; if (y && Number(y) <= new Date().getFullYear()) out.since = y; }
    else if (k === "category") { if (CATEGORIES.some((c) => c.key === v)) out.category = v; }
    else if (v) out[k] = v;
  }
  return out;
}
/** What was known with what this answer gives: an empty answer never wipes a known thing. */
export const mergeFacts = (a: SetupFacts, b: SetupFacts): SetupFacts => ({ ...cleanFacts(a), ...cleanFacts(b) });
export function missingOf(f: SetupFacts): Missing[] {
  const kind = f.category && f.category !== "other", out: Missing[] = [];
  if (!kind && !t(f.trade, 40)) out.push("trade");
  else if (!f.category) out.push("kind");
  if (!ownName(f.category) && !t(f.business, 80)) out.push("business");
  if (!t(f.city, 60)) out.push("city");
  return out;
}
/** One answer put with what is known. The kind follows the words only when they name ONE kind clearly (clearCategory); a kind the person
 *  tapped is not taken away by a word said later about something else, only by a correction made when everything is known. */
export function afterAnswer(before: SetupFacts, got: SetupFacts): SetupFacts {
  const had = cleanFacts(before), g = { ...cleanFacts(got) }, ask = missingOf(had)[0];
  delete g.category;
  const says = g.trade && t(g.trade, 40).toLowerCase() !== t(had.trade, 40).toLowerCase() ? g.trade : "";
  if (says && had.category && had.category !== "other" && ask) delete g.trade;      // the work is known already: this was about the name or the city
  const f: SetupFacts = { ...had, ...g };
  if (says && f.trade) {
    const clear = clearCategory(says);
    if (clear) f.category = clear; else if (had.category !== "other") delete f.category;
  }
  return f;
}
/** When the AI gives nothing: a short answer to the question that was asked is taken as it was said, so the talk never stops. */
export function asSaid(f: SetupFacts, text: string): SetupFacts {
  const k = missingOf(f)[0], v = t(text, 200);
  return !v ? {} : k === "trade" || k === "kind" ? { trade: v } : k === "business" && v.length <= 60 ? { business: v } : k === "city" && v.length <= 40 ? { city: v } : {};
}

/** The next question: one short line, in the words of their own work. The screen shows it whatever the AI says. */
export function nextQuestion(f: SetupFacts, hi: boolean): string {
  const m = missingOf(f)[0], who = whoOf(f.category), org = orgWordFor(f.category);
  if (m === "trade") return f.category === "other" ? (hi ? "अपना काम अपने शब्दों में बताइए।" : "Tell me your work in your own words.") : hi ? "आप क्या करते हैं?" : "What do you do?";
  if (m === "kind") return hi ? "इनमें से कौन सा सबसे सही है?" : "Which of these fits best?";
  if (m === "business") {
    if (who === "agent") return hi ? "आपकी firm या company का नाम क्या है?" : "What is your firm or company called?";
    if (who === "practice") return hi ? `${org.en === "business" ? "आपके काम" : org.hi} का नाम क्या है?` : `What is your ${org.en === "business" ? "practice" : org.en} called?`;
    return org.en === "business" ? (hi ? "आपके काम या दुकान का नाम क्या है?" : "What is your shop or business called?") : hi ? `${org.hi} का नाम क्या है?` : `What is your ${org.en} called?`;
  }
  if (m === "city") return who === "leader" ? (hi ? "आपका क्षेत्र कौन सा है? शहर या गाँव का नाम बताइए।" : "Which is your area? Tell me the city or village.")
    : who === "business" || who === "org" ? (hi ? "यह किस शहर या गाँव में है?" : "Which city or village is it in?") : hi ? "आप किस शहर या गाँव में हैं?" : "Which city or village are you in?";
  return hi ? "बस हो गया। नीचे देख लें, सब सही है?" : "That is all. Look below: is it right?";
}
/** What they do, in words: their own words, else the kind's name. */
export const workOf = (f: SetupFacts, hi: boolean) => t(f.trade, 40) || (f.category && f.category !== "other" ? (hi ? categoryOf(f.category)?.hi : categoryOf(f.category)?.en) ?? "" : "");
export function hello(name: string, f: SetupFacts, hi: boolean): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  const who = first ? (hi ? `नमस्ते ${first} जी! ` : `Hello ${first}! `) : hi ? "नमस्ते! " : "Hello! ";
  // Came back in the middle: it says what it has kept and goes on from the next question.
  const kept = [f.business, workOf(f, hi), f.city].map((v) => t(v, 80)).filter(Boolean);
  if (kept.length && missingOf(f).length) return who + (hi ? `आपने जो बताया था वह मेरे पास है: ${kept.join(", ")}। ` : `I have kept what you told me: ${kept.join(", ")}. `) + nextQuestion(f, hi);
  return who + (hi ? "मैं आपका AI Manager हूँ। " : "I am your AI Manager. ") + nextQuestion(f, hi);
}

const ABOUT_WHO: Record<ReturnType<typeof whoOf>, string> = {
  business: "They run a business.", practice: "They are a professional; the name asked is their clinic's or office's.", agent: "They work with a company; the name asked is their firm's or the company's.",
  leader: "They are a public leader. Never say shop, business or customers to them.", person: "This is a person, not a business. Never say shop or business to them.", student: "This is a student. Never say shop or business to them.",
  org: "This is an organisation (temple, NGO, samaj, club). Never call it a shop or a business.",
};
/** The instructions for the AI that reads ONE answer. It only gathers: the next question is the app's own (nextQuestion), and it never
 *  decides what is saved. */
export function collectSystem(f: SetupFacts, name: string, hi: boolean): string {
  const ask = missingOf(f)[0], known = { ...f, ...(f.category ? { category: categoryOf(f.category)?.en } : {}) };
  return `You read ONE answer of a new user of Shubhora, an app that makes their website, digital card and posters${name ? `. The user's own name is ${name}` : ""}. ${f.category ? ABOUT_WHO[whoOf(f.category)] : "They may be anybody: a shopkeeper, a doctor, a political leader, a singer, a student, a temple."}
They were just asked: "${nextQuestion(f, false)}"
Take out ONLY what this message says. Keys:
- trade: what they do or sell, in a few of their own words${ask === "trade" || ask === "kind" ? "" : " (only when they correct it)"}
- business: the name of their shop, firm, clinic, temple or organisation. If they say it has no name or to use their own name, give ${name ? `"${name}"` : "their own name"}. Never take a word that only says the work ("sweet shop") as a name.
- city: the city, town, village or area
- address, about (what makes them special, in their words), hours (timings), since (the year they started): only when they say it.
Speech is typed by a phone, so a word may be misheard: write names and cities in their usual spelling. Never invent a fact.
"kind": ${ask === "trade" || ask === "kind" ? `the ONE key that fits their work best from this list, or "": ${CATEGORIES.filter((c) => c.key !== "other").map((c) => c.key).join(", ")}` : '""'}.
"answer": "" normally. Only if they asked something or wrote something unrelated: one short line in ${hi ? "simple Hindi in Devanagari" : "simple Indian English"}. No question in it. Never state a price or a promise. Never ask for a phone number, email or password.
Reply with ONE JSON object only: {"facts":{},"kind":"","answer":""}.
KNOWN SO FAR: ${JSON.stringify(known)}.`;
}
/** The AI's answer, checked. */
export function readCollected(text: string): { facts: SetupFacts; reply: string; kind: string } {
  try {
    const s = String(text ?? "").replace(/^```(?:json)?|```$/g, "").trim(), o = JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1)) as { facts?: unknown; answer?: unknown; kind?: unknown };
    const facts = cleanFacts(o.facts), kind = cleanFacts({ category: o.kind }).category ?? "";
    delete facts.category;                                                            // the kind is the person's pick, never the AI's
    return { facts, reply: t(o.answer, 300), kind };
  } catch { return { facts: {}, reply: "", kind: "" }; }
}

export type Choice = { key: string; en: string; hi: string };
const choice = (key: string): Choice | null => { const c = categoryOf(key); return c ? { key: c.key, en: c.en, hi: c.hi } : null; };
/** Words as they are compared: small letters, Latin and Devanagari only, a nukta or not is the same letter ("फ़र्नीचर" = "फर्नीचर"). */
const words = (s: string) => String(s ?? "").normalize("NFC").replace(/\u093c/g, "").toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, " ").trim().split(" ").filter(Boolean);
/** Words that say nothing about the trade: "sweets shop", "mithai ki dukaan", "sweets and namkeen". Kept short on purpose: "wala",
 *  "work", "centre" and "my" are not here, so "Mithai wala" and "medical centre" are still asked (owner, 5 Oct 2026). */
const FILLER = new Set([...words("i am a an the main mai mein hun hoon hu ek hai मैं हूँ हूं एक है"), "shop", "shops", "store", "stores", "and", "ki", "ka", "ke", "aur", "dukaan", "dukan", ...words("की का के और दुकान शॉप स्टोर")]);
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
 *  (category-match.ts): the nearest ones are only offered. `had`: the kind already on the account, picked when the trade names none.
 *  `guess`: the AI's reading of it, offered among the nearest ones and never picked for them. */
export function tradeChoices(trade: string, business = "", had = "", guess = ""): { picked: string; choices: Choice[]; sure: boolean } {
  const exact = exactCategory(trade), clear = clearCategory(trade);
  const old = had && had !== "other" && categoryOf(had) ? had : "";
  const first = clear || exact || "";
  const keys = [...new Set([first, first ? "" : old, first ? "" : guess, ...suggestCategories(trade, 3), ...(first ? [] : [matchCategory(trade) ?? "", ...suggestCategories(business, 2)])])].filter((k) => k && k !== "other").slice(0, 4);
  return { picked: first || old, choices: [...keys, "other"].map(choice).filter((c): c is Choice => !!c), sure: !!clear };
}
/** One answer kept on the account before the last "Yes": only what the chat knows, over what is there. A kind that was picked goes with
 *  its role and reach, as the form writes them, so the form opened in the middle asks the same person the same way. */
export function keepBusinessOf(old: Record<string, unknown>, f: SetupFacts): Record<string, unknown> {
  const c = cleanFacts(f);
  return { ...old, ...(c.category ? kindFields(old, c.category) : {}), ...(c.business ? { name: c.business } : {}), ...(c.trade ? { trade: c.trade } : {}), ...(c.city ? { city: c.city } : {}), ...(c.address ? { address: c.address } : {}), ...(c.about ? { about: c.about } : {}) };
}
const kindFields = (old: Record<string, unknown>, cat: string) => {
  const same = !old.category || old.category === cat, role = (same && t(old.role, 20)) || roleOf(cat);
  return { category: cat, role, reach: (same && t(old.reach, 20)) || reachOf(role as ReturnType<typeof roleOf>, cat) };
};
/** Did this answer change anything that is kept on the account? */
export const keptChanged = (a: SetupFacts, b: SetupFacts) => (["category", "business", "trade", "city", "address", "about"] as const).some((k) => t(a[k], 1200) !== t(b[k], 1200));
/** What goes on the account as the business (user_metadata.business): the chat's facts over what is there, nothing else touched. */
export function businessOf(old: Record<string, unknown>, f: SetupFacts, category: string): Record<string, unknown> {
  const cat = CATEGORIES.some((c) => c.key === category) ? category : "other";
  return { ...old, ...kindFields(old, cat), name: f.business ?? "", trade: t(f.trade, 40), city: f.city ?? "",
    ...(f.address ? { address: f.address } : {}), ...(f.about ? { about: f.about } : {}) };
}
/** The poster profile's own two answers, as the form writes them: whose name leads, and which posters suit them. */
export function profileOf(f: SetupFacts, person: string): { name: string; persona: string; showName: boolean } {
  const cat = categoryOf(f.category ?? ""), role = roleOf(f.category ?? "");
  const lead = role === "business" && !!f.business;
  return { name: lead ? f.business! : person || f.business || "", showName: lead,
    persona: role === "business" ? cat?.persona ?? "business" : role === "personal" ? (cat?.persona && cat.persona !== "business" ? cat.persona : "personal") : role === "agent" ? "business" : "professional" };
}
