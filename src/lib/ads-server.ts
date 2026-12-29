import "server-only";
// Facebook / Instagram ads from inside the app (owner's call, 30 Sep 2026): one wizard — picture or video, goal,
// audience, budget, words — creates a real campaign on the owner's own ad account through the Marketing API.
// Money rules: every campaign is created PAUSED unless the owner explicitly taps "Start now"; the daily budget and
// the end date are always set, so nothing can run for ever; Start / Pause work from the app and Ads Manager alike.
// Needs the Facebook login to carry ads_management + ads_read (SCOPES in social-server.ts).
import { discardCampaign, graph, graphStep, listAccounts, uploadAdImage, type AccountRow } from "@/lib/social-server";
import { restAsService } from "@/lib/poster-server";
import { geminiComplete } from "@/lib/gemini";
import { SITE_URL } from "@/lib/site-url";
import { fitAdImage, ratioFor } from "@/lib/ads-image";

/** "leads" = a Facebook lead form ad (Part 6, 18 Dec 2026): offered only when the lead-forms switch is on AND the ad's Page is
 *  connected for lead forms (CRM → Lead sources), so the leads land in the CRM by the Page webhook. Never made by itself. */
export type AdGoal = "whatsapp" | "calls" | "website" | "leads";
export type AdTargeting = {
  /** Meta city / region keys with a radius (km, cities only); empty = whole of India. */
  cities: { key: string; name: string; radius: number; type?: "city" | "region" }[];
  ageMin: number; ageMax: number;
  gender: "all" | "men" | "women";
  interests: { id: string; name: string }[];
};
export type AdSpec = {
  name: string;
  goal: AdGoal;
  creative: { kind: "image" | "video"; url: string; thumbUrl?: string };
  primaryText: string; headline: string; description?: string;
  link: string;      // the card / website
  phone: string;     // WhatsApp / call number
  dailyPaise: number; days: number;
  targeting: AdTargeting;
  startNow: boolean;
  placements: "auto" | "feeds" | "stories";
  /** A later first day (ISO; owner, 1 Nov 2026) — else the ad starts as soon as it is switched on. */
  startAt?: string | null;
  /** A second poster (A/B, lib/ads-ab.ts): a second creative and ad in the same ad set, the same words; the cheaper one stays after abDays. */
  creativeB?: { url: string };
  /** goal "leads" only: the Page token of the lead-forms connection (fb_lead_pages), the privacy page and the thank-you button. */
  leadForm?: { pageToken: string; privacyUrl: string; thankYouUrl: string; thankYouText: string };
};
export type AdAccountInfo = { id: string; name: string; status: number; currency: string; spent: string; funding: string; ok: boolean };

const S = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
export const isPermissionError = (msg: string) => /permission|ads_management|ads_read|\(#200\)|\(#10\)|\(#3\)|not authorized|does not have the capability/i.test(msg);

/** The owner's active Facebook connection (its user token is what the Marketing API wants). */
export async function fbAccount(userId: string): Promise<AccountRow | null> {
  return (await listAccounts(userId)).find((a) => a.provider === "facebook" && a.is_active) ?? null;
}

/** The ad accounts this login can use. Status 1 = active; others are disabled / unsettled / in review. */
export async function adAccounts(fb: AccountRow): Promise<AdAccountInfo[]> {
  const ut = fb.user_token; if (!ut) throw new Error("Reconnect Facebook to allow ads.");
  const r = await graph<{ data: { id: string; name: string; account_status: number; currency: string; amount_spent: string; funding_source_details?: { display_string?: string } }[] }>("me/adaccounts", { access_token: ut, fields: "id,name,account_status,currency,amount_spent,funding_source_details", limit: "25" });
  return (r.data ?? []).map((x) => ({ id: x.id, name: x.name, status: x.account_status, currency: x.currency, spent: x.amount_spent ?? "0", funding: x.funding_source_details?.display_string ?? "", ok: x.account_status === 1 }));
}

/** Remember the chosen ad account on the Facebook connection row. */
export async function chooseAdAccount(fb: AccountRow, id: string) {
  await restAsService(`social_accounts?id=eq.${fb.id}`, { method: "PATCH", body: JSON.stringify({ ad_account_id: id }) });
}

/** The ad account to use: the chosen one, else the first active one (remembered). */
export async function currentAdAccount(fb: AccountRow): Promise<string> {
  if (fb.ad_account_id) return fb.ad_account_id;
  const list = await adAccounts(fb);
  const pick = list.find((a) => a.ok)?.id ?? list[0]?.id;
  if (!pick) throw new Error("No ad account found on this Facebook login. Create one in Meta Business Suite → Ads Manager first.");
  await chooseAdAccount(fb, pick);
  return pick;
}

/** City search for the audience ("Rewari" → the Meta key it needs). */
export async function searchCities(fb: AccountRow, q: string) {
  const ut = fb.user_token; if (!ut) return [];
  const r = await graph<{ data: { key: string; name: string; region?: string; country_name?: string; type: string }[] }>("search", { access_token: ut, type: "adgeolocation", location_types: JSON.stringify(["city", "region"]), country_code: "IN", q: q.slice(0, 60), limit: "8" });
  return (r.data ?? []).map((x) => ({ key: x.key, name: x.name, region: x.region ?? "", type: x.type }));
}
/** Interest search (optional narrowing; broad + local usually does better for a shop's WhatsApp ad). */
export async function searchInterests(fb: AccountRow, q: string) {
  const ut = fb.user_token; if (!ut) return [];
  const r = await graph<{ data: { id: string; name: string; audience_size_lower_bound?: number }[] }>("search", { access_token: ut, type: "adinterest", q: q.slice(0, 60), limit: "8" });
  return (r.data ?? []).map((x) => ({ id: x.id, name: x.name, size: x.audience_size_lower_bound ?? 0 }));
}

/** Meta's targeting spec from the wizard's answers. */
export function targetingSpec(t: AdTargeting, placements: AdSpec["placements"]) {
  const cities = t.cities.filter((c) => c.type !== "region").map((c) => ({ key: c.key, radius: Math.min(80, Math.max(10, c.radius || 25)), distance_unit: "kilometer" }));
  const regions = t.cities.filter((c) => c.type === "region").map((c) => ({ key: c.key }));
  const geo: Record<string, unknown> = t.cities.length ? { ...(cities.length ? { cities } : {}), ...(regions.length ? { regions } : {}) } : { countries: ["IN"] };
  const spec: Record<string, unknown> = {
    geo_locations: geo,
    age_min: Math.max(18, Math.min(65, t.ageMin || 21)),
    age_max: Math.max(18, Math.min(65, t.ageMax || 60)),
    ...(t.gender === "men" ? { genders: [1] } : t.gender === "women" ? { genders: [2] } : {}),
    ...(t.interests.length ? { flexible_spec: [{ interests: t.interests.map((i) => ({ id: i.id, name: i.name })) }] } : {}),
    publisher_platforms: ["facebook", "instagram"],
    // Meta refuses a new ad set without the Advantage+ audience flag ("Invalid parameter", 21 Oct 2026). 0 = exactly the
    // audience the owner chose; their city and age range stay as they set them.
    targeting_automation: { advantage_audience: 0 },
    ...(placements === "feeds" ? { facebook_positions: ["feed"], instagram_positions: ["stream"] } : placements === "stories" ? { facebook_positions: ["story"], instagram_positions: ["story", "reels"] } : {}),
  };
  return spec;
}

/** Meta's own estimate of how many people are in this audience (null when it will not say). Its "people a day" (estimate_dau) is gone
 *  from every version since 27 Oct 2026, with nothing in its place. */
export async function estimate(fb: AccountRow, acct: string, t: AdTargeting, placements: AdSpec["placements"]) {
  const ut = fb.user_token; if (!ut) return null;
  try {
    const r = await graph<{ data: { estimate_mau_lower_bound?: number; estimate_mau_upper_bound?: number; estimate_ready?: boolean }[] }>(`${acct}/delivery_estimate`, { access_token: ut, optimization_goal: "LINK_CLICKS", targeting_spec: JSON.stringify(targetingSpec(t, placements)) });
    const d = r.data?.[0]; if (!d) return null;
    return { monthlyLow: d.estimate_mau_lower_bound ?? 0, monthlyHigh: d.estimate_mau_upper_bound ?? 0 };
  } catch { return null; }
}

/* ---------------- the words ---------------- */
export type AdCopy = { primaryText: string; headline: string; description: string };
const LANGS: Record<string, string> = { en: "simple Indian English", hi: "Hindi (Devanagari)", hinglish: "Hinglish (Hindi in Roman letters)" };
/** Primary text + headline for the ad, from the owner's own facts only. Falls back to plain lines built by code. */
export async function writeAdCopy(o: { business: string; trade: string; city: string; goal: AdGoal; product?: { name: string; price?: string; benefits?: string[]; offer?: string } | null; offer?: string; lang: string; phone: string; usps?: string[] }): Promise<AdCopy> {
  const key = process.env.GEMINI_API_KEY;
  const goalLine = o.goal === "leads" ? "The button opens a short form (name, phone, city) — end with an invitation to fill it." : o.goal === "whatsapp" ? "The button opens WhatsApp — end with an invitation to message." : o.goal === "calls" ? "The button calls the number — end with an invitation to call." : "The button opens the website — end with an invitation to see it.";
  const fallback = (): AdCopy => {
    const what = o.product?.name ? `${o.product.name}${o.product.price ? ` — ₹${o.product.price}` : ""}` : o.trade;
    const offer = o.offer || o.product?.offer || "";
    return {
      primaryText: [`${o.business}${o.city ? `, ${o.city}` : ""}: ${what}.`, ...(o.product?.benefits?.slice(0, 3).map((b) => `✓ ${b}`) ?? []), offer ? `🎁 ${offer}` : "", o.goal === "leads" ? "Form bharein, hum aapko call karenge 👇" : o.goal === "whatsapp" ? "WhatsApp par message karein 👇" : o.goal === "calls" ? `Call karein: ${o.phone}` : "Website dekhein 👇"].filter(Boolean).join("\n"),
      headline: S(o.product?.name || o.business, 40),
      description: S(offer || o.trade, 30),
    };
  };
  if (!key) return fallback();
  const prompt = `Write a Facebook/Instagram ad for a small Indian business in ${LANGS[o.lang] ?? LANGS.hinglish}. Return ONLY JSON {"primaryText":"...","headline":"...","description":"..."}.
Business: ${o.business} | Trade: ${o.trade} | City: ${o.city || "(not given)"} | Phone: ${o.phone}
${o.product ? `Product: ${o.product.name}${o.product.price ? ` (₹${o.product.price})` : ""}${o.product.offer ? ` — offer: ${o.product.offer}` : ""}; benefits: ${(o.product.benefits ?? []).slice(0, 5).join("; ")}` : ""}
${o.offer ? `Offer to feature: ${o.offer}` : ""}
${o.usps?.length ? `Why customers choose them: ${o.usps.join("; ")}` : ""}
Rules: primaryText 3-5 short lines (max 80 words), the first line is a hook a local customer stops for, one emoji per line at most, a clear benefit, the offer if any, then the call to action. ${goalLine} headline max 40 characters, description max 30 characters. Only the facts above — never invent prices, discounts, awards or numbers. No hype words like "best in the world".`;
  try {
    const r = await geminiComplete({ apiKey: key, contents: [{ role: "user", parts: [{ text: prompt }] }], maxOutputTokens: 500, temperature: 0.7 });
    const m = r.text.match(/\{[\s\S]*\}/); if (!m) return fallback();
    const j = JSON.parse(m[0]);
    const out: AdCopy = { primaryText: S(j.primaryText, 700).replace(/ \| /g, "\n"), headline: S(j.headline, 40), description: S(j.description, 30) };
    if (typeof j.primaryText === "string") out.primaryText = String(j.primaryText).trim().slice(0, 700);
    return out.primaryText && out.headline ? out : fallback();
  } catch { return fallback(); }
}

/* ---------------- creating the campaign ---------------- */
const CAMPAIGN_PREFIX = "Shubhora · ";
// A WhatsApp ad is a click-to-WhatsApp ad: Meta optimises for people who START a chat (owner, 22 Oct 2026: a traffic ad
// with a WhatsApp button gave 73 link clicks and 1 message). Calls and website stay traffic ads.
// A lead form ad is an OUTCOME_LEADS campaign: the form opens on Facebook / Instagram itself (destination ON_AD).
const objectiveFor = (goal: AdGoal): string => (goal === "leads" ? "OUTCOME_LEADS" : goal === "whatsapp" ? "OUTCOME_ENGAGEMENT" : "OUTCOME_TRAFFIC");

/** A simple lead form on the Page (name, phone, city) for one ad: the owner's privacy page, a thank-you screen with one button
 *  (their WhatsApp or website). Needs the lead-forms Page token. Returns the form id. */
export async function createLeadForm(pageId: string, pageToken: string, o: { name: string; privacyUrl: string; thankYouUrl: string; thankYouText: string }): Promise<string> {
  const f = await graphStep<{ id: string }>("lead form", `${pageId}/leadgen_forms`, {
    name: S(`${o.name} · ${new Date().toISOString().slice(0, 10)}`, 100),
    questions: JSON.stringify([{ type: "FULL_NAME" }, { type: "PHONE" }, { type: "CITY" }]),
    privacy_policy: JSON.stringify({ url: o.privacyUrl, link_text: "Privacy policy" }),
    follow_up_action_url: o.thankYouUrl,
    thank_you_page: JSON.stringify({ title: "Thank you!", body: "We have your details and will contact you soon.", button_type: "VIEW_WEBSITE", button_text: S(o.thankYouText, 30), website_url: o.thankYouUrl }),
    locale: "EN_US",
    access_token: pageToken,
  }, "POST");
  return f.id;
}

/** The WhatsApp number linked to the Facebook Page (digits; "" when none is linked; null when it could not be read). Meta sends EVERY WhatsApp ad
 *  button of the Page to this number, whatever link the ad carries — so the ad must use it. */
export async function pageWhatsApp(fb: AccountRow): Promise<string | null> {
  if (!fb.page_id) return null;
  for (const token of [fb.access_token, fb.user_token]) {
    if (!token) continue;
    try {
      const r = await graph<{ whatsapp_number?: string }>(fb.page_id, { fields: "whatsapp_number", access_token: token });
      return String(r.whatsapp_number ?? "").replace(/\D/g, "");
    } catch { /* try the other token */ }
  }
  return null; // could not read it (permission / network): unknown, not "none"
}

async function uploadVideo(acct: string, ut: string, fileUrl: string, name: string): Promise<string> {
  const v = await graphStep<{ id: string }>("video upload", `${acct}/advideos`, { file_url: fileUrl, name, access_token: ut }, "POST");
  // Meta processes the upload for a while; the creative needs it ready.
  for (let i = 0; i < 20; i++) {
    const s = await graph<{ status?: { video_status?: string } }>(`${v.id}`, { access_token: ut, fields: "status" });
    const st = s.status?.video_status ?? "";
    if (st === "ready") return v.id;
    if (st === "error") throw new Error("Facebook could not process the video.");
    await new Promise((r) => setTimeout(r, 3000));
  }
  return v.id; // usually ready by now; the ad review will say otherwise
}

/** Creates campaign → ad set → creative → ad on the owner's ad account. PAUSED unless startNow. */
export async function createAd(fb: AccountRow, spec: AdSpec): Promise<{ adAccount: string; campaignId: string; adsetId: string; adId: string; creativeId: string; adIdB: string; creativeIdB: string; managerUrl: string; status: string; startTime: string; endTime: string }> {
  const ut = fb.user_token; if (!ut) throw new Error("Reconnect Facebook to allow ads.");
  if (!fb.page_id) throw new Error("Connect a Facebook Page first.");
  const acct = await currentAdAccount(fb);
  const digits = spec.phone.replace(/\D/g, "").slice(-10);
  if (spec.goal === "whatsapp") {
    // Meta ignores any number in a link: the ad opens a WhatsApp number linked to the Page, named in the ad set.
    const linked = await pageWhatsApp(fb);
    // A Page can have more than one WhatsApp number linked; the ad set names the one to open (promoted_object below),
    // so only a Page with no number at all is refused here. A number that is not linked is refused by Meta itself.
    if (linked === "") throw new Error("WA_NOT_LINKED");
  }
  if (spec.goal === "leads" && !spec.leadForm?.pageToken) throw new Error("Connect your Facebook lead forms first (CRM → Lead sources).");
  const wa = "https://api.whatsapp.com/send";
  const link = spec.goal === "whatsapp" ? wa : spec.link || `${SITE_URL}`;
  let cta: Record<string, unknown> = spec.goal === "whatsapp" ?{ type: "WHATSAPP_MESSAGE", value: { app_destination: "WHATSAPP" } } : spec.goal === "calls" ? { type: "CALL_NOW", value: { link: `tel:+91${digits}` } } : { type: "LEARN_MORE", value: { link } };
  const status = spec.startNow ? "ACTIVE" : "PAUSED";
  const name = `${CAMPAIGN_PREFIX}${S(spec.name, 60)}`;
  const later = spec.startAt ? Date.parse(spec.startAt) : NaN;
  const start = Number.isFinite(later) && later > Date.now() + 5 * 60_000 ? new Date(later) : new Date(Date.now() + 10 * 60_000);
  const end = new Date(start.getTime() + spec.days * 86400_000);

  const camp = await graphStep<{ id: string }>("campaign", `${acct}/campaigns`, { name, objective: objectiveFor(spec.goal), status, special_ad_categories: "[]", is_adset_budget_sharing_enabled: "false", access_token: ut }, "POST");
  const adset = await graphStep<{ id: string }>("ad set", `${acct}/adsets`, {
    name: `${name} · audience`, campaign_id: camp.id, status,
    daily_budget: String(spec.dailyPaise), billing_event: "IMPRESSIONS", bid_strategy: "LOWEST_COST_WITHOUT_CAP",
    ...(spec.goal === "whatsapp"
      ? { optimization_goal: "CONVERSATIONS", destination_type: "WHATSAPP", promoted_object: JSON.stringify({ page_id: fb.page_id, whatsapp_phone_number: `+91${digits}` }) }
      : spec.goal === "leads"
        ? { optimization_goal: "LEAD_GENERATION", destination_type: "ON_AD", promoted_object: JSON.stringify({ page_id: fb.page_id }) }
        : { optimization_goal: "LINK_CLICKS" }),
    start_time: start.toISOString(), end_time: end.toISOString(),
    targeting: JSON.stringify(targetingSpec(spec.targeting, spec.placements)), access_token: ut,
  }, "POST");

  let creativeId: string;
  const message = S(spec.primaryText, 1500).replace(/ {2,}/g, " ");
  try {
  if (spec.goal === "leads" && spec.leadForm) {
    // The form is made inside the try: if it fails, the half-made campaign is discarded like any other failed step.
    const formId = await createLeadForm(fb.page_id, spec.leadForm.pageToken, { name, privacyUrl: spec.leadForm.privacyUrl, thankYouUrl: spec.leadForm.thankYouUrl, thankYouText: spec.leadForm.thankYouText });
    cta = { type: "SIGN_UP", value: { lead_gen_form_id: formId, ...(spec.creative.kind === "video" ? { link: "http://fb.me/" } : {}) } };
  }
  if (spec.creative.kind === "video") {
    const videoId = await uploadVideo(acct, ut, spec.creative.url, name);
    const thumb = spec.creative.thumbUrl || `${SITE_URL}/og-shubhora.jpg`;
    creativeId = (await graphStep<{ id: string }>("video creative", `${acct}/adcreatives`, { name: `${name} · creative`, object_story_spec: JSON.stringify({ page_id: fb.page_id, video_data: { video_id: videoId, image_url: thumb, message, title: S(spec.headline, 40), link_description: S(spec.description, 30), call_to_action: cta } }), access_token: ut }, "POST")).id;
  } else {
    // The picture in the placement's shape, nothing cut (ads-image.ts); the original is sent if the fitting fails.
    const fitted = await fitAdImage(spec.creative.url, ratioFor(spec.placements)).catch(() => null);
    const hash = await uploadAdImage(acct, ut, fitted ?? spec.creative.url);
    creativeId = (await graphStep<{ id: string }>("creative", `${acct}/adcreatives`, { name: `${name} · creative`, object_story_spec: JSON.stringify({ page_id: fb.page_id, link_data: { image_hash: hash, link, message, name: S(spec.headline, 40), description: S(spec.description, 30), call_to_action: cta } }), access_token: ut }, "POST")).id;
  }
  const ad = await graphStep<{ id: string }>("ad", `${acct}/ads`, { name, adset_id: adset.id, creative: JSON.stringify({ creative_id: creativeId }), status, access_token: ut }, "POST");
  // Poster B (A/B): a second image creative and ad under the same ad set, with the same status (PAUSED unless the owner started it);
  // the ad set's one daily budget is shared, so two posters never cost more than one. A failure here discards the whole campaign.
  let adIdB = "", creativeIdB = "";
  if (spec.creativeB?.url && spec.goal !== "leads") {
    const fittedB = await fitAdImage(spec.creativeB.url, ratioFor(spec.placements)).catch(() => null);
    const hashB = await uploadAdImage(acct, ut, fittedB ?? spec.creativeB.url);
    creativeIdB = (await graphStep<{ id: string }>("creative B", `${acct}/adcreatives`, { name: `${name} · creative B`, object_story_spec: JSON.stringify({ page_id: fb.page_id, link_data: { image_hash: hashB, link, message, name: S(spec.headline, 40), description: S(spec.description, 30), call_to_action: cta } }), access_token: ut }, "POST")).id;
    adIdB = (await graphStep<{ id: string }>("ad B", `${acct}/ads`, { name: `${name} · B`, adset_id: adset.id, creative: JSON.stringify({ creative_id: creativeIdB }), status, access_token: ut }, "POST")).id;
  }
  return { adAccount: acct, campaignId: camp.id, adsetId: adset.id, adId: ad.id, creativeId, adIdB, creativeIdB, managerUrl: `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${acct.replace("act_", "")}`, status, startTime: start.toISOString(), endTime: end.toISOString() };
  } catch (e) { await discardCampaign(ut, camp.id); throw e; }
}

/** The owner changes the money or the days of an ad that exists (owner, 1 Nov 2026): the ad set's daily budget and end time. */
export async function updateCampaign(fb: AccountRow, row: Pick<CampaignRow, "campaign_id" | "adset_id">, o: { dailyPaise?: number; endTime?: string }): Promise<void> {
  const ut = fb.user_token; if (!ut) throw new Error("Reconnect Facebook to allow ads.");
  let adsetId = row.adset_id;
  if (!adsetId) adsetId = (await graphStep<{ data: { id: string }[] }>("ad sets", `${row.campaign_id}/adsets`, { access_token: ut, fields: "id", limit: "1" })).data?.[0]?.id ?? null;
  if (!adsetId) throw new Error("This campaign has no ad set to change.");
  const patch: Record<string, string> = { access_token: ut };
  if (o.dailyPaise) patch.daily_budget = String(o.dailyPaise);
  if (o.endTime) patch.end_time = new Date(o.endTime).toISOString();
  await graphStep("ad set", `${adsetId}`, patch, "POST");
}

/** Start / pause a whole campaign. A campaign saved as "do not start" has its ad set and ad PAUSED too, and Meta does
 *  not switch those on when the campaign goes ACTIVE (Ads Manager then shows "Ad set off" and nothing runs), so the
 *  ad set and the ad get the same status. Pausing only the campaign is enough to stop delivery, but we keep all three
 *  in step so the owner sees one clear state. */
export async function setCampaignStatus(fb: AccountRow, campaignId: string, status: "ACTIVE" | "PAUSED") {
  const ut = fb.user_token; if (!ut) throw new Error("Reconnect Facebook to allow ads.");
  type Kid = { id: string; status?: string };
  const kids = async (): Promise<Kid[]> => {
    const [sets, ads] = await Promise.all([
      graphStep<{ data: Kid[] }>("ad sets", `${campaignId}/adsets`, { access_token: ut, fields: "id,status", limit: "50" }),
      graphStep<{ data: Kid[] }>("ads", `${campaignId}/ads`, { access_token: ut, fields: "id,status", limit: "50" }),
    ]);
    // a deleted / archived ad set or ad cannot change state (Meta refuses it), and one already in that state needs no call
    return [...(sets.data ?? []), ...(ads.data ?? [])].filter((x) => x.status !== "DELETED" && x.status !== "ARCHIVED" && x.status !== status);
  };
  if (status === "PAUSED") {
    // Pausing the campaign alone stops all spending, so it goes first and its failure is the only fatal one; the ad sets
    // and ads follow on a best-effort basis (a failure there leaves them ACTIVE under a PAUSED campaign: nothing runs).
    await graphStep("campaign", `${campaignId}`, { status, access_token: ut }, "POST");
    const list = await kids().catch(() => [] as Kid[]);
    await Promise.allSettled(list.map((x) => graph(`${x.id}`, { status, access_token: ut }, "POST")));
    return;
  }
  // Starting: the ad sets and ads first, the campaign last, and any failure stops before the campaign goes ACTIVE, so the
  // owner never sees "Running" while Meta still has the ad set or the ad off (or the opposite: money spent unasked).
  const list = await kids();
  const res = await Promise.allSettled(list.map((x) => graph(`${x.id}`, { status, access_token: ut }, "POST")));
  const bad = res.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (bad) throw bad.reason instanceof Error ? bad.reason : new Error(String(bad.reason));
  await graphStep("campaign", `${campaignId}`, { status, access_token: ut }, "POST");
}

export type CampaignRow = {
  id: string; user_id: string; ad_account: string; campaign_id: string; adset_id: string | null; ad_id: string | null; name: string; goal: AdGoal;
  creative_url: string | null; creative_kind: string | null; primary_text: string | null; headline: string | null; daily_paise: number; days: number; status: string; created_at: string;
  // v2 (migration 0082)
  targeting?: AdTargeting | null; placements?: string | null; description?: string | null; link?: string | null; phone?: string | null; thumb_url?: string | null;
  start_time?: string | null; end_time?: string | null; effective_status?: string | null; review_feedback?: string | null;
  spend_paise?: number; reach?: number; results?: number; result_label?: string | null; synced_at?: string | null; told?: Record<string, string> | null; ended_at?: string | null;
  // A/B (migration 0154, lib/ads-ab.ts)
  ad_id_b?: string | null; creative_id_b?: string | null; creative_url_b?: string | null; ab_days?: number | null; ab_winner?: string | null; ab_results?: Record<string, unknown> | null;
};
export type CampaignLive = { campaign_id: string; status: string; effective_status: string; spend: number; impressions: number; reach: number; clicks: number; results: number; resultLabel: string; chats?: number; linkClicks?: number; start?: string; stop?: string; dailyPaise?: number; feedback?: string };

/** Live numbers for the owner's campaigns (spend, people reached, clicks, results). */
export async function liveCampaigns(fb: AccountRow, acct: string, ids: string[], preset: "maximum" | "today" | "yesterday" = "maximum"): Promise<Record<string, CampaignLive>> {
  const ut = fb.user_token; const out: Record<string, CampaignLive> = {};
  if (!ut || !ids.length) return out;
  type AdsetLite = { id: string; daily_budget?: string; start_time?: string; end_time?: string };
  const r = await graph<{ data: { id: string; status: string; effective_status: string; start_time?: string; stop_time?: string; adsets?: { data: AdsetLite[] }; insights?: { data: { spend: string; impressions: string; reach: string; clicks: string; actions?: { action_type: string; value: string }[] }[] } }[] }>(`${acct}/campaigns`, {
    access_token: ut, limit: "50",
    // The dates and the budget live on the ad set (that is where createAd puts them); the campaign's own are usually empty.
    fields: `id,status,effective_status,start_time,stop_time,adsets.limit(1){id,daily_budget,start_time,end_time},insights.date_preset(${preset}){spend,impressions,reach,clicks,actions}`,
    filtering: JSON.stringify([{ field: "id", operator: "IN", value: ids }]),
  });
  // The ad's own effective status is the truth about delivery: a campaign can be ACTIVE while its ad set or ad is
  // still PAUSED (Ads Manager: "Ad set off"), and the ad is also where "in review" / "disapproved" show up — with Meta's reason.
  const adState: Record<string, string> = {};
  const feedback: Record<string, string> = {};
  try {
    type AdLite = { campaign_id: string; effective_status: string; ad_review_feedback?: { global?: Record<string, string>; placement_specific?: Record<string, Record<string, string>> } };
    const a = await graph<{ data: AdLite[] }>(`${acct}/ads`, { access_token: ut, limit: "100", fields: "campaign_id,effective_status,ad_review_feedback", filtering: JSON.stringify([{ field: "campaign.id", operator: "IN", value: ids }]) });
    for (const x of a.data ?? []) {
      if (!adState[x.campaign_id] || x.effective_status === "ACTIVE") adState[x.campaign_id] = x.effective_status;
      const g = x.ad_review_feedback?.global ?? {};
      const lines = Object.values(g).filter((v) => typeof v === "string") as string[];
      if (lines.length) feedback[x.campaign_id] = lines.join(" ").slice(0, 500);
    }
  } catch { /* the campaign status is still shown */ }
  for (const c of r.data ?? []) {
    const i = c.insights?.data?.[0];
    const s = c.adsets?.data?.[0];
    const act = (t: string) => Number(i?.actions?.find((a) => a.action_type === t)?.value ?? 0);
    const chats = act("onsite_conversion.messaging_conversation_started_7d");
    const results = chats || act("link_click") || Number(i?.clicks ?? 0);
    const eff = c.effective_status === "ACTIVE" && adState[c.id] && adState[c.id] !== "ACTIVE" ? adState[c.id] : c.effective_status;
    out[c.id] = {
      campaign_id: c.id, status: c.status, effective_status: eff, spend: Number(i?.spend ?? 0), impressions: Number(i?.impressions ?? 0), reach: Number(i?.reach ?? 0), clicks: Number(i?.clicks ?? 0),
      results, resultLabel: chats ? "chats" : "clicks", chats, linkClicks: act("link_click"),
      start: s?.start_time ?? c.start_time, stop: s?.end_time ?? c.stop_time, dailyPaise: s?.daily_budget ? Number(s.daily_budget) : undefined, feedback: feedback[c.id],
    };
  }
  return out;
}

/** Our own record of a campaign (the app's list works even when Facebook is slow). */
export async function saveCampaign(row: Omit<CampaignRow, "id" | "created_at"> & { targeting?: unknown; creative_id?: string }) {
  const r = await restAsService<CampaignRow[]>("ad_campaigns", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
  return r.data?.[0] ?? null;
}
export async function myCampaigns(userId: string): Promise<CampaignRow[]> {
  const r = await restAsService<CampaignRow[]>(`ad_campaigns?user_id=eq.${userId}&order=created_at.desc&limit=40&select=*`);
  return r.data ?? [];
}

/* ---------------- campaigns made outside the app (Ads Manager) ---------------- */
export type OuterCampaign = { campaign_id: string; name: string; status: string; effective_status: string; goal: AdGoal; daily_paise: number; days: number; adset_id: string | null; ad_id: string | null; created: string };
/** Campaigns on the chosen ad account that the app does not know yet (made in Ads Manager), so the owner can add them
 *  to "My ads" and start / pause them from the app. Deleted and archived ones are not listed. */
export async function outerCampaigns(fb: AccountRow, known: Set<string>): Promise<{ acct: string; list: OuterCampaign[] }> {
  const ut = fb.user_token; if (!ut) throw new Error("Reconnect Facebook to allow ads.");
  const acct = await currentAdAccount(fb);
  type AdsetRow = { id: string; daily_budget?: string; destination_type?: string; start_time?: string; end_time?: string };
  const r = await graph<{ data: { id: string; name: string; status: string; effective_status: string; daily_budget?: string; created_time?: string; start_time?: string; stop_time?: string; adsets?: { data: AdsetRow[] }; ads?: { data: { id: string }[] } }[] }>(`${acct}/campaigns`, {
    access_token: ut, limit: "50",
    fields: "id,name,status,effective_status,daily_budget,created_time,start_time,stop_time,adsets.limit(1){id,daily_budget,destination_type,start_time,end_time},ads.limit(1){id}",
    filtering: JSON.stringify([{ field: "effective_status", operator: "IN", value: ["ACTIVE", "PAUSED", "PENDING_REVIEW", "IN_PROCESS", "WITH_ISSUES", "CAMPAIGN_PAUSED", "ADSET_PAUSED", "DISAPPROVED"] }]),
  });
  const list: OuterCampaign[] = [];
  for (const c of r.data ?? []) {
    if (known.has(c.id)) continue;
    const s = c.adsets?.data?.[0];
    const daily = Number(c.daily_budget ?? s?.daily_budget ?? 0);
    const from = Date.parse(s?.start_time ?? c.start_time ?? c.created_time ?? ""), to = Date.parse(s?.end_time ?? c.stop_time ?? "");
    const days = Number.isFinite(from) && Number.isFinite(to) && to > from ? Math.max(1, Math.round((to - from) / 86400_000)) : 0;
    const dest = String(s?.destination_type ?? "").toUpperCase();
    const goal: AdGoal = dest.includes("WHATSAPP") || dest.includes("MESSAG") ? "whatsapp" : dest.includes("PHONE") || dest.includes("CALL") ? "calls" : "website";
    list.push({ campaign_id: c.id, name: c.name, status: c.status, effective_status: c.effective_status, goal, daily_paise: daily, days, adset_id: s?.id ?? null, ad_id: c.ads?.data?.[0]?.id ?? null, created: c.created_time ?? "" });
  }
  return { acct, list };
}
