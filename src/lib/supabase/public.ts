// Server-side anon client for PUBLIC data (published cards). No cookies/session.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cleanRules } from "@/lib/cart-rules";
import { cache } from "react";
import { withoutGoneFiles } from "@/lib/gone-files";
import { lastGood, patience, type Good } from "@/lib/last-good";
import type { Card } from "@/lib/types";

export function getPublicSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

/** A link that was typed or guessed from the name ("/c/national-academy-school") when the card's real link is longer or slightly different
 *  ("national-academy-sr-sec-school-b"): the ONE live card whose link contains every word of it, in the same order. Two or more matches
 *  (or none) = null, so a guess never lands on the wrong business. */
export const findCardByLooseLink = cache(async (username: string): Promise<string | null> => {
  const tokens = username.toLowerCase().split("-").filter(Boolean);
  if (tokens.length < 2 || username.length < 6 || !/^[a-z0-9-]+$/.test(username)) return null;
  const sb = visitorClient();
  if (!sb) return null;
  try {
    const { data } = await sb.from("cards").select("username, active").ilike("username", `${tokens[0]}%`).limit(60);
    const hit = (data ?? []).filter((r: { username: string; active: boolean | null }) => {
      if (r.active === false || r.username === username) return false;
      const parts = r.username.toLowerCase().split("-");
      let at = 0;
      return tokens.every((t) => { const i = parts.indexOf(t, at); if (i < 0) return false; at = i + 1; return true; });
    });
    return hit.length === 1 ? (hit[0] as { username: string }).username : null;
  } catch { return null; }
});

/** For a page somebody waits for: no answer within `limit` counts as none, and a quick failure is asked once more. (supabase-js by itself
 *  goes on asking for seven seconds, and for ever when nothing comes back at all.) */
const visitorFetch = (limit: () => number): typeof fetch => async (to, init) => {
  const from = Date.now();
  for (let turn = 1; ; turn += 1) {
    const r = await fetch(to, { ...init, signal: AbortSignal.timeout(limit()) }).catch(() => null);
    if (r && r.status < 500) return r;
    void r?.body?.cancel().catch(() => undefined);
    if (turn === 2 || Date.now() - from > 1500) return new Response(JSON.stringify({ message: "no answer" }), { status: 504, headers: { "content-type": "application/json" } });
    await new Promise((done) => setTimeout(done, 300));
  }
};
const FULL = 6000;
/** The database for such a page. The small look-ups below fail open, and soon while the database is known to be silent. */
function visitorClient(limit: () => number = () => patience(FULL)): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false }, global: { fetch: visitorFetch(limit) } });
}

type Row = { id: string; views: number; paused: boolean; /** kept copies from before 28 Dec 2026 have none */ pay?: boolean; /** cards.cart_rules (migration 0155), as stored */ rules?: unknown; card: Card };
/** The published card as the database has it; while the database gives no answer, as it was last read (lib/last-good.ts). */
const cardRow = cache(async (username: string): Promise<Good<Row>> => {
  const sb = visitorClient(() => FULL);   // always its full time: when no copy is kept yet, only the answer will do
  if (!sb) return { value: null, from: "live" };
  return lastGood<Row>(`card:${username}`, async () => {
    const { data, error } = await sb
      .from("cards")
      // "*": site_paused (migration 0085) is read when it exists, and a database without it still answers.
      .select("*")
      .eq("username", username)
      .maybeSingle();
    if (error) return { ok: false, value: null };
    const card = data?.data as Card | null | undefined;
    if (!data || data.active === false || !card || !card.username) return { ok: true, value: null };
    return { ok: true, value: { id: data.id, views: data.views ?? 0, paused: (data as { site_paused?: boolean }).site_paused === true, pay: (data as { cart_pay?: boolean }).cart_pay === true, rules: (data as { cart_rules?: unknown }).cart_rules ?? null, card } };
  }, { same: (r) => [r.id, r.paused, r.pay === true, r.rules ?? null, r.card] });
});

/** Cloud-published card by username; null if none. Deduped per request. */
export const fetchCloudCard = cache(async (username: string): Promise<Card | null> => {
  const row = (await cardRow(username)).value;
  if (!row) return null;
  // The row id is the card's real identity (the editor loads by it); the id
  // inside the JSON can be a stale pre-publish draft id.
  // Super Admin paused the website (lib/site-ready.ts sitePaused): publicCard shows the card instead.
  const paused = row.paused && !!row.card.site;
  // Online payment in the cart (migration 0146): the column alone says it is on, never a word inside the card's own JSON.
  const site0 = row.card.site, pay = row.pay === true && !!site0, rules = site0 ? cleanRules(row.rules) : null, own = !!site0 && (pay || site0.cartPay !== undefined || !!rules);
  // A photo or file that is no longer in the storage is not shown and not offered by the chat (lib/gone-files.ts).
  return withoutGoneFiles({ ...row.card, id: row.id, views: row.views, ...(paused || own ? { site: { ...site0!, ...(paused ? { paused: true } : {}), ...(own ? { cartPay: pay, ...(rules ? { cartRules: rules } : {}) } : {}) } } : {}) });
});

/** Nobody knows whether this card exists: the database gave no answer and no earlier one is kept. Never to be told as "there is no such card". */
export const cardUnknown = cache(async (username: string): Promise<boolean> => (await cardRow(username)).from === "unknown");

/** Fire the public view counter; never throws. */
export async function countCardView(username: string) {
  const sb = getPublicSupabase();
  if (!sb) return;
  try { await sb.rpc("increment_card_views", { p_username: username }); } catch { /* ignore */ }
}

/**
 * Has this card's owner let their plan lapse?
 *
 * The card page is anonymous and can't read profiles, so the answer comes from
 * a definer function that returns nothing but this flag.
 */
export const fetchCardExpired = cache(async (username: string): Promise<boolean> => {
  const sb = visitorClient();
  if (!sb) return false;
  try {
    const { data } = await sb.rpc("card_owner_state", { p_username: username });
    const row = Array.isArray(data) ? data[0] : data;
    return Boolean(row?.expired);
  } catch {
    // Never hide a card because a lookup failed — show it in full.
    return false;
  }
});

/**
 * Is this card paused? Its V-Card year (free first year, then ₹1,499 a year) ended more than 7 days ago, nothing
 * renewed it and no paid plan covers it — the link then shows "Card renew karein" instead of the card.
 * Fails open like the lookup above: an error (or a database before migration 0057) shows the card.
 */
export const fetchCardPaused = cache(async (username: string): Promise<boolean> => {
  const sb = visitorClient();
  if (!sb) return false;
  try {
    const { data, error } = await sb.rpc("card_paused", { p_username: username });
    return !error && data === true;
  } catch {
    return false;
  }
});

/** Ad tracking ids for a card (own + white-label partner's). Empty when unset. */
export const fetchCardTracking = cache(async (username: string) => {
  const sb = visitorClient();
  if (!sb) return null;
  try {
    const { data } = await sb.rpc("card_tracking", { p_username: username });
    const r = Array.isArray(data) ? data[0] : data;
    if (!r) return null;
    return {
      fbPixelId: r.fb_pixel_id, ga4Id: r.ga4_id,
      googleAdsId: r.google_ads_id, adsLabel: r.ads_label,
      brandFbPixelId: r.brand_fb_pixel_id, brandGa4Id: r.brand_ga4_id,
      brandGoogleAdsId: r.brand_google_ads_id, brandAdsLabel: r.brand_ads_label,
    };
  } catch {
    return null;
  }
});

/** The owner's own domain for a card (verified), bare domain preferred over www; null when none. */
export const fetchCardDomain = cache(async (username: string): Promise<string | null> => {
  const sb = visitorClient(() => FULL);
  if (!sb) return null;
  return (await lastGood<string>(`domain:${username}`, async () => {
    const { data, error } = await sb.from("card_domains").select("domain").eq("username", username).eq("verified", true);
    if (error) return { ok: false, value: null };
    const list = ((data ?? []) as { domain: string }[]).map((r) => r.domain).sort((a, b) => Number(a.startsWith("www.")) - Number(b.startsWith("www.")) || a.length - b.length);
    return { ok: true, value: list[0] ?? null };
  })).value;
});

/** The card owner's account username — the "Get your own Shubhora" button carries it as the introducer. Null when
 *  the owner has not chosen one yet (accounts from before usernames) or the lookup fails; never throws. */
export const fetchCardOwnerUsername = cache(async (username: string): Promise<string | null> => {
  const sb = visitorClient();
  if (!sb) return null;
  try {
    const { data } = await sb.rpc("card_owner_username", { p_card: username });
    const row = Array.isArray(data) ? (data[0] as { username?: string } | undefined) : (data as { username?: string } | null);
    return row?.username ?? null;
  } catch { return null; }
});
