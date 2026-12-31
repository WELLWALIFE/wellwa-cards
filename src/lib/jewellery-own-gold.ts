// Shubhora Jewellery: the customer's own gold given with an order (final review B26), kept without a new table or column.
// What the shop received (metal, gross, less, touch and the fine weight worked out here) is written as a fixed sentence at the
// start of the order's note, so it prints on the customer's receipt as proof for both sides. The bill that delivers the order
// reads the sentence back (ownGoldIn) and offers the gold as an "old gold" line: the counter adds it and checks the rate; nothing
// is taken off a bill unasked. Pure functions, tested in jewellery-own-gold.test.mjs. Weights in milligrams, touch in basis points.
import type { Metal } from "@/lib/jewellery";

export type OwnGold = { metal: Metal; grossMg: number; lessMg: number; touchBp: number };
/** The longest note an order keeps (the server cuts it there). */
export const ORDER_NOTE_MAX = 400;
export const OWN_GOLD_MAX = 2;

const g3 = (mg: number) => (mg / 1000).toFixed(3);
/** Fine weight: (gross − less) × touch, to the milligram. The same maths as old gold on a bill (oldAmounts). */
export const ownFineMg = (o: OwnGold) => Math.round((Math.max(0, o.grossMg - o.lessMg) * o.touchBp) / 10000);

export function cleanOwnGold(v: unknown): OwnGold | null {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const int = (n: unknown, hi: number) => { const k = Math.round(Number(n)); return Number.isFinite(k) ? Math.min(hi, Math.max(0, k)) : 0; };
  const grossMg = int(x.grossMg, 1e8);
  if (!grossMg) return null;
  const metal: Metal = x.metal === "silver" || x.metal === "platinum" ? x.metal : "gold";
  return { metal, grossMg, lessMg: Math.min(grossMg, int(x.lessMg, 1e8)), touchBp: int(x.touchBp, 10000) };
}

/** One piece as its sentence: "Customer's gold received: gold, gross 10.000 g, less 0.200 g, touch 91.60%, fine 8.977 g." */
export const ownGoldLine = (o: OwnGold) => `Customer's gold received: ${o.metal}, gross ${g3(o.grossMg)} g, less ${g3(o.lessMg)} g, touch ${(o.touchBp / 100).toFixed(2)}%, fine ${g3(ownFineMg(o))} g.`;

const LINE = /Customer's gold received: (gold|silver|platinum), gross (\d+\.\d{3}) g, less (\d+\.\d{3}) g, touch (\d+\.\d{2})%, fine (\d+\.\d{3}) g\./g;

/** The pieces written in a note. A sentence whose fine weight no longer matches its own figures (edited by hand) is not read. */
export function ownGoldIn(notes: string | null | undefined): OwnGold[] {
  const out: OwnGold[] = [];
  for (const m of String(notes ?? "").matchAll(LINE)) {
    const o = cleanOwnGold({ metal: m[1], grossMg: Math.round(Number(m[2]) * 1000), lessMg: Math.round(Number(m[3]) * 1000), touchBp: Math.round(Number(m[4]) * 100) });
    if (o && g3(ownFineMg(o)) === m[5]) out.push(o);
  }
  return out;
}

/** The order's note: the gold sentences first (never cut), then what the person typed, cut to what is left of the note's length. */
export function noteWithOwnGold(pieces: OwnGold[], typed: string): string {
  const head = pieces.slice(0, OWN_GOLD_MAX).map(ownGoldLine).join(" ");
  const rest = String(typed ?? "").replace(LINE, "").replace(/\s+/g, " ").trim();
  if (!head) return rest.slice(0, ORDER_NOTE_MAX);
  return [head, rest.slice(0, Math.max(0, ORDER_NOTE_MAX - head.length - 1))].filter(Boolean).join(" ");
}
