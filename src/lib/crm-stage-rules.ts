// "When the stage becomes X, send this WhatsApp and/or make this task" (owner, 24 Dec 2026: "teeno asli kamiyan bhi bana do").
// Runs when ONE customer's stage is changed by hand (PATCH /api/crm/lead) — not for a bulk change, so a slip of the thumb never
// messages a hundred people. The message goes from the shop's own linked number; never to a customer who opted out. Server only.
import { restAsService } from "@/lib/poster-server";
import type { Scope } from "@/lib/crm-server";
import { createTask, prefsOf } from "@/lib/crm-pro";
import { cleanStageRules, fillRule } from "@/lib/crm-forecast";
import { businessOf, cardOf, sendCustomer } from "@/lib/customer-send";

export async function runStageRule(scope: Scope, lead: { id: string; name: string | null; phone: string | null; status: string; opted_out?: boolean | null }): Promise<void> {
  try {
    const rule = cleanStageRules((await prefsOf(scope.ownerId)).stage_rules)[lead.status];
    if (!rule) return;
    const note = (text: string) => restAsService("lead_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: scope.ownerId, lead_id: lead.id, kind: "sent", text: text.slice(0, 500) }) });
    if (rule.text && lead.phone && !lead.opted_out) {
      const text = fillRule(rule.text, { name: lead.name, business: businessOf(await cardOf(scope.ownerId)) });
      const ok = text ? await sendCustomer(scope.ownerId, lead.phone, text) : false;
      await note(ok ? `Stage message sent: ${text}` : "Stage message NOT sent (WhatsApp not linked, or the plan does not cover it)");
    }
    if (rule.task) await createTask(scope, { lead_id: lead.id, kind: "call", title: rule.task, due_at: new Date(Date.now() + Math.max(rule.days, 0) * 86400_000 + (rule.days ? 0 : 3600_000)).toISOString() });
  } catch { /* a rule must never fail the stage change */ }
}
