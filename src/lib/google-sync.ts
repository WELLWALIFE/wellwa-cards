// "Sync from Google" (docs/website-framework.md, round 6 — Google): the owner's Google Business profile's hours, photos and recent
// reviews brought into the card's OWN fields — the hours block, the gallery, the testimonials (marked source "google"). Pure, so the
// editor can show what will change and the owner says yes before anything is saved (components/poster/google-sync.tsx).
// Nothing here talks to Google: app/api/google/sync reads the profile; this file only compares and applies.
import type { Card, CardBlock, CardPage, GalleryImage, HoursRow, TestimonialItem } from "@/lib/types";

export type GTimeLite = { hours?: number; minutes?: number };
export type GPeriodLite = { openDay: string; openTime?: GTimeLite; closeDay: string; closeTime?: GTimeLite };
export type SyncPhoto = { id: string; url: string };
export type SyncReview = { id: string; name: string; text: string; rating: number; when: string };
/** What the route read from Google (app/api/google/sync). Each part is null when Google did not give it (not approved, failed). */
export type GoogleSnapshot = { periods: GPeriodLite[] | null; photos: SyncPhoto[] | null; reviews: SyncReview[] | null; rating: number | null; count: number };

const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();

/** 9:30 → "9:30 am", 0:00 → "12 am", 13:00 → "1 pm". */
function clock(t?: GTimeLite): string {
  const h = Math.max(0, Math.min(24, Number(t?.hours ?? 0))) % 24, m = Math.max(0, Math.min(59, Number(t?.minutes ?? 0)));
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

/** Google's opening periods → the card's hours rows, days with the same times joined ("Mon – Sat" · "10 am – 8 pm", "Sun" · "Closed").
 *  The rows read back through seo.ts openingHours (day names and "am/pm – am/pm" it understands). Empty list in → no rows. */
export function hoursFromPeriods(periods: GPeriodLite[]): HoursRow[] {
  if (!Array.isArray(periods) || !periods.length) return [];
  const byDay: string[][] = DAYS.map(() => []);
  for (const p of periods) {
    const i = DAYS.indexOf(String(p?.openDay ?? "").toUpperCase());
    if (i < 0) continue;
    const allDay = !p.openTime?.hours && !p.openTime?.minutes && (p.closeTime?.hours === 24 || (DAYS.indexOf(String(p.closeDay).toUpperCase()) === (i + 1) % 7 && !p.closeTime?.hours && !p.closeTime?.minutes));
    byDay[i].push(allDay ? "Open 24 hours" : `${clock(p.openTime)} – ${clock(p.closeTime)}`);
  }
  const times = byDay.map((spans) => (spans.length ? spans.join(", ") : "Closed"));
  const rows: HoursRow[] = [];
  let start = 0;
  for (let i = 1; i <= 7; i++) {
    if (i < 7 && times[i] === times[start]) continue;
    rows.push({ day: i - 1 === start ? SHORT[start] : `${SHORT[start]} – ${SHORT[i - 1]}`, time: times[start] });
    start = i;
  }
  return rows;
}

/** A Google review's own words: the original when Google added a translation. */
export function reviewWords(comment: string): string {
  const c = String(comment ?? "");
  const orig = c.split(/\(Original\)/i);
  const text = orig.length > 1 ? orig[orig.length - 1] : c.split(/\(Translated by Google\)/i)[0];
  return clean(text).slice(0, 600);
}

const visible = (card: Card) => card.pages.filter((p) => !p.hidden);
const firstBlock = <K extends CardBlock["kind"]>(card: Card, kind: K) => {
  for (const p of visible(card)) for (const b of p.blocks) if (b.kind === kind) return { page: p, block: b as Extract<CardBlock, { kind: K }> };
  return null;
};
const sameHours = (a: HoursRow[], b: HoursRow[]) => JSON.stringify(a.map((r) => [clean(r.day), clean(r.time)])) === JSON.stringify(b.map((r) => [clean(r.day), clean(r.time)]));
const reviewKey = (r: { name: string; text: string }) => `${clean(r.name).toLowerCase()}|${clean(r.text).toLowerCase().slice(0, 60)}`;

export type SyncPlan = {
  /** The new hours, with what the card says now; null = Google gave none, or they are the same. */
  hours: { before: HoursRow[]; after: HoursRow[] } | null;
  /** Up to 10 photos not on the card yet. */
  photos: SyncPhoto[];
  /** Recent reviews with words, not on the card yet (up to 10). */
  reviews: SyncReview[];
};

/** What "Sync from Google" would change on this card — shown to the owner before anything is saved. */
export function syncPlan(card: Card, snap: GoogleSnapshot): SyncPlan {
  const nowHours = firstBlock(card, "hours")?.block.rows ?? [];
  const after = snap.periods ? hoursFromPeriods(snap.periods) : [];
  const hours = after.length && !sameHours(nowHours, after) ? { before: nowHours, after } : null;
  const have = new Set(visible(card).flatMap((p) => p.blocks).flatMap((b) => (b.kind === "gallery" ? b.images.map((i) => i.url ?? "") : b.kind === "image" || b.kind === "carousel" ? b.images.map((i) => i.url) : [])).filter(Boolean));
  const photos = (snap.photos ?? []).filter((p) => /^https:\/\//.test(p.url) && !have.has(p.url)).slice(0, 10);
  const known = new Set(visible(card).flatMap((p) => p.blocks).flatMap((b) => (b.kind === "testimonials" ? b.items.filter((i) => !i.sample).map(reviewKey) : [])));
  const reviews = (snap.reviews ?? [])
    .map((r) => ({ ...r, name: clean(r.name).slice(0, 60) || "Google user", text: reviewWords(r.text) }))
    .filter((r) => r.text && Number.isInteger(r.rating) && r.rating >= 1 && r.rating <= 5 && !known.has(reviewKey(r)))
    .slice(0, 10);
  return { hours, photos, reviews };
}

export type SyncTake = { hours: boolean; photos: string[]; reviews: string[] };
export const nothingToSync = (p: SyncPlan) => !p.hours && !p.photos.length && !p.reviews.length;

/** The page a new block goes on: the one holding the location (contact), else the home page. */
function homeFor(card: Card, kind: "hours" | "gallery" | "testimonials"): CardPage | undefined {
  const v = visible(card);
  if (kind === "hours") return v.find((p) => p.blocks.some((b) => b.kind === "location")) ?? v[0];
  return v[0];
}

/** The card with the owner's picks put in its own fields. Nothing picked → the same card. `stamp` makes new block ids unique. */
export function applySync(card: Card, plan: SyncPlan, take: SyncTake, stamp = Date.now()): Card {
  const hi = card.language === "hi";
  let pages = card.pages.map((p) => ({ ...p, blocks: [...p.blocks] }));
  const next = (): Card => ({ ...card, pages });
  const put = (kind: "hours" | "gallery" | "testimonials", make: () => CardBlock, change: (b: CardBlock) => CardBlock) => {
    const cur = firstBlock(next(), kind);
    if (cur) { pages = pages.map((p) => (p.slug === cur.page.slug ? { ...p, blocks: p.blocks.map((b) => (b.id === cur.block.id ? change(b) : b)) } : p)); return; }
    const target = homeFor(next(), kind);
    if (!target) return;
    pages = pages.map((p) => (p.slug === target.slug ? { ...p, blocks: [...p.blocks, make()] } : p));
  };
  if (take.hours && plan.hours) {
    const rows = plan.hours.after;
    put("hours", () => ({ id: `g-hours-${stamp}`, kind: "hours", title: hi ? "खुलने का समय" : "Opening hours", rows }), (b) => ({ ...b, rows } as CardBlock));
  }
  const pics: GalleryImage[] = plan.photos.filter((p) => take.photos.includes(p.id)).map((p) => ({ url: p.url, color: "#e5e7eb", label: "" }));
  if (pics.length) put("gallery", () => ({ id: `g-gallery-${stamp}`, kind: "gallery", title: hi ? "फ़ोटो" : "Photos", images: pics }), (b) => ({ ...b, images: [...(b as Extract<CardBlock, { kind: "gallery" }>).images, ...pics] } as CardBlock));
  const revs: TestimonialItem[] = plan.reviews.filter((r) => take.reviews.includes(r.id)).map((r) => ({ name: r.name, text: r.text, rating: r.rating, source: "google" as const }));
  // Real reviews take the place of the build's placeholders (they were only ever shown to the owner).
  if (revs.length) put("testimonials", () => ({ id: `g-reviews-${stamp}`, kind: "testimonials", title: hi ? "ग्राहकों की राय" : "What customers say", items: revs }), (b) => ({ ...b, items: [...revs, ...(b as Extract<CardBlock, { kind: "testimonials" }>).items.filter((i) => !i.sample)] } as CardBlock));
  return next();
}
