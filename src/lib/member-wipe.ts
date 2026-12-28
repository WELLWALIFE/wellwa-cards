// "Clear all data" for one member — shared by Super Admin → user → Clear all data and by the demo account's own
// Reset button (owner's call, 2 Oct 2026: a demo account that anyone can wipe back to fresh after a demo).
// Wipes what the member MADE and keeps who they ARE:
//   removed: V-Cards (and their links, sections, leads, domains), poster profiles (posters, calendar, card facts),
//            products, testimonials, social / Google / WhatsApp connections and their history, CRM, media jobs, Orders · Silai,
//            the WhatsApp link on the bridge, and the business details saved with the login.
//   kept:    the login, the username, name and mobile, the partner ID and team, the plan, credits and wallet.
// The account is stamped data_cleared_at so the owner's phone drops its own copies of the old answers.
import { SUPA_URL } from "@/lib/admin-guard";
import { forgetJob } from "@/lib/card-jobs";
import { changeFacts } from "@/lib/card-inputs";

// [table, owner column] — in an order where nothing is still pointed at when it goes (cards cascade their own rows).
const TABLES: [string, string][] = [
  ["crm_quotes", "owner_id"], ["crm_sales", "owner_id"], ["crm_calls", "owner_id"], ["crm_tasks", "owner_id"],
  ["leads", "owner_id"], ["lead_events", "owner_id"], ["card_domains", "owner_id"], ["cards", "owner_id"],
  ["poster_calendar", "user_id"], ["poster_testimonials", "user_id"], ["poster_products", "user_id"], ["poster_profiles", "user_id"],
  ["social_posts", "user_id"], ["social_replies", "user_id"], ["social_accounts", "user_id"], ["google_accounts", "user_id"],
  ["wa_broadcast_items", "owner_id"], ["wa_broadcasts", "owner_id"], ["wa_messages", "owner_id"], ["wa_templates", "owner_id"],
  ["wa_flows", "owner_id"], ["wa_cloud_accounts", "owner_id"], ["crm_outbox", "owner_id"], ["crm_integrations", "owner_id"],
  ["crm_agents", "owner_id"], ["bot_learning", "user_id"], ["media_jobs", "owner_id"],
  ["poster_offers", "user_id"], ["ad_campaigns", "user_id"],
  // Orders · Silai (migration 0076; the demo kept "Naveen" and "jai" after a reset, 31 Oct 2026) and the shop's own settings (owner_prefs:
  // the job set-up, CRM preferences) — made by the member, so they go too.
  ["job_events", "owner_id"], ["job_orders", "owner_id"], ["job_measurements", "owner_id"], ["job_karigars", "owner_id"], ["owner_prefs", "owner_id"],
  ["app_codes", "owner_id"], ["app_logins", "owner_id"], ["google_work", "owner_id"],   // logins given to ChatGPT / Claude, and the owner's Google (0139, 0140)
];
// Saved with the login by the setup; the rest of user_metadata (name, mobile, DOB, introducer, partner code, the
// demo flag) stays. home_city / home_address and whatsapp are profile step 1's answers, so they go too.
// contact_email is NOT here: for a mobile sign-up it is the person's email (like name and mobile), shown and edited in
// Super Admin; a clear used to wipe it, and the demo tooling could no longer find the account by it.
const SETUP_KEYS = ["business", "photo_url", "promote", "setup_done", "kb", "also_shubhora", "setup_skipped_at", "home_city", "home_address", "you_done_at", "setup_pos", "whatsapp"];
const BRIDGE = "http://127.0.0.1:8787";

export async function wipeMemberData(id: string, h: Record<string, string>, userMetadata: Record<string, unknown> | undefined): Promise<{ ok: boolean; cleared: Record<string, number | string> }> {
  const cleared: Record<string, number | string> = {};
  const slugs: string[] = [];
  await forgetJob(id);
  for (const [table, col] of TABLES) {
    const r = await fetch(`${SUPA_URL}/rest/v1/${table}?${col}=eq.${id}`, { method: "DELETE", headers: { ...h, Prefer: "return=representation" } });
    if (r.ok) {
      const rows = (await r.json().catch(() => [])) as { username?: string }[];
      if (rows.length) cleared[table] = rows.length;
      if (table === "cards") for (const c of rows) if (c.username) slugs.push(c.username);
    }
    else if (r.status !== 404) cleared[table] = `failed ${r.status}`;   // 404 = that table is not in this database
  }
  // The views and taps counted for those cards (kept by slug, not by owner): a card made again under the same
  // link starts its counts from zero.
  if (slugs.length) {
    const r = await fetch(`${SUPA_URL}/rest/v1/card_events?username=in.(${slugs.map((u) => `"${u.replace(/"/g, "")}"`).join(",")})`, { method: "DELETE", headers: { ...h, Prefer: "return=representation" } });
    if (r.ok) { const rows = (await r.json().catch(() => [])) as unknown[]; if (rows.length) cleared.card_events = rows.length; }
    else if (r.status !== 404) cleared.card_events = `failed ${r.status}`;
  }
  // The setup's answers go, and the account is stamped with the time of the wipe: a phone that still holds this
  // account's drafts (the setup, the V-Card form, the built preview) drops them when it next opens — see
  // lib/local-reset.ts. Always written, so the account's version moves even when nothing was saved yet.
  const md = { ...(userMetadata ?? {}) } as Record<string, unknown>;
  // null, not delete: Supabase MERGES user_metadata on an admin update, so a key left out of the body stays as it
  // was — the old business, trade and About came back after every clear (owner, 4 Oct 2026). null removes the key.
  for (const k of SETUP_KEYS) md[k] = null;
  md.data_cleared_at = new Date().toISOString();
  {
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, { method: "PUT", headers: h, body: JSON.stringify({ user_metadata: md }) });
    cleared.setup_details = r.ok ? "cleared" : `failed ${r.status}`;
  }
  // The WhatsApp number linked on the bridge (best effort: the bridge may be down or the number never linked).
  try {
    const r = await fetch(`${BRIDGE}/logout`, { method: "POST", headers: { "X-Shubhora-User": id, "X-Shubhora-Plan-Expires": "2999-12-31T23:59:59.000Z", "X-Shubhora-Ai-Until": "none", "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(6000) });
    if (r.ok) cleared.whatsapp_link = "cleared";
  } catch { /* not linked, or the bridge is not running */ }
  const failed = Object.entries(cleared).filter(([, v]) => typeof v === "string" && v.startsWith("failed"));
  return { ok: failed.length === 0, cleared };
}

// Website only (owner's call, 17 Nov 2026: "admin se ya reset demo kare to user dwara feed data nahi hatana chahiye,
// kevel website hate"). Used by Super Admin → Clear website and by the demo account's Reset button.
//   removed: the V-Card / website rows (with their links, sections and the enquiries attached to them), the custom
//            domains, their view counts, and the build job still running.
//   kept:    everything the member filled in — the setup / business details, card facts (poster_profiles), products,
//            reviews, posters, connections, CRM, orders — so the next "Make website" starts from the same answers.
// Stamped site_cleared_at (not data_cleared_at), so a phone drops only its old built preview, never the form drafts.
export async function wipeMemberWebsite(id: string, h: Record<string, string>, userMetadata: Record<string, unknown> | undefined): Promise<{ ok: boolean; cleared: Record<string, number | string> }> {
  const cleared: Record<string, number | string> = {};
  const slugs: string[] = [];
  await forgetJob(id);
  for (const [table, col] of [["card_domains", "owner_id"], ["cards", "owner_id"]] as [string, string][]) {
    const r = await fetch(`${SUPA_URL}/rest/v1/${table}?${col}=eq.${id}`, { method: "DELETE", headers: { ...h, Prefer: "return=representation" } });
    if (r.ok) {
      const rows = (await r.json().catch(() => [])) as { username?: string }[];
      if (rows.length) cleared[table] = rows.length;
      if (table === "cards") for (const c of rows) if (c.username) slugs.push(c.username);
    }
    else if (r.status !== 404) cleared[table] = `failed ${r.status}`;
  }
  if (slugs.length) {
    const r = await fetch(`${SUPA_URL}/rest/v1/card_events?username=in.(${slugs.map((u) => `"${u.replace(/"/g, "")}"`).join(",")})`, { method: "DELETE", headers: { ...h, Prefer: "return=representation" } });
    if (r.ok) { const rows = (await r.json().catch(() => [])) as unknown[]; if (rows.length) cleared.card_events = rows.length; }
    else if (r.status !== 404) cleared.card_events = `failed ${r.status}`;
  }
  {
    // site_fresh_at off: a plain clear is not a Fresh start (freshStartMember stamps it again right after this).
    const md = { ...(userMetadata ?? {}), site_cleared_at: new Date().toISOString(), site_fresh_at: null };
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, { method: "PUT", headers: h, body: JSON.stringify({ user_metadata: md }) });
    if (!r.ok) cleared.site_stamp = `failed ${r.status}`;
  }
  const failed = Object.entries(cleared).filter(([, v]) => typeof v === "string" && v.startsWith("failed"));
  return { ok: failed.length === 0, cleared };
}

// Fresh start (owner, 9 Dec 2026 — lib/fresh-start.ts): the website goes (wipeMemberWebsite), and so does what would make the SAME website
// again — the look picked before the build (facts.style) and the pointer to the old card. Every hand-filled answer stays (name, firm,
// mobile, address, work, products, photos): the owner walks the set-up with them filled in and changes what they want. Stamped
// site_fresh_at with site_review_at / setup_pos / finish_pos taken off, so the walk starts at its first screen and nothing builds until
// it has been walked to the end.
export async function freshStartMember(id: string, h: Record<string, string>, userMetadata: Record<string, unknown> | undefined): Promise<{ ok: boolean; cleared: Record<string, number | string> }> {
  const { ok, cleared } = await wipeMemberWebsite(id, h, userMetadata);
  // The old business's products and pictures go too (owner, 14 Dec 2026: "jab data clear karte hain to image bhi clear honi chahiye
  // aur product bhi" — a coaching centre made after a Fresh start still showed the supplement products and their photos of the
  // business before it). The firm's name and trade are already reset below, so what was sold and photographed under them is stale.
  {
    const r = await fetch(`${SUPA_URL}/rest/v1/poster_products?user_id=eq.${id}`, { method: "DELETE", headers: { ...h, Prefer: "return=representation" } });
    if (r.ok) { const rows = (await r.json().catch(() => [])) as unknown[]; if (rows.length) cleared.poster_products = rows.length; }
    else if (r.status !== 404) cleared.poster_products = `failed ${r.status}`;
  }
  try {
    let reset = false, pictures = 0;
    const r = await changeFacts(id, (f) => {
      pictures = f.photos.length + (f.bannerUrl ? 1 : 0); reset = !!(f.style || f.primaryCardId || pictures || f.hidden.length);
      if (!reset) return f;
      const { style: _s, ...rest } = f; void _s;
      return { ...rest, primaryCardId: "", photos: [], bannerUrl: "", hidden: [] };
    });
    // Without a profile there is nothing to take off; not read or not written is a failure, and the panel says so.
    if (!r.ok) { if (r.why !== "no-profile") cleared.design = "failed"; }
    else if (reset) { cleared.design = "reset"; if (pictures) cleared.photos = pictures; }
  } catch { cleared.design = "failed"; }
  // The firm's name and its trade go too (owner, 9 Dec 2026: "firm ka name aur category bhi hatani chahiye, fresh karne par"): the owner
  // types / picks them again on "Your business". The address, city, map, about and the rest of the business stay.
  const bizOld = userMetadata?.business && typeof userMetadata.business === "object" ? userMetadata.business as Record<string, unknown> : null;
  const business = bizOld ? { ...bizOld, name: "", category: "", trade: "", categoryFromSite: null, nameFromSite: null } : undefined;
  const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, { method: "PUT", headers: h, body: JSON.stringify({ user_metadata: { site_fresh_at: new Date().toISOString(), site_review_at: null, setup_pos: null, finish_pos: null, ...(business ? { business } : {}) } }) });
  if (!r.ok) cleared.fresh_stamp = `failed ${r.status}`;
  return { ok: ok && r.ok && cleared.design !== "failed" && !String(cleared.poster_products ?? "").startsWith("failed"), cleared };
}
