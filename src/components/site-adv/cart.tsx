"use client";
// Menu / cart → an order on WhatsApp (round 7 of docs/website-framework.md, "Modules B"). Drawn only when the OWNER switched the order
// cart on (editor → Settings → Website modules; card.site.modules.cart) and the card has a WhatsApp number:
//   • <CartAdd>: a "+ Add" on an item with a price (the catalogue's every layout through its ask button, the Kitchen's menu rows and
//     dishes, an item's own page), a − n + stepper once it is in the cart;
//   • <CartBar>: a small sticky bar (count, total of the prices that are one plain number) that opens the order: quantities, a note,
//     name and address (optional), "Send order on WhatsApp" — WhatsApp opens with the order typed out (lib/cart.ts orderText).
// The same order is also saved in the shop's Customers list (/api/shop/order), so it is not lost when the WhatsApp message is never sent or
// the number is not linked. The cart is kept per website in sessionStorage (gone when the tab closes).
// Payment: only when the owner switched it on for this website (card.site.cartPay). Then, and only then, cart-pay.tsx is asked for and puts
// "Pay online" under the WhatsApp button; if it does not come (no internet), the order goes over WhatsApp as everywhere else.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Minus, Plus, ShoppingBag, X } from "lucide-react";
import type { Card, CardLink } from "@/lib/types";
import { addToCart, cartCount, cartTotal, cleanCart, inr, lineAmount, orderText, setQty, type CartLine } from "@/lib/cart";
import { applyRules, couponSay, deliverySay, rulesLines } from "@/lib/cart-rules";
import { modulesOf } from "@/lib/site-modules";

export type CartCtx = { card: Card; hi: boolean; t: (s: string) => string; ui: (en: string, hi: string) => string; wa?: CardLink; waHref: (text?: string) => string; track: (k: string) => void };

/* ---- the cart of one website, shared by every button on the page (one store, no provider needed) ---- */

const EMPTY: CartLine[] = [];
const carts = new Map<string, CartLine[]>();
const subs = new Set<() => void>();
const keyOf = (u: string) => `site-cart:${u}`;
export function cartNow(u: string): CartLine[] {
  if (typeof window === "undefined") return EMPTY;
  let c = carts.get(u);
  if (!c) {
    try { c = cleanCart(JSON.parse(sessionStorage.getItem(keyOf(u)) ?? "[]")); } catch { c = []; }
    if (!c.length) c = EMPTY;
    carts.set(u, c);
  }
  return c;
}
export function keepCart(u: string, next: CartLine[]) {
  carts.set(u, next.length ? next : EMPTY);
  try { if (next.length) sessionStorage.setItem(keyOf(u), JSON.stringify(next)); else sessionStorage.removeItem(keyOf(u)); } catch { /* private mode: the cart lives for this page only */ }
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function useCart(username: string): [CartLine[], (next: CartLine[]) => void] {
  const lines = useSyncExternalStore(subscribe, () => cartNow(username), () => EMPTY);
  return [lines, (next) => keepCart(username, next)];
}

type Pay = typeof import("@/components/site-adv/cart-pay");
/** "Pay online" for this website: null = it is not on, or its file has not come. */
function usePay(on: boolean): Pay | null {
  const [pay, setPay] = useState<Pay | null>(null);
  useEffect(() => {
    if (!on) return;
    let gone = false;
    import("@/components/site-adv/cart-pay").then((m) => { if (!gone) setPay(m); }).catch(() => undefined);
    return () => { gone = true; };
  }, [on]);
  return on ? pay : null;
}

/** Is the order cart on for this website? (the owner's switch, and a WhatsApp number to send the order to) */
export const cartOn = (x: { card: Card; wa?: unknown }): boolean => !!x.wa && modulesOf(x.card).cart?.on === true;

/** "+ Add" on an item with a price; − n + once it is in the cart. Nothing when the cart is off or the item has no price. `round`:
 *  a 44 px round "+" (beside a round WhatsApp button). */
export function CartAdd({ x, name, price, round = false, className = "" }: { x: CartCtx; name: string; price?: string; round?: boolean; className?: string }) {
  const [lines, set] = useCart(x.card.username);
  if (!cartOn(x) || !name.trim() || !(price ?? "").trim()) return null;
  const line = lines.find((l) => l.name === name.replace(/\s+/g, " ").trim());
  const label = x.t(name);
  if (line) {
    return (
      <span className={`ct-step ${className}`} role="group" aria-label={`${label}: ${line.qty}`}>
        <button type="button" onClick={() => set(setQty(lines, line.name, line.qty - 1))} aria-label={x.ui("One less", "एक कम")}><Minus size={16} /></button>
        <output aria-live="polite">{line.qty}</output>
        <button type="button" onClick={() => { set(setQty(lines, line.name, line.qty + 1)); x.track("cart-more"); }} aria-label={x.ui("One more", "एक और")}><Plus size={16} /></button>
      </span>
    );
  }
  return (
    <button type="button" className={`ct-add ${round ? "ct-round" : ""} ${className}`} onClick={() => { set(addToCart(lines, name, price)); x.track("cart-add"); }} aria-label={`${x.ui("Add to order", "ऑर्डर में जोड़ें")}: ${label}`}>
      <Plus size={round ? 20 : 16} />{!round && <span>{x.ui("Add", "जोड़ें")}</span>}
    </button>
  );
}

/** The sticky bar and the order sheet. Drawn once per page (index.tsx), in the design's accent. */
export function CartBar({ x, biz, accent }: { x: CartCtx; biz: string; accent: string }) {
  const [lines, set] = useCart(x.card.username);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [addr, setAddr] = useState("");
  const [phone, setPhone] = useState("");
  const [coupon, setCoupon] = useState("");
  const [today] = useState(() => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10));   // the day in India, once per sheet
  const pay = usePay(cartOn(x) && x.card.site?.cartPay === true);
  const phoneBox = useRef<HTMLInputElement>(null);
  const shut = useCallback(() => setOpen(false), []);
  const typedBefore = useCallback((w: { name: string; phone: string; address: string; note: string }) => { setPhone((v) => v || w.phone); setName((v) => v || w.name); setAddr((v) => v || w.address); setNote((v) => v || w.note); }, []);
  if (!cartOn(x) || (!lines.length && !pay)) return null;
  if (!lines.length) return pay ? <div className="ct-root" style={{ ["--ct-acc" as string]: accent }}><pay.CartOrder x={x} alone onAlone={shut} /></div> : null;
  const n = cartCount(lines);
  const { total, cur, unpriced } = cartTotal(lines);
  const sum = total > 0 ? `${cur}${inr(total)}` : "";
  // Coupon and delivery (lib/cart-rules.ts): the owner's rules, when there are any; the lines go into the order text. The online payment
  // still charges the items alone (its amount is worked out on the server from the products): the shop settles the rest on WhatsApp.
  const rules = x.card.site?.cartRules ?? null;
  const ap = applyRules(rules, total, coupon, today), ruleLines = rulesLines(ap, x.hi, cur), couponNote = couponSay(ap.why, rules?.coupons.find((c) => c.code === coupon.toUpperCase().replace(/[^A-Z0-9]/g, "")) ?? null, x.hi);
  const text = orderText(lines, biz, x.hi, { note, name, address: addr, rules: ruleLines });
  /** The shop's account gets the same order (kept even if WhatsApp is closed without sending). Never blocks the WhatsApp link. */
  const tell = () => { try { void fetch("/api/shop/order", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ username: x.card.username, text, name, phone, address: addr, total }) }).catch(() => undefined); } catch { /* the WhatsApp order still goes */ } };
  return (
    <div className="ct-root" style={{ ["--ct-acc" as string]: accent }}>
      {pay && <pay.CartOrder x={x} alone={false} onAlone={shut} />}
      {!open && (
        <button type="button" className="ct-bar" onClick={() => { setOpen(true); x.track("cart-open"); }}>
          <span className="ct-bag"><ShoppingBag size={18} /><b>{n}</b></span>
          <span className="ct-bar-t">{x.hi ? `${n} आइटम` : `${n} item${n > 1 ? "s" : ""}`}{sum && <> · <b>{sum}</b></>}{unpriced > 0 && sum ? " +" : ""}</span>
          <span className="ct-bar-go">{x.ui("View order", "ऑर्डर देखें")}</span>
        </button>
      )}
      {open && (
        <div className="ct-wrap" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={x.ui("Your order", "आपका ऑर्डर")}>
          <div className="ct-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ct-head"><b>{x.ui("Your order", "आपका ऑर्डर")}</b><button type="button" onClick={() => setOpen(false)} aria-label={x.ui("Close", "बंद करें")}><X size={18} /></button></div>
            <ul className="ct-lines">
              {lines.map((l) => {
                const amt = lineAmount(l);
                return (
                  <li key={l.name}>
                    <span className="ct-l-name">{x.t(l.name)}<small>{amt ? (l.qty > 1 ? `${l.price} × ${l.qty}` : l.price) : x.ui("Price on WhatsApp", "दाम WhatsApp पर")}</small></span>
                    <span className="ct-step ct-step-sm" role="group" aria-label={`${x.t(l.name)}: ${l.qty}`}>
                      <button type="button" onClick={() => set(setQty(lines, l.name, l.qty - 1))} aria-label={x.ui("One less", "एक कम")}><Minus size={15} /></button>
                      <output>{l.qty}</output>
                      <button type="button" onClick={() => set(setQty(lines, l.name, l.qty + 1))} aria-label={x.ui("One more", "एक और")}><Plus size={15} /></button>
                    </span>
                    <b className="ct-l-amt">{amt ?? "—"}</b>
                  </li>
                );
              })}
            </ul>
            <p className="ct-total"><span>{x.ui("Total", "कुल")}</span><b>{sum || x.ui("On WhatsApp", "WhatsApp पर")}</b></p>
            {rules && rules.coupons.length > 0 && sum && <label className="ct-f"><span>{x.ui("Coupon code (if you have one)", "Coupon code (अगर है)")}</span><input value={coupon} maxLength={16} autoCapitalize="characters" onChange={(e) => setCoupon(e.target.value)} />{couponNote && <small>{couponNote}</small>}</label>}
            {sum && ruleLines.length > 0 && <p className="ct-small">{ruleLines.join(" · ")}</p>}
            {rules?.delivery && <p className="ct-small">🛵 {deliverySay(rules.delivery, x.hi)}</p>}
            {unpriced > 0 && sum && <p className="ct-small">{x.hi ? `${unpriced} आइटम का दाम WhatsApp पर पता चलेगा।` : `${unpriced} item${unpriced > 1 ? "s are" : " is"} priced on WhatsApp.`}</p>}
            <label className="ct-f"><span>{x.ui("Note (optional)", "नोट (अगर कुछ कहना हो)")}</span><textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={x.ui("Less sugar, pick-up at 6 pm…", "कम मीठा, शाम 6 बजे लेने आऊँगा…")} /></label>
            <div className="ct-two">
              <label className="ct-f"><span>{x.ui("Name (optional)", "नाम (वैकल्पिक)")}</span><input value={name} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value)} /></label>
              <label className="ct-f"><span>{x.ui("Address (optional)", "पता (वैकल्पिक)")}</span><input value={addr} maxLength={300} autoComplete="street-address" onChange={(e) => setAddr(e.target.value)} /></label>
            </div>
            <label className="ct-f"><span>{pay ? x.ui("Your mobile number (needed to pay online)", "आपका मोबाइल नंबर (online payment के लिए ज़रूरी)") : x.ui("Your mobile number (optional)", "आपका मोबाइल नंबर (वैकल्पिक)")}</span><input ref={phoneBox} value={phone} maxLength={15} inputMode="tel" autoComplete="tel" onChange={(e) => setPhone(e.target.value)} /></label>
            <a className="ct-send" href={x.waHref(text)} target="_blank" rel="noreferrer" onClick={() => { x.track("cart-send"); tell(); }}>{x.ui("Send order on WhatsApp", "WhatsApp पर ऑर्डर भेजें")}</a>
            {pay
              ? <pay.CartPay x={x} lines={lines} set={set} who={{ name, phone, address: addr, note }} coupon={ap.coupon ? ap.coupon.code : ""} onPhone={() => phoneBox.current?.focus()} onBack={typedBefore} />
              : <p className="ct-small">{x.ui("No payment here — the shop confirms your order and the total on WhatsApp.", "यहाँ कोई पेमेंट नहीं — दुकान WhatsApp पर ऑर्डर और कुल दाम पक्का करेगी।")}</p>}
            <button type="button" className="ct-clear" onClick={() => { set([]); setOpen(false); }}>{x.ui("Empty the cart", "कार्ट खाली करें")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The add buttons sit inside the design's own sections (its tokens: a whole-page design's --acc, else the Premium --accent); the bar
 *  and the sheet take the accent handed in. Taps ≥ 44 px, text ≥ 15 px, nothing wider than the phone. */
export const CART_CSS = `
.ct-add,.ct-step{--c:var(--acc,var(--ind,var(--m,var(--accent,#111))));--on:var(--acc-ink,var(--on-accent,#fff))}
.ct-add{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:44px;padding:0 16px;border:0;border-radius:999px;background:var(--c);color:var(--on);font:inherit;font-size:15px;font-weight:700;line-height:1;cursor:pointer;flex:none}
.ct-add.ct-round{padding:0;width:44px}
.ct-step{display:inline-flex;align-items:center;gap:2px;min-height:44px;border:1.5px solid var(--c);border-radius:999px;padding:0 2px;flex:none;color:inherit}
.ct-step button{display:grid;place-items:center;width:40px;height:40px;border:0;border-radius:999px;background:none;color:var(--c);cursor:pointer}
.ct-step output{min-width:1.8em;text-align:center;font-weight:700;font-size:16px;font-variant-numeric:tabular-nums}
.kt-row .ct-add,.kt-row .ct-step,.ic-cart{margin-top:8px}
.ct-add.pd-cart,.ct-step.pd-cart{margin-top:12px;min-height:48px}.ct-add.pd-cart{padding:0 22px}
.ct-root{--ct-paper:var(--paper,#fff);--ct-ink:var(--ink,#111)}
.ct-bar{position:fixed;left:50%;transform:translateX(-50%);bottom:max(12px,env(safe-area-inset-bottom));z-index:92;display:flex;align-items:center;gap:12px;width:min(calc(100% - 24px),520px);min-height:56px;padding:6px 8px 6px 14px;border:0;border-radius:999px;background:var(--ct-acc);color:#fff;font:inherit;font-size:15px;box-shadow:0 12px 30px rgba(0,0,0,.28);cursor:pointer;text-align:left}
.ct-bag{position:relative;display:grid;place-items:center;flex:none}
.ct-bag b{position:absolute;top:-8px;right:-10px;min-width:18px;height:18px;padding:0 4px;border-radius:999px;background:#fff;color:var(--ct-acc);font-size:12px;line-height:18px;text-align:center}
.ct-bar-t{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ct-bar-go{flex:none;display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:999px;background:#fff;color:var(--ct-acc);font-weight:700}
.ct-wrap{position:fixed;inset:0;z-index:96;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center}
@media(min-width:640px){.ct-wrap{align-items:center;padding:16px}}
.ct-sheet{width:100%;max-width:480px;max-height:90vh;overflow:auto;overflow-x:hidden;background:var(--ct-paper);color:var(--ct-ink);border-radius:24px 24px 0 0;padding:20px 18px max(20px,env(safe-area-inset-bottom));font-size:15px;line-height:1.45}
@media(min-width:640px){.ct-sheet{border-radius:24px}}
.ct-head{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:18px;margin-bottom:6px}
.ct-head button{display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:999px;background:color-mix(in srgb,var(--ct-ink) 8%,transparent);color:inherit;cursor:pointer}
.ct-lines{list-style:none;margin:0;padding:0}
.ct-lines li{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"n a" "s s";gap:6px 10px;align-items:center;padding:12px 0;border-bottom:1px solid color-mix(in srgb,var(--ct-ink) 12%,transparent)}
@media(min-width:420px){.ct-lines li{grid-template-columns:minmax(0,1fr) auto auto;grid-template-areas:"n s a"}}
.ct-l-name{grid-area:n;font-weight:600;overflow-wrap:anywhere}
.ct-l-name small{display:block;font-weight:400;font-size:15px;opacity:.7}
.ct-lines .ct-step{grid-area:s;justify-self:start;--c:var(--ct-acc)}
.ct-l-amt{grid-area:a;text-align:right;font-variant-numeric:tabular-nums}
.ct-total{display:flex;justify-content:space-between;gap:12px;margin:14px 0 4px;font-size:18px}
.ct-small{margin:6px 0 0;font-size:15px;opacity:.72}
.ct-f{display:flex;flex-direction:column;gap:6px;margin-top:12px;min-width:0}
.ct-f span{font-size:15px;font-weight:600}
.ct-f input,.ct-f textarea{width:100%;box-sizing:border-box;padding:11px 13px;border:1px solid color-mix(in srgb,var(--ct-ink) 22%,transparent);border-radius:12px;background:transparent;color:inherit;font:inherit;font-size:16px}
.ct-two{display:grid;gap:0 12px}
@media(min-width:420px){.ct-two{grid-template-columns:1fr 1fr}}
.ct-send{display:flex;align-items:center;justify-content:center;min-height:52px;margin-top:16px;border-radius:999px;background:#1fa855;color:#fff;font-weight:700;font-size:16px;text-decoration:none}
.ct-clear{display:block;margin:10px auto 0;min-height:44px;padding:0 12px;border:0;background:none;color:inherit;font:inherit;font-size:15px;text-decoration:underline;opacity:.7;cursor:pointer}
`;
