// What the account already knows about the business, so that it is typed once (owner, 27 Dec 2026: "ek jagah dalte hi jahan zaroorat ho
// auto add ho jaaye, baar baar feed na karni pade"). The facts live in three places: the card (its links and blocks), the business
// details (user_metadata.business) and the default poster profile (its row and card_facts). This file only decides which one is used;
// reading and writing is account-facts.ts. Pure; tested in account-facts.test.mjs.
//   all = everything known: fills the EMPTY boxes of a settings form, which the owner sees and saves.
//   pub = only what already stands on the public card: may be printed on a bill without asking (a home address or a private number never is).

export type AccountFacts = { phone: string; address: string; gstin: string; upi: string; email: string };
type Link = { type?: string; value?: string };
type CardData = { links?: Link[]; pages?: { hidden?: boolean; blocks?: { kind?: string; address?: string }[] }[]; gstin?: string; company?: string } & Record<string, unknown>;
export type FactRows = {
  cards: { id: string; data: CardData | null }[];
  /** user_metadata.business */
  business?: Record<string, unknown> | null;
  contactEmail?: string;
  profile?: { phone?: string | null; card_facts?: unknown } | null;
};

const str = (x: unknown, n: number) => (typeof x === "string" ? x.trim().slice(0, n) : "");
/** An Indian mobile as ten digits; any other number as it was typed; "" for something that is no number. */
export const plainPhone = (v: unknown): string => {
  const s = str(v, 30), d = s.replace(/\D/g, "");
  const ten = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
  return /^[6-9]\d{9}$/.test(ten) ? ten : d.length >= 6 ? s : "";
};
export const plainUpi = (v: unknown): string => {
  const s = str(v, 330), pa = /[?&]pa=([^&]+)/i.exec(s);
  let id = s;
  if (pa) { try { id = decodeURIComponent(pa[1]); } catch { id = ""; } }
  return /^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,30}$/.test(id) ? id : "";
};
export const plainGstin = (v: unknown): string => { const s = str(v, 20).toUpperCase().replace(/\s/g, ""); return /^\d{2}[0-9A-Z]{13}$/.test(s) ? s : ""; };

/** The card that stands for the business: the one the owner chose as the main one, else the oldest (rows come oldest first). */
export const mainCard = (r: FactRows): FactRows["cards"][number] | null => {
  const want = str((r.profile?.card_facts as { primaryCardId?: unknown } | null | undefined)?.primaryCardId, 60);
  return r.cards.find((c) => c.id === want) ?? r.cards[0] ?? null;
};
export function factsOf(r: FactRows): { all: AccountFacts; pub: AccountFacts } {
  const d = mainCard(r)?.data ?? {}, biz = r.business ?? {}, facts = (r.profile?.card_facts ?? {}) as { upi?: unknown };
  const link = (t: string) => (Array.isArray(d.links) ? d.links.find((l) => l?.type === t && str(l.value, 330))?.value : "");
  const block = (Array.isArray(d.pages) ? d.pages : []).filter((p) => !p?.hidden).flatMap((p) => p?.blocks ?? []).find((b) => b?.kind === "location" && str(b.address, 300));
  const pub: AccountFacts = { phone: plainPhone(link("phone")) || plainPhone(link("whatsapp")), address: str(block?.address, 300), gstin: plainGstin(d.gstin), upi: plainUpi(link("upi")), email: /@/.test(str(link("email"), 120)) ? str(link("email"), 120).replace(/^mailto:/i, "") : "" };
  return { pub, all: {
    phone: pub.phone || plainPhone(r.profile?.phone), address: pub.address || str(biz.address, 300), gstin: plainGstin(biz.gstin) || pub.gstin,
    upi: pub.upi || plainUpi(facts.upi), email: pub.email || str(r.contactEmail, 120),
  } };
}

/* ---------------- the name, city, kind of work and logo changed on "Logo and brand" or "Name and photo" ---------------- */

export type Look = { name?: string | null; city?: string | null; category?: string | null; logo_url?: string | null; persona?: string | null; is_default?: boolean };
const same = (a: unknown, b: unknown) => str(a, 500).toLowerCase() === str(b, 500).toLowerCase();
/** Which of a place's own values follow the change: only what changed now, and only where the place had the OLD value or none. A name
 *  that the owner had written differently there on purpose stays. Only the default profile speaks for the business. */
export function followers(was: Look, now: Look, has: { name?: unknown; city?: unknown; category?: unknown; logo?: unknown }): { name?: string; city?: string; category?: string; logo?: string } {
  if (!was.is_default) return {};
  const out: { name?: string; city?: string; category?: string; logo?: string } = {};
  const move = (key: "name" | "city" | "category" | "logo", a: unknown, b: unknown) => {
    if (b === undefined || same(a, b) || !str(b, 500)) return;
    if (!str(has[key], 500) || same(has[key], a)) out[key] = str(b, 500);
  };
  // A person's profile carries the person's name, not the business's.
  if ((now.persona ?? was.persona) === "business") move("name", was.name, now.name);
  move("city", was.city, now.city); move("category", was.category, now.category); move("logo", was.logo_url, now.logo_url);
  return out;
}
