import "server-only";
// Catalogue and payment INSIDE WhatsApp (29 Dec 2026; the row where Interakt / Wati / AiSensy and Meta's own app lead). The customer sees
// the shop's products as a tap-list on the official number, picks, and gets the bill with a payment page of the SHOP's own Razorpay account
// (lib/merchant-pay.ts, the keys its bills and its website cart use; Shubhora never holds the money). The paid order is one row of
// shop_orders like a website order (migration 0146; lib/shop-pay-server.ts asks Razorpay and writes it into Bills & accounts), and the
// customer hears on WhatsApp that it is paid.
//
//   catalogueSettings() / saveCatalogueSettings()   the shop's switch, in owner_prefs.crm.waCatalogue (OFF for every shop until the owner
//                                                   switches it on in WhatsApp settings; payment needs the Razorpay keys as well)
//   listMessages()                                  the products as WhatsApp tap-lists (ten rows a message: Meta's limit), always — no Meta
//                                                   catalog needed; catalogMessage() when the shop has connected one (catalogId)
//   catalogueTurn()                                 one inbound message on the official number: a tap on a row, "Pay", "what do you have?"
//   afterAi()                                       the AI's two tools: its [[CATALOGUE]] mark sends the list, its ORDER line makes the bill
//   placeOrder()                                    the bill and the payment page; orderDetailsMessage() when WhatsApp Payments (India) is set
//   tellPaid()                                      after the payment (called by lib/shop-pay-server.ts record)
//   sendCatalogueTo()                               "Send my catalogue" in the CRM chat (official number, or the QR number as plain text)
// The thinking part that the QR bridge shares is bridge/catalogue-text.mjs. Tested in wa-catalogue.test.mjs; nothing real is sent there.
import crypto from "node:crypto";
import { restAsService } from "@/lib/poster-server";
import { changeCrm, readCrm, type Crm } from "@/lib/shop-settings";
import { askMerchantKeys, closePayLink, makePayLink } from "@/lib/merchant-pay";
import { receiptLink, settle, wakeOrders, type ShopOrder } from "@/lib/shop-pay-server";
import { LINK_MINUTES, WA_CART, orderCode, rs, shortLines, type PayLine } from "@/lib/shop-pay";
import { SITE_URL } from "@/lib/site-url";
import { cloudAccount, logCloud, sendCloud, type CloudAccount } from "@/lib/wa-cloud";
import { getBrandTraining, sellerSiteUrl, type ChatOrder } from "@/lib/wa-ai";
import { isBsuid } from "@/lib/wa-api-calc";
import { wayFor } from "@/lib/wa-way";
import { bridge, ownerPlanExpiry } from "@/lib/crm-server";
import { ownerAlert } from "@/lib/owner-alert";
import { notify } from "@/lib/notify";
import type { Card } from "@/lib/types";
import { SETTINGS_KEY, asksCatalogue, catalogueItems, catalogueOn, catalogueText, cut, itemsFromStock, matchLines } from "../../bridge/catalogue-text.mjs";
import { shopItems } from "../../bridge/shop-desk.mjs";

export type CatItem = { id: string; name: string; price: string; paise: number; sold: boolean; category: string; badge: string; image: string };
export type CatalogueSettings = { on: boolean; /** the shop's Meta catalog (Commerce Manager), when it connected one */ catalogId: string; /** the Razorpay configuration name of WhatsApp Payments (India) in Meta Business Suite */ payConfig: string };
const MIN = 60_000;
const enc = encodeURIComponent;
const iso = (t: number) => new Date(t).toISOString();
const S = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const rest = async <T,>(q: string, init?: RequestInit) => restAsService<T>(q, { signal: AbortSignal.timeout(10_000), ...init }).catch(() => ({ ok: false, status: 0, data: null as T | null, text: "" }));
const list = <T,>(r: { data: T[] | null }): T[] => (Array.isArray(r.data) ? r.data : []);

/* ---------------- the switch ---------------- */

export function settingsIn(crm: Crm | null): CatalogueSettings {
  const s = (crm?.[SETTINGS_KEY] ?? {}) as Partial<CatalogueSettings>;
  return { on: catalogueOn(crm), catalogId: S(s.catalogId, 25), payConfig: S(s.payConfig, 60) };
}
/** null = the database gave no answer (never "off": the owner would be asked to switch on what is on). */
export async function catalogueSettings(ownerId: string): Promise<CatalogueSettings | null> {
  const crm = await readCrm(ownerId);
  return crm ? settingsIn(crm) : null;
}
const onCache = new Map<string, { at: number; on: boolean }>();
/** The switch for the message flow: read once a minute for each shop; off when it cannot be read. */
async function isOn(ownerId: string): Promise<boolean> {
  const c = onCache.get(ownerId);
  if (c && Date.now() - c.at < MIN) return c.on;
  const s = await catalogueSettings(ownerId);
  if (s) onCache.set(ownerId, { at: Date.now(), on: s.on });
  if (onCache.size > 2000) onCache.clear();
  return s?.on ?? c?.on ?? false;
}
export async function saveCatalogueSettings(ownerId: string, patch: Partial<CatalogueSettings>): Promise<{ ok: true; settings: CatalogueSettings } | { ok: false; error: string }> {
  const catalogId = patch.catalogId === undefined ? undefined : S(patch.catalogId, 40).replace(/\s/g, "");
  if (catalogId && !/^\d{6,25}$/.test(catalogId)) return { ok: false, error: "The catalog ID is a number (Meta Commerce Manager → your catalog → Settings)." };
  const payConfig = patch.payConfig === undefined ? undefined : S(patch.payConfig, 80);
  if (payConfig && !/^[A-Za-z0-9_.-]{1,60}$/.test(payConfig)) return { ok: false, error: "The payment configuration name has letters, digits, _ . - only (Meta Business Suite → WhatsApp Manager → Payment configurations)." };
  if (patch.on === true) {
    const shop = await shopCatalogue(ownerId, true);
    if (!shop) return { ok: false, error: "Could not read your products just now. Please try again." };
    if (!shop.items.length) return { ok: false, error: "Add your products first (Create → Products, or items with a price in Bills & accounts). Then switch this on." };
  }
  const next = await changeCrm(ownerId, (crm) => {
    const cur = settingsIn(crm), s = { ...cur, ...(patch.on !== undefined ? { on: patch.on === true } : {}), ...(catalogId !== undefined ? { catalogId } : {}), ...(payConfig !== undefined ? { payConfig } : {}) };
    return s.on === cur.on && s.catalogId === cur.catalogId && s.payConfig === cur.payConfig ? crm : { ...crm, [SETTINGS_KEY]: { ...s, at: iso(Date.now()) } };
  });
  if (!next) return { ok: false, error: "Could not save. Please try again." };
  onCache.delete(ownerId);
  return { ok: true, settings: settingsIn(next) };
}

/* ---------------- the shop and its products ---------------- */

export type Shop = { card: Card | null; cardId: string | null; items: CatItem[]; link: string; name: string; hi: boolean };
const shopCache = new Map<string, { at: number; shop: Shop }>();
/** The products a customer may be shown (the website's, else the bill book's priced items), the shop's name and its website link.
 *  null = the database gave no answer. Kept a minute. */
export async function shopCatalogue(ownerId: string, fresh = false): Promise<Shop | null> {
  const c = shopCache.get(ownerId);
  if (!fresh && c && Date.now() - c.at < MIN) return c.shop;
  const r = await rest<{ id: string; username: string; active: boolean | null; data: Card }[]>(`cards?owner_id=eq.${ownerId}&order=created_at.desc&limit=1&select=id,username,active,data`);
  if (!r.ok) return null;
  const row = list(r)[0], card = row?.data ? { ...row.data, id: row.id, username: row.username } : null;
  let items = catalogueItems(card) as CatItem[];
  if (!items.length) {
    const stock = await shopItems({ owner: ownerId, rest: async (q: string) => list(await rest<Record<string, unknown>[]>(q)) }).catch(() => null);
    if (!stock && !card) return null;
    items = itemsFromStock(stock ?? []) as CatItem[];
  }
  const link = card ? sellerSiteUrl(card, await getBrandTraining(card.username).catch(() => null)) : "";
  const shop: Shop = { card, cardId: row?.id ?? null, items, link, name: (card?.company || card?.name || "").replace(/\s+/g, " ").trim().slice(0, 60), hi: card?.language !== "en" };
  shopCache.set(ownerId, { at: Date.now(), shop });
  if (shopCache.size > 500) shopCache.clear();
  return shop;
}

/* ---------------- the messages (Meta's shapes; field names in this one place) ----------------
 * Interactive list (developers.facebook.com/docs/whatsapp/cloud-api/messages/interactive-list-messages, read 29 Dec 2026): at most 10 rows
 * in ALL sections together, 10 sections, row title 24 letters, row description 72, section title 24, button 20, body 4096, footer 60. */
export const ROWS_PER_LIST = 10;
/** The ids the customer's taps come back with (interactive.list_reply.id / button_reply.id). */
export const ROW = "wacat:", PAY = "wacat:pay", MORE = "wacat:more", CLEAR = "wacat:clear";
type Words = { shop: string; link: string; hi: boolean };
const T = (hi: boolean, en: string, h: string) => (hi ? h : en);

/** The products as tap-lists, ten rows a message, the rows of one kind together under its name. Each row: the price, the offer word, "sold
 *  out". The website link stands in the body so that the customer can see everything there. */
export function listMessages(items: CatItem[], o: Words): Record<string, unknown>[] {
  const pages: CatItem[][] = [];
  for (let i = 0; i < items.length; i += ROWS_PER_LIST) pages.push(items.slice(i, i + ROWS_PER_LIST));
  return pages.map((page, n) => {
    const sections: { title: string; rows: { id: string; title: string; description: string }[] }[] = [];
    for (const it of page) {
      const title = cut(it.category, 24) || T(o.hi, "Products", "प्रोडक्ट"), last = sections[sections.length - 1];
      const row = { id: `${ROW}${it.id}`, title: cut(it.name, 24), description: cut([it.price, it.badge, it.sold ? T(o.hi, "sold out", "अभी खत्म") : ""].filter(Boolean).join(" · "), 72) };
      if (last && last.title === title) last.rows.push(row); else sections.push({ title, rows: [row] });
    }
    const body = [
      `🛍️ ${o.shop ? `${o.shop} — ` : ""}${T(o.hi, "catalogue", "कैटलॉग")}${pages.length > 1 ? ` (${n + 1}/${pages.length})` : ""}`,
      T(o.hi, "Tap a thing to add it to your order.", "जो चाहिए उस पर tap करें, order में जुड़ जाएगा।"),
      ...(o.link ? [`${T(o.hi, "Full list and photos:", "पूरी list और फ़ोटो:")} ${o.link}`] : []),
    ].join("\n");
    return { type: "list", body: { text: body.slice(0, 4096) }, footer: { text: T(o.hi, "Prices may change", "दाम बदल सकते हैं").slice(0, 60) }, action: { button: T(o.hi, "See the list", "list देखें").slice(0, 20), sections } };
  });
}
/** The shop's whole Meta catalog in one message (the number must be connected to that catalog in WhatsApp Manager). Sent before the lists
 *  when the shop set a catalog id: the customer gets photos and Meta's own cart; what they pick comes back as a message of type "order". */
export function catalogMessage(o: Words): Record<string, unknown> {
  return { type: "catalog_message", body: { text: `🛍️ ${o.shop ? `${o.shop} — ` : ""}${T(o.hi, "our catalogue. Tap below to see everything with photos and pick.", "हमारा कैटलॉग। नीचे tap करके फ़ोटो के साथ देखें और चुनें।")}`.slice(0, 1024) }, footer: { text: T(o.hi, "Prices may change", "दाम बदल सकते हैं") }, action: { name: "catalog_message" } };
}

export type Line = { id: string; name: string; qty: number; paise: number };
const sumOf = (lines: Line[]) => lines.reduce((n, l) => n + l.paise * l.qty, 0);
const linesText = (lines: Line[]) => lines.map((l) => `• ${l.qty} × ${l.name} — ${rs(l.paise * l.qty)}`).join("\n");
/** What is in the order so far, with the three buttons: pay, add more, clear. */
export function basketMessage(lines: Line[], hi: boolean): Record<string, unknown> {
  const text = [`🛒 ${T(hi, "Your order", "आपका order")}`, linesText(lines), `${T(hi, "Total", "कुल")}: ${rs(sumOf(lines))}`, "", T(hi, "Want to pay now? Tap below.", "अभी pay करना है? नीचे tap करें।")].join("\n");
  const b = (id: string, title: string) => ({ type: "reply", reply: { id, title: title.slice(0, 20) } });
  return { type: "button", body: { text: text.slice(0, 1024) }, action: { buttons: [b(PAY, T(hi, "Pay now", "Payment link लें")), b(MORE, T(hi, "Add more", "और जोड़ें")), b(CLEAR, T(hi, "Clear", "हटाएँ"))] } };
}
/** The bill with the payment page's link, as the customer reads it. */
export function billText(o: { shop: string; code: string; lines: PayLine[]; total: number; link: string; hi: boolean; test: boolean; minutes?: number }): string {
  return [
    `🧾 ${T(o.hi, "Your bill", "आपका बिल")}${o.shop ? ` — ${o.shop}` : ""} · ${o.code}`,
    ...o.lines.map((l) => `• ${l.qty} × ${l.name} — ${rs(l.paise)}`),
    `*${T(o.hi, "Total", "कुल")}: ${rs(o.total)}*`,
    "",
    `${T(o.hi, "Pay here (UPI, card, net banking):", "यहाँ pay करें (UPI, card, net banking):")}\n${o.link}`,
    T(o.hi, `The link works for ${o.minutes ?? LINK_MINUTES} minutes. You get a message here as soon as it is paid.`, `यह link ${o.minutes ?? LINK_MINUTES} मिनट चलेगा। Payment होते ही यहीं message आ जाएगा।`),
    ...(o.test ? [T(o.hi, "(TEST: no real money is taken.)", "(TEST: असली पैसा नहीं कटेगा।)")] : []),
  ].join("\n");
}
/** The order said back without a payment page: the shop takes no online payment here (no Razorpay keys), so the shop confirms it. */
export function notedText(o: { shop: string; lines: Line[]; hi: boolean }): string {
  return [`🛒 ${T(o.hi, "Your order is noted", "आपका order नोट हो गया")}`, linesText(o.lines), `*${T(o.hi, "Total", "कुल")}: ${rs(sumOf(o.lines))}*`, "", T(o.hi, `${o.shop || "The shop"} will confirm it with you here, with the way to pay. 🙏`, `${o.shop || "दुकान"} यहीं आपसे पक्का करेगी और payment का तरीका बताएगी 🙏`)].join("\n");
}

/* Meta "order_details" — WhatsApp Payments India through the shop's Razorpay (developers.facebook.com/documentation/business-messaging/
 * whatsapp/payments/payments-in/pg, read 29 Dec 2026). The customer pays INSIDE WhatsApp; Meta's webhook then reports statuses[] of
 * type "payment" with payment.reference_id. The field names stand here once; a shop needs the configuration approved by Meta first. */
const OD = {
  TYPE: "order_details", ACTION: "review_and_pay",
  /** "physical-goods" needs the customer's address (beneficiaries); a WhatsApp order has none yet, so the bill goes as this. */
  GOODS: "digital-goods",
  PAY_SETTING: "payment_gateway", GATEWAY: "razorpay", CURRENCY: "INR", OFFSET: 100, STATUS: "pending",
} as const;
export function orderDetailsMessage(o: { referenceId: string; payConfig: string; code: string; lines: PayLine[]; total: number; text: string; orderId: string; catalogId?: string; hi: boolean }): Record<string, unknown> {
  const amount = (paise: number) => ({ value: paise, offset: OD.OFFSET });
  return {
    type: OD.TYPE, body: { text: o.text.slice(0, 1024) }, footer: { text: T(o.hi, "Pay safely inside WhatsApp", "WhatsApp में ही सुरक्षित pay करें").slice(0, 60) },
    action: { name: OD.ACTION, parameters: {
      reference_id: o.referenceId.replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 35), type: OD.GOODS,
      payment_settings: [{ type: OD.PAY_SETTING, payment_gateway: { type: OD.GATEWAY, configuration_name: o.payConfig.slice(0, 60), razorpay: { receipt: o.code.slice(0, 40), notes: { order_id: o.orderId, order_code: o.code } } } }],
      currency: OD.CURRENCY, total_amount: amount(o.total),
      order: {
        status: OD.STATUS, ...(o.catalogId ? { catalog_id: o.catalogId } : {}),
        items: o.lines.map((l) => ({ name: l.name.slice(0, 60), amount: amount(Math.round(l.paise / l.qty)), quantity: l.qty, ...(o.catalogId ? { retailer_id: l.name.slice(0, 60) } : { country_of_origin: "India" }) })),
        subtotal: amount(o.total), tax: { ...amount(0), description: T(o.hi, "included", "शामिल") },
      },
    } },
  };
}

/* ---------------- the order and its payment page ---------------- */

const COLS = "id,token,owner_id,card_id,code,cart_key,shop,lines,total_paise,status,name,phone,address,note,lang,test,link_id,link_url,link_until,payment_id,paid_paise,method,paid_at,told_at,recorded_at,lead_id,check_at,created_at";
/** One customer's cart on WhatsApp: the shop and the number (shop_orders.cart_key; lib/shop-pay-server.ts knows the order by this prefix). */
export const waCartKey = (ownerId: string, phone: string) => `${WA_CART}${ownerId}:${phone.replace(/\D/g, "")}`;
export type Placed = { ok: true; order: ShopOrder; text: string; /** paid already, on an earlier page of the same cart */ paid: boolean } | { ok: false; code: "nokeys" | "busy" | "small" | "refused"; error: string };

/** The bill and a payment page of the shop's own Razorpay account for what the customer picked. One cart has one open page: an earlier one is
 *  closed first, and when it turns out paid that payment's receipt is the answer. "nokeys": the shop takes no online payment (the caller says
 *  the order back and the owner confirms it). Nothing is promised that is not written: the row is there before the page's address goes out. */
export async function placeOrder(p: { ownerId: string; cardId: string | null; shop: string; phone: string; name: string; lines: Line[]; hi: boolean }, now = Date.now()): Promise<Placed> {
  const hi = p.hi, no = (code: "nokeys" | "busy" | "small" | "refused", error: string): Placed => ({ ok: false, code, error });
  const total = sumOf(p.lines);
  if (!p.lines.length || total < 100) return no("small", T(hi, "The order is empty.", "ऑर्डर खाली है।"));
  const keys = await askMerchantKeys(p.ownerId);
  if (keys === "silent") return no("busy", T(hi, "The payment page did not open; nothing was paid. Please try again in a minute.", "Payment का पेज नहीं खुला, कोई पैसा नहीं कटा। एक मिनट बाद फिर कोशिश करें।"));
  if (!keys) return no("nokeys", "");
  const phone = `+${p.phone.replace(/\D/g, "")}`, cartKey = waCartKey(p.ownerId, phone);
  // What this customer began before on WhatsApp: closed, or — paid meanwhile — their receipt.
  const had = await rest<ShopOrder[]>(`shop_orders?owner_id=eq.${p.ownerId}&cart_key=eq.${enc(cartKey)}&status=eq.open&select=${COLS}&order=created_at.desc&limit=5`);
  if (!had.ok) return no("busy", T(hi, "Please try again in a minute.", "एक मिनट बाद फिर कोशिश करें।"));
  for (const x of list(had)) {
    const shut = x.link_id ? await closePayLink(keys, x.link_id) : "closed";
    if (shut === "paid") { const s = await settle(x, now); if (s.row.status === "paid") return { ok: true, order: s.row, paid: true, text: paidTextFor(s.row) }; }
    if (shut === "unknown") return no("busy", T(hi, "Your earlier payment is still being checked. If money left your account, do not pay again.", "आपका पिछला payment अभी check हो रहा है। अगर पैसा कट गया है तो दोबारा न दें।"));
    await rest(`shop_orders?id=eq.${x.id}&status=eq.open`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "void", link_url: "", ...(x.link_id ? { link_until: iso(now) } : { check_at: null }), updated_at: iso(now) }) });
  }
  const id = crypto.randomUUID(), token = crypto.randomBytes(12).toString("hex"), code = orderCode(crypto.randomBytes(6));
  const lines: PayLine[] = p.lines.map((l) => ({ name: l.name, qty: l.qty, price: rs(l.paise), paise: l.paise * l.qty }));
  const put = await rest<ShopOrder[]>(`shop_orders?select=${COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
    id, token, owner_id: p.ownerId, card_id: p.cardId, code, cart_key: cartKey, shop: p.shop, lines, total_paise: total, name: p.name.slice(0, 80), phone, note: "WhatsApp", lang: hi ? "hi" : "en",
    test: keys.keyId.startsWith("rzp_test_"), check_at: iso(now + 2 * MIN),
  }) });
  if (!put.ok) return no("busy", T(hi, "Please try again in a minute.", "एक मिनट बाद फिर कोशिश करें।"));
  wakeOrders(now + 2 * MIN);
  const until = Math.floor(now / 1000) + LINK_MINUTES * 60;
  const made = await makePayLink(keys, {
    amount: total, code, reference_id: `${code}-${id.slice(0, 8)}`, expire_by: until, description: `${code} · ${p.shop}: ${shortLines(lines, 160)}`.slice(0, 250), name: p.name, contact: phone,
    notes: { order_id: id, order_code: code, via: "whatsapp" }, callback_url: `${SITE_URL}/api/shop/paid?id=${id}&t=${token}`,
  });
  if (!made.link) {
    await rest(`shop_orders?id=eq.${id}&status=eq.open`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "void", check_at: null, updated_at: iso(now) }) });
    console.error(`[wa-catalogue] no payment page for ${code}: ${made.error}`);
    if (made.refused) await notify(p.ownerId, "announcement", { title: "Online payment on WhatsApp has stopped", body: "Razorpay does not accept your keys any more. Put the new keys in Settings → Online payment.", path: "/poster/mobile/settings#online-pay", ref: `cart-pay-keys:${iso(now).slice(0, 10)}`, channels: ["push"] }).catch(() => undefined);
    return made.refused ? no("refused", T(hi, "Online payment is not working for this shop right now. The shop will confirm your order here.", "इस दुकान का online payment अभी नहीं चल रहा। दुकान आपका order यहीं पक्का करेगी।")) : no("busy", T(hi, "The payment page did not open; nothing was paid. Please try again in a minute.", "Payment का पेज नहीं खुला, कोई पैसा नहीं कटा। एक मिनट बाद फिर कोशिश करें।"));
  }
  const kept = list(await rest<ShopOrder[]>(`shop_orders?id=eq.${id}&status=eq.open&select=${COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ link_id: made.link.id, link_url: made.link.short_url, link_until: iso(until * 1000), updated_at: iso(now) }) }))[0];
  if (!kept) { await closePayLink(keys, made.link.id); return no("busy", T(hi, "Please try again in a minute.", "एक मिनट बाद फिर कोशिश करें।")); }
  return { ok: true, order: kept, paid: false, text: billText({ shop: p.shop, code, lines, total, link: made.link.short_url, hi, test: kept.test }) };
}
const paidTextFor = (x: ShopOrder) => {
  const hi = x.lang !== "en";
  return [`✅ ${T(hi, "Payment received", "Payment मिल गया")} — ${rs(x.paid_paise || x.total_paise)}${x.test ? " (TEST)" : ""}`, `${T(hi, "Order", "ऑर्डर")} ${x.code}: ${shortLines(x.lines)}`, T(hi, `${x.shop || "The shop"} will be in touch here. Thank you 🙏`, `${x.shop || "दुकान"} यहीं आपसे संपर्क करेगी। धन्यवाद 🙏`), `${T(hi, "Receipt:", "रसीद:")} ${receiptLink(x)}`].join("\n");
};

/* ---------------- sending on the official number ---------------- */

type Via = { acc: Pick<CloudAccount, "owner_id" | "access_token" | "phone_number_id">; cardId: string | null; phone: string; sender?: "bot" | "owner"; sentBy?: string | null };
async function say(v: Via, text: string): Promise<boolean> {
  const id = await sendCloud(v.acc, v.phone, { text });
  if (id) await logCloud({ ownerId: v.acc.owner_id, cardId: v.cardId, phone: v.phone, waId: id, direction: "out", sender: v.sender ?? "bot", text, sentBy: v.sentBy ?? null });
  return !!id;
}
async function show(v: Via, interactive: Record<string, unknown>, logText: string): Promise<boolean> {
  const id = await sendCloud(v.acc, v.phone, { interactiveRaw: interactive });
  if (id) await logCloud({ ownerId: v.acc.owner_id, cardId: v.cardId, phone: v.phone, waId: id, direction: "out", sender: v.sender ?? "bot", kind: "interactive", text: logText, sentBy: v.sentBy ?? null });
  return !!id;
}
/** The catalogue as tap-lists (and the Meta catalog first, when the shop connected one). How many messages went. */
export async function sendLists(v: Via, shop: Shop, settings: Pick<CatalogueSettings, "catalogId">): Promise<number> {
  const words: Words = { shop: shop.name, link: shop.link, hi: shop.hi };
  let n = 0;
  if (settings.catalogId && (await show(v, catalogMessage(words), `[catalogue] ${T(shop.hi, "Meta catalog", "Meta कैटलॉग")}`).catch(() => false))) n += 1;
  const lists = listMessages(shop.items, words);
  for (const [i, m] of lists.entries()) {
    const log = `[catalogue ${i + 1}/${lists.length}] ${shop.items.slice(i * ROWS_PER_LIST, (i + 1) * ROWS_PER_LIST).map((it) => `${it.name}${it.price ? ` ${it.price}` : ""}`).join(", ")}`;
    if (await show(v, m, log).catch(() => false)) n += 1; else break;
  }
  if (!n && shop.items.length) { if (await say(v, catalogueText(shop.items, words)).catch(() => false)) n += 1; }   // a list refused: the words at least
  return n;
}

/* ---------------- the customer's basket on WhatsApp (kept here for half an hour) ---------------- */

type Basket = { lines: Line[]; at: number };
const baskets = new Map<string, Basket>();
const BASKET_TTL = 30 * MIN;
const basketOf = (k: string) => { const b = baskets.get(k); return b && Date.now() - b.at < BASKET_TTL ? b.lines : []; };
const keepBasket = (k: string, lines: Line[]) => { baskets.set(k, { lines, at: Date.now() }); if (baskets.size > 5000) for (const [x, b] of baskets) if (Date.now() - b.at > BASKET_TTL) baskets.delete(x); };

async function noteLead(ownerId: string, leadId: string | null, text: string) {
  if (!leadId) return;
  await rest("lead_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: ownerId, lead_id: leadId, kind: "ai", text: text.slice(0, 500) }) });
  await rest(`leads?id=eq.${leadId}&status=in.(new,contacted)`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "interested", ai_intent: "Order", updated_at: iso(Date.now()) }) });
}

export type TurnCtx = { acc: CloudAccount; cardId: string | null; phone: string; name: string; leadId: string | null; text: string;
  /** the inbound message's tap ids and a Meta-catalog order, as the webhook has them */ msg: { interactive?: { list_reply?: { id?: string }; button_reply?: { id?: string } }; order?: { catalog_id?: string; product_items?: { product_retailer_id?: string; quantity?: number; item_price?: number }[] } } };

/** The bill for these lines, said to the customer, the owner told. */
async function bill(c: TurnCtx, shop: Shop, settings: CatalogueSettings, lines: Line[]): Promise<void> {
  const v: Via = { acc: c.acc, cardId: c.cardId, phone: c.phone };
  const placed = await placeOrder({ ownerId: c.acc.owner_id, cardId: shop.cardId, shop: shop.name, phone: c.phone, name: c.name, lines, hi: shop.hi });
  baskets.delete(`${c.acc.owner_id}:${c.phone}`);
  const what = lines.map((l) => `${l.qty} × ${l.name}`).join(", "), total = rs(sumOf(lines));
  if (placed.ok) {
    await say(v, placed.text);
    // WhatsApp Payments (India) as well, when the shop has it: the same bill, payable inside WhatsApp. The page's link went first, so a
    // refusal here (not approved yet, another name) costs the customer nothing.
    if (!placed.paid && settings.payConfig) await show(v, orderDetailsMessage({ referenceId: `${placed.order.code}-${placed.order.id.slice(0, 8)}`, payConfig: settings.payConfig, code: placed.order.code, lines: placed.order.lines, total: placed.order.total_paise, text: `${shop.name || T(shop.hi, "Your order", "आपका order")} · ${placed.order.code}`, orderId: placed.order.id, catalogId: settings.catalogId || undefined, hi: shop.hi }), `[order_details] ${placed.order.code}`).catch((e) => console.warn("[wa-catalogue] order_details refused:", (e as Error)?.message?.slice(0, 120)));
    if (placed.paid) return;
    await noteLead(c.acc.owner_id, c.leadId, `🧾 WhatsApp order ${placed.order.code}: ${what} · ${total} · payment link sent${placed.order.test ? " (TEST keys)" : ""}`);
    await ownerAlert(c.acc.owner_id, { name: c.name, phone: c.phone, alert: `Order ${placed.order.code} on WhatsApp: ${what} · ${total}. The payment link went to the customer; you hear when it is paid.`, inbound: c.text }).catch(() => undefined);
    return;
  }
  if (placed.code === "nokeys" || placed.code === "refused") {
    await say(v, placed.code === "nokeys" ? notedText({ shop: shop.name, lines, hi: shop.hi }) : `${placed.error}\n\n${notedText({ shop: shop.name, lines, hi: shop.hi })}`);
    await noteLead(c.acc.owner_id, c.leadId, `🛒 WhatsApp order: ${what} · ${total} — no online payment (Razorpay keys ${placed.code === "nokeys" ? "not set" : "refused"}); please confirm with the customer.`);
    await ownerAlert(c.acc.owner_id, { name: c.name, phone: c.phone, alert: `Order on WhatsApp: ${what} · ${total}. No payment link (set your Razorpay keys in Bills & accounts → Settings to send one). Please confirm with the customer.`, inbound: c.text }).catch(() => undefined);
    return;
  }
  await say(v, placed.error);
}

/** One inbound message on the official number, before the shop's counter and the AI: a tap on a row of the list, "Pay now", "Add more",
 *  "Clear", a Meta-catalog order, or a plain "what do you have?". True when it was this. Off for the shop → false, always. */
export async function catalogueTurn(c: TurnCtx): Promise<boolean> {
  if (!(await isOn(c.acc.owner_id))) return false;
  const id = c.msg.interactive?.list_reply?.id ?? c.msg.interactive?.button_reply?.id ?? "", items = c.msg.order?.product_items;
  const asks = !id && !items && asksCatalogue(c.text);
  if (!id.startsWith(ROW) && !items?.length && !asks) return false;
  const [shop, settings] = await Promise.all([shopCatalogue(c.acc.owner_id), catalogueSettings(c.acc.owner_id)]);
  const v: Via = { acc: c.acc, cardId: c.cardId, phone: c.phone }, k = `${c.acc.owner_id}:${c.phone}`;
  if (!shop || !settings) { await say(v, "माफ़ कीजिए 🙏 अभी list नहीं खुल पाई। एक मिनट बाद फिर लिखिए।"); return true; }
  const hi = shop.hi;
  if (items?.length) {   // Meta's own cart: what they picked, with Meta's prices
    const lines: Line[] = items.filter((x) => x?.product_retailer_id && (x.quantity ?? 0) > 0 && (x.item_price ?? 0) > 0).slice(0, 30)
      .map((x) => ({ id: `meta:${x.product_retailer_id}`, name: String(x.product_retailer_id).slice(0, 100), qty: Math.min(99, Math.round(x.quantity!)), paise: Math.round(x.item_price! * 100) }));
    if (lines.length) await bill(c, shop, settings, lines); else await say(v, T(hi, "The order came empty. Please pick again.", "Order खाली आया। फिर से चुनिए।"));
    return true;
  }
  if (asks || id === MORE) { if (!shop.items.length) await say(v, T(hi, "Nothing is listed yet. Tell us what you need and we will answer.", "अभी list में कुछ नहीं है। जो चाहिए लिख दीजिए, हम बताते हैं।")); else await sendLists(v, shop, settings); return true; }
  if (id === CLEAR) { baskets.delete(k); await say(v, T(hi, "Done, the order is cleared. Tap the list again whenever you like.", "ठीक है, order खाली कर दिया। जब चाहें list फिर खोल लीजिए।")); return true; }
  if (id === PAY) {
    const lines = basketOf(k);
    if (!lines.length) { await say(v, T(hi, "Nothing is in the order yet. Pick from the list first.", "Order में अभी कुछ नहीं है। पहले list से चुनिए।")); await sendLists(v, shop, settings); return true; }
    await bill(c, shop, settings, lines);
    return true;
  }
  // a row of the list
  const it = shop.items.find((x) => `${ROW}${x.id}` === id);
  if (!it) { await say(v, T(hi, "That one is not in the list any more. Here is the list again.", "वो अब list में नहीं है। ये रही list फिर से।")); await sendLists(v, shop, settings); return true; }
  if (it.sold) { await say(v, T(hi, `${it.name} is sold out right now 🙏 Pick something else, or tell us and we let you know when it is back.`, `${it.name} अभी खत्म है 🙏 कुछ और चुनिए, या बता दीजिए, आते ही खबर कर देंगे।`)); return true; }
  if (!it.paise) { await say(v, T(hi, `${it.name}: the price is "${it.price || "on request"}", so it cannot be paid for here. Tell us how many you want and ${shop.name || "the shop"} will tell you the price.`, `${it.name}: इसका दाम "${it.price || "पूछने पर"}" है, इसलिए यहाँ payment नहीं हो सकता। कितना चाहिए बता दीजिए, ${shop.name || "दुकान"} दाम बताएगी।`)); await noteLead(c.acc.owner_id, c.leadId, `🛒 Asked for "${it.name}" from the WhatsApp list (no fixed price) — please tell them the price.`); return true; }
  const lines = basketOf(k), have = lines.find((l) => l.id === it.id);
  if (have) have.qty = Math.min(99, have.qty + 1); else lines.push({ id: it.id, name: it.name, qty: 1, paise: it.paise });
  keepBasket(k, lines);
  await show(v, basketMessage(lines, hi), `[order so far] ${lines.map((l) => `${l.qty} × ${l.name}`).join(", ")} · ${rs(sumOf(lines))}`);
  return true;
}

/** The AI's two tools, after its reply went: the [[CATALOGUE]] mark sends the list; an ORDER line whose things are all in the list (with a
 *  fixed price, not sold out) gets its bill and payment page. `billed`: the caller's owner alert says that the link went. */
export async function afterAi(c: TurnCtx, out: { catalogue: boolean; order: ChatOrder | null }): Promise<{ billed: boolean }> {
  if ((!out.catalogue && out.order?.kind !== "order") || !(await isOn(c.acc.owner_id))) return { billed: false };
  const [shop, settings] = await Promise.all([shopCatalogue(c.acc.owner_id), catalogueSettings(c.acc.owner_id)]);
  if (!shop || !settings) return { billed: false };
  const v: Via = { acc: c.acc, cardId: c.cardId, phone: c.phone };
  if (out.catalogue && shop.items.length) await sendLists(v, shop, settings);
  if (out.order?.kind !== "order") return { billed: false };
  const lines = matchLines(out.order.items, shop.items) as Line[] | null;
  if (!lines) return { billed: false };
  await bill(c, shop, settings, lines);
  return { billed: true };
}

/* ---------------- after the payment ---------------- */

/** The customer hears on WhatsApp that the order is paid (lib/shop-pay-server.ts record, for an order whose cart is a WhatsApp one): on the
 *  official number when it is theirs, else through the QR-linked WhatsApp. False when neither could. */
export async function tellPaid(x: ShopOrder): Promise<boolean> {
  if (!x.cart_key.startsWith(WA_CART) || !x.phone) return false;
  const text = paidTextFor(x);
  try {
    const acc = await cloudAccount(x.owner_id);
    if (acc?.enabled && (isBsuid(x.phone) || (await wayFor(x.owner_id, x.phone, true)) === "cloud")) return say({ acc, cardId: x.card_id, phone: x.phone }, text);
  } catch (e) { console.warn("[wa-catalogue] paid message on the API number failed:", (e as Error)?.message?.slice(0, 120)); }
  const exp = await ownerPlanExpiry(x.owner_id).catch(() => null);
  if (!exp) return false;
  return (await bridge(x.owner_id, exp, "send", { to: x.phone, text, asOwner: true })).ok;
}

/* ---------------- "Send my catalogue" (the CRM chat) ---------------- */

export async function sendCatalogueTo(ownerId: string, phone: string, by: { staffId?: string | null } = {}): Promise<{ ok: true; via: "cloud" | "qr"; count: number } | { ok: false; status: number; error: string }> {
  const settings = await catalogueSettings(ownerId);
  if (!settings) return { ok: false, status: 503, error: "Your settings could not be read just now. Please try again." };
  if (!settings.on) return { ok: false, status: 409, error: "Switch on “Catalogue and orders on WhatsApp” in WhatsApp settings first." };
  const shop = await shopCatalogue(ownerId, true);
  if (!shop) return { ok: false, status: 503, error: "Your products could not be read just now. Please try again." };
  if (!shop.items.length) return { ok: false, status: 409, error: "No products to send yet: add them in Create → Products." };
  const cloud = await cloudAccount(ownerId);
  if (cloud?.enabled && (isBsuid(phone) || (await wayFor(ownerId, phone, true)) === "cloud")) {
    const n = await sendLists({ acc: cloud, cardId: shop.cardId, phone, sender: "owner", sentBy: by.staffId ?? null }, shop, settings);
    return n ? { ok: true, via: "cloud", count: n } : { ok: false, status: 502, error: "WhatsApp did not take the list. Please try again." };
  }
  const exp = await ownerPlanExpiry(ownerId);
  if (!exp) return { ok: false, status: 402, error: "Sending from the app opens with the Growth Plan. See My plan." };
  const r = await bridge(ownerId, exp, "send", { to: phone, text: catalogueText(shop.items, { shop: shop.name, link: shop.link, hi: shop.hi }), asOwner: true, sentBy: by.staffId ?? undefined });
  if (!r.ok) return { ok: false, status: r.status === 409 ? 409 : 502, error: r.data.error === "not connected" ? "WhatsApp is not connected: open WhatsApp and link it." : r.data.error === "bridge_offline" ? "WhatsApp service is offline right now." : String(r.data.error ?? "Send failed.") };
  return { ok: true, via: "qr", count: 1 };
}

/** For the settings screen: the switch, how many products can be shown and paid for, whether the Razorpay keys are there. */
export async function catalogueState(ownerId: string): Promise<{ settings: CatalogueSettings; products: number; payable: number; razorpay: boolean; cloud: boolean } | null> {
  const [settings, shop, keys, cloud] = await Promise.all([catalogueSettings(ownerId), shopCatalogue(ownerId, true), askMerchantKeys(ownerId), cloudAccount(ownerId).catch(() => null)]);
  if (!settings || !shop || keys === "silent") return null;
  return { settings, products: shop.items.length, payable: shop.items.filter((i) => i.paise > 0 && !i.sold).length, razorpay: !!keys, cloud: !!cloud?.enabled };
}
