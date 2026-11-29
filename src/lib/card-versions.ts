// Card versions (supabase/migrations/0102_card_versions.sql): the pure parts — what a version is called in the list, and what a
// restore writes back. Round 1 of docs/website-framework.md (owner, 29 Nov 2026: "edit ke option perfect kaam karein").
import type { Card } from "@/lib/types";

/** Fields of the card the server owns, kept as they are NOW when an older version comes back: the link (a renamed link must
 *  keep working), the 24-hour wait and its message (site-live cron), and Premium switched off at its expiry (advanced-expiry
 *  cron) — an old version must never switch a lapsed Premium website back on. */
export function restoreData(current: Card, old: Card): Card {
  const cs = (current.site ?? {}) as Record<string, unknown>;
  const os = { ...((old.site ?? {}) as Record<string, unknown>) };
  for (const k of ["readyAt", "advancedReadyAt", "liveToldAt"]) {
    if (cs[k] === undefined) delete os[k]; else os[k] = cs[k];
  }
  // Premium can only stay as off as it is now: an old "on" never beats today's "off".
  if (cs.advancedOn === false) os.advancedOn = false;
  return { ...old, id: current.id, username: current.username, ...(old.site || current.site ? { site: os as Card["site"] } : {}) };
}

/** One line for a version in the list: how many pages and items, the website design, the banner line. */
export function versionSummary(data: Partial<Card> | null | undefined): { pages: number; items: number; design: string; headline: string } {
  const pages = (data?.pages ?? []).filter((p) => !p.hidden);
  const items = pages.flatMap((p) => p.blocks ?? []).reduce((n, b) => n + (Array.isArray((b as { items?: unknown[] }).items) ? (b as { items: unknown[] }).items.length : 0), 0);
  const adv = (data?.site as { advanced?: { archetype?: string } } | undefined)?.advanced;
  const hero = (data?.site as { hero?: { headline?: string; slides?: { headline?: string }[] } } | undefined)?.hero;
  return {
    pages: pages.length,
    items,
    design: String(adv?.archetype ?? "").slice(0, 40),
    headline: String(hero?.slides?.[0]?.headline || hero?.headline || "").slice(0, 60),
  };
}
