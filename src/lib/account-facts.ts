import "server-only";
// The account's own facts, read and kept in one place (the choice is account-facts-calc.ts).
import { restAsService } from "@/lib/poster-server";
import { SUPA_URL, serviceHeaders } from "@/lib/service";
import { loadSavedFacts, patchBusinessMeta, saveFacts } from "@/lib/card-inputs";
import { factsOf, followers, mainCard, plainGstin, plainUpi, type AccountFacts, type FactRows, type Look } from "@/lib/account-facts-calc";

type Known = { all: AccountFacts; pub: AccountFacts; card: Record<string, unknown>; business: Record<string, unknown> };
const memo = new Map<string, { v: Known; until: number }>();
const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const forget = (ownerId: string) => memo.delete(ownerId);

async function businessMeta(ownerId: string): Promise<{ business: Record<string, unknown>; email: string }> {
  const u = await fetch(`${SUPA_URL}/auth/v1/admin/users/${ownerId}`, { headers: serviceHeaders(), cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { user_metadata?: { business?: Record<string, unknown>; contact_email?: string } } | null;
  return { business: u?.user_metadata?.business ?? {}, email: u?.user_metadata?.contact_email ?? "" };
}
/** Everything the account knows about its business. Never throws: what could not be read is empty. Kept for a minute. */
export async function accountFacts(ownerId: string): Promise<Known> {
  const hit = memo.get(ownerId);
  if (hit && hit.until > Date.now()) return hit.v;
  const [cards, profile, meta] = await Promise.all([
    restAsService<FactRows["cards"]>(`cards?owner_id=eq.${ownerId}&order=created_at&limit=10&select=id,data`).then(list).catch(() => []),
    restAsService<NonNullable<FactRows["profile"]>[]>(`poster_profiles?user_id=eq.${ownerId}&order=is_default.desc,created_at&limit=1&select=phone,card_facts`).then((r) => list(r)[0] ?? null).catch(() => null),
    businessMeta(ownerId),
  ]);
  const rows: FactRows = { cards, profile, business: meta.business, contactEmail: meta.email };
  const v: Known = { ...factsOf(rows), card: mainCard(rows)?.data ?? {}, business: meta.business };
  if (memo.size > 500) memo.clear();
  memo.set(ownerId, { v, until: Date.now() + 60_000 });
  return v;
}

/** Typed first in the bill book: kept with the account when it has none yet, so the next form does not ask again. It puts nothing on
 *  the website, and never replaces what is there. Best effort. */
export async function keepInAccount(ownerId: string, got: { upi?: string; address?: string; gstin?: string }): Promise<void> {
  try {
    const { business } = await accountFacts(ownerId);
    const has = (k: string) => typeof business[k] === "string" && !!(business[k] as string).trim();
    const patch: Record<string, string> = {};
    const address = (got.address ?? "").trim().slice(0, 200), gstin = plainGstin(got.gstin), upi = plainUpi(got.upi);
    if (address && !has("address")) patch.address = address;
    if (gstin && !has("gstin")) patch.gstin = gstin;
    if (Object.keys(patch).length) await patchBusinessMeta(ownerId, patch);
    if (upi) {
      const s = await loadSavedFacts(ownerId);
      if (s.profileId && !s.facts.upi) await saveFacts(ownerId, s.profileId, { ...s.facts, upi });
    }
    forget(ownerId);
  } catch { /* the bill settings are saved; the other forms ask as they did */ }
}

/** After the default profile was saved: the business details take the new name, city and kind of work where they had the old ones. */
export async function followInBusiness(ownerId: string, was: Look, now: Look): Promise<void> {
  try {
    if (!was.is_default) return;
    forget(ownerId);
    const { business: b } = await accountFacts(ownerId);
    const f = followers(was, now, { name: b.name, city: b.city, category: b.category, logo: "" });
    const patch: Record<string, string> = {};
    if (f.name) patch.name = f.name;
    if (f.city) patch.city = f.city;
    // The trade in the owner's own words says more than the list's: with one written, the list entry stays with it.
    if (f.category && !String(b.trade ?? "").trim()) patch.category = f.category;
    if (Object.keys(patch).length) await patchBusinessMeta(ownerId, patch);
    forget(ownerId);
  } catch { /* the profile is saved */ }
}
