// Facebook / Instagram Lead Ads forms straight into the CRM (Part 6, 18 Dec 2026) — the PURE part: the flag, the webhook
// signature, the webhook payload, a lead's field_data → name / phone / email / city / other answers. No server imports here, so
// src/lib/fb-leads.test.mjs can load it. The server part is src/lib/fb-leads-server.ts; the webhook is /api/meta/webhook; the
// owner's card is CRM → Lead sources (api/crm/fb-leads); the tables are fb_lead_pages / fb_leadgen_seen / fb_lead_candidates (0118).
//
// DORMANT until Meta approves leads_retrieval + pages_manage_metadata: the "Connect Facebook lead forms" button shows only when
// META_LEADS_ENABLED=1 (or to the Super Admin, for testing with Meta app-role users). The usual Facebook connect (SCOPES in
// social-server.ts) is never changed by this; lead forms are a SEPARATE login that asks only for the scopes below.
import crypto from "node:crypto";

/** What the separate "Connect Facebook lead forms" login asks for. Meta's lead-retrieval guide also lists pages_manage_ads (and
 *  ads_management for ad-linked leads) — add them here only if a real fetch says a permission is missing. */
export const LEADS_SCOPES = ["leads_retrieval", "pages_manage_metadata", "pages_show_list", "pages_read_engagement"] as const;

/** The CRM's names for a lead from a form: the source (crm_inbound_lead p_source), the tag, leads.src. */
export const FB_LEAD_SOURCE = "Facebook lead form";
export const FB_LEAD_TAG = "facebook-lead";
export const FB_LEAD_SRC = "facebook_lead";

/** The server switch: OFF unless META_LEADS_ENABLED is exactly "1" / "true" / "on". */
export function leadsFlagOn(env: Record<string, string | undefined> = process.env): boolean {
  return /^(1|true|on|yes)$/i.test(String(env.META_LEADS_ENABLED ?? "").trim());
}

/** x-hub-signature-256 = "sha256=" + hex HMAC-SHA256 of the RAW body with the app secret. Timing-safe; false on anything missing. */
export function validSignature(raw: string | Buffer, header: string | null | undefined, secret: string): boolean {
  if (!secret || !header) return false;
  const m = /^sha256=([0-9a-f]{64})$/i.exec(header.trim());
  if (!m) return false;
  const want = crypto.createHmac("sha256", secret).update(raw).digest();
  const got = Buffer.from(m[1].toLowerCase(), "hex");
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

/** The GET handshake token, compared without leaking its length by timing. */
export function verifyTokenOk(got: string, wants: (string | undefined)[]): boolean {
  if (!got) return false;
  const g = crypto.createHash("sha256").update(got).digest();
  return wants.some((w) => !!w && crypto.timingSafeEqual(g, crypto.createHash("sha256").update(w).digest()));
}

export type LeadgenEvent = { leadgen_id: string; page_id: string; form_id: string; ad_id: string; created_time: number };
const id = (v: unknown) => { const s = typeof v === "number" ? String(Math.trunc(v)) : typeof v === "string" ? v.trim() : ""; return /^\d{1,32}$/.test(s) ? s : ""; };

/** Every leadgen change of a Page webhook (object "page", entry[].changes[] field "leadgen"); anything else is ignored. */
export function parseLeadgenWebhook(body: unknown): LeadgenEvent[] {
  const b = (body && typeof body === "object" ? body : {}) as { object?: unknown; entry?: unknown };
  if (b.object !== "page" || !Array.isArray(b.entry)) return [];
  const out: LeadgenEvent[] = [];
  const seen = new Set<string>();
  for (const e of b.entry.slice(0, 50)) {
    const entry = (e && typeof e === "object" ? e : {}) as { id?: unknown; changes?: unknown };
    for (const c of Array.isArray(entry.changes) ? entry.changes.slice(0, 50) : []) {
      const ch = (c && typeof c === "object" ? c : {}) as { field?: unknown; value?: unknown };
      if (ch.field !== "leadgen" || !ch.value || typeof ch.value !== "object") continue;
      const v = ch.value as Record<string, unknown>;
      const leadgen_id = id(v.leadgen_id), page_id = id(v.page_id) || id(entry.id);
      if (!leadgen_id || !page_id || seen.has(leadgen_id)) continue;
      seen.add(leadgen_id);
      const t = Number(v.created_time);
      out.push({ leadgen_id, page_id, form_id: id(v.form_id), ad_id: id(v.ad_id), created_time: Number.isFinite(t) ? t : 0 });
    }
  }
  return out;
}

/** An Indian (or any international) mobile as the CRM keeps it ("+91…"); "" when there is none. Same rules as lead-in.ts leadPhone,
 *  plus the shapes Facebook forms bring: "+91 98765-43210", "091…", "0091…", "(+91) …", "+1 415 555 0100". */
export function fbPhone(v: unknown): string {
  let d = String(v ?? "").replace(/[^0-9]/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = d.slice(2);                       // 0091 98765 43210
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1); // 098765 43210
  if (d.length === 13 && d.startsWith("091")) d = d.slice(1);   // 091 98765 43210
  if (d.length === 13 && d.startsWith("910")) d = `91${d.slice(3)}`; // +91 098765 43210
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 10) return `+91${d}`;
  if (d.length < 10 || d.length > 15) return "";
  return `+${d}`;
}

export type FieldData = { name?: unknown; values?: unknown }[];

/** A lead made by Meta's Lead Ads Testing Tool: its answers read "<test lead: dummy data for …>" and it has no real phone. */
export function isMetaTestLead(fd: FieldData | null | undefined): boolean {
  return (fd ?? []).some((f) => (Array.isArray(f?.values) ? f.values : [f?.values]).some((v) => /^<test lead\b/i.test(String(v ?? "").trim())));
}
/** The phone such a test lead is saved under, so it shows in the CRM (owner, 20 Dec 2026: for the App Review video). It cannot be a
 *  real mobile (Indian mobiles start 6-9), so nothing sent to it reaches anyone; repeated test leads land on this one CRM lead. */
export const META_TEST_PHONE = "+910000000000";
export type MappedLead = { name: string; phone: string; email: string; city: string; lines: string[] };

const clean = (s: unknown, n = 200) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
/** "what_is_your_budget?" → "What is your budget?" */
export const questionLabel = (k: string) => { const t = clean(k.replace(/_/g, " "), 80); return t ? t[0].toUpperCase() + t.slice(1) : ""; };
/** First and last name, without doubling a name Facebook already sent whole. */
export function joinName(first: string, last: string): string {
  const f = clean(first, 60), l = clean(last, 60);
  if (!l || f.toLowerCase().endsWith(l.toLowerCase())) return f;
  if (!f) return l;
  return `${f} ${l}`;
}

const PHONE_KEYS = ["phone_number", "phone", "mobile", "mobile_number", "whatsapp", "whatsapp_number", "contact_number"];
const CITY_KEYS = ["city", "town", "location", "area"];

/** A lead's field_data (Graph GET /{leadgen_id}) → what the CRM keeps. Standard questions by their Meta key; any custom question
 *  becomes a "Question: answer" line; a second phone-like answer stays a line too. */
export function mapFieldData(fd: unknown): MappedLead {
  const rows = Array.isArray(fd) ? (fd as FieldData) : [];
  let full = "", first = "", last = "", phone = "", email = "", city = "", state = "";
  const lines: string[] = [];
  for (const r of rows.slice(0, 40)) {
    const key = clean(r?.name, 80).toLowerCase();
    const vals = (Array.isArray(r?.values) ? r.values : [r?.values]).map((x) => clean(x)).filter(Boolean);
    const v = vals.join(", ");
    if (!key || !v) continue;
    if (key === "full_name" || key === "name") full ||= v;
    else if (key === "first_name") first ||= v;
    else if (key === "last_name") last ||= v;
    else if (!phone && (PHONE_KEYS.includes(key) || /phone|mobile|whatsapp/.test(key)) && fbPhone(v)) phone = fbPhone(v);
    else if (!email && (key === "email" || key === "work_email") && /.@./.test(v)) email = v.slice(0, 120);
    else if (!city && CITY_KEYS.includes(key)) city = v.slice(0, 60);
    else if (key === "state" || key === "province") state ||= v;
    else lines.push(`${questionLabel(key)}: ${v}`);
  }
  if (!city && state) city = state.slice(0, 60);
  else if (state) lines.push(`State: ${state}`);
  return { name: clean(full || joinName(first, last), 80), phone, email, city, lines };
}

/** The lead's note in the CRM: email, the other answers, then which ad / form it came from. */
export function leadMessage(m: MappedLead, meta: { ad_name?: string; campaign_name?: string; form_name?: string } = {}): string {
  const from = clean(meta.ad_name || meta.campaign_name || meta.form_name, 80);
  return [m.email ? `Email: ${m.email}` : "", ...m.lines, from ? `Form: ${from}` : ""].filter(Boolean).join("\n").slice(0, 500);
}

/** A Graph error that a new login fixes (token expired / permission removed) — the card then says "reconnect". */
export const needsReconnect = (msg: string) => /\(#?(10|100|190|200|283)\)|OAuthException|access token|session has expired|permission|not authorized|leads_retrieval/i.test(msg);
