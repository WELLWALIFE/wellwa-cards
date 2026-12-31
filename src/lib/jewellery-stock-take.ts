// Shubhora Jewellery: stock-take by tag (final review B26). The shop scans or types the tag of every piece on the counter; this
// says which pieces of the stock were NOT seen, and which scanned tags should not be on the counter at all. It is a check list:
// no piece is changed by it. Pure functions, tested in jewellery-stock-take.test.mjs.
import { cleanTag } from "@/lib/jewellery-stock";

export type TakePiece = { tag: string; status: string; item_type: string; descr: string; purity: string; net_mg: number; counter: string };
export type OddWhy = "sold" | "melted" | "returned" | "approval" | "other_counter" | "unknown";
export type TakeResult = {
  /** in stock (in the counter picked, when one is picked) */
  expected: number;
  seen: TakePiece[]; missing: TakePiece[];
  /** out on approval and not scanned: not in the shop, so not missing */
  onApproval: TakePiece[];
  /** scanned, but the books say it should not be here */
  odd: { tag: string; why: OddWhy; piece: TakePiece | null }[];
};

/** Tags out of what was typed, pasted or scanned: split on spaces, commas and new lines, cleaned, empty ones dropped. */
export const tagsFrom = (text: string): string[] => String(text ?? "").split(/[\s,;]+/).map(cleanTag).filter(Boolean);

/** The scanned list with more tags added: each tag once, in the order first seen. `fresh` are the ones that were new. */
export function addScans(had: string[], more: string[]): { list: string[]; fresh: string[]; repeats: string[] } {
  const set = new Set(had), fresh: string[] = [], repeats: string[] = [];
  for (const t of more.map(cleanTag).filter(Boolean)) { if (set.has(t)) repeats.push(t); else { set.add(t); fresh.push(t); } }
  return { list: [...had, ...fresh], fresh, repeats };
}

/** The counters the stock uses (for "count one counter at a time"), by name. */
export const countersOf = (pieces: Pick<TakePiece, "status" | "counter">[]) => [...new Set(pieces.filter((p) => p.status === "in_stock" && p.counter.trim()).map((p) => p.counter.trim()))].sort((a, b) => a.localeCompare(b));

/**
 * The count against the books. `counter`: only the pieces kept there are expected (a scanned piece of another counter is "odd",
 * so a piece lying in the wrong tray shows up); empty = the whole shop.
 */
export function stockTake(pieces: TakePiece[], scanned: string[], counter = ""): TakeResult {
  const byTag = new Map(pieces.map((p) => [cleanTag(p.tag), p]));
  const got = new Set(scanned.map(cleanTag).filter(Boolean));
  const here = (p: TakePiece) => !counter || p.counter.trim() === counter;
  const res: TakeResult = { expected: 0, seen: [], missing: [], onApproval: [], odd: [] };
  for (const p of pieces) {
    const tag = cleanTag(p.tag);
    if (p.status === "in_stock" && here(p)) { res.expected += 1; (got.has(tag) ? res.seen : res.missing).push(p); }
    else if (p.status === "approval" && here(p) && !got.has(tag)) res.onApproval.push(p);
  }
  for (const tag of got) {
    const p = byTag.get(tag);
    if (!p) { res.odd.push({ tag, why: "unknown", piece: null }); continue; }
    if (p.status === "in_stock") { if (!here(p)) res.odd.push({ tag, why: "other_counter", piece: p }); continue; }
    const why: OddWhy = p.status === "sold" || p.status === "melted" || p.status === "returned" || p.status === "approval" ? p.status : "unknown";
    res.odd.push({ tag, why, piece: p });
  }
  return res;
}

/** The pieces not seen, as rows for a CSV file (give them to toCsv of lib/jewellery-reports). */
export function missingRows(missing: TakePiece[], purityLabel: (key: string) => string): (string | number)[][] {
  return [["Tag", "Item", "Purity", "Net (g)", "Counter"], ...missing.map((p) => [p.tag, p.descr || p.item_type, purityLabel(p.purity), (p.net_mg / 1000).toFixed(3), p.counter])];
}
