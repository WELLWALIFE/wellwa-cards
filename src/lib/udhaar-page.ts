// The one Udhaar page (/poster/mobile/ledger; owner, 31 Dec 2026: "who owes" stood in five places). Its parts on top: who to ask
// today (what the Collect page was), everyone who owes (the khaata list), and the door to the bills one by one. Pure: the page and
// the old addresses that now lead here use it.

export const UDHAAR = "/poster/mobile/ledger";
export type UdhaarTab = "all" | "today";
export const UDHAAR_TABS: { key: UdhaarTab; en: string; hi: string }[] = [
  { key: "today", en: "Ask today", hi: "आज किससे लेना है" },
  { key: "all", en: "Everyone who owes", hi: "सबका उधार" },
];
/** `?tab=` of the page; a customer's number in the address always opens the list side, where the account shows. */
export const udhaarTab = (tab: unknown, phone?: unknown): UdhaarTab => (tab === "today" && !ten(phone) ? "today" : "all");

const ten = (v: unknown) => { const d = String(typeof v === "string" || typeof v === "number" ? v : "").replace(/\D/g, "").slice(-10); return d.length === 10 ? d : ""; };
const shop = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : "");

/** Where an old address (Collect today, a khaata link) lands: the shop (`as`) and the customer's number are kept, nothing else. */
export function udhaarHref(sp: Record<string, string | string[] | undefined> = {}, tab: UdhaarTab = "all"): string {
  const q: string[] = [], phone = ten(sp.phone), as = shop(sp.as);
  if (tab === "today" && !phone) q.push("tab=today");
  if (phone) q.push(`phone=${phone}`);
  if (as) q.push(`as=${as}`);
  return q.length ? `${UDHAAR}?${q.join("&")}` : UDHAAR;
}

export type DueBill = { id: string; code?: string | null; customer_phone?: string | null; customer_name?: string | null; balance_paise: number };
export type Owes = { phone: string; name: string; paise: number; bills: number };
export type NoPhone = { id: string; name: string; code: string; paise: number };
/** The unpaid bills as two lists: customers with a mobile number (one line each, the largest first) and udhaar written with only
 *  a name (each bill by itself, by name: there is no account to open for it). */
export function oweLists(bills: DueBill[]): { owe: Owes[]; noPhone: NoPhone[]; total: number } {
  const by = new Map<string, Owes>(), noPhone: NoPhone[] = [];
  let total = 0;
  for (const b of bills) {
    if (!(b.balance_paise > 0)) continue;
    total += b.balance_paise;
    const ph = ten(b.customer_phone);
    if (!ph) { noPhone.push({ id: b.id, name: b.customer_name || "", code: b.code || "", paise: b.balance_paise }); continue; }
    const x = by.get(ph) ?? { phone: ph, name: "", paise: 0, bills: 0 };
    x.paise += b.balance_paise; x.bills += 1; if (!x.name && b.customer_name) x.name = b.customer_name;
    by.set(ph, x);
  }
  return { owe: [...by.values()].sort((a, b) => b.paise - a.paise), noPhone: noPhone.sort((a, b) => a.name.localeCompare(b.name)), total };
}
/** The search box over the list: a name, or digits of the number. */
export function oweFind(owe: Owes[], q: string): Owes[] {
  const t = q.trim().toLowerCase(), digits = q.replace(/\D/g, "");
  return t ? owe.filter((x) => x.name.toLowerCase().includes(t) || (!!digits && x.phone.includes(digits))) : owe;
}
