import "server-only";
// A Google Business Profile made on the owner's own Google login, server side (gbp-make.ts has the rules). Order: the form is checked
// here, then by Google without saving (validateOnly), look-alikes on Google Maps are shown, and only the owner's press on "Make" creates
// it. The new profile is linked at once, so posts and reviews work from the same day Google approves it.
import { restAsService } from "@/lib/poster-server";
import { accountFacts } from "@/lib/account-facts";
import { writeBiz } from "@/lib/web-biz";
import { openingHours } from "@/lib/seo";
import type { Card } from "@/lib/types";
import { SITE_URL } from "@/lib/social-server";
import { myCard } from "@/lib/site-server";
import { googleRow, googleToken, listLocations, searchCategories, type GLocation } from "@/lib/google-server";
import { gcall, patchWork, saveWork, workRow, workToken } from "@/lib/google-work";
import { cityId } from "@/lib/google-check/places";
import { locationBody, pinOf, rankCategories, simpleHours, stateOf, streetOf, verifyWays, type Area, type MakeForm, type VerifyWay } from "@/lib/gbp-make";

const ACCT = "https://mybusinessaccountmanagement.googleapis.com/v1", INFO = "https://mybusinessbusinessinformation.googleapis.com/v1", VERIFY = "https://mybusinessverifications.googleapis.com/v1";
const bare = (name: string) => name.replace(/^accounts\/[^/]+\//, "");

/** `visit`: it goes to its customers (Google then asks for the country when it is verified). `code`: Google's last code request, so that
 *  the code can still be typed after the page was closed. */
export type Made = { name: string; title: string; visit?: boolean; code?: string };
/** Which login is worked with: the one of this page, else the profile that is linked already (one more shop on the same login). */
export async function makeLogin(ownerId: string): Promise<{ ready: boolean; token: () => Promise<string>; from: "work" | "linked" | "none"; made: Made | null; linked: string }> {
  const [w, g] = await Promise.all([workRow(ownerId, "profile"), googleRow(ownerId)]);
  const linked = g?.refresh_token && g.location_name ? g.location_title || "Google" : "";
  const row = w === "none" ? null : w, made = row?.data?.location as Made | undefined;
  const base = { ready: w !== "none", made: made?.name ? made : null, linked };
  if (row?.refresh_token && row.status === "ok") return { ...base, from: "work", token: () => workToken(row) };
  if (linked && g!.status === "ok") return { ...base, from: "linked", token: () => googleToken(g!) };
  return { ...base, from: "none", token: async () => { throw new Error("Google needs to be reconnected."); } };
}

/** The form, filled in from what the account already knows. */
export async function makePrefill(ownerId: string): Promise<MakeForm> {
  const [biz, known, row] = await Promise.all([writeBiz(ownerId, ""), accountFacts(ownerId).catch(() => null), myCard(ownerId).catch(() => null)]);
  const card = row?.data as Card | undefined, address = known?.all.address || biz.address, pin = pinOf(address), state = stateOf(address, known?.all.gstin ?? "");
  const h = simpleHours(card ? (() => { try { return openingHours(card); } catch { return []; } })() : []);
  return { title: biz.name, category: "", categoryName: biz.trade, phone: (known?.pub.phone || known?.all.phone || "").replace(/\D/g, "").slice(-10), place: "shop", address: streetOf(address, biz.city, state, pin), city: biz.city, state, pin,
    website: row?.username ? `${SITE_URL}/c/${row.username}` : "", about: (card?.about || card?.tagline || "").replace(/https?:\S+|www\.\S+|\+?\d[\d\s-]{8,}\d/gi, " ").replace(/\s+/g, " ").trim().slice(0, 750), days: h.days, open: h.open, close: h.close };
}
/** `whole` = all the words the owner has there: a list found by one of them ("water") is still ordered by all ("water purifier"). */
export const categoriesFor = (token: string, q: string, whole = q) => searchCategories(token, q).then((l) => rankCategories(l, whole));

async function accountName(token: string): Promise<string> {
  const a = await gcall<{ accounts?: { name: string; type?: string }[] }>(`${ACCT}/accounts`, token), list = a.accounts ?? [];
  const one = list.find((x) => x.type === "PERSONAL") ?? list[0];
  if (!one) throw new Error("No Google Business account on this login.");
  return one.name;
}
async function areaOf(f: MakeForm): Promise<Area | null> {
  if (f.place === "shop") return null;
  const placeId = await cityId(f.city, f.state);
  if (!placeId) throw new Error("City not found.");
  return { placeId, placeName: `${f.city}, ${f.state}, India` };
}
export type Same = { title: string; address: string; claim: string };
/** Google asked without saving, and the shops already on Google Maps that look like this one. */
export async function tryMake(token: string, f: MakeForm): Promise<Same[]> {
  const [account, area] = await Promise.all([accountName(token), areaOf(f)]);
  await gcall(`${INFO}/${account}/locations?validateOnly=true`, token, "POST", locationBody(f, area));
  type L = { title?: string; storefrontAddress?: { addressLines?: string[]; locality?: string } };
  const r = await gcall<{ googleLocations?: { location?: L; requestAdminRightsUri?: string }[] }>(`${INFO}/googleLocations:search`, token, "POST", { pageSize: 5, query: [f.title, f.address.split(",")[0], f.city].filter(Boolean).join(", ") }).catch(() => ({ googleLocations: [] }));
  return (r.googleLocations ?? []).map((x) => ({ title: x.location?.title ?? "", address: [...(x.location?.storefrontAddress?.addressLines ?? []), x.location?.storefrontAddress?.locality].filter(Boolean).join(", "), claim: /^https:\/\/([a-z0-9-]+\.)*google\.[a-z.]+\//.test(x.requestAdminRightsUri ?? "") ? x.requestAdminRightsUri! : "" })).filter((x) => x.title);
}
/** Makes it. The same request number twice makes one profile (Google keeps it so). */
export async function makeProfile(ownerId: string, token: string, f: MakeForm, requestId: string): Promise<Made> {
  const [account, area] = await Promise.all([accountName(token), areaOf(f)]);
  const made = await gcall<{ name: string; title?: string }>(`${INFO}/${account}/locations?requestId=${encodeURIComponent(requestId)}`, token, "POST", locationBody(f, area));
  const loc: GLocation = { name: `${account}/${bare(made.name)}`, title: made.title || f.title, address: [f.address, f.city, f.state].filter(Boolean).join(", "), phone: `+91${f.phone}`, maps: "" };
  const kept: Made = { name: loc.name, title: loc.title, visit: f.place === "visit" };
  // One more shop on a login that is linked already: this page keeps its own copy of the sign-in, so the check can be finished here.
  if (!(await workRow(ownerId, "profile"))) { const g = await googleRow(ownerId); if (g) await saveWork(ownerId, "profile", { access_token: g.access_token, refresh_token: g.refresh_token, expires_in: Math.max(0, ((g.token_expires_at ? Date.parse(g.token_expires_at) : 0) - Date.now()) / 1000) }); }
  await patchWork(ownerId, "profile", { data: { location: kept, made_at: new Date().toISOString() } });
  await linkLocation(ownerId, account, [loc], loc);
  return kept;
}
/** Links it as signing in at Connections does. A profile that is linked already stays the active one; the new one joins its list. */
async function linkLocation(ownerId: string, account: string, all: GLocation[], pick: GLocation): Promise<void> {
  const g = await googleRow(ownerId);
  if (g?.refresh_token && g.location_name && g.status === "ok") {
    const locations = [...(g.locations ?? []).filter((l) => !all.some((x) => x.name === l.name)), ...all];
    await restAsService(`google_accounts?user_id=eq.${ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ locations }) });
    return;
  }
  const w = await workRow(ownerId, "profile");
  if (!w || w === "none") return;
  const r = await restAsService("google_accounts?on_conflict=user_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: ownerId, account_name: account, location_name: pick.name, location_title: pick.title, address: pick.address, phone: pick.phone, maps_url: pick.maps, locations: all, access_token: w.access_token, refresh_token: w.refresh_token, token_expires_at: w.token_expires_at, status: "ok", last_error: "", updated_at: new Date().toISOString() }) });
  if (!r.ok) console.error("[gbp-make] link", r.status, r.text.slice(0, 200));
}
/** Profiles that stand on this login already; [] when there are none. */
export const onLogin = async (token: string): Promise<GLocation[]> => (await listLocations(token).catch((e) => { if (/No (Google Business account|business location)/i.test((e as Error).message)) return { locations: [] as GLocation[] }; throw e; })).locations;
export async function useExisting(ownerId: string, token: string, name: string): Promise<GLocation | null> {
  const { account, locations } = await listLocations(token), pick = locations.find((l) => l.name === name);
  if (!pick) return null;
  await linkLocation(ownerId, account, locations, pick);
  return pick;
}

/* ---------------- Google's own check: a code here, the video on Google's page ---------------- */
export type VerifyState = { done: boolean; waiting: boolean; ways: VerifyWay[]; error?: string };
export async function verifyState(token: string, made: Made): Promise<VerifyState> {
  const loc = bare(made.name);
  const v = await gcall<{ hasVoiceOfMerchant?: boolean; verify?: { hasPendingVerification?: boolean } }>(`${VERIFY}/${loc}/VoiceOfMerchantState`, token);
  if (v.hasVoiceOfMerchant) return { done: true, waiting: false, ways: [] };
  if (v.verify?.hasPendingVerification) return { done: false, waiting: true, ways: [] };
  const o = await gcall<unknown>(`${VERIFY}/${loc}:fetchVerificationOptions`, token, "POST", { languageCode: "en", ...(made.visit ? { context: { address: { regionCode: "IN" } } } : {}) });
  return { done: false, waiting: false, ways: verifyWays(o) };
}
export async function startVerify(ownerId: string, token: string, made: Made, way: VerifyWay): Promise<{ id: string; done: boolean }> {
  const r = await gcall<{ verification?: { name?: string; state?: string } }>(`${VERIFY}/${bare(made.name)}:verify`, token, "POST", { method: way.method, languageCode: "en", ...(way.method === "SMS" || way.method === "PHONE_CALL" ? { phoneNumber: way.to } : way.method === "EMAIL" ? { emailAddress: way.to } : {}) });
  const id = r.verification?.name ?? "";
  if (id) await patchWork(ownerId, "profile", { data: { location: { ...made, code: id } } });
  return { id, done: r.verification?.state === "COMPLETED" };
}
export async function finishVerify(token: string, name: string, id: string, pin: string): Promise<boolean> {
  const v = id.split("/verifications/")[1] ?? "";
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(v)) throw new Error("Bad code request.");
  const r = await gcall<{ verification?: { state?: string } }>(`${VERIFY}/${bare(name)}/verifications/${v}:complete`, token, "POST", { pin });
  return r.verification?.state === "COMPLETED";
}
