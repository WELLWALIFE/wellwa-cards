// AI Manager: the setup in six small steps, and which one is next (owner, 24 Dec 2026: "ui easy to understand, setup easy banao"). Client-safe.
import type { Watch } from "@/lib/ai-manager-biz-calc";

export const STEPS = ["line", "you", "teams", "people", "watch", "on"] as const;
export type Step = (typeof STEPS)[number];
export type SetupState = { line_phone?: string; owner_phone: string; enabled: boolean; watch?: Watch; depts: number; people: { phone: string; active: boolean }[]; ownNumber: boolean };
/** What is finished. A step the database is not ready for (ownNumber false: migration 0124 not run) is left out, not shown as undone. */
export function setupState(s: SetupState): { key: Step; done: boolean }[] {
  const line = s.line_phone ?? "", active = s.people.filter((p) => p.active);
  const done: Record<Step, boolean> = {
    line: !!line || s.watch?.line === "business", you: !!s.owner_phone, teams: s.depts > 0,
    // Somebody to talk to: a person who only has the AI Manager's own number cannot be written to.
    people: active.length > 0 && !active.some((p) => line && p.phone === line), watch: s.watch?.set === true, on: s.enabled,
  };
  return STEPS.filter((k) => s.ownNumber || (k !== "line" && k !== "watch")).map((key) => ({ key, done: done[key] }));
}
export const nextStep = (steps: { key: Step; done: boolean }[]): Step | "" => steps.find((x) => !x.done)?.key ?? "";
/** "+919728411011" → "97284 11011" */
export const niceNumber = (p: string | undefined) => { const d = String(p ?? "").replace(/\D/g, ""); const t = d.length === 12 && d.startsWith("91") ? d.slice(2) : d; return t.length === 10 ? `${t.slice(0, 5)} ${t.slice(5)}` : p ? `+${d}` : ""; };
/** An owner who works alone (no staff added) may switch the AI Manager on without the teams and people steps (launch list A2):
 *  there is nobody to write to, so nothing goes to anyone but the owner. Their own reminders need no switch at all. */
export const aloneCanStart = (s: Pick<SetupState, "enabled" | "people">): boolean => !s.enabled && !s.people.some((p) => p.active);
