// Website modules C — Portfolio (photographer, designer, architect; docs/website-framework.md "Modules C — Portfolio", 5 Dec 2026).
// No new photo storage: the gallery's albums ARE the projects — every photo carries the album heading it is grouped under
// (GalleryImage.group, set in the editor's Photos), one project per album, its cover the album's first photo. Only the owner's extra
// words per album are stored, as `card.site.modules.portfolio` = { on, projects: [{ group, client?, place?, year?, line? }] }
// (cleaned on Save by lib/site-modules.ts cleanModules → cleanPortfolio). An album with fewer than 2 photos is left out; with no album
// that qualifies nothing is drawn. Nothing is made up: a fact the owner did not type is not drawn. Pure module.
import type { Card, CardBlock, GalleryImage } from "@/lib/types";

export type PortfolioProject = { group: string; client?: string; place?: string; year?: string; line?: string };
export type PortfolioModule = { on: boolean; projects: PortfolioProject[] };

/** The most albums whose words are kept (an album without words is still drawn — its words are just empty). */
export const PORTFOLIO_MAX = 24;
/** A project's photos in its sheet (the album may hold more; the full gallery page still shows every one). */
export const PROJECT_PHOTOS_MAX = 12;
/** An album needs this many photos to be a project. */
export const PROJECT_MIN_PHOTOS = 2;

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
/** The album heading as the photos route stores it (api/card/photos: spaces folded, 40 characters) — the key a project is found by. */
export const groupKey = (v: unknown) => str(v, 40);

/** One album's words as a card may store them: the album heading is required; client / place 60, year 12, line 160 characters. */
export function cleanProject(input: unknown): PortfolioProject | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const group = groupKey(o.group);
  if (!group) return null;
  const client = str(o.client, 60), place = str(o.place, 60), year = str(o.year, 12), line = str(o.line, 160);
  return { group, ...(client ? { client } : {}), ...(place ? { place } : {}), ...(year ? { year } : {}), ...(line ? { line } : {}) };
}

/** What the editor sends (or a stored row holds) → what a card may store, or null when off with no words. Never throws.
 *  Each album once (the first entry wins), at most 24; entries with no words are dropped; the words are kept while switched off. */
export function cleanPortfolio(input: unknown): PortfolioModule | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const o = input as { on?: unknown; projects?: unknown };
  const on = o.on === true;
  const seen = new Set<string>();
  const projects: PortfolioProject[] = [];
  for (const p of Array.isArray(o.projects) ? o.projects : []) {
    const c = cleanProject(p);
    if (!c || seen.has(c.group) || Object.keys(c).length < 2) continue;
    seen.add(c.group);
    projects.push(c);
    if (projects.length >= PORTFOLIO_MAX) break;
  }
  return on || projects.length ? { on, projects } : null;
}

export type Album = { group: string; photos: { url: string; label: string }[] };

type CardLike = Pick<Card, "pages"> & { coverUrl?: string; site?: { hidden?: string[]; hero?: { imageUrl?: string } } | null };

/** The owner's albums on the website's visible pages, in the order they first appear: photos (not videos) with an address, each once. */
export function albumsOf(card: CardLike): Album[] {
  const hidden = new Set(card.site?.hidden ?? []);
  const out: Album[] = [];
  const seen = new Set<string>();
  for (const p of card.pages ?? []) {
    if (p.hidden || hidden.has(p.slug)) continue;
    for (const b of p.blocks ?? []) {
      if (b.kind !== "gallery") continue;
      for (const im of (b as Extract<CardBlock, { kind: "gallery" }>).images ?? []) {
        const g = groupKey((im as GalleryImage).group), url = (im.url ?? "").trim();
        if (!g || !url || im.video || seen.has(url)) continue;
        seen.add(url);
        let a = out.find((x) => x.group === g);
        if (!a) out.push((a = { group: g, photos: [] }));
        a.photos.push({ url, label: (im.label ?? "").trim() });
      }
    }
  }
  return out;
}

export type Project = { group: string; cover: string; photos: { url: string; label: string }[]; total: number; client: string; place: string; year: string; line: string };

/** The projects drawn: each album with 2+ photos, in album order, with the owner's words for it (none typed = empty). The cover is
 *  the album's first photo — or its next one when the first is already the website's banner (one photo, once on the home page). */
export function projectsOf(card: CardLike, mod: PortfolioModule | undefined): Project[] {
  const words = new Map((mod?.projects ?? []).map((p) => [p.group, p]));
  const banner = new Set([card.coverUrl, card.site?.hero?.imageUrl].filter(Boolean));
  return albumsOf(card).filter((a) => a.photos.length >= PROJECT_MIN_PHOTOS).map((a) => {
    const w = words.get(a.group);
    const photos = a.photos.slice(0, PROJECT_PHOTOS_MAX);
    const cover = (photos.find((q) => !banner.has(q.url)) ?? photos[0]).url;
    return { group: a.group, cover, photos, total: a.photos.length, client: w?.client ?? "", place: w?.place ?? "", year: w?.year ?? "", line: w?.line ?? "" };
  });
}

/** The photos the portfolio draws ON the page when it is on (empty when off or nothing qualifies): each project's cover. The home
 *  page leaves them out of its own sections, so a photo is not drawn twice. The rest of an album shows only in the project sheet
 *  (after a tap), so it stays free for the banner, the About and the gallery (bench 6 Dec 2026: with every gallery photo in an
 *  album, leaving all of them out left only the product photos, and one stood in the banner, the About and the gallery).*/
export function portfolioPhotos(card: CardLike & { site?: { modules?: { portfolio?: unknown } } | null }): Set<string> {
  const mod = cleanPortfolio(card.site?.modules?.portfolio);
  if (!mod?.on) return new Set();
  return new Set(projectsOf(card, mod).map((p) => p.cover));
}

/** Is the trade one that shoots (photographer, video, studio)? Then the ask is about "a shoot", else "a project". */
export const shootTrade = (trade: string | undefined) => /photo|video|studio|film|wedding/i.test(trade ?? "");

/** The WhatsApp message for "Ask about a shoot / project like this". */
export function askText(biz: string, project: string, shoot: boolean, hi: boolean): string {
  return hi
    ? `नमस्ते ${biz}, आपकी website पर "${project}" देखा। मुझे ऐसे ${shoot ? "शूट" : "प्रोजेक्ट"} के बारे में पूछना है।`
    : `Hi ${biz}, I saw "${project}" on your website and would like to ask about a ${shoot ? "shoot" : "project"} like this.`;
}

/** The facts line under a project's name: client · place · year, only the ones typed. */
export const factsOf = (p: Pick<Project, "client" | "place" | "year">): string[] => [p.client, p.place, p.year].filter(Boolean);
