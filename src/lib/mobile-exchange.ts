import "server-only";
// The old phone a customer gave in exchange, when its bill is cancelled (app/api/mobile/bills/[id]/route.ts). The bill had put one unit into
// stock and written a purchase for the record (app/api/mobile/bills/route.ts). With the bill gone the customer takes the phone back, so both
// are undone before the bill is marked cancelled: the unit leaves the list (its IMEI is free for the bill made again) and the purchase is
// marked cancelled (the purchases page, the GST page and the books read no cancelled purchase).
// Left as it is: a phone that is with somebody else by now (the cancel is refused, "Return items" pays its value back), and a purchase on
// which a debit note or a payment voucher stands (the books count those, docs/ca-books.md).
// Every step that fails puts back what the steps before it did; a half that still stays is finished by the next tap on Cancel.
import { restAsService } from "@/lib/poster-server";
import { UNIT_COLS, type BillRow, type UnitRow } from "@/lib/mobile";

type Say = { en: string; hi: string };
type Bought = { id: string; notes: string };
export type OldPhone =
  | { k: "none" }                                              // no exchange on this bill, or nothing of it to undo
  | { k: "busy" }                                              // could not be read or written just now
  | { k: "stop"; say: Say }                                    // the phone is no longer in stock
  | { k: "taken"; units: UnitRow[]; bought: Bought[]; say: Say };

const rows = <T,>(r: { ok: boolean; data: T[] | null } | null): T[] | null => (r && r.ok && Array.isArray(r.data) ? r.data : null);
const BACK = { Prefer: "return=representation" }, enc = encodeURIComponent;
/** The words the bill wrote on the purchase; lib/books.ts and lib/gst-server.ts know it by the same ones. */
const OLD_PHONE = /^Old phone taken in exchange/;
const ask = <T,>(q: string, init?: RequestInit) => restAsService<T[]>(q, init).catch(() => null);

/** Puts back what takeOldPhone took out, when the bill could not be cancelled after all. */
export async function putOldPhoneBack(o: string, x: { units: UnitRow[]; bought: Bought[] }): Promise<void> {
  for (const p of x.bought) await ask(`ms_purchases?id=eq.${p.id}&owner_id=eq.${o}&status=eq.cancelled`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "received", notes: p.notes }) });
  if (x.units.length) { const r = await ask("ms_units", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(x.units) }); if (!r?.ok) console.error("[mobile] exchange unit not put back", x.units.map((u) => u.imei1).join(","), r?.status); }
}

/** Before a sale bill is cancelled: takes the old phone of its exchange out of stock and cancels its purchase. */
export async function takeOldPhone(o: string, bill: Pick<BillRow, "kind" | "code" | "payments">, by: string): Promise<OldPhone> {
  if (bill.kind !== "sale" || !(bill.payments ?? []).some((p) => /^Exchange /.test(p.ref ?? ""))) return { k: "none" };
  const all = rows(await ask<Bought>(`ms_purchases?owner_id=eq.${o}&bill_no=eq.${enc(bill.code)}&status=eq.received&select=id,notes&limit=20`));
  if (!all) return { k: "busy" };
  const bought = all.filter((p) => OLD_PHONE.test(p.notes ?? "")), ids = bought.map((p) => p.id).join(",");
  if (!bought.length) return { k: "none" };
  const [papers, units] = await Promise.all([
    ask<{ id: string }>(`ms_papers?owner_id=eq.${o}&purchase_id=in.(${ids})&kind=in.(debit,voucher)&status=neq.cancelled&select=id&limit=1`).then(rows),
    ask<UnitRow>(`ms_units?owner_id=eq.${o}&purchase_id=in.(${ids})&select=${UNIT_COLS}&limit=50`).then(rows),
  ]);
  if (!papers || !units) return { k: "busy" };
  if (papers.length) return { k: "none" };
  const what = units.map((u) => u.imei1).filter((x) => x && !x.startsWith("USED")).join(", ");
  const gone: OldPhone = { k: "stop", say: {
    en: `The old phone taken in exchange on this bill${what ? ` (IMEI ${what})` : ""} is no longer in your stock, so the bill cannot be cancelled. Use “Return items” instead: the customer gets its value back in money.`,
    hi: `इस बिल पर exchange में लिया पुराना फ़ोन${what ? ` (IMEI ${what})` : ""} अब आपके stock में नहीं है, इसलिए बिल रद्द नहीं हो सकता। इसकी जगह “सामान वापसी” करें: ग्राहक को उसकी क़ीमत पैसे में वापस मिलेगी।` } };
  if (units.some((u) => u.status !== "in_stock")) return gone;
  let taken: UnitRow[] = [];
  if (units.length) {
    const d = await ask<UnitRow>(`ms_units?owner_id=eq.${o}&id=in.(${units.map((u) => u.id).join(",")})&status=eq.in_stock&select=${UNIT_COLS}`, { method: "DELETE", headers: BACK });
    taken = rows(d) ?? [];
    // Sold at this very moment at another counter, or the answer got lost: nothing is half done.
    if (taken.length !== units.length) { await putOldPhoneBack(o, { units: taken, bought: [] }); return d?.ok ? gone : { k: "busy" }; }
  }
  const done: Bought[] = [];
  for (const p of bought) {
    const r = rows(await ask<{ id: string }>(`ms_purchases?id=eq.${p.id}&owner_id=eq.${o}&status=eq.received&select=id`, { method: "PATCH", headers: BACK, body: JSON.stringify({ status: "cancelled", notes: `${p.notes} · Bill cancelled, the old phone went back to the customer (${by})`.slice(0, 2000) }) }));
    if (!r?.length) { await putOldPhoneBack(o, { units: taken, bought: done }); return { k: "busy" }; }
    done.push(p);
  }
  return { k: "taken", units: taken, bought: done, say: taken.length
    ? { en: `Cancelled. The old phone taken in exchange${what ? ` (IMEI ${what})` : ""} is out of your stock again: give it back to the customer.`, hi: `रद्द हो गया। Exchange में लिया पुराना फ़ोन${what ? ` (IMEI ${what})` : ""} आपके stock से हट गया है: उसे ग्राहक को लौटा दें।` }
    : { en: "Cancelled. The purchase of the old phone taken in exchange is cancelled with it.", hi: "रद्द हो गया। Exchange में लिए पुराने फ़ोन की खरीद भी इसके साथ रद्द हो गई।" } };
}
