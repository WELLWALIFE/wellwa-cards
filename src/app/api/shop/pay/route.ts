// A website's cart → "Pay online" (components/site-adv/cart-pay.tsx):
//   POST the cart          → { url }: the payment page of the SHOP's own Razorpay account, or { error } in the visitor's language
//   GET ?id=<order>&t=<…>  → how that order stands (paid, open, off), for the cart the visitor comes back to and for the receipt page.
//                            404 = there is no such order; 503 = nobody can say just now (the cart then forgets nothing and asks again)
// Public, like /api/shop/order: same-origin, rate-limited. The names and quantities are the visitor's; every price is read again from the
// shop's own products (lib/shop-pay-server.ts), a total sent along would not even be looked at. Nothing here works for a shop that has not
// switched it on.
import { NextResponse } from "next/server";
import { clientKey, rateLimited, sameOrigin, sameOriginStrict } from "@/lib/api-security";
import { cleanCart } from "@/lib/cart";
import { rs, say } from "@/lib/shop-pay";
import { orderNow, receiptLink, startPayment } from "@/lib/shop-pay-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export async function POST(request: Request) {
  if (!sameOriginStrict(request)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 20_000) return NextResponse.json({ error: "Too much." }, { status: 413 });
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const username = text(b?.username, 64).toLowerCase(), key = text(b?.key, 40).toLowerCase(), hi = b?.hi === true;
  if (!b || b.website || !username || !/^[0-9a-f-]{16,40}$/.test(key)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  // One visitor, and one shop: nobody fills a shop's Razorpay account with payment pages that no customer asked for.
  if (rateLimited(clientKey(request, "shop-pay"), 15, 10 * 60_000) || rateLimited(`shop-pay:${username}`, 150, 10 * 60_000)) return NextResponse.json({ error: say("many", hi), code: "many" }, { status: 429 });
  const r = await startPayment({
    username, key, hi, cart: cleanCart(b.lines), name: text(b.name, 100), phone: text(b.phone, 20), address: text(b.address, 300), note: text(b.note, 300), coupon: text(b.coupon, 16), again: b.again === true, before: b.before === true,
  }).catch((e) => { console.error("[shop-pay]", (e as Error)?.message); return null; });
  if (!r) { const code = b.before === true ? "wait" : "busy"; return NextResponse.json({ error: say(code, hi), code }, { status: 502 }); }
  if (!r.ok) return NextResponse.json({ error: r.error, code: r.code, ...(r.item ? { item: r.item } : {}), ...(r.prices ? { prices: r.prices } : {}) }, { status: r.status });
  return NextResponse.json({ url: r.url, paid: r.paid, id: r.id, t: r.t, code: r.code });
}

export async function GET(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  if (rateLimited(clientKey(request, "shop-pay-ask"), 150, 10 * 60_000)) return NextResponse.json({ error: "Please wait a little." }, { status: 429 });
  const q = new URL(request.url).searchParams, now = Date.now();
  const x = await orderNow(q.get("id") ?? "", q.get("t") ?? "", now).catch(() => "silent" as const);
  if (x === "silent") return NextResponse.json({ error: say("wait", false) }, { status: 503, headers: { "cache-control": "no-store" } });
  if (!x) return NextResponse.json({ error: "Order not found." }, { status: 404, headers: { "cache-control": "no-store" } });
  const open = x.status === "open" && !!x.link_url && Date.parse(x.link_until ?? "") > now;
  return NextResponse.json({ state: x.status === "paid" ? "paid" : open ? "open" : "off", code: x.code, total: rs(x.total_paise), receipt: receiptLink(x), ...(open ? { pay: x.link_url } : {}) }, { headers: { "cache-control": "no-store" } });
}
