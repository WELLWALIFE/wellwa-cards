// Super Admin → Kit inbox (Phase 7 of docs/website-engine-roadmap.md, docs/kit-grows.md): the sections the AI drafted because the kit
// lacked them (table kit_drafts, migration 0103). A draft is a recipe — data, never code (src/lib/kit-recipe.ts) — and is checked again
// here on every read and before every decision.
//   GET                                   → { ready, ai, browser, drafts: [{ id, recipeId, need, group, status, by, at, decidedBy, decidedAt, note,
//                                             recipe | null, problem, bench: BenchResult | null }] }
//                                           ready=false (and no drafts) while the table is not in the database yet: never an error.
//                                           + usage: { ready, events, ordering, weak: [{ section, variant, kept, undone, replaced, n, score }] }
//                                           browser=false: this server cannot run the bench (local dev without CHROME_PATH).
//   POST { action: "draft", need, group?, trade? }   → { draft }   asks the AI for one recipe and files it as "new" (20 an hour);
//                                           the bench then looks at it in the background (src/lib/kit-bench-server.ts).
//   POST { id, action: "bench" }          → { draft, ran: true } — or { draft, ran: false, why, message } when it could not run
//                                           (no browser, the preview page did not open): said, never an error page. 30 an hour.
//   POST { id, action: "approve"|"reject", note?, override? }   → { draft }   Super Admin only (settings.manage).
//                                           Approve needs a recipe that passes the rules AND a draft the bench passed (status
//                                           `benched`); without that it answers 409 { error, needsOverride: true, warning } and
//                                           `override: true` approves anyway — the warning is kept in the note and the audit log.
//                                           ✕ on a draft a build put on a website "as new" (created_by "build", never approved)
//                                           takes it off the cards that carry it → { draft, removedFrom }.
//   POST { action: "monthly" }            → { asked, made, refused, drafts }   "Draft this month's ideas now": the monthly drafting
//                                           (src/lib/kit-monthly-server.ts) for a Super Admin, whatever KIT_MONTHLY_DRAFTS says. 3 an hour.
// Round 3: each draft also says where it stands (`place`), how many websites carry it (`cards`, `cardNames`) and whether a build
// put it on one website as new (`onOne`); GET also answers `switches`.
// An approved recipe is part of the kit: src/lib/kit-approved-server.ts reads them (cached; cleared here on every decision).
import { NextResponse } from "next/server";
import { requireAdmin, audit } from "@/lib/admin-v2";
import { svc } from "@/lib/service";
import { rateLimited, sameOrigin } from "@/lib/api-security";
import { geminiComplete } from "@/lib/gemini";
import { GROUPS } from "@/lib/site-advanced-archetypes";
import { cleanDraftOutput, draftPrompt, validateRecipe, type DraftRecipe } from "@/lib/kit-recipe";
import { weakLooksView } from "@/lib/kit-usage-server";
import { approveCheck, readBench } from "@/lib/kit-bench";
import { queueDraftBench, runDraftBench } from "@/lib/kit-bench-server";
import { clearApprovedCache } from "@/lib/kit-approved-server";
import { browserAvailable } from "@/lib/render-page";
import type { Carriers } from "@/lib/kit-build-need";
import { BUILD_AUTHOR, draftCarriers, dropDraftFromCards, kitBuildDraftsOn, kitBuildDraftsPerDay } from "@/lib/kit-build-drafts-server";
import { kitMonthlyMax, kitMonthlyOn, runMonthlyDrafts } from "@/lib/kit-monthly-server";

// The bench draws six pages one after another in the shared browser.
export const maxDuration = 285;

type Row = { id: string; recipe_id: string; recipe: unknown; need: string; trade_group: string; status: string; bench: unknown; created_by: string; created_at: string; decided_by: string | null; decided_at: string | null; note: string | null };
const COLS = "id,recipe_id,recipe,need,trade_group,status,bench,created_by,created_at,decided_by,decided_at,note";
const STATUSES = ["new", "benched", "approved", "rejected"];

/** PostgREST says the table is not there (migration 0103 not applied): 404 with PGRST205, or Postgres 42P01. */
const tableMissing = (r: { status: number; text: string }) => r.status === 404 || /PGRST205|42P01|does not exist|Could not find the table/i.test(r.text);

function view(x: Row, carry?: Map<string, Carriers>) {
  const v = validateRecipe(x.recipe);
  const on = carry?.get(x.id);
  return {
    place: v.ok ? v.recipe.place ?? "home" : "home", cards: on?.count ?? 0, cardNames: on?.cards ?? [], onOne: x.created_by === BUILD_AUTHOR,
    id: x.id, recipeId: x.recipe_id, need: x.need ?? "", group: x.trade_group ?? "general", status: STATUSES.includes(x.status) ? x.status : "new",
    by: x.created_by ?? "", at: x.created_at, decidedBy: x.decided_by ?? "", decidedAt: x.decided_at ?? "", note: x.note ?? "",
    recipe: v.ok ? v.recipe : null, problem: v.ok ? "" : v.errors.slice(0, 4).join("; "), bench: readBench(x.bench),
  };
}

export async function GET(request: Request) {
  const g = await requireAdmin(request, "content.manage"); if (!g.ok) return g.res;
  const ai = !!process.env.GEMINI_API_KEY;
  const browser = browserAvailable();
  // "Weak looks" (round 2): the looks owners take back most, from kit_look_events — its own fail-soft read, never an error here.
  // Round 3: which websites carry which draft (one fail-soft read of the cards that have drafted sections), and the switches.
  const [r, usage, carry] = await Promise.all([svc<Row[]>(`kit_drafts?select=${COLS}&order=created_at.desc&limit=300`), weakLooksView(), draftCarriers()]);
  const switches = { monthly: kitMonthlyOn(), monthlyMax: kitMonthlyMax(), buildDrafts: kitBuildDraftsOn(), buildPerDay: kitBuildDraftsPerDay() };
  if (!r.ok) {
    if (tableMissing(r)) return NextResponse.json({ ready: false, ai, browser, drafts: [], usage, switches });
    return NextResponse.json({ error: "Could not read the drafts." }, { status: 500 });
  }
  return NextResponse.json({ ready: true, ai, browser, drafts: (Array.isArray(r.data) ? r.data : []).map((x) => view(x, carry)), usage, switches });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { id?: string; action?: string; note?: string; need?: string; group?: string; trade?: string; override?: boolean };

  if (b.action === "draft") {
    if (!sameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    const g = await requireAdmin(request, ["content.manage", "ai.manage"]); if (!g.ok) return g.res;
    if (rateLimited(`kit-draft:${g.me.id}`, 20, 60 * 60_000)) return NextResponse.json({ error: "AI hourly limit reached. Please try later." }, { status: 429 });
    const need = String(b.need ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (need.length < 8) return NextResponse.json({ error: "Say what the shop needs that the kit lacks." }, { status: 400 });
    const group = GROUPS.find((x) => x.key === b.group) ?? GROUPS[GROUPS.length - 1];
    const key = process.env.GEMINI_API_KEY;
    if (!key) return NextResponse.json({ error: "The AI is not available right now." }, { status: 503 });
    const p = draftPrompt({ need, group: group.key, groupAbout: group.about, trade: String(b.trade ?? "").trim().slice(0, 80) || group.label });
    let recipe: DraftRecipe;
    try {
      const { text, blocked } = await geminiComplete({ apiKey: key, system: p.system, contents: [{ role: "user", parts: [{ text: p.user }] }], maxOutputTokens: 1500, temperature: 0.9, json: true, tag: "kit-draft" });
      if (blocked || !text) return NextResponse.json({ error: "The AI gave no draft. Try again." }, { status: 502 });
      const v = cleanDraftOutput(text);
      // A recipe that breaks a rule is thrown away, never repaired by hand and never stored.
      if (!v.ok) return NextResponse.json({ error: `The AI's draft was refused: ${v.errors.slice(0, 3).join("; ")}. Try again.` }, { status: 422 });
      recipe = v.recipe;
    } catch {
      return NextResponse.json({ error: "The AI could not draft it now." }, { status: 502 });
    }
    const ins = await svc<Row[]>(`kit_drafts?select=${COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ recipe_id: recipe.id, recipe, need, trade_group: group.key, status: "new", created_by: g.me.email || g.me.name || "admin" }) });
    if (!ins.ok || !ins.data?.[0]) return NextResponse.json({ error: tableMissing(ins) ? "The kit's tables are not in the database yet (migration 0103)." : "Could not save the draft." }, { status: tableMissing(ins) ? 503 : 500 });
    await audit(g.me, "kit.draft_made", { type: "kit_draft", id: ins.data[0].id, label: recipe.id, note: need }, request);
    // The bench looks at it in a browser in the background; the inbox shows the result on its next load (or "Run the check").
    queueDraftBench(ins.data[0].id);
    return NextResponse.json({ draft: view(ins.data[0]) });
  }

  // "Draft this month's ideas now": the same run the monthly cron makes, for a Super Admin, whatever the switch says.
  if (b.action === "monthly") {
    if (!sameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    const g = await requireAdmin(request, "settings.manage"); if (!g.ok) return g.res;
    if (rateLimited(`kit-monthly:${g.me.id}`, 3, 60 * 60_000)) return NextResponse.json({ error: "This was run a moment ago. Please try again in an hour." }, { status: 429 });
    const out = await runMonthlyDrafts({ by: g.me.email || g.me.name || "admin" });
    if (!out.ok) return NextResponse.json({ error: out.detail }, { status: out.why === "failed" ? 500 : 503 });
    await audit(g.me, "kit.monthly_drafted", { type: "kit_draft", id: "monthly", label: `${out.made} of ${out.asked}`, note: out.drafts.map((d) => `${d.group}:${d.recipeId}`).join(", ").slice(0, 300) }, request);
    return NextResponse.json({ asked: out.asked, made: out.made, refused: out.refused, drafts: out.drafts });
  }

  const id = String(b.id ?? "");

  if (b.action === "bench") {
    if (!sameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    const g = await requireAdmin(request, "content.manage"); if (!g.ok) return g.res;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Pick the draft." }, { status: 400 });
    if (rateLimited(`kit-bench:${g.me.id}`, 30, 60 * 60_000)) return NextResponse.json({ error: "Too many checks this hour. Please try later." }, { status: 429 });
    const out = await runDraftBench(id);
    if (!out.ok && out.why === "not-found") return NextResponse.json({ error: out.detail }, { status: 404 });
    if (!out.ok && out.why === "not-set-up") return NextResponse.json({ error: out.detail }, { status: 503 });
    const row = (await svc<Row[]>(`kit_drafts?id=eq.${id}&select=${COLS}&limit=1`)).data?.[0];
    if (!row) return NextResponse.json({ error: "Draft not found." }, { status: 404 });
    // "Could not run" (no browser here, the page did not open, the recipe is unsafe) is an answer, not a failure of the inbox.
    const carry = await draftCarriers();
    if (!out.ok) return NextResponse.json({ draft: view(row, carry), ran: false, why: out.why, message: out.detail });
    await audit(g.me, "kit.draft_benched", { type: "kit_draft", id, label: row.recipe_id, note: `${out.bench.pass ? "passed" : "did not pass"} · ${out.bench.score}` }, request);
    return NextResponse.json({ draft: view(row, carry), ran: true });
  }

  // ✓ / ✕: what joins the kit for everyone is the Super Admin's call.
  const g = await requireAdmin(request, "settings.manage"); if (!g.ok) return g.res;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Pick the draft." }, { status: 400 });
  if (b.action !== "approve" && b.action !== "reject") return NextResponse.json({ error: "Approve or reject." }, { status: 400 });
  const cur = await svc<Row[]>(`kit_drafts?id=eq.${id}&select=${COLS}&limit=1`);
  if (!cur.ok) return NextResponse.json({ error: tableMissing(cur) ? "The kit's tables are not in the database yet (migration 0103)." : "Could not read the draft." }, { status: tableMissing(cur) ? 503 : 500 });
  const row = cur.data?.[0];
  if (!row) return NextResponse.json({ error: "Draft not found." }, { status: 404 });
  let overrode = "";
  if (b.action === "approve") {
    const v = validateRecipe(row.recipe);
    if (!v.ok) return NextResponse.json({ error: `This recipe does not pass the rules (${v.errors[0]}): it cannot join the kit.` }, { status: 422 });
    // Only a draft the bench passed joins the kit — unless Super Admin says "approve anyway", which is written down.
    const may = approveCheck(row.status, readBench(row.bench), b.override === true);
    if (!may.ok) return NextResponse.json({ error: `${may.warning} Run the check first, or approve anyway.`, needsOverride: true, warning: may.warning }, { status: 409 });
    overrode = may.warning;
  }
  const status = b.action === "approve" ? "approved" : "rejected";
  const note = [overrode ? `Approved without a bench pass. ${overrode}` : "", String(b.note ?? "").trim()].filter(Boolean).join(" — ").slice(0, 300) || null;
  const up = await svc<Row[]>(`kit_drafts?id=eq.${id}&select=${COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status, decided_by: g.me.email || g.me.name || "admin", decided_at: new Date().toISOString(), note }) });
  if (!up.ok || !up.data?.[0]) return NextResponse.json({ error: "Could not save the decision." }, { status: 500 });
  clearApprovedCache();
  // A draft a build put on one website "as new", never approved, and now rejected: it comes off the website(s) that carry it.
  // (A section an owner chose — their own "Ask AI" draft, or one that had joined the kit — stays the owner's to remove.)
  const removedFrom = status === "rejected" && row.created_by === BUILD_AUTHOR && row.status !== "approved" ? await dropDraftFromCards(id) : 0;
  await audit(g.me, `kit.draft_${status}`, { type: "kit_draft", id, label: row.recipe_id, before: row.status, after: status, ...(overrode ? { note: `override: ${overrode}`.slice(0, 300) } : removedFrom ? { note: `taken off ${removedFrom} website(s)` } : {}) }, request);
  return NextResponse.json({ draft: view(up.data[0], removedFrom ? undefined : await draftCarriers()), removedFrom });
}
