// The CRM's sales and the bills of Bills & accounts as one figure (owner, 27 Dec 2026: "haan, jod do" — a bill of 2,41,900 was not in
// "This month's sales"). No server code here.

export type CrmSaleLite = { agent_id: string | null; amount_paise: number; lead?: { name?: string | null; phone?: string | null } | null };
export type BillLite = { kind: string; total_paise: number; customer_name?: string | null; customer_phone?: string | null; created_by?: string | null };
/** One amount in the total: whose it is, how much (a return is minus), whether it is a sale to count, and whether a bill gave it. */
export type SoldRow = { agent_id: string | null; paise: number; count: number; billed: boolean };

const ten = (v: unknown) => { const d = String(v ?? "").replace(/\D/g, "").slice(-10); return d.length === 10 ? d : ""; };
const word = (v: unknown) => String(v ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const num = (v: unknown) => Number(v) || 0;

/** Every sale once. The same customer written in the CRM AND billed is one sale: each bill stands for at most one CRM sale — by the
 *  mobile number (the one with the same amount first), or, when the bill has no number, by the same name and amount. The bill's amount
 *  counts, and the CRM's person keeps the credit. `team` = who may have a line of their own; anybody else's bill is the owner's. */
export function joinSales(sales: CrmSaleLite[], bills: BillLite[], team?: Set<string>): SoldRow[] {
  const left = [...sales], out: SoldRow[] = [];
  const whose = (id: string | null | undefined) => (id && (!team || team.has(id)) ? id : null);
  const take = (b: BillLite): CrmSaleLite | undefined => {
    const phone = ten(b.customer_phone), name = word(b.customer_name), same = (s: CrmSaleLite) => num(s.amount_paise) === num(b.total_paise);
    let i = -1;
    if (phone) { i = left.findIndex((s) => ten(s.lead?.phone) === phone && same(s)); if (i < 0) i = left.findIndex((s) => ten(s.lead?.phone) === phone); }
    else if (name) i = left.findIndex((s) => word(s.lead?.name) === name && same(s));
    return i < 0 ? undefined : left.splice(i, 1)[0];
  };
  // The bills whose amount is the CRM's own go first, so that a smaller bill of the same customer does not take that sale's place.
  const exact = (b: BillLite) => sales.some((s) => ten(b.customer_phone) !== "" && ten(s.lead?.phone) === ten(b.customer_phone) && num(s.amount_paise) === num(b.total_paise));
  const sold = bills.filter((b) => b.kind === "sale");
  for (const b of [...sold.filter(exact), ...sold.filter((x) => !exact(x))]) { const s = take(b); out.push({ agent_id: s ? s.agent_id : whose(b.created_by), paise: num(b.total_paise), count: 1, billed: true }); }
  for (const b of bills) if (b.kind === "return") out.push({ agent_id: whose(b.created_by), paise: -num(b.total_paise), count: 0, billed: true });
  for (const s of left) out.push({ agent_id: s.agent_id, paise: num(s.amount_paise), count: 1, billed: false });
  return out;
}
