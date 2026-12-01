import "server-only";
// Phase 7 round 2 (docs/kit-grows.md, "Join the kit"): the approved recipes ARE part of the kit. This is the server side: a small
// cached read of `kit_drafts` rows with status `approved`, which of them fit one card (the pure chooser is src/lib/kit-fit.ts), and
// the two ways a website gets one — the owner's own choice (src/app/api/site/kit-sections) and, behind a switch, one section added
// by itself to a new website.
//
// Every read fails soft: the table missing (migration 0103 not applied), the database down, a row that no longer passes
// `validateRecipe` → simply fewer recipes, down to none. Nothing here can break a build, a save or a page.
//
// Switches (server env, both OFF by default — with them off no website changes):
//   KIT_SECTIONS=1        the owner's API may ADD an approved section to their website (listing and removing always work)
//   KIT_AUTO_SECTIONS=1   a new website (after a build / its first Premium design) is given at most ONE fitting approved section
import type { Card } from "@/lib/types";
import { svc } from "@/lib/service";
import { validateRecipe, type Action } from "@/lib/kit-recipe";
import { groupOfCard } from "@/lib/site-advanced-archetypes";
import { buildContent } from "@/components/site-adv/content";
import { autoPick, cleanSiteDrafts, fittingRecipes, presentKins, sitePages, withSiteDrafts, type FitOpts, type KitEntry } from "@/lib/kit-fit";

export const kitSectionsOn = () => process.env.KIT_SECTIONS === "1";
export const kitAutoOn = () => process.env.KIT_AUTO_SECTIONS === "1";

const TTL_MS = 5 * 60_000, TTL_EMPTY_MS = 60_000;
type Row = { id: string; recipe: unknown; trade_group: string | null };
/** Kept on globalThis: each route may get its own copy of this module, and an approval must clear the one list they all read. */
const cache = ((globalThis as { __kitApproved?: { at: number; ttl: number; rows: KitEntry[] | null; loading: Promise<KitEntry[]> | null } }).__kitApproved ??= { at: 0, ttl: 0, rows: null, loading: null });

async function load(): Promise<KitEntry[]> {
  try {
    const r = await svc<Row[]>("kit_drafts?status=eq.approved&select=id,recipe,trade_group&order=decided_at.desc.nullslast&limit=200");
    if (!r.ok || !Array.isArray(r.data)) return [];
    const out: KitEntry[] = [];
    for (const x of r.data) {
      const v = validateRecipe(x.recipe);
      // A row that no longer passes the rules is not part of the kit, and neither is a second row with the same recipe id.
      if (v.ok && !out.some((e) => e.recipe.id === v.recipe.id)) out.push({ draft: x.id, group: x.trade_group || "general", recipe: v.recipe });
    }
    return out;
  } catch {
    return [];
  }
}

/** The approved recipes of the kit — for one trade group: its own first, then the ones approved for every trade ("general").
 *  Without a group: all of them. Cached for five minutes (an empty answer for one); `clearApprovedCache` after a decision. */
export async function approvedRecipes(tradeGroup?: string): Promise<KitEntry[]> {
  const now = Date.now();
  if (!cache.rows || now - cache.at > cache.ttl) {
    cache.loading ??= load().then((rows) => { cache.rows = rows; cache.at = Date.now(); cache.ttl = rows.length ? TTL_MS : TTL_EMPTY_MS; return rows; }).finally(() => { cache.loading = null; });
    await cache.loading.catch(() => undefined);
  }
  const all = cache.rows ?? [];
  if (!tradeGroup) return all;
  return [...all.filter((e) => e.group === tradeGroup), ...all.filter((e) => e.group === "general" && tradeGroup !== "general")];
}

/** Super Admin approved or rejected a draft: the next read asks the database again. */
export function clearApprovedCache(): void { cache.rows = null; cache.at = 0; }

/** What the chooser needs to know about one card: its content as the website reads it, and what its buttons can do. */
export function fitInputs(card: Card): { c: ReturnType<typeof buildContent>; o: FitOpts; group: string } {
  const lang = card.language === "hi" ? "hi" : "en";
  const c = buildContent(card, lang);
  const links = (card.links ?? []).filter((l) => (l.value ?? "").trim());
  const has = (type: string) => links.some((l) => l.type === type);
  const map = /^https?:\/\//i.test((c.visit?.mapUrl ?? "").trim()) || links.some((l) => l.type === "location" && /^https?:\/\//i.test(l.value.trim()));
  const can: Partial<Record<Action, boolean>> = { whatsapp: has("whatsapp"), call: has("phone"), map };
  const present = presentKins(c, !!(can.whatsapp || can.call));
  // Round 3: which page a recipe would stand on, and what that page itself already draws (kit-fit.ts sitePages).
  const { roles, at } = sitePages(card, present);
  return { c, o: { can, present, on: card.site?.drafts, hi: lang === "hi", roles, at }, group: groupOfCard(card) };
}

/** The approved recipes that fit this card's website now (at most two), its own trade group's first. Never throws. */
export async function fitsForCard(card: Card): Promise<KitEntry[]> {
  try {
    const { c, o, group } = fitInputs(card);
    return fittingRecipes(await approvedRecipes(group), c, o);
  } catch (e) {
    console.log("[kit] fit failed", e instanceof Error ? e.message : e);
    return [];
  }
}

type CardRow = { id: string; owner_id: string; data: Card };
const readCard = async (id: string) => (await svc<CardRow[]>(`cards?id=eq.${id}&select=id,owner_id,data&limit=1`)).data?.[0] ?? null;

/** A website the auto-add may touch: switched on, never carried drafts (a list, even an empty one, is the owner's say), and NEW —
 *  the quality gate has not looked at it yet (`site.quality`). An older website that only changes its design is left as it is. */
const autoOk = (card: Card | undefined | null) => !!card?.site?.enabled && !Array.isArray(card.site.drafts) && !card.site.quality;

/** A new website is given at most ONE fitting approved section (KIT_AUTO_SECTIONS=1). The card is read again just before the save
 *  and only `site.drafts` is changed. Returns the recipe id added, or null. */
export async function autoAddSection(cardId: string): Promise<string | null> {
  if (!kitAutoOn() || !/^[0-9a-f-]{36}$/i.test(cardId)) return null;
  const row = await readCard(cardId);
  if (!row || !autoOk(row.data)) return null;
  const { c, o, group } = fitInputs(row.data);
  const pick = autoPick(await approvedRecipes(group), c, o);
  if (!pick) return null;
  const fresh = await readCard(cardId);
  if (!fresh || !autoOk(fresh.data)) return null;
  const next = withSiteDrafts(fresh.data, cleanSiteDrafts([{ recipe: pick.recipe, draft: pick.draft }]));
  if (!next) return null;
  const w = await svc(`cards?id=eq.${fresh.id}&owner_id=eq.${fresh.owner_id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ data: next }) });
  console.log("[kit-auto]", cardId, pick.recipe.id, w.ok ? "added" : `not saved ${w.status}`);
  return w.ok ? pick.recipe.id : null;
}

/** Asks for the auto-add in the background, `delayMs` from now (before the quality gate's own look, so the gate sees the website
 *  with the section on it). With the switch off this does nothing at all. Never throws, never waits. */
export function queueKitAutoSection(cardId: string | null | undefined, delayMs = 20_000): void {
  if (!cardId || !kitAutoOn()) return;
  const t = setTimeout(() => { autoAddSection(cardId).catch((e) => console.log("[kit-auto] failed", cardId, e instanceof Error ? e.message : e)); }, Math.max(0, delayMs));
  t.unref?.();
}
