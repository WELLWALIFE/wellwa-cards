// The business's own Razorpay account for its bills and its website's cart (owner only; lib/merchant-pay.ts, lib/shop-pay-server.ts):
//   GET                         → { connected, keyId (middle hidden), test, carts: the account's websites with their switch, or null }
//   PUT { keyId, keySecret }    → checks the keys with Razorpay, then keeps them (the secret sealed)
//   PUT { cart: { id, on } }    → online payment in that website's cart, on or off
//   DELETE                      → forgets them; the cart's switch goes off with them
import { NextResponse } from "next/server";
import { msCtx, msDenied } from "@/lib/mobile-server";
import { merchantPayState, removeMerchantKeys, saveMerchantKeys } from "@/lib/merchant-pay";
import { cartSites, closeOpenOrders, setCartPay } from "@/lib/shop-pay-server";
import { rateLimited } from "@/lib/api-security";

/** What the settings card draws. The websites are read only when there is an account to pay into. */
async function stateOf(ownerId: string) {
  const s = await merchantPayState(ownerId);
  return { ...s, owner: true, carts: s.connected ? await cartSites(ownerId).catch(() => null) : null };
}

export async function GET(request: Request) {
  const c = await msCtx(request, new URL(request.url).searchParams.get("as"));
  if (!c.ok) return c.res;
  if (!c.access.owner) return NextResponse.json({ connected: false, keyId: "", test: false, owner: false });
  return NextResponse.json(await stateOf(c.scope.ownerId));
}

export async function PUT(request: Request) {
  const b = (await request.json().catch(() => null)) as { as?: string; keyId?: unknown; keySecret?: unknown; cart?: { id?: unknown; on?: unknown } } | null;
  if (!b) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const c = await msCtx(request, b.as ?? null);
  if (!c.ok) return c.res;
  if (!c.access.owner) return msDenied("set up online payment");
  if (b.cart) {
    const r = await setCartPay(c.scope.ownerId, String(b.cart.id ?? ""), b.cart.on === true);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, ...(await stateOf(c.scope.ownerId)) });
  }
  if (rateLimited(`onlinepay:${c.scope.ownerId}`, 8, 10 * 60_000)) return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  const r = await saveMerchantKeys(c.scope.ownerId, b.keyId, b.keySecret, () => closeOpenOrders(c.scope.ownerId));
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ok: true, ...(await stateOf(c.scope.ownerId)) });
}

export async function DELETE(request: Request) {
  const c = await msCtx(request, new URL(request.url).searchParams.get("as"));
  if (!c.ok) return c.res;
  if (!c.access.owner) return msDenied("set up online payment");
  await closeOpenOrders(c.scope.ownerId, { off: true }).catch(() => undefined);
  if (!(await removeMerchantKeys(c.scope.ownerId))) return NextResponse.json({ error: "Could not remove. Please try again." }, { status: 500 });
  return NextResponse.json({ ok: true, connected: false, keyId: "", test: false, owner: true, carts: null });
}
