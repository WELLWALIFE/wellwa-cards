// The books (lib/books.ts): what the goods were worth at the end of any day, at cost. Pure.
// The app keeps only today's count, so an earlier day is worked back from it with the papers since then: what was sold after that day is
// put back, what was bought after it is taken off. Goods on a delivery challan without a bill, and parts on an open repair job, have left
// the shelf but are not sold: they still count. A count corrected by hand is not on any paper, so it is taken as always so; a locked month
// keeps what its goods were worth (lib/books-locks.ts, goodsAt), and what was corrected since counts after it.
//
// At cost, without the GST that comes back as credit. Counted goods by the last purchases first in, first out (what is on the shelf is the
// newest); a phone with an IMEI at its own cost. Below zero (sold, but never entered as bought) counts as nothing. Tested in books.test.mjs.
//
// Batches (migration 0147, books-batches.test.mjs): the pieces of a batch are worth the batch's own cost (less the GST credit of its
// purchase, where it has one), worked back to an earlier day from the bill lines that name the batch; the pieces of the item outside its
// batches are worth what they always were, with the batch's purchase lot made that much smaller. An item without batches: as before.
import { buyLines, gstRowsOf, purchaseDay, shareOut, type Facts, type PurchaseRow } from "@/lib/books";
import { countDay, type Locks } from "@/lib/books-locks";
import type { BookRow } from "@/lib/gst";
import { istDate } from "@/lib/jewellery-reports";
import type { JobRow } from "@/lib/mobile-repair";

export type StockItem = { id: string; name: string; kind: string; qty: number; cost_paise: number; serial: boolean };
export type StockUnit = { id: string; item_id: string; status: string; cost_paise: number; purchase_id: string | null; bill_id: string | null };
/** One batch of a counted item as it stands today: its pieces, what one cost (as typed), and the purchase it came with. */
export type StockBatch = { id: string; item_id: string; qty: number; cost: number; purchase_id: string | null; created_at: string };
export type StockFacts = Pick<Facts, "bills" | "purchases" | "papers"> & { goods: StockItem[]; units: StockUnit[]; openJobs: Pick<JobRow, "parts" | "bill_id">[]; /** a purchase written after its month was locked counts on the day it was written, its goods as its cost */ locks?: Locks; /** batches with their count today (migration 0147); none = every item as before */ batches?: StockBatch[] };
export type StockRow = { id: string; name: string; qty: number; paise: number };
export type StockBook = {
  /** the goods at the end of a day */ on: (day: string) => { rows: StockRow[]; total: number; /** goods whose count is below zero */ minus: number };
  /** what goods on a bill cost without the GST in it: the line's own cost, less the credit part of its last purchase (of its batch's purchase, when the line names a batch) */ net: (line: { itemId: string; unitId: string; qty: number; cost: number; batchId?: string }, day: string) => number;
};

type Lot = { day: string; /** the day on the paper */ own: string; at: string; qty: number; paise: number; /** cost with GST credit taken out ÷ cost as typed */ ratio: number; /** the purchase it is */ pid: string };

/** Each line of a purchase at what it really cost: the lines add up to what the books have as cost, to the paisa. */
export function lineCosts(p: Pick<PurchaseRow, "lines">, row: BookRow): number[] {
  const cost = buyLines(row, "x").lines.filter((l) => l.acc === "purchases" || l.acc === "gst_blocked" || l.acc === "gst_nogstin").reduce((a, l) => a + l.p, 0);
  const typed = p.lines.map((l) => l.qty * l.cost), g = row.gst, some = typed.map((_, i) => i).filter((i) => typed[i] > 0);
  // The tax rows were made from the lines, in the same order; when they were changed by hand, the cost is spread by the amounts typed.
  const same = g?.kind === "tax" && g.rows.length === some.length && some.every((i, k) => g.rows[k].name === "" || g.rows[k].name === p.lines[i].name);
  const weights = same ? typed.map((t, i) => { const k = some.indexOf(i); return k < 0 ? 0 : g.rows[k].taxable + (g.rows[k].credit ? 0 : g.rows[k].igst + g.rows[k].cgst + g.rows[k].sgst); }) : typed;
  return shareOut(cost, weights);
}

export function stockBook(f: StockFacts): StockBook {
  const rows = new Map(gstRowsOf(f.purchases, f.papers as Facts["papers"]).map((r) => [r.id, r])), lots = new Map<string, Lot[]>(), unitCost = new Map<string, number>(), bought = new Map<string, { day: string; ratio: Map<string, number> }>();
  /** what moved, by item: plus = came in */
  const moves = new Map<string, { day: string; n: number }[]>(), move = (item: string, day: string, n: number) => { const m = moves.get(item); if (m) m.push({ day, n }); else moves.set(item, [{ day, n }]); };
  const events = new Map<string, { day: string; at: string; in: boolean }[]>(), event = (unit: string, day: string, at: string, inn: boolean) => { const e = events.get(unit); if (e) e.push({ day, at, in: inn }); else events.set(unit, [{ day, at, in: inn }]); };
  const serial = new Set(f.goods.filter((g) => g.serial).map((g) => g.id));

  for (const p of f.purchases) {
    const own = purchaseDay(p), day = countDay(own, p.created_at, f.locks), costs = lineCosts(p, rows.get(p.id) as BookRow), ratio = new Map<string, number>();
    (p.lines ?? []).forEach((l, i) => {
      if (!(l.qty > 0)) return;
      const typed = l.qty * l.cost, r = typed > 0 ? costs[i] / typed : 1; ratio.set(l.itemId, r);
      const lot = { day, own, at: p.created_at, qty: l.qty, paise: costs[i], ratio: r, pid: p.id }, all = lots.get(l.itemId); if (all) all.push(lot); else lots.set(l.itemId, [lot]);
      if (!serial.has(l.itemId)) move(l.itemId, day, l.qty);
    });
    bought.set(p.id, { day, ratio });
  }
  for (const all of lots.values()) all.sort((a, b) => (a.day === b.day ? (a.at < b.at ? -1 : 1) : a.day < b.day ? -1 : 1));
  /** what moved out of a batch (plus = came back), from the lines that name it: a batch is worked back to an earlier day like an item */
  const bmoves = new Map<string, { day: string; n: number }[]>(), bmove = (batch: string | undefined, day: string, n: number) => { if (!batch) return; const m = bmoves.get(batch); if (m) m.push({ day, n }); else bmoves.set(batch, [{ day, n }]); };
  for (const b of f.bills) {
    if (b.status === "cancelled" || (b.kind !== "sale" && b.kind !== "return")) continue;
    const day = istDate(b.created_at), back = b.kind === "return";
    for (const l of b.lines ?? []) { if (!l.itemId) continue; if (l.unitId) event(l.unitId, day, b.created_at, back); else { move(l.itemId, day, back ? l.qty : -l.qty); bmove(l.batchId, day, back ? l.qty : -l.qty); } }
  }
  /** goods that have left the shelf and are still the shop's */
  const away = new Map<string, number>(), awayUnits = new Set<string>(), out = (item: string, n: number) => away.set(item, (away.get(item) ?? 0) + n);
  for (const p of f.papers) {
    if (p.status === "cancelled") continue;
    if (p.kind === "debit") for (const l of p.lines ?? []) { if (!l.itemId) continue; const day = istDate(p.created_at); if (l.unitId) event(l.unitId, day, p.created_at, false); else { move(l.itemId, day, -l.qty); bmove(l.batchId, day, -l.qty); } }
    if (p.kind === "challan" && !p.bill_id) for (const l of p.lines ?? []) { const n = l.qty - (l.back ?? 0); if (!l.itemId || n <= 0) continue; if (l.unitId) awayUnits.add(l.unitId); else out(l.itemId, n); }
  }
  for (const j of f.openJobs) if (!j.bill_id) for (const x of j.parts ?? []) if (x.itemId && x.qty > 0) out(x.itemId, x.qty);
  for (const u of f.units) { const p = u.purchase_id ? bought.get(u.purchase_id) : undefined; unitCost.set(u.id, Math.round(u.cost_paise * (p?.ratio.get(u.item_id) ?? 1))); }
  for (const e of events.values()) e.sort((a, b) => (a.at < b.at ? -1 : 1));

  const isIn = (u: StockUnit, day: string): boolean => {
    const from = u.purchase_id ? bought.get(u.purchase_id)?.day ?? "" : ""; if (from > day) return false;
    const ev = events.get(u.id) ?? [], before = ev.filter((e) => e.day <= day);
    if (before.length) return before[before.length - 1].in;
    if (ev.length) return !ev[0].in;                                   // the next thing that happened tells how it stood
    return u.status === "in_stock" || u.status === "demo" || awayUnits.has(u.id);
  };
  const oldest = (item: string, typed: number) => { const first = lots.get(item)?.[0]; return first && first.qty > 0 ? first.paise / first.qty : typed; };
  /** the batches of each item, and the day each came (its purchase's day in the books, else the day it was written) */
  const batchesOf = new Map<string, StockBatch[]>(), batchDay = new Map<string, string>();
  for (const b of f.batches ?? []) { const all = batchesOf.get(b.item_id); if (all) all.push(b); else batchesOf.set(b.item_id, [b]); batchDay.set(b.id, (b.purchase_id ? bought.get(b.purchase_id)?.day : undefined) ?? istDate(b.created_at)); }
  const batchRatio = (b: StockBatch) => (b.purchase_id ? bought.get(b.purchase_id)?.ratio.get(b.item_id) : undefined) ?? 1;

  const cache = new Map<string, ReturnType<StockBook["on"]>>();
  const on: StockBook["on"] = (day) => {
    const had = cache.get(day); if (had) return had;
    const out: StockRow[] = []; let total = 0, minus = 0; const byItem = new Map<string, { qty: number; paise: number }>();
    for (const u of f.units) if (isIn(u, day)) { const x = byItem.get(u.item_id) ?? { qty: 0, paise: 0 }; x.qty += 1; x.paise += unitCost.get(u.id) ?? 0; byItem.set(u.item_id, x); }
    for (const g of f.goods) {
      if (g.kind === "service") continue;
      let qty = 0, paise = 0;
      if (g.serial) { const x = byItem.get(g.id); if (x) { qty = x.qty; paise = x.paise; } }
      else {
        qty = g.qty + (away.get(g.id) ?? 0); for (const m of moves.get(g.id) ?? []) if (m.day > day) qty -= m.n;
        if (qty < 0) { minus += 1; continue; }
        let left = qty;
        // The item's batches first, each at its own cost; their pieces are taken out of their purchase's lot, so the rest is valued as before.
        const mine = batchesOf.get(g.id), avail = mine ? (lots.get(g.id) ?? []).map((l) => ({ ...l })) : lots.get(g.id) ?? [];
        for (const b of mine ?? []) {
          if ((batchDay.get(b.id) ?? "") > day) continue;
          let bq = b.qty; for (const m of bmoves.get(b.id) ?? []) if (m.day > day) bq -= m.n;
          bq = Math.min(Math.max(0, bq), left); if (bq <= 0) continue;
          paise += Math.round(bq * b.cost * batchRatio(b)); left -= bq;
          const lot = b.purchase_id ? avail.find((x) => x.pid === b.purchase_id && x.qty > 0) : undefined;
          if (lot) { const take = Math.min(lot.qty, bq); lot.paise = Math.round((lot.paise * (lot.qty - take)) / lot.qty); lot.qty -= take; }
        }
        for (const lot of [...avail].reverse()) { if (left <= 0) break; if (lot.day > day || lot.qty <= 0) continue; const n = Math.min(left, lot.qty); paise += Math.round((lot.paise * n) / lot.qty); left -= n; }
        if (left > 0) paise += Math.round(left * oldest(g.id, g.cost_paise));
      }
      if (qty > 0) { out.push({ id: g.id, name: g.name, qty, paise }); total += paise; }
    }
    const got = { rows: out.sort((a, b) => b.paise - a.paise), total, minus }; cache.set(day, got); return got;
  };
  const unitItem = new Map(f.units.map((u) => [u.id, u])), batchById = new Map((f.batches ?? []).map((b) => [b.id, b]));
  const net: StockBook["net"] = (l, day) => {
    const typed = l.qty * (l.cost || 0); if (!typed || !l.itemId) return typed;
    const u = l.unitId ? unitItem.get(l.unitId) : undefined, own = u?.purchase_id ? bought.get(u.purchase_id)?.ratio.get(l.itemId) : undefined; if (own !== undefined) return Math.round(typed * own);
    const bt = l.batchId ? batchById.get(l.batchId) : undefined; if (bt?.purchase_id && bought.has(bt.purchase_id)) return Math.round(typed * batchRatio(bt));
    const all = (lots.get(l.itemId) ?? []).filter((x) => x.own <= day), last = all[all.length - 1];
    return last ? Math.round(typed * last.ratio) : typed;
  };
  return { on, net };
}
