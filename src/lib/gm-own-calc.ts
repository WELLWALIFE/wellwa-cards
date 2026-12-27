// Small work the AI Manager does by itself, without asking, inside limits the owner set (owner, 27 Dec 2026: "सीमा में खुद काम").
// Pure: the limits, and one question: may this card be done at once? Everything is OFF until the owner switches it on, and what is not
// named here always asks. Never by itself, whatever is switched on: money (a bill, a payment, an order to a supplier, an ad, credits),
// a discount or an offer, a message to a customer or work that can lead to one (a stage, a new lead), anything the public sees (a post, a
// reply, the website's words), and switching a product off.
import type { Plan, TellCard } from "@/lib/gm-tell-calc";

export type Own = {
  /** reminders of the owner's own, a note or a follow-up on a customer, a complaint in the register */ notes: boolean;
  /** a stock count and a new bill-book item, up to `pieces` pieces */ stock: boolean; pieces: number;
  /** a new price, up to `pct` percent up or down */ price: boolean; pct: number;
  /** at most this many a day, all kinds together */ day: number;
};
export const OWN: Own = { notes: false, stock: false, pieces: 20, price: false, pct: 5, day: 10 };
export const OWN_MAX = { pieces: 500, pct: 20, day: 50 } as const;
export function cleanOwn(v: unknown): Own {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const num = (x: unknown, d: number, max: number) => { const n = Math.round(Number(x)); return x !== undefined && x !== null && x !== "" && Number.isFinite(n) && n >= 1 ? Math.min(n, max) : d; };
  return { notes: o.notes === true, stock: o.stock === true, pieces: num(o.pieces, OWN.pieces, OWN_MAX.pieces), price: o.price === true, pct: num(o.pct, OWN.pct, OWN_MAX.pct), day: num(o.day, OWN.day, OWN_MAX.day) };
}
/** The rupees in a price as the owner typed it on the product ("₹1,200", "1200/-"); null when it is not one plain amount ("500 - 700"). */
export function plainRupees(v: string): number | null {
  const m = v.trim().match(/^(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)\s*(?:\/-)?$/i);
  const n = m ? Number(m[1].replace(/,/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}
const near = (was: number | null, next: number, pct: number) => was !== null && was > 0 && Math.abs(next - was) * 100 <= pct * was + 1e-6;
/** May this be done now, without a yes? `team`: the older switch "give work to the team without asking me first".
 *  `today`: how many were done by itself today; null = it could not be counted, then it asks. */
export function mayDo(plan: Plan, card: Pick<TellCard, "warn" | "cost">, own: Own, team: boolean, today: number | null): boolean {
  if (today === null || today >= own.day) return false;
  if (card.cost || (card.warn ?? []).length) return false;
  switch (plan.do) {
    case "remind": case "lead_note": case "lead_task": case "ticket": return own.notes;
    case "stock": return own.stock && Math.abs(plan.next - plan.was) <= own.pieces;
    case "item_add": return own.stock && plan.qty <= own.pieces;
    case "price": return own.price && plan.mrp === null && (!!plan.site || !!plan.bill)
      && (!plan.site || near(plainRupees(plan.site.was), plan.price, own.pct)) && (!plan.bill || near(plan.bill.was / 100, plan.price, own.pct));
    case "work": return team;
    default: return false;
  }
}
