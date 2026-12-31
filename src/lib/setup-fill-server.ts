import "server-only";
// What the owner types right on the Set-up page (/poster/setup/all): checked and kept by the very same steps as when they tell it to the
// AI Manager (bizValue, bizNow, bizWrite), so there is one place where a business detail is right or wrong. Used by /api/setup/fill.
import { patchBusinessMeta } from "@/lib/card-inputs";
import { BIZ_FIELDS, bizValue, type BizField } from "@/lib/gm-tell-calc";
import { BIZ_ASK, bizNow, bizWrite, ownApi } from "@/lib/gm-tell-server";
import { cleanNeed, cleanSkip, skipForNeed, withSkip, type GroupKey, type SetupKey } from "@/lib/setup-all";
import { changeCrm } from "@/lib/shop-settings";

type Say = { en: string; hi: string };
const say = (en: string, hi: string): Say => ({ en, hi });
export const isField = (v: unknown): v is BizField => typeof v === "string" && (BIZ_FIELDS as readonly string[]).includes(v);

/** Keeps one detail. `was`: what stood there, so the website can change just that one thing (lib/setup-fill-client.ts). */
export async function fillField(me: { id: string; token: string }, field: BizField, raw: string): Promise<{ ok: true; value: string; was: string } | { ok: false; status: number; error: Say }> {
  const value = bizValue(field, raw);
  if (!value) return { ok: false, status: 400, error: say(BIZ_ASK[field][1], BIZ_ASK[field][0]) };
  const api = ownApi(me.token), now = await bizNow(api, field);
  if (!now) return { ok: false, status: 503, error: say("Your details could not be read just now. Please try again in a moment.", "आपकी जानकारी अभी पढ़ी नहीं जा सकी। थोड़ी देर में फिर कोशिश करें।") };
  if (now.was !== value || now.guessed) {
    const r = await bizWrite({ api, bizMeta: (patch) => patchBusinessMeta(me.id, patch) }, field, value);
    if (!r.ok) return { ok: false, status: r.status === 409 ? 409 : 502, error: r.status === 409 ? say("Fill in your name and business first (the first line).", "पहले अपना नाम और business भरें (सबसे पहली line)।") : say("It was not saved. Please try again.", "यह save नहीं हुआ। फिर से कोशिश करें।") };
  }
  // The bill book keeps its own copy once its settings were saved. An empty box there is filled; one the shop has written in is never touched.
  if (field === "upi" || field === "address") await changeCrm(me.id, (crm) => {
    const ms = crm.mobileSetup as Record<string, unknown> | undefined;
    return ms && typeof ms === "object" && !String(ms[field] ?? "").trim() ? { ...crm, mobileSetup: { ...ms, [field]: value } } : crm;
  }).catch(() => null);
  return { ok: true, value, was: now.was };
}

/** "What do you need?": the picked parts are kept, and the lines of every other part are put aside in the same write. null = not saved. */
export async function setNeed(ownerId: string, picked: GroupKey[]): Promise<{ skip: SetupKey[]; need: GroupKey[] } | null> {
  const need = cleanNeed(picked);
  const kept = await changeCrm(ownerId, (crm) => ({ ...crm, setupNeed: need, setupSkip: skipForNeed(cleanSkip(crm.setupSkip), need) })).catch(() => null);
  return kept ? { skip: cleanSkip(kept.setupSkip), need: cleanNeed(kept.setupNeed) } : null;
}

/** "Not now" and "take it up again", kept with the account so every phone and the AI Manager agree. null = not saved. */
export async function setSkip(ownerId: string, keys: SetupKey[], on: boolean): Promise<SetupKey[] | null> {
  const kept = await changeCrm(ownerId, (crm) => ({ ...crm, setupSkip: withSkip(cleanSkip(crm.setupSkip), keys, on) })).catch(() => null);
  return kept ? cleanSkip(kept.setupSkip) : null;
}
