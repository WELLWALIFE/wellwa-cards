import "server-only";
// Online payment for a business's OWN customers, through the business's OWN Razorpay account (owner, 23 Dec 2026: "har user ka apna
// Razorpay account hona chahiye, hamare account se link nahi"). The owner types their Razorpay Key ID and Key Secret once; a bill's
// customer link then has a "Pay online" button that opens a Razorpay payment page made with those keys. The money goes straight to
// the business's Razorpay account — Shubhora never holds it and takes no cut.
//   • The Key Secret is kept sealed (AES-256-GCM) in owner_prefs.crm.onlinePay; it never goes back to the browser.
//   • A payment is trusted only after asking Razorpay itself (with the business's keys) whether that link is paid, and for which bill.
import crypto from "node:crypto";
import { restAsService } from "@/lib/poster-server";
import { changeCrm, readCrm } from "@/lib/shop-settings";
import { BILL_COLS, type BillRow } from "@/lib/mobile";
import { msSetup, withTotals } from "@/lib/mobile-server";
import { notePayment } from "@/lib/payment-note";

const API = "https://api.razorpay.com/v1";
type Kept = { keyId: string; sealed: string };
export type MerchantKeys = { keyId: string; keySecret: string };

const sealKey = (use: string) => { const k = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""; return k ? crypto.createHash("sha256").update(`${use}|${k}`).digest() : null; };
/** `use` keeps the secrets of one part of the app apart from another's (the GST connection, lib/gst-filing-server.ts, has its own). */
export function seal(text: string, use = "merchant-pay"): string | null {
  const key = sealKey(use); if (!key) return null;
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}
export function unseal(sealed: string, use = "merchant-pay"): string | null {
  const key = sealKey(use); if (!key) return null;
  try {
    const b = Buffer.from(sealed, "base64");
    const d = crypto.createDecipheriv("aes-256-gcm", key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  } catch { return null; }
}

const keptOf = (crm: Record<string, unknown>): Kept | null => {
  const k = (crm.onlinePay ?? null) as Partial<Kept> | null;
  return k && typeof k.keyId === "string" && typeof k.sealed === "string" ? { keyId: k.keyId, sealed: k.sealed } : null;
};
const keysIn = (crm: Record<string, unknown>): MerchantKeys | null => {
  const k = keptOf(crm), keySecret = k && unseal(k.sealed);
  return k && keySecret ? { keyId: k.keyId, keySecret } : null;
};
export async function merchantKeys(ownerId: string): Promise<MerchantKeys | null> { return keysIn((await readCrm(ownerId)) ?? {}); }
/** The same for who must know the difference: null = this shop has no keys, "silent" = nobody can say just now. */
export async function askMerchantKeys(ownerId: string): Promise<MerchantKeys | null | "silent"> {
  const crm = await readCrm(ownerId);
  return crm ? keysIn(crm) : "silent";
}
/** What the settings screen may know: connected or not, the Key ID with its middle hidden, test or live. Never the secret. Throws when the
 *  database gave no answer: "not connected" would ask an owner for keys that are there. */
export async function merchantPayState(ownerId: string): Promise<{ connected: boolean; keyId: string; test: boolean }> {
  const crm = await readCrm(ownerId); if (!crm) throw new Error("online payment settings not read");
  const k = keptOf(crm);
  if (!k) return { connected: false, keyId: "", test: false };
  return { connected: true, keyId: `${k.keyId.slice(0, 12)}…${k.keyId.slice(-4)}`, test: k.keyId.startsWith("rzp_test_") };
}

async function rzp<T>(keys: MerchantKeys, path: string, init: { method?: string; body?: unknown } = {}): Promise<{ ok: boolean; status: number; data: T | null; error: string }> {
  try {
    const r = await fetch(`${API}${path}`, {
      method: init.method ?? "GET", signal: AbortSignal.timeout(12_000),
      headers: { authorization: `Basic ${Buffer.from(`${keys.keyId}:${keys.keySecret}`).toString("base64")}`, ...(init.body ? { "content-type": "application/json" } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    const j = (await r.json().catch(() => null)) as (T & { error?: { description?: string } }) | null;
    return { ok: r.ok, status: r.status, data: r.ok ? j : null, error: r.ok ? "" : String(j?.error?.description ?? "").slice(0, 200) };
  } catch { return { ok: false, status: 0, data: null, error: "" }; }
}

/** Save the owner's keys — only after Razorpay itself accepts them. `before`: what must still be done with the old keys, when other ones take
 *  their place (lib/shop-pay-server.ts closes the payment pages that are open). */
export async function saveMerchantKeys(ownerId: string, keyIdRaw: unknown, secretRaw: unknown, before?: () => Promise<void>): Promise<{ ok: true } | { ok: false; error: string }> {
  const keyId = String(keyIdRaw ?? "").trim(), keySecret = String(secretRaw ?? "").trim();
  if (!/^rzp_(test|live)_[A-Za-z0-9]{8,30}$/.test(keyId)) return { ok: false, error: "The Key ID starts with rzp_live_ or rzp_test_. Copy it again from Razorpay → Account & Settings → API Keys." };
  if (keySecret.length < 10 || keySecret.length > 80 || /\s/.test(keySecret)) return { ok: false, error: "That Key Secret does not look right. Copy it again from Razorpay (it is shown only once, when the key is made)." };
  const probe = await rzp<unknown>({ keyId, keySecret }, "/payment_links?count=1");
  if (probe.status === 401) return { ok: false, error: "Razorpay did not accept these keys. Check that the Key ID and the Key Secret are from the same key." };
  if (!probe.ok) return { ok: false, error: probe.status ? `Razorpay answered: ${probe.error || "payment links are not allowed on this account yet"}. Finish your Razorpay account's activation, then try again.` : "Could not reach Razorpay. Try again in a minute." };
  const sealed = seal(keySecret);
  if (!sealed) return { ok: false, error: "Could not save safely. Please try again later." };
  // The whole of the shop's settings is written back with the keys in it: never on top of what could not be read.
  const crm = await readCrm(ownerId), old = crm && keptOf(crm);
  if (!crm) return { ok: false, error: "Could not save. Please try again." };
  if (before && old && old.keyId !== keyId) await before().catch(() => undefined);
  return (await changeCrm(ownerId, (now) => ({ ...now, onlinePay: { keyId, sealed, at: new Date().toISOString() } }))) ? { ok: true } : { ok: false, error: "Could not save. Please try again." };
}
export async function removeMerchantKeys(ownerId: string): Promise<boolean> {
  return !!(await changeCrm(ownerId, (crm) => { const next = { ...crm }; delete next.onlinePay; return next; }));
}

type Link = { id: string; short_url: string; status: string; amount: number; amount_paid: number; expire_by?: number | null; notes?: Record<string, string> | null; payments?: { payment_id: string; amount: number; status: string; method?: string; created_at?: number }[] | null };

/* ---- one payment page, for whoever needs one with the shop's own keys (the website's cart, lib/shop-pay-server.ts) ---- */

export type PayLink = Link;
const LINK_ID = /^plink_[A-Za-z0-9]{6,30}$/;
/** `code`: how the order is called; `description`, `name` and `contact` are a help on the page and in the shop's own Razorpay, no more. */
export type PayPage = { amount: number; code: string; reference_id: string; expire_by: number; description: string; name: string; contact: string; notes: Record<string, string>; callback_url: string };
/** Makes a page that can be paid once and in full. `refused`: Razorpay does not take these keys any more. */
export async function makePayLink(keys: MerchantKeys, { code, description, name, contact, ...page }: PayPage): Promise<{ link: Link | null; refused: boolean; error: string }> {
  // Razorpay's list of customers takes no name with vowel signs (so hardly one in Hindi) and none under three letters; whether a payment page
  // does is written nowhere. The order keeps the name as it was typed, here it goes along only when it is plain. No picture signs either.
  const plain = /^[a-z0-9][a-z0-9 .'()/-]{1,70}[a-z0-9.)]$/i.test(name) ? { name } : {}, text = description.replace(/[\u{10000}-\u{10FFFF}\p{Cs}\uFE0F]/gu, "").replace(/\s+/g, " ").trim();
  const made = await onePayLink(keys, { ...page, description: text, customer: { ...plain, contact } });
  if (made.status !== 400) return made;
  // Refused for something that stands in it: once more with nothing that a person typed. Nothing was made, so this is still the only page.
  console.error(`[merchant-pay] ${code}: refused as written (${made.error}), once more without names`);
  return onePayLink(keys, { ...page, reference_id: `${page.reference_id}-2`, description: `Order ${code}` });
}
/** No answer at all: the page may have been made all the same, so it is looked for under its own reference before anybody makes a second one. */
async function onePayLink(keys: MerchantKeys, body: Record<string, unknown> & { reference_id: string }): Promise<{ link: Link | null; refused: boolean; error: string; status: number }> {
  const made = await rzp<Link>(keys, "/payment_links", { method: "POST", body: { currency: "INR", accept_partial: false, notify: { sms: false, email: false }, reminder_enable: false, callback_method: "get", ...body } }), { status } = made;
  if (made.ok && made.data?.short_url) return { link: made.data, refused: false, error: "", status };
  if (status === 0 || status >= 500) {
    const found = (await rzp<{ payment_links?: Link[] }>(keys, `/payment_links?reference_id=${encodeURIComponent(body.reference_id)}`)).data?.payment_links?.[0];
    if (found?.short_url) return { link: found, refused: false, error: "", status };
  }
  return { link: null, refused: status === 401, error: made.error || `answered ${status}`, status };
}
/** How a page stands, from Razorpay itself. No `link`: this account knows no such page; `silent`: or Razorpay gave no answer just now. */
export async function readPayLink(keys: MerchantKeys, linkId: string): Promise<{ link: Link | null; silent: boolean }> {
  if (!LINK_ID.test(linkId)) return { link: null, silent: false };
  const r = await rzp<Link>(keys, `/payment_links/${linkId}`);
  return { link: r.data, silent: !r.data && (r.status === 0 || r.status === 429 || r.status >= 500) };
}
/** Closes a page so that nobody can pay on it. "paid": too late, the money is there. "unknown": it may still be open. */
export async function closePayLink(keys: MerchantKeys, linkId: string): Promise<"closed" | "paid" | "unknown"> {
  if (!LINK_ID.test(linkId)) return "unknown";
  const r = await rzp<Link>(keys, `/payment_links/${linkId}/cancel`, { method: "POST" });
  if (r.ok && r.data?.status === "cancelled") return "closed";
  // Refused: it is paid, or it had ended by itself. Its own state says which.
  const now = (await readPayLink(keys, linkId)).link;
  return now?.status === "paid" || (now?.amount_paid ?? 0) > 0 ? "paid" : now?.status === "cancelled" || now?.status === "expired" ? "closed" : "unknown";
}
/** Did Razorpay write this address? It signs what it adds to the address the customer comes back to (page, reference, state, payment). */
export function signedByRazorpay(keys: MerchantKeys, q: URLSearchParams): boolean {
  const of = (k: string) => q.get(`razorpay_${k}`) ?? "", sign = of("signature");
  const want = crypto.createHmac("sha256", keys.keySecret).update([of("payment_link_id"), of("payment_link_reference_id"), of("payment_link_status"), of("payment_id")].join("|")).digest("hex");
  return sign.length === want.length && crypto.timingSafeEqual(Buffer.from(sign), Buffer.from(want));
}

/** A Razorpay payment page for what is still due on this bill. `back` is where Razorpay sends the customer after paying. */
export async function createBillLink(bill: BillRow, shop: string, back: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (bill.kind !== "sale" || bill.status !== "open" || bill.balance_paise < 100) return { ok: false, error: "Nothing is due on this bill." };
  const keys = await askMerchantKeys(bill.owner_id);
  if (keys === "silent") return { ok: false, error: "Could not open the payment page. Please try again, or pay by UPI." };
  if (!keys) return { ok: false, error: "Online payment is not set up for this shop." };
  const phone = bill.customer_phone.replace(/\D/g, "").slice(-10);
  // Settings → Online payment → "a part may be paid": the customer chooses an amount on Razorpay's page (₹1 and up); else the whole balance.
  const part = (await msSetup(bill.owner_id).catch(() => null))?.payPart === true;
  const page = {
    amount: bill.balance_paise, currency: "INR", accept_partial: part, ...(part ? { first_min_partial_amount: 100 } : {}),
    description: `${bill.code} — ${shop}`.slice(0, 250),
    reference_id: `${bill.code.replace(/[^A-Za-z0-9-]/g, "-").slice(0, 24)}-${crypto.randomBytes(4).toString("hex")}`,
    notify: { sms: false, email: false }, reminder_enable: false,
    notes: { bill_id: bill.id, bill_code: bill.code },
    callback_url: back, callback_method: "get",
  };
  const who = bill.customer_name || phone.length === 10 ? { customer: { ...(bill.customer_name ? { name: bill.customer_name.slice(0, 80) } : {}), ...(phone.length === 10 ? { contact: `+91${phone}` } : {}) } } : null;
  let made = await rzp<Link>(keys, "/payment_links", { method: "POST", body: { ...page, ...who } });
  // Refused with the customer in it (a name in Hindi, a number that is none): the page does not need them.
  if (made.status === 400 && who) made = await rzp<Link>(keys, "/payment_links", { method: "POST", body: { ...page, reference_id: `${page.reference_id}-2` } });
  if (!made.ok || !made.data?.short_url) return { ok: false, error: made.status === 401 ? "The shop's Razorpay keys no longer work. Please pay by UPI or tell the shop." : "Could not open the payment page. Please try again, or pay by UPI." };
  return { ok: true, url: made.data.short_url };
}

/** After the customer comes back from Razorpay: ask Razorpay whether that link is really paid and really for this bill; if so, write
 *  the payment on the bill (once — the link's id is in the payment's reference) and tell the owner. Returns true when the bill shows it. */
export async function settleBillLink(billId: string, token: string, linkId: string): Promise<boolean> {
  if (!/^plink_[A-Za-z0-9]{6,30}$/.test(linkId)) return false;
  const bill = (await restAsService<BillRow[]>(`ms_bills?id=eq.${billId}&token=eq.${token}&select=${BILL_COLS}&limit=1`)).data?.[0];
  if (!bill) return false;
  const mark = `Razorpay ${linkId}`;
  // What this link has already written on the bill (a part payment earlier on the same page): only what is new is added.
  const written = (bill.payments ?? []).filter((p) => p.ref.startsWith(mark)).reduce((a, p) => a + p.paise, 0);
  const keys = await merchantKeys(bill.owner_id); if (!keys) return written > 0;
  const link = (await rzp<Link>(keys, `/payment_links/${linkId}`)).data;
  if (!link || link.notes?.bill_id !== bill.id || !(link.amount_paid > 0)) return written > 0;
  // "paid" is the whole; "partially_paid" a part the customer chose (Settings → Online payment → a part may be paid).
  if (link.status !== "paid" && link.status !== "partially_paid") return written > 0;
  if (link.amount_paid <= written) return true;
  const payId = (link.payments ?? []).filter((p) => p.status === "captured").pop()?.payment_id ?? link.payments?.[0]?.payment_id ?? "";
  // The state only parts the tax into its kinds and changes no sum: money that has come in is written down without it too.
  const stateCode = (await msSetup(bill.owner_id).catch(() => null))?.stateCode ?? "";
  // Never more than is due: the counter may have taken part of it in cash meanwhile (the rest then shows in Razorpay as extra).
  const paise = Math.min(link.amount_paid - written, Math.max(0, bill.balance_paise));
  if (paise > 0 && bill.status === "open") {
    const next = { ...bill, payments: [...(bill.payments ?? []), { mode: "other" as const, paise, ref: `${mark}${payId ? ` ${payId}` : ""}`.slice(0, 80), at: new Date().toISOString() }] } as BillRow;
    const r = await restAsService(`ms_bills?id=eq.${bill.id}&owner_id=eq.${bill.owner_id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ payments: next.payments, ...withTotals(next, bill.gst_on, stateCode), updated_at: new Date().toISOString() }) });
    if (!r.ok) return false;
  }
  // Written once and told once (lib/payment-note.ts): the push to the owner's phones, the row the open app speaks. A part payment
  // on the same link is a new row (the ref carries the sum paid so far), so the second part is spoken too.
  const payAt = (link.payments ?? []).find((p) => p.status === "captured")?.created_at, newPaise = link.amount_paid - written, left = Math.max(0, bill.balance_paise - paise);
  await notePayment({ ownerId: bill.owner_id, source: "bill_online", paise: newPaise, payer: bill.customer_name || bill.customer_phone, ref: written > 0 ? `rzp:${linkId}:${link.amount_paid}` : `rzp:${linkId}`, mode: "razorpay", href: `/poster/mobile/bill/${bill.id}`,
    at: payAt ? new Date(payAt * 1000).toISOString() : undefined, note: `${bill.code}${left > 0 ? ` · a part; ₹${Math.round(left / 100).toLocaleString("en-IN")} still due` : ""}${paise < newPaise ? " · The bill was already settled in part, so check the extra in Razorpay." : ""}` });
  return true;
}
