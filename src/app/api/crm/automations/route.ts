// Owner-only CRM settings (owner_prefs.crm): calling behaviour and automation switches (docs/crm-pro.md 3.13, 6).
//   GET → { prefs, followupMeta: { ready, kind } }   PUT { ...partial } → { prefs }
// followup (Auto follow-up, lib/crm-followup.ts) is saved cleaned: on/off and up to 5 steps; ready = migration 0116 run,
// kind = which default messages fit this CRM (a Shubhora sales CRM or a shop).
import { cleanStageNames, cleanStageRules, cleanAssignRules } from "@/lib/crm-forecast";
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { readPrefs, savePrefs, DEFAULT_PREFS, cleanFields, cleanSegments, type CrmPrefs } from "@/lib/crm-pro";
import { cleanFollowup } from "@/lib/crm-followup";
import { NOT_READ } from "@/lib/shop-settings";
import { followupReady, followupKindOf } from "@/lib/crm-followup-server";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const [prefs, ready, kind] = await Promise.all([readPrefs(me.id), followupReady().catch(() => false), followupKindOf(me.id).catch(() => "shop" as const)]);
  if (!prefs) return NextResponse.json({ error: NOT_READ }, { status: 503 });
  return NextResponse.json({ prefs, followupMeta: { ready, kind } });
}

export async function PUT(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const patch: Partial<CrmPrefs> = {};
  for (const k of Object.keys(DEFAULT_PREFS) as (keyof CrmPrefs)[]) {
    const v = b[k]; if (v === undefined) continue;
    if (k === "fields") { if (Array.isArray(v)) patch.fields = cleanFields(v); continue; }
    if (k === "segments") { if (Array.isArray(v)) patch.segments = cleanSegments(v); continue; }
    if (k === "stage_names") { patch.stage_names = cleanStageNames(v); continue; }
    if (k === "stage_rules") { patch.stage_rules = cleanStageRules(v); continue; }
    if (k === "assign_rules") { patch.assign_rules = cleanAssignRules(v); continue; }
    if (k === "followup") { if (v && typeof v === "object") patch.followup = cleanFollowup(v); continue; }
    const want = typeof DEFAULT_PREFS[k];
    if (want === "boolean" && typeof v === "boolean") (patch as Record<string, unknown>)[k] = v;
    else if (want === "number" && typeof v === "number" && Number.isFinite(v)) (patch as Record<string, unknown>)[k] = Math.max(0, Math.min(100000, Math.round(v)));
    else if (want === "string" && typeof v === "string") (patch as Record<string, unknown>)[k] = v.trim().slice(0, 1000);
  }
  const prefs = await savePrefs(me.id, patch);
  return prefs ? NextResponse.json({ prefs }) : NextResponse.json({ error: "Could not save. Please try again." }, { status: 503 });
}
