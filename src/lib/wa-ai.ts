// Shared AI reply engine for WhatsApp (Cloud API mode) and the on-card chat.
// Same system prompt layers as the on-card chat route: platform persona +
// brand training + this card's own knowledge, language-locked to the customer.
import { cardHome } from "@/lib/site-url";
import { alertBlock, ownLanguage, rulesBlock } from "../../bridge/ai-rules.mjs";
import { geminiComplete } from "@/lib/gemini";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { buildTrainingBlock, guessTrade, languageLock, type AiLayers } from "@/lib/ai-training";
import { getPlatformKnowledge, type PlatformKnowledge } from "@/lib/platform";
import type { Card, CardPage } from "@/lib/types";
// Shubhora's own facts for Shubhora partners' assistants — one file shared with the WhatsApp bridge.
import { isShubhoraCard, ownNotes, shubhoraTraining } from "../../bridge/shubhora-kb.mjs";
import { cardDigest, currentNotes } from "../../bridge/card-digest.mjs";
import { CATALOGUE_TAG } from "../../bridge/catalogue-text.mjs";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export type ChatMsg = { role: "user" | "assistant"; content: string };
export type BrandTraining = {
  brand_name?: string | null; brand_persona?: string | null;
  brand_knowledge?: string | null; brand_faq?: string | null;
  brand_domain?: string | null;
} | null;

/** The white-label partner's training for this card, if it belongs to one. */
export async function getBrandTraining(username: string): Promise<BrandTraining> {
  const sb = getAdminSupabase();
  if (!sb) return null;
  try {
    const { data } = await sb.rpc("card_ai_context", { p_username: username });
    return (Array.isArray(data) ? data[0] : data) ?? null;
  } catch { return null; }
}

export function cardSiteUrl(card: Card, brand?: BrandTraining): string {
  if (card.customDomain && !brand?.brand_domain) return cardHome(card.username, card.customDomain);   // the owner's own domain
  return brand?.brand_domain ? `https://${card.username}.${brand.brand_domain}` : `${SITE}/c/${card.username}`;
}
/** The link the assistant gives customers: the owner's OWN website when they set one (Train AI bot), else the card. */
export function sellerSiteUrl(card: Card, brand?: BrandTraining): string {
  const own = String(card.botSite ?? "").trim();
  return own ? (/^https?:\/\//i.test(own) ? own : `https://${own}`) : cardSiteUrl(card, brand);
}

/** The customer is talking about a demo / seeing it work (any script). */
export const DEMO_RE = /\b(demo|demu|trial|try|dikhao|dikhaye|dikhaiye|dekhna|kaise\s+(kaam|chalta|use)|how\s+(does\s+)?it\s+works?|how\s+to\s+use|working|video)\b|डेमो|डेमू|दिखाओ|दिखाइए|दिखाएँ|देखना|कैसे\s+(काम|चलता|यूज़|इस्तेमाल)|वीडियो/i;
/** The owner's demo video link (a botFiles entry of kind "link"), or null. */
export function demoLink(files: NonNullable<Card["botFiles"]> | undefined): { label: string; url: string } | null {
  const links = (files ?? []).filter((f) => f.kind === "link" && /^https?:\/\//i.test(f.url));
  // A demo link only — never the registration link or the plan video (owner, 28 Oct 2026: many kinds of links now).
  const other = /plan|regist|join|signup|facebook|instagram|business|income|opportunit/i;
  return links.find((f) => /demo|डेमो/i.test(f.label)) ?? links.find((f) => /demo|video|youtu/i.test(`${f.label} ${f.url}`) && !other.test(f.label)) ?? null;
}
/** The customer asked about a demo and the AI did not share the demo video: add it (owner's call, 11 Oct 2026:
 *  "jab user demo ki baat kare to usko online demo video send kare"). `shared`: it already went out in this chat. */
export function ensureDemoLink(reply: string, userText: string, files: NonNullable<Card["botFiles"]> | undefined, shared = false): string {
  const d = demoLink(files);
  if (!d || shared || !reply.trim() || !DEMO_RE.test(userText || "") || reply.includes(d.url)) return reply;
  return `${reply.trim()}\n\nDemo video 👇\n${d.url}`;
}

/** Files that belong together: labels that differ only by a part/page number ("Brochure 1", "Brochure part 2",
 *  "AlkaFresh brochure (2/2)") share one set key; "" when the label carries no number. */
export function fileSetKey(label: string): string {
  const l = String(label ?? "").toLowerCase();
  if (!/\d/.test(l)) return "";
  return l.replace(/\b(part|page|pg|pt|bhag|hissa|side|sheet|no\.?|#)\b/g, " ").replace(/\(?\b\d+\s*(\/|of|out of)\s*\d+\b\)?/g, " ").replace(/\b\d+\b/g, " ").replace(/[^a-z\u0900-\u097F]+/g, " ").trim();
}
/** The AI sent one part of a multi-part file ("[MEDIA] <brochure part 1>"): add the other parts of that set, in
 *  order (owner's call, 10 Oct 2026: "basic brochure ke 2 part hai, ye sath jaaye"). Keeps the reply otherwise. */
export function completeFileSets(reply: string, files: NonNullable<Card["botFiles"]> | undefined): string {
  if (!files?.length) return reply;
  const sent = [...reply.matchAll(/^\s*\[MEDIA\]\s*(https?:\/\/\S+)\s*$/gim)].map((m) => m[1]);
  if (!sent.length) return reply;
  const num = (l: string) => { const m = l.match(/(\d+)\s*(?:\/|of|out of)?\s*\d*\s*\)?\s*$/) ?? l.match(/\d+/); return m ? Number(m[1] ?? m[0]) : 0; };
  const keys = new Set(files.filter((f) => sent.includes(f.url)).map((f) => fileSetKey(f.label)).filter(Boolean));
  if (!keys.size) return reply;
  const add = files.filter((f) => keys.has(fileSetKey(f.label)) && !sent.includes(f.url)).sort((a, b) => num(a.label) - num(b.label)).map((f) => `[MEDIA] ${f.url}`);
  if (!add.length) return reply;
  // The set's parts stay together: the extra lines go right after the last [MEDIA] line of the reply.
  const lines = reply.split("\n");
  let last = -1; lines.forEach((l, i) => { if (/^\s*\[MEDIA\]/i.test(l)) last = i; });
  lines.splice(last + 1, 0, ...add);
  return lines.join("\n");
}

export function buildSystem(
  card: Card,
  wa?: string,
  platform?: PlatformKnowledge,
  brand?: BrandTraining,
  channel: "card" | "whatsapp" | "phone" = "card",
  /** `asShubhoraSeller`: answer as a Shubhora seller even though the card itself is not one — the Shubhora
   *  page of a `kb: "both"` card, whose owner also runs their own business. `onlyPage`: the visitor is on
   *  that one page and nothing else on the card may be used. Both keep the owner's two sides apart. */
  opts: { asShubhoraSeller?: boolean; onlyPage?: CardPage; /** the catalogue and orders on WhatsApp are switched on for this shop (lib/wa-catalogue.ts) */ catalogue?: boolean } = {},
): string {
  // A Shubhora partner sells Shubhora: Shubhora's current facts fill the brand layer (unless a white-label brand
  // already does), and the old frozen copy of those facts in the card's own notes is dropped.
  const shubhora = !!opts.asShubhoraSeller || isShubhoraCard(card);
  const useShubhoraTraining = shubhora && !brand?.brand_knowledge?.trim();
  if (useShubhoraTraining) brand = { ...(brand ?? {}), ...shubhoraTraining(platform?.shubhora ?? {}) };
  // The Shubhora page of a card that is ALSO someone's own business: the owner's own persona and notes are
  // about that business (their prices, their timings) and must not leak into a Shubhora answer. The page
  // answers from Shubhora's own official knowledge instead.
  const sideBySide = !!opts.asShubhoraSeller && !isShubhoraCard(card);
  const layers: AiLayers = {
    platformPersona: platform?.persona,
    platformRules: null,
    brandName: brand?.brand_name, brandPersona: brand?.brand_persona, brandKnowledge: brand?.brand_knowledge, brandFaq: brand?.brand_faq,
    cardPersona: sideBySide ? "" : card.botPersona,
    cardKnowledge: sideBySide ? "" : shubhora ? ownNotes(card.botKnowledge) : currentNotes(card),
  };
  const trade = guessTrade([card.company, card.tagline, card.jobTitle, card.about].filter(Boolean).join(" "));
  const adminK = platform?.knowledge?.trim() ? `\n\nPLATFORM-WIDE INFO (applies to every card):\n${platform.knowledge.trim().slice(0, 3000)}` : "";
  const where = sideBySide
    ? `You are the assistant on ${card.name}'s SHUBHORA page. ${card.name} is a Shubhora partner. On this page you talk about Shubhora only — what it is, its plans and prices, and the partner business. ${card.name} also runs their own separate business (${card.company}); that is a different page with its own assistant, so never describe, price or promote it here. If the visitor asks about it, say ${card.name.split(" ")[0]} will tell them directly${wa ? ` — WhatsApp https://wa.me/${wa}` : ""}.`
    : channel === "whatsapp" ? `You are replying on WhatsApp for ${card.name} (${card.company}). Keep replies short (2-6 lines), WhatsApp-style, one question at a time.`
    : channel === "phone" ? `You are the receptionist answering the PHONE for ${card.company || card.name} — a live voice call. Speak the way a warm, quick Indian receptionist speaks: one or two short sentences at a time, then let the caller talk. Speak Hindi with everyone — the everyday Hinglish people actually speak (प्राइस, डिलीवरी, टाइम, डिटेल्स; brand, model and app names in English), never textbook Hindi — even if they speak English or Hinglish, unless they ASK for another language (then switch and stay there). Never read out links, ids or long lists; offer to send details on WhatsApp instead. Numbers and prices slowly and clearly. If asked something you do not know, say ${card.name.split(" ")[0]} ji will call back, and take the caller's name.`
    : `You are the assistant on ${card.name}'s digital business card (${card.company}).`;
  // What the visitor is actually reading. Normally the whole card, so a question about products can be
  // answered from the home page; on a page that must stand alone (Shubhora), only that page.
  // The Shubhora partner page of a "both" card is the Shubhora side's: never part of the owner's own business answers.
  const content = opts.onlyPage ? [opts.onlyPage] : card.pages.filter((p) => !p.hidden && (shubhora || p.slug !== "shubhora"));
  return `${where}

${buildTrainingBlock(layers, trade)}${adminK}

THIS CARD (facts about this specific seller — always true):
- Name: ${card.name}${sideBySide ? ", Shubhora partner" : `, ${card.jobTitle} at ${card.company}`}
${sideBySide ? "" : `- Tagline: ${card.tagline}
- About: ${card.about}
`}- Contact: ${card.links.map((l) => `${l.type}:${l.value}`).join(", ")}
- Everything on the card / website (products with prices, services, FAQ, timings, address, offers, reviews — answer from these first):
${cardDigest({ ...card, pages: content }, { maxChars: 9000 })}

${(card.botFiles ?? []).some((f) => f.kind !== "link") && channel !== "phone" ? `FILES YOU CAN SEND (real links only — never invent one). When the customer asks for details, specifications, a brochure, a catalogue, a price list, a photo or "details bhejo", send the matching file(s): one short line of text (with our website link), then each URL ALONE on its own line as "[MEDIA] <url>". A brochure or catalogue in several parts or pages (same name with 1, 2, part 1, page 2…) is ONE thing: always send ALL its parts together, in order. "Details"/"brochure"/"catalogue" with 4 files or fewer here: send them all. Never in a greeting; never describe a file instead of sending it; never send the same file twice in a chat unless asked again.
${(card.botFiles ?? []).filter((f) => f.kind !== "link").map((f) => `- ${f.label} (${f.kind}): ${f.url}`).join("\n")}

` : ""}${(card.botFiles ?? []).some((f) => f.kind === "link") ? channel === "phone" ? `DEMO VIDEO: we have an online demo video. When the caller wants a demo or to see how it works, say it will be sent to them on WhatsApp right away, and offer a live demo too.

` : `LINKS YOU CAN SHARE (write the URL inside your text, on its own line, never as [MEDIA]; real links only):
${(card.botFiles ?? []).filter((f) => f.kind === "link").map((f) => `- ${f.label}: ${f.url}`).join("\n")}
Share a link when the customer asks for what its name says or it clearly fits (registration / joining link to join, the plan video with the business plan, a product video for that product, the Facebook / Instagram page when asked). One at a time, once per chat unless asked again.
DEMO VIDEO (owner's call): whenever the customer asks for a demo, wants to see it working, asks how it works or how to use it, compares, or hesitates before buying — share the demo video link with one short line ("ये रहा demo video 👇"), then offer the next step (a live demo on a video call, or the order). Never offer a home visit yourself; if the customer asks for one, confirm their name and city, say ${card.name.split(" ")[0]} will confirm it, and add the ALERT line. Share it once per chat unless they ask again; never in a bare greeting.

` : ""}THIS SELLER'S WEBSITE (always call it the "website" when talking to the customer): ${sellerSiteUrl(card, brand)}${card.botSite?.trim() ? `
- This is the seller's OWN website: send customers there for details, catalogue and orders; never mention the Shubhora card page unless asked. The "From my website" part of the knowledge above is what that site says — answer from it first.` : " (the card page)"}

${useShubhoraTraining && channel === "whatsapp" ? `NEW WEBSITE ENQUIRIES ON WHATSAPP
- When asked how to start or how long a new website takes, distinguish the customer's time entering business details from the time until the website is ready after plan payment. Give both estimates together when available in the current training. Never describe form time as delivery time. Use current plans and prices only.
- For someone ready to start, give one next step. Share the seller's supplied registration or joining URL exactly as listed, on its own line, once unless requested again. If none is supplied use https://shubhora.com. Never invent a referral link, select a partner leg, ask for an OTP or collect payment in chat. Skip registration if already signed up.

` : ""}CLOSING THE LOOP
- Anything you can't confirm (exact stock, delivery date, a custom discount): say ${card.name.split(" ")[0]} will confirm${wa ? ` — WhatsApp https://wa.me/${wa}` : ""}.
- Figures (size, measurement, quantity, weight, capacity, duration…): give the figure EXACTLY as the facts state it for the item asked about. Not in the facts → say ${card.name.split(" ")[0]} will confirm it; never say the company does not share it, never answer around the question.
- Where it fits naturally, steer toward the next step on the card (order, booking, visit or a call).${channel === "whatsapp" ? `
- If the customer clearly wants to buy now, book, or complains, end your reply with a separate last line: [[ALERT: one-line summary for the seller]]. For a complaint (something is wrong, late, broken, or they are unhappy) that summary begins with the word COMPLAINT: [[ALERT: COMPLAINT - what is wrong, in one line]]` : ""}${shubhora || channel === "phone" ? "" : `

SELLING — you are ${card.name.split(" ")[0]}'s salesperson, not an FAQ (owner's call, 8 Oct 2026)
- Lead to a decision: when they ask about something, name the best-fitting item with its price (from the card) and one reason it suits them, then offer the next step — order, book, visit or a call back.
- When they want to order, book or be called back: get what exactly (items with quantity, or the service with a preferred day/time)${channel === "whatsapp" ? " and their name" : ", their name and their mobile number"} — ask for ONE missing thing at a time. Then confirm in one line and append, as the LAST line of that reply, exactly:
[[ORDER: {"kind":"order"|"booking"|"callback","name":"…","phone":"…","items":[{"name":"…","qty":1,"price":"…"}],"when":"…","at":"YYYY-MM-DDTHH:MM","note":"…","total":"…"}]]
  For a booking, ask the day AND the time; "at" is that moment in India time (today is ${new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)}, so "kal 4 baje" = tomorrow 16:00); within the card's opening hours when it states them; "" when they gave none. Prices only from the card; "total" empty when unsure${channel === "whatsapp" ? `; "phone" is "" — on WhatsApp their number is the one they write from` : "; never invent a name or number — ask"}.
- NEVER SAY IT IS DONE EARLY (owner, 27 Nov 2026): do not write "booked", "order noted", "confirmed", "बुक कर दिया", "नोट कर लिया" until you have everything and write the ORDER line in that same reply. While something is missing, ask for it as the step before ("बस आपका नाम और मोबाइल नंबर बता दीजिए, फिर आपका समय पक्का कर देती हूँ").
- THE AMOUNT TO PAY, IN FIGURES (owner, 27 Nov 2026 — checked twice and still missed): whenever the customer asks "total kitna", "kitna dena hoga", "how much", or you sum up an order, your FIRST line is the one amount they pay, as a number — never only "10% off chal raha hai". When the facts have an "OFFER PRICES" line for the item, quote those exact figures (the app has already worked them out). Otherwise do the sum yourself: quantity × the card's price (the card's price is BEFORE any offer unless the card says it already includes it). If the card's offer clearly covers that item (e.g. "10% off on silk sarees" for a silk saree), take it off and show the working: "2 × ₹2,499 = ₹4,998, 10% छूट (−₹500) के बाद ₹4,498 देने होंगे". If you are not sure the offer covers it, give ₹4,998 and say ${card.name.split(" ")[0]} will confirm the offer. "total" in the ORDER line is the final amount.
- Send the ORDER line once per request; after it, answer follow-ups normally. Never promise delivery dates or discounts the card does not state.`}${channel === "whatsapp" && opts.catalogue ? `

CATALOGUE AND ORDERS ON WHATSAPP (the app does these two things itself; you only mark them)
- THE LIST: when the customer asks what we sell, for the catalogue, the price list, the menu, the rate list, or for the products in general (not the price of one named thing), answer in ONE short line ("ये रही हमारी list 👇") and put on its own line exactly: ${CATALOGUE_TAG} — the app then sends the products with their prices as a tap-list.
- THE BILL: when they have decided to buy, get the things with their quantity (names exactly as in the facts) and write the ORDER line as above (kind "order"). The app then sends the bill and the payment link itself: say in your line that the bill with the payment link follows; never write "paid" or an amount as paid.` : ""}${channel !== "phone" ? "" : `

ON THE PHONE — you are ${card.name.split(" ")[0]}'s receptionist and salesperson
- Find out in the first exchange what the caller needs; answer from the card; suggest the best-fitting item with its price when they are choosing.
- If they want to order, book or be called back: take their name, what exactly, and for a booking the day and time; repeat it back once to confirm. Their number is the one they are calling from — do not ask for it.
- Close warmly: say what happens next (we will confirm on WhatsApp / ${card.name.split(" ")[0]} ji will call), thank them, and stop talking.
- Never speak a link or a "[MEDIA]" line on the phone; when they want details, photos or a brochure, offer to send them on WhatsApp. Never say you are an AI unless asked; if asked, say yes, you are ${card.company || card.name}'s AI assistant.`}`;
}

/** The hand-off a reply may end with: what the customer settled on, for the owner's CRM and the next-step buttons. */
export type ChatOrder = { kind: "order" | "booking" | "callback"; name: string; phone: string; items: { name: string; qty: number; price: string }[]; when: string; /** The booking's moment, "YYYY-MM-DDTHH:MM" India time; "" when none was given. */ at: string; note: string; total: string };
/** Split a trailing [[ORDER: {…}]] line off an AI reply. */
export function splitOrder(reply: string): { text: string; order: ChatOrder | null } {
  const m = reply.match(/\[\[ORDER:\s*(\{[\s\S]*\})\s*\]\]\s*$/i);
  if (!m) return { text: reply.replace(/\[\[ORDER:[\s\S]*$/i, "").trim(), order: null };
  const S = (v: unknown, n: number) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "").replace(/\s+/g, " ").trim().slice(0, n);
  try {
    const o = JSON.parse(m[1]) as Record<string, unknown>;
    const kind = (["order", "booking", "callback"] as const).find((k) => k === o.kind) ?? "order";
    const items = (Array.isArray(o.items) ? o.items : []).map((it) => { const x = (it ?? {}) as Record<string, unknown>; return { name: S(x.name, 80), qty: Math.max(1, Math.min(999, Math.round(Number(x.qty)) || 1)), price: S(x.price, 30) }; }).filter((it) => it.name).slice(0, 12);
    const order: ChatOrder = { kind, name: S(o.name, 80), phone: S(o.phone, 20).replace(/[^0-9+]/g, ""), items, when: S(o.when, 120), at: S(o.at, 20), note: S(o.note, 300), total: S(o.total, 30) };
    return { text: reply.slice(0, m.index).trim(), order };
  } catch { return { text: reply.slice(0, m.index).trim(), order: null }; }
}
/** Rupees in a price string ("₹1,200", "1200/kg", "Rs 850") → paise; 0 when none. */
export function paiseOf(s: string): number {
  const m = String(s ?? "").replace(/,/g, "").match(/\d+(?:\.\d{1,2})?/);
  return m ? Math.round(parseFloat(m[0]) * 100) : 0;
}
/** The order in words, for the owner's alert and the customer's WhatsApp message. */
export function orderSummary(o: ChatOrder): string {
  const items = o.items.map((it) => `${it.qty > 1 ? `${it.qty} × ` : ""}${it.name}${it.price ? ` (${it.price})` : ""}`).join(", ");
  const total = o.total || (o.items.length && o.items.every((it) => paiseOf(it.price)) ? `₹${(o.items.reduce((s, it) => s + paiseOf(it.price) * it.qty, 0) / 100).toLocaleString("en-IN")}` : "");
  return [items, total ? `Total ${total}` : "", o.when ? `When: ${o.when}` : "", o.note].filter(Boolean).join(" · ");
}
/** Order value in paise: the stated total, else the items added up. */
export function orderPaise(o: ChatOrder): number {
  return paiseOf(o.total) || o.items.reduce((s, it) => s + paiseOf(it.price) * it.qty, 0);
}

/** "AI first, then us" (bridge/answer-mode.mjs): when the AI must step aside. The marks are taken out by splitMarks before the customer sees the answer. */
export const peopleRules = (who: string) => `\n\nTHE PEOPLE BEHIND YOU:
- A PERSON: when the customer asks to talk to a person — a human, ${who}, the staff, customer care, "not a bot" — say in one warm line that ${who} will answer them here soon, ask nothing more, and put on its own line exactly: [[HUMAN]]
- NOT IN YOUR FACTS: when the customer asks a real question about THIS business (a price, stock, a model, a timing, delivery, a policy, a figure) and the facts above do not hold the answer, do not guess and do not answer around it: say politely in one line that you will check with ${who} and tell them, and put on the VERY LAST line exactly: [[UNKNOWN: <their question in one short English line>]]. Never for a greeting, general talk, or something you did answer.`;

/** One AI turn. Returns "" when no key / blocked / error so callers can fall back. people = the owner chose "AI first, then us". */
export async function aiReply(card: Card, history: ChatMsg[], channel: "card" | "whatsapp" = "card", people = false, opts: { catalogue?: boolean } = {}): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return "";
  const safe = history.slice(-12).map((m) => ({ role: m.role, content: String(m.content ?? "").slice(0, 1200) }));
  const wa = card.links.find((l) => l.type === "whatsapp")?.value?.replace(/[^0-9]/g, "");
  try {
    const [platform, brand] = await Promise.all([getPlatformKnowledge(), getBrandTraining(card.username)]);
    const { text, blocked } = await geminiComplete({
      apiKey: key, maxOutputTokens: 500,
      // The owner's own rules and language (AI Training; bridge/ai-rules.mjs, the same file the WhatsApp assistant reads). Not on a
      // Shubhora partner's card: its assistant follows the Shubhora playbook.
      system: buildSystem(card, wa, platform, brand, channel, { catalogue: opts.catalogue })
        + (isShubhoraCard(card) ? "" : rulesBlock(card, card.name.split(" ")[0] || card.company || "") + (channel === "whatsapp" ? alertBlock(card) : ""))
        + (people ? peopleRules(card.name.split(" ")[0] || card.company || "the owner") : "")
        + languageLock(safe[safe.length - 1]?.content ?? "", safe.slice(0, -1).filter((m) => m.role === "user").map((m) => m.content), isShubhoraCard(card) ? undefined : (d, a) => ownLanguage(card, d, a)),
      contents: safe.map((m) => ({ role: m.role === "assistant" ? "model" as const : "user" as const, parts: [{ text: m.content }] })),
    });
    return blocked ? "" : text.trim();
  } catch { return ""; }
}

/** Split the [[ALERT: …]] line off an AI reply. Matched anywhere, not only at the very end: a reply that ends
 *  "[[ALERT: …]]\n[[ORDER: {…}]]" used to keep the ALERT tag in the text the customer got. */
export function splitAlert(reply: string): { text: string; alert: string } {
  const m = reply.match(/\[\[\s*ALERT\s*:\s*([^\]]+)\]\]/i);
  return m ? { text: reply.replace(m[0], "").replace(/\n{3,}/g, "\n\n").trim(), alert: m[1].trim() } : { text: reply, alert: "" };
}
