// Online payment in the cart of a customer's website (28 Dec 2026): the part that only thinks. What one thing costs, whether it can be paid
// for, what the visitor and the shop read, and when Razorpay is asked again. The server's part is lib/shop-pay-server.ts.
//
// The amount never comes from the browser. The visitor's phone sends names and quantities; the prices are read again here, from the shop's
// own products as its website shows them at this moment (the same steps the page is drawn with). The price the phone shows is sent along
// only to notice that it has changed: then the visitor sees the new total first and presses again.
import type { Card } from "@/lib/types";
import { inr, orderText, readPrice, type CartLine } from "@/lib/cart";
import { applyRules, type CartRules } from "@/lib/cart-rules";
import { activeAdvanced, advancedItems } from "@/lib/site-advanced";
import { publicCard } from "@/lib/site-ready";
import { shownCard } from "@/lib/site-catalog";
import { modulesOf } from "@/lib/site-modules";

/** One line of an order as it is kept: `price` as the website writes it (for one), `paise` for the whole line. */
export type PayLine = { name: string; qty: number; price: string; paise: number };
export type Refusal = { name: string; why: "gone" | "noprice" | "sold" };
export type Priced = { lines: PayLine[]; total: number; changed: { name: string; price: string }[]; refused: Refusal[] };

/** The name exactly as the cart keeps it (lib/cart.ts cleanName). */
const nameOf = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
/** Two prices are the same when number and unit are: "₹1,099 / kg" and "1099/kg"; "₹500 / kg" and "₹500 / 500 g" are not. */
const priceKey = (v: string) => v.toLowerCase().replace(/^\s*(?:₹|rs\.?|inr|रु\.?|रुपये)/, "").replace(/\/-/g, "").replace(/[\s,]/g, "").replace(/\.0+(?=\D|$)/, "");

/** The shop has no "sold out" switch: it takes a product off the website, or writes it on the product. "स्टॉक खत्म होने से पहले" is an offer. */
const SOLD_EN = /\b(?:sold[\s-]*out|out[\s-]*of[\s-]*stock|no[\s-]*stock|not[\s-]*available|unavailable|coming[\s-]*soon|stock[\s-]*(?:khatm|khatam|over|nahi))\b/i;
const SOLD_HI = /(?:ख़त्म|खत्म)(?!\s*(?:होने|हो\s*रह|से\s*पहले))|स्टॉक\s*(?:में\s*)?नहीं|उपलब्ध\s*नहीं|बिक\s*(?:गया|गई|गए|चुका|चुकी|चुके)|जल्द\s*आ/;
export const saysSoldOut = (...words: (string | null | undefined)[]) => words.some((w) => !!w && (SOLD_EN.test(w) || SOLD_HI.test(w)));

type Offer = { price: string; paise: number | null; sold: boolean };
/** Everything the website sells, under the name the cart gives it ("Shirt", "Shirt (Red)"), with every price the shop itself shows for that
 *  name. Mostly one; a home page copy can still carry another one (lib/card-products.ts keeps them in step): the product's own comes first.
 *  Samples, services (they have no price) and what is switched off are not in it. An MRP alone is the price, as on the page (priceOf). */
export function shopPrices(card: Card): Map<string, Offer[]> {
  const out = new Map<string, Offer[]>();
  const put = (rawName: string, price: string, sold: boolean, twin: boolean) => {
    const name = nameOf(rawName), p = readPrice(price), list = out.get(name) ?? [];
    // Sold out on the product itself: a home page copy that does not say so yet brings it back for nobody.
    if (!name || (twin && list.length > 0 && list.every((o) => o.sold)) || list.some((o) => priceKey(o.price) === priceKey(price))) return;
    out.set(name, [...list, { price, paise: p ? Math.round(p.amount * 100) : null, sold }]);
  };
  const items = advancedItems(shownCard(publicCard(card)));
  for (const twin of [false, true]) for (const i of items) {
    if (i.kind !== "product" || !!i.twin !== twin || i.item.sample) continue;
    const it = i.item, price = (it.price ?? "").trim() || (it.mrp ?? "").trim(), sold = saysSoldOut(it.name, it.badge, price);
    put(it.name, price, sold, twin);
    // The same eight a visitor can pick on the product's page (site-adv/product.tsx).
    for (const v of (it.variants ?? []).filter((x) => x?.name?.trim()).slice(0, 8)) put(`${it.name} (${v.name})`, (v.price ?? "").trim() || price, sold || saysSoldOut(v.name, v.price), twin);
  }
  return out;
}

/** What this cart costs in the shop now. `refused`: cannot be paid online; `changed`: costs something else than the visitor's phone shows. */
export function priceCart(card: Card, cart: CartLine[]): Priced {
  const prices = shopPrices(card), out: Priced = { lines: [], total: 0, changed: [], refused: [] };
  for (const l of cart) {
    const offers = prices.get(nameOf(l.name));
    if (!offers) { out.refused.push({ name: l.name, why: "gone" }); continue; }
    const seen = offers.find((o) => priceKey(o.price) === priceKey(l.price)), o = seen ?? offers.find((x) => !x.sold) ?? offers[0];
    if (o.sold) { out.refused.push({ name: l.name, why: "sold" }); continue; }
    if (o.paise === null || o.paise <= 0) { out.refused.push({ name: l.name, why: "noprice" }); continue; }
    if (!seen) out.changed.push({ name: l.name, price: o.price });
    out.lines.push({ name: nameOf(l.name), qty: l.qty, price: o.price, paise: o.paise * l.qty });
  }
  out.total = out.lines.reduce((n, l) => n + l.paise, 0);
  return out;
}

/** Is there a cart on this website that could take a payment? As visitors see the card: a paused website or one still in its wait has none,
 *  and the cart is a part of the Premium designs. */
export function cartOpen(card: Card): boolean {
  const c = publicCard(card);
  return c.site?.enabled === true && !!activeAdvanced(c.site, c.username) && modulesOf(c).cart?.on === true && (c.links ?? []).some((l) => l?.type === "whatsapp" && !!l.value?.trim());
}

/** For the shopkeeper's settings: how many of the products can be paid for online, and the first few that cannot. */
export function payable(card: Card): { can: number; cannot: string[] } {
  const prices = shopPrices(card);
  // A colour or size of a product is not counted as a product of its own.
  const all = [...prices].filter(([n]) => { const m = /^(.*\S) \((.+)\)$/.exec(n); return !m || !prices.has(m[1]); });
  const no = all.filter(([, o]) => o.every((x) => x.sold || !x.paise)).map(([n]) => n);
  return { can: all.length - no.length, cannot: no };
}

/* ---------------- the count in the shop's bill book ---------------- */

export type BookItem = { id: string; name: string; variant: string; qty: number; low_qty: number; serial: boolean };
/** What is known of an item besides its count: how many of a serial item were ever there and are there, and whether it was bought or sold. */
export type BookFacts = { units: number; left: number; bought: boolean; billed: boolean };
/** Is it finished? The website's products come into the bill book with one tap and a count of 0 that nobody made, and a shop that does not
 *  count goes below zero with its first bill. So 0 means "finished" only where somebody counted: it was bought in, has a warning level, or
 *  stands at exactly 0 after it was sold. */
export const bookOut = (i: Pick<BookItem, "qty" | "low_qty" | "serial">, f: BookFacts): boolean =>
  i.serial ? f.units > 0 && f.left === 0 : i.qty <= 0 && (i.low_qty > 0 || f.bought || (i.qty === 0 && f.billed));
/** The rows of the bill book that are this thing of the cart: "Shirt (Red)" is the item of that name, or "Shirt" with the variant "Red", else "Shirt". */
export function bookRows<T extends Pick<BookItem, "name" | "variant">>(name: string, rows: T[]): T[] {
  const low = (v: string) => nameOf(v).toLowerCase(), m = /^(.*\S) \((.+)\)$/.exec(name), base = m ? low(m[1]) : "", kind = m ? low(m[2]) : "";
  const exact = rows.filter((r) => low(r.name) === low(name) || (!!m && low(r.name) === base && low(r.variant) === kind));
  return exact.length || !m ? exact : rows.filter((r) => low(r.name) === base && !r.variant.trim());
}
/** The names to ask the bill book for. */
export const bookNames = (names: string[]) => [...new Set(names.flatMap((n) => { const m = /^(.*\S) \((.+)\)$/.exec(n); return m ? [n, m[1]] : [n]; }))].map((n) => n.slice(0, 100));

/* ---------------- an order ---------------- */

/** An order begun on WhatsApp (lib/wa-catalogue.ts): its cart_key is "wa:<owner>:<number>"; the paid word goes back to WhatsApp. */
export const WA_CART = "wa:";
/** The coupon and the delivery charge of the shop's rules (lib/cart-rules.ts) as two more lines of the order, in paise, so that the
 *  payment page, the receipt and the owner's WhatsApp all carry them: a coupon line below zero, a delivery line above. Nothing for no rules;
 *  a code that does not work is simply not applied (the cart has told the visitor already). `today` is YYYY-MM-DD in India. */
export function ruleLines(rules: CartRules | null, priced: PayLine[], code: string, hi: boolean, today: string): PayLine[] {
  if (!rules || !priced.length) return [];
  const a = applyRules(rules, priced.reduce((s, l) => s + l.paise, 0) / 100, code, today), out: PayLine[] = [];
  if (a.coupon && a.discount > 0) { const p = -Math.round(a.discount * 100); out.push({ name: `${hi ? "कूपन" : "Coupon"} ${a.coupon.code}`, qty: 1, price: `−${inr(a.discount)}`, paise: p }); }
  if (a.delivery > 0) out.push({ name: hi ? "डिलीवरी" : "Delivery", qty: 1, price: inr(a.delivery), paise: Math.round(a.delivery * 100) });
  return out;
}

export const sameLines = (a: PayLine[], b: PayLine[]) => a.length === b.length && a.every((l) => b.some((m) => m.name === l.name && m.qty === l.qty && m.paise === l.paise));
export const rs = (paise: number) => `₹${inr(paise / 100)}`;
/** "W-7K2M9Q": no 0/O, 1/I/L, so that it can be read out on the phone. */
const LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const orderCode = (bytes: Uint8Array) => `W-${[...bytes.slice(0, 6)].map((b) => LETTERS[b % LETTERS.length]).join("")}`;
/** "2 × Kaju Katli, 1 × Gift box" */
export const shortLines = (lines: PayLine[], max = 120) => { const s = lines.map((l) => `${l.qty} × ${l.name}`).join(", "); return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s; };
export const atTime = (iso: string, hi: boolean) => new Date(iso).toLocaleString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** The mark of an order that is paid for, on the customer in the shop's list. Its own word: "paid" may be a mark of the shopkeeper's. */
export const PAID_TAG = "paid-online";
export type OrderWords = { code: string; shop: string; lines: PayLine[]; total_paise: number; payment_id: string; test: boolean; lang: string; name: string; address: string; note: string };
/** What stands in the shop's customer list: first that it is paid and by which payment, then who gets it and where (a long order is cut at its
 *  end there), then the order as it comes over WhatsApp. `twice`: other payments for the same cart (order code or payment id) — the shop has to
 *  look, nothing is paid back by itself. */
export function paidText(o: OrderWords, twice: string[] = []): string {
  const hi = o.lang === "hi", sum = rs(o.total_paise), who = [[hi ? "नाम" : "Name", o.name], [hi ? "पता" : "Address", o.address], [hi ? "नोट" : "Note", o.note]];
  return [
    o.test ? `TEST: ${hi ? "असली पैसा नहीं आया" : "no real money"} · ${sum} · ${o.code} · ${o.payment_id}` : `${hi ? "PAID ONLINE: पैसा आ गया" : "PAID ONLINE"} ${sum} · ${o.code} · Razorpay ${o.payment_id}`,
    ...(twice.length ? [hi ? `⚠️ इसी ऑर्डर का पैसा दो बार आया है (${twice.join(", ")})। ग्राहक से पूछकर एक Razorpay से लौटा दें।` : `⚠️ This order was paid twice (${twice.join(", ")}). Ask the customer and return one in Razorpay.`] : []),
    ...who.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
    orderText(o.lines.map(({ name, qty, price }) => ({ name, qty, price })), o.shop, hi),
  ].join("\n");
}

/* ---------------- when to ask Razorpay again ---------------- */

const MIN = 60_000;
/** How long a payment page can be paid on. Razorpay asks for at least 15 minutes. */
export const LINK_MINUTES = 30;
/** The next look at an order that is not paid: often while the visitor may be paying, once just after the page has closed, and twice more for
 *  a payment that the bank let through late. null = nothing more to ask. */
export function nextLook(o: { created_at: string; link_until: string | null }, now: number): number | null {
  const from = Date.parse(o.created_at), end = o.link_until ? Date.parse(o.link_until) : from + LINK_MINUTES * MIN;
  if (now < end) return Math.min(now + (now - from < 10 * MIN ? 2 : 5) * MIN, end + 2 * MIN);
  for (const after of [2, 30, 12 * 60]) if (now < end + after * MIN) return end + after * MIN;
  return null;
}

/* ---------------- plain words ---------------- */

export type SayCode = "off" | "busy" | "wait" | "gone" | "noprice" | "sold" | "changed" | "twice" | "phone" | "empty" | "small" | "many";
type SayMore = { name?: string; price?: string; /** how many things cost something else now */ count?: number };
/** Why it did not go on, for the visitor. Every line says what to do next, and that no money was taken where they could fear it. */
export function say(code: SayCode, hi: boolean, m: SayMore = {}): string {
  const T = (en: string, h: string) => (hi ? h : en), n = `“${m.name ?? ""}”`, more = (m.count ?? 1) - 1;
  switch (code) {
    case "off": return T("This shop does not take online payment here right now. Please send the order on WhatsApp.", "यह दुकान अभी यहाँ online payment नहीं ले रही। कृपया ऑर्डर WhatsApp पर भेजें।");
    case "busy": return T("The payment page did not open, so nothing was paid just now. Please try again in a minute, or send the order on WhatsApp.", "Payment का पेज नहीं खुला, इसलिए अभी कोई पैसा नहीं कटा। एक मिनट बाद फिर कोशिश करें, या ऑर्डर WhatsApp पर भेजें।");
    // An earlier page of the same order may have been paid and nobody can say so yet: never "no money was taken" here.
    case "wait": return T("Your earlier payment is still being checked. If money left your account, do not pay again. Please look again in a few minutes.", "आपका पिछला payment अभी check हो रहा है। अगर पैसा कट गया है तो दोबारा न दें। कुछ मिनट बाद फिर देखें।");
    case "gone": return T(`${n} is no longer on this website. Please take it out of the order.`, `${n} अब इस website पर नहीं है। कृपया इसे ऑर्डर से हटा दें।`);
    case "noprice": return T(`${n} has no fixed price, so it cannot be paid for online. Take it out, or send the whole order on WhatsApp.`, `${n} का पक्का दाम नहीं लिखा है, इसलिए इसका online payment नहीं हो सकता। इसे हटा दें, या पूरा ऑर्डर WhatsApp पर भेजें।`);
    case "sold": return T(`${n} is sold out. Please take it out of the order.`, `${n} अभी खत्म है। कृपया इसे ऑर्डर से हटा दें।`);
    case "changed": return T(`The price has changed: ${n} is now ${m.price}${more > 0 ? `, and ${more} more` : ""}. Please look at the new total and press Pay again.`, `दाम बदल गया है: ${n} अब ${m.price} है${more > 0 ? `, और ${more} चीज़ों का भी` : ""}। नया कुल देखकर फिर से Pay दबाएँ।`);
    case "twice": return T("The same things were paid for from this mobile number a short while ago. Do you want to order them once more?", "इसी मोबाइल नंबर से इन्हीं चीज़ों का पैसा थोड़ी देर पहले दिया जा चुका है। क्या इन्हें एक बार और मँगाना है?");
    case "phone": return T("Type your 10-digit mobile number, so that the shop can reach you.", "अपना 10 अंकों का मोबाइल नंबर लिखें, ताकि दुकान आपसे बात कर सके।");
    case "empty": return T("The order is empty.", "ऑर्डर खाली है।");
    case "small": return T("The total is less than ₹1.", "कुल ₹1 से कम है।");
    case "many": return T("Too many tries. Please wait a few minutes, or send the order on WhatsApp.", "बहुत बार कोशिश हुई। कुछ मिनट रुककर करें, या ऑर्डर WhatsApp पर भेजें।");
  }
}
