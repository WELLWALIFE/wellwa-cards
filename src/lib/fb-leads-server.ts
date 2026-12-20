import "server-only";
// Facebook / Instagram Lead Ads forms → CRM (Part 6, 18 Dec 2026) — the server part. Pure helpers: src/lib/fb-leads.ts.
//
// Connect: CRM → Lead sources → "Connect Facebook lead forms" (api/crm/fb-leads, action connect) → a SEPARATE Facebook login that asks
// only for LEADS_SCOPES (the usual connect and its SCOPES stay as they are) → back through /api/social/callback (state provider
// "fbleads"; the normal callback is untouched for every other state) → the person's Pages wait in fb_lead_candidates → the owner
// ticks Pages → POST /{page}/subscribed_apps?subscribed_fields=leadgen with the Page token → fb_lead_pages (one owner per Page).
// Leads: Meta → POST /api/meta/webhook (signed) → processLeadgens: once per leadgen id (fb_leadgen_seen) → GET /{leadgen_id} with the
// Page token → crm_inbound_lead (source "Facebook lead form", tag facebook-lead) → leads.src / ad_title / email → owner alert.
// A franchise / sales team: the leads go to the CRM of the account that connected (they connect from their sales CRM login).
import { graph, META_APP_ID, META_APP_SECRET, REDIRECT_URI, GRAPH, metaConfigured } from "@/lib/social-server";
import { restAsService } from "@/lib/poster-server";
import { adminRow } from "@/lib/admin-v2";
import { isOwnerEmail } from "@/lib/owner-emails";
import { alertNewLead } from "@/lib/lead-in";
import { legalPagesOn } from "@/lib/site-legal";
import {
  FB_LEAD_SOURCE, FB_LEAD_SRC, FB_LEAD_TAG, LEADS_SCOPES, META_TEST_PHONE, isMetaTestLead, leadMessage, leadsFlagOn, mapFieldData, needsReconnect, type FieldData, type LeadgenEvent,
} from "@/lib/fb-leads";

const list = <T,>(r: { ok: boolean; data: T[] | null } | null) => (r?.ok && Array.isArray(r.data) ? r.data : []);
const short = (e: unknown, n = 200) => String((e as Error)?.message ?? e ?? "error").replace(/\s+/g, " ").slice(0, n);
const enc = encodeURIComponent;
/** Candidate Pages of a lead-forms login live this long; a pending lead older than STALE_MS was cut off (restart) and is taken again. */
const CANDIDATE_MS = 15 * 60_000;
const STALE_MS = 10 * 60_000;
/** httpOnly nonce cookie of the browser that pressed "Connect Facebook lead forms" (path /api/social/callback, 15 min). */
export const FB_LEADS_COOKIE = "sh_fbl";

/* ---------------- who sees it ---------------- */

/** The button and the "Get leads (form)" ad goal: META_LEADS_ENABLED=1 for everyone, else only the Super Admin (Meta lets app-role
 *  users grant permissions that are not approved yet, so the owner can test before App Review). */
export async function fbLeadsAllowed(user: { id: string; email?: string }): Promise<boolean> {
  if (!metaConfigured()) return false;
  if (leadsFlagOn()) return true;
  if (isOwnerEmail(user.email)) return true;
  const row = await adminRow(user.id).catch(() => null);
  if (row && row.active && row.role === "super_admin") return true;
  // The owner's own test account (owner, 20 Dec 2026), so the lead-forms login can be tried and recorded before App Review.
  // The login handle (@JS_Yadav, @Next_Level) is profiles.username, not the card's address.
  const prof = list(await restAsService<{ username: string }[]>(`profiles?id=eq.${enc(user.id)}&select=username&limit=1`).catch(() => null));
  return prof.some((p) => TEST_USERNAMES.has(String(p.username ?? "").replace(/^@/, "").toLowerCase()));
}
const TEST_USERNAMES = new Set(["js_yadav", "next_level"]);

/** Migration 0118 has run (the tables answer). */
export async function fbLeadsMigrated(): Promise<boolean> {
  const r = await restAsService("fb_lead_pages?select=page_id&limit=1").catch(() => null);
  return !!r?.ok;
}

/** The lead-forms login: a Login-for-Business app needs its own configuration (META_LEADS_CONFIG_ID, with only the lead scopes);
 *  a plain Facebook Login app takes the scope list. The usual META_LOGIN_CONFIG_ID is NOT used here — it is the posting/ads login. */
export function leadsDialogUrl(state: string): string {
  const cfg = process.env.META_LEADS_CONFIG_ID ?? "";
  const q = new URLSearchParams({
    client_id: META_APP_ID, redirect_uri: REDIRECT_URI, state, response_type: "code",
    ...(cfg ? { config_id: cfg, override_default_response_type: "true" } : { scope: LEADS_SCOPES.join(","), auth_type: "rerequest" }),
  });
  return `https://www.facebook.com/v21.0/dialog/oauth?${q}`;
}

/* ---------------- the login comes back ---------------- */

type PageRow = { page_id: string; owner_id: string; page_name: string; page_token: string; user_token: string | null; meta_user_id: string | null; connected_at: string; last_lead_at: string | null; last_error: string; subscribed: boolean };
type Candidate = { owner_id: string; page_id: string; page_name: string; page_token: string; user_token: string | null; meta_user_id: string | null; created_at: string };

/** OAuth code → long-lived user token → the person's Pages, kept as candidates for 15 minutes (only this owner, logged in, may tick them). Returns how many, or a reason. */
export async function leadsFromCode(ownerId: string, code: string): Promise<{ n: number } | { error: string }> {
  const shortTok = await graph<{ access_token: string }>("oauth/access_token", { client_id: META_APP_ID, client_secret: META_APP_SECRET, redirect_uri: REDIRECT_URI, code });
  const long = await graph<{ access_token: string }>("oauth/access_token", { grant_type: "fb_exchange_token", client_id: META_APP_ID, client_secret: META_APP_SECRET, fb_exchange_token: shortTok.access_token });
  const ut = long.access_token;
  const perms = await graph<{ data: { permission: string; status: string }[] }>("me/permissions", { access_token: ut }).catch(() => ({ data: [] as { permission: string; status: string }[] }));
  const granted = new Set((perms.data ?? []).filter((p) => p.status === "granted").map((p) => p.permission));
  if (perms.data?.length && (!granted.has("leads_retrieval") || !granted.has("pages_manage_metadata"))) return { error: "permission" };
  const pages = await graph<{ data: { id: string; name: string; access_token: string }[] }>("me/accounts", { access_token: ut, fields: "id,name,access_token", limit: "100" });
  const metaUser = await graph<{ id: string }>("me", { access_token: ut, fields: "id" }).then((m) => m.id).catch(() => null);
  const rows = (pages.data ?? []).filter((p) => p.id && p.access_token).map((p) => ({ owner_id: ownerId, page_id: String(p.id), page_name: String(p.name ?? "").slice(0, 120), page_token: p.access_token, user_token: ut, meta_user_id: metaUser, created_at: new Date().toISOString() }));
  if (!rows.length) return { error: "nopages" };
  await restAsService(`fb_lead_candidates?owner_id=eq.${ownerId}`, { method: "DELETE" });
  const r = await restAsService("fb_lead_candidates", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows) });
  if (!r.ok) return { error: "migration" };
  // A Page this owner already has: its token is renewed at once (a "reconnect" fixes failed fetches without ticking again).
  for (const c of rows) {
    await restAsService(`fb_lead_pages?page_id=eq.${enc(c.page_id)}&owner_id=eq.${ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ page_token: c.page_token, user_token: c.user_token, meta_user_id: c.meta_user_id, page_name: c.page_name, last_error: "" }) });
  }
  return { n: rows.length };
}

/* ---------------- the owner's card ---------------- */

export type LeadsCard = {
  pages: { page_id: string; page_name: string; connected_at: string; last_lead_at: string | null; last_error: string; subscribed: boolean }[];
  candidates: { page_id: string; page_name: string; taken: boolean }[];
  problems: { leadgen_id: string; status: string; error: string; created_at: string }[];
  failed: number; noPhone: number; waiting: number;
};
export async function leadsCard(ownerId: string): Promise<LeadsCard> {
  const pages = list(await restAsService<PageRow[]>(`fb_lead_pages?owner_id=eq.${ownerId}&select=page_id,page_name,connected_at,last_lead_at,last_error,subscribed&order=connected_at`));
  const since = new Date(Date.now() - CANDIDATE_MS).toISOString();
  const cands = list(await restAsService<Candidate[]>(`fb_lead_candidates?owner_id=eq.${ownerId}&created_at=gte.${since}&select=page_id,page_name&order=page_name`));
  const ids = cands.map((c) => c.page_id).filter((x) => /^\d+$/.test(x));
  const takenRows = ids.length ? list(await restAsService<{ page_id: string; owner_id: string }[]>(`fb_lead_pages?page_id=in.(${ids.join(",")})&select=page_id,owner_id`)) : [];
  const mine = new Set(pages.map((p) => p.page_id));
  const taken = new Set(takenRows.filter((t) => t.owner_id !== ownerId).map((t) => t.page_id));
  const since30 = new Date(Date.now() - 30 * 86400_000).toISOString();
  const problems = list(await restAsService<{ leadgen_id: string; status: string; error: string; created_at: string }[]>(`fb_leadgen_seen?owner_id=eq.${ownerId}&status=in.(failed,no_phone)&created_at=gte.${since30}&select=leadgen_id,status,error,created_at&order=created_at.desc&limit=20`));
  // "N leads waiting": arrived but never finished (the server restarted mid-way) — Retry takes them again.
  const stale = new Date(Date.now() - STALE_MS).toISOString();
  const waiting = list(await restAsService<{ leadgen_id: string }[]>(`fb_leadgen_seen?owner_id=eq.${ownerId}&status=eq.pending&updated_at=lt.${stale}&created_at=gte.${since30}&select=leadgen_id&limit=50`)).length;
  return {
    pages: pages.map(({ page_id, page_name, connected_at, last_lead_at, last_error, subscribed }) => ({ page_id, page_name, connected_at, last_lead_at, last_error, subscribed })),
    candidates: cands.filter((c) => !mine.has(c.page_id)).map((c) => ({ page_id: c.page_id, page_name: c.page_name, taken: taken.has(c.page_id) })),
    problems, failed: problems.filter((p) => p.status === "failed").length, noPhone: problems.filter((p) => p.status === "no_phone").length, waiting,
  };
}

/** The ticked Pages: claim each (one owner per Page), subscribe the app to its leadgen field, keep the mapping. */
export async function pickPages(ownerId: string, pageIds: string[]): Promise<{ page_id: string; name: string; ok: boolean; error?: string }[]> {
  const since = new Date(Date.now() - CANDIDATE_MS).toISOString();
  const want = [...new Set(pageIds.filter((x) => /^\d{1,32}$/.test(x)))].slice(0, 25);
  if (!want.length) return [];
  const cands = list(await restAsService<Candidate[]>(`fb_lead_candidates?owner_id=eq.${ownerId}&page_id=in.(${want.join(",")})&created_at=gte.${since}&select=*`));
  const out: { page_id: string; name: string; ok: boolean; error?: string }[] = [];
  for (const c of cands) {
    const name = c.page_name;
    const had = list(await restAsService<PageRow[]>(`fb_lead_pages?page_id=eq.${enc(c.page_id)}&select=page_id,owner_id`))[0];
    if (had && had.owner_id !== ownerId) { out.push({ page_id: c.page_id, name, ok: false, error: "taken" }); continue; }
    const row = { page_id: c.page_id, owner_id: ownerId, page_name: name, page_token: c.page_token, user_token: c.user_token, meta_user_id: c.meta_user_id, last_error: "" };
    if (!had) {
      // ignore-duplicates: when two owners tick the same Page at the same moment, only the first insert wins.
      const ins = await restAsService<PageRow[]>("fb_lead_pages", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify(row) });
      if (!list(ins).length) { out.push({ page_id: c.page_id, name, ok: false, error: "taken" }); continue; }
    } else {
      await restAsService(`fb_lead_pages?page_id=eq.${enc(c.page_id)}&owner_id=eq.${ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(row) });
    }
    try {
      await graph(`${c.page_id}/subscribed_apps`, { subscribed_fields: "leadgen", access_token: c.page_token }, "POST");
      await restAsService(`fb_lead_pages?page_id=eq.${enc(c.page_id)}&owner_id=eq.${ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ subscribed: true, connected_at: new Date().toISOString(), last_error: "" }) });
      await restAsService(`fb_lead_candidates?owner_id=eq.${ownerId}&page_id=eq.${enc(c.page_id)}`, { method: "DELETE" });
      out.push({ page_id: c.page_id, name, ok: true });
    } catch (e) {
      // A new claim that could not subscribe is let go, so the Page is not blocked for anyone.
      if (!had) await restAsService(`fb_lead_pages?page_id=eq.${enc(c.page_id)}&owner_id=eq.${ownerId}`, { method: "DELETE" });
      else await restAsService(`fb_lead_pages?page_id=eq.${enc(c.page_id)}&owner_id=eq.${ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ last_error: short(e) }) });
      out.push({ page_id: c.page_id, name, ok: false, error: short(e, 160) });
    }
  }
  return out;
}

/** Unsubscribe the app from the Page's leadgen (best effort: the token may be dead already) and forget the mapping. */
export async function disconnectPage(ownerId: string, pageId: string): Promise<boolean> {
  if (!/^\d{1,32}$/.test(pageId)) return false;
  const row = list(await restAsService<PageRow[]>(`fb_lead_pages?page_id=eq.${pageId}&owner_id=eq.${ownerId}&select=page_id,page_token`))[0];
  if (!row) return false;
  if (row.page_token) {
    await fetch(`${GRAPH}/${pageId}/subscribed_apps?access_token=${enc(row.page_token)}`, { method: "DELETE", cache: "no-store", signal: AbortSignal.timeout(20_000) }).catch(() => undefined);
  }
  const d = await restAsService(`fb_lead_pages?page_id=eq.${pageId}&owner_id=eq.${ownerId}`, { method: "DELETE" });
  // This owner's leads of the Page still waiting / failed are dropped: no retry may deliver them later (to anyone).
  if (d.ok) await restAsService(`fb_leadgen_seen?page_id=eq.${pageId}&owner_id=eq.${ownerId}&status=in.(pending,failed)`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "dropped", error: "Page disconnected", updated_at: new Date().toISOString() }) }).catch(() => undefined);
  return d.ok;
}

/** The connected lead-forms Page for an ad (the "Get leads (form)" goal needs the ad's Page here). */
export async function leadsPageFor(ownerId: string, pageId: string | null | undefined): Promise<{ page_id: string; page_token: string } | null> {
  if (!pageId || !/^\d{1,32}$/.test(pageId)) return null;
  const r = await restAsService<PageRow[]>(`fb_lead_pages?page_id=eq.${pageId}&owner_id=eq.${ownerId}&subscribed=is.true&select=page_id,page_token`).catch(() => null);
  const row = list(r)[0];
  return row?.page_token ? { page_id: row.page_id, page_token: row.page_token } : null;
}

/** A lead form must link a privacy policy: the owner's own website privacy page (/c/<username>/privacy, live only with SITE_LEGAL=1),
 *  else Shubhora's /privacy. */
export async function privacyUrlFor(ownerId: string): Promise<string> {
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://shubhora.com").replace(/\/$/, "");
  if (legalPagesOn()) {
    const c = list(await restAsService<{ username: string }[]>(`cards?owner_id=eq.${ownerId}&active=eq.true&order=created_at.asc&limit=1&select=username`).catch(() => null))[0];
    if (c?.username && /^[a-z0-9_-]{2,60}$/i.test(c.username)) return `${site}/c/${c.username}/privacy`;
  }
  return `${site}/privacy`;
}

/* ---------------- a lead comes in ---------------- */

type Seen = { leadgen_id: string; page_id: string; owner_id: string | null; status: string; tries: number; raw: Record<string, unknown> | null };
type GraphLead = { id?: string; created_time?: string; field_data?: unknown; ad_id?: string; ad_name?: string; form_id?: string; campaign_name?: string };
const patchSeen = (id: string, p: Record<string, unknown>) =>
  restAsService(`fb_leadgen_seen?leadgen_id=eq.${enc(id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...p, updated_at: new Date().toISOString() }) }).catch(() => undefined);

/** The owner's CRM inbound token (made the same way api/crm/integrations does, when the owner never opened Lead sources). */
async function inboundToken(ownerId: string): Promise<string> {
  const got = list(await restAsService<{ inbound_token: string }[]>(`crm_integrations?owner_id=eq.${ownerId}&select=inbound_token`))[0];
  if (got?.inbound_token) return got.inbound_token;
  const tok = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");
  await restAsService("crm_integrations", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: ownerId, inbound_token: tok(), outbound_secret: tok() }) });
  return list(await restAsService<{ inbound_token: string }[]>(`crm_integrations?owner_id=eq.${ownerId}&select=inbound_token`))[0]?.inbound_token ?? "";
}

/** The lead from Graph; ad / campaign names may need more than the lead scopes, so a refusal falls back to the answers only. */
async function fetchLead(leadgenId: string, pageToken: string): Promise<GraphLead> {
  try { return await graph<GraphLead>(leadgenId, { fields: "field_data,created_time,ad_id,ad_name,form_id,campaign_name", access_token: pageToken }); }
  catch (e) {
    if (!/\(#100\)|nonexisting field|permission|\(#200\)|\(#10\)/i.test(short(e))) throw e;
    return graph<GraphLead>(leadgenId, { fields: "field_data,created_time,form_id,ad_id", access_token: pageToken });
  }
}

/** One claimed leadgen id (status already "pending"): fetch it, put it in the owner's CRM, record what happened. `owner_id` is the owner
 *  the lead was meant for when it arrived: if the Page has since moved to another owner, the old lead is NOT given to the new one. */
async function deliver(ev: { leadgen_id: string; page_id: string; owner_id: string | null; tries: number }): Promise<string> {
  const page = list(await restAsService<PageRow[]>(`fb_lead_pages?page_id=eq.${enc(ev.page_id)}&subscribed=is.true&select=page_id,owner_id,page_token`))[0];
  if (!page) { await patchSeen(ev.leadgen_id, { status: "no_page", error: "This Page is not connected to any Shubhora CRM." }); return "no_page"; }
  if (ev.owner_id && ev.owner_id !== page.owner_id) {
    await patchSeen(ev.leadgen_id, { status: "owner_changed", error: "The Page is now connected to another Shubhora account; this older lead was not given to it." });
    return "owner_changed";
  }
  const owner = page.owner_id;
  let lead: GraphLead;
  try { lead = await fetchLead(ev.leadgen_id, page.page_token); }
  catch (e) {
    const msg = short(e);
    await patchSeen(ev.leadgen_id, { owner_id: owner, status: "failed", error: msg, tries: ev.tries + 1 });
    await restAsService(`fb_lead_pages?page_id=eq.${enc(page.page_id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ last_error: needsReconnect(msg) ? `reconnect: ${msg}` : msg }) }).catch(() => undefined);
    return "failed";
  }
  const m = mapFieldData(lead.field_data);
  if (!m.phone && isMetaTestLead(lead.field_data as FieldData)) {
    m.phone = META_TEST_PHONE;
    if (!m.name || /^<test lead/i.test(m.name)) m.name = "Test lead (Meta)";
  }
  const message = leadMessage(m, { ad_name: lead.ad_name, campaign_name: lead.campaign_name });
  if (!m.phone) {
    // crm_inbound_lead keys a lead on its phone (an empty phone would merge different people), so a form without one is kept here.
    await patchSeen(ev.leadgen_id, { owner_id: owner, status: "no_phone", error: `no phone${m.name ? ` · ${m.name}` : ""}${m.email ? ` · ${m.email}` : ""}`.slice(0, 300), raw: { field_data: lead.field_data ?? null, ad_name: lead.ad_name ?? null }, tries: ev.tries + 1 });
    return "no_phone";
  }
  const token = await inboundToken(owner);
  if (!token) { await patchSeen(ev.leadgen_id, { owner_id: owner, status: "failed", error: "CRM is not set up for this account (crm_integrations).", tries: ev.tries + 1 }); return "failed"; }
  const before = list(await restAsService<{ id: string; tags: string[] | null; src: string | null; ad_title: string | null; email: string | null }[]>(`leads?owner_id=eq.${owner}&phone=eq.${enc(m.phone)}&select=id,tags,src,ad_title,email&order=created_at&limit=1`))[0];
  const r = await restAsService<string>("rpc/crm_inbound_lead", { method: "POST", body: JSON.stringify({
    p_token: token, p_name: m.name, p_phone: m.phone, p_message: message, p_source: FB_LEAD_SOURCE, p_city: m.city, p_tags: [FB_LEAD_TAG],
  }) });
  if (!r.ok || typeof r.data !== "string") { await patchSeen(ev.leadgen_id, { owner_id: owner, status: "failed", error: `CRM: ${r.text.slice(0, 160)}`, tries: ev.tries + 1 }); return "failed"; }
  const leadId = r.data;
  const adTitle = String(lead.ad_name || lead.campaign_name || "").slice(0, 120);
  // New lead: mark where it came from. A number already in the CRM keeps its own source; it gets the tag (and the ad / email if empty).
  const patch: Record<string, unknown> = before
    ? { ...(!(before.tags ?? []).includes(FB_LEAD_TAG) ? { tags: [...(before.tags ?? []), FB_LEAD_TAG] } : {}), ...(!before.src ? { src: FB_LEAD_SRC } : {}), ...(!before.ad_title && adTitle ? { ad_title: adTitle } : {}), ...(!before.email && m.email ? { email: m.email } : {}) }
    : { src: FB_LEAD_SRC, ...(adTitle ? { ad_title: adTitle } : {}), ...(m.email ? { email: m.email } : {}) };
  if (Object.keys(patch).length) await restAsService(`leads?id=eq.${leadId}&owner_id=eq.${owner}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch) }).catch(() => undefined);
  await patchSeen(ev.leadgen_id, { owner_id: owner, status: "ok", error: "", lead_id: leadId, raw: null, tries: ev.tries + 1 });
  await restAsService(`fb_lead_pages?page_id=eq.${enc(page.page_id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ last_lead_at: new Date().toISOString(), last_error: "" }) }).catch(() => undefined);
  await alertNewLead(owner, { name: m.name, phone: m.phone, message, source: FB_LEAD_SOURCE }).catch(() => undefined);
  return "ok";
}

/** The webhook's leads: each id once (insert-or-skip claims it), then a few earlier failures of the same Pages are tried again.
 *  The row keeps the owner the Page belongs to NOW, so a later retry never hands it to a different owner. */
export async function processLeadgens(events: LeadgenEvent[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const ev of events.slice(0, 100)) {
    const owner = list(await restAsService<{ owner_id: string }[]>(`fb_lead_pages?page_id=eq.${enc(ev.page_id)}&subscribed=is.true&select=owner_id`).catch(() => null))[0]?.owner_id ?? null;
    const ins = await restAsService<Seen[]>("fb_leadgen_seen", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify({
      leadgen_id: ev.leadgen_id, page_id: ev.page_id, owner_id: owner, status: "pending", raw: { form_id: ev.form_id, ad_id: ev.ad_id, created_time: ev.created_time },
    }) }).catch(() => null);
    if (!ins?.ok) { console.warn("[meta-leads] could not record leadgen (migration 0118 not run?)", ev.leadgen_id, ins?.text?.slice(0, 120)); out.unrecorded = (out.unrecorded ?? 0) + 1; continue; }
    if (!list(ins).length) { out.duplicate = (out.duplicate ?? 0) + 1; continue; }   // Meta sent it again: already handled
    const s = await deliver({ leadgen_id: ev.leadgen_id, page_id: ev.page_id, owner_id: owner, tries: 0 }).catch(async (e) => { console.error("[meta-leads]", short(e)); await patchSeen(ev.leadgen_id, { status: "failed", error: short(e), tries: 1 }); return "error"; });
    out[s] = (out[s] ?? 0) + 1;
  }
  const pages = [...new Set(events.map((e) => e.page_id))];
  if (pages.length && !out.unrecorded) await retryFailed({ pageIds: pages, limit: 5 }).catch(() => undefined);
  return out;
}

/** Tried again (the next webhook of the Page, or the owner's Retry button): failed fetches, and leads left "pending" for over
 *  10 minutes (the after() work was cut off by a restart). Each row is claimed first with a conditional PATCH (failed, or pending AND
 *  still stale → pending with a fresh updated_at), so two runners never deliver one lead twice. Rows older than 85 days are left:
 *  Meta keeps leads 90 days. */
export async function retryFailed(o: { ownerId?: string; pageIds?: string[]; limit: number }): Promise<{ tried: number; ok: number }> {
  const since = new Date(Date.now() - 85 * 86400_000).toISOString();
  const stale = new Date(Date.now() - STALE_MS).toISOString();
  const due = `or=(status.eq.failed,and(status.eq.pending,updated_at.lt."${stale}"))`;
  const by = o.ownerId ? `owner_id=eq.${o.ownerId}` : `page_id=in.(${(o.pageIds ?? []).filter((x) => /^\d+$/.test(x)).join(",") || "0"})`;
  const rows = list(await restAsService<Seen[]>(`fb_leadgen_seen?${by}&${due}&tries=lt.20&created_at=gte.${since}&select=leadgen_id,page_id,owner_id,tries&order=created_at&limit=${Math.min(50, o.limit)}`));
  let ok = 0, tried = 0;
  for (const row of rows) {
    const claim = await restAsService<Seen[]>(`fb_leadgen_seen?leadgen_id=eq.${enc(row.leadgen_id)}&${due}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "pending", updated_at: new Date().toISOString() }) });
    if (!list(claim).length) continue;
    tried++;
    const s = await deliver({ leadgen_id: row.leadgen_id, page_id: row.page_id, owner_id: row.owner_id, tries: row.tries }).catch(async (e) => { await patchSeen(row.leadgen_id, { status: "failed", error: short(e), tries: row.tries + 1 }); return "error"; });
    if (s === "ok") ok++;
  }
  return { tried, ok };
}
