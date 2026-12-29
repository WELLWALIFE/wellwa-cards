import "server-only";
// Online payment in the cart of a customer's website (28 Dec 2026): from the tap on "Pay online" to the row in the shop's customer list.
// The visitor pays on a Razorpay payment page made with the SHOP's own keys (lib/merchant-pay.ts, the ones its bills use); the money never
// passes through Shubhora. What a thing costs is decided in lib/shop-pay.ts, from the shop's own products.
//
//   startPayment()  the tap: prices, one order, one payment page
//   settle()        asks Razorpay whether an order is paid, and writes it down once
//   ordersDue()     the same without the visitor: they may close the phone right after paying (every minute, api/cron/reminders)
//
// Nobody pays twice for one cart:
//  · one cart has one open order (a lock in the table), and an order has one page, which Razorpay lets be paid once;
//  · before a new page is made the old one is asked about and closed. When nobody can say how it stands, no new one is made;
//  · the same things from the same number, paid in the last hours, need a second "yes".
// Nothing is written twice: "paid" is a change of state that only one caller can make, whoever comes first (the customer coming back, Razorpay
// calling again, the minute job). What the address of the customer's return says is never believed: Razorpay itself is asked.
import crypto from "node:crypto";
import { restAsService } from "@/lib/poster-server";
import { SITE_URL, cardHome, withView } from "@/lib/site-url";
import { publicCardUrl } from "@/lib/own-domain";
import { askMerchantKeys, closePayLink, makePayLink, merchantKeys, readPayLink, signedByRazorpay, type PayLink } from "@/lib/merchant-pay";
import { leadPhone, mergeLeadId } from "@/lib/lead-in";
import { orderHref } from "@/lib/crm-place";
import { notify } from "@/lib/notify";
import { notePayment } from "@/lib/payment-note";
import { patchSite } from "@/lib/site-server";
import { modulesOf } from "@/lib/site-modules";
import { activeAdvanced } from "@/lib/site-advanced";
import type { CartLine } from "@/lib/cart";
import { cleanRules, type CartRules } from "@/lib/cart-rules";
import { istDay } from "@/lib/booking-slots";
import type { Card, CardLink } from "@/lib/types";
import {
  LINK_MINUTES, PAID_TAG, WA_CART, bookNames, bookOut, bookRows, cartOpen, nextLook, orderCode, paidText, payable, priceCart, rs, ruleLines, sameLines, say, shortLines,
  type BookItem, type PayLine, type SayCode,
} from "@/lib/shop-pay";

const MIN = 60_000, HOUR = 60 * MIN;
const iso = (t: number) => new Date(t).toISOString();
const enc = encodeURIComponent;
type Answer<T> = { ok: boolean; status: number; data: T | null; text: string };
/** The database; no answer (ten seconds) is an answer like any other here. */
const rest = <T,>(path: string, init?: RequestInit): Promise<Answer<T>> => restAsService<T>(path, { signal: AbortSignal.timeout(10_000), ...init }).catch(() => ({ ok: false, status: 0, data: null, text: "" }));
const list = <T,>(r: Answer<T[]>): T[] => (Array.isArray(r.data) ? r.data : []);

export type ShopOrder = {
  id: string; token: string; owner_id: string; card_id: string | null; code: string; cart_key: string; shop: string; lines: PayLine[]; total_paise: number;
  status: "open" | "paid" | "void"; name: string; phone: string; address: string; note: string; lang: "hi" | "en"; test: boolean;
  link_id: string; link_url: string; link_until: string | null; payment_id: string; paid_paise: number; method: string; paid_at: string | null;
  told_at: string | null; recorded_at: string | null; lead_id: string | null; check_at: string | null; created_at: string;
};
const COLS = "id,token,owner_id,card_id,code,cart_key,shop,lines,total_paise,status,name,phone,address,note,lang,test,link_id,link_url,link_until,payment_id,paid_paise,method,paid_at,told_at,recorded_at,lead_id,check_at,created_at";
/** Changes one order, only when `where` still holds, and answers with the row as it is then. */
const change = (id: string, where: string, body: Partial<ShopOrder>) => rest<ShopOrder[]>(`shop_orders?id=eq.${id}${where}&select=${COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...body, updated_at: iso(Date.now()) }) });
const again = async (x: ShopOrder): Promise<ShopOrder> => list(await rest<ShopOrder[]>(`shop_orders?id=eq.${x.id}&select=${COLS}&limit=1`))[0] ?? x;

/** The customer's own link to the order: receipt when it is paid, "not finished" before. */
export const receiptLink = (o: Pick<ShopOrder, "id" | "token">) => `${SITE_URL}/wo/${o.id}?t=${o.token}`;

/* ---------------- the shop ---------------- */

type CardRow = { id: string; owner_id: string; username: string; active: boolean | null; data: Card; cart_pay?: boolean; site_paused?: boolean; cart_rules?: unknown };
const cardOf = (row: CardRow): Card => {
  const c = row.data, pages = (Array.isArray(c.pages) ? c.pages : []).filter((p) => p && typeof p.slug === "string" && typeof p.id === "string");
  return {
    ...c, id: row.id, links: Array.isArray(c.links) ? c.links : [], ...(row.site_paused && c.site ? { site: { ...c.site, paused: true } } : {}),
    pages: pages.map((p) => ({ ...p, blocks: (Array.isArray(p.blocks) ? p.blocks : []).filter((b) => b && ((b.kind !== "product" && b.kind !== "services") || Array.isArray(b.items))) })),
  };
};
/** The website this cart stands on, read fresh; null = it takes no payment (switched off, no cart, not live). */
async function shopOfCart(username: string): Promise<{ row: CardRow; card: Card; rules: CartRules | null } | "busy" | null> {
  const q = (cols: string) => rest<CardRow[]>(`cards?username=eq.${enc(username)}&select=${cols}&limit=1`);
  // The coupon and delivery rules (cards.cart_rules, migration 0155) come along; before that migration the column is unknown (400): no rules.
  let r = await q("id,owner_id,username,active,data,cart_pay,site_paused,cart_rules");
  if (r.status === 400) r = await q("id,owner_id,username,active,data,cart_pay,site_paused");
  // 400: the column is not there yet (before migration 0146), so nobody has switched it on.
  if (!r.ok) return r.status === 400 ? null : "busy";
  const row = list(r)[0];
  if (!row || row.active === false || row.cart_pay !== true || !row.data) return null;
  const card = cardOf(row);
  return cartOpen(card) ? { row, card, rules: cleanRules(row.cart_rules) } : null;
}
const shopName = (c: Card) => ((c.lead === "business" && c.company) || c.company || c.name || "").replace(/\s+/g, " ").trim().slice(0, 80);

/** The things of this cart that the shop's bill book counts as finished; null = it could not be read. */
async function finished(ownerId: string, names: string[]): Promise<string[] | null> {
  // A few names at a time: a Hindi letter takes nine characters in an address, and an address has an end.
  const parts: string[][] = [[]];
  for (const n of bookNames(names).map((x) => enc(`"${x.replace(/(["\\])/g, "\\$1")}"`))) { if (parts[parts.length - 1].join(",").length + n.length > 3000) parts.push([]); parts[parts.length - 1].push(n); }
  const read = await Promise.all(parts.filter((p) => p.length).map((p) => rest<BookItem[]>(`ms_items?owner_id=eq.${ownerId}&active=is.true&kind=neq.service&name=in.(${p.join(",")})&select=id,name,variant,qty,low_qty,serial&limit=300`)));
  if (read.some((r) => !r.ok)) return null;
  const rows = read.flatMap(list), units = new Map<string, { units: number; left: number }>(), serial = rows.filter((i) => i.serial);
  if (!rows.length) return [];
  if (serial.length) {
    const u = await rest<{ item_id: string; status: string }[]>(`ms_units?owner_id=eq.${ownerId}&item_id=in.(${serial.map((i) => i.id).join(",")})&select=item_id,status&limit=5000`);
    if (!u.ok) return null;
    for (const x of list(u)) { const n = units.get(x.item_id) ?? { units: 0, left: 0 }; units.set(x.item_id, { units: n.units + 1, left: n.left + (x.status === "in_stock" ? 1 : 0) }); }
  }
  // Was it ever counted? Asked only for what stands at nothing and has no warning level.
  const has = async (table: string, id: string) => list(await rest<{ id: string }[]>(`${table}?owner_id=eq.${ownerId}&lines=cs.${enc(JSON.stringify([{ itemId: id }]))}&select=id&limit=1`)).length > 0;
  const out = new Map<string, boolean>();
  for (const i of rows) {
    const ask = !i.serial && i.qty <= 0 && !(i.low_qty > 0), bought = ask && (await has("ms_purchases", i.id)), billed = ask && !bought && i.qty === 0 && (await has("ms_bills", i.id));
    out.set(i.id, bookOut(i, { ...(units.get(i.id) ?? { units: 0, left: 0 }), bought, billed }));
  }
  return names.filter((n) => { const mine = bookRows(n, rows); return mine.length > 0 && mine.every((i) => out.get(i.id)); });
}

/* ---------------- the tap on "Pay online" ---------------- */

export type StartInput = { username: string; cart: CartLine[]; /** the cart's own key, made up by the browser */ key: string; name: string; phone: string; address: string; note: string; /** the coupon code the cart applied (lib/cart-rules.ts); the rules are read again here */ coupon?: string; hi: boolean; /** "yes, once more" */ again: boolean; /** this visitor has been on a payment page of this cart: only for the words */ before: boolean };
export type StartAnswer =
  | { ok: true; /** where to go: the payment page, or the receipt when this very cart is paid already */ url: string; paid: boolean; id: string; t: string; code: string }
  | { ok: false; status: number; code: SayCode; error: string; /** the thing it is about */ item?: string; prices?: { name: string; price: string }[] };

const go = (x: ShopOrder): StartAnswer => ({ ok: true, url: x.status === "paid" ? receiptLink(x) : x.link_url, paid: x.status === "paid", id: x.id, t: x.token, code: x.code });

/** Nobody can pay on this order's page any more, that is certain: it loses its address. A payment the bank lets through late is still looked for. */
const shutRow = (x: ShopOrder, now: number) => ({ status: "void" as const, link_url: "", ...(x.link_id ? { link_until: iso(now) } : { check_at: null }) });

/** Another tap of the same moment is making the page of this order: wait for it, a few seconds at the most. */
async function pageOf(where: string): Promise<ShopOrder | null> {
  for (let i = 0; i < 10; i += 1) {
    const x = list(await rest<ShopOrder[]>(`shop_orders?${where}&select=${COLS}&order=created_at.desc&limit=1`))[0];
    if (!x || x.status !== "open" || x.link_id) return x ?? null;
    await new Promise((r) => setTimeout(r, Number(process.env.SHOP_PAY_WAIT_MS ?? 800)));
  }
  return null;
}
/** An earlier order as it really stands, before anybody makes a second page. "wait": it may be paid, and nobody can say so now. */
async function asItIs(x: ShopOrder, now: number): Promise<ShopOrder | "wait"> {
  if (x.status === "paid" || !x.link_id || now - Date.parse(x.created_at) > 3 * HOUR) return x;
  const s = await settle(x, now);
  return s.row.status === "paid" || s.asked || (s.row.status === "void" && !s.silent) ? s.row : "wait";
}

export async function startPayment(p: StartInput, now = Date.now()): Promise<StartAnswer> {
  const no = (code: SayCode, status: number, more: { name?: string; price?: string; count?: number; prices?: { name: string; price: string }[] } = {}): StartAnswer =>
    ({ ok: false, status, code, error: say(code, p.hi, more), ...(more.prices ? { prices: more.prices } : more.name ? { item: more.name } : {}) });
  if (!p.cart.length) return no("empty", 400);
  const phone = leadPhone(p.phone);
  if (!phone) return no("phone", 400);
  const shop = await shopOfCart(p.username);
  // No answer before we know how an earlier page of this cart stands: whoever has been on it may have paid, and never reads "nothing was paid".
  const silent = p.before ? "wait" : "busy";
  if (shop === "busy") return no(silent, 503);
  if (!shop) return no("off", 403);
  const owner = shop.row.owner_id;

  // What this cart has begun before comes first: when it is paid, the answer is its receipt, whatever things cost by now.
  const had = await rest<ShopOrder[]>(`shop_orders?owner_id=eq.${owner}&cart_key=eq.${p.key}&select=${COLS}&order=created_at.desc&limit=6`);
  if (!had.ok) return no(silent, 503);
  const mine = await Promise.all(list(had).map((x) => asItIs(x, now))), done = mine.find((x) => x !== "wait" && x.status === "paid");
  if (done && done !== "wait") return go(done);
  if (mine.includes("wait")) return no("wait", 503);

  const priced = priceCart(shop.card, p.cart), bad = priced.refused[0];
  if (bad) return no(bad.why, 409, { name: bad.name });
  const out = await finished(owner, priced.lines.map((l) => l.name));
  if (!out) return no("busy", 503);
  if (out.length) return no("sold", 409, { name: out[0] });
  if (priced.changed.length) return no("changed", 409, { ...priced.changed[0], count: priced.changed.length, prices: priced.changed });
  // The shop's coupon and delivery charge (lib/cart-rules.ts) as two more lines: the page then asks for what the cart showed.
  const lines = [...priced.lines, ...ruleLines(shop.rules, priced.lines, p.coupon ?? "", p.hi, istDay(now))], total = lines.reduce((s, l) => s + l.paise, 0);
  if (total < 100) return no("small", 400);
  const keys = await askMerchantKeys(owner);
  if (!keys || keys === "silent") return keys ? no("busy", 503) : no("off", 403);

  // The same things from the same number, in another window or a moment ago.
  const near = await rest<ShopOrder[]>(`shop_orders?owner_id=eq.${owner}&phone=eq.${enc(phone)}&cart_key=neq.${p.key}&total_paise=eq.${total}&created_at=gte.${enc(iso(now - 3 * HOUR))}&select=${COLS}&order=created_at.desc&limit=6`);
  if (!near.ok) return no("busy", 503);
  const twins = await Promise.all(list(near).filter((x) => sameLines(x.lines, lines)).map((x) => asItIs(x, now)));
  if (twins.includes("wait")) return no("wait", 503);
  if (!p.again && twins.some((x) => x !== "wait" && x.status === "paid")) return no("twice", 409);

  // Never two pages that can both be paid: the one of this very cart is used again, any other one is closed first.
  let open: ShopOrder | null = null;
  for (const x of [...mine, ...twins]) {
    if (x === "wait" || x.status !== "open") continue;
    const own = x.cart_key === p.key;
    if (own && x.total_paise === total && sameLines(x.lines, lines) && (!x.link_id || Date.parse(x.link_until ?? "") - now > 5 * MIN)) { open = x; continue; }
    const shut = x.link_id ? await closePayLink(keys, x.link_id) : "closed";
    if (shut === "unknown") return no("wait", 503);
    if (shut === "paid") {                                              // paid in this very moment
      const s = await settle(x, now);
      if (s.row.status !== "paid") return no("wait", 503);
      if (own) return go(s.row);
      if (!p.again) return no("twice", 409);
      continue;
    }
    if (!(await change(x.id, `&status=eq.open${x.link_id ? "" : "&link_id=eq."}`, shutRow(x, now))).ok) return no("busy", 503);
  }
  const who = { name: p.name, phone, address: p.address, note: p.note, lang: p.hi ? "hi" as const : "en" as const };
  if (open && !open.link_id) {
    const made: ShopOrder | null = await pageOf(`id=eq.${open.id}`);
    // Whoever was making it is gone (a restart in between): that order never had a page.
    if (!made?.link_id) await change(open.id, "&status=eq.open&link_id=eq.", { status: "void", check_at: null });
    open = made?.link_id && made.status !== "void" ? made : null;
  }
  if (open) return go(list(await change(open.id, "&status=eq.open", who))[0] ?? open);

  const id = crypto.randomUUID(), token = crypto.randomBytes(12).toString("hex"), code = orderCode(crypto.randomBytes(6)), name = shopName(shop.card);
  const put = await rest<ShopOrder[]>(`shop_orders?select=${COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
    id, token, owner_id: owner, card_id: shop.row.id, code, cart_key: p.key, shop: name, lines, total_paise: total, ...who, test: keys.keyId.startsWith("rzp_test_"), check_at: iso(now + 2 * MIN),
  }) });
  if (put.status === 409) {
    // The lock of the table: a second tap of the same moment. Both get the one page.
    const first = await pageOf(`cart_key=eq.${p.key}&status=neq.void`);
    return first && (first.link_id || first.status === "paid") && first.total_paise === total && sameLines(first.lines, lines) ? go(first) : no("busy", 503);
  }
  if (!put.ok) return no("busy", 503);
  soonest(now + 2 * MIN);

  const until = Math.floor(now / 1000) + LINK_MINUTES * 60;
  const made = await makePayLink(keys, {
    amount: total, code, reference_id: `${code}-${id.slice(0, 8)}`, expire_by: until,
    description: `${code} · ${name}: ${shortLines(priced.lines, 160)}`.slice(0, 250), name: p.name, contact: phone,
    notes: { order_id: id, order_code: code },
    callback_url: `${SITE_URL}/api/shop/paid?id=${id}&t=${token}`,
  });
  if (!made.link) {
    await change(id, "&status=eq.open", { status: "void", check_at: null });
    console.error(`[shop-pay] no payment page for ${code}: ${made.error}`);
    if (made.refused) await notify(owner, "announcement", { title: "Online payment on your website has stopped", body: "Razorpay does not accept your keys any more. Put the new keys in Settings → Online payment.", path: "/poster/mobile/settings#online-pay", ref: `cart-pay-keys:${iso(now).slice(0, 10)}`, channels: ["push"] }).catch(() => undefined);
    return made.refused ? no("off", 403) : no("busy", 502);
  }
  // The visitor gets the address only when we know the page's own id: a payment nobody can look up would be lost.
  const kept = list(await change(id, "&status=eq.open", { link_id: made.link.id, link_url: made.link.short_url, link_until: iso(until * 1000) }))[0];
  if (!kept) { await closePayLink(keys, made.link.id); return no("busy", 503); }
  return go(kept);
}

/* ---------------- is it paid? ---------------- */

/** Asks Razorpay how the page of this order stands and writes that down. Not `asked`: nobody could say (other keys by now, or `silent`: no
 *  answer at this moment). Any key of the shop's account will do: the order is known by its own id in the page's notes. */
export async function settle(x: ShopOrder, now = Date.now()): Promise<{ row: ShopOrder; asked: boolean; silent?: boolean }> {
  if (x.status === "paid") return { row: x.recorded_at ? x : await finish(x, now), asked: true };
  if (!x.link_id) return { row: x, asked: true };                       // no page: nobody could pay
  const keys = await askMerchantKeys(x.owner_id);
  if (!keys || keys === "silent") return { row: x, asked: false, silent: !!keys };
  const { link, silent } = await readPayLink(keys, x.link_id);
  if (!link || link.notes?.order_id !== x.id) return { row: x, asked: false, silent };
  // The money decides, not the word beside it: a page may be called "cancelled" or "expired" and have been paid all the same (the bank let it through late).
  if (!(link.amount_paid >= x.total_paise)) {
    const over = !!x.link_url && (link.status === "expired" || link.status === "cancelled");
    return { row: over ? list(await change(x.id, "&status=neq.paid", shutRow(x, Math.min(now, Date.parse(x.link_until ?? "") || now))))[0] ?? await again(x) : x, asked: true };
  }
  const pay = (link.payments ?? []).find((q) => q.status === "captured") ?? link.payments?.[0];
  // Only one caller finds it "not paid yet": that one writes the shop's list and tells the owner.
  const won = await change(x.id, "&status=neq.paid", {
    status: "paid", payment_id: pay?.payment_id || x.link_id, paid_paise: link.amount_paid, method: (pay?.method ?? "").slice(0, 20),
    paid_at: iso(pay?.created_at ? pay.created_at * 1000 : now), told_at: iso(now), check_at: iso(now + 2 * MIN),
  });
  if (!won.ok) return { row: x, asked: false, silent: true };
  const row = list(won)[0];
  if (!row) return { row: await again(x), asked: true };
  soonest(now + 2 * MIN);
  return { row: await record(row, link, now), asked: true };
}

/** Paid, but the one who began to write it down did not get to the end (a restart, a database that gave no answer): taken over after two minutes. */
async function finish(x: ShopOrder, now: number): Promise<ShopOrder> {
  if (x.told_at && now - Date.parse(x.told_at) < 2 * MIN) return x;
  const won = list(await change(x.id, `&status=eq.paid&recorded_at=is.null&told_at=${x.told_at ? `eq.${enc(x.told_at)}` : "is.null"}`, { told_at: iso(now), check_at: iso(now + 3 * MIN) }))[0];
  if (!won) return x;
  soonest(now + 3 * MIN);
  const keys = await merchantKeys(x.owner_id).catch(() => null);
  return record(won, keys ? (await readPayLink(keys, x.link_id)).link : null, now);
}

const turns = new Map<string, Promise<unknown>>();
/** One after the other for one customer: their row is read and written back, and two orders of one number may be found paid in the same moment. */
function inTurn<T>(who: string, job: () => Promise<T>): Promise<T> {
  const mine = (turns.get(who) ?? Promise.resolve()).then(job, job), over = () => { if (turns.get(who) === mine) turns.delete(who); };
  turns.set(who, mine); mine.then(over, over);
  return mine;
}
/** The paid order becomes a row in the shop's customers, marked paid with the payment's id, and the owner's phone rings. */
async function record(x: ShopOrder, link: PayLink | null, now: number): Promise<ShopOrder> {
  // Two payments for one cart should not be possible; if it happens all the same, the shop hears of it. Money is never sent back by itself.
  const others = list(await rest<{ code: string }[]>(`shop_orders?cart_key=eq.${x.cart_key}&status=eq.paid&id=neq.${x.id}&select=code&limit=5`)).map((o) => o.code);
  const twice = [...(link?.payments ?? []).filter((q) => q.status === "captured" && q.payment_id !== x.payment_id).map((q) => q.payment_id), ...others];
  const text = paidText(x, twice), lead = await inTurn(`${x.owner_id} ${x.phone}`, () => leadFor(x, text.slice(0, 2000)));
  if (lead === undefined) return x;                                     // the minute job tries again
  // That row has room for so much, and the customer's next words go on top of it. This line of their Activity is the shop's lasting copy: the
  // whole order, written once (it has the order's own id), and nobody's next message touches it.
  if (lead && !(await rest("lead_events", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ id: x.id, owner_id: x.owner_id, lead_id: lead, kind: "order", text }) })).ok) return x;
  await notify(x.owner_id, "new_lead", {
    title: `${x.test ? "TEST " : "💰 "}${rs(x.total_paise)} paid online: ${x.name || x.phone}`.slice(0, 80), body: `${twice.length ? "Paid twice, please look. " : ""}${shortLines(x.lines)} · ${x.code}`,
    path: orderHref(lead), ref: `shop-order:${x.id}`, channels: ["push"],
  }).catch(() => undefined);
  // An order begun on WhatsApp (lib/wa-catalogue.ts): the customer hears there that it is paid. Loaded lazily: that module imports this one.
  if (x.cart_key.startsWith(WA_CART)) await import("@/lib/wa-catalogue").then((m) => m.tellPaid(x)).catch((e) => console.warn("[shop-pay] paid word to WhatsApp failed:", (e as Error)?.message));
  // The row the open app speaks and the Home line counts (lib/payment-note.ts); the push above has told the owner already.
  await notePayment({ ownerId: x.owner_id, source: "shop_order", paise: x.paid_paise || x.total_paise, payer: x.name || x.phone, ref: `shop-order:${x.id}`, mode: "razorpay", href: orderHref(lead), test: x.test, at: x.paid_at ?? undefined, push: false });
  return list(await change(x.id, "", { lead_id: lead, recorded_at: iso(now), check_at: null }))[0] ?? x;
}
/** The row in the shop's customers: the one with this number, else a new one. null = the account has no card any more to hang it on;
 *  undefined = the database gave no answer. */
async function leadFor(x: ShopOrder, text: string): Promise<string | null | undefined> {
  const had = await rest<{ id: string }[]>(`leads?owner_id=eq.${x.owner_id}&message=like.*${enc(x.payment_id)}*&select=id&limit=1`);
  if (!had.ok) return undefined;
  if (list(had)[0]) return list(had)[0].id;                             // written, and then cut off before it could be said
  const merged = x.phone ? await mergeLeadId(x.owner_id, x.phone, text, { name: x.name, value_paise: x.total_paise, tag: ["order", PAID_TAG] }) : null;
  if (merged) return merged;
  const card = x.card_id ?? list(await rest<{ id: string }[]>(`cards?owner_id=eq.${x.owner_id}&select=id&order=created_at.desc&limit=1`))[0]?.id;
  if (!card) return null;
  // The row has the order's own id: a repeat finds it there.
  const put = await rest("leads", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({
    id: x.id, card_id: card, owner_id: x.owner_id, name: x.name || "Website order", phone: x.phone, email: "", message: text, source: "form", src: "website-order", tags: ["order", PAID_TAG], value_paise: x.total_paise, address: x.address }) });
  return put.ok ? x.id : undefined;
}

/* ---------------- the customer ---------------- */

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, TOKEN = /^[0-9a-f]{16,40}$/i;
/** Does this look like a link to an order at all? */
export const orderForm = (id: string, t: string) => ID.test(id) && TOKEN.test(t);
/** "silent": the database gave no answer. Never the same as "there is no such order": whoever asks may have paid for it a moment ago. */
async function orderOf(id: string, t: string): Promise<ShopOrder | "silent" | null> {
  if (!orderForm(id, t)) return null;
  const r = await rest<ShopOrder[]>(`shop_orders?id=eq.${id}&token=eq.${t}&select=${COLS}&limit=1`);
  return r.ok ? list(r)[0] ?? null : "silent";
}
const askedAt = new Map<string, number>();
/** The order as it stands now. Razorpay is asked while it is not paid, but not more often than every four seconds, however often the page asks. */
export async function orderNow(id: string, t: string, now = Date.now()): Promise<ShopOrder | "silent" | null> {
  const x = await orderOf(id, t);
  if (!x || x === "silent" || (x.status === "paid" && x.recorded_at) || now - Date.parse(x.created_at) > 24 * HOUR || now - (askedAt.get(x.id) ?? 0) < 4000) return x;
  if (askedAt.size > 2000) askedAt.clear();
  askedAt.set(x.id, now);
  return (await settle(x, now)).row;
}
/** For the receipt: how the customer gets back to the shop. Empty when its website is gone. */
export async function shopOfOrder(x: ShopOrder): Promise<{ username: string; home: string; wa: string }> {
  const row = x.card_id ? list(await rest<{ username: string; links: CardLink[] | null }[]>(`cards?id=eq.${x.card_id}&select=username,links:data->links&limit=1`))[0] : undefined;
  if (!row) return { username: "", home: "", wa: "" };
  const wa = (Array.isArray(row.links) ? row.links : []).find((l) => l?.type === "whatsapp" && !!l.value?.trim())?.value.replace(/\D/g, "") ?? "";
  return { username: row.username, home: withView(await publicCardUrl(row.username, x.card_id!), "site"), wa };
}
/** The customer comes back from the payment page. An address that Razorpay did not sign, or that is about another page, is not looked at any
 *  further: nobody can make us ask by making up addresses. A signed one is only the reason to ask, never the answer. */
export async function cameBack(q: URLSearchParams, now = Date.now()): Promise<void> {
  const x = await orderOf(q.get("id") ?? "", q.get("t") ?? "");
  if (!x || x === "silent" || x.status === "paid") return;
  const keys = await merchantKeys(x.owner_id).catch(() => null);
  if (keys && x.link_id && q.get("razorpay_payment_link_id") === x.link_id && signedByRazorpay(keys, q)) await settle(x, now);
}

/* ---------------- without the customer: every minute ---------------- */

// The clock is kept here, so that a quiet minute asks the database nothing (28 Dec 2026: the plan's monthly traffic is nearly full): it is asked
// when an order is due, and once an hour in case another process made one. After a restart nothing is known, so the first minute asks.
const G = ((globalThis as { __shopOrders?: { due: number; read: number; busy: boolean } }).__shopOrders ??= { due: 0, read: 0, busy: false });
const soonest = (t: number) => { G.due = Math.min(G.due, t); };
/** An order made elsewhere (lib/wa-catalogue.ts) is due for a look by then. */
export const wakeOrders = soonest;

/** One order: asked, and the next look set. */
async function look(x: ShopOrder, now: number): Promise<number | null> {
  if (x.status !== "paid" && !x.link_id) {                              // it never got a page
    if (now - Date.parse(x.created_at) < MIN) return now + MIN;
    await change(x.id, "&status=eq.open&link_id=eq.", { status: "void", check_at: null });
    return null;
  }
  const s = await settle(x, now);
  if (s.row.status === "paid") return s.row.recorded_at ? null : now + 2 * MIN;
  let next = nextLook(s.row, now);
  if (!s.asked) {
    // Closed for certain, and these keys do not know the page (none any more, another account): nothing left to find out. Else it is asked for a
    // day, every ten minutes while there is no answer at all; when nobody could say in all that time whether it was paid, the shop can.
    const shut = !x.link_url, soon = now + 10 * MIN;
    next = (shut && !s.silent) || now - Date.parse(x.created_at) >= 24 * HOUR ? null : s.silent ? soon : Math.max(next ?? 0, soon);
    if (next === null && !shut) await notify(x.owner_id, "announcement", { title: `Please look in your Razorpay: order ${x.code}`, body: `${rs(x.total_paise)} from ${x.name || x.phone}. We could not ask whether it was paid.`, path: "/poster/mobile/settings#online-pay", ref: `shop-order-ask:${x.id}`, channels: ["push"] }).catch(() => undefined);
  }
  const over = s.row.status === "open" && !!x.link_until && now >= Date.parse(x.link_until);
  await change(x.id, "&status=neq.paid", { ...(over ? { status: "void" as const } : {}), check_at: next === null ? null : iso(next) });
  return next;
}
export async function ordersDue(now = Date.now()): Promise<{ read: boolean; looked: number }> {
  if (G.busy || (now < G.due && now - G.read < HOUR)) return { read: false, looked: 0 };
  G.busy = true; G.due = Infinity; G.read = now;
  let next = Infinity, looked = 0;
  try {
    const r = await rest<ShopOrder[]>(`shop_orders?check_at=not.is.null&select=${COLS}&order=check_at.asc&limit=40`);
    if (!r.ok) next = r.status === 404 ? Infinity : now + MIN;           // 404: the table is not there yet (migration 0146)
    const rows = list(r), due = rows.filter((x) => Date.parse(x.check_at!) <= now);
    for (let i = 0; i < due.length; i += 4) await Promise.all(due.slice(i, i + 4).map(async (x) => {
      looked += 1;
      const t = await look(x, now).catch((e) => { console.error(`[shop-pay] ${x.code}`, (e as Error)?.message); return now + 5 * MIN; });
      if (t !== null) next = Math.min(next, t);
    }));
    for (const x of rows) if (!due.includes(x)) next = Math.min(next, Date.parse(x.check_at!));
    if (rows.length === 40) next = Math.min(next, now + MIN);
  } finally { G.busy = false; G.due = Math.min(G.due, next); }
  return { read: true, looked };
}

/* ---------------- the shopkeeper's switch ---------------- */

export type CartSite = { id: string; name: string; address: string; on: boolean; /** the website is there and shown */ live: boolean; /** the cart is a part of the Premium website */ premium: boolean; wa: boolean; cart: boolean; can: number; cannot: string[] };
type SiteRow = { id: string; owner_id: string; username: string; active: boolean | null; data: Card; cart_pay: boolean };
const sitesOf = (ownerId: string, more = "") => rest<SiteRow[]>(`cards?owner_id=eq.${ownerId}${more}&select=id,owner_id,username,active,data,cart_pay&order=created_at.desc&limit=20`);
/** The account's websites for the switch; null = it cannot be switched yet (before migration 0146), or the database gave no answer. */
export async function cartSites(ownerId: string): Promise<CartSite[] | null> {
  const r = await sitesOf(ownerId);
  if (!r.ok) return null;
  return list(r).filter((x) => x.active !== false && x.data?.site).map((x) => {
    const c = cardOf(x), p = payable(c);
    return { id: x.id, name: shopName(c) || x.username, address: cardHome(x.username, c.customDomain).replace(/^https?:\/\//, ""), on: x.cart_pay === true, live: c.site?.enabled === true, premium: !!activeAdvanced(c.site, x.username),
      wa: c.links.some((l) => l?.type === "whatsapp" && !!l.value?.trim()), cart: modulesOf(c).cart?.on === true, can: p.can, cannot: p.cannot.slice(0, 5) };
  });
}
/** On: the cart comes on with it when it is off, so that one tap is enough. Off: the button goes; who is on the payment page can still finish. */
export async function setCartPay(ownerId: string, cardId: string, on: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!ID.test(cardId)) return { ok: false, error: "Website not found." };
  const row = list(await sitesOf(ownerId, `&id=eq.${cardId}`))[0];
  if (!row?.data) return { ok: false, error: "Website not found." };
  if (on) {
    const keys = await askMerchantKeys(ownerId);
    if (!keys || keys === "silent") return { ok: false, error: keys ? "Could not save. Please try again." : "Connect your Razorpay account first." };
    const c = cardOf(row), modules = modulesOf(c);
    if (!c.links.some((l) => l?.type === "whatsapp" && !!l.value?.trim())) return { ok: false, error: "The cart needs your WhatsApp number: Business info → Name, number, photo." };
    if (!modules.cart?.on) { try { await patchSite(ownerId, { modules: { ...modules, cart: { on: true } } }, cardId); } catch { return { ok: false, error: "Could not switch the cart on. Please try again." }; } }
  }
  const r = await rest<{ id: string }[]>(`cards?id=eq.${cardId}&owner_id=eq.${ownerId}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ cart_pay: on }) });
  return r.ok && list(r).length ? { ok: true } : { ok: false, error: "Could not save. Please try again." };
}
/** The coupon and delivery rules of every website of the account (cards.cart_rules, migration 0155): id → rules. null = not switched on yet
 *  (the column is not there), or no answer. */
export async function cartRulesOf(ownerId: string): Promise<Record<string, CartRules | null> | null> {
  const r = await rest<{ id: string; cart_rules: unknown }[]>(`cards?owner_id=eq.${ownerId}&select=id,cart_rules&limit=20`);
  if (!r.ok) return null;
  return Object.fromEntries(list(r).map((x) => [x.id, cleanRules(x.cart_rules)]));
}
/** The owner writes the rules of one website; anything unsound is dropped (lib/cart-rules.ts cleanRules), nothing useful = no rules. */
export async function setCartRules(ownerId: string, cardId: string, rules: unknown): Promise<{ ok: true; rules: CartRules | null } | { ok: false; error: string }> {
  if (!ID.test(cardId)) return { ok: false, error: "Website not found." };
  const clean = cleanRules(rules);
  const r = await rest<{ id: string }[]>(`cards?id=eq.${cardId}&owner_id=eq.${ownerId}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ cart_rules: clean }) });
  return r.ok && list(r).length ? { ok: true, rules: clean } : { ok: false, error: r.status === 400 ? "Coupons and delivery are not switched on yet." : "Could not save. Please try again." };
}
/** Before the shop's keys go or change: what is still open is asked about once more with the old ones, and closed. `off`: the keys go for good,
 *  so the button goes from every website too. */
export async function closeOpenOrders(ownerId: string, { off = false, now = Date.now() } = {}): Promise<void> {
  if (off) await rest(`cards?owner_id=eq.${ownerId}&cart_pay=is.true`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ cart_pay: false }) });
  const open = list(await rest<ShopOrder[]>(`shop_orders?owner_id=eq.${ownerId}&status=eq.open&select=${COLS}&order=created_at.desc&limit=50`));
  const keys = open.length ? await merchantKeys(ownerId).catch(() => null) : null;
  const one = async (x: ShopOrder) => {
    if (keys && x.link_id && (await settle(x, now)).row.status !== "open") return;
    const shut = !x.link_id ? "closed" : keys ? await closePayLink(keys, x.link_id) : "unknown";
    if (shut === "paid") { await settle(x, now); return; }
    // Not closed for certain: the minute job goes on asking, and in the end tells the owner to look.
    await change(x.id, "&status=eq.open", shut === "closed" ? shutRow(x, now) : { status: "void" });
  };
  for (let i = 0; i < open.length; i += 5) await Promise.all(open.slice(i, i + 5).map(one));
}
