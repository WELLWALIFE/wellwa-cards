import "server-only";
// Online payment for a business's OWN customers, through the business's OWN Razorpay account (owner, 23 Dec 2026: "har user ka apna
// Razorpay account hona chahiye, hamare account se link nahi"). The owner types their Razorpay Key ID and Key Secret once; a bill's
// customer link then has a "Pay online" button that opens a Razorpay payment page made with those keys. The money goes straight to
// the business's Razorpay account — Shubhora never holds it and takes no cut.
//   • The Key Secret is kept sealed (AES-256-GCM) in owner_prefs.crm.onlinePay; it never goes back to the browser.
//   • A payment is trusted only after asking Razorpay itself (with the business's keys) whether that link is paid, and for which bill.
import crypto from "node:crypto";
import { restAsService } from "@/lib/poster-server";
import { BILL_COLS, type BillRow } from "@/lib/mobile";
import { msSetup, withTotals } from "@/lib/mobile-server";
import { notify } from "@/lib/notify";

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

const crmOf = async (ownerId: string) => ((await restAsService<{ crm: Record<string, unknown> | null }[]>(`owner_prefs?owner_id=eq.${ownerId}&select=crm`)).data?.[0]?.crm ?? {}) as Record<string, unknown>;
const keptOf = (crm: Record<string, unknown>): Kept | null => {
  const k = (crm.onlinePay ?? null) as Partial<Kept> | null;
  return k && typeof k.keyId === "string" && typeof k.sealed === "string" ? { keyId: k.keyId, sealed: k.sealed } : null;
};
async function saveCrm(ownerId: string, crm: Record<string, unknown>): Promise<boolean> {
  return (await restAsService("owner_prefs", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: ownerId, crm, updated_at: new Date().toISOString() }) })).ok;
}

export async function merchantKeys(ownerId: string): Promise<MerchantKeys | null> {
  const k = keptOf(await crmOf(ownerId)); if (!k) return null;
  const keySecret = unseal(k.sealed);
  return keySecret ? { keyId: k.keyId, keySecret } : null;
}
/** What the settings screen may know: connected or not, the Key ID with its middle hidden, test or live. Never the secret. */
export async function merchantPayState(ownerId: string): Promise<{ connected: boolean; keyId: string; test: boolean }> {
  const k = keptOf(await crmOf(ownerId));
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

/** Save the owner's keys — only after Razorpay itself accepts them. */
export async function saveMerchantKeys(ownerId: string, keyIdRaw: unknown, secretRaw: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const keyId = String(keyIdRaw ?? "").trim(), keySecret = String(secretRaw ?? "").trim();
  if (!/^rzp_(test|live)_[A-Za-z0-9]{8,30}$/.test(keyId)) return { ok: false, error: "The Key ID starts with rzp_live_ or rzp_test_. Copy it again from Razorpay → Account & Settings → API Keys." };
  if (keySecret.length < 10 || keySecret.length > 80 || /\s/.test(keySecret)) return { ok: false, error: "That Key Secret does not look right. Copy it again from Razorpay (it is shown only once, when the key is made)." };
  const probe = await rzp<unknown>({ keyId, keySecret }, "/payment_links?count=1");
  if (probe.status === 401) return { ok: false, error: "Razorpay did not accept these keys. Check that the Key ID and the Key Secret are from the same key." };
  if (!probe.ok) return { ok: false, error: probe.status ? `Razorpay answered: ${probe.error || "payment links are not allowed on this account yet"}. Finish your Razorpay account's activation, then try again.` : "Could not reach Razorpay. Try again in a minute." };
  const sealed = seal(keySecret);
  if (!sealed) return { ok: false, error: "Could not save safely. Please try again later." };
  const crm = await crmOf(ownerId);
  return (await saveCrm(ownerId, { ...crm, onlinePay: { keyId, sealed, at: new Date().toISOString() } })) ? { ok: true } : { ok: false, error: "Could not save. Please try again." };
}
export async function removeMerchantKeys(ownerId: string): Promise<boolean> {
  const crm = await crmOf(ownerId); delete crm.onlinePay;
  return saveCrm(ownerId, crm);
}

type Link = { id: string; short_url: string; status: string; amount: number; amount_paid: number; notes?: Record<string, string> | null; payments?: { payment_id: string; amount: number; status: string }[] | null };

/** A Razorpay payment page for what is still due on this bill. `back` is where Razorpay sends the customer after paying. */
export async function createBillLink(bill: BillRow, shop: string, back: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (bill.kind !== "sale" || bill.status !== "open" || bill.balance_paise < 100) return { ok: false, error: "Nothing is due on this bill." };
  const keys = await merchantKeys(bill.owner_id);
  if (!keys) return { ok: false, error: "Online payment is not set up for this shop." };
  const phone = bill.customer_phone.replace(/\D/g, "").slice(-10);
  const made = await rzp<Link>(keys, "/payment_links", { method: "POST", body: {
    amount: bill.balance_paise, currency: "INR", accept_partial: false,
    description: `${bill.code} — ${shop}`.slice(0, 250),
    reference_id: `${bill.code.replace(/[^A-Za-z0-9-]/g, "-").slice(0, 24)}-${crypto.randomBytes(4).toString("hex")}`,
    ...(bill.customer_name || phone.length === 10 ? { customer: { ...(bill.customer_name ? { name: bill.customer_name.slice(0, 80) } : {}), ...(phone.length === 10 ? { contact: `+91${phone}` } : {}) } } : {}),
    notify: { sms: false, email: false }, reminder_enable: false,
    notes: { bill_id: bill.id, bill_code: bill.code },
    callback_url: back, callback_method: "get",
  } });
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
  if ((bill.payments ?? []).some((p) => p.ref.startsWith(mark))) return true;
  const keys = await merchantKeys(bill.owner_id); if (!keys) return false;
  const link = (await rzp<Link>(keys, `/payment_links/${linkId}`)).data;
  if (!link || link.status !== "paid" || link.notes?.bill_id !== bill.id || !(link.amount_paid > 0)) return false;
  const payId = (link.payments ?? []).find((p) => p.status === "captured")?.payment_id ?? link.payments?.[0]?.payment_id ?? "";
  const setup = await msSetup(bill.owner_id);
  // Never more than is due: the counter may have taken part of it in cash meanwhile (the rest then shows in Razorpay as extra).
  const paise = Math.min(link.amount_paid, Math.max(0, bill.balance_paise));
  if (paise > 0 && bill.status === "open") {
    const next = { ...bill, payments: [...(bill.payments ?? []), { mode: "other" as const, paise, ref: `${mark}${payId ? ` ${payId}` : ""}`.slice(0, 80), at: new Date().toISOString() }] } as BillRow;
    const r = await restAsService(`ms_bills?id=eq.${bill.id}&owner_id=eq.${bill.owner_id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ payments: next.payments, ...withTotals(next, bill.gst_on, setup.stateCode), updated_at: new Date().toISOString() }) });
    if (!r.ok) return false;
  }
  const rs = Math.round(link.amount_paid / 100).toLocaleString("en-IN");
  await notify(bill.owner_id, "announcement", { title: `💰 ₹${rs} paid online — ${bill.code}`, body: `${bill.customer_name || bill.customer_phone || "Customer"} paid through your Razorpay.${paise < link.amount_paid ? " The bill was already settled in part, so check the extra in Razorpay." : ""}`.slice(0, 160), path: `/poster/mobile/bill/${bill.id}`, ref: `rzp:${linkId}`, channels: ["push"] }).catch(() => undefined);
  return true;
}
