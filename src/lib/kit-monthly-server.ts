import "server-only";
// Phase 7 round 3 (docs/kit-grows.md, "Monthly drafting"): "each month a few new styles are drafted from what is current". The
// server part: read what the kit has (kit_drafts) and what owners do (usageScores), let the pure chooser (src/lib/kit-monthly.ts)
// pick a few trade groups × needs where the kit is thin, ask the AI for ONE recipe each, file what passes the rules as `new` and
// queue its bench. Nothing here touches a card or a website: a monthly draft reaches a shop only after the bench AND Super Admin's ✓.
//
// Called by the cron route (/api/cron/kit-monthly — only with KIT_MONTHLY_DRAFTS=1) and by the Kit inbox's "Draft this month's
// ideas now" (a Super Admin, whatever the switch says). KIT_MONTHLY_DRAFTS_MAX (default 6) caps a run; the cron also never files
// more than that in one calendar month, however often it is called. Never throws.
import { svc } from "@/lib/service";
import { GROUPS } from "@/lib/site-advanced-archetypes";
import { validateRecipe } from "@/lib/kit-recipe";
import { capFrom } from "@/lib/kit-build-need";
import { MONTHLY_MAX_TOP, monthIndex, monthStart, pickMonthlyAsks, type KitHave, type MonthlyAsk } from "@/lib/kit-monthly";
import { usageScores } from "@/lib/kit-usage-server";
import { askForRecipe, kitAiReady } from "@/lib/kit-draft-ai-server";
import { kitTableMissing, queueDraftBench } from "@/lib/kit-bench-server";

export const kitMonthlyOn = () => process.env.KIT_MONTHLY_DRAFTS === "1";
export const kitMonthlyMax = () => capFrom(process.env.KIT_MONTHLY_DRAFTS_MAX, 6, MONTHLY_MAX_TOP);
/** `created_by` of a monthly draft starts with this (the cron: exactly this; the button: this + who pressed it). */
export const MONTHLY_AUTHOR = "monthly";

export type MonthlyRun =
  | { ok: true; asked: number; made: number; refused: number; drafts: { id: string; recipeId: string; group: string }[]; picks: MonthlyAsk[]; note?: string }
  | { ok: false; why: "no-ai" | "not-set-up" | "failed"; detail: string };

type Row = { id: string; recipe: unknown; trade_group: string | null; status: string };

/** One run. `by` = who asked (the cron: empty); `perMonth` = count what was already drafted this calendar month against the cap. */
export async function runMonthlyDrafts(o: { by?: string; perMonth?: boolean } = {}): Promise<MonthlyRun> {
  if (!kitAiReady()) return { ok: false, why: "no-ai", detail: "This server has no AI key (GEMINI_API_KEY)." };
  try {
    const now = Date.now();
    let max = kitMonthlyMax();
    const all = await svc<Row[]>("kit_drafts?select=id,recipe,trade_group,status&status=in.(new,benched,approved)&order=created_at.desc&limit=1000");
    if (!all.ok) return kitTableMissing(all) ? { ok: false, why: "not-set-up", detail: "The kit's tables are not in the database yet (migration 0103)." } : { ok: false, why: "failed", detail: "Could not read the kit." };
    if (o.perMonth) {
      const done = await svc<{ id: string }[]>(`kit_drafts?created_by=like.${MONTHLY_AUTHOR}*&created_at=gte.${encodeURIComponent(monthStart(now))}&select=id&limit=${MONTHLY_MAX_TOP + 1}`);
      if (!done.ok) return { ok: false, why: "failed", detail: "Could not count this month's drafts." };
      max -= done.data?.length ?? 0;
      if (max <= 0) return { ok: true, asked: 0, made: 0, refused: 0, drafts: [], picks: [], note: "This month's drafts are already made." };
    }
    const have: KitHave[] = (all.data ?? []).flatMap((x) => { const v = validateRecipe(x.recipe); return v.ok ? [{ group: x.trade_group || "general", kin: v.recipe.kin, status: x.status }] : []; });
    const usage = await usageScores().catch(() => null);
    const picks = pickMonthlyAsks({ groups: GROUPS.map((g) => g.key), have, usage: usage?.ready ? usage.scores : null, month: monthIndex(now), max });
    const author = o.by ? `${MONTHLY_AUTHOR} · ${o.by}`.slice(0, 120) : MONTHLY_AUTHOR;
    const drafts: { id: string; recipeId: string; group: string }[] = [];
    let refused = 0;
    // Two asks at a time: a run of six stays well inside the route's time, and the AI is not hit with a burst.
    for (let k = 0; k < picks.length; k += 2) {
      await Promise.all(picks.slice(k, k + 2).map(async (p) => {
        const g = GROUPS.find((x) => x.key === p.group)!;
        const ai = await askForRecipe({ need: p.need, group: g.key, groupAbout: g.about, trade: g.label }, "kit-monthly-draft");
        if (!ai.ok) { refused++; console.log("[kit-monthly] no draft", p.group, p.kin, ai.why, ai.detail); return; }
        const ins = await svc<{ id: string }[]>("kit_drafts?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ recipe_id: ai.recipe.id, recipe: ai.recipe, need: p.need.slice(0, 300), trade_group: g.key, status: "new", created_by: author }) });
        const id = ins.ok ? ins.data?.[0]?.id : undefined;
        if (typeof id !== "string") { refused++; console.log("[kit-monthly] not stored", p.group, p.kin, ins.status); return; }
        drafts.push({ id, recipeId: ai.recipe.id, group: g.key });
        queueDraftBench(id);
      }));
    }
    console.log("[kit-monthly]", `asked ${picks.length}, made ${drafts.length}, refused ${refused}`, drafts.map((d) => `${d.group}:${d.recipeId}`).join(" "));
    return { ok: true, asked: picks.length, made: drafts.length, refused, drafts, picks };
  } catch (e) {
    console.log("[kit-monthly] failed", e instanceof Error ? e.message : e);
    return { ok: false, why: "failed", detail: "The monthly drafting could not run." };
  }
}
