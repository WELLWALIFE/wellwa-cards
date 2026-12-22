// The gallery as albums ("programs"): every website, every design and the phone card draw their gallery from this one place
// (owner, 21 Dec 2026: "politician apne program wise, state wise update kar sake, search ka option ho, video YouTube link se —
// pehle banaya tha par miss ho jata hai, is baar aisa karo ki dobara miss na ho"). An album is the `group` its photos carry; its
// place, state, date and line live on the gallery block (`albums`, lib/types.ts GalleryAlbum). Isomorphic and pure — the API, the
// editor, the website and the tests all read the same rules. The drawing is components/gallery-browser.tsx.
import type { GalleryAlbum } from "@/lib/types";

export const ALBUM_NAME_MAX = 100;
export const ALBUM_PLACE_MAX = 60;
export const ALBUM_NOTE_MAX = 200;

/** India's states and union territories, and "Outside India": the English name is what is stored. */
export const INDIAN_STATES: { en: string; hi: string }[] = [
  { en: "Andhra Pradesh", hi: "आंध्र प्रदेश" }, { en: "Arunachal Pradesh", hi: "अरुणाचल प्रदेश" }, { en: "Assam", hi: "असम" },
  { en: "Bihar", hi: "बिहार" }, { en: "Chhattisgarh", hi: "छत्तीसगढ़" }, { en: "Goa", hi: "गोवा" }, { en: "Gujarat", hi: "गुजरात" },
  { en: "Haryana", hi: "हरियाणा" }, { en: "Himachal Pradesh", hi: "हिमाचल प्रदेश" }, { en: "Jharkhand", hi: "झारखंड" },
  { en: "Karnataka", hi: "कर्नाटक" }, { en: "Kerala", hi: "केरल" }, { en: "Madhya Pradesh", hi: "मध्य प्रदेश" },
  { en: "Maharashtra", hi: "महाराष्ट्र" }, { en: "Manipur", hi: "मणिपुर" }, { en: "Meghalaya", hi: "मेघालय" }, { en: "Mizoram", hi: "मिज़ोरम" },
  { en: "Nagaland", hi: "नागालैंड" }, { en: "Odisha", hi: "ओडिशा" }, { en: "Punjab", hi: "पंजाब" }, { en: "Rajasthan", hi: "राजस्थान" },
  { en: "Sikkim", hi: "सिक्किम" }, { en: "Tamil Nadu", hi: "तमिलनाडु" }, { en: "Telangana", hi: "तेलंगाना" }, { en: "Tripura", hi: "त्रिपुरा" },
  { en: "Uttar Pradesh", hi: "उत्तर प्रदेश" }, { en: "Uttarakhand", hi: "उत्तराखंड" }, { en: "West Bengal", hi: "पश्चिम बंगाल" },
  { en: "Andaman & Nicobar Islands", hi: "अंडमान और निकोबार" }, { en: "Chandigarh", hi: "चंडीगढ़" },
  { en: "Dadra & Nagar Haveli and Daman & Diu", hi: "दादरा नगर हवेली और दमन दीव" }, { en: "Delhi", hi: "दिल्ली" },
  { en: "Jammu & Kashmir", hi: "जम्मू और कश्मीर" }, { en: "Ladakh", hi: "लद्दाख" }, { en: "Lakshadweep", hi: "लक्षद्वीप" },
  { en: "Puducherry", hi: "पुडुचेरी" }, { en: "Outside India", hi: "विदेश" },
];
const norm = (s: string) => String(s ?? "").normalize("NFC").toLowerCase().replace(/&/g, " and ").replace(/[\s.,·|/\\_-]+/g, " ").trim();
const STATE_BY = new Map<string, string>();
for (const s of INDIAN_STATES) { STATE_BY.set(norm(s.en), s.en); STATE_BY.set(norm(s.hi), s.en); }
for (const [a, en] of [["J&K", "Jammu & Kashmir"], ["JK", "Jammu & Kashmir"], ["Jammu Kashmir", "Jammu & Kashmir"], ["New Delhi", "Delhi"], ["NCR", "Delhi"],
  ["UP", "Uttar Pradesh"], ["MP", "Madhya Pradesh"], ["HP", "Himachal Pradesh"], ["Uttaranchal", "Uttarakhand"], ["Orissa", "Odisha"], ["Pondicherry", "Puducherry"],
  ["Bengal", "West Bengal"], ["WB", "West Bengal"], ["TN", "Tamil Nadu"], ["AP", "Andhra Pradesh"], ["Abroad", "Outside India"], ["Videsh", "Outside India"]] as const) STATE_BY.set(norm(a), en);
/** A state as stored (its English name) from any way it was written; "" when it is not one. */
export function stateOf(s: string | null | undefined): string { return STATE_BY.get(norm(s ?? "")) ?? ""; }
/** The state's name for the visitor. */
export function stateName(en: string, hi: boolean): string { return hi ? INDIAN_STATES.find((s) => s.en === en)?.hi ?? en : en; }

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
/** "YYYY-MM-DD" / "YYYY-MM" / "YYYY" when the text is one (a real day), else "". */
export function cleanDate(s: string | null | undefined): string {
  const v = String(s ?? "").trim();
  const m = v.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
  if (!m) return "";
  const y = Number(m[1]), mo = m[2] ? Number(m[2]) : 0, d = m[3] ? Number(m[3]) : 0;
  if (y < 1950 || y > 2100 || (m[2] && (mo < 1 || mo > 12))) return "";
  if (m[3] && (d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate())) return "";
  return v;
}
/** "12 Mar 2026" / "12 मार्च 2026", "Mar 2026", "2026"; "" for no date. */
export function dateText(date: string | null | undefined, hi: boolean): string {
  const v = cleanDate(date);
  if (!v) return "";
  const [y, mo, d] = v.split("-");
  const mon = mo ? (hi ? MONTHS_HI : MONTHS_EN)[Number(mo) - 1] : "";
  return [d ? String(Number(d)) : "", mon, y].filter(Boolean).join(" ");
}
export const yearOf = (date: string | null | undefined) => cleanDate(date).slice(0, 4);

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n).trim() : "");
/** The album name as stored: one line, at most ALBUM_NAME_MAX letters. */
export const albumName = (s: unknown) => clip(s, ALBUM_NAME_MAX);
/** An album's details as they may be stored (the API cleans what the editor sends with this). */
export function cleanAlbum(a: Partial<Record<keyof GalleryAlbum, unknown>>): GalleryAlbum | null {
  const name = albumName(a.name);
  if (!name) return null;
  const place = clip(a.place, ALBUM_PLACE_MAX), state = stateOf(typeof a.state === "string" ? a.state : ""), date = cleanDate(typeof a.date === "string" ? a.date : "");
  const note = clip(a.note, ALBUM_NOTE_MAX), cover = typeof a.cover === "string" && /^(https:\/\/|\/)/.test(a.cover) && a.cover.length <= 500 ? a.cover : "";
  return { name, ...(place ? { place } : {}), ...(state ? { state } : {}), ...(date ? { date } : {}), ...(note ? { note } : {}), ...(cover ? { cover } : {}) };
}
/** Two album names are the same album when they read the same (case and spaces aside). */
export const sameAlbum = (a: string, b: string) => norm(a) === norm(b);

export type GalleryItemIn = { url?: string; label?: string; group?: string; video?: string | boolean };
export type ProgramItem = { url: string; label: string; video: boolean };
export type Program = {
  /** The album name exactly as its photos carry it; "" for the photos in no album. */
  key: string;
  name: string; place: string; state: string; date: string; note: string; cover: string;
  items: ProgramItem[]; photos: number; videos: number;
  /** Its address on the page (#p-<slug>), unique on the page. */
  slug: string;
};
type BlockLike = { kind?: string; title?: string; images?: GalleryItemIn[]; albums?: GalleryAlbum[]; order?: string };

/** The owner asked for the oldest first (the gallery's own switch, CardBlock.order). Not asked = the newest album and photo first
 *  (owner, 23 Dec 2026, on jaidevrajwal.com: "jo album pehle bani thi wo pehle hi hai … nayi wali sabse upar dikhni chahiye"). */
export const galleryOldFirst = (blocks: BlockLike[]) => blocks.some((b) => b.kind === "gallery" && b.order === "old");

/** The photos and album details of a card's gallery blocks. With more than one gallery and no album names, each gallery's own
 *  title is its album (as the Premium Gallery page always did). */
export function galleryInput(blocks: BlockLike[]): { items: GalleryItemIn[]; albums: GalleryAlbum[] } {
  const gs = blocks.filter((b) => b.kind === "gallery");
  const items: GalleryItemIn[] = [];
  const albums: GalleryAlbum[] = [];
  const seen = new Set<string>();
  for (const b of gs) {
    for (const im of b.images ?? []) {
      if (!im?.url || seen.has(im.url)) continue;
      seen.add(im.url);
      const group = (im.group ?? "").trim() || (gs.length > 1 ? (b.title ?? "").trim() : "");
      items.push({ url: im.url, label: (im.label ?? "").trim(), group, ...(im.video ? { video: im.video } : {}) });
    }
    for (const a of b.albums ?? []) if (a?.name && !albums.some((x) => sameAlbum(x.name, a.name))) albums.push(a);
  }
  return { items, albums };
}

export const slugOf = (name: string) => norm(name).replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "album";

/** The gallery as programs, in the order visitors see them: dated albums by their date (newest date first), then the albums with no
 *  date, and the photos in no album last. Albums with no date and the photos inside every album are newest-added first; `oldFirst`
 *  keeps them in the order they were added. An album with no photo is left out. */
export function programsOf(items: GalleryItemIn[], albums: GalleryAlbum[] = [], oldFirst = false): Program[] {
  const byKey = new Map<string, Program>();
  const order: Program[] = [];
  for (const im of items) {
    if (!im.url) continue;
    const key = (im.group ?? "").trim();
    const k = norm(key);
    let p = byKey.get(k);
    if (!p) {
      const a = key ? albums.find((x) => sameAlbum(x.name, key)) : undefined;
      p = { key, name: key, place: a?.place ?? "", state: stateOf(a?.state), date: cleanDate(a?.date), note: a?.note ?? "", cover: a?.cover ?? "", items: [], photos: 0, videos: 0, slug: "" };
      byKey.set(k, p); order.push(p);
    }
    const video = !!im.video;
    p.items.push({ url: im.url, label: (im.label ?? "").trim(), video });
    if (video) p.videos++; else p.photos++;
  }
  if (!oldFirst) { order.reverse(); for (const p of order) p.items.reverse(); }
  for (const p of order) if (!p.items.some((i) => i.url === p.cover)) p.cover = p.items.find((i) => !i.video)?.url ?? p.items[0]?.url ?? "";
  const named = order.filter((p) => p.key);
  const dated = named.filter((p) => p.date).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const out = [...dated, ...named.filter((p) => !p.date), ...order.filter((p) => !p.key)];
  const used = new Set<string>();
  for (const p of out) {
    const base = p.key ? slugOf(p.key) : "more";
    let s = base, n = 2;
    while (used.has(s)) s = `${base}-${n++}`;
    used.add(s); p.slug = s;
  }
  return out;
}

export type ProgramFilter = { q?: string; state?: string; year?: string; kind?: "" | "photo" | "video" };
/** Every word typed is found somewhere in the program — its name, place, state (either language), date, line or a photo's caption —
 *  in the stored words or the visitor's translation of them (`tr`). */
export function programMatches(p: Program, f: ProgramFilter, tr: (s: string) => string = (s) => s): boolean {
  if (f.state && p.state !== f.state) return false;
  if (f.year && yearOf(p.date) !== f.year) return false;
  if (f.kind === "video" && !p.videos) return false;
  if (f.kind === "photo" && !p.photos) return false;
  const words = norm(f.q ?? "").split(" ").filter(Boolean);
  if (!words.length) return true;
  const own = [p.name, p.place, p.note, ...p.items.map((i) => i.label)].filter(Boolean);
  const hay = norm([...own, ...own.map(tr), p.state, stateName(p.state, true), dateText(p.date, false), dateText(p.date, true)].join(" "));
  return words.every((w) => hay.includes(w));
}

/** The states, years and kinds there are to filter by (each only when there is a choice to make). */
export function programFacets(list: Program[]): { states: [string, number][]; years: [string, number][]; both: boolean } {
  const count = (keys: string[]) => { const m = new Map<string, number>(); for (const k of keys) if (k) m.set(k, (m.get(k) ?? 0) + 1); return [...m.entries()]; };
  const states = count(list.map((p) => p.state)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const years = count(list.map((p) => yearOf(p.date))).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  const both = list.some((p) => p.videos) && list.some((p) => p.photos);
  return { states: states.length >= 2 ? states : [], years: years.length >= 2 ? years : [], both };
}

/** True when the gallery is drawn as programs (search, filters, album cards): it has an album, or a video. A few loose photos keep
 *  the design's own picture wall. */
export const asPrograms = (items: GalleryItemIn[]) => items.some((i) => i.url && ((i.group ?? "").trim() || i.video));
