// Part D of the final review ("Easier"): the small rules of the shop screens' folds. A fold is closed until the person opens it, but it is
// never closed over something that is already filled, and what the person chose wins. Nothing here is saved: the choice lives in the page.

/** Is a fold open? `chosen` = what the person tapped (null = not touched), `auto` = what the screen would do by itself. */
export const foldOpen = (chosen: boolean | null, auto: boolean): boolean => chosen ?? auto;

const has = (s: string | undefined | null) => !!(s && s.trim());

/** The item form: is anything under "More" filled? GST % and the category always have a value, so they do not count. */
export function itemMoreFilled(f: { brand: string; variant: string; price2: string; cost: string; low: string; barcode: string; warranty: string; mrp: string; hsn: string; fits: string; trackBatch: boolean }): boolean {
  return has(f.brand) || has(f.variant) || has(f.price2) || has(f.cost) || has(f.low) || has(f.barcode) || has(f.warranty) || has(f.mrp) || has(f.hsn) || has(f.fits) || f.trackBatch;
}
/** The item form opens "More" by itself for a phone (brand and variant make the model) and for a saved item that has one of the boxes filled. */
export const itemMoreAuto = (f: Parameters<typeof itemMoreFilled>[0] & { id: string; kind: string }): boolean => f.kind === "phone" || (!!f.id && itemMoreFilled(f));

/** The bill: is anything under "More" filled (GSTIN, state, the day udhaar is due, the bill's day, the note)? */
export const billMoreFilled = (more: { gstin: string; state: string; due: string; day: string }, notes: string): boolean => has(more.gstin) || has(more.state) || has(more.due) || has(more.day) || has(notes);

/** The books: the shopkeeper's own pages. The rest of the menu stands under "For your CA". */
export const BOOKS_OWN = ["home", "bank", "dues"] as const;
/** "For your CA" opens by itself for a CA's login, and on a page that is itself under the fold (or the page would not be in its own menu). */
export const caFoldAuto = (ca: boolean, at: string): boolean => ca || !(BOOKS_OWN as readonly string[]).includes(at);
