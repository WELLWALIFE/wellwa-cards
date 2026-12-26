// What the "My plan" screen shows (27 Dec 2026, owner: "My plan ko bhi sahi se design karna padega"): what runs now, which plans can be
// taken, and which box stands second on a phone. Pure: the screen only draws it; tested in my-plan.test.mjs.
import type { SaasTier } from "@/lib/billing";
import type { Part, PlanStatus } from "@/lib/plan-status";

/** GET /api/poster/plan */
export type PlanRes = {
  tier: SaasTier | null; state: "none" | "active" | "grace" | "expired"; expires_at: string | null; days_left: number;
  credits: { monthly: number; packs: number; total: number }; trial: { days_left: number; expired: boolean } | null;
  /** A plan given by Shubhora (Super Admin) lives on the profile, not in the paid subscription. */
  given?: { plan: string; expires_at: string | null } | null;
  payments: { amount: number; created_at: string; provider_ref: string; plan?: string }[];
  /** The V-Card's year (null before migration 0057). */
  card: CardYear | null;
  /** The newest monthly autopay (null = never set up). */
  autopay?: { id: string; status: string; charge_at: string | null; paid_count: number } | null;
  /** Website Premium has been paid for */
  premium?: boolean;
};
export type CardYear = { state: "included" | "active" | "grace" | "paused"; until: string | null; days_left: number | null; pause_on: string | null; renewed: boolean };
/** Razorpay states in which the monthly debit is on (the same three as lib/autopay.ts LIVE_STATES, which is server-only). */
const AUTOPAY_ON = ["authenticated", "active", "pending"];
export const autopayOn = (r: PlanRes, s: PlanStatus | null) => !!s?.growth?.autopay || (!!r.autopay && AUTOPAY_ON.includes(r.autopay.status));

const time = (x: string | null | undefined) => { const t = x ? Date.parse(x) : NaN; return Number.isFinite(t) ? t : null; };
export type Monthly = Part & { autopay: boolean; /** turned on by Shubhora, not paid here */ given: boolean; tier: SaasTier | "team" };
/** The monthly plan as one line. The dates come from the plan status; when that could not be read, from the subscription itself. */
export function monthlyPlan(r: PlanRes, s: PlanStatus | null): Monthly | null {
  const auto = autopayOn(r, s), givenTier = r.given?.plan === "team" ? "team" as const : "growth" as const;
  // A plan given by Shubhora runs everything even when an old paid subscription has ended (6 Dec 2026).
  const givenRuns = !!r.given && r.state !== "active";
  if (s) {
    if (!s.growth) return null;
    // A paid month keeps the profile's plan a week longer: that week is the grace of the month, not a plan given by Shubhora.
    const given = givenRuns && s.growth.until === time(r.given!.expires_at);
    return { ...s.growth, autopay: auto, given, tier: given ? givenTier : r.tier ?? "growth" };
  }
  if (givenRuns) return { state: "active", until: time(r.given!.expires_at), stops: null, left: null, autopay: auto, given: true, tier: givenTier };
  if (!r.tier || r.state === "none") return null;
  return { state: r.state === "expired" ? "ended" : r.state === "grace" ? "grace" : r.days_left <= 7 ? "soon" : "active", until: time(r.expires_at), stops: null, left: r.days_left, autopay: auto, given: false, tier: r.tier };
}
/** The monthly plan's own Renew button stands on its line (the Growth Plan only; Starter and Pro renew from their card below). */
export const renewsHere = (m: Monthly | null) => !!m && m.tier === "growth" && m.state !== "active" && !m.autopay;

export type Offer = { websites: boolean; /** Standard → Premium for the difference: on the Premium page, or by asking us */ upgrade: "page" | "ask" | null; tiers: SaasTier[]; services: boolean; custom: boolean };
/** What can be taken now. What already runs is in "What you have" and is not sold again here. */
export function offers(r: PlanRes, s: PlanStatus | null): Offer {
  const m = monthlyPlan(r, s), pkg = s?.site?.pkg;
  const premium = !!r.premium || pkg === "site_premium" || pkg === "custom";
  const growthPaid = r.tier === "growth" && r.state === "active";
  const tiers = (r.tier === "pro" ? ["growth", "pro"] : r.tier === "starter" ? ["starter", "growth"] : ["growth"]) as SaasTier[];
  const runs = !!m && m.state !== "ended";
  return {
    websites: !(!!s?.site && pkg !== "growth") && !growthPaid && !premium,
    upgrade: premium ? null : growthPaid ? "page" : pkg === "site_standard" ? "ask" : null,
    tiers: tiers.filter((t) => !(r.tier === t && r.state === "active") && !(t === "growth" && (!!m?.given || renewsHere(m)))),
    services: !runs, custom: r.tier !== "pro",
  };
}
/** Something paid runs: the credits stand second on a phone. Else the plans do: they are what this person came for. */
export const paidNow = (r: PlanRes, s: PlanStatus | null) => { const m = monthlyPlan(r, s); return (!!m && m.state !== "ended") || (!!s?.site && s.site.state !== "ended"); };
