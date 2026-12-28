// Where one is in the CRM, kept in the address (owner, 27 Dec 2026, the redesign): /poster/crm?s=customers&lead=<id>. The part, the open
// customer and the tag all come from there, so the phone's own Back closes the customer and lands on the same list, and a link from a
// notification opens the right thing. No imports: checked by crm-place.test.mjs.

export type Section = "today" | "customers" | "calendar" | "reports" | "settings";
export const SECTIONS: Section[] = ["today", "customers", "calendar", "reports", "settings"];
/** The lists of the Today screen, in the order their buttons stand. */
export type TodayTab = "first" | "due" | "unread" | "fresh" | "callbacks" | "bookings" | "cold";
export const TODAY_TABS: TodayTab[] = ["first", "due", "unread", "fresh", "callbacks", "bookings", "cold"];

/** A tag in the address, as the Customers list accepts it, else "". */
export const urlTag = (t: string | null | undefined) => (t && /^[a-z0-9:_-]{1,30}$/i.test(t) ? t : "");
const urlLead = (t: string | null | undefined) => (t && /^[a-z0-9-]{1,60}$/i.test(t) ? t : null);

export type Place = { section: Section; lead: string | null; tag: string; tab: TodayTab | null };
export function crmPlace(sp: { get: (k: string) => string | null }): Place {
  const s = sp.get("s"), tag = urlTag(sp.get("tag")), t = sp.get("t");
  return {
    // A tag without a part ("Website orders" in All tools) means the Customers list, already filtered.
    section: SECTIONS.includes(s as Section) ? (s as Section) : tag ? "customers" : "today",
    lead: urlLead(sp.get("lead")), tag, tab: TODAY_TABS.includes(t as TodayTab) ? (t as TodayTab) : null,
  };
}

export function crmHref(section: Section, o: { lead?: string | null; tag?: string; tab?: TodayTab | null } = {}): string {
  const q = new URLSearchParams({ s: section });
  if (o.tag && section === "customers") q.set("tag", o.tag);
  if (o.tab && section === "today") q.set("t", o.tab);   // kept while a customer is open, or Today would start over behind them
  if (o.lead) q.set("lead", o.lead);
  return `/poster/crm?${q}`;
}

/** The customer of an order paid on the website, open on their Activity: the whole order stands there, while the chat shows only what was
 *  written on WhatsApp. Behind them the list of orders. */
export const orderHref = (lead: string | null) => `/poster/crm?tag=order${lead ? `&lead=${lead}&v=activity` : ""}`;
export const opensOn = (sp: { get: (k: string) => string | null }) => (sp.get("v") === "activity" ? "activity" as const : "chat" as const);

/** The list Today opens on: the one tapped, else the first with somebody in it — people to call before chats to read. */
export function openTab(n: Record<TodayTab, number>, chosen: TodayTab | null): TodayTab {
  if (chosen) return chosen;
  return (["first", "due", "callbacks", "bookings", "fresh", "unread", "cold"] as TodayTab[]).find((k) => n[k] > 0) ?? "first";
}

/** Whole days since `iso` (0 = less than a day, or still to come). */
export const daysLate = (iso: string, now: number) => { const ms = now - Date.parse(iso); return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 864e5) : 0; };
