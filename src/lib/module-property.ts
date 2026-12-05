// Website modules C — Property listing (docs/website-framework.md, round 7 "Modules C", 5 Dec 2026). No new storage: the listings are
// the OWNER's own items (ProductItem) whose Details rows (`specs`, "Label: value" in the product form) say what a listing is — Type,
// BHK, Area, Locality, Status, in English or Hindi. An item with none of these rows is not a listing. The switch is
// `card.site.modules.property` ({ on }, lib/site-modules.ts). Read here by pure functions; drawn by components/site-adv/mod-property.tsx.
// Nothing is made up: a value the owner did not write is left out, a price not written is "on request", and the filters only offer
// what the listings themselves carry. Pure module.
import type { ProductItem } from "@/lib/types";

export type PropKind = "flat" | "plot" | "shop" | "house" | "office";
export type PropStatus = "ready" | "uc";
export type BudgetKey = "u25" | "25-50" | "50-100" | "100-200" | "200+" | "rent";

export type Listing = {
  name: string;
  /** The kind for the filter ("" = the owner's type is none of the five) and the owner's own word for it ("" = not written). */
  kind: PropKind | ""; kindText: string;
  /** Bedrooms for the filter (0 = not written / not a home) and the owner's own words ("3 BHK"). */
  bhk: number; bhkText: string;
  /** As the owner wrote them ("1,450 sq ft", "Sector 4"); "" = not written. */
  area: string; locality: string;
  status: PropStatus | ""; statusText: string;
  /** The price as written ("" = on request); its value in rupees (null = not one plain amount); a monthly rent. */
  price: string; rupees: number | null; rent: boolean; budget: BudgetKey | "";
  photos: string[]; desc: string; badge: string;
};

/* ---------------- what a Details row is ---------------- */

const LBL = {
  kind: /^(type|property type|kind|property|unit type|प्रकार|टाइप|किस्म|प्रॉपर्टी)$/i,
  bhk: /^(bhk|b\.h\.k\.?|bedrooms?|beds?|rooms?|configuration|config|बीएचके|कमरे|बेडरूम)$/i,
  area: /^(area|size|plot size|plot area|carpet area|carpet|built[- ]?up( area)?|super( built[- ]?up)? area|super area|covered area|क्षेत्रफल|एरिया|साइज़?|रकबा|नाप)$/i,
  locality: /^(locality|location|sector|colony|society|project|address|place|area name|लोकेशन|इलाका|स्थान|जगह|सेक्टर|कॉलोनी|सोसाइटी|पता)$/i,
  status: /^(status|possession|construction status|स्थिति|पज़ेशन|पजेशन|कब्ज़ा|कब्जा)$/i,
};
type Field = keyof typeof LBL;
const clean = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");
/** "BHK:", "Area (sq ft)", "प्रकार -" → the bare label. */
const bareLabel = (s: string) => clean(s).replace(/\s*\(.*\)\s*$/, "").replace(/[\s:.\-–—]+$/, "");
const fieldOf = (label: string): Field | "" => {
  const l = bareLabel(label);
  for (const k of Object.keys(LBL) as Field[]) if (LBL[k].test(l)) return k;
  return "";
};

/** The owner's word for the type → one of the five kinds (for the filter), or "". */
export function kindOf(text: string): PropKind | "" {
  const t = clean(text).toLowerCase();
  if (!t) return "";
  if (/(office|ऑफ़िस|ऑफिस|दफ़्तर|दफ्तर)/.test(t)) return "office";
  if (/(shop|showroom|booth|kiosk|retail|दुकान|शोरूम)/.test(t)) return "shop";
  if (/(plot|land|\bplot|प्लॉट|प्लाट|ज़मीन|जमीन|भूखंड)/.test(t)) return "plot";
  if (/(flat|apartment|\bapt\b|penthouse|studio|\brk\b|builder floor|floor|फ़्लैट|फ्लैट|अपार्टमेंट)/.test(t)) return "flat";
  if (/(house|villa|kothi|bungalow|duplex|row house|मकान|घर|कोठी|विला|बंगला)/.test(t)) return "house";
  return "";
}

/** "3 BHK", "3", "3BHK + study", "तीन"? — only digits are read: 1–9, else 0. "1 RK" counts as 1. */
export function bhkOf(text: string): number {
  const m = /(?:^|\D)([1-9])\s*(?:\.5)?\s*(?:bhk|b\s*h\s*k|rk|bed|बीएचके|कमरे)?/i.exec(clean(text));
  return m ? Number(m[1]) : 0;
}

/** Ready to move / under construction from the owner's words, or "" when it says neither. */
export function statusOf(text: string): PropStatus | "" {
  const t = clean(text).toLowerCase();
  if (/(under[\s-]*construction|\bu\/?c\b|upcoming|new launch|pre[\s-]*launch|possession (in|by)|निर्माणाधीन|बन रह|अंडर)/.test(t)) return "uc";
  if (/(ready|move[\s-]*in|possession now|immediate|तैयार|रेडी)/.test(t)) return "ready";
  return "";
}

/* ---------------- the price ---------------- */

/** A price that asks to be asked: "On request", "Call", "पूछें". */
const ASK = /(request|call|ask|contact|enquire|enquiry|पूछें|संपर्क|कॉल)/i;
const RENT = /(\/\s*(month|mo|m)\b|per\s*month|\bp\.?\s*m\.?\b|monthly|\brent\b|महीना|माह|मासिक|किराया)/i;

/** The rupees in one written price — "₹45 lakh", "45 L", "1.2 Cr", "₹ 45,00,000", "1.25 करोड़", "₹18,000 / month" — or null when it is
 *  not one plain amount (a range "45–50 lakh", "on request", nothing). */
export function rupeesOf(text: string): number | null {
  const t = clean(text).replace(/(?:₹|rs\.?|inr)\s*/gi, "").replace(/\bonwards\b|से शुरू|onward/gi, "").trim();
  if (!t || ASK.test(t)) return null;
  // (No \b: it does not see the edge of a Hindi word.)
  const m = /^(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr|lakhs?|lacs?|l|thousand|k|करोड़|करोड|लाख|हज़ार|हजार)?(?![a-z])\.?/i.exec(t);
  if (!m) return null;
  const rest = t.slice(m[0].length);
  if (/^\s*[-–—]\s*\d/.test(rest) || /^\s*(to|से)\s*\d/i.test(rest)) return null;   // a range is not one amount
  const n = Number(m[1].replace(/,/g, ""));
  if (!isFinite(n) || n <= 0) return null;
  const u = (m[2] ?? "").toLowerCase();
  const mult = /^(cr|crores?|करोड़|करोड)$/.test(u) ? 1e7 : /^(lakhs?|lacs?|lac|l|लाख)$/.test(u) ? 1e5 : /^(k|thousand|हज़ार|हजार)$/.test(u) ? 1e3 : 1;
  return Math.round(n * mult);
}

export const BUDGETS: BudgetKey[] = ["u25", "25-50", "50-100", "100-200", "200+", "rent"];
const L = 1e5;
/** The budget band of a price in rupees (sale) — or "rent" for a monthly rent. */
export function budgetOf(rupees: number | null, rent: boolean): BudgetKey | "" {
  if (rent) return "rent";
  if (rupees == null) return "";
  return rupees < 25 * L ? "u25" : rupees < 50 * L ? "25-50" : rupees < 100 * L ? "50-100" : rupees < 200 * L ? "100-200" : "200+";
}
/** A budget chip's words, in lakhs and crores. */
export function budgetLabel(k: BudgetKey, hi: boolean): string {
  const lakh = hi ? "लाख" : "lakh", cr = hi ? "करोड़" : "crore";
  switch (k) {
    case "u25": return hi ? `₹25 ${lakh} से कम` : `Under ₹25 ${lakh}`;
    case "25-50": return `₹25–50 ${lakh}`;
    case "50-100": return `₹50 ${lakh}–1 ${cr}`;
    case "100-200": return `₹1–2 ${cr}`;
    case "200+": return `₹2 ${cr} +`;
    case "rent": return hi ? "किराए पर" : "On rent";
  }
}

/* ---------------- an item → a listing ---------------- */

/** One of the owner's items read as a listing, or null when none of its Details rows says Type / BHK / Area / Locality / Status. */
export function listingOf(it: ProductItem | null | undefined): Listing | null {
  if (!it || it.sample || !clean(it.name)) return null;
  const got: Partial<Record<Field, string>> = {};
  for (const r of it.specs ?? []) {
    let f = fieldOf(r?.label ?? "");
    const v = clean(r?.value);
    // "Area: Sector 4" is where it is, not how big: an area without a number is the locality.
    if (f === "area" && !/\d/.test(v)) f = "locality";
    if (f && v && !got[f]) got[f] = v.slice(0, 60);
  }
  if (!Object.keys(got).length) return null;
  const name = clean(it.name);
  const kindText = got.kind ?? "";
  // The kind and the bedrooms for the filters: the owner's row, else the owner's own name or category ("3 BHK Flat in Sector 4").
  const kind = kindOf(kindText) || kindOf(clean(it.category)) || kindOf(name);
  const bhk = got.bhk ? bhkOf(got.bhk) : (kind === "flat" || kind === "house" ? bhkOf(/\d\s*(bhk|rk)/i.exec(name)?.[0] ?? "") : 0);
  const bhkText = got.bhk ? (/^\d$/.test(got.bhk) ? `${got.bhk} BHK` : got.bhk) : "";
  const written = clean(it.price) || clean(it.mrp);
  const price = written && !ASK.test(written) ? written : "";
  const rent = !!price && RENT.test(price);
  const rupees = price ? rupeesOf(price.replace(RENT, "")) : null;
  const photos = [...(it.images ?? []), ...(it.imageUrl ? [it.imageUrl] : [])].map(clean).filter((u, i, a) => u && a.indexOf(u) === i);
  return {
    name, kind, kindText, bhk, bhkText, area: got.area ?? "", locality: got.locality ?? "",
    status: statusOf(got.status ?? ""), statusText: got.status ?? "",
    price, rupees, rent, budget: budgetOf(rupees, rent), photos, desc: clean(it.desc), badge: clean(it.badge),
  };
}

export const LISTINGS_MAX = 24;
/** The owner's items that are listings, each name once, in the owner's order (at most 24). */
export function listingsOf(items: ProductItem[]): Listing[] {
  const out: Listing[] = [];
  for (const it of items) {
    const l = listingOf(it);
    if (l && !out.some((o) => o.name.toLowerCase() === l.name.toLowerCase())) out.push(l);
    if (out.length >= LISTINGS_MAX) break;
  }
  return out;
}

/* ---------------- the filters ---------------- */

export type PropFilter = { kind: PropKind | ""; bhk: number; budget: BudgetKey | "" };
export const NO_FILTER: PropFilter = { kind: "", bhk: 0, budget: "" };
/** "4+ BHK" stands for four and more. */
export const BHK_TOP = 4;
const bhkBand = (n: number) => Math.min(n, BHK_TOP);

/** Does a listing pass the filter? A listing without the value asked for (a plot has no BHK) does not. */
export function matches(l: Listing, f: PropFilter): boolean {
  if (f.kind && l.kind !== f.kind) return false;
  if (f.bhk && bhkBand(l.bhk) !== f.bhk) return false;
  if (f.budget && l.budget !== f.budget) return false;
  return true;
}

export type Chip<V> = { value: V; label: string };
export type PropChips = { kind: Chip<PropKind>[]; bhk: Chip<number>[]; budget: Chip<BudgetKey>[] };
const KINDS: PropKind[] = ["flat", "house", "plot", "shop", "office"];
const KIND_WORDS: Record<PropKind, [string, string]> = { flat: ["Flats", "फ़्लैट"], house: ["Houses", "मकान"], plot: ["Plots", "प्लॉट"], shop: ["Shops", "दुकानें"], office: ["Offices", "ऑफ़िस"] };
export const kindLabel = (k: PropKind, hi: boolean) => KIND_WORDS[k][hi ? 1 : 0];

/** The chips each filter offers: only values the listings carry, and a filter only when it has two or more to choose between
 *  (one choice filters nothing). */
export function chipsOf(list: Listing[], hi: boolean): PropChips {
  const kinds = KINDS.filter((k) => list.some((l) => l.kind === k));
  const bhks = [1, 2, 3, BHK_TOP].filter((n) => list.some((l) => l.bhk && bhkBand(l.bhk) === n));
  const budgets = BUDGETS.filter((b) => list.some((l) => l.budget === b));
  return {
    kind: kinds.length > 1 ? kinds.map((k) => ({ value: k, label: kindLabel(k, hi) })) : [],
    bhk: bhks.length > 1 ? bhks.map((n) => ({ value: n, label: n === BHK_TOP ? `${BHK_TOP}+ BHK` : `${n} BHK` })) : [],
    budget: budgets.length > 1 ? budgets.map((b) => ({ value: b, label: budgetLabel(b, hi) })) : [],
  };
}

/** The WhatsApp line of a site visit for one listing (BookTime's own fallback words are used when it opens WhatsApp itself). */
export const visitService = (l: Listing, hi: boolean) => `${hi ? "साइट विज़िट" : "Site visit"} — ${l.name}`;
