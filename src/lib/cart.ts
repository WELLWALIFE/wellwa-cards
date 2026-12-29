// Menu / cart → an order on WhatsApp (round 7 of docs/website-framework.md, "Modules B"). The pure part: reading a price the owner
// wrote, keeping a visitor's cart, and typing the order out for WhatsApp. No payment, nothing sent anywhere by this file — the website
// opens WhatsApp with the text and the visitor presses Send (components/site-adv/cart.tsx). Only the card's own prices are used: a
// price that is not one plain number ("₹1,299 onwards", "₹500–800", "Ask") is never guessed at; that line says "price on WhatsApp".

/** A price read from what the owner wrote: the number, its currency sign as written (₹, Rs.) and the unit ("kg", "piece"). */
export type ReadPrice = { amount: number; cur: string; unit: string };

export const CART_MAX_LINES = 30;
export const CART_MAX_QTY = 99;

/**
 * "₹1,099 / kg" → 1099 per kg, "₹60 / piece" → 60 per piece, "₹2,499" → 2499, "Rs. 450/-" → 450, "84,999" → 84999.
 * Null for anything that is not exactly one positive price: a range, "onwards", "from", "starting", words, two numbers, nothing.
 */
export function readPrice(input?: string | null): ReadPrice | null {
  const s = String(input ?? "").replace(/\s+/g, " ").trim();
  if (!s || s.length > 40) return null;
  const m = /^(₹|rs\.?|inr|रु\.?|रुपये)?\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(\/-)?\s*(?:(?:\/|per|प्रति)\s*([a-zऀ-ॿ][a-zऀ-ॿ .]{0,15}))?$/i.exec(s);
  if (!m) return null;
  const amount = Number(m[2].replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const cur = (m[1] ?? "").trim();
  return { amount, cur: /^rs/i.test(cur) ? "Rs." : cur === "" ? "₹" : cur, unit: (m[4] ?? "").trim().replace(/\.$/, "") };
}

/** 1234567 → "12,34,567" (Indian grouping, written by hand so the server and the browser agree); paise kept only when there are any. */
export function inr(n: number): string {
  const whole = Math.floor(Math.round(n * 100) / 100);
  const paise = Math.round((n - whole) * 100);
  const s = String(whole);
  const g = s.length <= 3 ? s : `${s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${s.slice(-3)}`;
  return paise ? `${g}.${String(paise).padStart(2, "0")}` : g;
}

/** A price as the website shows it (final test, 21 Dec 2026: a live site read "₹125000"): one plain price gets Indian commas and ₹
 *  ("125000" → "₹1,25,000", "Rs 1500/kg" → "Rs 1,500/kg"); anything else ("₹1,299 onwards", "₹500–800", "Ask") stays as written. */
export function priceText(input?: string | null): string {
  const s = String(input ?? "").trim();
  const p = readPrice(s);
  if (!p) return s;
  const out = s.replace(/\d[\d,]*(?:\.\d{1,2})?/, inr(p.amount));
  return /^(₹|rs\.?|inr|रु\.?|रुपये)/i.test(out) ? out : `₹${out}`;
}

/** Indian commas for a "₹" amount inside free text (a photo caption "Aura Plus — ₹125000" → "Aura Plus — ₹1,25,000"). Only "₹" and
 *  4+ plain digits; a number with commas, paise or a range after it stays as written. */
export function rupeeCommas(text: string): string {
  return text.replace(/₹\s?(\d{4,})(?!\d|[,.]\d)/g, (_m, d: string) => `₹${inr(Number(d))}`);
}

/** One line of a cart: the item's name as the owner wrote it, its price as written ("" = none), how many. */
export type CartLine = { name: string; price: string; qty: number };

const cleanName = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 120) : "");
const cleanQty = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(CART_MAX_QTY, Math.round(v))) : 0);

/** Whatever sessionStorage held (or anything else) → a cart: named lines, quantity 1–99, one line per name, at most 30. Never throws. */
export function cleanCart(input: unknown): CartLine[] {
  if (!Array.isArray(input)) return [];
  const out: CartLine[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    const name = cleanName(o.name), qty = cleanQty(o.qty);
    if (!name || qty < 1 || out.some((l) => l.name === name)) continue;
    out.push({ name, price: typeof o.price === "string" ? o.price.trim().slice(0, 40) : "", qty });
    if (out.length >= CART_MAX_LINES) break;
  }
  return out;
}

/** Add `by` of an item (a new line at the end, else the quantity grows, up to 99). A full cart takes no new line. */
export function addToCart(cart: CartLine[], name: string, price: string | undefined, by = 1): CartLine[] {
  const n = cleanName(name);
  if (!n) return cart;
  const i = cart.findIndex((l) => l.name === n);
  if (i < 0) return cart.length >= CART_MAX_LINES || by < 1 ? cart : [...cart, { name: n, price: (price ?? "").trim().slice(0, 40), qty: Math.min(CART_MAX_QTY, Math.round(by)) }];
  return cart.map((l, j) => (j === i ? { ...l, qty: Math.min(CART_MAX_QTY, l.qty + Math.round(by)) } : l));
}

/** Set a line's quantity; 0 (or less) takes the line out. */
export function setQty(cart: CartLine[], name: string, qty: number): CartLine[] {
  const q = cleanQty(qty);
  return q < 1 ? cart.filter((l) => l.name !== name) : cart.map((l) => (l.name === name ? { ...l, qty: q } : l));
}

export const cartCount = (cart: CartLine[]) => cart.reduce((n, l) => n + l.qty, 0);

/** The sum of the lines whose price is one plain number, and how many lines are "price on WhatsApp". `cur`: the first sign written. */
export function cartTotal(cart: CartLine[]): { total: number; cur: string; unpriced: number } {
  let total = 0, unpriced = 0, cur = "";
  for (const l of cart) {
    const p = readPrice(l.price);
    if (!p) { unpriced++; continue; }
    total += p.amount * l.qty;
    if (!cur) cur = p.cur;
  }
  return { total: Math.round(total * 100) / 100, cur: cur || "₹", unpriced };
}

/** A line's own amount ("₹2,198"), or null when its price is not one plain number. */
export function lineAmount(l: CartLine): string | null {
  const p = readPrice(l.price);
  return p ? `${p.cur}${inr(p.amount * l.qty)}` : null;
}

export type OrderExtras = { note?: string; name?: string; address?: string; /** the coupon, delivery and to-pay lines (lib/cart-rules.ts rulesLines) */ rules?: string[] };

/**
 * The order as the visitor sends it on WhatsApp, in the visitor's language: a greeting naming the business, one numbered line per item
 * (name × qty — price as written = amount, or "price on WhatsApp"), the total of the priced lines, then the note, name and address the
 * visitor typed (each only when given). Empty cart → "".
 */
export function orderText(cart: CartLine[], biz: string, hi: boolean, extra: OrderExtras = {}): string {
  if (!cart.length) return "";
  const t = (en: string, h: string) => (hi ? h : en);
  const lines = cart.map((l, i) => {
    const amt = lineAmount(l);
    const each = amt ? `${l.price.trim()}${l.qty > 1 ? ` = ${amt}` : ""}` : t("price on WhatsApp", "दाम WhatsApp पर");
    return `${i + 1}. ${l.name} × ${l.qty} — ${each}`;
  });
  const { total, cur, unpriced } = cartTotal(cart);
  const sum = total > 0
    ? `${t("Total", "कुल")}: ${cur}${inr(total)}${unpriced ? t(` + ${unpriced} item${unpriced > 1 ? "s" : ""} priced on WhatsApp`, ` + ${unpriced} आइटम का दाम WhatsApp पर`) : ""}`
    : t("Please tell me the total.", "कृपया कुल दाम बताइए।");
  const one = (v?: string) => (v ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const note = one(extra.note), name = one(extra.name), address = one(extra.address);
  return [
    t(`Hi ${biz}, I'd like to order (from your website):`, `नमस्ते ${biz}, मुझे ऑर्डर करना है (आपकी website से):`),
    ...lines,
    sum,
    ...(total > 0 ? extra.rules ?? [] : []),
    ...(note ? [`${t("Note", "नोट")}: ${note}`] : []),
    ...(name ? [`${t("Name", "नाम")}: ${name}`] : []),
    ...(address ? [`${t("Address", "पता")}: ${address}`] : []),
  ].join("\n");
}
