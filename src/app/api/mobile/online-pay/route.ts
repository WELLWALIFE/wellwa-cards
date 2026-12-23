// The business's own Razorpay account for its bills (owner only; lib/merchant-pay.ts):
//   GET                         → { connected, keyId (middle hidden), test }
//   PUT { keyId, keySecret }    → checks the keys with Razorpay, then keeps them (the secret sealed)
//   DELETE                      → forgets them
import { NextResponse } from "next/server";
import { msCtx, msDenied } from "@/lib/mobile-server";
import { merchantPayState, removeMerchantKeys, saveMerchantKeys } from "@/lib/merchant-pay";
import { rateLimited } from "@/lib/api-security";

export async function GET(request: Request) {
  const c = await msCtx(request, new URL(request.url).searchParams.get("as"));
  if (!c.ok) return c.res;
  if (!c.access.owner) return NextResponse.json({ connected: false, keyId: "", test: false, owner: false });
  return NextResponse.json({ ...(await merchantPayState(c.scope.ownerId)), owner: true });
}

export async function PUT(request: Request) {
  const b = (await request.json().catch(() => null)) as { as?: string; keyId?: unknown; keySecret?: unknown } | null;
  if (!b) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const c = await msCtx(request, b.as ?? null);
  if (!c.ok) return c.res;
  if (!c.access.owner) return msDenied("set up online payment");
  if (rateLimited(`onlinepay:${c.scope.ownerId}`, 8, 10 * 60_000)) return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  const r = await saveMerchantKeys(c.scope.ownerId, b.keyId, b.keySecret);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ok: true, ...(await merchantPayState(c.scope.ownerId)), owner: true });
}

export async function DELETE(request: Request) {
  const c = await msCtx(request, new URL(request.url).searchParams.get("as"));
  if (!c.ok) return c.res;
  if (!c.access.owner) return msDenied("set up online payment");
  if (!(await removeMerchantKeys(c.scope.ownerId))) return NextResponse.json({ error: "Could not remove. Please try again." }, { status: 500 });
  return NextResponse.json({ ok: true, connected: false, keyId: "", test: false, owner: true });
}
