import "server-only";
// Money that the books learn of (a cheque that cleared, a line of the bank statement, a payment typed under Dues), written where the app
// keeps it: on the customer's open bills or the supplier's purchases, the oldest first, so that bills, udhaar and the books say the same.
// What is left over is an advance: a receipt that the customer's next bill uses by itself, or an entry on the supplier's account.
import { restAsService } from "@/lib/poster-server";
import type { Scope } from "@/lib/crm-server";
import { isMoneyAcc, type Say } from "@/lib/books-accounts";
import { fyName, fyOf } from "@/lib/books-assets";
import { enc, list, nowIso, saveVoucher, setMoves } from "@/lib/books-server";
import { istDay } from "@/lib/jewellery-server";
import type { Payment } from "@/lib/jewellery";
import { BILL_COLS, type BillRow, type MsSetup } from "@/lib/mobile";
import { withTotals } from "@/lib/mobile-server";
import type { MsAccess } from "@/lib/mobile-types";
import { payOut, takeMoney } from "@/lib/papers-server";

export type Who = { party: string; name: string; phone: string };
export type Money = { scope: Scope; setup: MsSetup; access: MsAccess; /** the day it moved */ day: string; /** cash, or a bank account of the books */ acc: string; mode: Payment["mode"]; paise: number; ref: string; /** the same tap twice does it once */ client: string };
export type Done = { /** names of the payments in the books (Entry.id), and how much each is */ ids: string[]; parts: { id: string; paise: number }[] };
const busy: Say = { en: "Something changed a moment ago. Try again.", hi: "अभी-अभी कुछ बदला है। दोबारा कोशिश करें।" };
/** A moment on that day; today it is now. Never the same twice, because a payment is known by it. */
const momentOf = (day: string) => (day >= istDay() ? nowIso() : new Date(Date.parse(`${day}T12:00:00+05:30`) + (Date.now() % 3_600_000)).toISOString());
/** The bank account is kept beside the payment: its mode alone does not say which one. */
const settle = async (m: Money, parts: Done["parts"]): Promise<Done> => { const own = parts.filter((x) => !x.id.startsWith("voucher:")); if (m.acc !== "cash" && own.length) await setMoves(m.scope.ownerId, own.map((x) => ({ money: x.id, acc: m.acc })), m.access.name); return { ids: parts.map((x) => x.id), parts }; };
const dated = (o: string, id: string, m: Money) => (m.day < istDay() ? restAsService(`ms_papers?id=eq.${id}&owner_id=eq.${o}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ created_at: momentOf(m.day) }) }) : null);

/** Puts a payment on open bills, one after the other; what they do not take is `left`. `ok`: the database answered to the end. */
async function ontoBills(m: Money, bills: string[], paise0: number, pay: Pick<Payment, "mode" | "ref">): Promise<{ ids: Done["parts"]; left: number; ok: boolean }> {
  const o = m.scope.ownerId, ids: Done["parts"] = []; let left = paise0;
  for (const id of bills) {
    if (left <= 0) break;
    for (let i = 0; i < 3; i++) {
      const b = list(await restAsService<BillRow[]>(`ms_bills?id=eq.${id}&owner_id=eq.${o}&kind=eq.sale&status=eq.open&select=${BILL_COLS}&limit=1`))[0]; if (!b || b.balance_paise <= 0) break;
      const paise = Math.min(left, b.balance_paise), payments: Payment[] = [...(b.payments ?? []), { ...pay, paise, at: momentOf(m.day) }], next = { ...b, payments };
      const r = await restAsService<{ id: string }[]>(`ms_bills?id=eq.${b.id}&owner_id=eq.${o}&updated_at=eq.${enc(b.updated_at)}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ payments, ...withTotals(next, b.gst_on, m.setup.stateCode), updated_at: nowIso() }) });
      if (!r.ok) return { ids, left, ok: false }; if (!list(r).length) continue;   // changed meanwhile: read it again
      ids.push({ id: `bill:${b.id}:${payments.length - 1}`, paise }); left -= paise; break;
    }
  }
  return { ids, left, ok: true };
}
/** From a customer. `bills`: the open ones it is for. */
export async function moneyIn(m: Money, who: Who, bills: string[]): Promise<Done | Say> {
  const o = m.scope.ownerId; if (m.paise <= 0 || !isMoneyAcc(m.acc)) return { en: "Type the amount.", hi: "रकम लिखें।" };
  const on = await ontoBills(m, bills, m.paise, { mode: m.mode, ref: m.ref.slice(0, 40) }), ids = on.ids; let left = on.left; if (!on.ok) return ids.length ? settle(m, ids) : busy;
  if (left > 0 && who.phone) {
    const r = await takeMoney(m.scope, m.setup, m.access, { party_name: who.name, party_phone: who.phone, client_id: `${m.client}-rest`, store: "", notes: "", paise: left, meta: { mode: m.mode, ref: m.ref.slice(0, 40) }, bill_id: "", from: "" });
    if ("paper" in r) { await dated(o, r.paper.id, m); ids.push({ id: `paper:${r.paper.id}`, paise: left }); left = 0; }
  }
  if (left > 0) {
    const v = await saveVoucher(o, { kind: "receipt", day: m.day, lines: [{ acc: m.acc, p: left }, { acc: "customers", party: who.party, ...(who.name ? { name: who.name } : {}), p: -left }], who: who.name, about: "", ref: m.ref, client_id: `${m.client}-rest` }, { id: m.scope.userId, name: m.access.name, ca: false });
    if (!v) return ids.length ? settle(m, ids) : busy; ids.push({ id: `voucher:${v.id}`, paise: left });
  }
  return settle(m, ids);
}

/** Tax a customer kept back (TDS): it settles their bills like money, but it is a claim on the tax office. What no open bill takes goes on
 *  the customer's account. */
export async function keptBack(m: Money, who: Who, bills: string[], tds: number): Promise<Say | null> {
  const o = m.scope.ownerId, { left, ok } = await ontoBills(m, bills, tds, { mode: "other", ref: `TDS ${fyName(fyOf(m.day))}` }), late: Say = { en: "The TDS could not be written to the end. Look at the customer's bills and write what is missing alone.", hi: "TDS पूरा नहीं लिखा गया। ग्राहक के बिल देखें और जो बाक़ी है वह अलग से लिखें।" }; if (!ok) return late; if (left <= 0) return null;
  const v = await saveVoucher(o, { kind: "journal", day: m.day, lines: [{ acc: "tds_rec", p: left }, { acc: "customers", party: who.party, ...(who.name ? { name: who.name } : {}), p: -left }], who: who.name, about: "TDS", ref: "", client_id: `${m.client}-tds` }, { id: m.scope.userId, name: m.access.name, ca: false }); return v ? null : late;
}

/** To a supplier. `purchases`: the open ones it is for. */
export async function moneyOut(m: Money, who: Who, purchases: { id: string; left: number }[]): Promise<Done | Say> {
  const o = m.scope.ownerId, ids: Done["parts"] = []; let left = m.paise; if (left <= 0 || !isMoneyAcc(m.acc)) return { en: "Type the amount.", hi: "रकम लिखें।" };
  for (const p of purchases) {
    const paise = Math.min(left, p.left); if (paise <= 0) continue;
    const r = await payOut(m.scope, m.setup, m.access, { party_name: who.name, party_phone: who.phone, client_id: `${m.client}-${p.id}`, store: "", notes: "", paise, meta: { mode: m.mode, ref: m.ref.slice(0, 40) }, purchase_id: p.id, category: "other" });
    if ("error" in r) { if (ids.length) return settle(m, ids); return r.status === 403 ? { en: r.error, hi: "आपके login को सप्लायर को पैसा देने की इजाज़त नहीं है।" } : busy; }
    await dated(o, r.paper.id, m); ids.push({ id: `paper:${r.paper.id}`, paise }); left -= paise;
  }
  if (left > 0) {
    const v = await saveVoucher(o, { kind: "payment", day: m.day, lines: [{ acc: "suppliers", party: who.party, ...(who.name ? { name: who.name } : {}), p: left }, { acc: m.acc, p: -left }], who: who.name, about: "", ref: m.ref, client_id: `${m.client}-rest` }, { id: m.scope.userId, name: m.access.name, ca: false });
    if (!v) return ids.length ? settle(m, ids) : busy; ids.push({ id: `voucher:${v.id}`, paise: left });
  }
  return settle(m, ids);
}
