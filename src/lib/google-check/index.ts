import "server-only";
// Google Health Check (owner, 4 Nov 2026): "Apni dukaan ka Google score dekho". Public data only. One report costs real money
// (Places + DataForSEO), so a finished report is kept 7 days in google_checks and served again for free.
import { getAdminSupabase } from "@/lib/supabase/admin";
import { findPlaces, localList, placeDetails, placesConfigured, type Candidate, type Place } from "./places";
import { keywordsFor, mapsRanks, rankConfigured, type RankRow } from "./rank";
import { NO_SITE, siteCheck, type SiteCheck } from "./pagespeed";
import { scoreOf, type Breakdown, type Fix } from "./score";

export { findPlaces, placesConfigured };
export const CACHE_DAYS = 7;

export type Report = {
  place: Place; city: string; ranks: RankRow[]; rankChecked: boolean; site: SiteCheck; rivals: Candidate[];
  score: number; breakdown: Breakdown[]; fixes: Fix[]; at: string;
  /** The report as redrawn on 25 Nov 2026 (owner: "competitor kis tarah present kar rahe hain, aur hum tukka maar rahe hain"). */
  v?: 2;
  /** Where the place comes among the same-trade businesses Google lists around it: `rank` (null = not in the first `total`), and the
   *  ones ahead of it in Google's order. Absent for a place Google files under no trade. An estimate from one search. */
  local?: { rank: number | null; total: number; ahead: Candidate[] };
  /** The parts of the Google profile we can see from outside, each filled in or not. */
  profile?: { label: string; ok: boolean }[];
  /** What the local list was searched by: Google's own category, or — when Google files the place under no trade — what the visitor
   *  said they sell ("water purifier"). */
  trade?: string;
  /** The website's speed has not been read yet: the page asks for it right after showing the report. */
  sitePending?: boolean;
  /** Everything found, not only the first three. */
  issues?: Fix[];
};
/** Who ran the check (owner, 6 Dec 2026: "how many checks did this boy run today"): the name typed at step 3, and `tester` when they
 *  ran it for a customer (Shubhora team, a sales executive). Kept on the row only (with the number in `phone`); never served. */
export type Checker = { name: string; tester: boolean };

const GENERIC = /^(business|point of interest|establishment|premise|corporate office|company|)$/i;

export function cityOf(address: string): string {
  // "12, MG Road, Jaipur, Rajasthan 302001, India" → "Jaipur"
  const parts = address.split(",").map((s) => s.trim()).filter(Boolean);
  const idx = parts.findIndex((p) => /\b\d{6}\b/.test(p));
  // The PIN shares its part with the state ("Rajasthan 302001"): the city is the part before it. A PIN on its own ("…, Jaipur, Rajasthan,
  // 302001"): two before. (The old rule always took two before and gave "MG Road" or "Sector 24" — 25 Nov 2026, Wellwa Life's report.)
  const pinAlone = idx >= 0 && /^\d{6}$/.test(parts[idx].replace(/\s+/g, ""));
  let at = idx < 0 ? Math.max(0, parts.length - 3) : pinAlone ? idx - 2 : idx - 1;
  // Google sometimes puts the civic body after the city ("Jaipur, Jaipur Nagar Nigam Area, Rajasthan 302003"): step back past it.
  while (at > 0 && /nagar nigam|municipal|corporation|\barea\b|district|tehsil/i.test(parts[at] ?? "")) at--;
  const pick = parts[at];
  return (pick ?? "").replace(/\b\d{6}\b/, "").trim() || "your city";
}

export async function cachedReport(placeId: string): Promise<Report | null> {
  const admin = getAdminSupabase(); if (!admin) return null;
  const since = new Date(Date.now() - CACHE_DAYS * 86_400_000).toISOString();
  const { data } = await admin.from("google_checks").select("report").eq("place_id", placeId).gte("created_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle();
  // A report kept from before the redraw has no local list or profile: it is made again.
  const kept = data?.report as (Report & { checker?: Checker }) | undefined;
  // Who ran it stays on the row: never handed to the next visitor.
  const r: Report | undefined = kept ? { ...kept } : undefined;
  if (r) delete (r as { checker?: Checker }).checker;
  // …and one from before the review dates were read (25 Nov 2026, evening) is made again too, so it carries the newer checks.
  if (!r || r.v !== 2 || r.place.lastReview === undefined) return null;
  // A website whose speed was never read (the test was cut short, or no key then): asked for again when the report is opened.
  return r.place.website && !r.site.checked ? { ...r, sitePending: true } : r;
}

/** `withSite` false: the website's speed is left for later (`withSiteSpeed`), so the report is ready in a few seconds — the speed test
 *  alone takes 20 to 40 (owner, 25 Nov 2026). */
export async function buildReport(placeId: string, sells = "", withSite = true): Promise<Report> {
  const place = await placeDetails(placeId);
  const city = cityOf(place.address);
  const generic = GENERIC.test(place.category.trim());
  // Google has no trade for the place (many small shops: "Zinda pani" is just a "business"): the visitor's own words are searched
  // instead, so the report can still show who is ahead of them (owner, 25 Nov 2026).
  const said = sells.replace(/[^\p{L}\p{N} &'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  const trade = generic ? said : place.category;
  const [near, ranks, site] = await Promise.all([
    // A place Google files under no trade ("business") has no real rivals: "business in Gurugram" brought malls and office parks,
    // and the report compared a company's 17 reviews with a mall's 28,000. No trade, no comparison.
    trade ? localList(place, city, trade).catch(() => null) : Promise.resolve(null),
    rankConfigured() ? mapsRanks(place, keywordsFor(place.category, city)).catch(() => null) : Promise.resolve(null),
    place.website && withSite ? siteCheck(place.website).catch(() => NO_SITE) : Promise.resolve(NO_SITE),
  ]);
  const others = (near?.list ?? []).filter((c) => c.id !== place.id);
  const weight = (c: Candidate) => c.rating * Math.log10(c.reviews + 1);
  const rivals = [...others].sort((a, b) => weight(b) - weight(a)).slice(0, 3);
  const local = near && near.list.length >= 3
    ? { rank: near.rank, total: near.list.length, ahead: near.rank === null ? others : near.list.slice(0, near.rank - 1) }
    : undefined;
  const rankRows = ranks ?? keywordsFor(place.category, city).map((keyword) => ({ keyword, rank: null, top: [] }));
  return compose({ place, city, trade, local, rivals, rankRows, rankChecked: ranks !== null }, site, !!place.website && !withSite);
}

/** The report with the website's speed read now: nothing else is asked of Google again. */
export async function withSiteSpeed(r: Report): Promise<Report> {
  const site = r.place.website ? await siteCheck(r.place.website).catch(() => NO_SITE) : NO_SITE;
  return compose({ place: r.place, city: r.city, trade: r.trade ?? "", local: r.local, rivals: r.rivals, rankRows: r.ranks, rankChecked: r.rankChecked }, site, false);
}

type Base = { place: Place; city: string; trade: string; local: Report["local"]; rivals: Candidate[]; rankRows: RankRow[]; rankChecked: boolean };
/** Score, profile and issues from what was gathered. */
function compose(b: Base, site: SiteCheck, sitePending: boolean): Report {
  const { place, city, trade, local, rivals, rankRows } = b;
  const generic = GENERIC.test(place.category.trim());
  const profile = [
    { label: "Title", ok: !!place.name },
    { label: "Address", ok: !!place.address },
    { label: "Primary category", ok: !generic },
    { label: "Additional categories", ok: (place.types ?? []).length >= 2 },
    { label: "Phone", ok: !!place.phone },
    { label: "Website", ok: !!place.website },
    { label: "Business hours", ok: place.hoursSet },
    { label: "Photos (10+)", ok: place.photos >= 10 },
    { label: "Reviews", ok: place.reviews > 0 },
    { label: "Service options", ok: !!place.options },
  ];
  const compare = local?.ahead.length ? local.ahead : rivals;
  const s = scoreOf(place, rankRows, site, compare, b.rankChecked, profile.filter((x) => x.ok).length / profile.length, !!local?.ahead.length);
  const issues: Fix[] = [];
  if (local && local.ahead.length > 0) issues.push(local.rank === null
    ? { title: `Not in the first ${local.total} for "${trade} in ${city}"`, why: `${local.total} businesses of your kind show before you when people search nearby.`, plan: "growth", hi: `"${trade} in ${city}" search mein pehle ${local.total} mein nahi - ${local.total} businesses aapse pehle dikhte hain` }
    : { title: `#${local.rank} for "${trade} in ${city}"`, why: `${local.ahead.length} ${local.ahead.length === 1 ? "business shows" : "businesses show"} before you. Most people call one of the first three.`, plan: "growth", hi: `"${trade} in ${city}" search mein #${local.rank} - ${local.ahead.length} ${local.ahead.length === 1 ? "business aapse pehle dikhta hai" : "businesses aapse pehle dikhte hain"}` });
  issues.push(...s.issues);
  if (generic) issues.push({ title: "No clear business category on Google", why: `Google does not know what you sell, so it cannot show you for any search of your trade. Pick the exact category${trade ? ` (one that says "${trade}")` : ""}.`, plan: "growth", hi: "Google par business category saaf nahi hai - Google ko pata nahi aap kya bechte hain" });
  else if ((place.types ?? []).length < 2) issues.push({ title: "Additional categories are not set", why: "Google uses them to show you for nearby searches of related things.", plan: "growth", hi: "Additional categories set nahi hain - nearby searches mein rank karne ke liye Google inhe use karta hai" });
  if (!place.phone) issues.push({ title: "No phone number on the profile", why: "People cannot call you from Google.", plan: "growth", hi: "Profile par phone number nahi hai - customers Google se call nahi kar sakte" });
  if (!place.options) issues.push({ title: "Service options are not filled in", why: "Delivery, payment and other options help Google match you to what people ask for.", plan: "growth", hi: "Service options bhare nahi hain - delivery, payment jaise options se Google aapko sahi search se jodta hai" });
  // The trade's own words nowhere on what Google shows of the profile (name, category, types): Google cannot match the business to
  // that search. A fact we can see; the fix is the category, services and posts — never stuffing words into the name.
  // With no category at all, "No clear business category" above already says it (one point, not two — 6 Dec 2026).
  if (trade && !generic) {
    const words = trade.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4);
    const hay = `${place.name} ${generic ? "" : place.category} ${(place.types ?? []).join(" ").replace(/_/g, " ")}`.toLowerCase();
    if (words.length && !words.some((w) => hay.includes(w) || hay.includes(w.replace(/s$/, "")))) issues.push({
      title: `"${trade}" is not in your name or category`, why: "Google matches searches to the words on your profile. Add them through the right category, your services and regular posts.", plan: "growth",
      hi: `Keyword missing - "${trade}" aapke naam ya category mein kahin nahi hai, isliye Google aapko is search se jod nahi paata`,
    });
  }
  // Fresh reviews: the newest review Google shows for the place is old. (Google shows a handful, so this is "none recent among
  // those shown", and the line says so.)
  if (place.reviews > 0 && place.lastReview) {
    const months = Math.floor((Date.now() - new Date(place.lastReview).getTime()) / (30 * 86_400_000));
    if (months >= 3) issues.push({
      title: `No recent reviews - the newest one Google shows is ${months} months old`, why: "Google ranks businesses that keep getting fresh reviews. Top businesses near you get new ones every week.", plan: "growth",
      hi: `Naye reviews nahi aa rahe - Google par dikhne wala sabse naya review ${months} mahine purana hai. Aas-paas ke top businesses ko har hafte naye milte hain`,
    });
  }
  // Said once: with competitors to compare to, "0 reviews — the 5 businesses ahead of you have 318" already says it.
  if (place.reviews === 0 && !issues.some((f) => /^\d+ reviews — /.test(f.title))) issues.push({ title: "No reviews yet", why: "A profile with no reviews is rarely chosen. Ask your first ten happy customers.", plan: "growth", hi: "Abhi ek bhi review nahi hai - bina reviews wali profile ko log kam chunte hain" });
  const seen = new Set<string>();
  // No reviews at all: said once ("No reviews yet"), not also as "Fewer than 30 reviews".
  const all = issues.filter((f) => !(place.reviews === 0 && f.title === "Fewer than 30 reviews")).filter((f) => !seen.has(f.title) && !!seen.add(f.title));
  return { place, city, ranks: rankRows, rankChecked: b.rankChecked, site, rivals, score: s.score, breakdown: s.breakdown, fixes: all.slice(0, 3), issues: all, local, profile, ...(trade ? { trade } : {}), ...(sitePending ? { sitePending: true } : {}), v: 2, at: new Date().toISOString() };
}

/** The newest kept report of a place, replaced (the speed arrived). */
export async function replaceReport(r: Report) {
  const admin = getAdminSupabase(); if (!admin) return;
  const { data } = await admin.from("google_checks").select("id,checker:report->checker").eq("place_id", r.place.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const checker = (data as { checker?: Checker | null } | null)?.checker;
  if (data?.id) await admin.from("google_checks").update({ report: checker ? { ...r, checker } : r, score: r.score }).eq("id", data.id);
}

export async function saveReport(r: Report, meta: { ip: string; userId?: string; phone?: string; query: string; checker?: Checker }) {
  const admin = getAdminSupabase(); if (!admin) return;
  await admin.from("google_checks").insert({ place_id: r.place.id, name: r.place.name, city: r.city, query: meta.query, score: r.score, report: meta.checker ? { ...r, checker: meta.checker } : r, ip: meta.ip, user_id: meta.userId ?? null, phone: meta.phone ?? null });
}
