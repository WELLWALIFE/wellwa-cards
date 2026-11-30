// The quality gate on every real website (Phase 3 of docs/website-engine-roadmap.md): the pure parts. The server side
// (src/lib/site-quality-gate-server.ts) opens the website in the server's Chromium at phone and computer width, runs the bench's
// own checks (src/lib/site-checks.ts) on each page, and hands the page results here to be scored and kept small on the card
// (site.quality). Super Admin → Website quality lists them, worst first. Pure module: no fetch, no DOM, so `node --test` reads it.
import type { Card } from "@/lib/types";
import { RULES, pageScore, type CheckIssue, type CheckRule } from "@/lib/site-checks";
import { activeAdvanced, withAdvancedPages } from "@/lib/site-advanced";
import { publicCard } from "@/lib/site-ready";

export const PHONE = 390, COMPUTER = 1280;
/** Pages checked besides home: the first menu pages a visitor opens. */
export const MENU_PAGES = 3;
/** Issues kept on the card: the costliest first. */
export const KEEP_ISSUES = 10;
/** Below this a website is "weak" (the bench's amber line). */
export const WEAK = 75;

export type PageRun = { page: string; width: number; issues: CheckIssue[] };
export type QualityIssue = { rule: CheckRule; page: string; where: string; detail?: string; phone?: boolean; computer?: boolean; n: number };
/** What is kept on the card (site.quality): small on purpose, the card is read on every visit. */
export type SiteQuality = { score: number; phone: number; computer: number; at: string; pages: number; issues: QualityIssue[] };

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

/** The pages a visitor opens first: home ("") and up to three pages of the menu, as the bench picks them. */
export function qualityPages(card: Card): string[] {
  const adv = activeAdvanced(card.site, card.username);
  const full = adv ? withAdvancedPages(card) : card;
  const hidden = new Set(card.site?.hidden ?? []);
  const menu = (full.pages ?? []).filter((p) => !p.hidden && p.slug && p.slug !== "home" && !hidden.has(p.slug)).map((p) => p.slug);
  return ["", ...[...new Set(menu)].slice(0, MENU_PAGES)];
}

/** The card as visitors will see it once it is live: the 24-hour wait, Pause and the Premium wait are left out (the gate checks
 *  the website the engine made, also while it waits), the rest is the public rule (no sample reviews, no blocked stock). */
export function cardForCheck(card: Card): Card {
  if (!card.site) return publicCard(card);
  const site = { ...card.site } as Record<string, unknown>;
  for (const k of ["readyAt", "advancedReadyAt", "paused", "quality"]) delete site[k];
  return publicCard({ ...card, site: site as Card["site"] });
}

/** The page's language for the "English heading on a Hindi page" rule: Hindi when the owner wrote the banner / about in Hindi. */
export function cardLang(card: Card): "en" | "hi" {
  if (card.language === "hi") return "hi";
  const text = [card.site?.hero?.headline, card.site?.hero?.sub, card.about, card.tagline].filter(Boolean).join(" ");
  const deva = (text.match(/[ऀ-ॿ]/g) ?? []).length, latin = (text.match(/[A-Za-z]/g) ?? []).length;
  return deva > 0 && deva >= latin ? "hi" : "en";
}

/** The owner's own words (item names, the business name), kept as typed: never "English on a Hindi page". Lower case. */
export function ownWords(card: Card): string[] {
  const items = (card.pages ?? []).flatMap((p) => (p.blocks ?? []).flatMap((b) => (b.kind === "product" ? b.items.map((i) => i.name ?? "") : [])));
  return [...new Set([card.company, card.name, ...items].map((x) => (x ?? "").trim().toLowerCase()).filter(Boolean))].slice(0, 200);
}

/** Page results → the website's score (phone weighs 60%, as on the bench) and its costliest issues, the same issue on several pages
 *  or both widths counted once with how often it was seen. */
export function summarizeQuality(runs: PageRun[], at = new Date().toISOString()): SiteQuality {
  const scored = runs.map((r) => ({ ...r, score: pageScore(r.issues) }));
  const phone = avg(scored.filter((r) => r.width < 600).map((r) => r.score));
  const computer = avg(scored.filter((r) => r.width >= 600).map((r) => r.score));
  const hasPhone = scored.some((r) => r.width < 600), hasComputer = scored.some((r) => r.width >= 600);
  const score = hasPhone && hasComputer ? Math.round(phone * 0.6 + computer * 0.4) : hasPhone ? phone : computer;
  const merged = new Map<string, QualityIssue>();
  for (const r of runs) for (const i of r.issues) {
    const page = r.page || "home";
    const key = `${i.rule}|${page}|${i.where}|${i.detail ?? ""}`;
    const cur = merged.get(key) ?? { rule: i.rule, page, where: i.where, ...(i.detail ? { detail: i.detail } : {}), n: 0 };
    cur.n++;
    if (r.width < 600) cur.phone = true; else cur.computer = true;
    merged.set(key, cur);
  }
  const issues = [...merged.values()]
    .sort((a, b) => RULES[b.rule].cost - RULES[a.rule].cost || b.n - a.n || a.page.localeCompare(b.page))
    .slice(0, KEEP_ISSUES);
  return { score, phone, computer, at, pages: new Set(runs.map((r) => r.page)).size, issues };
}

/** A stored value read back: anything that is not a score is dropped (a hand-edited or old card never breaks the list). */
export function readQuality(v: unknown): SiteQuality | null {
  if (!v || typeof v !== "object") return null;
  const q = v as Partial<SiteQuality>;
  const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.min(100, Math.round(x))) : null);
  const score = n(q.score);
  if (score === null || typeof q.at !== "string") return null;
  const issues = (Array.isArray(q.issues) ? q.issues : []).filter((i): i is QualityIssue => !!i && typeof i === "object" && typeof (i as QualityIssue).rule === "string" && (i as QualityIssue).rule in RULES).slice(0, KEEP_ISSUES);
  return { score, phone: n(q.phone) ?? score, computer: n(q.computer) ?? score, at: q.at, pages: typeof q.pages === "number" ? q.pages : 0, issues };
}

/** The card as it is NOW with only `site.quality` changed: the owner may have saved meanwhile, and nothing of theirs is overwritten.
 *  A card whose website was switched off or removed meanwhile is left alone (null). */
export function mergeQuality(fresh: Card, q: SiteQuality): Card | null {
  if (!fresh.site) return null;
  return { ...fresh, site: { ...fresh.site, quality: q } };
}

/** Super Admin's list: unchecked last, then worst score first, then the oldest check first. */
export function worstFirst<T extends { quality: SiteQuality | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    if (!a.quality || !b.quality) return a.quality ? -1 : b.quality ? 1 : 0;
    return a.quality.score - b.quality.score || a.quality.at.localeCompare(b.quality.at);
  });
}
