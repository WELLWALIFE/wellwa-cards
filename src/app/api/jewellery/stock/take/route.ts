// Stock-take: GET every piece of the shop as a short line (tag, status, what it is, where it is kept), so the stock-take screen
// can say which tags were not seen and which scanned tags should not be on the counter. Reads only; nothing is changed.
// Needs the "stock" right.
import { NextResponse } from "next/server";
import { jwCtx, jwDenied, jwHas } from "@/lib/jewellery-server";
import { allRows } from "@/lib/jewellery-more-server";
import type { TakePiece } from "@/lib/jewellery-stock-take";

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await jwCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  const { scope, setup, access } = c;
  if (!jwHas(access, "stock")) return jwDenied("see the stock");
  const cols = "tag,status,item_type,descr,purity,net_mg,counter";
  const base = `jw_stock?owner_id=eq.${scope.ownerId}&select=${cols}`;
  // What should be in the shop is read whole; pieces that left (sold, melted, returned) only tell why a scanned tag is odd.
  const [own, gone] = await Promise.all([
    allRows<TakePiece>(`${base}&status=in.(in_stock,approval)&order=seq`),
    allRows<TakePiece>(`${base}&status=in.(sold,melted,returned)&order=seq.desc`, 20000),
  ]);
  if (!own.complete) return NextResponse.json({ error: "Could not read the whole stock. Please try again." }, { status: 500 });
  return NextResponse.json({ pieces: [...own.rows, ...gone.rows], goneComplete: gone.complete, purities: setup.purities, items: setup.items });
}
