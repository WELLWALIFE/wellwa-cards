import "server-only";
// Who answers the customers of the official API number (27 Dec 2026). The same choice as on the number linked by QR
// (bridge/answer-mode.mjs), kept in two places: wa_cloud_accounts.ai_enabled stays the truth for on / off (the old checkbox
// "AI auto-reply" writes it too), and owner_prefs.crm.apiAnswer says "AI first, then us" when the owner chose that. Nothing chosen =
// exactly as before.
import { restAsService } from "@/lib/poster-server";
import { apiModeOf, type ApiMode } from "@/lib/wa-api-calc";

type Crm = Record<string, unknown>;
const memo = new Map<string, { at: number; v: unknown }>();
const crmOf = async (ownerId: string): Promise<{ ok: boolean; crm: Crm }> => {
  const r = await restAsService<{ crm: Crm | null }[]>(`owner_prefs?owner_id=eq.${ownerId}&select=crm`).catch(() => null);
  return { ok: !!r?.ok, crm: { ...((Array.isArray(r?.data) ? r?.data[0]?.crm : null) ?? {}) } };
};
/** The choice in force. Read again after 30 seconds; when the database does not answer, the last known answer stays. */
export async function apiMode(ownerId: string, aiOn: boolean): Promise<ApiMode> {
  if (!aiOn) return "me";
  const hit = memo.get(ownerId);
  if (hit && Date.now() - hit.at < 30_000) return apiModeOf(aiOn, hit.v);
  const { ok, crm } = await crmOf(ownerId);
  if (!ok) return apiModeOf(aiOn, hit?.v);
  if (memo.size > 5000) memo.clear();
  memo.set(ownerId, { at: Date.now(), v: crm.apiAnswer });
  return apiModeOf(aiOn, crm.apiAnswer);
}
/** The owner's own tap. The other keys of owner_prefs.crm are kept. False = could not be saved. */
export async function setApiMode(ownerId: string, mode: ApiMode): Promise<boolean> {
  const { ok, crm } = await crmOf(ownerId);
  if (!ok) return false;
  const want = mode === "ai_then_me" ? mode : undefined;
  if (crm.apiAnswer !== want) {
    if (want) crm.apiAnswer = want; else delete crm.apiAnswer;
    const w = await restAsService("owner_prefs", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: ownerId, crm, updated_at: new Date().toISOString() }) }).catch(() => null);
    if (!w?.ok) return false;
  }
  memo.set(ownerId, { at: Date.now(), v: want });
  const r = await restAsService(`wa_cloud_accounts?owner_id=eq.${ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ai_enabled: mode !== "me", updated_at: new Date().toISOString() }) }).catch(() => null);
  return !!r?.ok;
}
