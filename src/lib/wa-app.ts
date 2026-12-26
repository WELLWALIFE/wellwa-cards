import "server-only";
// Shubhora's own Meta app for WhatsApp (a separate app from the one that posts to Facebook / Instagram, so one never holds up
// the other's review). The owner types its id, secret and connect configuration in Super Admin → Platform settings; they are
// kept in admin_settings under "wa_app" (service role only: migration 0078). The server's env is the fallback.
import crypto from "node:crypto";
import { svc } from "@/lib/service";
import { META_APP_ID, META_APP_SECRET } from "@/lib/social-server";
import { metaReviewer, ownerOwnAccount } from "@/lib/owner-test";
import { WA_FIELDS, WA_GRAPH_VERSION } from "@/lib/wa-api-calc";
import { SITE_URL } from "@/lib/site-url";

export type WaApp = { appId: string; secret: string; configId: string; verifyToken: string; forAll: boolean; webhookAt: string; name: string };
const NONE: WaApp = { appId: "", secret: "", configId: "", verifyToken: "", forAll: false, webhookAt: "", name: "" };
const S = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const GRAPH = `https://graph.facebook.com/${WA_GRAPH_VERSION}`;
export const waWebhookUrl = () => `${SITE_URL}/api/whatsapp/webhook`;

let cache: { at: number; v: WaApp } | null = null;
/** The app, or empty fields when none is set. Never throws; a database that does not answer keeps the last known one. */
export async function waApp(fresh = false): Promise<WaApp> {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.v;
  const r = await svc<{ value: Partial<WaApp> }[]>("admin_settings?key=eq.wa_app&select=value").catch(() => null);
  if (!r?.ok || !Array.isArray(r.data)) return cache?.v ?? envApp();
  const x = r.data[0]?.value ?? {};
  const v: WaApp = S(x.appId, 40) ? { appId: S(x.appId, 40), secret: S(x.secret, 120), configId: S(x.configId, 40), verifyToken: S(x.verifyToken, 80), forAll: x.forAll === true, webhookAt: S(x.webhookAt, 40), name: S(x.name, 80) } : envApp();
  cache = { at: Date.now(), v };
  return v;
}
function envApp(): WaApp {
  const configId = process.env.NEXT_PUBLIC_META_WA_CONFIG_ID ?? "";
  const appId = process.env.META_WA_APP_ID || (configId ? META_APP_ID : ""), secret = process.env.META_WA_APP_SECRET || (configId ? META_APP_SECRET : "");
  return appId && secret ? { ...NONE, appId, secret, configId, verifyToken: process.env.WHATSAPP_VERIFY_TOKEN ?? "", forAll: !!configId } : { ...NONE };
}
async function save(v: WaApp, by: string | null): Promise<string> {
  const r = await svc("admin_settings", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ key: "wa_app", value: v, updated_by: by || null, updated_at: new Date().toISOString() }]) });
  cache = null;
  return r.ok ? "" : "Could not save. Please try again.";
}

/** May this login see the one-button connect? Everyone once the owner opens it (after Meta's review); before that the owner's own accounts and the login Meta's reviewers get. */
export async function waConnectReady(user: { id: string; email?: string }): Promise<WaApp | null> {
  const a = await waApp();
  if (!a.appId || !a.secret || !a.configId) return null;
  return a.forAll || (await ownerOwnAccount(user)) || (await metaReviewer(user)) ? a : null;
}

async function meta<T>(path: string, query: Record<string, string>, method = "GET"): Promise<{ ok: boolean; data: T | null; error: string }> {
  try {
    const q = new URLSearchParams(query).toString();
    const r = await fetch(method === "GET" ? `${GRAPH}/${path}?${q}` : `${GRAPH}/${path}`, { method, cache: "no-store", signal: AbortSignal.timeout(20_000), ...(method === "GET" ? {} : { headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: q }) });
    const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string } };
    return r.ok && !j.error ? { ok: true, data: j, error: "" } : { ok: false, data: null, error: String(j.error?.message ?? `Meta answered ${r.status}`).slice(0, 200) };
  } catch { return { ok: false, data: null, error: "Meta did not answer. Please try again." }; }
}
const appToken = (a: Pick<WaApp, "appId" | "secret">) => `${a.appId}|${a.secret}`;

/** The app token's view of a token our connect window gave (which account it is for). */
export const debugToken = async (a: WaApp, token: string) => (await meta<{ data?: { app_id?: string; granular_scopes?: { scope?: string; target_ids?: string[] }[] } }>("debug_token", { input_token: token, access_token: appToken(a) })).data?.data;
/** Was this token made by Shubhora's own WhatsApp app (not by an app of the customer's)? */
export async function isOurToken(token: string): Promise<boolean> {
  const a = await waApp();
  if (!a.appId || !a.secret) return false;
  const r = await meta<{ id?: string }>("app", { access_token: token });
  return r.ok && r.data?.id === a.appId;
}

/** Tells Meta where our webhook is and what it must send. Meta calls the address at once, so the verify token is saved before. */
async function setWebhook(a: WaApp): Promise<string> {
  const r = await meta<{ success?: boolean }>(`${a.appId}/subscriptions`, { object: "whatsapp_business_account", callback_url: waWebhookUrl(), verify_token: a.verifyToken, fields: WA_FIELDS.join(","), access_token: appToken(a) }, "POST");
  return r.ok && r.data?.success !== false ? "" : r.error || "Meta did not accept the webhook.";
}
/** What Meta has now. ok = our address with every field. */
export async function webhookState(a: WaApp): Promise<{ ok: boolean; url: string; missing: string[]; error: string }> {
  const r = await meta<{ data?: { object?: string; callback_url?: string; active?: boolean; fields?: ({ name?: string } | string)[] }[] }>(`${a.appId}/subscriptions`, { access_token: appToken(a) });
  if (!r.ok) return { ok: false, url: "", missing: WA_FIELDS, error: r.error };
  const s = r.data?.data?.find((x) => x.object === "whatsapp_business_account");
  const have = (s?.fields ?? []).map((f) => (typeof f === "string" ? f : f.name ?? ""));
  const missing = WA_FIELDS.filter((f) => !have.includes(f));
  return { ok: !!s && s.active !== false && s.callback_url === waWebhookUrl() && !missing.length, url: s?.callback_url ?? "", missing: s ? missing : WA_FIELDS, error: "" };
}

/** Super Admin: check the app with Meta, save it, and set the webhook. `error` = nothing saved; `warn` = saved, but something is left. */
export async function saveWaApp(b: { appId?: unknown; secret?: unknown; configId?: unknown; forAll?: unknown }, by: string | null): Promise<{ app: WaApp; error?: string; warn?: string; status?: number }> {
  const cur = await waApp(true);
  const appId = S(b.appId, 40) || cur.appId, changed = appId !== cur.appId, typed = S(b.secret, 120);
  const secret = typed || (changed ? "" : cur.secret);
  const configId = b.configId === undefined ? cur.configId : S(b.configId, 40);
  if (!/^\d{6,25}$/.test(appId)) return { app: cur, error: "The App ID is a number of about 15 digits (Meta app, top left).", status: 400 };
  if (!secret) return { app: cur, error: "Type the App secret too (Meta app → App settings → Basic).", status: 400 };
  if (configId && !/^\d{6,25}$/.test(configId)) return { app: cur, error: "The Configuration ID is a number (Facebook Login for Business → Configurations).", status: 400 };
  let next: WaApp = { ...cur, appId, secret, configId, forAll: typeof b.forAll === "boolean" ? b.forAll : cur.forAll, verifyToken: cur.verifyToken || crypto.randomBytes(18).toString("hex") };
  if (changed || typed || !cur.webhookAt) {
    const a = await meta<{ id?: string; name?: string }>(appId, { fields: "id,name", access_token: appToken(next) });
    if (!a.ok) return { app: cur, error: `Meta did not accept this App ID and secret: ${a.error}`, status: 400 };
    next = { ...next, name: S(a.data?.name, 80), webhookAt: "" };
  }
  const err = await save(next, by);
  if (err) return { app: cur, error: err, status: 502 };
  if (next.webhookAt) return { app: next };
  const w = await setWebhook(next);
  if (w) return { app: next, warn: `Saved, but Meta did not take the webhook: ${w}` };
  next = { ...next, webhookAt: new Date().toISOString() };
  await save(next, by);
  return { app: next };
}
/** Set the webhook again (Super Admin button). */
export async function redoWebhook(by: string | null): Promise<{ app: WaApp; error?: string }> {
  const a = await waApp(true);
  if (!a.appId || !a.secret) return { app: a, error: "Save the App ID and secret first." };
  const v = { ...a, verifyToken: a.verifyToken || crypto.randomBytes(18).toString("hex") };
  const err = await save(v, by); if (err) return { app: a, error: err };
  const w = await setWebhook(v); if (w) return { app: v, error: w };
  const done = { ...v, webhookAt: new Date().toISOString() };
  await save(done, by);
  return { app: done };
}
/** Without the secret, for the screen. */
export const publicWaApp = (a: WaApp) => ({ appId: a.appId, hasSecret: !!a.secret, configId: a.configId, forAll: a.forAll, webhookAt: a.webhookAt, name: a.name, webhookUrl: waWebhookUrl() });

/** The two-step PIN we register a number with: always the same for a number, never guessable, stored nowhere. */
export const pinFor = (phoneId: string) => String(parseInt(crypto.createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY || "dev").update(`wa-pin:${phoneId}`).digest("hex").slice(0, 12), 16) % 1_000_000).padStart(6, "0");
