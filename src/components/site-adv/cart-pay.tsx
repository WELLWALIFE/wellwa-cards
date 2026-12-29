"use client";
// "Pay online" in the order cart (28 Dec 2026). cart.tsx asks for this file only on a website whose owner switched it on (Bills & accounts →
// Settings → Online payment; card.site.cartPay, set by the public read from a column, never by the card itself):
//   • <CartPay>: the button under "Send order on WhatsApp", and what goes wrong in plain words. The browser sends names and quantities; what
//     they cost is worked out by the server (api/shop/pay). Then the visitor is on the payment page of the shop's own Razorpay account.
//   • <CartOrder>: the visitor is back. The server is asked how the order stands; what was paid for leaves the cart, and the receipt is one tap away.
// Nobody pays twice: the cart keeps one key until it is paid, and the server gives one open payment page to one key.
import { useEffect, useState, useSyncExternalStore } from "react";
import { Check, Loader2, X } from "lucide-react";
import { cartTotal, inr, readPrice, setQty, type CartLine } from "@/lib/cart";
import { SITE_URL } from "@/lib/site-url";
import { cartNow, keepCart, type CartCtx } from "@/components/site-adv/cart";

/* ---- what this tab knows of the payment it began; kept like the cart, for as long as the tab is open ---- */

export type Who = { name: string; phone: string; address: string; note: string };
type Began = { key: string; id: string; t: string; code: string; total: string; /** what was in the cart then */ sent: [string, number][]; /** what the visitor had typed; goes when it is paid */ who?: Who; paid?: boolean; /** the visitor came back and it was not paid */ back?: boolean };
const began = new Map<string, Began | null>();
const subs = new Set<() => void>();
const keyOf = (u: string) => `site-order:${u}`;
function orderNow(u: string): Began | null {
  if (typeof window === "undefined") return null;
  let o = began.get(u);
  if (o === undefined) {
    try { const j = JSON.parse(sessionStorage.getItem(keyOf(u)) ?? "null") as Began | null; o = j && typeof j.key === "string" && Array.isArray(j.sent) ? j : null; } catch { o = null; }
    began.set(u, o);
  }
  return o;
}
function keepOrder(u: string, o: Began | null) {
  began.set(u, o);
  try { if (o) sessionStorage.setItem(keyOf(u), JSON.stringify(o)); else sessionStorage.removeItem(keyOf(u)); } catch { /* private mode: known on this page only */ }
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const useOrder = (u: string) => useSyncExternalStore(subscribe, () => orderNow(u), () => null);
const newKey = () => { try { return crypto.randomUUID(); } catch { return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join(""); } };
const receiptOf = (o: Began) => `${SITE_URL}/wo/${o.id}?t=${o.t}`;

/** Paid: what was paid for leaves the cart; what was put in afterwards stays. */
function paidFor(u: string, o: Began) {
  let cart: CartLine[] = cartNow(u);
  for (const [name, qty] of o.sent) { const l = cart.find((c) => c.name === name); if (l) cart = setQty(cart, name, l.qty - qty); }
  keepOrder(u, { ...o, paid: true, back: false, who: undefined });
  keepCart(u, cart);
}
const asking = new Set<string>();
/** How does the order of this tab stand? true = ask again soon: its payment page is still open, or nobody could say just now. Only "there is no
 *  such order" forgets it: with its key gone, the same cart could be paid for a second time. */
async function look(u: string): Promise<boolean> {
  const o = orderNow(u);
  if (!o?.id || o.paid || asking.has(u)) return false;
  asking.add(u);
  try {
    const r = await fetch(`/api/shop/pay?id=${o.id}&t=${o.t}`, { cache: "no-store" }), j = (await r.json().catch(() => null)) as { state?: string } | null;
    if (r.status === 404) keepOrder(u, null);
    else if (j?.state === "paid") paidFor(u, o);
    else if (j?.state && !o.back) keepOrder(u, { ...o, back: true });
    return j?.state === "open" || r.status >= 500;
  } catch { return true; } finally { asking.delete(u); }
}

/** Always there while online payment is on: asks when the page opens and when the visitor comes back to it. With an empty cart (`alone`) it
 *  draws the strip that leads to the receipt. */
export function CartOrder({ x, alone, onAlone }: { x: CartCtx; alone: boolean; onAlone: () => void }) {
  const u = x.card.username, o = useOrder(u);
  useEffect(() => {
    let timer = 0, turn = 0;
    const ask = () => { window.clearTimeout(timer); void look(u).then((more) => { if (more && ++turn <= 12) timer = window.setTimeout(ask, 10_000); }); };
    const back = () => { if (document.visibilityState === "visible") ask(); };
    ask();
    window.addEventListener("pageshow", back); document.addEventListener("visibilitychange", back);
    return () => { window.clearTimeout(timer); window.removeEventListener("pageshow", back); document.removeEventListener("visibilitychange", back); };
  }, [u]);
  useEffect(() => { if (alone) onAlone(); }, [alone, onAlone]);
  if (!alone || !o?.paid) return null;
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PAY_CSS }} />
      <div className="ct-bar ctp-done" role="status">
        <Check size={20} aria-hidden="true" />
        <span className="ct-bar-t"><b>{o.total}</b> {x.ui("paid", "मिल गए")}</span>
        <a className="ct-bar-go" href={receiptOf(o)}>{x.ui("Receipt", "रसीद")}</a>
        <button type="button" onClick={() => keepOrder(u, null)} aria-label={x.ui("Close", "बंद करें")}><X size={18} /></button>
      </div>
    </>
  );
}

type Trouble = { text: string; /** the thing that cannot be paid for */ item?: string; /** the same was paid for a moment ago: once more? */ again?: boolean };

/** The second button of the order sheet. `who`: what the visitor typed; `onPhone`: puts them on the box for their number; `onBack`: back from
 *  the payment page without paying, what they had typed goes into the empty boxes again. */
export function CartPay({ x, lines, set, who, coupon = "", onPhone, onBack }: { x: CartCtx; lines: CartLine[]; set: (next: CartLine[]) => void; who: Who; /** the coupon code that worked in the cart (lib/cart-rules.ts); the server reads the rules again */ coupon?: string; onPhone: () => void; onBack: (typed: Who) => void }) {
  const u = x.card.username, o = useOrder(u);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<Trouble | null>(null);
  // Back from the payment page with the browser's own button: the page is as it was left, the button would still say "Opening…".
  useEffect(() => { const back = () => setBusy(false); window.addEventListener("pageshow", back); return () => window.removeEventListener("pageshow", back); }, []);
  const typed = o && !o.paid ? o.who : undefined;
  useEffect(() => { if (typed) onBack(typed); }, [typed, onBack]);
  const { total, cur } = cartTotal(lines), sum = `${cur}${inr(total)}`, loose = lines.find((l) => !readPrice(l.price));

  async function pay(again = false) {
    if (busy) return;
    if (who.phone.replace(/\D/g, "").length < 10) { setBad({ text: x.ui("Type your 10-digit mobile number, so that the shop can reach you.", "अपना 10 अंकों का मोबाइल नंबर लिखें, ताकि दुकान आपसे बात कर सके।") }); onPhone(); return; }
    setBusy(true); setBad(null); x.track("cart-pay");
    // The key is kept before anything is sent: a second press after a lost answer finds the same order.
    const was = o && !o.paid ? o : null, key = was?.key ?? newKey(), sent = lines.map((l): [string, number] => [l.name, l.qty]);
    if (!was) keepOrder(u, { key, id: "", t: "", code: "", total: "", sent: [] });
    const r = await fetch("/api/shop/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: u, key, lines, ...who, coupon, hi: x.hi, again, before: !!was?.id }) }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { url?: string; paid?: boolean; id?: string; t?: string; code?: string; error?: string; item?: string; prices?: { name: string; price: string }[] } | null;
    if (r?.ok && j?.url && j.id && j.t) {
      const now: Began = { key, id: j.id, t: j.t, code: j.code ?? "", total: sum, sent, who };
      if (j.paid) paidFor(u, was?.id === j.id ? was : now); else keepOrder(u, now);
      location.href = j.url;
      return;
    }
    if (j?.prices) set(lines.map((l) => { const p = j.prices!.find((q) => q.name === l.name); return p ? { ...l, price: p.price } : l; }));
    // The server knows a thing by the shop's own name; on a page in another language the visitor reads another one.
    const named = j?.item ?? j?.prices?.[0]?.name;
    setBad({ text: (named ? j?.error?.replace(named, () => x.t(named)) : j?.error) ?? x.ui("No answer. Please check your internet and press again.", "जवाब नहीं आया। Internet देखकर फिर से दबाएँ।"), item: j?.item, again: j?.code === "twice" });
    setBusy(false);
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PAY_CSS }} />
      {loose
        ? <p className="ct-small">{x.hi ? `Online payment तब होगा जब हर चीज़ का पक्का दाम लिखा हो। “${x.t(loose.name)}” का नहीं लिखा है।` : `You can pay online when every item has a fixed price. “${x.t(loose.name)}” has none.`}</p>
        : <button type="button" className="ctp-pay" disabled={busy} onClick={() => void pay()}>{busy && <Loader2 size={18} className="ctp-spin" aria-hidden="true" />}{busy ? x.ui("Opening the payment page…", "Payment का पेज खुल रहा है…") : x.hi ? `${sum} online दें` : `Pay ${sum} online`}</button>}
      {bad && (
        <div className="ctp-note ctp-warn" role="alert">
          <div>{bad.text}</div>
          {bad.item && lines.some((l) => l.name === bad.item) && <button type="button" onClick={() => { set(setQty(lines, bad.item!, 0)); setBad(null); }}>{x.ui("Take it out", "इसे हटा दें")}</button>}
          {bad.again && <button type="button" onClick={() => void pay(true)}>{x.ui("Yes, order once more", "हाँ, एक बार और मँगाना है")}</button>}
        </div>
      )}
      {!bad && o?.id && o.paid && <div className="ctp-note"><div>{x.hi ? `✓ पिछले ऑर्डर ${o.code} के ${o.total} मिल गए हैं।` : `✓ Your last order ${o.code} (${o.total}) is paid.`}</div><a href={receiptOf(o)}>{x.ui("Receipt", "रसीद")}</a></div>}
      {!bad && o?.id && !o.paid && o.back && <div className="ctp-note ctp-warn" role="status"><div>{x.hi ? `ऑर्डर ${o.code} का पैसा अभी नहीं मिला है। अगर पैसा कट गया है तो दोबारा न दें।` : `Order ${o.code} is not paid yet. If money left your account, do not pay again.`}</div><a href={receiptOf(o)}>{x.ui("See how it stands", "यहाँ देखें")}</a></div>}
      <p className="ct-small">{x.ui("On WhatsApp the shop confirms your order and the total. Online you pay the shop straight away by UPI, card or netbanking; delivery is agreed with the shop.", "WhatsApp पर दुकान ऑर्डर और कुल दाम पक्का करेगी। Online में UPI, card या netbanking से पैसा सीधे दुकान को जाता है; delivery की बात दुकान से होगी।")}</p>
    </>
  );
}

/** Beside CART_CSS, whose classes and colours it uses; drawn only with these parts. */
const PAY_CSS = `
.ctp-pay{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;margin-top:10px;padding:0 16px;border:0;border-radius:999px;background:var(--ct-acc);color:#fff;font:inherit;font-size:16px;font-weight:700;cursor:pointer}
.ctp-pay[disabled]{opacity:.65;cursor:default}
.ctp-spin{animation:ctp-spin 1s linear infinite}@keyframes ctp-spin{to{transform:rotate(360deg)}}
.ctp-note{margin-top:10px;padding:12px 14px;border-radius:14px;background:color-mix(in srgb,var(--ct-ink) 7%,transparent);font-size:15px;line-height:1.45}
.ctp-note.ctp-warn{box-shadow:inset 0 0 0 1.5px #d97706}
.ctp-note button,.ctp-note a{display:inline-flex;align-items:center;min-height:44px;margin-right:16px;padding:0;border:0;background:none;color:inherit;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer}
.ct-bar.ctp-done{cursor:default}
.ctp-done .ct-bar-go{text-decoration:none}
.ctp-done button{display:grid;place-items:center;flex:none;width:44px;height:44px;margin-right:-4px;border:0;border-radius:999px;background:none;color:inherit;cursor:pointer}
`;
