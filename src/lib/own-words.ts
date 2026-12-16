// What the owner really said, kept apart from what the AI or an older set-up made up (owner's new-user test, 16 Dec 2026):
//   ownItemsOnly()     a shop's or eatery's list of things it sells: only names the owner's own words back — no "Kaju Katli" or
//                      "Motichoor Ladoo" that the owner never gave (the Kitchen design prints every service as a dish on the menu).
//   aboutNamesOther()  an About that welcomes visitors to ANOTHER business ("Welcome to Meri Apni Dukan…" after the name became
//                      "Hariom Sweets"): it is an old draft, not the owner's words for this business.
//
// Isomorphic: no 'use client', no 'server-only'.

/** Words that say nothing about WHAT is sold ("fresh", "and", "our"…): a name made only of them is judged by its other words. */
const FILLER = new Set([
  "and", "or", "the", "a", "an", "of", "for", "with", "in", "on", "to", "by", "our", "your", "all", "any", "more", "other", "&",
  "fresh", "daily", "special", "best", "new", "home", "made", "pure", "real", "range", "items", "item", "variety", "varieties", "assorted",
  "classic", "traditional", "premium", "quality", "homemade", "hand", "handmade", "local", "famous", "signature",
]);
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
/** "Kaju-Katli's" → ["kaju", "katli"]: the words of a name, any script (Hindi too), with a plural / possessive "s" taken off. */
const wordsOf = (s: string) => norm(s).split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length >= 2).map((w) => (w.length > 3 ? w.replace(/'?s$/, "") : w));

/** True when every word of `name` that names a thing (not FILLER) is found in the owner's own words: "Rasgulla" when they said
 *  "Famous for Ghewar, Rasgulla"; "Festival gift boxes" when they ticked "Festival & gift boxes". "Kaju Katli" with no "kaju" anywhere
 *  in what they said is not backed. A name with no such word at all ("Fresh daily") is backed. */
export function backedByOwner(name: string, ownWords: string): boolean {
  const have = new Set(wordsOf(ownWords));
  return wordsOf(name).filter((w) => !FILLER.has(w)).every((w) => have.has(w));
}

/** The items whose names the owner's own words back (see backedByOwner), in their order. */
export function ownItemsOnly<T extends { name: string }>(items: T[], ownWords: string): T[] {
  return items.filter((x) => backedByOwner(x.name, ownWords));
}

/** True when the About welcomes visitors to a business other than `business` — the opening "Welcome to <name>" of a draft written for
 *  an earlier name. Only that opening is read: anything the owner wrote in their own way is never judged here. */
export function aboutNamesOther(about: string, business: string): boolean {
  const m = /^\s*(?:welcome to|स्वागत है)\s+(.{2,60}?)(?:\s+(?:in|at|—|-|में)\s|[,.!।]|$)/i.exec(about ?? "");
  if (!m || !business.trim()) return false;
  const key = (s: string) => wordsOf(s).join(" ");
  const said = key(m[1]), now = key(business);
  return !!said && !!now && !said.includes(now) && !now.includes(said);
}
