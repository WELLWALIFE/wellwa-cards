// Shubhora Jewellery: "who is this mobile?" on the bill and order screens (final review B26). Type the mobile and the name, the
// details of the last bill and the money still due fill in, from what the shop already saved (bills, orders, scheme members,
// girvi loans). Pure functions, tested in jewellery-customer.test.mjs. Nothing is saved by a look-up.

/** The mobile as the shop saves it ("+919876543210"), or "" while it is not a full Indian mobile yet. Same rule as cleanPhone in lib/jobs.ts. */
export function lookupPhone(v: unknown): string {
  const d = String(v ?? "").replace(/\D/g, "");
  const ten = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
  return /^[6-9]\d{9}$/.test(ten) ? `+91${ten}` : "";
}

const istDay = (iso: string) => new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 10);

type BillLike = {
  kind: string; status: string; code: string; customer_name: string; customer_pan?: string; customer_gstin?: string; customer_state?: string;
  customer_address?: string; total_paise: number; balance_paise: number; created_at: string;
};
type OrderLike = { kind: string; status: string; code: string; customer_name: string; created_at: string };
type MemberLike = { status: string; code: string; customer_name: string; customer_address?: string; created_at: string };

export type CustomerSeen = {
  phone: string; name: string; pan: string; gstin: string; state: string; address: string;
  /** Sale bills that were not cancelled. */
  bills: number; lastBill: { code: string; day: string; paise: number } | null;
  /** Money still due on open sale bills (udhaar). */
  due: { count: number; paise: number; codes: string[] };
  /** Orders and repairs still in the shop. */
  ordersOpen: number; orderCodes: string[];
  schemesActive: number; girviOpen: number;
};

/**
 * What the shop knows about one mobile. The name is the one on the newest record that has a name; PAN, GSTIN, state and address
 * come from the newest bill that has them. null when the mobile was never seen.
 */
export function customerSeen(phone: string, rec: { bills?: BillLike[]; orders?: OrderLike[]; schemes?: MemberLike[]; girvi?: MemberLike[] }): CustomerSeen | null {
  const bills = rec.bills ?? [], orders = rec.orders ?? [], schemes = rec.schemes ?? [], girvi = rec.girvi ?? [];
  if (!bills.length && !orders.length && !schemes.length && !girvi.length) return null;
  const newest = <T extends { created_at: string }>(a: T[]) => [...a].sort((x, y) => y.created_at.localeCompare(x.created_at));
  const named = newest([...bills, ...orders, ...schemes, ...girvi].filter((r) => (r.customer_name ?? "").trim()))[0];
  const byNew = newest(bills);
  const first = (pick: (b: BillLike) => string | undefined) => (byNew.map((b) => (pick(b) ?? "").trim()).find(Boolean) ?? "");
  const sales = byNew.filter((b) => b.kind === "sale" && b.status !== "cancelled");
  const dueBills = sales.filter((b) => b.status === "open" && Number(b.balance_paise) > 0);
  const openOrders = newest(orders).filter((o) => o.status === "booked" || o.status === "karigar" || o.status === "ready");
  const address = first((b) => b.customer_address) || (newest([...schemes, ...girvi]).map((m) => (m.customer_address ?? "").trim()).find(Boolean) ?? "");
  return {
    phone, name: (named?.customer_name ?? "").trim(), pan: first((b) => b.customer_pan), gstin: first((b) => b.customer_gstin), state: first((b) => b.customer_state), address,
    bills: sales.length, lastBill: sales[0] ? { code: sales[0].code, day: istDay(sales[0].created_at), paise: Number(sales[0].total_paise) || 0 } : null,
    due: { count: dueBills.length, paise: dueBills.reduce((a, b) => a + Number(b.balance_paise || 0), 0), codes: dueBills.slice(0, 5).map((b) => b.code) },
    ordersOpen: openOrders.length, orderCodes: openOrders.slice(0, 5).map((o) => o.code),
    schemesActive: schemes.filter((s) => s.status === "active").length, girviOpen: girvi.filter((g) => g.status === "open").length,
  };
}
