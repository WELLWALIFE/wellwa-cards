// Super Admin → Kit inbox (Phase 7 of docs/website-engine-roadmap.md, docs/kit-grows.md): the sections the AI drafted because the kit
// lacked them (table kit_drafts, migration 0103). A draft is a recipe — data, never code (src/lib/kit-recipe.ts) — and is checked again
// here on every read and before every decision.
//   GET                                   → { ready, ai, drafts: [{ id, recipeId, need, group, status, by, at, decidedBy, decidedAt, note, recipe | null, problem }] }
//                                           ready=false (and no drafts) while the table is not in the database yet: never an error.
//                                           + usage: { ready, events, ordering, weak: [{ section, variant, kept, undone, replaced, n, score }] }
//   POST { id, action: "approve"|"reject", note? }   → { draft }   Super Admin only (settings.manage). Approve needs a recipe that passes.
//   POST { action: "draft", need, group?, trade? }   → { draft }   asks the AI for one recipe and files it as "new" (20 an hour).
// Round 1: "approved" is recorded; offering an approved recipe to every shop is round 2.
import { NextResponse } from "next/server";
import { requireAdmin, audit } from "@/lib/admin-v2";
import { svc } from "@/lib/service";
import { rateLimited, sameOrigin } from "@/lib/api-security";
import { geminiComplete } from "@/lib/gemini";
import { GROUPS } from "@/lib/site-advanced-archetypes";
import { cleanDraftOutput, draftPrompt, validateRecipe, type DraftRecipe } from "@/lib/kit-recipe";
import { weakLooksView } from "@/lib/kit-usage-server";

export const maxDuration = 60;

type Row = { id: string; recipe_id: string; recipe: unknown; need: string; trade_group: string; status: string; created_by: string; created_at: string; decided_by: string | null; decided_at: string | null; note: string | null };
const COLS = "id,recipe_id,recipe,need,trade_group,status,created_by,created_at,decided_by,decided_at,note";
const STATUSES = ["new", "benched", "approved", "rejected"];

/** PostgREST says the table is not there (migration 0103 not applied): 404 with PGRST205, or Postgres 42P01. */
const tableMissing = (r: { status: number; text: string }) => r.status === 404 || /PGRST205|42P01|does not exist|Could not find the table/i.test(r.text);

function view(x: Row) {
  const v = validateRecipe(x.recipe);
  return {
    id: x.id, recipeId: x.recipe_id, need: x.need ?? "", group: x.trade_group ?? "general", status: STATUSES.includes(x.status) ? x.status : "new",
    by: x.created_by ?? "", at: x.created_at, decidedBy: x.decided_by ?? "", decidedAt: x.decided_at ?? "", note: x.note ?? "",
    recipe: v.ok ? v.recipe : null, problem: v.ok ? "" : v.errors.slice(0, 4).join("; "),
  };
}

export async function GET(request: Request) {
  const g = await requireAdmin(request, "content.manage"); if (!g.ok) return g.res;
  const ai = !!process.env.GEMINI_API_KEY;
  // "Weak looks" (round 2): the looks owners take back most, from kit_look_events — its own fail-soft read, never an error here.
  const [r, usage] = await Promise.all([svc<Row[]>(`kit_drafts?select=${COLS}&order=created_at.desc&limit=300`), weakLooksView()]);
  if (!r.ok) {
    if (tableMissing(r)) return NextResponse.json({ ready: false, ai, drafts: [], usage });
    return NextResponse.json({ error: "Could not read the drafts." }, { status: 500 });
  }
  return NextResponse.json({ ready: true, ai, drafts: (Array.isArray(r.data) ? r.data : []).map(view), usage });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { id?: string; action?: string; note?: string; need?: string; group?: string; trade?: string };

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
    return NextResponse.json({ draft: view(ins.data[0]) });
  }

  // ✓ / ✕: what joins the kit for everyone is the Super Admin's call.
  const g = await requireAdmin(request, "settings.manage"); if (!g.ok) return g.res;
  const id = String(b.id ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Pick the draft." }, { status: 400 });
  if (b.action !== "approve" && b.action !== "reject") return NextResponse.json({ error: "Approve or reject." }, { status: 400 });
  const cur = await svc<Row[]>(`kit_drafts?id=eq.${id}&select=${COLS}&limit=1`);
  if (!cur.ok) return NextResponse.json({ error: tableMissing(cur) ? "The kit's tables are not in the database yet (migration 0103)." : "Could not read the draft." }, { status: tableMissing(cur) ? 503 : 500 });
  const row = cur.data?.[0];
  if (!row) return NextResponse.json({ error: "Draft not found." }, { status: 404 });
  if (b.action === "approve") {
    const v = validateRecipe(row.recipe);
    if (!v.ok) return NextResponse.json({ error: `This recipe does not pass the rules (${v.errors[0]}): it cannot join the kit.` }, { status: 422 });
  }
  const status = b.action === "approve" ? "approved" : "rejected";
  const up = await svc<Row[]>(`kit_drafts?id=eq.${id}&select=${COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status, decided_by: g.me.email || g.me.name || "admin", decided_at: new Date().toISOString(), note: String(b.note ?? "").trim().slice(0, 300) || null }) });
  if (!up.ok || !up.data?.[0]) return NextResponse.json({ error: "Could not save the decision." }, { status: 500 });
  await audit(g.me, `kit.draft_${status}`, { type: "kit_draft", id, label: row.recipe_id, before: row.status, after: status }, request);
  return NextResponse.json({ draft: view(up.data[0]) });
}
