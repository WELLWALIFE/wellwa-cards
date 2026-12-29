// What one staff member may do beyond the ticks (crm_agents.limits, migration 0154): the discount they may give on a bill, and whether
// they see the purchase cost. Null = the shop's own rule as before (owner_prefs mobileSetup.counterDiscountBp; cost only with "accounts").
// Pure half; the server reads the column in lib/mobile-server.ts msCtx and writes it in api/staff.
export type StaffLimits = { discount_bp?: number; see_cost?: boolean };

/** The owner's form → what is kept: a discount 0–100 % (as basis points) and the cost switch; an empty object = no limits of their own. */
export function cleanLimits(v: unknown): StaffLimits | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>, out: StaffLimits = {};
  const pct = Number(o.discount_pct); if (Number.isFinite(pct) && o.discount_pct !== "" && o.discount_pct !== null) out.discount_bp = Math.max(0, Math.min(10000, Math.round(pct * 100)));
  else if (Number.isFinite(Number(o.discount_bp)) && o.discount_bp !== undefined && o.discount_bp !== null && o.discount_bp !== "") out.discount_bp = Math.max(0, Math.min(10000, Math.round(Number(o.discount_bp))));
  if (typeof o.see_cost === "boolean") out.see_cost = o.see_cost;
  return Object.keys(out).length ? out : null;
}
/** The discount limit that applies to this person: their own, else the shop's. */
export const discountBpFor = (limits: StaffLimits | null | undefined, shopBp: number) => (limits && typeof limits.discount_bp === "number" ? limits.discount_bp : shopBp);
/** The rights after the person's own limits: "cost" added when the owner said so. */
export function rightsWithLimits<R extends string>(rights: R[], limits: StaffLimits | null | undefined): (R | "cost")[] {
  return limits?.see_cost && !rights.includes("cost" as R) ? [...rights, "cost"] : rights;
}
export const limitsWords = (l: StaffLimits | null | undefined, hi: boolean): string => {
  if (!l) return "";
  const parts = [typeof l.discount_bp === "number" ? (hi ? `छूट ${l.discount_bp / 100}% तक` : `discount up to ${l.discount_bp / 100}%`) : "", l.see_cost ? (hi ? "खरीद दाम दिखता है" : "sees purchase cost") : ""].filter(Boolean);
  return parts.join(" · ");
};
