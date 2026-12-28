import "server-only";
// Paying a supplier, money from a customer, and a cheque that the bank passed: what the pages "To pay, to get" and "Bank" both do
// (docs/ca-books.md). The money goes on the bill asked for first, then on the oldest ones (lib/books-money.ts).
import { restAsService } from "@/lib/poster-server";
import type { Scope } from "@/lib/crm-server";
import type { Books, Facts } from "@/lib/books";
import type { Say } from "@/lib/books-accounts";
import { isSmall, msmeDays, type MsmeMark } from "@/lib/books-disallow";
import { keptBack, moneyIn, moneyOut, partly, type Done, type Money, type Who } from "@/lib/books-money";
import { list, loadBooks, nowIso, saveSpend, type Head, type Loaded } from "@/lib/books-server";
import { isSay } from "@/lib/books-setup";
import { supplierDues } from "@/lib/books-view";
import { isUuid } from "@/lib/jewellery-server";
import type { MsSetup } from "@/lib/mobile";
import type { MsAccess } from "@/lib/mobile-types";

export type Desk = { scope: Scope; setup: MsSetup; access: MsAccess; o: string; today: string; head: Head };
export type Pay = Pick<Money, "day" | "acc" | "mode" | "paise" | "ref" | "client"> & { /** the bill or purchase it is for */ first?: string | null; /** what the customer kept back as TDS, on top of the money */ tds?: number };

/** A customer's bills with something still to come, the oldest first. */
export const openBills = (x: Loaded, party: string) => x.facts.bills.filter((r) => r.kind === "sale" && r.status === "open" && r.balance_paise > 0 && x.b.keyOf.c({ name: r.customer_name, phone: r.customer_phone, gstin: r.customer_gstin }) === party).map((r) => ({ id: r.id, no: r.code, day: r.created_at, left: r.balance_paise }));
export const keysOf = (b: Books) => (p: Facts["purchases"][number]) => b.keyOf.s({ name: p.supplier_name, phone: p.supplier_phone, gstin: p.supplier_gstin });
/** In how many days a bill of theirs has to be paid: as agreed; a micro or small enterprise by the law, which gives 15 days without an agreement and at most 45 with one. */
export const daysOf = (marks: Map<string, MsmeMark>) => Object.fromEntries([...marks].map(([k, m]) => [k, isSmall(m) ? msmeDays(m) : m.days]).filter(([, n]) => n));

/** Several payments in one go read the books once. `open`: what a supplier's purchases still need, less with every payment; a customer's
 *  bill is read again before each write anyway. */
export type Once = { all: Loaded; open: Map<string, { id: string; left: number }[]> };
export async function giveTo(d: Desk, who: Who, x: Pay, once?: Once): Promise<Done | Say | null> {
  const all = once?.all ?? (await loadBooks(d.o, d.setup, d.today, d.head)); if (!all || all === "off") return null;
  const p = all.b.parties.s.get(who.party), open = once?.open.get(who.party) ?? (supplierDues(all.b, all.facts.purchases, keysOf(all.b), {}).find((r) => r.party === who.party)?.open ?? []).map(({ id, left }) => ({ id, left })); once?.open.set(who.party, open);
  return moneyOut({ scope: d.scope, setup: d.setup, access: d.access, day: x.day, acc: x.acc, mode: x.mode, paise: x.paise, ref: x.ref, client: x.client }, { ...who, name: who.name || p?.name || "", phone: who.phone || p?.phone || "" }, [...open.filter((r) => r.id === x.first), ...open.filter((r) => r.id !== x.first)]);
}
export async function takeFrom(d: Desk, who: Who, x: Pay, once?: Once): Promise<Done | Say | null> {
  const all = once?.all ?? (await loadBooks(d.o, d.setup, d.today, d.head)); if (!all || all === "off") return null;
  const p = all.b.parties.c.get(who.party), open = openBills(all, who.party).map((r) => r.id), ids = x.first ? [x.first, ...open.filter((i) => i !== x.first)] : open, m: Money = { scope: d.scope, setup: d.setup, access: d.access, day: x.day, acc: x.acc, mode: x.mode, paise: x.paise, ref: x.ref, client: x.client }, one = { ...who, name: who.name || p?.name || "", phone: who.phone || p?.phone || "" };
  const had = (key: string): Done["parts"] => all.facts.bills.flatMap((r) => (r.payments ?? []).flatMap((q, n) => (q.key === key ? [{ id: `bill:${r.id}:${n}`, paise: q.paise }] : [])));
  const got = x.paise > 0 || !x.tds ? await moneyIn(m, one, ids, had(x.client)) : { ids: [], parts: [] }; if (isSay(got) || !x.tds) return got; return (await keptBack(m, one, ids, x.tds, had(`${x.client}-tds`))) ?? got;
}

/* ---------------- cheques with a date ---------------- */

export type Cheque = { id: string; side: "in" | "out"; party: string; name: string; phone: string; acc: string; paise: number; no: string; bank: string; day: string; account: string | null; bill_id: string | null; purchase_id: string | null; state: "waiting" | "clearing" | "cleared" | "bounced" | "cancelled"; done_day: string | null; note: string };
export const C_COLS = "id,side,party,name,phone,acc,paise,no,bank,day,account,bill_id,purchase_id,state,done_day,note";
export const chequeById = async (o: string, id: unknown): Promise<Cheque | undefined> => (isUuid(id) ? list(await restAsService<Cheque[]>(`ms_book_cheques?id=eq.${id}&owner_id=eq.${o}&select=${C_COLS}&limit=1`))[0] : undefined);
/** Changes it only while it stands in one of the states `from`: two taps cannot both win. */
export const setCheque = async (o: string, id: string, from: string, patch: Partial<Cheque>): Promise<boolean> => list(await restAsService<{ id: string }[]>(`ms_book_cheques?id=eq.${id}&owner_id=eq.${o}&state=in.(${from})&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: nowIso() }) })).length > 0;
/** The bank passed it: now it is money, on its bill, its purchase or its expense. */
export async function clearCheque(d: Desk, q: Cheque, day: string, acc: string, once?: Once): Promise<Done | Say | null> {
  // Taken in hand first, so that two taps do not write the money twice.
  if (!(await setCheque(d.o, q.id, "waiting,bounced", { state: "clearing" }))) return { en: "This cheque is being written already.", hi: "यह cheque अभी लिखा जा रहा है।" };
  const who: Who = { party: q.party, name: q.name, phone: q.phone }, ref = ["Cheque", q.no].filter(Boolean).join(" "), m: Pay = { day, acc, mode: "cheque", paise: q.paise, ref, client: `chq-${q.id}-${day}` }; let r: Done | Say | null;
  if (q.acc) { const id = await saveSpend(d.o, { day, acc: q.acc, from: acc, paise: q.paise, note: [q.name, ref].filter(Boolean).join(" · "), store: "" }, { id: d.scope.userId, name: d.access.name, ca: false }, m.client); r = id ? { ids: [`expense:${id}`], parts: [{ id: `expense:${id}`, paise: q.paise }] } : null; }
  else r = q.side === "in" ? await takeFrom(d, who, { ...m, first: q.bill_id }, once) : await giveTo(d, who, { ...m, first: q.purchase_id }, once);
  const half = r && !isSay(r) ? partly(r, q.paise) : null; if (half) r = half;
  await setCheque(d.o, q.id, "clearing", r && !isSay(r) ? { state: "cleared", done_day: day } : { state: "waiting" }); return r;
}
