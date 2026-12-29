import "server-only";
// ONE door for every payment the app learns of (migration 0152, docs/HANDOFF.md "Payment sound", 29 Dec 2026): a bill paid online through
// the shop's Razorpay, a paid order of the website's cart, a payment the counter wrote on a bill or a repair job, a receipt, a sum typed by
// hand. notePayment() writes one row to payment_events — the same `ref` is written once, however often it is told — and, while the shop's
// switch is on (owner_prefs.crm.paySound.push, on unless turned off), sends the owner's phones a push. The open app reads the new rows
// through api/mobile/sound and speaks them (components/mobile/pay-speaker.tsx). Never throws: money that could not be announced is still
// money on the bill. Tested in payment-note.test.mjs.
import { restAsService } from "@/lib/poster-server";
import { readCrm } from "@/lib/shop-settings";
import { notify } from "@/lib/notify";
import { cleanShopSound, istDayOf, MODE_WORDS, paySentence, SOURCE_WORDS, sumOfDay, type PayEvent, type PaySource, type ShopSound } from "@/lib/payment-sound";

export type PaymentNote = {
  ownerId: string; source: PaySource;
  /** the money that came, in paise */ paise: number;
  /** the event's own name: the same payment told twice is written once */ ref: string;
  payer?: string; mode?: string; href?: string; test?: boolean; byName?: string;
  /** when the money came; now when nothing says */ at?: string;
  /** false: the caller tells the owner itself (the website order's push carries the whole order) */ push?: boolean;
  /** one more line in the push ("the bill was already settled in part…") */ note?: string;
};
/** new = written now · known = this payment was written before · off = migration 0152 has not run (nothing written) · failed = the database gave no answer */
export type Noted = "new" | "known" | "off" | "failed";

export const EVENT_COLS = "id,source,amount_paise,payer,ref,mode,href,test,by_name,at";
const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
/** The table is not there yet (PostgREST: 404 with the relation's name, or 42P01). */
const noTable = (r: { status: number; text: string }) => r.status === 404 || /42P01|does not exist|Could not find the table/i.test(r.text);

/** The shop's switches for the sound ({} = never set: push on, every phone may speak). */
export async function shopSound(ownerId: string): Promise<ShopSound | null> {
  const crm = await readCrm(ownerId);
  return crm ? cleanShopSound(crm.paySound) : null;
}

/** Writes the payment once and tells the owner's phones. */
export async function notePayment(n: PaymentNote): Promise<Noted> {
  try {
    const paise = Math.round(Number(n.paise) || 0), ref = String(n.ref ?? "").trim().slice(0, 160);
    if (!(paise > 0) || !ref || !/^[0-9a-f-]{36}$/i.test(n.ownerId)) return "failed";
    const row = {
      owner_id: n.ownerId, source: n.source, amount_paise: paise, payer: (n.payer ?? "").trim().slice(0, 120), ref, mode: (n.mode ?? "").slice(0, 20),
      href: (n.href ?? "").slice(0, 200), test: !!n.test, by_name: (n.byName ?? "").slice(0, 60), at: n.at && !Number.isNaN(Date.parse(n.at)) ? new Date(n.at).toISOString() : new Date().toISOString(),
    };
    const r = await restAsService<{ id: string }[]>("payment_events?select=id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify(row) });
    const state: Noted = r.ok ? (list(r).length ? "new" : "known") : noTable(r) ? "off" : "failed";
    if (state === "known" || n.push === false) return state;
    // Not written (no table, or no answer): the push still goes — notify() writes the same ref once per channel in notification_log.
    const shop = await shopSound(n.ownerId);
    if (shop && !shop.push) return state;
    const said = paySentence({ paise, payer: row.payer, lang: "hi", test: row.test });
    const how = [SOURCE_WORDS[n.source][1], MODE_WORDS[row.mode]?.[1] ?? row.mode, n.note?.trim()].filter(Boolean).join(" · ");
    await notify(n.ownerId, "shop_payment", { title: `${row.test ? "TEST " : "💰 "}${said.text}`.slice(0, 80), body: how.slice(0, 160), path: row.href || "/poster/mobile/sound", ref: `pay:${ref}`, channels: ["push"] }).catch(() => undefined);
    return state;
  } catch (e) {
    console.error("[payment-note]", e instanceof Error ? e.message : e);
    return "failed";
  }
}

/** Today's payments (IST), for the Home line; null = the table is not there yet (nothing to show, no error). */
export async function todayIn(ownerId: string, dayIst: string): Promise<{ paise: number; count: number } | null> {
  const from = new Date(`${dayIst}T00:00:00+05:30`).toISOString();
  const r = await restAsService<Pick<PayEvent, "amount_paise" | "at" | "test">[]>(`payment_events?owner_id=eq.${ownerId}&at=gte.${from}&select=amount_paise,at,test&limit=2000`).catch(() => null);
  if (!r || !r.ok) return null;
  return sumOfDay(list(r), dayIst);
}

/** The newest payments, the newest first; `since` gives only those written after that moment (the speaker's poll). null = no table yet. */
export type PayEventRow = PayEvent & { created_at: string };
export async function eventsOf(ownerId: string, x: { since?: string; from?: string; limit?: number }): Promise<PayEventRow[] | null> {
  const q = [`owner_id=eq.${ownerId}`, x.since ? `created_at=gt.${encodeURIComponent(x.since)}` : "", x.from ? `at=gte.${encodeURIComponent(x.from)}` : ""].filter(Boolean).join("&");
  const r = await restAsService<PayEventRow[]>(`payment_events?${q}&select=${EVENT_COLS},created_at&order=created_at.desc&limit=${Math.min(200, Math.max(1, x.limit ?? 50))}`).catch(() => null);
  if (!r || !r.ok) return null;
  return list(r);
}
export { istDayOf };
