import "server-only";
// Udhaar collection, server side (lib/udhaar.ts has the rules): the shop's choices per customer (ms_udhaar, migration 0153), the day's
// list, one reminder in the customer's tone, and the hourly run (api/cron/udhaar): the owner's push at the hour they picked, and the
// automatic reminders of the customers the shop switched them on for — OFF for everybody until then.
import { restAsService } from "@/lib/poster-server";
import { shopSend } from "@/lib/jobs-server";
import { autoStopFor } from "@/lib/customer-send";
import { notify } from "@/lib/notify";
import type { Scope } from "@/lib/crm-server";
import { remindMessage, type MsSetup } from "@/lib/mobile";
import { billLink, dueByCustomer, shopOf } from "@/lib/mobile-server";
import { istDay } from "@/lib/jewellery-server";
import { UDHAAR_COLS, autoDue, cleanPref, collectList, collectPush, firmMessage, type DueCustomer, type UdhaarPref } from "@/lib/udhaar";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const missing = (r: { ok: boolean; status: number; text: string }) => !r.ok && (r.status === 404 || /PGRST205|does not exist|schema cache/.test(r.text));

/** The shop's choices about its customers. `ready` false = migration 0153 has not run: the list still works, nothing can be saved. */
export async function prefsOf(ownerId: string): Promise<{ rows: UdhaarPref[]; ready: boolean }> {
  const r = await restAsService<UdhaarPref[]>(`ms_udhaar?owner_id=eq.${ownerId}&select=${UDHAAR_COLS}&limit=5000`);
  if (missing(r)) return { rows: [], ready: false };
  if (!r.ok) throw new Error("udhaar settings not read");
  return { rows: list(r), ready: true };
}
/** Saves what the shop set about one customer (the counters stay the server's). Null = not saved; "missing" = the table is not there yet. */
export async function savePref(ownerId: string, input: unknown): Promise<UdhaarPref | null | "missing"> {
  const first = cleanPref(input);
  if (!first) return null;
  const was = list(await restAsService<UdhaarPref[]>(`ms_udhaar?owner_id=eq.${ownerId}&phone=eq.${encodeURIComponent(first.phone)}&select=${UDHAAR_COLS}&limit=1`))[0] ?? null;
  const p = cleanPref(input, was)!;
  const { id, sent_n, last_at, ...body } = p; void id; void sent_n; void last_at;
  const r = was
    ? await restAsService<UdhaarPref[]>(`ms_udhaar?id=eq.${was.id}&owner_id=eq.${ownerId}&select=${UDHAAR_COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...body, updated_at: new Date().toISOString() }) })
    : await restAsService<UdhaarPref[]>(`ms_udhaar?select=${UDHAAR_COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...body, owner_id: ownerId }) });
  if (missing(r)) return "missing";
  return list(r)[0] ?? null;
}

/** Today's list for one shop: who to collect from and why (lib/udhaar.ts collectList), with the shop's choices beside each. */
export async function collectToday(ownerId: string): Promise<{ today: DueCustomer[]; later: DueCustomer[]; prefs: UdhaarPref[]; ready: boolean }> {
  const [groups, prefs] = await Promise.all([dueByCustomer(ownerId), prefsOf(ownerId)]);
  return { ...collectList(groups, prefs.rows, istDay()), prefs: prefs.rows, ready: prefs.ready };
}

/** One reminder to one customer, in the tone the shop picked for them, with every due bill's link (the link has the UPI QR and "Pay online").
 *  `auto`: the daily run — obeys the owner's "stop all" and the customer's own stop, and counts the send on the customer's row. */
export async function remindCustomer(scope: Scope, setup: MsSetup, c: DueCustomer, opts: { auto?: boolean; hi?: boolean } = {}): Promise<{ sent: boolean; link: string; stopped?: boolean }> {
  const shop = await shopOf(scope.ownerId, setup), hi = opts.hi ?? true;
  const bills = c.bills.map((b) => ({ code: b.code, balance_paise: b.balance_paise, created_at: b.created_at, link: billLink(b) }));
  const text = c.pref?.tone === "firm" ? firmMessage(c.name, shop, bills, c.days, setup.upi, hi) : remindMessage(c.name, shop, bills, setup.upi, hi);
  const link = `https://wa.me/${c.phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
  if (opts.auto && (await autoStopFor(scope.ownerId, c.phone))) return { sent: false, link, stopped: true };
  const sent = await shopSend(scope, c.phone, text);
  if (!sent) return { sent, link };
  const now = new Date().toISOString();
  await restAsService(`ms_bills?owner_id=eq.${scope.ownerId}&id=in.(${c.bills.map((b) => b.id).join(",")})`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ reminded_at: now }) });
  if (opts.auto && c.pref?.id) await restAsService(`ms_udhaar?id=eq.${c.pref.id}&owner_id=eq.${scope.ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ sent_n: c.pref.sent_n + 1, last_at: now, updated_at: now }) });
  return { sent, link };
}

/** The hourly run for one shop at IST hour `hour`. The owner's push goes at the hour they picked (Settings → collectHour); the automatic
 *  reminders go at 11 (the same hour as the shop-wide udhaar reminders, so a customer never hears twice in a day from two runs); a customer
 *  who owes nothing any more gets their count back to 0, so the next udhaar starts fresh. */
export async function runUdhaar(ownerId: string, setup: MsSetup, hour: number, now = Date.now()): Promise<{ pushed: boolean; sent: number; reset: number }> {
  const out = { pushed: false, sent: 0, reset: 0 };
  const { today, later, prefs, ready } = await collectToday(ownerId);
  if (setup.collectHour && setup.collectHour === hour && today.length) {
    const p = collectPush(today, true);
    await notify(ownerId, "announcement", { title: p.title, body: p.body.slice(0, 160), path: "/poster/mobile/collect", ref: `collect:${istDay()}`, channels: ["push"] }).catch(() => undefined);
    out.pushed = true;
  }
  if (!ready) return out;
  const owing = new Map([...today, ...later].map((c) => [c.phone, c]));
  const scope: Scope = { ownerId, role: "owner", userId: ownerId, token: "" };
  for (const pref of prefs) {
    const c = owing.get(pref.phone);
    if (!c) {
      if (pref.sent_n > 0 && pref.id) { await restAsService(`ms_udhaar?id=eq.${pref.id}&owner_id=eq.${ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ sent_n: 0, last_at: null, updated_at: new Date(now).toISOString() }) }); out.reset += 1; }
      continue;
    }
    if (hour !== 11 || !autoDue(pref, now)) continue;
    try { if ((await remindCustomer(scope, setup, { ...c, pref }, { auto: true })).sent) out.sent += 1; } catch (e) { console.error("[udhaar]", ownerId, pref.phone, e); }
  }
  return out;
}
