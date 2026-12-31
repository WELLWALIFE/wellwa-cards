// Stock value and profit: GET the stock in hand by metal and purity at the last saved rate (the metal's value only), and, for the
// owner, the profit on the tagged pieces sold in ?from=&to= whose cost was typed (lib/jewellery-stock-value.ts). Reads only.
// Needs the "reports" right; what the shop paid (cost, profit) is the owner's business only, as on the stock screens.
import { NextResponse } from "next/server";
import { BILL_COLS, sellRate, type BillRow } from "@/lib/jewellery";
import { istDay, jwCtx, jwDenied, jwHas, rateOf } from "@/lib/jewellery-server";
import { allRows } from "@/lib/jewellery-more-server";
import { stockValue, tagProfit } from "@/lib/jewellery-stock-value";

const isDay = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const startOf = (day: string) => new Date(`${day}T00:00:00+05:30`).toISOString();
const nextDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10);

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await jwCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  const { scope, setup, access } = c;
  if (!jwHas(access, "reports")) return jwDenied("see reports");
  const today = istDay();
  let from = isDay(sp.get("from")) ? sp.get("from")! : today;
  let to = isDay(sp.get("to")) ? sp.get("to")! : from;
  if (to < from) [from, to] = [to, from];
  if (to > today) to = today;
  if (Date.parse(to) - Date.parse(from) > 400 * 86400_000) return NextResponse.json({ error: "Pick at most 400 days." }, { status: 400 });
  const o = scope.ownerId, a = startOf(from), b = startOf(nextDay(to));
  type Piece = { status: string; purity: string; pieces: number; gross_mg: number; net_mg: number; cost_paise: number };
  const [book, hand] = await Promise.all([
    rateOf(o),
    allRows<Piece>(`jw_stock?owner_id=eq.${o}&status=in.(in_stock,approval)&select=status,purity,pieces,gross_mg,net_mg,cost_paise&order=seq`),
  ]);
  if (!hand.complete) return NextResponse.json({ error: "Could not read the whole stock. Please try again." }, { status: 500 });
  const pieces = access.owner ? hand.rows : hand.rows.map((p) => ({ ...p, cost_paise: 0 }));
  const value = stockValue(pieces, setup, (k) => sellRate(book, setup, k));
  let profit = null, profitComplete = true;
  if (access.owner) {
    const [bills, sold] = await Promise.all([
      allRows<BillRow>(`jw_bills?owner_id=eq.${o}&kind=eq.sale&created_at=gte.${a}&created_at=lt.${b}&select=${BILL_COLS}&order=created_at,id`, 10000),
      allRows<{ tag: string; cost_paise: number; bill_id: string | null }>(`jw_stock?owner_id=eq.${o}&status=eq.sold&cost_paise=gt.0&sold_at=gte.${a}&select=tag,cost_paise,bill_id&order=seq`, 20000),
    ]);
    const costs: Record<string, number> = {};
    for (const s of sold.rows) if (s.bill_id) costs[`${s.bill_id}:${String(s.tag).toUpperCase()}`] = Number(s.cost_paise) || 0;
    profit = tagProfit(bills.rows, costs, setup, { from, to });
    profitComplete = bills.complete && sold.complete;
  }
  return NextResponse.json({ value, rateDay: book?.day ?? null, today, range: { from, to }, owner: access.owner, profit, profitComplete });
}
