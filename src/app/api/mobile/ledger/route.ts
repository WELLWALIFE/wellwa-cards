// One customer's account ("khaata"): GET ?phone= → every bill and payment for that mobile number with the running balance
// (lib/ledger.ts). Needs the "reports" right.
import { NextResponse } from "next/server";
import { cleanPhone } from "@/lib/jobs";
import { ledgerOf } from "@/lib/ledger";
import { advanceLeft } from "@/lib/papers";
import { openAdvances } from "@/lib/papers-server";
import { customerBills, msCtx, msDenied, msHas, shopOf } from "@/lib/mobile-server";

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await msCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  if (!msHas(c.access, "reports")) return msDenied("see reports");
  const phone = cleanPhone(sp.get("phone"));
  if (!phone) return NextResponse.json({ error: "Type the customer's 10-digit mobile number." }, { status: 400 });
  const [bills, adv] = await Promise.all([customerBills(c.scope.ownerId, phone), openAdvances(c.scope.ownerId, phone)]);
  const name = bills.find((b) => b.customer_name)?.customer_name ?? adv.find((p) => p.party_name)?.party_name ?? "";
  return NextResponse.json({ phone, name, shop: await shopOf(c.scope.ownerId, c.setup), ledger: ledgerOf(bills, adv.map((p) => ({ code: p.code, at: p.created_at, paise: advanceLeft(p), mode: p.meta.mode ?? "cash" }))) });
}
