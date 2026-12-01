import "server-only";
// Phase 7 round 3 (docs/kit-grows.md, "A draft used on one site as new") — the roadmap's "It is used on that site as new; after the
// bench passes it and Super Admin says ✓ it joins the kit". After a NEW website is built, when the kit has no approved section that
// fits it and its home page clearly lacks something the card has (src/lib/kit-build-need.ts — pure and conservative), the AI is asked
// for ONE recipe for that need. The recipe is filed in the kit inbox (`kit_drafts`, status `new`, this card's id, created_by
// "build"), the draft bench draws it in a real browser, and ONLY when the bench passes it is put on THAT card's `site.drafts`, with
// the row id on it — so the inbox knows which website wears it, and a ✕ there takes it off again (dropDraftFromCards).
//
// SWITCH: env KIT_BUILD_DRAFTS=1 on the server. OFF by default — then nothing here runs and no website changes.
// CAPS: one build draft per card, ever (the kit_drafts row is the memory); KIT_BUILD_DRAFTS_PER_DAY across the server (default 20).
// Needs: GEMINI_API_KEY, a browser for the bench (CHROME_PATH), migration 0103. Missing any of them → nothing happens, nothing breaks.
// The card is read again just before the save and only `site.drafts` is written. Never throws, never slows a build.
import type { Card } from "@/lib/types";
import { svc } from "@/lib/service";
import { browserAvailable } from "@/lib/render-page";
import { GROUPS } from "@/lib/site-advanced-archetypes";
import { contentHas } from "@/lib/kit-recipe";
import { approvedRecipes, fitInputs } from "@/lib/kit-approved-server";
import { cleanSiteDrafts, fitOf, fittingRecipes, removeSiteDraft, sitePages, withSiteDrafts } from "@/lib/kit-fit";
import { buildNeed, capFrom, carriersOf, dayStart, forHome, servesNeed, takeOne, type Carriers, type DayCount } from "@/lib/kit-build-need";
import { askForRecipe, kitAiReady } from "@/lib/kit-draft-ai-server";
import { queueDraftBench, runDraftBench } from "@/lib/kit-bench-server";

export const kitBuildDraftsOn = () => process.env.KIT_BUILD_DRAFTS === "1";
export const kitBuildDraftsPerDay = () => capFrom(process.env.KIT_BUILD_DRAFTS_PER_DAY, 20);
/** Who made a row: the build's own drafts are found (and counted, and taken off again) by this name. */
export const BUILD_AUTHOR = "build";

const UUID = /^[0-9a-f-]{36}$/i;
type CardRow = { id: string; owner_id: string; data: Card };
const readCard = async (id: string) => (await svc<CardRow[]>(`cards?id=eq.${id}&select=id,owner_id,data&limit=1`)).data?.[0] ?? null;

/** Kept on globalThis: each route may get its own copy of this module, and the count and the "already tried" list must be one. */
const mem = ((globalThis as { __kitBuildDrafts?: { count: DayCount | null; tried: Set<string> } }).__kitBuildDrafts ??= { count: null, tried: new Set() });

/** A website a build draft may be made for: on, never carried drafts, and NEW — the quality gate has not looked at it yet. */
const fresh = (card: Card | undefined | null) => !!card?.site?.enabled && !Array.isArray(card.site.drafts) && !card.site.quality;
/** …and when the bench has passed (minutes later, the gate may have looked meanwhile): still on, still without drafts. */
const stillFree = (card: Card | undefined | null) => !!card?.site?.enabled && !Array.isArray(card.site.drafts);

/** One new website, at most one drafted section. Returns what happened in a word (for the log and the tests of the route). */
export async function buildDraftFor(cardId: string): Promise<string> {
  if (!kitBuildDraftsOn()) return "off";
  if (!UUID.test(cardId)) return "no-card";
  if (!kitAiReady()) return "no-ai";
  if (!browserAvailable()) return "no-browser";          // no bench → it could never be put on: do not ask at all
  if (mem.tried.has(cardId)) return "had-one";
  const row = await readCard(cardId);
  if (!row || !fresh(row.data)) return "not-new";

  const { c, o, group } = fitInputs(row.data);
  // The kit already has something for this shop: the kit is not lacking (KIT_AUTO_SECTIONS / the editor offer it).
  if (fittingRecipes(await approvedRecipes(group), c, o, 1).length) return "kit-has-one";
  const need = buildNeed(c, sitePages(row.data, o.present), row.data.site?.drafts);
  if (!need) return "no-need";

  // One per card, ever: the row a build once filed for this card is the memory (whatever became of it).
  const had = await svc<{ id: string }[]>(`kit_drafts?card_id=eq.${cardId}&created_by=eq.${BUILD_AUTHOR}&select=id&limit=1`);
  if (!had.ok) return "not-set-up";
  if (had.data?.length) { mem.tried.add(cardId); return "had-one"; }
  // The day's cap: this server's own count (it also counts answers that were thrown away) and the rows filed today.
  const cap = kitBuildDraftsPerDay();
  const now = Date.now();
  const today = await svc<{ id: string }[]>(`kit_drafts?created_by=eq.${BUILD_AUTHOR}&created_at=gte.${encodeURIComponent(dayStart(now))}&select=id&limit=${Math.max(1, cap)}`);
  const count = takeOne(mem.count, now, cap);
  if (!count || !today.ok || (today.data?.length ?? 0) >= cap) return "cap";
  mem.count = count;
  mem.tried.add(cardId);

  const g = GROUPS.find((x) => x.key === group) ?? GROUPS[GROUPS.length - 1];
  // The ask carries the trade group and the card's lists as COUNTS only — no word, name or number of the shop goes to the model.
  const ai = await askForRecipe({ need: need.need, group: g.key, groupAbout: g.about, trade: g.label, has: contentHas(c), place: "home" }, "kit-build-draft");
  if (!ai.ok) return `ai-${ai.why}`;
  const recipe = forHome(ai.recipe);

  const ins = await svc<{ id: string }[]>("kit_drafts?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ recipe_id: recipe.id, recipe, need: need.need.slice(0, 300), trade_group: g.key, status: "new", card_id: cardId, created_by: BUILD_AUTHOR }) });
  const id = ins.ok ? ins.data?.[0]?.id : undefined;
  if (typeof id !== "string") return "not-stored";
  // A recipe that does not answer the ask, or would draw too little / repeat a section here, stays in the inbox as an idea only.
  if (!servesNeed(recipe, need) || !fitOf(recipe, c, o).fits) { queueDraftBench(id); return "not-for-this-card"; }

  const bench = await runDraftBench(id);
  if (!bench.ok) return `bench-${bench.why}`;
  if (!bench.bench.pass) return "bench-not-passed";

  // The card as it is NOW; only `site.drafts` changes. A ✕ given while the browser ran is respected.
  const [now2, decided] = await Promise.all([readCard(cardId), svc<{ status: string }[]>(`kit_drafts?id=eq.${id}&select=status&limit=1`)]);
  if (decided.data?.[0]?.status === "rejected") return "rejected";
  if (!now2 || !stillFree(now2.data)) return "card-changed";
  const again = fitInputs(now2.data);
  if (!fitOf(recipe, again.c, again.o).fits) return "card-changed";
  const next = withSiteDrafts(now2.data, cleanSiteDrafts([{ recipe, draft: id }]));
  if (!next) return "card-changed";
  const w = await svc(`cards?id=eq.${now2.id}&owner_id=eq.${now2.owner_id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ data: next }) });
  return w.ok ? `added ${recipe.id}` : `not-saved ${w.status}`;
}

/** Asks for the build draft in the background, `delayMs` from now. With the switch off this does nothing at all. Never throws. */
export function queueKitBuildDraft(cardId: string | null | undefined, delayMs = 24_000): void {
  if (!cardId || !kitBuildDraftsOn()) return;
  const t = setTimeout(() => {
    buildDraftFor(cardId).then((what) => console.log("[kit-build]", cardId, what)).catch((e) => console.log("[kit-build] failed", cardId, e instanceof Error ? e.message : e));
  }, Math.max(0, delayMs));
  t.unref?.();
}

/* ================= which websites carry a draft, and taking one off ================= */

type CarryRow = { id: string; username: string; drafts: unknown };

/** Every kit_drafts row that some website carries → how many, and a few of their names. One read; fail-soft (an empty map). */
export async function draftCarriers(): Promise<Map<string, Carriers>> {
  try {
    const r = await svc<CarryRow[]>("cards?select=id,username,drafts:data->site->drafts&data->site->drafts=not.is.null&limit=2000");
    return carriersOf(r.ok && Array.isArray(r.data) ? r.data : []);
  } catch {
    return new Map();
  }
}

/**
 * Super Admin said ✕ to a draft a build had put on a website "as new": it comes off the cards that carry it. Each card is read again
 * just before its save and only `site.drafts` changes (the list stays a list, so nothing is added there again by itself).
 * Returns how many websites it was taken off. Never throws.
 */
export async function dropDraftFromCards(draftId: string): Promise<number> {
  if (!UUID.test(draftId)) return 0;
  let n = 0;
  try {
    const ids = (await draftCarriers()).get(draftId)?.ids ?? [];
    for (const id of ids) {
      const row = await readCard(id);
      if (!row?.data?.site) continue;
      const { drafts, removed } = removeSiteDraft(row.data.site.drafts, draftId);
      const next = removed ? withSiteDrafts(row.data, drafts) : null;
      if (!next) continue;
      const w = await svc(`cards?id=eq.${row.id}&owner_id=eq.${row.owner_id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ data: next }) });
      if (w.ok) n++;
      console.log("[kit-build] rejected draft", draftId, "taken off", row.id, w.ok ? "ok" : `not saved ${w.status}`);
    }
  } catch (e) {
    console.log("[kit-build] could not take a rejected draft off", draftId, e instanceof Error ? e.message : e);
  }
  return n;
}
