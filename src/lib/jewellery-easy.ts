// The jewellery bill line made easier (final review, D4). A line shows five boxes first: purity, rate, gross weight,
// wastage / VA and making. The rest (stone weight, net weight, stone value, other charges, HUID, pieces, description) sits
// under "More" on that line. This file only answers one question: does "More" already hold something? Then the screen
// opens it by itself, so a tagged piece, an order's piece or a typed value is never out of sight. Nothing here touches the totals.

/** The boxes under "More", as the counter typed them (weights in grams, money in rupees). */
export type MoreBoxes = { stone?: string; net?: string; stoneRs?: string; otherRs?: string; huid?: string; pieces?: string; desc?: string };

/** The names of the boxes under "More", in the order the screen shows them. */
export const MORE_BOXES = ["stone", "net", "stoneRs", "otherRs", "huid", "pieces", "desc"] as const;

const filled = (s: string | undefined) => String(s ?? "").trim() !== "";
const amount = (s: string | undefined) => Number(String(s ?? "").replace(/,/g, "")) || 0;

/** True when a box under "More" has a value of its own. A fresh line (everything empty, pieces 1) is false.
 *  A number box counts only when it is more than nothing ("0" and "0.000" are empty); pieces count when not 1. */
export function lineHasMore(l: MoreBoxes): boolean {
  if (amount(l.stone) > 0 || amount(l.net) > 0 || amount(l.stoneRs) > 0 || amount(l.otherRs) > 0) return true;
  if (filled(l.huid) || filled(l.desc)) return true;
  return filled(l.pieces) && Math.round(amount(l.pieces)) > 1;
}
