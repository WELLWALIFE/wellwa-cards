// A filmed opening asked for with a product video: its own first picture and what happens in it (26 Dec 2026).
// The app's side of bridge/hook-shot.mjs. Every clip costs real money at Google (3 seconds at 720p ≈ $0.21), so only the
// owner's own accounts may send one (src/lib/owner-test.ts) until it has a price and a button for everybody.

export type HookShot = { frame: string; prompt: string };

/** A picture in OUR storage (the worker loads nothing else). */
const OWN_MEDIA = /^https:\/\/[^/\s]+\/storage\/v1\/object\/public\/media\/[^\s]+$/;

/** What the job keeps of `hookShot`: nothing unless it is a product (template) video with the opening on, sent by one of
 *  the owner's own accounts, with a picture from our storage and a real instruction. */
export function hookShotIn(raw: unknown, on: { template: boolean; hook: boolean; own: boolean }): HookShot | undefined {
  if (!on.template || !on.hook || !on.own) return undefined;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const frame = typeof r.frame === "string" ? r.frame.trim() : "";
  const prompt = typeof r.prompt === "string" ? r.prompt.replace(/\s+/g, " ").trim().slice(0, 1500) : "";
  if (!OWN_MEDIA.test(frame) || frame.length > 400 || prompt.length < 20) return undefined;
  return { frame, prompt };
}

/** Cheap look before the account is checked: does the request ask for one at all? */
export const asksHookShot = (raw: unknown): boolean => !!raw && typeof raw === "object" && !Array.isArray(raw);
