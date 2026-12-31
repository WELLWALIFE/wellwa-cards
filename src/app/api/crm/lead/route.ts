// POST (bearer) { name, phone, city?, tags?, note?, source? } → create a lead by hand (owner/manager); source = where they came from
//   (walk-in, phone call, …: any short text, lib/crm-many.ts cleanSource), "form" when none is given.
// POST { leads: [{name, phone, city, tags, note}] } → bulk import (owner), skips numbers already present; answers { added, skipped, ids }
//   (ids = the leads this call made: what "Undo this import" hands to /api/crm/lead/delete).
// DELETE ?id=&as= → remove one lead (owner or manager); the number is not blocked.
// PATCH { id, as?, status?, tags?, rating? (0-5 stars), notes?, next_follow_up?, value_paise?, lost_reason?, name?, city?, note?, assigned_to? }
import { runStageRule } from "@/lib/crm-stage-rules";
import { NextResponse } from "next/server";
import { userFromRequest, restAsUser, restAsService } from "@/lib/poster-server";
import { STAGES, LEAD_COLS, addEvent, leadById, resolveScope, agentsFor, type LeadRow } from "@/lib/crm-server";
import { askForReview } from "@/lib/customer-send";
import { createTask, patchTask, TASK_COLS, PRO_COLS, type TaskRow } from "@/lib/crm-pro";
import { tellVisitFixed } from "@/lib/crm-visit";
import { isLangCode } from "@/lib/langs";
import { AI_OFF_TAG } from "@/lib/ai-off-tag";
import { askCsat } from "@/lib/wa-csat";
import { cleanSource } from "@/lib/crm-many";

const S = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : undefined);
const cleanPhone = (v: unknown) => { let d = String(v ?? "").replace(/[^0-9]/g, ""); if (d.length === 11 && d.startsWith("0")) d = d.slice(1); if (d.length < 10 || d.length > 15) return ""; return "+" + (d.length === 10 ? "91" + d : d); };
const friendly = (t: string) => { try { return String(JSON.parse(t).message ?? "Could not save.").slice(0, 200); } catch { return "Could not save."; } };
const cleanTags = (v: unknown) => (Array.isArray(v) ? v.map((t) => String(t).trim().replace(/^#/, "").slice(0, 24)).filter(Boolean).slice(0, 12) : undefined);

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const scope = await resolveScope(me, typeof b.as === "string" ? b.as : null);
  if (!scope || scope.role === "agent") return NextResponse.json({ error: "Only the owner or a manager can add leads." }, { status: 403 });
  const card = (await restAsService<{ id: string }[]>(`cards?owner_id=eq.${scope.ownerId}&select=id&order=created_at.desc&limit=1`)).data?.[0]?.id ?? null;

  if (Array.isArray(b.leads)) {
    const rows = b.leads.slice(0, 2000).map((x: Record<string, unknown>) => ({ phone: cleanPhone(x.phone), name: S(x.name, 80) ?? "", city: S(x.city, 60) ?? "", tags: cleanTags(x.tags) ?? [], message: S(x.note, 500) ?? "" })).filter((x: { phone: string }) => x.phone);
    if (!rows.length) return NextResponse.json({ error: "No valid mobile numbers found." }, { status: 400 });
    const existing = new Set((await restAsService<{ phone: string }[]>(`leads?owner_id=eq.${scope.ownerId}&select=phone&limit=5000`)).data?.map((l) => l.phone) ?? []);
    const seen = new Set<string>();
    const fresh = rows.filter((r: { phone: string }) => { if (existing.has(r.phone) || seen.has(r.phone)) return false; seen.add(r.phone); return true; })
      .map((r: Record<string, unknown>) => ({ ...r, owner_id: scope.ownerId, card_id: card, source: "form", status: "new" }));
    let added = 0; const ids: string[] = [];
    for (let i = 0; i < fresh.length; i += 200) {
      const r = await restAsService<{ id: string }[]>("leads?select=id", { method: "POST", body: JSON.stringify(fresh.slice(i, i + 200)), headers: { Prefer: "return=representation" } });
      if (!r.ok) return NextResponse.json({ error: friendly(r.text), added, ids }, { status: 502 });
      if (Array.isArray(r.data)) { added += r.data.length; for (const x of r.data) ids.push(x.id); }
    }
    return NextResponse.json({ ok: true, added, skipped: rows.length - fresh.length, ids });
  }

  const phone = cleanPhone(b.phone);
  if (!phone) return NextResponse.json({ error: "Enter a valid mobile number." }, { status: 400 });
  const dup = (await restAsService<{ id: string }[]>(`leads?owner_id=eq.${scope.ownerId}&phone=eq.${encodeURIComponent(phone)}&select=id&limit=1`)).data;
  if (Array.isArray(dup) && dup[0]) return NextResponse.json({ error: "This number is already in your leads.", id: dup[0].id }, { status: 409 });
  const row = { owner_id: scope.ownerId, card_id: card, phone, name: S(b.name, 80) ?? "", city: S(b.city, 60) ?? "", tags: cleanTags(b.tags) ?? [], source: cleanSource(b.source) || "form", status: "new", message: S(b.note, 500) ?? "" };
  const r = await restAsService<LeadRow[]>(`leads?select=${LEAD_COLS}`, { method: "POST", body: JSON.stringify(row), headers: { Prefer: "return=representation" } });
  const lead = Array.isArray(r.data) ? r.data[0] : null;
  if (!lead) return NextResponse.json({ error: /card_id/.test(r.text) ? "Make your digital card first (Card tab), then add leads." : friendly(r.text) }, { status: 502 });
  await addEvent(me.token, scope.ownerId, lead.id, "created", "Added manually");
  return NextResponse.json({ lead });
}

/** DELETE ?id=…&as=… → remove one lead from the CRM (owner or manager). Its tasks, calls and notes go with it; the number is not blocked. */
export async function DELETE(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const u = new URL(request.url);
  const scope = await resolveScope(me, u.searchParams.get("as"));
  if (!scope || scope.role === "agent") return NextResponse.json({ error: "Only the owner or a manager can delete a customer." }, { status: 403 });
  const id = u.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  const before = await leadById(me.token, id, scope.ownerId);
  if (!before) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  const gone = await restAsService<{ id: string }[]>(`leads?id=eq.${id}&owner_id=eq.${scope.ownerId}&select=id`, { method: "DELETE", headers: { Prefer: "return=representation" } });
  if (!gone.ok || !Array.isArray(gone.data) || !gone.data.length) return NextResponse.json({ error: "Could not delete. Please try again." }, { status: 502 });
  return NextResponse.json({ ok: true });
}

export async function PATCH(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const scope = await resolveScope(me, typeof b.as === "string" ? b.as : null);
  if (!scope) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const before = await leadById(me.token, String(b.id ?? ""), scope.ownerId);
  if (!before) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const events: [string, string][] = [];
  if (typeof b.status === "string" && (STAGES as readonly string[]).includes(b.status) && b.status !== before.status) { patch.status = b.status; events.push(["status", `Stage → ${b.status.replace("_", " ")}`]); }
  const tags = cleanTags(b.tags); if (tags) patch.tags = tags;
  // Hot / warm / cold set by the owner (owner, 26 Oct 2026): one tag temp:…; "" clears it.
  if (typeof b.temp === "string" && ["hot", "warm", "cold", ""].includes(b.temp)) {
    const base = ((patch.tags as string[] | undefined) ?? before.tags ?? []).filter((t: string) => !/^temp:(hot|warm|cold)$/.test(t));
    patch.tags = b.temp ? [...base, `temp:${b.temp}`].slice(-12) : base;
  }
  // Stars (owner, 26 Oct 2026: "star dena"): 0–5, kept as one tag star:N so no new column is needed.
  if (typeof b.rating === "number" && b.rating >= 0 && b.rating <= 5) {
    const r = Math.round(b.rating);
    const base = ((patch.tags as string[] | undefined) ?? before.tags ?? []).filter((t: string) => !/^star:[1-5]$/.test(t));
    patch.tags = r ? [...base, `star:${r}`].slice(-12) : base;
  }
  if (S(b.notes, 4000) !== undefined) patch.notes = S(b.notes, 4000);
  if (S(b.name, 80) !== undefined) patch.name = S(b.name, 80);
  if (S(b.city, 60) !== undefined) patch.city = S(b.city, 60);
  if (S(b.lost_reason, 200) !== undefined) patch.lost_reason = S(b.lost_reason, 200);
  if (typeof b.value_paise === "number" && b.value_paise >= 0) patch.value_paise = Math.round(b.value_paise);
  // Profile fields of CRM Pro (migration 0068).
  for (const [k, n] of [["alt_phone", 20], ["business", 80], ["address", 200], ["pincode", 10], ["email", 120], ["lang", 2]] as const) { const v = S(b[k], n); if (v !== undefined) patch[k] = k === "alt_phone" ? (v ? cleanPhone(v) || v : "") : k === "lang" ? (isLangCode(v) ? v : "") : v; }
  for (const k of ["birthday", "anniversary"] as const) { if (b[k] === null || b[k] === "") patch[k] = null; else if (typeof b[k] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b[k])) patch[k] = b[k]; }
  if (typeof b.budget_paise === "number" && b.budget_paise >= 0) patch.budget_paise = Math.round(b.budget_paise);
  if (Array.isArray(b.product_ids)) patch.product_ids = b.product_ids.filter((x: unknown) => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)).slice(0, 20);
  if (typeof b.opted_out === "boolean") patch.opted_out = b.opted_out;
  // The follow-up date is a task since migration 0068 (docs/crm-pro.md 3.8): the earliest open task IS next_follow_up
  // (trigger-synced), so the old profile sheet keeps working and the Today screen sees the same thing.
  let followUp: string | null | undefined;
  if (b.next_follow_up === null) followUp = null;
  else if (typeof b.next_follow_up === "string" && !Number.isNaN(Date.parse(b.next_follow_up))) followUp = new Date(b.next_follow_up).toISOString();
  if ("assigned_to" in b && scope.role !== "agent") {
    const to = b.assigned_to === null ? null : String(b.assigned_to);
    if (to !== before.assigned_to) {
      const agents = await agentsFor(me.token, scope.ownerId, scope.role);
      const a = to ? agents.find((x) => x.agent_user_id === to) : null;
      if (to && !a) return NextResponse.json({ error: "That agent is not in your team." }, { status: 400 });
      patch.assigned_to = to; events.push(["assign", to ? `Assigned to ${a?.name || a?.phone || "agent"}` : "Unassigned"]);
    }
  }
  const note = S(b.note, 500); if (note) events.push(["note", note]);
  // The deal's "should close by" day lives in its own column (migration 0122) and is written apart, so nothing here depends on it.
  const closeOn: string | null | undefined = b.close_on === null || b.close_on === "" ? null : typeof b.close_on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.close_on) ? b.close_on : undefined;
  const r = await restAsUser<LeadRow[]>(me.token, `leads?id=eq.${before.id}&select=${PRO_COLS}`, { method: "PATCH", body: JSON.stringify(patch), headers: { Prefer: "return=representation" } });
  const lead = Array.isArray(r.data) ? r.data[0] : null;
  if (!lead) return NextResponse.json({ error: friendly(r.text) }, { status: 502 });
  for (const [k, t] of events) await addEvent(me.token, scope.ownerId, lead.id, k, t);
  // The chat given back to the AI (the "ai-off" mark taken off) = a person closed it: the customer may be asked how it went (lib/wa-csat.ts, off per shop).
  if ((before.tags ?? []).includes(AI_OFF_TAG) && Array.isArray(patch.tags) && !(patch.tags as string[]).includes(AI_OFF_TAG)) void askCsat(scope.ownerId, { id: lead.id, phone: lead.phone }, me.id).catch(() => null);
  if (closeOn !== undefined) await restAsService(`leads?id=eq.${lead.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ close_on: closeOn }) });
  (lead as LeadRow & { close_on?: string | null }).close_on = (await restAsService<{ close_on: string | null }[]>(`leads?id=eq.${lead.id}&select=close_on`)).data?.[0]?.close_on ?? null;
  if (followUp !== undefined && followUp !== before.next_follow_up) {
    const open = (await restAsService<TaskRow[]>(`crm_tasks?lead_id=eq.${lead.id}&done_at=is.null&select=${TASK_COLS}&order=due_at&limit=1`)).data?.[0];
    if (followUp === null) { if (open) await restAsService(`crm_tasks?lead_id=eq.${lead.id}&done_at=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ done_at: new Date().toISOString(), outcome: "cleared" }) }); await addEvent(me.token, scope.ownerId, lead.id, "followup", "Follow-up cleared"); }
    else if (open) await patchTask(scope, open.id, { due_at: followUp });
    else await createTask(scope, lead.status === "visit_fixed" ? { lead_id: lead.id, kind: "visit", title: "Visit", due_at: followUp } : { lead_id: lead.id, kind: "call", title: "Follow-up", due_at: followUp });
    lead.next_follow_up = followUp;
  }
  // Visit fixed (owner, 18 Dec 2026): the stage, the person or the time just changed → the person holding the lead is told.
  if (lead.status === "visit_fixed" && (patch.status === "visit_fixed" || "assigned_to" in patch || (followUp !== undefined && followUp !== before.next_follow_up))) void tellVisitFixed(scope.ownerId, lead, me.id);
  // Converted → thank-you with the Google review link (phase 2: review collector).
  if (patch.status === "converted" && lead.phone) void askForReview(scope.ownerId, { name: lead.name, phone: lead.phone }, `lead:${lead.id}`);
  // The owner's own rule for this stage: a WhatsApp to the customer and/or a task (default: none).
  if (patch.status) void runStageRule(scope, lead as LeadRow & { opted_out?: boolean | null });
  return NextResponse.json({ lead });
}
