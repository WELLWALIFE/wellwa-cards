// The person's rights as the Mobile Shop API hands them to the app (built in src/lib/mobile-server.ts).
import type { MsRight } from "@/lib/mobile";
/** store: the branch this login works in ("" = main shop); agentId: its crm_agents row ("" for the owner). */
export type MsAccess = { title: string; rights: MsRight[]; owner: boolean; name: string; store: string; agentId: string; /** this person's own discount limit (basis points; lib/staff-limits.ts), else the shop's */ discountBp?: number;
  /** true: this is "Bills & accounts" for any trade (owner, 23 Dec 2026) — the same bills, udhaar, stock, purchase and expenses, with the
   *  mobile-shop-only parts (IMEI, repair jobs, old-phone exchange, "fits which phone") left out. false: the Mobile shop add-on. */
  general: boolean };
