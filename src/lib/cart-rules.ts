// Coupon codes and delivery charges of a website's cart (29 Dec 2026, "Website के cart में payment": Dukaan's best). The owner writes
// a few rules once — "SAVE10: 10% off above ₹500 till 31 Jan", "delivery ₹40, free above ₹499" — and the cart works them out for every
// order: in the WhatsApp order text, on the receipt, and (when the online payment takes them) in the amount paid. The rules live in the
// column cards.cart_rules (migration 0155), never inside the card's own JSON, and reach the website as card.site.cartRules.
// Pure: reading, cleaning and applying. Tested in cart-rules.test.mjs. Isomorphic: no 'use client', no 'server-only'.
import { inr } from "@/lib/cart";

export type Coupon = { code: string; /** "pct" = percent off, "flat" = rupees off */ kind: "pct" | "flat"; value: number; /** the cart (priced lines) must come to at least this, rupees; 0 = any */ min: number; /** last day, YYYY-MM-DD; "" = no end */ until: string; /** rupees, cap of a percent discount; 0 = none */ cap: number };
export type Delivery = { /** rupees for an order below `free`; 0 = free delivery */ charge: number; /** free delivery from this cart value, rupees; 0 = never free (when charge > 0) */ free: number; /** only these pincodes are served; empty = everywhere */ pincodes: string[]; /** "Delivery in 2 days", shown under the total */ note: string };
export type CartRules = { coupons: Coupon[]; delivery: Delivery | null };

export const MAX_COUPONS = 12;
const CODE = /^[A-Z0-9]{3,16}$/;
const money = (v: unknown, most = 10_00_000) => { const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[₹,\s]/g, "")) : NaN; return Number.isFinite(n) && n >= 0 ? Math.min(most, Math.round(n * 100) / 100) : 0; };
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
export const cleanCode = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);

/** Whatever was stored or typed → rules the cart can trust. Null when nothing useful is in it (no coupon box, no delivery line). */
export function cleanRules(input: unknown): CartRules | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>, seen = new Set<string>(), coupons: Coupon[] = [];
  for (const raw of Array.isArray(o.coupons) ? o.coupons : []) {
    if (!raw || typeof raw !== "object") continue;
    const c = raw as Record<string, unknown>, code = cleanCode(c.code), kind = c.kind === "flat" ? "flat" : "pct", value = money(c.value);   // a percent above 100 is refused below, never cut down to 100
    if (!CODE.test(code) || seen.has(code) || value <= 0 || (kind === "pct" && value > 100)) continue;
    seen.add(code); coupons.push({ code, kind, value, min: money(c.min), until: day(c.until), cap: kind === "pct" ? money(c.cap) : 0 });
    if (coupons.length >= MAX_COUPONS) break;
  }
  const d = o.delivery && typeof o.delivery === "object" ? (o.delivery as Record<string, unknown>) : null;
  const pins = d && Array.isArray(d.pincodes) ? [...new Set(d.pincodes.map((p) => String(p).replace(/\D/g, "")).filter((p) => /^\d{6}$/.test(p)))].slice(0, 200) : [];
  const delivery: Delivery | null = d ? { charge: money(d.charge, 10_000), free: money(d.free), pincodes: pins, note: String(d.note ?? "").replace(/\s+/g, " ").trim().slice(0, 120) } : null;
  const useful = coupons.length > 0 || (delivery !== null && (delivery.charge > 0 || delivery.pincodes.length > 0 || delivery.note !== ""));
  return useful ? { coupons, delivery } : null;
}

export type Applied = {
  /** the priced lines' sum, rupees */
  items: number;
  /** the coupon that worked, or null; `why` says what went wrong with the code typed */
  coupon: Coupon | null; why: "" | "unknown" | "expired" | "min" | "nothing";
  discount: number; delivery: number; /** delivery could not be worked out: no priced lines (0 is then shown as "on WhatsApp") */ deliveryOpen: boolean;
  /** this pincode is not served */
  outside: boolean;
  payable: number;
};

/**
 * What the cart comes to under the rules: the discount of the code typed (if it is known, not past its day, and the cart reaches its
 * minimum; a percent discount is capped), then the delivery charge (free from `free`, counted on the cart after the discount), then the
 * amount to pay. `today` is YYYY-MM-DD (IST). An empty or unknown pincode is served when no list is set.
 */
export function applyRules(rules: CartRules | null, items: number, code: string, today: string, pincode = ""): Applied {
  const base = Math.max(0, Math.round(items * 100) / 100), typed = cleanCode(code);
  let coupon: Coupon | null = null, why: Applied["why"] = "", discount = 0;
  if (typed) {
    const c = rules?.coupons.find((x) => x.code === typed) ?? null;
    if (!c) why = "unknown";
    else if (c.until && today > c.until) why = "expired";
    else if (base < c.min) why = "min";
    else if (base <= 0) why = "nothing";
    else { coupon = c; discount = c.kind === "flat" ? Math.min(base, c.value) : Math.min(c.cap > 0 ? c.cap : Infinity, (base * c.value) / 100); discount = Math.round(discount * 100) / 100; }
  }
  const after = Math.max(0, base - discount), d = rules?.delivery ?? null, pin = pincode.replace(/\D/g, "");
  const outside = !!d && d.pincodes.length > 0 && /^\d{6}$/.test(pin) && !d.pincodes.includes(pin);
  const deliveryOpen = !!d && d.charge > 0 && base <= 0;
  const delivery = d && d.charge > 0 && base > 0 && !(d.free > 0 && after >= d.free) ? d.charge : 0;
  return { items: base, coupon, why, discount, delivery, deliveryOpen, outside, payable: Math.round((after + delivery) * 100) / 100 };
}

/** The lines under the items in the order text: the coupon, the delivery, the amount to pay. Only what applies; nothing for no rules. */
export function rulesLines(a: Applied, hi: boolean, cur = "₹"): string[] {
  const out: string[] = [];
  if (a.coupon) out.push(hi ? `Coupon ${a.coupon.code}: −${cur}${inr(a.discount)}` : `Coupon ${a.coupon.code}: −${cur}${inr(a.discount)}`);
  if (a.delivery > 0) out.push(hi ? `Delivery: ${cur}${inr(a.delivery)}` : `Delivery: ${cur}${inr(a.delivery)}`);
  if (a.coupon || a.delivery > 0) out.push(hi ? `देना है: ${cur}${inr(a.payable)}` : `To pay: ${cur}${inr(a.payable)}`);
  return out;
}

/** Why a code did not work, in the visitor's words. */
export function couponSay(why: Applied["why"], c: Coupon | null, hi: boolean): string {
  switch (why) {
    case "unknown": return hi ? "यह coupon code नहीं मिला।" : "This coupon code is not known.";
    case "expired": return hi ? "इस coupon की तारीख़ निकल गई।" : "This coupon has ended.";
    case "min": return hi ? `यह coupon ₹${inr(c?.min ?? 0)} से ऊपर के ऑर्डर पर चलता है।` : `This coupon works on orders above ₹${inr(c?.min ?? 0)}.`;
    case "nothing": return hi ? "पहले कुछ चुनें जिसका दाम लिखा हो।" : "Pick something with a price first.";
    default: return "";
  }
}
/** "Free delivery above ₹499 · ₹40 below it" for the cart's foot. */
export function deliverySay(d: Delivery | null, hi: boolean): string {
  if (!d) return "";
  const bits: string[] = [];
  if (d.charge > 0 && d.free > 0) bits.push(hi ? `₹${inr(d.free)} से ऊपर delivery free, नीचे ₹${inr(d.charge)}` : `Free delivery above ₹${inr(d.free)}, ₹${inr(d.charge)} below it`);
  else if (d.charge > 0) bits.push(hi ? `Delivery ₹${inr(d.charge)}` : `Delivery ₹${inr(d.charge)}`);
  else bits.push(hi ? "Delivery free" : "Free delivery");
  if (d.pincodes.length) bits.push(hi ? `सिर्फ़ ${d.pincodes.length} pincode में` : `${d.pincodes.length} pincodes served`);
  if (d.note) bits.push(d.note);
  return bits.join(" · ");
}

/* ---------------- the owner's text form ---------------- */

/** One coupon a line, as the owner types it: "SAVE10 10% min 500 till 2027-01-31 max 200" or "FLAT50 ₹50". Order of the words after
 *  the code and the value does not matter; what is not understood is left out by cleanRules. */
export function couponsFromText(text: string): Coupon[] {
  const out: unknown[] = [];
  for (const line of text.split(/\n/)) {
    const words = line.replace(/,/g, " ").trim().split(/\s+/).filter(Boolean); if (words.length < 2) continue;
    const code = words[0], v = words[1], pct = /%$/.test(v), value = Number(v.replace(/[₹%\s]/g, ""));
    const at = (k: string) => { const i = words.findIndex((w) => w.toLowerCase() === k); return i >= 0 ? words[i + 1] ?? "" : ""; };
    out.push({ code, kind: pct ? "pct" : "flat", value, min: Number(at("min").replace(/[₹]/g, "")) || 0, until: at("till") || at("until"), cap: Number(at("max").replace(/[₹]/g, "")) || 0 });
  }
  return cleanRules({ coupons: out })?.coupons ?? [];
}
/** The same the other way, for the box. */
export const couponsToText = (cs: Coupon[]) => cs.map((c) => [c.code, c.kind === "pct" ? `${c.value}%` : `₹${c.value}`, c.min ? `min ${c.min}` : "", c.until ? `till ${c.until}` : "", c.cap ? `max ${c.cap}` : ""].filter(Boolean).join(" ")).join("\n");
