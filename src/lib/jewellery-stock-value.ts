// Shubhora Jewellery: what the stock in hand is worth, and the profit on tagged pieces (final review B26). Pure functions, tested
// in jewellery-stock-value.test.mjs. Units as everywhere: paise, milligrams; a rate is paise per gram.
//
// STOCK VALUE: every piece the shop still owns (in stock or out on approval), its net weight at the saved sell rate of its
// purity. It is the value of the METAL only: making, stones and GST are not in it. A purity without a rate has no value and is
// counted apart ("unpriced"), never guessed.
//
// PROFIT: only where both sides are known: a tagged piece sold on a bill, whose cost the owner typed when it was added to stock.
// Sale side = that line's share of the bill's taxable value (after the discount, before GST), the same split the GST report
// uses. Pieces sold without a cost, and lines without a tag, are counted and shown, never given a made-up cost.
import { billInputOf, billTotals, type BillRow, type JwSetup, type Metal } from "@/lib/jewellery";
import { split, istDate, inRange, type Range } from "@/lib/jewellery-reports";

type Piece = { status: string; purity: string; pieces: number; gross_mg: number; net_mg: number; cost_paise?: number };

export type ValueRow = {
  metal: Metal; purity: string; label: string; pieces: number; grossMg: number; netMg: number; fineMg: number;
  /** paise per gram used; 0 = no rate saved for this purity */
  rate: number; value: number;
  /** what the owner paid, of the pieces that have a cost typed */
  cost: number; costPieces: number;
};
export type MetalRow = { metal: Metal; pieces: number; grossMg: number; netMg: number; fineMg: number; value: number };
export type StockValue = {
  rows: ValueRow[]; byMetal: MetalRow[];
  total: { pieces: number; value: number; cost: number; costPieces: number; unpriced: number };
};

const OWNED = ["in_stock", "approval"];
const METAL_ORDER: Metal[] = ["gold", "silver", "platinum"];

/** Stock in hand by metal and purity, at the given rates (paise per gram for a purity key; 0 = not known). */
export function stockValue(rows: Piece[], setup: Pick<JwSetup, "purities">, rateOf: (purityKey: string) => number): StockValue {
  const by = new Map<string, ValueRow>();
  for (const r of rows) {
    if (!OWNED.includes(r.status)) continue;
    const p = setup.purities.find((x) => x.key === r.purity);
    let row = by.get(r.purity);
    if (!row) {
      row = { metal: p?.metal ?? "gold", purity: r.purity, label: p?.label ?? (r.purity || "—"), pieces: 0, grossMg: 0, netMg: 0, fineMg: 0, rate: Math.max(0, Math.round(rateOf(r.purity)) || 0), value: 0, cost: 0, costPieces: 0 };
      by.set(r.purity, row);
    }
    const n = r.pieces || 1, net = Math.max(0, r.net_mg || 0);
    row.pieces += n; row.grossMg += Math.max(0, r.gross_mg || 0); row.netMg += net;
    row.fineMg += Math.round((net * (p?.fine ?? 0)) / 1000);
    row.value += Math.round((row.rate * net) / 1000);
    if ((r.cost_paise ?? 0) > 0) { row.cost += r.cost_paise as number; row.costPieces += n; }
  }
  const out = [...by.values()].sort((a, b) => METAL_ORDER.indexOf(a.metal) - METAL_ORDER.indexOf(b.metal) || b.netMg - a.netMg);
  const byMetal: MetalRow[] = [];
  for (const m of METAL_ORDER) {
    const rs = out.filter((r) => r.metal === m);
    if (!rs.length) continue;
    byMetal.push({ metal: m, pieces: sum(rs, (r) => r.pieces), grossMg: sum(rs, (r) => r.grossMg), netMg: sum(rs, (r) => r.netMg), fineMg: sum(rs, (r) => r.fineMg), value: sum(rs, (r) => r.value) });
  }
  return {
    rows: out, byMetal,
    total: { pieces: sum(out, (r) => r.pieces), value: sum(out, (r) => r.value), cost: sum(out, (r) => r.cost), costPieces: sum(out, (r) => r.costPieces), unpriced: sum(out.filter((r) => !r.rate), (r) => r.pieces) },
  };
}
const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);

export type ProfitRow = { tag: string; code: string; day: string; desc: string; sale: number; cost: number; profit: number };
export type TagProfit = {
  rows: ProfitRow[];
  /** of the tagged pieces whose cost is known */
  pieces: number; sale: number; cost: number; profit: number;
  /** tagged lines sold whose piece has no cost typed, and lines sold without a tag: not in the profit */
  noCost: number; untagged: number;
};

/**
 * Profit on the tagged pieces sold in the range. `costs`: what the owner paid for a piece, by "billId:TAG" (from the stock rows the
 * bill marked sold), so a tag is only matched to the bill that sold it.
 */
export function tagProfit(bills: BillRow[], costs: Record<string, number>, setup: Pick<JwSetup, "gstBp" | "gstMakingBp" | "stateCode" | "roundTo" | "purities">, range: Range): TagProfit {
  const out: TagProfit = { rows: [], pieces: 0, sale: 0, cost: 0, profit: 0, noCost: 0, untagged: 0 };
  const sales = bills.filter((b) => b.kind === "sale" && b.status !== "cancelled" && inRange(istDate(b.created_at), range)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const b of sales) {
    const t = billTotals(billInputOf(b), setup);
    const share = split(t.taxable, t.lines.map((l) => l.total));
    (b.lines ?? []).forEach((l, i) => {
      const tag = String(l.tag ?? "").toUpperCase();
      if (!tag) { out.untagged += 1; return; }
      const cost = costs[`${b.id}:${tag}`] ?? 0;
      if (!(cost > 0)) { out.noCost += 1; return; }
      const sale = share[i] ?? 0;
      out.rows.push({ tag, code: b.code, day: istDate(b.created_at), desc: l.desc || "", sale, cost, profit: sale - cost });
      out.pieces += 1; out.sale += sale; out.cost += cost; out.profit += sale - cost;
    });
  }
  return out;
}

const rs = (paise: number) => (paise / 100).toFixed(2);
const g3 = (mg: number) => (mg / 1000).toFixed(3);
/** The stock value as rows for a CSV file (give them to toCsv of lib/jewellery-reports). */
export function stockValueRows(v: StockValue, withCost: boolean): (string | number)[][] {
  return [
    ["Metal", "Purity", "Pieces", "Gross (g)", "Net (g)", "Fine (g)", "Rate / g", "Value at rate", ...(withCost ? ["Cost typed", "Pieces with cost"] : [])],
    ...v.rows.map((r) => [r.metal, r.label, r.pieces, g3(r.grossMg), g3(r.netMg), g3(r.fineMg), r.rate ? rs(r.rate) : "", r.rate ? rs(r.value) : "", ...(withCost ? [rs(r.cost), r.costPieces] : [])]),
    ["Total", "", v.total.pieces, "", "", "", "", rs(v.total.value), ...(withCost ? [rs(v.total.cost), v.total.costPieces] : [])],
  ];
}
