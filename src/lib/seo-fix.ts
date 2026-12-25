// "Make my website easier to find on Google", told to the AI Manager: what it can fill in by itself. By rule, from what the owner already
// gave in Setup: the city, the type of business, the areas. By the AI, only words: the title and the description Google shows, when the
// owner wrote none. It never writes over anything that is filled, and never writes the About (that is the owner's own account of the
// business: it asks for it instead). Rules and words only; the reading and the saving are in gm-tell-server.ts. Isomorphic.
import type { Card } from "@/lib/types";

export type SeoFacts = { business: string; trade: string; city: string; areas: string[]; reach: "local" | "india" | "online" };
export type SeoSet = { city?: string; category?: string; areas?: string[]; seoTitle?: string; seoDescription?: string };
export type SeoLeft = "about" | "items";

const t = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const filled = (v: unknown) => t(v, 10).length > 0;

/** What is empty on the website and can be filled from Setup; which words are missing; and what only the owner can give. */
export function seoGaps(card: Card, f: SeoFacts, items: number): { set: SeoSet; needTitle: boolean; needDesc: boolean; left: SeoLeft[] } {
  const seo = card.seo ?? {}, set: SeoSet = {};
  const city = t(f.city, 60), trade = t(f.trade, 60);
  if (!filled(seo.city) && city) set.city = city;
  if (!filled(seo.category) && trade && trade.toLowerCase() !== "other") set.category = trade;
  if (!(seo.areas ?? []).some(filled)) {
    const areas = [...new Set(f.areas.map((a) => t(a, 40)).filter(Boolean))].slice(0, 12);
    const got = areas.length ? areas : f.reach === "india" ? ["All India"] : f.reach === "online" ? ["Online", "Worldwide"] : city || filled(seo.city) ? [city || t(seo.city, 60)] : [];
    if (got.length) set.areas = got;
  }
  return { set, needTitle: !filled(card.seoTitle), needDesc: !filled(card.seoDescription), left: [...(t(card.about, 2000).length < 80 ? ["about" as const] : []), ...(items < 3 ? ["items" as const] : [])] };
}
/** The AI's two lines, checked: a title of 15 to 65 characters that names the business, a description of 70 to 160. Anything else is dropped. */
export function cleanSeoWords(raw: unknown, business: string): { title: string; description: string } {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const title = t(o.title, 200), description = t(o.description, 400), name = t(business, 80).toLowerCase();
  return { title: title.length >= 15 && title.length <= 65 && (!name || title.toLowerCase().includes(name.split(" ")[0])) ? title : "",
    description: description.length >= 70 && description.length <= 160 ? description : "" };
}
/** The website with the gaps filled: only what is still empty is written. changed = anything was. */
export function applySeo(card: Card, set: SeoSet): { card: Card; changed: boolean } {
  const seo = { ...(card.seo ?? {}) }, out: Card = { ...card };
  let changed = false;
  if (set.city && !filled(seo.city)) { seo.city = set.city; changed = true; }
  if (set.category && !filled(seo.category)) { seo.category = set.category; changed = true; }
  if (set.areas?.length && !(seo.areas ?? []).some(filled)) { seo.areas = set.areas; changed = true; }
  if (set.seoTitle && !filled(card.seoTitle)) { out.seoTitle = set.seoTitle; changed = true; }
  if (set.seoDescription && !filled(card.seoDescription)) { out.seoDescription = set.seoDescription; changed = true; }
  if (changed) out.seo = seo;
  return { card: out, changed };
}
/** The card's lines: each thing it will fill in. */
export function seoLines(set: SeoSet, hi: boolean): string[] {
  const L = (h: string, e: string, v: string) => `${hi ? h : e}: “${v}”`;
  return [...(set.city ? [L("शहर", "City", set.city)] : []), ...(set.category ? [L("काम का प्रकार", "Type of business", set.category)] : []), ...(set.areas ? [L("सेवा के इलाक़े", "Areas served", set.areas.join(", "))] : []),
    ...(set.seoTitle ? [L("Google पर दिखने वाला शीर्षक", "The title Google shows", set.seoTitle)] : []), ...(set.seoDescription ? [L("Google पर दिखने वाला परिचय", "The description Google shows", set.seoDescription)] : [])];
}
export function seoLeftLines(left: SeoLeft[], hi: boolean): string[] {
  return left.map((k) => k === "about"
    ? (hi ? "‘हमारे बारे में’ छोटा है। दो-तीन वाक्यों में बताएँ कि आपका बिज़नेस क्या करता है; मैं लिख दूँगा। यह मैं ख़ुद नहीं गढ़ता।" : "The About text is short. Tell me in two or three sentences what your business does and I will write it down. I do not make it up myself.")
    : (hi ? "वेबसाइट पर 3 से कम products या services हैं: Google को दिखाने के लिए कम से कम 3 जोड़ें।" : "The website has fewer than 3 products or services: add at least 3 for Google to show."));
}
