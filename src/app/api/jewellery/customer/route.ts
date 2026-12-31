// Who is this mobile? GET ?phone= gives the name, the details of the last bill and the money still due, from the shop's own
// bills, orders, scheme members and girvi loans (lib/jewellery-customer.ts). For the bill and order screens; nothing is saved.
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { jwCtx, jwDenied, jwHas } from "@/lib/jewellery-server";
import { customerSeen, lookupPhone } from "@/lib/jewellery-customer";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const none = { data: [] as never[] };

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await jwCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  const { scope, setup, access } = c;
  if (!jwHas(access, "bill") && !jwHas(access, "orders")) return jwDenied("look up a customer");
  const phone = lookupPhone(sp.get("phone"));
  if (!phone) return NextResponse.json({ customer: null });
  const o = scope.ownerId, ph = encodeURIComponent(phone);
  type Bill = { kind: string; status: string; code: string; customer_name: string; customer_pan: string; customer_gstin: string; customer_state: string; customer_address: string; total_paise: number; balance_paise: number; created_at: string };
  type Order = { kind: string; status: string; code: string; customer_name: string; created_at: string };
  type Member = { status: string; code: string; customer_name: string; customer_address: string; created_at: string };
  // The scheme and girvi lists only when the shop runs them and this person may see them; an empty list when a table is not there.
  const [bills, orders, schemes, girvi] = await Promise.all([
    restAsService<Bill[]>(`jw_bills?owner_id=eq.${o}&customer_phone=eq.${ph}&select=kind,status,code,customer_name,customer_pan,customer_gstin,customer_state,customer_address,total_paise,balance_paise,created_at&order=created_at.desc&limit=500`),
    restAsService<Order[]>(`jw_orders?owner_id=eq.${o}&customer_phone=eq.${ph}&select=kind,status,code,customer_name,created_at&order=created_at.desc&limit=200`).catch(() => none),
    setup.schemeOn && jwHas(access, "scheme") ? restAsService<Member[]>(`jw_schemes?owner_id=eq.${o}&customer_phone=eq.${ph}&select=status,code,customer_name,customer_address,created_at&order=created_at.desc&limit=100`).catch(() => none) : none,
    setup.girviOn && jwHas(access, "girvi") ? restAsService<Member[]>(`jw_girvi?owner_id=eq.${o}&customer_phone=eq.${ph}&select=status,code,customer_name,customer_address,created_at&order=created_at.desc&limit=100`).catch(() => none) : none,
  ]);
  if (!bills.ok) return NextResponse.json({ error: "Could not look up the customer." }, { status: 500 });
  return NextResponse.json({ customer: customerSeen(phone, { bills: list(bills), orders: list(orders as { data: Order[] | null }), schemes: list(schemes as { data: Member[] | null }), girvi: list(girvi as { data: Member[] | null }) }) });
}
